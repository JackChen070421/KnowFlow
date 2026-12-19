import {finalsCourse} from './star-curriculum.mjs';
import {origin} from './star-growth.mjs';
import {exercises} from './star-practice.mjs';

const graph=finalsCourse().curriculum_graph;
export const topics=Object.fromEntries(graph.nodes.map(n=>[n.node_id,n]));
export function lineage(events,id){
 const index=new Map(events.map(e=>[e.id,e])), path=[];
 while(index.has(id)){
  const e=index.get(id);
  path.push(e);index.delete(id);id=e.parent;
 }
 return path.reverse();
}
export const recall=(events,topic)=>events.findLast(e=>e.topic===topic);
export function quizState(events,topic){
 return events.findLast(e=>e.topic===topic&&['hint','retry','pass','assisted'].includes(e.kind))?.kind||'';
}
export function prerequisites(topic){
 const ids=graph.edges.filter(e=>e.target_node_id===topic&&e.relation_type==='prerequisite')
   .map(e=>e.source_node_id);
 return ids.sort((a,b)=>Number(!['C-026','C-017'].includes(a))-Number(!['C-026','C-017'].includes(b)));
}
export function topicFor(q){
 const exact=graph.nodes.filter(n=>q.includes(n.title)).sort((a,b)=>b.title.length-a.title.length)[0];
 if(exact)return exact.node_id;
 const rules=[
  [/不等号|反向|变向|不等式.*变号/,17],[/去括号|括号前/,5],[/除法|商的|负数.*除|除以负/,26],
  [/同类项/,4],[/数轴/,19],[/不等式组/,20],[/不等式/,18],[/移项|一元一次方程/,10],
  [/代入消元/,13],[/消元/,14],[/方程组/,12],[/方程/,8],[/分配律|乘法/,25],
  [/加法/,22],[/减法/,23],[/乘方|指数/,27],[/混合运算/,28],[/代入/,2],[/系数|次数/,3],
 ];
 const n=rules.find(([pattern])=>pattern.test(q))?.[1];
 return n?'C-'+String(n).padStart(3,'0'):null;
}
export function classify(q){
 if(/上次|之前学|上回|历史|没解决|继续学习/.test(q))return 'recap';
 if(/哪里.*看|在哪|星图|点亮|使用|网页|操作入口|怎么打开|设置|排名/.test(q))return 'guide';
 if(/薄弱|不足|缺陷|提高|先学|弱项|哪里.*错|哪里.*差|复习|学习建议|学情|弱点/.test(q))return 'plan';
 if(/为什么|原理|为何/.test(q))return 'why';
 if(/举例|例子|换个|换一/.test(q))return 'example';
 return /怎么|如何|步骤/.test(q)?'method':'explain';
}
export function suggestion(history,topic=null){
 const order=['持续存在','待核实','偶发','已改正'];
 const items=Object.entries(history.formal).flatMap(([skill,s])=>{
  const id=origin(skill);
  if(!topics[id]?.indicator_ids.includes(s.root)||!s.paths.length||!order.includes(s.category)
      ||(topic&&id!==topic))return [];
  return [{topic:id,skill,...s}];
 });
 return items.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category)||b.paths.length-a.paths.length)[0]||null;
}
export function plan(signal){
 if(!signal)return '这个范围还没有足够的直接错误证据。先做一道自测，确认具体卡在哪一步。';
 const {category,topic,paths,ids}=signal;
 const guidance={
  '持续存在':'建议先复习这一步，做一次自测，再回到原题型。',
  '待核实':'证据还不够，先试一道题。能独立完成就回原题，仍有困难再看提示。',
  '偶发':'先核对当时的步骤，不急着增加专项练习。',
  '已改正':'最近已有改正迹象，换一道题看看能否保持。'
 };
 return '正式测验 · '+topics[topic].title+'（'+category+'）\n同类操作可观察 '+ids.length+
   ' 次，其中 '+paths.length+' 次有直接错误证据。'+guidance[category]+
   '\n可回查 '+paths[0].question+' · '+paths[0].record;
}
export function memoryLine(events,topic){
 const e=recall(events,topic);
 if(!e)return '';
 const last=quizState(events,topic);
 const note={hint:'上次查看过提示，可以先试一次。',retry:'上次自测还没做对，先检查关键步骤。',
  pass:'上次未点提示就答对了，建议回到原题型验证。',assisted:'上次看过提示或重试后答对，建议换一道题独立验证。'};
 if(e.kind==='done')return '你上次标记为已解决，可以换个例子复习。';
 return note[last]||'上次聊到「'+e.question.slice(0,34)+'」，可以接着问。';
}
export function resumePoint(events){
 const parents=new Set(events.map(e=>e.parent));
 return events.findLast(e=>!parents.has(e.id)&&!['pass','done'].includes(e.kind));
}
export function guide(q){
 if(/设置|密钥|key/i.test(q))return '点学伴右上角的设置按钮，选择模型厂商并填入自己的 API Key。留空时使用本机讲解。';
 if(/排名|班级/.test(q))return '打开「我的知识星图」，在班级排行榜里查看本人名次和同班分段。学伴自测不会改变排名。';
 if(/点亮|荒漠|星球/.test(q))return '在「我的知识星图」打开「星球生长」，选择测验阶段，展开「查看依据记录」。学伴的自测只用于回顾。';
 return '从作答核查页点「我的知识星图」，选一颗知识星球，再点小宇航员提问。要查依据，点「返回作答核查」，在搜索框输入记录编号。';
}
const examples={
 'C-005':'例如 −(a − b) 就是用 −1 乘括号里的每一项。第二项原本是 −b，乘完会是什么符号？',
 'C-017':'从 2 < 3 出发，把两个数分别乘 −1。在数轴上，−2 和 −3 谁更靠右？这就是负数乘除要反向的原因。',
 'C-018':'例如 −2x ≥ 8，可以分两步想。先算 8 ÷ (−2) 的符号，再判断不等号的方向要不要变。',
 'C-026':'例如 6 ÷ (−3)，先想哪一个数乘 −3 会得到 6。先判断同号还是异号，再算绝对值。',
};
export function lesson(topic,style,intent){
 const n=topics[topic];
 const extra=style==='提问'?'你会先检查哪一步？试着用自己的话讲一下。':
  (style==='举例'||intent==='example'||intent==='why')?(examples[topic]||'想一想：'+exercises[topic][0]):'';
 return n.summary+(/[。！？]$/.test(n.summary)?'':'。')+(extra?'\n'+extra:'')+'\n'+n.source_locator;
}
