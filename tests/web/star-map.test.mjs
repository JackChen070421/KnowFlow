import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {makeTopics,logicRanks,captionLevel,rotateCamera,projectPoint} from '../../src/knowflow/web/static/star-geometry.mjs';
import {finalsCourse} from '../../src/knowflow/web/static/star-curriculum.mjs';
import {pointResult,indicatorIssues} from '../../src/knowflow/web/static/star-student.mjs';
import {ecology,traceRoots} from '../../src/knowflow/web/static/star-growth.mjs';
import {exercises} from '../../src/knowflow/web/static/star-practice.mjs';

const graph=finalsCourse().curriculum_graph;
const legacy=JSON.parse(readFileSync(new URL('../../knowledge/curriculum_graph.json',import.meta.url)));

test('student stars use graded questions once, preserve missing evidence and respect replay states',()=>{
 const node={question_ids:['q','q','r'],indicator_ids:['K']};
 const items={q:{earned:1,possible:2,count:1},r:{earned:3,possible:3,count:1}};
 assert.deepEqual(pointResult(node,{items}),{percent:80,count:2,mastered:true});
 assert.equal(pointResult(node,{items:{}}).percent,null);
 const state={knowledge_id:'K',mastery:.75,evidence_count:2,status:'mastered'};
 assert.deepEqual(pointResult(node,{profile:{knowledge_states:[state]}}),{percent:75,count:2,mastered:true});
 for(const n of [...graph.nodes,...legacy.nodes]){
  const [prompt,answers,key,reason]=exercises[n.node_id];
  assert.ok(prompt&&answers[key]&&reason);
 }
});

test('diagnoses follow root indicators including both indicators of the number line',()=>{
 const node=graph.nodes.find(n=>n.node_id==='C-019');
 const issues=['T03I1','T00I2','T03I2'].map(root_indicator=>({root_indicator}));
 assert.deepEqual(indicatorIssues(node,{issues}),[issues[0],issues[2]]);
 assert.deepEqual(indicatorIssues(node,{profile:{}}),[]);
});

test('offline modules expose a working camera and contain no account question text',()=>{
 const html=readFileSync(new URL('../../examples/knowledge-map/index.html',import.meta.url),'utf8');
 const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const start=code.indexOf("modules['knowledge-map.js'].mountMap(");
 assert.ok(start>0);
 const {geometry,course}=runInNewContext(code.slice(0,start)+"({geometry:modules['star-geometry.mjs'],course})");
 const camera={az:0,tilt:geometry.restTilt,x:0,y:0,k:1};
 assert.equal(geometry.captionLevel(geometry.questionZoom),3);
 for(const t of geometry.makeTopics(course.curriculum_graph.nodes)){
  const projected=geometry.projectPoint(camera,t.xy);
  assert.ok(Object.values(projected).every(Number.isFinite));
 }
 assert.equal(Object.keys(course.questions).length,0);
});

test('the two editions only use the nodes and edges of their own curriculum',()=>{
 for(const [data,count,hubs] of [[legacy,21,3],[graph,28,4]]){
  const topics=makeTopics(data.nodes);
  assert.equal(topics.length,hubs);
  const ids=topics.flatMap(t=>t.slots.map(s=>s[0]));
  assert.equal(new Set(ids).size,count);
  assert.deepEqual(ids.sort(),data.nodes.map(n=>n.node_id).sort());
  const ranks=logicRanks(ids,data.edges);
  assert.deepEqual(ranks.flat().sort(),ids);
  for(const e of data.edges.filter(e=>e.relation_type==='prerequisite')){
   assert.ok(ranks.findIndex(r=>r.includes(e.source_node_id))<ranks.findIndex(r=>r.includes(e.target_node_id)));
  }
 }
 assert.equal(graph.edges.length,43);
 assert.equal(new Set(graph.nodes.flatMap(n=>n.question_ids)).size,76);
});
test('topic zoom never shows question numbers, even on a wide screen',()=>{
 for(const [k,level] of [[.8,0],[1,1],[1.44,1],[1.45,2],[2.5,2],[3.1,2],[3.2,3],[6,3]]){
  assert.equal(captionLevel(k),level);
 }
});
test('turning a zoomed and panned map keeps its anchor fixed',()=>{
 const view={az:.35,tilt:.6,k:3.4,x:.27,y:-.42};
 const anchor=[.42,-.5,.05],point=projectPoint(view,anchor);
 const rotated=rotateCamera(view,anchor,1,.08);
 const next=projectPoint(rotated,anchor);
 assert.ok(Math.hypot(next.x-point.x,next.y-point.y)<1e-9);
 assert.equal(rotated.k,view.k);
 assert.notEqual(rotated.az,view.az);
});
test('finals projection uses only supplied question text and never imports attempts',()=>{
 const scoped=finalsCourse({Q001:'合成练习',unknown:'忽略'});
 assert.deepEqual(Object.keys(scoped.questions),['Q001']);
 assert.equal(scoped.questions.Q001,'合成练习');
 assert.deepEqual(Object.keys(finalsCourse().questions),[]);
 assert.equal(scoped.attempts,undefined);
});

const byId=Object.fromEntries(graph.nodes.map(n=>[n.node_id,n]));
test('opposite-number comparisons count only toward inequality properties',()=>{
 const path={record:'a',question:'Q042',target:'T03I1'};
 const stage={negate:{root:'T03I1',ids:['a'],category:'待核实',paths:[path]}};
 assert.deepEqual(ecology(byId['C-017'],stage).ids,['a']);
 assert.deepEqual(ecology(byId['C-018'],stage).ids,[]);
 assert.deepEqual(traceRoots(byId['C-018'],stage,byId),[{...path,id:'C-017'}]);
});
const example={root:'T01I2',ids:['a','b'],category:'待核实',paths:[
 {record:'a',question:'Q061',target:'T03I1'},{record:'b',question:'Q055',target:'T02I1'}
]};
test('ecology uses observed operations, keeps missing distinct and restores corrected skills',()=>{
 const point=byId['C-004'],stage={combine:example};
 assert.equal(ecology(point).key,'unknown');
 assert.equal(ecology(point,{},true).key,'mist');
 assert.equal(ecology(point,stage).key,'dry');
 assert.equal(ecology(byId['C-005'],stage).key,'unknown');
 assert.equal(ecology(point,{combine:{...example,ids:['one'],paths:[]}}).key,'mist');
 const fixed={...example,category:'已改正',ids:['a','b','c','d']};
 assert.equal(ecology(point,{combine:fixed}).key,'alive');
 assert.equal(ecology(point,{combine:fixed,like:example}).key,'dry');
 assert.equal(ecology(point,{combine:fixed,like:example}).ids.length,4);
 assert.equal(ecology(point,stage).key,'dry');
});
test('trace only points to steps with direct errors on a related question and matching target',()=>{
 const node=byId['C-018'];
 assert.deepEqual(traceRoots(node,{combine:example},byId),[{...example.paths[0],id:'C-004'}]);
 assert.deepEqual(traceRoots(node,{combine:{...example,category:'已改正'}},byId),[]);
 assert.deepEqual(traceRoots(byId['C-025'],{combine:example},byId),[]);
 assert.deepEqual(traceRoots(node,{combine:{...example,root:'T00I1'}},byId),[]);
});
