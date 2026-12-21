import {checks,practiceFor} from './companion-practice.mjs';
import {finalsCourse} from './star-curriculum.mjs';
import {ecology,origin} from './star-growth.mjs';
import {storyContent} from './course-stories.mjs';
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
 if(/同类项|合并.*系数|[a-z]²?.{0,8}[a-z].{0,6}(合并|相加)/i.test(q))return 'C-004';
 if(/不等号.*(变|方向)|不等式.*(反向|变号)/.test(q))return 'C-017';
 if(/减(去|掉)?(一个)?负数/.test(q))return 'C-023';
 const exact=graph.nodes.filter(n=>q.includes(n.title)).sort((a,b)=>b.title.length-a.title.length)[0];
 if(exact)return exact.node_id;
 const rules=[
  [/不等号|反向|变向|不等式.*变号/,17],[/去括号|括号前/,5],[/除法|商的|负数.*除|除以负/,26],
  [/同类项/,4],[/数轴/,19],[/不等式组/,20],[/不等式/,18],[/移项|一元一次方程/,10],
  [/代入消元/,13],[/消元/,14],[/方程组/,12],[/方程/,8],[/分配律|乘法/,25],
  [/加法/,22],[/减法/,23],[/乘方|指数/,27],[/混合运算/,28],[/代入/,2],[/系数|次数/,3],
 ];
 const n=rules.find(([pattern])=>pattern.test(q))?.[1];
 return n?'C-'+String(n).padStart(3,'0'):concepts(q).find(t=>t.topic)?.topic||null;
}
export function classify(q){
 if(/设置|退出登录|密钥|排名|API.?Key|历史记录在哪|使用帮助|怎么.*(看|找|打开).*记忆|(?:在哪|哪里|打开|查看).{0,4}(画像|长期记忆|作答核查)/i.test(q))return 'guide';
 if(/学习计划|计划表|学习路线|学习方案|建议|帮.*规划|下一步.*(学|练|做)|接下来.*(学|练|做|呢)|先做什么|怎么安排|如何安排|怎么提升|如何提升|提分|需要加强|巩固|优先.*学|问题出在哪|哪.*有问题|薄弱|不足|缺陷|提高|先学|先练|从哪.*(学|开始)|弱项|哪[里儿].*错|哪.*容易错|哪里.*差|复习|学情|弱点|哪.*不(会|好|熟)|怎么学|怎么练|学什么|练什么|怎么补|怎么改进|哪.*要.*练|为什么.*推荐|为啥.*练|推荐.*(练|学)|还需要.*练|我该怎么做/.test(q))return 'plan';
 if(/画像|作答核查|长期记忆/.test(q))return 'guide';
 if(/上次.*(学|问|聊|讲|说)了?什么|之前学|上回.*哪|历史|没解决|继续学习|接着上次|回到上次/.test(q))return 'recap';
 if(/哪里.*看|在哪.*(看|找|点)|星图|点亮|使用网页|网页|操作入口|怎么打开|星伴/.test(q))return 'guide';
 if(/为什么|原理|为何|凭什么|为啥/.test(q))return 'why';
 if(/举例|例子|换个|换一|举个例/.test(q))return 'example';
 return /怎么|如何|步骤|怎样/.test(q)?'method':'explain';
}
export function suggestion(history,topic=null){
 const order=['持续存在','待核实','偶发','已改正'];
 const items=Object.entries(history.formal).flatMap(([skill,s])=>{
  const id=origin(skill);
  if(!checks[skill]||!topics[id]?.indicator_ids.includes(s.root)||!s.paths.length||!order.includes(s.category)
      ||(topic&&id!==topic))return [];
  return [{topic:id,skill,...s}];
 });
 return items.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category)||b.paths.length-a.paths.length)[0]||null;
}
export function plan(signal,question='',topic=null){
 if(!signal){
  const scope=topic?'在「'+topics[topic].title+'」上，':'';
  return scope+'目前的测验还看不出你具体卡在哪一步。先点「试一道题」，不看提示做一次。遇到不会的步骤，告诉我你卡在哪儿。';
 }
 const {category,skill,paths}=signal;
 const [name,task]=checks[skill];
 const weakness=/问题出在哪|哪.*有问题|薄弱|弱项|容易错|哪.*错|弱点|不足|缺陷/.test(question);
 const count=paths.length;
 const opening={
  '持续存在':'先练一练'+name+'。这一步你已经错了 '+count+' 次，最近一次也没做对。',
  '待核实':'先试一道关于'+name+'的题。你之前在这一步出过错，现在还看不出是偶尔算错，还是方法没弄清楚。',
  '偶发':name+'这一步只发现一次错误。先做一道题检查一下，看看当时是不是漏了什么。',
  '已改正':(weakness?'从最近一次测验看，暂时不用把'+name+'当成弱项。':'先做一道「'+name+'」的小题就好。')+
   '你之前在这一步错了 '+count+' 次，但最近一次测验中，这一步没再出错。'
 };
 const finish=category==='已改正'?'如果你能独立做对，还能说出原因，就不用再专门练这一步了。':
  category==='持续存在'?'先自己做一遍。卡住就看提示，做完再回到原题试一次。':'能独立做对就继续往下学。如果卡住了，点「看提示」试试。';
 return [opening[category],task,finish].join('\n\n');
}

// Evidence stays local, outside the text of the reply and the model request.
export function evidenceFor(signal){
 if(!signal)return '';
 const {paths,ids,skill}=signal;
 return '正式测验中有 '+ids.length+' 次能看清你是怎么做「'+checks[skill][0]+'」这一步的，其中 '+paths.length+
  ' 次出错。可在「作答核查」里按记录编号查找。\n'+paths.map(p=>p.question+' · '+p.record).join('\n');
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
 if(/退出登录/.test(q))return '点右上角「设置」齿轮，在窗口底部点「退出登录」。';
 if(/设置|密钥|key/i.test(q))return '点星图右上角「使用帮助」旁的齿轮，进入「设置」。可以在这里调整讲解偏好，选择模型厂商并填入自己的 API Key。';
 if(/排名|班级/.test(q))return '打开「我的知识星图」，在班级排行榜里查看本人名次和同班分段。学伴自测不会改变排名。';
 if(/点亮|荒漠|星球/.test(q))return '在「我的知识星图」打开「星球生长」，选择测验阶段，展开「查看依据记录」。学伴的自测只用于回顾。';
 if(/画像|记忆|统计/.test(q))return '点学习报告右侧的人像图标，查看分主题得分、各次测验和长期记忆。点一条记忆就能回到那次对话。';
 return '在星图选一个知识点，点星伴提问。点虚线词进入子对话，点圆圈切换卡片。帮助左侧的文档图标可进入作答核查，输入记录编号查看依据。';
}
// Short explanations of the reasoning behind each step, independent of textbook locators.
const reasons={
 'C-001':'字母代表一个还没确定的数。每本书 x 元，买 3 本就是 x + x + x，写成 3x。换一个单价，这个式子仍然能用。',
 'C-002':'代入就是把同一个字母都换成同一个数。比如 x = −2 时，x² 要写成 (−2)²，因为被平方的是整个 −2，结果是 4。',
 'C-003':'看 −5x²y。前面的 −5 表示有多少份，叫系数。x²y 里有两个 x 和一个 y 相乘，所以次数是 2 + 1 = 3。',
 'C-004':'3x 是 3 个 x，2x 是 2 个 x。合起来一共 5 个 x，所以 3x + 2x = 5x。\n\n变的是 x 的个数，也就是系数。这里做的是加法，x 的指数不变。写成 x² 就表示 x 乘以 x 了。',
 'C-005':'括号前的负号相当于乘 −1，里面每一项都要乘到。比如 −(x − 3)，第一项变成 −x，第二项是 (−1) × (−3) = 3，所以结果是 −x + 3。',
 'C-006':'整式相减时，要减去整个括号里的量。比如 (4x + 1) − (x − 2)，减去 −2 相当于加 2，所以化简为 4x + 1 − x + 2 = 3x + 3。',
 'C-007':'举几个例子只说明那几次成立。用 n 表示任意整数，两个连续整数的和就是 n + (n + 1) = 2n + 1。2n 总是偶数，所以这个和一定是奇数。',
 'C-008':'方程的解要让等号两边真的相等。把 3 代进 3x + 1 = 10，左边算出 10，正好和右边一样，所以 3 是它的解。',
 'C-009':'把等式看成平衡的天平。两边同时拿走一样重的东西，天平仍然平衡。比如 x + 3 = 7，两边都减掉 3，就得到 x = 4。',
 'C-010':'移项其实是等式两边同时做同一个运算。比如 x − 4 = 7，两边都加 4，左边只剩 x，右边变成 7 + 4，所以 x = 11。',
 'C-011':'找出两种说法里相等的那个量。原来有 x 本书，借走 5 本后还剩 12 本。“剩下的书”既是 x − 5 本，又是 12 本，所以 x − 5 = 12。',
 'C-012':'方程组要求同一组数同时满足每个方程。比如 x + y = 5 和 x − y = 1，代入 4 和 1 只满足第一式，换成 3 和 2 就两式都成立。',
 'C-013':'如果 y = 2x，写 y 和写 2x 表示同一个数。所以 x + y = 9 可以换成 x + 2x = 9，只剩一个未知数，就能算出 x = 3。',
 'C-014':'把两个等式的左右两边分别相加，结果仍然相等。比如 2x + y = 7 和 x − y = 2 相加，y 和 −y 抵消，剩下 3x = 9。',
 'C-015':'同一批车可以数两次。先数车，再数轮子。自行车 x 辆、三轮车 y 辆，总车数是 x + y，总轮数是 2x + 3y。',
 'C-016':'不等式可以有很多个解。比如 2x > 6，4、5 都符合。把所有符合的数放在一起就是解集，这里可以写成 x > 3。',
 'C-017':'乘 −1 会让数轴上的点翻到 0 的另一边，左右顺序也反过来。比如 2 < 3，取相反数后，−2 在 −3 的右边，所以 −2 > −3。\n\n除以负数也会翻转一次，所以不等号要反向。',
 'C-018':'解不等式要找出所有符合条件的数。比如 −2x ≥ 8，两边除以 −2，大小顺序反过来，得到 x ≤ −4。用 −5 检查一下，左边是 10，确实大于 8。',
 'C-019':'数轴越往右，数越大。x ≥ 2 包括 2 本身，所以在 2 画实心点，再往右画。换成 x > 2 就不包含 2，要改成空心点。',
 'C-020':'“同时满足”就是把两段范围重叠的部分留下。比如 x > 1 且 x ≤ 4，只有 1 和 4 之间的数以及 4 本身符合，写成 1 < x ≤ 4。',
 'C-021':'“最多”允许刚好达到上限。比如最多花 20 元，每本书 3 元，买 x 本就要满足 3x ≤ 20。书只能整本买，所以最多买 6 本。',
 'C-022':'把加法想成在数轴上走路。从 −7 出发，加 4 就是向右走 4 格。还差 3 格才到 0，所以结果是 −3。',
 'C-023':'减去一个数，是把加上它的动作倒过来。加上 −2 要往左走两格，减去 −2 就往右走两格，所以 5 − (−2) = 7。',
 'C-024':'连续加减时把每个符号和后面的数看作一组。比如 −4 + 7 − 2，就是 −4、+7、−2 相加。先把两个负数合成 −6，再加 7 得 1。',
 'C-025':'3(x + 4) 是三份 x + 4。每一份里都有 x 和 4，所以共有 3 个 x、3 个 4，展开就是 3x + 12。这就是分配律。',
 'C-026':'用乘法倒着想就能判断商的符号。12 ÷ (−3) 等于几，就是问 −3 乘几能得到 12。因为 (−3) × (−4) = 12，所以商是 −4。',
 'C-027':'乘方表示把同一个数连乘。比如 (−2)³ 有三个负因数，前两个相乘得到 4，再乘 −2 就是 −8。每两个负号可以配成一对。',
 'C-028':'2 + 3 × 4 里的 3 × 4 表示三组 4，要先算出这三组一共是 12，再加 2 得 14。如果先算 2 + 3，就变成了五组 4，意思变了。'
};
export function lesson(topic,style,intent,hint,question=''){
 const story=storyContent[topic]||{};
 const [q,opts,correct,why]=exercises[topic];
 const example=q+' '+opts[correct]+'。'+why;
 const reasoning=reasons[topic];
 if(topic==='C-004'){
  if(/分辨|识别|判断|哪些|是不是|能不能|不能|不同|区别|怎么认/.test(question))
   return '先把前面的数字遮住，看字母和每个字母的指数是否完全相同。\n\n比如 2x 和 −5x 遮住数字后都剩 x，可以合并。3x² 剩下的是 x²，和 x 不一样，不能放在一起。';
  if(hint==='simple')return '把 x 想成一袋糖，每袋装的一样多。3 袋糖加 2 袋糖，一共是 5 袋。每袋有多少颗没有变，所以 3x + 2x = 5x。';
  if(intent==='method')return '先找字母和指数都一样的项，再把前面的数连同正负号一起算，字母部分照写。\n\n比如 7x − 2x + 3，先算 7 − 2 = 5，常数 3 单独保留，结果是 5x + 3。';
 }
 if(topic==='C-017'&&/正数/.test(question)&&!/负数/.test(question))
  return '两边同乘或同除一个正数，大小顺序不变。比如 6 < 12，两边都除以 3，得到 2 < 4，不等号仍然朝同一边。';
 if(hint==='simple')return story.life||reasoning;
 if(intent==='why')return reasoning;
 if(intent==='example'||style==='举例')return story.life||example;
 if(style==='提问')return (story.question||q)+'\n\n'+(story.idea||why);
 if(hint==='mistake'||hint==='check')return [story.caution,story.example||example].filter(Boolean).join('\n\n');
 return reasoning;
}

// Match longest first and only emit text segments, including for untrusted model output.
const aliases=[
 '字母表示数|数量关系','代入求值','系数|次数|单项式','合并同类项|同类项','去括号','整式加减|整式','解释规律',
 '方程的解|方程','等式的基本性质|等式性质','一元一次方程|移项|去分母','方程建模',
 '二元一次方程组|方程组','代入消元法|代入消元','加减消元法|加减消元','方程组建模',
 '不等式的解集|不等式的解|解集','不等式性质|不等号|不等式','一元一次不等式','数轴',
 '不等式组|公共解集','实际限制','有理数加法|加法','有理数减法|减法','加减混合',
 '乘法分配律|分配律|乘法','有理数除法|除法|倒数','乘方|指数','混合运算|运算顺序'
];
const words=new Map(Object.values(topics).flatMap(n=>[n.title,...aliases[Number(n.node_id.slice(2))-1].split('|')].map(w=>[w,n.node_id])));
const terms=new RegExp('('+[...words.keys()].sort((a,b)=>b.length-a.length).join('|')+')','g');
export function concepts(text){
 return text.split(terms).filter(Boolean).map(text=>({text,topic:words.get(text)}));
}
export function focusHint(q){
 return [[/同类项.*(识别|判断|区分)|判断.*同类项|是不是同类项/,'identify'],
  [/合并同类项|同类项.*系数/,'combine'],[/同除.*正数|同乘.*正数/,'positive'],[/变向|反向|不等.*变号|不等.*方向/,'flip'],[/符号|正负|负数/,'sign'],[/错|易混/,'mistake'],
  [/比较|区别|联系/,'compare'],[/验算|检验/,'check'],[/步骤|推导|怎么做/,'steps'],[/简单|通俗|不懂|没听懂|没看懂|没明白|说人话|换个说法|再讲一遍/,'simple']]
  .find(([re])=>re.test(q))?.[1];
}
export function relatedTo(id,formal={},exclude=''){
 const neighbors=new Map();
 for(const e of graph.edges){
  const a=e.source_node_id,b=e.target_node_id;
  if(a!==id&&b!==id)continue;
  const key=a===id?b:a;
  if(key===id||neighbors.has(key))continue;
  const level=ecology(topics[key],formal).key;
  const prior=b===id&&e.relation_type==='prerequisite';
  const score=({alive:10,blue:6}[level]||0)+(prior?3:0)+(key===exclude?-2:0);
  neighbors.set(key,{id:key,reason:e.rationale,score,level});
 }
 return [...neighbors.values()].sort((a,b)=>b.score-a.score);
}
export function visibleCards(events,closed=[]){
 const hidden=new Set(closed);
 return events.filter(e=>{
  if(hidden.has(e.parent))hidden.add(e.id);
  return !hidden.has(e.id);
 });
}
// Put the main path on its own spine. Siblings occupy neighbouring lanes.
// A divergent card stays on its origin's row, with a horizontal link.
export function cardLayout(events){
 const byId=new Map(),rows=[],nodes=[];
 for(const e of events){
  const from=byId.get(e.parent);
  const row=from?from.row+(e.kind==='diverge'?0:1):0;
  const lane=Math.max(from?.lane||0,rows[row]||0);
  rows[row]=lane+1;
  const node={id:e.id,event:e,from,row,lane,x:18+lane*32,y:18+row*36};
  nodes.push(node);byId.set(e.id,node);
 }
 return nodes;
}
export function learningMemories(events){
 const groups=new Map();
 for(const e of events){
  const g=groups.get(e.topic)||{topic:e.topic,questions:0,attempts:0};
  if(['ask','alternate','retake','diverge'].includes(e.kind)){g.questions++;g.question=e.question}
  if(['pass','assisted','retry'].includes(e.kind))g.attempts++;
  g.latest=e;groups.delete(e.topic);groups.set(e.topic,g);
 }
 return [...groups.values()].reverse();
}
export function countStages(rows,evaluation=false){
 const nodes=evaluation?['H1','N01','H2','N02']:['N01','N02','N03'];
 return nodes.map(id=>{
  const all=rows.filter(r=>r.node_id===id);
  const valid=all.filter(r=>r.decision==='included'&&Number.isFinite(r.score)&&r.max_score>0);
  const sum=key=>valid.reduce((a,r)=>a+r[key],0);
  return {id,rows:all.length,count:valid.length,rate:valid.length?Math.round(1000*sum('score')/sum('max_score'))/10:null};
 });
}

// The same routing is used by the chat UI and synthetic dialogue tests.
// Only categorical intent leaves this module. The server builds its own evidence.
export function adviceRequest(question,focus=null,rethink=false){
 const goal=/为什么.*(推荐|先学|先练|建议|这个)|为啥.*练|依据|^为什么[呢呀？?！!。]*$/.test(question)?'解释推荐理由':
  /薄弱|弱点|不足|哪.*错|弱项|问题出在|哪.*有问题|哪里.*差|缺陷|哪.*不(会|好|熟)/.test(question)?'定位困难':
  /计划|规划|安排|复习|路线|方案/.test(question)?'制定复习计划':
  /接着|继续|下一步|接下来/.test(question)?'继续上次的练习':
  /提高|提升|提分|加强|怎么练|怎么学|怎么补|巩固|具体|简单点|通俗/.test(question)?'如何提高':'先学什么';
 const time=/考前|明天.*考/.test(question)?'考前':/这周|一周|本周|七天|7天/.test(question)?'一周':
  /分钟|半小时|一会儿|没时间|时间不多/.test(question)?'短时':/今天|今晚|晚上/.test(question)?'今天':'未指定';
 const duration=Number(question.match(/(?<!\d)(\d{1,3})\s*分钟/)?.[1]);
 const minutes=duration>0&&duration<=180?duration:/半小时/.test(question)?30:null;
 const preference=/不要提示|不看提示|独立/.test(question)?'独立尝试':
  /提示|引导/.test(question)?'逐步提示':/举例|例子/.test(question)?'结合例子':
  /简单点|通俗|听不懂/.test(question)?'通俗讲解':'未指定';
 return {goal,time,minutes,preference,focus,rethink:rethink||/别的建议|换个建议|换个方向/.test(question)};
}

export function prepareReply({question,history,topic,parent,forced,style='简明',retake=false,useAI=false}){
 const explicit=topicFor(question);
 const followup=parent?.adviceSource&&!forced&&!explicit&&
  /只有.*(分钟|小时)|时间不多|再具体|具体一点|简单点|说得通俗|为什么是这个|^为什么[呢呀？?！!。]*$|依据是什么|换个方向/.test(question);
 const intent=followup?'plan':classify(question);
 const match=forced||explicit||(followup?parent.topic:null);
 if(intent==='plan'&&useAI){
  // Global advice has no preselected topic. An explicit scope or contextual follow-up stays focused.
  const contextual=/这一?步|这个|这部分|这道|推荐它|继续练|为什么.*(推荐|建议|先学|先练)|为啥.*练/.test(question);
  const focus=explicit||((followup&&!/换个方向/.test(question))||contextual?parent?.topic||topic:null);
  return {advice:adviceRequest(question,focus,retake)};
 }
 const check=parent&&practiceFor(parent.answer);
 if(check&&!forced&&(!match||match===parent.topic)){
  if(/为什么.*(推荐|先学|先练|建议|这道题)|依据|为啥.*练/.test(question)){
   const step=suggestion(history,parent.topic);
   if(step&&checks[step.skill]===check){
    const reason=step.category==='已改正'?'你最近做这一步时已经没再出错了，所以只用一道题确认一下，不需要重学整节。':
     '这道题可以单独检查「'+check[0]+'」，先排除其他步骤的干扰，做完就能知道要不要多花时间练它。';
    return {id:parent.topic,answer:reason};
   }
  }
  if(/提示|先不.*答案|别.*答案/.test(question))return {id:parent.topic,answer:check[2]};
  if(/怎么(做|算|解|写)|解法|答案|讲讲这题|不会做|没思路|算不出/.test(question))
   return {id:parent.topic,answer:check[3]};
 }
 const signal=intent==='plan'?suggestion(history,match):null;
 const id=match||signal?.topic||topic;
 if(intent==='guide')return {id,answer:guide(question)};
 if(intent==='plan')return {id,answer:plan(signal,question,match),adviceSource:'local',skill:signal?.skill};
 const hint=focusHint(question);
 const parentTopic=parent?.topic;
 const related=relatedTo(id,history.formal);
 const comparing=hint==='compare'||/用到/.test(question);
 const pair=comparing&&related.find(n=>n.id===parentTopic);
 const bridge=!pair&&['explain','method'].includes(intent)&&!hint&&related.find(n=>['blue','alive'].includes(n.level));
 const chosen=retake?'举例':style;
 let answer=lesson(id,chosen,intent,hint,question);
 if(pair&&!answer.includes(pair.reason))answer=pair.reason+'\n\n'+answer;
 return {id,answer,request:{topic:id,style:chosen,intent,retake,focusHint:hint,
  parentTopic:comparing?parentTopic:undefined,bridgeTopic:pair?undefined:bridge?.id}};
}

// A narrow local tutor for one-variable linear steps. Only parse a complete expression;
// multi-variable, compound, story and ambiguous questions stay with the ordinary tutor.
const flipped={'<':'>','>':'<','≤':'≥','≥':'≤','=':'='};
const fmt=n=>String(n).replace('-','−');
function fraction(n,d){
 if(d<0){n=-n;d=-d}
 let a=Math.abs(n),b=d;
 while(b)[a,b]=[b,a%b];
 return fmt(n/a)+(d===a?'':'/'+(d/a));
}
function cleanMath(q){
 return q.replace(/\s+/g,'').replace(/[−－]/g,'-').replace(/＋/g,'+').replace(/＝/g,'=')
  .replace(/＜/g,'<').replace(/＞/g,'>').replace(/>=/g,'≥').replace(/<=/g,'≤').toLowerCase();
}
function linearStep(q){
 const m=cleanMath(q).match(/^(?:请|帮我|请问|解一下|解|算一下|求解|这道题|不等式|方程|怎么解|[:：，,])*([+-]?\d{0,5})x([+-]\d{1,5})?([<>=≤≥])([+-]?\d{1,6})(?:怎么解|怎么做|怎么求|如何解|怎么移项|解一下|求解|的解是什么|[？?。！!，,])*$/);
 if(!m)return null;
 const a=Number(['','+','-'].includes(m[1])?m[1]+'1':m[1]);
 if(!a)return null;
 const b=Number(m[2]||0),c=Number(m[4]),op=m[3],sign=a<0?flipped[op]:op;
 const lead=a===1?'':a===-1?'−':fmt(a);
 return {a,b,c,op,sign,lead,result:'x '+sign+' '+fraction(c-b,a)};
}
export function mathReply(question,path=[]){
 const input=cleanMath(question);
 let step=linearStep(question);
 const submission=/^x[<>=≤≥][+-]?\d{1,6}[？?。！!]*$/.test(input)&&path.at(-1)?.answer.startsWith('算式讲解 · ');
 const first=step&&!submission;
 if(!first){
  const base=path.findLastIndex((e,i)=>linearStep(e.question)&&
   (!i||!/^x[<>=≤≥][+-]?\d{1,6}[？?。！!]*$/.test(cleanMath(e.question))||!path[i-1].answer.startsWith('算式讲解 · ')));
  if(base<0||path.length-base>5||path.slice(base).some(e=>!e.answer.startsWith('算式讲解 · ')))return null;
  step=linearStep(path[base].question);
 }
 const {a,b,c,op,sign,lead,result}=step;
 const id=op==='='?'C-010':a<0?'C-017':'C-018';
 const start='算式讲解 · '+lead+'x'+(b<0?' − '+(-b):b>0?' + '+b:'')+' '+op+' '+fmt(c)+'\n';
 const why=op==='='?'等式两边同时除以同一个非零数，等式仍成立。':
  a<0?'同除以负数，两数的大小顺序会反过来。比如 2 < 6，同除以 −2 后，−1 > −3。':
  '同除以正数，两数的大小顺序保持不变。';
 const solve=[];
 if(b)solve.push('两边同时'+(b>0?'减去 ':'加上 ')+Math.abs(b)+'，得到 '+lead+'x '+op+' '+fmt(c-b)+'。');
 if(a!==1)solve.push('两边同除以 '+fmt(a)+'。'+why);
 solve.push('所以 '+result+'。');
 if(first)return {id,answer:start+solve.join('\n')};
 const reply=input.match(/^(?:所以|我算的|我得到|我算出|答案|应该|是|那|我觉得|写成)*x([<>=≤≥])([+-]?\d{1,6})(?:\/(\d{1,6}))?(?:对吗|吗|对不对|[?？。！!])*$/);
 if(reply){
  const denom=Number(reply[3]||1);
  if(!denom)return {id,answer:start+'分母不能为零，再检查一下除数。'};
  const right=Number(reply[2])*a===(c-b)*denom;
  const note=reply[1]===sign?(right?'对，关系符号和结果都正确。':'关系符号正确，再检查右边的计算。'):
   right?'数值算对了，再检查关系符号。':'关系符号和右边的数值都需要检查。';
  return {id,answer:start+note+'\n'+why+'\n核对结果为 '+result+'。'};
 }
 if(/^(?:那|这一步|这里|为啥|为什么|我|再|没|还是|怎么|能不能|不明白|不懂|换个|讲讲|给我).{0,15}$/.test(input)&&
    /反向|变号|方向|为什么[？?呢]*$|没懂|不明白|没听懂|怎么验|换个例子/.test(input)&&!topicFor(input.replace(/不等号|反向|变向/g,''))){
  if(/怎么验/.test(input)){
   const x=sign==='='?(c-b)/a:sign==='<'||sign==='≤'?Math.ceil((c-b)/a)-1:Math.floor((c-b)/a)+1;
   const left=sign==='='?c:a*x+b;
   return {id,answer:start+'把 '+(sign==='='?result:'x = '+fmt(x))+' 代入原式，得到 '+fmt(left)+' '+op+' '+fmt(c)+'，成立。'+
    (op==='='?'':'这可以检查方向。完整解集还要根据变形规则确定。')};
  }
  return {id,answer:start+why+'\n这道题的系数是 '+fmt(a)+'，所以 '+result+'。'};
 }
 return null;
}
