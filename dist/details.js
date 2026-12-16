"use strict";
let detail=null;
let currentChart=null;
const boardTitle=document.title;
const linePalette=['#255DE3','#009780','#ED872B','#8254CE','#D34571','#0C91C2','#6571C2','#AF5C31','#477863','#BD479C','#5F6A84','#8F731D'];
const chartTypes={cumulative:'累计净增',diff:'每日净增',current:'每日下载',share:'全量对比'};
const namesOf=id=>[...timeline.projects.values()].filter(p=>p.id===id);
const selectedDates=()=>timeline.days.slice(detail.first,detail.last+1);
const lengthOf=()=>detail.last-detail.first+1;
const fullHistory=()=>detail.first===0&&detail.last===timeline.days.length-1;
const stamp=(a,b)=>a===b?fmtDate(a):range(b,1+Math.round((Date.parse(b)-Date.parse(a))/dayMS));
const daySpan=(first,last)=>stamp(timeline.days[first],timeline.days[last]);
const noun=n=>n==null?'—':Math.abs(n)>=1e8?dec(Math.abs(n)/1e8,2)+' 亿':Math.abs(n)>=1e4?dec(Math.abs(n)/1e4,2)+' 万':dec(Math.abs(n));
const signed=n=>n==null?'—':sign(n)+noun(n);
const plain=n=>n==null?'—':dec(n);
const peerView=()=>detail.kind==='compare';
const companyView=()=>detail.kind==='company';
const projectStats=name=>compareValues(timeline.projects.get(name),detail.first,detail.last);
const isPinned=name=>!peerView()&&name===detail.key;
const canCompare=name=>companyView()?timeline.orgs.has(name):!!timeline.projects.get(name)?.id;
function visibleStats(){
 const source=companyView()?timeline.orgs:timeline.projects;
 const rows=detail.selected.map(name=>compareValues(source.get(name),detail.first,detail.last));
 applyShares(rows,detail.base);
 return rows;
}
function groupMembers(){
 if(companyView())return timeline.orgs.get(detail.key).parts.map(n=>timeline.projects.get(n));
 return detail.id?namesOf(detail.id):[];
}
function initialPeers(id,lead){
 const grouped=namesOf(id);
 const tracked=grouped.filter(p=>!p.untracked);
 const rows=sortKnown((tracked.length?tracked:grouped).map(p=>projectStats(p.name)),'total');
 return [...new Set([lead,...rows.map(p=>p.name)].filter(Boolean))].slice(0,3);
}
function detailHash(){
 const query=new URLSearchParams();
 // An all-history link should include dates added by the daily refresh.
 if(!fullHistory()){
  query.set('from',timeline.days[detail.first]);query.set('to',timeline.days[detail.last]);
 }
 for(const n of detail.selected)if(!isPinned(n))query.append('p',n);
 query.set('metric',detail.metric);
 query.set('avg',detail.average?'7':'0');
 if(registry!=='total')query.set('source',registry);
 return '#'+detail.kind+'/'+encodeURIComponent(detail.key)+'?'+query.toString();
}
function detailAddress(){
 const url=new URL(location.href);
 url.searchParams.delete('source');
 return url.pathname+url.search+detailHash();
}
function saveLink(){history.replaceState(history.state,'',detailAddress())}
function goDetail(kind,key,options={}){
 const previous=options.restore?null:detail;
 const first=options.first??previous?.first??0;
 const last=options.last??previous?.last??(timeline.days.length-1);
 let id=Number(key);
 if(kind==='project'){
  const p=timeline.projects.get(key);
  if(!p)return;
  id=p.id;
 }else if(kind==='company'){
  if(!timeline.orgs.has(key))return;
  id=0;
 }else if(kind!=='compare'||!Number.isInteger(id)||!catSafe(id))return;
 if(overlay.open)overlay.close();
 hideTip();
 const isCompare=kind==='compare';
 const comparePeriods=isCompare&&first>=(last-first+1);
 detail={kind,key,id,first,last,metric:options.metric||(comparePeriods?'cumulative':'current'),sort:comparePeriods?'net':'total',dir:-1};
 detail.average=options.average??previous?.average??true;
 const names=[...new Set(options.names||[])].filter(n=>!isPinned(n)&&canCompare(n));
 detail.selected=(isCompare?(names.length?names:initialPeers(id,options.lead)):[key,...names]).slice(0,linePalette.length);
 if(!isCompare){
  const candidates=companyView()?[...timeline.orgs.values()]:groupMembers();
  const ranked=sortKnown(candidates.filter(p=>p.name!==key).map(p=>compareValues(p,first,last)),'total');
  detail.suggestions=ranked.slice(0,4).map(r=>r.name);
 }
 if(!options.restore){
  history.replaceState({...history.state,scrollY:scrollY},'');
  history.pushState({infraDetail:true},'',detailAddress());
 }
 $('#board').hidden=true;$('#detail').hidden=false;
 $$('#modes button').forEach(el=>el.setAttribute('aria-current',String(isCompare?el.id==='compareNav':el.dataset.mode===mode)));
 drawDetail();
 if(!options.restore)saveLink();

 window.scrollTo(0,options.restore?history.state?.scrollY||0:0);
}
function catSafe(id){return issue.cats.some(c=>c.id===id)}
function openSector(id,lead){goDetail('compare',id,{lead})}
function openProject(name){goDetail('project',name)}
function openCompany(name){goDetail('company',name)}
function showBoard(next,restore=false){
 if(overlay.open)overlay.close();
 hideTip();detail=null;currentChart=null;
 $('#detail').hidden=true;$('#detail').replaceChildren();$('#board').hidden=false;
 $('#compareNav').setAttribute('aria-current','false');
 document.title=boardTitle;
 if(location.hash&&!restore)history.pushState({},'',boardAddress());
 if(next!==mode)setMode(next);
 else render();
 scrollTo(0,restore?history.state?.scrollY||0:0);
}
function readRoute(){
 if(!location.hash||location.hash==='#ranks'){
  setRegistry(boardRegistry());
  if(detail)showBoard(mode,true);else if($('#board [data-registry][aria-pressed=true]')?.dataset.registry!==registry)render();
  return;
 }
 try{
  const [path,fields]=location.hash.slice(1).split('?');
  const [kind,raw]=path.split('/');
  const key=decodeURIComponent(raw),params=new URLSearchParams(fields||'');
  setRegistry(params.get('source')||boardRegistry());
  const bounds={restore:true,average:params.get('avg')!=='0'};
  const a=timeline.days.indexOf(params.get('from')),b=timeline.days.indexOf(params.get('to'));
  if(a>=0&&b>=a){bounds.first=a;bounds.last=b}
  if(Object.hasOwn(chartTypes,params.get('metric')))bounds.metric=params.get('metric');
  bounds.names=params.getAll('p');
  goDetail(kind,key,bounds);
 }catch(e){showBoard(mode,true)}
}
function button(action,label,cls='btn',extra=''){
 return `<button type="button" class="${cls}" data-do="${action}" ${extra}>${label}</button>`;
}
function navTrail(){
 const label='返回榜单';
 const back=button('board',label,'crumb');
 const section=companyView()?'母公司':detail.id?button('peers',esc(cat(detail.id)),'crumb'):'产品线';
 return `<div class="trail">${back}${icon('right',14)}${peerView()?'同行对比':section+icon('right',14)+'详情'}</div>`;
}
function nameLine(){
 if(peerView()){
  return `<h1 class="groupTitle"><select id="peerSector" aria-label="选择赛道">${issue.cats.map(c=>`<option value="${c.id}" ${detail.id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select>${icon('down',22)}</h1>`;
 }
 return `<h1>${logo(detail.key)}${esc(detail.key)}</h1>`;
}
function timeControls(){
 const len=lengthOf(),max=timeline.days.length-1;
 const options=[7,28,90,180].filter(x=>x<=timeline.days.length);
 const start=detail.first>=len?daySpan(detail.first-len,detail.first-1):null;
 return `<div class="timeTools">
 <div class="pickDates">
 ${button('earlier',icon('left',16),'dateSlide','aria-label="前移一个周期" '+(detail.first===0?'disabled':''))}
 ${button('dates',icon('date',17)+daySpan(detail.first,detail.last)+icon('down',15),'dateOpen','aria-label="自定义起止日期"')}
 ${button('later',icon('right',16),'dateSlide','aria-label="后移一个周期" '+(detail.last===max?'disabled':''))}
 </div>
 <div class="quickDays">${options.map(n=>button('days',n+' 天','',`data-num="${n}" aria-pressed="${len===n}"`)).join('')}${button('all','全部','','aria-pressed="'+fullHistory()+'"')}</div>
 ${button('latest','最新','toToday',detail.last===max?'disabled':'')}
 ${registryTabs()}
 <span class="previous">${fullHistory()?'全部 '+len+' 天':'本期 '+len+' 天　'+(start?'对比 '+start:'没有完整的前期记录')}</span></div>`;
}
function statCards(r){
 const val=(label,n,note='',cls='')=>`<div><span>${label}</span><b class="${cls}">${n}</b><small>${note}</small></div>`;

 const amount=n=>r.item.untracked?'未跟踪 '+registryName()+' 包':n==null?'无完整记录':dec(n)+' 次';
 if(fullHistory()){
  const mean=r.total==null?null:r.total/lengthOf();
  return `<div class="dFacts allFacts">
  ${val('累计下载量',noun(r.total),amount(r.total))}
  ${val('日均下载量',noun(mean),amount(mean))}</div>`;
 }
 return `<div class="dFacts">
 ${val('本期下载量',noun(r.total),amount(r.total))}
 ${val('前期下载量',noun(r.before),amount(r.before))}
 ${val('净增下载量',signed(r.net),r.net==null?'—':sign(r.net)+dec(Math.abs(r.net))+' 次',r.net<0?'neg':r.net>0?'pos':'')}
 ${val('环比',change(r.growth,1),r.before===0?'前期下载量为零':'与前 '+lengthOf()+' 天比较',r.growth<0?'neg':r.growth>0?'pos':'')}
 </div>`;
}
function peerCheckbox(name){
 const i=detail.selected.indexOf(name),on=i>=0;
 const locked=isPinned(name)||(on?detail.selected.length===1:detail.selected.length===linePalette.length);
 return `<input type="checkbox" data-peer="${esc(name)}" aria-label="对比 ${esc(name)}" style="accent-color:${linePalette[i]||'var(--blue)'}" ${on?'checked':''} ${locked?'disabled':''}>`;
}
function trendPeers(){
 const org=companyView();
 const options=[...new Set([...detail.suggestions,...detail.selected.slice(1)])];
 const choices=options.map(name=>{
  const item=(org?timeline.orgs:timeline.projects).get(name);
  return `<label>${peerCheckbox(name)}<span>${esc(name)}${item.untracked?' · 未跟踪':''}</span></label>`;
 }).join('');
 const more=button('picker',icon('plus',15)+(org?'更多公司':detail.suggestions.length?'更多项目':'选择项目'),'morePeers');
 const clear=detail.selected.length>1?button('resetPeers','清空对比','resetPeers'):'';
 return `<div class="trendPeers" role="group" aria-label="同行对比">
 <strong>同行对比</strong>${choices}${more}${clear}</div>`;
}
function comparisonName(){
 return companyView()?'母公司榜':detail.id?cat(detail.id)+'赛道':'';
}
function scopeSummary(){
 const base=detail.base;
 const scope=esc(comparisonName());
 const count=base.names.size+(companyView()?' 家母公司':' 个项目');
 const unit=registry==='total'?'':registryName()+' ';
 const total=base.total==null?'本期记录不全':'本期共 '+dec(base.total)+' 次下载';
 return `<div class="shareScope" aria-live="polite"><span><strong>${scope}</strong> · ${unit}全部 ${count}</span><span>${total}</span></div>`;
}
function averageHelp(){
 const metrics={
  current:'每个点显示当天及前 6 天的日均下载量。',
  diff:'最近 7 天的日均下载量，减去 '+lengthOf()+' 天前对应 7 天的日均下载量。',
  cumulative:'逐日累加平滑后的日均净增，曲线终点可能与实际净增不同。',
  share:'每个点用最近 7 天的下载量除以同期'+(companyView()?'母公司榜合计。':'赛道总量。')
 };
 return metrics[detail.metric]+'图例和表格仍按所选区间统计。';
}
function drawDetail(){
 if(!detail)return;
 detail.base=fullComparison(timeline,detail.kind,detail.id,detail.first,detail.last);
 const panel=$('#detail'),rows=visibleStats(),peers=peerView(),org=companyView();
 const available=rows.some(r=>r.net!=null);
 const canShare=!!detail.id||org;
 const usable=id=>id==='current'||(id==='share'?canShare:available);
 if(detail.restoreMetric&&usable(detail.restoreMetric)){
  detail.metric=detail.restoreMetric;detail.restoreMetric=null;
 }else if(!usable(detail.metric)){
  detail.restoreMetric=detail.metric;detail.metric='current';
 }
 const actions=button('csv',icon('download',17)+'<span>导出 CSV</span>','btn dl','aria-label="导出 CSV"')+(peers?button('picker',icon('plus',16)+'添加项目','btn primarybtn'):detail.id?button('peers',icon('trend',17)+'对比明细','btn primarybtn'):'');
 const extra=peers&&detail.metric!=='share'?`<span class="sampleText">${registry==='total'?'跟踪':registryName()+' 覆盖'} ${namesOf(detail.id).filter(p=>!p.untracked).length} 个项目</span>`:'';
 const comparison=rows.some(r=>!r.item.untracked&&(r.before==null||r.total==null));
 const warnings=[];
 const from=shift(timeline.days[detail.first],-lengthOf());
 const launches=org||registry==='pypi'?[]:rows.filter(r=>past.records[r.name]?.npmLaunch>from);
 if(launches.length)warnings.push(launches.map(r=>esc(r.name)+' 的 npm 包于 '+fmtDate(past.records[r.name].npmLaunch)+' 发布。').join('')+'发布前 npm 记录为零，环比可能受低基数影响。');
 if(registry!=='pypi'&&rows.some(r=>r.name==='Inngest'))warnings.push('Inngest 的 npm 记录中有长段零值，解读增幅时需留意。');
 if(fullHistory())warnings.push('选择较短的时段可查看净增和环比。');
 else if(comparison)warnings.push('没有完整记录的区间不计算净增和环比。');

 const missing=rows.filter(r=>r.item.untracked);
 if(missing.length)warnings.unshift(missing.map(r=>esc(r.name)).join('、')+' 未跟踪 '+registryName()+' 主包，未计为零。');
 if(detail.metric==='share'){
  const outside=rows.filter(r=>!r.inScope&&!r.item.untracked);
  if(outside.length)warnings.push(outside.map(r=>esc(r.name)).join('、')+' 不属于当前赛道，保留勾选但不参与全量对比。');
  const gaps=detail.base.current.filter(v=>v==null).length;
  if(gaps)warnings.push('本期有 '+gaps+' 天的全量数据不完整，对应日期留空，不计算整期占比。');
  else if(!fullHistory()&&detail.base.before==null)warnings.push('前期全量记录不完整，暂不计算占比变化。');
 }
 const help=detail.average?averageHelp():detail.metric==='share'?'折线显示每日下载量占'+(org?'母公司榜合计':'赛道总量')+'的比例。图例按整期计算，勾选只影响曲线显示。':
  detail.metric==='current'?'按天汇总 '+(registry==='total'?'npm 和 PyPI':registryName())+' 主包下载量。':detail.metric==='diff'?'当天下载量减去 '+lengthOf()+' 天前的下载量。':'每天与 '+lengthOf()+' 天前比较，逐日累加差额。曲线终点就是本期净增。';
 const metricTabs=Object.entries(chartTypes).filter(([id])=>id!=='share'||canShare).map(([id,name])=>button('metric',name,'',`data-kind="${id}" aria-pressed="${detail.metric===id}" ${!usable(id)?'disabled':''}`)).join('');
 panel.innerHTML=`
 ${navTrail()}
 <div class="detailTop"><div class="detailName">${nameLine()}${extra}</div><div class="detailActions">${actions}</div></div>
 ${timeControls()}
 ${peers?'':statCards(rows[0])}
 <section class="seriesBox">
 <div class="seriesTop"><div class="seriesTitle"><h2>${peers?'项目趋势':'下载趋势'}</h2>
 <label class="avgToggle" title="用当天和前 6 天的数据平滑曲线"><input id="weekAverage" type="checkbox" ${detail.average?'checked':''}>7 日平均</label></div>
 <div class="metricTabs">${metricTabs}</div></div>
 ${peers?'':trendPeers()}
 ${detail.metric==='share'?scopeSummary():''}
 <div class="seriesLegend" aria-live="polite">${chartLegend(rows)}</div>
 <div id="timelinePlot" tabindex="0" aria-label="趋势图。键盘左右键查看每日数据"></div>
 <div id="scrubber"></div>
 <div class="chartNote">${icon('info',15)}<div>${org?'每条曲线按母公司汇总旗下产品。':''}${help} ${warnings.join(' ')}</div></div>
 </section>
 <section id="peerRows"></section>
 ${!peers&&!org?sourceLines(rows[0]):''}
 <div class="detailFoot"><span>数据来自 <a href="https://github.com/npm/registry/blob/main/docs/download-counts.md" target="_blank" rel="noopener">npm</a> 和 <a href="https://clickpy.clickhouse.com/" target="_blank" rel="noopener">ClickPy（PyPI）</a>。统计 SDK 下载次数，包含 CI 和依赖安装。</span><button class="quiet" data-action="method">统计口径</button></div>`;
 drawPeerRows();
 drawTimeline();
 drawScrubber();
 document.title=(peers?cat(detail.id)+' · 同行对比':detail.key)+' · InfraIndex';
}
function chartLegend(rows){
 if(peerView()||rows.length>1||detail.metric==='share')return rows.map((r,i)=>{
  const shareDelta=r.shareChange==null?'':`<small class="${r.shareChange<0?'neg':'pos'}">${sign(+r.shareChange.toFixed(2))}${dec(Math.abs(r.shareChange),2)} 个百分点</small>`;
  const value=r.item.untracked?'未跟踪':detail.metric==='share'?(!r.inScope?'其他赛道':r.periodShare==null?'—':esc(formatShare(r.periodShare))+shareDelta):detail.metric==='current'?noun(r.total):signed(r.net);
  const label=`<i></i>${esc(r.name)}<b>${value}</b>`;
  const attrs=`class="lineKey peerKey" style="--c:${linePalette[i]}"`;
  if(isPinned(r.name)||rows.length===1)return `<span ${attrs}>${label}</span>`;
  return `<button ${attrs} data-do="remove" data-name="${esc(r.name)}" title="从对比中移除 ${esc(r.name)}">${label}${icon('close',14)}</button>`;
 }).join('');
 if(rows[0].item.untracked)return '';
 if(detail.metric!=='current')return `<span class="lineKey" style="--c:${linePalette[0]}"><i></i>${esc(detail.key)}</span>`;
 return `<span class="lineKey" style="--c:${linePalette[0]}"><i></i>本期</span>${rows[0].before==null?'':'<span class="lineKey"><i class="dashed"></i>前期</span>'}`;
}
function sourceLines(row){
 const p=row.item;
 const first=timeline.days[detail.first],last=timeline.days[detail.last];
 const links=[['npm',p.js,p.n],['PyPI',p.py,p.p]].filter(t=>t[1]&&(registry==='total'||t[0]===registryName())).map(([type,pkg,arr])=>{
  const count=completeSum(arr.slice(detail.first,detail.last+1));
  const href=type==='npm'?npmURL+'range/'+first+':'+last+'/'+pkg:pyUrl([pkg],first,last);
  return `<a target="_blank" rel="noopener" href="${esc(href)}"><span>${type}</span><strong>${esc(pkg)}</strong><b>${count==null?'记录不全':dec(count)+' 次'}</b></a>`;
 });
 if(!links.length)return '';
 return `<section class="sources detailSources"><h2>主包与数据来源</h2>${links.join('')}<p class="footnote">${p.org?'原文只公布了 '+esc(p.org)+' 的汇总数，此产品线按母公司合计和环比推定。':'按原文 11 月榜单下载量和环比推定主包。'}点击包名查看所选日期的来源记录。</p></section>`;
}

function formatShare(v){
 return v==null?'—':v>0&&v<0.005?'<0.01%':dec(v,2)+'%';
}
function axisLabel(n){
 const magnitude=Math.abs(n),prefix=n<0?'−':'';
 return prefix+(magnitude>=1e8?dec(magnitude/1e8,Number.isInteger(magnitude/1e8)?0:1)+'亿':magnitude>=1e4?dec(magnitude/1e4,Number.isInteger(magnitude/1e4)?0:1)+'万':dec(magnitude));
}
function plotStep(span){
 const base=10**Math.floor(Math.log10(span/4));
 return Math.max(1,[1,2,2.5,5,10].map(k=>base*k).find(x=>x>=span/4)||base*10);
}
function drawTimeline(){
 if(!detail)return;
 const box=$('#timelinePlot'),W=box.clientWidth,H=box.clientHeight;
 if(!W||!H)return;
 const current=detail.metric==='current',days=selectedDates(),len=days.length;
 const rows=visibleStats(),single=!peerView()&&rows.length===1;
 const shares=detail.metric==='share';
 const curves=detail.average?rows.map(r=>weeklyTrend(r,detail.base,detail.first)):rows;
 const data=rows.map((r,i)=>({
  launch:!companyView()&&registry!=='pypi'&&(registry==='npm'||!r.item.py)&&past.records[r.name]?.npmLaunch,
  title:single&&!shares?(current?'本期':chartTypes[detail.metric]):r.name,values:curves[i][detail.metric],color:linePalette[i],untracked:r.item.untracked||(shares&&!r.inScope)
 })).filter(d=>!d.untracked);
 if(detail.average&&data.length&&!data.some(d=>d.values.some(v=>v!=null))){
  currentChart=null;
  box.innerHTML='<div class="missingSeries"><b>暂无完整的 7 日数据</b><span>可更换日期或取消勾选“7 日平均”。</span></div>';
  return;
 }
 if(shares&&!data.some(d=>d.values.some(v=>v!=null))){
  currentChart=null;
  box.innerHTML=`<div class="missingSeries"><b>暂无可比数据</b><span>${data.length?'所选日期的全量数据缺失或为零。':'请勾选当前范围内有下载记录的项目，或切换下载来源。'}</span></div>`;
  return;
 }
 if(!data.length){
  currentChart=null;
  box.innerHTML=`<div class="missingSeries"><b>未跟踪所选${companyView()?'公司':'项目'}的 ${registryName()} 主包</b><span>可以切回总量查看已收录的下载记录。</span></div>`;
  return;
 }
 if(single&&current&&rows[0].before!=null)data.push({title:'前期',launch:data[0].launch,values:curves[0].previous,color:'#949fba',previous:true});
 const numbers=data.flatMap(d=>d.values).filter(n=>n!=null);
 const low=Math.min(0,...numbers),high=Math.max(0,...numbers);
 const step=shares?(high>80?25:plotStep(Math.max(high,0.0004)*1e4)/1e4):plotStep(Math.max(high-low,4));
 const yMin=Math.floor(low/step)*step,yMax=Math.ceil(high/step)*step||(!yMin?step*4:0);
 const left=W<550?64:78,right=W-26,top=16,bottom=H-30;
 const x=i=>len===1?(left+right)/2:left+i*(right-left)/(len-1);
 const y=n=>bottom-(n-yMin)/(yMax-yMin)*(bottom-top);
 const grid=[];
 for(let v=yMin;v<=yMax;v+=step){
  grid.push(`<line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="${v===0?'#b9c6dd':'#e8edf4'}" ${v===0?'':'stroke-dasharray="3 4"'}/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${shares?+v.toPrecision(5)+'%':axisLabel(v)}</text>`);
 }
 const ticks=Math.min(len,Math.max(3,Math.floor((right-left)/82)+1),9);
 for(let j=0;j<ticks;j++){
  const i=ticks===1?0:Math.round(j*(len-1)/(ticks-1));
  grid.push(`<text x="${x(i)}" y="${H-6}" text-anchor="middle">${days[i].slice(5).replace('-','/')}</text>`);
 }
 const strokes=data.map(({values,color,previous})=>{
  const path=tracePath(values,x,y);
  const area=single&&!previous&&current&&values.every(Number.isFinite)&&len>1?`<path d="${path}L${x(len-1)} ${bottom}H${x(0)}Z" fill="url(#plotFill)"/>`:'';
  const dots=values.map((v,i)=>v!=null&&(len<=7||i===len-1||(values[i-1]==null&&values[i+1]==null))?`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${color}" stroke="#fff" stroke-width="1.5"/>`:'').join('');
  return area+`<path d="${path}" stroke="${color}" fill="none" stroke-width="${previous?1.9:len>120?1.75:2.45}" stroke-linecap="round" stroke-linejoin="round" ${previous?'stroke-dasharray="5 5"':''}/>${dots}`;
 }).reverse().join('');
 box.innerHTML=`<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="${chartTypes[detail.metric]}${detail.average?' · 7 日平均':''}">${grid.join('')}<defs><linearGradient id="plotFill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#416bf6" stop-opacity=".17"/><stop offset="1" stop-color="#416bf6" stop-opacity=".01"/></linearGradient></defs>${strokes}<g id="crosshair"></g></svg><div id="readout" hidden></div>`;
 currentChart={i:len-1,show(i){
  this.i=Math.max(0,Math.min(len-1,i));i=this.i;
  const spot=x(i);
  const values=data.map(d=>({...d,v:d.values[i]}));
  $('#crosshair').innerHTML=`<line x1="${spot}" x2="${spot}" y1="${top}" y2="${bottom}" stroke="#7787aa" stroke-dasharray="3 3"/>`+values.filter(d=>d.v!=null).map(d=>`<circle cx="${spot}" cy="${y(d.v)}" r="4.3" stroke="white" stroke-width="1.8" fill="${d.color}"/>`).join('');
  const label=$('#readout');
  label.innerHTML=`<b>${fmtDate(days[i])}${detail.average?' · 7 日平均':''}</b>`+values.map(d=>`<div><i style="--c:${d.color}"></i><span>${esc(d.title)}${d.previous?' '+shift(days[i],-len).slice(5).replace('-','/'):''}</span><strong>${current&&d.launch&&d.launch>(d.previous?shift(days[i],-len):days[i])?'未发布':d.v==null?(detail.average?'无完整记录':'无记录'):shares?esc(formatShare(d.v)):(!current&&d.v>0?'+':'')+dec(d.v,detail.average?1:0)}</strong></div>`).join('');
  label.hidden=false;
  label.style.left=Math.max(0,Math.min(W-label.offsetWidth,spot+16+label.offsetWidth<W?spot+16:spot-16-label.offsetWidth))+'px';
 },hide(){
  $('#crosshair').replaceChildren();$('#readout').hidden=true;
 }};
 function locate(e){
  const pos=e.clientX-box.getBoundingClientRect().left;
  currentChart.show(Math.round((pos-left)/(right-left)*(len-1)));
 }
 box.onpointermove=locate;box.onpointerdown=locate;
 box.onpointerleave=e=>{if(e.pointerType!=='touch')currentChart.hide()};
 box.onblur=()=>currentChart.hide();
 box.onkeydown=e=>{
  if(e.key==='Escape')currentChart.hide();
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();currentChart.show(currentChart.i+(e.key==='ArrowLeft'?-1:1));
  }
 };
}
function drawScrubber(){
 const area=$('#scrubber'),len=timeline.days.length;
 const measures=visibleStats().filter(r=>!r.item.untracked).map(r=>r.item.values);
 const raw=detail.metric==='share'?detail.base.values:timeline.days.map((_,i)=>completeSum(measures.map(v=>v[i])));
 const totals=detail.average?raw.map((_,i)=>weekMean(raw,i)):raw;
 const hi=Math.max(...totals.filter(v=>v!=null),1);
 const shape=tracePath(totals,i=>1000*i/(len-1),v=>40-v/hi*36);
 area.innerHTML=`<div class="miniRail"><svg width="100%" height="100%" viewBox="0 0 1000 43" preserveAspectRatio="none" aria-hidden="true"><path d="${shape}" fill="none" stroke="#9aafd6" stroke-width="1.15" vector-effect="non-scaling-stroke"/></svg><div class="selection" data-edge="move"><button type="button" class="handle start" role="slider" aria-label="调整开始日期" data-edge="first"></button><button type="button" class="handle end" role="slider" aria-label="调整结束日期" data-edge="last"></button></div></div>
 <div class="railInfo"><span>${fmtDate(timeline.days[0])}</span><b>拖动选区或两端调整日期</b><span>${fmtDate(timeline.days.at(-1))}</span></div>`;
 const rail=area.querySelector('.miniRail'),sel=area.querySelector('.selection'),info=area.querySelector('b');
 const paint=(a,b)=>{
  sel.style.left=(100*a/(len-1))+'%';
  sel.style.width=(100*(b-a)/(len-1))+'%';
  for(const el of sel.querySelectorAll('button')){
   const first=el.dataset.edge==='first';
   el.setAttribute('aria-valuemin',first?0:a);
   el.setAttribute('aria-valuemax',first?b:len-1);
   el.setAttribute('aria-valuenow',first?a:b);
   el.setAttribute('aria-valuetext',timeline.days[first?a:b]);
  }
 };
 paint(detail.first,detail.last);
 rail.onpointerdown=e=>{
  if(e.button!==0)return;
  const startX=e.clientX,w=rail.clientWidth;
  const kind=e.target.closest('[data-edge]')?.dataset.edge;
  const first=detail.first,last=detail.last;
  let a=first,b=last;
  const clamp=(v,lower,upper)=>Math.max(lower,Math.min(upper,v));
  rail.setPointerCapture(e.pointerId);
  function update(event){
   const delta=Math.round((event.clientX-startX)*(len-1)/w);
   if(kind==='first')a=clamp(first+delta,0,last);
   else if(kind==='last')b=clamp(last+delta,first,len-1);
   else{
    const pos=kind==='move'?first+delta:Math.round((event.clientX-rail.getBoundingClientRect().left)*(len-1)/w-(last-first)/2);
    a=clamp(pos,0,len-1-(last-first));b=a+last-first;
   }
   paint(a,b);info.textContent=daySpan(a,b);
  }
  if(!kind)update(e);
  rail.onpointermove=update;
  rail.onpointerup=event=>{
   update(event);rail.onpointermove=rail.onpointerup=null;
   if(a!==first||b!==last)setDates(a,b);else info.textContent='拖动选区或两端调整日期';
  };
  rail.onpointercancel=()=>{rail.onpointermove=rail.onpointerup=null;paint(first,last);info.textContent='拖动选区或两端调整日期'};
 };
 rail.onkeydown=e=>{
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
  e.preventDefault();
  const edge=e.target.dataset.edge,step=e.key==='ArrowLeft'?-1:1;
  setDates(detail.first+(edge==='first'?step:0),detail.last+(edge==='last'?step:0));
  $('[data-edge="'+edge+'"]')?.focus({preventScroll:true});
 };
}


function drawPeerRows(){
 const region=$('#peerRows'),peers=peerView(),org=companyView();
 const group=groupMembers();
 if(!group.length){region.replaceChildren();return}
 const groupNames=group.map(g=>g.name);
 const names=org?groupNames:[...new Set([...groupNames,...detail.selected])];
 const shares=!org&&detail.metric==='share',stats=names.map(projectStats);
 const all=fullHistory();
 if(all&&['before','net','growth','shareChange'].includes(detail.sort))detail.sort=shares?'periodShare':'total';
 if(shares)applyShares(stats,detail.base);
 if(shares&&['net','growth'].includes(detail.sort))detail.sort='periodShare';
 if(!shares&&['periodShare','shareChange'].includes(detail.sort))detail.sort=peers&&!all?'net':'total';
 const rows=sortKnown(stats,detail.sort,detail.dir);
 const max=Math.max(1,...rows.map(r=>Math.abs(r.net||0)));
 const hdr=(key,text)=>`<th aria-sort="${detail.sort===key?(detail.dir===1?'ascending':'descending'):'none'}">${button('sort',text+icon(detail.sort===key?'down':'sort',14),'colSort',`data-by="${key}"`)}</th>`;
 const header=org?'产品线明细':peers||names.length>groupNames.length?'项目明细':'同赛道项目';
 const info=org?'单独推定的产品线只计入母公司汇总。':shares?'勾选只影响上方曲线，分母为当前赛道全量。':'勾选项目更新上方曲线，点击项目名称查看详情。';
 const columns=all?hdr('total','累计下载量')+(shares?hdr('periodShare','占比'):'<th>日均下载量</th>'):
  hdr('total','本期')+hdr('before','前期')+(shares?hdr('periodShare','占比')+hdr('shareChange','变化'):hdr('net','净增')+hdr('growth','环比'));
 const body=rows.map(r=>{
  const isSelf=!org&&isPinned(r.name);
  const choose=org?'':peerCheckbox(r.name);
  const extra=r.item.untracked?registryName()+' 未跟踪':org&&r.item.org?'推定':!groupNames.includes(r.name)?cat(r.id):'';
  const title=`${logo(r.name)}<span>${esc(r.name)}${extra?'<small>'+esc(extra)+'</small>':''}</span>`;
  const cls=r.net>0?'pos':r.net<0?'neg':'';
  const bar=r.net==null?'':`<span class="netBar"><i style="width:${Math.abs(r.net)/max*50}%;${r.net<0?'right':'left'}:50%"></i></span>`;
  const pp=r.shareChange;
  let cells=all?'':`<td title="${plain(r.before)}">${noun(r.before)}</td>`;
  if(shares){
   cells+=`<td>${esc(formatShare(r.periodShare))}</td>`;
   if(!all)cells+=`<td class="${pp>0?'pos':pp<0?'neg':''}">${pp==null?'—':sign(+pp.toFixed(2))+dec(Math.abs(pp),2)}</td>`;
  }else if(all){
   cells+=`<td>${r.total==null?'—':noun(r.total/lengthOf())}</td>`;
  }else{
   cells+=`<td title="${plain(r.net)}"><div class="netCell ${cls}">${bar}<b>${signed(r.net)}</b></div></td><td>${delta(r.growth,1)}</td>`;
  }
  return `<tr class="${isSelf?'selfRow':''}" ${isSelf?'':'data-peek="'+esc(r.name)+'"'}><td><div class="peerLabel">${choose}${isSelf?'<span class="selfTitle">'+title+'</span>':'<button data-project="'+esc(r.name)+'">'+title+'</button>'}</div></td>
  <td title="${plain(r.total)}">${noun(r.total)}</td>${cells}</tr>`;
 }).join('');
 region.innerHTML=`<div class="peerHeading"><div><h2>${header}</h2><span>${info}</span></div>${peers?button('csv',icon('download',16)+'导出所选','quiet'):''}</div>
 <div class="rowFrame"><table class="compareRows${all?' allRows':''}"><thead><tr><th>${org?'产品线':'项目'}</th>${columns}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function changeDetail(resetFocus=false){
 drawDetail();saveLink();if(resetFocus)window.scrollTo(0,0);
}
function setDates(first,last){
 if(!Number.isInteger(first)||first<0||first>last||last>=timeline.days.length)return;

 detail.first=first;detail.last=last;

 changeDetail();
}
function customDates(){
 const earliest=timeline.days[0],last=timeline.days.at(-1);
 const control=(key,label,date)=>`<label>${label}<input required id="${key}" type="date" min="${earliest}" max="${last}" value="${date}"></label>`;
 modal('自定义时间范围',`<form id="dateForm"><div>${control('fromDate','开始日期',timeline.days[detail.first])}${control('toDate','结束日期',timeline.days[detail.last])}</div>
 <p class="note" id="rangeDescription"></p>
 <div class="dateFoot">${button('issueDate','原文同期','quiet')}<button type="submit" class="btn primarybtn">应用日期</button></div></form>`,'customBox');
 const form=$('#dateForm');
 function describe(){
  const a=timeline.days.indexOf($('#fromDate').value),b=timeline.days.indexOf($('#toDate').value),len=b-a+1;
  const ok=a>=0&&b>=a;
  form.querySelector('[type=submit]').disabled=!ok;
  $('#rangeDescription').textContent=ok?`本期共 ${len} 天。${a>=len?'与 '+daySpan(a-len,a-1)+' 比较。':'没有完整的前期记录，仅展示下载量。'}`:`请选择 ${fmtDate(earliest)} 至 ${fmtDate(last)} 内的有效起止日期。`;
  return ok?[a,b]:null;
 }
 describe();
 form.oninput=describe;
 form.onsubmit=e=>{e.preventDefault();const pair=describe();if(pair){overlay.close();setDates(...pair)}};
}
function choosePeers(){
 const draft=new Set(detail.selected),org=companyView();
 const companyOf=new Map([...timeline.orgs.values()].flatMap(c=>c.parts.map(p=>[p,c.name])));
 const pool=org?[...timeline.orgs.values()]:[...timeline.projects.values()].filter(p=>p.id)
  .sort((a,b)=>Number(b.id===detail.id)-Number(a.id===detail.id)||a.id-b.id);
 const hint=org?'搜索公司或旗下产品':'搜索项目、公司或 SDK 包名';
 modal(org?'选择对比公司':'选择对比项目',`<label class="input">${icon('search',19)}<input id="peerSearch" autocomplete="off" aria-label="${hint}" placeholder="${hint}"></label>
 <div class="chosen"></div><div class="peerPickList"></div>
 <div class="pickerFooter"><span></span>${button('clearPeers','清空','quiet')}${button('applyPeers','确认对比','btn primarybtn')}</div>`,'peerPicker');
 const field=$('#peerSearch');
 function update(){
  const q=field.value.toLowerCase().trim();
  $('.chosen').innerHTML=[...draft].map(n=>isPinned(n)?`<span>${esc(n)}（当前）</span>`:`<button data-delete="${esc(n)}">${esc(n)} ${icon('close',13)}</button>`).join('');
  const sorted=pool.filter(p=>{
   const terms=org?[p.name,...p.parts]:[p.name,cat(p.id),companyOf.get(p.name),p.js,p.py];
   return terms.join(' ').toLowerCase().includes(q);
  });
  const list=$('.peerPickList'),pos=list.scrollTop;
  list.innerHTML=sorted.map(p=>{
   const locked=isPinned(p.name)||(draft.size>=linePalette.length&&!draft.has(p.name));
   const subtitle=p.untracked?registryName()+' 未跟踪':org?p.parts.filter(name=>!timeline.projects.get(name).untracked).length+' 条产品线':cat(p.id);
   return `<label><input type="checkbox" value="${esc(p.name)}" ${draft.has(p.name)?'checked':''} ${locked?'disabled':''}>${logo(p.name)}<span>${esc(p.name)}</span><small>${esc(subtitle)}</small></label>`;
  }).join('')||'<p class="empty">没有找到匹配的'+(org?'公司':'项目')+'</p>';
  list.scrollTop=pos;
  $('.pickerFooter span').textContent='已选 '+draft.size+' / '+Math.min(pool.length+(detail.kind==='project'&&!detail.id?1:0),linePalette.length);
  $('[data-do="applyPeers"]').disabled=!draft.size;
 }
 field.oninput=()=>{update();$('.peerPickList').scrollTop=0};
 $('.peerPickList').onchange=e=>{const el=e.target;if(el.checked)draft.add(el.value);else draft.delete(el.value);update()};
 $('.chosen').onclick=e=>{const btn=e.target.closest('[data-delete]');if(btn){draft.delete(btn.dataset.delete);update()}};
 $('[data-do="applyPeers"]').onclick=()=>{if(draft.size){detail.selected=[...draft];overlay.close();changeDetail()}};
 $('[data-do="clearPeers"]').onclick=()=>{draft.clear();if(!peerView())draft.add(detail.key);update()};
 field.onkeydown=e=>{if(e.key==='Enter')$('.peerPickList input:enabled')?.click()};
 field.focus();update();
}
function togglePeer(name,trigger){
 if(isPinned(name)||!canCompare(name))return;
 const has=detail.selected.includes(name);
 if(has&&detail.selected.length===1){note('请至少保留一个项目');return}
 if(!has&&detail.selected.length>=linePalette.length){note('最多同时比较 '+linePalette.length+' 个项目');drawPeerRows();return}
 detail.selected=has?detail.selected.filter(n=>n!==name):[...detail.selected,name];
 changeDetail();
 if(trigger){
  const group=trigger.closest('.trendPeers')?'.trendPeers':'#peerRows';
  const replacement=$$(group+' [data-peer]').find(el=>el.dataset.peer===name);
  (replacement||$('.morePeers'))?.focus({preventScroll:true});
 }
}
function exportDetail(){
 const lines=[[companyView()?'母公司':'项目','起始日期','截至日期','本期次数','前期次数','净增次数','环比（%）','日期','当天下载','对应前期日期','前期当日下载','当日净增','累计净增','npm 包','npm 当日下载','PyPI 包','PyPI 当日下载','下载口径','本期占全量（%）','占比变化（百分点）','当日占全量（%）','跟踪状态','全量对比范围','纳入数量','本期全量（次）','前期全量（次）','当日全量（次）']];
 if(detail.average)lines[0].push('7 日平均下载','前期 7 日平均下载','7 日平均净增','按 7 日平均净增累加','近 7 日占全量（%）');
 for(const r of visibleStats()){
  const p=r.item;
  const week=detail.average?weeklyTrend(r,detail.base,detail.first):null;
  selectedDates().forEach((date,i)=>{
   const j=detail.first+i;
   lines.push([r.name,timeline.days[detail.first],timeline.days[detail.last],r.total,r.before,r.net,r.growth?.toFixed(5),date,r.current[i],shift(date,-lengthOf()),r.previous[i],r.diff[i],r.cumulative[i],registry==='pypi'?'':p.js,registry==='pypi'?'':p.n?.[j],registry==='npm'?'':p.py,registry==='npm'?'':p.p?.[j],registryName(),r.periodShare?.toFixed(5),r.shareChange?.toFixed(5),r.share?.[i]?.toFixed(5),p.untracked?'未跟踪':r.inScope?'已跟踪':'范围外',comparisonName(),detail.base.names.size,detail.base.total,detail.base.before,detail.base.current[i]]);
   if(week)lines.at(-1).push(...[week.current,week.previous,week.diff,week.cumulative,week.share].map(arr=>arr[i]?.toFixed(5)));
  });
 }
 const csv=lines.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 a.download='InfraIndex-'+registryName()+'-'+(detail.average?'7日平均-':'')+(peerView()?'同行对比':detail.key.replaceAll('/','-'))+'-'+timeline.days[detail.first]+'-'+timeline.days[detail.last]+'.csv';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
document.addEventListener('click',e=>{
 const link=e.target.closest('[data-peek]');
 if(link&&!e.target.closest('input,button,a')){openProject(link.dataset.peek);return}
 const el=e.target.closest('[data-do]');
 if(!el||!detail)return;
 const {do:action,kind,by,num,name}=el.dataset;
 const len=lengthOf(),end=timeline.days.length-1;
 switch(action){
  case 'board':showBoard(mode);break;
  case 'dates':customDates();break;
  case 'picker':choosePeers();break;
  case 'days':{const last=Math.max(detail.last,+num-1);setDates(last-Number(num)+1,last);break}
  case 'earlier':{const shiftBy=Math.min(detail.first,len);setDates(detail.first-shiftBy,detail.last-shiftBy);break}
  case 'later':{const shiftBy=Math.min(end-detail.last,len);setDates(detail.first+shiftBy,detail.last+shiftBy);break}
  case 'all':setDates(0,end);break;
  case 'latest':setDates(end-len+1,end);break;
  case 'issueDate':{overlay.close();const i=timeline.days.indexOf(baseEnd);setDates(i-27,i);break}
  case 'peers':compareSelection();break;
  case 'resetPeers':detail.selected=[detail.key];changeDetail();break;
  case 'remove':togglePeer(name);break;
  case 'sort':detail.dir=detail.sort===by?-detail.dir:-1;detail.sort=by;drawPeerRows();break;
  case 'metric':detail.metric=kind;detail.restoreMetric=null;changeDetail();break;
  case 'csv':exportDetail();break;
 }
});
document.addEventListener('change',e=>{
 if(e.target.id==='weekAverage'){
  detail.average=e.target.checked;
  changeDetail();
  $('#weekAverage').focus({preventScroll:true});
 }
 if(e.target.id==='peerSector')goDetail('compare',+e.target.value,{metric:detail.metric});
 if(e.target.matches('[data-peer]'))togglePeer(e.target.dataset.peer,e.target);
});
function compareSelection(){
 if(detail&&(peerView()||!detail.id)){choosePeers();return}
 if(detail?.id&&(detail.selected.length>1||detail.metric==='share')){
  goDetail('compare',detail.id,{names:detail.selected,metric:detail.metric});return;
 }
 const id=detail?.id||(tab==='sector'?sector:2);
 goDetail('compare',id,{lead:detail?.id?detail.key:null});
}
$('#compareNav').onclick=compareSelection;
window.addEventListener('popstate',readRoute);
window.addEventListener('resize',()=>{if(detail)drawTimeline()});
if('scrollRestoration' in history)history.scrollRestoration='manual';
readRoute();
