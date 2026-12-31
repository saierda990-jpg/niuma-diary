// Run from the project root with playwright-core and WebKit.
const {webkit}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

async function check(browser,touch){
 const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:460,height:570},hasTouch:touch,isMobile:touch});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(()=>{
  window.actions=[];
  window.webkit={messageHandlers:{clock:{postMessage:msg=>actions.push(msg.action)}}};
 });
 await page.goto(pathToFileURL('Resources/index.html').href);
 await page.evaluate(phone=>{
  if(phone)document.documentElement.classList.add('phone','paired');
  const plan={typical:600,minimum:1170,lunch:true,lunchFrom:720,lunchTo:810,rollover:360,automatic:true,flexible:true};
  state={key:'2026-12-30',plan,legacy:plan,book:{days:{'2026-12-28':{start:623,end:1164}}}};
  edit('2026-12-28');
 },touch);
 const click=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const open=()=>page.locator('dialog[open]').evaluateAll(items=>items.map(d=>d.id));
 const editor=page.locator('#editor');
 const box=await editor.boundingBox();
 await page.locator('#a').fill('09:01');
 await click(box.x+8,box.y+8); // inside padding
 assert.deepEqual(await open(),['editor']);
 if(!touch){
  await page.mouse.move(box.x+8,box.y+8);
  await page.mouse.down();await page.mouse.move(15,15);await page.mouse.up();
  assert.deepEqual(await open(),['editor'],'dragging out must not dismiss');
 }
 await page.locator('#remove').click();
 assert.deepEqual(await open(),['editor','confirm']);
 await click(15,15);
 assert.deepEqual(await open(),['editor'],'only dismiss the confirmation');
 assert.equal(await page.locator('#a').inputValue(),'09:01');
 await click(15,15);
 assert.deepEqual(await open(),[],'dismiss the editor');
 await page.evaluate(()=>edit('2026-12-28'));
 assert.equal(await page.locator('#a').inputValue(),'10:23');
 await page.locator('#cancel').click();
 assert.deepEqual(await open(),[]);
 assert.deepEqual(await page.evaluate(()=>actions.filter(a=>!['ready','fitPanel'].includes(a))),[]);
 assert.deepEqual(errors,[]);
 console.log('PASS',touch?'touch':'mouse','backdrop, dialog padding, nested cancel, unchanged record');
 await page.close();
}
(async()=>{
 const browser=await webkit.launch();
 try{await check(browser,false);await check(browser,true)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
