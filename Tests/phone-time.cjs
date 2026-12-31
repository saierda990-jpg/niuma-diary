// Run from the project root with playwright-core and WebKit.
const {webkit}=require('playwright-core');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await webkit.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
   window.actions=[];
   window.webkit={messageHandlers:{clock:{postMessage:msg=>actions.push(msg)}}};
  });
  await page.route('https://fixture.invalid/**',route=>{
   const file=new URL(route.request().url()).pathname.slice(1);
   if(file)return route.fulfill({path:'Resources/'+file});
   const html=require('node:fs').readFileSync('Resources/index.html','utf8');
   return route.fulfill({contentType:'text/html',body:html.replace('<html ','<html class="phone paired" ').replace('<script src="mobile.js"></script>','')});
  });
  await page.goto('https://fixture.invalid/');
  await page.evaluate(()=>{
   const plan={typical:600,minimum:1170,lunch:true,lunchFrom:720,lunchTo:810,rollover:360,automatic:true,flexible:true};
   state={key:'2026-12-30',minute:1230,plan,legacy:plan,book:{days:{'2026-12-28':{start:623,end:1164}}}};
   edit('2026-12-27');
  });
  const a=page.locator('#a'),z=page.locator('#z'),key=k=>page.keyboard.press(k);
  async function enter(field,text,expected){
   for(let i=0;i<text.length;i++){
    await key(text[i]);
    assert.equal(await field.inputValue(),expected[i]);
   }
  }
  assert.equal(await a.inputValue(),'--:--');
  await enter(a,'0930',['0-:--','09:--','09:3-','09:30']);
  await z.tap();
  await enter(z,'2000',['2-:--','20:--','20:0-','20:00']);
  for(const val of ['20:0-','20:--','2-:--','--:--']){
   await key('Backspace');assert.equal(await z.inputValue(),val);
  }
  await page.keyboard.insertText('20:00');
  assert.equal(await z.inputValue(),'20:00');
  await z.evaluate(el=>el.setSelectionRange(3,5));
  await page.keyboard.type('15');
  assert.equal(await z.inputValue(),'20:15');
  await page.locator('#saveEdit').tap();
  assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{action:'edit',key:'2026-12-27',start:570,end:1215,leave:null});
  await page.evaluate(()=>{$('editor').close();edit('2026-12-28')});
  await z.tap();
  assert.equal(await z.inputValue(),'19:24');
  await page.keyboard.type('2000');
  assert.equal(await z.inputValue(),'20:00');
  await z.selectText();await page.keyboard.type('2460');
  await page.locator('#saveEdit').tap();
  assert.ok(await page.locator('#validation').textContent());
  await z.fill('0100');assert.equal(await z.inputValue(),'01:00');
  await page.locator('#saveEdit').tap();
  assert.equal(await page.evaluate(()=>actions.at(-1).end),1500);
  await page.evaluate(()=>{$('editor').close();edit(state.key)});
  await page.keyboard.type('1000');await z.tap();await key('2');await key('Backspace');
  await page.locator('#saveEdit').tap();
  assert.deepEqual(await page.evaluate(()=>actions.at(-1)),{action:'edit',key:'2026-12-30',start:600,end:null,leave:null});
  assert.deepEqual(errors,[]);
  console.log('PASS phone clock separator, digit entry, deletion, replacement, paste, validation, midnight and blank checkout');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
