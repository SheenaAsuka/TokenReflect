import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,writeFileSync,mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { zstdCompressSync } from 'node:zlib';
import { scanAllSessions,summarizeUsage,peakAt,localDayKey } from '../lib/usage-history.js';
import { computeUsageHistoryAsync } from '../lib/usage-service.js';
const a='deepseek-account', b='example-gateway', model='deepseek-flash';
const stamp=Date.parse('2026-12-14T01:00:00Z');
const msg=(id,provider,step=1,n=10,time=stamp)=>({time,type:'assistant/message',
  data:{turn:1,step,usage:{inputTokens:n,outputTokens:2},message:{id,source:{provider,model},content:'secret-body'}}});
const header=(provider)=>({type:'request/header',data:{header:{config:{provider,model}}}});
function tree(...groups) {
  const root=mkdtempSync(join(tmpdir(),'dsh-token-reflect-sources-'));
  groups.forEach((rows,i)=>{
    const dir=join(root,String(i));mkdirSync(dir);
    writeFileSync(join(dir,'session.v4.jsonl.zstd'),zstdCompressSync(Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n')),{flag:'wx'});
  });
  return root;
}
const read=(...groups)=>summarizeUsage(scanAllSessions(tree(...groups)),7,true);
test('same model, switched route, explicit response beats the request snapshot',()=>{
  const data=read([header(a),msg('id1',a),msg('id2',b,2,30),header(b),msg('id3',b,3)]);
  assert.deepEqual(data.activity.map(r=>[r.provider,r.tokens]),[[a,12],[b,44]]);
  assert.doesNotMatch(JSON.stringify(data),/secret-body|id1|id2/);
});
test('identical copied message suppressed across different sessions only with matching evidence',async()=>{
  const m=msg('stable-id',a);
  const root=tree([m],[m,msg('other-id',a,2),msg('stable-id',b,3),msg('stable-id',a,4,100),msg('stable-id',a,5,10,stamp+3000)]);
  const result=await computeUsageHistoryAsync(root,7,{history:true});
  assert.equal(result.repeated,1);
  assert.equal(result.activity.reduce((sum,v)=>sum+v.tokens,0),150);
  assert.equal(result.activity.reduce((sum,v)=>sum+v.samples,0),5);
  assert.equal((await computeUsageHistoryAsync(root,7)).activity,undefined);
});
test('an incomplete cache split does not obscure a fully priced call in the same time bucket',()=>{
  const partial=msg('partial',a,2);
  partial.data.usage.totalTokens=20;
  const result=read([msg('known',a,1),partial]);
  assert.equal(result.activity.length,2);
  assert.deepEqual(result.activity.map(r=>r.tokens).sort((x,y)=>x-y),[12,20]);
  assert.equal(result.activity.every(r=>r.samples===1),true);
});
test('missing IDs or a missing source never trigger a guessed merge',()=>{
  const m=msg(undefined,undefined); const r=read([m],[m]);
  assert.equal(r.activity[0].attribution,'unknown');assert.equal(r.activity[0].samples,2);
});
test('request routes are local to each log and retry settles independently',()=>{
  const raw={type:'assistant/attempt',time:stamp,data:{turn:1,step:1,
    stream:[{type:'chunk',chunk:{type:'usage',usage:{inputTokens:17,outputTokens:4}}}]}};
  const data=read([header(a),raw,{type:'llm/retry-started',data:{turn:1,step:1}},
    {type:'request/context',data:{provider:b,model}},raw],[raw]);
  assert.deepEqual(data.activity.map(r=>r.provider).sort(),['',b,a].sort());
  assert.equal(data.activity.filter(r=>r.attribution==='request').length,2);
});
test('zero token attempts and invalid identifiers do not become charges or leak text',()=>{
  const m=msg('x',b);m.data.usage={inputTokens:0,outputTokens:0};
  const r=read([m,msg('id','https://test.invalid?key=private',2)]);
  assert.equal(r.zero,1);assert.equal(r.activity.length,1);
  assert.equal(r.activity[0].provider,'');assert.doesNotMatch(JSON.stringify(r),/private/);
});
test('Beijing cutoff, weekends, holidays and the two peak periods',()=>{
  for (const [clock,yes] of [['08:59',false],['09:00',true],['11:59',true],['12:00',false],['14:00',true],['17:59',true],['18:00',false]]) {
    assert.equal(peakAt(Date.parse('2026-12-14T'+clock+':00+08:00')),yes,clock);
  }
  assert.equal(peakAt(Date.parse('2026-12-13T10:00:00+08:00')),false);
  assert.equal(peakAt(Date.parse('2027-01-01T11:00:00+08:00')),false);
  assert.equal(localDayKey(Date.parse('2026-12-31T16:00:00Z')),'2027-01-01');
});

test('cache-write events stay separate from calls with fully published rates',()=>{
  const first=msg('first',b,1),second=msg('second',b,2);
  first.data.message.source.model=second.data.message.source.model='MiniMax-M4';
  second.data.usage.cacheWriteTokens=5;
  const data=read([first,second]);
  assert.deepEqual(data.activity.map(r=>[r.samples,r.cacheWrite,r.tokens]),[[1,0,12],[1,5,17]]);
});

test('Beijing hourly history uses the same settled events and suppresses cross-session copies',async()=>{
  const day=localDayKey(Date.now());
  const start=Date.parse(day+'T00:00:00+08:00');
  const copy=msg('one',a,1,10,start);
  const root=tree([
    msg('yesterday',a,0,50,start-1),copy,msg('last-ms',b,2,20,start+3599999),
    msg('new-hour',b,3,30,start+3600000),msg('end',a,4,40,start+86399999),
    msg('tomorrow',b,5,60,start+86400000)
  ],[copy]);
  const data=await computeUsageHistoryAsync(root,7,{history:true});
  assert.equal(data.repeated,1);
  assert.equal(data.hourly.date,day);
  assert.deepEqual(data.hourly.rows.map(r=>[r.hour,r.provider,r.tokens]),[[0,a,12],[0,b,22],[1,b,32],[23,a,42]]);
  assert.equal(data.hourly.rows.reduce((n,r)=>n+r.tokens,0),data.today.tokens);
  assert.equal(data.today.tokens,108);
  assert.equal((await computeUsageHistoryAsync(root,7)).hourly,undefined);
  assert.doesNotMatch(JSON.stringify(data.hourly),/secret-body|last-ms|new-hour/);
});
test('hour bins count retry settlements, omit zero use and separate models',()=>{
  const time=Date.parse(localDayKey(Date.now())+'T11:30:00+08:00');
  const zero=msg('zero',a,2,0,time);
  zero.data.usage.outputTokens=0;
  const other=msg('pro',a,3,35,time);
  other.data.message.source.model='deepseek-v4-pro';
  const {hourly}=read([msg('first',a,1,10,time),{type:'llm/retry-started',data:{turn:1,step:1}},
    msg('second',a,1,20,time),zero,other]);
  assert.deepEqual(hourly.rows.map(r=>[r.hour,r.model,r.tokens,r.samples]),[[11,model,34,2],[11,'deepseek-v4-pro',37,1]]);
});
