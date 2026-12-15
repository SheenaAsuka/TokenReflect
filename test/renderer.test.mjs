// Use desktop React, components and SlotRegistry with a minimal document.
// The separate client-boot test exercises render state using hook shims.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const base = path.join(process.env.DSH_RUNTIME, 'node_modules');
const req = createRequire(path.join(base, '@deepseek-ai/dsh/package.json'));
const cordis = await import(pathToFileURL(req.resolve('@deepseek-ai/cordis')));
let spec;
const rows = new Map();
globalThis.window = { addEventListener() {}, removeEventListener() {}, __ModuleLoader__: { load: row => { spec = row; rows.set(row.id+'/'+(row.chunk??'client.js'),row); } } };
const cache = new Map([['@deepseek-ai/cordis', cordis]]);
function bundle(name, chunk='client.js') {
  const prefix = '@deepseek-ai/dsh-client-ui-';
  const filename=path.join(base,prefix+name,'lib',chunk);
  if(cache.has(filename)) return cache.get(filename);
  const key=prefix+name+'/'+chunk;
  if (!rows.has(key)) (0,eval)(fs.readFileSync(filename,'utf8'));
  const row=rows.get(key);
  const result=row.factory(id=>{
    if(cache.has(id)) return cache.get(id);
    if(id.startsWith('./')) return bundle(name,id.slice(2));
    if(id.startsWith(prefix)) return bundle(id.slice(prefix.length).replace(/\/client$/,''));
    if(id==='react'||id==='react/jsx-runtime'||id==='react-dom'||id==='react-dom/client')return bundle('react','client.'+id.replace('/','-')+'.js');
    // The primitives bundle imports the store but does not use it on this path.
    if(id==='@deepseek-ai/dsh-client-store') return {};
    throw Error('missing '+id);
  });
  cache.set(filename,result);
  return result;
}
const { SlotRegistry }=bundle('renderer');
const ctx = new cordis.Context();
const registry = new SlotRegistry(ctx);
// A tiny DOM surface for module initialization. No browser or user profile is opened.
globalThis.document = {
  compatMode: 'CSS1Compat',
  head: { appendChild() {} }, createElement: () => ({dataset:{},style:{},setAttribute(){}}),
  addEventListener() {}, removeEventListener() {}, querySelector() {return null;},
  documentElement: {lang: 'zh-CN', style:{}},
};
window.document=document;

try {
  const primitives = bundle('primitives');
  const react = bundle('react','client.react.js');
  for (const key of ['Modal','Tooltip','IconDataOutlineRegular','IconRefreshOutlineRegular','IconRightUpOutlineRegular']) assert.ok(primitives[key],key);
  const sidebar = 'sidebar.footer.action';
  const modal = 'shell.overlay';
  const row = {kind:'list',scope:'root'};
  for(const [owner,target] of [['sidebar',sidebar],['layout',modal]]) {
    const src = fs.readFileSync(path.join(base,'@deepseek-ai/dsh-client-ui-'+owner+'/lib/client.js'),'utf8');
    assert.ok(src.includes(target));
  }
  let dictionary;
  ctx.provide('locale', { register(_ns,d) { dictionary=d; return ()=>{ dictionary=null; }; } });
  (0,eval)(fs.readFileSync(path.join(process.env.DSH_TEST_PACKAGE || process.cwd(),'lib/client.js'),'utf8'));
  const client=spec.factory(id=>{
    if (id==='react') return react;
    if (id==='@deepseek-ai/dsh-client-ui-primitives/client') return primitives;
    throw Error(id);
  });
  const fiber=await ctx.plugin({name:spec.id, inject:client.inject, apply:client.apply});
  assert.ok(dictionary.zh['panel.title']);
  assert.equal(dictionary.zh['trigger.label'],'TokenReflect');
  assert.equal(dictionary.en['trigger.label'],'TokenReflect');
  assert.equal(registry.entriesOfSlot(sidebar).length,0);
  // Simulate the parent seats arriving after the plugin has mounted.
  ctx.slots.register({name:'root',id:'test-root',children:{[sidebar]:row,[modal]:row}},()=>null);
  assert.equal(registry.entriesOfSlot(sidebar)[0]?.options.id, 'dsh-token-reflect');
  assert.equal(registry.entriesOfSlot(modal)[0]?.options.id, 'dsh-token-reflect-panel');
  const element=react.createElement(client.UsageTrigger,{wide:true,t:k=>k});
  assert.ok(react.isValidElement(element));
  await fiber.dispose();
  assert.equal(registry.entriesOfSlot(sidebar).length,0);
  assert.equal(registry.entriesOfSlot(modal).length,0);
  assert.equal(dictionary,null);
  console.log('PASS  Desktop React '+react.version+', primitives, late SlotRegistry registration and disposal');
} finally { await ctx.fiber.dispose(); }
