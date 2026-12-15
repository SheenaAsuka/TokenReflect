// Make a standard npm tarball from the manifest allowlist without npm.
// Run: node scripts/pack.mjs <new-file.tgz>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../package.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.resolve(process.argv[2] || manifest.name + '-' + manifest.version + '.tgz');
if (!output.endsWith('.tgz') || fs.existsSync(output)) throw Error('Choose a new .tgz path');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-token-reflect-pack-'));
const targets = [];
function include(rel) {
  if (rel.includes('..') || path.isAbsolute(rel)) throw Error('Invalid relative path');
  const src = path.join(root, rel);
  const stat = fs.lstatSync(src);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(src).sort()) include(path.join(rel, name));
    return;
  }
  if (!stat.isFile()) throw Error('Expected a regular file: ' + rel);
  const name = 'package/' + rel.split(path.sep).join('/');
  const dest = path.join(stage, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  targets.push(name);
}
for (const file of ['package.json', ...manifest.files]) include(file);
const data = execFileSync('tar', ['-czf', '-', ...targets], { cwd: stage, maxBuffer: 16 * 1024 * 1024 });
fs.writeFileSync(output, data, { flag: 'wx' });
console.log('Packed', targets.length, 'files into', output);
