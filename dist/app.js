"use strict";
const registryNames={total:'总量',npm:'npm',pypi:'PyPI'};
const normalizeRegistry=value=>Object.hasOwn(registryNames,value)?value:'total';
const boardRegistry=()=>normalizeRegistry(new URLSearchParams(location.search).get('source'));
let registry=boardRegistry(),timeline=joinArchive(registry);
const registryName=()=>registryNames[registry];
function registryTabs(){
 return '<div class="registryTabs" role="group" aria-label="下载来源">'+Object.entries(registryNames).map(([key,name])=>
  `<button type="button" data-registry="${key}" aria-pressed="${registry===key}">${name}</button>`).join('')+'</div>';
}
function boardAddress(hash=''){
 const url=new URL(location.href);
 url.hash=hash;
 if(registry==='total')url.searchParams.delete('source');else url.searchParams.set('source',registry);
 return url.pathname+url.search+url.hash;
}
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16.2 16.2 5 5"/>',
 book:'<path d="M12 6C9 3.8 5.3 3.6 2 4.6v14a13 13 0 0110 1.4 13 13 0 0110-1.4v-14c-3.5-1-7.3-.7-10 1.4Zm0 0v14"/>',
 date:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18M7.5 14h1m3 0h1m3 0h1m-9 3h1m3 0h1"/>',
 download:'<path d="M12 3v12M7.5 10.5l4.5 4.6 4.5-4.6M4 15v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>',
 right:'<path d="m9 6 6 6-6 6"/>', left:'<path d="m15 6-6 6 6 6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
 sort:'<path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4v.2"/>',
 refresh:'<path d="M20 10a8 8 0 0 0-13.6-4L3 10m0-6v6h6m-5 4a8 8 0 0 0 13.6 4l3.4-4m0 6v-6h-6"/>',
 grid:'<rect x="3" y="3" width="7.3" height="9.3" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="3" y="16" width="7.3" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/>',
 trend:'<path d="M3 18 9 11l4 3 8-9m-6 0h6v6"/>',
};
const icon=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
$$('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
const dec=(v,d=0)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sign=v=>v>0?'+':v<0?'−':'';
const change=(v,prec=0)=>v==null?'—':sign(+v.toFixed(prec))+dec(Math.abs(v),prec)+'%';
const delta=(v,prec=0,pill=false)=>'<span class="delta '+(v==null||!+v.toFixed(prec)?'flat':v>0?'pos':'neg')+(pill?' pill':'')+'">'+(v!=null&&+v.toFixed(prec)?'<i class="triangle"></i>':'')+change(v,prec)+'</span>';
const pct=v=>v>0&&v<.05?'&lt;0.1%':dec(v,1)+'%';
const compact=v=>v>=10000?dec(v/1e4,2)+' 亿':dec(v,v<10?2:0)+' 万';
const fmtDate=d=>d.replaceAll('-','.');
function range(end,len=28){
 const start=shift(end,1-len);
 return fmtDate(start)+' – '+fmtDate(end).slice(start.slice(0,4)===end.slice(0,4)?5:0);
}
const latest=()=>historyRows.days.at(-1);
function logo(name){
 const src=marks[name]||marks[['Vercel','OpenAI','Claude','Microsoft','Cloudflare'].find(k=>name.startsWith(k+' '))];
 return src?'<img class="logo" src="'+esc(src)+'" alt="" loading="lazy">':'<span class="monoLogo" style="--h:'+((name.charCodeAt(0)*31+name.length*69)%360)+'">'+esc(name.charAt(0).toUpperCase())+'</span>';
}
const nav=[['cats','全赛道排行'],['top','总榜 Top 50'],['orgs','母公司'],['fast','增速榜'],['adds','增量榜'],['down','下滑榜'],['sector','各赛道榜单']];
let mode='live',tab='cats',sector=1,period=latest(),report=rolling(latest(),registry),sortBy='',direction=-1,refreshing=false;
let live=()=>mode==='live';
const cat=id=>issue.cats[id-1].name;
const category=id=>report.cats.find(c=>c.id===id);
function sectorOptions(){
 const missing=issue.cats.filter(c=>!category(c.id)).map(c=>({id:c.id,name:c.name,count:0,rows:[]}));
 return [...report.cats,...missing];
}
const sampled=()=>live()||registry!=='total';
function updateReport(){
 report=sampled()?rolling(live()?period:baseEnd,registry):original;
}
function setMode(value){
 mode=value;
 updateReport();sortBy='';render();
}
function setRegistry(value){
 const next=normalizeRegistry(value);
 if(next===registry)return;
 registry=next;
 timeline=joinArchive(registry);
 updateReport();
}
function switchRegistry(value){
 if(value===registry)return;
 hideTip();
 setRegistry(value);
 if(detail){
  changeDetail();
 }else{
  history.replaceState(history.state,'',boardAddress(location.hash));
  render();
 }
 $('main:not([hidden]) [data-registry="'+registry+'"]')?.focus({preventScroll:true});
}
function render(){
 $$('#modes button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.mode===mode)));
 $('#period').innerHTML=registryTabs()+(live()?'<button data-action="calendar" class="btn">'+icon('date',17)+range(period)+icon('down',15)+'</button><button data-action="refresh" class="btn" title="检查数据更新" aria-label="检查数据更新" '+(refreshing?'disabled':'')+'>'+icon('refresh',17)+'</button>':'<div class="stamp">'+icon('date',18)+range(report.end)+'</div><div class="comparison">对比 '+range(shift(report.end,-28))+'</div>');
 $('#summary').innerHTML='<div class="stats"><div class="statlabel">28 天 '+(registry==='total'?'SDK':registryName())+' 下载量 <button class="help" data-action="method" aria-label="下载量定义">'+icon('info',16)+'</button></div><div class="primary"><b>'+dec(report.v/1e4,2)+'</b><strong>亿次</strong>'+delta(report.g,sampled()?1:0,true)+'</div><div class="substats"><div><div class="statlabel">覆盖赛道</div><b>'+report.cats.length+'</b><span>个</span></div><div><div class="statlabel">'+(sampled()?'可复算项目':'跟踪项目')+'</div><b>'+report.count+'</b><span>个</span></div></div></div><div class="chartBody"><div class="chartTitle"><b>赛道下载量占比</b><span>面积代表下载量</span></div><div id="map"></div></div>';
 drawMap();
 const coverage=registry==='total'?'样本含 '+report.count+' 个项目，覆盖原期下载量的 96.2%。':
  (live()?'':'按原文同期复算，原文未提供分来源榜单。')+'仅统计有 '+registryName()+' 主包记录的 '+report.count+' 个项目。';
 $('#status').innerHTML=sampled()?'<div class="updateLine">'+icon('info',16)+'<span>'+coverage+'本期与 '+range(shift(report.end,-28))+' 比较。</span>'+(live()?'<span id="progress" aria-live="polite"></span>':'')+'</div>':'';
 $('footer').innerHTML='<span>'+(sampled()?'来源为 <a target="_blank" rel="noopener" href="https://github.com/npm/registry/blob/main/docs/download-counts.md">npm</a> 和 <a target="_blank" rel="noopener" href="https://clickpy.clickhouse.com/">ClickPy（PyPI）</a>，按 UTC 日汇总。':'数据与分类来自 <a href="'+reportURL+'" target="_blank" rel="noopener">郎瀚威 Will《Will’s Agent Infra 数据 2026 年 11 月》</a>。')+'下载次数不等于活跃用户数或 API 调用量。</span><button class="quiet" data-action="method">统计口径</button>';
 showCheck();drawTable();
}
function motif(type){
 const tile='<path d="M0 0 42-22 84 0 42 22Z M0 0v9l42 22 42-22V0M42 22v9"/>';
 const cube='<path d="M0 0 19-10 38 0 19 10Z M0 0v21l19 10 19-10V0M19 10v21"/>';
 const place=(x,y,shape)=>'<g transform="translate('+x+' '+y+')">'+shape+'</g>';
 return '<svg class="motif" aria-hidden="true" viewBox="0 0 124 108" stroke="currentColor" fill="none" stroke-width="1.2" stroke-linejoin="round">'+(type===0?[66,47,28].map(y=>place(20,y,tile)).join(''):'<path d="m60 35 1 11-25 13m25-13 25 13M36 77l25 13 25-13" stroke-dasharray="3 3"/>'+place(42,14,cube)+place(13,56,cube)+place(71,56,cube))+'</svg>';
}
const palette=['#2459df','#4078ef','#608ef6','#83acf9','#7e8ce6','#99a9f5','#62c3c9','#83d9d1','#a3d4fa','#acc1fa','#bdbaf8','#96e0db','#b2dafa','#c6d5ff','#ccd1fa','#bce9e7','#c6e4fe','#b5cbfa','#afdeda','#d7defe','#c3e0fb','#d8d6fa','#c7eff2','#d0e2fe','#c0d3f7','#dbdffe','#c9e7fa'];
const short=['后端与部署','Agent 框架','Harness 与编程','AI 网关','推理与模型库','身份与权限','编排','沙箱','邮箱与消息','Agent 前端','浏览器','观测','向量库','搜索','Embedding','推理云','文档解析','评测','语音模型','工具集成','支付','微调','抓取','语音平台','记忆','护栏','设备'];
function drawMap(){
 const map=$('#map'); if(!map||!map.clientWidth)return;
 const W=map.clientWidth,H=map.clientHeight,tiles=[];
 function place(list,x,y,w,h){
  if(!list.length)return;
  if(list.length===1){
   const c=list[0],i=c.rank-1,share=pct(c.v/report.v*100);
   const full=(c.name.replace(/[^\x00-\x7f]/g,'xx').length*7.5+18<=w);
   let label=full?c.name:short[c.id-1];
   if(c.id===6&&w<95)label=w<80?'身份权限':'身份与权限';
   if(c.id===9&&w<80)label='消息';
   if(c.id===10&&w<81)label='前端';
   if(c.id===3&&w<107)label='编程工具';
   if(c.id===5&&w<96)label='模型库';
   if(c.id===14&&w<50)label='搜索';
   if(c.id===15&&w<78)label='嵌入';
   if(c.id===17&&w<65)label='文档';
   if(c.id===20&&w<65)label='工具';
   if(c.id===11&&w<55)label='浏览';
   if(c.id===16&&w<58)label='推理';
   if(c.id===19&&w<63)label='语音';
   const needs=label.replace(/[^\x00-\x7f]/g,'xx').length*6.25+13;
   const hasLabel=w>=needs&&h>=25||w>=Math.max(43,needs*.58)&&h>=46;
   const showValue=hasLabel&&h>=(w>=needs?56:81)&&w>=71;
   const big=w>190&&h>80;
   const style='left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px;--bg:'+palette[i]+';';
   tiles.push('<button style="'+style+'" class="tile '+(i<3?'dark ':'')+(big?'big ':'')+(showValue?'':'single')+'" data-sector="'+c.id+'" data-tip="'+c.id+'" aria-label="'+esc(c.name)+'，占 '+share+'">'+(hasLabel?'<span>'+esc(label)+'</span>':'')+(showValue?'<b>'+share+'</b>':'')+(i<2&&big?motif(c.id===1?0:1):'')+'</button>');
   return;
  }
  let vertical=w>h,total=add(list.map(c=>c.v)),cut=1,part=list[0].v;
  let target=total*.5;
  if(list.length===report.cats.length&&W>=640){cut=2;vertical=true;part+=list[1].v}
  else if(list.length===report.cats.length-2&&W>=640){cut=2;vertical=true;part+=list[1].v}
  else {
   while(cut<list.length-1&&Math.abs(part+list[cut].v-target)<Math.abs(part-target)){part+=list[cut++].v}
  }
  if(list.length===2&&list[0].rank===1&&W>=640)vertical=false;
  const frac=total?part/total:cut/list.length;
  const size=Math.round((vertical?w:h)*frac);
  place(list.slice(0,cut),x,y,vertical?size:w,vertical?h:size);
  place(list.slice(cut),vertical?x+size:x,vertical?y:y+size,vertical?w-size:w,vertical?h:h-size);
 }
 place(report.cats,0,0,W,H);map.innerHTML=tiles.join('');
}
function leaderLine(name){
 const last=timeline.days.indexOf(report.end);
 const points=leaderTrend(timeline.projects.get(name).values,last);
 const known=points.filter(v=>v!=null);
 if(!known.length)return '<span class="noTrend">暂无数据</span>';
 const min=Math.min(...known),max=Math.max(...known);
 const x=i=>3+114*i/(trendDays-1);
 const y=v=>min===max?16:28-24*(v-min)/(max-min);
 const path=tracePath(points,x,y);
 const dot=points.at(-1)==null?'':`<circle cx="117" cy="${y(points.at(-1)).toFixed(2)}" r="2.2"/>`;
 const label=esc(name)+' 近 180 天下载走势，按 7 日移动平均显示。查看每日下载量';
 return `<button type="button" class="spark" data-project="${esc(name)}" data-spark aria-label="${label}">
 <svg viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true">
 <path d="${path}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/>${dot}</svg></button>`;
}
function showTip(el,px,py){
 const tip=$('#tip');
 if(el.hasAttribute('data-spark')){
  const name=el.dataset.project,last=timeline.days.indexOf(report.end);
  const rect=el.querySelector('svg').getBoundingClientRect();
  const fraction=px==null?1:Math.min(1,Math.max(0,((px-rect.left)/rect.width*120-3)/114));
  const day=last-Math.round((1-fraction)*(trendDays-1));
  const value=weekMean(timeline.projects.get(name).values,day);
  tip.innerHTML=`<b>${esc(name)}</b><div>${fmtDate(timeline.days[day])} · 7 日均下载</div><div>${value==null?'无完整记录':dec(value)+' 次'}</div>`;
 }else if(el.dataset.tip){
  const c=category(+el.dataset.tip);
  tip.innerHTML='<b>'+esc(c.name)+'</b><div>'+compact(c.v)+'次 · 占 '+pct(c.v/report.v*100)+'</div><div>环比 '+change(c.g,sampled()?1:0)+'　第一名 '+esc(c.lead)+'</div>';
 }else{
  const [d,v,prev]=el.dataset.day.split(',');
  tip.innerHTML='<b>'+fmtDate(d)+'</b><div>当日下载　'+dec(v)+' 次</div><div>四周前　　'+dec(prev)+' 次</div>';
 }
 tip.hidden=false;
 const r=el.getBoundingClientRect(),x=px??r.left+r.width/2,y=py??r.top;
 tip.style.left=Math.max(8,Math.min(x+12,innerWidth-tip.offsetWidth-10))+'px';
 tip.style.top=(y-tip.offsetHeight-10<5?y+18:y-tip.offsetHeight-10)+'px';
}
function hideTip(){$('#tip').hidden=true}

function currentRows(){return tab==='sector'?(category(sector)?.rows||[]):report[tab]}
function viewRows(){
 const items=currentRows().slice();
 if(sortBy)items.sort((a,b)=>a[sortBy]==null?1:b[sortBy]==null?-1:(a[sortBy]-b[sortBy])*direction);
 return items;
}
function selectBoard(key,id,scroll=true){
 tab=key;if(id)sector=id;sortBy='';direction=-1;hideTip();drawTable();
 if(scroll&&($('#ranks').getBoundingClientRect().top<0||innerHeight-$('#ranks').getBoundingClientRect().top<400))
  $('#ranks').scrollIntoView({block:'start',behavior:'instant'});
}
function drawTable(){
 const isCat=tab==='cats',org=tab==='orgs',sub=tab==='sector',diff=['fast','adds','down'].includes(tab),focus=sectorOptions().find(c=>c.id===sector);
 const list=viewRows(),max=Math.max(...list.map(r=>r.v));
 const current=$('#navStrip')?.scrollLeft||0;
 $('#bar').innerHTML='<div id="navStrip" role="navigation" aria-label="切换榜单">'+nav.map(([k,t])=>'<button aria-current="'+(k===tab)+'" data-tab="'+k+'">'+t+'</button>').join('')+'</div><button class="btn export" data-action="export" aria-label="导出 CSV">'+icon('download',16)+'<span>导出 CSV</span></button>';
 $('#navStrip').scrollLeft=current;
 const active=$('#navStrip [aria-current=true]');
 if(active.offsetLeft+active.offsetWidth>$('#navStrip').clientWidth+current||active.offsetLeft<current)$('#navStrip').scrollLeft=active.offsetLeft-10;
 const notes={
  orgs:registry!=='total'?'仅汇总各家有 '+registryName()+' 主包记录的产品线。':live()?'按原榜 10 家母公司及其产品线汇总，另含 10 条只在母公司榜列名的产品线。':'原文将同一公司的多条产品线合并，列出下载量最高的 10 家。',fast:sampled()?'本期至少下载 28 万次，剔除单日占比超过 35% 的项目。':'本期至少下载 28 万次。作者剔除了单日暴涨的项目，未披露具体阈值。',
  adds:'按本期比前 28 天增加的下载次数排序。',down:'前 28 天至少下载 28 万次，按环比降幅排序。'
 };
 $('#filters').innerHTML=sub?'<div class="subhead"><div class="sectorControl"><button class="smallbtn" data-step="-1" aria-label="上一赛道">'+icon('left')+'</button><label class="selectBox"><select id="sectorSelect" aria-label="切换赛道">'+sectorOptions().map(c=>'<option '+(c.id===sector?'selected ':'')+'value="'+c.id+'">'+esc(c.name)+(c.count?'':'（未跟踪）')+'</option>').join('')+'</select>'+icon('down',16)+'</label><button class="smallbtn" data-step="1" aria-label="下一赛道">'+icon('right')+'</button></div><span>'+(sampled()?'可复算 '+focus.count+' 个项目':'共 '+focus.count+' 个项目，原榜列出下载量达 100 万次的前 '+focus.rows.length+' 个')+'</span><button class="btn primarybtn peerLink" data-sector="'+sector+'">'+icon('trend',16)+'对比净增</button></div>':notes[tab]?'<p class="note">'+notes[tab]+'</p>':'';
 const label=(key,name)=>'<button data-sort="'+key+'"><span class="fullHead">'+name+'</span><span class="tinyHead">'+({v:'下载（万）',d:'增量（万）',g:'环比',count:'项目数'}[key])+'</span>'+icon(sortBy===key?'down':'sort',14)+'</button>';
 const col=(key,name,cls='')=>'<th class="'+cls+(sortBy===key?' sorted':'')+'" aria-sort="'+(sortBy===key?(direction===1?'ascending':'descending'):'none')+'">'+label(key,name)+'</th>';
 const head='<tr><th class="rankcol">排名</th><th class="maincol">'+(isCat?'赛道<span class="mobileTrendHead"> · 第一名近 180 天</span>':org?'母公司':'项目')+'</th>'+
 (isCat?col('count','项目数','countcol')+'<th class="leadcol"><div class="leadLine">赛道第一<span title="赛道第一近 180 天的 SDK 下载量，按 7 日移动平均显示">近 180 天走势</span></div></th>':sub?'':org?'<th class="leadcol">计入的产品线</th>':'<th class="leadcol">赛道</th>')+
 col('v','下载量（万次）','valcol')+(diff?col('d','增量（万次）','diffcol'):'')+col('g','较前 28 天','growth')+'<th class="endcol"></th></tr>';
 const rows=list.map(r=>{
  const action=isCat?'data-sector="'+r.id+'"':(org?'data-org':'data-project')+'="'+esc(r.name)+'"';
  const label=isCat?esc(r.name):logo(r.name)+esc(r.name);
  const secondary=isCat?'':'<span class="minor">'+esc(org?r.parts.length+' 条产品线':cat(r.id))+'</span>';
  return '<tr '+action+'><td class="rankcol"><span class="number r'+r.rank+'">'+r.rank+'</span></td><td class="maincol"><button class="rowTitle">'+label+'</button>'+secondary+'</td>'+
  (isCat?'<td class="countcol">'+r.count+'</td><td class="leadcol"><div class="leadLine"><button data-project="'+esc(r.lead)+'" class="leader">'+logo(r.lead)+esc(r.lead)+'</button>'+leaderLine(r.lead)+'</div></td>':sub?'':'<td class="leadcol">'+(org?'<div class="parts">'+r.parts.map(esc).join('、')+'</div>':'<button class="textlink" data-sector="'+r.id+'">'+esc(cat(r.id))+'</button>')+'</td>')+
  '<td class="valcol"><div class="value"><div class="meter"><div style="width:'+r.v/max*100+'%"></div></div><b>'+dec(r.v,sampled()&&r.v<100?1:0)+'</b></div></td>'+
  (diff?'<td class="diffcol">'+sign(r.d)+dec(Math.abs(r.d),sampled()&&Math.abs(r.d)<100?1:0)+'</td>':'')+
  '<td class="growth">'+delta(r.g,sampled()?1:0)+'</td><td class="endcol">'+icon('right',15)+'</td></tr>';
 }).join('');
 $('#table').innerHTML='<table class="'+tab+' '+(diff?'changes':'')+'"><thead>'+head+'</thead><tbody>'+rows+'</tbody></table>'+(list.length?'':'<p class="empty">'+(sub&&!focus.count?'这个赛道暂无 '+registryName()+' 主包记录。可以切回总量查看。':'这个周期没有符合条件的项目。')+'</p>');
}
function exportCSV(){
 const header=['榜单','起始日','截至日','排名','赛道','项目或母公司','项目数','赛道第一','下载量（万次）','较前28天（%）','增量（万次）','产品线','npm 主包（推定）','PyPI 主包（推定）','来源','下载口径'];
 const data=viewRows().map(r=>{
  const isCat=tab==='cats',p=isCat||r.parts?null:findProject(r.name);
  return [nav.find(n=>n[0]===tab)[1],shift(report.end,-27),report.end,r.rank,isCat?r.name:r.id?cat(r.id):'',isCat?'':r.name,r.count,r.lead,+r.v.toFixed(4),r.g==null?'':+r.g.toFixed(2),r.d==null?'':+r.d.toFixed(4),r.parts?.join('、'),registry==='pypi'?'':p?.js,registry==='npm'?'':p?.py,registry==='total'?(live()?'npm + ClickPy 样本复算':reportURL):(registry==='npm'?'npm':'ClickPy'),registryName()];
 });
 const content=[header,...data].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8'}));a.download='InfraIndex-'+mode+'-'+registryName()+'-'+(tab==='sector'?cat(sector):tab)+'-'+report.end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
const overlay=$('#overlay');
function modal(title,content,kind=''){
 hideTip();document.body.append($('#tip'));overlay.className=kind;
 overlay.innerHTML='<div class="modalBody"><div class="modalTitle"><h2 id="modalTitle">'+title+'</h2><button aria-label="关闭" data-action="close" class="smallbtn">'+icon('close',21)+'</button></div>'+content+'</div>';
 overlay.append($('#tip'));if(!overlay.open)overlay.showModal();
 overlay.scrollTop=0;
}
function methodology(){
 modal('统计口径','<div class="copy"><h3>怎样衡量使用量</h3><p>每个项目在 npm 和 PyPI 各选至多一个主 SDK，合计连续 28 天的下载量，与此前 28 天比较。持续集成（CI）和间接依赖也会产生下载，因此不能据此推算用户数、API 调用次数或收入。</p>'+
 '<h3>下载来源与全量对比</h3><p>总量合并两个来源的主包下载次数。切换到 npm 或 PyPI 后，榜单只统计该来源已跟踪的项目，原文同期的分榜也由本站复算。未跟踪的包不按零次处理。</p><p>全量对比用当前赛道全部已跟踪项目的下载量作分母。切换来源后，只纳入该来源有主包记录的项目。勾选只决定显示哪些曲线，跨赛道项目不参与计算。母公司页面以母公司榜全部已跟踪公司的合计为分母。</p><p>折线按天计算，图例以本期下载量除以本期全量，并显示占比较前期变化的百分点。数据不完整或分母为零时，占比留空。全量指本站样本，无法据此推算 Agent 实际调用量。</p>'+
 '<h3>赛道第一的 180 天走势</h3><p>折线跟踪本期排名第一的项目，截止日与榜单一致。每个点是当天及此前 6 天的日均下载量。各行单独缩放，方便看走势。点击折线可查看这 180 天的每日下载量。</p>'+
 '<h3>原文榜单</h3><p>沿用郎瀚威 Will 的 <a href="'+reportURL+'" target="_blank" rel="noopener">2026 年 11 月榜单</a>。本期为 11 月 7 日至 12 月 4 日，对比 10 月 10 日至 11 月 6 日。文章标注的“近 30 天”实际为 28 天。数字按原图取整，增量与增速也取自原图。</p>'+
 '<p>原文统计 707 个项目。27 个分榜各列至多 10 个下载量达 100 万次的项目，共列出 184 个。计入变动榜后可识别 '+original.all.length+' 个项目。赛道合计包含未列名项目。</p>'+
 '<h3>滚动追踪</h3><p>本站从 <a href="https://github.com/npm/registry/blob/main/docs/download-counts.md" target="_blank" rel="noopener">npm 下载统计</a> 和 <a href="https://clickpy.clickhouse.com/" target="_blank" rel="noopener">ClickPy 的 PyPI 日表</a> 独立复算。作者没有公开完整包名表，本站按项目与 SDK 的对应关系筛选，只纳入本期下载量和环比均能按原图精度复现的 '+original.all.length+' 个项目，约占原期总下载量的 96.2%。ClickPy 数据未另外剔除镜像下载。</p><p>包名由本站推定。多个组合均能匹配时，优先选用包数较少的组合。点击项目可查包名和逐日记录。详情页的净增等于本期下载量减去紧接本期之前、天数相同的上一期下载量。累计净增是从所选区间首日开始，逐日累加两期对应日的差额。</p>'+
 '<p>滚动榜只对样本内的项目求和、排名。母公司沿用原文分组，另计 10 条仅出现在母公司榜的产品线。这些包名根据母公司的总下载量和环比推定，不计入赛道榜和项目总榜。增速榜和下滑榜沿用 28 万次门槛，增速榜另外剔除单日占比超过 35% 的项目。35% 为本站选取的筛选条件。</p>'+
 '<h3>数据如何更新</h3><p>GitHub Actions 每天北京时间 17:23 检查一次。两端都按 UTC 日期统计，所有包的记录到齐后才推进截止日。数据源未更新或校验失败时，保留上一次完整数据。原文榜单固定保留。<a href="https://github.com/jjd200099-crypto/agent-infra-observatory/actions" target="_blank" rel="noopener">查看运行记录</a></p></div>');
}
function search(){
 modal('搜索项目或赛道','<label class="input">'+icon('search',20)+'<input id="query" placeholder="输入项目、赛道或 SDK 包名" autocomplete="off"></label><div id="results"></div>','searchBox');
 const input=$('#query');
 function results(){
  const q=input.value.toLowerCase().trim();
  const ok=s=>s.toLowerCase().includes(q);
  const cats=report.cats.filter(c=>ok(c.name));
  const rows=report.all.filter(r=>{const p=findProject(r.name);return ok([r.name,p?.js,p?.py].join(' '))}).sort(byV);
  const orgs=report.orgs.filter(r=>ok(r.name));
  const section=(name,arr,fn)=>arr.length?'<h3>'+name+'</h3>'+arr.map(fn).join(''):'';
  const res=section('赛道',q?cats:cats.slice(0,4),c=>'<button data-sector="'+c.id+'">'+icon('grid')+esc(c.name)+'<small>'+c.count+' 个项目</small></button>')+section(q?'项目':'下载量最高的项目',q?rows:rows.slice(0,8),p=>'<button data-project="'+esc(p.name)+'">'+logo(p.name)+esc(p.name)+'<small>'+esc(cat(p.id))+'</small></button>')+section('母公司',q?orgs:[],p=>'<button data-org="'+esc(p.name)+'">'+logo(p.name)+esc(p.name)+'<small>'+p.parts.length+' 条产品线</small></button>');
  $('#results').innerHTML=res||'<p class="empty">当前榜单没有找到该项目或赛道。</p>';
  $('#results').scrollTop=0;
 }
 input.addEventListener('input',results);
 input.addEventListener('keydown',e=>{if(e.key==='Enter')$('#results button')?.click()});
 input.focus();results();
}
function calendar(){
 const dates=historyRows.days;
 const min=dates[55];
 const choices=[...new Set([latest(),...dates.filter((d,i)=>i>=55&&(i-83)%28===0).reverse()])];
 modal('选择 28 天的统计区间','<div class="dateList">'+choices.map(d=>'<button data-date="'+d+'" aria-current="'+(d===period)+'">'+icon('date')+range(d)+'<small>'+(d===latest()?'最新完整数据':d===baseEnd?'原文同期':'')+'</small></button>').join('')+'</div><form id="pick"><label>自选截止日 <input aria-label="截止日期" type="date" min="'+min+'" max="'+latest()+'" value="'+period+'" required></label><button class="btn primarybtn">应用</button></form>','calendarBox');
 $('#pick').onsubmit=e=>{e.preventDefault();chooseDate($('#pick input').value)};
}
function chooseDate(d){
 if(historyRows.days.indexOf(d)<55)return;
 period=d;overlay.close();setMode('live');
}

let timer;
function note(text){
 const box=$('#toast');box.hidden=false;box.textContent=text;
 clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,3900);
}
let checkedText='每日自动更新';
function showCheck(){
 const label=$('#progress');if(label)label.textContent=checkedText;
}
async function refresh(manual=false){
 if(refreshing||location.protocol==='file:')return;
 refreshing=true;
 const button=$('[data-action=refresh]');
 if(button)button.disabled=true;
 try{
  const response=await fetch('status.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('检查失败');
  const state=await response.json();
  const checked=new Date(state.checkedAt);
  const stamp=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(checked);
  checkedText='上次检查 '+stamp+'（北京时间）';
  if(state.through>latest()){
   if(manual){location.reload();return}
   checkedText='数据已更新，刷新查看';
  }else if(manual)note('完整数据截至 '+fmtDate(latest()));
 }catch{
  checkedText='已发布至 '+fmtDate(latest());
  if(manual)note('暂时无法检查更新，保留已有数据');
 }finally{
  refreshing=false;if(button)button.disabled=false;
  showCheck();
 }
}
document.addEventListener('click',e=>{
 if(e.target===overlay){overlay.close();return}
 const selector=e.target.closest('[data-registry]');
 if(selector){switchRegistry(selector.dataset.registry);return}
 const el=e.target.closest('[data-action],[data-tab],[data-mode],[data-sector],[data-project],[data-org],[data-step],[data-date],[data-sort]');
 if(!el)return;
 const d=el.dataset;
 if(d.mode){showBoard(d.mode);if(live())refresh()}
 else if(d.tab)selectBoard(d.tab,null,false);
 else if(d.sector)openSector(+d.sector);
 else if(d.org)openCompany(d.org);
 else if(el.hasAttribute('data-spark')){
  const last=timeline.days.indexOf(report.end);
  goDetail('project',d.project,{first:Math.max(0,last-trendDays+1),last,metric:'current'});
 }
 else if(d.project)openProject(d.project);
 else if(d.step){const arr=sectorOptions();selectBoard('sector',arr[(arr.findIndex(c=>c.id===sector)+arr.length+Number(d.step))%arr.length].id,false)}
 else if(d.date)chooseDate(d.date);
 else if(d.sort){direction=sortBy===d.sort?-direction:-1;sortBy=d.sort;drawTable();if(direction===1)$('[data-sort="'+sortBy+'"] svg').style.transform='rotate(180deg)'}
 else switch(d.action){
  case 'method':methodology();break;
  case 'search':search();break;
  case 'export':exportCSV();break;
  case 'close':overlay.close();break;
  case 'calendar':calendar();break;
  case 'refresh':refresh(true);break;

 }
});
document.addEventListener('change',e=>{if(e.target.id==='sectorSelect')selectBoard('sector',+e.target.value,false)});
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(e.key==='Escape')hideTip();
});
document.addEventListener('pointermove',e=>{
 const el=e.target.closest('[data-tip],[data-day],[data-spark]');
 if(el&&e.pointerType!=='touch')showTip(el,e.clientX,e.clientY);else hideTip();
});
document.addEventListener('focusin',e=>{if(e.target.matches('[data-tip]:focus-visible,[data-spark]:focus-visible'))showTip(e.target);else hideTip()});
document.addEventListener('scroll',hideTip,true);
overlay.addEventListener('close',()=>{hideTip();document.body.append($('#tip'))});

document.querySelector('.brand').onclick=e=>{e.preventDefault();period=latest();showBoard('live');setMode('live');selectBoard('cats',null,false);scrollTo(0,0)};
window.addEventListener('resize',()=>{hideTip();drawMap()});
render();

refresh();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
