const assert=require('node:assert/strict');
const makePasture=require('../Resources/pasture.js');
let seed=179;
const make=()=>makePasture(()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296));
const advance=(s,n)=>{for(let i=0;i<n;i++)s.step(.025)};
for(const mode of ['idle','work','home','lunch','rest']){
 const herd=make();herd.setMode(mode);
 advance(herd,170);
 if(mode!=='rest')assert(herd.all.filter(a=>Math.abs(a.x-a.hx)>3).length>4);
 else assert(herd.all.every(a=>a.speed===0));
 const dog=herd.all[8],start=dog.x;
 assert.equal(herd.click(dog.x,dog.y-6),8);
 const reacted=new Set();
 for(let i=0;i<480;i++){
  advance(herd,1);
  for(const a of herd.all){
   assert(a.x>=14&&a.x<=180&&a.y>=54&&a.y<=87);
   if(a.action==='flee')reacted.add(a.id);
  }
 }
 assert(reacted.size>=2,mode+' '+[...reacted]);
 console.log(mode,'shepherd reached',reacted.size,'animals');
 for(let id=0;id<8;id++){
  for(const direction of [-1,1]){
   const s=make();s.setMode(mode);
   const a=s.all[id],x=a.x;
   assert.equal(s.click(x-direction*3,a.y-5),id);
   advance(s,34);
   const expected=x<32&&direction<0||x>162&&direction>0?-direction:direction;
   assert((a.x-x)*expected>11,mode+' '+id+' '+a.x);
   assert.equal(s.click(a.x,a.y-5),id);
  }
 }
}
const herd=make();
for(let i=0;i<18000;i++){
 if(i%113===0){const a=herd.all[i%9];herd.click(a.x,a.y-5)}
 advance(herd,1);
 for(const a of herd.all)assert(Number.isFinite(a.x+a.y+a.speed)&&a.x>=14&&a.x<=180&&a.y>=54&&a.y<=87);
}
console.log('PASS 80 directional clicks, moving hit targets and 450 seconds stress test');

// The black-eared pup rests in place and still responds to a click.
{
 const s=make(),pup=s.all[8];
 s.setSitter(true);
 let seated=0;
 for(let i=0;i<12000;i++){
  const {x,y}=pup;
  if(i%40===0)s.setSitter(true);
  advance(s,1);
  if(!pup.speed&&pup.action==='wait'){
   seated++;
   assert.deepEqual([pup.x,pup.y],[x,y]);
  }
 }
 const share=seated/12000;
 assert(share>.72&&share<.98);
 console.log('PASS seated for',Math.round(100*share),'% of 5 min');
 assert.equal(s.click(pup.x,pup.y-7),8);
 advance(s,480);
 assert.equal(pup.action,'wait');
 assert(Math.hypot(pup.x-pup.hx,pup.y-pup.hy)<1);
 s.setSitter(false);
 advance(s,45);
 assert.equal(pup.action,'walk');
}
