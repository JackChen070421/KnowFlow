// All joins are within the current student's read-only projection. Nothing here is a model prompt.
import {topics, topicFor, lesson} from './companion-core.mjs';
import {origin} from './star-growth.mjs';
import {createMapLabels} from './star-labels.mjs';
import {checks} from './companion-practice.mjs';
import {exercises} from './star-practice.mjs';

const nodes=Object.values(topics);
export const names=createMapLabels(nodes);
const priority=['持续存在','待核实','偶发','无法判断','已改正','未发现问题'];
export const verdicts={error:'出错',correct:'正确',indirect:'疑点',unresolved:'待核查'};
export const targets={
 '持续存在':'换一道不同的题，独立写对这一步并解释原因，再回原题核对。',
 '待核实':'换题后独立写出过程。若同一步仍错，先补基础，结果不一致时继续核查。',
 '偶发':'不看提示，重做一次出错步骤。做对后继续原来的进度。',
 '无法判断':'写出每一步，先补足判断依据。没有过程时，不能确定错因。',
 '已改正':'用一道新题确认能独立完成即可，暂不追加专项训练。',
 '未发现问题':'下一次遇到这类题时检查同一步骤，暂不安排专项训练。'
};
export const taskNames={
 '持续存在':'优先巩固','待核实':'先试一道题','偶发':'回看错题','无法判断':'补充过程',
 '已改正':'换题验证','未发现问题':'保持观察'
};
export function questionCode(text=''){
 const n=text.match(/\bq\s*(\d{1,3})(?!\d)|第\s*(\d{1,3})\s*题/i);
 return n?'Q'+(n[1]||n[2]).padStart(3,'0'):null;
}
export const isExtra=node=>['N03','H1','H2'].includes(node);
export function makeReport(report,rows){
 const byId=new Map(rows.filter(r=>r.decision==='included').map(r=>[r.record_id,r]));
 const items=report.items.map(i=>{
  const evidence=i.evidence.flatMap(o=>{
   const row=byId.get(o.record_id);
   return row?[{...o,row,trace:report.trace[o.record_id],path:i.paths.find(p=>p.record_id===o.record_id)}]:[];
  });
  const flags=evidence.filter(e=>e.verdict!=='correct');
  const codes=[...new Set(flags.map(e=>e.row.material_id))];
  const candidates=nodes.filter(n=>n.indicator_ids.includes(i.root_indicator));
  const node=topics[origin(i.skill)]||candidates.find(n=>codes.some(c=>n.question_ids.includes(c)))||candidates[0];
  const title=checks[i.skill]?.[0]||(codes[0]?names.question(codes[0]):names.indicator(i.root_indicator));
  const category=i.after||i.before;
  const action=i.after?i.action_after:i.action_before;
  return {...i,title,node,evidence,flags,codes,category,action};
 }).sort((a,b)=>priority.indexOf(a.category)-priority.indexOf(b.category)||
    b.counts.combined.errors-a.counts.combined.errors||a.title.localeCompare(b.title,'zh-CN'));
 const lost=[...byId.values()].filter(r=>r.score<r.max_score).flatMap(row=>{
  const matches=items.filter(i=>i.flags.some(e=>e.record_id===row.record_id));
  // A scoring conflict may have no independent diagnosis. Still make the lost point findable.
  return (matches.length?matches:[null]).map(item=>({item,row}));
 });
 return {...report,items,byId,lost,changes:items.filter(i=>i.change==='改判')};
}
export function diagnosisReason(item,formal=false){
 const snapshot=formal?'formal':'combined';
 const {errors,opportunities:n}=item.counts[snapshot];
 const status=formal?item.before:item.category;
 const observed=item.evidence.filter(o=>(!formal||!isExtra(o.row.node_id))&&['correct','error'].includes(o.verdict));
 const base=n?'可观察 '+n+' 次，错 '+errors+' 次。':'还没有能独立判断这一步的作答。';
 const last=observed.at(-1);
 if(status==='持续存在')return base+'错误超过一半，最近一次仍错。';
 if(status==='偶发')return base+'目前只发现这一次失误。';
 if(status==='已改正')return base+'最近一次涉及此步骤的测验至少有两次观察，全部正确。';
 if(status==='未发现问题')return base+(n?'现有证据未显示需要专项巩固。':'');
 if(status==='待核实'&&errors)return base+(n<3?'样本还少，需要用新题确认。':last?.verdict==='correct'?'最近一次做对了，还需确认是否稳定。':'还不能确认这是持续性错误。');
 return base+(item.flags.some(o=>(!formal||!isExtra(o.row.node_id))&&o.verdict!=='error')?'仅凭失分或答案不能确定具体错因。':'暂不判断为薄弱点。');
}
export function changeNote(item){
 const {errors,opportunities:n}=item.counts.supplement;
 if(!item.after)return '暂无可用的补充作答，保留正式判断。';
 const extra=item.evidence.filter(e=>isExtra(e.row.node_id));
 if(!n)return extra.length?'补充记录没有可独立判断的步骤，保留原判断。':'补充作答没有涉及这一步，保留原判断。';
 const repeats=extra.filter(e=>e.trace?.repeat_of&&['error','correct'].includes(e.verdict)).length;
 return '补充观察 '+n+' 次，错 '+errors+' 次。'+(repeats?'其中 '+repeats+' 次是同题重做。':'')+
   (item.change==='改判'?'判断由「'+item.before+'」更新为「'+item.after+'」。':'判断仍为「'+item.after+'」。');
}
export function savedAdvice(events,item){
 return events.findLast(e=>e.adviceSource==='ai'&&e.skill===item.skill&&e.topic===item.node?.node_id)?.answer;
}
export function practiceSteps(item,stems={},previous={}){
 const plan=item.plan;
 const optional=['已改正','偶发','未发现问题'].includes(item.category);
 const steps=[];
 if(plan?.probe&&!optional)steps.push({label:plan.probe.id+' · 团队自编',prompt:plan.probe.prompt});
 for(const id of item.materials||[]){
  if(!id.startsWith('Q'))continue;
  const prompt=stems[id]||previous[id];
  const role=plan?.reused.includes(id)?'原题复盘':optional?'可选自查':steps.length?'换题复核':'独立试做';
  steps.push({label:id+' · '+role+' · '+names.question(id),prompt:prompt||'本机缺少题干，请按编号查阅原材料。'});
 }
 return steps;
}
export function practice(item){
 if(checks[item.skill])return checks[item.skill];
 const task=exercises[item.node?.node_id];
 if(!task)return null;
 const [q,choices,idx,why]=task;
 return [item.title,q+'　'+choices.map((v,i)=>'ABC'[i]+'. '+v).join('　'),item.node.summary,choices[idx]+'。'+why];
}
function cue(item,code){
 const e=item.flags.find(z=>(!code||z.row.material_id===code)&&z.verdict==='error')||
  item.flags.find(z=>!code||z.row.material_id===code);
 if(!e)return diagnosisReason(item);
 const line=e.line?'，过程第 '+e.line+' 行':'';
 return e.row.node_id+' · '+e.row.material_id+line+'。'+(e.verdict==='error'?item.label+'。':
  '这道题有失分，但还不能确定具体哪一步错了。')+diagnosisReason(item);
}
const follow=/怎么练|怎么补|练习|怎么办|怎么做|怎么改|下一步|接下来|出一题|提示|解法|答案|为什么.{0,3}(判断|判定|这样|这么|错)|^(那|这是|再说说)?(为什么|为啥|然后呢|接着呢)[啊呢吗？?。 ]*$|依据|下一个|其他错|还有哪|换一道|没懂|没听懂|听不懂|看不懂|不明白|不理解|再讲|举例|举个例|换个说|简单点|通俗|\d+\s*分钟/;
const heading='测验回顾 · ';
export function studyReply(doc,q,path=[],selected='',useAI=false){
 if(!doc)return null;
 const prev=path.at(-1), prior=prev?.answer?.startsWith(heading);
 const code=questionCode(q);
 const explicit=topicFor(q);
 const update=/补测|复测|补充|日常练习|H[12]|N03|前后.{0,5}(变化|对比)|改判|有什么变化/i.test(q);
 const report=/学习报告|诊断报告|诊断依据|我的诊断|哪些题|哪几题|哪道题.*(错|分)|错题|错在|错了哪|哪.*失分|我的错因|薄弱(点|项)|不熟练|我.*哪.*错|我.*错.*哪|我.*哪里.*不好|我.*错了几|我.*几道.*错|我.*哪些.*问题/.test(q);
 const firstPlan=!useAI&&!explicit&&/我该先学什么|我先学什么|我该先练什么|给我.{0,3}学习建议|^学习建议|我应该先学什么/.test(q);
 const plan=firstPlan||/学习建议|复习计划|建议清单|学习清单|怎么练|怎么补|先练什么|怎么巩固/.test(q);
 const same=prior&&(follow.test(q)||plan||update)&&(!explicit||explicit===prev.topic)&&
  !/退出|设置|登录|星图|排名|历史|记忆|画像|所有|全部|整体|总共/.test(q);
 if(!code&&!report&&!update&&!same&&!firstPlan&&!(plan&&!explicit&&/查看|全部|清单/.test(q)))return null;
 const last=prior?doc.items.find(i=>prev.answer.startsWith(heading+i.title+'\n')&&i.node?.node_id===prev.topic):null;
 const match=code?doc.items.filter(i=>i.flags.some(e=>e.row.material_id===code)):doc.items;
 const focused=explicit||selected;
 const inTopic=match.find(i=>i.node?.node_id===focused);
 let item;
 if(code)item=inTopic||match[0];
 else if(firstPlan)item=doc.items[0];
 else if(same&&last)item=last;
 else if(explicit)item=inTopic;
 else if(update)item=doc.changes[0]||doc.items.find(i=>i.added_ids.length);
 else item=inTopic||match[0];
 const response=(text,tab='diagnosis')=>({answer:heading+(item?.title||'我的学习')+'\n'+text,
    id:item?.node?.node_id||focused||prev?.topic||'C-018',tab,skill:item?.skill});
 if(code&&!item){
  const own=[...doc.byId.values()].filter(r=>r.material_id===code);
  const result=own.map(r=>r.node_id+' 得分 '+r.score+'/'+r.max_score).join('，');
  return response(!own.length?'没有找到 '+code+' 的有效作答。可以在学习报告中选择已有题号。':
   code+' · '+result+'。'+(own.some(r=>r.score<r.max_score)?'请在作答核查里对照评分点，目前没有定位到独立错因。':'这道题目前没有失分记录。'));
 }
 if(update){
  if(!doc.supplement_count)return response(doc.supplement_total?'补充作答还没有有效评分，正式判断暂时保留。':'你还没有补充作答。目前只能看 N01、N02 的判断。','compare');
  const scope=code||explicit||same;
  const group=scope?(item?[item]:[]):doc.changes;
  return response((scope?'':(doc.dataset_id==='finals-eval'?'H1、H2':'N03')+' 有 '+doc.supplement_count+' 条有效作答，'+doc.changes.length+' 项判断发生变化。\n')+
   (group.length?group.map(i=>i.title+' · '+changeNote(i)).join('\n'):scope?'该知识点没有对应的补充诊断。':'已有问题没有改判，可查看同类证据的变化。'),'compare');
 }
 if(!item)return response(explicit?'这一步暂时没有对应的诊断，可以先做一道自测。':'目前没有需要单独核查的步骤。可以在星图里选择一个知识点自测。');
 const task=practice(item);
 if(code&&task&&/怎么(做|算|解|改)|怎么写|提示|如何解/.test(q)){
  return response(cue(item,code)+'\n\n先试这一步。'+task[2]+'\n\n配套自测 · '+task[1],'plan');
 }
 if(same&&/下一个|还有哪|其他错|换一道/.test(q)){
  const next=doc.items.filter(i=>i.flags.length&&i!==item);
  if(!next.length)return response('暂时没有其他定位到的错题。可以换一道自测。','plan');
  item=next[0];
  return response(cue(item));
 }
 if(same&&task&&/提示|别.*答案|不.*答案/.test(q))return response(task[2],'plan');
 if(same&&task&&/答案|解法|这道.*怎么做|这题.*怎么做/.test(q))return response('配套自测的解法\n'+task[3],'plan');
 if(same&&item.node&&/没懂|没听懂|看不懂|不理解|不明白|听不懂|举例|举个例|再讲|换个说|简单点|通俗/.test(q))
  return {...response(lesson(item.node.node_id,'举例','example','simple',q),'plan'),
    teach:{topic:item.node.node_id,style:'举例',intent:'example',focusHint:'simple',retake:true}};
 const minutes=Number(q.match(/(\d{1,3})\s*分钟/)?.[1]);
 if(same&&task&&minutes>=3&&minutes<=180){
  const read=Math.max(1,Math.floor(minutes*.25)),work=Math.max(1,Math.floor(minutes*.5));
  return response('用 '+minutes+' 分钟复习「'+item.title+'」。\n'+read+' 分钟回看'+(item.codes[0]||'教材示例')+
   '，找出关键步骤。\n'+work+' 分钟独立试做。'+task[1]+'\n最后 '+(minutes-read-work)+' 分钟核对。'+targets[item.category],'plan');
 }
 if(item.plan&&(plan||(same&&/练|接下来|怎么办|下一步/.test(q)))){
  const p=item.plan;
  if(['偶发','已改正','未发现问题'].includes(item.category))return response(item.action+'。'+p.reason,'plan');
  const first=p.probe?.id||item.materials.find(k=>k.startsWith('Q'));
  return response(diagnosisReason(item)+' '+item.action+'。\n'+p.reason+
   (first?'\n先在学习建议里打开 '+first+'，写出完整过程。':'')+
   '\n独立完成 · '+p.branches.independent+'\n再次出错 · '+p.branches.repeat_error+
   '\n证据不足 · '+p.branches.uncertain,'plan');
 }
 if(plan||(same&&/练|接下来|然后呢|接着呢|怎么办|下一步|怎么改|怎么做|出一题/.test(q)))
  return response((firstPlan?diagnosisReason(item)+'\n':'')+item.action+'。\n\n'+(task?'配套自测 · '+task[1]+'\n\n':'')+targets[item.category],'plan');
 const alternatives=match.filter(i=>i!==item&&i.flags.length);
 const recent=path.slice(-6).reverse().find(e=>e.answer.startsWith(heading+item.title+'\n')&&item.codes.includes(questionCode(e.question)));
 const lastCode=same&&recent?questionCode(recent.question):null;
 if(same&&task&&/为什么|为啥|依据/.test(q)){
  return response(cue(item,code||lastCode)+'\n'+item.alternative+'\n\n举个例子，'+task[3]);
 }
 const summary=report&&!code&&!explicit?'已评分记录中，有 '+new Set(doc.lost.map(x=>x.row.record_id)).size+
  ' 次作答失分，涉及 '+new Set(doc.lost.map(x=>x.row.material_id)).size+' 道题。\n':'';
 return response(summary+cue(item,code||lastCode)+(
   alternatives.length&&!explicit?'\n另可查看 '+alternatives.slice(0,3).map(i=>i.codes[0]+' · '+i.title).join('、')+'。':'')+
   '\n'+taskNames[item.category]+' · '+item.action+'。');
}
export function reportLink(doc,event){
 if(!event?.answer.startsWith(heading))return null;
 const item=doc.items.find(i=>event.answer.startsWith(heading+i.title+'\n'));
 const tab=/补测|补充|变化|改判|日常练习|H[12]|N03|复测/i.test(event.question)?'compare':
 /练|建议|复习|提示|答案|解法|下一步|分钟|没听懂|再讲|先学|怎么(做|解|算|改)/.test(event.question)?'plan':'diagnosis';
 return {tab,skill:item?.skill,code:questionCode(event.question)||questionCode(event.answer)};
}
