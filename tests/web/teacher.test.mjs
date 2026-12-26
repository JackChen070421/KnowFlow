import {test} from 'node:test';
import assert from 'node:assert/strict';
import {className,layout,focusView,overviewAxes,dragView,networkTap} from '../../src/knowflow/web/static/teacher-network.mjs';
import {projectPoint,zoomCamera,wheelFactor,flightView,restTilt,rotateCamera} from '../../src/knowflow/web/static/star-geometry.mjs';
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

test('A background tap resets the class map without treating a drag or a node click as a reset',()=>{
 const start={x:20,y:30,button:null,pan:false,drag:false};
 const up={type:'pointerup',button:0};
 const end={x:21,y:31};
 assert.equal(networkTap(start,up,end),'background');
 assert.equal(networkTap({...start,button:{}},up,end),'node');
 assert.equal(networkTap({...start,drag:true},up,end),null);
 assert.equal(networkTap({...start,pan:true},up,end),null);
 assert.equal(networkTap(start,up,{x:23,y:34}),null);
 assert.equal(networkTap(start,{...up,button:2},end),null);
 for(const type of ['pointercancel','lostpointercapture']){
  assert.equal(networkTap(start,{...up,type},end),null);
 }
});

test('Rotating a two-class overview keeps both clusters inside the available frame',()=>{
 const students=Array.from({length:40},(_,i)=>({id:'X'+i,classroom:i<20?'a':'b'}));
 for(const [w,h] of [[464,646],[914,548],[350,206],[920,815]]){
  const scale=Math.sqrt(w*h);
  const nodes=layout(students,w,h).map(n=>({...n,pos:[n.x/w,n.y/h,(n.depth||0)/scale]}));
  const [a,b]=nodes.filter(n=>!n.id);
  assert.ok(a.x<b.x&&a.y<b.y);
  const axes=overviewAxes(nodes,w,h);
  for(const dy of [-1000,0,1000]){
   for(let i=0;i<24;i++){
    const view=dragView({...camera,x:0,y:0,k:1,az:0},null,-i*Math.PI/12/.005,dy,false,axes);
    for(const n of nodes){
     const p=projectPoint(view,n.pos);
     assert.ok(Math.abs(p.x*axes.rx)<=w/2+1e-6&&Math.abs(p.y*axes.ry)<=h/2+1e-6);
    }
   }
  }
 }
});

test('Class rotation preserves the pivot and zoom across a steep drag and return',()=>{
 const pivot=[.31,-.12,.02],axes={rx:913,ry:608};
 const start=projectPoint(camera,pivot);
 for(const [dx,dy] of [[12,70],[6,300],[12,70],[0,0]]){
  const view=dragView(camera,pivot,dx,dy,false,axes);
  near(view.k,camera.k);
  near(view.az,camera.az-dx*.005);
  near(view.tilt,rotateCamera(camera,pivot,-dx*.005,dy*.0045).tilt);
  const point=projectPoint(view,pivot);
  near(point.x,start.x);near(point.y,start.y);
 }
 const moved=projectPoint(dragView(camera,pivot,75,-38,true,axes),pivot);
 near((moved.x-start.x)*axes.rx*camera.k,75);
 near((moved.y-start.y)*axes.ry*camera.k,-38);
});

test('Vertical drags reach both student camera limits and reverse immediately',()=>{
 const axes={rx:920,ry:610};
 const drag=(start,dy)=>dragView(start,null,0,dy,false,axes);
 const low=drag(camera,-400),high=drag(low,800);
 near(low.tilt,.17);near(high.tilt,1.23);
 near(drag(low,1).tilt,.1745);
 near(drag(high,-1).tilt,1.2255);
 near(drag(drag(camera,85),-85).tilt,camera.tilt);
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

test('Class and student focus keep the whole authorized network in the frame throughout the flight',()=>{
 assert.equal(className('FC02'),'七年级（2）班');
 for(const [w,h,count] of [[960,620,40],[540,668,40],[340,210,80],[1230,670,80]]){
  const students=Array.from({length:count},(_,i)=>({id:'X'+i,classroom:'c'+Math.floor(i/20)}));
  const nodes=layout(students,w,h).map(n=>({...n,pos:[n.x/w,n.y/h,(n.depth||0)/Math.sqrt(w*h)]}));
  const axes=overviewAxes(nodes,w,h);
  const original=structuredClone(nodes);
  for(const az of [0,1.3]){
   let start={x:0,y:0,k:1,az,tilt:Math.PI/4};
   for(const target of [nodes[0],nodes[1],nodes[21],nodes.at(-1)]){
    const end=focusView(start,nodes,target,axes,w,h);
    assert.ok(end.k>1&&end.k<=1.7);
    for(const s of [0,.5,1]){
     const view=flightView(start,end,s);
     for(const n of nodes){
      const p=projectPoint(view,n.pos);
      assert.ok(Math.abs(p.x*view.k*axes.rx)<=w/2+1e-6);
      assert.ok(Math.abs(p.y*view.k*axes.ry)<=h/2+1e-6);
     }
    }
    start=end;
   }
  }
  assert.deepEqual(nodes,original);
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
