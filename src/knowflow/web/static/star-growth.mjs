import {worldView} from './star-life.mjs';

// Map an observed operation to its most specific teaching node. A shared indicator
// alone (or a low score on a multi-step question) must never condemn its siblings.
const skills={
 model:1,unit:1,like:4,combine:4,bracket:5,distribute:5,copy:6,explain:7,
 transfer:10,denominator:10,check:10,back:12,check_system:12,substitute:13,
 eliminate:14,system:15,check_model:15,flip:17,positive:17,negate:17,numberline:19,
 join:20,endpoint:20,constraint:21,meaning:21,addition:22,minus:23,
 product:25,quotient:26,power:27,precedence:28
};
export const origin=skill=>'C-'+String(skills[skill]).padStart(3,'0');
const states={
 unknown:['未观测',.15,.97,'#b3c3e3'],mist:['薄雾',.37,.73,'#bed0ff'],
 dry:['荒漠',.02,.04,'#ffb278'],bud:['萌芽',.57,.16,'#f2d888'],
 blue:['绿洲',.76,.05,'#65dcff'],alive:['繁盛',1,0,'#78f7bd']
};
export function ecology(node,stage={},hasScore=false){
 const steps=Object.entries(stage).filter(([key,s])=>
  origin(key)===node.node_id&&node.indicator_ids.includes(s.root)).map(([,s])=>s);
 const ids=[...new Set(steps.flatMap(s=>s.ids))];
 const errors=new Set(steps.flatMap(s=>s.paths.map(e=>e.record))).size;
 const has=c=>steps.some(s=>s.category===c);
 const corrected=has('已改正');
 let key,reason;
 if(!ids.length){
  key=hasScore?'mist':'unknown';
  reason=hasScore?'有关联题评分，还不能单独判断这一步。':'还没有可独立判断的操作记录。';
 }else if(has('持续存在')||steps.some(s=>s.category==='待核实'&&s.paths.length>=2)){
  key='dry';reason=has('持续存在')?'同类错误持续存在，建议先核对出错步骤。':'多次出现同类错误，仍需核实。';
 }else if(ids.length<2){
  key='mist';reason='只有一次直接观察，还需要另一份证据。';
 }else if(has('待核实')||has('偶发')||has('无法判断')){
  key='bud';reason='还有偶发错误或待核实的操作，可以再试一道题。';
 }else if(corrected||ids.length>=3){
  key='alive';reason=corrected?'较早测验中重复出错，最近一次测验里至少两次正确完成该操作。':'至少三份直接记录中未发现该操作的问题。';
 }else{
  key='blue';reason='已有两份直接记录，继续观察能否稳定完成。';
 }
 const [label,life,fog,color]=states[key];
 return {key,label,life,fog,color,reason,ids,errors,corrected,steps,
  categories:[...new Set(steps.map(s=>s.category))]};
}

export function traceRoots(node,stage,index){
 const paths=[];
 for(const [skill,step] of Object.entries(stage)){
  const id=origin(skill);
  if(id===node.node_id||step.category==='已改正'||!index[id]?.indicator_ids.includes(step.root))continue;
  for(const path of step.paths){
   if(!node.question_ids.includes(path.question)||!node.indicator_ids.includes(path.target))continue;
   paths.push({...path,id});
  }
 }
 return paths
}

export function createGrowth(ui,source){
 const {points,index,openPanel,popup,body,button,tag,signal,navigate,reduced,byId:$}=ui;
 const {first,formal,combined}=source.history;
 const evaluation=source.dataset_id==='finals-eval';
 const statesFor=(p,stage)=>ecology(index[p.id],stage,
  stage!==first&&index[p.id].question_ids.some(id=>source.items[id]?.count));
 const current=new Map(points.map(p=>[p,statesFor(p,formal)]));
 const roots=new Map(points.map(p=>[p,traceRoots(index[p.id],formal,index)]));
 const favorite=points.find(p=>current.get(p).corrected&&current.get(p).key==='alive')
  ||points.find(p=>current.get(p).key==='alive')||points.find(p=>current.get(p).ids.length)||points[0];
 function jump(p){
  popup.close();navigate('sky',p.topic,p)
 }
 function open(p=favorite){
  openPanel('星球生长',()=>{
   const state=current.get(p),prior=statesFor(p,first),extra=combined&&statesFor(p,combined);
   const stages=[['N01',prior],['正式测验',state]];
   if(extra)stages.push([evaluation?'含日常练习':'含 N03',extra]);
   const grid=tag('div','','growth'),sky=tag('div','','world'),panel=tag('div','','fieldnotes');
   const canvas=tag('canvas'),counter=tag('span','','planet-tag'),track=tag('div','','track-time');
   const still=reduced||!$('motion').checked;
   const draw=worldView(canvas);
   canvas.setAttribute('role','img');
   sky.append(canvas,counter,track);
   const subject=tag('div',p.topic.title+'   /   '+p.id,'subject');
   const name=tag('h2',p.title),timeline=tag('div','','stage-picker'),details=tag('div','','reading');
   const tools=tag('div','','planet-actions');
   const focus=button('在星图中定位',()=>jump(p));
   tools.append(focus);
   panel.append(subject,name,timeline,details,tools);
   grid.append(sky,panel);body.append(grid);
   let at=-1,frame=0;
   function stop(){cancelAnimationFrame(frame);frame=0}
   function start(opening){
    stop();
    const end=stages[at][1],previous=stages[Math.max(0,at-1)][1];
    // Opening animation is illustrative. Stage labels and evidence always use the measured state.
    const [label,life,fog]=states.dry;
    const begin=opening&&end.key==='alive'?{label,life,fog}:previous;
    const transition=!still&&at>0&&(begin.life!==end.life||begin.fog!==end.fog);
    const spin=!still&&end.key==='alive';
    track.hidden=!transition;
    counter.textContent=transition?begin.label+'  →  '+end.label:end.label;
    const startAt=performance.now();
    let last=-100;
    function paint(now){
     if(signal.aborted||!popup.open||!canvas.isConnected)return;
     const elapsed=Math.max(0,now-startAt);
     const growing=transition&&elapsed<3800;
     if(elapsed-last>=(growing?33:60)||!growing&&!track.hidden){
      last=elapsed;
      draw(transition?begin:end,end,elapsed,transition||spin);
      if(growing)track.style.setProperty('--time',100*elapsed/3800+'%');
      else if(!track.hidden){
       track.hidden=true;
       counter.textContent=end.label;
      }
     }
     if(growing||spin)frame=requestAnimationFrame(paint)
    }
    frame=requestAnimationFrame(paint)
   }
   function show(i){
    if(i===at)return;
    const opening=at===-1;
    at=i;
    const [label,s]=stages[i],prev=stages[i-1]?.[1];
    grid.style.setProperty('--eco',s.color);
    canvas.setAttribute('aria-label',p.title+' · '+label+' · '+s.label);
    [...timeline.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    details.replaceChildren();
    const header=tag('div','','habitat');
    header.append(tag('strong',s.label),tag('span',s.categories.join(' · ')||'证据不足'));
    details.append(header,tag('p',s.reason));
    if(s.ids.length)details.append(tag('div',s.ids.length+' 份直接记录   ·   '+s.errors+' 份含该步错误','tally'));
    if(prev){
     const added=s.ids.filter(id=>!prev.ids.includes(id));
     const delta=i===2?'补充核查':'加入 N02';
     details.append(tag('p',delta+' · '+(added.length?'新增 '+added.length+' 份直接记录':'没有新增直接记录')+
      (i===2?'。仅复核判断，不改变正式成绩。':''),'delta'));
    }
    if(s.ids.length){
     const evidence=tag('details');
     evidence.append(tag('summary','查看依据记录'),tag('p',s.ids.join('、')));
     details.append(evidence)
    }
    for(const path of traceRoots(index[p.id],[first,formal,combined][i],index).slice(0,2)){
     const root=points.find(v=>v.id===path.id);
     details.append(button(path.question+' · '+path.record+'  →  '+root.title,()=>jump(root),'trace-to'))
    }
    start(opening)
   }
   stages.forEach(([label],i)=>timeline.append(button(label,()=>show(i))));
   if(!extra)timeline.title=evaluation?'暂无有效日常练习':'暂无可纳入的 N03 补充作答';
   show(1);
   popup.addEventListener('close',stop,{once:true,signal});
  })
 }
 return {open,current,roots,favorite}
}
