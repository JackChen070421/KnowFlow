import {createGrowth} from './star-growth.mjs';
import {createPlanets} from './star-planets.mjs';
import {exercises} from './star-practice.mjs';
import {chapterLinks,readingLinks,textbookLink} from './textbook.mjs';

// The same canvas handles finals and replay. Only the student projection is passed here.
const pct=value=>value==null?'—':value+'%';
const mean=values=>values.length?Math.round(values.reduce((a,b)=>a+b,0)*10/values.length)/10:null;

export function indicatorIssues(node,source){
 return (source.issues??[]).filter(issue=>node.indicator_ids.includes(issue.root_indicator));
}

export function pointResult(node,source){
 if(source.profile){
  const states=source.profile.knowledge_states.filter(s=>node.indicator_ids.includes(s.knowledge_id)
   &&Number.isFinite(s.mastery)&&s.evidence_count>0);
  return {percent:mean(states.map(s=>s.mastery*100)),count:states.reduce((a,b)=>a+b.evidence_count,0),
   mastered:states.length>0&&states.every(s=>['mastered','confirmed_mastered','likely_mastered'].includes(s.status))};
 }
 // A multi-skill question may inform multiple stars. Never sum stars for the class ranking.
 let earned=0,possible=0,count=0;
 for(const id of new Set(node.question_ids)){
  const item=source.items[id];
  if(!item||!item.possible)continue;
  earned+=item.earned;possible+=item.possible;count+=item.count;
 }
 const percent=possible?Math.round(earned*1000/possible)/10:null;
 return {percent,count,mastered:percent!=null&&percent>=80};
}

const symbols=`<svg class="defs" aria-hidden="true"><defs><symbol id="i-sparkle" viewBox="0 0 24 24"><path d="M10 3C9 10 8 11 2 12.5 8 14 9 15 10 22 11.4 15 12.4 14 18 12.5 12 11 11 10 10 3Z" fill="currentColor" stroke-width="1.3"/><path d="M18 2v6m-3-3h6m-2 11v4m-2-2h4"/></symbol>
<symbol id="i-rank" viewBox="0 0 24 24"><path d="M6 3h12v4.8c0 5-2.6 8.2-6 8.2s-6-3.2-6-8.2ZM6 5H2v2a6 6 0 0 0 5.2 6M18 5h4v2a6 6 0 0 1-5.2 6M12 16v4M8 21h8"/></symbol>
<symbol id="i-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></symbol></defs></svg>`;
const panel=`<aside id="board" aria-label="我的进度和班级排行榜">
  <section id="progress">
   <div class="summary">
    <div class="gauge">
     <svg viewBox="0 0 104 104" aria-hidden="true"><defs><linearGradient id="pulse" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7ff1e8"/><stop offset=".48" stop-color="#7ebeff"/><stop offset="1" stop-color="#9982ff"/></linearGradient></defs>
      <circle class="track" cx="52" cy="52" r="45"/><circle class="ticks" cx="52" cy="52" r="37"/>
      <circle id="arc" pathLength="100" cx="52" cy="52" r="45"/>
     </svg>
     <strong id="overall"></strong>
    </div>
    <div class="about"><h2><span id="metric"></span></h2><div>已点亮 <b id="lit"></b><span> / <span id="total"></span></span> 颗星</div></div>
    <button id="hideBoard" class="icon" aria-label="关闭排行榜" title="关闭排行榜"><i data-icon="close"></i></button>
   </div>
   <button id="nextLight" class="primary">随堂小测</button>
  </section>
  <section id="ranks">
   <div class="boardTitle"><i data-icon="rank"></i><h2>班级排行榜</h2><span>同班前五</span></div>
   <div class="rankFilter">
    <label><select id="scope" aria-label="排名范围"><option value="all">全部主题</option></select><i data-icon="down"></i></label>
    <span id="standing"></span>
   </div>
   <div id="ownRank"></div>
   <ol id="leaders" aria-label="班级前五名"></ol>
   <div class="columns"><span>班内名次</span><span id="bandName"></span><span>人数</span></div>
   <ol id="classmates"></ol>
   <button id="method"><i data-icon="help"></i>点亮与排名规则</button>
  </section>
 </aside>`;

export function studentStars(source,showGrowth=false){
 return ui=>{
  const {root,byId:$,signal,tag,button,icon,openPanel,popup,body,topics,points,index,
   camera,navigate,render,requestTick,reduced,inFrame}=ui;
  const replay=!!source.profile,metric=replay?'估计掌握度':'正式得分率';
  const growth=!replay&&source.history?createGrowth(ui,source):null;
  const results=new Map(points.map(p=>[p,pointResult(index[p.id],source)]));
  for(const p of points)p.statusColor=index[p.id].statusColor;
  // Only keep point IDs in this tab, partitioned by batch, account and test.
  const key=(growth?'kf.ecology.v1.':'kf.star.v1.')+JSON.stringify([replay?'official-v1':source.dataset_id||'finals-public',source.student_id,source.profile?.node_id]);
  const preview=root.host.hasAttribute('data-preview');
  let cached;
  if(!preview)try{cached=JSON.parse(sessionStorage.getItem(key))}catch{}
  const passed=new Set(Array.isArray(cached?.passed)?cached.passed:[]);
  const formalLight=p=>growth?growth.current.get(p).key==='alive':results.get(p).mastered;
  const observed=points.filter(formalLight).map(p=>p.id);
  const fresh=points.filter(p=>Array.isArray(cached?.observed)&&observed.includes(p.id)
   &&!cached.observed.includes(p.id)&&(growth||!passed.has(p.id)));
  function save(){
   if(preview)return;
   try{sessionStorage.setItem(key,JSON.stringify({passed:[...passed],observed}))}catch{}
  }
  save();
  const lit=p=>formalLight(p)||(!growth&&passed.has(p.id));
  const values=new Map(points.map(p=>[p,results.get(p).percent]));
  for(const t of topics){
   const members=t.nodes.map(p=>values.get(p)).filter(Number.isFinite);
   values.set(t,source.ranks[t.id]?.percent??(replay?mean(members):null));
  }
  const score=p=>values.get(p)??0;
  const planets=createPlanets({...ui,score,learned:lit,growth});
  const atlas=root.querySelector('.atlas'),main=root.querySelector('.explorer');
  atlas.classList.add('student-map');
  main.insertAdjacentHTML('beforeend',symbols+panel);
  const evaluation=source.dataset_id==='finals-eval';
  root.querySelector('h1').textContent=evaluation?'我的知识星图 · 独立评测批':'我的知识星图';
  const toggle=button('',()=>{
   const chat=root.host.hasAttribute('data-chat');
   if(chat)window.dispatchEvent(new Event('kf-collapse'));
   showBoard(chat||$('board').hidden);
  });
  toggle.id='rankToggle';toggle.innerHTML=icon('rank')+'<span>排行榜</span>';
  toggle.setAttribute('aria-label','排行榜');toggle.setAttribute('aria-controls','board');
  $('profile').after(toggle);
  $('board').querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));
  $('tabs').insertAdjacentHTML('beforebegin','<div id="mine"></div>');
  $('map').insertAdjacentHTML('beforeend','<div id="news" role="status" hidden></div>');
  if(growth){
   const feature=button('',()=>growth.open(),'growth-open');
   feature.id='growth-open';
   feature.innerHTML=icon('sparkle')+'星球生长<span>查看变化 →</span>';
   $('nextLight').before(feature)
  }
  $('metric').textContent=metric;
  $('bandName').textContent=metric;
  $('total').textContent=points.length;
  const overall=source.ranks.all?.percent??(replay?mean(points.map(p=>values.get(p)).filter(Number.isFinite)):null);
  $('overall').textContent=pct(overall);
  $('arc').style.strokeDasharray=(overall??0)+' 100';
  for(const t of topics)$('scope').append(new Option(t.title,t.id));
  const isDrawer=()=>atlas.clientWidth<=960;
  let opened=!isDrawer(),lastWidthMode=isDrawer(),timer;
  function syncBoard(){
   const show=opened&&!camera().active&&!root.host.hasAttribute('data-chat');
   $('board').hidden=!show;
   toggle.setAttribute('aria-expanded',String(show));
   $('map').inert=show&&isDrawer();
  }
  const docking=new MutationObserver(syncBoard);
  docking.observe(root.host,{attributes:true,attributeFilter:['data-chat']});
  signal.addEventListener('abort',()=>docking.disconnect());
  function showBoard(on){
   opened=on;
   if(opened&&camera().active)navigate('sky',camera().focus);
   syncBoard();
   (opened?$('scope'):toggle).focus({preventScroll:true})
  }
  const observer=new ResizeObserver(()=>{
   if(lastWidthMode!==isDrawer()){
    lastWidthMode=isDrawer();opened=!lastWidthMode;syncBoard()
   }
  });
  observer.observe(atlas);
  signal.addEventListener('abort',()=>{observer.disconnect();clearTimeout(timer)});
  $('hideBoard').onclick=()=>showBoard(false);
  function closeDrawer(){
   if(!isDrawer()||$('board').hidden)return false;
   showBoard(false);return true
  }
  function rankings(){
   const rank=source.ranks[$('scope').value],list=$('classmates');
   const leaders=$('leaders');
   leaders.replaceChildren();
   for(const peer of (rank?.leaders||[]).slice(0,5)){
    const row=tag('li','','leader place-'+peer.rank+(peer.self?' self':''));
    const name=tag('span',peer.name);
    name.title=peer.name;
    row.append(tag('b',String(peer.rank)),name);
    if(peer.self)row.append(tag('small','我'));
    if(!replay)row.append(tag('strong',pct(peer.percent),'leader-rate'));
    leaders.append(row);
   }
   list.replaceChildren();
   $('standing').textContent=rank?.count?rank.count+' 人参与':'暂无可比数据';
   $('ownRank').replaceChildren(tag('span','我的名次'),tag('strong',rank?.rank?'第 '+rank.rank+' 名':'未参与'),
    tag('b',pct(rank?.percent)));
   if(!rank?.count){
    list.append(tag('li',replay?'本次测验暂无班级排名。':'本主题暂无有效的正式评分。','empty'));return
   }
   let start=1;
   const ranges=[[90,'90% 及以上'],[80,'80% – 89.9%'],[70,'70% – 79.9%'],[60,'60% – 69.9%'],[0,'低于 60%']];
   for(const [lo,label] of ranges){
    const count=rank.bands[lo]||0,end=start+count-1;
    const row=tag('li','','classmate');
    if(rank.rank>=start&&rank.rank<=end)row.classList.add('self');
    const meter=tag('div','','person'),fill=tag('i');
    fill.style.width=100*count/rank.count+'%';meter.append(tag('span',label),fill);
    row.append(tag('span',count?(start===end?String(start):start+'–'+end):'—','position'),meter,tag('strong',count+' 人'));
    list.append(row);start=end+1;
   }
  }
  $('scope').onchange=()=>{rankings();refresh()};
  $('method').onclick=()=>openPanel('点亮与排名规则',()=>{
   body.append(tag('h3',metric),tag('p',replay?
    '按当前测验已取得有效证据的指标计算平均掌握度，各指标只计一次。画像判为掌握的知识点会点亮。':
    '正式测验只统计有效评分。星点显示关联题的得分合计除以满分合计。主题按题目主指标统计，总榜每份作答只计一次。得分率仅表示已评分表现。'),
    tag('h3','班级排行榜'),tag('p','同班同一范围内按百分比保留一位小数排名，同分并列。无有效证据的同学不参与排名。榜单展示前五位同学的名称'+(replay?'':'和正式得分率')+'。未设置名称时使用匿名昵称。下方显示各分段人数和名次范围。'),
    tag('h3','随堂小测'),tag('p',growth?'答对会短暂闪亮，仅在本标签页记录。小测不改变星球生态、诊断、成绩或排名。':'自测通过也可点亮星点，记录仅保留在当前浏览器标签页。自测不修改正式成绩、诊断或班级排名。破折号表示暂无评分。'))
   if(growth)body.append(tag('h3','星球生态'),tag('p','星球按正式作答中的具体操作显示。无直接记录或只有一次观察时保留雾层。多次同类错误呈现荒漠，偶发或待核实呈现萌芽。两份未见问题的直接记录呈现绿洲。已改正或至少三份直接记录未见问题且无其他待核实操作时呈现繁盛，计入点亮。生态仅帮助阅读证据，不代表掌握概率。'),
    tag('p','点开星球生长，可回看 N01 与正式测验的差异。'+(evaluation?'可加入 H1、H2 日常练习复核。':'有补充作答时可另看含 N03 的复核。')+'橙色虚线从关联题指向曾直接出错的操作，点击追溯可核对记录。'))
  });
  function notify(p,text){
   const news=$('news');clearTimeout(timer);
   news.hidden=false;news.style.setProperty('--c',p.color);
   news.innerHTML=icon('sparkle');news.append(tag('strong',p.title),tag('span',text));
   timer=setTimeout(()=>news.hidden=true,2700);
  }
  function quiz(p){
   const [question,answers,correct,why]=exercises[p.id],done=passed.has(p.id);
   openPanel('随堂小测 · '+p.title,()=>{
    const box=tag('div','','quiz'),choices=tag('div','','choices'),tip=tag('p',done?why:'','feedback');
    tip.setAttribute('role','status');box.append(tag('h3',question),choices,tip);body.append(box);
    answers.forEach((answer,i)=>{
     const option=button('',()=>{
      if(i!==correct){
       option.disabled=true;option.classList.add('retry');tip.textContent='再想一想，'+why;return
      }
      const newly=!!growth||!lit(p);
      popup.close();passed.add(p.id);save();closeDrawer();
      if(camera().mode!=='sky'||!inFrame(p,-40))navigate('sky',p.topic,p);
      refresh();
      if(newly)planets.lightUp(p);
      notify(p,growth?'小测通过 · 体验点亮':newly?'答对了，已点亮':'小测通过');
      render();requestTick()
     });
     option.append(tag('b','ABC'[i]),tag('span',answer));choices.append(option);
     if(done){option.disabled=true;if(i===correct)option.classList.add('correct')}
    });
    box.append(tag('small',done?'本题已完成。':growth?'答对可体验点亮效果，不改变正式诊断和生态。':'答对即可点亮，仅在本标签页记录，不计入成绩和排名。'))
   })
  }
  function refresh(){
   const active=camera().active;
   $('lit').textContent=points.filter(lit).length;
   const pool=topics.find(t=>t.id===$('scope').value)?.nodes??points;
   const todo=pool.filter(p=>exercises[p.id]&&!passed.has(p.id));
   const next=todo.find(p=>!lit(p)&&inFrame(p,-55))||todo.find(p=>!lit(p))||todo[0];
   $('nextLight').disabled=!next;
   $('nextLight').innerHTML=icon(next?'sparkle':'check')+(next?'随堂小测':'小测已完成');
   $('nextLight').onclick=next?()=>quiz(next):null;
   for(const row of $('catalog').querySelectorAll('[data-star]')){
    const p=points.find(n=>n.id===row.dataset.star);
    row.firstElementChild.dataset.score=(lit(p)?'✦ ':'')+pct(values.get(p))+(growth?' · '+growth.current.get(p).label:'');
    row.classList.toggle('lit',lit(p));
   }
   if(!active)return;
   const value=results.get(active);
   const text=tag('span',metric+' '+pct(value.percent)+' · '+value.count+' 条证据');
   const book=textbookLink(index[active.id],source.books);
   if(book)text.append(book);
   const test=button(passed.has(active.id)?'回看小测':'随堂小测',()=>quiz(active));
   test.disabled=!exercises[active.id];
   $('mine').replaceChildren(text,test);
   if(growth){
    const state=growth.current.get(active);
    const entry=button('',()=>growth.open(active),'growth-open');
    entry.style.setProperty('--eco',state.color);
    entry.append(tag('strong',state.label),tag('span','星球生长 →'));
    entry.title=state.reason;
    $('mine').prepend(entry);
    const path=growth.roots.get(active)[0];
    if(path){
     const target=points.find(p=>p.id===path.id);
     const trace=button(path.question+' · 追溯到'+target.title,()=>navigate('sky',target.topic,target),'trace-to');
     trace.title='依据记录 '+path.record;
     $('mine').append(trace)
    }
   }
   const issues=indicatorIssues(index[active.id],source);
   if(issues.length)$('mine').append(button('同指标诊断 · '+issues.length,()=>openPanel('同指标诊断',()=>{
    body.append(tag('p','以下判断来自你的正式测验。同一指标可对应多个知识点，请结合记录核对具体步骤。'));
    for(const issue of issues){
     const box=tag('div','','box');
     box.append(tag('h3',issue.root_indicator+' · '+issue.category),tag('p',issue.explanation),
      tag('p',issue.action),tag('small','依据记录 · '+issue.evidence_ids.join('、')));
     body.append(box);
    }
    if(!replay)body.append(button('查看完整学习报告 →',()=>{
     popup.close();
     window.dispatchEvent(new CustomEvent('kf-report',{detail:{topic:active.id,indicator:issues[0].root_indicator}}));
    }));
   })));
   if(!growth&&lit(active))$('mine').append(tag('small',passed.has(active.id)?'✦ 自测通过':'✦ 已点亮'));
  }
  function update(mode,focus,active){
   if(growth)window.dispatchEvent(new CustomEvent('kf-topic',{detail:active?.id||null}));
   syncBoard();
   $('scope').value=mode==='sky'?(focus?.id||'all'):'all';
   $('counts').hidden=mode==='sky'&&!active&&!focus;
   if(!$('scaleKey')){
    const key=tag('div');key.id='scaleKey';
    for(const label of growth?['迷雾','荒漠','萌芽','绿洲','繁盛']:['未点亮','学习中','已点亮']){
     const item=tag('span',label);item.prepend(tag('i'));key.append(item)
    }
    $('counts').after(key)
   }
   $('scaleKey').hidden=!$('counts').hidden;
   rankings();refresh()
  }
  function caption(el,p){
   const text=pct(values.get(p));
   const state=growth?.current.get(p);
   el.append(tag('span',text,'nodeScore'));
   if(state)el.title=state.label+' · '+state.reason;
   el.setAttribute('aria-label',p.title+'，'+(text==='—'?'暂无评分':metric+' '+text))
  }
  function ready(){
   if(showGrowth&&growth)growth.open();
   fresh.forEach((p,i)=>{
    const timer=setTimeout(()=>{
     if(!signal.aborted&&camera().mode==='sky'&&inFrame(p,-10)){
      planets.lightUp(p);notify(p,'新点亮');requestTick()
     }
    },i*1600);
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
   })
  }
  function satellite(q){
   const item=source.items?.[q.code];
   if(!growth||!item)return null;
   return item.earned===item.possible?'#70f4c2':'#ffb36e'
  }
  return {planets,lit,caption,update,closeDrawer,ready,growth,satellite,
   chapters:nodes=>chapterLinks(nodes,source.books),
   readings:node=>readingLinks(node,source.books)
  };
 }
}
