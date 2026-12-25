const assert=require('node:assert/strict');
const makePasture=require('../Resources/pasture.js');
let seed=179;
const make=()=>makePasture(()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296));
const advance=(s,n)=>{for(let i=0;i<n;i++)s.step(.025)};
for(const mode of ['work','home','lunch']){
 const herd=make();herd.setMode(mode);
 advance(herd,170);
 assert(herd.all.filter(a=>Math.abs(a.x-a.hx)>3).length>4);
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
   // If the sheep crossed the pole, tap its visible flank.
   const xTap=Math.abs(a.x-139)<4?a.x+(a.x<139?-5:5):a.x;
   assert.equal(s.click(xTap,a.y-5),id);
  }
 }
}
const herd=make();
for(let i=0;i<18000;i++){
 if(i%113===0){const a=herd.all[i%9];herd.click(a.x,a.y-5)}
 advance(herd,1);
 for(const a of herd.all)assert(Number.isFinite(a.x+a.y+a.speed)&&a.x>=14&&a.x<=180&&a.y>=54&&a.y<=87);
}
console.log('PASS 48 directional clicks, moving hit targets and 450 seconds stress test');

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

// Sleeping animals stay inside even if clicked or interrupted mid-chase.
for(const mode of ['work','home','lunch']){
 const s=make();s.setMode(mode);
 const dog=s.all[8];
 s.click(dog.x,dog.y-6);advance(s,18);
 const positions=()=>s.all.map(a=>[a.x,a.y,a.facing]);
 const outside=positions();
 s.setMode('rest');
 const beds=positions();
 assert.equal(new Set(beds.map(([x,y])=>x+','+y)).size,9);
 for(const a of s.all){
  assert(a.x>=101&&a.x<=176&&a.y>=68&&a.y<=83&&a.speed===0);
  assert.equal(s.click(a.x,a.y-5),a.id);
  assert(a.awake>0)
 }
 advance(s,400);s.setMode('rest');
 assert.deepEqual(positions(),beds);
 assert(s.all.every(a=>!a.awake && a.action==='wait'));
 s.setMode('work');assert.deepEqual(positions(),outside);
 advance(s,240);assert(s.all.some(a=>a.speed>0));
}
console.log('PASS nine sheltered animals, wake and sleep, pasture restored');

// The barn stays up until check-in. All nine can walk without crossing a post.
{
 const s=make(),out=s.all.map(a=>[a.x,a.y]);s.setSitter(true);
 s.setMode('idle');assert(s.indoors);
 const from=s.all.map(a=>a.x),moved=new Set();
 for(let i=0;i<12000;i++){
  if(i%180===0){const a=s.all[i/180%9];assert.equal(s.click(a.x,a.y-5),a.id)}
  advance(s,1);
  for(const a of s.all){
   assert(a.x>=106&&a.x<=171&&a.y>=60&&a.y<=85);
   if(Math.abs(a.x-from[a.id])>=5)moved.add(a.id);
   for(const b of s.all)if(a!==b&&a.y===b.y)assert(Math.abs(a.x-b.x)>=20.99);
  }
 }
 assert.equal(moved.size,9);
 s.click(139,76);assert.equal(s.marmot.elapsed,null);
 s.setMode('rest');assert(s.indoors&&s.all.every(a=>a.speed===0));
 s.setMode('idle');advance(s,70);assert(s.all.some(a=>a.speed>0));
 s.setMode('work');assert(!s.indoors);assert.deepEqual(s.all.map(a=>[a.x,a.y]),out);
 s.setMode('rest');s.setMode('idle');s.setMode('lunch');assert(!s.indoors);
 console.log('PASS moving barn, all nine walk, stay inside, resume after night and return to the field')
}
for(const mode of ['work','home','lunch']){
 let roll=.8;
 const s=makePasture(()=>roll);s.setMode(mode);
 assert.equal(s.click(145,70),'flag');assert(s.marmot.shake>0&&s.marmot.elapsed===null);
 advance(s,22);assert.equal(s.marmot.shake,0);
 roll=.1;
 assert.equal(s.click(139,76),'marmot');
 assert(!s.all.some(a=>a.action==='flee'||a.action==='chase'));
 advance(s,9);assert(s.marmot.elapsed>0&&s.marmot.elapsed<.34);
 advance(s,20);assert(s.marmot.elapsed>.34);
 advance(s,20);assert.equal(s.marmot.elapsed,null);
 assert.equal(s.click(145,70),'flag');assert.equal(s.marmot.elapsed,null);
 advance(s,200);assert.equal(s.click(145,70),'marmot');
 s.setMode('rest');assert.equal(s.marmot.elapsed,null);
}
console.log('PASS flag, pole, peek, sprint, exit and reset');
