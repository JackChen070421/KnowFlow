import {sphereTexture} from './star-planets.mjs';
import {projection,rotateCamera,restTilt} from './star-geometry.mjs';

const colors=['#63cfff','#b191fc','#ffb481','#5ae1c9'];
const home=()=>({x:0,y:0,tilt:restTilt,az:0,k:1});
const hash=s=>Array.from(s).reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,13);
export const className=id=>/^FC\d+$/.test(id)?`七年级（${Number(id.slice(2))}）班`:id;

export function layout(students,width,height){
 const groups=[...new Set(students.map(s=>s.classroom))].sort();
 const vertical=height>width, result=[];
 const cols=vertical?1:Math.ceil(Math.sqrt(groups.length)),rows=Math.ceil(groups.length/cols);
 const size=Math.min(width/cols,height/rows);
 groups.forEach((cid,i)=>{
  const x=width*((i%cols+.5)/cols-.5),y=height*((Math.floor(i/cols)+.5)/rows-.5);
  result.push({cid,x,y,kind:'class',name:className(cid),color:colors[i%4]});
  const group=students.filter(s=>s.classroom===cid);
  let base=0;
  const rings=Math.ceil((Math.sqrt(1+group.length)-1)/2);
  for(let ring=1;ring<=rings;ring++){
   const count=Math.min(8*ring,group.length-base);
   for(let j=0;j<count;j++){
    const s=group[base+j],a=2*Math.PI*(j+.3*ring)/count+.17*i;
    const radius=(.16+.28*ring/rings)*size;
    result.push({...s,cid,x:x+radius*Math.cos(a),y:y+radius*Math.sin(a),kind:'student',color:colors[i%4]});
   }
   base+=count;
  }
 });
 return result;
}

export function createNetwork(el,choose){
 const host=el('stars'),space=el('space'),lines=el('edges');
 const textures=colors.map((_,i)=>sphereTexture(i));
 let students=[],nodes=[],view=home(),selected='',matches=null,drag=null,frame;
 let width,height,scale,focusClass='',origin=null;
 const small=()=>width<610;
 function canvas(c){
  const d=Math.min(2,window.devicePixelRatio||1);
  c.width=width*d;c.height=height*d;
  const ctx=c.getContext('2d');ctx.scale(d,d);return ctx
 }
 function sky(){
  const ctx=canvas(space);
  let seed=292;
  const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<width*height/420;i++){
   ctx.fillStyle=`rgba(${150+rnd()*80},210,255,${.14+rnd()*.7})`;
   ctx.beginPath();ctx.arc(width*rnd(),height*rnd(),.12+rnd()**4*1.05,0,Math.PI*2);ctx.fill()
  }
 }
 function resize(){
  if(!host.clientWidth||!host.clientHeight)return;
  width=host.clientWidth;height=host.clientHeight;scale=Math.min(width,height);
  sky();canvas(lines);
  const next=layout(students,width-24,Math.max(100,height-118));
  const children=[];
  nodes=next.map(n=>{
   const main=!n.id,seed=hash(n.id||n.cid);
   const btn=document.createElement('button');btn.className=main?'orb sun':'orb';
   btn.setAttribute('aria-label',main?n.name:n.id+' · '+n.name);
   btn.style.setProperty('--tint',n.color);
   const planet=document.createElement('canvas');planet.width=planet.height=100;
   planet.getContext('2d').drawImage(textures[main?colors.indexOf(n.color):seed%4],0,0,100,100);
   planet.style.filter=`hue-rotate(${main?0:seed%70-35}deg)`;
   btn.append(planet);
   if(!main){
    const img=new Image();img.src='/orbit.svg';img.alt='';img.style.filter=`hue-rotate(${seed%360}deg)`;
    btn.append(img);
   }
   const tag=document.createElement('span');tag.textContent=n.name;btn.append(tag);
   btn.title=main?n.name:`${n.id} · ${n.name} · ${className(n.cid)}`;
   btn.onclick=()=>choose(n);children.push(btn);
   return {...n,btn,pos:[n.x/scale,n.y/scale,0]};
  });
  host.replaceChildren(...children);paint();
 }
 function paint(){
  if(!nodes.length)return;
  const project=projection(view),ctx=lines.getContext('2d');
  ctx.clearRect(0,0,width,height);
  const centers=new Map();
  for(const n of nodes){
   const p=project(n.pos),x=width/2+p.x*scale*view.k,y=height/2+9+p.y*scale*view.k;
   const match=matches?.includes(n.id),active=n.id===selected||(!n.id&&n.cid===focusClass);
   const compact=small()&&view.k<1.5;
   const r=(n.id?(compact?8:13):(compact?19:32))*Math.min(1.55,Math.sqrt(view.k));
   const b=n.btn;
   b.style.transform=`translate(${x-r}px,${y-r}px)`;
   b.style.width=b.style.height=r*2+'px';
   b.classList.toggle('highlight',!!match);b.classList.toggle('active',active);
   b.classList.toggle('compact',(compact||view.k<.82)&&!active&&!match);
   b.classList.toggle('faded',!!(n.id&&!active&&matches&&!match));
   if(!n.id){
    centers.set(n.cid,{x,y});
    const glow=ctx.createRadialGradient(x,y,0,x,y,scale*.37);
    glow.addColorStop(0,n.color+'30');glow.addColorStop(1,n.color+'00');
    ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
    for(let i=0;i<650;i++){
     const a=i*2.39996,d=r*(1+(i%103)/21),j=1+Math.sin(i)*.19;
     ctx.fillStyle=n.color+(i%6?'36':'88');
     ctx.fillRect(x+Math.cos(a)*d*j,y+Math.sin(a)*d*.64,1,1);
    }
   }else{
    const c=centers.get(n.cid);
    ctx.strokeStyle=n.color+(active||match?'cf':'32');ctx.beginPath();ctx.moveTo(c.x,c.y);
    ctx.quadraticCurveTo(c.x+(x-c.x)*.55+(y-c.y)*.08,c.y+(y-c.y)*.5-(x-c.x)*.08,x,y);ctx.stroke();
   }
  }
  el('percent').textContent=Math.round(view.k*100)+'%';
 }
 function move(next){
  cancelAnimationFrame(frame);
  const from=view,start=performance.now();
  function tick(t){
   const f=el('animate').checked?1-(1-Math.min(1,(t-start)/460))**3:1;
   view=Object.fromEntries(Object.keys(next).map(k=>[k,from[k]+(next[k]-from[k])*f]));
   paint();if(f<1)frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
 }
 function zoom(f){move({...view,k:Math.max(.65,Math.min(4,view.k*f))})}
 el('plus').onclick=()=>zoom(1.24);el('minus').onclick=()=>zoom(.8);
 el('percent').onclick=el('fit').onclick=()=>move(home());
 host.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.25:.8)};
 host.oncontextmenu=e=>e.preventDefault();
 host.onpointerdown=e=>{
  if(e.target.closest('button')&&e.button===0)return;
  cancelAnimationFrame(frame);host.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey||e.pointerType==='touch'};
 };
 host.onpointermove=e=>{
  if(!drag)return;
  const x=e.clientX-drag.x,y=e.clientY-drag.y;
  view=drag.pan?{...view,x:view.x-x/scale/view.k,y:view.y-y/scale/view.k}:rotateCamera(view,null,x*.005,y*.004);
  drag.x=e.clientX;drag.y=e.clientY;paint();
 };
 host.onlostpointercapture=()=>{drag=null};
 new ResizeObserver(resize).observe(host);
 return {
  set(list){students=list;view=home();origin=null;selected=focusClass='';matches=null;resize()},
  mark(ids){matches=ids;paint()},
  focus(id,cid=''){
   selected=id;focusClass=cid;
   if(!id&&!cid){move(origin||home());origin=null;return}
   const n=nodes.find(n=>id?n.id===id:!n.id&&n.cid===cid);
   if(!n)return;
   origin??=view;
   const pos=projection({...view,x:0,y:0})(n.pos);
   move({...view,x:pos.x,y:pos.y,k:id?1.7:1.22});
  }
 };
}
