'use strict';
const el = id => document.getElementById(id);
const fragment = new URLSearchParams(location.hash.slice(1));
const preview = fragment.has('preview');
const label = {included:'纳入统计', quarantined:'隔离复核', superseded:'已被修订',
  invalid_points:'评分点缺失或越界', pending:'待评分', not_attempted:'未作答', theme_mismatch:'主题不一致',
  outside_node:'超出测验范围', max_mismatch:'满分不一致', out_of_range:'得分越界',
  point_total:'分项合计不符', point_set:'评分点不匹配', point_range:'分项得分越界',
  status_conflict:'状态冲突', missing_answer:'缺少答案', missing_process:'缺少过程',
  date_review:'日期待核对', answer_review:'答案与评分待核对', repeat_item:'跨节点重做'};
function add(parent, tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}
// Only use the server-approved course and role-scoped questions.
function enableMap(questions, progress) {
  const open = el('open-map'), panel = el('map-view');
  const audit = document.querySelector('main');
  const host = el('star-host');
  let dispose;
  window.addEventListener('kf-locate', e => {
    if (!progress || !/^C-\d{3}$/.test(e.detail)) return;
    host.dataset.focus = e.detail;
    if (panel.hidden) open.click();
    else host.dispatchEvent(new CustomEvent('locate', {detail:e.detail}));
  });
  if (progress) open.textContent = '我的知识星图';
  open.hidden = false;
  open.onclick = async () => {
    open.disabled = true;
    try {
      const [{mountMap}, {finalsCourse}, student] = await Promise.all([
        import('./knowledge-map.js'), import('./star-curriculum.mjs'),
        progress ? import('./star-student.mjs') : null
      ]);
      const course = finalsCourse(questions);
      if (student) course.studentStars = student.studentStars(progress, location.hash === '#growth');
      panel.hidden = false;
      dispose = mountMap(el('star-host'), course);
      audit.hidden = true;
      document.title = 'KnowFlow · 数学知识星图';
    } catch {
      panel.hidden = true;
      el('info').textContent = '星图暂时无法打开，请刷新后重试。';
    } finally {
      document.body.classList.remove('loading-map');
      open.disabled = false;
    }
  };
  host.addEventListener('audit', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    document.title = 'KnowFlow · 作答核查';
    delete host.dataset.focus;
    dispose?.();
    dispose = null;
    panel.hidden = true;
    audit.hidden = false;
    window.dispatchEvent(new CustomEvent('kf-topic',{detail:null}));
    if (location.hash === '#growth') history.replaceState(null, '', location.pathname + location.search);
    open.focus();
  });
}
let companionSettings;
const preferences = el('preferences');
async function openSettings() {
  const content = el('companion-settings');
  el('logout-error').textContent = '';
  preferences.showModal();
  if (!companionSettings) return;
  const slot = document.createElement('div');
  slot.textContent = '正在读取星伴偏好…';
  content.replaceChildren(slot);
  try {
    const showSettings = await companionSettings;
    if (slot.isConnected && showSettings) await showSettings(slot);
    else slot.textContent = '星伴暂不可用，请刷新后重试。';
  } catch {
    slot.textContent = '未能读取星伴偏好，请刷新后重试。';
  }
}
el('star-host').addEventListener('settings', openSettings);
el('audit-settings').onclick = openSettings;
el('close-settings').onclick = () => preferences.close();
preferences.onclose = () => el('companion-settings').replaceChildren();
preferences.onclick = event => {
  if (event.target !== preferences) return;
  const r = preferences.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right ||
      event.clientY < r.top || event.clientY > r.bottom) preferences.close();
};
function show(data) {
  const evaluation = data.dataset_id === 'finals-eval';
  const batchName = evaluation ? '独立评测批' : data.dataset_id === 'finals-demo' ? '合成演示批' : '公开批';
  if (preview) {
    el('star-host').dataset.preview = '';
    el('audit-settings').remove();
    el('preview-bar').querySelector('span').textContent =
      '教师预览 · ' + batchName + ' · ' + data.star_progress.student_id;
  }
  if (evaluation) {
    label.not_attempted='缺考';
    el('stage').replaceChildren(new Option('全部节点',''),
      ...['H1','N01','H2','N02'].map(n => new Option(n + (n.startsWith('H') ? ' 日常练习' : ' 正式测验'),n)));
    el('decision').querySelector('[value="superseded"]')?.remove();
  }
  if (data.role==='teacher' && location.search==='?audit=1') {
    el('open-map').hidden=false;
    el('open-map').textContent='返回班级学情星图';
    el('open-map').onclick=()=>location.assign('/teacher');
  } else if (!evaluation || data.star_progress) {
    enableMap(data.questions, data.role === 'student' ? data.star_progress : null);
    if (data.star_progress) {
      const companion = preview ? null : import('./companion.mjs');
      const learning = Promise.all([import('./report-core.mjs'),import('./student-report.mjs')])
        .then(([{makeReport},{mountReport}])=>{
          const report=makeReport(data.student_report,data.attempts);
          mountReport(report,data.questions,data.star_progress,
            companion && (async ()=>(await companion).readHistory(data.star_progress.student_id,data.dataset_id)));
          return report;
        });
      if (preview) {
        learning.catch(()=>{ el('preview-bar').querySelector('span').textContent='报告加载失败，请刷新后重试。'; });
      } else companionSettings = Promise.all([companion,learning]).then(([{mount},report])=>mount(data.star_progress, data.attempts.map(({node_id,decision,score,max_score}) => ({node_id,decision,score,max_score})),report))
        .catch(()=>{ add(document.querySelector('main'),'p','学伴加载失败，请刷新后再试。'); });
    }
    document.body.classList.add('loading-map');
    el('open-map').click();
  }
  document.body.classList.add('ready');
  const teacher = data.role === 'teacher';
  el('info').textContent = [batchName, 'v' + data.schema_version,
    teacher ? '教师视图' : '我的作答', '只读 · 展开查看原始作答，分数保留原值'].join('　');
  if (teacher) {
    const {formal:f, practice, supplement} = data.quality;
    const s = practice || supplement;
    el('stats').hidden = false;
    add(el('stats'),'div', '正式测验　' + f.participants + ' 人 · ' + f.rows + ' 条原始记录 · ' + f.events +
      ' 个事件 · ' + f.included + ' 条纳入 · ' + f.quarantined + ' 条隔离 · ' + f.pending + ' 条待评分 · ' + f.not_attempted + (evaluation?' 条缺考记录':' 条未作答'));
    if (practice) add(el('stats'),'div', '日常练习　' + s.participants + ' 人 · ' + s.rows + ' 条记录 · ' + s.included + ' 条纳入 · ' + s.pending + ' 条待评分 · 不计入正式成绩');
    else add(el('stats'),'div', '补充练习　' + s.participants + ' 人 · ' + s.included + ' 条纳入 · ' + s.repeats + ' 次重做 · 与正式测验分开统计');
  } else {
    for (const opt of [...el('decision').options]) if (['review','superseded'].includes(opt.value)) opt.remove();
  }
  let page = 0;
  const size = 12;
  function draw() {
    const stage = el('stage').value, filter = el('decision').value, query = el('search').value.trim().toUpperCase();
    const rows = data.attempts.filter(r => (!stage || r.node_id === stage)
      && (!filter || (filter === 'review' ? r.flags?.length : r.decision === filter))
      && [r.student_id, r.material_id, r.record_id].some(id => id.toUpperCase().includes(query)));
    el('list').replaceChildren();
    if (!rows.length) add(el('list'),'p','没有符合条件的记录');
    for (const r of rows.slice(page*size, (page+1)*size)) {
      const details = add(el('list'),'details','');
      const summary = add(details,'summary','');
      summary.className = 'row';
      const state = label[r.decision] || label[r.status];
      for (const text of ['›  ' + r.student_id,r.node_id,r.material_id,r.record_id,
        r.score === null ? '—' : r.score + ' / ' + r.max_score,state]) add(summary,'span',text);
      add(details,'pre',[data.questions[r.material_id], '作答　' + (r.answer_raw || '未提供'),
        r.process_raw, r.point_scores.map(p => p.point_id + ' = ' + p.score).join('　')].filter(Boolean).join('\n'));
      if (teacher) {
        if (evaluation) add(details,'div', (r.node_id.startsWith('H') ? '日常练习' : '正式测验') + ' · 作答记录表第 ' + r.source_row + ' 行');
        else add(details,'div', (r.node_id === 'N03' ? '补充作答' : '正式作答') + ' · 逻辑行 ' + r.source_row + ' · 修订 ' +
          r.revision + (r.superseded_by ? ' → ' + r.superseded_by : ''));
        if (r.flags.length) add(details,'div',r.flags.map(key => label[key] || key).join(' · ')).className = 'warning';
      }
    }
    el('count').textContent = rows.length + ' 条　' + (page+1) + ' / ' + Math.max(1,Math.ceil(rows.length/size));
    el('prev').disabled = page === 0;
    el('next').disabled = (page+1)*size >= rows.length;
  }
  for (const id of ['stage','decision','search']) el(id).oninput = () => { page=0; draw(); };
  el('prev').onclick = () => { page--; draw(); };
  el('next').onclick = () => { page++; draw(); };
  draw();
}
el('logout').onclick = async () => {
  el('logout').disabled = true;
  try {
    const result = await fetch('/api/logout',{method:'POST',headers:{'X-KnowFlow-Logout':'1','Content-Type':'application/json'},body:'{}'});
    if (!result.ok && result.status !== 401) throw Error();
    location.replace('/login');
  } catch {
    el('logout').disabled = false;
    el('logout-error').textContent = '退出失败，请检查连接后重试。';
  }
};
async function loadPage() {
  if (!preview) return fetch('/api/finals');
  el('preview-bar').hidden = false;
  el('preview-bar').querySelector('span').textContent = '教师预览';
  el('end-preview').onclick = () => {
    window.close();
    if (!window.closed) location.replace('/teacher');
  };
  const batch = fragment.get('batch');
  if (!['finals-public','finals-eval','finals-demo'].includes(batch)) throw Error();
  return fetch('/api/finals/teacher/preview', {
    method:'POST',
    headers:{'Content-Type':'application/json','X-KnowFlow-Teacher':'1','X-KnowFlow-Dataset':batch},
    body:JSON.stringify({student:fragment.get('preview')})
  });
}
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
loadPage().then(r => {
  if (r.status === 401) location.replace('/login');
  if (!r.ok) throw Error();
  return r.json();
}).then(show).catch(() => {
  document.body.classList.add('ready');
  el('info').textContent = preview ? '无法预览，请返回教师页核对登录批次与班级权限。' : '读取失败，请检查本机服务并重新登录。';
});
