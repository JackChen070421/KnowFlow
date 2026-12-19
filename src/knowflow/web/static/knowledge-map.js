import {states as statusStyles,statusFill,statusSwatch,statusGroup} from './charts.js';
import {attachPanelResizer,fitWithin} from './panel-resize.mjs';
import {starTemplate} from './star-template.mjs';
import {mountStars} from './star-map.mjs';

export function mountMap(container,kb,openKnowledge,profile=null,training=null,inlineCss=''){
 if(!kb.curriculum_graph?.nodes?.length){
  container.textContent='本次快照未包含课程图谱，请刷新展示数据。';
  return ()=>{};
 }
 const root=container.shadowRoot||container.attachShadow({mode:'open'});
 root.innerHTML=starTemplate;
 const atlas=root.querySelector('.atlas');
 let unmount;
 function start(){
  if(atlas.parentNode!==root)return;
  atlas.hidden=false;
  unmount=bindMap(container,root,kb,openKnowledge,profile,training);
 }
 if(inlineCss){
  const style=document.createElement('style');style.textContent=inlineCss;root.prepend(style);
  start();
 }else{
  // Shadow styles load asynchronously. Measuring unstyled canvases on a cold
  // load can feed their intrinsic dimensions back into the next resize.
  atlas.hidden=true;
  const sheets=['/knowledge-map.css','/panel-resize.css'];
  if(kb.studentStars)sheets.push('/star-student.css');
  let pending=sheets.length;
  for(const url of sheets){
   const link=document.createElement('link');
   link.onload=()=>{if(--pending===0)start()};
   link.onerror=()=>{
    if(atlas.parentNode===root)root.textContent='星图样式加载失败，请刷新页面重试。';
   };
   link.rel='stylesheet';link.href=url;atlas.before(link);
  }
 }
 return ()=>{unmount?.();root.replaceChildren()};
}

function bindMap(container,root,kb,openKnowledge,profile,training){
 const {materials=[],knowledge=[],curriculum_graph:graph,qmatrix=[]}=kb;
 const $=id=>root.getElementById(id);
 const explorer=root.querySelector('.explorer'),panel=$('detail');
 const resizer=attachPanelResizer(panel,{
  storageKey:'kf.panel.map-explain.width',
  label:'调整讲解面板宽度',
  min:360,
  max:760,
  getWidth:()=>panel.getBoundingClientRect().width,
  maxFor:()=>fitWithin(explorer,240,760),
  setWidth:width=>{
   if(width==null)explorer.style.removeProperty('--kf-panel-width');
   else explorer.style.setProperty('--kf-panel-width',width+'px');
  }
 });
 panel.prepend(resizer.handle);
 const states=new Map((profile?.knowledge_states||[]).map(s=>[s.knowledge_id,s]));
 const materialById=new Map(materials.map(m=>[m.material_id,m]));
 const questions={...kb.questions};
 const nodes=graph.nodes.map(n=>{
  const ids=n.indicator_ids||n.knowledge_ids||[];
  const mapped=qmatrix.filter(q=>ids.includes(q.knowledge_id)&&q.weight>0).map(q=>q.material_id);
  const question_ids=n.question_ids||[...new Set(mapped)];
  for(const id of mapped){
   const item=materialById.get(id);
   if(item)questions[id]=String(item.title||item.name||'').replace(/^[A-Z]+-?\d+[\s·、：:.-]*/i,'').trim();
  }
  return {...n,indicator_ids:ids,question_ids,step_ids:n.step_ids||[]};
 });
 function nodeState(n){
  const observations=n.indicator_ids.map(id=>states.get(id)).filter(Boolean);
  for(const key of ['weak','sparse_poor','insufficient_evidence','unobserved','mixed']){
   const match=observations.find(s=>statusGroup(s.status)===key);
   if(match)return match;
  }
  return observations[0];
 }
 if(profile){
  const style=getComputedStyle(container);
  const legend=$('personal');legend.hidden=false;
  legend.setAttribute('aria-label','个人掌握程度图例');
  const keys=new Set();
  for(const n of nodes){
   const status=nodeState(n)?.status;
   const key=statusGroup(status||'insufficient_evidence');
   keys.add(key);
   const token=statusFill(status||'insufficient_evidence').replace('chart-fill-','--status-fill-');
   const value=style.getPropertyValue(token).trim();
   n.statusColor=/^#[a-f0-9]{6}$/i.test(value)?value:statusStyles[key]?.color;
  }
  for(const key of keys){
   const item=document.createElement('span'),dot=document.createElement('i');
   dot.className=statusSwatch(key);
   item.append(dot,statusStyles[key]?.label||key);legend.append(item);
  }
 }
 function appendSources(src,n,el){
  const url=materialById.get(n.material_id||n.textbook)?.document_url;
  if(url){
   const a=el('a','打开教材 · PDF 第 '+n.pdf_page+' 页 ↗','pdf');
   a.href=url+'#page='+n.pdf_page;a.target='_blank';a.rel='noopener';src.append(a);
  }
  if(!openKnowledge)return;
  for(const id of n.indicator_ids){
   const k=knowledge.find(v=>v.knowledge_id===id);
   if(!k)continue;
   if(profile){
    const s=states.get(id);
    const label=(statusStyles[s?.status]||statusStyles.insufficient_evidence).label;
    src.append(el('p',k.name+'：'+label+' · '+(s?.evidence_count||0)+' 条评分证据'));
    const scores=[];
    for(const scan of training?.scans||[]){
     if(scan.status!=='reviewed'||scan.student_id!==profile.student_id||scan.node_id!==profile.node_id)continue;
     const paper=training?.papers?.find(p=>p.id===scan.paper_id);
     for(const q of paper?.questions||[]){
      const score=scan.scores?.[q.question_id];
      if(q.knowledge_id===id&&Number.isFinite(score))scores.push(score);
     }
    }
    if(scores.length){
     const average=Math.round(scores.reduce((a,b)=>a+b,0)/scores.length*100);
     src.append(el('p','补充训练：'+scores.length+' 题 · 平均得分 '+average+'%'));
    }
   }
   const b=el('button',k.name+' · 学情与材料','story-link');
   b.onclick=()=>openKnowledge(id);
   src.append(b);
  }
 }
 const unmount=mountStars(container,root,{...graph,nodes},questions,kb.stories,appendSources,kb.studentStars);
 return ()=>{unmount();resizer.dispose()};
}
