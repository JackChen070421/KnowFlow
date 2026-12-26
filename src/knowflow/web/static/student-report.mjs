import {isExtra,savedAdvice,changeNote,diagnosisReason,names,practice,practiceSteps,targets,taskNames,verdicts} from './report-core.mjs';
import {readingLinks,textbookLink} from './textbook.mjs';

const tone=status=>({'持续存在':'warm','已改正':'green','未发现问题':'green','待核实':'gold','偶发':'blue'}[status]||'muted');
function el(tag,cls='',text=''){
 const element=document.createElement(tag);
 element.className=cls;
 element.textContent=text;
 return element;
}
function button(text,fn,cls=''){
 const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
}
function fold(title,...children){
 const f=el('details');f.append(el('summary','',title),...children);return f;
}
function line(...children){
 const row=el('div','row');row.append(...children);return row;
}
function badge(text){return el('span','badge '+tone(text),text)}
function action(tab,skill,code){
 window.dispatchEvent(new CustomEvent('kf-report',{detail:{tab,skill,code}}));
}
export {action as openReport};

export function mountReport(doc,questions,progress,readHistory){
 const evaluation=doc.dataset_id==='finals-eval';
 const nodes=evaluation?['H1','N01','H2','N02']:['N01','N02','N03'];
 const extra=evaluation?'H1、H2':'N03';
 const tabs={diagnosis:'学习诊断',compare:evaluation?'练习对比':'补充对比',plan:'学习建议'};
 const host=el('div');document.body.append(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML='<link rel="stylesheet" href="/student-report.css">'+
  '<dialog aria-labelledby="sr-title"><header><div class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 4v16h18M7 15v-3m5 3V5m5 10V9"/></svg></div>'+
  '<div class="heading"><h2 id="sr-title">我的学习报告</h2><small></small></div>'+
  '<nav aria-label="报告内容"></nav><button class="close" aria-label="关闭学习报告" autofocus>×</button></header>'+
  '<div class="layout"><aside><div class="switcher"><button id="skills">按步骤</button><button id="lost">按失分题</button></div>'+
  '<input type="search" placeholder="搜索题号或知识点" aria-label="搜索题号或知识点" />'+
  '<div id="list"></div><select aria-label="选择诊断项目"></select><div id="scores"></div></aside>'+
  '<article tabindex="0" aria-label="报告明细"></article></div></dialog>';
 const $=sel=>root.querySelector(sel), dialog=$('dialog'), article=$('article'),list=$('#list');
 const search=$('input'),select=$('select');
 let history;
 dialog.addEventListener('close',()=>{history=null;article.replaceChildren()});
 let tab='diagnosis',active,selectedRecord='',formal=false,byQuestion=false,unmatched;
 const valid=[...doc.byId.values()];
 const count=valid.filter(a=>!isExtra(a.node_id)).length;
 const noExtra=doc.supplement_total?'补充作答尚无有效评分':'暂无补充作答';
 const scores=$('#scores');
 scores.append(el('strong','','分次测验得分率'));
 for(const node of nodes){
  const rows=valid.filter(r=>r.node_id===node);
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  const pct=sum('max_score')?Math.round(sum('score')*1000/sum('max_score'))/10:null;
  const tr=el('div','track'),fill=el('div');
  fill.style.width=(pct||0)+'%';tr.append(fill);
  const meter=line(el('small','',node),tr,el('strong','',pct===null?'—':pct+'%'));
  meter.title=node+(isExtra(node)?(evaluation?' · 练习':' · 补充'):' · 正式')+' · '+rows.length+' 份';
  scores.append(meter);
 }
 scores.append(el('small','',extra+' 单独统计，不计入正式成绩。'));
 $('#skills').textContent='按步骤 '+doc.items.length;
 $('#lost').textContent='按失分题 '+new Set(doc.lost.map(x=>x.row.record_id)).size;
 $('#skills').onclick=()=>setMode(false);
 $('#lost').onclick=()=>setMode(true);
 function setMode(value){
  byQuestion=value;search.value='';selectedRecord='';unmatched=null;formal=false;
  if(value)tab='diagnosis';
  if(!active)active=doc.items[0];
  render();
 }
 $('.heading small').textContent=progress.student_id+'  ·  正式 '+count+' 份  ·  '+
   (doc.supplement_count?(evaluation?'练习 ':'补充 ')+doc.supplement_count+' 份':noExtra);
 $('.close').onclick=()=>dialog.close();
 dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const b=dialog.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
 };
 for(const [id,label] of Object.entries(tabs)){
  const b=button(label,()=>switchTab(id));b.dataset.id=id;
  if(id==='compare'&&doc.changes.length)b.append(el('span','count',doc.changes.length));
  $('nav').append(b);
 }
 function switchTab(id){
  if(id==='compare'&&!active?.added_ids.length&&!search.value&&doc.changes.length){
   active=doc.changes[0];selectedRecord='';
  }
  tab=id;
  if(byQuestion&&id!=='diagnosis'){
   byQuestion=false;search.value='';unmatched=null;active=active||doc.items[0];
  }
  render();
 }
 window.addEventListener('kf-report',({detail={}})=>{
  tab=Object.hasOwn(tabs,detail.tab)?detail.tab:'diagnosis';
  search.value='';formal=false;selectedRecord='';unmatched=null;byQuestion=false;
  active=doc.items.find(i=>i.skill===detail.skill)||doc.items.find(i=>i.codes.includes(detail.code))||
   (detail.topic&&doc.items.find(i=>i.node?.node_id===detail.topic))||
   (detail.indicator&&doc.items.find(i=>i.root_indicator===detail.indicator))||
   (tab==='compare'&&doc.changes[0])||doc.items[0];
  if(detail.code){
   const missing=doc.lost.find(x=>!x.item&&x.row.material_id===detail.code);
   if(missing){byQuestion=true;tab='diagnosis';unmatched=missing.row;selectedRecord=missing.row.record_id;active=null}
   else selectedRecord=active?.flags.find(z=>z.row.material_id===detail.code)?.record_id||'';
  }
  if(!dialog.open)dialog.showModal();
  render();
 });
 function pick(i){
  active=i;selectedRecord='';formal=false;render();
 }
 function questionList(query){
  const entries=doc.lost.filter(({item,row:r})=>[r.material_id,names.question(r.material_id),r.node_id,item?.title,item?.node?.title].join(' ').toLowerCase().includes(query));
  const selected=entries.find(x=>x.row.record_id===selectedRecord&&x.item===active)||entries[0];
  active=selected?.item;
  unmatched=active?null:selected?.row;
  selectedRecord=selected?.row.record_id||'';
  const choose=({item,row:r})=>{active=item;selectedRecord=r.record_id;formal=false;render()};
  list.replaceChildren();select.replaceChildren();
  entries.forEach((entry,index)=>{
   const {item,row:r}=entry;
   const title=r.material_id+' · '+names.question(r.material_id);
   const b=button('',()=>choose(entry),'entry');
   b.append(line(el('strong','',title),el('span','mini gold',r.score+' / '+r.max_score+' 分')),
    el('small','',r.node_id+' · '+(item?.title||'评分待核查')));
   b.setAttribute('aria-current',String(entry===selected));list.append(b);
   const option=el('option','',r.node_id+' · '+r.material_id+' · '+(item?.title||'待核查'));
   option.value=String(index);option.selected=entry===selected;select.append(option);
  });
  select.hidden=!selected;
  select.onchange=()=>choose(entries[select.selectedIndex]);
  if(!selected)list.append(el('p','quiet','没有匹配的失分题'));
  list.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
 }
 function menu(){
  const query=search.value.trim().toLowerCase();
  $('#skills').setAttribute('aria-pressed',String(!byQuestion));
  $('#lost').setAttribute('aria-pressed',String(byQuestion));
  if(byQuestion){questionList(query);return}
  select.onchange=()=>pick(doc.items.find(i=>i.skill===select.value));
  const choices=doc.items.filter(i=>[i.title,i.node?.title,i.root_indicator,i.category,i.label,...i.codes,
   ...i.evidence.map(x=>x.row.material_id)].join(' ').toLowerCase().includes(query));
  if(tab==='compare')choices.sort((a,b)=>Number(b.change==='改判')-Number(a.change==='改判'));
  if(!choices.includes(active)){active=choices[0];selectedRecord=''}
  if(formal&&!active?.after)formal=false;
  list.replaceChildren();select.replaceChildren();
  choices.forEach((i,j)=>{
   const item=button('',()=>pick(i),'entry');
   const status=tab==='compare'&&i.after?i.change:tab==='plan'?taskNames[i.category]:tab==='diagnosis'&&formal?i.before:i.category;
   const mark=el('span','dot '+tone(i.category));
   const code=i.codes.length?i.codes.slice(0,2).join(' · ')+(i.codes.length>2?' 等 '+i.codes.length+' 题':''):
    i.node?.title||names.indicator(i.root_indicator);
   const head=line(mark,el('strong','',i.title));
   const foot=line(el('small','',code),el('span','mini '+tone(i.category),status));
   item.append(head,foot);
   item.setAttribute('aria-current',String(active===i));
   list.append(item);
   const option=el('option','',(j+1)+'. '+i.title+' · '+status);option.value=i.skill;option.selected=i===active;
   select.append(option);
  });
  select.hidden=!choices.length;
  if(!choices.length)list.append(el('p','quiet','没有匹配的项目'));
  const current=list.querySelector('[aria-current=true]');
  if(current)current.scrollIntoView({block:'nearest'});
 }
 search.oninput=()=>{
  const query=search.value.trim().toUpperCase();
  selectedRecord='';formal=false;menu();
  if(query&&!byQuestion)selectedRecord=active?.evidence.find(o=>o.row.material_id.includes(query))?.record_id||'';
  content();
 };
 function render(){
  for(const b of $('nav').children)b.setAttribute('aria-pressed',String(tab===b.dataset.id));
  menu();content();
 }
 function content(){
  article.replaceChildren();article.scrollTop=0;
  if(unmatched){
   const box=block('01',unmatched.material_id+' · 评分待核查');
   box.append(el('p','','这道题有失分，现有证据不能确定具体错因。请先核对原作答和评分点。'),
    recordContent({row:unmatched,trace:doc.trace[unmatched.record_id]}));
   return;
  }
  if(!active){
   const empty=el('div','empty');
   if(byQuestion&&!search.value.trim()){
    empty.append(el('h3','','没有已评分的失分题'),button('查看诊断项目',()=>setMode(false),'primary'));
   }else if(search.value.trim()){
    empty.append(el('h3','','未找到匹配的诊断'),el('p','','试试完整题号或其他知识点。'),
     button('清除搜索',()=>{search.value='';render()},'primary'));
   }else{
    const losses=valid.filter(r=>r.score<r.max_score);
    empty.append(el('h3','',tab==='compare'&&!doc.supplement_count?noExtra:'暂无需要单列的诊断'),
     el('p','',!valid.length?'获得有效评分后，这里会显示诊断依据。':losses.length?'部分题目有失分，可在作答核查中查看评分点。':'本次没有发现需要专项训练的步骤。可从星图选一项自测。'),
     button('返回星图',()=>dialog.close(),'primary'));
   }
   article.append(empty);return;
  }
  const i=active;
  const category=tab==='diagnosis'&&formal?i.before:i.category;
  const title=line(el('h2','',i.title),badge(category));
  if(i.frequency&&!formal)title.append(badge(i.frequency));
  const top=el('div','top');
  top.append(title,el('p','subtitle',(i.node?.title||names.indicator(i.root_indicator))+'  ·  '+i.root_indicator));
  if(tab==='diagnosis'&&i.after){
   const stages=el('div','stages');
   for(const [label,value] of [['正式',true],[evaluation?'含练习':'补充后',false]]){
    const b=button(label,()=>{formal=value;selectedRecord='';byQuestion=false;search.value='';render()});
    b.setAttribute('aria-pressed',String(formal===value));stages.append(b);
   }
   top.append(stages);
  }
  article.append(top);
  if(tab==='diagnosis')diagnosis(i);
  if(tab==='compare')compare(i);
  if(tab==='plan')plan(i);
 }
 function block(n,title){
  const box=el('section','block');
  box.append(line(el('span','num',n),el('h3','',title)));
  article.append(box);return box;
 }
 function source(i,box){
  if(!i.node)return;
  const jump=button('定位星图 ↗',()=>{
   dialog.close();window.dispatchEvent(new Event('kf-collapse'));
   window.dispatchEvent(new CustomEvent('kf-locate',{detail:i.node.node_id}));
  },'link');
  const book=textbookLink(i.node,progress.books);
  const actions=line(jump);
  if(book)actions.prepend(book,...readingLinks(i.node,progress.books));
  box.append(line(el('small','',i.node.source_locator),actions));
 }
 function recordContent(e){
  const {row:r,trace:t}=e;
  const detail=el('div','work');
  detail.append(el('p','',questions[r.material_id]||names.question(r.material_id)));
  const lines=(r.process_raw||'').split(/\r\n?|\n/).filter(x=>x.trim());
  if(lines.length){
   lines.forEach((v,j)=>detail.append(el('p',j+1===e.line?'highlight':'step',v)));
  }
  detail.append(el('p','quiet','我的答案　'+(r.answer_raw||'未提供')));
  for(const p of r.point_scores||[]){
   const label=t?.points[p.point_id]||p.point_id;
   detail.append(el('small',p.point_id===e.point_id?'marked':'',p.point_id+' · '+label+'　得分 '+p.score+
    (t?.carried.includes(p.point_id)?'（连带失分）':t?.review.includes(p.point_id)?'（待核查）':'')));
  }
  for(const [id,reason] of Object.entries(t?.review_notes||{}))detail.append(el('p','marked',id+' · '+reason));
  const repeat=evaluation&&formal?t?.formal_repeat_of:t?.repeat_of;
  detail.append(el('small','','记录 '+r.record_id+(repeat?' · 重做自 '+repeat:'')));
  return detail;
 }
 function trace(i,box,all){
  const sorted=[...all].sort((a,b)=>Number(a.verdict==='correct')-Number(b.verdict==='correct'));
  let chosen=sorted.find(z=>z.record_id===selectedRecord)||sorted[0];
  const links=el('div','chips'),details=el('div','trace');
  function draw(){
   const e=chosen,r=e.row;
   details.replaceChildren();
   for(const b of links.children)b.setAttribute('aria-pressed',String(b.dataset.record===e.record_id));
   const loc=e.line?'过程第 '+e.line+' 行':e.basis==='result'?'单项结果':'缺少可判定的过程';
   details.append(line(el('strong','',r.material_id+' · '+names.question(r.material_id)),
    el('small','',r.node_id+'　'+r.score+' / '+r.max_score+' 分')));
   const point=r.point_scores?.find(p=>p.point_id===e.point_id);
   details.append(el('p','quiet',loc+'　'+e.point_id+' · 评分标准「'+(e.trace?.points[e.point_id]||'该步骤')+'」'+
    (point?' · 得 '+point.score+' 分':'')));
   const finding=e.verdict==='correct'?'这次该操作正确。':e.verdict==='error'?i.label+'。':
    '该评分点需要核查，不能据此确定具体错因。';
   details.append(el('p','finding',finding));
   if(e.path){
    const chain=e.path.indicators.map(k=>names.indicator(k)+' '+k);
    if(chain.length>1)details.append(el('p','path','前置追溯　'+chain.join(' → ')+'（'+e.path.relation+'）'));
   }
   if(e.trace?.carried.length)details.append(el('small','','本题另有 '+e.trace.carried.length+' 个连带失分点，不重复计错。'));
   const work=recordContent(e);
   if(e.reason)work.prepend(el('p','marked','核查依据　'+e.reason));
   details.append(fold('查看原题、我的作答与评分',work));
  }
  for(const e of sorted){
   const b=button(e.row.material_id+' · '+verdicts[e.verdict],()=>{chosen=e;selectedRecord=e.record_id;if(byQuestion)menu();draw()},'chip '+(e.verdict==='error'?'warm':e.verdict==='correct'?'green':'gold'));
   b.dataset.record=e.record_id;
   b.title=e.row.node_id+' · '+e.record_id;b.setAttribute('aria-label',b.textContent+' · '+b.title);
   links.append(b);
  }
  box.append(links,details);draw();
 }
 function diagnosis(i){
  const rows=i.evidence.filter(o=>!formal||!isExtra(o.row.node_id));
  const first=block('01','哪道题，哪一步');
  const visible=byQuestion?rows.filter(o=>o.record_id===selectedRecord):rows;
  if(visible.length)trace(i,first,visible);
  else{
   first.append(el('p','',formal&&i.before==='未发现问题'?'正式测验未单列这项问题。请切换视图查看新增证据。':
    '现有作答没有单独展示这一步。先做一道题并写出过程，才能判断。'));
   const context=i.context_ids.map(id=>doc.byId.get(id)).filter(r=>r&&(!formal||!isExtra(r.node_id)));
   if(context.length)first.append(el('small','','仅供背景参考 · '+[...new Set(context.map(r=>r.material_id))].join('、')));
  }
  const second=block('02','判断依据');
  second.append(el('p','',diagnosisReason(i,formal)));
  if(i.after&&!formal&&i.added_ids.length)second.append(button(changeNote(i)+' 查看对比 →',()=>switchTab('compare'),'link'));
  if(!formal&&rows.length){
   const extra=el('div','work');
   extra.append(el('p','',i.alternative));
   if(i.support_ids.length)extra.append(el('small','','对照记录 · '+i.support_ids.map(r=>doc.byId.get(r)?.material_id+' '+r).join('、')));
   second.append(fold('还有哪些可能？',extra));
  }
  const next=block('03','下一步');
  next.append(line(el('p','',formal?i.action_before:i.action),button(i.after&&formal?'查看最新学习建议 →':'查看学习建议 →',()=>switchTab('plan'),'primary')));
 }
 function compare(i){
  const summary=el('div','summary');
  summary.append(el('strong','',doc.supplement_count?extra+' · '+doc.supplement_count+' 份有效作答，'+doc.changes.length+' 项改判':noExtra),
   el('p','',doc.supplement_count?changeNote(i):'仅依据 N01、N02 判断。补充作答纳入评分后，再对比同一步骤。'));
  article.append(summary);
  const pair=el('div','pair');
  for(const [title,state,stats] of [['正式测验',i.before,i.counts.formal],[evaluation?'含日常练习':'合并补充后',i.after,i.counts.combined]]){
   const cell=el('section','stat');
   cell.append(el('small','',title),el('strong',tone(state),state||'暂无对比'),
    el('p','',state?'观察 '+stats.opportunities+' 次 · 错 '+stats.errors+' 次':'未纳入 '+extra));
   pair.append(cell);
  }
  article.append(pair);
  const table=block('01','逐次作答依据');
  for(const node of nodes){
   const events=i.evidence.filter(o=>o.row.node_id===node);
   const strip=line(el('strong','',node));strip.classList.add('strip');
   if(!events.length)strip.append(el('small','',isExtra(node)&&!i.after?noExtra:'未观察到这一步'));
   for(const e of events){
    const b=button(e.row.material_id+' · '+verdicts[e.verdict]+(e.trace?.repeat_of?' · 重做':''),
     ()=>{formal=!isExtra(node);selectedRecord=e.record_id;switchTab('diagnosis')},'chip '+(e.verdict==='correct'?'green':e.verdict==='error'?'warm':'gold'));
    b.title='查看 '+e.record_id+' 的作答';strip.append(b);
   }
   table.append(strip);
  }
  const update=block('02',i.after?'建议如何调整':'当前建议');
  if(i.after&&i.action_before!==i.action_after)update.append(el('p','quiet','原建议　'+i.action_before));
  if(i.after&&i.materials_before.join()!==i.materials.join()){
   update.append(el('small','','材料调整　'+(i.materials_before.join('、')||'暂无')+' → '+(i.materials.join('、')||'暂无')));
  }
  if(i.after&&i.plan_before?.probe?.id!==i.plan?.probe?.id){
   update.append(el('small','','自编题　'+(i.plan_before?.probe?.id||'无')+' → '+(i.plan?.probe?.id||'无')));
  }
  update.append(el('p','','当前　'+i.action),button('查看学习建议 →',()=>switchTab('plan'),'primary'));
 }
 function plan(i){
  const focus=el('div','summary');
  focus.append(el('strong','',taskNames[i.category]+'　·　第 '+(doc.items.indexOf(i)+1)+' 项'),
   el('p','',diagnosisReason(i)+' '+i.action));
  article.append(focus);
  const read=block('01',i.node?.title||'回顾知识点');
  if(i.node)read.append(el('p','',i.node.summary));
  source(i,read);
  const p=i.plan;
  const optional=['已改正','偶发','未发现问题'].includes(i.category);
  if(p){
   if(!optional&&p.route.length>1)read.append(el('p','path','先补前置，再回到原题型　'+p.route.map(names.indicator).join(' → ')));
   read.append(el('p','',p.reason));
  }
  const practiceBox=block('02',optional?'可选回顾 · 不追加专项':i.category==='持续存在'?'先巩固，再验证':'补测 · 先独立写过程');
  if(p?.probe)practiceBox.append(el('small','','补测依据　'+p.probe.basis));
  const steps=i.category==='未发现问题'?[]:practiceSteps(i,doc.practice_questions,questions);
  if(!steps.length&&optional)practiceBox.append(el('p','',i.action));
  for(const [n,step] of steps.entries()){
   const prompt=el('p','task',step.prompt);
   if(n||optional)practiceBox.append(fold(step.label,prompt));
   else practiceBox.append(el('strong','',step.label),prompt);
  }
  if(p&&!optional){
   p.hints.forEach((hint,n)=>practiceBox.append(fold('提示 '+(n+1),el('p','',hint))));
  }else if(!p&&!optional){
   const task=practice(i);
   if(task)practiceBox.append(el('p','task',task[1]),fold('看提示',el('p','',task[2])));
  }
  const last=block('03',optional?'后续观察':'根据结果选下一步');
  if(!p||optional)last.append(el('p','',targets[i.category]));
  else {
   const choices=el('div','chips'),advice=el('p','finding','选择本次表现查看安排。仅用于自查，不改变测验成绩和判断。');
   advice.setAttribute('aria-live','polite');
   for(const [k,label] of [['independent','独立做对'],['repeat_error','同一步仍错'],['uncertain','用过提示或过程不全']]){
    const b=button(label,()=>{
     for(const other of choices.children)other.setAttribute('aria-pressed',String(other===b));
     advice.textContent=p.branches[k];
    },'chip');
    b.setAttribute('aria-pressed','false');choices.append(b);
   }
   last.append(choices,advice);
   if(p.return_to)last.append(button('回看 '+p.return_to+' 的原题与步骤',()=>{
    const e=i.flags.find(e=>e.row.material_id===p.return_to);
    selectedRecord=e?.record_id||'';formal=false;switchTab('diagnosis');
   },'link'));
  }
  const actions=line(button('回看诊断依据',()=>{formal=false;switchTab('diagnosis')},'secondary'));
  if(i.node&&readHistory)actions.append(button('让星伴讲这一步 →',()=>{
   dialog.close();window.dispatchEvent(new CustomEvent('kf-report-tutor',{detail:{skill:i.skill}}));
  },'primary'));
  last.append(actions);
  // Read once per dialog session. No generation, chat text or key is required.
  if(readHistory){
   history??=readHistory().catch(()=>[]);
   history.then(events=>{
    if(!last.isConnected)return;
    const text=savedAdvice(events,i);
    if(!text)return;
    const note=el('div','work');
    note.append(el('small','','历史建议依据正式测验生成。补充后的安排见上方。'),el('p','',text));
    last.append(fold('上次的 AI 建议 · 正式测验',note));
   });
  }
 }
}
