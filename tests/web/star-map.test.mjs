import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {makeTopics,logicRanks,captionLevel,rotateCamera,projectPoint} from '../../src/knowflow/web/static/star-geometry.mjs';
import {finalsCourse} from '../../src/knowflow/web/static/star-curriculum.mjs';
import {chapterLinks,readingLinks,textbookLink} from '../../src/knowflow/web/static/textbook.mjs';
import {pointResult,indicatorIssues} from '../../src/knowflow/web/static/star-student.mjs';
import {worldFrame} from '../../src/knowflow/web/static/star-life.mjs';
import {ecology,traceRoots} from '../../src/knowflow/web/static/star-growth.mjs';
import {createMapLabels,placeQuestionCaption,relationPoint,relationTarget,relationHint,relationGroups,appendRelationSummary} from '../../src/knowflow/web/static/star-labels.mjs';
import {exercises} from '../../src/knowflow/web/static/star-practice.mjs';

const graph=finalsCourse().curriculum_graph;
test('textbook links start at each concept’s PDF page and require a local book',()=>{
 const books=['B02','B05','B06','B07'];
 for(const node of graph.nodes){
  const [id]=node.source_locator.split(' ');
  const [,page]=node.source_locator.match(/PDF(\d+)/);
  const link=textbookLink(node,books,()=>({}));
  assert.equal(link.textContent,'教材出处 · PDF 第 '+page+' 页 ↗');
  assert.equal(link.href,'/api/finals/books/'+id+'#page='+page);
  assert.equal(link.target,'_blank');
  assert.equal(link.rel,'noopener');
  assert.equal(textbookLink(node,books.filter(b=>b!==id)),null);
 }
 for(const pdf_page of [0,-1,1.5,undefined,'1#page=3']){
  assert.equal(textbookLink({...graph.nodes[0],pdf_page},books),null);
 }
 assert.equal(textbookLink(graph.nodes[0]),null);
});
test('finals scoring points and reverse links follow the diagnosis curriculum',()=>{
 const {steps}=JSON.parse(readFileSync(new URL('../../knowledge/finals_curriculum.json',import.meta.url)));
 assert.deepEqual(Object.fromEntries(graph.steps.map(s=>[s.step_id,s.step_indicators])),steps);
 for(const s of graph.steps){
  const linked=graph.nodes.filter(n=>n.step_ids.includes(s.step_id));
  assert.deepEqual(linked.map(n=>n.node_id).sort(),[...s.node_ids].sort());
  assert.deepEqual(new Set(linked.flatMap(n=>n.indicator_ids)),new Set(s.step_indicators));
  for(const n of linked)assert.ok(n.question_ids.includes(s.question_id));
 }
});
const legacy=JSON.parse(readFileSync(new URL('../../knowledge/curriculum_graph.json',import.meta.url)));

test('Chinese labels cover every exercise, indicator and scoring step without exposing IDs',()=>{
 const names=createMapLabels(graph.nodes);
 const ids=new Set(graph.nodes.flatMap(n=>n.question_ids));
 const titles=[...ids].map(names.question);
 assert.equal(new Set(titles).size,76);
 for(const title of titles)assert.match(title,/^[\p{Script=Han}]{2,9}$/u);
 assert.equal(names.question('Q075'),'负数乘方');
 for(const node of graph.nodes){
  for(const id of node.indicator_ids)assert.match(names.indicator(id),/^[\p{Script=Han}]+$/u);
  assert.doesNotMatch(names.source(node.source_locator),/B\d{2}/);
 }
 for(const step of graph.steps)assert.match(names.step(step.step_id),/^第[一二三四五六七八九]步$/);
 const old=createMapLabels([{title:'整式加减',indicator_ids:['K-02'],question_ids:['M-001','M-002']}],{'M-001':'M-001 · 去括号'});
 assert.equal(old.question('M-001'),'去括号');
 assert.equal(old.question('M-002'),'整式加减');
 assert.equal(old.indicator('K-02'),'整式加减');
});

test('the lesson links use direction for prerequisites and show both ends of symmetric links',()=>{
 const nodes=new Map(graph.nodes.map(n=>[n.node_id,{id:n.node_id,title:n.title}]));
 const edges=graph.edges.map(edge=>({edge,a:nodes.get(edge.source_node_id),b:nodes.get(edge.target_node_id),kind:edge.relation_type}));
 const groupsFor=p=>relationGroups(p,edges.filter(l=>l.a===p||l.b===p));
 const mixed=nodes.get('C-028'),groups=groupsFor(mixed);
 assert.deepEqual(groups.map(g=>[g.label,g.items.length]),[['先修',4],['后续',1]]);
 assert.equal(groups[1].items[0].b.title,'代入求值');
 for(const l of edges)for(const p of [l.a,l.b]){
  const group=groupsFor(p).find(g=>g.items.includes(l));
  const expected=l.kind==='prerequisite'?(l.a===p?'后续':'先修'):l.kind==='related_to'?'相关':'易混';
  assert.equal(group.label,expected);
  const peer=l.a===p?l.b:l.a;
  assert.equal(relationHint(p,peer,edges),expected+' '+peer.title);
 }
 const tag=(type,text)=>({type,text,children:[],append(...items){this.children.push(...items)},setAttribute(){}});
 const lesson=tag('div'),visited=[];
 appendRelationSummary(lesson,groups,mixed,{tag,button:(title,click)=>({title,click}),jump:id=>visited.push(id)});
 for(const row of lesson.children[0].children)for(const link of row.children[1].children)link.click();
 assert.deepEqual(visited.sort(),['C-002','C-024','C-025','C-026','C-027']);
});

test('sky hit testing follows the visible curve in either direction, including off-screen peers',()=>{
 const a={x:50,y:50},b={x:450,y:50},c={x:50,y:1050};
 const cross={a,b,mid:{x:250,y:106}},down={a,b:c,mid:{x:140,y:550}};
 const routes=[cross,down];
 assert.equal(relationTarget(routes,a,{x:250,y:78}),b);
 assert.equal(relationTarget(routes,b,{x:250,y:78}),a);
 assert.equal(relationTarget(routes,a,{x:83.75,y:300}),c);
 assert.equal(relationTarget(routes,a,{x:250,y:50}),null);
 assert.equal(relationTarget(routes,a,{x:250,y:88}),null);
 assert.equal(relationTarget(routes,a,{x:250,y:88},12),b);
 assert.equal(relationTarget(routes,c,{x:250,y:78}),null);
 assert.equal(relationTarget([],a,{x:250,y:78}),null);
 assert.equal(relationTarget([{a,b:a,mid:a}],a,a),null);
});

test('light travels outward on the clickable curve even from the target of a prerequisite',()=>{
 const a={x:80,y:30},b={x:680,y:30};
 const route={a,b,mid:{x:380,y:114},kind:'prerequisite'};
 for(const [start,end] of [[a,b],[b,a]]){
  assert.deepEqual(relationPoint(route,start,0),start);
  assert.deepEqual(relationPoint(route,start,1),end);
  assert.deepEqual(relationPoint(route,start,.5),{x:380,y:72});
  for(const t of [.1,.35,.7,.95]){
   const dot=relationPoint(route,start,t);
   assert.equal(relationTarget([route],start,dot,.01),end);
   assert.ok(Math.abs((dot.x-start.x)/(end.x-start.x)-t)<1e-6);
  }
 }
});

test('nearby sky links resolve to the closest stroke, independent of drawing order',()=>{
 const a={x:20,y:20},b={x:220,y:20},c={x:220,y:30};
 const routes=[{a,b,mid:{x:120,y:48}},{a,b:c,mid:{x:118.6,y:53}}];
 const pt={x:120,y:35};
 assert.equal(relationTarget(routes,a,pt),b);
 assert.equal(relationTarget(routes.reverse(),a,pt),b);
});

test('longer exercise captions reserve more space and a hovered exercise stays visible',()=>{
 const widths=[];
 for(const title of ['去括号','等式两边同减']){
  placeQuestionCaption({title,x:1,y:1,parent:{x:0,y:0}},(q,cls,x,y,w,h,force)=>{
   if(force)widths.push(w);
   return false;
  },true);
 }
 assert.deepEqual(widths,[50,86]);
});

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
 const load=hash=>runInNewContext(
  code.slice(0,start)+"({geometry:modules['star-geometry.mjs'],course})",{location:{hash}}
 );
 const {geometry,course}=load('');
 const camera={az:0,tilt:geometry.restTilt,x:0,y:0,k:1};
 assert.equal(geometry.captionLevel(geometry.questionZoom),3);
 for(const t of geometry.makeTopics(course.curriculum_graph.nodes)){
  const projected=geometry.projectPoint(camera,t.xy);
  assert.ok(Object.values(projected).every(Number.isFinite));
 }
 assert.equal(Object.keys(course.questions).length,0);
 assert.equal(course.materials,undefined);
 assert.equal(load('#textbooks').course.materials.length,4);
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
test('topic zoom never shows exercise labels, even on a wide screen',()=>{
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
test('section shortcuts use the first PDF page and further reading follows the selected concept',()=>{
 const create=()=>({});
 const pages=links=>links.map(a=>a.href.split('#page=')[1]).map(Number);
 const rational=graph.nodes.filter(n=>n.textbook==='B07');
 const books=['B02','B05','B06','B07'];
 assert.equal(chapterLinks(graph.nodes,books,create).length,18);
 assert.equal(graph.nodes.flatMap(n=>readingLinks(n,books,create)).length,15);
 assert.deepEqual(pages(chapterLinks(rational,['B07'],create)),[2,15,28]);
 assert.deepEqual(chapterLinks(rational,[]),[]);
 assert.deepEqual(rational.map(node=>pages(readingLinks(node,['B07'],create))),
  [[4,6],[8],[10],[16,18],[21,22],[29],[23,37]]);
 for(const [id,book,expected] of [['C-007','B05',[36,38]],['C-019','B02',[7,19]]]){
  assert.deepEqual(pages(readingLinks(byId[id],[book],create)),expected);
  assert.deepEqual(readingLinks(byId[id],[]),[]);
 }
 assert.deepEqual(pages(chapterLinks(graph.nodes,['B06'],create)),[2,11,24,41,44,48,54]);
});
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

test('growth settles at full life and keeps rotating until a new opening',()=>{
 const dry={life:.02,fog:.04},alive={life:1,fog:0};
 const frame=t=>worldFrame(dry,alive,t,true);
 assert.equal(frame(0).life,dry.life);
 assert.ok(frame(1500).life>dry.life&&frame(1500).life<1);
 let last=frame(3800);
 for(const time of [4000,12000,119000,300000]){
  const next=frame(time);
  assert.equal(next.life,1);
  assert.equal(next.fog,0);
  assert.ok(next.phase>last.phase);
  last=next;
 }
 assert.equal(frame(0).life,dry.life);
 assert.deepEqual(worldFrame(dry,alive,0,false),worldFrame(dry,alive,60000,false));
});
