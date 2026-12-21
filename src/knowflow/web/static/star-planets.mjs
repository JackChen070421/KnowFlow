import {planetStamp} from './star-life.mjs';

const tau=Math.PI*2,clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function generator(seed){
 return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
// Each globe is shaded on a sphere, including the limb and high-altitude bands.
// Render once at display-independent resolution and reuse during camera flights.
export function sphereTexture(which){
 const c=document.createElement('canvas'),s=192,g=c.getContext('2d');
 c.width=c.height=s;
 const image=g.createImageData(s,s),bytes=image.data;
 const rand=generator(13783+which*111),noiseTable=Float32Array.from({length:65536},rand);
 const val=(x,y)=>noiseTable[(x&255)+((y&255)<<8)];
 const smooth=f=>f*f*(3-2*f);
 const mix=(a,b,t)=>a+(b-a)*t;
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j);
  return mix(mix(val(i,j),val(i+1,j),a),mix(val(i,j+1),val(i+1,j+1),a),b)
 }
 function fbm(u,v,oct=5){
  let gain=.51,a=0;
  for(let i=0;i<oct;i++){
   a+=gain*noise(u,v);
   const t=u;u=1.64*u-1.21*v+13;v=1.21*t+1.64*v+27;gain*=.51
  }
  return a
 }
 const gradients=[
  [[9,32,98],[15,87,185],[45,176,249],[158,232,255],[247,255,255]],
  [[48,18,113],[106,57,203],[163,119,254],[223,176,255],[255,246,250]],
  [[97,32,35],[191,71,33],[251,138,63],[255,197,118],[255,246,213]],
  [[1,49,78],[4,114,122],[18,201,181],[126,247,211],[230,255,252]]
 ][which];
 for(let j=0;j<s;j++)for(let i=0;i<s;i++){
  const x=(i+.5)*2/s-1,y=(j+.5)*2/s-1,r=x*x+y*y;
  if(r>1)continue;
  const z=Math.sqrt(1-r);
  const light=-.52*x-.7*y+.51*z,day=smooth(clamp((light+.12)/.98,0,1));
  const sign=which===0||which===2?-1:1;
  const lat=Math.asin(clamp(y*.944+sign*x*.33-.052*z,-1,1)),lon=Math.atan2(x*.944-sign*y*.33,z+.001);
  const u=lon*1.6+which*21,v=lat*3,swirl=fbm(u*1.2,v*1.4);
  let albedo;
  if(which===0||which===3){
   const land=fbm(u*2+swirl*2.8,v*1.48+swirl*3,6);
   const cloud=fbm(u*3+land*3,v*4+swirl*4,5);
   albedo=(which===0?.09:.12)+land*.54+.17*Math.tanh((land-.54)*14)+Math.max(0,cloud-.46)*1.52;
   albedo+=Math.max(0,Math.abs(lat)-.92)*1.1;
  }else{
   const h=lat*8+swirl*1.36+.2*Math.sin(lon*4+lat*8);
   const band=noise(u*.33+swirl,h*2.7);
   albedo=.43+.22*Math.sin(h*2.8)+.12*Math.sin(h*6.8+swirl*3)+.31*(band-.36)+.18*(fbm(u*5,h*5)-.48);
  }
  const value=clamp(albedo*4+rand()*.1,0,3.999),k=Math.floor(value);
  const rim=(1-z)**2.4,shine=Math.max(0,light)**9;
  for(let channel=0;channel<3;channel++){
   const color=mix(gradients[k][channel],gradients[k+1][channel],value-k);
   const air=gradients[3][channel];
   bytes[(j*s+i)*4+channel]=color*(.086+day*1.02)+air*(.092+.68*rim)+shine*46+rim*day*112;
  }
  bytes[(j*s+i)*4+3]=255*clamp((1-r)*s*.28,0,1)
 }
 g.putImageData(image,0,0);
 return c
}
export function createGlobePainter(rgba){
 const globes=[];
 function planetRing(g,x,y,r,color,front,tilt){
  g.save();g.translate(x,y);g.rotate(tilt);
  for(const [scale,alpha,width] of [[1.40,.42,.022],[1.53,.61,.115],[1.66,.82,.02],[1.73,.36,.045],[1.91,.58,.014]]){
   g.beginPath();g.ellipse(0,0,r*scale,r*.267*scale,0,front?0:Math.PI,front?Math.PI:tau);
   g.lineWidth=Math.max(.35,r*width);g.strokeStyle=rgba(color,front?alpha:alpha*.55);g.stroke()
  }
  g.restore()
 }
 return function globe(g,x,y,r,which,tint,roll,light=1){
  g.save();g.globalAlpha*=light;
  const belt=which===1||which===2;
  if(belt)planetRing(g,x,y,r,tint,false,roll);
  globes[which]??=sphereTexture(which);
  g.drawImage(globes[which],x-r,y-r,2*r,2*r);
  g.strokeStyle=rgba(tint,.6);g.lineWidth=.65;
  g.beginPath();g.arc(x,y,r,0,tau);g.stroke();
  if(belt)planetRing(g,x,y,r,tint,true,roll);
  g.restore()
 }
}

export function createPlanets({topics,ctx,fx,haze,ring,rgba,inFrame,camera,score,learned,reduced,requestTick,growth,byId}){
const globe=createGlobePainter(rgba);
function topicRadius(p){
 const {canvasW,canvasH,view}=camera();
 const factor=clamp(Math.min(canvasW/945,canvasH/585),.72,1.24);
 return (14+26*(score(p)/100)**2)*factor*clamp(view.k**.22,.8,1.26)*p.d
}
function paintPlanet(t,alpha,lum){
 const {hover,focus,view}=camera();
 const i=Number(t.id.slice(1)),r=topicRadius(t),v=score(t)/100;
 if(!inFrame(t,r*3))return;
 const {x,y,color}=t;
 ctx.save();
 ctx.globalAlpha=alpha;
 haze(ctx,x,y,r*3.25,color,(.11+v*v*.37)*lum);
 haze(ctx,x,y,r*1.4,color,.68*v*lum);
 ctx.fillStyle='#060b1d';ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
 globe(ctx,x,y,r,i,color,(i===1?-.36:.28)+.23*Math.sin(view.az),(.32+.68*v)*Math.min(1,lum*1.24));
 if(t===hover||t===focus)ring(x,y,r+6,color,.44,1,0,.82);
 ctx.restore()
}
function paintStar(n,size,lum,alpha,selected,neighbor){
 const {hover}=camera();
 const state=growth?.current.get(n);
 if(state){
  const {x,y}=n,{life,fog,color}=state;
  const r=(7.6+life*3.1)*size*n.d*(selected?1.68:1);
  if(!inFrame(n,r*4))return;
  ctx.save();ctx.globalAlpha=alpha;
  haze(ctx,x,y,r*3.5,color,(.12+.34*life)*lum);
  ctx.globalAlpha=alpha*clamp((.72+.28*life)*lum*1.35,.46,1);
  ctx.drawImage(planetStamp(state),x-r,y-r,2*r,2*r);
  ctx.globalAlpha=alpha;
  ring(x,y,r,color,.68,1,0,.88);
  if(fog>.6){
   ctx.setLineDash([2,3]);ring(x,y,r+3,color,.63,1,0,1);ctx.setLineDash([])
  }
  if(selected||neighbor||hover===n)ring(x,y,r+6,n.color,.87,1,0,1);
  if(state.corrected&&state.key==='alive'){
   const a=reduced||!byId('motion').checked?0:.22;
   flareShape(ctx,x+r*.74,y-r*.72,r*.65,a)
  }
  ctx.restore();return
 }
 const on=learned(n),v=Math.max(on?.8:0,score(n)/100);
 const r=(1.86+v*v*3.8+(on?.72:0))*size*n.d*(selected?1.32:1);
 if(!inFrame(n,50))return;
 const {x,y}=n,color=n.statusColor||n.color;
 ctx.save();ctx.globalAlpha=alpha;
 if(selected||neighbor||hover===n)ring(x,y,r+5,color,selected||hover===n?.88:.54,1,0,.88);
 if(on)haze(ctx,x,y,r*4.5,color,(.15+.38*v)*lum);
 ctx.globalAlpha=alpha*clamp((.25+v*.7+(on?.21:0))*lum*1.14,.19,1);
 const fill=ctx.createRadialGradient(x-r*.28,y-r*.32,0,x,y,r);
 fill.addColorStop(0,on?'#fff':v>=.5?'#d3eeff':rgba(color,.65));
 fill.addColorStop(.32,on?'#eafaff':rgba(color,v>=.5?.98:.48));
 fill.addColorStop(.67,on?color:rgba(color,v>=.5?.54:.19));
 fill.addColorStop(1,on?rgba(color,.45):'#0b1532');
 ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
 ring(x,y,r,color,on?.6:.88,1,0,.88);
 if(v>.92){
  ctx.globalAlpha*=.46;
  flareShape(ctx,x,y,r*2.1,.28)
 }
 ctx.restore()
}
function flareShape(g,x,y,r,rotation){
 g.save();g.translate(x,y);g.rotate(rotation);g.beginPath();g.moveTo(0,-r);
 for(let j=0;j<4;j++){
  g.bezierCurveTo(r*.038,-r*.06,r*.06,-r*.038,r,0);g.rotate(Math.PI/2)
 }
 g.fillStyle='#ffffff';g.fill();g.restore()
}
// A single local flare, then a pulse travels along the existing topic branch.
let burst=null;
function lightUp(p){
 if(reduced||!byId('motion').checked||camera().mode!=='sky')return;
 burst={p,start:performance.now()};
 requestTick()
}
function celebrate(now){
 if(!burst)return;
 const {mode,view}=camera();
 const {p,start}=burst,t=(now-start)/1550;
 if(t>=1||mode!=='sky'){burst=null;return}
 const x=p.x,y=p.y,h=p.topic,color=p.color;
 if(t<0)return;
 const u=clamp(t*1.78,0,1),fade=(1-u)**1.6;
 const peak=Math.sin(Math.PI*Math.min(1,Math.pow(u,.74)))**3;
 fx.save();fx.globalCompositeOperation='lighter';
 haze(fx,x,y,26+peak*55,color,peak*.45);
 fx.globalAlpha=peak;
 haze(fx,x,y,21,'#edffff',.90);
 flareShape(fx,x,y,10+peak*34,.14+t*.66);
 fx.globalAlpha=peak*.68;
 flareShape(fx,x,y,6+peak*15,.14+t*.66+Math.PI/4);
 fx.globalAlpha=fade*.9;fx.lineWidth=1.15;fx.strokeStyle=color;
 fx.beginPath();fx.arc(x,y,5+64*(1-(1-u)**2),0,tau);fx.stroke();
 for(let i=0;i<19;i++){
  const a=i*2.399+1.4,rad=7+(27+(i*23)%54)*(1-(1-u)**3);
  const dx=Math.cos(a),dy=Math.sin(a);
  fx.globalAlpha=fade*.9;fx.fillStyle=i%2?color:'#ffffff';
  fx.beginPath();fx.arc(x+dx*rad,y+dy*rad,(i%3+1)*.68,0,tau);fx.fill()
 }
 if(t>.14&&t<.62){
  const a=(t-.14)/.48,k=1-a,dx=x-h.x,dy=y-h.y;
  const px=k*x+a*h.x+2*a*k*dy*.21,py=k*y+a*h.y-2*a*k*dx*.21;
  fx.globalAlpha=Math.sin(a*Math.PI);
  haze(fx,px,py,12,color,.88);flareShape(fx,px,py,5,.3)
 }
 if(t>.5){
  const k=(t-.5)*2,f=Math.sin(k*Math.PI)**2,r=topicRadius(h);
  fx.globalCompositeOperation='source-over';fx.globalAlpha=f;
  globe(fx,h.x,h.y,r*(1+f*.095),Number(h.id.slice(1)),color,(h.id==='T01'?-.36:.28)+.23*Math.sin(view.az));
  fx.globalCompositeOperation='lighter';fx.globalAlpha=f*.64;
  haze(fx,h.x,h.y,r*2.35,color,.52);fx.lineWidth=1.2;fx.strokeStyle=color;
  fx.beginPath();fx.arc(h.x,h.y,r+32*k,0,tau);fx.stroke()
 }
 fx.restore()
}
return {topicRadius,paintPlanet,paintStar,lightUp,celebrate,get animating(){return !!burst}};
}
