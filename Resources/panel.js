'use strict';
const $ = id => document.getElementById(id);
const send = (action,args={}) => window.webkit.messageHandlers.clock.postMessage({action,...args});
const pad = n => String(n).padStart(2,'0');
const time = t => t == null ? '--:--' : pad(Math.floor(t/60)%24)+':'+pad(t%60);
const duration = t => Math.floor(t/60)+' 小时 '+pad(t%60)+' 分';
const {floor,min,max} = Math;
let state, page='today', month, editDay, nextAction, noticeTimer, ready=false;
ready=true;
function scene(){
 if(!state)return;
 const row=state.book.days[state.key];
 const r=rulesFor(state.key);
 const lunch=r.lunch&&state.minute>=r.lunchFrom&&state.minute<r.lunchTo;
 const mode=row?.end!=null?'rest':lunch?'lunch':!row?'idle':state.status==='可以下班'?'home':'work';
 const food=lunch&&state.minute-r.lunchFrom<min(15,Math.ceil((r.lunchTo-r.lunchFrom)/3));
 ranch.show(mode,state.visible&&page==='today'&&!state.reduce,state.timestamp,state.sky,state.book.weather!==false,state.city.name,state.offset,food);
}
function note(text){
 clearTimeout(noticeTimer);$('notice').textContent=text;$('notice').hidden=false;
 noticeTimer=setTimeout(()=>$('notice').hidden=true,2600);
}
function select(tab){
 if(tab!==page)window.scrollTo(0,0);
 page=tab;$('notice').hidden=true;
 for(const button of document.querySelectorAll('[data-tab]')){
   const selected=button.dataset.tab===tab;
   button.setAttribute('aria-pressed',selected);$(button.dataset.tab).hidden=!selected;
 }
 if(state) render(state);
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>select(b.dataset.tab);
const flags=['weather','auto','weekdaysOnly','stages','morning','evening','login'];
for(const id of flags)$(id).onchange=()=>send('toggle',{key:id,value:$(id).checked});
function updateCountdown(text){
 if(!state || state.countdown==null)return;
 state.countdown=text;
 $('remaining').textContent=text;
}
function render(s){
 if(state?.key!==s.key)month=s.key.slice(0,7);
 state=s;
 const plan=rulesFor(s.key);renderPlan(s.plan);
 const {key,minute,book,worked,earliest,status}=s, shift=book.days[key], done=shift?.end!=null;
 $('date').textContent=Number(key.slice(5,7))+' 月 '+Number(key.slice(8))+' 日　星期'+'日一二三四五六'[s.weekday-1];
 $('status').textContent=status;
 $('status').className=!shift||status==='早退'?'warn':'';
 $('source').textContent=shift?.automatic?'· 解锁打卡':'';
 $('start').textContent=time(shift?.start);
 $('end').textContent=time(done?shift.end:earliest);
 $('outLabel').textContent=(done?'下班时间':'最早下班')+((done?shift.end:earliest)>=1440?' · 次日':'');
 $('editOut').className=done?'editable':'';
 $('worked').textContent='已工作 '+duration(worked);
 $('remaining').textContent=done?(shift.end===earliest?'准点下班':(shift.end<earliest?'早走 ':'多工作 ')+Math.abs(shift.end-earliest)+' 分钟'):s.countdown??('目标 '+workLength(goalOf(plan)));
 $('bar').style.width=min(worked/goalOf(plan)*100,100)+'%';
 stages(shift,plan);
 $('punch').textContent=!shift?'上班打卡':done?'修改打卡时间':'下班打卡';
 $('punch').className='primary'+(shift&&(done||minute<earliest)?' secondary':'');
 $('hint').textContent=!shift?(book.skipped===key?'今天已暂停自动打卡':!book.auto?'解锁打卡已关闭，可在设置中开启':book.weekdaysOnly?'已开启工作日解锁打卡':'已开启每日解锁打卡'):done?'今天辛苦了，明天见':'';
 $('hint').hidden=!!shift&&!done;
 for(const id of flags)$(id).checked=id==='login'?s.login:id==='weather'?book.weather!==false:book[id];
 $('weekdaysOnly').disabled=!book.auto&&!book.morning;
 $('loginHint').textContent=s.approval?'请在系统设置的「登录项与扩展」中允许启动。':s.login?'':'自动打卡和提醒需要应用在后台运行。';
 if(page==='month') calendar();
 scene();
}
// Work times are local minutes. Each shift retains the plan it was recorded under.
function rulesFor(key){
 const row=state.book.days[key];
 return row ? (row.schedule??state.legacy) : state.plan;
}
function netMinutes(start,end,r){
 return end-start-(r.lunch?max(0,min(r.lunchTo,end)-max(start,r.lunchFrom)):0);
}
const goalOf=r=>r.automatic?netMinutes(r.typical,r.minimum,r):r.hours;
function earliestEnd(start,r){
 if(r.flexible===false)return r.minimum;
 let end=start+goalOf(r);
 if(r.lunch&&start<r.lunchTo&&end>r.lunchFrom)end+=r.lunchTo-max(r.lunchFrom,start);
 return r.flexible===true?end:max(end,r.minimum)
}
const workLength=n=>floor(n/60)+' 小时'+(n%60?' '+n%60+' 分':'');
$('checkUpdate').onclick=()=>{
 $('updates').showModal();
 $('updateInfo').textContent='正在检查 GitHub 发布版本…';
 $('checkUpdate').disabled=true;
 send('checkUpdate')
};
function updateResult(text){
 $('checkUpdate').disabled=false;
 $('updateInfo').textContent=text+' · 当前 '+state.version
}
$('dismissUpdate').onclick=()=>$('updates').close();
$('releases').onclick=()=>send('releases');
function renderPlan(r){
 $('version').textContent='牛马日记  v'+state.version;
 $('planHeadline').textContent=time(planStart(r))+'–'+time(r.minimum)+'  ·  '+(r.flexible===false?'固定上下班':'弹性上下班');
 $('planSub').textContent='每日 '+workLength(goalOf(r))+'  ·  '+(r.lunch?'午休 '+time(r.lunchFrom)+'–'+time(r.lunchTo):'不扣午休');
 const t=state.timing;
 const half=t.follow&&t.from===planStart(r)-30&&t.to===planStart(r)+30;
 $('autoHint').textContent=(half?'上班前后半小时（'+time(t.from)+'–'+time(t.to)+'）':time(t.from)+'–'+time(t.to)+' ' )+'首次解锁时打卡';
 const next=state.book.weekdaysOnly?'下一工作日':'次日';
 $('remindHint').textContent=time(t.to+t.delay)+' 未打上班卡时提醒，漏打下班卡'+next+'提醒';
 $('stages').disabled=!r.lunch;
 $('cityName').textContent=state.city.name+'天气';
}
const fields=['typical','minimum','lunchFrom','lunchTo'];
// Recover the equivalent start for a v1.3.0 plan entered as net hours.
function planStart(r){
 if(r.automatic)return r.typical;
 let start=r.minimum-r.hours;
 if(r.lunch&&start<r.lunchTo)start-=r.lunchTo-r.lunchFrom;
 return max(start,r.rollover);
}
function loadPlan(r){
 for(const key of fields)$(key).value=time(key==='typical'?planStart(r):r[key]);
 $('useLunch').checked=r.lunch;
 $('flexible').checked=r.flexible!==false;
 estimate();
}
function scheduleError(text){
 $('estimate').classList.add('invalid');
 $('estimate').textContent=text;
 $('commitPlan').disabled=true;
}
function estimate(){
 const r={automatic:true,flexible:$('flexible').checked,lunch:$('useLunch').checked,rollover:state.plan.rollover};
 $('flexHelp').textContent=r.flexible?'按实际到岗时间算，早到早走，晚到晚走，午休不计工时。':'按设定的下班时间倒计时，月报按实际工时判断达标。';
 if(r.flexible&&!r.lunch)$('flexHelp').textContent='按实际到岗时间算，早到早走，晚到晚走。';
 $('lunchFrom').disabled=$('lunchTo').disabled=!r.lunch;
 for(const key of fields){
  const n=key.startsWith('lunch')&&!r.lunch?state.plan[key]:readClock($(key));
  if(!Number.isFinite(n))return scheduleError('请用 24 小时制填写，例如 09:30。');
  r[key]=n;
 }
 if(r.typical>=r.minimum)return scheduleError('下班时间须晚于上班时间。');
 if(r.lunch&&(r.lunchFrom<r.typical||r.lunchFrom>=r.lunchTo||r.lunchTo>=r.minimum))return scheduleError('请把午休安排在上下班时间内，结束时间须晚于开始时间。');
 r.rollover=min(360,max(0,r.typical-30));
 r.hours=goalOf(r);
 if(r.hours<=0||earliestEnd(r.typical,r)>=1440+r.rollover)return scheduleError('请检查上下班时间和午休时段。');
 const actual=state.book.days[state.key];
 const start=actual&&actual.end==null?actual.start:r.typical;
 const end=earliestEnd(start,r);
 $('estimate').classList.remove('invalid');
 $('estimate').textContent='每日净工时 '+workLength(r.hours)+(r.lunch?'  ·  午休 '+workLength(r.lunchTo-r.lunchFrom):'  ·  不扣午休')+'\n'+(actual&&actual.end==null?'今天 ':'示例 ')+time(start)+' 上班，'+(r.flexible?'预计 ':'固定 ')+(end>=1440?'次日 ':'')+time(end)+' 下班';
 $('commitPlan').disabled=false;
 return r;
}
for(const key of fields){
 const f=$(key);f.type='text';f.inputMode='numeric';f.maxLength=5;f.autocomplete='off';
 f.onfocus=()=>f.select();
 f.onblur=()=>{const n=readClock(f);if(Number.isFinite(n))f.value=time(n);estimate()};
}
$('planForm').oninput=estimate;
$('openPlan').onclick=()=>{loadPlan(state.plan);$('planDialog').showModal()};
$('resetPlan').onclick=()=>loadPlan(state.legacy);
$('closePlan').onclick=()=>$('planDialog').close();
$('planForm').onsubmit=e=>{e.preventDefault();const value=estimate();if(value)send('schedule',{value})};
function scheduleSaved(){$('planDialog').close();note('作息已保存，已完成的记录保持不变')}
const personalFields=['unlockFrom','unlockTo','remind'];
function defaultRange(){
 const r=state.plan,base=planStart(r);
 return [max(r.rollover,base-30),min(r.minimum-1,base+30)];
}
function setWindow(from,to,delay){
 $('unlockFrom').value=time(from);
 $('unlockTo').value=time(to);
 $('remind').value=time(min(state.plan.minimum,to+delay));
}
function personalError(text){
 $('personalHint').textContent=text;
 $('personalHint').className='invalid';
 $('saveTiming').disabled=true;
}
function readTiming(){
 const [from,to,remind]=personalFields.map(k=>readClock($(k)));
 const follow=$('followTime').checked;
 $('unlockFrom').disabled=$('unlockTo').disabled=follow;
 if(![from,to,remind].every(Number.isFinite))return personalError('请填写完整的时间，例如 09:30。');
 if(from<state.plan.rollover||from>to||to>=state.plan.minimum)
  return personalError('请选择 '+time(state.plan.rollover)+' 至 '+time(state.plan.minimum-1)+' 之间的有效时段。');
 if(remind<=to||remind>state.plan.minimum)
  return personalError('提醒时间须晚于自动打卡结束时间，且不晚于下班时间。');
 $('personalHint').className='';
 const next=state.book.weekdaysOnly?'下一工作日':'次日';
 $('personalHint').textContent='上班时间为 '+time(planStart(state.plan))+'，时段内首次解锁时打卡。\n'+time(remind)+' 还没打上班卡时提醒。漏打下班卡，'+next+'提醒。';
 $('saveTiming').disabled=false;
 return {follow,from,to,delay:remind-to};
}
function defaultTiming(){
 $('followTime').checked=true;
 setWindow(...defaultRange(),1);
 readTiming()
}
function openTiming(){
 const t=state.timing;
 $('followTime').checked=t.follow;
 setWindow(t.from,t.to,t.delay);
 readTiming();
 $('personalDialog').showModal();
}
$('editWindow').onclick=openTiming;
$('editReminder').onclick=()=>{openTiming();$('remind').focus()};
$('resetTiming').onclick=defaultTiming;
$('closeTiming').onclick=()=>$('personalDialog').close();
$('followTime').onchange=()=>{
 if($('followTime').checked)defaultTiming();
 else {readTiming();$('unlockFrom').focus()}
};
for(const key of personalFields){
 const f=$(key);f.type='text';f.inputMode='numeric';f.maxLength=5;f.autocomplete='off';
 f.onfocus=()=>f.select();
 f.oninput=()=>{
  const end=readClock(f);
  if(key==='unlockTo'&&Number.isFinite(end)&&f.value.length>=4)$('remind').value=time(min(state.plan.minimum,end+1));
  readTiming()
 };
 f.onblur=()=>{const n=readClock(f);if(Number.isFinite(n))f.value=time(n);readTiming()};
}
$('personalForm').onsubmit=e=>{e.preventDefault();const value=readTiming();if(value)send('personal',{value})};
function personalSaved(){$('personalDialog').close();note('个人打卡设置已保存')}
function openMissingCheckout(day){
 resetPanel();select('month');month=day.slice(0,7);calendar();
 if(state.book.days[day]?.end==null)edit(day,true)
}
const popular=[['深圳',22.54,114.06],['广州',23.13,113.26],['上海',31.23,121.47],['北京',39.90,116.41],['杭州',30.27,120.16],['成都',30.57,104.07],['武汉',30.59,114.30]].map(([name,latitude,longitude])=>({name,latitude,longitude,timezone:'Asia/Shanghai'}));
function showCities(list,defaultList=false){
 $('cityList').replaceChildren();
 $('cityInfo').textContent=defaultList?'常用城市':list===null?'暂时无法联网，请重试或选常用城市':list.length?'选择一个城市':'没找到，请换个名称或试试拼音';
 for(const city of list??popular){
  const b=document.createElement('button'),sub=document.createElement('small');
  b.textContent=city.name;
  sub.textContent=city.name===state.city.name&&city.timezone===state.city.timezone?'当前城市':[city.admin1,city.country].filter(Boolean).join(' · ');
  b.append(sub);b.onclick=()=>send('city',{value:city});
  $('cityList').append(b)
 }
}
$('openCity').onclick=()=>{$('cityQuery').value='';showCities(popular,true);$('cityDialog').showModal()};
$('closeCity').onclick=()=>$('cityDialog').close();
$('findCity').onsubmit=e=>{
 e.preventDefault();const query=$('cityQuery').value.trim();
 if(!query)return showCities(popular,true);
 $('cityList').replaceChildren();$('cityInfo').textContent='正在查找…';
 send('searchCity',{query})
};
function citySaved(){$('cityDialog').close();note('天气城市已切换至'+state.city.name)}
function stages(row,r){
 const box=$('stagesRow'),now=state.minute;
 const active=row&&row.end==null&&r.lunch&&row.start<r.lunchFrom&&state.earliest>r.lunchTo;
 box.hidden=!active;
 if(!active)return;
 const stops=[row.start,r.lunchFrom,r.lunchTo,state.earliest];
 const names=['上午','午休','下午'];
 for(let i=0;i<3;i++){
  const span=box.children[i],done=now>=stops[i+1],live=now>=stops[i]&&!done;
  span.className=done?'passed':live?(i===1?'pause':'current'):'';
  span.querySelector('b').textContent=(done?'✓ ':'')+names[i];
  span.style.setProperty('--fill',max(0,min(1,(now-stops[i])/(stops[i+1]-stops[i])))*100+'%')
 }
}

// A late start is independent of hours worked. Never infer a fixed schedule
// for older records that predate the flexible switch.
function lateMinutes(start,r){
 return r.flexible===false ? max(0,start-r.typical) : 0;
}
function lateDuration(n){return n<60?n+' 分钟':workLength(n)}
function dayMark(key,shift,today){
 if(key>today)return null;
 if(!shift)return ['missing','未打卡'];
 if(shift.end==null)return key===today?['pending','工作中']:['missing','缺下班卡'];
 const r=rulesFor(key);
 return shift.end>=earliestEnd(shift.start,r)&&netMinutes(shift.start,shift.end,r)>=goalOf(r)
   ?['met','已达标']:['pending','未达标'];
}
// Records are keyed by the workday. Keep 01:00 as minute 1500 until display,
// including when averaging 23:00 and 01:00 or crossing a month boundary.
function monthlyStats(period){
 const entries=[],lateByDay=new Map();
 let totalLate=0,hasFixed=false;
 for(const [key,s] of Object.entries(state.book.days)){
  if(!key.startsWith(period+'-')||key>state.key)continue;
  const r=rulesFor(key);
  if(r.flexible===false)hasFixed=true;
  const late=lateMinutes(s.start,r);
  if(late){
   lateByDay.set(Number(key.slice(-2)),late);
   totalLate+=late;
  }
  if(s.end==null)continue;
  const net=netMinutes(s.start,s.end,r),goal=goalOf(r);
  entries.push({key,start:s.start,end:s.end,net,goal,met:dayMark(key,s,state.key)[0]==='met'});
 }
 const count=entries.length;
 const sum=f=>entries.reduce((total,e)=>total+f(e),0);
 const avg=f=>count?Math.round(sum(f)/count):null;
 const longest=entries.reduce((best,e)=>!best||e.net>best.net?e:best,null);
 return {entries,count,longest,total:sum(e=>e.net),average:avg(e=>e.net),
  start:avg(e=>e.start),end:avg(e=>e.end),met:sum(e=>+e.met),
  extra:sum(e=>max(0,e.net-e.goal)),lateByDay,totalLate,
  showLate:hasFixed || (period===state.key.slice(0,7) && state.plan.flexible===false)};
}
const compactWork=n=>n==null?'—':floor(n/60)+'h '+pad(n%60)+'m';
const clockWithDay=n=>n==null?'—':(n>=1440?'次日 ':'')+time(n);
function showStats(report,days){
 const {entries,count,longest,total,average,start,end,met,extra,lateByDay,totalLate,showLate}=report;
 $('summaryDays').textContent=count+' 天';
 $('summaryTotal').textContent=compactWork(total);
 $('summaryAverage').textContent=compactWork(average);
 $('statsTitle').textContent=$('monthName').textContent+' · 工时统计';
 $('statsTotal').textContent=workLength(total);
 $('statsAverage').textContent=average==null?'—':workLength(average);
 $('statsRate').textContent=count?Math.round(100*met/count)+'%  ·  '+met+'/'+count+' 天':'—';
 $('statsExtra').textContent=count?workLength(extra):'—';
 $('statsStart').textContent=clockWithDay(start);
 $('statsEnd').textContent=clockWithDay(end);
 $('lateLegend').hidden=$('lateStats').hidden=$('lateHint').hidden=!showLate;
 $('lateDays').textContent=lateByDay.size+' 天';
 $('lateTotal').textContent=lateDuration(totalLate);
 $('statsPeak').textContent=longest?Number(longest.key.slice(-2))+' 日  ·  '+workLength(longest.net):'—';
 const chart=$('dailyChart');
 chart.replaceChildren();
 const byDate=new Map(entries.map(e=>[Number(e.key.slice(-2)),e]));
 for(let day=1;day<=days;day++){
  const entry=byDate.get(day);
  const bar=document.createElement('i');
  if(entry){
   bar.style.height=max(4,100*entry.net/max(1,longest.net))+'%';
   bar.className=entry.met?'met':'pending';
   bar.title=day+' 日 · '+workLength(entry.net)+' · '+(entry.met?'达标':'未达标');
  }
  const late=lateByDay.get(day);
  if(late){
   bar.dataset.late=late;
   bar.title=(bar.title||day+' 日')+' · 迟到 '+lateDuration(late);
  }
  if(bar.title){
   bar.setAttribute('aria-label',bar.title);
   bar.setAttribute('role','img')
  }
  chart.append(bar)
 }
 $('chartEnd').textContent=days+' 日';
 $('chartEmpty').hidden=count!==0;
}
$('summary').onclick=()=>$('statsDialog').showModal();
$('closeStats').onclick=()=>$('statsDialog').close();
function calendar(){
 const [y,m]=month.split('-').map(Number);
 const days=new Date(y,m,0).getDate();
 $('monthName').textContent=y+' 年 '+m+' 月';
 $('next').disabled=month>=state.key.slice(0,7);
 const report=monthlyStats(month);
 showStats(report,days);
 const grid=$('calendar');grid.replaceChildren();
 const weeks=Math.ceil(((new Date(y,m-1,1).getDay()+6)%7+days)/7);
 grid.style.setProperty('--day-height',floor(291/weeks)-5+'px');
 for(const c of '一二三四五六日'){const span=document.createElement('span');span.textContent=c;grid.append(span)}
 for(let i=0;i<(new Date(y,m-1,1).getDay()+6)%7;i++)grid.append(document.createElement('span'));
 for(let i=1;i<=days;i++){
   const k=month+'-'+pad(i),s=state.book.days[k],b=document.createElement('button');
   b.textContent=i;b.disabled=k>state.key;b.className=k===state.key?'now':'';
   b.dataset.date=k;
   const mark=dayMark(k,s,state.key);
   if(mark){
    const [kind,label]=mark, marker=document.createElement('i');
    marker.className=kind;
    b.title=label+(s?' · '+time(s.start)+' – '+time(s.end)+(s.end>=1440?' 次日':''):'');
    b.append(marker);
    const late=report.lateByDay.get(i);
    if(late){
     const dot=document.createElement('i');
     dot.className='late';b.append(dot);
     b.title+=' · 迟到 '+lateDuration(late);
    }
    b.setAttribute('aria-label',k+' '+b.title);
   }
   b.onclick=()=>edit(k);grid.append(b);
 }
}
function move(n){const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+n,1);month=d.getFullYear()+'-'+pad(d.getMonth()+1);calendar()}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
function ask(title,text,action){
 $('question').textContent=title;$('explain').textContent=text;nextAction=action;$('confirm').showModal();
}
$('no').onclick=()=>$('confirm').close();
$('yes').onclick=()=>{$('confirm').close();nextAction()};
$('punch').onclick=()=>{
 const s=state.book.days[state.key], key=state.key;
 if(!s)send('arrive',{key});
 else if(s.end!=null)edit(key);
 else if(state.minute<state.earliest)ask('现在下班？','最早下班时间是 '+time(state.earliest)+'，现在打卡会标记为早退。',()=>send('finish',{key}));
 else send('finish',{key});
};
function edit(key,out=false){
 if(key>state.key)return;
 editDay=key;
 const s=state.book.days[key],past=key<state.key;
 $('editTitle').textContent=key+(s?' · 修改记录':' · 补打卡');
 $('a').value=s?time(s.start):'';
 $('z').value=s?.end!=null?time(s.end):'';
 $('z').required=past;
 $('remove').hidden=!s;
 $('saveEdit').textContent=past&&s?.end==null?'完成补卡':'保存';
 const cutoff=rulesFor(key).rollover;
 $('timeHelp').textContent=(past?'填写上下班时间，支持输入 0930 或 09:30。\n':'下班时间可留空。')+(cutoff?'00:00–'+time(cutoff-1)+' 下班，工时仍计入所选日期。':'');
 editFeedback();
 $('editor').showModal();
 const field=$(out||s&&past&&s.end==null?'z':'a');
 field.focus();field.select();
}
// Text inputs keep an empty time visibly empty in macOS WebKit.
function readClock(el){
 const raw=el.value.trim();
 if(!raw)return null;
 const match=/^(\d{1,2})[:：]?(\d{2})$/.exec(raw);
 if(!match)return NaN;
 const h=Number(match[1]),m=Number(match[2]);
 if(h>23||m>59)return NaN;
 return h*60+m;
}
function parse(el){
 const value=readClock(el);
 return value!=null&&value<rulesFor(editDay).rollover?value+1440:value;
}
function editFeedback(){
 $('validation').textContent='';
 const start=parse($('a')),end=parse($('z'));
 let detail='';
 if(Number.isFinite(start)){
  const target=earliestEnd(start,rulesFor(editDay));
  detail='最早下班 '+(target>=1440?'次日 ':'')+time(target);
  if(Number.isFinite(end)&&end>start){
   const mark=dayMark(editDay,{start,end},state.key);
   detail=(end>=1440?'跨夜 · ':'')+'净工时 '+duration(netMinutes(start,end,rulesFor(editDay)))+' · '+mark[1];
  }else if(state.book.days[editDay]?.automatic&&start===state.book.days[editDay].start){
   detail+=' · 解锁打卡';
  }
  const late=lateMinutes(start,rulesFor(editDay));
  if(late)detail+=' · 迟到 '+lateDuration(late);
 }
 $('detail').textContent=detail;
}
for(const field of [$('a'),$('z')]){
 field.onfocus=()=>field.select();
 field.oninput=editFeedback;
 field.onblur=()=>{
  const value=parse(field);
  if(Number.isFinite(value))field.value=time(value);
  editFeedback();
 };
}
$('edit').onsubmit=e=>{
 e.preventDefault();
 const start=parse($('a')),end=parse($('z'));
 let error='';
 if(start==null)error='请填写上班时间。';
 else if(end==null&&editDay<state.key)error='请填写下班时间，完成这天的补卡。';
 else if(Number.isNaN(start)||Number.isNaN(end))error='请输入有效时间，例如 09:30。';
 else if(end!=null&&end<=start)error='下班时间应晚于上班时间。';
 else if(editDay===state.key&&(end??start)>state.minute)error='今天的打卡时间不能晚于现在。';
 if(error){$('validation').textContent=error;return}
 send('edit',{key:editDay,start,end});
};
$('remove').onclick=()=>ask('删除这天的记录？',editDay===state.key?'今天不会再次自动打卡，仍可手动补填。':'删除后可以重新补填。',()=>send('remove',{key:editDay}));
$('cancel').onclick=()=>$('editor').close();
$('editIn').onclick=()=>edit(state.key);
$('editOut').onclick=()=>edit(state.key,true);

function previewImport(count,duplicates,invalid,detail){
 const hasRows=count+duplicates+invalid>0;
 $('importCounts').hidden=!hasRows;
 $('importRange').textContent=detail||(hasRows?'没有可新增的日期。':'文件中没有打卡记录。');
 $('addCount').textContent=count+' 天';
 $('skipCount').textContent=duplicates+' 天';
 $('badCount').textContent=invalid+' 天';
 $('importNote').hidden=!hasRows;
 $('importNote').textContent=count?'导入前会备份已有数据。相同日期和无效记录会跳过，本机设置保持不变。':'已有日期和无效记录会跳过，本机数据未更改。';
 $('confirmImport').hidden=!count;
 $('cancelImport').textContent=count?'取消':'关闭';
 if(!$('importDialog').open)$('importDialog').showModal()
}
$('cancelImport').onclick=()=>$('importDialog').close();
$('importDialog').onclose=()=>send('cancelImport');
$('confirmImport').onclick=()=>{send('confirmImport');$('importDialog').close()};
for(const action of ['files','importData','quit'])$(action).onclick=()=>send(action);
function success(text){
 if($('editor').open)$('editor').close();
 if(text)note(text);
}
function resetPanel(){
 for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
 $('notice').hidden=true;select('today');
}
select('today');
send('ready');
// Measure the actual page instead of the viewport, so shorter tabs shrink again.
new ResizeObserver(()=>{
 const height=Math.ceil(document.body.getBoundingClientRect().height)+6;
 send('fitPanel',{height});
}).observe(document.body);
