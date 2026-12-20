import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layout} from '../../src/knowflow/web/static/teacher-network.mjs';
import {chain,concept,pct,summarize} from '../../src/knowflow/web/static/teacher-evidence.mjs';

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
