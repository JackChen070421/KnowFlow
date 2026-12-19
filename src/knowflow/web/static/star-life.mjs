// A shared spherical height field. Receding dust, water, vegetation and clouds use
// the same longitudes, so coastlines stay attached to the rotating terrain.
const tau=Math.PI*2,clip=x=>Math.max(0,Math.min(1,x));
function smooth(x){x=clip(x);return x*x*(3-2*x)}
let atlas;
function terrain(){
 if(atlas)return atlas;
 const size=1024*512,h=new Float32Array(size),weather=new Float32Array(size);
 const relief=new Float32Array(size),lights=new Uint8Array(size);
 let seed=4498;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const field=Float32Array.from({length:65536},rand);
 function noise(x,y,w){
  const u=Math.floor(x),v=Math.floor(y),a=smooth(x-u),b=smooth(y-v);
  const i=u&(w-1),j=(u+1)&(w-1),k=(v&255)<<8,l=((v+1)&255)<<8;
  return (field[k+i]*(1-a)+field[k+j]*a)*(1-b)+(field[l+i]*(1-a)+field[l+j]*a)*b
 }
 function fbm(x,y){
  let sum=0,amp=.52;
  for(let w=8;w<=256;w*=2){
   sum+=amp*noise(x,y,w);x=x*2+3.71;y=y*2+13.11;amp*=.49
  }
  return sum
 }
 for(let j=0;j<512;j++)for(let i=0;i<1024;i++){
  const x=i/128,y=j/128,index=j*1024+i;
  const u=fbm(x+13,y+91),v=fbm(x,y+43);
  const base=fbm(x+.83*u,y+.95*v);
  h[index]=base*.88+.12*fbm(x*3,y*3)+.022*(rand()-.5);
  weather[index]=fbm(x*2+u*1.7+Math.sin(y*6)*.33,y*4+base*1.5+v*.8+29);
  lights[index]=rand()>.84&&base>.496&&base<.55&&u>.48?1:0
 }
 for(let i=1024;i<size-1024;i++){
  relief[i]=Math.max(-.29,Math.min(.32,(h[i-1]+h[i-1024]-h[i+1]-h[i+1024])*2.5))
 }
 return atlas={h,weather,relief,lights}
}

const projections=new Map();
function projection(side){
 if(projections.has(side))return projections.get(side);
 const count=side*side,lon=new Uint16Array(count),row=new Uint32Array(count);
 const sun=new Float32Array(count),rim=new Float32Array(count),glint=new Float32Array(count);
 const edge=new Uint8Array(count),ice=new Float32Array(count);
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  const x=(i+.5)*2/side-1,y=(j+.5)*2/side-1,r=x*x+y*y;
  if(r>=1)continue;
  const z=Math.sqrt(1-r),k=j*side+i;
  const lat=Math.asin(Math.max(-1,Math.min(1,y*.96+x*.28)));
  lon[k]=512+Math.atan2(.96*x-.28*y,z)/tau*1024;
  row[k]=Math.floor(255+lat*161)*1024;
  const light=-.51*x-.67*y+.53*z;
  sun[k]=smooth((light+.135)*.99);
  rim[k]=(1-z)**2.65;
  glint[k]=Math.max(0,-.294*x-.384*y+.875*z)**65;
  edge[k]=255*clip((1-r)*side*.255);
  ice[k]=Math.max(0,Math.abs(lat)-.86)
 }
 const result={lon,row,sun,rim,glint,edge,ice};
 projections.set(side,result);return result
}

// CPU rasterization also works on machines with WebGL disabled.
export function surface(side){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
 const g=canvas.getContext('2d'),frame=g.createImageData(side,side),pixels=frame.data;
 const {lon,row,sun,rim,glint,edge,ice}=projection(side),{h,weather,relief,lights}=terrain();
 function paint(life,fog,phase){
  const offset=Math.floor(phase*1024),cloud=Math.floor(phase*1250);
  const mix=phase*1024-offset,drift=phase*1250-cloud;
  const water=.242+life*.28,leaf=smooth((life-.22)*1.58),air=smooth(life*1.3);
  for(let k=0;k<edge.length;k++){
   if(!edge[k])continue;
   const idx=row[k]+((lon[k]+offset)&1023),next=row[k]+((idx+1)&1023);
   const e=h[idx]+(h[next]-h[idx])*mix,depth=water-e;
   const shade=sun[k],limb=rim[k],slope=relief[idx]+(relief[next]-relief[idx])*mix,polar=clip((ice[k]+e*.35-.4)*7)*air;
   let r,g,b;
   if(depth>0){
    const shoal=clip(1-depth*14),deep=clip(depth*4),reflection=glint[k]*106;
    r=7+shoal*26+reflection;
    g=92+shoal*128-deep*55+reflection;
    b=161+shoal*49-deep*63+reflection
   }else{
    const sand=clip(1+depth*42)*air,high=clip((e-.59)*6),dune=clip((e-.27)*2.9);
    const green=leaf*(1-high*.78)*(1-sand*.87);
    r=166+72*dune-176*green+28*sand;
    g=72+92*dune+green*52+98*sand;
    b=37+63*dune+green*7+66*sand;
    const ridge=clip((e-.685)*12)*leaf;
    r+=ridge*70;g+=ridge*82;b+=ridge*122;
    const rock=1+slope*(1+high);
    r*=rock;g*=rock;b*=rock
   }
   const airIdx=row[k]+((lon[k]+cloud)&1023);
   const cloudiness=weather[airIdx]+(weather[row[k]+((airIdx+1)&1023)]-weather[airIdx])*drift;
   const vapor=clip((cloudiness-.57)*7)*(.15+.78*air);
   const white=Math.max(polar,vapor),mist=fog*(.48+.5*clip((cloudiness-.29)*2.4));
   const power=.084+shade*(.81+.2*life),night=lights[idx]*leaf*clip(1-6*shade)*clip(1-Math.abs(depth)*36);
   const atmosphere=(.023+.72*limb)*(1+shade*.5),spark=glint[k]*18;
   const q=k*4,base=(1-white)*(1-mist)*power;
   const grey=(white*(1-mist)+mist*.58)*power*255+spark;
   pixels[q]=r*base+grey+(248-167*air)*atmosphere+night*243;
   pixels[q+1]=g*base+grey+(118+86*air)*atmosphere+mist*19+night*174;
   pixels[q+2]=b*base+grey+(51+204*air)*atmosphere+mist*46+night*74+9;
   pixels[q+3]=edge[k]
  }
  g.putImageData(frame,0,0);return canvas
 }
 return paint
}

const stamps=new Map();
export function planetStamp(state){
 const key=state.life+'-'+state.fog;
 if(!stamps.has(key))stamps.set(key,surface(80)(state.life,state.fog,.125));
 return stamps.get(key)
}

function halo(g,x,y,r,rgb,opacity){
 const fade=g.createRadialGradient(x,y,0,x,y,r);
 fade.addColorStop(0,'rgba('+rgb+','+opacity+')');fade.addColorStop(1,'rgba('+rgb+',0)');
 g.fillStyle=fade;g.fillRect(x-r,y-r,2*r,2*r)
}
function pulse(g,x,y,r,t){
 if(t<=0||t>=1)return;
 const k=1-(1-t)**3,f=1-t,flash=Math.sin(Math.PI*Math.min(1,t*3))**2;
 g.save();g.translate(x,y);g.globalCompositeOperation='lighter';
 halo(g,0,0,r*1.68,'72,238,255',flash*.28);
 g.lineWidth=2*f;g.strokeStyle='rgba(145,255,245,'+f+')';
 g.beginPath();g.arc(0,0,r*(.98+k*.69),0,tau);g.stroke();
 for(let i=0;i<94;i++){
  const a=i*2.399,d=r*(.96+k*(.11+(i*17%91)/129)),c=Math.cos(a),s=Math.sin(a);
  g.globalAlpha=f*(.4+.6*Math.cos(i*7+t*11)**2);
  g.fillStyle=i%3?'#7affef':'#fff4bc';g.beginPath();g.arc(d*c,d*s,(i%4+1)*.68,0,tau);g.fill()
 }
 g.globalAlpha=flash;g.translate(-r*.7,-r*.67);
 halo(g,0,0,97,'132,248,255',.99);
 g.fillStyle='#f6ffff';g.rotate(-.24);
 for(let j=0;j<4;j++){
  g.beginPath();g.moveTo(-6,0);g.quadraticCurveTo(0,-9,0,j%2?-108:-52);
  g.quadraticCurveTo(0,-9,6,0);g.fill();g.rotate(Math.PI/2)
 }
 g.restore()
}

// Growth finishes once. Keep longitude advancing without restarting the transition.
export function worldFrame(from,to,elapsed,animate){
 const t=animate?smooth((elapsed-420)/2340):1;
 return {
  life:t===1?to.life:from.life+(to.life-from.life)*t,
  fog:t===1?to.fog:from.fog+(to.fog-from.fog)*t,
  phase:.125+(animate?elapsed/119000:0)
 }
}

export function worldView(canvas){
 const g=canvas.getContext('2d'),paint=surface(420);
 canvas.width=canvas.height=760;
 return (from,to,elapsed,animate=true)=>{
  const {life,fog,phase}=worldFrame(from,to,elapsed,animate);
  const r=187+life*49,orb=paint(life,fog,phase);
  g.clearRect(0,0,760,760);
  g.save();g.translate(380,380);
  const tint=fog>.62?'159,175,231':life>.55?'74,227,255':'252,142,80';
  halo(g,0,0,r*1.62,tint,.28);
  g.save();g.rotate(-.29);g.strokeStyle='rgba(190,223,255,.22)';g.lineWidth=1.2;
  g.beginPath();g.ellipse(0,0,r*1.44,r*.44,0,Math.PI,tau);g.stroke();g.restore();
  g.shadowColor='rgba('+tint+',.86)';g.shadowBlur=15+life*10;
  g.drawImage(orb,-r,-r,r*2,r*2);g.shadowBlur=0;
  g.beginPath();g.arc(0,0,r-1,0,tau);g.lineWidth=1.6;g.strokeStyle='rgba('+tint+',.76)';g.stroke();
  g.save();g.rotate(-.29);
  g.beginPath();g.ellipse(0,0,r*1.44,r*.44,0,0,Math.PI);
  g.strokeStyle='rgba(184,230,255,.38)';g.lineWidth=1.4;g.stroke();
  const a=.36+elapsed/2900;
  g.globalAlpha=.25+.75*smooth(Math.sin(a)*5);
  halo(g,Math.cos(a)*r*1.44,Math.sin(a)*r*.44,13,'211,244,255',.84);
  g.restore();
  if(animate&&to.life>from.life)pulse(g,0,0,r,(elapsed-1930)/1490);
  g.restore()
 }
}
