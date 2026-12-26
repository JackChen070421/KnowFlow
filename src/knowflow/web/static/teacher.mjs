import {starTemplate} from './star-template.mjs';
import {readingLinks} from './textbook.mjs';
import {createNetwork,className} from './teacher-network.mjs';
import {
 tag,btn,box,small,pct,title,concepts,concept,chain,personalSky,statsCard,answerCard,
 summarize,matchingIds,readings,addBranch,comparisonGroups,comparisonPair
} from './teacher-evidence.mjs';

const $=id=>document.getElementById(id);
const panel=$('panel'),bar=$('bar'),host=$('star-host');
const template=document.createElement('template');
template.innerHTML=starTemplate;
const defs=template.content.querySelector('.defs');
defs.style.cssText='position:absolute;width:0;height:0';
document.body.prepend(defs);
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',`<svg class="ic" aria-hidden="true"><use href="#i-${el.dataset.icon}"></use></svg>`));
$('animate').checked=!matchMedia('(prefers-reduced-motion:reduce)').matches;

let roster=[],providers={},books=[],page,sky,skyStudent,request,generation=0,config={},timer,play;
let sorting='id',days=7,personal=false,transition;
const historyStack=[];
const classroom=()=>$('classroom').value;
const scope=()=>roster.filter(s=>!classroom()||s.classroom===classroom());
const person=id=>roster.find(s=>s.id===id);
const display=id=>{
 const name=person(id)?.name;
 return !name||name===id?id:name+' · '+id;
};
const network=createNetwork($,n=>n.id?choose(n.id):setClass(n.cid),resetClassView);
const paragraph=s=>tag('p',s);
const keyword=(text,fn)=>btn(text,fn,'keyword');
let evaluation=false,datasetId='';
const nodeLabel=id=>id.startsWith('H')?' · 日常练习':id==='N03'?' · 补充':'';
const category=i=>i.frequency?i.category+' · '+i.frequency:i.category;
const stageName=stage=>({first:'仅 N01',formal:'正式测验',combined:evaluation?'含日常练习':'含 N03 复核'}[stage]);
const motion=()=>$('animate').checked;
const choices=()=>scope().map(s=>[s.id,display(s.id)+' · '+className(s.classroom)]);
const options=(list,chosen,run,label)=>{
 const select=tag('select');select.setAttribute('aria-label',label);
 for(const [id,text] of list)select.add(new Option(text,id,false,id===chosen));
 select.onchange=()=>run(select.value);return select;
};
function notice(text){
 clearTimeout(timer);$('status').textContent=text;
 timer=setTimeout(()=>$('status').textContent='',3500);
}
function cancel(){
 if(play&&page)page.playing=false;
 clearTimeout(play);play=null;generation++;request?.abort();request=null;
 $('ask').querySelector('button').disabled=false;
}
async function api(op,payload,signal){
 const res=await fetch('/api/finals/teacher/'+op,{method:payload?'POST':'GET',signal,
  headers:{'Content-Type':'application/json','X-KnowFlow-Teacher':'1','X-KnowFlow-Dataset':op==='bootstrap'?'':datasetId},body:payload?JSON.stringify(payload):undefined});
 if(res.status===401){location.replace('/login');throw Error('登录已过期')}
 const data=await res.json();
 if(!res.ok)throw Object.assign(Error(data.error||'查询未完成，请重试。'),{status:res.status});
 return data
}
async function load(fn,done){
 cancel();const version=generation;
 request=new AbortController();
 try{const data=await fn(request.signal);if(version===generation)done(data)}
 catch(e){if(version===generation&&e.name!=='AbortError')notice(e.message)}
 finally{if(version===generation){request=null;$('ask').querySelector('button').disabled=false}}
}

// Each visit keeps its own filters and scroll position. A student's visited
// branches live in the session so going back never erases a sibling.
function visit(next,replace=false){
 cancel();
 if(page&&!replace){
  page.scroll=panel.scrollTop;
  page.list=!$('roster').hidden;
  page.listScroll=$('roster').scrollTop;
  historyStack.push(page);
  if(historyStack.length>80)historyStack.shift();
 }
 page={cid:classroom(),stage:page?.stage||'formal',...next};
 $('classroom').value=page.cid;
 $('matches').hidden=true;$('query').value='';
 render();
}
function back(){
 if(historyStack.length)visit(historyStack.pop(),true);
 else setClass('',true);
}
function sidebar(open){
 if(!open&&page?.playing){
  page.scroll=panel.scrollTop;
  cancel();
  render();
 }
 const label=open?'收起侧边栏':'展开侧边栏';
 $('sidebar').hidden=!open;
 $('pet').setAttribute('aria-expanded',String(open));
 $('pet').setAttribute('aria-label',label);
 $('pet').title=label;
}
function overview(){
 $('question').value='';
 setClass('',true);
}
function resetClassView(){
 // Leave focused profiles and classes, but keep comparison work and query results intact.
 if(page?.session||(page?.kind==='home'&&page.cid&&!page.reply))setClass('');
 network.overview();
}
function closeButton(){
 const close=btn('×',overview,'close-overview');
 close.title='关闭并返回全部班级概览';
 close.setAttribute('aria-label',close.title);
 return close;
}
function setClass(cid,reset=false){
 sidebar(true);
 if(reset)historyStack.length=0;
 visit({kind:'home',cid,stage:'formal'},reset);
 if(reset)network.overview();
}
function switchMap(toPersonal){
 if(personal===toPersonal)return;
 personal=toPersonal;
 const net=$('network'),incoming=personal?host:net,outgoing=personal?net:host;
 transition?.cancel();
 incoming.getAnimations().forEach(a=>a.cancel());
 incoming.hidden=false;incoming.inert=false;outgoing.inert=true;
 function finish(){
  outgoing.hidden=true;
  if(!personal){sky?.dispose();sky=skyStudent=null}
 }
 if(!motion()){finish();return}
 const timing={duration:530,easing:'cubic-bezier(.2,.7,.25,1)'};
 incoming.animate([{transform:personal?'scale(.58)':'scale(1.8)',opacity:0},{transform:'scale(1)',opacity:1}],timing);
 transition=outgoing.animate([{transform:'scale(1)',opacity:1},{transform:personal?'scale(1.9)':'scale(.6)',opacity:0}],timing);
 transition.onfinish=finish;
}
function syncMap(){
 const {session,focus,kind,marked}=page;
 const s=session?.data;
 document.body.classList.toggle('wide',!!focus||kind==='pair'||!!session?.root.children.length);
 switchMap(!!focus);
 if(focus){
  if(skyStudent!==s){
   sky?.dispose();skyStudent=s;
   sky=personalSky(host,s,id=>{
    if(!personal||skyStudent!==s)return;
    sidebar(true);
    if(id)showConcept(id);
    else openBranch(session,session.root);
   },motion);
  }
  sky.locate(focus);
  return
 }
 network.mark(marked||null,classroom());
 if(s)network.focus(s.id);
 else if(marked||kind==='picker')network.overview();
 else network.focus('',classroom());
 listMode(!!page.list);
 if(page.list)$('roster').scrollTop=page.listScroll||0;
}
function render(){
 syncMap();
 const {kind,session,stage}=page,s=session?.data;
 bar.replaceChildren();panel.replaceChildren();
 if(historyStack.length||kind!=='home'||page.reply||page.cid)bar.append(btn('← 返回',back));
 if(s){
  const phases=[['first','仅 N01'],['formal','正式测验']];
  if(s.has_supplement)phases.push(['combined',stageName('combined')]);
  bar.append(box('bar-tools',options(phases,stage,value=>select(s.id,value),'诊断阶段'),closeButton()));
 }
 $('scope').replaceChildren(small(s?display(s.id)+' · '+stageName(stage):classroom()?className(classroom()):'全部授权班级'),
  btn(config.key?'AI 辅助':'本机规则',()=>$('config').click()));
 $('question').placeholder=s?'继续询问该生的情况…':'问星伴，哪些同学需要关注？';
 drawTree();
 const views={home,profile,records,evidence,concept:conceptCard,record,menu,picker,pair,classrooms};
 views[kind]();
 panel.scrollTop=page.scroll||0;
}
function home(){
 const {reply,marked}=page,list=scope();
 const heading=tag('strong',reply?'星伴查询':classroom()?className(classroom()):'班级概览');
 const count=small(list.length+' 名学生');
 if(classroom()||reply)bar.append(box('class-caption',heading,count),closeButton());
 else bar.append(heading,count);
 if(reply){
  panel.append(box('insight',tag('b','✦ 星伴查询'),paragraph(reply.message),btn('清除筛选',()=>setClass(classroom()))));
 }else{
  const covered=list.filter(s=>s.records);
  const possible=covered.reduce((v,s)=>v+s.possible,0),got=covered.reduce((v,s)=>v+s.score,0);
  const rate=tag('div',pct(possible?got/possible:null),'rate');
  rate.style.setProperty('--portion',(possible?got/possible*100:0)+'%');
  panel.append(box('metric',rate,box('',small('正式测验 · 得分率'),tag('h2',covered.length+' 人有作答'),small(list.length-covered.length+' 人暂无有效记录'))),
   box('insight',tag('b','✦ 星伴 · 了解学生'),paragraph('点击学生节点查看画像，或按操作和证据找人。'),
    box('actions',quick('商错但方向正确'),quick('持续存在'),quick(evaluation?'加入日常练习后谁有变化':'补充后谁改判了'))));
 }
 const shown=marked?list.filter(s=>marked.includes(s.id)):list;
 panel.append(tag('h3',marked?'符合条件 · '+shown.length+' 人':'学生名册'));
 for(const s of shown)panel.append(studentRow(s));
 if(!shown.length)panel.append(paragraph('当前没有匹配学生。'));
}
function studentRow(s){
 const row=btn('',()=>select(s.id,page.reply?.action==='changes'?'combined':page.stage,page.reply?.skill),'student');
 row.append(tag('strong',display(s.id)),small(className(s.classroom)),tag('span',pct(s.rate)));
 return row
}
function renderList(){
 const oldScroll=$('roster').scrollTop;
 const list=scope().filter(s=>!page.marked||page.marked.includes(s.id)||page.kind==='picker');
 $('count').textContent=$('roster').hidden&&classroom()&&!page.marked
  ? '本班 '+list.length+' 人 · 全图 '+roster.length+' 人'
  : (page.marked?.length??list.length)+' / '+scope().length+' 名学生';
 if($('roster').hidden)return;
 list.sort((a,b)=>sorting==='id'?a.id.localeCompare(b.id):(b[sorting]??-1)-(a[sorting]??-1));
 const top=box('hudtitle',options([['id','按编号'],['rate','按正式得分率'],['records','按作答量']],sorting,s=>{sorting=s;renderList()},'排序'));
 $('roster').replaceChildren(top);
 for(const s of list){
  const row=btn('',()=>choose(s.id),'student'+(page.marked?.includes(s.id)?' active':''));
  row.append(tag('strong',display(s.id)),small(className(s.classroom)),tag('span',s.records+' 份'),tag('span',pct(s.rate)));
  $('roster').append(row)
 }
 $('roster').scrollTop=oldScroll;
}
function listMode(on){
 $('list').setAttribute('aria-pressed',String(on));$('sky').setAttribute('aria-pressed',String(!on));
 $('roster').hidden=!on;$('zoom').hidden=$('tips').hidden=on;
 renderList()
}
function select(id,stage='formal',skill='',answer=null){
 return load(signal=>api('student',{student:id,stage,days},signal),data=>{
  if(stage==='combined'&&!data.has_supplement){
   notice('该生暂无有效'+(evaluation?'日常练习':' N03')+'，保留正式判断。');return select(id,'formal',skill,answer)
  }
  const root={kind:'profile',label:'画像',children:[]};
  const session={data,root,answer,days};
  openBranch(session,root);
  if(skill&&data.issues.some(i=>i.skill===skill))showIssue(skill);
  else if(config.key&&!answer)ask('总结该生情况',true);
 })
}
function openBranch(session,node,playing=false){
 const cid=classroom()?person(session.data.id)?.classroom||'':'';
 visit({...node,cid,session,node,stage:session.data.stage,playing});
}
function branch(next,playing=false){
 const {node,session}=page;
 openBranch(session,addBranch(node,next),playing)
}
function drawTree(){
 const tree=$('tree'),{session,node}=page;
 tree.replaceChildren();tree.hidden=!session||!session.root.children.length;
 if(tree.hidden)return;
 function add(n,parent){
  const item=box('twig'),b=btn(n.label,()=>openBranch(session,n),'leaf');
  b.title=n.label;b.setAttribute('aria-current',String(node===n));b.disabled=node===n;
  item.append(b);parent.append(item);
  for(const child of n.children)add(child,item)
 }
 add(session.root,tree);
 const current=tree.querySelector('[aria-current=true]');
 tree.scrollTop=current.offsetTop-tree.clientHeight/2;
 tree.scrollLeft=Math.max(0,current.offsetLeft+current.offsetWidth-tree.clientWidth);
}
function profile(){
 const {session}=page,{data:s,answer}=session;
 const stats=statsCard(s);
 const preview=tag('a','预览学生页 ↗','link');
 preview.href='/student#'+new URLSearchParams({preview:s.id,batch:datasetId});
 preview.target='_blank';preview.rel='noopener';
 stats.prepend(box('row',tag('strong',display(s.id)),preview,btn('全部洞察 ›',()=>branch({key:'all',kind:'records',label:'全部作答'}))));
 const text=paragraph('');
 const good=s.signals.find(o=>o.focus&&o.verdict==='correct'&&!s.signals.some(x=>x.skill===o.skill&&x.verdict==='error'));
 if(good)text.append('在',keyword(title(good.focus),()=>showConcept(good.focus)),'有正确操作记录。');
 if(s.issues.length){
  s.issues.slice(0,3).forEach((i,index)=>{
   text.append(index?'另需核对':'优先核对',keyword(i.label,()=>showIssue(i.skill)),
    i.opportunities?'（'+i.opportunities+' 次观察，'+i.errors+' 次出错）':'（缺少直接观察）','。');
  });
  if(s.issues.length>3)text.append('还有 ',keyword((s.issues.length-3)+' 项诊断',()=>branch({key:'all',kind:'records',label:'全部作答'})),'可逐项核查。');
 }else text.textContent=summarize(s);
 if(s.stage==='combined'){
  text.append((evaluation?'H1、H2 日常练习':'N03')+'仅用于复核，正式得分不变。');
  for(const c of s.changes){
   text.append(keyword(c.label,()=>s.issues.some(i=>i.skill===c.skill)?showIssue(c.skill):
    c.refs.length?openRecord(c.refs[0]):branch({key:'all',kind:'records',label:'全部作答'})),
    '由「'+c.before+'」复核为「'+c.after+'」。');
  }
  if(!s.changes.length)text.append('暂无新增判断。');
 }
 const insight=box('insight',tag('b','✦ 星伴学情洞察'),text);
 if(answer)insight.append(paragraph(answer.message),small(answer.ai?'AI 辅助 · 请结合原答核查':'本机核对'));
 panel.append(stats,insight,behaviorCard(s))
}
function behaviorCard(s){
 const card=box('card',box('row',tag('strong','学习行为摘要'),options([['7','近 7 天'],['30','近 30 天']],String(page.session.days),v=>{
  days=Number(v);select(s.id,page.stage)
 },'行为统计范围')));
 const labels={ask:'提问',alternate:'换讲法',diverge:'发散',retake:'重答',hint:'提示',retry:'重试',pass:'独立答对',assisted:'帮助后答对',done:'自述完成'};
 if(!s.behavior.topics.length)card.append(paragraph('暂无可用的本机学习行为。'));
 for(const t of s.behavior.topics){
  card.append(keyword(title(t.topic),()=>showConcept(t.topic)),paragraph(Object.entries(t.counts).map(([k,v])=>labels[k]+' '+v+' 次').join(' · ')));
 }
 card.append(small('本机行为汇总，独立于正式测验。无记录不代表没有学习。'));return card
}
function records(){
 const s=page.session.data;
 panel.append(tag('h2','全部洞察'),small(display(s.id)+' · '+s.refs.length+' 份有效作答'));
 for(const [id,m] of Object.entries(s.nodes)){
  panel.append(tag('h3',id+nodeLabel(id)+'　'+pct(m.rate)),
   refButtons(s.refs.filter(r=>r.node_id===id).map(r=>r.record_id)))
 }
 if(s.issues.length)panel.append(tag('h3','逐项核查'));
 for(const i of s.issues)panel.append(box('row',keyword(i.label,()=>showIssue(i.skill)),small(category(i))));
}
function refButtons(ids){
 const row=box('actions'),s=page.session.data;
 for(const id of ids){
  const r=s.refs.find(r=>r.record_id===id);
  if(!r)continue;
  const repeated=s.refs.filter(ref=>ref.material_id===r.material_id);
  const b=btn(r.material_id+nodeLabel(r.node_id)+(r.repeat_of?' · 重做 '+repeated.indexOf(r):''),()=>openRecord(id));
  b.title=r.node_id+' · '+id;row.append(b);
 }
 return row;
}
function openRecord(id){
 const s=page.session.data;
 const signals=s.signals.filter(o=>o.record===id&&o.focus);
 const focus=page.focus||signals.find(o=>o.verdict==='error')?.focus||signals[0]?.focus;
 return load(signal=>api('evidence',{student:s.id,stage:page.stage,record:id},signal),data=>{
  branch({kind:'record',key:'record:'+id,label:data.node_id+' · '+data.material_id,data,focus,skill:page.skill})
 })
}
function record(){
 const {data,skill,session}=page;
 panel.append(answerCard(data,skill));
 const ids=new Set(session.data.signals.filter(o=>o.record===data.record_id&&o.focus).map(o=>o.focus));
 if(!ids.size)relatedReadings([data.record_id]);
 if(ids.size)panel.append(tag('h3','核对相关知识点'));
 for(const id of ids)panel.append(keyword(title(id),()=>showConcept(id)),' ');
}
function relatedReadings(ids){
 const related=readings(page.session.data.refs,ids);
 if(!related.length)return;
 panel.append(tag('h3','相关教材'),paragraph('仅按题目关联，无法据此判定具体错因。'));
 for(const c of related)panel.append(keyword(c.title,()=>showConcept(c.node_id)),' ');
}
function showIssue(skill,step=0,playing=false){
 const s=page.session.data,i=s.issues.find(i=>i.skill===skill);
 if(!i)return;
 const item=chain(i,s)[step];
 branch({kind:'evidence',key:skill+':'+step,skill,step,focus:item.focus,
  label:step?item.label:(i.focus?title(i.focus)+' · ':'')+i.label},playing);
}
function evidence(){
 const {session,skill,step}=page,s=session.data;
 const i=s.issues.find(i=>i.skill===skill),steps=chain(i,s),item=steps[step];
 const head=box('row',small(display(s.id)+' · '+category(i)),btn(page.playing?'暂停':'播放依据',()=>{
  const pause=page.playing;
  cancel();
  if(pause){page.playing=false;render()}
  else if(step===0){page.playing=true;render()}
  else showIssue(skill,0,true);
 }));
 if(steps.length===1)head.lastChild.remove();
 panel.append(head,tag('h2',item.label));
 if(page.message)panel.append(box('insight',paragraph(page.message)));
 if(step)panel.append(tag('h3',i.label));
 const note=paragraph(step===0?i.explanation:item.note);
 if(item.focus){
  note.append(' 当前核查',keyword(title(item.focus),()=>showConcept(item.focus)),'。');
  if(step===0&&i.focus&&item.focus!==i.focus)note.append('这里是失分位置，需再核对',keyword(title(i.focus),()=>showConcept(i.focus)),'中的操作。');
 }
 const card=box('insight',note);
 if(item.ids.length)card.append(small('点击题号查看原始作答'),refButtons(item.ids));
 panel.append(card);
 const next=paragraph('');
 steps.slice(step+1).forEach((n,index)=>{
  next.append(index?'，也可以':'下一步可',keyword(n.label,()=>showIssue(skill,step+index+1)));
 });
 if(next.childNodes.length){next.append('。');panel.append(next)}
 if(step===steps.length-1&&item.focus)appendSource(item.focus);
 if(!item.focus)relatedReadings(item.ids);
 if(step===steps.length-1&&i.plan){
  const p=i.plan;
  const guide=box('card',tag('h3','教学安排'),paragraph(i.action),small(p.reason));
  if(p.route.length>1)guide.append(paragraph(p.route.join(' → ')));
  if(p.probe)guide.append(paragraph(p.probe.id+' · 自编　'+p.probe.prompt),small('补测依据　'+p.probe.basis));
  if(i.probe_guide){
   const detail=tag('details');
   detail.append(tag('summary','教师参考解答与核查要点'),paragraph(i.probe_guide.solution),small(i.probe_guide.check));
   guide.append(detail);
  }
  guide.append(paragraph('关联材料　'+i.materials.join('、')+(p.reused.length?'（原题复盘）':'')));
  if(!['已改正','偶发','未发现问题'].includes(i.category)){
   guide.append(paragraph('分步提示　'+p.hints.join(' ')),paragraph('独立完成　'+p.branches.independent),
    paragraph('再次出错　'+p.branches.repeat_error),paragraph('暂不能确定　'+p.branches.uncertain));
  }
  panel.append(guide);
 }
 panel.append(quick('为什么这样判断'));
 if(page.playing&&step+1<steps.length){
  play=setTimeout(()=>showIssue(skill,step+1,step+2<steps.length),3200);
 }
}
function showConcept(focus){
 if(!concept(focus)||(page.kind==='concept'&&page.focus===focus))return;
 branch({kind:'concept',key:focus,focus,label:title(focus)});
}
function conceptCard(){
 const {session,focus}=page,s=session.data,c=concept(focus);
 const signals=s.signals.filter(o=>o.focus===focus&&['error','correct'].includes(o.verdict));
 const ids=[...new Set(signals.map(o=>o.record))];
 const related=s.refs.filter(r=>c.question_ids.includes(r.material_id)&&!ids.includes(r.record_id));
 panel.append(small(display(s.id)+' · 知识点核查'),tag('h2',c.title),
  paragraph(ids.length?ids.length+' 份作答有直接观察，其中 '+signals.filter(o=>o.verdict==='error').length+' 次操作出错。':'暂无可直接判断这一步的证据。'),refButtons(ids));
 for(const i of s.issues.filter(i=>i.focus===focus))panel.append(keyword(i.label,()=>showIssue(i.skill)));
 if(related.length)panel.append(tag('h3','关联题目'),small('题目关联不代表该步骤出错。'),refButtons(related.map(r=>r.record_id)));
 appendSource(focus)
}
function appendSource(id){
 const c=concept(id);
 const source=box('card',tag('strong',c.title),paragraph(c.summary),small(c.source_locator));
 if(books.includes(c.textbook)&&c.pdf_page){
  const a=tag('a','教材出处 · PDF 第 '+c.pdf_page+' 页 ↗','link block');
  a.href='/api/finals/teacher/books/'+encodeURIComponent(c.textbook)+'#page='+c.pdf_page;
  a.target='_blank';a.rel='noopener';source.append(a);
  for(const link of readingLinks(c,books)){
   link.classList.add('link','block');source.append(link);
  }
 }else source.append(paragraph('本机未载入对应教材，请按上方页码核对。'));
 panel.append(source)
}
const themes={T00:'有理数运算',T01:'代数式与整式',T02:'方程与方程组',T03:'不等式与不等式组'};
function classrooms(){
 const {comparisons,idx}=page;
 bar.append(tag('strong','两班错因对照'),small('正式测验'));
 if(!comparisons.length){panel.append(paragraph('当前范围没有两班可比较的同节点主题。'));return}
 const g=comparisons[idx];
 panel.append(options(comparisons.map((c,i)=>[String(i),c.node+' · '+themes[c.theme]+' · 相差 '+(c.gap*100).toFixed(2)+' 个百分点']),
  String(idx),v=>{page.idx=Number(v);page.scroll=0;render()},'测验与主题'));
 panel.append(paragraph('先按同一主题比较得分，再按出错人数和次数选取讲评重点。仅统计可观察的操作，连带失分不计错。'));
 for(const side of g.sides){
  const card=box('card',tag('h3',className(side.id)+'　'+side.score+'/'+side.possible+' · '+pct(side.rate)));
  for(const [n,c] of side.causes.entries()){
   const row=box('insight',tag('strong',c.label),paragraph('出错 '+c.affected+' / '+c.students+' 人　·　错 '+c.errors+' / '+c.opportunities+' 次'));
   if(!n)row.append(small('优先讲评　'+c.teaching));
   if(!n)card.append(row);
   else {
    const detail=tag('details');detail.append(tag('summary',c.label+' · '+c.affected+' 人'),row);card.append(detail);
   }
  }
  if(!side.causes.length)card.append(paragraph('该主题暂无可定位的操作错误。'));
  panel.append(card);
 }
}
const modes={similar:'相似学生',same:'同分异因',pair:'两人对照'};
function menu(){
 bar.append(tag('strong','对照'));
 panel.append(tag('h2','选择对照方式'));
 if(new Set(scope().map(s=>s.classroom)).size>1){
  const open=btn('',()=>load(signal=>api('classrooms',{stage:page.stage,classroom:classroom()},signal),
   ({comparisons})=>visit({kind:'classrooms',comparisons,idx:0})),'card option');
  open.append(tag('strong','两班错因对照　›'),paragraph('对比同一次测验的主题得分、错因和讲评重点。'));panel.append(open);
 }
 for(const [key,note] of [['similar','从共性错因或一名学生出发，点亮有相同错误的学生。'],
  ['same','在同一次测验中，查找得分相同、操作错误不同的学生。'],
  ['pair','并排核对两名学生的学情和同题作答。']]){
  const button=btn('',()=>startPicker(key),'card option');
  button.append(tag('strong',modes[key]+'　›'),paragraph(note));panel.append(button)
 }
}
function startPicker(mode){
 const {seed,stage}=page;
 const a=mode==='same'?'':seed||'';
 const next={kind:'picker',mode,a,b:'',skills:[],marked:a?[a]:null};
 if(mode==='similar'){
  const ids=scope().map(s=>s.id);
  load(signal=>comparisonGroups(api,ids,{classroom:classroom(),stage},signal),
   groups=>visit({...next,groups}));
 }else visit(next)
}
function choose(id){
 sidebar(true);
 if(page.kind!=='picker')return select(id);
 if(classroom()&&person(id)?.classroom!==classroom())return notice('当前仅对照所选班级。要跨班选择，请先切换到全部班级。');
 const {mode,a,b}=page;
 if(mode==='pair'){
  if(a===id)page.a='';
  else if(b===id)page.b='';
  else if(!a)page.a=id;
  else if(!b)page.b=id;
  else return notice('请先取消一名学生。');
 }else{page.a=id;page.skills=[]}
 refreshPicker();
}
function refreshPicker(){
 cancel();
 const {groups,skills,a,b}=page;
 page.marked=skills.length?matchingIds(groups,skills):[a,b].filter(Boolean);
 if(!page.marked.length)page.marked=null;
 page.scroll=panel.scrollTop;page.list=false;render();
}
function picker(){
 const {mode,a,b,stage,groups,skills}=page;
 bar.append(tag('strong',modes[mode]),small(stageName(stage)));
 const pick=(key,value,label)=>options([['',label],...choices()],value,id=>{
  page[key]=id;page.skills=[];refreshPicker();
 },label);
 if(mode==='pair'){
  panel.append(paragraph('在星图上点选两名学生，或从下方名单选择。再次点选可取消。'),
   box('pair',pick('a',a,'第一名学生'),pick('b',b,'第二名学生')),
   btn('开始对照',()=>compare(a,b),'primary block'));
 }else if(mode==='same'){
  panel.append(paragraph('请选择某名学生开始进行同分异因分析'),pick('a',a,'选择学生'));
  if(a)panel.append(box('actions',btn('同分异因分析',()=>ask('同分异因')),quick('近分对照')));
 }else{
  panel.append(paragraph('选择共性错因，或先点选一名学生查看相关错因。多选时点亮符合任一项的学生。'),
   pick('a',a,'全部学生'));
  const available=groups.filter(g=>!a||g.ids.includes(a));
  if(!available.length)panel.append(paragraph('当前范围没有两人以上共有的未改正操作错误。'));
  else{
   const toggle=btn(skills.length?'清除筛选':'选择全部共性错因',()=>{
    page.skills=skills.length?[]:available.map(g=>g.skill);refreshPicker()
   });
   panel.append(box('row',small('仅统计有直接错误证据的操作'),toggle));
   for(const g of available){
    const selected=skills.includes(g.skill);
    const row=btn('',()=>{
     page.skills=selected?skills.filter(k=>k!==g.skill):[...skills,g.skill];refreshPicker()
    },'student');
    row.setAttribute('aria-pressed',String(selected));
    row.append(tag('span',(selected?'✓　':'')+g.label),small(g.ids.length+' 人'));panel.append(row)
   }
   if(skills.length){
    panel.append(tag('h3','已点亮 · '+page.marked.length+' 人'));
    for(const id of page.marked)panel.append(studentRow(person(id)));
   }
  }
 }
}
function compare(a,b,lead=''){
 if(!a||!b||a===b){notice('请选择两名不同的学生。');return}
 load(signal=>comparisonPair(api,a,b,{classroom:classroom(),stage:page.stage},signal),d=>{
  visit({kind:'pair',a,b,lead,items:d.items,summaries:d.summaries,marked:[a,b],idx:0})
 })
}
function pair(){
 const {a,b,lead,items,stage,idx}=page;
 bar.append(tag('strong','两人对照'),small(stageName(stage)));
 const cards=[a,b].map((id,index)=>{
  const s=page.summaries[index];
  const card=box('card',btn(display(id)+' ›',()=>select(id,stage)));
  if(s.topic){
   const t=s.topic;
   card.append(small(t.node+' · '+themes[t.theme]),tag('h2',t.score+' / '+t.possible+' 分'),
    paragraph('该主题主要错因　'+t.cause));
  }
  card.append(small((stage==='first'?'N01':'N01 + N02')+' 总得分率 '+pct(s.rate)+' · '+s.records+' 份作答'));
  if(s.issues.length)card.append(tag('strong',stageName(stage)+' · 个人诊断'));
  for(const i of s.issues){
   const line=paragraph(i.category+' · ');
   line.append(keyword(i.label,()=>select(id,stage,i.skill)));card.append(line);
  }
  if(!s.issues.length)card.append(paragraph('暂无直接错误记录。'));
  return card
 });
 panel.append(box('pair',...cards),paragraph(lead||'对齐同一题目的过程，分别核查实际错误与连带失分。'));
 if(!items.length){panel.append(paragraph('当前范围无共同题目，无法作同题对照。'));return}
 const t=items[idx],work=box('pair');
 const list=items.map((t,i)=>[String(i),t.node+' · '+t.item+(t.left.concat(t.right).some(r=>r.carried.length)?' · 含连带失分':'')]);
 const inputs=[t.left,t.right].map((refs,i)=>options(refs.map(r=>[r.record_id,r.record_id+' · '+r.score+' 分']),
  page.ids?.[i]||refs[0].record_id,fetchPair,i?'右侧记录':'左侧记录'));
 panel.append(options(list,String(idx),i=>{page.idx=Number(i);page.ids=null;render()},'共同题目'),box('pair',...inputs),work);
 function fetchPair(){
  page.ids=inputs.map(el=>el.value);work.replaceChildren(small('正在核对…'));
  load(signal=>Promise.all([a,b].map((sid,i)=>api('evidence',{student:sid,stage,record:page.ids[i]},signal))),rs=>work.replaceChildren(...rs.map(r=>answerCard(r))))
 }
 fetchPair()
}
function quick(q){return btn(q,()=>ask(q),'pill')}
function ask(q,auto=false){
 q=q.trim();if(!q)return;
 const {session,stage,skill}=page;
 const payload={...config,question:q,stage,days,classroom:classroom(),student:session?.data.id||(page.kind==='picker'?page.a:undefined),skill};
 const run=load(signal=>api('ask',payload,signal),data=>{
  if(auto){
   if(data.action==='student'&&data.ids[0]===session.data.id){session.answer=data;page.scroll=panel.scrollTop;render()}
   return
  }
  if(data.action==='review_student')return select(data.ids[0],'combined');
  if(data.action==='compare')return compare(...data.ids,data.message);
  if(data.action==='student'){
   if(data.ids[0]!==session?.data.id)return select(data.ids[0],stage,'',data);
   if(data.skill&&session.data.issues.some(i=>i.skill===data.skill)){
    showIssue(data.skill);page.message=data.message;render();
   }else select(data.ids[0],stage,'',data);
   return
  }
  visit({kind:'home',reply:data,marked:data.ids});
 });
 $('ask').querySelector('button').disabled=true;
 return run
}
function suggestions(){
 const value=$('query').value.trim().toLowerCase(),matches=$('matches');
 matches.replaceChildren();matches.hidden=!value;if(!value)return;
 function add(text,fn){
  matches.append(btn(text,()=>{matches.hidden=true;$('query').value='';sidebar(true);fn()},''))
 }
 for(const s of scope().filter(s=>(s.id+' '+s.name).toLowerCase().includes(value)).slice(0,7))add(display(s.id)+' · '+className(s.classroom),()=>choose(s.id));
 const student=page.session?.data;
 if(student){
  for(const n of concepts.filter(n=>n.title.includes(value)||n.node_id.toLowerCase()===value).slice(0,5))
   add(n.title,()=>showConcept(n.node_id));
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
  back();
 }
 if(e.key==='/'&&!['INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();$('query').focus()}
});
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value);$('question').value=''};
$('pet').onclick=()=>sidebar($('sidebar').hidden);
$('compare').onclick=()=>{sidebar(true);visit({kind:'menu',seed:page?.session?.data.id})};
$('sky').onclick=()=>listMode(false);$('list').onclick=()=>listMode(true);
$('classroom').onchange=()=>{setClass(classroom())};
$('brand').onclick=overview;
$('help').onclick=()=>$('guide').showModal();
$('config').onclick=()=>$('settings').showModal();
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('provider').onchange=()=>$('model').value=providers[$('provider').value].model;
$('apply').onclick=()=>{
 if($('online').checked&&!$('key').value){$('key').focus();return}
 config=$('online').checked?{provider:$('provider').value,key:$('key').value,model:$('model').value}:{};
 if(!config.key)$('key').value='';
 $('settings').close();if(page.session)select(page.session.data.id,page.stage);else render()
};
$('logout').onclick=async()=>{
 cancel();config={};$('key').value='';
 const res=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json','X-KnowFlow-Logout':'1'},body:'{}'});
 if(res.ok||res.status===401)location.replace('/login')
};
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
api('bootstrap').then(data=>{
 datasetId=data.dataset_id;
 evaluation=datasetId==='finals-eval';
 if(datasetId==='finals-demo')document.querySelector('h1').textContent='班级学情星图 · 合成演示批';
 if(evaluation){
  for(const field of document.querySelectorAll('#settings [data-online]'))field.style.display='none';
  document.querySelector('h1').textContent='班级学情星图 · 独立评测批';
  $('phaseHelp').textContent='「仅 N01」查看早期表现，「正式测验」统计 N01 和 N02。「含日常练习」加入 H1 和 H2 复核判断，正式得分保持不变。';
  $('examplePhase').textContent='加入日常练习后谁有变化？';
 }
 books=data.books||[];roster=data.students;providers=data.providers;
 network.set(roster);
 for(const id of [...new Set(roster.map(s=>s.classroom))].sort())$('classroom').add(new Option(className(id),id));
 for(const [key,p] of Object.entries(providers))$('provider').add(new Option(p.label,key));
 $('provider').onchange();setClass('');
}).catch(e=>{panel.replaceChildren(paragraph(e.message),btn('重新加载',()=>location.reload()))});
