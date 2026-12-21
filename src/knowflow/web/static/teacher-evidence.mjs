import {mountMap} from './knowledge-map.js';
import {finalsCourse} from './star-curriculum.mjs';
import {createPlanets} from './star-planets.mjs';

export const concepts=finalsCourse().curriculum_graph.nodes;
export const concept=id=>concepts.find(n=>n.node_id===id);
export const title=id=>concept(id)?.title||'关联待核';
export const pct=rate=>rate==null?'—':Number((rate*100).toFixed(1))+'%';
export function tag(name,text='',cls=''){
 const e=document.createElement(name);e.className=cls;e.textContent=text;return e;
}
export function btn(text,fn,cls='link'){
 const b=tag('button',text,cls);b.type='button';b.onclick=fn;return b;
}
export function box(cls,...children){
 const el=tag('div','',cls);el.append(...children);return el;
}
export const small=t=>tag('small',t);
const unique=ids=>[...new Set(ids)];
const locationFor=(r,signal,fallback)=>{
 if(!signal||!r)return fallback;
 const nodes=concepts.filter(n=>n.step_ids.includes(signal.point));
 return nodes.find(n=>n.node_id==='C-018')?.node_id||
  nodes.find(n=>n.node_id==='C-010')?.node_id||fallback;
};
export function chain(issue,data){
 const result=[],refs=issue.error_ids;
 const step=(label,note,ids,focus)=>result.push({label,note,ids:unique(ids),focus});
 if(refs.length){
  const r=data.refs.find(a=>a.record_id===refs[0]);
  const signal=data.signals.find(o=>o.skill===issue.skill&&o.record===refs[0]);
  step('发现问题',issue.label,[refs[0]],locationFor(r,signal,issue.focus));
 }
 if(refs.length>1||issue.correct_ids.length){
  step('核对同类操作',`${issue.distinct_items} 道不同题 · ${issue.opportunities} 次观察，${issue.errors} 次出错。重做单列。`,
   [...refs.slice(1),...issue.correct_ids],issue.focus)
 }
 if(issue.hint_ids.length||issue.context_ids.length){
  step('检查证据缺口','这些记录只提供疑点或背景，不能判定该步骤出错。',[...issue.hint_ids,...issue.context_ids],issue.focus)
 }
 if(issue.support_ids.length){
  const other={flip:'C-026',quotient:'C-017',bracket:'C-010',transfer:'C-005',
   join:'C-017',distribute:'C-004',product:'C-023'}[issue.skill];
  step('排查其他解释',issue.alternative,issue.support_ids,other||issue.focus);
 }
 if(issue.focus)step('定位知识点',title(issue.focus)+' · '+issue.action,[],issue.focus);
 if(!result.length)step('待复核',issue.explanation,issue.evidence_ids,null);
 return result;
}

// Mount the same celestial renderer without the student's quiz, rank or journal.
export function personalSky(host,data,onSelect,motion){
 const course=finalsCourse();
 const seen=new Set(data.signals.filter(o=>['error','correct'].includes(o.verdict)).map(o=>o.focus));
 const errors=new Set(data.signals.filter(o=>o.verdict==='error').map(o=>o.focus));
 let ready=false,requested=null,program=false,current=null;
 course.studentStars=ui=>{
  const {root}=ui;
  const css=tag('style','header{display:none!important}.shell{--header:0px!important}main.explorer{height:100%!important}.atlas{border-radius:0}#detail{display:none!important}');
  root.append(css);
  const lit=n=>seen.has(n.id);
  const planets=createPlanets({...ui,score:n=>n.topic?(lit(n)?85:22):65,learned:lit,growth:null});
  return {
   externalReader:true,planets,lit,motion,closeDrawer:()=>false,
   ready(){ready=true;if(requested)queueMicrotask(()=>locate(requested))},
   caption(el,p){
    if(errors.has(p.id))el.append(tag('span',' ·','warm'));
    el.title=p.title+(seen.has(p.id)?' · 有直接观察':'');
   },
   update(mode,focus,active){
    if(!ready||program||(active?.id||null)===requested)return;
    current=requested=active?.id||null;
    onSelect(requested);
   },
   satellite(q){return data.refs.some(r=>r.material_id===q.code)?'#89e6ee':null}
  };
 };
 const dispose=mountMap(host,course);
 function locate(id){
  if(current===id)return;
  requested=id;
  if(!id||!ready)return;
  current=id;program=true;
  try{host.dispatchEvent(new CustomEvent('locate',{detail:id}))}finally{program=false}
 }
 return {locate,dispose};
}

export function answerCard(r,issue=null){
 const card=box('answer',tag('strong',r.node_id+' · '+r.material_id+'　'+r.score+'/'+r.possible),tag('p',r.question));
 const marked=new Set(r.observations.filter(o=>issue?o.skill===issue:o.verdict==='error').map(o=>o.line));
 if(r.lines.length){
  r.lines.forEach((line,i)=>card.append(tag('div',line,'work'+(marked.has(i+1)?' mark':''))));
 }else card.append(small('没有可核查的过程行'));
 if(r.answer)card.append(tag('p','作答　'+r.answer));
 if(r.process){
  const detail=tag('details');detail.append(tag('summary','原始解答过程'),tag('pre',r.process));card.append(detail);
 }
 for(const point of r.scores){
  const id=point.point_id;
  const type=r.direct.includes(id)?'直接错误':r.carried.includes(id)?'连带失分':r.review.includes(id)?'待核':'';
  card.append(tag('div',id+' · '+point.score+' 分　'+type,type?'warm':'muted'));
 }
 for(const [id,note] of Object.entries(r.review_notes||{})){
  card.append(tag('p',id+' · '+note.reason),tag('p',note.action),small('教材依据　'+note.basis));
 }
 if(r.carried.length)card.append(tag('p','后续扣分受前一步影响，不重复计作独立错误。'));
 for(const o of r.observations){
  const label={correct:'符合',error:'出错',indirect:'待核',unresolved:'未定位'}[o.verdict];
  card.append(tag('p',`${o.line?'第 '+o.line+' 行':o.point_id} · ${label}　${o.reason}`,o.verdict==='error'?'warm':'muted'));
 }
 card.append(small('记录 '+r.record_id+(r.repeat_of?' · 重做，前次 '+r.repeat_of:'')));
 return card;
}
export function statsCard(data){
 const rate=tag('div',pct(data.overall.rate),'rate');
 rate.style.setProperty('--portion',(data.overall.rate||0)*100+'%');
 const card=box('card',box('metric',rate,box('',small(data.stage==='first'?'N01 得分率':'正式得分率'),tag('h2',data.overall.records+' 份有效作答'),small(data.overall.possible?data.overall.score+' / '+data.overall.possible+' 分':'暂无评分'))));
 const labels=['有理数的运算','代数式与整式','方程与方程组','不等式与不等式组'];
 labels.forEach((s,i)=>{
  const m=data.themes['T0'+i],track=tag('i'),fill=tag('b');
  fill.style.background=['#54c6ff','#b28aff','#ffac70','#48e5c1'][i];fill.style.width=(m.rate||0)*100+'%';track.append(fill);
  const row=box('stat',tag('span',s),track,tag('span',pct(m.rate)));row.title=m.records+' 份有效作答';card.append(row)
 });
 return card
}
export function summarize(data){
 const leading=data.issues.find(i=>i.errors);
 const correct=data.signals.find(s=>s.focus&&s.verdict==='correct'&&!data.signals.some(other=>other.skill===s.skill&&other.verdict==='error'));
 const good=correct?`在「${title(correct.focus)}」有正确操作记录。`:'';
 if(leading)return good+leading.label+'，'+leading.opportunities+' 次观察中错 '+leading.errors+' 次。'+leading.action+'。';
 if(!data.refs.length)return '当前阶段暂无有效作答。缺测学生不按零分计算。';
 return good+(data.issues.length?'仍有步骤缺少直接证据，建议先逐题核查。':'当前记录未发现明确的操作错误，未观察的知识点暂不判断。')
}

export function matchingIds(groups,skills){
 return unique(groups.filter(g=>skills.includes(g.skill)).flatMap(g=>g.ids));
}

// A related question can lead to a reading, never to a diagnosis by itself.
export function readings(refs,ids){
 const items=new Set(refs.filter(r=>ids.includes(r.record_id)).map(r=>r.material_id));
 return concepts.filter(c=>c.question_ids.some(id=>items.has(id)));
}

export function addBranch(parent,next){
 const existing=parent.children.find(c=>c.key===next.key);
 if(existing)return existing;
 const child={...next,children:[]};
 parent.children.push(child);
 return child
}

// A long-running M0–M2 server can serve new static files before its Python
// process restarts. Only fall back for the old route, never for access denials.
export async function comparisonGroups(api,ids,scope,signal){
 try{
  const result=await api('groups',scope,signal);
  if(!Array.isArray(result.groups))throw Error('未能读取共性错因，请重试。');
  return result.groups;
 }catch(error){
  if(error.status!==403||error.message!=='决赛数据只读模式。')throw error;
 }
 const groups=new Map();
 // Limit concurrent reads and discard each batch of profiles after projection.
 for(let start=0;start<ids.length;start+=4){
  signal.throwIfAborted();
  const batch=await Promise.all(ids.slice(start,start+4).map(student=>
   api('student',{...scope,student},signal)));
  for(const {id,issues} of batch){
   for(const {skill,label,category,errors} of issues){
    if(!errors||category==='已改正')continue;
    if(!groups.has(skill))groups.set(skill,{skill,label,ids:[]});
    groups.get(skill).ids.push(id);
   }
  }
 }
 return [...groups.values()].filter(g=>g.ids.length>1)
  .sort((a,b)=>b.ids.length-a.ids.length||a.skill.localeCompare(b.skill));
}

export async function comparisonPair(api,student,peer,scope,signal){
 const {items,summaries}=await api('compare',{...scope,student,peer},signal);
 if(!Array.isArray(items))throw Error('未能读取共同题目，请重新选择学生。');
 if(summaries?.length===2&&summaries.every(s=>Array.isArray(s?.issues)))return {items,summaries};
 const sides=await Promise.all([student,peer].map(async id=>{
  const {overall,issues}=await api('student',{...scope,student:id},signal);
  return {records:overall.records,rate:overall.rate,issues:issues.filter(i=>i.errors).slice(0,2)};
 }));
 return {items,summaries:sides};
}
