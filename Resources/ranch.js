'use strict';
const ranch=(()=>{
const view=document.getElementById('meadow'), display=view.getContext('2d',{alpha:false});
const stage=document.createElement('canvas'),ctx=stage.getContext('2d');
stage.width=388;stage.height=192;ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
// The pasture keeps its own grid. Composite behind and in front of the pup
// so its one-cell outline is never resampled by the pasture or by CSS.
function composite(){
 display.drawImage(stage,0,0,view.width,view.height);
 ctx.clearRect(0,0,194,96)
}
function fitView(){
 const w=view.clientWidth,h=view.clientHeight;
 if(!w||!h||view.width===w&&view.height===h)return;
 view.width=w;view.height=h;display.imageSmoothingEnabled=false
}
fitView();
const {sin,cos,PI,round,floor,abs,sqrt}=Math;
let g=ctx, seed=81;
const R=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h))}
function line(x,y,X,Y,c,w=1){
 const n=Math.max(1,abs(X-x),abs(Y-y));
 for(let i=0;i<=n;i++)rect(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,c);
}
function oval(x,y,w,h,c){
 for(let i=-h;i<=h;i++){let r=round(w*sqrt(1-i*i/((h+.22)*(h+.22))));rect(x-r,y+i,2*r+1,1,c)}
}
function tile(x,y,w,h,c,r=2){
 rect(x+r,y,w-r*2,h,c);rect(x,y+r,w,h-r*2,c);
 if(r>1)rect(x+1,y+1,w-2,h-2,c);
}
const ink='#1d2132',milk='#fff8d9',shade='#c5c3b8',brown='#bd5b32',rust='#8a3e29',mane='#522737',pink='#fc9c83';
const logo=['...ww.........ww...','..www.........www..','..kwkkkkkkkkkkkwk..','kkkkooowwwwwookkkkk','koakooowwwwooookapk','kkookkwwwwwwkkookkk','..kkowwwwwwwwwokk..','...kowkkwwwkkwok...','...kwwkkwwwkkwwk...','...kwwwwwwwwwwwk...','...kwwpppppppwwk...','...kkpppppppppkk...','....kppkpppkppk....','....kpppppppppk....','.....kkkkkkkkk.....','...................'];
g=document.getElementById('logo').getContext('2d');
logo.forEach((row,y)=>[...row].forEach((c,x)=>{if(c!=='.')rect(x,y,1,1,{k:'#0b111e',p:pink,a:'#ffa152',o:'#d76937',w:milk}[c])}));
g=ctx;
let mode='idle',night=false,moving=false,frame=0,last=0,t=0;

// Distant ridges, fields and flowers are painted once, in the same pixel grid as the herd.
function layer(){const a=document.createElement('canvas');a.width=194;a.height=96;return a}
const field=layer(),sky=layer();field.width=388;field.height=192;
let minutes=720;
function gradient(y,h,from,to){
 const grad=g.createLinearGradient(0,y,0,y+h);
 grad.addColorStop(0,from);grad.addColorStop(1,to);rect(0,y,194,h,grad);
}
function pine(x,y,h){
 rect(x-1,y-h,2,h,'#09394a');
 for(let k=0;k<4;k++){
  let top=y-h+floor(k*h*.19),rows=round(h*.34);
  for(let i=0;i<rows;i++){
   let n=floor(i*.68+k*.68);
   rect(x-n,top+i,n*2+1,1,'#05394c');
   rect(x-n+1,top+i,n+1,1,i<rows*.6?'#0b535a':'#084259');
   if(i<3)rect(x,top+i,1,1,'#24725f');
  }
 }
}
function cloud(x,y,flip){
 g.save();g.translate(round(x),round(y));if(flip)g.scale(-1,1);
 const [shadow,middle,lit]=skyColors;
 const puffs=[[5,0,5,2],[12,-3,5,5],[17,-2,5,4],[25,-6,8,7],[30,-7,6,7],[37,-4,6,5],[43,-1,5,3],[49,1,4,2]];
 for(const [x,y,w,h] of puffs)oval(x,y,w+1,h,shadow);
 for(const [x,y,w,h] of puffs){oval(x,y-1,w-1,h,middle);oval(x+1,y-2,w-2,Math.max(0,h-2),lit)}
 rect(-3,1,41,1,shadow);rect(9,3,14,1,shadow);rect(28,3,26,1,shadow);
 rect(0,2,8,1,'#90bfdf');rect(37,2,17,1,middle);
 g.restore()
}
function ridge(start,color,fn,noise=1){
 let offset=0;
 for(let x=0;x<194;x++){
  if(x%2===0)offset=(R()-.5)*noise;
  const y=round(start+fn(x)+offset);
  rect(x,y,1,98-y,color)
 }
}
// Source image is a sprite sheet. Clip only the still scenery so no printed
// animal, sky, border or screenshot UI can appear behind the moving cast.
const reference=new Image();
reference.src='golf-course.png';
function landscapeArt(){
 if(!reference.naturalWidth)return;
 g.save();
 g.scale(194/756,96/378);g.translate(-3,-17);
 g.beginPath();
 const strip=[
 [3,126],[14,124],[14,112],[20,111],[20,103],[24,102],[26,87],[32,87],[33,103],[43,104],[43,122],
 [51,121],[52,109],[58,109],[58,97],[64,97],[66,111],[75,112],[75,133],
 [84,134],[85,120],[91,119],[93,111],[99,111],[101,122],[107,122],[109,131],
 [134,128],[135,122],[155,121],[156,115],[179,115],[180,109],[199,109],[200,115],[220,115],[221,124],[242,124],[242,130],
 [278,139],[279,130],[284,130],[285,123],[293,123],[293,134],[300,135],[304,145],[312,145],[316,130],[323,130],[325,142],
 [334,144],[335,137],[352,137],[353,142],[377,142],[378,148],[404,148],[405,154],[424,155],
 [424,139],[430,139],[431,129],[438,129],[438,140],[446,140],[447,151],[453,150],[461,131],[467,131],[471,143],[480,144],
 [485,153],[507,149],[508,142],[534,142],[535,136],[547,135],[548,129],[567,129],[568,124],[594,124],[595,130],
 [619,131],[620,127],[641,127],[642,134],[652,134],[653,130],[682,130],[685,134],[707,134],
 [715,132],[717,122],[724,121],[726,107],[733,107],[735,120],[744,120],[746,132],[759,132],
 [759,218],[722,222],[705,218],[671,224],[639,219],[612,224],[578,215],[548,216],[534,205],[496,200],[476,194],
 [430,192],[411,182],[313,183],[290,190],[237,190],[199,185],[150,181],[98,181],[81,193],[63,215],[55,260],[3,275]
 ];
 const trim=[ [3,335],[31,350],[51,369],[96,368],[132,361],[162,366],[217,357],[252,366],[287,359],
 [310,357],[359,367],[400,365],[471,375],[527,370],[588,370],[617,366],[647,364],[679,359],[700,339],[715,316],[759,315],[759,395],[3,395] ];
 for(const path of [strip,trim]){
  g.moveTo(...path[0]);for(const p of path.slice(1))g.lineTo(...p);g.closePath()
 }
 g.clip();g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 g.drawImage(reference,0,0);g.restore()
}
function bunker(){
 // Contoured lip, shadowed bank, then the flat playable sand.
 for(let x=4;x<=61;x++){
  const L=abs((x-22)/18),R=abs((x-43)/18);
  const a=sqrt(Math.max(0,1-L*L)),b=sqrt(Math.max(0,1-R*R));
  const u=(x-4)/57;
  const mid=75.2+5.5*u,half=Math.max(a*7.6,b*4.8,Math.sin(PI*u)*6.1);
  const y=round(mid-half),end=round(mid+half);
  rect(x,y-1,1,end-y+3,'#487347');
  rect(x,y,1,end-y+1,'#835850');
  if(half>1)rect(x,y+1,1,end-y-1,'#bc8360');
  if(half>2)rect(x,y+2,1,end-y-2,'#edbb88');
  if(half>2.3)rect(x,y+3,1,end-y-3,'#ffe3b5');
 }
 for(let i=0;i<32;i++)rect(11+R()*34,75+R()*5,1+R(),1,i%2?'#ffefc5':'#f9d7a8');
}
function puttingGreen(){
 oval(141,83,37,6,'#6daf50');oval(141,82,37,6,'#aed55e');
 oval(143,82,31,5,'#b9de66');oval(134,82,22,4,'#bedf69');
 for(let j=0;j<48;j++)rect(115+R()*50,80+R()*5,R()*3,1,j%2?'#cce579':'#afd85e');
 oval(139,84,3,1,'#235b48');rect(138,84,4,1,'#123248')
}
function flag(){
 const wave=sin(t*(2.3+wind*.05)),x=139;
 g.save();g.translate(x,84);
 rect(-1,-16,2,17,'#122339');rect(0,-15,1,15,'#f6ddad');
 for(let i=0;i<=6;i++){
  const j=round(wave*i*(.08+wind*.006)),r=round((6-i)*.37);
  rect(i+1,-14-r+j,1,r*2+1,'#232439');
  if(r)rect(i+1,-13-r+j,1,r*2-1,i<=2?'#ff6b58':'#f43e41');
 }
 rect(1,-15,2,1,'#ffa776');
 g.restore()
}
// A visitor at the cup, separate from the herd and its hit targets.
const burrowFace=[
 '..kk.....kk..',
 '.kookkkkkoak.',
 '.khhaaaaahhk.',
 '.koaaaaaaaok.',
 'koakaaaaakaok',
 'koakyabaykaok',
 'kobbwkkkwbbok',
 '.kbbwwwvwbbk.',
 '..koobwbokk..',
 '...kbbbbbk...',
 '..khobbbhok..',
 '..kkoobbokk..',
 '...kkkkkkk...'
];
const burrowRun=[
 '.........kk....',
 '........kookkk.',
 '.......khaaaook',
 '...kkkkkaakaaok',
 '..kaaaaookabbbkk',
 '.kaaaaaaobbbbwkk',
 'koaaaaooobbbbbk',
 'khoooohhbbbkkk.',
 '.kkhbbbbkkk....',
 '...kkkkkk......'
];
function groundhog(){
 const age=pasture.marmot.elapsed;
 if(age==null)return;
 const coat={o:'#aa6135',a:'#d98a48',b:'#f6c68c',h:'#66352e',v:'#fff9d8',y:'#fff5d3'};
 const pixels=(rows,x,y)=>{
  for(const [j,row] of rows.entries())for(let i=0;i<row.length;i++){
   const c=row[i];if(c!=='.')rect(x+i,y+j,1,1,coat[c]||colors[c])
  }
 };
 g.save();
 if(age<.34){
  const rise=1-(1-Math.min(1,age/.16))**2;
  oval(140,85,7,1,'#222337');
  g.beginPath();g.rect(131,69,18,17);g.clip();
  pixels(burrowFace,134,85-round(rise*12))
 }else{
  const p=(age-.34)/.81;
  const x=round(141+66*p*(.7+.3*p)),y=round(85+5*Math.min(1,3*p));
  const stage=floor(p*16)%4,hop=[0,1,2,1][stage],stride=[0,2,0,-2][stage];
  oval(x,y,7,1,'#16234369');
  g.translate(x,y-hop);
  // A short dark tail, two alternating pairs of paws, and a cream muzzle.
  line(-6,-5,-10,-7+hop,colors.k,3);line(-6,-4,-9,-6+hop,coat.h,1);
  for(const [foot,dx] of [[-5,-stride],[2,stride]]){
   line(foot,-3,foot+dx,-1,colors.k,2);rect(foot+dx,-1,3,2,colors.k)
  }
  pixels(burrowRun,-7,-11);
  if(p<.85){rect(-12,hop,2,1,'#ffeaad');rect(-15,hop-2-stage,1,1,'#ffe7ab')}
 }
 g.restore()
}
function bake(){
 g=field.getContext('2d');g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,194,96);
 seed=7834;
 if(!reference.naturalWidth){
  ridge(32,'#1d7290',x=>-5*sin(x*.042),2);
  for(const [x,y,h] of [[5,40,20],[15,41,18],[73,41,14],[188,40,18]])pine(x,y,h)
 }
 ridge(40,'#397e51',x=>2*sin(x*.047),1.3);
 ridge(42,'#78b957',x=>1.8*sin(x*.044-2)+x*.012,1.6);
 ridge(45,'#b0d960',x=>1.9*sin(x*.047-2)+x*.023,1.8);
 ridge(48,'#92c653',x=>1.6*sin(x*.05-2)+x*.019,1.3);
 ridge(50,'#63ac5a',x=>-2*cos(x*.056)+x*.019,1.5);
 ridge(55,'#499e61',x=>3*sin(x*.046-1.6),1.3);
 ridge(59,'#68b65b',x=>2.5*sin(x*.058-1.6),1.7);
 ridge(62,'#8dc959',x=>3*sin(x*.043-1.3),1.9);
 ridge(66,'#589f5f',x=>3.1*sin(x*.044-1.4),1.6);
 ridge(70,'#409e62',x=>3*cos(x*.052),2);
 ridge(74,'#69b85b',x=>2*cos(x*.048)+1.7*sin(x*.097),1.7);
 ridge(79,'#91c659',x=>2*cos(x*.05),1.5);
 ridge(83,'#72b858',x=>3*cos(x*.05),1.3);
 ridge(86,'#429355',x=>2*sin(x*.051-1.8),1.8);
 ridge(89,'#166751',x=>1.3*sin(x*.05-1.8),2.8);
 for(let i=0;i<650;i++){
  const x=floor(R()*194),y=42+R()*48;
  rect(x,y,1+R()*4,1,i%4?'#0f70541c':'#eefc842e')
 }
 for(const [x,y] of [[6,67],[39,62],[55,71],[69,74],[84,65],[98,71],[118,57],[144,72],[164,65],[185,61],[62,85],[101,91]]){
  rect(x,y,5,1,'#297b52');rect(x+1,y-1,1,1,'#298357');rect(x+3,y-2,1,2,'#287e55')
 }
 bunker();puttingGreen();landscapeArt();g=ctx
}
bake();
reference.onload=()=>{bake();terrainKey='';weatherTerrain();paint()};
// Hand-pixelled sprites, split into moving head, body and hooves.
const colors={k:'#111b31',d:'#253049',m:'#374359',w:'#fff6da',b:'#eccdb6',p:'#ff9585',r:'#8b3d37',a:'#e79052',o:'#a45332',h:'#63372e',s:'#b4c1df',g:'#838eb2',y:'#ffd575',n:'#110f1b',e:'#101019'};
const art={
 cow:['..kkkkkkkkkkkk','.kwwwwwmmmwwdk','kwwwwwmmmmwwdk','kwmmwwmmwwwddk','kwmmmwwwwwwwdk','kwwwwwwwwwwwbk','kbbbbbbbbbbbbk','.kkkkkkkkkkkk.'],
 head:['..k....k..','kkkkkkkkkk','kmkwwwwkdk','.kkwwwwkk.','.kwkwwkwk.','.kwwwwwwk.','.kppppppk.','.kprpprpk.','..kkkkkk..'],
 horse:['..kkkkkkkkkkk','.kaaaaaaaaaaok','kaaoooooooaaok','kaoooooooooook','kooooooooooook','koohhhooooohhk','khhhbbbbbbhhhk','.kkkkkkkkkkkk'],
 bridle:['.k..k....','kkkkkk...','kddkaaak.','kdkoaaak.','kdkoakawk','kdkooaawwkk','kkkooaawwwk','.kooaakkppk','.kooookkkk.','.koook....','.kook.....'],
 sheep:['....kkk.kkk....','..kkwwwkwwwkk..','.kwwwwwwwwwwwk.','.kwwwwwwwwwwwk.','kwwwwwwwwwwwwbk','kwwwwwwwbwwwbbk','kwwbwwwbbbbbbbk','.kbbbbbbbbbbbk.','..kkbbbbbbbkk..','....kkkkkkk....'],
 lamb:['.kkkk..','kmmddkk','kdmdydk','kdddddk','.kkkkk.'],
};
function sprite(key,x,y,swap={}){
 const rows=art[key];
 for(let j=0;j<rows.length;j++){
  for(let i=0;i<rows[j].length;i++){
   const c=rows[j][i];if(c!=='.')rect(x+i,y+j,1,1,swap[c]||colors[c]);
  }
 }
}
const pasture=makePasture();
// Eight keyed contact poses. Offsets are horizontal motion and toe lift.
// Even at full gallop the same two-pixel feet stay tucked under the body.
const gaitFrames=[[0,0],[-1,0],[-1,0],[-1,1],[0,1],[1,1],[1,0],[1,0]];
function hoofPose(index,walking,running){
 const stride=walking?index&7:0;
 const hop=running&&(stride===2||stride===6)?1:0;
 const feet=[[-6,0],[-3,4],[2,0],[5,4]].map(([anchor,offset],i)=>{
   const [dx,lift]=gaitFrames[walking?(stride+offset)%8:0];
   return {x:anchor+dx,y:1-lift,far:i===1||i===2}
 });
 return {feet,hop,stride}
}
// The sheep's wool ends one pixel lower than the hip joints. Use thin,
// paired legs in their own grid so a stride cannot fuse the two hooves.
function sheepFeet(pose){
 const roots=[-5.5,-3,1.5,3.5];
 for(const [i,foot] of pose.feet.entries()){
  const dir=i<2?-1:1;
  const offset=foot.x-[-6,-3,2,5][i];
  const x=roots[i]+(offset*dir>0?dir*.5:0);
  const width=foot.far?1:1.5;
  const length=foot.y+1;
  g.fillStyle=foot.far?colors.m:colors.k;
  g.fillRect(x,0,width,1+length);
  g.fillStyle=colors.k;
  g.fillRect(x,length+.5,width,.5);
 }
}
function littleFeet(pose,kind){
 if(kind==='sheep'){sheepFeet(pose);return}
 for(const foot of [pose.feet[1],pose.feet[2],pose.feet[0],pose.feet[3]]){
  const x=Math.min(4,Math.max(-6,foot.x));
  rect(x,0,2,foot.y+2,foot.far?colors.d:colors.k);
  if(!foot.far){
    const sock=kind==='horse'?colors.a:colors.b;
    if(foot.y)rect(x,foot.y,1,1,sock)
  }
 }
}
// The dog shares the pasture's pixel grid. Its head overlaps the shoulder,
// with no separate neck that can stretch when the stride changes.
pasture.setSitter(true);
let feeding=false;
const pup={
  // Dark folded ears and a cream muzzle. Faces the viewer when seated.
  coat:{g:'#c38147',r:'#ed1a2d',a:'#f7c26b',o:'#e5a351',h:'#724830',b:'#f6d69a'},
  // 13 cells high at two screen points each, matching the 80% silhouette.
  face:[
   '.kk....kk',
   'khhkkkkhhk',
   'khkaaaakhk',
   '.kaeaaeak',
   '.kawwwwak',
   '..kwnnwk',
   '..kwwwwk',
   '..krrrrk'
  ],
  sit:[
   '..koaaook',
   '..kabbbaok',
   '..kabkabok',
   '..kwwkwwok',
   '..kkkkkkk'
  ],
  profile:[
   '.kk...kk',
   'khkkkkhhk',
   'kkaaaakhk',
   'kaeaaeahk',
   'kawwwaak',
   'kwnnwwak',
   '.kwwwrrk',
   '..krraa'
  ],
  back:[
   '...kkkkkkkk',
   '..koaaaaaook',
   '..kwbaaaaaok',
   '..kbbaaooook'
  ],
  steps:[
   ['..kwbkkkoook','..kwwk.kgaak','..kkkk.kkkkk'],
   ['..kwwkkkoak','.kwwkk.kaak','.kkkk..kkkk'],
   ['..kwwkkkoak','.kwwk..kaak','.kkkk..kkkk'],
   ['..kwbkkkoak','..kwwk.kgak','..kkkk.kkkk'],
   ['..kbbkkkoook','..kbwk..kaak','..kkkk..kkkk'],
   ['..kbwwkkoook','..kgwwk..kaak','..kkkkk..kkkk'],
   ['..kbwwkkkoak','...kwwk..kaak','...kkkk..kkkk'],
   ['..kwbbkkoook','..kgwk..kaak','..kkkk..kkkk']
  ],
  rest:[
   '...kkkkkkkk',
   '..koaaaaaaok',
   '..kaaaaaoooak',
   '.kabbbooook',
   'kwwkkkwwkk',
   '.kk...kk'
  ],
  tail:['.k','khk','khk','kk'],
  tip:[10,4]
};
// The bowl and the dog's paws share the same integer grid.
function bowl(full){
 oval(9,0,5,1,'#215e49aa');
 rect(5,-3,9,3,ink);rect(6,0,7,1,ink);
 rect(6,-2,7,2,'#b63c36');rect(6,-2,3,1,'#ff8773');
 rect(5,-4,9,2,ink);rect(6,-3,7,1,milk);
 if(full){
  rect(7,-5,5,1,'#613620');rect(6,-4,7,1,'#bf662b');
  rect(8,-5,1,1,'#ffc062');rect(10,-4,2,1,'#ffd182');
  if(moving&&sin(t*6)>.6)rect(12,-6,1,1,'#ffd182')
 }
}
function puppy(a,phase,asleep,blink,pose,eating){
 const walk=a.speed>0,run=a.speed>14,dog=pup,coat=dog.coat;
 const wag=asleep?0:round(sin(phase*(run?8:4.7)));
 g.save();g.scale(-1,1);
 g.translate(!walk&&!asleep&&!eating?-6:-7,asleep?-9:-11);
 const paint=(rows,x,y)=>{
  for(let j=0;j<rows.length;j++){
   for(let i=0;i<rows[j].length;i++){
    const key=rows[j][i];
    if(key==='.')continue;
    if(key==='e'&&blink){
     rect(x+i,y+j,2,1,colors.k)
    }else rect(x+i,y+j,1,1,coat[key]||colors[key])
   }
  }
 };
 if(asleep){
  paint(dog.tail,10,4);
  paint(dog.rest,0,4);
  paint(dog.face,0,0)
 }else if(eating||walk){
  paint(dog.tail,dog.tip[0],dog.tip[1]+wag);
  paint(dog.back,0,6);
  paint(dog.steps[eating?0:pose.stride],0,10);
  // Keep the feet planted and dip the muzzle into the bowl.
  if(eating){
   const dip=moving?round((1+sin(phase*4.2))*1.5):2;
   paint(dog.profile,-1-round(dip/2),1+dip);
  }else paint(dog.profile,0,0)
 }else{
  paint(dog.tail,9,6+wag);rect(9,10,1,1,colors.k);
  paint(dog.sit,0,8);paint(dog.face,0,0);
  if(wx.heat>.36){rect(4,6,2,1,'#ff8183');if(wag>0)rect(4,7,2,1,'#fa7974')}
 }
 g.restore()
}
// Draw on the pasture grid. The eaves shelter both rows from precipitation.
function barn(){
 const dark='#211b32',beam='#683441',grain='#ad5841',edge='#e9985b';
 const snowy=wx.snow>.08,lit=night||rain||snowy;
 const straw=snowy?'#fff6d5':'#ffcd67';
 const light=(x,y,r)=>{
  const glow=g.createRadialGradient(x,y,1,x,y,r);
  glow.addColorStop(0,'#ffca596e');glow.addColorStop(1,'#ff812100');
  rect(x-r,y-r,2*r,2*r,glow)
 };
 // A low timber fence behind the paddock.
 const rail=night?'#73444a':'#b87347',cap=snowy?'#ecf6ff':night?'#ae7051':'#ffcb7d';
 for(const y of [53,58]){
  rect(10,y,81,4,dark);rect(11,y+1,80,2,rail);rect(11,y+1,80,1,cap)
 }
 for(let x=10;x<=88;x+=15){
  tile(x,50,5,14,dark,1);rect(x+1,51,3,11,rail);rect(x+1,51,3,2,cap);rect(x+1,53,1,8,cap);
  rect(x+2,55,1,1,dark);rect(x+2,60,1,1,dark)
 }
 oval(136,87,56,6,'#151c368a');
 // Raise the roof slightly for standing animals, keeping the same footprint.
 const lift=mode==='idle'?6:0;
 g.save();g.translate(0,-lift);
 // Open front, shaded plank wall and straw bedding.
 rect(89,48,99,41+lift,dark);rect(92,52,93,32+lift,'#482436');
 for(let i=0;i<15;i++){
  const x=94+i*6;
  rect(x,52,5,15,i%2?'#793a36':'#894337');
  rect(x,53,1,13,'#ad5640');
  rect(x+3,56+i%5,1,4,'#68313a')
 }
 rect(92,52,93,3,'#371c32a6');
 rect(92,65,93,21+lift,'#a65a37');rect(92,73,93,12+lift,'#bb7039');
 rect(92,85+lift,93,2,'#6e3534');
 seed=123;
 for(let i=0;i<175;i++){
  const x=93+floor(R()*89),y=65+floor(R()*(21+lift));
  rect(x,y,1+floor(R()*3),1,i%3?'#ed9d44':straw)
 }
 // Braced corner posts and hanging lanterns.
 for(const [x,dir] of [[89,1],[188,-1]]){
  g.save();g.translate(x,0);g.scale(dir,1);
  line(3,61,14,50,dark,4);line(3,60,13,50,grain,2);
  rect(0,50,6,38+lift,dark);rect(1,50,4,36+lift,beam);rect(2,52,3,31+lift,grain);rect(4,52,1,31+lift,edge);
  rect(0,82+lift,6,3,dark);rect(2,83+lift,2,1,'#83819c');
  g.restore()
 }
 for(const x of [115,161]){
  rect(x,51,1,4,dark);tile(x-3,54,7,7,dark,1);
  rect(x-2,55,5,4,'#ff9938');rect(x-1,55,3,4,'#fff4a8');
  if(lit)light(x,57,12+round(sin(t*2+x)))
 }
 // Stepped terracotta roof, with alternating tile seams.
 for(let row=0;row<22;row++){
  const left=98-floor(row*.66),w=277-left*2;
  rect(left,28+row,w,1,dark);
  if(row<2||row===21)continue;
  const y=28+row;
  rect(left+2,y,w-4,1,[beam,'#b84237','#f07447','#db5038','#c43e34'][row%5]);
  if(row%5>1)for(let x=left+6+floor(row/5)%2*5;x<277-left-2;x+=11)rect(x,y,1,1,'#a03738');
  rect(left+2,y,2,1,'#ff9960');
  if(snowy&&row<5)rect(left+1,y,w-2,1,row===4?'#b3cee5':'#fff9ed')
 }
 rect(84,49,109,3,dark);rect(86,49,105,1,'#ffad71');
 rect(90,52,97,1,grain);
 // A little hayloft with a warm, round, four-pane window.
 for(let i=0;i<21;i++){
  rect(138-i,24+i,1+2*i,1,beam);
  if(i>3)rect(141-i,24+i,2*i-5,1,grain)
 }
 rect(119,44,39,5,beam);rect(120,44,37,3,grain);
 for(const side of [-1,1]){
  line(137,22,137+side*22,44,dark,4);
  line(138,23,138+side*22,45,snowy?'#fff6ed':'#ffc079',2)
 }
 oval(138,38,7,7,dark);oval(138,38,6,6,'#ffb557');oval(138,38,5,5,'#fff1a2');
 rect(137,32,2,13,beam);rect(132,37,13,2,beam);
 if(lit)light(138,38,13);
 g.restore();
 // Tied hay bales beside the door.
 for(const [x,y] of [[74,69],[65,78],[79,78]]){
  tile(x,y,15,11,dark,2);tile(x+1,y+1,13,9,'#c27b39',1);
  rect(x+1,y+2,13,4,'#f7b948');rect(x+2,y+1,11,2,straw);
  for(const dx of [4,10]){rect(x+dx,y+1,1,9,beam);rect(x+dx+1,y+2,1,6,'#95552d')}
  rect(x+6,y+7,3,1,'#f8ad3e')
 }
}
function animal(a){
 const {kind,x,y,facing,id}=a;
 const eat=mode==='lunch',atBowl=eat&&kind==='dog'&&a.action==='wait';
 const asleep=(mode==='rest'&&a.awake<=0&&a.action==='wait')||(atBowl&&!feeding);
 const phase=t*(kind==='dog'?1.18:.91)+id*.91;
 const sheep=kind==='sheep',horse=kind==='horse',dog=kind==='dog';
 const walk=a.speed>0;
 const pose=hoofPose(floor(a.stride*4/PI),walk,a.speed>14);
 const graze=!dog&&!asleep&&!walk&&(eat||(!horse&&sin(phase*.77)>.92));
 const breath=asleep&&mode==='rest'&&moving&&sin(phase*1.65)>.66?-1:0;
 const head=graze?(horse?5:sheep?2:4)+round(sin(phase*4)):breath;
 const blink=asleep||moving&&phase%6>5.85;
 const swap=id===1?{m:'#aa5538',d:'#934533'}:id===4?{w:'#e1e3f6',b:'#9aa9ce'}:{};
 const nativePup=dog;
 if(nativePup){
  composite();g=display;g.save();
  g.translate(round(x*view.width/194),round(y*view.height/96));
  g.scale(facing*2,2)
 }else{
  g.save();g.translate(round(x),round(y));g.scale(facing,1)
 }
 const sheltered=pasture.indoors;
 const inSand=((x-32)/28)**2+((y-78)/7)**2<1;
 oval(0,0,nativePup?7:sheep||dog?8:10,1,sheltered?'#6a352dbb':wx.snow?'#688cb3b8':inSand?'#dba36f':'#215e49a8');
 rect(-6,1,12,1,sheltered?'#89412d':wx.snow?'#779ec0':inSand?'#b9855a':'#226950');
 // A hop translates the entire sprite. The silhouette cannot stretch.
 g.translate(0,asleep?0:-2-pose.hop);
 if(!asleep&&!dog)littleFeet(pose,kind);
 const wag=asleep?0:round(sin(phase*3));
 if(!sheep&&!dog){
  line(-6,-6,-9,-3+wag,colors.k,horse?3:1);rect(-10,-3+wag,horse?3:2,horse?4:2,colors.k);
  if(horse)rect(-9,-3+wag,1,3,'#63322c')
 }
 if(sheep){
  sprite('sheep',-8,-9,swap);sprite('lamb',3,-7+head,blink?{y:colors.k}:{});
  if(asleep)rect(6,-5+head,2,1,'#b5a398');
 }else if(dog){
  puppy(a,phase,asleep,blink,pose,atBowl&&feeding);
  if(atBowl){
   g.translate(0,asleep?0:2);bowl(feeding)
  }
 }else if(horse){
  sprite('horse',-7,-7);
  sprite('bridle',2,-12+head+(asleep?2:0));
  if(asleep)rect(6,-6+head,2,1,mane);
  else if(blink)rect(7,-8+head,1,1,colors.o)
 }else{
  sprite('cow',-7,-7,swap);
  sprite('head',1,-11+head+(asleep?2:0),swap);
  if(asleep){
   rect(3,-5+head,2,1,mane);rect(7,-5+head,2,1,mane)
  }else if(blink)rect(4,-7+head,4,1,colors.w);
 }
 g.restore();
 if(nativePup)g=ctx;
 if(!sheltered&&wx.cold>.68&&!dog&&!asleep&&!walk&&!graze){
  const puff=(t*.42+id*.31)%1;
  if(puff<.52){
   g.globalAlpha=sin(puff*PI/.52)*.76;
   const px=x+facing*(12+puff*8)+puff*wind*.16,py=y-(horse?10:sheep?5:6)-puff*7;
   oval(px,py,1+round(3*puff),1,'#eefbff');
   rect(px+facing,py-2,2,1,'#ffffff');
   g.globalAlpha=1
  }
 }
 if(asleep&&(id===0||id===2||id===8)){
  const u=x+(sheltered?(dog?6:-3):7),v=y-(sheltered?(dog?12:14):16)+round(sin(phase));rect(u,v,4,1,milk);line(u+3,v,u,v+3,milk);rect(u,v+3,4,1,milk);
 }else if(a.alert>0){
  const top=y-(sheep?17:21);rect(x-1,top,3,5,colors.k);rect(x,top,1,4,'#ffe66e');rect(x,top+6,1,1,'#fff9b8')
 }
}
let wx=pastureWeather(null);
let skyColors=['#adc4e6','#dad9e5','#fff4cf'];
let darkness=0, sunsetGlow=0, cover=0, rain=0, fog=false, wind=0, drift=0;
const clamp01=x=>Math.max(0,Math.min(1,x));

function mix(from,to,k){
 return '#'+[1,3,5].map(i=>{
   const a=parseInt(from.slice(i,i+2),16),b=parseInt(to.slice(i,i+2),16);
   return round(a+(b-a)*clamp01(k)).toString(16).padStart(2,'0')
 }).join('')
}
function atmosphere(seconds,report,enabled,city,offset){
 const localMinute=value=>floor((value+offset)%86400/60);
 minutes=localMinute(seconds);
 const current=enabled?report?.current:null;
 const daily=enabled?report?.daily:null;
 const validDay=daily&&floor((daily.sunrise[0]+offset)/86400)===floor((seconds+offset)/86400);
 const rise=validDay?localMinute(daily.sunrise[0]):390;
 const set=validDay?localMinute(daily.sunset[0]):1110;
 const distance=Math.min(minutes-rise,set-minutes);
 const morning=minutes<(rise+set)/2;
 darkness=clamp01((16-distance)/65);
 night=darkness>.55;
 wx=pastureWeather(current);
 ({rain,fog,cover,wind}=wx);
 weatherTerrain();
 sunsetGlow=clamp01(1-Math.abs(distance-6)/86)*(1-cover*.6);
 const mood=darkness>.74?'夜间':distance<60?(morning?'晨光':'晚霞'):'白天';
 const weather=wx.label;
 const label=document.getElementById('weatherLabel');
 label.textContent=city+' · '+(current?weather+' '+round(current.temperature_2m)+'°':mood);
 const clock=String(floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
 label.title=city+'时间 '+clock+' · '+mood+(current?' · Open-Meteo':' · 仅按时间变化');
 const tint=c=>mix(mix(c,'#c3e7ff',wx.cold*.32),'#ffdf88',wx.heat*.13);
 const color=(day,grey,dusk,nightColor)=>mix(mix(tint(mix(day,wx.storm?mix(grey,'#443968',.66):grey,cover**2)),dusk,sunsetGlow),nightColor,darkness);
 skyColors=[color('#adc4e6','#607790','#c07986','#273464'),color('#dad9e5','#90a5ba','#ffae8a','#405281'),color('#fff4cf','#c8d3dd','#ffe1aa','#56709c')];
 g=sky.getContext('2d');
 gradient(0,46,color('#0870b5','#537389',morning?'#6fa0d4':'#8057a0','#091437'),color('#48dbeb','#acc6c9',morning?'#ffdfaa':'#ff944d','#284676'));
 for(const [x,w,k] of [[67,9,.06],[90,14,.15],[112,6,.06]]){
  const a=k*(1-darkness)*(1-cover**2)*(1+wx.heat*.85);
  for(let i=0;i<=39;i++)rect(x-i*.79,i,w+i*.16,1,(wx.heat>.28?'rgba(255,241,140,':'rgba(200,245,255,')+a+')');
 }
 if(wx.sunny&&distance>48){
  const u=round(54+75*(minutes-rise)/(set-rise)),v=round(11+14*(1-clamp01(distance/265))**2);
  const r=5+round(wx.heat*2);
  g.globalAlpha=clamp01((distance-48)/50);
  oval(u,v,r+6,r+6,'#fff79030');oval(u,v,r+3,r+3,'#ffe78355');
  oval(u,v,r,r,'#ffcb58');oval(u,v-1,r-1,r-1,'#fff9ba');
  g.globalAlpha=1
 }else if(sunsetGlow>.12&&cover<.9){
  const u=morning?54:129,v=round(32-distance*.25);
  g.globalAlpha=sunsetGlow;oval(u,v,9,9,'#ffbd6380');oval(u,v,6,6,'#fff1ad');g.globalAlpha=1
 }
 g=ctx
}
// Cache the weathered landscape separately. The animals and their outlines
// always stay on the original integer grid.
const terrain=layer();
terrain.width=388;terrain.height=192;
let terrainKey='';
function weatherTerrain(){
 const {heat,cold,frost,snow,rain}=wx;
 const key=[heat,cold,frost,snow,rain].join(':');
 if(terrainKey===key)return;
 terrainKey=key;
 const saved=g;
 g=terrain.getContext('2d');
 g.setTransform(2,0,0,2,0,0);
 g.clearRect(0,0,194,96);
 g.drawImage(field,0,0,194,96);
 g.save();
 g.globalCompositeOperation='source-atop';
 if(cold)rect(0,0,194,96,'rgba(104,190,228,'+cold*.39+')');
 if(heat)rect(0,0,194,96,'rgba(255,180,48,'+heat*.32+')');
 if(rain)rect(0,0,194,96,'rgba(15,83,105,'+(.1+rain*.16)+')');
 if(frost||snow){
  seed=721;
  const depth=snow?.72+snow*.26:frost*.54;
  g.globalAlpha=depth;
  rect(0,0,194,40,'#a2c7e261');rect(0,40,194,56,'#a2c7e252');
  // Snow follows the field contours. Keep the cart, bunker and putting green visible.
  for(let x=0;x<194;x++){
   const start=round(41+2*sin(x*.047)+(x>148&&x<181?10:0)+R());
   const end=round(89+2*sin(x*.05)+R()*2);
   rect(x,start,1,end-start,'#cfe3edaf');
   for(let y=start;y<end;y++){
    const hollow=((x-32)/29)**2+((y-78)/8)**2<1;
    const green=((x-141)/37)**2+((y-82)/6)**2<1;
    const band=sin(y*.67+sin(x*.072)*1.6)+R()*.4;
    if(!hollow&&!green&&band>.32)rect(x,y,1,1,band>.8?'#f6fcff':'#dceff9');
    else if(y%2===0)rect(x,y,1,2,hollow?'#d4ddee':green?'#cce8ee':'#bbd7ef');
   }
  }
  for(let i=0;i<150;i++)rect(R()*194,44+R()*46,1+R()*4,1,i%3?'#ffffff':'#a1c6de');
  for(const [x,y,w] of [[6,19,1],[6,23,3],[6,29,5],[15,22,2],[15,28,4],[27,27,2],[189,24,2],[189,30,4],[74,28,2],[111,31,2],[164,30,10],[166,29,6]]){
   rect(x-w,y,2*w,1,'#fbffff');rect(x-w-1,y+1,w,1,'#cde5f6')
  }
  for(let i=0;i<38;i++){
   const x=R()*194,y=90+R()*5;
   rect(x,y,2+R()*5,1,'#cbe6ef');rect(x+1,y-1,2,1,'#f5ffff')
  }
 }
 g.restore();
 g=saved
}
function groundEffects(){
 const {heat,cold,rain,snow,frost}=wx;
 if(rain){
  for(const [x,y,w] of [[22,61,11],[61,79,8],[100,54,8],[122,73,11],[171,63,10],[45,87,7]]){
   oval(x,y,w,2,'#225963');oval(x,y,w-1,1,'#75b2c7');
   rect(x-w+3,y-1,w,1,'#acd5d8');rect(x+2,y+1,w-5,1,'#95cbd6');
   const u=(t*1.5+x*.17)%1,r=round(u*4);
   g.globalAlpha=1-u;
   rect(x-r,y,2,1,'#edffff');rect(x+r,y,2,1,'#edffff');
   g.globalAlpha=1
  }
 }else if(snow||frost){
  for(let i=0;i<16;i++){
   const x=(i*53+17)%194,y=52+i*19%38;
   if(sin(t*2+i*3.7)>.85){rect(x-1,y,3,1,'#ffffff');rect(x,y-1,1,3,'#ffffff')}
  }
 }else if(heat>.3&&!night&&cover<.6){
  // Sun-bleached blades waving along the near edge.
  for(const x of [4,10,54,66,119,155,181,188]){
   const sway=round(sin(t*2+x)+wind*.04),y=90+round(sin(x)*2);
   line(x,y,x+sway-2,y-4,'#c89b3d');
   line(x+1,y,x+sway+1,y-5,'#ffd966');
   rect(x+sway,y-6,2,2,'#fff199')
  }
 }else if(cold>.18&&!night){
  for(const x of [9,45,60,98,161,182]){
   rect(x,89,4,1,'#b8d8c5');rect(x+2,88,2,1,'#e0f3e7')
  }
 }
}
function airEffects(){
 const {fog,storm,snow,heat}=wx;
 if(fog){
  for(let i=0;i<9;i++){
   const x=((i*51+drift*(1+i%3))%285)-75;
   const y=26+i*4;
   rect(x,y,60,2,'#e6f6ff38');rect(x+13,y-1,27,1,'#e6f6ff38')
  }
 }
 if(storm&&moving&&t%12<1.1){
  const x=72+round(48*sin(floor(t/12)*5));
  g.globalAlpha=sin(PI*(t%12)/1.1)*.85;
  line(x,10,x-6,20,'#eee8fe');line(x-6,20,x,18,'#eee8fe');line(x,18,x-7,30,'#eee8fe');
  g.globalAlpha=1
 }
 if(wind>=14&&!snow&&!rain){
  for(let i=0;i<9;i++){
   const x=(i*57+t*(9+wind*.57+i%3))%218-12;
   const y=36+i*17%53+sin(i+t*2)*3;
   rect(x,y,2,1,i%2?'#f2cf68':'#94cb58');
   rect(x+2,y+sin(i+t*3),1,1,'#e5ed96');
   if(i%3===0)rect(x-7,y,5,1,'#e8ffef80')
  }
 }
 if(heat>.28&&wx.sunny&&!night){
  for(const x of [29,66,99,136,182]){
   const p=(t*.46+x*.15)%1;
   g.globalAlpha=sin(p*PI)*heat*.65;
   for(let j=0;j<7;j++)rect(x+sin(t*3+j*.85)*1.2,48-10*p+j,1,1,'#fff7c4')
  }
  g.globalAlpha=1
 }
}
function precipitation(){
 if(wx.snow){
  seed=817;
  for(let i=0;i<30+wx.snow*90;i++){
   const y=(R()*103+t*(5+R()*10))%103;
   const x=(R()*205+sin(t*1.4+i)*2+y*wind*.012)%205-5;
   rect(x,y,i%6?1:2,i%6?1:2,i%3?'#ffffffeb':'#dceeffb5')
  }
 }else if(rain){
  seed=912;
  for(let i=0;i<rain*96+10;i++){
   const y=(R()*100+t*(42+R()*42))%102;
   const x=(R()*208+y*(.04+wind*.012))%208-6;
   line(x,y,x+round(wind*.06),y+1+round(rain*2),'#d2f3ff99')
  }
  for(let i=0;i<rain*28;i++){
   const x=R()*194,y=54+R()*36;
   if((t*3+i*.23)%1<.27)rect(x,y,3,1,'#d6fbffa6');
  }
 }
}
// Keep the paths continuous across a clock-in. Barn walls occlude the far group.
function insects(){
 if(wx.snow)return;
 const dusk=Math.max(darkness,night?.8:0);
 const outside=pasture.indoors;
 const anchors=[[16,47],[36,55],[61,46],[72,61],[49,68],[15,68],[27,80],[57,80],[33,63],[69,37],[94,61],[118,52],[140,77],[165,51],[178,69]];
 g.save();
 if(dusk>.12){
  const intensity=Math.min(1,dusk*1.6)*(rain?.6:1);
  for(let i=0;i<(outside?10:anchors.length);i++){
   const [cx,cy]=anchors[i],phase=i*2.39,u=t*(.65+.14*(i%4));
   const x=round(cx+11*sin(u+phase)+3*sin(2.3*u-phase));
   const y=round(cy+6*cos(1.27*u+phase)+2*sin(3.1*u+phase));
   const pulse=.5+.5*sin(t*(1.65+.23*(i%5))+phase);
   const glow=.18+.82*pulse*pulse;
   g.globalAlpha=glow*intensity;
   oval(x,y,4,3,'#cfff6515');oval(x,y,2,2,'#f0ff652d');
   rect(x-1,y,3,1,'#efff7288');rect(x,y-1,1,3,'#e3ff7788');
   g.globalAlpha=(.48+.52*pulse)*intensity;
   rect(x,y,1,1,i%3?'#fffda5':'#d8ff9c');
   if(i%3===0&&sin(t*16+phase)>.15){
    rect(x-1,y-1,1,1,'#fffbd89c');rect(x+1,y-1,1,1,'#fffbd89c')
   }
  }
 }
 // Two small fluttering insects keep the empty side of the field alive by day.
 if(outside&&!rain){
  for(const i of [0,1]){
   const u=t*(.74+i*.18)+i*3.2;
   const x=round(24+i*33+15*sin(u)+4*sin(2.7*u)),y=round(50+i*15+8*sin(u*1.48)+2*cos(u*4));
   const wing=sin(u*15)>.1?2:1;
   const color=night?'#ffefb5':i?'#ffac4e':'#fff5c4';
   g.globalAlpha=night?.68:1;
   rect(x,y,1,2,'#443144');
   rect(x-wing,y+1-wing,wing,wing,color);rect(x+1,y+1-wing,wing,wing,color)
  }
 }
 g.restore()
}
function paint(){
 g.drawImage(sky,0,0);
 if(night){
  g.globalAlpha=darkness*(1-cover**2);seed=183;
  for(let i=0;i<44;i++)rect(R()*194,R()*31,1,1,sin(i+t)>0?'#fffacd':'#9ec7dc');
  oval(94,12,6,6,'#fff6c3');oval(97,10,5,5,'#152852');g.globalAlpha=1
 }
 // Separate speeds and wrapping points keep the cloud banks continuous.
 function bank(x,y,scale,speed,flip){
  const pos=((x+drift*speed+72)%344)-72;
  g.save();g.translate(round(pos),y);g.scale(scale,scale);cloud(0,0,flip);g.restore()
 }
 bank(130,21,.42,.47,false);
 bank(11,15,1,.88,false);
 bank(199,17,1,1.13,true);
 bank(-43,22,.62,.75,true);
 if(wx.storm){
  for(let i=0;i<6;i++)bank(i*59-44,8+i%2*3,1.22,1.16,false);
 }
 if(cover>.38){
  g.globalAlpha=clamp01((cover-.38)*2);
  for(let i=0;i<5;i++)bank(i*73-42,11+i%2*12,.79,1.4,false);
  g.globalAlpha=1
 }
 g.drawImage(terrain,0,0,194,96);
 groundEffects();
 if(sunsetGlow)rect(0,29,194,67,'rgba(247,113,53,'+(.23*sunsetGlow)+')');
 if(cover>.25)rect(0,0,194,96,'rgba(32,56,88,'+(.34*cover**2)+')');
 if(fog){
  const haze=g.createLinearGradient(0,15,0,85);
  haze.addColorStop(0,'#e2f1f000');haze.addColorStop(.45,'#e0edeeaa');haze.addColorStop(1,'#d9eeec00');
  rect(0,15,194,70,haze);
 }
 if(darkness>0){
  const shade=g.createLinearGradient(0,14,0,39);
  shade.addColorStop(0,'rgba(8,18,82,0)');shade.addColorStop(1,'rgba(8,18,82,'+(.68*darkness)+')');
  rect(0,14,194,82,shade);
 }
 airEffects();
 if(night||rain||wx.snow){rect(153,45,2,1,'#fff7bb');rect(159,46,2,1,'#ffdf85')}
 for(const p of pasture.dust)rect(p.x,p.y,p.life>.18?2:1,1,rain?'#a6dcec':wx.snow?'#ffffff':'#ffe1a2');
 const sorted=pasture.ordered();
 if(pasture.indoors){
  precipitation();
  barn();
  for(const a of sorted)animal(a);
 }else{
  for(const a of sorted)if(a.y<84)animal(a);
  flag();
  for(const a of sorted)if(a.y>=84)animal(a);
  groundhog();
 }
 insects();
 if(!pasture.indoors)precipitation();
 composite()
}
new ResizeObserver(()=>{fitView();paint()}).observe(view);
function loop(now){
 if(!moving)return;
 frame=requestAnimationFrame(loop);
 if(now-last<48)return;
 let dt=last?Math.min((now-last)/1000,.15):0;
 last=now;t+=dt;drift+=dt*(.65+wind*.072);
 while(dt>0){const h=Math.min(.025,dt);pasture.step(h);dt-=h}
 paint()
}
view.onclick=e=>{
 if(!moving)return;
 const r=view.getBoundingClientRect();
 pasture.click((e.clientX-r.left)*194/r.width,(e.clientY-r.top)*96/r.height);
 paint()
};

return {
 show(next,animate,seconds,report,enabled,city,offset,food){
  view.title=next==='rest'?'动物们在棚里睡觉，点一下会醒来':next==='idle'?'动物们正在棚里散步，上班打卡后去草地':'点动物互动，点旗杆叫出土拨鼠';
  mode=next;feeding=food;pasture.setMode(mode);
  atmosphere(seconds,report,enabled,city,offset);
  view.setAttribute('aria-label','高尔夫牧场 · '+document.getElementById('weatherLabel').textContent+' · '+({idle:'动物们在牲口棚里散步',work:'散步中',lunch:feeding?'小黑耳正在吃饭':'小黑耳在食盆旁午睡',home:'可以收工',rest:'动物们在牲口棚里睡觉'}[mode]));
  if(moving!==animate){moving=animate;cancelAnimationFrame(frame);last=0;if(moving)frame=requestAnimationFrame(loop)}
  paint()
 }
};
})();
