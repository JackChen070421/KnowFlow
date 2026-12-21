import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checks,practiceFor} from '../../src/knowflow/web/static/companion-practice.mjs';
import {origin} from '../../src/knowflow/web/static/star-growth.mjs';
import {prepareReply,evidenceFor,topics,lesson,concepts,cardLayout,visibleCards,countStages,learningMemories,relatedTo,focusHint,lineage, recall, topicFor, suggestion, classify, quizState} from '../../src/knowflow/web/static/companion-core.mjs';

const a={id:'a',parent:'',topic:'C-018',kind:'ask'};
const b={id:'b',parent:'a',topic:'C-026',kind:'hint'};
const c={id:'c',parent:'a',topic:'C-017',kind:'pass'};
test('a sibling never contributes to active context or assisted status',()=>{
 assert.deepEqual(lineage([a,b,c],'c'),[a,c]);
 assert.equal(quizState([a,b,c],b.topic),'hint');
 assert.equal(quizState([a,b,c],a.topic),'');
 assert.equal(recall([a,b,c],b.topic).id,'b');
 assert.equal(recall([a,b,c],'C-001'),undefined);
});
test('topic matching, local navigation, formal-only advice and no evidence',()=>{
 assert.equal(topicFor('负数除法怎么判断符号？'),'C-026');
 assert.equal(topicFor('同除负数，不等号为什么要反向'),'C-017');
 assert.equal(classify('去哪里查看我的星图'),'guide');
 assert.equal(suggestion({formal:{}}),null);
 const signal={root:'T00I2',category:'持续存在',ids:['r'],paths:[{record:'r',question:'Q061'}]};
 assert.equal(suggestion({formal:{quotient:signal},combined:{}}).topic,'C-026');
});

test('concepts retain all text and prioritise the longest match',()=>{
 const q='解一元一次不等式，要用到有理数的除法和不等号。<img>';
 const parts=concepts(q);
 assert.equal(parts.map(e=>e.text).join(''),q);
 assert.deepEqual(parts.filter(e=>e.topic).map(e=>e.topic),['C-018','C-026','C-017']);
 assert.equal(focusHint('为什么要反向'),'flip');
 const step={root:'T00I2',category:'未发现问题',ids:['1','2','3'],paths:[]};
 assert.equal(relatedTo('C-018',{quotient:step})[0].id,'C-026');
});
test('a closed branch keeps memory and hides descendants, not siblings',()=>{
 const d={id:'d',parent:'b',kind:'retake',topic:b.topic};
 const rows=[a,b,{...c,kind:'diverge'},d];
 assert.deepEqual(visibleCards(rows,['b']).map(n=>n.id),['a','c']);
 const nodes=cardLayout(rows);
 assert.equal(nodes[0].row,nodes[2].row);
 assert.equal(nodes[3].from.event,b);
 assert.equal(new Set(nodes.map(n=>[n.x,n.y].join())).size,4);
 assert.equal(learningMemories(rows)[0].latest.id,'d');
});
test('profile excludes pending records and separates supplements and missing evidence',()=>{
 const row={decision:'included',node_id:'N01',score:2,max_score:5};
 const result=countStages([row,{...row,score:1,max_score:1},{...row,decision:'pending'},
  {...row,node_id:'N03',score:0}]);
 assert.deepEqual(result.map(s=>s.rate),[50,null,0]);
 assert.equal(result[0].count,2);
});

const corrected={
 root:'T01I2',category:'已改正',ids:Array.from({length:10},(_,i)=>'R'+i),
 paths:[{question:'Q004',record:'FR0003'},{question:'Q012',record:'R2'}]
};
const history={formal:{
 combine:corrected,
 transfer:{root:'T02I1',category:'未发现问题',ids:['a','b','c'],paths:[]}
}};
const reply=(question,options={})=>prepareReply({question,history,topic:'C-018',...options});
test('corrected step gets one independent check, never a diagnosis dump or an unrelated lesson',()=>{
 const result=reply('我该先学什么？');
 assert.equal(result.id,'C-004');
 assert.match(result.answer,/合并同类项.*2 次.*没再出错/);
 assert.match(result.answer,/5a − 2a \+ b/);
 assert.doesNotMatch(result.answer,/证据|可观察|FR0003|Q004|解一元一次方程|PDF|3a \+ b|专项训练/);
 assert.ok(result.answer.length<130);
 assert.equal(result.request,undefined);
 const evidence=evidenceFor(suggestion(history));
 assert.match(evidence,/10 次.*2 次/);
 assert.match(evidence,/Q004 · FR0003/);
 const parent={topic:result.id,answer:result.answer};
 assert.match(reply('这道题怎么做？',{parent}).answer,/3a \+ b/);
 assert.doesNotMatch(reply('能给点提示吗？',{parent}).answer,/3a \+ b/);
 assert.match(reply('为什么要先学这个？',{parent}).answer,/不需要重学/);
});
test('prefer unresolved errors, distinguish skill from topic, never use N03 as the plan',()=>{
 const like={...corrected,category:'持续存在'};
 const result=reply('我哪里容易错？',{history:{formal:{...history.formal,like}}});
 assert.equal(practiceFor(result.answer),checks.like);
 assert.equal(practiceFor(reply('先练什么',{history:{formal:{},combined:{like}}}).answer),undefined);
 assert.match(reply('去括号怎么练？').answer,/还看不出/);
 assert.match(reply('我的薄弱点在哪里？').answer,/不用把.*当成弱项/);
 for(const q of ['我想知道我的问题出在哪','上次做错了，怎么提高？','我从哪里开始学？'])assert.equal(classify(q),'plan');
 assert.equal(classify('上次学了什么？'),'recap');
 assert.equal(classify('我的画像在哪里？'),'guide');
});
test('each skill has its own check and every local explanation stands alone',()=>{
 for(const [skill,task] of Object.entries(checks)){
  assert.ok(topics[origin(skill)],skill);
  assert.equal(task.length,4);
  assert.equal(practiceFor(task[1]),task);
 }
 for(const id of Object.keys(topics)){
  for(const style of ['简明','提问','举例']){
   const text=lesson(id,style,'explain');
   assert.ok(text.length>12,id);
   assert.doesNotMatch(text,/undefined|PDF|§|可回查|直接错误证据/);
  }
 }
});
test('follow-up intent controls how the topic is explained, original text stays private',()=>{
 const why=reply('同类项为什么只加系数？');
 assert.match(why.answer,/3 个 x.*2 个 x.*5 个 x/);
 assert.equal(why.request.focusHint,'combine');
 assert.equal(why.request.bridgeTopic,undefined);
 assert.match(reply('同类项怎么判断？').answer,/遮住/);
 assert.match(reply('我还是没听懂',{topic:'C-004'}).answer,/糖/);
 assert.match(reply('为什么不等号要反向？').answer,/−2 > −3/);
 assert.match(reply('同除以正数不等号方向变吗？').answer,/顺序不变/);
 const payload=reply('请解释去括号 private-marker',{parent:{topic:'C-017',answer:'private-history'}});
 assert.doesNotMatch(JSON.stringify(payload.request),/private|FR0003|C-017/);
});

test('AI planning passes goals, not a local ranking or the original question',()=>{
 const ask=question=>prepareReply({question,useAI:true,topic:'C-026'});
 const reply=ask('结合我的画像和长期记忆，我只有10分钟，想先独立试试，该先学什么？private');
 assert.deepEqual(reply,{advice:{goal:'先学什么',time:'短时',minutes:10,preference:'独立尝试',focus:null,rethink:false}});
 assert.equal(ask('合并同类项怎么提高？').advice.focus,'C-004');
 assert.equal(ask('最近哪里薄弱？').advice.goal,'定位困难');
 assert.equal(ask('我这周应该怎么复习？').advice.time,'一周');
 assert.equal(ask('还有别的建议吗？').advice.rethink,true);
 assert.equal(ask('如何提升？请结合例子').advice.preference,'结合例子');
 assert.equal(classify('我在哪里查看画像？'),'guide');
 assert.equal(classify('长期记忆怎么打开？'),'guide');
});

test('AI can explain an earlier recommendation without reusing the local exercise answer',()=>{
 const history={formal:{combine:{root:'T01I2',category:'已改正',ids:['x'],paths:[{record:'x'}]}}};
 const args={topic:'C-004',history,question:'我该先学什么？'};
 const parent=prepareReply(args);
 assert.equal(parent.adviceSource,'local');
 const why=prepareReply({...args,parent:{...parent,topic:parent.id},useAI:true,question:'为什么推荐这道题？'});
 assert.equal(why.advice.goal,'解释推荐理由');
 assert.equal(why.advice.focus,'C-004');
 assert.equal(why.answer,undefined);
});

test('short follow-ups adjust the model plan while keeping the previous topic',()=>{
 const ask=question=>prepareReply({question,useAI:true,topic:'C-026',
  parent:{topic:'C-004',answer:'先试着合并同类项。',adviceSource:'ai'}}).advice;
 assert.equal(ask('但是我只有10分钟').minutes,10);
 assert.equal(ask('说得再具体一点').focus,'C-004');
 assert.equal(ask('为什么呢？').goal,'解释推荐理由');
 assert.equal(ask('换个方向').focus,null);
});

test('independent practice and exams retain their four separate denominators',()=>{
 const row={node_id:'H1',decision:'included',score:3,max_score:4};
 const stages=countStages([row,{...row,node_id:'N01',score:1},{...row,node_id:'H2',decision:'unscored'}],true);
 assert.deepEqual(stages.map(s=>s.id),['H1','N01','H2','N02']);
 assert.deepEqual(stages.map(s=>s.rate),[75,25,null,null]);
});
