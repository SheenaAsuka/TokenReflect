// Execute the REAL client bundle in Node against the REAL host primitives
// export list, then render its components.
//
// Why this is not a mock-only boot check: DSH renames its primitives between
// releases (0.1.7 turned the size-suffixed icon exports into stroke-weight
// suffixed ones: IconDataOutline16 -> IconDataOutlineRegular). A plugin that
// references a renamed export passes every HTTP-level check — the bundle is in
// the manifest, it is served, it self-registers — and then createElement(undefined)
// throws while the slot renders, so the sidebar entry silently disappears.
// Mocking the export names would reproduce exactly that blindness, so this test
// reads the export list out of the installed primitives package instead.
//
// Run: node test/client-boot.test.mjs
import fs from 'node:fs';
import path from 'node:path';

const FILE = new URL('../lib/client.js', import.meta.url);
const code = fs.readFileSync(FILE, 'utf8');

// ---------- locate the primitives package the page actually loads ----------
function findPrimitives() {
  if (!process.env.DSH_RUNTIME) return null;
  const file = path.join(process.env.DSH_RUNTIME, 'node_modules', '@deepseek-ai',
    'dsh-client-ui-primitives', 'lib', 'client.js');
  if (!fs.existsSync(file)) throw Error('DSH_RUNTIME must contain the desktop runtime node_modules');
  return file;
}

/** Names of the last `export { ... }` statement in a bundled ESM file. */
function exportedNames(source) {
  const named = [...source.matchAll(/\bexports\.(\w+)\s*=/g)].map(m => m[1]);
  if (named.length) return new Set(named);
  const matches = [...source.matchAll(/export\s*\{([^}]*)\}/g)];
  if (matches.length === 0) return null;
  const names = matches[matches.length - 1][1]
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const alias = part.split(/\s+as\s+/);
      return (alias[1] ?? alias[0]).trim();
    });
  return new Set(names);
}

const primitivesPath = findPrimitives();
const realExports = primitivesPath ? exportedNames(fs.readFileSync(primitivesPath, 'utf8')) : null;
const primitivesVersion = primitivesPath
  ? JSON.parse(fs.readFileSync(path.join(path.dirname(primitivesPath), '..', 'package.json'), 'utf8')).version
  : null;

console.log(`host primitives: ${primitivesVersion ?? '(not found — export checks skipped)'}`);
if (primitivesPath) console.log(`  ${primitivesPath} — ${realExports ? realExports.size + ' exports' : 'no export list parsed'}`);

// ---------- module loader stub ----------
const modules = new Map();
globalThis.window = { __ModuleLoader__: { load: (spec) => modules.set(spec.id, spec.factory) } };

// ---------- react shim ----------
// createElement invokes function components eagerly, and throws on a missing
// type exactly like React does — that throw is the failure mode under test.
let renderData = null;
let hookIndex = 0;
const reactShim = {
  createElement: (type, props, ...children) => {
    if (type === undefined || type === null) {
      throw new Error('React.createElement: type is invalid (undefined/null) — the host renamed or removed an export');
    }
    // Mirror React: varargs children win over props.children, but props.children
    // survives when none are passed. (This bundle always passes them inside
    // props, so clobbering them here would hide whole subtrees from the checks.)
    const merged = { ...(props || {}) };
    if (children.length === 1) merged.children = children[0];
    else if (children.length > 1) merged.children = children;
    if (typeof type === 'function') return type(merged);
    return { type, props: merged };
  },
  useState: (init) => [(hookIndex++ === 0 && renderData) || (typeof init==='function'?init():init), () => {}],
  useEffect: () => {},
  useCallback: (fn) => fn,
  useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
  memo: (fn) => fn,
  Fragment: null,
};

// ---------- primitives shim: only what the host really exports ----------
const missingExports = [];
const usedExports = new Set();
// Keep the whole props object (not just children): assertions below inspect
// href/target on the top-up link and the footer's child order.
const stub = (name) => (props) => ({ $stub: name, props: props || {} });
if (primitivesPath && (!realExports?.has('Tooltip') || !realExports.has('Modal'))) {
  throw Error('This desktop build lacks the required Modal or Tooltip exports');
}
const baseShim = { Tooltip: stub('Tooltip'), Modal: stub('Modal') };
const primitivesShim = new Proxy(baseShim, {
  get(target, key) {
    if (typeof key !== 'string') return target[key];
    if (key in target) { usedExports.add(key); return target[key]; }
    if (realExports === null) return stub(key); // host not found: permissive
    if (realExports.has(key)) { usedExports.add(key); return stub(key); }
    missingExports.push(key);
    return undefined;
  },
  has: (target, key) => (typeof key === 'string' ? (key in target || realExports === null || realExports.has(key)) : key in target),
});

const shim = (spec) => {
  if (spec === 'react' || spec === 'react/jsx-runtime') return reactShim;
  if (spec === '@deepseek-ai/dsh-client-ui-primitives/client') return primitivesShim;
  throw new Error('unexpected require: ' + spec);
};

// ---------- execute the bundle ----------
(0, eval)(code);
const factory = modules.get('dsh-token-reflect');
if (!factory) { console.error('bundle did not self-register'); process.exit(1); }
const bundleExports = factory(shim);
console.log('bundle exports:', Object.keys(bundleExports).join(', '));

// ---------- call apply() with a mock ctx ----------
const registered = [];
const mockCtx = {
  effect: (fn) => fn(),
  locale: { register: (ns, dicts) => { registered.push(['locale', ns, Object.keys(dicts.zh).length]); } },
  slots: {
    inject: (name, factoryFn) => {
      const entry = factoryFn();
      registered.push(['slot', name, entry.name, entry.id]);
    },
    register: (entry) => entry,
  },
};
bundleExports.apply(mockCtx);
console.log('apply() OK. registrations:');
for (const r of registered) console.log('  ', r.join(' | '));

const slots = registered.filter((r) => r[0] === 'slot');
let failures = 0;
const check = (label, fn) => {
  try { fn(); console.log(`  ✓ ${label}`); }
  catch (e) { failures++; console.log(`  ✗ ${label}: ${e.message}`); }
};

console.log('\nchecks:');
check('registers sidebar.footer.action + shell.overlay', () => {
  if (!slots.some((s) => s[1] === 'sidebar.footer.action')) throw new Error('sidebar.footer.action missing');
  if (!slots.some((s) => s[1] === 'shell.overlay')) throw new Error('shell.overlay missing');
});

// Rendering is what actually breaks when the host renames an export: the slot
// renderer drops the subtree, and the entry vanishes without a server-side error.
const renderToText = (node) => JSON.stringify(node);
check('UsageTrigger renders (both collapsed and wide)', () => {
  const t = (key) => key;
  for (const wide of [false, true]) {
    const tree = bundleExports.UsageTrigger({ t, wide });
    if (tree === undefined) throw new Error('trigger rendered nothing');
    void renderToText(tree);
  }
});

check('UsagePanel renders', () => {
  const tree = bundleExports.UsagePanel({ t: (key) => key });
  if (tree === undefined) throw new Error('panel rendered nothing');
  void renderToText(tree);
});

// ---- panel footer: top-up link beside refresh -------------------------------

/** Every rendered node, walking children and element-valued props (footer, …). */
function walk(node, out = []) {
  if (Array.isArray(node)) { for (const child of node) walk(child, out); return out; }
  if (node === null || typeof node !== 'object') return out;
  out.push(node);
  for (const value of Object.values(node.props || {})) walk(value, out);
  return out;
}

check('footer offers a top-up link that opens the billing page in a new tab', () => {
  const nodes = walk(bundleExports.UsagePanel({ t: (key) => key }));
  const link = nodes.find((n) => n.type === 'a' && n.props?.href === 'https://platform.deepseek.com/top_up');
  if (!link) throw new Error('no anchor pointing at https://platform.deepseek.com/top_up');
  if (link.props.target !== '_blank') throw new Error('top-up link must open in a new tab (target=_blank)');
  if (!String(link.props.rel || '').includes('noopener')) throw new Error('top-up link needs rel="noopener noreferrer"');
  // The label must come from the locale service, not a hardcoded string.
  if (link.props.children?.[1] !== 'topup') throw new Error('label is not the localized "topup" key');
});

check('top-up link sits to the LEFT of the refresh button', () => {
  const nodes = walk(bundleExports.UsagePanel({ t: (key) => key }));
  const actions = nodes.find((n) => n.props?.className === 'dsh-token-reflect-foot-actions');
  if (!actions) throw new Error('no .dsh-token-reflect-foot-actions group in the footer');
  const kids = actions.props.children;
  if (!Array.isArray(kids) || kids.length !== 2) throw new Error('expected exactly [top-up, refresh], got ' + (Array.isArray(kids) ? kids.length : typeof kids));
  if (kids[0].type !== 'a') throw new Error('first footer action should be the top-up link');
  if (kids[1].type !== 'button' || typeof kids[1].props.onClick !== 'function') throw new Error('second footer action should be the refresh button');
});

check('open → wallets → partial balance failure → close', () => {
  const t = k => k;
  const trigger = walk(bundleExports.UsageTrigger({ t, wide: true })).find(n => n.type === 'button');
  trigger.props.onClick();
  const today = { tokens: 123, input: 60, output: 23, cacheRead: 40, cacheHitRate: 0.4 };
  const wallet = { currency: 'CNY', total: 7, topped_up: 5, granted: 2 };
  renderData = {
    balance: { ok: true, source: 'account', wallets: [wallet, { ...wallet, currency: 'USD' }] },
    usage: { today, activity: [{...today,provider:'deepseek-account',model:'deepseek-flash',samples:1,
      attribution:'message',cacheWrite:0, date:new Date(Date.now()+28800000).toISOString().slice(0,10)}], totals: 123, days: [{ ...today, date: '2026-12-15', hasData: true }], avgDaily: 17.57, totalsCacheHitRate: 0.4 },
  };
  hookIndex = 0;
  const modal = bundleExports.UsagePanel({ t });
  const html = renderToText(modal);
  if (!modal.props.open || !html.includes('¥7.00') || !html.includes('$7.00') || !html.includes('40.0%')) throw Error('wallets or hit rate missing');
  renderData.balance = { ok: false, reason: 'unavailable' };
  hookIndex = 0;
  const partial = renderToText(bundleExports.UsagePanel({ t }));
  if (!partial.includes('balanceUnavailable') || !partial.includes('123 tokens')) throw Error('local usage lost');
  modal.props.onClose();
  if (bundleExports.UsagePanel({ t }).props.open) throw Error('panel stayed open');
  renderData = null;
});

if (realExports !== null) {
  const usageIconCandidates = ['IconDataOutlineRegular', 'IconDataOutlineMedium', 'IconDataOutline16'];
  const hostHasIcon = usageIconCandidates.filter((n) => realExports.has(n));

  // A renamed icon is the failure this file exists for: the entry keeps working
  // server-side and vanishes in the page. Either outcome is a signal —
  // using the built-in glyph while the host still ships the icon (our probe
  // list is stale), or the host shipping none of the candidates at all.
  check('host still provides a usage icon', () => {
    if (hostHasIcon.length === 0) {
      throw new Error(`host exports none of [${usageIconCandidates.join(', ')}] — update the probe list in lib/client.js (fallback glyph is in use)`);
    }
  });
  check('trigger uses the host icon, not the fallback glyph', () => {
    const tree = renderToText(bundleExports.UsageTrigger({ t: (k) => k, wide: false }));
    if (tree.includes('dsh-token-reflect-fallback')) throw new Error('rendered the fallback glyph although the host exports ' + hostHasIcon[0]);
  });
}

console.log(`\nprimitives exports consumed: ${[...usedExports].sort().join(', ') || '(none)'}`);
if (missingExports.length > 0) console.log(`missing on this host: ${[...new Set(missingExports)].sort().join(', ')}`);
console.log(failures === 0 ? '\nCLIENT BOOT CHECK PASS ✅' : `\nCLIENT BOOT CHECK FAIL ❌ (${failures})`);
process.exit(failures === 0 ? 0 : 1);
