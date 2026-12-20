// Static markup only. Curriculum titles, projections and search results use textContent.
export const starTemplate=`<div class="atlas"><div class="shell">
<svg class="defs" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>
 <symbol id="i-orbit" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11.5" ry="5.5" transform="rotate(-36 12 12)"/><path d="M4 9a8.5 8.5 0 0 1 10-5m6 11a8.5 8.5 0 0 1-10 5"/></symbol>
 <symbol id="i-link" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M5 16v-5h14v5M12 7v4"/></symbol>
 <symbol id="i-list" viewBox="0 0 24 24"><path d="M9 5h12M9 12h12M9 19h12M3 5h.8M3 12h.8M3 19h.8"/></symbol>
 <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></symbol>
 <symbol id="i-book" viewBox="0 0 24 24"><path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/></symbol>
 <symbol id="i-path" viewBox="0 0 24 24"><circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 7.5v9M6 16c0-7.5 12-1 12-8.5"/></symbol>
 <symbol id="i-full" viewBox="0 0 24 24"><path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/></symbol>
 <symbol id="i-exit" viewBox="0 0 24 24"><path d="M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6"/></symbol>
 <symbol id="i-audit" viewBox="0 0 24 24"><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10l-7-7Zm0 0v7h7M8 13h8m-8 4h5"/></symbol>
 <symbol id="i-profile" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1Z"/></symbol>
 <symbol id="i-settings" viewBox="0 0 24 24"><path d="M10.3 2h3.4l.7 2.2 1.5.6 2.1-1 2.2 2.2-1 2.1.6 1.5 2.2.7v3.4l-2.2.7-.6 1.5 1 2.1-2.2 2.2-2.1-1-1.5.6-.7 2.2h-3.4l-.7-2.2-1.5-.6-2.1 1L3.8 18l1-2.1-.6-1.5-2.2-.7v-3.4l2.2-.7.6-1.5-1-2.1L6 3.8l2.1 1 1.5-.6Z"/><circle cx="12" cy="12" r="3.5"/></symbol>
 <symbol id="i-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M9 9a3 3 0 1 1 4.8 2.4c-1 .7-1.8 1-1.8 2.4m0 3h.01"/></symbol>
 <symbol id="i-layer" viewBox="0 0 24 24"><path d="M2 7.5 12 2l10 5.5L12 13zM2 12l10 5.5L22 12M2 16.5 12 22l10-5.5"/></symbol>
 <symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></symbol>
 <symbol id="i-pause" viewBox="0 0 24 24"><path stroke-width="3.6" d="M8 5v14m8-14v14"/></symbol>
 <symbol id="i-fit" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/></symbol>
 <symbol id="i-plus" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16"/></symbol>
 <symbol id="i-minus" viewBox="0 0 24 24"><path d="M4 12h16"/></symbol>
 <symbol id="i-close" viewBox="0 0 24 24"><path d="M5 5l14 14M5 19 19 5"/></symbol>
 <symbol id="i-return" viewBox="0 0 24 24"><path d="M21 12H3l7 7M3 12l7-7"/></symbol>
 <symbol id="i-next" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>
 <symbol id="i-drag" viewBox="0 0 24 24"><path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14 0 3-3-3-3"/></symbol>
 <symbol id="i-mouse" viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/></symbol>
 <symbol id="i-pointer" viewBox="0 0 24 24"><path d="m5 4 5 16 3-7 7-3zM13 13l7 7"/></symbol>
</defs></svg>
<header>
 <button id="brand" aria-label="KnowFlow · 返回星图全景">
  <svg viewBox="0 0 42 42" aria-hidden="true">
   <defs><linearGradient id="shine" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#57ecfa"/><stop offset="1" stop-color="#9a9cff"/></linearGradient></defs>
   <path fill="url(#shine)" d="M21 6c1.8 11 4 13 15 15-11 2-13 4-15 15-2-11-4-13-15-15C17 19 19 17 21 6"/>
   <ellipse cx="21" cy="21" rx="22" ry="9" transform="rotate(-40 21 21)" stroke="url(#shine)" fill="none" stroke-width="1.8"/>
   <circle cx="33" cy="6" r="2.7" fill="#e5f6ff"/>
  </svg>KnowFlow
 </button>
 <span class="divider"></span><h1>数学知识星图</h1>
 <div id="finder">
  <label><i data-icon="search"></i><input id="query" type="search" autocomplete="off" placeholder="搜索知识点、题目或指标" aria-label="搜索知识点、题目或指标" aria-controls="matches"><kbd>/</kbd></label>
  <div id="matches" class="glass" hidden></div>
 </div>
 <nav>
  <button id="pre" title="指标关系" aria-label="指标关系"><i data-icon="path"></i><span>指标关系</span></button>
  <button id="all" title="题库" aria-label="题库"><i data-icon="book"></i><span>题库</span></button>
  <button id="studyReport" hidden title="学习报告 · 诊断、补充对比与建议" aria-label="学习报告" aria-haspopup="dialog"><i data-icon="audit"></i><span>学习报告</span></button>
  <button class="icon" id="profile" hidden title="个人画像" aria-label="个人画像"><i data-icon="profile"></i></button>
  <span class="divider"></span>
  <button class="icon" id="audit" hidden title="作答核查" aria-label="作答核查"><i data-icon="audit"></i></button>
  <button class="icon" id="help" title="使用帮助" aria-label="使用帮助"><i data-icon="help"></i></button>
  <button class="icon" id="settings" hidden title="设置" aria-label="设置" aria-haspopup="dialog"><i data-icon="settings"></i></button>
  <button class="icon" id="fullscreen" title="全屏" aria-label="全屏"><i data-icon="full"></i></button>
 </nav>
</header>
<main class="explorer">
 <section id="map" aria-label="七年级数学知识图谱">
  <canvas id="space" aria-hidden="true"></canvas>
  <div id="scene" tabindex="0" role="group">
   <canvas id="sky" aria-hidden="true"></canvas>
   <div id="labels"></div>
  </div>
  <div class="toolbar">
   <div class="modes glass" role="group" aria-label="视图">
    <button data-mode="sky" aria-pressed="true"><i data-icon="orbit"></i>星图</button>
    <button data-mode="logic" aria-pressed="false"><i data-icon="link"></i>逻辑图</button>
    <button data-mode="list" aria-pressed="false"><i data-icon="list"></i>列表</button>
   </div>
   <div id="utilities">
    <button class="glass" id="spin" aria-pressed="false" title="自动旋转"><i data-icon="play"></i><span>自动旋转</span></button>
    <button class="glass" id="layers" aria-label="图层设置" aria-expanded="false" title="图层设置"><i data-icon="layer"></i><span>图层</span></button>
    <div id="options" class="glass" hidden>
     <label>知识点名称<input type="checkbox" id="names" checked></label>
     <label>关联题目<input type="checkbox" id="satellites" checked></label>
     <label>跨主题连线<input type="checkbox" id="cross" checked></label>
     <label>星尘动效<input type="checkbox" id="motion" checked></label>
     <div class="exposure">
      <label>星点亮度<input type="range" id="intensity" min="35" max="100" value="84"></label>
      <label>星点大小<input type="range" id="radius" min="68" max="145" value="100"></label>
      <button id="defaultLight">恢复默认</button>
     </div>
    </div>
   </div>
   <div id="legend" hidden><span>→ 前置</span><span>┄ 易混</span><span>┄ 相关</span></div>
  </div>
  <button id="up" class="glass" hidden></button>
  <div id="catalog" hidden></div>
  <div class="personal-legend glass" id="personal" hidden></div>
  <footer class="hud">
   <div id="counts"></div>
   <div id="tips"></div>
   <div id="zoom" class="glass">
    <button class="icon" id="minus" aria-label="缩小" title="缩小"><i data-icon="minus"></i></button>
    <button id="percent" title="恢复默认缩放">100%</button>
    <button class="icon" id="plus" aria-label="放大" title="放大"><i data-icon="plus"></i></button>
    <span class="divider"></span>
    <button class="icon" id="fit" title="返回全图 (0)" aria-label="返回全图"><i data-icon="fit"></i></button>
   </div>
  </footer>
 </section>
 <aside id="detail" hidden aria-label="知识点学习卡">
  <div class="pad">
   <div class="line">
    <button id="previous"></button>
    <button id="dismiss" class="icon" aria-label="关闭学习卡"><i data-icon="close"></i></button>
   </div>
   <h2 id="name"></h2>
   <div id="tabs"></div>
  </div>
  <div id="lesson"></div>
 </aside>
</main>
<dialog id="dialog" aria-labelledby="heading">
 <div class="top"><h2 id="heading"></h2><button id="back">← 返回</button><button id="close" class="icon" aria-label="关闭"><i data-icon="close"></i></button></div>
 <div id="body"></div>
</dialog>
</div></div>`;
