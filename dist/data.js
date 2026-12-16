"use strict";
const reportURL='https://mp.weixin.qq.com/s/6x7I2l8TNi99w0YVkmZ0SA';
const npmURL='https://api.npmjs.org/downloads/';
const ckURL='https://sql-clickhouse.clickhouse.com/?user=demo&query=';
const baseEnd='2026-12-04', dayMS=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
const shift=(d,n)=>iso(Date.parse(d)+n*dayMS);
const add=vs=>vs.reduce((s,v)=>s+v,0);
const percentage=(now,old)=>old>0?(now/old-1)*100:null;
const mix=(a,b)=>a==null||b==null?null:a+b;
const historyRows=historyData;
function validNumber(v){return Number.isSafeInteger(v)&&v>=0}
function series(proj,registry='total'){
 if(registry==='npm')return proj.n||null;
 if(registry==='pypi')return proj.p||null;
 return (proj.n||proj.p).map((d,i)=>mix(proj.js?proj.n[i]:0,proj.py?proj.p[i]:0));
}
function findProject(name){return (live()?historyRows:historyData).projects.find(r=>r.name===name)}
function calc(p,end,registry){
 const values=series(p,registry);
 if(!values)return null;
 const seq=values.slice(end-55,end+1);
 if(seq.length!==56||seq.includes(null))return null;
 const total=add(seq.slice(-28)),prev=add(seq.slice(0,28));
 return {name:p.name,id:p.id,v:total/1e4,g:percentage(total,prev),d:(total-prev)/1e4,prev:prev/1e4,
  js:p.js,py:p.py,spike:Math.max(...seq.slice(-28))>total*.35};
}
function rank(rows){return rows.map((r,i)=>({...r,rank:i+1}))}
function byV(a,b){return b.v-a.v}
const original=(()=>{
 const table={};
 for(const k of ['top','fast','adds','down'])table[k]=rank(issue[k].map(([name,id,v,g,d])=>({name,id,v,g,d})));
 const projects=new Map();
 table.cats=rank(issue.cats.map(c=>{
  const rows=rank(c.rows.map(([name,v,g])=>({name,v,g,id:c.id})));
  rows.forEach(r=>projects.set(r.name,r));
  return {...c,rows};
 }));
 for(const k of ['fast','adds','down'])for(const r of table[k])projects.set(r.name,{...projects.get(r.name),...r});
 table.orgs=rank(issue.orgs.map(([name,v,g,parts])=>({name,v,g,parts})));
 return {...table,all:[...projects.values()],v:add(table.cats.map(c=>c.v)),g:11,count:707,end:baseEnd};
})();
function rolling(date,registry='total'){
 const end=historyRows.days.indexOf(date);
 const combined=historyRows.projects.map(p=>calc(p,end,registry)).filter(Boolean);
 const all=combined.filter(p=>p.id).sort(byV);
 function aggregate(rows){
  const v=add(rows.map(r=>r.v)),prev=add(rows.map(r=>r.prev));
  return {v,prev,g:percentage(v,prev),d:v-prev};
 }
 const cats=rank(issue.cats.map(({id,name})=>{
  const rows=rank(all.filter(p=>p.id===id));
  return {name,id,rows,count:rows.length,lead:rows[0]?.name,...aggregate(rows)};
 }).filter(c=>c.count).sort(byV));
 const orgs=rank(original.orgs.map(({name,parts})=>{
  const rows=combined.filter(p=>parts.includes(p.name));
  return {name,parts:rows.map(p=>p.name),listed:parts.length,...aggregate(rows)};
 }).filter(o=>o.parts.length).sort(byV));
 const ten=arr=>rank(arr.slice(0,10));
 return {end:date,cats,all,orgs,top:rank(all.slice(0,50)),count:all.length,...aggregate(all),
  fast:ten(all.filter(r=>r.v>=28&&r.g>0&&!r.spike).sort((a,b)=>b.g-a.g)),
  adds:ten(all.filter(r=>r.d>0).sort((a,b)=>b.d-a.d)),
  down:ten(all.filter(r=>r.prev>=28&&r.g!=null&&r.g<0).sort((a,b)=>a.g-b.g))};
}
function pyUrl(packages,start,end){
 if(!packages.every(p=>/^[a-z0-9-]+$/.test(p)))throw Error('包名异常');
 return ckURL+encodeURIComponent("SELECT project,date,sum(count) FROM pypi.pypi_downloads_per_day WHERE date BETWEEN '"+start+"' AND '"+end+"' AND project IN ("+packages.map(n=>"'"+n+"'").join(',')+") GROUP BY project,date ORDER BY project,date FORMAT TSV");
}
