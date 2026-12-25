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
 $('status').textContent=(shift?.start>plan.late?'迟到 · ':'')+status;
 $('status').className=!shift||shift.start>plan.late||status==='早退'?'warn':'';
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
 $('weekdaysOnly').disabled=!book.auto;
 $('loginHint').textContent=s.approval?'请在系统设置的「登录项与扩展」中允许启动。':s.login?'':'自动打卡需要牛马日记在后台运行。';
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
 let end=start+goalOf(r);
 if(r.lunch&&start<r.lunchTo&&end>r.lunchFrom)end+=r.lunchTo-max(r.lunchFrom,start);
 return max(end,r.minimum)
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
 $('planHeadline').textContent='每日 '+workLength(goalOf(r))+'  ·  最早 '+time(r.minimum)+' 下班';
 $('planSub').textContent='最迟 '+time(r.late)+' 上班  ·  '+(r.lunch?'午休 '+time(r.lunchFrom)+'–'+time(r.lunchTo):'不扣午休');
 $('morningLabel').textContent='工作日 '+time(r.remind)+' 未打卡提醒';
 $('autoHint').textContent=time(r.unlockFrom)+'–'+time(r.unlockTo)+' 首次解锁时记录，保留已有打卡。';
 $('stages').disabled=!r.lunch;
 $('cityName').textContent=state.city.name+'天气';
}
const fields=['rollover','unlockFrom','unlockTo','late','remind','lunchFrom','lunchTo','hours','typical','minimum'];
let autoHours=false;
function modeChoice(auto){
 autoHours=auto;
 $('directMode').setAttribute('aria-pressed',String(!auto));
 $('calcMode').setAttribute('aria-pressed',String(auto));
 $('modeLabel').textContent=auto?'通常上下班':'每日净工时';
 $('hours').hidden=$('unit').hidden=$('minRow').hidden=auto;
 $('typical').hidden=$('until').hidden=!auto;
 (auto?$('until').parentElement:$('minRow')).append($('minimum'));
 estimate();
}
function loadPlan(r){
 for(const key of fields)$(key).value=time(r[key]);
 $('useLunch').checked=r.lunch;
 modeChoice(r.automatic);
}
function scheduleError(text){
 $('estimate').classList.add('invalid');
 $('estimate').textContent=text;
 $('commitPlan').disabled=true;
}
function estimate(){
 const r={automatic:autoHours,lunch:$('useLunch').checked};
 $('lunchFrom').disabled=$('lunchTo').disabled=!r.lunch;
 for(const key of fields){
  const skip=key==='hours'&&autoHours||key==='typical'&&!autoHours||key.startsWith('lunch')&&!r.lunch;
  const n=skip?state.plan[key]:readClock($(key));
  if(!Number.isFinite(n))return scheduleError('请用 24 小时制填写，例如 09:30。净工时 7 小时 30 分填 07:30。');
  r[key]=n;
 }
 if(autoHours)r.hours=goalOf(r);
 else r.typical=min(r.minimum-1,max(r.rollover,r.typical));
 if(r.rollover>=720||r.unlockFrom<r.rollover||r.unlockFrom>r.unlockTo||r.unlockTo>=r.minimum)return scheduleError('换日须在中午前。请检查解锁时段，须在换日和下班之间。');
 if([r.late,r.remind,r.typical].some(n=>n<r.rollover||n>=r.minimum))return scheduleError('上班时间和缺卡提醒须在换日和下班之间。');
 if(r.lunch&&(r.lunchFrom<r.rollover||r.lunchFrom>=r.lunchTo||r.lunchTo>=r.minimum))return scheduleError('午休结束须晚于开始，且早于公司下班时间。');
 if(r.hours<=0||earliestEnd(r.unlockTo,r)>=1440+r.rollover)return scheduleError('每日工时应大于零，最晚解锁时也应能在换日前完成。');
 const actual=state.book.days[state.key];
 const start=actual&&actual.end==null?actual.start:autoHours?r.typical:r.unlockFrom;
 const end=earliestEnd(start,r);
 $('estimate').classList.remove('invalid');
 $('estimate').textContent='每日净工时 '+workLength(goalOf(r))+(r.lunch?'  ·  午休 '+workLength(r.lunchTo-r.lunchFrom):'  ·  不扣午休')+'\n'+(actual&&actual.end==null?'今天 ':'示例 ')+time(start)+' 上班，最早 '+(end>=1440?'次日 ':'')+time(end)+' 下班';
 $('commitPlan').disabled=false;
 return r;
}
for(const key of fields){
 const f=$(key);f.type='text';f.inputMode='numeric';f.maxLength=5;f.autocomplete='off';
 f.onfocus=()=>f.select();
 f.onblur=()=>{const n=readClock(f);if(Number.isFinite(n))f.value=time(n);estimate()};
}
$('planForm').oninput=estimate;
$('directMode').onclick=()=>modeChoice(false);
$('calcMode').onclick=()=>modeChoice(true);
$('openPlan').onclick=()=>{loadPlan(state.plan);$('planDialog').showModal()};
$('resetPlan').onclick=()=>loadPlan(state.legacy);
$('closePlan').onclick=()=>$('planDialog').close();
$('planForm').onsubmit=e=>{e.preventDefault();const value=estimate();if(value)send('schedule',{value})};
function scheduleSaved(){$('planDialog').close();note('作息已保存，已完成的记录保持不变')}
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
 const active=row&&row.end==null&&r.lunch&&row.start<r.lunchFrom;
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

function dayMark(key,shift,today){
 if(key>today)return null;
 if(!shift)return ['missing','未打卡'];
 if(shift.end==null)return key===today?['pending','工作中']:['missing','缺下班卡'];
 const r=rulesFor(key);
 return shift.end>=earliestEnd(shift.start,r)&&netMinutes(shift.start,shift.end,r)>=goalOf(r)
   ?['met','已达标']:['pending','未达标'];
}
function calendar(){
 const [y,m]=month.split('-').map(Number);
 const rows=Object.entries(state.book.days).filter(([d])=>d.startsWith(month));
 const completed=rows.filter(([,s])=>s.end!=null);
 let total=0;
 for(const [key,s] of completed) total+=netMinutes(s.start,s.end,rulesFor(key));
 $('monthName').textContent=y+' 年 '+m+' 月';
 $('next').disabled=month>=state.key.slice(0,7);
 $('summary').innerHTML='<div><b>'+completed.length+' 天</b>已完成</div><div><b>'+floor(total/60)+'h '+pad(total%60)+'m</b>累计工时</div><div><b>'+rows.filter(([,s])=>s.automatic).length+' 次</b>解锁打卡</div>';
 const grid=$('calendar');grid.replaceChildren();
 const weeks=Math.ceil(((new Date(y,m-1,1).getDay()+6)%7+new Date(y,m,0).getDate())/7);
 grid.style.setProperty('--day-height',floor(291/weeks)-5+'px');
 for(const c of '一二三四五六日'){const span=document.createElement('span');span.textContent=c;grid.append(span)}
 for(let i=0;i<(new Date(y,m-1,1).getDay()+6)%7;i++)grid.append(document.createElement('span'));
 for(let i=1;i<=new Date(y,m,0).getDate();i++){
   const k=month+'-'+pad(i),s=state.book.days[k],b=document.createElement('button');
   b.textContent=i;b.disabled=k>state.key;b.className=k===state.key?'now':'';
   b.dataset.date=k;
   const mark=dayMark(k,s,state.key);
   if(mark){
    const [kind,label]=mark, marker=document.createElement('i');
    marker.className=kind;
    b.title=label+(s?' · '+time(s.start)+' – '+time(s.end)+(s.end>=1440?' 次日':''):'');
    b.setAttribute('aria-label',k+' '+b.title);
    b.append(marker);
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
 $('timeHelp').textContent=(past?'填写上下班时间，支持输入 0930 或 09:30。\n':'下班时间可留空。')+(cutoff?'00:00–'+time(cutoff-1)+' 计入次日凌晨。':'');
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
   detail='净工时 '+duration(netMinutes(start,end,rulesFor(editDay)))+' · '+mark[1];
  }else if(state.book.days[editDay]?.automatic&&start===state.book.days[editDay].start){
   detail+=' · 解锁打卡';
  }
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

for(const action of ['files','quit'])$(action).onclick=()=>send(action);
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
