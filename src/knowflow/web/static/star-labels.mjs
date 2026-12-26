// Short captions are presentation metadata. Lookups and navigation keep the original keys.
const questionNames={
 Q001:'列式求总价', Q002:'代入求值', Q003:'辨认同类项', Q004:'合并系数',
 Q005:'去括号', Q006:'周长列式', Q007:'平方项求值', Q008:'同类项条件',
 Q009:'整式化简', Q010:'分配律展开', Q011:'连续整数', Q012:'合并同类项',
 Q013:'负数代入', Q014:'人数倍数', Q015:'多项式相减', Q016:'去括号变号',
 Q017:'合并平方项', Q018:'整式推理', Q019:'等式两边同减', Q020:'系数化为一',
 Q021:'判断去括号', Q022:'展开解方程', Q023:'等式两边同加', Q024:'分数系数',
 Q025:'方程去分母', Q026:'检验方程解', Q027:'倍数列方程', Q028:'方程组求解',
 Q029:'相加消元', Q030:'代入求解', Q031:'代入与回代', Q032:'代入消元',
 Q033:'单价列式', Q034:'票价问题', Q035:'相减消元', Q036:'方程组建模',
 Q037:'移项求解集', Q038:'同除正数', Q039:'移项求上界', Q040:'数轴画解集',
 Q041:'同除负数', Q042:'不等号变向', Q043:'负系数求解', Q044:'数轴判解',
 Q045:'求解集交集', Q046:'分步求交集', Q047:'判断端点', Q048:'判断有无解',
 Q049:'变号再求交', Q050:'票价限制', Q051:'优惠后价格', Q052:'数量下限',
 Q053:'双边不等式', Q054:'取值范围', Q055:'去括号移项', Q056:'两边含未知数',
 Q057:'移项与化简', Q058:'去分母求解', Q059:'代入后回代', Q060:'消元后回代',
 Q061:'去括号求解', Q062:'变号求解集', Q063:'不等式去分母', Q064:'求公共解',
 Q065:'解不等式组', Q066:'预算上限', Q067:'负数减负数', Q068:'正数减负数',
 Q069:'异号相加', Q070:'负数减正数', Q071:'加减混算', Q072:'负数相乘',
 Q073:'除以负数', Q074:'负数相除', Q075:'负数乘方', Q076:'四则混算'
};
const indicatorNames={
 T00I1:'有理数加减', T00I2:'乘除与乘方',
 T01I1:'列式与求值', T01I2:'整式化简', T01I3:'整式应用',
 T02I1:'解一元一次方程', T02I2:'方程组消元', T02I3:'方程建模',
 T03I1:'解一元一次不等式', T03I2:'求公共解集', T03I3:'不等式应用'
};

export function createMapLabels(nodes,materials={}){
 const questions=new Map(),indicators=new Map();
 for(const n of nodes){
  for(const id of n.question_ids){
   if(questions.has(id))continue;
   const short=String(materials[id]||'').replace(/^[A-Z]+-?\d+[\s·、：:.-]*/i,'').trim();
   const title=/^[\u4e00-\u9fff]{2,10}$/.test(short)?short:n.title;
   questions.set(id,questionNames[id]||title);
  }
  for(const id of n.indicator_ids)if(!indicators.has(id))indicators.set(id,indicatorNames[id]||n.title);
 }
 function step(id){
  const num=Number(id.split('P').pop());
  return num?'第'+('一二三四五六七八九十'[num-1]||num)+'步':'解题步骤';
 }
 return {
  question:id=>questions.get(id)||'关联练习',
  indicator:id=>indicators.get(id)||'知识指标',
  step,
  source:text=>(text||'').replace(/^(?:B|M-?)\d+\s*/,'').replace(/^§([\d.]+)，/,'第 $1 节 · ')
 };
}

export function placeQuestionCaption(q,place,hovered){
 const w=q.title.length*12+14,dx=(q.x<q.parent.x?-1:1)*(w/2+8),dy=q.y<q.parent.y?-15:15;
 for(const [x,y] of [[0,dy],[dx,0],[0,-dy],[-dx,0],[dx,dy],[-dx,dy]]){
  if(place(q,'grain',x,y,w,20))return;
 }
 if(hovered)place(q,'grain',0,dy,w,20,true);
}

const relationTypes=[
 {key:'before',label:'先修',title:'先修知识'},
 {key:'after',label:'后续',title:'后续应用'},
 {key:'confused',label:'易混',title:'易混知识'},
 {key:'related',label:'相关',title:'相关方法'}
];

function relationIndex(point,link){
 return link.kind==='prerequisite'?(link.a===point?1:0):link.kind==='confusable_with'?2:3;
}

export function relationHint(point,peer,routes){
 const link=routes.find(({a,b})=>(a===point&&b===peer)||(b===point&&a===peer));
 return link?relationTypes[relationIndex(point,link)].label+' '+peer.title:peer.title;
}

export function relationGroups(point,links){
 const groups=relationTypes.map(type=>({...type,items:[]}));
 for(const link of links){
  groups[relationIndex(point,link)].items.push(link);
 }
 return groups.filter(g=>g.items.length);
}

export function appendRelationSummary(lesson,groups,point,{tag,button,jump}){
 if(!groups.length)return;
 const summary=tag('div','','lesson-links');
 summary.setAttribute('role','group');
 summary.setAttribute('aria-label','知识点关系');
 for(const {key,label,items} of groups){
  const row=tag('div','',key),links=tag('div');
  row.append(tag('b',label),links);
  for(const l of items){
   const peer=l.a===point?l.b:l.a;
   const link=button(peer.title,()=>jump(peer.id));
   if(l.edge.rationale)link.title=l.edge.rationale;
   links.append(link);
  }
  summary.append(row);
 }
 lesson.append(summary);
}

// Navigation starts at the selection, independent of prerequisite direction.
export function relationPoint({a,b,mid},start,t){
 if(start===b)t=1-t;
 const u=1-t;
 return {x:u*u*a.x+2*u*t*mid.x+t*t*b.x,y:u*u*a.y+2*u*t*mid.y+t*t*b.y};
}

// Curves use the same screen coordinates and quadratic control point as the
// canvas stroke. Its control point is offset perpendicular to the chord, so
// projecting onto the chord recovers the Bézier parameter along the line.
export function relationTarget(curves,active,pt,radius=7){
 let best=radius*radius,target=null;
 for(const route of curves){
  const {a,b}=route;
  if(a!==active&&b!==active)continue;
  const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
  if(!len2)continue;
  const t=((pt.x-a.x)*dx+(pt.y-a.y)*dy)/len2;
  if(t<0||t>1)continue;
  const {x,y}=relationPoint(route,a,t);
  const distance=(pt.x-x)**2+(pt.y-y)**2;
  if(distance<best){best=distance;target=a===active?b:a}
 }
 return target;
}
