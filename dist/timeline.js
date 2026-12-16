"use strict";
// The published issue stays fixed. The scheduled job appends complete UTC dates to the sample.
function joinArchive(registry='total'){
 const start=past.days[0]||historyData.days[0];
 const length=Math.round((Date.parse(historyRows.days.at(-1))-Date.parse(start))/dayMS)+1;
 const days=Array.from({length},(_,i)=>shift(start,i));
 const projects=new Map(), orgs=new Map();
 function merge(p,key,i){
  if(!p[key])return null;
  const values=Array(length).fill(null);
  function copy(offset,entries){if(entries)for(let k=0;k<entries.length;k++)values[offset+k]=entries[k]}
  copy(0,past.records[p.name]?.[key]);
  copy(days.indexOf(historyRows.days[0]),p[key]);
  return values;
 }
 historyRows.projects.forEach((p,i)=>{
  const item={...p,n:merge(p,'n',i),p:merge(p,'p',i)};
  const values=series(item,registry);
  item.untracked=!values;
  item.values=values||Array(length).fill(null);
  projects.set(item.name,item);
 });
 for(const org of original.orgs){
  const rows=org.parts.map(name=>projects.get(name)).filter(p=>!p.untracked);
  orgs.set(org.name,{name:org.name,parts:org.parts,untracked:!rows.length,
   values:days.map((_,i)=>completeSum(rows.map(p=>p.values[i])))});
 }
 return {days,projects,orgs};
}
function completeSum(vals){
 return vals.length&&vals.every(validNumber)?add(vals):null;
}
// Compare a fixed selection. Missing observations never shrink the denominator.
function groupShares(rows){
 if(rows.length<2||rows.some(r=>r.item.untracked))return false;
 const total=completeSum(rows.map(r=>r.total)),before=completeSum(rows.map(r=>r.before));
 const daily=rows[0].current.map((_,i)=>completeSum(rows.map(r=>r.current[i])));
 for(const r of rows){
  r.share=daily.map((sum,i)=>sum>0?r.current[i]/sum*100:null);
  r.periodShare=total>0?r.total/total*100:null;
  r.shareChange=before>0&&total>0?r.periodShare-r.before/before*100:null;
 }
 return daily.some(sum=>sum>0);
}
function compareValues(item,first,last){
 const length=last-first+1;
 if(first<0||last>=item.values.length||length<1)throw RangeError('时间范围超出记录');
 const current=item.values.slice(first,last+1);
 const previous=current.map((_,i)=>item.values[first+i-length]??null);
 const total=completeSum(current),before=completeSum(previous);
 const diff=current.map((v,i)=>v==null||previous[i]==null?null:v-previous[i]);
 let accumulated=0;
 const cumulative=diff.map(d=>accumulated=accumulated==null||d==null?null:accumulated+d);
 const net=total==null||before==null?null:total-before;
 const growth=net==null?null:percentage(total,before);
 return {name:item.name,id:item.id,item,current,previous,diff,cumulative,total,before,net,growth};
}
function sortKnown(rows,key,direction=-1){
 return [...rows].sort((a,b)=>a[key]==null?(b[key]==null?0:1):b[key]==null?-1:(a[key]-b[key])*direction);
}

const trendDays=180;
function weekMean(values,index){
 if(index<6||index>=values.length)return null;
 const total=completeSum(values.slice(index-6,index+1));
 return total==null?null:total/7;
}
function leaderTrend(values,last){
 return Array.from({length:trendDays},(_,i)=>weekMean(values,last-trendDays+1+i));
}
function tracePath(arr,x,y){
 let d='',started=false;
 arr.forEach((v,i)=>{
  if(v==null){started=false;return}
  d+=(started?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2);started=true;
 });
 return d;
}
