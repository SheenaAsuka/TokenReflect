import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const state=[], prefs=new Map();
let pointer=0,client;
globalThis.localStorage={getItem:key=>prefs.get(key),setItem:(k,v)=>prefs.set(k,v)};
const react={
  createElement(type,props,...args){
    const p={...props};
    if(args.length) p.children=args.length===1?args[0]:args;
    return typeof type==='function'?type(p):{type,props:p};
  },
  useState(initial){
    const i=pointer++;
    if(i>=state.length)state.push(typeof initial==='function'?initial():initial);
    return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;}];
  },
  useSyncExternalStore:()=>true, useEffect:()=>{},
};
globalThis.window={__ModuleLoader__:{load:({factory})=>{
  client=factory(id=>id==='react'?react:new Proxy({},{get:(_t,k)=>String(k)}));
}}};
(0,eval)(fs.readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'));
const {charge,total,costStr,daysOf,displayRange,heatMetric,heatLevel,sourcesOf,priceTable}=client.usage;
const personal='deepseek-account', pub='example-gateway';
const row={date:'2026-12-14',provider:personal,model:'deepseek-flash',peak:false,input:1000000,
  output:1000000,cacheRead:1000000,cacheWrite:0,tokens:3000000,samples:1,attribution:'message'};
const empty={rates:[],sources:[]};
const sharedCfg=client.usage.freeSharedConfig(empty,{id:pub,label:'公用账户'},'2026-01-01');
const loadFixture=()=>prefs.set('dsh-token-reflect:pricing:v1',JSON.stringify(sharedCfg));
test('a fresh install has no shared account, gateway price or hidden zero-cost assumption',()=>{
  assert.ok(!sourcesOf([row],empty).some(s=>s.id===pub));
  const route={...row,provider:pub};
  assert.equal(sourcesOf([route],empty).find(s=>s.id===pub).group,'其他');
  assert.equal(charge(route,empty),null);
  assert.equal(costStr(total([route],empty)),'待定价');
  assert.equal(client.usage.freeSharedConfig(sharedCfg,{id:pub,label:'x'},'2026-01-01'),null);
  assert.equal(client.usage.freeSharedConfig(empty,{id:personal,label:'x'},'2026-01-01'),null);
  assert.equal(sharedCfg.sources[0].group,'公用');
  assert.equal(costStr(total([route],sharedCfg)),'¥0.00');
  assert.equal(costStr(total([route],sharedCfg).reference),'¥5.02');
});
test('official off-peak and peak pricing works independently per model and route',()=>{
  assert.equal(charge(row,sharedCfg).amount,5020000000000n);
  assert.equal(charge({...row,peak:true},sharedCfg).amount,10040000000000n);
  assert.equal(charge({...row,model:'deepseek-v4-pro',peak:true},sharedCfg).amount,36300000000000n);
  for(const model of ['deepseek-flash','MiniMax-M4','deepseek-v4-pro','DeepSeek-V4.1-Flash-1214']) {
    assert.equal(charge({...row,provider:pub,model,peak:true},sharedCfg).amount,0n);
  }
  assert.equal(charge({...row,model:'other'},sharedCfg),null);
  assert.equal(charge({...row,date:'2026-09-01'},sharedCfg),null);
  assert.equal(charge({...row,provider:'unmapped'},sharedCfg),null);
  assert.equal(charge({...row,tokens:row.tokens+1},sharedCfg),null);
});
test('wrong currency, unknown costs and zero-price days stay separate',()=>{
  const free=total([{...row,provider:pub}],sharedCfg);
  assert.equal(costStr(free),'¥0.00');assert.equal(heatMetric(free,'CNY'),0);
  assert.equal(heatMetric(free,'USD'),null);
  const partial=total([row,{...row,tokens:row.tokens+1}],sharedCfg);
  assert.equal(partial.unpriced,1);
  assert.equal(costStr(partial),'¥5.02 + 待定价');
  const mixed=total([row,{...row,provider:'other'}],sharedCfg);
  assert.equal(mixed.unpriced,1);assert.match(costStr(mixed),/待定价/);
  assert.equal(costStr(total([{...row,provider:''}],sharedCfg)),'待定价');
});
test('dated overrides, source default and per-model priority',()=>{
  const custom={provider:personal,from:'2026-12-15',model:'*',currency:'USD',mode:'custom',prices:[1,2,3,4]};
  const cfg={rates:[custom,{...custom,model:'deepseek-v4-pro',mode:'free'}]};
  const newer={...row,date:'2026-12-15'};
  assert.equal(priceTable(row,cfg).currency,'CNY');
  assert.equal(charge(newer,cfg).amount,7000000000000n);
  assert.equal(charge({...newer,model:'deepseek-v4-pro'},cfg).amount,0n);
  assert.equal(costStr(total([row,newer],cfg)),'¥5.02 / $7.00');
  assert.equal(charge({...newer,cacheWrite:1000000,tokens:4000000},cfg).amount,10000000000000n);
});
test('month navigation handles leap years, boundary dates and unknown vs free',()=>{
  assert.equal(daysOf('2028-02').filter(Boolean).length,29);
  assert.equal(daysOf('2027-02').filter(Boolean).length,28);
  assert.deepEqual(displayRange('7','','','2027-01-01',''),['2026-12-26','2027-01-01']);
  assert.equal(heatLevel(null,1),-1);assert.equal(heatLevel(0,1),0);assert.equal(heatLevel(999,1),5);
  assert.equal(sourcesOf([{...row,provider:pub}],sharedCfg).find(s=>s.id===pub).label,'公用账户');
});
const m4Row = {...row,provider:pub,model:'MiniMax-M4'};
test('M4 costs use mainland list prices regardless of peak or free gateway settings',()=>{
  for (const peak of [true,false]) {
    const stats=total([{...m4Row,peak}],sharedCfg);
    assert.equal(costStr(stats),'¥0.00');
    assert.equal(costStr(stats.shared),'¥0.00');
    assert.equal(costStr(stats.official),'¥25.30');
    assert.equal(costStr(stats.reference),'¥25.30');
    assert.equal(heatMetric(stats,'CNY'),0);
    assert.equal(heatMetric(stats,'ref-CNY'),25.30);
    assert.equal(heatMetric(stats,'ref-USD'),null);
  }
  assert.equal(costStr(total([{...m4Row,model:'minimax-m4-highspeed'}],sharedCfg).official),'¥50.60');
  assert.equal(costStr(total([{...m4Row,model:'MiniMax-M4-vendor'}],sharedCfg).official),'待定价');
});
test('the reference total adds personal spend and public list price exactly once',()=>{
  const flash={...row,provider:pub,peak:true,model:'DeepSeek-V4.1-Flash-1214'};
  const stats=total([row,m4Row,flash],sharedCfg);
  assert.equal(costStr(stats),'¥5.02');
  assert.equal(costStr(stats.personal),'¥5.02');
  assert.equal(costStr(stats.official),'¥35.34');
  assert.equal(costStr(stats.reference),'¥40.36');
  assert.equal(stats.samples,3);
  assert.equal(stats.reference.samples,3);
  assert.equal(stats.reference.costs.CNY,stats.personal.costs.CNY+stats.official.costs.CNY);
  assert.equal(costStr(total([{...flash,model:'deepseek-v4-pro'}],sharedCfg).reference),'¥36.30');
});
test('overriding the gateway price only changes spend, personal overrides affect both totals',()=>{
  const rate={provider:pub,model:'*',from:'2026-12-14',mode:'custom',currency:'CNY',prices:[1,2,0,4]};
  const cfg={...sharedCfg,rates:[...sharedCfg.rates,rate]};
  const before=total([{...m4Row,date:'2026-12-13'}],cfg);
  assert.equal(costStr(before.shared),'¥0.00');
  const onDate=total([row,m4Row],cfg);
  assert.equal(costStr(onDate.shared),'¥7.00');
  assert.equal(costStr(onDate),'¥12.02');
  assert.equal(costStr(onDate.reference),'¥30.32');
  const mixed=total([row,m4Row],{sources:sharedCfg.sources,rates:[rate,{...rate,provider:personal,currency:'USD'}]});
  assert.equal(costStr(mixed),'¥7.00 / $7.00');
  assert.equal(costStr(mixed.reference),'¥25.30 / $7.00');
  assert.equal(heatMetric(mixed,'ref-CNY'),25.3);
  assert.equal(heatMetric(mixed,'ref-USD'),7);
});
test('unpriced public usage is distinct from free spend and never removes known costs',()=>{
  const uncommon={...m4Row,model:'unknown',samples:2};
  const incomplete={...m4Row,tokens:row.tokens+1};
  const writes={...m4Row,tokens:row.tokens+10,cacheWrite:10};
  const stats=total([row,m4Row,uncommon,incomplete,writes],sharedCfg);
  assert.equal(stats.unpriced,0);
  assert.equal(stats.official.unpriced,4);
  assert.equal(costStr(stats.shared),'¥0.00');
  assert.equal(costStr(stats.reference),'¥30.32 + 待定价');
  assert.equal(heatMetric(total([uncommon],sharedCfg),'ref-CNY'),null);
  assert.equal(costStr(total([],sharedCfg).reference),'—');
  assert.equal(costStr(total([{...m4Row,model:'deepseek-flash',date:'2026-09-01'}],sharedCfg).reference),'待定价');
});
test('group membership controls the reference scope, configured rates stay bound to provider',()=>{
  const gateway={...m4Row,provider:'second'};
  const cfg={sources:[{id:'second',group:'公用',label:'共享'}],rates:[]};
  const other=total([gateway],sharedCfg);
  assert.equal(other.other.samples,1);
  assert.equal(other.reference.samples,0);
  assert.equal(heatMetric(other,'ref-CNY'),null);
  const stats=total([gateway,row,{...row,provider:''}],cfg);
  assert.equal(stats.other.samples,1);
  assert.equal(stats.unpriced,2);
  assert.equal(costStr(stats.reference),'¥30.32');
  assert.equal(costStr(stats.shared),'待定价');
  assert.equal(total([m4Row],{sources:[{id:pub,group:'其他'}],rates:sharedCfg.rates}).costs.CNY,0n);
});
test('sub-cent precision survives grouping by source, model and date',()=>{
  const sample={...m4Row,input:0,cacheRead:1,tokens:1,output:0};
  const rows=[sample,{...sample,date:'2026-12-15'},{...sample,provider:personal,model:'deepseek-flash'}];
  const overall=total(rows,sharedCfg);
  assert.equal(overall.reference.costs.CNY,620000n);
  assert.equal(overall.costs.CNY,20000n);
  for (const k of ['provider','date','model']) {
    const grouped=client.usage.summarizeBy(rows,r=>r[k],sharedCfg);
    assert.equal(grouped.reduce((n,g)=>n+g.stats.reference.costs.CNY,0n),overall.reference.costs.CNY);
  }
});
function walk(node) {
  if (Array.isArray(node)) return node.flatMap(walk);
  if (!node || typeof node!=='object')return [];
  return [node,...Object.values(node.props||{}).flatMap(walk)];
}
test('filters, calendar drill-down, aliases and zero-rate edits on the delivered client',()=>{
  const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
  loadFixture();
  const rows=[{...row,date:today},{...row,date:today,provider:pub}];
  state.push({usage:{activity:rows},balance:{ok:false},generatedAt:Date.now()});
  function render(){pointer=0;return client.UsagePanel({t:x=>x});}
  const node=pred=>{ const n=walk(render()).find(pred); assert.ok(n,String(pred));return n.props; };
  const change=(label,value)=>node(n=>n.props?.['aria-label']===label).onChange({target:{value}});
  const click=label=>node(n=>n.props?.children===label && n.type==='button').onClick();
  assert.match(JSON.stringify(render()),/6,000,000 tokens/);
  for(const label of ['参考总费用','公用账户官方参考','个人账户费用','¥10.04','公用预计支出 ¥0.00'])
    assert.ok(JSON.stringify(render()).includes(label),label);
  change('来源或分组','p:example-gateway');
  assert.match(JSON.stringify(render()),/3,000,000 tokens/);
  assert.match(JSON.stringify(render()),/¥0.00/);
  click('消耗日历');change('日历指标','CNY');
  const cell=node(n=>n.props?.title?.startsWith(today+' · '));
  assert.match(cell.className,/dsh-token-reflect-ui-level0/);cell.onClick();
  assert.match(JSON.stringify(render()),/3,000,000 Token/);
  change('日历指标','ref-CNY');
  const ref=node(n=>n.props?.title?.startsWith(today+' · '));
  assert.match(ref.className,/dsh-token-reflect-ui-level5/);
  assert.ok(ref.title.includes('参考费用 ¥5.02 · 预计支出 ¥0.00'));
  assert.ok(JSON.stringify(render()).includes('公用账户官方参考'));
  click('来源与费率');
  assert.match(JSON.stringify(render()),/MiniMax M4/);
  node(n=>n.type==='input'&&n.props.maxLength===32).onChange({target:{value:'办公账号'}});
  click('保存名称与分组');assert.match([...prefs.values()][0],/办公账号/);
  change('计费方式','free');click('保存费率');
  assert.equal(JSON.parse([...prefs.values()][0]).rates[0].mode,'free');
  click('用量总览');click('模型明细');
  assert.match(JSON.stringify(render()),/办公账号/);
});

test('hourly chart has 24 slots with zeros, model filters and per-provider stacks',()=>{
  const bins=client.usage.hourlyBins([{hour:1,provider:pub,tokens:70,samples:1},
    {hour:1,provider:personal,tokens:20,samples:1},{hour:23,provider:personal,tokens:100,samples:4}]);
  assert.equal(bins.length,24);
  assert.equal(bins[0].tokens,0);
  assert.equal(bins[1].tokens,90);
  assert.equal(bins[1].values.get(pub),70);
  assert.equal(bins[23].samples,4);
  assert.equal(client.usage.hourlyBins([]).length,24);
});
test('Today shows hourly totals, selected-hour detail and a daily alternative',()=>{
  state.length=0;prefs.clear();loadFixture();
  const date=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const rows=[{...row,date},{...m4Row,date}];
  const hours=rows.map(({provider,model,tokens,samples})=>({hour:0,provider,model,tokens,samples}));
  state.push({usage:{activity:rows,hourly:{date,rows:hours}},balance:{ok:false},generatedAt:Date.now()});
  function render(){pointer=0;return client.UsagePanel({t:x=>x});}
  const node=pred=>{const n=walk(render()).find(pred);assert.ok(n,String(pred));return n.props;};
  const change=(label,value)=>node(n=>n.props?.['aria-label']===label).onChange({target:{value}});
  const click=label=>node(n=>n.type==='button' && n.props?.children===label).onClick();
  assert.doesNotMatch(JSON.stringify(render()),/今日每小时用量/);
  click('今天');
  assert.match(JSON.stringify(render()),/今日每小时用量/);
  assert.match(JSON.stringify(render()),/查看今日合计柱状图/);
  const hourly=()=>walk(render()).filter(n=>n.type==='button' && /^\d\d:00–/.test(n.props?.title));
  assert.equal(hourly().length,24);
  assert.match(hourly()[0].props.title,/6,000,000 Token · 2 次/);
  hourly()[0].props.onClick();
  assert.match(JSON.stringify(render()),/选中时段 · 00:00–01:00/);
  change('模型筛选','MiniMax-M4');
  assert.match(hourly()[0].props.title,/3,000,000 Token · 1 次 · 公用账户/);
  change('来源或分组','g:个人');
  assert.match(hourly()[0].props.title,/3,000,000 Token · 1 次 · 个人账户/);
  assert.doesNotMatch(hourly()[0].props.title,/公用账户/);
  state[0].usage.hourly.date='2000-01-01';
  assert.match(JSON.stringify(render()),/尚未同步/);
  click('7 天');
  assert.doesNotMatch(JSON.stringify(render()),/今日每小时用量/);
});

test('free public setup starts at the first recorded day and keeps list prices visible',()=>{
  state.length=0;prefs.clear();
  const date=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const rows=[{...m4Row,date:'2026-01-02'},{...m4Row,date}];
  state.push({usage:{activity:rows},balance:null,generatedAt:Date.now()});
  function render(){pointer=0;return client.UsagePanel({t:x=>x});}
  const click=text=>{
    const found=walk(render()).find(n=>n.type==='button' && n.props?.children===text);
    assert.ok(found,text); found.props.onClick();
  };
  assert.match(JSON.stringify(render()),/待定价/);
  assert.match(JSON.stringify(render()),/查询 DeepSeek 余额/);
  click('来源与费率');click('设为公用免费来源');
  const saved=JSON.parse([...prefs.values()][0]);
  assert.equal(saved.rates[0].from,'2026-01-02');
  assert.equal(saved.rates[0].provider,pub);
  assert.equal(saved.sources[0].group,'公用');
  click('用量总览');
  assert.match(JSON.stringify(render()),/公用预计支出 ¥0.00/);
  assert.match(JSON.stringify(render()),/¥25.30/);
});

test('TokenReflect keeps its preferences and CSS isolated from other plugins',()=>{
  const src=fs.readFileSync(new URL('../lib/client.js', import.meta.url),'utf8');
  assert.ok(src.includes("const CONFIG_KEY = 'dsh-token-reflect:pricing:v1'"));
  assert.ok(src.includes('const NS = "dshTokenReflect"'));
  assert.ok(src.includes('/api/dsh-token-reflect/stats?'));
  assert.doesNotMatch(src,/\.(?:du|dshu)-[a-z]/);
});
