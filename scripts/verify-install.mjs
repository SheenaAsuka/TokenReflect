// Usage: node scripts/verify-install.mjs "D:\...\resources\app.asar"
// No user profile, network, app restart or package manager is needed.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { prepareRuntime } from './desktop-runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const input = process.argv[2] || process.env.DSH_RUNTIME;
if (!input) throw Error('Pass a trusted installed Desktop app.asar or an unpacked dsh runtime directory');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-token-reflect-verify-'));
const runtime = prepareRuntime(path.resolve(input), scratch);
const env = {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
  TEMP: scratch, TMP: scratch, TMPDIR: scratch, HOME: scratch, USERPROFILE: scratch,
  DSH_HOME: path.join(scratch, 'home'), DSH_RUNTIME: runtime,
};
if (process.argv[3]) env.DSH_TEST_PACKAGE = path.resolve(process.argv[3]);
console.log('Offline test workspace:', scratch);
function run(args) {
  execFileSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
}
run(['--test', '--test-reporter=spec', 'test/usage-history.test.mjs',
  'test/usage-service.test.mjs', 'test/desktop.test.mjs', 'test/client-boot.test.mjs',
  'test/sources.test.mjs', 'test/pricing.test.mjs', 'test/price-catalog.test.mjs', 'test/live-usage.test.mjs']);
// DSH readPluginMeta uses the runtime's internal Node module resolver.
run(['--expose-internals','test/standalone.test.mjs']);
run(['test/renderer.test.mjs']);
