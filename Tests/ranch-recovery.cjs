// Run from the project root with playwright-core and WebKit. Optional screenshot directory.
const {webkit}=require('playwright-core');
const assert=require('node:assert/strict');
const out=process.argv[2];
(async()=>{
 const browser=await webkit.launch();
 try{
  const p=await browser.newPage({viewport:{width:460,height:302},deviceScaleFactor:2});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  await p.route('https://fixture.invalid/**',route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(!name)return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8">
   <style>body{background:#071d2c;color:#f1fcff;margin:16px;font:700 18px -apple-system}
   header{display:flex;align-items:center;gap:9px;margin-bottom:15px}
   span{margin-left:auto;font-size:13px;color:#c6e1e5}canvas{image-rendering:pixelated}
   #logo{width:33px;height:28px}#meadow{display:block;width:428px;height:212px;border-radius:13px;background:#125165}</style>
   <header><canvas width="19" height="16" id="logo"></canvas>牛马日记<span id="weatherLabel"></span></header>
   <canvas id="meadow" width="194" height="96"></canvas>
   <script src="pasture.js"></script><script src="weather.js"></script><script src="ranch.js"></script>`});
   if(!['pasture.js','weather.js','ranch.js','golf-course.png'].includes(name))return route.abort();
   return route.fulfill({path:'Resources/'+name});
  });
  await p.addInitScript(()=>{
   window.buffers=[];
   const create=document.createElement.bind(document);
   document.createElement=(tag,...args)=>{
    const element=create(tag,...args);
    if(tag==='canvas')buffers.push(element);
    return element;
   };
  });
  await p.goto('https://fixture.invalid/');
  await p.evaluate(async()=>{
   const logo=document.querySelector('#logo'),view=document.querySelector('#meadow');
   window.layers=[...buffers,logo,view];
   window.draw=(mode='lunch',feeding=false,animate=false)=>ranch.show(mode,animate,(mode==='rest'?22:12)*3600+1800,
     {current:{weather_code:3,temperature_2m:16,cloud_cover:100}},true,'深圳',0,feeding);
   window.snapshot=()=>[logo,view].map(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data);
   // The WebKit resampler can round the antialiased landscape by one RGB
   // level on a fresh bake. Keep dimensions, alpha and the logo exact.
   window.matches=expected=>snapshot().map((data,j)=>data.length===expected[j].length&&
    data.every((v,i)=>Math.abs(v-expected[j][i])<=(j===1&&i%4!==3?1:0)));
   window.reset=canvases=>canvases.forEach(c=>{c.width=c.width});
   window.settled=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   draw();await settled();
  });
  const capture=async name=>{if(out)await p.screenshot({path:out+'/'+name+'.png'})};
  await capture('baseline');
  const same=await p.evaluate(()=>{
   const prior=snapshot();
   reset(layers);draw();
   return matches(prior);
  });
  await capture('restored');
  assert.deepEqual(same,[true,true],'logo and scene after silent canvas reset');
  const result=await p.evaluate(async()=>{
   for(const [mode,food] of [['lunch',false],['lunch',true],['work',false],['idle',false],['rest',false]]){
    draw(mode,food);
    const expected=snapshot();
    for(const [i,layer] of layers.entries()){
     reset([layer]);draw(mode,food);
     if(!matches(expected).every(Boolean))return [mode,food,i,'silent reset'];
     reset([layer]);layer.dispatchEvent(new Event('contextrestored'));await settled();
     if(!matches(expected).every(Boolean))return [mode,food,i,'restoration event'];
    }
   }
   // Drop pixels without changing context state, e.g. a suspended page resuming.
   draw();
   const expected=snapshot();
   for(const [target,event] of [[window,'pageshow'],[document,'visibilitychange']]){
    for(const c of layers)c.getContext('2d').clearRect(0,0,c.width,c.height);
    target.dispatchEvent(new Event(event));
    if(!matches(expected).every(Boolean))return event;
   }
   // The next animation frame must recover without another call to show().
   const raf=window.requestAnimationFrame;
   let tick;
   window.requestAnimationFrame=callback=>{tick=callback;return 0};
   try{
    draw('work',false,true);
    const playing=snapshot();
    reset(layers);
    tick(100); // first frame has zero elapsed time
    if(!matches(playing).every(Boolean))return 'animation frame';
   }finally{
    draw('work');
    window.requestAnimationFrame=raf;
   }
   return 'ok';
  });
  assert.equal(result,'ok');
  assert.deepEqual(errors,[]);
  console.log('PASS WebKit canvas recovery across pasture, lunch, nap, barn and night');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
