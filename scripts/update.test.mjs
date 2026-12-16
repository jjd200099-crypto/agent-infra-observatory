import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extend,loadSample} from './update.mjs';

const fixture = loadSample(readFileSync(new URL('../dist/sample.js',import.meta.url),'utf8'));
const first = fixture.days.at(-2), last = fixture.days.at(-1);
const before = structuredClone(fixture);
before.days.splice(-2);
const source={npm:{},py:{}};
for (const r of before.projects) {
  for (const [k,store,pkg] of [['n',source.npm,r.js],['p',source.py,r.py]]) {
    if(!pkg) continue;
    const [a,b]=r[k].splice(-2);
    store[pkg]={[first]:a,[last]:b};
  }
}
test('two days of public records restore the full snapshot exactly',()=>{
  const {out}=extend(before,source,last);
  assert.deepEqual(out,fixture);
  assert.deepEqual(extend(out,source,last).out,fixture);
});
test('missing day blocks that day and later days, preserving the valid prefix',()=>{
  const incomplete=structuredClone(source);
  delete incomplete.py.supabase[last];
  const kept=extend(before,incomplete,last);
  assert.equal(kept.pending,last);
  assert.equal(kept.out.days.at(-1),first);
  delete incomplete.npm.ai[first];
  assert.deepEqual(extend(before,incomplete,last).out,before);
});
test('zero for one package is valid, an entire silent source is rejected',()=>{
  const zeros=structuredClone(source);
  zeros.npm.ai[first]=0;
  const {out}=extend(before,zeros,last);
  assert.equal(out.projects.find(p=>p.js==='ai').n.at(-2),0);
  for(const days of Object.values(zeros.py))days[first]=0;
  assert.throws(()=>extend(before,zeros,last),/Empty source/);
});
test('broken time axes are rejected before writing',()=>{
  const broken=structuredClone(fixture);
  broken.days[1]=broken.days[0];
  assert.throws(()=>loadSample('window.historyData='+JSON.stringify(broken)+';'));
});
