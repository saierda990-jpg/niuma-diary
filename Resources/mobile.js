'use strict';
if(location.protocol==='https:'){
 document.documentElement.classList.add('phone');
 window.phoneApp=(()=>{
  const appVersion='1.5.5';
  const db='niuma-phone-v1', tokenKey='niuma-device';
  let saved,raw,busy=false,online=false,reason='',clockStamp='',offlineReady=false;
  const stamp=n=>String(n).padStart(2,'0');
  const localTime=date=>stamp(date.getHours())+':'+stamp(date.getMinutes());
  function persist(next){
   const contents=JSON.stringify(next);
   if(localStorage.getItem(db)!==raw)throw Error('已在其他窗口更新，请重新打开');
   localStorage.setItem(db,contents);
   raw=contents;saved=next;
  }
  function moment(plan){
   const date=new Date(), minute=date.getHours()*60+date.getMinutes();
   if(minute<plan.rollover)date.setDate(date.getDate()-1);
   return {key:date.getFullYear()+'-'+stamp(date.getMonth()+1)+'-'+stamp(date.getDate()),weekday:date.getDay()+1,
     minute:minute<plan.rollover?minute+1440:minute,second:date.getSeconds()};
  }
  function remaining(r,now,target){
   let name='距下班';
   if(r.lunch&&target>r.lunchTo&&now.minute<r.lunchTo){
    if(now.minute<r.lunchFrom){name='距午休';target=r.lunchFrom}
    else{name='午休剩余';target=r.lunchTo}
   }
   const diff=(target-now.minute)*60-now.second,sec=Math.abs(diff);
   return (diff<=0?'已超时':name)+' '+stamp(Math.floor(sec/3600))+':'+stamp(Math.floor(sec/60)%60)+':'+stamp(sec%60)
  }
  function status(){
   if(!saved)return;
   const el=$('phoneStatus'),n=saved.queue.length;
   $('deviceInfo').hidden=false;
   $('deviceCount').textContent='已记录 '+Object.keys(saved.data.days).length+' 天';
   $('deviceDetails').textContent=(n?n+' 条修改等待同步。':'')+'上次同步 '+new Date(saved.last).toLocaleString('zh-CN',{hour12:false})+'。两端连入同一局域网后，打开此页面即可同步。';
   el.hidden=false;el.classList.toggle('online',online&&!n);
   el.querySelector('span').textContent=(reason||(online?'已同步 · '+localTime(new Date(saved.last)):'离线 · 已保存在手机'))+(n?' · '+n+' 条待同步':'');
   el.querySelector('b').textContent=busy?'同步中':reason==='配对已失效'?'重新配对':'同步';
  }
  function draw(force=false){
   if(!saved)return;
   const s=saved.data, now=moment(s.plan),row=s.days[now.key],r=row?(row.schedule??s.legacy):s.plan;
   const period=requiredPeriod(r,row?.leave),full=row?.leave==='full',active=row?.start!=null&&!full;
   const earliest=full?null:period?.[1]??(active?earliestEnd(row.start,r):null),done=row?.end!=null;
   const countdown=active&&!done?remaining(period?{...r,lunch:false}:r,now,earliest):null;
   const stamp=now.key+'-'+now.minute;
   if(!force&&clockStamp===stamp){if(countdown)updateCountdown(countdown);return}
   clockStamp=stamp;
   const status=!row?(s.workdays.includes(now.weekday)?'未打卡':'今日休息'):!active?leaveName[row.leave]:done?(row.end<earliest?'早退':'已下班'):
      now.minute>=earliest?'可以下班':r.lunch&&now.minute>=r.lunchFrom&&now.minute<r.lunchTo?'午休中':'工作中';
   const ts=Date.now()/1000;
   const sky=saved.sky&&Math.abs(ts-saved.sky.current.time)<=5400?saved.sky:null;
   render({...now,book:{days:s.days,weather:s.weather,auto:false},plan:s.plan,legacy:s.legacy,workdays:s.workdays,
     timing:{from:0,to:0,delay:1},city:s.city,sky,version:appVersion,offset:saved.cityOffset??(-new Date().getTimezoneOffset()*60),
     countdown,earliest,status,worked:row?.start!=null&&(active||done)?netMinutes(row.start,row.end??now.minute,r):0,
     timestamp:ts,visible:!document.hidden,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches});
   if(!row)$('hint').textContent=s.workdays.includes(now.weekday)?'手机打卡后会自动保存':'今天休息，可手动记录加班';
  }
  function showDiary(){
   document.documentElement.classList.add('paired');
   $('phoneConnect').hidden=true;
   draw(true);status()
  }
  function change(action,args){
   const next=JSON.parse(raw),s=next.data,now=moment(s.plan),key=args.key;
   const op={seq:++next.seq,base:s.revision,action,key};
   const old=s.days[key];
   switch(action){
    case 'arrive':
     if(key!==now.key||old?.start!=null||old?.leave==='full')return note('今天已有记录，请刷新');
     op.start=now.minute;
     s.days[key]={start:op.start,schedule:old?.schedule??s.plan,automatic:false,leave:old?.leave};break;
    case 'finish':
     if(key!==now.key||old?.start==null||old.leave==='full'||old.end!=null||now.minute<old.start)return note('请检查当前打卡时间');
     op.start=old.start;op.end=old.end=now.minute;break;
    case 'edit':
     op.start=args.start;op.end=args.end;op.clearEnd=old?.end!=null&&args.end==null;
     op.leave=args.leave;op.clearLeave=!args.leave;
     if(op.start==null&&!op.leave)delete s.days[key];
     else s.days[key]={start:op.start,end:op.end,leave:op.leave,schedule:old?old.schedule:s.plan,automatic:!!old?.automatic&&old.start===op.start};
     break;
    case 'remove':delete s.days[key];break;
    case 'workdays':s.workdays=op.workdays=args.value;break;
    case 'schedule':{
     const active=s.days[now.key],plan=args.value;
     if(active&&active.end==null){
      if(moment(plan).key!==now.key||active.start!=null&&active.start<plan.rollover)return scheduleError('请下班后再修改换日时间');
      active.schedule=plan;
     }
     op.plan=s.plan=plan;break;
    }
    default:return;
   }
   next.queue.push(op);
   try{persist(next)}catch(e){return note('手机保存失败，请检查储存空间或重新打开')}
   draw(true);status();
   if(action==='schedule')scheduleSaved();
   else if(action==='workdays')weekSaved();
   else success('已保存在手机');
   sync()
  }
  async function request(path,payload){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7500);
   try{
    const response=await fetch(path,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
     signal:controller.signal,headers:{'Authorization':'Bearer '+localStorage.getItem(tokenKey),'Content-Type':'application/json'},
     body:JSON.stringify(payload)});
    if(!response.ok)throw Error(String(response.status));
    return await response.json();
   }finally{clearTimeout(timer)}
  }
  // Record revisions and web app versions advance independently. Reload only
  // once the complete replacement shell is active and the editor is closed.
  let updatePending=false,checking=false,lastCheck=0;
  function applyUpdate(){
   if(!updatePending||busy||document.hidden||document.querySelector('dialog[open]')||!saved)return;
   updatePending=false;
   location.reload();
  }
  function identifyShell(){
   navigator.serviceWorker.controller?.postMessage('shell-version');
  }
  async function checkShell(manual=false){
   if(!('serviceWorker' in navigator)||checking)return;
   identifyShell();
   if(!manual&&Date.now()-lastCheck<60000)return;
   checking=true;lastCheck=Date.now();
   try{
    const registration=await navigator.serviceWorker.getRegistration();
    if(registration)await registration.update();
   }catch{ /* Keep the working offline shell until the Mac is reachable. */ }
   finally{checking=false}
  }
  function weatherKey(report){
   const c=report?.current;
   return c?[c.time,c.weather_code,c.cloud_cover,c.precipitation,c.wind_speed_10m,c.temperature_2m,
    report.daily.sunrise[0],report.daily.sunset[0]].join('|'):'';
  }
  let weatherRetry;
  async function sync(){
   if(busy||document.hidden||!localStorage.getItem(tokenKey))return;
   clearTimeout(weatherRetry);
   busy=true;status();
   const start=raw;
   try{
    const body={revision:saved?.data.revision??-1,changes:saved?.queue.slice(0,500)??[]};
    const {snapshot,sky:report,skyPending,cityOffset,version}=await request('/sync',body);
    if(version&&version!==appVersion)checkShell();
    // Do not overwrite a local action made while a network request was in flight.
    if(start!==raw)return;
    // Hold the last valid report for the same location while the Mac fetches.
    // Follow up promptly without delaying or resubmitting a pending punch.
    const city=snapshot?.city??saved?.data.city, prior=saved?.data.city;
    const sameCity=city&&prior&&city.latitude===prior.latitude&&city.longitude===prior.longitude&&city.timezone===prior.timezone;
    const sky=report??(skyPending&&sameCity&&snapshot?.weather!==false?saved?.sky:undefined);
    if(skyPending)weatherRetry=setTimeout(sync,1000);
    if(snapshot){
     const queue=(saved?.queue??[]).filter(op=>op.seq>snapshot.acknowledged);
     if(queue.length){
      persist({...saved,queue});
     }else{
      const manuallyEdited=new Set(body.changes.filter(op=>op.action==='edit').map(op=>op.key));
      const collisions=Array.from(manuallyEdited).filter(key=>{
       const a=saved.data.days[key],b=snapshot.days[key];
       return a && (!b || (a.start??null)!==(b.start??null) || (a.leave??null)!==(b.leave??null) || (a.end!=null && a.end!==b.end))
      });
      persist({data:snapshot,seq:snapshot.acknowledged,queue:[],last:Date.now(),sky,cityOffset});
      showDiary();
      if(collisions.length)note(collisions[0]+' 两端都改过，保留了 Mac 的记录，请核对');
     }
    }else if(saved){
     // Weather may change without any attendance edits. Refresh immediately
     // and retain the new report across offline launches and the next edit.
     if(saved.cityOffset!==cityOffset||weatherKey(saved.sky)!==weatherKey(sky)){
      persist({...saved,last:Date.now(),sky,cityOffset});
      draw(true);
     }else saved.last=Date.now();
    }
    online=true;reason='';
   }catch(e){
    online=false;
    reason=e.message==='401'?'配对已失效':e.message==='409'?'同步未完成，请检查时间':e.name==='QuotaExceededError'?'手机空间不足':'';
    if(!saved)$('pairError').textContent=e.message==='401'?'请输入 Mac 上新生成的配对码':'请确认 Mac 已开启同步，并连接同一局域网。';
   }finally{
    busy=false;status();applyUpdate();
    if(online&&saved?.queue.length)setTimeout(sync,150);
   }
  }
  async function pair(e){
   e.preventDefault();
   if(!offlineReady)return;
   const button=$('pairForm').querySelector('button');
   button.disabled=true;
   try{
    const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(tokenKey,token);
    await request('/pair',{code:$('pairCode').value.trim()});
    if(saved){
     const queue=saved.queue.map((op,i)=>({...op,seq:i+1}));
     persist({...saved,queue,seq:queue.length,data:{...saved.data,revision:-1}})
    }
    $('pairError').textContent='';
    await sync();
   }catch(e){$('pairError').textContent=e.message==='403'?'配对码已失效或已有手机配对，请在 Mac 上检查。':'连接失败，请确认两端能在局域网互访。'}
   finally{button.disabled=false}
  }
  async function boot(){
   $('phoneConnect').hidden=false;
   const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
   if(ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches){
    $('connectHelp').textContent='在 Safari 点「共享」→「添加到主屏幕」。如有「作为网页 App 打开」选项，请开启，再点「添加」。从主屏幕打开牛马日记，输入 Mac 上的配对码。首次配对时请保持 Mac 在线。';
    return
   }
   raw=localStorage.getItem(db);saved=raw?JSON.parse(raw):null;
   $('pairForm').onsubmit=pair;
   $('exportPhone').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({days:saved.data.days})],{type:'application/json'}));
    a.download='牛马日记-'+state.key+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   };
   $('phoneStatus').onclick=()=>{
    if(reason==='配对已失效'){
     document.documentElement.classList.remove('paired');$('phoneConnect').hidden=false;
    }else{sync();checkShell(true)}
   };
   if('serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('controllerchange',identifyShell);
    navigator.serviceWorker.addEventListener('message',event=>{
     if(event.source!==navigator.serviceWorker.controller||event.data?.type!=='shell-version')return;
     updatePending=event.data.version!==appVersion;
     applyUpdate();
    });
    document.addEventListener('close',applyUpdate,true);
    identifyShell();
   }
   if(saved)showDiary();
   window.addEventListener('storage',e=>{
    if(e.key===db&&e.newValue){raw=e.newValue;saved=JSON.parse(raw);showDiary()}
   });
   setInterval(()=>{if(!document.hidden)draw()},1000);
   setInterval(()=>{if(saved&&reason!=='配对已失效')sync()},8000);
   window.addEventListener('online',sync);
   document.addEventListener('visibilitychange',()=>{draw(true);if(!document.hidden){applyUpdate();sync()}});
   window.addEventListener('pageshow',()=>{if(saved)sync()});
   if(saved||localStorage.getItem(tokenKey))sync();
   try{
    if(!navigator.serviceWorker.controller) {
     $('connectHelp').textContent='正在保存离线页面，请保持 Mac 在线…';
     await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
     await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,25000))]);
    }else navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
    offlineReady=true;
    $('connectHelp').textContent='在 Mac 的「设置 → 手机同步」中生成配对码。';
    $('pairForm').hidden=false;
    if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
   }catch{ $('connectHelp').textContent='离线页面未安装成功。请确认本机证书已受信任，并在 Mac 在线时重新打开。' }
  }
  const codes=new Map();
  return {async authorCode(kind){
   if(!codes.has(kind)){
    const {image}=await request('/author/'+kind,{});
    codes.set(kind,image);
   }
   return codes.get(kind);
  },send(action,args){
   if(action==='ready')boot().catch(()=>{$('pairError').textContent='无法读取本地存储，请使用普通浏览模式。'});
   else if(saved&&action!=='fitPanel')change(action,args);
  }}
 })()
}
