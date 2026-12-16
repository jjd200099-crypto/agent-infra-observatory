import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {collect} from './collect.mjs';

import {loadSample} from './update.mjs';
const options = {start:'2026-11-07',end:'2026-11-09',delayMs:0};
const sample = (name, values=[1,2,0]) => ({package:name,downloads:values.map((downloads,i)=>({day:'2026-11-0'+(i+7),downloads}))});
const run = (projects, fetchImpl, params={}) => collect({...options,projects,fetchImpl,...params});
const json = body => Response.json(body);
const stubNpm = url => {
  const group=url.split('/').slice(6).join('/').split(',');
  return json(group.length===1?sample(group[0]):Object.fromEntries(group.map(n=>[n,sample(n)])));
};
test('full 208 project fixture, deduplication, scoped and unscoped batching',async()=>{
  let f=fs.readFileSync(new URL('../dist/sample.js',import.meta.url),'utf8');
  const projects=loadSample(f).projects;
  let js=0, py=0;
  const data=await run([...projects,...projects],async(url, init)=>{
    assert.ok(init.signal instanceof AbortSignal);
    const u=new URL(url);
    if(u.host==='api.npmjs.org'){
      js++;
      const group=u.pathname.split('/').slice(4).join('/').split(',');
      assert.ok(group.length<=55);
      if(group.some(s=>s.startsWith('@'))) assert.equal(group.length,1);
      return stubNpm(url);
    }
    assert.equal(u.host,'sql-clickhouse.clickhouse.com');py++;
    const sql=u.searchParams.get('query');
    const names=sql.match(/ IN \((.+)\) GROUP BY/)[1].replaceAll("'","").split(',');
    assert.ok(names.length<=50);
    return new Response(names.map(n=>n+'\t2026-11-07\t7\n').join(''));
  });
  assert.equal(js,107);assert.equal(py,4);
  assert.equal(Object.keys(data.npm).length,173);
  assert.equal(Object.keys(data.py).length,156);
  assert.equal(data.npm['@supabase/supabase-js']['2026-11-09'],0);
  assert.equal(data.py.supabase['2026-11-07'],7);
  assert.equal(data.py.supabase['2026-11-08'],undefined);
});
test('unknown days are absent and zeroes retained, no stale cross-call state',async()=>{
 const projects=[{js:'ai',py:'Lib_Name'},{js:'other',py:'lib-name'},{js:'none'}];
 const actual=await run(projects,async url=>{
   if(url.includes('clickhouse'))return new Response('lib-name\t2026-11-07\t0\r\n');
   return json({ai:sample('ai',[0,null,2]),other:null});
 });
 assert.deepEqual(actual,{npm:{ai:{'2026-11-07':0,'2026-11-09':2},other:{},none:{}},py:{Lib_Name:{'2026-11-07':0},'lib-name':{'2026-11-07':0}}});
 assert.deepEqual(await run([{py:'Lib_Name'}],()=>new Response('')),{npm:{},py:{Lib_Name:{}}});
});
test('429, 503, network timeout and interrupted body recover with bounded retries',async()=>{
 let attempts=0;
 const value=await run([{js:'ai'}],async()=>{
   attempts++;
   if(attempts===1)return new Response('Rate limited',{status:429,headers:{'Retry-After':'0'}});
   if(attempts===2)return new Response('Temporary',{status:503});
   if(attempts===3)throw new DOMException('timed out','TimeoutError');
   if(attempts===4)return new Response('{');
   return json(sample('ai'));
 });
 assert.equal(attempts,5);
 assert.equal(value.npm.ai['2026-11-09'],0);
});
test('rejects permanent HTTP errors and caps repeated failures',async()=>{
 for(const [status,expected] of [[403,1],[404,1],[500,5],[429,5]]){
  let tries=0;
  await assert.rejects(run([{js:'ai'}],()=>{tries++;return new Response('',{status})}),new RegExp('HTTP '+status));
  assert.equal(tries,expected);
 }
 await assert.rejects(run([{py:'ai'}],()=>new Response('',{status:429,headers:{'Retry-After':'9999'}})),/HTTP 429/);
});
test('invalid inputs fail before any request',async()=>{
 let sends=0;
 for (const bad of [{start:'2026-02-31'},{end:'not a date'},{end:'2026-11-05'},{delayMs:-20},{projects:[{py:"a') OR true"}]},{projects:[{js:'a,b'}]},{projects:[{js:'@bad/..'}]}]) {
  await assert.rejects(run([],()=>{sends++},bad),/Invalid/);
 }
 assert.equal(sends,0);
});
test('wrong package, invalid days, duplicate rows and invalid amounts fail closed',async()=>{
 for(const body of [
   sample('other'),sample('ai',[-1]),sample('ai',[1.2]),sample('ai',['1']),
   {package:'ai',downloads:[{day:'2026-11-10',downloads:10}]},
   {package:'ai',downloads:Array(2).fill({day:'2026-11-07',downloads:10})}
 ])await assert.rejects(run([{js:'ai'}],()=>json(body)),/npm/);
 for(const tsv of ['ai\t2026-11-07\t-2','ai\t2026-11-07\t','ai\t2026-11-10\t1','x\t2026-11-07\t2','ai\t2026-11-07\t2\nai\t2026-11-07\t3','Code: 241']) {
    await assert.rejects(run([{py:'ai'}],()=>new Response(tsv)),/ClickPy/);
 }
});
test('long requests are split into non-overlapping inclusive segments',async()=>{
 const calls=[];
 await run([{js:'ai'}],async url=>{calls.push(url);return json(sample('ai',[]))},{start:'2025-01-01',end:'2026-01-01'});
 assert.equal(calls.length,2);
 assert.ok(calls[0].includes('2025-01-01:2025-12-31'));
 assert.ok(calls[1].includes('2026-01-01:2026-01-01'));
});
