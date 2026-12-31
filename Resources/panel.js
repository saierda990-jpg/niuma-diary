'use strict';
const $ = id => document.getElementById(id);
const send = (action,args={}) => window.phoneApp ? phoneApp.send(action,args) : window.webkit.messageHandlers.clock.postMessage({action,...args});
const pad = n => String(n).padStart(2,'0');
const time = t => t == null ? '--:--' : pad(Math.floor(t/60)%24)+':'+pad(t%60);
const duration = t => Math.floor(t/60)+' 小时 '+pad(t%60)+' 分';
const {floor,min,max} = Math;
let state, page='today', month, editDay, nextAction, noticeTimer, ready=false;
ready=true;
// WebKit targets the dialog itself for both the backdrop and its inner padding.
for(const dialog of document.querySelectorAll('dialog')){
 let startedOutside=false;
 function onBackdrop(e){
  if(e.target!==dialog)return false;
  const r=dialog.getBoundingClientRect();
  return e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom;
 }
 dialog.addEventListener('pointerdown',e=>{startedOutside=e.isPrimary&&e.button===0&&onBackdrop(e)});
 dialog.addEventListener('pointercancel',()=>{startedOutside=false});
 dialog.addEventListener('click',e=>{
  if(startedOutside&&onBackdrop(e))dialog.close();
  startedOutside=false;
 });
}

function scene(){
 if(!state)return;
 const row=state.book.days[state.key];
 const r=rulesFor(state.key);
 const lunch=r.lunch&&state.minute>=r.lunchFrom&&state.minute<r.lunchTo;
 const mode=row?.leave==='full'?'rest':row?.start==null?'idle':row.end!=null?'rest':lunch?'lunch':state.status==='可以下班'?'home':'work';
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
const flags=['weather','auto','stages','morning','evening','login'];
for(const id of flags)$(id).onchange=()=>send('toggle',{key:id,value:$(id).checked});
function updateCountdown(text){
 if(!state || state.countdown==null)return;
 state.countdown=text;
 $('remaining').textContent=text;
}
const leaveName={morning:'上午请假',afternoon:'下午请假',full:'全天请假'};
function requiredPeriod(r,leave){
 if(!leave||leave==='full')return null;
 const start=planStart(r),split=floor((start+r.minimum)/2);
 const lunch=r.lunch&&r.lunchFrom>start&&r.lunchTo<r.minimum;
 return leave==='morning'?[lunch?r.lunchTo:split,r.minimum]:[start,lunch?r.lunchFrom:split];
}
function render(s){
 if(state?.key!==s.key)month=s.key.slice(0,7);
 state=s;
 const plan=rulesFor(s.key);renderPlan(s.plan);
 const {key,minute,book,worked,earliest,status}=s, shift=book.days[key], done=shift?.end!=null;
 $('date').textContent=Number(key.slice(5,7))+' 月 '+Number(key.slice(8))+' 日　星期'+'日一二三四五六'[s.weekday-1];
 const leave=shift?.leave,full=leave==='full',period=requiredPeriod(plan,leave),started=shift?.start!=null;
 const goal=period?period[1]-period[0]:goalOf(plan);
 const met=full||done&&dayMark(key,shift,key)[0]==='met';
 $('status').textContent=full?'全天请假':period&&done?(met?'正常出勤':'未达标'):status;
 $('status').className=(!full&&!started&&!leave)||status==='早退'||(period&&done&&!met)?'warn':'';
 $('source').textContent=shift?.automatic?'· 解锁打卡':'';
 $('start').textContent=time(shift?.start);
 $('end').textContent=time(done?shift.end:earliest);
 $('outLabel').textContent=(done||full?'下班时间':'最早下班')+((done?shift.end:earliest)>=1440?' · 次日':'');
 $('editOut').className=done?'editable':'';
 $('worked').textContent='已工作 '+duration(worked);
 $('remaining').textContent=full?'正常出勤':period&&done?(met?'已达标':'未达标'):done?(shift.end===earliest?'准点下班':(shift.end<earliest?'早走 ':'多工作 ')+Math.abs(shift.end-earliest)+' 分钟'):s.countdown??('目标 '+workLength(goal));
 const progress=period&&started?max(0,min(shift.end??minute,period[1])-max(shift.start,period[0])):worked;
 $('bar').style.width=(full?100:min(progress/max(1,goal)*100,100))+'%';
 stages(shift,plan);
 $('leaveToday').textContent=leaveName[leave]||'请假';
 $('leaveToday').classList.toggle('active',!!leave);
 $('punch').textContent=full?'修改记录':!started?'上班打卡':done?'修改打卡时间':'下班打卡';
 $('punch').className='primary'+(full||started&&(done||minute<earliest)?' secondary':'');
 $('hint').textContent=full?'今天全天请假，好好休息':period&&!done?'需出勤 '+time(period[0])+'–'+time(period[1]):!shift?(book.skipped===key?'今天已暂停自动打卡':!book.auto?'解锁打卡已关闭，可在设置中开启':!s.workdays.includes(s.weekday)?'休息日不自动打卡，可手动记录加班':s.workdays.length===7?'已开启每日解锁打卡':'已开启工作日解锁打卡'):done?'今天辛苦了，'+farewell(s.weekday,s.workdays):'';
 $('hint').hidden=!!shift&&!done&&!leave;
 for(const id of flags)$(id).checked=id==='login'?s.login:id==='weather'?book.weather!==false:book[id];
 $('weekSummary').textContent=weekSummary(s.workdays);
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
let checkingUpdate=false;
function showUpdates(){
 if(!checkingUpdate){
  checkingUpdate=true;
  $('updateInfo').textContent='正在检查 GitHub 发布版本…';
  send('checkUpdate');
 }
 $('updates').showModal();
}
function updateResult(text){
 checkingUpdate=false;
 $('updateInfo').textContent=text+' · 当前 '+state.version
}
// Use the original QR images, without re-encoding their contents.
async function showAuthorCode(kind){
 const title=kind==='reward'?'打赏作者':'联系作者',file='author-'+kind+'.png';
 const dialog=$('authorDialog'),img=$('authorCode'),hint=$('authorHint');
 $('authorTitle').textContent=title;
 img.hidden=true;img.alt=title+'微信二维码';
 hint.textContent='正在加载…';
 dialog.dataset.kind=kind;
 dialog.showModal();
 try{
  const src=window.phoneApp?await phoneApp.authorCode(kind):file;
  if(!dialog.open||dialog.dataset.kind!==kind)return;
  img.src=src;await img.decode();
  if(!dialog.open||dialog.dataset.kind!==kind)return;
  img.hidden=false;
  hint.textContent=kind==='reward'?'微信扫码打赏，感谢支持':'微信扫码添加好友';
 }catch{
  if(dialog.open&&dialog.dataset.kind===kind)hint.textContent=window.phoneApp?'请连接已配对的电脑后重试':'二维码加载失败，请重新打开';
 }
}
$('authorReward').onclick=()=>showAuthorCode('reward');
$('authorContact').onclick=()=>showAuthorCode('contact');
$('closeAuthor').onclick=()=>$('authorDialog').close();
$('dismissUpdate').onclick=()=>$('updates').close();
$('releases').onclick=()=>send('releases');
function renderPlan(r){
 $('version').textContent='牛马日记  v'+state.version;
 $('planHeadline').textContent=time(planStart(r))+'–'+time(r.minimum)+'  ·  '+(r.flexible===false?'固定上下班':'弹性上下班');
 $('planSub').textContent='每日 '+workLength(goalOf(r))+'  ·  '+(r.lunch?'午休 '+time(r.lunchFrom)+'–'+time(r.lunchTo):'不扣午休');
 const t=state.timing;
 const half=t.follow&&t.from===planStart(r)-30&&t.to===planStart(r)+30;
 $('autoHint').textContent=(half?'上班前后半小时（'+time(t.from)+'–'+time(t.to)+'）':time(t.from)+'–'+time(t.to)+' ' )+'首次解锁时打卡';
 const next=state.workdays.length===7?'次日':'下个工作日';
 $('remindHint').textContent='上班漏打 '+time(t.to+t.delay)+' 提醒 · 下班漏打'+next+' '+time(t.checkoutReminder??t.from)+' 提醒';
 $('stages').disabled=!r.lunch;
 $('cityName').textContent=state.city.name+'天气';
}
// Use the same weekday numbers as Calendar and display Monday first.
const weekOrder=[2,3,4,5,6,7,1];
const weekName=d=>'周'+'日一二三四五六'[d-1];
// Use the shift weekday even when checkout happens after midnight.
function farewell(weekday,workdays){
 const today=weekOrder.indexOf(weekday);
 for(let gap=1;gap<=7;gap++){
  const day=weekOrder[(today+gap)%7];
  if(!workdays.includes(day))continue;
  if(gap===1)return '明天见';
  return today+gap>=7?'下周见':weekName(day)+'见';
 }
 return '下次见';
}
function weekSummary(days){
 const rest=weekOrder.filter(d=>!days.includes(d));
 if(!rest.length)return '无休 · 每天上班';
 if(rest.length===1)return '单休 · '+weekName(rest[0])+'休';
 if(rest.length===2)return '双休 · '+rest.map(weekName).join('、')+'休';
 return '每周 '+days.length+' 天 · '+weekOrder.filter(d=>days.includes(d)).map(weekName).join('、');
}
function isWorkday(key){
 return state.workdays.includes(new Date(key+'T00:00:00Z').getUTCDay()+1)
}
let draftDays=[];
function setWeek(days){
 draftDays=weekOrder.filter(d=>days.includes(d));
 for(const button of $('weekDays').children)button.setAttribute('aria-pressed',draftDays.includes(+button.dataset.day));
 for(const preset of $('weekPresets').children){
  const count=+preset.dataset.count;
  preset.setAttribute('aria-pressed',count===draftDays.length && weekOrder.slice(0,count).every(d=>draftDays.includes(d)));
 }
 $('weekCount').textContent=draftDays.length?'每周 '+draftDays.length+' 天':'请至少选择一天';
 $('saveWeek').disabled=!draftDays.length;
}
for(const d of weekOrder){
 const b=document.createElement('button');
 b.type='button';b.dataset.day=d;b.textContent=weekName(d).slice(1);
 b.setAttribute('aria-label',weekName(d));
 b.onclick=()=>setWeek(draftDays.includes(d)?draftDays.filter(v=>v!==d):[...draftDays,d]);
 $('weekDays').append(b)
}
for(const button of $('weekPresets').children)button.onclick=()=>setWeek(weekOrder.slice(0,+button.dataset.count));
$('editWeek').onclick=()=>{setWeek(state.workdays);$('weekDialog').showModal()};
$('closeWeek').onclick=()=>$('weekDialog').close();
$('weekForm').onsubmit=e=>{
 e.preventDefault();
 if(draftDays.length)send('workdays',{value:draftDays})
};
function weekSaved(){$('weekDialog').close();note('工作日已保存')}
function weekError(){$('weekCount').textContent='保存失败，请重试'}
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
 readPlan();
}
function scheduleError(text){
 $('planError').textContent=text;
 $('commitPlan').disabled=true;
}
function readPlan(){
 const r={automatic:true,flexible:$('flexible').checked,lunch:$('useLunch').checked,rollover:state.plan.rollover};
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
 $('planError').textContent='';
 $('commitPlan').disabled=false;
 return r;
}
for(const key of fields){
 const f=$(key);f.type='text';f.inputMode='numeric';f.maxLength=5;f.autocomplete='off';
 f.onfocus=()=>f.select();
 f.onblur=()=>{const n=readClock(f);if(Number.isFinite(n))f.value=time(n);readPlan()};
}
$('planForm').oninput=readPlan;
$('openPlan').onclick=()=>{loadPlan(state.plan);$('planDialog').showModal()};
$('closePlan').onclick=()=>$('planDialog').close();
$('planForm').onsubmit=e=>{e.preventDefault();const value=readPlan();if(value)send('schedule',{value})};
function scheduleSaved(){$('planDialog').close();note('作息已保存，已完成的记录保持不变')}
function setWindow(from,to){
 $('unlockFrom').value=time(from);
 $('unlockTo').value=time(to);
}
function timingError(text){
 $('personalHint').textContent=text;
 $('saveTiming').disabled=!!text;
}
function reminderError(text){
 $('reminderError').textContent=text;
 $('saveReminder').disabled=!!text;
}
function personalError(text){
 if($('reminderDialog').open)reminderError(text);
 else timingError(text);
}
function readTiming(){
 const from=readClock($('unlockFrom')),to=readClock($('unlockTo'));
 const follow=$('followTime').checked;
 $('resetTiming').hidden=follow;
 $('unlockFrom').disabled=$('unlockTo').disabled=follow;
 if(![from,to].every(Number.isFinite))return timingError('请填写完整的时间，例如 09:30。');
 if(from<state.plan.rollover||from>to||to>=state.plan.minimum)
  return timingError('请选择 '+time(state.plan.rollover)+' 至 '+time(state.plan.minimum-1)+' 之间的有效时段。');
 timingError('');
 return {...state.timing,follow,from,to,delay:min(state.timing.delay,state.plan.minimum-to)};
}
function readReminder(){
 const remind=readClock($('remind')),checkoutReminder=readClock($('checkoutReminder')),t=state.timing;
 $('resetReminder').hidden=remind===t.to+1;
 $('resetReminder').textContent='上班提醒改为 '+time(t.to+1);
 if(!Number.isFinite(remind))return reminderError('请填写完整的时间，例如 10:31。');
 if(remind<=t.to||remind>state.plan.minimum)
  return reminderError('请选择 '+time(t.to+1)+' 至 '+time(state.plan.minimum)+' 之间的提醒时间。');
 if(!Number.isFinite(checkoutReminder))return reminderError('请填写下班补卡提醒时间，例如 09:30。');
 reminderError('');
 return {...t,delay:remind-t.to,checkoutReminder};
}
function defaultTiming(){
 const r=state.plan,base=planStart(r);
 $('followTime').checked=true;
 setWindow(max(r.rollover,base-30),min(r.minimum-1,base+30));
 readTiming()
}
$('editWindow').onclick=()=>{
 const t=state.timing;
 $('followTime').checked=t.follow;
 setWindow(t.from,t.to);
 readTiming();
 $('personalDialog').showModal();
};
$('editReminder').onclick=()=>{
 $('nextCheckout').textContent=state.workdays.length===7?'次日':'下个工作日';
 $('checkoutReminder').value=time(state.timing.checkoutReminder??state.timing.from);
 $('remind').value=time(state.timing.to+state.timing.delay);
 readReminder();
 $('reminderDialog').showModal();
};
$('resetReminder').onclick=()=>{$('remind').value=time(state.timing.to+1);readReminder()};
$('closeReminder').onclick=()=>$('reminderDialog').close();
$('resetTiming').onclick=defaultTiming;
$('closeTiming').onclick=()=>$('personalDialog').close();
$('followTime').onchange=()=>{
 if($('followTime').checked)defaultTiming();
 else {readTiming();$('unlockFrom').focus()}
};
for(const [key,validate] of [['unlockFrom',readTiming],['unlockTo',readTiming],['remind',readReminder],['checkoutReminder',readReminder]]){
 const f=$(key);f.type='text';f.inputMode='numeric';f.maxLength=5;f.autocomplete='off';
 f.onfocus=()=>f.select();
 f.oninput=validate;
 f.onblur=()=>{const n=readClock(f);if(Number.isFinite(n))f.value=time(n);validate()};
}
for(const [form,read] of [['personalForm',readTiming],['reminderForm',readReminder]]){
 $(form).onsubmit=e=>{e.preventDefault();const value=read();if(value)send('personal',{value})};
}
function personalSaved(){
 for(const id of ['personalDialog','reminderDialog'])if($(id).open)$(id).close();
 note('设置已保存')
}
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
 const active=row&&!row.leave&&row.end==null&&r.lunch&&row.start<r.lunchFrom&&state.earliest>r.lunchTo;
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
function lateMinutes(key,start,r,leave){
 if(start==null||leave==='full'||r.flexible!==false||!isWorkday(key))return 0;
 return max(0,start-(requiredPeriod(r,leave)?.[0]??r.typical));
}
function lateDuration(n){return n<60?n+' 分钟':workLength(n)}
function dayMark(key,shift,today){
 if(key>today)return null;
 if(!shift)return isWorkday(key)?['missing','未打卡']:null;
 if(shift.leave==='full')return ['met','正常出勤'];
 if(shift.start==null)return key===today?['pending','待上班']:['missing','缺上班卡'];
 if(shift.end==null)return key===today?['pending','工作中']:['missing','缺下班卡'];
 const r=rulesFor(key);
 const period=requiredPeriod(r,shift.leave);
 if(period)return shift.start<=period[0]&&shift.end>=period[1]?['met','已达标']:['pending','未达标'];
 return shift.end>=earliestEnd(shift.start,r)&&netMinutes(shift.start,shift.end,r)>=goalOf(r)
   ?['met','已达标']:['pending','未达标'];
}
// Records are keyed by the workday. Keep 01:00 as minute 1500 until display,
// including when averaging 23:00 and 01:00 or crossing a month boundary.
function monthlyStats(period){
 const entries=[],lateByDay=new Map();
 let totalLate=0,hasFixed=false,fullDays=0,credited=0;
 for(const [key,s] of Object.entries(state.book.days)){
  if(!key.startsWith(period+'-')||key>state.key)continue;
  const r=rulesFor(key);
  if(r.flexible===false)hasFixed=true;
  if(s.leave==='full'){fullDays++;if(s.end==null)credited++}
  const late=lateMinutes(key,s.start,r,s.leave);
  if(late){
   lateByDay.set(Number(key.slice(-2)),late);
   totalLate+=late;
  }
  if(s.end==null||s.start==null)continue;
  const span=requiredPeriod(r,s.leave);
  const net=netMinutes(s.start,s.end,r),goal=span?span[1]-span[0]:goalOf(r);
  entries.push({key,start:s.start,end:s.end,net,goal,met:dayMark(key,s,state.key)[0]==='met'});
 }
 const count=entries.length+credited;
 const sum=f=>entries.reduce((total,e)=>total+f(e),0);
 const avg=f=>entries.length?Math.round(sum(f)/entries.length):null;
 const longest=entries.reduce((best,e)=>!best||e.net>best.net?e:best,null);
 return {entries,count,fullDays,longest,total:sum(e=>e.net),average:avg(e=>e.net),
  start:avg(e=>e.start),end:avg(e=>e.end),met:credited+sum(e=>+e.met),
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
 $('lateStats').hidden=$('lateHint').hidden=!showLate;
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
 $('chartEmpty').hidden=entries.length!==0;
 $('leaveStats').textContent=report.fullDays?'全天请假 '+report.fullDays+' 天计入达标，未打卡的请假日不计入平均工时。':'';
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
    if(s?.leave)b.dataset.leave='假';
    b.title=(s?.leave?leaveName[s.leave]+' · ':'')+label+(s?.start!=null?' · '+time(s.start)+' – '+time(s.end)+(s.end>=1440?' 次日':''):'');
    b.append(marker);
    const late=report.lateByDay.get(i);
    if(late){
     const dot=document.createElement('i');
     dot.className='late';b.append(dot);
     b.title+=' · 迟到 '+lateDuration(late);
    }
    b.setAttribute('aria-label',k+' '+b.title);
   }
   if(!mark&&!b.disabled){
    b.classList.add('rest');
    b.title='休息日，可记录加班';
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
 if(s?.leave==='full')edit(key);
 else if(s?.start==null)send('arrive',{key});
 else if(s.end!=null)edit(key);
 else if(state.minute<state.earliest)ask('现在下班？','最早下班时间是 '+time(state.earliest)+'，现在打卡会标记为早退。',()=>send('finish',{key}));
 else send('finish',{key});
};
let draftLeave='';
$('leaveToday').onclick=()=>edit(state.key,false,true);
function chooseLeave(value){
 draftLeave=value;
 for(const b of $('leaveChoices').children)b.setAttribute('aria-pressed',b.dataset.leave===value);
 const full=value==='full',period=requiredPeriod(rulesFor(editDay),value);
 $('punchTimes').hidden=$('timeHelp').hidden=full;
 $('leaveHelp').textContent=full?'全天按正常出勤计算，保留已有打卡时间。':period?leaveName[value]+'，需出勤 '+time(period[0])+'–'+time(period[1])+'。'+(editDay===state.key&&state.book.days[editDay]?.start==null?'可以先保存请假，再打卡。':''):'';
 $('saveEdit').textContent=value?'保存':editDay<state.key&&state.book.days[editDay]?.end==null?'完成补卡':'保存';
 editFeedback();
}
for(const b of $('leaveChoices').children)b.onclick=()=>chooseLeave(b.dataset.leave);
function edit(key,out=false,leaveMode=false){
 if(key>state.key)return;
 editDay=key;
 const s=state.book.days[key],past=key<state.key;
 $('editTitle').textContent=key+(leaveMode?' · 请假':s?' · 修改记录':' · 补打卡');
 $('a').value=s?.start!=null?time(s.start):'';
 $('z').value=s?.end!=null?time(s.end):'';
 $('z').required=past;
 $('remove').hidden=!s;
 $('saveEdit').textContent=past&&s?.end==null?'完成补卡':'保存';
 const cutoff=rulesFor(key).rollover;
 $('timeHelp').textContent=(past?'填写上下班时间，支持输入 0930 或 09:30。\n':'下班时间可留空。')+(cutoff?'00:00–'+time(cutoff-1)+' 下班，工时仍计入所选日期。':'');
 chooseLeave(s?.leave||'');
 $('editor').showModal();
 if(leaveMode||draftLeave==='full'){
  $('leaveChoices').querySelector('[aria-pressed=true]').focus();
  return
 }
 const field=$(out||s&&past&&s.end==null?'z':'a');
 field.focus();field.select();
}
// Text inputs keep an empty time visibly empty in macOS WebKit.
function readClock(el){
 const raw=el.value.trim();
 if(!raw||raw==='--:--')return null;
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
 if(draftLeave==='full'){$('detail').textContent='';return}
 const start=parse($('a')),end=parse($('z'));
 let detail='';
 if(Number.isFinite(start)){
  const target=requiredPeriod(rulesFor(editDay),draftLeave)?.[1]??earliestEnd(start,rulesFor(editDay));
  detail='最早下班 '+(target>=1440?'次日 ':'')+time(target);
  if(Number.isFinite(end)&&end>start){
   const mark=dayMark(editDay,{start,end,leave:draftLeave},state.key);
   detail=(end>=1440?'跨夜 · ':'')+'净工时 '+duration(netMinutes(start,end,rulesFor(editDay)))+' · '+mark[1];
  }else if(state.book.days[editDay]?.automatic&&start===state.book.days[editDay].start){
   detail+=' · 解锁打卡';
  }
  const late=lateMinutes(editDay,start,rulesFor(editDay),draftLeave);
  if(late)detail+=' · 迟到 '+lateDuration(late);
 }
 $('detail').textContent=detail;
}
// Keep four editable digit slots around a fixed separator on the phone.
function maskClock(field){
 field.removeAttribute('maxlength'); // The mask itself already fills all five positions.
 const empty='--:--';
 const slot=i=>i>2?i-1:i;
 function show(digits,index){
  field.value=digits.slice(0,2)+':'+digits.slice(2);
  const caret=index>=2?index+1:index;
  field.setSelectionRange(caret,caret);
  editFeedback();
 }
 // Touch WebKit places the caret after focus. Select on the first tap only.
 let firstTap=false;
 field.onpointerdown=()=>{firstTap=document.activeElement!==field};
 field.onclick=()=>{
  if(firstTap)setTimeout(()=>{if(firstTap&&document.activeElement===field)field.select();firstTap=false},0);
 };
 field.onfocus=()=>{
  if(!field.value)field.value=empty;
  field.select();
 };
 field.onpaste=e=>{
  const text=e.clipboardData?.getData('text/plain');
  if(!text)return;
  e.preventDefault();
  const n=readClock({value:text});
  if(Number.isFinite(n))show(time(n).replace(':',''),4);
 };
 field.addEventListener('beforeinput',e=>{
  if(firstTap&&field.selectionStart===field.selectionEnd)field.select();
  firstTap=false;
  if(!e.cancelable||e.isComposing)return;
  const deleting=e.inputType.startsWith('delete');
  if(!deleting&&e.data==null)return;
  e.preventDefault();
  let from=slot(field.selectionStart),to=slot(field.selectionEnd);
  const digits=(field.value||empty).replace(':','').split('');
  if(deleting){
   if(from===to){
    if(e.inputType.endsWith('Forward'))to=Math.min(4,to+1);
    else from=Math.max(0,from-1);
   }
   digits.fill('-',from,to);
  }else{
   let text=e.data.trim().replace('：',':');
   if(text===':'&&from===2){show(digits.join(''),2);return}
   if(!/^\d{1,4}$|^\d{1,2}:\d{2}$/.test(text))return;
   text=text.replace(':','');
   if(text.length>=3){from=0;to=4;text=text.padStart(4,'0')}
   // A tap on a blank slot should never skip an earlier, unfilled digit.
   const gap=digits.indexOf('-');
   if(gap>=0&&from===to)from=to=Math.min(from,gap);
   if(from+text.length>4)return;
   digits.fill('-',from,to);
   for(const n of text)digits[from++]=n;
  }
  show(digits.join(''),from);
 });
 // WebKit can insert pasted or autofilled values without a cancelable beforeinput.
 field.oninput=()=>{
  const raw=field.value.trim();
  const n=readClock(field);
  if(Number.isFinite(n))field.value=time(n);
  else if(/^\d{0,4}$/.test(raw))return show(raw.padEnd(4,'-'),raw.length);
  else if(!/^[\d-]{2}:[\d-]{2}$/.test(raw))return show('----',0);
  editFeedback();
 };
 field.addEventListener('blur',()=>{if(field.value===empty)field.value=''});
}
for(const field of [$('a'),$('z')]){
 if(document.documentElement.classList.contains('phone'))maskClock(field);
 else{
  field.onfocus=()=>field.select();
  field.oninput=editFeedback;
 }
 field.onblur=()=>{
  const value=parse(field);
  if(Number.isFinite(value))field.value=time(value);
  editFeedback();
 };
}
$('edit').onsubmit=e=>{
 e.preventDefault();
 const old=state.book.days[editDay],full=draftLeave==='full';
 const start=full?old?.start??null:parse($('a')),end=full?old?.end??null:parse($('z'));
 const leave=draftLeave||null;
 if(full||start==null&&end==null&&old?.start==null&&
    ((leave&&editDay===state.key)||(!leave&&old?.leave))){
  send('edit',{key:editDay,start,end,leave});return
 }
 let error='';
 if(start==null)error='请填写上班时间。';
 else if(end==null&&editDay<state.key)error='请填写下班时间，完成这天的补卡。';
 else if(Number.isNaN(start)||Number.isNaN(end))error='请输入有效时间，例如 09:30。';
 else if(end!=null&&end<=start)error='下班时间应晚于上班时间。';
 else if(editDay===state.key&&(end??start)>state.minute)error='今天的打卡时间不能晚于现在。';
 if(error){$('validation').textContent=error;return}
 send('edit',{key:editDay,start,end,leave});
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
function displayLAN(info){
 const prepared=!!info.origin,on=!!info.enabled||prepared,connected=prepared&&info.status==='已开启';
 const phase=connected?(info.paired?'已配对':'已开启 · 待配对'):
   info.status==='等待局域网连接'?'等待网络':info.busy||info.status==='正在连接…'?'正在连接':'正在重连';
 $('lanSummary').textContent=(on?phase:'未开启')+' ›';
 $('lanStatus').textContent=connected?phase:info.status;
 $('lanIntro').hidden=on;
 $('lanSetup').hidden=!prepared;
 $('lanCode').disabled=!connected;
 $('lanSteps').hidden=!!info.paired;
 $('lanPaired').hidden=!info.paired;
 $('lanLast').textContent=info.last||'等待手机同步';
 const pin=$('lanPin'),code=info.code||'';
 if(!pin.childElementCount)pin.replaceChildren(...Array.from({length:4},()=>document.createElement('span')));
 if(pin.textContent!==code)Array.from(pin.children).forEach((slot,i)=>slot.textContent=code[i]||'');
 $('lanCode').textContent=code?'重新生成':'生成配对码';
 $('lanStart').disabled=!!info.busy;
 $('lanStart').textContent=on?'重试':'开启局域网同步';
 $('lanStart').hidden=prepared||!!info.busy;
 $('closeLAN').hidden=!prepared&&!info.busy;
 $('lanForget').hidden=!info.paired;
 $('cancelLAN').hidden=prepared||!!info.busy;
 $('lanAddress').textContent=info.origin;
 if(info.qr)$('lanQR').src=info.qr;
}
$('openLAN').onclick=()=>{send('lan',{key:'info'});$('lanDialog').showModal()};
$('lanStart').onclick=()=>send('lan',{key:'start'});
$('closeLAN').onclick=()=>$('lanDialog').close();
$('cancelLAN').onclick=$('closeLAN').onclick;
for(const key of ['Cert','Copy','Code'])$('lan'+key).onclick=()=>send('lan',{key:key.toLowerCase()});
$('lanForget').onclick=()=>ask('解除手机配对？','解除后将停止同步，两端的记录都会保留。请先确认手机上的记录已同步。',()=>send('lan',{key:'forget'}));
select('today');
send('ready');
// Measure the actual page instead of the viewport, so shorter tabs shrink again.
new ResizeObserver(()=>{
 const height=Math.ceil(document.body.getBoundingClientRect().height)+6;
 send('fitPanel',{height});
}).observe(document.body);
