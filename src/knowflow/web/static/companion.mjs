import {topics, lineage, quizState, topicFor, suggestion, plan, memoryLine, prerequisites, guide, classify, lesson, resumePoint} from './companion-core.mjs';
import {exercises} from './star-practice.mjs';

const icons={
 history:'M4 6v5h5 M4 11a8 8 0 1 1 2 7 M12 7v5l3 2',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4 M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',send:'M5 12l7-7 7 7M12 5v15',
};
const labels={ask:'追问',alternate:'另一种讲法',hint:'已看提示',pass:'未点提示答对',assisted:'提示或重试后答对',retry:'待再试',done:'自述已解决'};
function tag(type,text,cls){
 const e=document.createElement(type);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
}
function button(text,fn,cls){
 const e=tag('button',text,cls);e.type='button';e.onclick=fn;return e;
}
function icon(name,title,fn){
 const b=button('',fn,'icon');b.title=title;b.setAttribute('aria-label',title);
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
 return b;
}
function select(items,current,label){
 const s=tag('select');s.setAttribute('aria-label',label);
 for(const [id,name] of items)s.add(new Option(name,id,false,id===current));
 return s;
}
export function mount(progress){
 const host=tag('div');document.body.append(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<link rel="stylesheet" href="/companion.css">
 <button id="pet" hidden title="打开星伴 · 可拖动" aria-label="打开星伴" aria-expanded="false">
  <img alt="" draggable="false" src="/orbit.svg"><span>星伴</span>
 </button>
 <aside hidden role="region" aria-label="星伴学习助手">
  <div id="head"><img alt="" src="/orbit.svg"><div><strong>星伴</strong><small id="mode"></small></div></div>
  <div id="bar"></div><div id="body"></div><div id="notice" role="status"></div>
  <form id="ask"><div id="quick"></div><div id="box"><textarea rows="2" maxlength="400" aria-label="问星伴" placeholder="哪里不明白？接着问我…"></textarea></div></form>
 </aside>`;
 const $=s=>root.querySelector(s),pet=$('#pet'),panel=$('aside'),body=$('#body'),bar=$('#bar'),input=$('textarea'),notice=$('#notice');
 const recommended=suggestion(progress.history);
 let state,page='chat',busy=false,config=null,selected='',sky='',quiz=false,drag,skip=false;
 const current=()=>state.events.find(e=>e.id===state.active);
 const topic=()=>selected||current()?.topic||sky||recommended?.topic||'C-018';
 const name=id=>topics[id].title;
 const actions=(...buttons)=>{const d=tag('div',null,'actions');d.append(...buttons);return d};
 function say(text){notice.textContent=text}
 async function api(op,params={}){
  const opts={headers:{'X-KnowFlow-Companion':'1','X-KnowFlow-Viewer':encodeURIComponent(progress.student_id),'Content-Type':'application/json'}};
  if(op){
   opts.method='POST';
   opts.body=JSON.stringify({op,viewer:progress.student_id,revision:state.revision,...params});
  }
  const res=await fetch('/api/finals/companion',opts);
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'学伴暂不可用');
  return result;
 }
 async function transact(fn){
  if(busy)return;
  busy=true;panel.setAttribute('aria-busy','true');body.inert=true;bar.inert=true;$('#ask').inert=true;
  say('正在整理学习记录…');
  try{await fn();render()}
  catch(e){say(e.message||'保存失败，请再试一次。')}
  finally{busy=false;panel.removeAttribute('aria-busy');body.inert=false;bar.inert=false;$('#ask').inert=false}
 }
 function show(where){
  if(busy||!state)return;
  page=page===where?'chat':where;quiz=false;render();
 }
 function focus(id,choice=''){
  return transact(async()=>{
   state=await api('focus',{parent:id});selected=choice;page='chat';quiz=false;input.value='';
  });
 }
 async function write(kind,question,answer,id=topic(),parent=state.active){
  state=await api('append',{kind,question,answer,topic:id,parent});
  selected='';page='chat';quiz=kind==='hint'||kind==='retry';input.value='';
 }
 function log(...args){return transact(()=>write(...args))}
 function ask(raw,mode='ask',forced=''){
  const q=raw.trim();if(!q)return;
  if(/sk-[\w-]{10,}|Bearer\s+\S+|api[_ -]?key\s*[:=]/i.test(q)){say('请勿在对话中填写密钥。');return}
  return transact(async()=>{
   const intent=classify(q),match=topicFor(q);
   if(intent==='recap'){
    const target=match?state.events.findLast(e=>e.topic===match):resumePoint(state.events)||state.events.at(-1);
    if(!target)throw Error('还没有相关记录，可以先选一个知识点。');
    state=await api('focus',{parent:target.id});selected='';quiz=false;input.value='';return;
   }
   const signal=suggestion(progress.history,match);
   const id=forced||match||(intent==='plan'&&signal?.topic)||topic();
   const parent=mode==='alternate'?current()?.parent||'':state.active;
   let answer;
   if(intent==='guide')answer=guide(q);
   else if(intent==='plan')answer=plan(signal);
   else{
    const style=mode==='alternate'?'举例':state.style;
    answer=lesson(id,style,intent);
    if(config){
     say('正在请求知识点讲解…');
     try{
      const parentTopic=state.events.find(e=>e.id===parent)?.topic;
      const r=await api('explain',{...config,topic:id,style,intent,parentTopic});
      answer='AI 讲解 · 请核对教材\n'+r.answer+'\n'+topics[id].source_locator;
     }catch{answer+='\n模型不可用，以上为本机讲解。'}
    }
   }
   if(intent!=='guide'){
    const memo=memoryLine(state.events,id);
    if(memo)answer+='\n\n学习记录 · '+memo;
   }
   await write(mode,q,answer,id,parent);
  });
 }
 function chooser(){
  const s=select(Object.entries(topics).map(([k,n])=>[k,n.title]),topic(),'本次知识点');
  s.onchange=()=>{selected=s.value;quiz=false;render()};
  return s;
 }
 function quizCard(id){
  const [q,options,correct,why]=exercises[id];
  const card=tag('div',null,'quiz');
  card.append(tag('small','随堂自测 · 仅作学习记录'),tag('b',q));
  const status=quizState(state.events,id);
  options.forEach((opt,i)=>card.append(button('ABC'[i]+'　'+opt,()=>{
   const hint=['hint','retry','assisted'].includes(status);
   const kind=i===correct?(hint?'assisted':'pass'):'retry';
   const text=i===correct?labels[kind]+'。'+why+' 可以回到原题型再试一题。':'这次还没选对。先找关键条件，再试一次。';
   log(kind,q+'\n我的选择：'+opt,text,id);
  })));
  card.append(button('给我一点提示',()=>log('hint','给我一点提示',topics[id].summary,id),'link'));
  return card;
 }
 function renderChat(){
  const id=topic(),path=lineage(state.events,state.active),last=path.at(-1);
  bar.append(chooser());
  if(last)bar.append(button(last.parent?'↖ 返回上一步':'↖ 回到起点',()=>focus(last.parent),'link'));
  const anchor=path.findLast(e=>e.topic!==last.topic);
  if(sky&&sky!==id)body.append(button('跟随星图 · '+name(sky),()=>{selected=sky;quiz=false;render()},'link'));
  if(!last){
   const intro=tag('div',null,'intro');
   intro.append(tag('small','今天的学习起点'),tag('h2',name(id)));
   const sig=suggestion(progress.history,id);
   intro.append(tag('p',sig?plan(sig):topics[id].summary));
   const memo=memoryLine(state.events,id);
   if(memo)intro.append(tag('p',memo,'memo'));
   body.append(intro);
   const unfinished=resumePoint(state.events);
   if(unfinished)body.append(button('继续上次 · '+name(unfinished.topic),()=>focus(unfinished.id),'row'));
  }
  for(const [i,e] of path.entries()){
   const question=button(e.question,()=>focus(e.id),'question');
   question.title='回到这一轮，从这里另开追问';
   body.append(question,tag('small',name(e.topic)+' · '+(i===0&&e.kind==='ask'?'主问题':labels[e.kind])),
      tag('div',e.answer,'answer'));
   if(e!==last)body.append(button('从这里追问 ↗',()=>focus(e.id),'link'));
  }
  if(anchor)body.append(button('↖ 继续学 · '+name(anchor.topic),()=>focus(anchor.id),'row'));
  const children=state.events.filter(e=>e.parent===state.active);
  if(children.length){
   body.append(tag('small',last?'已开的分支':'最近的主线'));
   for(const e of children.reverse().slice(0,5))body.append(button('↳ '+e.question,()=>focus(e.id),'row'));
  }
  if(quiz)body.append(quizCard(id));
  else{
   const related=prerequisites(id).slice(0,4);
   if(related.length){
    body.append(tag('small','先弄懂这一步'),actions(...related.map(k=>button(name(k),()=>ask('为什么要用到'+name(k)+'？','ask',k)))));
   }
   if(last){
    const more=actions(button('换个例子',()=>ask('换个例子讲讲'+name(id),'alternate',id)));
    if(last.kind!=='done')more.append(button('我已弄懂',()=>log('done','我已弄懂','已记录你的反馈。正式判断保持原样，可以再做一道题验证。')));
    body.append(more);
   }
  }
  $('#quick').replaceChildren(
   button('讲讲这一步',()=>ask('讲讲'+name(id),'ask',id)),
   button('我该先学什么',()=>ask('我该先学什么？')),
   button(quiz?'收起自测':'试一道题',()=>{quiz=!quiz;render()}));
  requestAnimationFrame(()=>{body.scrollTop=last||quiz?body.scrollHeight:0});
 }
 function renderHistory(){
  bar.append(tag('b','学习记录'),button('返回对话',()=>show('history'),'link'));
  body.append(tag('p','按时间回到任意一步，继续追问。自测和自述不计入正式诊断。','memo'));
  if(!state.events.length)body.append(tag('p','还没有记录，试着问一个问题吧。'));
  const parents=new Set(state.events.map(e=>e.parent));
  for(const e of state.events.slice().reverse()){
   const pending=!parents.has(e.id)&&!['done','pass'].includes(e.kind);
   const b=button('',()=>focus(e.id),'record');
   b.append(tag('small',new Date(e.at*1000).toLocaleDateString()+' · '+name(e.topic)+' · '+labels[e.kind]+(pending?' · 可续学':'')),
      tag('span',(e.parent?'↳ ':'')+e.question));
   body.append(b);
  }
 }
 function settings(){
  bar.append(tag('b','学伴设置'),button('返回对话',()=>show('settings'),'link'));
  const styles=select(['简明','举例','提问'].map(v=>[v,v]),state.style,'讲解偏好');
  styles.onchange=()=>transact(async()=>{state=await api('style',{style:styles.value})});
  body.append(tag('b','讲解偏好 · 本机记忆'),styles,tag('b','自带 API Key · 可选'));
  const presets=state.providers;
  const provider=select(Object.keys(presets).map(k=>[k,presets[k].label]),config?.provider,'模型厂商');
  const model=tag('input'),key=tag('input');
  model.placeholder='模型名称';model.value=config?.model||presets[provider.value].model;
  model.setAttribute('aria-label','模型名称');key.type='password';key.autocomplete='off';
  key.placeholder='API Key · 仅本页有效';key.setAttribute('aria-label','API Key');
  provider.onchange=()=>{model.value=presets[provider.value].model;key.value=''};
  body.append(tag('p','仅向所选厂商发送当前和上一步的预设知识点、问题类型和讲解风格。聊天原文、分数和作答留在本机。调用可能收费。刷新或退出后需重新填写。','memo'),provider,model,key,
   actions(button('启用 AI 讲解',()=>{
    if(!key.value.trim()||!model.value.trim()){say('请填写模型和 API Key');return}
    config={key:key.value.trim(),model:model.value.trim(),provider:provider.value};key.value='';show('settings');
   },'primary'),button('仅用本机',()=>{config=null;show('settings')})));
  body.append(tag('p','对话、自测与偏好保存在本机，按账号隔离。请勿输入隐私信息和密钥。','memo'),
   button('清空我的学伴记录和偏好',()=>{
    if(confirm('清空当前账号的所有学伴对话、分支、自测和偏好？此操作无法撤销。'))transact(async()=>{
     state=await api('clear');config=null;page='chat';selected='';input.value='';
    });
   },'danger'));
 }
 function render(){
  say('');bar.replaceChildren();body.replaceChildren();body.scrollTop=0;
  $('#mode').textContent=config?state.providers[config.provider].label+' · AI 讲解':'本机讲解 · 自动保存';
  $('#ask').hidden=page!=='chat';
  if(page==='history')renderHistory();else if(page==='settings')settings();else renderChat();
 }
 function close(){
  panel.hidden=true;pet.hidden=false;pet.setAttribute('aria-expanded','false');pet.focus();
  if(page==='settings'){page='chat';body.replaceChildren()}
 }
 $('#head').append(icon('plus','新主线',()=>{if(!busy&&state)focus('')}),icon('history','学习记录',()=>show('history')),
  icon('settings','学伴设置',()=>show('settings')),icon('close','收起星伴',close));
 const send=icon('send','发送',null);send.type='submit';$('#box').append(send);
 $('#ask').onsubmit=e=>{e.preventDefault();if(!busy&&state)ask(input.value)};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#ask').requestSubmit()}};
 panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
 pet.onclick=e=>{
  if(skip&&e.detail){skip=false;return}
  pet.hidden=true;panel.hidden=false;pet.setAttribute('aria-expanded','true');
  if(!state)transact(async()=>{state=await api();page='chat';quiz=['hint','retry'].includes(current()?.kind)});
  else render();
 };
 function place(x,y){
  pet.style.left=Math.max(4,Math.min(innerWidth-pet.offsetWidth-4,x))+'px';
  pet.style.top=Math.max(4,Math.min(innerHeight-pet.offsetHeight-4,y))+'px';
  pet.style.right=pet.style.bottom='auto';
 }
 pet.onpointerdown=e=>{
  const r=pet.getBoundingClientRect();skip=false;drag={x:e.clientX,y:e.clientY,l:r.left,t:r.top};
  pet.setPointerCapture(e.pointerId);
 };
 pet.onpointermove=e=>{
  if(!drag)return;
  const x=e.clientX-drag.x,y=e.clientY-drag.y;
  if(Math.hypot(x,y)>5)skip=true;
  if(skip)place(drag.l+x,drag.t+y);
 };
 pet.onpointerup=pet.onpointercancel=()=>{drag=null};
 const map=document.getElementById('map-view');
 const sync=()=>host.toggleAttribute('data-sky',!map.hidden);
 new MutationObserver(sync).observe(map,{attributes:true,attributeFilter:['hidden']});
 sync();
 window.addEventListener('resize',()=>{
  if(pet.style.left)place(parseFloat(pet.style.left),parseFloat(pet.style.top));
 });
 window.addEventListener('kf-topic',e=>{
  sky=topics[e.detail]?e.detail:'';
  if(state&&!panel.hidden&&!busy&&page==='chat'&&!quiz)render();
 });
 window.addEventListener('pagehide',()=>{config=null});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 pet.hidden=false;
}
