const { webkit } =require('playwright-core');
const fs=require('fs'),assert=require('node:assert/strict');
const lab=process.argv[2],folder=lab,url='https://localhost:38437/';
if(!lab||!fs.existsSync(lab+'/test-pin'))throw Error('Start the isolated LAN test server first');
(async()=>{
 const browser=await webkit.launch({headless:true});
 try{
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const p=await ctx.newPage();
 await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('JS',e.message)});p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,220))});
 const click=s=>p.locator(s).click(),fill=(s,v)=>p.locator(s).fill(v);
 p.setDefaultTimeout(5500);
 const wait=t=>p.waitForTimeout(t);
 const shot=async n=>{await wait(350);await p.screenshot({path:folder+'/wk-'+n+'.png'})};
 await p.goto(url);
 const check=await p.evaluate(async()=>[
   (await fetch('/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,
   (await fetch('/records.json')).status
 ]);
 assert.deepEqual(check,[401,404]);
 await shot('pair');
 await p.locator('#pairCode').waitFor();
 const pin=fs.readFileSync(lab+'/test-pin','utf8');
 assert.match(pin,/^[0-9]{4}$/);
 assert.deepEqual(await p.locator('#pairCode').evaluate(input=>{
   const valid=value=>{input.value=value;return input.checkValidity()};
   return [input.maxLength,valid('0123'),valid('123'),valid('12345678'),valid('abcd')];
 }),[4,true,false,false,false]);
 await fill('#pairCode',pin);
 await click('#pairForm button');
 await p.locator('html.paired').waitFor();
 await p.waitForFunction(()=>navigator.serviceWorker.controller!=null);
 await shot('phone');
 await ctx.setOffline(true);
 await p.reload();
 await p.locator('html.paired').waitFor();
 await click('#punch');
 await p.waitForFunction(()=>document.querySelector('#punch').innerText==='下班打卡');
 await wait(200);
 await p.reload();
 await p.waitForFunction(()=>document.querySelector('#punch').innerText==='下班打卡');
 await shot('offline');
 const key=await p.evaluate(()=>state.key);
 assert.equal(JSON.parse(fs.readFileSync(lab+'/fixture.json')).days[key],undefined);
 await ctx.setOffline(false);
 await click('#phoneStatus');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 const record=()=>JSON.parse(fs.readFileSync(lab+'/fixture.json')).days[key];
 assert.equal(record().start,await p.evaluate(()=>state.book.days[state.key].start));
 const minute=await p.evaluate(()=>state.minute);
 const start=minute>=552?552:minute;
 await click('#editIn');await fill('#a',String(Math.floor(start/60)%24).padStart(2,'0')+String(start%60).padStart(2,'0'));await click('#saveEdit');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(record().start,start);
 fs.writeFileSync(lab+'/test-edit','1');
 await p.waitForFunction(()=>state.book.days['2020-01-02']?.end===1140,null,{timeout:12000});
 console.log('PASS automatic Mac to phone refresh');
 await click('[data-tab=month]');await shot('phone-month');
 await click('[data-tab=settings]');await shot('phone-settings');
 await click('#openPlan');await shot('phone-plan');await fill('#typical','09:15');await click('#commitPlan');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(JSON.parse(fs.readFileSync(lab+'/fixture.json')).schedule.typical,555);
 await click('[data-tab=today]');await shot('paired-today');
 await click('#editIn');await click('#remove');await click('#yes');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(record(),undefined);
 await ctx.setOffline(true);
 await click('#leaveToday');await click('button[data-leave=full]');await shot('leave');await click('#saveEdit');
 await p.waitForFunction(()=>state.book.days[state.key]?.leave==='full');
 await p.reload();await p.locator('html.paired').waitFor();
 assert.equal(await p.locator('#remaining').innerText(),'正常出勤');
 await ctx.setOffline(false);await click('#phoneStatus');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(record().leave,'full');assert.equal(record().start,undefined);
 await click('#leaveToday');await click('button[data-leave=morning]');await click('#saveEdit');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(record().leave,'morning');
 await click('#leaveToday');await click('#leaveChoices button:first-child');await click('#saveEdit');
 await p.waitForFunction(()=>document.querySelector('#phoneStatus').classList.contains('online'));
 assert.equal(record(),undefined);
 console.log('PASS offline leave, sync, switch to half-day and clear');
 assert.equal(errors.length,0);
 console.log('PASS offline reload, punch, reload, send, edit, remove, ledger checks');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
