import {projection,rotateCamera,restTilt,zoomCamera,wheelFactor,flightView} from './star-geometry.mjs';
import {createBackdrop,clusterDust,haze,star,rgba} from './star-map.mjs';
import {createGlobePainter} from './star-planets.mjs';

const colors=['#54c6ff','#b28aff','#ffac70','#48e5c1'];
const home=()=>({x:0,y:0,tilt:restTilt,az:0,k:1});
export const className=id=>/^FC\d+$/.test(id)?`七年级（${Number(id.slice(2))}）班`:id;

export function layout(students,width,height,classes){
 const groups=[...new Set(students.map(s=>s.classroom))].sort();
 if(!groups.length)return [];
 const vertical=height>width, result=[],pair=groups.length===2;
 const cols=vertical?Math.floor(Math.sqrt(groups.length)):Math.ceil(Math.sqrt(groups.length));
 const rows=Math.ceil(groups.length/cols),cellW=width/cols,cellH=height/rows;
 const size=Math.min(cellW,cellH);
 const rx=Math.min(cellW*.43,size*(pair&&vertical ? .54 : .62));
 const ry=Math.min(cellH*.42,size*(pair&&!vertical ? .47 : .57));
 groups.forEach((cid,i)=>{
  const row=Math.floor(i/cols),count=Math.min(cols,groups.length-row*cols);
  const offset=pair?(i===0?-1:1):0;
  const x=cellW*(i%cols-(count-1)/2)+(vertical?offset*Math.min(width*.095,(cellW-2*rx)*.36):0);
  const y=cellH*(row-(rows-1)/2)+(vertical?0:offset*Math.min(height*.095,(cellH-2*ry)*.36));
  const index=(classes||groups).indexOf(cid)%colors.length;
  result.push({cid,x,y,kind:'class',index,size,name:className(cid),color:colors[index]});
  const group=students.filter(s=>s.classroom===cid);
  // Golden-angle spacing leaves room for the planet without concentric rows.
  // Depth and position depend only on the roster, never on grades.
  group.forEach((s,j)=>{
   const phase=j*Math.PI*(3-Math.sqrt(5))+index*1.19-.48;
   const radius=Math.sqrt(.17+.83*(j+.5)/group.length);
   const dx=rx*radius*Math.cos(phase),dy=ry*radius*Math.sin(phase);
   const depth=size*.029*Math.sin(phase*1.7+index);
   result.push({...s,cid,x:x+dx,y:y+dy,depth,kind:'student',color:colors[index]});
  });
 });
 return result;
}

// Fit the unpanned overview as the viewing angle changes. Manual zoom and pan
// are applied afterwards, so they never fight the automatic framing.
export function overviewScale(nodes,view,scale,w,h){
 const project=projection({...view,x:0,y:0});
 let extent=1;
 for(const n of nodes){
  const {x,y}=project(n.pos);
  extent=Math.max(extent,Math.abs(x)*2*scale/w,Math.abs(y)*2*scale/h);
 }
 return scale/extent;
}

// Keep the shared planet in place when filtering changes the layout scale.
export function reframe(view,previous,next){
 const old=projection(view)(previous.pos);
 const current=projection({...view,x:0,y:0})(next.pos);
 const ratio=next.size*current.d/(previous.size*old.d);
 return {...view,k:view.k/ratio,x:current.x-old.x*ratio,y:current.y-old.y*ratio};
}

export function createNetwork(el,choose){
 const host=el('stars'),space=el('space'),lines=el('edges'),ctx=lines.getContext('2d');
 const background=createBackdrop(space),globe=createGlobePainter(rgba);
 let students=[],classes=[],nodes=[],view=home(),selected='',matches=null,frame;
 let width,height,scale,cy,dpr,frameWidth,frameHeight,sceneScale,focusClass='',origin=null;
 const small=()=>width<610||height<400;
 const target=()=>nodes.find(n=>selected?n.id===selected:!n.id&&n.cid===focusClass);
 const centered=n=>projection({...view,x:0,y:0})(n.pos);
 const reset=()=>({...home(),az:Math.round(view.az/(2*Math.PI))*2*Math.PI});
 function resize(rebuild=false){
  const w=host.clientWidth,h=host.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
  if(!w||!h)return;
  if(w!==width||h!==height||d!==dpr){
   width=w;height=h;dpr=d;scale=Math.min(w,h);cy=h*.5;
   frameWidth=Math.max(80,w-(w<450?40:70));
   frameHeight=Math.max(80,h-(h<400?106:174));
   for(const c of [space,lines]){
    c.width=Math.round(w*d);c.height=Math.round(h*d);
    c.getContext('2d').setTransform(d,0,0,d,0,0)
   }
  }else if(!rebuild)return;
  // A resize during a flight must not freeze its intermediate camera.
  if(frame){cancelAnimationFrame(frame);frame=0;view={...reset(),k:selected?1.7:1}}
  const next=layout(students,frameWidth,frameHeight,classes);
  const children=[],previous=nodes;
  ctx.font='12px "Segoe UI","Microsoft YaHei",sans-serif';
  nodes=next.map(n=>{
   const main=!n.id;
   const btn=document.createElement('button');btn.className=main?'orb sun':'orb';
   btn.setAttribute('aria-label',main?n.name:n.id+' · '+n.name);
   btn.style.setProperty('--tint',n.color);
   const tag=document.createElement('span');tag.textContent=n.name;btn.append(tag);
   btn.title=main?n.name:n.id+' · '+n.name+' · '+className(n.cid);
   btn.onclick=()=>choose(n);children.push(btn);
   const pos=[n.x/scale,n.y/scale,(n.depth||0)/scale];
   const dust=main?clusterDust({xy:pos,angle:n.index%2?.28:-.41},n.index,n.size/scale):null;
   const labelWidth=main?112:Math.min(112,ctx.measureText(n.name).width+12);
   return {...n,btn,pos,dust,labelWidth};
  });
  host.replaceChildren(...children);
  const focus=target();
  if(rebuild){
   const old=previous.find(a=>!a.id&&nodes.some(b=>!b.id&&a.cid===b.cid));
   const next=old&&nodes.find(b=>!b.id&&b.cid===old.cid);
   view=old?reframe(view,old,next):home();
  }else if(focus){
   const {x,y}=centered(focus);
   view={...view,x,y};
  }
  if(!rebuild)paint();
 }
 function placeNames(labels,boxes){
  const margin=height<400?40:64;
  for(const {n,x,y,r,priority} of labels.sort((a,b)=>b.priority-a.priority)){
   const half=n.labelWidth/2;
   const fits=(dy,dx=0)=>{
    const t=y+dy-11,b=t+22,l=x+dx-half,right=x+dx+half;
    if(t<margin||b>height-margin||l<2||right>width-2||
       boxes.some(o=>l<o.r&&right>o.l&&t<o.b&&b>o.t))return false;
    boxes.push({l,r:right,t,b});return true
   };
   const offset=r+(priority?21:16);
   const side=r+half+7;
   let placement='';
   if(fits(offset))placement='below';
   else if(fits(-offset))placement='above';
   else if(n.id&&fits(0,side))placement='right';
   else if(n.id&&fits(0,-side))placement='left';
   else if(priority)boxes.push({l:x-half,r:x+half,t:y+offset-11,b:y+offset+11});
   if(n.btn.dataset.caption!==placement)n.btn.dataset.caption=placement;
   n.btn.classList.toggle('compact',!priority&&!placement);
  }
 }
 function paint(){
  if(!width)return;
  sceneScale=overviewScale(nodes,view,scale,frameWidth,frameHeight);
  const unit=sceneScale*view.k;
  background(view,{W:width,H:height,rx:sceneScale,ry:sceneScale,dpr});
  ctx.clearRect(0,0,width,height);
  const project=projection(view);
  const centers=new Map(),labels=[],boxes=[],compact=(width<440||height<400)&&view.k<1.5;
  const factor=Math.min(1.22,Math.max(.78,view.k**.22));
  for(const n of nodes){
   const p=project(n.pos),x=width/2+p.x*unit,y=cy+p.y*unit;
   const match=matches?.includes(n.id),active=n.id===selected||(!n.id&&n.cid===focusClass);
   const faded=!!(n.id&&!active&&matches&&!match);
   const r=(n.id?(small()?3.2:4.5):Math.min(26,n.size*.065))*factor*p.d;
   const b=n.btn;
   b.style.transform='translate('+(x-r)+'px,'+(y-r)+'px)';
   b.style.setProperty('--radius',r+'px');
   b.setAttribute('aria-pressed',String(active));
   b.classList.toggle('highlight',!!match);b.classList.toggle('active',active);
   b.classList.toggle('faded',faded);
   const priority=active?3:!n.id?2:match?1:0;
   boxes.push({l:x-r-1,r:x+r+1,t:y-r-1,b:y+r+1});
   if(priority||(!compact&&view.k>=.9))labels.push({n,x,y,r,priority});
   else b.classList.add('compact');
   if(!n.id){
    const span=n.size*.44*unit/scale;
    centers.set(n.cid,{x,y,r,n});
    ctx.globalCompositeOperation='lighter';
    haze(ctx,x,y,span,n.color,.14,.88);
    haze(ctx,x,y,span*.52,n.color,.10,.56,n.index%2?.28:-.41);
    for(const d of n.dust){
     const pt=project(d.xy),u=width/2+pt.x*unit,v=cy+pt.y*unit;
     if(u<0||v<0||u>width||v>height)continue;
     ctx.globalAlpha=d.alpha;ctx.fillStyle=d.white?'#d8e6ff':n.color;
     ctx.fillRect(u,v,d.size,d.size)
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
   }else{
    const c=centers.get(n.cid),dx=x-c.x,dy=y-c.y;
    const color=active||match?'#74efdf':n.color;
    ctx.strokeStyle=rgba(color,active||match?.8:faded?.035:.115);
    ctx.lineWidth=active||match?1.15:.72;
    ctx.beginPath();ctx.moveTo(c.x,c.y);
    ctx.quadraticCurveTo(c.x+dx*.5+dy*.12,c.y+dy*.5-dx*.12,x,y);ctx.stroke();
    ctx.globalAlpha=faded?.23:1;
    star(ctx,x,y,r,color,true);
    ctx.globalAlpha=1;
   }
  }
  for(const {x,y,r,n} of centers.values()){
   haze(ctx,x,y,r*3.25,n.color,.32);
   globe(ctx,x,y,r,n.index,n.color,(n.index===1?-.36:.28)+.23*Math.sin(view.az));
  }
  placeNames(labels,boxes);
  el('percent').textContent=Math.round(view.k*100)+'%';
  el('minus').disabled=view.k<=.33;el('plus').disabled=view.k>=6;
 }
 function move(next){
  cancelAnimationFrame(frame);frame=0;
  const from=view,duration=selected?820:650;
  if(!el('animate').checked||Object.keys(next).every(k=>from[k]===next[k])){
   view=next;paint();return
  }
  let start;
  function tick(now){
   start??=now;
   const t=el('animate').checked?Math.min(1,(now-start)/duration):1;
   view=t===1?next:flightView(from,next,t*t*(3-2*t));
   paint();frame=t<1?requestAnimationFrame(tick):0
  }
  frame=requestAnimationFrame(tick)
 }
 function zoom(f,anchor={x:width/2,y:cy},destination=anchor){
  cancelAnimationFrame(frame);frame=0;
  const k=Math.max(.33,Math.min(6,view.k*f));
  view=zoomCamera(view,k,anchor,destination,width/2,cy,sceneScale,sceneScale);
  paint()
 }
 el('plus').onclick=()=>zoom(1.25);el('minus').onclick=()=>zoom(.8);
 el('percent').onclick=()=>zoom(1/view.k);
 el('fit').onclick=()=>move(reset());
 function local(e){
  const rect=host.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top}
 }
 host.addEventListener('wheel',e=>{e.preventDefault();zoom(wheelFactor(e),local(e))},{passive:false});
 host.oncontextmenu=e=>e.preventDefault();
 const pointers=new Map();
 let press=null;
 function pinch(){
  const [a,b]=pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 host.onpointerdown=e=>{
  if(e.button!==0&&e.button!==2)return;
  cancelAnimationFrame(frame);frame=0;
  const pt=local(e);
  pointers.set(e.pointerId,pt);
  press={...pt,button:e.target.closest('button'),drag:pointers.size>1,pan:e.button===2||e.shiftKey};
  host.setPointerCapture(e.pointerId)
 };
 host.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);
  if(!press||!prev)return;
  const pt=local(e);
  if(!press.drag&&Math.hypot(pt.x-press.x,pt.y-press.y)<5)return;
  press.drag=true;host.classList.add('dragging');
  if(pointers.size===2){
   const from=pinch();pointers.set(e.pointerId,pt);
   const to=pinch();zoom(to.d/from.d,from,to);return
  }
  const dx=pt.x-prev.x,dy=pt.y-prev.y;
  pointers.set(e.pointerId,pt);
  if(press.pan)view={...view,x:view.x-dx/sceneScale/view.k,y:view.y-dy/sceneScale/view.k};
  else view=rotateCamera(view,target()?.pos,-dx*.005,dy*.0045);
  paint()
 };
 function release(e){
  if(!pointers.delete(e.pointerId)||pointers.size)return;
  host.classList.remove('dragging');
  const pt=local(e);
  const hit=!press.drag&&e.type==='pointerup'&&e.button===0&&Math.hypot(pt.x-press.x,pt.y-press.y)<5&&press.button;
  press=null;
  if(hit)hit.click()
 }
 host.onpointerup=host.onpointercancel=host.onlostpointercapture=release;
 new ResizeObserver(()=>resize()).observe(host);
 return {
  set(list,roster){
   classes=[...new Set(roster.map(s=>s.classroom))].sort();
   students=list;origin=null;selected=focusClass='';matches=null;resize(true)
  },
  mark(ids){matches=ids;paint()},
  overview(){selected=focusClass='';origin=null;move(reset())},
  focus(id,cid=''){
   selected=id;focusClass=cid;
   if(!id&&!cid){move(origin||reset());origin=null;return}
   const n=target();
   if(!n)return;
   if(!id){move(reset());return}
   origin??=view;
   const {x,y}=centered(n);
   move({...view,x,y,k:1.7});
  }
 };
}
