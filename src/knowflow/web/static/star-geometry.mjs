// Positions are local to a topic. Membership and relations always come from the
// supplied graph, so an older dashboard cannot inherit finals-only nodes.
const shapes=[
 {id:'T00',symbol:'±',color:'#54c6ff',xy:[-.49,-.42,.025],angle:-.41,
  slots:[[-.26,-.045],[-.14,-.24],[.08,-.28],[.246,-.096],[.19,.138],[-.04,.246],[-.212,.157]]},
 {id:'T01',symbol:'x²',color:'#b28aff',xy:[.415,-.565,-.03],angle:.28,
  slots:[[-.234,-.08],[-.09,-.235],[.14,-.17],[.302,.04],[.177,.20],[-.03,.274],[-.225,.141]]},
 {id:'T02',symbol:'=',color:'#ffac70',xy:[.467,.415,.004],angle:-.26,
  slots:[[-.235,-.052],[-.106,-.235],[.102,-.235],[.255,-.095],[.277,.112],[.102,.238],[-.106,.255],[-.239,.132]]},
 {id:'T03',symbol:'≥',color:'#48e5c1',xy:[-.399,.505,.036],angle:.37,
  slots:[[-.272,-.014],[-.136,-.22],[.149,-.204],[.26,.04],[.065,.206],[-.185,.196]]}
];

const titles=['有理数的运算','代数式与整式运算','方程与方程组','不等式与不等式组'];
export function makeTopics(nodes){
 const result=[];
 for(const [i,shape] of shapes.entries()){
  const members=nodes.filter(n=>n.theme_index===(i+3)%4).sort((a,b)=>a.node_id.localeCompare(b.node_id));
  if(!members.length)continue;
  const slots=members.map((n,j)=>{
   const angle=2*Math.PI*j/members.length;
   const [x,z]=shape.slots[j]||[.34*Math.cos(angle),.34*Math.sin(angle)];
   return [n.node_id,x,z];
  });
  result.push({...shape,slots,title:titles[i]});
 }
 if(result.length===3){
  const positions=[[-.48,-.34,.025],[.475,-.34,-.03],[0,.51,.02]];
  result.forEach((t,i)=>t.xy=positions[i]);
 }
 return result;
}

// Longest prerequisite path, with a final column for any unresolved cycle.
export function logicRanks(ids,edges){
 const pending=new Map(ids.map(id=>[id,new Set()]));
 for(const e of edges)if(e.relation_type==='prerequisite'&&pending.has(e.source_node_id))
  pending.get(e.target_node_id)?.add(e.source_node_id);
 const ranks=[];
 while(pending.size){
  const ready=[...pending].filter(([,from])=>!from.size).map(([id])=>id);
  if(!ready.length){ranks.push([...pending.keys()]);break}
  ranks.push(ready);
  for(const id of ready)pending.delete(id);
  for(const from of pending.values())for(const id of ready)from.delete(id);
 }
 return ranks;
}

export const maxTopicZoom=3.1;
export const questionZoom=3.2;
export const restTilt=.58;
export function captionLevel(k){
 return k<.9?0:k<1.45?1:k<questionZoom?2:3;
}
const perspective=.12;
export function projection(view){
 const cs=Math.cos(view.az),sn=Math.sin(view.az),st=Math.sin(view.tilt),ct=Math.cos(view.tilt);
 return ([x,z,h])=>{
  const side=x*cs-z*sn,depth=z*cs+x*sn;
  const v=(depth*st-h*ct)/Math.sin(restTilt),d=1/(1-(depth*ct+h*st)*perspective);
  return {x:side*d-view.x,y:v*d-view.y,d};
 };
}
export function projectPoint(view,xy){return projection(view)(xy)}

export function wheelFactor({deltaY,deltaMode}){
 const pixels=deltaY*(deltaMode?16:1);
 return Math.exp(-Math.max(-220,Math.min(220,pixels))*.00155);
}

// Keep the same world point under the cursor or the moving pinch midpoint.
export function zoomCamera(view,k,anchor,destination,cx,cy,rx,ry){
 return {...view,k,
  x:view.x+((anchor.x-cx)/view.k-(destination.x-cx)/k)/rx,
  y:view.y+((anchor.y-cy)/view.k-(destination.y-cy)/k)/ry};
}

// Interpolate projected distances so the target travels straight to the center.
export function flightView(from,to,s){
 const k=from.k*(1-s)+to.k*s,a=from.k*(1-s)/k,b=1-a;
 return {x:from.x*a+to.x*b,y:from.y*a+to.y*b,k,
  az:from.az+(to.az-from.az)*s,tilt:from.tilt+(to.tilt-from.tilt)*s};
}

function orbitalCenter(view){
 const {az,tilt,x,y}=view,ct=Math.cos(tilt),v=y*Math.sin(restTilt);
 const depth=v/(Math.sin(tilt)+v*ct*perspective);
 const side=x*(1-depth*ct*perspective);
 if(!Number.isFinite(depth)||Math.hypot(side,depth)>1.2)return [0,0,0];
 const cs=Math.cos(az),sn=Math.sin(az);
 return [side*cs+depth*sn,depth*cs-side*sn,0];
}
export function rotateCamera(view,anchor,azimuth,tilt=0){
 const pivot=anchor||orbitalCenter(view);
 const next={...view,az:view.az+azimuth,tilt:Math.max(.17,Math.min(1.23,view.tilt+tilt))};
 const before=projectPoint(view,pivot),after=projectPoint(next,pivot);
 next.x+=after.x-before.x;
 next.y+=after.y-before.y;
 return next;
}
