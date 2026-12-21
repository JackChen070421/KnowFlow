import {topics,learningMemories,memoryLine,countStages,visibleCards,cardLayout} from './companion-core.mjs';
import {makeTopics} from './star-geometry.mjs';

const themes=makeTopics(Object.values(topics));
const pct=n=>n==null?'—':n+'%';
export function drawProfile({body,bar,tag,button,progress,rows,state,focus,labels,show}){
 bar.append(tag('b','个人画像'),button('全部学习记录',()=>show('history'),'link'));
 const evaluation=progress.dataset_id==='finals-eval';
 const all=progress.ranks.all,stages=countStages(rows,evaluation);
 const hero=tag('section',null,'summary');
 const gauge=tag('div',null,'gauge');
 gauge.style.setProperty('--value',(all?.percent||0)+'%');
 gauge.append(tag('strong',pct(all?.percent)),tag('small','正式得分率'));
 const intro=tag('div');
 const total=stages.slice(0,2).reduce((s,r)=>s+r.count,0);
 intro.append(tag('small','我的学习概况'),tag('h2',total+' 份有效作答'),
  tag('p',all?.rank?'班级第 '+all.rank+' 名 · 共 '+all.count+' 人参与':'暂无正式排名'));
 hero.append(gauge,intro);body.append(hero);
 const report=tab=>window.dispatchEvent(new CustomEvent('kf-report',{detail:{tab}}));
 const links=tag('div',null,'actions');
 links.append(button('学习诊断',()=>report('diagnosis')),button(evaluation?'练习对比':'补充对比',()=>report('compare')),button('学习建议',()=>report('plan')));
 body.append(links);
 const charts=tag('div',null,'charts');
 function chart(title,items){
  const box=tag('section',null,'chart');box.append(tag('b',title));
  for(const [label,value,color] of items){
   const row=tag('div',null,'metric'),track=tag('div',null,'track'),fill=tag('div');
   fill.style.width=(value??0)+'%';fill.style.background=color;
   track.append(fill);row.append(tag('span',label),tag('strong',pct(value)),track);box.append(row);
  }
  charts.append(box);
 }
 chart('分主题得分率',themes.map(t=>[t.title,progress.ranks[t.id]?.percent,t.color]));
 chart('分次测验得分率',stages.map(s=>[s.id+(s.id.startsWith('H')?' 练习':s.id==='N03'?' 补充':'')+' · '+s.count+' 份',s.rate,(s.id.startsWith('H')||s.id==='N03')?'#a69afa':'#83cfff']));
 body.append(charts,tag('small','按纳入评分的得分合计 ÷ 满分合计计算。'+(evaluation?'H1、H2':'N03')+' 单独展示，未观测显示为 —。'));
 const memories=learningMemories(state.events);
 body.append(tag('h3','长期记忆 · '+memories.length+' 个知识点'),tag('small','按最近学习时间排列，点击记录回到对话。自测与自述不计入正式成绩。'));
 if(!memories.length)body.append(tag('p','还没有对话。点星伴提问后，这里会按知识点保存记录。','memo'));
 for(const m of memories){
  const e=m.latest,b=button('',()=>focus(e.id),'record');
  b.append(tag('b',topics[m.topic].title+' ↗'),tag('small',new Date(e.at*1000).toLocaleDateString()+' · '+m.questions+' 次提问 · '+m.attempts+' 次自测作答 · '+labels[e.kind]),
    tag('span',memoryLine(state.events,m.topic)));
  body.append(b);
 }
}
export function drawTree({tree,state,tag,button,focus,labels}){
 const nodes=cardLayout(visibleCards(state.events,state.closed));
 tree.replaceChildren();
 tree.hidden=!nodes.length;
 if(tree.hidden)return;
 const plane=tag('div',null,'plane');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('aria-hidden','true');
 plane.append(svg);
 let active,width=36,height=36;
 for(const {event:e,x,y,from} of nodes){
  width=Math.max(width,x+18);height=Math.max(height,y+18);
  if(from){
   const path=document.createElementNS(svg.namespaceURI,'path');
   const mid=(from.y+y)/2;
   path.setAttribute('d','M'+from.x+' '+from.y+' C'+from.x+' '+mid+' '+x+' '+mid+' '+x+' '+y);
   if(e.kind==='retake'||e.kind==='alternate')path.setAttribute('stroke-dasharray','3 3');
   svg.append(path);
  }
  const dot=button('',()=>focus(e.id),'node');
  dot.style.left=x+'px';dot.style.top=y+'px';
  dot.title=labels[e.kind]+' · '+topics[e.topic].title+' · '+e.question;
  dot.setAttribute('aria-label',dot.title);
  if(e.id===state.active){dot.setAttribute('aria-current','true');active=dot}
  plane.append(dot);
 }
 plane.style.width=width+'px';plane.style.height=height+'px';
 tree.append(plane);
 if(active)requestAnimationFrame(()=>{
  tree.scrollTop=active.offsetTop-tree.clientHeight/2;
  tree.scrollLeft=active.offsetLeft-tree.clientWidth/2;
 });
}
