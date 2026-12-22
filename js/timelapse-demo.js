// ============================================================
// TIMELAPSE CLASSIFICATION QA/QC DEMO
// ------------------------------------------------------------
// A browser-only imitation of the R Shiny app. All data is made up
// and every "camera image" is drawn in SVG; nothing here comes from
// a real camera, site or .ddb file. The checks below are simplified
// versions of a few of the app's real checks, run on the fake data,
// so fixing a tag in the viewer really clears the issue.
// ============================================================

const TL_SPECIES = [
  '', 'Mule Deer', 'White-tailed Deer', 'Elk', 'Mountain Goat', 'Bighorn Sheep',
  'Grizzly Bear', 'Black Bear', 'Wolf', 'Coyote', 'Cougar',
  'Hiker', 'Biker', 'Runner', 'Horse Rider', 'Quad/Vehicle/Motorbike',
  'CameraObscured', 'FirstImage', 'LastImage', 'Unknown'
];
const TL_PEOPLE = ['Hiker', 'Biker', 'Runner', 'Horse Rider', 'Quad/Vehicle/Motorbike'];
const TL_NO_COUNTS = ['CameraObscured', 'FirstImage', 'LastImage'];
const TL_COLOUR_SPP = ['Wolf', 'Grizzly Bear', 'Black Bear'];
const TL_SEX_OK = ['Mule Deer', 'White-tailed Deer', 'Elk', 'Mountain Goat', 'Bighorn Sheep'];
const TL_COUNT_FIELDS = [
  ['AF', 'Adult female'], ['AM', 'Adult male'], ['AU', 'Adult unknown'],
  ['SA', 'Subadult'], ['YLY', 'YLY'], ['YOY', 'YOY'], ['UNK', 'Unknown']
];
const TL_FIELD_LABELS = {
  Species: 'Species', Total: 'Total', Colour: 'Colour', Comment: 'Comment',
  Illegal: 'Illegal', Servicing: 'Camera servicing',
  AF: 'Adult female', AM: 'Adult male', AU: 'Adult unknown', SA: 'Subadult',
  YLY: 'YLY', YOY: 'YOY', UNK: 'Unknown count'
};

// What is actually in each picture (drawn), separate from the tags.
const TL_EMOJI = {
  deer: '🦌', elk: '🦌', goat: '🐐', bear: '🐻', coyote: '🐺', person: '🚶',
  staff: '🧍', bike: '🚴', quad: '🏍️', horse: '🏇'
};

// [startFile, date, time, who, count, frames, night, tags for first frame]
const TL_EPISODES = [
  [102, '2026-07-02', '10:14:05', 'staff', 1, 2, false,
    { Species: 'FirstImage', Servicing: 'Yes', Comment: 'Parks staff camera setup' }],
  [412, '2026-07-05', '06:42:11', 'deer', 3, 3, false,
    { Species: 'Mule Deer', AF: 2, YOY: 1, Total: 2 }],
  [588, '2026-07-11', '14:20:37', 'person', 2, 2, false,
    { Species: 'Hiker', AF: 1, Total: 2 }],
  [733, '2026-07-19', '21:55:02', 'bear', 1, 3, true,
    { Species: 'Grizzly Bear', AU: 1, Total: 1, Colour: '' }],
  [790, '2026-07-27', '13:03:48', 'person', 3, 3, false,
    { Species: 'Hiker', Total: 3 }],
  [901, '2026-08-03', '05:48:19', 'elk', 2, 2, false,
    { Species: 'Elk' }],
  [955, '2026-08-09', '16:30:51', 'bike', 1, 2, false,
    { Species: 'Biker', Total: 1 }],
  [1027, '2026-08-15', '23:12:44', 'coyote', 1, 2, true,
    { Species: 'Coyote', AM: 1, Total: 1 }],
  [1102, '2026-08-21', '11:40:09', 'quad', 1, 2, false,
    { Species: 'Quad/Vehicle/Motorbike', Total: 1 }],
  [1150, '2026-08-28', '07:15:26', 'goat', 3, 3, false,
    { Species: 'Mountain Goat', AF: 2, YLY: 1, Total: 3 }],
  [1188, '2026-09-03', '19:02:33', 'deer', 1, 2, false,
    { Species: 'Mule Deer', AM: 1, Total: 1 }],
  [1214, '2026-09-08', '12:31:10', 'horse', 2, 2, false,
    { Species: 'Horse Rider', Total: 2 }],
  [1246, '2026-09-14', '09:30:58', 'staff', 1, 2, false,
    { Species: 'LastImage', Servicing: 'Yes', Comment: 'Parks staff pickup' }],
];

function tlBlankTags() {
  return { Species: '', AF: '', AM: '', AU: '', SA: '', YLY: '', YOY: '', UNK: '',
           Total: '', Colour: '', Comment: '', Illegal: 'No', Servicing: 'No' };
}

function tlBuildFrames() {
  const frames = [];
  TL_EPISODES.forEach((e, ei) => {
    const [start, date, time, who, count, n, night, tags] = e;
    const [h, m, s] = time.split(':').map(Number);
    for (let i = 0; i < n; i++) {
      const sec = h * 3600 + m * 60 + s + i * 2;
      const t = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
        .map(v => String(v).padStart(2, '0')).join(':');
      const tg = tlBlankTags();
      if (i === 0) Object.assign(tg, tags);
      frames.push({
        id: frames.length,
        file: 'IMG_' + String(start + i).padStart(4, '0') + '.JPG',
        dt: `${date} ${t}`,
        ep: ei + 1,
        who, count, night, shot: i,
        tags: tg
      });
    }
  });
  return frames;
}

let tlFrames = [];
let tlConfirmed = new Set();   // check ids confirmed OK
let tlChanges = [];
let tlIssues = [];             // computed check cards
let tlViewer = null;           // { list:[ids], idx, frameId, dirty }

const tlNum = v => (v === '' || v == null || isNaN(+v)) ? 0 : +v;
const tlCountSum = t => TL_COUNT_FIELDS.reduce((a, [k]) => a + tlNum(t[k]), 0);
const tlIsPeople = sp => TL_PEOPLE.includes(sp);
const tlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Checks ----------
const TL_CHECKS = [
  { id: 'totals', type: 'fix', title: 'Totals',
    desc: "The image's Total doesn't equal the sum of its age/sex counts. Fix the Total or the counts.",
    fields: ['Total', 'AF', 'AM', 'AU', 'SA', 'YLY', 'YOY', 'UNK'],
    test: t => t.Species && !tlIsPeople(t.Species) && !TL_NO_COUNTS.includes(t.Species) &&
               tlCountSum(t) > 0 && tlNum(t.Total) !== tlCountSum(t) },
  { id: 'nocounts', type: 'fix', title: 'Species without counts',
    desc: 'The image has a Species but no counts. Add the counts.',
    fields: ['Total'],
    test: t => t.Species && !TL_NO_COUNTS.includes(t.Species) && tlNum(t.Total) === 0 && tlCountSum(t) === 0 },
  { id: 'humandemo', type: 'fix', title: 'Human demographics',
    desc: 'A people image has age/sex counts. People only get a Total. Remove the age/sex counts.',
    fields: ['AF', 'AM', 'AU', 'SA', 'YLY', 'YOY', 'UNK'],
    test: t => tlIsPeople(t.Species) && tlCountSum(t) > 0 },
  { id: 'colour', type: 'fix', title: 'Bear/wolf colour',
    desc: 'A wolf or bear image has no colour. Add the colour.',
    fields: ['Colour'],
    test: t => TL_COLOUR_SPP.includes(t.Species) && !t.Colour },
  { id: 'vehicle', type: 'fix', title: 'Vehicle without comment',
    desc: "A Quad/Vehicle/Motorbike image has no comment. Add whether it's illegal or Parks staff.",
    fields: ['Comment'],
    test: t => t.Species === 'Quad/Vehicle/Motorbike' && !t.Comment.trim() },
  { id: 'illegal', type: 'fix', title: 'Illegal without comment',
    desc: 'Illegal = Yes but no comment. Add a comment saying what happened.',
    fields: ['Comment', 'Illegal'],
    test: t => t.Illegal === 'Yes' && !t.Comment.trim() },
  { id: 'sexid', type: 'check', title: 'Sex ID on a species that usually can\u2019t be sexed',
    desc: 'Only ungulates and grouse normally get Adult Male / Adult Female. Check this one, or change it to Adult Unknown.',
    fields: ['AF', 'AM'],
    test: t => t.Species && !TL_SEX_OK.includes(t.Species) && !tlIsPeople(t.Species) &&
               (tlNum(t.AF) > 0 || tlNum(t.AM) > 0) },
];

const TL_STATIC_CHECKS = [
  { id: 'noon', type: 'check', title: 'Missing noon images',
    desc: 'Days with no noon image (taken at exactly 12:00:00). The camera may have stopped on those days.',
    dates: ['Aug 11, 2026', 'Aug 12, 2026'] },
  { id: 'noonnote', type: 'note', title: 'Noon timelapse images',
    desc: 'Camera effort is counted from the noon timelapse images: one a day, except the two days above.',
    dates: [] },
];

function tlRunChecks() {
  tlIssues = TL_CHECKS.map(c => ({
    ...c, ids: tlFrames.filter(f => c.test(f.tags)).map(f => f.id)
  })).filter(c => c.ids.length);
  TL_STATIC_CHECKS.forEach(c => tlIssues.push({ ...c, ids: [] }));
}

function tlFlagsFor(frame) {
  return tlIssues.filter(c => c.ids.includes(frame.id) && !tlConfirmed.has(c.id));
}

function tlActiveIssues() {
  return tlIssues.filter(c => !tlConfirmed.has(c.id));
}

// ---------- Drawing ----------
function tlSceneSVG(f) {
  const night = f.night;
  const sky = night ? ['#3a3a3a', '#6b6b6b'] : ['#9cc3e6', '#e4eef6'];
  const far = night ? '#555' : '#8fa3b8';
  const snow = night ? '#8a8a8a' : '#f4f7fa';
  const near = night ? '#4a4a4a' : '#6b7f62';
  const ground = night ? '#5c5c5c' : '#9aa772';
  const tree = night ? '#2e2e2e' : '#2f4a35';
  const gid = 'tlsky' + f.id + (night ? 'n' : 'd') + Math.random().toString(36).slice(2, 6);
  let s = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>`;
  s += `<rect width="640" height="400" fill="url(#${gid})"/>`;
  s += `<polygon points="0,210 90,120 150,170 240,80 330,175 420,110 520,190 640,130 640,260 0,260" fill="${far}"/>`;
  s += `<polygon points="240,80 270,110 255,108 240,122 222,104" fill="${snow}"/>`;
  s += `<polygon points="420,110 445,135 430,132 418,145 402,130" fill="${snow}"/>`;
  s += `<polygon points="0,250 120,205 260,240 380,200 520,235 640,215 640,300 0,300" fill="${near}"/>`;
  s += `<rect y="285" width="640" height="115" fill="${ground}"/>`;
  [[40, 292, 1.2], [78, 296, 0.9], [560, 290, 1.3], [600, 298, 1.0], [520, 300, 0.8]].forEach(([x, y, k]) => {
    s += `<polygon points="${x},${y - 90 * k} ${x - 22 * k},${y} ${x + 22 * k},${y}" fill="${tree}"/>`;
  });
  s += `<ellipse cx="470" cy="330" rx="38" ry="14" fill="${night ? '#6e6e6e' : '#8d8a80'}"/>`;
  // subjects
  const emoji = TL_EMOJI[f.who] || '';
  const n = f.count;
  for (let i = 0; i < n; i++) {
    const x = 170 + f.shot * 70 + i * 62;
    const y = 335 + (i % 2) * 14;
    const size = (f.who === 'quad' || f.who === 'horse') ? 64 : 58 - (i % 2) * 6;
    s += `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle"
      ${night ? 'filter="url(#tlgray)" opacity="0.85"' : ''}>${emoji}</text>`;
  }
  // info strip, like a trail camera's stamp
  s += `<rect y="378" width="640" height="22" fill="#111"/>`;
  s += `<text x="10" y="393" font-size="12" fill="#eee" font-family="monospace">DEMO-07</text>`;
  s += `<text x="120" y="393" font-size="12" fill="#eee" font-family="monospace">${night ? '6°C' : '14°C'}</text>`;
  s += `<text x="630" y="393" font-size="12" fill="#eee" font-family="monospace" text-anchor="end">${f.dt}  ${f.file.replace('.JPG', '')}</text>`;
  return s;
}

// ---------- Rendering: summary, checks ----------
function tlRenderSummary() {
  const nFix = tlActiveIssues().filter(c => c.type === 'fix').length;
  const nCheck = tlActiveIssues().filter(c => c.type === 'check').length;
  const classified = tlFrames.filter(f => f.tags.Species).length;
  const theme = nFix ? 'tl-vb-danger' : nCheck ? 'tl-vb-warning' : 'tl-vb-success';
  document.getElementById('tl-valueboxes').innerHTML = `
    <div class="tl-vb"><div class="tl-vb-label">Images</div><div class="tl-vb-num">1,248</div></div>
    <div class="tl-vb"><div class="tl-vb-label">Classified images</div><div class="tl-vb-num">${classified}</div></div>
    <div class="tl-vb"><div class="tl-vb-label">Episodes</div><div class="tl-vb-num">${TL_EPISODES.length}</div></div>
    <div class="tl-vb ${theme}"><div class="tl-vb-label">To fix / to check</div><div class="tl-vb-num">${nFix} / ${nCheck}</div></div>`;
}

function tlRenderChecks() {
  const box = document.getElementById('tl-checks');
  const active = tlActiveIssues();
  const order = { fix: 0, check: 1, note: 2 };
  active.sort((a, b) => order[a.type] - order[b.type]);
  const label = { fix: 'Fix', check: 'Check', note: 'Note' };
  let html = '';
  if (!active.some(c => c.type === 'fix')) {
    html += `<div class="tl-allgood">✓ Nothing left to fix. Every red item has been corrected.</div>`;
  }
  html += active.map(c => {
    const imgs = c.ids.map(id => `<button type="button" class="tl-imglink" data-open="${c.id}" data-id="${id}">${tlFrames[id].file}</button>`).join('');
    const dates = (c.dates || []).map(d => `<span class="tl-date">${d}</span>`).join('');
    const n = c.ids.length || (c.dates || []).length;
    return `<div class="tl-check tl-check-${c.type}">
      <div class="tl-check-head">
        <span class="tl-pill tl-pill-${c.type}">${label[c.type]}</span>
        <strong>${c.title}</strong>
        ${n ? `<span class="st-note">${n} ${c.ids.length ? 'image' : 'day'}${n === 1 ? '' : 's'}</span>` : ''}
      </div>
      <p class="st-note">${c.desc}</p>
      <div class="tl-check-row">
        <div class="tl-check-items">${imgs}${dates}</div>
        <div class="tl-check-btns">
          ${c.ids.length ? `<button type="button" class="tl-btn tl-btn-sm" data-review="${c.id}">Review images</button>` : ''}
          ${c.type === 'check' ? `<button type="button" class="tl-btn tl-btn-sm tl-btn-warning-outline" data-confirm="${c.id}">All confirmed OK</button>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
  const confirmed = tlIssues.filter(c => tlConfirmed.has(c.id));
  if (confirmed.length) {
    html += `<div class="tl-confirmed"><div class="st-label" style="margin-bottom:4px">Confirmed OK this session</div>` +
      confirmed.map(c => `<div class="tl-confirmed-row"><span>${c.title}</span>
        <button type="button" class="tl-btn tl-btn-sm" data-undo="${c.id}">Undo</button></div>`).join('') + `</div>`;
  }
  box.innerHTML = html;
}

// ---------- Review classifications ----------
let tlReviewMode = 'image';
function tlReviewRows() {
  const sp = document.getElementById('tl-review-species').value;
  const onlyFlagged = document.getElementById('tl-review-flagged').checked;
  let frames = tlFrames.filter(f => f.tags.Species);
  if (sp) frames = frames.filter(f => f.tags.Species === sp);
  if (onlyFlagged) frames = frames.filter(f => tlFlagsFor(f).length);
  return frames;
}

function tlRenderReview() {
  const sel = document.getElementById('tl-review-species');
  const cur = sel.value;
  const spp = [...new Set(tlFrames.map(f => f.tags.Species).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">All species</option>` + spp.map(s => `<option${s === cur ? ' selected' : ''}>${tlEsc(s)}</option>`).join('');
  const frames = tlReviewRows();
  let html;
  if (tlReviewMode === 'image') {
    html = `<table class="st-tbl tl-click-tbl"><thead><tr><th>Image</th><th>Date / time</th><th>Episode</th>
      <th>Species</th><th>Total</th><th>Counts</th><th>Comment</th><th>Issues</th></tr></thead><tbody>` +
      frames.map(f => {
        const t = f.tags;
        const counts = TL_COUNT_FIELDS.filter(([k]) => tlNum(t[k])).map(([k]) => `${k} ${t[k]}`).join(', ');
        const fl = tlFlagsFor(f);
        return `<tr data-row="${f.id}" class="${fl.length ? 'tl-row-flag' : ''}"><td>${f.file}</td><td>${f.dt}</td><td>${f.ep}</td>
          <td>${tlEsc(t.Species)}</td><td>${t.Total}</td><td>${counts}</td><td>${tlEsc(t.Comment)}</td>
          <td>${fl.map(c => `<span class="tl-pill tl-pill-${c.type}">${c.title}</span>`).join(' ')}</td></tr>`;
      }).join('') + `</tbody></table>`;
  } else {
    const eps = [...new Set(frames.map(f => f.ep))];
    html = `<table class="st-tbl tl-click-tbl"><thead><tr><th>Episode</th><th>Start</th><th>Species</th>
      <th>Total</th><th>Images</th><th>Issues</th></tr></thead><tbody>` +
      eps.map(ep => {
        const fs = frames.filter(f => f.ep === ep);
        const all = tlFrames.filter(f => f.ep === ep);
        const fl = new Set(fs.flatMap(f => tlFlagsFor(f).map(c => c.title)));
        return `<tr data-row="${fs[0].id}" class="${fl.size ? 'tl-row-flag' : ''}"><td>${ep}</td><td>${all[0].dt}</td>
          <td>${[...new Set(fs.map(f => tlEsc(f.tags.Species)))].join(', ')}</td>
          <td>${fs.reduce((a, f) => a + tlNum(f.tags.Total), 0)}</td><td>${all.length}</td>
          <td>${[...fl].map(t => `<span class="tl-pill tl-pill-fix">${t}</span>`).join(' ')}</td></tr>`;
      }).join('') + `</tbody></table>`;
  }
  if (!frames.length) html = `<p class="st-note" style="padding:10px">No classified images match.</p>`;
  document.getElementById('tl-review-tbl').innerHTML = html;
}

// ---------- Changes ----------
function tlRenderChanges() {
  const tab = document.getElementById('tl-changes-tab');
  tab.textContent = tlChanges.length ? `Changes (${tlChanges.length})` : 'Changes';
  document.getElementById('tl-review-changes').classList.toggle('tl-hidden', !tlChanges.length);
  const box = document.getElementById('tl-changes');
  if (!tlChanges.length) {
    box.innerHTML = `<p class="st-note">No changes saved yet. Open an image from the Checks tab, fix its tags and click <strong>Save changes</strong>.</p>`;
    return;
  }
  box.innerHTML = `<p class="st-note" style="margin-bottom:6px">Every field you saved this session. Click a row to reopen that image.</p>
    <div class="st-tbl-wrap"><table class="st-tbl tl-click-tbl"><thead><tr><th>Time</th><th>Image</th><th>Field</th><th>Old value</th><th>New value</th></tr></thead><tbody>` +
    tlChanges.map(c => `<tr data-row="${c.id}"><td>${c.time}</td><td>${tlFrames[c.id].file}</td><td>${TL_FIELD_LABELS[c.field]}</td>
      <td class="tl-old">${tlEsc(c.old) || '<em>blank</em>'}</td><td class="tl-new">${tlEsc(c.new) || '<em>blank</em>'}</td></tr>`).join('') +
    `</tbody></table></div>`;
}

function tlRefresh() {
  tlRunChecks();
  tlRenderSummary();
  tlRenderChecks();
  tlRenderReview();
  tlRenderChanges();
}

// ---------- Viewer ----------
function tlOpenViewer(list, startId) {
  tlViewer = { list, idx: Math.max(0, list.indexOf(startId)), frameId: startId, dirty: false };
  document.getElementById('tl-viewer').hidden = false;
  tlRenderViewer();
}

function tlCloseViewer() {
  document.getElementById('tl-viewer').hidden = true;
  tlViewer = null;
}

function tlFormHTML(f, flags) {
  const t = f.tags;
  const flagged = {};
  flags.forEach(c => c.fields.forEach(k => { (flagged[k] = flagged[k] || []).push(c); }));
  const cls = k => flagged[k] ? ` tl-field-${flagged[k][0].type}` : '';
  const tip = k => flagged[k] ? ` title="Flagged by: ${flagged[k].map(c => c.title).join(', ')}"` : '';
  const opt = (arr, v) => arr.map(o => `<option${o === v ? ' selected' : ''} value="${tlEsc(o)}">${o || '\u2014'}</option>`).join('');
  return `
    <label class="tl-f${cls('Species')}"${tip('Species')}><span>Species</span>
      <select name="Species">${opt(TL_SPECIES, t.Species)}</select></label>
    <div class="tl-counts">
      ${TL_COUNT_FIELDS.map(([k, l]) => `<label class="tl-f${cls(k)}"${tip(k)}><span>${l}</span>
        <input name="${k}" type="number" min="0" value="${t[k]}"></label>`).join('')}
      <label class="tl-f${cls('Total')}"${tip('Total')}><span><strong>Total</strong></span>
        <input name="Total" type="number" min="0" value="${t.Total}"></label>
    </div>
    <div class="tl-row2">
      <label class="tl-f${cls('Colour')}"${tip('Colour')}><span>Colour</span>
        <select name="Colour">${opt(['', 'Black', 'Brown', 'Blonde', 'Cinnamon', 'Grey', 'White'], t.Colour)}</select></label>
      <label class="tl-f${cls('Illegal')}"${tip('Illegal')}><span>Illegal</span>
        <select name="Illegal">${opt(['No', 'Yes'], t.Illegal)}</select></label>
      <label class="tl-f"><span>Camera servicing</span>
        <select name="Servicing">${opt(['No', 'Yes'], t.Servicing)}</select></label>
    </div>
    <label class="tl-f${cls('Comment')}"${tip('Comment')}><span>Comment</span>
      <input name="Comment" type="text" value="${tlEsc(t.Comment)}"></label>`;
}

function tlRenderViewer() {
  const v = tlViewer;
  const f = tlFrames[v.frameId];
  const epFrames = tlFrames.filter(x => x.ep === f.ep);
  const flags = tlFlagsFor(f);
  document.getElementById('tl-viewer-title').innerHTML = `<strong>${f.file}</strong> <span class="st-note">· ${f.dt} · episode ${f.ep}</span>`;
  const inList = v.list.includes(f.id);
  document.getElementById('tl-viewer-pos').textContent = inList ? `Item ${v.list.indexOf(f.id) + 1} of ${v.list.length} in this list` : 'Image in the same episode';
  document.getElementById('tl-img').innerHTML = tlSceneSVG(f);
  document.getElementById('tl-strip').innerHTML = epFrames.map(x =>
    `<button type="button" class="tl-thumb${x.id === f.id ? ' tl-thumb-active' : ''}${x.tags.Species ? ' tl-thumb-tagged' : ''}" data-frame="${x.id}" title="${x.file}">
      <svg viewBox="0 0 640 400">${tlSceneSVG(x)}</svg><span>${x.file.replace('.JPG', '')}</span></button>`).join('');
  document.getElementById('tl-viewer-flags').innerHTML = flags.map(c =>
    `<div class="tl-vflag tl-vflag-${c.type}"><strong>${c.type === 'fix' ? 'Fix' : 'Check'}: ${c.title}</strong><br>${c.desc}
      ${c.type === 'check' ? `<div><button type="button" class="tl-btn tl-btn-sm tl-btn-warning-outline" data-vconfirm="${c.id}">Confirmed OK</button></div>` : ''}</div>`
  ).join('') || (f.tags.Species
      ? `<div class="tl-vflag tl-vflag-ok">✓ No checks flag this image.</div>`
      : `<div class="tl-vflag tl-vflag-none">This image has no tags. Tags go on one image per species per episode.</div>`);
  document.getElementById('tl-form').innerHTML = tlFormHTML(f, flags);
  document.getElementById('tl-unsaved').hidden = true;
  document.getElementById('tl-saved-msg').hidden = true;
  v.dirty = false;
  const anyIssue = tlNextIssueId(f.id) != null;
  document.getElementById('tl-next-issue').disabled = !anyIssue;
  document.getElementById('tl-prev').disabled = !inList || v.list.indexOf(f.id) === 0;
  document.getElementById('tl-next').disabled = !inList || v.list.indexOf(f.id) === v.list.length - 1;
  const epIdx = epFrames.findIndex(x => x.id === f.id);
  document.getElementById('tl-ep-prev').disabled = epIdx === 0;
  document.getElementById('tl-ep-next').disabled = epIdx === epFrames.length - 1;
}

function tlFormValues() {
  const fd = new FormData(document.getElementById('tl-form'));
  const out = {};
  for (const [k, val] of fd.entries()) out[k] = String(val);
  return out;
}

function tlFormDiff() {
  const f = tlFrames[tlViewer.frameId];
  const vals = tlFormValues();
  return Object.keys(vals).filter(k => String(f.tags[k] ?? '') !== vals[k])
    .map(k => ({ field: k, old: String(f.tags[k] ?? ''), new: vals[k] }));
}

function tlSave() {
  const f = tlFrames[tlViewer.frameId];
  const diff = tlFormDiff();
  const msg = document.getElementById('tl-saved-msg');
  if (!diff.length) {
    msg.textContent = 'Nothing to save: no fields changed.';
    msg.hidden = false;
    return true;
  }
  const now = new Date();
  const time = now.toTimeString().slice(0, 5);
  diff.forEach(d => {
    f.tags[d.field] = d.new;
    tlChanges.push({ id: f.id, field: d.field, old: d.old, new: d.new, time });
  });
  tlRefresh();
  tlRenderViewer();
  msg.innerHTML = `✓ Saved ${diff.length} field${diff.length === 1 ? '' : 's'} to the .ddb <span class="st-note">(demo: kept in this page only)</span>. Checks re-ran.`;
  msg.hidden = false;
  return true;
}

let tlPendingNav = null;
function tlGuard(nav) {
  if (tlFormDiff().length) {
    tlPendingNav = nav;
    document.getElementById('tl-unsaved').hidden = false;
    return;
  }
  nav();
}

function tlGoFrame(id) {
  tlViewer.frameId = id;
  const i = tlViewer.list.indexOf(id);
  if (i >= 0) tlViewer.idx = i;
  tlRenderViewer();
}

function tlNextIssueId(fromId) {
  const ids = tlActiveIssues().flatMap(c => c.ids);
  if (!ids.length) return null;
  const others = ids.filter(id => id !== fromId);
  if (!others.length) return null;
  const after = others.find(id => id > fromId);
  return after != null ? after : others[0];
}

function tlFlash(btn, text) {
  const orig = btn.innerHTML;
  btn.innerHTML = text;
  btn.disabled = true;
  setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 1800);
}

let tlInited = false;
function initTimelapseDemo() {
  if (tlInited) return;
  tlInited = true;
  tlFrames = tlBuildFrames();

  const modal = document.getElementById('modal-timelapse');
  // A grayscale filter for the "infrared" night images, shared by every SVG.
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0');
  defs.style.position = 'absolute';
  defs.innerHTML = `<filter id="tlgray"><feColorMatrix type="saturate" values="0"/></filter>`;
  modal.appendChild(defs);

  tlRefresh();

  // Tabs
  modal.querySelectorAll('.st-tabs-bar .st-tab[data-target]').forEach(btn => {
    btn.addEventListener('click', () => tlShowTab(btn.dataset.target));
  });

  // Checks tab actions
  document.getElementById('tl-checks').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.review) {
      const c = tlIssues.find(x => x.id === b.dataset.review);
      tlOpenViewer(c.ids, c.ids[0]);
    } else if (b.dataset.open) {
      const c = tlIssues.find(x => x.id === b.dataset.open);
      tlOpenViewer(c.ids, +b.dataset.id);
    } else if (b.dataset.confirm) {
      tlConfirmed.add(b.dataset.confirm); tlRefresh();
    } else if (b.dataset.undo) {
      tlConfirmed.delete(b.dataset.undo); tlRefresh();
    }
  });

  // Review table
  document.getElementById('tl-review-species').addEventListener('change', tlRenderReview);
  document.getElementById('tl-review-flagged').addEventListener('change', tlRenderReview);
  document.querySelectorAll('#tl-review-mode .st-radio-opt').forEach(o => {
    o.addEventListener('click', () => {
      document.querySelectorAll('#tl-review-mode .st-radio-opt').forEach(x => x.classList.remove('st-radio-active'));
      o.classList.add('st-radio-active');
      tlReviewMode = o.dataset.mode;
      tlRenderReview();
    });
  });
  document.getElementById('tl-review-tbl').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-row]');
    if (!tr) return;
    const ids = [...document.querySelectorAll('#tl-review-tbl tr[data-row]')].map(r => +r.dataset.row);
    tlOpenViewer(ids, +tr.dataset.row);
  });
  document.getElementById('tl-changes').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-row]');
    if (!tr) return;
    tlOpenViewer([+tr.dataset.row], +tr.dataset.row);
  });

  // Sidebar
  document.getElementById('tl-browse').addEventListener('click', e =>
    tlFlash(e.currentTarget, 'Demo: a made-up folder is already loaded'));
  document.getElementById('tl-rerun').addEventListener('click', e => {
    tlRefresh(); tlFlash(e.currentTarget, '✓ Checks re-ran');
  });
  document.getElementById('tl-download').addEventListener('click', e =>
    tlFlash(e.currentTarget, 'Demo only: no download'));
  document.getElementById('tl-review-changes').addEventListener('click', () => tlShowTab('tl-panel-changes'));

  // Viewer
  document.getElementById('tl-save').addEventListener('click', tlSave);
  document.getElementById('tl-form').addEventListener('submit', e => { e.preventDefault(); tlSave(); });
  document.getElementById('tl-close').addEventListener('click', () => tlGuard(tlCloseViewer));
  document.getElementById('tl-prev').addEventListener('click', () =>
    tlGuard(() => tlGoFrame(tlViewer.list[tlViewer.list.indexOf(tlViewer.frameId) - 1])));
  document.getElementById('tl-next').addEventListener('click', () =>
    tlGuard(() => tlGoFrame(tlViewer.list[tlViewer.list.indexOf(tlViewer.frameId) + 1])));
  document.getElementById('tl-next-issue').addEventListener('click', () => tlGuard(() => {
    const id = tlNextIssueId(tlViewer.frameId);
    if (id == null) return;
    tlViewer.list = tlActiveIssues().find(c => c.ids.includes(id)).ids;
    tlGoFrame(id);
  }));
  const epStep = d => tlGuard(() => {
    const f = tlFrames[tlViewer.frameId];
    const ep = tlFrames.filter(x => x.ep === f.ep);
    const i = ep.findIndex(x => x.id === f.id) + d;
    if (ep[i]) tlGoFrame(ep[i].id);
  });
  document.getElementById('tl-ep-prev').addEventListener('click', () => epStep(-1));
  document.getElementById('tl-ep-next').addEventListener('click', () => epStep(1));
  document.getElementById('tl-strip').addEventListener('click', e => {
    const b = e.target.closest('[data-frame]');
    if (b) tlGuard(() => tlGoFrame(+b.dataset.frame));
  });
  document.getElementById('tl-viewer-flags').addEventListener('click', e => {
    const b = e.target.closest('[data-vconfirm]');
    if (!b) return;
    tlConfirmed.add(b.dataset.vconfirm);
    tlRefresh();
    tlRenderViewer();
  });
  document.getElementById('tl-unsaved').addEventListener('click', e => {
    const a = e.target.closest('[data-unsaved]');
    if (!a) return;
    const nav = tlPendingNav;
    tlPendingNav = null;
    document.getElementById('tl-unsaved').hidden = true;
    if (a.dataset.unsaved === 'save') {
      const file = tlFrames[tlViewer.frameId].file;
      tlSave();
      if (nav) {
        nav();
        if (tlViewer) {
          const msg = document.getElementById('tl-saved-msg');
          msg.textContent = `\u2713 Saved your changes to ${file}. Checks re-ran.`;
          msg.hidden = false;
        }
      }
    }
    else if (a.dataset.unsaved === 'discard') { nav && nav(); }
  });
  document.getElementById('tl-viewer').addEventListener('click', e => {
    if (e.target.id === 'tl-viewer') tlGuard(tlCloseViewer);
  });
  document.addEventListener('keydown', e => {
    if (!tlViewer || document.getElementById('tl-viewer').hidden) return;
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') epStep(-1);
    if (e.key === 'ArrowRight') epStep(1);
  });
}

function tlShowTab(target) {
  const modal = document.getElementById('modal-timelapse');
  modal.querySelectorAll('.st-tabs-bar .st-tab').forEach(b => b.classList.toggle('st-tab-active', b.dataset.target === target));
  ['tl-panel-checks', 'tl-panel-review', 'tl-panel-changes'].forEach(id =>
    document.getElementById(id).classList.toggle('st-panel-hidden', id !== target));
}
