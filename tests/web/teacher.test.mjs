import {test} from 'node:test';
import assert from 'node:assert/strict';
import {className,layout,reframe,overviewScale} from '../../src/knowflow/web/static/teacher-network.mjs';
import {projectPoint,zoomCamera,wheelFactor,flightView,restTilt} from '../../src/knowflow/web/static/star-geometry.mjs';
import {chain,concept,pct,summarize,matchingIds,readings,addBranch,comparisonGroups,comparisonPair} from '../../src/knowflow/web/static/teacher-evidence.mjs';

test('Every student has one stable position independent of score and missing evidence',()=>{
 const students=Array.from({length:40},(_,i)=>({id:'X'+i,classroom:i<20?'a':'b'}));
 const a=layout(students,960,620),b=layout(students.map(s=>({...s,rate:.6})),960,620);
 const positions=nodes=>nodes.map(n=>[n.id,n.x,n.y]);
 assert.deepEqual(positions(a),positions(b));
 assert.equal(new Set(a.filter(n=>n.id).map(n=>n.id)).size,40);
 assert.ok(a.every(n=>Math.abs(n.x)<480&&Math.abs(n.y)<310));
 assert.equal(pct(null),'—');
 assert.equal(pct(0),'0%');
});

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const camera={x:.23,y:-.17,k:1.4,az:.4,tilt:restTilt};

test('Rotating a two-class overview keeps both clusters inside the available frame',()=>{
 const students=Array.from({length:40},(_,i)=>({id:'X'+i,classroom:i<20?'a':'b'}));
 for(const [w,h] of [[464,646],[914,548],[350,206]]){
  const scale=Math.min(w,h);
  const nodes=layout(students,w,h).map(n=>({...n,pos:[n.x/scale,n.y/scale,(n.depth||0)/scale]}));
  const [a,b]=nodes.filter(n=>!n.id);
  assert.ok(a.x<b.x&&a.y<b.y);
  for(const tilt of [.17,restTilt,1.23]){
   for(let i=0;i<24;i++){
    const view={az:i*Math.PI/12,tilt,x:0,y:0,k:1};
    const unit=overviewScale(nodes,view,scale,w,h);
    for(const n of nodes){
     const p=projectPoint(view,n.pos);
     assert.ok(Math.abs(p.x*unit)<=w/2+1e-6&&Math.abs(p.y*unit)<=h/2+1e-6);
    }
   }
  }
 }
});

test('Wheel and pinch keep the projected point under the pointer or moving midpoint',()=>{
 const p=[.18,.32,.03],start=projectPoint(camera,p);
 const anchor={x:400+start.x*camera.k*490,y:350+start.y*camera.k*320};
 const factor=wheelFactor({deltaY:-112,deltaMode:0});
 near(factor,wheelFactor({deltaY:-7,deltaMode:1}));
 near(factor*wheelFactor({deltaY:112,deltaMode:0}),1);
 assert.ok(factor>1);
 for(const dest of [anchor,{x:255,y:174}]){
  const next=zoomCamera(camera,camera.k*factor,anchor,dest,400,350,490,320);
  const q=projectPoint(next,p);
  near(400+q.x*next.k*490,dest.x);
  near(350+q.y*next.k*320,dest.y);
 }
});

test('Class filtering preserves planet identity and position at the start of a flight',()=>{
 const list=[{id:'a',classroom:'FC01'},{id:'b',classroom:'FC02'}];
 const planet=rows=>{
  const n=layout(rows,960,620,['FC01','FC02']).find(n=>n.kind==='class'&&n.cid==='FC02');
  return {...n,pos:[n.x/620,n.y/620,0]};
 };
 const a=planet(list),b=planet(list.slice(1));
 assert.equal(className(b.cid),'七年级（2）班');
 assert.equal(a.color,b.color);
 for(const [before,after] of [[a,b],[b,a]]){
  const start=reframe(camera,before,after),old=projectPoint(camera,before.pos);
  const center=projectPoint({...camera,x:0,y:0},after.pos);
  const end={...camera,x:center.x,y:center.y,k:1.7};
  for(const s of [0,.25,.5,.75,1]){
   const view=flightView(start,end,s),p=projectPoint(view,after.pos);
   near(p.x*view.k,old.x*camera.k*(1-s));
   near(p.y*view.k,old.y*camera.k*(1-s));
  }
 }
});

test('Evidence navigation separates the original problem from the root and the check',()=>{
 const issue={skill:'quotient',focus:'C-026',label:'符号',error_ids:['A','B'],correct_ids:[],
  support_ids:['C'],hint_ids:[],context_ids:[],distinct_items:2,opportunities:2,errors:2,alternative:'核对方向'};
 const data={refs:[{record_id:'A'}],signals:[{record:'A',skill:'quotient',point:'Q061P3'}]};
 const result=chain(issue,data);
 assert.equal(result[0].focus,'C-018');
 assert.equal(result.at(-1).focus,'C-026');
 assert.ok(result.every(item=>concept(item.focus)));
 assert.deepEqual(result.flatMap(item=>item.ids),['A','B','C']);
 assert.match(summarize({issues:[],refs:[],signals:[]}),/暂无/);
});

test('Similar groups highlight the union once, including the reference student',()=>{
 const groups=[{skill:'flip',ids:['A','B']},{skill:'quotient',ids:['B','C']}];
 assert.deepEqual(matchingIds(groups,['flip','quotient']),['A','B','C']);
 assert.deepEqual(matchingIds(groups,['quotient']),['B','C']);
 assert.deepEqual(matchingIds(groups,[]),[]);
});

test('Returning to a branch preserves siblings and descendants without conflating repeated questions',()=>{
 const root={children:[]};
 const issue=addBranch(root,{key:'flip:0'});
 const first=addBranch(issue,{key:'record:E1'});
 addBranch(issue,{key:'record:E2'});
 addBranch(root,{key:'quotient:0'});
 assert.equal(addBranch(root,{key:'flip:0'}),issue);
 assert.equal(addBranch(issue,{key:'record:E1'}),first);
 assert.equal(root.children.length,2);
 assert.equal(issue.children.length,2);
});

test('Reading links use only the referenced questions, even without a confirmed cause',()=>{
 const refs=[{record_id:'R',material_id:'Q061'},{record_id:'S',material_id:'Q007'}];
 const related=readings(refs,['R']);
 assert.ok(related.some(c=>c.node_id==='C-018'&&c.pdf_page===12&&c.textbook==='B02'));
 assert.ok(related.every(c=>c.question_ids.includes('Q061')));
 assert.deepEqual(readings(refs,['absent']),[]);
});

test('An older read-only server can group authorized profiles and fill missing pair summaries',async()=>{
 const scope={stage:'combined',classroom:'demo'},signal=new AbortController().signal;
 const api=async(op,p,token)=>{
  assert.equal(token,signal);
  assert.equal(p.classroom,scope.classroom);
  assert.equal(p.stage,scope.stage);
  if(op==='groups')throw Object.assign(Error('决赛数据只读模式。'),{status:403});
  if(op==='compare')return {items:[{item:'Q061'}]};
  assert.equal(op,'student');
  const id=p.student;
  return {id,overall:{records:1,rate:id==='A'?.5:.6},issues:[
   {skill:'flip',label:'方向',category:'待核实',errors:1},
   {skill:'past',category:'已改正',errors:2},
   {skill:'hint',category:'无法判断',errors:0},
   {skill:id,category:'偶发',errors:1}
  ]};
 };
 assert.deepEqual(await comparisonGroups(api,['A','B'],scope,signal),
  [{skill:'flip',label:'方向',ids:['A','B']}]);
 const pair=await comparisonPair(api,'B','A',scope,signal);
 assert.deepEqual(pair.summaries.map(s=>s.rate),[.6,.5]);
 assert.equal(pair.items[0].item,'Q061');
 assert.equal(pair.summaries[0].issues.length,2);
});

test('Comparison uses current responses directly and never retries a permission denial',async()=>{
 const signal=new AbortController().signal,scope={stage:'formal',classroom:''};
 const api=async op=>{
  if(op==='groups')return {groups:[]};
  if(op==='compare')return {items:[],summaries:[{issues:[]},{issues:[]}]};
  assert.fail('unexpected profile request');
 };
 assert.deepEqual(await comparisonGroups(api,['A','B'],scope,signal),[]);
 assert.equal((await comparisonPair(api,'A','B',scope,signal)).summaries.length,2);
 let calls=0;
 await assert.rejects(comparisonGroups(async()=>{
  calls++;throw Object.assign(Error('无法访问该教学范围。'),{status:403});
 },['A'],scope,signal),/无法访问/);
 assert.equal(calls,1);
});
