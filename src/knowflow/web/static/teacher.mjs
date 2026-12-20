import {starTemplate} from './star-template.mjs';
import {createNetwork,className} from './teacher-network.mjs';
import {tag,btn,box,small,pct,title,concepts,concept,chain,personalSky,statsCard,answerCard,summarize} from './teacher-evidence.mjs';

const $=id=>document.getElementById(id);
const panel=$('panel'),bar=$('bar'),host=$('star-host');
const template=document.createElement('template');
template.innerHTML=starTemplate;
const defs=template.content.querySelector('.defs');
defs.style.cssText='position:absolute;width:0;height:0';
document.body.prepend(defs);
$('brand').prepend(template.content.querySelector('#brand svg'));
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',`<svg class="ic" aria-hidden="true"><use href="#i-${el.dataset.icon}"></use></svg>`));
$('animate').checked=!matchMedia('(prefers-reduced-motion:reduce)').matches;

let roster=[],providers={},student=null,stage='formal',days=7,sky=null,active=null,step=0,play=null;
let view='home',reply=null,filtered=null,selectedConcept=null,generation=0,request=null,config={},timer;
const classroom=()=>$('classroom').value;
const scope=()=>roster.filter(s=>!classroom()||s.classroom===classroom());
const person=id=>roster.find(s=>s.id===id);
const name=id=>person(id)?.name||id;
const display=id=>name(id)===id?id:name(id)+' · '+id;
const network=createNetwork($,n=>n.id?select(n.id):setClass(n.cid));
const paragraph=s=>tag('p',s);
const options=(list,chosen,run,label)=>{
 const select=tag('select');select.setAttribute('aria-label',label);
 for(const [id,text] of list)select.add(new Option(text,id,false,id===chosen));
 select.onchange=()=>run(select.value);return select;
};
function notice(text){
 clearTimeout(timer);$('status').textContent=text;
 timer=setTimeout(()=>$('status').textContent='',3500);
}
function stop(){
 clearInterval(play);play=null;
}
function cancel(){
 stop();generation++;request?.abort();request=null;
 $('ask').querySelector('button').disabled=false;
}
async function api(op,payload,signal){
 const res=await fetch('/api/finals/teacher/'+op,{method:payload?'POST':'GET',signal,
  headers:{'Content-Type':'application/json','X-KnowFlow-Teacher':'1'},body:payload?JSON.stringify(payload):undefined});
 if(res.status===401){location.replace('/login');throw Error('登录已过期')}
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'查询未完成，请重试。');
 return data
}
async function load(fn,done){
 cancel();const version=generation;
 request=new AbortController();
 try{const data=await fn(request.signal);if(version===generation)done(data)}
 catch(e){if(version===generation&&e.name!=='AbortError')notice(e.message)}
 finally{if(version===generation){request=null;$('ask').querySelector('button').disabled=false}}
}
function leaveSky(){
 stop();sky?.dispose();sky=null;host.hidden=true;$('network').hidden=false;
 active=null;selectedConcept=null;document.body.classList.remove('wide');
}
function header(...items){
 bar.replaceChildren(...items);panel.replaceChildren();panel.scrollTop=0;
 $('scope').replaceChildren(small(student?display(student.id)+' · '+stageName():classroom()?className(classroom()):'全部授权班级'),
 btn(config.key?'AI 辅助':'本机规则',()=>$('config').click()));
 $('question').placeholder=student?'继续询问该生的情况…':'问星伴，哪些同学需要关注？';
}
function setClass(cid){
 $('query').value='';$('matches').hidden=true;
 $('classroom').value=cid;network.set(scope());home();
}
function clearReply(){
 reply=null;filtered=null;network.mark(null);renderList()
}
function home(keep=false){
 compareIds.clear();
 cancel();leaveSky();student=null;view='home';stage='formal';network.focus('');
 if(!keep)clearReply();else network.mark(filtered);
 const list=scope();
 header(tag('strong',classroom()?className(classroom()):'班级概览'),small(list.length+' 名学生'));
 const covered=list.filter(s=>s.records);
 const possible=covered.reduce((v,s)=>v+s.possible,0),got=covered.reduce((v,s)=>v+s.score,0);
 const rate=tag('div',pct(possible?got/possible:null),'rate');
 rate.style.setProperty('--portion',(possible?got/possible*100:0)+'%');
 if(!reply)panel.append(box('metric',rate,box('',small('正式测验 · 得分率'),tag('h2',covered.length+' 人有作答'),small(list.length-covered.length+' 人暂无有效记录'))));
 if(reply){
  panel.append(box('insight',tag('b','✦ 星伴查询'),paragraph(reply.message),btn('清除筛选',()=>home())));
 }else{
  panel.append(box('insight',tag('b','✦ 星伴 · 了解学生'),paragraph('点击学生星球查看画像，或按操作和证据找人。'),
   box('actions',quick('同分异因'),quick('商错但方向正确'),quick('持续存在'),quick('补充后谁改判了'))));
 }
 const shown=filtered?list.filter(s=>filtered.includes(s.id)):list;
 panel.append(tag('h3',filtered?'符合条件 · '+shown.length+' 人':'学生名册'));
 for(const s of shown)panel.append(studentRow(s));
 if(!shown.length)panel.append(paragraph('当前没有匹配学生。'));
 renderList()
}
function studentRow(s){
 const row=btn('',()=>select(s.id,reply?.action==='changes'?'combined':'formal',reply?.skill),'student');
 const img=new Image();img.alt='';img.src='/orbit.svg';
 row.append(img,tag('strong',display(s.id)),small(className(s.classroom)),tag('span',pct(s.rate)));
 return row
}
let sorting='id';
const compareIds=new Set();
function renderList(){
 const oldScroll=$('roster').scrollTop;
 const list=scope().filter(s=>!filtered||filtered.includes(s.id));
 $('count').textContent=`${list.length} / ${scope().length} 名学生`;
 if($('roster').hidden)return;
 list.sort((a,b)=>sorting==='id'?a.id.localeCompare(b.id):(b[sorting]??-1)-(a[sorting]??-1));
 const run=btn('对照所选',()=>compare(...compareIds),'primary');run.disabled=compareIds.size!==2;
 const top=box('hudtitle',options([['id','按编号'],['rate','按正式得分率'],['records','按作答量']],sorting,s=>{sorting=s;renderList()},'排序'),run);
 $('roster').replaceChildren(top);
 for(const s of list){
  const cb=tag('input');cb.type='checkbox';cb.checked=compareIds.has(s.id);cb.setAttribute('aria-label','选择 '+s.id);
  cb.onchange=()=>{
   if(cb.checked&&compareIds.size>=2){cb.checked=false;notice('请先取消一名学生');return}
   if(cb.checked)compareIds.add(s.id);else compareIds.delete(s.id);
   run.disabled=compareIds.size!==2;
  };
  const row=box('student',box('',cb,btn(display(s.id),()=>select(s.id),'link')),small(className(s.classroom)),tag('span',s.records+' 份'),tag('span',pct(s.rate)));
  $('roster').append(row)
 }
 $('roster').scrollTop=oldScroll;
}
function listMode(on){
 $('list').setAttribute('aria-pressed',String(on));$('sky').setAttribute('aria-pressed',String(!on));
 $('roster').hidden=!on;$('zoom').hidden=$('tips').hidden=on;
 renderList()
}
function stageName(){return {first:'仅 N01',formal:'正式测验',combined:'含 N03 复核'}[stage]}
function phaseSelect(){
 const opt=[['first','仅 N01'],['formal','正式测验']];
 if(student.has_supplement)opt.push(['combined','含 N03 复核']);
 return options(opt,stage,value=>select(student.id,value,active?.skill,!!sky),'诊断阶段');
}
function select(id,phase='formal',skill='',enter=false,answer=null,focus=null){
 $('matches').hidden=true;$('query').value='';
 return load(signal=>api('student',{student:id,stage:phase,days},signal),data=>{
  if(phase==='combined'&&!data.has_supplement){
   notice('该生暂无有效 N03，保留正式判断。');return select(id,'formal',skill,enter,answer,focus)
  }
  leaveSky();student=data;stage=data.stage;network.mark(filtered);network.focus(id);
  if(enter||focus||(skill&&!answer))enterSky(skill,focus);
  else profile(answer);
  if(config.key&&!answer&&!enter&&!focus)ask('总结该生情况',true);
 })
}
function profile(answer=null){
 view='student';header(btn('← 学生网络',()=>home(true)),phaseSelect());
 const s=student;
 const avatar=new Image();avatar.src='/orbit.svg';avatar.alt='';avatar.width=32;
 panel.append(box('row',box('row',avatar,tag('h2',display(s.id))),small(className(person(s.id).classroom))),statsCard(s));
 const lead=box('insight',box('row',tag('b','✦ 星伴学情洞察'),btn('查看星图证据 →',()=>enterSky())),
    paragraph(answer?.message||summarize(s)),small(answer?.ai?'AI 辅助 · 请核对下方依据':'本机诊断 · 点击下方词条核对'));
 panel.append(lead);
 if(s.stage==='combined'){
  panel.append(small('N03 只用于复核，正式得分不变。'));
  for(const c of s.changes){
   panel.append(btn(c.label+' · '+c.before+' → '+c.after,()=>enterSky(c.skill),'issue'));
   panel.append(refButtons(c.refs))
  }
  if(!s.changes.length)panel.append(paragraph('没有相关新增判断。'))
 }
 const head=s.issues.slice(0,3);for(const i of head)panel.append(issueButton(i));
 if(s.issues.length>3){
  const more=tag('details');more.append(tag('summary','另有 '+(s.issues.length-3)+' 项诊断'));
  for(const i of s.issues.slice(3))more.append(issueButton(i));
  panel.append(more)
 }
 panel.append(box('actions',quick('相似学生'),quick('同分异因'),btn('加入对照',()=>pickPair(s.id),'pill')));
 const timeline=tag('details');
 timeline.append(tag('summary','分次表现与全部作答 · '+s.refs.length+' 份'));
 for(const [id,m] of Object.entries(s.nodes)){
  timeline.append(tag('h3',id+(id==='N03'?' · 补充':'')+'　'+pct(m.rate)),
   refButtons(s.refs.filter(r=>r.node_id===id).map(r=>r.record_id)))
 }
 panel.append(timeline,behaviorCard(s));
}
function behaviorCard(s){
 const card=box('card',box('row',tag('strong','学习行为摘要'),options([['7','近 7 天'],['30','近 30 天']],String(days),v=>{
  days=Number(v);select(s.id,stage)
 },'行为统计范围')));
 const labels={ask:'提问',alternate:'换讲法',diverge:'发散',retake:'重答',hint:'提示',retry:'重试',pass:'独立答对',assisted:'帮助后答对',done:'自述完成'};
 if(!s.behavior.topics.length)card.append(paragraph('暂无可用的本机学习行为。'));
 for(const t of s.behavior.topics){
  card.append(btn(title(t.topic),()=>enterSky('',t.topic),'link'),paragraph(Object.entries(t.counts).map(([k,v])=>labels[k]+' '+v+' 次').join(' · ')));
 }
 card.append(small('本机行为汇总，独立于正式测验。无记录不代表没有学习。'));return card
}
function issueButton(i){
 const b=btn('',()=>enterSky(i.skill),'issue'+(active===i?' active':''));
 b.append(tag('span',i.label),tag('small',i.category+' ›',i.category==='持续存在'?'warm':''));
 return b;
}
function refButtons(ids){
 const row=box('actions');
 for(const id of ids){
  const r=student.refs.find(r=>r.record_id===id);
  if(!r)continue;
  const repeated=student.refs.filter(ref=>ref.material_id===r.material_id);
  const b=btn(r.material_id+(r.node_id==='N03'?' · 补充':'')+(r.repeat_of?' · 重做 '+repeated.indexOf(r):''),()=>openRecord(id));
  b.title=r.node_id+' · '+id;row.append(b);
 }
 return row;
}
function openRecord(id){
 const s=student;
 return load(signal=>api('evidence',{student:s.id,stage,record:id},signal),data=>{
  const old=[...panel.childNodes],oldBar=[...bar.childNodes],scroll=panel.scrollTop;
  const before=view;view='record';
  header(btn('← 返回依据',()=>{view=before;panel.replaceChildren(...old);bar.replaceChildren(...oldBar);panel.scrollTop=scroll}),small(display(s.id)));
  panel.append(answerCard(data,active?.skill));
 })
}
function enterSky(skill='',focus=null){
 cancel();view='evidence';document.body.classList.add('wide');
 $('network').hidden=true;host.hidden=false;
 if(!sky)sky=personalSky(host,student,id=>{
  cancel();view='evidence';selectedConcept=id;active=null;drawEvidence()
 });
 active=student.issues.find(i=>i.skill===skill)||null;selectedConcept=focus;step=0;
 if(active)selectedConcept=chain(active,student)[0]?.focus||active.focus;
 sky.locate(selectedConcept);drawEvidence();
}
function drawEvidence(){
 header(btn('← 个人画像',()=>{cancel();leaveSky();profile()}),phaseSelect());
 panel.append(tag('h2',display(student.id)+' · 星图证据'));
 if(selectedConcept){
  const c=concept(selectedConcept);
  const signals=student.signals.filter(o=>o.focus===selectedConcept);
  const ids=[...new Set(signals.filter(o=>['error','correct'].includes(o.verdict)).map(o=>o.record))];
  const related=student.refs.filter(r=>c.question_ids.includes(r.material_id)&&!ids.includes(r.record_id));
  const role=active&&active.focus!==selectedConcept?(step===0?'失分位置':'对照知识点'):'';
  const info=box('card',tag('strong',c.title),paragraph(role?role+' · 根因核查请看「'+title(active.focus)+'」':ids.length?ids.length+' 份作答有直接观察':'没有可定位的直接观察。'));
  if(!active){
   info.append(refButtons(ids));
   if(related.length)info.append(small('相关题目 · 题目关联不代表该步骤出错'),refButtons(related.map(r=>r.record_id)));
  }
  panel.append(info)
 }
 panel.append(small('✦ '+summarize(student)));
 const items=student.issues.slice().sort((a,b)=>Number(b===active||b.focus===selectedConcept)-Number(a===active||a.focus===selectedConcept));
 if(!items.length)panel.append(paragraph('暂无问题词条，可选择知识点查看作答覆盖。'));
 for(const i of items){
  panel.append(issueButton(i));
  if(i!==active)continue;
  const steps=chain(i,student);
  const buttons=box('actions');
  const player=btn(play?'暂停':'播放依据',()=>{
   if(play){stop();drawEvidence();return}
   step=0;sky.locate(steps[0].focus);
   play=setInterval(()=>{
    if(step+1>=steps.length){stop();drawEvidence();return}
    step++;selectedConcept=steps[step].focus;sky.locate(selectedConcept);drawEvidence()
   },3200);
   selectedConcept=steps[0].focus;drawEvidence();
  });
  buttons.append(player,quick('为什么这样判断'));
  panel.append(paragraph(i.explanation),buttons);
  steps.forEach((item,index)=>{
   const b=btn('',()=>{stop();step=index;selectedConcept=item.focus;sky.locate(item.focus);drawEvidence()},'step'+(index===step?' active':''));
   b.append(tag('strong',(index+1)+'　'+item.label),small(item.note));
   panel.append(b,refButtons(item.ids));
   if(index===step)requestAnimationFrame(()=>b.scrollIntoView({block:'nearest'}))
  });
 }
 panel.append(small('知识定位为教学映射，具体判断以作答为准。'));
}
function pickPair(sid){
 cancel();leaveSky();view='pair';document.body.classList.add('wide');
 header(btn('← 返回',()=>student?select(student.id,stage):home(true)),tag('strong','两人对照'));
 const choices=scope().map(s=>[s.id,display(s.id)+' · '+className(s.classroom)]);
 const left=options([['','选择第一名学生'],...choices],sid||'',()=>{},'第一名学生');
 const right=options([['','选择第二名学生'],...choices],'',()=>{},'第二名学生');
 panel.append(tag('h2','对照同一题的作答'),paragraph('按现有筛选范围选择两名学生，或让星伴寻找同分异因候选。'),box('pair',left,right),
  btn('查看共同题',()=>compare(left.value,right.value),'primary block'),box('actions',quick('同分异因'),quick('近分对照')))
}
function compare(a,b,lead=''){
 if(!a||!b||a===b){notice('请选择两名不同的学生。');return}
 load(signal=>api('compare',{student:a,peer:b,stage},signal),d=>{
  pickPair(a);network.focus('');network.mark([a,b]);panel.replaceChildren(tag('h2',display(a)+'　与　'+display(b)),
    small(stageName()+' · '+d.items.length+' 道共同题'),paragraph(lead||'对齐同一题目的过程，分别核查实际错误与连带失分。'),
    btn('重新选择',()=>pickPair(a)));
  if(!d.items.length){panel.append(paragraph('当前范围无共同题目，无法作同题对照。'));return}
  const target=box('');
  const show=idx=>{
   const t=d.items[idx];
   const left=options(t.left.map(r=>[r.record_id,r.record_id+' · '+r.score+' 分']),t.left[0].record_id,fetchPair,'左侧记录');
   const right=options(t.right.map(r=>[r.record_id,r.record_id+' · '+r.score+' 分']),t.right[0].record_id,fetchPair,'右侧记录');
   const work=box('pair');
   target.replaceChildren(box('pair',btn(display(a)+' ›',()=>select(a,stage)),btn(display(b)+' ›',()=>select(b,stage))),box('pair',left,right),work);
   function fetchPair(){
    load(signal=>Promise.all([a,b].map((sid,i)=>api('evidence',{student:sid,stage,record:i?right.value:left.value},signal))),rs=>work.replaceChildren(...rs.map(r=>answerCard(r))))
   }
   fetchPair()
  };
  const list=d.items.map((t,i)=>[String(i),t.node+' · '+t.item+(t.left.concat(t.right).some(r=>r.carried.length)?' · 含连带失分':'')]);
  panel.append(options(list,'0',i=>show(Number(i)),'共同题目'),target);
  show(0);
 })
}
function quick(q){return btn(q,()=>ask(q),'pill')}
function ask(q,auto=false){
 q=q.trim();if(!q)return;
 const payload={...config,question:q,stage,days,classroom:classroom(),student:student?.id,skill:active?.skill};
 const run=load(signal=>api('ask',payload,signal),data=>{
  if(data.action==='review_student')return select(data.ids[0],'combined');
  if(data.action==='compare')return compare(...data.ids,data.message);
  if(data.action==='student'){
   const id=data.ids[0];
   if(student?.id!==id)return select(id,stage,data.skill,false,data);
   if(!auto&&data.skill)enterSky(data.skill);
   else{leaveSky();profile(data);return}
   panel.prepend(box('insight',tag('b',data.ai?'星伴 · AI 选择依据':'星伴 · 本机核对'),paragraph(data.message)));
   panel.scrollTop=0;return
  }
  if(auto)return;
  reply=data;filtered=data.ids;home(true);network.mark(filtered);compareIds.clear();renderList();
 });
 $('ask').querySelector('button').disabled=true;
 return run
}
function suggestions(){
 const value=$('query').value.trim().toLowerCase(),matches=$('matches');
 matches.replaceChildren();matches.hidden=!value;if(!value)return;
 function add(text,fn){
  matches.append(btn(text,()=>{matches.hidden=true;$('query').value='';fn()},''))
 }
 for(const s of scope().filter(s=>(s.id+' '+s.name).toLowerCase().includes(value)).slice(0,7))add(display(s.id)+' · '+className(s.classroom),()=>select(s.id));
 if(student){
  for(const n of concepts.filter(n=>n.title.includes(value)||n.node_id.toLowerCase()===value).slice(0,5))
   add(n.title,()=>enterSky('',n.node_id));
  for(const r of student.refs.filter(r=>r.material_id.toLowerCase()===value))add(r.node_id+' · '+r.material_id,()=>openRecord(r.record_id))
 }
 add('问星伴　'+value,()=>ask(value))
}
$('query').oninput=suggestions;
$('query').onkeydown=e=>{if(e.key==='Enter')$('matches').firstElementChild?.click()};
document.addEventListener('click',e=>{if(!e.target.closest('#finder'))$('matches').hidden=true});
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'){
  if(!$('matches').hidden){$('matches').hidden=true;return}
  if(['record','pair','evidence','student'].includes(view))bar.querySelector('button')?.click();
  else home();
 }
 if(e.key==='/'&&!['INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();$('query').focus()}
});
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value);$('question').value=''};
$('pet').onclick=()=>{$('question').focus();notice('试问“谁和他同分不同因？”或“谁需要核实去括号？”')};
$('compare').onclick=()=>pickPair(student?.id);
$('sky').onclick=()=>listMode(false);$('list').onclick=()=>listMode(true);
$('classroom').onchange=()=>{compareIds.clear();setClass(classroom())};
$('brand').onclick=()=>{listMode(false);compareIds.clear();setClass('')};
$('help').onclick=()=>$('guide').showModal();
$('config').onclick=()=>$('settings').showModal();
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('provider').onchange=()=>$('model').value=providers[$('provider').value].model;
$('apply').onclick=()=>{
 if($('online').checked&&!$('key').value){$('key').focus();return}
 config=$('online').checked?{provider:$('provider').value,key:$('key').value,model:$('model').value}:{};
 if(!config.key)$('key').value='';
 $('settings').close();if(student)select(student.id,stage);else home()
};
$('logout').onclick=async()=>{
 cancel();config={};$('key').value='';
 const res=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json','X-KnowFlow-Logout':'1'},body:'{}'});
 if(res.ok||res.status===401)location.replace('/login')
};
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
api('bootstrap').then(data=>{
 roster=data.students;providers=data.providers;
 for(const id of [...new Set(roster.map(s=>s.classroom))].sort())$('classroom').add(new Option(className(id),id));
 for(const [key,p] of Object.entries(providers))$('provider').add(new Option(p.label,key));
 $('provider').onchange();setClass('');
}).catch(e=>{panel.replaceChildren(paragraph(e.message),btn('重新加载',()=>location.reload()))});
