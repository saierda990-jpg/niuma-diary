'use strict';
// Positions are in pasture pixels. Each animal has its own destination and gait.
function makePasture(random=Math.random){
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), rand=(a,b)=>a+(b-a)*random();
 const all=[
  ['cow',29,56,1],['cow',83,58,1],['horse',135,64,-1],
  ['sheep',55,65,1],['sheep',108,70,-1],['sheep',177,75,-1],
  ['sheep',30,80,1],['sheep',159,84,-1],['dog',87,83,1]
 ].map(([kind,x,y,facing],id)=>({id,kind,x,y,facing,hx:x,hy:y,tx:x,ty:y,
   action:'wait',timer:id*.19,speed:0,stride:id,alert:0,awake:0,trail:0}));
 const cart=makeRainCart();
 const dog=all[8], dust=[];
 // Back and front rows of the open-front barn. The pup sleeps between the lambs.
 const beds=[[103,68,1],[148,68,-1],[172,68,-1],[101,83,1],[125,68,1],
             [176,83,-1],[120,83,1],[157,83,-1],[139,83,1]];
 // Leave room for heads and tails when the animals turn in the barn.
 const aisles=[[3,4,5],[0,1,2],[6,8,7]];
 const stalls=[];
 for(const [row,ids] of aisles.entries()){
  const gap=row===1?24:21;
  for(const [i,id] of ids.entries())stalls[id]={
   left:ids[i-1],right:ids[i+1],x:107+31*i,y:[60,74,85][row],gap
  };
 }
 const sheltered=mode=>mode==='idle'||mode==='rest';
 let chase=null, mood='work', sitter=false;
 const marmot={elapsed:null,cooldown:0,shake:0};
 function paceInside(a,direction=0){
  const {left,right,gap}=stalls[a.id];
  const l=all[left],r=all[right];
  // Reserve each moving neighbor's path, not just its current position.
  const lo=l?Math.max(l.x,l.tx)+gap:106,hi=r?Math.min(r.x,r.tx)-gap:171;
  const sign=direction||(random()<.5?-1:1);
  const target=sign>0?hi:lo,other=sign>0?lo:hi;
  const end=Math.abs(target-a.x)<4?other:target;
  if(Math.abs(end-a.x)<2){a.timer=.35;return}
  a.tx=a.x+(end-a.x)*rand(.72,1);
  a.facing=Math.sign(a.tx-a.x);
  a.pace=direction?15:rand(4,7);
  a.action=direction?'flee':'walk';
 }
 function walkInside(dt){
  for(const a of all){
   if(a.action==='wait'){
    a.timer-=dt;
    if(a.timer<=0)paceInside(a);
    continue;
   }
   const dx=a.tx-a.x;
   a.speed=Math.min(a.pace,a.speed+dt*36);
   const travel=Math.min(Math.abs(dx),a.speed*dt);
   a.x+=Math.sign(dx)*travel;
   a.stride+=a.kind==='cow'?travel*Math.PI/4:travel;
   if(travel===Math.abs(dx)){
    a.x=a.tx;stop(a);
    a.timer=rand(.4,a===dog?3:1.9)
   }
  }
 }
 function setSitter(on){
  if(sitter===on)return;
  sitter=on;
  if(dog.action==='wait')dog.timer=sitter?10:1
 }
 const ordered=()=>all.slice().sort((a,b)=>a.y-b.y||a.id-b.id);
 function stop(a){
  if(a===dog&&mood==='lunch')a.facing=1;
  a.speed=0;a.action='wait';a.timer=(a===dog&&sitter?rand(9,15):rand(.6,2.5))*(mood==='lunch'?2.3:1);
 }
 function go(a,action,x,y,speed){
  a.action=action;
  a.tx=clamp(x,14,180);
  a.ty=clamp(y,a.kind==='dog'?54:55,a.tx>148?87:86);
  if(a.tx>145)a.ty=Math.max(64,a.ty);
  a.pace=speed;
  a.timer=Math.hypot(a.tx-a.x,a.ty-a.y)/speed+1.4;
  a.awake=Math.max(a.awake,a.timer+.75);
 }
 function wander(a){
  const sign=a.x<a.hx-14?1:a.x>a.hx+14?-1:random()<.5?1:-1;
  if(a===dog&&sitter){
   const x=clamp(a.x+sign*rand(10,17),a.hx-19,a.hx+19);
   go(a,'walk',Math.abs(x-a.x)<7?a.hx:x,a.hy+rand(-2,2),8);
   return
  }
  const x=clamp(a.x+sign*rand(11,29),14,180);
  const y=clamp(a.hy+rand(-6,6),55,86);
  const pace=a.kind==='dog'?rand(6,9):a.kind==='horse'?rand(5,7):rand(3.1,5.3);
  go(a,'walk',Math.abs(x-a.x)<6?a.x-sign*15:x,y,pace*(mood==='lunch'?.6:1));
 }
 function flee(a,sign,byDog){
  if(a.x<32&&sign<0||a.x>162&&sign>0)sign=-sign;
  const delta=byDog?rand(20,35):rand(24,39);
  const y=a.y+(byDog?Math.sign(a.y-dog.y)*rand(2,6):rand(-3,3));
  go(a,'flee',a.x+sign*delta,y,a.kind==='horse'?34:rand(23,30));
  a.alert=.45;
  a.facing=sign;
 }
 function choose(){
  const options=all.filter(a=>a!==dog&&!chase.seen.has(a.id));
  const distance=a=>Math.hypot(a.x-dog.x,1.4*(a.y-dog.y));
  options.sort((a,b)=>distance(a)-distance(b));
  if(!options.length||chase.seen.size>=3||chase.time>6){
   chase=null;go(dog,'return',dog.hx,dog.hy,28);return;
  }
  chase.target=options.find(a=>distance(a)>29)||options[0];
  dog.action='chase';dog.awake=8;dog.tx=chase.target.x;dog.ty=chase.target.y;dog.pace=38;
 }
 function herd(dt){
  chase.time+=dt;
  if(chase.pause>0){
   dog.speed=0;chase.pause-=dt;
   if(chase.pause<=0)choose();
   return;
  }
  const a=chase.target;
  if(chase.time>6){choose();return}
  const dx=a.x-dog.x,dy=a.y-dog.y;
  // Reach the flock before spooking it. Never teleport the dog or its targets.
  if(Math.hypot(dx,dy*1.45)<28){
   dog.alert=.32;dog.speed=0;chase.pause=.35;
   for(const b of all){
    if(b===dog||chase.seen.has(b.id))continue;
    if(b===a||Math.hypot(b.x-dog.x,1.5*(b.y-dog.y))<29){
     flee(b,Math.sign(b.x-dog.x)||b.facing,true);chase.seen.add(b.id)
    }
   }
  }else{dog.tx=a.x;dog.ty=a.y;dog.pace=38}
 }
 function click(x,y,now=performance.now()/1000){
  if(!sheltered(mood)&&((Math.abs(x-139)<=3.5&&y>=66&&y<=86)||(x>=139&&x<=148&&y>=66&&y<=73))){
   if(marmot.cooldown>0||random()>=.35){
    marmot.shake=.5;
    return 'flag';
   }
   marmot.shake=0;marmot.cooldown=6;marmot.elapsed=0;
   return 'marmot';
  }
  if(cart.active)return cart.tap(x,y,now);
  const candidates=ordered().reverse();
  const hit=candidates.filter(a=>{
   const h=a.kind==='sheep'?11:a.kind==='horse'?21:15;
   return Math.abs(a.x-x)<(a.kind==='sheep'?10:a.kind==='horse'?14:13)&&y>=a.y-h-2&&y<=a.y+2;
  }).sort((a,b)=>center(a)-center(b))[0];
  function center(a){
   const height=a.kind==='sheep'?5:7;
   return Math.hypot(x-a.x,1.3*(y-a.y+height));
  }
  if(!hit)return;
  if(mood==='rest'){
   // A sleepy animal briefly raises its head without leaving the shelter.
   hit.awake=1.6;
   return hit.id;
  }
  if(mood==='idle'){
   paceInside(hit,Math.sign(hit.x-x)||hit.facing);
   if(hit===dog)for(const id of [6,7])paceInside(all[id],Math.sign(all[id].x-dog.x));
   return hit.id;
  }
  if(hit===dog){
   chase={time:0,seen:new Set(),pause:0};
   dog.alert=.48;choose();
  }else{
   flee(hit,Math.abs(hit.x-x)<1?hit.facing:Math.sign(hit.x-x),false);
  }
  return hit.id;
 }
 function step(dt){
  marmot.shake=Math.max(0,marmot.shake-dt);
  marmot.cooldown=Math.max(0,marmot.cooldown-dt);
  if(marmot.elapsed!=null){
   marmot.elapsed+=dt;
   if(marmot.elapsed>=1.15)marmot.elapsed=null;
  }
  if(cart.active){cart.step(dt);return}
  if(mood==='idle'){walkInside(dt);return}
  if(mood==='rest'){
   for(const a of all)a.awake=Math.max(0,a.awake-dt);
   return;
  }
  if(chase)herd(dt);
  for(const a of all){
   a.timer-=dt;a.awake-=dt;a.alert-=dt;
   if(a.action==='wait'){
    if(a.timer<=0&&mood!=='rest'&&!(a===dog&&mood==='lunch'))wander(a);
    continue;
   }
   if(a.action==='chase'&&chase.pause>0)continue;
   const dx=a.tx-a.x,dy=a.ty-a.y,d=Math.hypot(dx,dy);
   if(a.action!=='chase'&&(d<.45||a.timer<=0)){stop(a);continue}
   if(Math.abs(dx)>.5)a.facing=Math.sign(dx);
   a.speed=Math.min(a.pace,a.speed+dt*(a.action==='walk'?24:190));
   if(d<.01)continue;
   const travel=Math.min(a.speed*dt,d);
   let vx=dx*travel/d,vy=dy*travel/d;
   // Yield in depth when two bodies approach. Keep the same horizontal goal.
   for(const b of all){
    if(a===b)continue;
    const sep=Math.abs(a.x-b.x),depth=a.y-b.y;
    if(sep>22||Math.abs(depth)>12)continue;
    const dir=depth===0?(a.id>b.id?1:-1):Math.sign(depth);
    const proximity=(1-sep/22)*(1-Math.abs(depth)/12);
    vy+=dir*proximity*dt*(a.action==='walk'?20:32);
   }
   a.x=clamp(a.x+vx,14,180);a.y=clamp(a.y+vy,54+clamp(a.x-135,0,10),87);
   // Each cow stance frame moves the supporting hoof back one pasture pixel.
   a.stride+=Math.min(travel*(a.kind==='cow'?Math.PI/4:1.05),dt*14);
   if(a.speed>16&&(a.trail-=dt)<0){
    a.trail=.12;
    dust.push({x:a.x-a.facing*6,y:a.y-1,life:.32,dir:a.facing});
   }
  }
  // Resolve remaining contact in short steps, including when a neighbor is resting.
  // Give the taller sprites more clearance when they pass in front of a sheep.
  for(let pass=0;pass<3;pass++)for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
   const a=all[i],b=all[j],front=a.y>b.y?a:b;
   const width=(a===dog||b===dog)?25:23;
   const height=front.kind==='sheep'?14:18;
   const dx=(a.x-b.x)/width,dy=(a.y-b.y)/height;
   const gap=Math.hypot(dx,dy);
   if(gap>=1)continue;
   const push=Math.min(.038,(1-gap)*.55)/Math.max(.001,gap);
   const charge=o=>o.action==='flee'||o.action==='chase';
   // A seated pup stays planted while passing animals walk around it.
   const fixed=sitter&&dog.action==='wait';
   const k=fixed&&a===dog?0:fixed&&b===dog?2:charge(a)===charge(b)?1:charge(a)?.45:1.55;
   for(const [o,f] of [[a,k],[b,k-2]]){
    o.x=clamp(o.x+dx*width*push*f,14,180);
    o.y=clamp(o.y+dy*height*push*f,54+clamp(o.x-135,0,10),87);
   }
  }
  for(let i=dust.length-1;i>=0;i--){
   const p=dust[i];p.life-=dt;p.x-=p.dir*dt*6;p.y-=dt*6;
   if(p.life<=0)dust.splice(i,1)
  }
 }
 function setMode(next){
  if(next===mood)return;
  if(sheltered(next))cart.shelter(false);
  if(sheltered(next)||sheltered(mood)){
   chase=null;dust.length=0;marmot.elapsed=null;marmot.shake=0;
   for(const a of all){
    if(!sheltered(mood))a.outside=[a.x,a.y,a.facing];
    if(next==='rest'){
     [a.x,a.y,a.facing]=beds[a.id];
    }else if(next==='idle'){
     const slot=stalls[a.id];
     a.x=slot.x+rand(-1,1);a.y=slot.y;a.facing=a.x>139?-1:1;
    }else{
     [a.x,a.y,a.facing]=a.outside;
     delete a.outside;
    }
    stop(a);a.awake=a.alert=0;a.tx=a.x;a.ty=a.y;
    if(next==='idle')a.timer=rand(0,1.2)
   }
  }
  if(next==='lunch'){
   chase=null;stop(dog);dog.facing=1;dog.awake=dog.alert=0;
   dog.x=dog.hx;dog.y=dog.hy
  }else if(mood==='lunch'&&dog.action==='wait')stop(dog);
  mood=next;
 }
 return {all,dust,marmot,cart,ordered,click,step,setMode,setSitter,get indoors(){return sheltered(mood)}};
}
// Rain keeps the herd in the cart without disturbing their dry-weather paths.
// All nine riders leave together. Each has a spot beside the wheels
// and a separate path back to the same seat.
function makeRainCart(){
 const flight=.46,settle=.30,jump=.32;
 const routes=[
  // Seat x/y, landing offset from the cart.
  [143,35,-23,11],[168,35,23,11],[155,35, 2,3],
  [139,46,-30, 1],[170,44,30, 1],[158,43, 0,18],
  [169,51, 16,15],[158,51,-12,15],[149,47,-13,2]
 ].map(([seatX,seatY,dx,dy],id)=>({id,seatX,seatY,dx,dy}));
 let active=false,elapsed=null,tilt=0,spin=0,taps=[],duration=0;
 let cx=155,mirror=1,distance=0,parked=0;
 const roadY=()=>Math.round(62+2*Math.cos((cx-155)*.079));
 function scatter(){
  // Follow the stopped cart in either direction. Leave room for hooves
  // and tails at the screen edges.
  duration=0;
  for(const r of routes){
   r.sx=cx+mirror*(r.seatX-155);r.sy=roadY()+r.seatY-64;
   r.x=Math.max(15,Math.min(179,cx+mirror*r.dx));
   r.y=roadY()+r.dy;
   r.door=cx+mirror*Math.min(19,Math.max(-19,r.seatX-155));
   r.run=Math.hypot(r.door-r.x,roadY()-r.y)/(r.id===8?65:53);
   r.home=flight+settle+r.run+jump;
   duration=Math.max(duration,r.home)
  }
 }
 function reset(){
  elapsed=null;tilt=spin=0;taps=[];
 }
 function shelter(on){
  if(active===on)return;
  active=on;reset();cx=155;mirror=1;distance=parked=0
 }
 function tap(x,y,now){
  if(elapsed!==null||Math.abs(x-cx)>30||y<roadY()-42||y>roadY()+1)return;
  taps=taps.filter(at=>now-at<=1.6);
  taps.push(now);
  const dir=x<cx?-mirror:mirror;
  spin=dir*(1.75+.42*taps.length);
  if(taps.length<3)return 'rock';
  taps=[];elapsed=0;scatter();
  return 'spill'
 }
 function step(dt){
  // Damped suspension. Riders landing back on either side kick the springs.
  if(elapsed!==null){
   const before=elapsed;elapsed+=dt;
   for(const r of routes){
    if(before<r.home&&elapsed>=r.home)spin+=r.seatX<155?-.65:.65;
   }
   if(elapsed>=duration){elapsed=null;parked=.34}
  }else if(parked>0)parked-=dt;
  else{
   const travel=dt*6.4;
   cx-=mirror*travel;distance+=travel;
   if(cx<=35||cx>=159){
    cx=Math.max(35,Math.min(159,cx));mirror*=-1;parked=.45
   }
  }
  spin-=dt*(tilt*172+spin*6.5);
  tilt=Math.max(-.24,Math.min(.24,tilt+spin*dt));
  if(Math.abs(spin)+Math.abs(tilt)<.0005)tilt=spin=0
 }
 function rider(r){
  const {id,sx,sy,x,y,door,run}=r;
  if(elapsed===null||elapsed>=r.home)return null;
  const landed=elapsed-flight;
  const dir=x<sx?-1:1,base=roadY();
  const mix=(a,b,u)=>a+(b-a)*u;
  const arc=u=>4*u*(1-u);
  const body={id,x,y,facing:dir,angle:0,rise:0,speed:0,stride:0,splash:0};
  if(landed<0){
   const u=elapsed/flight;
   body.x=mix(sx,x,u*(1.55-.55*u));
   body.y=mix(base,y,u);
   body.rise=(base-sy-7)*(1-u)+arc(u)*5;
   body.angle=dir*2*Math.PI*u;
  }else if(landed<settle){
   if(landed<.2)body.rise=2*arc(landed/.2);
   body.splash=Math.min(1,landed/settle);
   if(landed>.20)body.facing=door>x?1:-1;
  }else{
   const back=landed-settle;
   body.facing=door>x?1:-1;body.speed=26;
   body.stride=back*15;
   if(back<run){
    const u=back/run;
    body.x=mix(x,door,u);body.y=mix(y,base,u)+2*Math.sin(u*Math.PI);
    body.splash=(back*6)%1;
   }else{
    const u=Math.min(1,(back-run)/jump);
    body.x=mix(door,sx,u);body.y=base;
    body.rise=(base-sy-7)*u+4*arc(u);
    body.angle=-dir*.22*Math.sin(u*Math.PI*2);
   }
  }
  return body
 }
 return {routes,step,tap,shelter,rider,reset,
  get x(){return Math.round(cx)},get y(){return roadY()},get mirror(){return mirror},
  get distance(){return distance},get active(){return active},get tilt(){return tilt},get spilling(){return elapsed!==null}};
}
if(typeof module!=='undefined')module.exports=makePasture;
