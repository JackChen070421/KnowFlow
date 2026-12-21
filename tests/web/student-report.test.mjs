import test from 'node:test';
import assert from 'node:assert/strict';
import {mathReply} from '../../src/knowflow/web/static/companion-core.mjs';
import {
  makeReport, practiceSteps, questionCode, diagnosisReason, changeNote, studyReply, reportLink, savedAdvice,
} from '../../src/knowflow/web/static/report-core.mjs';

function fixture(){
 const rows=['Q005','Q061','Q062','Q061','Q027','Q072','Q071'].map((material_id,n)=>({
  material_id,record_id:'R'+n,node_id:n===2||n===3?'N03':'N01',decision:n===5?'unscored':'included',
  score:n===6?2:1,max_score:2,process_raw:'private process',answer_raw:'private answer',
 }));
 const one={errors:1,opportunities:1},none={errors:0,opportunities:0};
 const entry={
  skill:'bracket',root_indicator:'T01I1',label:'括号内第二项未变号',paths:[],
  before:'待核实',after:'待核实',change:'未改判',added_ids:[],alternative:'继续核实',
  action_before:'核对负号',action_after:'核对负号',counts:{formal:one,supplement:none,combined:one},
  evidence:[{record_id:'R0',line:1,verdict:'error'},{record_id:'R5',verdict:'error'}],
 };
 const other={
  ...entry,skill:'flip',label:'未反转不等号',after:'持续存在',change:'改判',added_ids:['R2','R3'],
  counts:{formal:one,supplement:{errors:2,opportunities:2},combined:{errors:3,opportunities:3}},
  evidence:['R1','R2','R3'].map(record_id=>({record_id,line:2,verdict:'error'})),
  action_before:'写出过程',action_after:'练习同除以负数',
 };
 return makeReport({items:[entry,other],supplement_count:2,supplement_total:2,trace:{R3:{repeat_of:'R1'}}},rows);
}

function ask(doc,path,question){
 const answer=studyReply(doc,question,path);
 assert.ok(answer,question);
 assert.doesNotMatch(answer.answer,/private|undefined|\[object/);
 path.push({question,answer:answer.answer,topic:answer.id});
 return answer;
}

test('practice uses only selected stems, keeps authored probes and identifies repeats',()=>{
 const item={category:'无法判断',materials:['B02','Q044','Q049'],
  plan:{reused:['Q044'],probe:{id:'KF-test',prompt:'写过程'}}};
 const steps=practiceSteps(item,{Q049:'题干和选项',Q050:'无关材料'},{Q044:'历史题'});
 assert.deepEqual(steps.map(s=>s.prompt),['写过程','历史题','题干和选项']);
 assert.match(steps[1].label,/原题复盘/);
 assert.match(steps[2].label,/换题复核/);
});

test('joins scored records, preserves one unclassified loss and separates repeated questions',()=>{
 const doc=fixture();
 const [a,b]=doc.items;
 assert.equal(a.skill,'flip');
 assert.deepEqual(a.codes,['Q061','Q062']);
 assert.equal(a.node.node_id,'C-017');
 assert.equal(doc.changes.length,1);
 assert.equal(doc.lost.length,5);
 assert.equal(doc.lost.find(x=>!x.item).row.material_id,'Q027');
 assert.equal(b.evidence.length,1);
 assert.match(diagnosisReason(a,true),/1 次.*样本还少/);
 assert.match(diagnosisReason(a),/3 次.*超过一半/);
 assert.match(changeNote(a),/2 次.*1 次是同题重做.*待核实.*持续存在/);
 assert.match(changeNote(b),/没有涉及/);
});

test('uses the requested question through multiple turns, without disclosing raw work',()=>{
 const doc=fixture(),thread=[];
 assert.equal(questionCode('第2次测验第61题'),'Q061');
 assert.equal(questionCode('第2次测验'),null);
 assert.equal(questionCode('q5怎么错了'),'Q005');
 assert.match(ask(doc,thread,'Q062错在哪里').answer,/Q062.*第 2 行.*不等号/);
 assert.match(ask(doc,thread,'补测后有什么变化').answer,/待核实.*持续存在/);
 assert.equal(reportLink(doc,thread.at(-1)).tab,'compare');
 assert.match(ask(doc,thread,'为什么这样判断？').answer,/Q062.*继续核实/s);
 assert.match(ask(doc,thread,'怎么练？').answer,/练习同除以负数.*\n+配套自测/);
 assert.match(ask(doc,thread,'我只有10分钟').answer,/2 分钟.*\n5 分钟.*\n最后 3 分钟/);
 assert.equal(reportLink(doc,thread.at(-1)).skill,'flip');
 assert.match(ask(doc,thread,'只给提示不要答案').answer,/再比较两个商/);
 const simple=ask(doc,thread,'我没听懂');
 assert.deepEqual(Object.keys(simple.teach).sort(),['focusHint','intent','retake','style','topic']);
 assert.equal(simple.teach.topic,'C-017');
 assert.equal(studyReply(doc,'怎么打开我的画像',thread),null);
 assert.equal(studyReply(doc,'怎么用代入消元法解方程组',thread),null);
 assert.equal(studyReply(doc,'为什么天空是蓝色的',thread),null);
 assert.equal(ask(doc,thread,'第5题错在哪').skill,'bracket');
 assert.match(ask(doc,thread,'补测后有什么变化').answer,/没有涉及/);
 assert.match(ask(doc,thread,'全部补充记录有什么变化').answer,/1 项判断发生变化/);
});

test('missing, unscored and correct answers never get an invented error',()=>{
 const doc=fixture();
 assert.match(ask(doc,[],'Q027').answer,/核查/);
 assert.match(ask(doc,[],'Q071').answer,/没有失分/);
 assert.match(ask(doc,[],'Q072').answer,/没有找到/);
 assert.match(ask(doc,[],'Q999').answer,/没有找到/);
 assert.match(ask({...doc,supplement_count:0},[],'N03').answer,/没有有效评分/);
 assert.match(ask({...doc,supplement_count:0,supplement_total:0},[],'N03').answer,/还没有补充/);
 assert.match(ask(makeReport({items:[],trace:{}},[]),[],'我的错题').answer,/没有需要/);
 assert.equal(reportLink(doc,{answer:'普通对话'}),null);
 assert.match(ask(doc,[],'我的错题').answer,/5 次作答失分，涉及 4 道题/);
 assert.match(ask(doc,[],'我该先学什么？').answer,/练习同除以负数/);
 assert.equal(studyReply(doc,'我该先学什么？',[],'',true),null);
 assert.match(ask(doc,[],'Q061怎么改').answer,/先试这一步/);
});

test('history shows only AI recommendations for this exact operation',()=>{
 const doc=fixture();
 const event={topic:'C-017',skill:'flip',adviceSource:'ai',answer:'earlier'};
 const events=[event,{...event,answer:'latest'},{...event,skill:'positive'},{...event,adviceSource:'fallback'}];
 assert.equal(savedAdvice(events,doc.items[0]),'latest');
 assert.equal(savedAdvice(events,doc.items[1]),undefined);
});

test('simple linear tutor checks sign, equivalent fractions and substitutions in the same thread',()=>{
 const thread=[];
 function send(question){
  const {answer}=mathReply(question,thread);
  thread.push({question,answer});
  return answer;
 }
 assert.match(send('−2x + 4 > 10 怎么解'),/−2x > 6.*\n.*负数.*\n所以 x < −3/);
 assert.match(send('x>-3'),/检查关系符号/);
 assert.match(send('为什么要反向'),/同除以负数/);
 assert.match(send('怎么验算'),/x = −4.*12 > 10/);
 assert.match(send('x<-3 对吗'),/都正确/);
 assert.match(send('3x-1=1'),/x = 2\/3/);
 assert.match(send('x=4/6对吗'),/都正确/);
 assert.match(send('x=1/0对吗'),/分母不能为零/);
 assert.match(send('−x ≤ 2'),/x ≥ −2/);
 assert.match(send('2x+5>=6'),/x ≥ 1\/2/);
 for(const q of ['小明有2x+1=3元','0x=3','1<2x<3','x+y=4','3x²=9','2.5x+1=2','Q061怎么做']){
  assert.equal(mathReply(q,thread),null);
 }
 assert.equal(mathReply('怎么验算',[...thread,{question:'换一个话题',answer:'已切换'}]),null);
});
