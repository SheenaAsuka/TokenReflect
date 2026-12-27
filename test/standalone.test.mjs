// Offline integration test against the actual Desktop runtime.
// DSH_RUNTIME points to a runtime folder containing node_modules/@deepseek-ai.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';

assert.ok(process.env.DSH_RUNTIME, 'Set DSH_RUNTIME to the extracted runtime or run scripts/verify-install.mjs');
const root = path.resolve(process.env.DSH_RUNTIME);
const source = fileURLToPath(new URL('../', import.meta.url));
const pluginDir = process.env.DSH_TEST_PACKAGE ? path.resolve(process.env.DSH_TEST_PACKAGE) : source;
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-token-reflect-offline-'));
process.env.DSH_HOME = sandbox;
delete process.env.DEEPSEEK_API_KEY;
globalThis.fetch = async () => { throw Error('Offline fixture'); };
const anchor = path.join(root, 'node_modules/@deepseek-ai/dsh/package.json');
const resolve = createRequire(anchor).resolve;
const fromHost = name => import(pathToFileURL(resolve('@deepseek-ai/' + name)));
const { Context } = await fromHost('cordis');
const boot = await fromHost('dsh-app-boot');
const { PluginManager } = await fromHost('dsh-plugin-manager');
const connection = await fromHost('dsh-client-connection');
const { releasedV4SessionFormatCodec: codec } = await fromHost('dsh-session-format-v3-to-v4');
const read = filename => JSON.parse(fs.readFileSync(filename, 'utf8'));
const manifest = read(path.join(pluginDir, 'package.json'));
const version = boot.getDshRuntimeVersion();
// The installed host runs the integration checks below. These additional
// versions exercise only the loader's range policy, including prereleases.
assert.equal(boot.evaluatePluginCompatibility(manifest), undefined,
  'DSH ' + version + ' is outside ' + manifest.engines.dsh);
const accepted = [
  '0.3.0-rc.2', '0.3.0-rc.3', '0.3.0-rc.4', '0.3.0-rc.5',
  '0.3.0-rc.12', '0.3.0', '0.3.1-rc.1', '0.3.1', '0.3.99+test', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.0', '0.4.1',
];
const excluded = [
  '0.2.99', '0.3.0-beta.9', '0.3.0-rc.1', '0.5.0-0',
  '0.5.0-alpha.1', '0.5.0-rc.1', '0.5.0', '1.0.0',
];
// Match both engines.dsh and the peer-only fallback. The upper bound must
// exclude the first 0.4 prerelease even with includePrerelease enabled.
const peersOnly = { ...manifest, engines: {} };
for (const v of accepted) {
  assert.equal(boot.evaluatePluginCompatibility(manifest, {}, v), undefined, v);
  assert.equal(boot.evaluatePluginCompatibility(peersOnly, {}, v), undefined, v);
}
for (const v of excluded) {
  const issue = boot.evaluatePluginCompatibility(manifest, {}, v);
  assert.equal(issue?.requirements['engines.dsh'], manifest.engines.dsh, v);
  assert.equal(issue?.exempted, false, v);
  assert.ok(boot.evaluatePluginCompatibility(peersOnly, {}, v), v);
}
for (const [name, range] of Object.entries(manifest.peerDependencies)) {
  if (!name.startsWith('@deepseek-ai/dsh-')) continue;
  assert.equal(range, manifest.engines.dsh, name);
  assert.equal(read(path.join(root, 'node_modules', name, 'package.json')).version, version, name);
}
assert.ok(boot.evaluatePluginCompatibility({ ...manifest, engines: { dsh: '0.3.0-rc.2' } }, {}, '0.3.0-rc.3'));
assert.ok(boot.evaluatePluginCompatibility(manifest, {}, '0.2.0').requirements['engines.dsh']);
assert.ok(boot.evaluatePluginCompatibility({
  name: manifest.name, version: '0.1.5', peerDependencies: {
    '@deepseek-ai/dsh-credentials': '^0.1.5-rc.1', '@deepseek-ai/dsh-host-webserver': '^0.1.5-rc.1',
  },
}));
for (const mod of manifest.dsh.client.inject) {
  const m = read(path.join(root, 'node_modules', mod, 'package.json'));
  assert.equal(m.version, version);
  assert.equal(m.dsh.client.platform, 'web');
}
const write = (filename, data) => {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, data, { flag: 'wx' });
};
const empty = path.join(sandbox, 'before');
write(path.join(empty, 'package.json'), '{"name":"test-before","private":true}');
const check = await PluginManager.prototype.inspect.call({
  profile: { dir: empty, installAnchor: anchor },
  registries: async () => ({ registry: null, resolved: null, fallbackRegistries: [] }),
}, pluginDir);
assert.equal(check.status, 'accepted', JSON.stringify(check));
assert.equal(check.name, manifest.name);
assert.equal(check.bundle, true);
console.log('PASS  DSH ' + version + ' plugin manager inspection and version checks');

// Construct only fresh files. No pnpm, no credentials, no user profile.
const dir = path.join(sandbox, 'profiles', 'desktop');
const plugin = path.join(dir, 'node_modules', manifest.name);
const bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', manifest.name];
write(path.join(dir, 'package.json'), JSON.stringify({
  name: 'dsh-profile-offline', private: true, dependencies: { [manifest.name]: manifest.version },
  dsh: { profile: { bundles } },
}));
for (const file of ['package.json', 'cordis.patch.yml','icon.svg',
  ...fs.readdirSync(path.join(pluginDir,'locale')).map(f=>'locale/'+f), ...fs.readdirSync(path.join(pluginDir, 'lib')).map(f => 'lib/' + f)]) {
  write(path.join(plugin, file), fs.readFileSync(path.join(pluginDir, file)));
}
const label = boot.readPluginMeta(manifest.name, pathToFileURL(path.join(dir,'package.json')).href);
assert.equal(label?.error,undefined,label?.error);
assert.equal(manifest.name,'dsh-token-reflect');
assert.ok(label.icon,'Plugin manager did not find the TokenReflect icon');
assert.equal(label.title.zh,'TokenReflect');
assert.equal(label.title['zh-cn'],'TokenReflect');
assert.equal(label.title.en,'TokenReflect');
console.log('PASS  DSH reads the TokenReflect title, icon and standalone package ID');
const profile = boot.loadProfileDirectory('dsh', dir, anchor);
assert.deepEqual(profile.skippedBundles, []);
const inventory = boot.readProfilePlugins({ binName: 'dsh', profileDir: dir, installAnchor: anchor });
assert.ok(inventory.dependencies.some(d => d.name === manifest.name && d.bundle && d.enabled));
const entries = boot.composeEntries(profile.layers.map(layer => layer.patches));
const rows = entries.filter(row => row.name === manifest.name);
assert.equal(rows.length, 1);
assert.deepEqual(rows[0].inject, ['connection']);
assert.ok(entries.some(row => row.name === '@deepseek-ai/dsh-client-connection'));
console.log('PASS  Desktop profile bundle resolution, composition and activation metadata');

const stamp = Date.now();
const usage = { inputTokens: 200, outputTokens: 100, cacheReadTokens: 500, cacheWriteTokens: 100, reasoningTokens: 25 };
const sample = codec.encodeEvent({ type: 'assistant/attempt', time: stamp, seq: 1, data: {
  turn: 1, step: 1, stream: [{ type: 'chunk', time: stamp, chunk: { type: 'usage', usage } }],
} });
write(path.join(sandbox, 'sessions', 'demo', 'sample', 'session.v4.jsonl.zstd'),
  zstdCompressSync(Buffer.from(JSON.stringify(sample) + '\n')));
const ctx = new Context();
const entry = await import(pathToFileURL(createRequire(path.join(dir, 'package.json')).resolve(rows[0].name)));
try {
  assert.deepEqual(entry.inject, rows[0].inject);
  ctx.provide('profileContext', { installAnchor: anchor });
  const { LlmRuntime, LlmAdapter } = await fromHost('dsh-llm');
  const llm = new LlmRuntime(ctx);
  let configured = 'Kimi-K3.1-Pro-HighSpeed';
  class Example extends LlmAdapter {
    async listModels(provider) { return [{provider, id:configured, name:'omitted'}]; }
  }
  llm.registerAdapter(['example'],new Example());
  ctx.provide('deepseekAccount', { getBalance: async ({ version: v }) => {
    assert.equal(v, version);
    return { status: 'ready', value: [{ currency: 'CNY', balance: '8.50' }], bonusWallets: [] };
  } });
  await ctx.plugin({ name: connection.name, inject: connection.inject, apply: connection.apply });
  const mount = () => ctx.plugin({ name: entry.name, inject: entry.inject, apply: entry.apply });
  const handle = await mount();
  const router = ctx.connection.createSharedFetchHandler('/api');
  const request = (suffix, peer = ctx.connection.browserPeer, method = 'GET') =>
    router.fetch(new Request('http://localhost/api/dsh-token-reflect/' + suffix, { method }), peer);
  assert.deepEqual(await (await request('catalog')).json(), {
    models:[{provider:'example',model:'Kimi-K3.1-Pro-HighSpeed'}],partial:false,
  });
  configured = 'kimi-k3.1-pro';
  assert.deepEqual((await (await request('catalog')).json()).models,[{provider:'example',model:configured}]);
  assert.equal((await request('catalog?prices=auto', { principal: { kind: 'guest' } })).status, 403);
  assert.equal((await request('catalog?prices=http')).status, 400);
  const live=await (await request('stats?live=1&history=all')).json();
  assert.equal(live.usage.today.tokens,900);
  assert.equal(live.balance,undefined);
  const same=await (await request('stats?live=1&history=all&since='+live.revision)).json();
  assert.equal(same.unchanged,true);
  assert.equal(same.usage,undefined);
  assert.equal((await request('stats?live=1',{principal:{kind:'guest'}})).status,403);
  const stats = await request('stats?fresh=1&days=10&history=all');
  assert.equal(stats.status, 200);
  const data = await stats.json();
  assert.equal(data.usage.totals, 900);
  assert.equal(data.usage.activity.length, 1);
  assert.equal(data.usage.activity[0].attribution,'unknown');
  assert.equal(data.usage.activity[0].tokens,900);
  assert.equal(data.usage.totalsCacheHitRate, 0.625);
  assert.equal(data.usage.hourly.date,data.usage.days.at(-1).date);
  assert.deepEqual(data.usage.hourly.rows,[{hour:new Date(stamp+28800000).getUTCHours(),provider:'',model:'',tokens:900,samples:1}]);
  assert.equal(data.usage.days.length, 10);
  assert.equal(data.balance, null);
  const queried=await request('stats?balance=1');
  assert.equal((await queried.json()).balance.total,8.5);
  assert.equal((await request('balance')).status, 200);
  assert.equal((await request('stats', { principal: { kind: 'guest' } })).status, 403);
  assert.equal((await request('stats', undefined, 'POST')).status, 404);
  console.log('PASS  Cordis + Connection, v4 codec, worker, balances, owner and method restrictions');
  await handle.dispose();
  assert.equal((await request('stats')).status, 404);
  assert.equal((await request('balance')).status, 404);
  const again = await mount();
  assert.equal((await request('stats')).status, 200);
  await again.dispose();
  console.log('PASS  Route disposal and remount');
} finally {
  await ctx.fiber.dispose();
}
