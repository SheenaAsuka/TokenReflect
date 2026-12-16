// A warm worker owns the session index. The DSH server thread handles only
// aggregate snapshots. Each profile and plugin lifetime has a separate cache.
import { Worker } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { summarizeUsage, localDayKey } from './usage-history.js';

const SCAN_TIMEOUT_MS = 120_000;
const RECHECK_MS = 1_000;
const scans = new Map();
export let cacheTtlMs = 15_000;
export function setCacheTtlMs(ms) { cacheTtlMs = Number(ms) || 0; }

function stateFor(root) {
  if (!scans.has(root)) scans.set(root,{root,owners:0});
  return scans.get(root);
}

function stop(state) {
  const worker = state.worker;
  state.worker = null;
  state.pending?.reject(Error('Usage index stopped'));
  worker?.terminate().catch(()=>{});
}

export function resetUsageCache() {
  for (const state of scans.values()) stop(state);
  scans.clear();
}

function workerFor(state) {
  if (state.worker) return state.worker;
  const worker = new Worker(new URL('./usage-scan-worker.js',import.meta.url), {
    workerData:{sessionRoot:state.root},
  });
  state.worker = worker;
  function lost() {
    if (worker === state.worker) {
      state.failed = true;
      stop(state);
    }
  }
  worker.on('error',lost);
  worker.on('exit',lost);
  worker.on('message', msg => {
    if (worker !== state.worker) return;
    if (msg.dirty) {
      if (state.owners) {
        if (state.inflight) state.dirty = true;
        else background(state);
      }
      return;
    }
    if (msg.ok) state.pending?.resolve(msg.entries);
    else state.pending?.reject(Error('Usage index unavailable'));
  });
  return worker;
}

function scan(state, timeout=SCAN_TIMEOUT_MS) {
  if (state.inflight) return state.inflight;
  state.inflight = new Promise((resolve,reject) => {
    const worker = workerFor(state);
    worker.ref();
    state.pending = {resolve,reject};
    state.timer = setTimeout(()=>stop(state),timeout);
    worker.postMessage({watch:state.owners>0});
  }).then(entries => {
    const now = Date.now();
    if (entries) state.snapshot = {days:new Map(entries),revision:randomUUID(),generatedAt:now};
    if (!state.snapshot) throw Error('Missing usage snapshot');
    state.checkedAt = now;
    state.failed = false;
    return state.snapshot;
  }).catch(e => {
    state.failed = true;
    stop(state);
    throw e;
  }).finally(() => {
    clearTimeout(state.timer);
    state.pending = null;
    state.inflight = null;
    state.worker?.unref();
    if (state.dirty && state.owners) {
      state.dirty = false;
      background(state);
    }
  });
  return state.inflight;
}

function background(state) {
  scan(state).catch(()=>{}); // Next live read retries and reports failures.
}

// Called by Cordis on activation. No credentials, HTTP calls, or disk cache.
export function warmUsageIndex(root) {
  const state = stateFor(root);
  state.owners++;
  background(state);
  return () => {
    if (--state.owners === 0) {
      if (scans.get(root)===state) scans.delete(root);
      stop(state);
    }
  };
}

// An explicit one-shot scan has no shared state.
export async function scanInWorker(sessionRoot, timeoutMs=SCAN_TIMEOUT_MS) {
  const state={root:sessionRoot,owners:0};
  try { return [...(await scan(state,timeoutMs)).days]; }
  finally { stop(state); }
}

// Open immediately on the warm snapshot. Reconcile on visibility changes
// and periodically in case fs.watch is unavailable or an event was lost.
export async function readLiveUsage(root, days, history, since, fresh=false) {
  const state=stateFor(root);
  let snapshot=state.snapshot;
  if (!snapshot || state.failed || fresh || localDayKey(state.checkedAt)!==localDayKey(Date.now())) {
    snapshot=await scan(state);
  } else if (!since || Date.now()-state.checkedAt>=RECHECK_MS) {
    background(state);
  }
  const {revision,generatedAt}=snapshot;
  if (revision===since) return {revision,generatedAt,unchanged:true};
  return {revision,generatedAt,usage:summarizeUsage(snapshot.days,days,history)};
}

// Compatibility for previous stats callers, including explicit fresh reads.
export async function computeUsageHistoryAsync(root, days=7, opts={}) {
  const state=stateFor(root);
  const ttl=opts.cacheTtlMs ?? cacheTtlMs;
  const snapshot=(!opts.fresh && !state.failed && state.snapshot && Date.now()-state.checkedAt<ttl &&
    localDayKey(state.checkedAt)===localDayKey(Date.now())) ? state.snapshot : await scan(state);
  return summarizeUsage(snapshot.days,days,opts.history===true);
}
