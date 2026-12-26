import {studyReply,reportLink,practice,targets} from './report-core.mjs';
import {openReport} from './student-report.mjs';
import {readingLinks,textbookLink} from './textbook.mjs';
import {checks,practiceFor} from './companion-practice.mjs';
import {drawProfile,drawTree} from './stellar-profile.mjs';
import {mathReply,topics, concepts, relatedTo, prepareReply, evidenceFor, visibleCards, lineage, quizState, topicFor, suggestion, plan, memoryLine, classify, resumePoint} from './companion-core.mjs';
import {exercises} from './star-practice.mjs';

const icons={
 history:'M4 6v5h5 M4 11a8 8 0 1 1 2 7 M12 7v5l3 2',
 plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',send:'M5 12l7-7 7 7M12 5v15',
};
const labels={ask:'深入',diverge:'同层发散',retake:'重新回答',alternate:'另一种讲法',hint:'已看提示',pass:'未点提示答对',assisted:'提示或重试后答对',retry:'待再试',done:'自述已解决'};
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
async function requestJournal(viewer,payload,dataset){
 const opts={headers:{'X-KnowFlow-Companion':'1','X-KnowFlow-Viewer':encodeURIComponent(viewer),'X-KnowFlow-Dataset':dataset,'Content-Type':'application/json'}};
 if(payload){
  opts.method='POST';opts.body=JSON.stringify({...payload,viewer});
 }
 const res=await fetch('/api/finals/companion',opts);
 const result=await res.json();
 if(!res.ok)throw Object.assign(Error(result.error||'学伴暂不可用'),{status:res.status,reason:result.reason});
 return result;
}
export async function readHistory(viewer,dataset){
 return (await requestJournal(viewer,null,dataset)).events;
}
export function mount(progress,rows=[],report=null){
 const host=tag('div');document.body.append(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<link rel="stylesheet" href="/companion.css">
 <button id="pet" hidden title="打开星伴 · 可拖动" aria-label="打开星伴" aria-expanded="false">
  <img alt="" draggable="false" src="/orbit.svg"><span>星伴</span>
 </button>
 <aside hidden role="region" aria-label="星伴学习助手">
  <div id="head"><img alt="" src="/orbit.svg"><div><strong>星伴</strong><small id="mode"></small></div></div>
  <div id="bar"></div>
  <div id="deck"><nav id="tree" hidden aria-label="对话树" title="圆点切换对话 · 横向为同层发散 · 虚线为重答"></nav><div id="body"></div></div><div id="notice" role="status"></div>
  <form id="ask"><div id="quick"></div><div id="box"><textarea rows="2" maxlength="400" aria-label="问星伴" placeholder="哪里不明白？接着问我…"></textarea></div></form>
 </aside>`;
 const $=s=>root.querySelector(s),pet=$('#pet'),panel=$('aside'),body=$('#body'),bar=$('#bar'),input=$('textarea'),notice=$('#notice');
 const tree=$('#tree'),atlas=document.getElementById('star-host');
 const locate=id=>{if(topics[id])window.dispatchEvent(new CustomEvent('kf-locate',{detail:id}))};
 const recommended=suggestion(progress.history);
 let state,page='chat',busy=false,config=null,selected='',sky='',quiz=false,drag,skip=false;
 const current=()=>state.events.find(e=>e.id===state.active);
 const topic=()=>selected||current()?.topic||sky||recommended?.topic||'C-018';
 const name=id=>topics[id].title;
 const actions=(...buttons)=>{const d=tag('div',null,'actions');d.append(...buttons);return d};
 function say(text){notice.textContent=text}
 async function api(op,params={}){
  return requestJournal(progress.student_id,op&&{op,revision:state.revision,...params},progress.dataset_id);
 }
 async function transact(fn,onError=say){
  if(busy)return;
  busy=true;tree.inert=true;panel.setAttribute('aria-busy','true');body.inert=true;bar.inert=true;$('#ask').inert=true;
  say('正在整理学习记录…');
  try{await fn();render();return true}
  catch(e){if(state)render();onError(e.message||'保存失败，请再试一次。');return false}
  finally{busy=false;tree.inert=false;panel.removeAttribute('aria-busy');body.inert=false;bar.inert=false;$('#ask').inert=false}
 }
 function show(where){
  if(busy||!state)return;
  page=page===where?'chat':where;quiz=false;render();
 }
 function focus(id,choice=''){
  return transact(async()=>{
   state=await api('focus',{parent:id});locate(current()?.topic);selected=choice;page='chat';quiz=false;input.value='';
  });
 }
 async function write(kind,question,answer,id=topic(),parent=state.active,origin={}){
  state=await api('append',{kind,question,answer,topic:id,parent,...origin});
  selected='';page='chat';quiz=kind==='hint'||kind==='retry';input.value='';
 }
 function closeCard(id){
  transact(async()=>{
   state=await api('close',{parent:id});
   selected='';quiz=false;input.value='';
   locate(current()?.topic);
   say('');
  });
 }
 function log(...args){return transact(()=>write(...args))}
 function ask(raw,mode='ask',forced=''){
  const q=raw.trim();if(!q)return;
  if(/sk-[\w-]{10,}|Bearer\s+\S+|api[_ -]?key\s*[:=]/i.test(q)){say('请勿在对话中填写密钥。');return}
  return transact(async()=>{
   const intent=classify(q),match=forced||topicFor(q);
   if(intent==='recap'){
    const target=match?state.events.findLast(e=>e.topic===match):resumePoint(state.events)||state.events.at(-1);
    if(!target)throw Error('还没有相关记录，可以先选一个知识点。');
    state=await api('focus',{parent:target.id});locate(target.topic);selected='';quiz=false;input.value='';return;
   }
   const parent=state.active;
   const source=mode==='retake'?lineage(state.events,parent).slice(0,-1).findLast(e=>e.kind!=='retake'):current();
   // A request for a hint should not lose the question when the student asks for the solution.
   const previous=source&&state.events.find(e=>e.id===source.parent);
   const task=previous&&practiceFor(previous.answer);
   const context=task&&source.answer===task[2]?previous:source;
   const args={question:q,history:progress.history,topic:topic(),parent:context,
    forced,style:state.style,retake:mode==='retake'};
   const thread=lineage(state.events,parent);
   const local=(!forced||mode==='retake')&&(mathReply(q,thread)||studyReply(report,q,thread,selected||sky,!!config));
   if(local){
    locate(local.id);
    let answer=local.answer;
    if(config&&local.teach){
     say('正在换一种讲法…');
     try{
      const explanation=await api('explain',{...config,...local.teach});
      answer=answer.split('\n')[0]+'\nAI 讲解 · 请核对教材\n'+explanation.answer;
     }catch(error){
      if([401,403,409].includes(error.status))throw error;
      answer+='\n模型暂不可用，已切换为本机讲解。';
     }
    }
    await write(mode,q,answer,local.id,parent);
    return;
   }
   const reply=prepareReply({...args,useAI:!!config});
   if(reply.advice){
    const pending=tag('article',null,'card stack');
    pending.append(tag('small','AI 个性化建议'),tag('h3',q),
     tag('p','正在结合测验变化和学习记忆安排下一步…','pending'));
    body.replaceChildren(pending);body.scrollTop=0;say('');
    let result;
    try{
     result=await api('advise',{...config,...reply.advice});
     if(!topics[result.topic]||!result.answer)throw Error('建议格式无效');
    }catch(error){
     if([401,403,409].includes(error.status))throw error;
     const fallback=prepareReply(args);
     const note=({auth:'请检查 API Key。',billing:'请检查模型账户余额。',model:'请检查模型名称。',
      rate_limit:'模型请求过于频繁。',timeout:'模型响应超时。',invalid:'模型回复未通过校验。'})[error.reason]||'模型暂不可用。';
     locate(fallback.id);
     await write(mode,q,fallback.answer+'\n\n'+note,fallback.id,parent,{adviceSource:'fallback',skill:fallback.skill});
     return;
    }
    locate(result.topic);
    await write(mode,q,result.answer,result.topic,parent,{adviceSource:'ai',skill:result.skill});
    return;
   }
   const {id,request}=reply;
   let answer=reply.answer;
   if(intent!=='guide')locate(id);
   if(config&&request){
    const pending=tag('article',null,'card stack');
    pending.append(tag('small',labels[mode]+' · '+name(id)),tag('h3',q),tag('p','正在准备讲解…','pending'));
    body.replaceChildren(pending);body.scrollTop=0;
    say('正在生成「'+name(id)+'」的讲解…');
    try{
     const r=await api('explain',{...config,...request});
     answer='AI 讲解 · 请核对教材\n'+r.answer;
    }catch{answer+='\n\n模型暂不可用，已切换为本机讲解。请检查设置。'}
   }
   await write(mode,q,answer,id,parent,{adviceSource:reply.adviceSource,skill:reply.skill});
  });
 }
 function chooser(){
  const s=select(Object.entries(topics).map(([k,n])=>[k,n.title]),topic(),'本次知识点');
  s.onchange=()=>{selected=s.value;quiz=false;locate(selected);render()};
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
 function annotated(text){
  const content=tag('div',null,'answer');
  for(const part of concepts(text)){
   const {topic:k,text:word}=part;
   if(!k){content.append(document.createTextNode(word));continue}
   const question=k===current().topic?'能举例讲讲「'+name(k)+'」吗？':
    '什么是'+name(k)+'？它和'+name(current().topic)+'有什么联系？';
   const term=button(word,()=>ask(question,'ask',k),'term');
   term.title='深入了解 · '+name(k);
   content.append(term);
  }
  return content;
 }
 function renderChat(){
  const id=topic(),path=lineage(state.events,state.active),last=path.at(-1);
  const active=visibleCards(state.events,state.closed);
  bar.append(chooser());
  if(last)bar.append(button(last.parent?'↖ 上一张':'↖ 起点',()=>focus(last.parent),'link'));
  drawTree({tree,state,tag,button,focus,labels});
  if(sky&&sky!==id)body.append(button('跟随星图 · '+name(sky),()=>{selected=sky;quiz=false;render()},'link'));
  if(!last){
   const intro=tag('div',null,'intro');
   intro.append(tag('small','今天的学习起点'),tag('h2',config?'想先解决什么问题？':name(id)));
   const sig=!config&&suggestion(progress.history,id);
   intro.append(tag('p',config?'点「我该先学什么」，让星伴结合你的测验和学习记录给出建议。也可以告诉我想复习的内容和可用时间。':sig?plan(sig).split('\n')[0]:topics[id].summary));
   const memo=!config&&memoryLine(state.events,id);
   if(memo)intro.append(tag('p',memo,'memo'));
   body.append(intro);
   const unfinished=resumePoint(active);
   if(unfinished)body.append(button('继续上次 · '+name(unfinished.topic),()=>focus(unfinished.id),'row'));
   body.append(tag('small','点回答中的虚线词深入了解，点树上的圆圈切换对话。'));
  }else{
   const card=tag('article',null,'card');
   if(last.parent)card.classList.add('stack');
   const heading=tag('div',null,'heading');
   heading.append(tag('small',(!last.parent&&last.kind==='ask'?'主问题':labels[last.kind])+' · '+name(last.topic)),
    icon('close','关闭这张对话卡及下属分支，保留学习记录',()=>closeCard(last.id)));
   const sourceLabel={ai:'AI 个性化建议',local:'本机学习建议',fallback:'已使用本机兜底建议'}[last.adviceSource];
   if(sourceLabel)heading.firstChild.textContent=sourceLabel+' · '+name(last.topic);
   const aiLabel='AI 讲解 · 请核对教材\n';
   const ai=last.answer.startsWith(aiLabel);
   card.append(heading,tag('h3',last.question),annotated(ai?last.answer.slice(aiLabel.length):last.answer));
   if(ai)card.append(tag('small',aiLabel.trim()));
   const link=report&&reportLink(report,last);
   if(link){
    const choices=actions(button('查看学习报告 ↗',()=>openReport(link.tab,link.skill,link.code),'link'));
    if(link.skill){
     choices.append(button('为什么这样判断？',()=>ask('为什么这样判断？')),
      button('怎么练？',()=>ask('怎么练？')));
    }
    card.append(choices);
   }
   const task=last.adviceSource==='ai'?null:practiceFor(last.answer);
   const learning=['ask','alternate','diverge','retake'].includes(last.kind);
   if(task){
    const tools=actions();
    for(const [title,text] of [['看提示',task[2]],['看解法',task[3]]]){
     const reveal=button(title,()=>{
      const open=detail.hidden||detail.dataset.kind!==title;
      detail.hidden=!open;detail.dataset.kind=title;
      detail.replaceChildren(annotated(text));
      for(const item of tools.children)item.setAttribute('aria-expanded',String(open&&item===reveal));
      if(open)detail.scrollIntoView({block:'nearest'});
     });
     reveal.setAttribute('aria-expanded','false');tools.append(reveal);
    }
    const detail=tag('div',null,'reveal');detail.hidden=true;
    card.append(tools,detail);
   }
   if(learning&&!link&&!last.answer.startsWith('算式讲解 · ')&&classify(last.question)!=='guide'){
    const disclosure=tag('details',null,'sources');
    const cited=last.skill&&progress.history.formal[last.skill];
    const signal=cited?{...cited,skill:last.skill}:suggestion(progress.history,last.topic);
    const evidence=signal&&(cited||checks[signal.skill]===task)?evidenceFor(signal):'';
    if(last.adviceSource==='ai'){
     const practice=last.skill&&checks[last.skill];
     if(practice){
      const box=tag('details',null,'sources');
      box.append(tag('summary','配套练习 · '+practice[0]),tag('p',practice[1]));
      for(const [label,text] of [['看提示',practice[2]],['看解法',practice[3]]]){
       const item=tag('details');item.append(tag('summary',label),tag('p',text));box.append(item);
      }
      card.append(box);
     }
    }
    disclosure.append(tag('summary',last.adviceSource==='ai'?'查看学习依据和教材出处':evidence?'查看测验依据和教材出处':'查看教材出处'));
    if(last.adviceSource==='ai'){
     const prior=state.events.slice(0,state.events.indexOf(last)).filter(e=>e.topic===last.topic);
     disclosure.append(tag('p',prior.length?'建议生成前，这个知识点有 '+prior.length+' 条学习记录。'+memoryLine(prior,last.topic):
      '此前没有该知识点的星伴记录。建议可作为尝试，不计入正式诊断。'));
    }
    if(evidence)disclosure.append(tag('p',evidence));
    const node=topics[last.topic];
    disclosure.append(tag('p',node.source_locator));
    const book=textbookLink(node,progress.books);
    if(book)disclosure.append(book,...readingLinks(node,progress.books));
    card.append(disclosure);
   }
   if(learning){
    card.append(actions(
     button('同层发散',()=>{
      const next=relatedTo(last.topic,progress.history.formal,path.at(-2)?.topic)
       .find(n=>!active.some(e=>e.parent===last.id&&e.topic===n.id))||relatedTo(last.topic)[0];
      ask('换个角度，'+name(next.id)+'和'+name(last.topic)+'有什么联系？','diverge',next.id);
     }),
     button('重新回答',()=>ask(last.question,'retake',last.topic))));
   }
   body.append(card);
   if(path.length>1)body.append(button('↖ 回到主问题 · '+name(path[0].topic),()=>focus(path[0].id),'link'));
  }
  const children=active.filter(e=>e.parent===state.active);
  if(children.length){
   body.append(tag('small',last?'已开的分支':'最近的主线'));
   for(const e of children.reverse().slice(0,5))body.append(button('↳ '+e.question,()=>focus(e.id),'row'));
  }
  if(quiz)body.append(quizCard(id));
  else{
   const related=relatedTo(id,progress.history.formal).slice(0,3);
   if(related.length){
    body.append(tag('small','关联知识点'),actions(...related.map(({id:k})=>button(name(k),()=>ask('为什么要用到'+name(k)+'？','ask',k)))));
   }
   if(last){
    const more=actions(button('换个例子',()=>ask('换个例子讲讲'+name(id),'alternate',id)));
    if(last.kind!=='done')more.append(button('我已弄懂',()=>log('done','我已弄懂','已记录你的反馈。正式判断保持原样，可以再做一道题验证。')));
    body.append(more);
   }
  }
  $('#quick').replaceChildren(
   button('讲讲这一步',()=>ask('请讲讲「'+name(id)+'」','ask',id)),
   button('我该先学什么',()=>ask('我该先学什么？')),
   button('我的错题',()=>ask('我在哪些题上失分了？')),
   button(quiz?'收起自测':'试一道题',()=>{quiz=!quiz;render()}));
  requestAnimationFrame(()=>{body.scrollTop=quiz?body.scrollHeight:0});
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
 async function settings(slot){
  if(busy){slot.textContent='星伴正在处理消息，请稍后重新打开设置。';return}
  if(!state){
   const loaded=await transact(async()=>{
    state=await api();quiz=['hint','retry'].includes(current()?.kind);
   },message=>{slot.textContent=message});
   if(!loaded||!slot.isConnected)return;
  }
  const status=tag('span',null,'model-state'),note=tag('p',null,'pref-note');
  note.setAttribute('role','status');
  const title=tag('div',null,'pref-title');
  title.append(tag('h3','星伴'),status);
  const field=(label,control)=>{
   const item=tag('label',label);item.append(control);return item;
  };
  const group=tag('div',null,'pref-fields');
  const styles=select(['简明','举例','提问'].map(v=>[v,v]),state.style,'讲解偏好');
  const presets=state.providers;
  const provider=select(Object.keys(presets).map(k=>[k,presets[k].label]),config?.provider,'模型厂商');
  const model=tag('input'),key=tag('input');
  model.placeholder='模型名称';model.value=config?.model||presets[provider.value].model;
  model.setAttribute('aria-label','模型名称');key.type='password';key.autocomplete='off';
  key.placeholder='API Key · 仅本页有效';key.setAttribute('aria-label','API Key');
  group.append(field('讲解偏好',styles),field('模型厂商',provider),
   field('模型名称',model),field('API Key',key));
  provider.onchange=()=>{model.value=presets[provider.value].model;key.value=''};
  const update=()=>{
   status.textContent=config?presets[config.provider].label+' · AI 已启用':'仅用本机';
   status.classList.toggle('enabled',!!config);
   key.value='';
   key.placeholder=config?'已启用 · 更换时重新填写':'API Key · 仅本页有效';
  };
  async function save(op,params){
   slot.inert=true;
   note.textContent='正在保存…';
   try{
    const ok=await transact(async()=>{
     state=await api(op,params);
     if(op==='clear'){config=null;page='chat';selected='';input.value='';quiz=false}
    },message=>{note.textContent=message});
    styles.value=state.style;
    if(ok){note.textContent=op==='clear'?'已清空记录和偏好。':'讲解偏好已保存。';if(op==='clear')update()}
   }finally{slot.inert=false}
  }
  styles.onchange=()=>save('style',{style:styles.value});
  const enable=button('启用 AI 讲解与个性化建议',()=>{
   if(!model.value.trim()){note.textContent='请填写模型名称。';model.focus();return}
   if(!key.value.trim()){note.textContent='请填写 API Key。';key.focus();return}
   config={key:key.value.trim(),model:model.value.trim(),provider:provider.value};
   update();render();note.textContent='已启用，下次提问时将调用所选模型。';
  },'primary');
  const local=button('仅用本机',()=>{
   config=null;update();render();note.textContent='已切换至本机，密钥已清除。';
  });
  const clear=button('清空我的学伴记录和偏好',()=>{
   if(confirm('清空当前账号的所有学伴对话、分支、自测和偏好？此操作无法撤销。'))save('clear',{});
  },'danger');
  const memory=tag('details');
  memory.append(tag('summary','学习记录与隐私'),tag('p','对话、自测与偏好按账号保存在本机。清空后无法恢复，不影响正式测验成绩。'),clear);
  if(progress.dataset_id==='finals-eval'){
   group.replaceChildren(field('讲解偏好',styles));
   slot.replaceChildren(title,group,tag('p','独立评测批仅使用本机讲解。'),note,memory);
   update();return;
  }
  slot.replaceChildren(title,group,
   tag('p','启用后，模型会根据去标识的主题得分率、测验步骤、追问与自测摘要和偏好提供学习建议。姓名、学号、作答及聊天原文留在本机。调用可能收费，刷新后密钥失效。'),
   actions(enable,local),note,memory);
  update();
 }
 function render(){
  say('');bar.replaceChildren();body.replaceChildren();body.scrollTop=0;
  $('#mode').textContent=config?state.providers[config.provider].label+' · AI 建议与讲解':'本机讲解 · 自动保存';
  $('#ask').hidden=page!=='chat';
  panel.dataset.page=page;
  tree.hidden=true;
  if(page==='profile')drawProfile({body,bar,tag,button,progress,rows,state,focus,labels,show});
  else if(page==='history')renderHistory();else renderChat();
 }
 function close(){
  atlas.removeAttribute('data-chat');panel.hidden=true;pet.hidden=false;pet.setAttribute('aria-expanded','false');pet.focus();
 }
 $('#head').append(icon('plus','新主线',()=>{if(!busy&&state)focus('')}),icon('history','学习记录',()=>show('history')),
  icon('close','收起星伴',close));
 const send=icon('send','发送',null);send.type='submit';$('#box').append(send);
 $('#ask').onsubmit=e=>{e.preventDefault();if(!busy&&state)ask(input.value)};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#ask').requestSubmit()}};
 panel.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
 pet.onclick=e=>{
  if(skip&&e.detail){skip=false;return}
  launch('chat');
 };
 function launch(where){
  if(busy)return;
  page=where;
  atlas.setAttribute('data-chat','');
  pet.hidden=true;panel.hidden=false;pet.setAttribute('aria-expanded','true');
  const restore=()=>{
   if(page==='chat'&&!sky&&!map.hidden&&current())locate(current().topic);
  };
  if(!state)transact(async()=>{state=await api();quiz=['hint','retry'].includes(current()?.kind);restore()});
  else{restore();render()}
 }
 window.addEventListener('kf-profile',()=>launch('profile'));
 window.addEventListener('kf-report-tutor',({detail})=>{
  const item=report?.items.find(i=>i.skill===detail.skill);
  if(!item?.node)return;
  if(busy){say('请等当前回答完成，再打开学习建议。');return}
  panel.hidden=false;pet.hidden=true;pet.setAttribute('aria-expanded','true');atlas.setAttribute('data-chat','');
  transact(async()=>{
   if(!state)state=await api();
   const task=practice(item);
   const id=item.node.node_id;
   locate(id);
   const headline='测验回顾 · '+item.title+'\n';
   const answer=headline+(task?task[2]+'\n\n配套自测 · '+task[1]:item.node.summary)+'\n\n'+targets[item.category];
   await write('ask','请讲讲「'+item.title+'」这一步',answer,id,'');
  });
 });
 window.addEventListener('kf-collapse',()=>{if(!panel.hidden)close()});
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
 const sync=()=>{
  host.toggleAttribute('data-sky',!map.hidden);
  if(map.hidden&&!panel.hidden)close();
 };
 new MutationObserver(sync).observe(map,{attributes:true,attributeFilter:['hidden']});
 sync();
 window.addEventListener('resize',()=>{
  if(pet.style.left)place(parseFloat(pet.style.left),parseFloat(pet.style.top));
 });
 window.addEventListener('kf-topic',e=>{
  sky=topics[e.detail]?e.detail:'';
  if(state&&!panel.hidden&&!busy&&page==='chat'&&!quiz)render();
 });
 window.addEventListener('pagehide',()=>{config=null;body.replaceChildren()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 pet.hidden=false;
 return settings;
}
