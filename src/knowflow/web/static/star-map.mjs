import {storyContent,mountNodeVisual} from './course-stories.mjs';
import {createMapLabels,placeQuestionCaption,relationPoint,relationTarget,relationHint,relationGroups,appendRelationSummary} from './star-labels.mjs';
import {makeTopics,logicRanks,captionLevel,maxTopicZoom,questionZoom,restTilt,projection,rotateCamera,zoomCamera,wheelFactor,flightView} from './star-geometry.mjs';

const tau=Math.PI*2;
function generator(seed){
 return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
const rgb=c=>[1,3,5].map(n=>parseInt(c.slice(n,n+2),16)).join(',');
export const rgba=(c,a)=>'rgba('+rgb(c)+','+a+')';
export function haze(g,x,y,r,c,strength,squash=1,angle=0){
 g.save();g.translate(x,y);g.rotate(angle);g.scale(1,squash);
 const fade=g.createRadialGradient(0,0,0,0,0,r);
 for(const [p,k] of [[0,1],[.2,.66],[.47,.27],[.76,.07],[1,0]])fade.addColorStop(p,rgba(c,strength*k));
 g.fillStyle=fade;g.fillRect(-r,-r,2*r,2*r);g.restore()
}

export function clusterDust(t,seed,scale=1){
 // Fine dust is decorative. Only the brighter, linked stars carry content.
 const mist=generator(1101+seed),dust=[];
 const spread=()=>mist()+mist()+mist()-1.5;
 for(let i=0;i<1420;i++){
  const r=Math.pow(mist(),1.45)*.365,a=mist()*tau;
  const phase=(i%3)*tau/3+r*10.2+spread()*.53;
  const theta=(i%5===0? a : phase), v=r*Math.cos(theta),u=r*Math.sin(theta)*.71;
  const x=v*Math.cos(t.angle)-u*Math.sin(t.angle);
  const z=v*Math.sin(t.angle)+u*Math.cos(t.angle);
  dust.push({topic:t,xy:[t.xy[0]+x*scale,t.xy[1]+z*scale,t.xy[2]+spread()*(.024+r*.1)*scale],size:.48+Math.pow(mist(),3)*1.17,alpha:(.16+mist()*.55)*Math.min(r*18,1.06-r*1.45),white:mist()>.57});
 }
 return dust;
}

export function createBackdrop(canvas){
 // A fixed set of world coordinates, independent of viewport size. The distant
 // volume follows the same orbit as the graph but moves less under pan and zoom.
 const cosmos=(()=>{
  const random=generator(182),stars=[],clouds=[];
  const noise=()=>random()+random()+random()-1.5;
  while(stars.length<18500){
   const x=random()*4-2,z=random()*4-2,h=random()*4-2;
   if(x*x+z*z+h*h>4)continue;
   stars.push({x,z,h,size:.43+random()**5*1.15,alpha:.14+random()*.42})
  }
  for(let i=0;i<335;i++){
   const x=random()*3.3-1.65;
   clouds.push({x,z:-.48*x+noise()*.56,h:noise()*.16,r:.06+random()*.29,
    alpha:.012+random()*.048,tint:random()<.36?0:1})
  }
  const sprites=['#020421','#547ad0','#1c3670','#342863'].map(color=>{
   const c=document.createElement('canvas');c.width=c.height=128;
   haze(c.getContext('2d'),64,64,64,color,1);return c
  });
  return {stars,clouds,sprites}
 })();
 const backdrop=canvas.getContext('2d');
 let lastSky='';
 return function background(view,{W,H,rx,ry,canvasW=W,canvasH=H,dpr}){
  const {az,tilt,x,y,k}=view;
  const key=[az,tilt,x,y,k,W,H,canvasW,canvasH,dpr].join('/');
  if(lastSky===key)return;
  lastSky=key;
  const g=backdrop,cs=Math.cos(az),sn=Math.sin(az),st=Math.sin(tilt),ct=Math.cos(tilt);
  const scale=1+.115*Math.log(k);
  const sx=canvasW*.51*scale,sy=canvasH*.67*scale;
  const cx=canvasW/2+((W-canvasW)/2-rx*x*k)*.085;
  const center=canvasH/2+((H-canvasH)/2-ry*y*k)*.085;
  const {stars,clouds,sprites}=cosmos;
  g.fillStyle='#030716';g.fillRect(0,0,canvasW,canvasH);
  function cloud(u,v,r,color,opacity){
   g.globalAlpha=opacity;
   g.drawImage(sprites[color],u-r,v-r*.8,r*2,r*1.6)
  }
  const radius=Math.max(canvasW,canvasH)*scale;
  cloud(cx,center,radius*.76,2,.44);
  cloud(cx+sx*.44*cs,center+sy*(.44*sn*st-.25*ct),radius*.46,3,.19);
  for(const p of clouds){
   const depth=p.z*cs+p.x*sn;
   cloud(cx+sx*(p.x*cs-p.z*sn),center+sy*(depth*st-p.h*ct),p.r*radius*.5,p.tint,p.alpha)
  }
  const count=Math.min(stars.length,Math.max(3800,canvasW*canvasH/135));
  g.fillStyle='#c6ddff';
  for(let i=0;i<count;i++){
   const p=stars[i],depth=p.z*cs+p.x*sn;
   const distance=1/(1-(depth*ct+p.h*st)*.085);
   const u=cx+sx*(p.x*cs-p.z*sn)*distance,v=center+sy*(depth*st-p.h*ct)*distance;
   if(u< -2||v< -2||u>canvasW||v>canvasH)continue;
   const s=p.size*distance;
   g.globalAlpha=p.alpha*distance;
   g.fillRect(u,v,s,s)
  }
  g.globalAlpha=1
 }
}

export function star(g,x,y,size,color,hub=false){
 if(size<2&&!hub){
  g.fillStyle=color;
 }else{
  haze(g,x,y,size*4.8,color,hub?.28:.17);
  const light=g.createRadialGradient(x,y,0,x,y,size);
  light.addColorStop(0,hub?'#fffbf2':'#dcecff');
  light.addColorStop(.56,color);
  light.addColorStop(1,rgba(color,.48));
  g.fillStyle=light
 }
 g.beginPath();g.arc(x,y,size,0,Math.PI*2);g.fill()
}

export function mountStars(container,root,graph,questions,stories={},appendSources,studentFactory){
 const lifecycle=new AbortController(),{signal}=lifecycle;
 const byId=id=>root.getElementById(id),host=byId('map'),popup=byId('dialog'),body=byId('body');
 const index=Object.fromEntries(graph.nodes.map(n=>[n.node_id,n]));
 const steps=graph.steps||[];
 const mapNames=createMapLabels(graph.nodes,questions);
 const codes=[...new Set(graph.nodes.flatMap(n=>n.question_ids))].sort();
 const indicators=[...new Set(graph.nodes.flatMap(n=>n.indicator_ids))].sort();
 const tag=(name,value='',cls='')=>{const e=document.createElement(name);e.textContent=value;e.className=cls;return e};
 function button(text,run,cls=''){const b=tag('button',text,cls);b.onclick=run;return b}

 function walkthrough(d,c){
  const panel=tag('section','','walk'),formula=tag('strong'),note=tag('p'),foot=tag('footer'),count=tag('span');
  let pos=0;
  const before=button('上一步',()=>draw(pos-1)),after=button('下一步',()=>draw((pos+1)%c.walk.length));
  function draw(i){pos=i;formula.textContent=c.walk[i][0];note.textContent=c.walk[i][1];before.disabled=i===0;after.textContent=i===c.walk.length-1?'再看一遍':'下一步';count.textContent='推演 '+(i+1)+' / '+c.walk.length}
  foot.append(before,count,after);panel.append(formula,note,foot);d.append(panel);draw(0);
 }
 const stack=[];
 function openPanel(title,paint){
  if(popup.open) stack.push({title:byId('heading').textContent,children:[...body.childNodes],scroll:popup.scrollTop});
  else stack.length=0;
  byId('back').hidden=!stack.length;byId('heading').textContent=title;body.replaceChildren();
  paint();if(!popup.open)popup.showModal();popup.scrollTop=0;
 }
 byId('back').onclick=()=>{const last=stack.pop();if(!last)return;byId('heading').textContent=last.title;body.replaceChildren(...last.children);byId('back').hidden=!stack.length;popup.scrollTop=last.scroll};
 byId('close').onclick=()=>popup.close();
 popup.onclick=e=>{if(e.target===popup){const r=popup.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close()}};

 const nodeButton=id=>button(index[id].title+' ↗',()=>jump(id));
 const qButton=id=>button(mapNames.question(id),()=>question(id));
 function question(code){
  const nodes=graph.nodes.filter(n=>n.question_ids.includes(code));
  openPanel(mapNames.question(code),()=>{
   if(questions[code]&&questions[code]!==mapNames.question(code))body.append(tag('p',questions[code]));
   body.append(tag('h3','关联知识点'));
   const row=tag('div','','row');row.append(...nodes.map(n=>nodeButton(n.node_id)));body.append(row);
   for(const step of steps.filter(s=>s.question_id===code)){
    const box=tag('div','','box');
    box.append(tag('strong',mapNames.step(step.step_id)),tag('p',step.node_ids.map(id=>index[id].title).join(' · ')));
    if(step.depends_on.length)box.append(tag('small','前置步骤 '+step.depends_on.map(mapNames.step).join('、')));
    body.append(box);
   }
  });
 }
 function prereqs(id=''){
  openPanel('指标关系',()=>{
   for(const key of id?[id]:indicators){
    const nodes=graph.nodes.filter(n=>n.indicator_ids.includes(key));
    const codes=new Set(nodes.map(n=>n.node_id));
    const parents=new Set(links.filter(l=>l.kind==='prerequisite'&&codes.has(l.b.id)&&!codes.has(l.a.id)).map(l=>l.a.id));
    const box=tag('div','','box'),row=tag('div','','row');
    row.append(...nodes.map(n=>nodeButton(n.node_id)));box.append(tag('strong',mapNames.indicator(key)),row);
    if(parents.size){
     const before=tag('div','','row');
     before.append(tag('small','前置知识'),...[...parents].map(nodeButton));box.append(before);
    }
    body.append(box);
   }
  });
 }

 /* Coordinates lie in a tilted orbital plane. Elevation separates nodes when
    the user turns the map edge-on. The origin is the course, not a prerequisite. */
 const $ = byId;
 const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
 const reduced=window.kfMotionAllowed?!window.kfMotionAllowed():matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(document.documentElement.classList.contains('kf-force-motion'))container.classList.add('force-motion');
 const topics=makeTopics(graph.nodes);
 const course={id:'root',title:'七年级数学',color:'#ffd691',xy:[0,0,0]};
 const points=[],dust=[],grains=[];
 const rand=generator(4321),gauss=()=>rand()+rand()+rand()-1.5;
 for(const t of topics){
  t.nodes=t.slots.map(([id,x,z])=>{
   const n=index[id],i=graph.nodes.indexOf(n)+1;
   const p={id,title:n.title,topic:t,color:t.color,xy:[t.xy[0]+x,t.xy[1]+z,t.xy[2]+gauss()*.058]};
   points.push(p);
   n.question_ids.forEach((code,j)=>{
    const r=.043+Math.sqrt(j)*.016+rand()*.024,a=j*2.4+i;
    grains.push({id:id+'/'+code,code,title:mapNames.question(code),parent:p,topic:t,color:t.color,
     xy:[p.xy[0]+r*Math.cos(a),p.xy[1]+r*Math.sin(a),p.xy[2]+gauss()*.03]});
   });
   return p;
  });
  dust.push(...clusterDust(t,Number(t.id.slice(1))));
 }
 const objects=[course,...topics,...points,...grains];
 const stars=Object.fromEntries(objects.map(p=>[p.id,p]));
 const links=graph.edges.filter(e=>stars[e.source_node_id]&&stars[e.target_node_id]).map(e=>({a:stars[e.source_node_id],b:stars[e.target_node_id],kind:e.relation_type,edge:e}));
 const incident=id=>links.filter(l=>l.a.id===id||l.b.id===id);
 for(const t of topics)t.ranked=[...t.nodes].sort((a,b)=>incident(b.id).length-incident(a.id).length);
 const other=(l,id)=>l.a.id===id?l.b:l.a;
 const rootView=()=>({az:0,tilt:restTilt,x:0,y:0,k:1});
 let view=rootView(), mode='sky',focus=null,active=null,hover=null,spin=false;
 let spinCursor=null;
 let W=0,H=0,canvasW=0,canvasH=0,rx=0,ry=0,cy=0,dpr=1,smallView=false;
 const ctx=$('sky').getContext('2d'),scene=$('scene');
 const routes=[],routeHint=tag('span','','route-hint');
 routeHint.hidden=true;scene.append(routeHint);
 const routeGuide=tag('span','点击高亮连线，切换知识点','route-guide');
 routeGuide.hidden=true;host.append(routeGuide);
 let routeStart=0;
 function scaleCanvas(c){
  c.width=Math.round(canvasW*dpr);c.height=Math.round(canvasH*dpr);
  const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);return g
 }
 const background=createBackdrop($('space'));
 function projector(camera=view){
  const project=projection(camera);
  return xy=>{
   const p=project(xy);
   return {x:W/2+rx*camera.k*p.x,y:cy+ry*camera.k*p.y,d:p.d}
  };
 }
 function ring(x,y,r,c,alpha,ratio=1,tilt=0,width=1){
  ctx.beginPath();ctx.ellipse(x,y,r,r*ratio,tilt,0,tau);
  ctx.strokeStyle=rgba(c,alpha);ctx.lineWidth=width;ctx.stroke()
 }
 function inFrame(p,pad=25){return p.x>-pad&&p.x<W+pad&&p.y>-pad&&p.y<H+pad}
 function line(a,b,color,width=1,curve=0){
  const x=(a.x+b.x)/2-(b.y-a.y)*curve,y=(a.y+b.y)/2+(b.x-a.x)*curve;
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);
  ctx.quadraticCurveTo(x,y,b.x,b.y);ctx.stroke();return {x,y}
 }
 function gradient(a,b,c,d){
  const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,c);g.addColorStop(1,d);return g
 }
 const moving=[];
 function thread(a,b,bend,color,count){
  const mid=line(a,b,gradient(a,b,rgba(a.color,.48),rgba(color,.54)),.88,bend);
  for(let i=0;i<count;i++)moving.push({a,b,mid,color,offset:(i+.14)/count,speed:.045+count*.004});
 }
 function orbitals(project){
  const start=course;
  const color='#a4c5ff';
  for(const [rad,alpha] of [[.21,.10],[.38,.09],[.685,.14],[.862,.19],[.88,.06]]){
   ctx.strokeStyle=rgba(color,alpha);ctx.lineWidth=.7;ctx.beginPath();
   for(let j=0;j<=180;j++){
    const angle=j*tau/180,pt=project([rad*Math.cos(angle),rad*Math.sin(angle),0]);
    ctx.lineTo(pt.x,pt.y);
    if(j%15===0&&rad===.862)ringMark(pt.x,pt.y,1.5,'#a6caff77');
   }
   ctx.stroke()
  }
  for(const t of topics){
   const b=t.color,bend=-.15;
   for(let i=-2;i<=2;i++){
    const spread=i*.018;
    line(start,t,gradient(start,t,'#ffe4aa20',rgba(b,.11)),.6,bend+spread);
   }
   thread(start,t,bend,b,3)
  }
 }
 function ringMark(x,y,s,c){ctx.fillStyle=c;ctx.fillRect(x-s/2,y-s/2,s,s)}
 function drawNetwork(){
  const phase=flight?.progress??1;
  // Zooming back out restores the quiet overview even with a lesson still open.
  const selectedPoint=captionLevel(view.k)>=2?active:null;
  const selectedTopic=captionLevel(view.k)>=2?focus:null;
  const showDetails=!!(selectedTopic||selectedPoint);
  const overview=selectedPoint?1-.35*phase:1;
  const reveal=selectedPoint?.45+.55*phase:1;
  const project=projector();
  for(const p of objects)Object.assign(p,project(p.xy));
  // During rotation the star under a stationary pointer can change each frame.
  if(spin&&spinCursor){
   const target=pick(spinCursor,scene);
   hover=target?.topic?target:null;
   scene.style.cursor=target?'pointer':'grab'
  }
  const detail=selectedPoint||hover?.topic&&hover;
  const neighbors=new Set(detail?incident(detail.id).map(l=>other(l,detail.id)):[]);
  const highlight=detail||selectedTopic||hover;
  // Cap apparent size when zoomed in. Hit areas are deliberately independent.
  const scale=clamp(Math.min(canvasW/1200,canvasH/650),.81,1.12)*clamp(view.k**.22,.81,1.21);
  const size=scale*Number($('radius').value)/100,lum=Number($('intensity').value)/100;
  ctx.globalCompositeOperation='lighter';
  if(showDetails){
   ctx.globalAlpha=phase*overview*(selectedTopic?.36:1);
   orbitals(project);
  }
  for(const t of topics){
   const selected=!highlight||highlight===t||highlight.topic===t;
   const a=.27+overview*((selected?1:.33)-.27);
   ctx.globalAlpha=a;
   const span=rx*.44*view.k;
   if(inFrame(t,span)){
    haze(ctx,t.x,t.y,span,t.color,.14*lum,Math.min(.88,1.04*ry/rx),t.angle*.62);
    haze(ctx,t.x,t.y,span*.52,t.color,.10*lum,.56,t.angle);
   }
   if(showDetails){
    ctx.globalAlpha=a*phase;
    for(const n of t.nodes)thread(t,n,-.21,t.color,selectedPoint?0:1)
   }else{
    // One quiet line per branch, with the same geometry at every zoom.
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=.14*lum*(selected?1:.55);
    line(course,t,t.color,.72,-.15);
    for(const n of t.nodes){
     if(student)ctx.globalAlpha=(student.lit(n)?.36:.17)*lum*(selected?1:.55);
     line(t,n,t.color,.72,-.21)
    }
    ctx.globalCompositeOperation='lighter'
   }
  }
  for(const d of dust){
   const p=project(d.xy);
   if(!inFrame(p))continue;
   const dim=selectedPoint?.48:!highlight||highlight===d.topic||highlight.topic===d.topic?1:.4;
   ctx.globalAlpha=dim*d.alpha*lum;ringMark(p.x,p.y,d.size*scale*(view.k>1.4?.79:1),d.white?'#d8e6ff':d.topic.color)
   if(d.white&&d.size>1.58&&d.alpha>.42)glints.push({x:p.x,y:p.y,phase:d.xy[0]*75,alpha:ctx.globalAlpha});
  }
  ctx.globalAlpha=1;
  if($('satellites').checked){
   for(const q of grains){
    if(!inFrame(q,120))continue;
    const relevant=!highlight||q.parent===detail||q.topic===highlight||q===hover;
    const resolved=selectedPoint?q.parent===selectedPoint:view.k>1.55;
    ctx.globalAlpha=lum*(relevant?(resolved?.78:.51)*reveal:selectedPoint?.32:.17);
    if(showDetails)line(q.parent,q,rgba(q.color,.36*phase),.62,.06);
    const sz=(resolved?1.38:.74+q.code.charCodeAt(q.code.length-1)%4*.17)*size;
    const tint=q.parent===selectedPoint&&student?.satellite(q);
    star(ctx,q.x,q.y,hover===q?3.6:tint?2.8:sz,tint||q.color)
   }
  }
  ctx.globalAlpha=1;
  if(showDetails){
   ctx.globalAlpha=phase;
   for(const {a,b,kind} of links){
    const em=detail&&(a===detail||b===detail);
    if(!em&&!$('cross').checked&&a.topic!==b.topic)continue;
    const normal=kind==='prerequisite',alpha=em?.84:highlight?.07:a.topic===b.topic?.32:.16;
    const c=normal?gradient(a,b,rgba(a.color,alpha),rgba(b.color,alpha)):rgba(kind==='related_to'?'#c696ff':'#ffab71',alpha*1.2);
    if(!normal)ctx.setLineDash([4,5]);
    const pointed=em&&selectedPoint&&hover===(a===selectedPoint?b:a);
    const mid=line(a,b,c,pointed?2.5:em?1.55:.72,a.topic===b.topic?.14:-.09);
    if(selectedPoint&&em&&phase>0)routes.push({a,b,mid,kind});
    if(!normal)ctx.setLineDash([]);
    if(em&&normal)arrow(mid,b,11,rgba(b.color,.95))
   }
  }
  if(selectedPoint&&student?.growth){
   const roots=new Set(student.growth.roots.get(selectedPoint).map(path=>stars[path.id]));
   for(const target of roots){
    neighbors.add(target);
    ctx.globalAlpha=phase;ctx.setLineDash([6,5]);
    const mid=line(selectedPoint,target,'#ffad64',1.8,.19);
    ctx.setLineDash([]);arrow(mid,target,16,'#ffd696')
   }
  }
  // Switch back to normal compositing so overlapping halos cannot burn out to white.
  ctx.globalCompositeOperation='source-over';
  for(const n of points){
   const selected=detail===n,bright=!highlight||selected||neighbors.has(n)||n.topic===highlight;
   if(student){
    ctx.globalAlpha=1;
    student.planets.paintStar(n,size,lum,bright?1:.62,selected,neighbors.has(n));
    continue
   }
   ctx.globalAlpha=selected||hover===n?1:lum*(bright?.5+.41*reveal:selectedPoint?.64:.35);
   const s=(selected?4.2:bright||hover===n?2.7:2.25)*size*n.d;
   if(selected||neighbors.has(n))ring(n.x,n.y,s+5,n.color,selected?.75:.75*reveal,1,0,.8);
   star(ctx,n.x,n.y,index[n.id].statusColor?s*1.45:s,index[n.id].statusColor||n.color,selected)
  }
  for(const t of topics){
   if(student){
    ctx.globalAlpha=1;
    student.planets.paintPlanet(t,!highlight||t===highlight||highlight.topic===t?1:.66,lum);
    continue
   }
   ctx.globalAlpha=lum*(t===hover?1:selectedPoint?.75:!highlight||t===highlight||highlight.topic===t?1:.45);
   const r=(selectedPoint?3.9:5.2)*size*t.d;
   ring(t.x,t.y,r*2.03,t.color,.57,1,0,.9);
   star(ctx,t.x,t.y,r,t.color,true)
  }
  ctx.globalAlpha=lum*(selectedPoint?.53:selectedTopic?.5:1);
  const {x,y,color}=course,u=11.8*size;
  haze(ctx,x,y,u*8,color,.135);
  ring(x,y,1.52*u,color,.74,1,0,1);
  ring(x,y,3.35*u,color,.43,.32,-.34,.82);
  star(ctx,x,y,u*.59,color,true);
  star(ctx,x+u*3.16,y-u*1.12,u*.16,color);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  chartLabels(selectedPoint,neighbors);
 }

 // Reuse real buttons for the projected labels so the chart is keyboard accessible.
 const captions=new Map();
 const visible=new Set();
 function caption(p,cls,x,y,width=0,dim=false){
  let b=captions.get(p);
  if(!b){
   b=button(p.title,()=>selectObject(p));
   if(student&&(topics.includes(p)||p.topic&&!p.code)){
    student.caption(b,p);
   }else if(topics.includes(p)){
    const symbol=tag('b',p.symbol);symbol.setAttribute('aria-hidden','true');
    b.prepend(symbol)
   }
   b.style.setProperty('--c',p.color);
   b.onpointerenter=e=>{if(e.pointerType==='mouse'&&!pointers.size)highlight(p)};
   b.onfocus=()=>{if(b.matches(':focus-visible'))highlight(p)};
   b.onblur=()=>highlight(null);
   captions.set(p,b);$('labels').append(b)
  }
  b.hidden=false;b.style.setProperty('--c',p.color);
  b.className=cls;
  b.style.width=width?width+'px':'';
  b.style.opacity=dim?.4:1;
  b.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-50%)';
  visible.add(p);return b
 }
 function chartLabels(selectedPoint,neighbors){
  const tight=W<650||H<470;
  const showPoints=captionLevel(view.k)>=2;
  const showQuestions=captionLevel(view.k)>=3;
  const boxes=[];
  if(routes.length)boxes.push({l:W/2-100,r:W/2+100,t:H-(W<640&&!smallView?100:47),b:H});
  if((active||focus)&&!smallView)boxes.push({l:0,t:0,r:152,b:115});
  const boundary=smallView?5:W<650?56:63;
  if(!$('personal').hidden)boxes.push({l:W-$('personal').offsetWidth-36,t:64,r:W,b:74+$('personal').offsetHeight});
  function place(p,cls,dx,dy,w,h,priority=false){
   const x=clamp(p.x+dx,w/2+5,W-w/2-5),y=clamp(p.y+dy,h/2+5,H-h/2-5);
   const box={l:x-w/2,t:y-h/2,r:x+w/2,b:y+h/2};
   if(!priority&&(box.t<boundary||box.b>H-boundary||boxes.some(a=>box.l<a.r&&box.r>a.l&&box.b>a.t&&box.t<a.b)))return false;
   boxes.push(box);caption(p,cls,x,y);p.textAt={x,y};return true
  }
  // Choose captions by the current scale, regardless of how we arrived here.
  if(captionLevel(view.k)===0){
   if(inFrame(course,0))place(course,'sun',0,tight?34:41,tight?108:138,32,true);
   return
  }
  const hubs=topics.filter(t=>!(showQuestions&&selectedPoint)&&inFrame(t,-8));
  for(const t of hubs.sort((a,b)=>b.d-a.d)){
   const w=t.title.length*(tight?13:clamp(canvasW*.0122,15,20))+(student?68:tight?22:60);
   const offset=student?student.planets.topicRadius(t)+(tight?21:26):(tight?33:41)*Math.min(1.24,Math.sqrt(view.k));
   if(!place(t,'hub',0,offset,w,38)&&!place(t,'hub',0,-offset,w,38))place(t,'hub',0,offset,w,36,true)
  }
  if(!showPoints&&!hover?.topic)return;
  // Reserve space for the luminous centers and other clickable knowledge points.
  for(const p of [course,...topics,...points]){
   const r=points.includes(p)?(student?.growth?(p===selectedPoint?23:13):8):student&&p!==course?student.planets.topicRadius(p)+4:18;
   boxes.push({l:p.x-r,t:p.y-r,r:p.x+r,b:p.y+r})
  }
  if(showQuestions&&selectedPoint&&$('satellites').checked){
   for(const q of grains)if(q.parent===selectedPoint)
    boxes.push({l:q.x-3,t:q.y-3,r:q.x+3,b:q.y+3})
  }
  function label(n,em,required){
   if(!inFrame(n,-2))return;
   const font=W<=620?13:clamp(canvasW*.012,15,18);
   const w=n.title.length*(em?15:font)+(em?(student?86:26):12),h=em?34:font+11;
   const side=n.x>n.topic.x?1:-1,above=n.y<n.topic.y?-1:1;
   const pad=student?.growth?(em?25:14):9;
   const dy=(em?23:16)*above+pad*above,dx=side*(w*.5+pad);
   const options=[[0,dy],[dx,0],[0,-dy],[-dx,0],[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy]];
   if(frozenLabel?.p===n&&em)return place(n,'point bright',frozenLabel.x-n.x,frozenLabel.y-n.y,w,h,true);
   for(const [x,y] of options)if(place(n,em?'point bright':'point expanded',x,y,w,h))return true;
   if(required)return place(n,em?'point bright':'point',0,dy,w,h,true)
  }
  if(!showPoints){
   label(hover.parent||hover,true,true);
   return
  }
  if(selectedPoint)label(selectedPoint,true,true);
  if(hover?.topic&&hover!==selectedPoint&&!hover.code)label(hover,true,true);
  if($('names').checked){
   if(selectedPoint)for(const n of neighbors)if(n!==hover)label(n,false,false);
   if(showQuestions&&selectedPoint)for(const t of topics){
    if(!inFrame(t,-4))continue;
    const dy=t.y<cy?-32:32,w=t.title.length*13+12;
    if(!place(t,'constellation',0,dy,w,22)&&!place(t,'constellation',0,-dy,w,22))
     place(t,'constellation',(t.x<W/2?-1:1)*(w/2+22),0,w,22,t===hover)
   }
   for(const t of topics){
    // Reveal higher-ranked names first as the spacing between stars grows.
    let limit=showQuestions&&selectedPoint?(tight?1:3):
     t===focus||view.k>=2.1?t.nodes.length:(tight?1:2)+Math.floor((view.k-1.45)*8);
    for(const n of t.ranked){
     if(n===hover||n===selectedPoint||selectedPoint&&neighbors.has(n))continue;
     if(limit>0&&label(n,false,false)){
      if(selectedPoint)captions.get(n).style.opacity=.65;
      limit--
     }
    }
   }
  }
  if(showQuestions&&$('satellites').checked){
   for(const q of grains){
    if(!inFrame(q,-4)||(selectedPoint&&q.parent!==selectedPoint&&q!==hover))continue;
    placeQuestionCaption(q,place,q===hover)
   }
  }
 }
 function arrow(from,b,off,color){
  const a=Math.atan2(b.y-from.y,b.x-from.x);
  ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
  ctx.beginPath();ctx.moveTo(-off,0);ctx.lineTo(-off-7,-3.5);ctx.lineTo(-off-7,3.5);ctx.closePath();
  ctx.fillStyle=color;ctx.fill();ctx.restore()
 }
 // Each column contains nodes at the same prerequisite depth. Reading left to
 // right preserves progression even where a link crosses several columns.
 const ranks=logicRanks(points.map(p=>p.id),graph.edges).map(ids=>ids.map(id=>stars[id]));
 const logicGrid=new Map();
 for(const [col,row] of ranks.entries())for(const [j,p] of row.entries()){
  logicGrid.set(p,{u:(col+.5)/ranks.length-.5,v:(j+.5)/row.length-.5})
 }
 function logicPosition(p){
  const {u,v}=logicGrid.get(p);
  return {x:u*Math.max(910,canvasW)/rx,y:v*Math.max(475,canvasH-151)/ry}
 }
 function drawLogic(){
  const bw=clamp(Math.max(910,canvasW)/ranks.length*view.k-24,104,164);
  const selected=hover||active,near=new Set(selected?incident(selected.id).map(l=>other(l,selected.id)):[]);
  for(const p of points){
   const pos=logicPosition(p);
   p.x=W/2+(pos.x-view.x)*rx*view.k;
   p.y=cy+(pos.y-view.y)*ry*view.k;
   const b=caption(p,'logic-node'+(p===selected?' bright':''),p.x,p.y,bw,selected&&selected!==p&&!near.has(p));
   b.style.setProperty('--c',index[p.id].statusColor||p.color);
  }
  for(const {a,b,kind} of links){
   const hl=selected===a||selected===b;
   const normal=kind==='prerequisite',c=normal?(hl?'#bcdcff':'#88abd9'):kind==='related_to'?'#c49aff':'#ffac82';
   const start={x:a.x+bw/2,y:a.y},end={x:b.x-bw/2,y:b.y};
   const dx=Math.max(16,(end.x-start.x)*.38);
   ctx.globalAlpha=hl?1:selected?.12:normal?.49:1;
   ctx.lineWidth=hl?2:1.15;ctx.strokeStyle=c;
   if(!normal)ctx.setLineDash([5,4]);
   ctx.beginPath();ctx.moveTo(start.x,start.y);
   if(a.x===b.x)ctx.bezierCurveTo(start.x+34,start.y,start.x+34,b.y,start.x,b.y);
   else ctx.bezierCurveTo(start.x+dx,start.y,end.x-dx,end.y,end.x,end.y);
   ctx.stroke();ctx.setLineDash([]);
   if(normal)arrow(start.y===end.y?start:{x:end.x-10,y:end.y},end,1,c)
  }
  ctx.globalAlpha=1;
  for(const p of visible)if(!inFrame(p,100))visible.delete(p)
 }
 const sparks=tag('canvas');sparks.style.cssText='position:absolute;inset:0;pointer-events:none;width:100%;height:100%';
 $('sky').after(sparks);
 const fx=sparks.getContext('2d'),glints=[];
 // Draw only over hit-tested links. A fixed spacing keeps long off-screen paths visible.
 function traceRoutes(now){
  if(flight||student?.motion?.()===false)return;
  fx.save();
  fx.globalCompositeOperation='lighter';
  fx.lineCap='round';
  for(const route of routes){
   const peer=other(route,active.id);
   const distance=Math.hypot(peer.x-active.x,peer.y-active.y);
   if(distance<35)continue;
   const color=route.kind==='prerequisite'?peer.color:route.kind==='related_to'?'#c696ff':'#ffab71';
   const spacing=clamp(distance,155,275);
   for(let d=((now-routeStart)*.13)%spacing;d<distance;d+=spacing){
    if(d<=12)continue;
    const head=relationPoint(route,active,d/distance);
    if(!inFrame(head,32))continue;
    const tail=relationPoint(route,active,Math.max(0,d-30)/distance);
    const glow=fx.createLinearGradient(tail.x,tail.y,head.x,head.y);
    glow.addColorStop(0,rgba(color,0));glow.addColorStop(.8,rgba(color,.75));glow.addColorStop(1,'#fff');
    fx.globalAlpha=clamp(Math.min(d-12,distance-d-5)/23,0,1)*(hover&&hover!==peer ? .38 : .93);
    fx.strokeStyle=glow;fx.lineWidth=hover===peer?3:2;
    fx.beginPath();fx.moveTo(tail.x,tail.y);fx.lineTo(head.x,head.y);fx.stroke();
    haze(fx,head.x,head.y,10,color,.75);
    fx.fillStyle='#fff';fx.beginPath();fx.arc(head.x,head.y,hover===peer?2.7:2,0,tau);fx.fill()
   }
  }
  fx.restore()
 }
 function twinkle(now){
  fx.clearRect(0,0,canvasW,canvasH);
  student?.planets.celebrate(now);
  if(mode!=='sky'||!$('motion').checked)return;
  if(active)return traceRoutes(now);
  for(const {a,b,mid,color,offset,speed} of moving){
   const t=(offset+now*.001*speed)%1,k=1-t;
   const x=k*k*a.x+2*t*k*mid.x+t*t*b.x,y=k*k*a.y+2*t*k*mid.y+t*t*b.y;
   fx.globalAlpha=.64*(flight?.progress??1)*Math.sin(Math.PI*t);
   haze(fx,x,y,4,color,.54);
   fx.fillStyle='#ffffff';fx.beginPath();fx.arc(x,y,.95,0,tau);fx.fill()
  }
  fx.fillStyle='#e5efff';
  for(const {x,y,phase,alpha} of glints){
   fx.globalAlpha=alpha*(.4+.4*Math.sin(now*.0018+phase));
   fx.fillRect(x-.75,y-.75,1.5,1.5)
  }
  fx.globalAlpha=1
 }
 function render(){
  routes.length=0;routeHint.hidden=true;
  background(view,{W,H,rx,ry,canvasW,canvasH,dpr});
  visible.clear();glints.length=0;moving.length=0;
  ctx.clearRect(0,0,canvasW,canvasH);
  if(mode==='sky')drawNetwork();
  if(mode==='logic')drawLogic();
  const guide=routes.length>0&&!flight;
  if(guide&&routeGuide.hidden){
   routeStart=performance.now();
   requestTick()
  }
  routeGuide.hidden=!guide;
  for(const [p,b] of captions)b.hidden=!visible.has(p);
  $('percent').textContent=Math.round(view.k*100)+'%';
  $('minus').disabled=view.k<=minZoom();
  $('plus').disabled=view.k>=maxZoom();
  twinkle(performance.now())
 }
 let frameId=0,flight=null,lastFrame=0,animated=false;
 function tick(now){
  frameId=0;
  if(signal.aborted||document.hidden)return;
  const dt=Math.min(50,now-lastFrame);
  if(flight){
   const {from,to,duration}=flight;
   if(flight.start===null)flight.start=now;
   const t=clamp((now-flight.start)/duration,0,1),s=t*t*(3-2*t);
   flight.progress=s;
   view=flightView(from,to,s);
   if(t===1){view=to;flight=null}
   render()
  }else if(spin&&dt>24){
   rotateView(dt*.000105);render()
  }else if(animated&&dt>(student?.planets.animating?12:37))twinkle(now);
  else {requestTick();return}
  lastFrame=now;requestTick()
 }
 function requestTick(){
  animated=student?.planets.animating||($('motion').checked&&mode==='sky'&&
   (!active||routes.length>0&&student?.motion?.()!==false));
  if(!signal.aborted&&!frameId&&(flight||spin||animated)&&!document.hidden)frameId=requestAnimationFrame(tick)
 }
 function fly(v,instant=false){
  if(reduced||instant||student?.motion?.()===false){flight=null;view=v;render()}
  else {
   flight={from:view,to:v,start:null,duration:active?820:650,progress:0};
   render()
  }
  requestTick()
 }
 let frozenLabel=null;
 function highlight(p){
  if(p===hover||flight||spin||mode==='list')return;
  frozenLabel=p&&visible.has(p)&&p.textAt?{p,...p.textAt}:null;
  hover=p;render()
 }
 // Project once at unit scale from the current angle. Every point, including
 // the selected one, keeps its world coordinates throughout a camera flight.
 function mapPosition(p){
  if(mode==='logic')return logicPosition(p);
  const pt=projector({...view,x:0,y:0,k:1})(p.xy);
  return {x:(pt.x-W/2)/rx,y:(pt.y-cy)/ry}
 }
 function rotateView(azimuth,tilt=0){
  view=rotateCamera(view,(active||focus)?.xy,azimuth,tilt);
 }
 function topicView(topic){
  const pts=topic.nodes.map(mapPosition);
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
  const fitX=(W-Math.min(178,W*.28))/(rx*(r-l)||1);
  const fitY=(H-Math.min(193,H*.35))/(ry*(b-t)||1);
  return {...view,x:(l+r)/2,y:(t+b)/2,k:clamp(Math.min(fitX,fitY),1,maxTopicZoom)}
 }
 function nodeView(p,instant){
  const logic=mode==='logic';
  const minimum=logic?1.18:questionZoom+.2;
  // Stop repeated clicks from zooming in indefinitely. A manually chosen
  // closer view remains intact. Resizing only corrects the camera center.
  const k=instant?view.k:Math.max(view.k,clamp(view.k*(logic?1.08:1.24),minimum,logic?1.55:3.9));
  return {...view,...mapPosition(p),k:clamp(k,minZoom(),maxZoom())}
 }
 function fit(instant=false,restore=null){
  hover=null;frozenLabel=null;
  if(restore)return fly(restore,instant);
  let to=rootView();
  if(active&&mode!=='list')to=nodeView(active,instant);
  else if(mode==='sky'&&focus)to=topicView(focus);
  else if(mode==='logic'&&W<910)to.x=(W-910)/2/rx;
  else to.az=Math.round(view.az/tau)*tau;
  fly(to,instant)
 }
 function resize(animate=false,restore=null){
  const oldW=W,oldCy=cy;
  W=host.clientWidth;H=host.clientHeight;
  if(!W||!H)return;
  const width=student?W:host.parentElement.clientWidth,height=student?H:host.parentElement.clientHeight;
  const density=Math.min(window.devicePixelRatio||1,2);
  host.parentElement.classList.toggle('compact-legend',W<820);
  host.style.setProperty('--scene-width',width+'px');
  host.style.setProperty('--scene-height',height+'px');
  smallView=H<400&&!!active;
  cy=H*(smallView?.5:.49);
  if(canvasW!==width||canvasH!==height||dpr!==density){
   canvasW=width;canvasH=height;dpr=density;
   rx=Math.min(.517*width,.99*height);ry=Math.min((height-(height<460?70:108))*.55,.72*width);
   if(height>width){rx=width*.525;ry=(height-120)*.486}
   scaleCanvas($('space'));scaleCanvas($('sky'));scaleCanvas(sparks)
  }else if(animate&&rx&&ry){
   // The visible center shifts when the reader opens. Cancel this shift
   // on the first frame, then let the camera bring the selected star across.
   view.x+=(W-oldW)/2/rx/view.k;
   view.y+=(cy-oldCy)/ry/view.k
  }
  fit(!animate,restore)
 }

 function local(e){
  const rect=scene.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top}
 }
 function pick(pt,element){
  const target=element.closest('button');
  if(target)for(const [p,b] of captions)if(b===target)return p;
  if(mode!=='sky')return null;
  let winner=null,min=Infinity;
  for(const p of objects){
   if(p.code&&(!$('satellites').checked||view.k<1.55&&p.parent!==active))continue;
   const d=Math.hypot(pt.x-p.x,pt.y-p.y);
   if(p.code&&winner&&!winner.code&&min<=10)continue;
   const hit=p.code?9:p.topic?(student?.growth&&p===active?24:15):student&&p!==course?Math.max(23,student.planets.topicRadius(p)+4):23;
   if(d<hit&&d<min){winner=p;min=d}
  }
  return winner
 }
 const minZoom=()=>mode==='logic'?1:.33;
 const maxZoom=()=>mode==='logic'?2.4:6;
 function halt(){
  flight=null;
  if(spin)setSpin(false)
 }
 function zoom(mult,anchor={x:W/2,y:cy},destination=anchor){
  halt();
  const k=clamp(view.k*mult,minZoom(),maxZoom());
  view=zoomCamera(view,k,anchor,destination,W/2,cy,rx,ry);hover=null;render()
 }
 const pointers=new Map();
 let press=null;
 const separation=()=>{const [a,b]=pointers.values();return Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))};
 const midpoint=()=>{const [a,b]=pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
 scene.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==2)return;
  halt();
  const pt=local(e);
  pointers.set(e.pointerId,pt);
  const pan=e.button===2||e.shiftKey||mode==='logic';
  routeHint.hidden=true;
  let target=e.button===0?pick(pt,e.target):null;
  if(!target&&!pan&&mode==='sky'){
   target=relationTarget(routes,active,pt,e.pointerType==='touch'?12:7)||course;
  }
  press={...pt,target,pan,drag:pointers.size>1};
  scene.setPointerCapture(e.pointerId);
 });
 scene.addEventListener('pointermove',e=>{
  const pt=local(e),prev=pointers.get(e.pointerId);
  if(!prev){
   if(e.pointerType!=='mouse'||pointers.size)return;
   if(spin){spinCursor=pt;return}
   const p=pick(pt,e.target);
   const peer=!p&&mode==='sky'&&relationTarget(routes,active,pt);
   scene.style.cursor=p||peer?'pointer':'grab';
   highlight(p||peer||null);
   routeHint.hidden=!peer||!!flight;
   if(!routeHint.hidden){
    routeHint.textContent='点击跳转 · '+relationHint(active,peer,routes);
    routeHint.style.left=clamp(pt.x,116,W-116)+'px';
    routeHint.style.top=(pt.y<56?pt.y+24:pt.y-45)+'px';
   }
   return
  }
  if(!press)return;
  if(!press.drag&&Math.hypot(press.x-pt.x,press.y-pt.y)<5)return;
  press.drag=true;scene.classList.add('dragging');hover=null;
  if(pointers.size===2){
   const before=separation(),from=midpoint();
   pointers.set(e.pointerId,pt);
   zoom(separation()/before,from,midpoint());return
  }
  const dx=pt.x-prev.x,dy=pt.y-prev.y;
  pointers.set(e.pointerId,pt);
  if(press.pan){view.x-=dx/rx/view.k;view.y-=dy/ry/view.k}
  else rotateView(-dx*.005,dy*.0045);
  render()
 });
 function release(e){
  pointers.delete(e.pointerId);
  if(pointers.size)return;
  scene.classList.remove('dragging');
  const pt=local(e);
  const hit=press&&!press.drag&&e.type==='pointerup'&&e.button===0&&
   Math.hypot(pt.x-press.x,pt.y-press.y)<5&&press.target;
  press=null;
  if(hit)selectObject(hit)
 }
 scene.addEventListener('pointerup',release);
 scene.addEventListener('pointercancel',release);
 scene.addEventListener('lostpointercapture',release);
 scene.oncontextmenu=e=>e.preventDefault();
 scene.onpointerleave=()=>{
  routeHint.hidden=true;
  spinCursor=null;
  if(spin)hover=null;
  else if(!pointers.size)highlight(null)
 };
 scene.addEventListener('wheel',e=>{
  e.preventDefault();zoom(wheelFactor(e),local(e))
 },{passive:false});
 scene.onkeydown=e=>{
  const data={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!data)return;
  e.preventDefault();halt();
  if(mode==='sky'&&!e.shiftKey){
   rotateView(data[0]*.14,data[1]*.075)
  }else{view.x+=data[0]*.13/view.k;view.y+=data[1]*.13/view.k}
  render()
 };
 document.addEventListener('visibilitychange',requestTick,{signal});

 const icon=name=>'<svg class="ic" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
 root.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
 function svgEl(name,attrs={}){
  const el=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const key in attrs)el.setAttribute(key,attrs[key]);
  return el
 }
 const reader=$('detail'),lesson=$('lesson'),query=$('query'),matches=$('matches');
 let trail=[],disposeLesson=null,returnView=null;
 function clearLesson(){
  disposeLesson?.();disposeLesson=null;
  lesson.replaceChildren()
 }
 function setSpin(on){
  spin=on;spinCursor=null;hover=null;
  $('spin').setAttribute('aria-pressed',on);
  $('spin').innerHTML=icon(on?'pause':'play')+'<span>'+(on?'暂停旋转':'自动旋转')+'</span>';
  $('spin').title=on?'暂停旋转':'自动旋转';
  requestTick()
 }
 function update(){
  host.dataset.view=mode;
  $('catalog').hidden=mode!=='list';
  scene.hidden=mode==='list';
  $('utilities').hidden=mode!=='sky';
  $('options').hidden=true;
  $('layers').setAttribute('aria-expanded',false);
  $('legend').hidden=mode!=='logic';
  $('zoom').hidden=mode==='list';
  $('up').hidden=!(focus||active)||mode==='list';
  $('up').innerHTML=icon('return')+(active&&focus?'返回主题':'返回全图');
  for(const b of root.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',mode===b.dataset.mode);
  $('counts').innerHTML=focus&&!active?
   '<b>'+focus.nodes.length+'</b>知识点<i></i><b>'+new Set(focus.nodes.flatMap(p=>index[p.id].question_ids)).size+'</b>关联题目':
   active?'<b>'+index[active.id].question_ids.length+'</b>关联题目<i></i><b>'+incident(active.id).length+'</b>条关系':
   '<b>'+topics.length+'</b>主题<i></i><b>'+points.length+'</b>知识点<i class="edges"></i><b class="edges">'+links.length+'</b><span class="edges">条关系</span>';
  const tips=mode==='sky'?[['pointer','左键旋转'],['drag','右键平移'],['mouse','滚轮缩放']]:
   [['drag','拖动平移'],['mouse','滚轮缩放'],['pointer','点击查看']];
  $('tips').innerHTML=mode==='list'?'':tips.map(([i,s])=>'<span>'+icon(i)+s+'</span>').join('');
  scene.setAttribute('aria-label',mode==='logic'?'拖动平移逻辑图，滚轮缩放，数字 0 复位':
   '单击空白处返回总览，悬停高亮连线查看知识关系，点击切换知识点。左键拖动旋转星图，右键拖动平移，滚轮缩放，方向键旋转，按住 Shift 加方向键平移，数字 0 复位');
  reader.hidden=!active||!!student?.externalReader;
  student?.update(mode,focus,active);
 }
 function navigate(next,topic=null,point=null,restore=null){
  halt();hover=null;clearLesson();
  if(next!==mode){
   view=rootView();returnView=null;trail=[]
  }else if(point&&!active){
   returnView={...view}
  }
  if(active!==point)routeGuide.hidden=true;
  mode=next;focus=topic;active=point;
  if(!point){trail=[];returnView=null}
  update();
  if(active&&!student?.externalReader)openCard();
  if(mode==='list'&&!active)$('catalog').scrollTop=0;
  if(host.clientWidth!==W||host.clientHeight!==H)resize(mode!=='list',restore);
  else fit(mode==='list',restore)
 }
 function selectObject(p){
  if(!p)return;
  if(p===course)return navigate('sky');
  if(p.code)return question(p.code);
  if(!p.topic)return navigate('sky',p===focus&&!active?null:p);
  if(active&&p!==active)trail.push({point:active,camera:{...view}});
  navigate(mode,focus,p)
 }
 function jump(id){
  popup.close();selectObject(stars[id])
 }
 function previous(){
  if(trail.length){
   const last=trail.pop();return navigate(mode,focus,last.point,last.camera)
  }
  navigate(mode,focus,null,returnView)
 }
 function openCard(){
  const p=active,n=index[p.id],t=p.topic,c=stories[p.id]||storyContent[p.id]||{question:n.title,idea:n.summary};
  reader.style.setProperty('--c',t.color);
  $('previous').innerHTML=icon('return')+(trail.length?'返回 '+trail.at(-1).point.title:mode==='sky'?t.title:'返回'+(mode==='list'?'列表':'逻辑图'));
  $('previous').onclick=()=>!trail.length&&mode==='sky'?navigate('sky',t):previous();
  $('name').textContent=p.title;
  const related=incident(p.id),groups=relationGroups(p,related);
  const tabs=['讲解','知识联系 '+related.length,'关联题目 '+n.question_ids.length];
  $('tabs').replaceChildren(...tabs.map((s,i)=>button(s,()=>paint(i))));
  function paint(i){
   clearLesson();
   [...$('tabs').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   if(i===0){
    appendRelationSummary(lesson,groups,p,{tag,button,jump});
    lesson.append(tag('p',c.question,'lead'));
    if(c.walk)walkthrough(lesson,c);
    else disposeLesson=mountNodeVisual(lesson,p.id,tag,svgEl);
    lesson.append(tag('h3','学习要点'),tag('p',c.idea||n.summary));
    if(c.caution)lesson.append(tag('p',c.caution,'hint'));
    if(c.life)lesson.append(tag('h3','联系生活'),tag('p',c.life));
    if(c.check){
     const d=tag('details');
     d.append(tag('summary','想一想　'+c.check),tag('p',c.answer));lesson.append(d)
    }
    const src=tag('div','','source'),row=tag('div','','row');
    if(c.example)lesson.append(tag('p',c.example,'hint'));
    for(const [id] of c.next||[]){
     if(index[id]&&!related.some(l=>other(l,p.id).id===id)){
      lesson.append(button(index[id].title+' ↗',()=>jump(id),'story-link'));
     }
    }
    const readings=student?.readings?.(n);
    if(readings?.length){
     const links=tag('div','','row');
     links.append(tag('small','教材选读'),...readings);src.append(links);
    }
    appendSources(src,n,tag);
    for(const id of n.indicator_ids)row.append(button(mapNames.indicator(id)+' · 指标关系',()=>prereqs(id)));
    src.append(tag('small',mapNames.source(n.source_locator)),row);lesson.append(src)
   }else if(i===1){
    lesson.append(tag('small','按参考解法整理，具体关系待教师复核。'));
    for(const {title,items} of groups){
     lesson.append(tag('h3',title));
     for(const l of items){
      const k=other(l,p.id),box=tag('div','','relation'),row=tag('div','','row');
      const b=button(k.title,()=>jump(k.id));b.style.setProperty('--c',k.color);b.prepend(tag('i','','dot'));b.insertAdjacentHTML('beforeend',icon('next'));
      row.append(...(l.edge.question_ids||[]).map(qButton));
      box.append(b,tag('p',l.edge.rationale),row);
      lesson.append(box)
     }
    }
   }else{
    if(!n.question_ids.length)lesson.append(tag('small','本知识点暂无关联题目。'));
    for(const code of n.question_ids){
     const b=button(mapNames.question(code),()=>question(code),'qrow');
     const parts=n.step_ids.filter(x=>x.startsWith(code)).map(mapNames.step);
     if(parts.length)b.append(tag('span',parts.join(' · ')));
     if(questions[code]&&questions[code]!==mapNames.question(code))b.append(tag('p',questions[code]));
     lesson.append(b)
    }
   }
   lesson.scrollTop=0
  }
  paint(0)
 }
 function buildCatalog(){
  for(const t of topics){
   const section=tag('section'),title=tag('h3',t.title);
   title.prepend(tag('i','','dot'));title.append(tag('small',t.nodes.length+' 个知识点'));
   section.style.setProperty('--c',t.color);section.append(title);
   const chapters=student?.chapters?.(t.nodes.map(p=>index[p.id]));
   if(chapters?.length){
    const links=tag('div','','row');
    links.append(tag('span','教材章节'),...chapters);section.append(links);
   }
   for(const p of t.nodes){
    const n=index[p.id],b=button('',()=>selectObject(p));
    if(student)b.dataset.star=p.id;
    b.append(tag('b',p.title),tag('span',n.summary),tag('small',mapNames.source(n.source_locator)));
    b.insertAdjacentHTML('beforeend',icon('next'));section.append(b)
   }
   $('catalog').append(section)
  }
 }
 function closeSearch(){
  matches.hidden=true;query.value='';
  if($('finder').contains(root.activeElement))root.activeElement.blur()
 }
 function search(){
  const key=query.value.trim().toUpperCase();
  matches.replaceChildren();matches.hidden=false;
  const match=values=>values.join(' ').toUpperCase().includes(key);
  function add(code,name,run,color){
   const b=button('',()=>{closeSearch();run()});
   b.append(tag('b',code),tag('span',name));b.title=name;
   if(color)b.style.setProperty('--c',color);
   matches.append(b)
  }
  if(!key){
   matches.append(tag('small','按主题浏览'));
   for(const t of topics)add(t.symbol,t.title,()=>navigate('sky',t),t.color);
   matches.append(tag('small','试试「去括号」「移项求解集」或「有理数加减」'));
   return
  }
  for(const t of topics)if(match([t.title,t.id]))add('主题',t.title,()=>navigate('sky',t),t.color);
  for(const s of steps)if(match([s.step_id])&&key.includes('P'))add('步骤',mapNames.question(s.question_id)+' · '+mapNames.step(s.step_id),()=>question(s.question_id));
  const qs=codes.filter(id=>match([id,mapNames.question(id),questions[id]]));
  const addQuestion=id=>{
   const title=mapNames.question(id),text=questions[id];
   add('练习',text&&text!==title?title+' · '+text:title,()=>question(id));
  };
  if(qs.includes(key))qs.forEach(addQuestion);
  for(const p of points){
   const n=index[p.id];
   if(match([p.title,p.id,n.summary,n.source_locator,p.topic.title,...n.question_ids,...n.indicator_ids,...n.step_ids,storyContent[p.id]?.question]))add('知识点',p.title,()=>selectObject(p),p.color)
  }
  for(const id of indicators)if(match([id,mapNames.indicator(id)]))add('指标',mapNames.indicator(id),()=>prereqs(id));
  if(!qs.includes(key))qs.forEach(addQuestion);
  if(!matches.childElementCount)matches.append(tag('small','没有找到匹配项，试试知识点名称或题目简称。'));
  matches.scrollTop=0
 }
 query.oninput=query.onfocus=search;
 root.addEventListener('focusin',e=>{
  if(!$('finder').contains(e.target))matches.hidden=true
 },{signal});
 $('finder').onkeydown=e=>{
  const buttons=[...matches.querySelectorAll('button')],i=buttons.indexOf(root.activeElement);
  if(e.key==='Enter'&&e.target===query){e.preventDefault();buttons[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();(buttons[i+(e.key==='ArrowDown'?1:-1)]||query).focus()
  }
 };
 root.addEventListener('pointerdown',e=>{
  if(!$('finder').contains(e.target))closeSearch();
  if(!$('utilities').contains(e.target)){$('options').hidden=true;$('layers').setAttribute('aria-expanded',false)}
 },{signal});

 function help(){
  openPanel('探索数学知识星图',()=>{
   for(const [title,text] of [
    ...($('catalog').querySelector('a.textbook')?[['查阅教材','在列表中点章节名，或点知识点卡片的「教材出处」，在新标签页查看对应的 PDF 页。部分讲解末尾还有「教材选读」，可直接查看法则和例题。']]:[]),
    ...(preview?[['教师预览','点击「学习报告」查看诊断和建议，点击文档图标查看个人作答。预览不读写学生的星伴记录。']]:finals?[['作答核查','点击使用帮助左侧的文档图标核查作答。退出登录请点使用帮助右侧的设置齿轮。']]:[]),
    ...(finals&&studentFactory&&!preview&&!container.hasAttribute('data-teacher')?[['星伴与画像','点开星伴，点击回答的虚线词可深入，选圆点切换对话。点「学习报告」看错题、补充作答前后对比和学习建议。人像按钮可查看个人统计和长期记忆。在右上角「设置」中调整星伴讲解偏好或接入 AI。']]:[]),
    ['从星团到题目','缩远可看到「七年级数学」，逐步放大可依次看到主题、知识点和题目简称。点击主题查看知识点，点击知识点阅读讲解，点击旁边的小星点打开关联题目。同一道题可以出现在多个知识点旁。'],
    ['移动视角','单击空白星空回到总览。选中知识点后，悬停高亮连线可查看知识关系，点击可切换到另一端的知识点。按住左键拖动旋转，右键拖动平移，滚轮缩放。放大后仍可绕选中的主题或知识点旋转。触屏上单指旋转，双指平移或缩放。方向键旋转，按住 Shift 配合拖动或方向键可平移。逻辑图中直接拖动即可平移。按 / 搜索，按 0 复位，按 Esc 返回。'],
    ['读懂关系','选中知识点后，光点从当前星球沿可点击的连线向外移动。悬停查看关系，点击连线跳转到另一端。箭头表示先修顺序，橙色虚线表示易混，紫色虚线表示相关。关闭星尘动效后仍可点击高亮连线。'],
    ['课程范围',topics.length+' 个主题，'+points.length+' 个知识点，'+links.length+' 条关系。教学关系待教师复核。']
   ])body.append(tag('h3',title),tag('p',text));
  })
 }
 const finals=container.id==='star-host';
 const preview=container.hasAttribute('data-preview');
 if(finals){
  $('settings').hidden=preview;
  $('settings').onclick=()=>container.dispatchEvent(new Event('settings'));
  $('audit').hidden=false;
  $('audit').onclick=()=>container.dispatchEvent(new Event('audit'));
  if(studentFactory){
   $('profile').hidden=preview||container.hasAttribute('data-teacher');
   if(!container.hasAttribute('data-teacher')){
    $('studyReport').hidden=false;
    $('studyReport').onclick=()=>window.dispatchEvent(new CustomEvent('kf-report',{detail:{}}));
   }
   $('profile').onclick=()=>window.dispatchEvent(new Event('kf-profile'));
   container.addEventListener('locate',e=>{
    const point=stars[e.detail];
    if(!point)return;
    if(popup.open)popup.close();
    if(mode==='sky')selectObject(point);
    else navigate('sky',null,point);
   },{signal});
  }
 }
 $('help').onclick=help;
 $('pre').onclick=()=>prereqs();
 $('all').hidden=!codes.length;
 $('all').onclick=()=>openPanel('数学题库',()=>{
  for(const t of topics){
   const box=tag('div','','box'),row=tag('div','','row');
   const ids=new Set(t.nodes.flatMap(p=>index[p.id].question_ids));
   row.append(...[...ids].sort().map(qButton));box.append(tag('h3',t.title),row);body.append(box)
  }
 });
 $('fullscreen').onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();else await (finals?document.documentElement:container).requestFullscreen()
  }catch{
   openPanel('全屏浏览',()=>body.append(tag('p','当前窗口不支持网页全屏，可在浏览器中按 F11。')))
  }
 };
 document.addEventListener('fullscreenchange',()=>{
  const on=document.fullscreenElement===(finals?document.documentElement:container);
  $('fullscreen').innerHTML=icon(on?'exit':'full');$('fullscreen').title=on?'退出全屏':'全屏';
  $('fullscreen').setAttribute('aria-label',$('fullscreen').title)
 },{signal});
 $('layers').onclick=()=>{
  $('options').hidden=!$('options').hidden;$('layers').setAttribute('aria-expanded',!$('options').hidden)
 };
 $('motion').checked=!reduced;
 $('options').oninput=()=>{
  hover=null;render();requestTick()
 };
 $('defaultLight').onclick=()=>{
  for(const field of ['radius','intensity'])$(field).value=$(field).defaultValue;
  render()
 };
 $('spin').onclick=()=>setSpin(!spin);
 $('plus').onclick=()=>zoom(1.25);
 $('minus').onclick=()=>zoom(.8);
 $('percent').onclick=()=>zoom(1/view.k);
 $('fit').onclick=()=>navigate(mode);
 $('brand').onclick=()=>navigate('sky');
 $('dismiss').onclick=()=>navigate(mode,focus,null,returnView);
 $('up').onclick=()=>navigate(mode,active?focus:null);
 for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>navigate(b.dataset.mode,null,active);
 root.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(popup.open||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(e.key==='Escape'){
   if(!matches.hidden){e.preventDefault();closeSearch()}
   else if(!$('options').hidden)$('layers').click();
   else if(student?.closeDrawer())return;
   else if(active)previous();
   else navigate(mode);
   return
  }
  if(e.target===query||e.target.tagName==='SELECT')return;
  if(e.key==='/'){e.preventDefault();query.focus()}
  if(e.key==='0')navigate(mode);
  if(mode!=='list'&&e.target.tagName!=='INPUT'){
   if(e.key==='+'||e.key==='=')zoom(1.25);
   if(e.key==='-')zoom(.8)
  }
 },{signal});
 const student=studentFactory?.({
  root,byId,signal,tag,button,icon,openPanel,popup,body,topics,points,index,
  ctx,fx,haze,ring,rgba,inFrame,requestTick,render,reduced,navigate,
  camera:()=>({canvasW,canvasH,view,focus,hover,mode,active})
 });
 buildCatalog();update();resize();
 student?.ready();
 const deepLink=container.dataset.focus;
 if(deepLink){
  const match=points.find(p=>p.id===deepLink||index[p.id].indicator_ids.includes(deepLink));
  if(match)selectObject(match);
 }
 const observeSize=new ResizeObserver(()=>{
  if(signal.aborted)return;
  if(W!==host.clientWidth||H!==host.clientHeight||
    (!student&&(canvasW!==host.parentElement.clientWidth||canvasH!==host.parentElement.clientHeight)))resize()
 });
 observeSize.observe(host);observeSize.observe(host.parentElement);
 return ()=>{
  lifecycle.abort();
  observeSize.disconnect();
  cancelAnimationFrame(frameId);
  clearLesson();
  if(popup.open)popup.close();
 };
}
