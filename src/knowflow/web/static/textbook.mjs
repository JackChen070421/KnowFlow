// Section starts use the first concept in curriculum order, not the printed page.
const sections={
 '2.1':'加减法','2.2':'乘除法','2.3':'乘方',
 '3.1':'列代数式','3.2':'代数式的值','4.1':'整式','4.2':'整式加减',
 '5.1':'方程的解','5.2':'解方程','5.3':'方程建模',
 '10.1':'方程组的解','10.2.1':'代入消元','10.2.2':'加减消元','10.3':'方程组建模',
 '11.1.1':'不等式的解','11.1.2':'不等式的性质','11.2':'解不等式','11.3':'不等式组'
};
// Additional destinations in the local PDF slices. Keep the main locator intact.
const readings={
 'C-007':[['上册第 103 页',36],['上册第 105–106 页',38]],
 'C-019':[['数轴例题',7],['公共解集',19]],
 'C-022':[['加法法则',4],['交换律与结合律',6]],
 'C-023':[['减法法则',8]],
 'C-024':[['加减混合例题',10]],
 'C-025':[['乘法法则',16],['分配律例题',18]],
 'C-026':[['除法法则',21],['乘除混合例题',22]],
 'C-027':[['负数的幂',29]],
 'C-028':[['四则混合例题',23],['本章复习',37]]
};

function anchor(node,books,label,page,create=name=>document.createElement(name)){
 const {textbook}=node;
 if(!books.includes(textbook)||!Number.isInteger(page)||page<1)return null;
 const link=create('a');
 link.className='textbook';
 link.textContent=label+' ↗';
 link.title=textbook+' · PDF 第 '+page+' 页（在新标签页打开）';
 link.href='/api/finals/books/'+encodeURIComponent(textbook)+'#page='+page;
 link.target='_blank';
 link.rel='noopener';
 return link;
}

export function textbookLink(node,books=[],create){
 return anchor(node,books,'教材出处 · PDF 第 '+node.pdf_page+' 页',node.pdf_page,create);
}

export function readingLinks(node,books=[],create){
 return (readings[node.node_id]||[]).map(([label,page])=>anchor(node,books,label,page,create)).filter(Boolean);
}

export function chapterLinks(nodes,books=[],create){
 const links=new Map();
 for(const node of nodes){
  const section=node.source_locator?.match(/§([\d.]+)/)?.[1];
  if(!sections[section]||links.has(section))continue;
  const link=anchor(node,books,section+' '+sections[section],node.pdf_page,create);
  if(link)links.set(section,link);
 }
 return [...links.values()];
}
