import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply, daysFromQuery, freshFromQuery } from '../lib/index.js';
import { clientMetadata, readBalance } from '../lib/balance.js';

const url = new URL('https://localhost/api/dsh-token-reflect/stats?locale=zh-CN&offset=28800');
function hostManifest(version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-test-host-'));
  const installAnchor = path.join(dir, 'package.json');
  fs.writeFileSync(installAnchor, JSON.stringify({ name: '@deepseek-ai/dsh', version }), { flag: 'wx' });
  return { installAnchor };
}
const profileContext = hostManifest('0.3.0-rc.4');
const context = services => ({ get: name => ({ profileContext, ...services })[name] });

test('route parameters are bounded and account calls use the desktop metadata contract', () => {
  for (const version of ['0.3.0-rc.2', '0.3.0-rc.3', '0.3.0-rc.4', '0.3.0-rc.12', '0.3.0', '0.3.1+test']) {
    const query = new URL(url);
    query.searchParams.set('version', '0.0.0');
    assert.deepEqual(clientMetadata(query, hostManifest(version).installAnchor), {
      locale: 'zh-CN', timezoneOffsetSeconds: 28800, version,
    });
  }
  assert.equal(daysFromQuery({ url: '/?days=9999' }), 90);
  assert.equal(daysFromQuery({ url: '/?days=-1' }), 1);
  assert.equal(daysFromQuery({ url: '/?days=bad' }), 7);
  assert.equal(freshFromQuery({ url: '/?fresh=1' }), true);
});

test('missing or invalid runtime data does not send account requests or switch credentials', async () => {
  let calls = 0;
  for (const profileContext of [undefined, hostManifest('0.3.0-rc.2 || 0.3.0-rc.3')]) {
    const result = await readBalance(context({
      profileContext,
      deepseekAccount: { getBalance: async () => { calls++; return null; } },
      credentials: { resolve: async () => { calls++; } },
    }), url);
    assert.equal(result.reason, 'unavailable');
  }
  assert.equal(calls, 0);
});

test('account wallets preserve denominations and never trigger an API key request', async () => {
  const ctx = context({
    deepseekAccount: { getBalance: async () => ({
      status: 'ready',
      value: [{ currency: 'CNY', balance: '3.50' }, { currency: 'USD', balance: '2.78' }],
      bonusWallets: [{ currency: 'CNY', balance: '1.50' }],
    }) },
  });
  const b = await readBalance(ctx, url);
  assert.equal(b.source, 'account');
  assert.equal(b.total, 5);
  assert.deepEqual(b.wallets.map(w => w.total), [5, 2.78]);
  assert.equal(b.granted, 1.5);
});

test('signed-out API profile uses only the fixed official endpoint and does not leak errors', async () => {
  const ctx = context({
    deepseekAccount: { getBalance: async () => null },
    credentials: { resolve: async ref => ref === 'DEEPSEEK_API_KEY' ? { value: 'unit-test-only' } : null },
  });
  let captured;
  const b = await readBalance(ctx, url, async (endpoint, init) => {
    captured = { endpoint, init };
    return Response.json({ is_available: true, balance_infos: [
      { currency: 'USD', total_balance: '9', topped_up_balance: '7', granted_balance: '2' },
    ] });
  });
  assert.equal(captured.endpoint, 'https://api.deepseek.com/user/balance');
  assert.equal(captured.init.redirect, 'error');
  assert.equal(captured.init.headers.Authorization, 'Bearer unit-test-only');
  assert.equal(b.source, 'api-key');
  assert.equal(b.total, 9);
  const failure = await readBalance(ctx, url, async () => { throw Error('unit-test-only'); });
  assert.equal(failure.reason, 'unavailable');
  assert.doesNotMatch(JSON.stringify({ b, failure }), /unit-test-only/);
});

test('failed account refresh cannot silently switch to a different API account', async () => {
  let calls = 0;
  const b = await readBalance(context({
    deepseekAccount: { getBalance: async () => ({ status: 'failed' }) },
    credentials: { resolve: () => { calls++; } },
  }), url);
  assert.equal(b.reason, 'unavailable');
  assert.equal(calls, 0);
});

test('Connection GET routes keep statistics available without credentials', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-token-reflect-home-'));
  const routes = [];
  let credentialCalls=0;
  const previous = process.env.DSH_HOME;
  try {
    process.env.DSH_HOME = home;
    apply({ ...context({credentials:{resolve:async()=>{credentialCalls++;return null;}}}), connection: { fetch: { register: route => routes.push(route) } } });
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
  assert.deepEqual(routes.map(r=>r.path).sort(),['/api/dsh-token-reflect/balance','/api/dsh-token-reflect/catalog','/api/dsh-token-reflect/stats']);
  for (const route of routes) {
    assert.deepEqual(route.methods, ['GET']);
    assert.equal(route.requestBody, 'buffered');
  }
  const result = await routes.find(r => r.path.endsWith('/stats')).fetch(new Request(url));
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const body = await result.json();
  assert.equal(body.usage.days.length, 7);
  assert.equal(body.balance,null);
  assert.equal(credentialCalls,0);
  const explicit = new URL(url);
  explicit.searchParams.set('balance','1');
  const reply = await routes.find(r=>r.path.endsWith('/stats')).fetch(new Request(explicit));
  assert.equal((await reply.json()).balance.reason,'not-configured');
  assert.equal(credentialCalls,1);
  assert.equal(body.usage.totals, 0);
});
