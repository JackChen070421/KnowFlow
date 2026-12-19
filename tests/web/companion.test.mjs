import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lineage, recall, topicFor, suggestion, classify, quizState} from '../../src/knowflow/web/static/companion-core.mjs';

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
