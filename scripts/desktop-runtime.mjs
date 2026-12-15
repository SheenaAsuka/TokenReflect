// Read a trusted, installed Desktop app.asar for offline *development* only.
// Copy runtime modules into a fresh scratch directory. Never ship them.
import fs from 'node:fs';
import path from 'node:path';
import { isBuiltin } from 'node:module';

const selected = new Set([
  'cordis', 'dsh', 'dsh-app-boot', 'dsh-plugin-manager', 'dsh-client-connection',
  'dsh-client-ui-primitives', 'dsh-client-ui-react', 'dsh-client-ui-slots', 'dsh-client-locale',
  'dsh-client-ui-layout', 'dsh-client-ui-sidebar', 'dsh-client-ui-renderer',
  'dsh-session-format-v3-to-v4', 'dsh-deepseek-account', 'dsh-credentials',
  'dsh-web-app', 'dsh-base', 'dsh-desktop-host',
].map(name => '@deepseek-ai/' + name));

export function prepareRuntime(archive, scratch) {
  if (fs.statSync(archive).isDirectory()) return archive;
  if (path.basename(archive) !== 'app.asar') throw Error('Expected the desktop app.asar or a runtime directory');
  const fd = fs.openSync(archive, 'r');
  const read = (offset, size) => {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || offset < 0 || size < 0 || size > 64 * 1024 * 1024) {
      throw Error('Invalid ASAR file bounds');
    }
    const buf = Buffer.alloc(size);
    if (fs.readSync(fd, buf, 0, size, offset) !== size) throw Error('Incomplete ASAR file');
    return buf;
  };
  try {
    const header = read(0, 16);
    const base = 8 + header.readUInt32LE(4);
    const tree = JSON.parse(read(16, header.readUInt32LE(12)));
    const root = path.join(scratch, 'runtime');
    const seen = new Set();
    const metadata = file => file.split('/').reduce((node, part) => node?.files?.[part], tree);
    function copy(file, node) {
      if (node.link || file.split('/').some(x => !x || x === '.' || x === '..' || /[\\:]/.test(x))) {
        throw Error('Unsafe archive path');
      }
      const target = path.resolve(root, file);
      if (!target.startsWith(root + path.sep)) throw Error('Path outside scratch');
      const data = node.unpacked ? fs.readFileSync(path.join(archive + '.unpacked', file))
        : read(base + Number(node.offset), node.size);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data, { flag: 'wx' });
      return data.toString('utf8');
    }
    function visit(name) {
      if (seen.has(name) || isBuiltin(name) || !/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name)) return;
      seen.add(name);
      const dir = 'dsh/node_modules/' + name;
      if (!metadata(dir + '/package.json')) return;
      const local = name.startsWith('@deepseek-ai/');
      function walk(node, rel) {
        if (node.files) {
          for (const [part, child] of Object.entries(node.files)) walk(child, rel ? rel + '/' + part : part);
          return;
        }
        if (!/\.(?:[cm]?js|json|ya?ml)$/.test(rel)) return;
        if (local && rel.includes('/') && !/^(lib|presets)\//.test(rel)) return;
        if (local && !selected.has(name) && rel.includes('/client.')) return;
        if (/(^|\/)(?:test|tests|__tests__|docs|examples|fixtures|benchmarks)\//.test(rel)) return;
        const code = copy(dir + '/' + rel, node);
        if (!local && rel === 'package.json') {
          for (const dep of Object.keys(JSON.parse(code).dependencies ?? {})) visit(dep);
        }
        if (local && rel.endsWith('.js') && !rel.includes('/client.')) {
          const imports = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\(\s*)["']((?:@[\w.-]+\/)?[\w.-]+)(?:\/[^'"]*)?["']/g;
          for (const match of code.matchAll(imports)) visit(match[1]);
        }
      }
      walk(metadata(dir), '');
    }
    for (const name of selected) visit(name);
    return path.join(root, 'dsh');
  } finally {
    fs.closeSync(fd);
  }
}
