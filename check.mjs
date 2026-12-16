import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {strict as assert} from 'node:assert';
const context={window:{},console,assert};
context.window=context;
for(const file of ['issue','marks','sample','data']) runInNewContext(readFileSync('dist/'+file+'.js','utf8'),context);
runInNewContext(`
const base=rolling(baseEnd);
assert.equal(base.count,198);
assert.equal(original.all.length,198);
assert.equal(base.cats.length,27);
assert.equal(add(original.cats.map(c=>c.count)),707);
assert.equal(original.top.length,50);
assert.equal(original.orgs.length,10);
assert.equal(historyData.projects.length,208);
for(const s of historyData.projects){
 for(const side of ['n','p'])if(s[side]){
  assert.equal(s[side].length,historyRows.days.length);
  assert(s[side].every(validNumber));
 }
}
for(const k of ['all','orgs','top','fast','adds','down']){
 for(const r of original[k]){
 const s=(k==='orgs'?base.orgs:base.all).find(x=>x.name===r.name);
 assert(s,r.name);
 assert.equal(Math.round(s.v),r.v,r.name);
 assert(Math.abs(s.g-r.g)<.50001,r.name);
 if(r.d!=null)assert.equal(Math.round(s.d),r.d);
 assert(marks[r.name],r.name);
 }
}
for(const day of historyData.days.slice(-10)){
 const report=rolling(day);
 assert.equal(report.count,198);
 assert.equal(report.orgs.length,10);
 assert.equal(report.cats.length,27);
 assert.equal(report.top.length,50);
 assert(Math.abs(add(report.cats.map(c=>c.v))-report.v)<.001);
}
const q=rolling(historyData.days.at(-1));
console.log(q.end,q.v,q.g,q.top.slice(0,3).map(p=>[p.name,p.v,p.g]));
console.log('Matched all 198 project rows, 10 parent totals and 27 category leaders');
for(const c of original.cats)assert.equal(base.cats.find(x=>x.id===c.id).lead,c.lead)
`,context)
for(const file of ['past','timeline'])runInNewContext(readFileSync('dist/'+file+'.js','utf8'),context);
context.reference=[["Vercel AI SDK","2026-12-14",7,50647060,50110699,536361],["LangChain","2026-12-14",7,47755857,42899667,4856190],["Claude Agent SDK","2026-12-14",7,32662897,32069280,593617],["Supabase","2026-12-14",7,77861623,76643260,1218363],["Prisma","2026-12-14",7,25869087,25899036,-29949],["ClickHouse","2026-12-14",7,14860420,14276481,583939],["Hugging Face","2026-12-14",7,79358469,78873721,484748],["Vercel AI SDK","2026-12-14",28,191460144,176153340,15306804],["LangChain","2026-12-14",28,172467020,162655877,9811143],["Claude Agent SDK","2026-12-14",28,124104308,107288461,16815847],["Supabase","2026-12-14",28,299014941,280922636,18092305],["Prisma","2026-12-14",28,98280495,97497986,782509],["ClickHouse","2026-12-14",28,54824485,50869520,3954965],["Hugging Face","2026-12-14",28,302241470,275631098,26610372],["Vercel AI SDK","2026-12-04",7,48390104,43201794,5188310],["LangChain","2026-12-04",7,40934309,40485679,448630],["Claude Agent SDK","2026-12-04",7,31408451,28711780,2696671],["Supabase","2026-12-04",7,74168449,71073179,3095270],["Prisma","2026-12-04",7,25047466,22562129,2485337],["ClickHouse","2026-12-04",7,13864430,12175098,1689332],["Hugging Face","2026-12-04",7,77400655,71416413,5984242],["Vercel AI SDK","2026-12-04",28,185416120,167673288,17742832],["LangChain","2026-12-04",28,162562103,163875931,-1313828],["Claude Agent SDK","2026-12-04",28,118792849,99956455,18836394],["Supabase","2026-12-04",28,300449226,238030228,62418998],["Prisma","2026-12-04",28,96893331,94997265,1896066],["ClickHouse","2026-12-04",28,51899807,49771664,2128143],["Hugging Face","2026-12-04",28,289348697,266347515,23001182]];
runInNewContext(`
const {days,projects,orgs}=joinArchive();
assert(days.length>=365);
assert.equal(projects.size,208);
assert.equal(orgs.size,10);
for(const report of [original,rolling(historyData.days[55]),rolling(days.at(-1))]){
 const last=days.indexOf(report.end);
 for(const {lead} of report.cats){
  const values=projects.get(lead).values;
  const line=leaderTrend(values,last);
  assert.equal(line.length,180);
  for(const i of [0,89,179]){
   const end=last-179+i,week=completeSum(values.slice(end-6,end+1));
   assert.equal(line[i],week==null?null:week/7,lead+' on '+days[end]);
  }
  assert(line.some(Number.isFinite),lead);
 }
}
assert.equal(weekMean([0,0,0,0,0,0,0],6),0);
assert.equal(weekMean([0,0,null,0,0,0,0],6),null);
assert.equal(weekMean([2,2,2,2,2,2],5),null);
assert.equal(tracePath([1,null,3],i=>i,y=>y),'M0.00 1.00M2.00 3.00');
console.log('Validated 180-day leader trends and gaps.');
for(const [name,end,length,total,before,net] of reference){
 const i=days.indexOf(end);
 const check=compareValues(projects.get(name),i-length+1,i);
 assert.equal(check.total,total);assert.equal(check.before,before);assert.equal(check.net,net);
 assert.equal(check.cumulative.at(-1),net);
}
for(const r of [...projects.values(),...orgs.values()]){
 for(const count of [1,7,28,90,180,365]){
  const q=compareValues(r,days.length-count,days.length-1);
  assert.equal(q.current.length,count);
  assert.equal(q.previous.length,count);
  assert.equal(q.net,q.cumulative.at(-1));
  if(count===365&&days.length<730)assert.equal(q.net,null);
  if(q.net!=null)assert.equal(q.total-q.before,q.net);
 }
}
assert.equal(compareValues({values:[0,0,1,2]},2,3).growth,null);
assert.equal(compareValues({values:[0,null,1,2]},2,3).net,null);
console.log('Validated reference comparisons, full history, and missing periods.');
`,context);
