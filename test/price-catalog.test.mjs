import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogReader, parsePrices, sites } from '../lib/price-catalog.js';

import { configuredModels } from '../lib/model-directory.js';

const headings=['模型','输入','输出','缓存命中','缓存写入（5min）','缓存写入（1h）'];
const ktable=(labels,values)=>'columns:['+labels.map(t=>'{title:`'+t+'`}').join(',')+'],rows:['+
  values.map(([id,...p])=>'[`'+id+'`,'+p.map(n=>'`¥'+n+' / MTok`').join(',')+']').join(',')+']';
const kimi=ktable(headings,[['kimi-k3.1-pro-highspeed','26.00',136,1.3,26,52],['kimi-k3.2',15,90,1,15,30]])+
  ktable(headings.slice(0,4),[['kimi-k2.7-code',6.5,27,1.30]]);
const html=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
const deepseek=html([['模型','deepseek-flash','deepseek-v4-pro'],
  ['百万tokens输入（缓存命中）','空闲时段','0.02元','0.15元'],['高峰时段','0.04元','0.30元'],
  ['百万tokens输入（缓存未命中）','空闲时段','1元','4.5元'],['高峰时段','2元','9元'],
  ['百万tokens输出','空闲时段','4元','13.5元'],['高峰时段','8元','27元']]);
const minimax=html([['模型','输入价格 元/百万 tokens','输出价格 元/百万 tokens','缓存读取 元/百万 tokens'],
  ['MiniMax-M4',5,20,0.3],['MiniMax-M4-Highspeed',10,40,0.6],['MiniMax-M3.1-Flash',1,4,0.10]]);

test('parses current Kimi, DeepSeek and MiniMax CNY table layouts', () => {
  assert.deepEqual(parsePrices('kimi', kimi), [
    { id: 'kimi-k2.7-code', prices: [6.5, 1.3, null, 27], hourWrite: null },
    { id: 'kimi-k3.1-pro-highspeed', prices: [26, 1.3, 26, 136], hourWrite: 52 },
    { id: 'kimi-k3.2', prices: [15, 1, 15, 90], hourWrite: 30 },
  ]);
  assert.deepEqual(parsePrices('deepseek', deepseek), [
    { id: 'deepseek-flash', prices: [1, 0.02, 1, 4], peakPrices: [2, 0.04, 2, 8] },
    { id: 'deepseek-v4-pro', prices: [4.5, 0.15, 4.5, 13.5], peakPrices: [9, 0.3, 9, 27] },
  ]);
  assert.deepEqual(parsePrices('minimax', minimax), [
    { id: 'minimax-m3.1-flash', prices: [1, 0.1, null, 4], hourWrite: null },
    { id: 'minimax-m4', prices: [5, 0.3, null, 20], hourWrite: null },
    { id: 'minimax-m4-highspeed', prices: [10, 0.6, null, 40], hourWrite: null },
  ]);
});

test('rejects changed headers, foreign currencies and incomplete rows', () => {
  assert.throws(() => parsePrices('kimi', kimi.replace('缓存写入（1h）', '缓存写入（2h）')));
  assert.throws(() => parsePrices('kimi', kimi.replace('¥26.00', '$26.00')));
  assert.throws(() => parsePrices('deepseek', deepseek.replace('27元', '')));
  assert.throws(() => parsePrices('minimax', minimax.replace('缓存读取', '缓存写入')));
  assert.throws(() => parsePrices('unknown', kimi));
});

test('reads only fixed public pages, isolates failures and reuses cache', async () => {
  const calls = [];
  const pages = { kimi, deepseek, minimax };
  const reader = createCatalogReader(async (url, init) => {
    calls.push([url, init]);
    const vendor = Object.keys(sites).find(key => sites[key] === url);
    if (vendor === 'minimax') throw Error('temporary failure');
    return new Response(pages[vendor], { status: 200, headers: { 'content-length': String(pages[vendor].length) } });
  });
  const [a, b] = await Promise.all([reader(), reader()]);
  assert.deepEqual(a, b);
  assert.deepEqual(a.failed, ['minimax']);
  assert.deepEqual(Object.keys(a.vendors).sort(), ['deepseek', 'kimi']);
  assert.equal(calls.length, 3);
  for (const [url, init] of calls) {
    assert.ok(Object.values(sites).includes(url));
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
  }
  await reader();
  assert.equal(calls.length, 3);
});

test('column reordering and changing the unit cannot silently reprice models',()=>{
  assert.throws(()=>parsePrices('kimi',kimi.replace('输入','其他币种')));
  assert.throws(()=>parsePrices('kimi',kimi.replace('/ MTok','/ 1K')));
  assert.throws(()=>parsePrices('deepseek',deepseek.replace('deepseek-flash','deepseek-pro')));
  assert.throws(()=>parsePrices('deepseek',deepseek.replace('0.15元','0.15美元')));
  assert.throws(()=>parsePrices('minimax',minimax.replace('元/百万','美元/百万')));
});
test('missing Content-Length is valid, oversized pages fail independently', async ()=>{
  const reader=createCatalogReader(async u=>new Response(u===sites.kimi?kimi:'x'.repeat(2097153)));
  const report=await reader();
  assert.deepEqual(report.failed,['deepseek','minimax']);
  assert.ok(report.vendors.kimi.length);
});
test('the host directory works before the first usage and only exposes safe IDs',async()=>{
  const llm={
    listProviders:()=>[{id:'example'},{id:'offline'},{id:'https://example.invalid'}],
    listModels:async provider=>{
      if(provider!=='example')throw Error('private adapter error');
      return [{provider,id:'Kimi-K3.1-Pro-HighSpeed',name:'private',extra:'private'},
        {provider,id:'Kimi-K3.1-Pro-HighSpeed'}, {provider,id:'https://example.invalid'},
        {provider,id:'sk-test-token'}, {provider:'wrong',id:'other'}];
    },
    discoverModels:()=>assert.fail('draft discovery is not allowed')
  };
  assert.deepEqual(await configuredModels({get:name=>name==='llm'&&llm}),
    {models:[{provider:'example',model:'Kimi-K3.1-Pro-HighSpeed'}],partial:true});
  assert.deepEqual(await configuredModels({get:()=>null}),{models:[],partial:true});
});

test('additional equivalent columns and new supported model rows are discovered',()=>{
  const expanded=deepseek.replace('deepseek-v4-pro</td>','deepseek-v4-pro</td><td>deepseek-future</td>')
    .replaceAll('元</td></tr>', '元</td><td>10元</td></tr>');
  assert.deepEqual(parsePrices('deepseek',expanded).find(r=>r.id==='deepseek-future').prices,[10,10,10,10]);
  assert.ok(parsePrices('kimi',kimi.replace('kimi-k3.2','kimi-k4.0')).some(r=>r.id==='kimi-k4.0'));
});
test('invalid catalogs degrade to history without failing the whole panel', async()=>{
  const llm={listProviders:()=>[{id:'example'}],listModels:()=>({invalid:true})};
  assert.deepEqual(await configuredModels({get:()=>llm}),{models:[],partial:true});
});
