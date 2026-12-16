import test from 'node:test';
import assert from 'node:assert/strict';
import { zstdCompressSync } from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  computeUsageHistoryAsync,
  warmUsageIndex, readLiveUsage,
} from '../lib/usage-service.js';
import {
  scanAllSessions,
  summarizeUsage,
} from '../lib/usage-history.js';

import { createUsageIndex } from '../lib/usage-index.js';

const now = Math.floor((Date.now() + 28_800_000) / 86_400_000) * 86_400_000 - 28_800_000;
const header = JSON.stringify({ type: 'session', version: 4, id: 'fixture', createdAt: now });

function message(turn, step, tokens, id, time = now + step * 1000) {
  return JSON.stringify({
    type: 'assistant/message', time,
    data: {
      turn, step,
      message: { id, source: { provider: 'fixture', model: 'fixture-model' } },
      usage: { inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    },
  });
}

function chunk(turn, step, tokens, time = now + step * 1000) {
  return JSON.stringify({
    type: 'assistant/chunk', time,
    data: {
      turn, step,
      chunk: { type: 'usage', usage: { inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } },
    },
  });
}

function session(root, name, generation = 4, compressed = true) {
  const dir = path.join(root, 'workspace', name);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `session.v${generation}.jsonl${compressed ? '.zstd' : ''}`);
}

function appendFrame(file, lines) {
  fs.appendFileSync(file, zstdCompressSync(Buffer.from(lines.join('\n') + '\n')));
}

async function assertFreshMatchesFullScan(root) {
  const live = await computeUsageHistoryAsync(root, 7, { fresh: true, history: true });
  const full = summarizeUsage(scanAllSessions(root), 7, true);
  assert.deepEqual(live, full);
  return live;
}

test('live session updates retain only complete durable frames and match full scans', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dshu-live-'));
  const active = session(root, 'active');
  appendFrame(active, [header, message(1, 1, 10, 'one')]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 10);

  // A normal append adds an independent compressed frame.
  appendFrame(active, [message(1, 2, 20, 'two')]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 30);

  // The writer may leave a torn tail briefly. It must become visible only
  // after the remaining bytes arrive, never produce a transient over-count.
  const complete = zstdCompressSync(Buffer.from(message(1, 3, 30, 'three') + '\n'));
  const cut = Math.max(1, Math.floor(complete.length / 2));
  fs.appendFileSync(active, complete.subarray(0, cut));
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 30);
  fs.appendFileSync(active, complete.subarray(cut));
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 60);

  // A final assistant/message replaces its earlier usage chunk for one
  // turn-step pair, rather than counting both observations.
  appendFrame(active, [chunk(2, 1, 19)]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals,79);
  appendFrame(active,[message(2, 1, 23, 'four')]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 83);

  // Duplicate durable events in different sessions retain one contribution.
  for (const name of ['duplicate-a', 'duplicate-b']) {
    appendFrame(session(root, name), [header, message(3, 1, 7, 'same-message')]);
  }
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 90);

  // A migrated session contributes only its newest canonical generation.
  appendFrame(session(root, 'migrated', 3), [header, message(4, 1, 13, 'old-generation')]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals,103);
  appendFrame(session(root, 'migrated', 4), [header, message(4, 1, 17, 'new-generation')]);
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 107);

  // Raw JSONL remains usable for adapters that have not yet compressed it.
  const raw = session(root, 'raw', 4, false);
  fs.appendFileSync(raw, header + '\n' + message(5, 1, 11, 'raw-one') + '\n');
  assert.equal((await assertFreshMatchesFullScan(root)).totals, 118);
  fs.appendFileSync(raw, message(5, 2, 12, 'raw-two') + '\n');
  const final = await assertFreshMatchesFullScan(root);
  assert.equal(final.totals, 130);
  assert.equal(final.activity.reduce((sum, row) => sum + row.tokens, 0), 130);
});

// The same reader backs manual refresh, file notifications and fallback checks.
test('unchanged sessions skip payload reads, appends consume just the new frame and reset hourly totals on rollover',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dshu-append-'));
  const file=session(root,'one');
  appendFrame(file,[header,message(1,1,30,'a')]);
  const update=createUsageIndex(root);
  const first=update(now+120000);
  assert.equal(first.stats.filesRead,1);
  assert.equal(first.entries[0][1].tokens,30);
  assert.deepEqual(update(now+120000),{entries:null,stats:{filesRead:0,payloadBytes:0}});
  const addition=zstdCompressSync(Buffer.from(message(1,2,12,'b')+'\n'));
  fs.appendFileSync(file,addition);
  const delta=update(now+120000);
  assert.equal(delta.stats.payloadBytes,addition.length);
  assert.equal(delta.entries[0][1].tokens,42);
  const midnight=update(now+86400000);
  assert.equal(midnight.entries[0][1].hourly,undefined);
  assert.equal(midnight.stats.filesRead,0);
});

test('a warm route returns a revision, sends no repeated usage, and observes appends', async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dshu-live-'));
  const file=session(root,'active');
  appendFrame(file,[header,message(1,1,111,'first')]);
  const dispose=warmUsageIndex(root);
  try {
    const first=await readLiveUsage(root,7,true);
    assert.equal(first.usage.today.tokens,111);
    const same=await readLiveUsage(root,7,true,first.revision);
    assert.equal(same.unchanged,true);
    assert.equal(same.usage,undefined);
    appendFrame(file,[message(1,2,22,'followup')]);
    const end=Date.now()+6000;
    let second;
    while(Date.now()<end){
      await new Promise(resolve=>setTimeout(resolve,100));
      second=await readLiveUsage(root,7,true,first.revision);
      if(second.usage)break;
    }
    assert.equal(second.usage?.today.tokens,133);
    assert.notEqual(second.revision,first.revision);
    assert.doesNotMatch(JSON.stringify(second),/followup|session\.v4|dshu-live/);
  } finally {dispose();}
});

test('changing the model on a new request preserves the two separate estimates', async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dshu-switch-'));
  const file=session(root,'raw',4,false);
  function request(model,step){
    const ctx=JSON.stringify({type:'request/context',data:{provider:'demo',model}});
    fs.appendFileSync(file,ctx+'\n'+chunk(1,step,100*step)+'\n');
  }
  request('model-a',1);
  await assertFreshMatchesFullScan(root);
  request('model-b',2);
  const result=await assertFreshMatchesFullScan(root);
  assert.deepEqual(result.activity.map(r=>[r.model,r.tokens]),[['model-a',100],['model-b',200]]);
});
