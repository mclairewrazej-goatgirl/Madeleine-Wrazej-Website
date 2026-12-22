const header = document.querySelector('.site-header');
const navToggle = document.querySelector('.nav-toggle');
const navLinksList = document.querySelector('.nav-links');
const sections = document.querySelectorAll('section[id]');
const navLinkItems = document.querySelectorAll('.nav-links a');

// Scrolled state for header
window.addEventListener('scroll', () => {
  header.classList.toggle('scrolled', window.scrollY > 20);
  updateActiveNavLink();
}, { passive: true });

// Mobile menu toggle
navToggle.addEventListener('click', () => {
  const isOpen = navLinksList.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', isOpen);
});

// Close mobile menu when a link is clicked
navLinksList.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    navLinksList.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  });
});

// Highlight active nav link based on scroll position
function updateActiveNavLink() {
  let currentSection = '';
  sections.forEach(section => {
    if (window.scrollY >= section.offsetTop - 90) {
      currentSection = section.getAttribute('id');
    }
  });
  navLinkItems.forEach(link => {
    link.classList.toggle('active', link.getAttribute('href') === `#${currentSection}`);
  });
}

// Scroll-triggered fade-in animations
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));

// Run active link check on load
updateActiveNavLink();

// Lightbox
const lightbox = document.getElementById('lightbox');
const lightboxImg = lightbox.querySelector('.lightbox-img');

document.querySelectorAll('.photo-card img').forEach(img => {
  img.addEventListener('click', () => {
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  });
});

lightbox.addEventListener('click', e => {
  if (e.target === lightbox || e.target.classList.contains('lightbox-close')) {
    lightbox.classList.remove('open');
    document.body.style.overflow = '';
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const tlv = document.getElementById('tl-viewer');
    if (tlv && !tlv.hidden && typeof tlGuard === 'function') {
      tlGuard(tlCloseViewer);
      return;
    }
    lightbox.classList.remove('open');
    closeAllDemos();
  }
});

// Demo modals
function openDemo(id) {
  const modal = document.getElementById('modal-' + id);
  if (!modal) return;
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
  if (id === 'phenology') initPhenoDemo();
  if (id === 'commuter') initCommuterDemo();
  if (id === 'timelapse') initTimelapseDemo();
  if (id === 'pika') {
    initPikaDemo();
    setTimeout(() => pikaMap && pikaMap.invalidateSize(), 0);
  }
}

function closeAllDemos() {
  document.querySelectorAll('.demo-modal').forEach(m => m.classList.remove('open'));
  document.body.style.overflow = '';
}

document.querySelectorAll('.demo-modal').forEach(modal => {
  modal.addEventListener('click', e => {
    if (e.target === modal) closeAllDemos();
  });
});

document.querySelectorAll('.demo-modal-close').forEach(btn => {
  btn.addEventListener('click', closeAllDemos);
});

// ============================================================
// COMMUTER DEMO
// ============================================================

const COMMUTER_MONTHS = ['January','February','March','April','May','June',
  'July','August','September','October','November','December'];
const COMMUTER_DAY_LABELS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

// Pre-set some commute days for demo realism (day-of-month → state)
// state: 'commuted' | 'absent' | '' (unlogged)
function buildCommuteDemoState(year, month) {
  const state = {};
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const todayD = today.getDate();

  // Pre-fill realistic commute pattern for past days
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month, d).getDay();
    const isPast = isCurrentMonth ? d < todayD : new Date(year, month, d) < today;
    if (!isPast) { state[d] = ''; continue; }
    if (dow === 0 || dow === 6) { state[d] = ''; continue; } // weekends untracked
    // roughly 3 commute days, 2 remote per week
    state[d] = (d % 5 < 3) ? 'commuted' : 'absent';
  }
  return state;
}

let commuterState = {};
let commuterYear, commuterMonth, commuterSelected;

function renderCommuterCalendar() {
  const grid = document.getElementById('commuter-cal-grid');
  if (!grid) return;
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === commuterYear && today.getMonth() === commuterMonth;
  const todayD = isCurrentMonth ? today.getDate() : -1;
  const firstDow = new Date(commuterYear, commuterMonth, 1).getDay();
  const daysInMonth = new Date(commuterYear, commuterMonth + 1, 0).getDate();

  let html = COMMUTER_DAY_LABELS.map(l => `<div class="cc-dow">${l}</div>`).join('');
  // Empty cells before first day
  for (let i = 0; i < firstDow; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const status = commuterState[d] || '';
    const isToday = d === todayD;
    const isSel = d === commuterSelected;
    const isFuture = isCurrentMonth && d > todayD;
    const dow = new Date(commuterYear, commuterMonth, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    let cls = 'cc-day';
    if (status === 'commuted') cls += ' cc-commuted';
    else if (status === 'absent') cls += ' cc-absent';
    if (isToday) cls += ' cc-today';
    if (isSel) cls += ' cc-selected';
    if (isFuture || isWeekend) cls += ' cc-future';
    const clickable = !isFuture && !isWeekend;
    html += `<div class="${cls}" ${clickable ? `data-day="${d}"` : ''}>${d}</div>`;
  }
  grid.innerHTML = html;
  grid.querySelectorAll('.cc-day[data-day]').forEach(el => {
    el.addEventListener('click', () => {
      commuterSelected = parseInt(el.dataset.day);
      renderCommuterCalendar();
      renderCommuterLogCard();
    });
  });
}

function renderCommuterLogCard() {
  const card = document.getElementById('commuter-log-card');
  if (!card || !commuterSelected) return;
  const d = commuterSelected;
  const status = commuterState[d];
  const today = new Date();
  const isToday = today.getFullYear() === commuterYear && today.getMonth() === commuterMonth && d === today.getDate();
  const dateLabel = isToday ? 'Today' : 'Selected date';
  const dow = COMMUTER_DAY_LABELS[new Date(commuterYear, commuterMonth, d).getDay()];
  const full = `${dow}, ${COMMUTER_MONTHS[commuterMonth]} ${d}`;

  let inner = `<div class="cc-date-head"><span class="cc-date-badge">${dateLabel}</span><span class="cc-date-full">${full}</span></div>`;
  if (status === 'commuted') {
    inner += `<div class="cc-status cc-status-yes">✓ Commuted to worksite</div>
      <button class="cc-undo-btn" data-day="${d}">Undo log</button>`;
  } else if (status === 'absent') {
    inner += `<div class="cc-status cc-status-no">✗ Not at worksite</div>
      <button class="cc-undo-btn" data-day="${d}">Undo log</button>`;
  } else {
    inner += `<div class="cc-prompt">Did you commute today?</div>
      <div class="cc-action-btns">
        <button class="cc-yes-btn" data-day="${d}">Yes</button>
        <button class="cc-no-btn" data-day="${d}">No</button>
      </div>`;
  }
  card.innerHTML = inner;

  card.querySelector('.cc-undo-btn')?.addEventListener('click', e => {
    const day = parseInt(e.target.dataset.day);
    commuterState[day] = '';
    renderCommuterCalendar(); renderCommuterLogCard();
  });
  card.querySelector('.cc-yes-btn')?.addEventListener('click', e => {
    commuterState[parseInt(e.target.dataset.day)] = 'commuted';
    renderCommuterCalendar(); renderCommuterLogCard(); updateCommuterExport();
  });
  card.querySelector('.cc-no-btn')?.addEventListener('click', e => {
    commuterState[parseInt(e.target.dataset.day)] = 'absent';
    renderCommuterCalendar(); renderCommuterLogCard(); updateCommuterExport();
  });
}

function updateCommuterExport() {
  const el = document.getElementById('commuter-export-count');
  if (!el) return;
  const count = Object.values(commuterState).filter(s => s === 'commuted').length;
  el.textContent = count;
}

function renderCommuterMonthNav() {
  const el = document.getElementById('commuter-month-label');
  if (el) el.textContent = `${COMMUTER_MONTHS[commuterMonth]} ${commuterYear}`;
  const prevBtn = document.getElementById('commuter-prev-month');
  const nextBtn = document.getElementById('commuter-next-month');
  const now = new Date();
  if (prevBtn) prevBtn.disabled = commuterYear <= 2025 && commuterMonth <= 0;
  if (nextBtn) nextBtn.disabled = commuterYear === now.getFullYear() && commuterMonth === now.getMonth();
}

let commuterDemoInited = false;
function initCommuterDemo() {
  if (commuterDemoInited) return;
  commuterDemoInited = true;

  const now = new Date();
  commuterYear = now.getFullYear();
  commuterMonth = now.getMonth();
  commuterSelected = now.getDate();
  commuterState = buildCommuteDemoState(commuterYear, commuterMonth);

  // Quarter banner
  const qEl = document.getElementById('commuter-quarter');
  if (qEl) {
    const q = Math.floor(commuterMonth / 3) + 1;
    qEl.textContent = `Q${q} ${commuterYear}`;
  }

  renderCommuterMonthNav();
  renderCommuterCalendar();
  renderCommuterLogCard();
  updateCommuterExport();

  // Month navigation
  document.getElementById('commuter-prev-month')?.addEventListener('click', () => {
    if (commuterMonth === 0) { commuterMonth = 11; commuterYear--; }
    else commuterMonth--;
    commuterState = buildCommuteDemoState(commuterYear, commuterMonth);
    commuterSelected = null;
    const qEl = document.getElementById('commuter-quarter');
    if (qEl) qEl.textContent = `Q${Math.floor(commuterMonth/3)+1} ${commuterYear}`;
    renderCommuterMonthNav(); renderCommuterCalendar();
    document.getElementById('commuter-log-card').innerHTML = `<p class="cc-prompt">Select a day to log your commute.</p>`;
  });
  document.getElementById('commuter-next-month')?.addEventListener('click', () => {
    const now = new Date();
    if (commuterYear === now.getFullYear() && commuterMonth === now.getMonth()) return;
    if (commuterMonth === 11) { commuterMonth = 0; commuterYear++; }
    else commuterMonth++;
    commuterState = buildCommuteDemoState(commuterYear, commuterMonth);
    commuterSelected = null;
    const qEl = document.getElementById('commuter-quarter');
    if (qEl) qEl.textContent = `Q${Math.floor(commuterMonth/3)+1} ${commuterYear}`;
    renderCommuterMonthNav(); renderCommuterCalendar();
    document.getElementById('commuter-log-card').innerHTML = `<p class="cc-prompt">Select a day to log your commute.</p>`;
  });

  // Bottom nav tabs
  document.querySelectorAll('#modal-commuter .commuter-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#modal-commuter .commuter-nav-btn').forEach(b => b.classList.remove('commuter-nav-active'));
      btn.classList.add('commuter-nav-active');
      const tab = btn.dataset.tab;
      document.querySelectorAll('#modal-commuter .commuter-page').forEach(p => {
        p.classList.toggle('commuter-page-hidden', p.dataset.page !== tab);
      });
    });
  });

  // Export download button
  document.getElementById('commuter-dl-btn')?.addEventListener('click', btn => {
    const el = document.getElementById('commuter-dl-btn');
    const orig = el.textContent;
    el.textContent = 'Demo only — no download';
    setTimeout(() => { el.textContent = orig; }, 1800);
  });
}

// ============================================================
// PIKA SPATIAL QAQC DEMO
// ============================================================

// Map coordinate system (viewBox 0 0 700 300); grid cell = 40px = 10m.
// Kept purely as the local px/m frame the synthetic obs coordinates were
// authored in; it's reprojected onto real lat/lng for the Leaflet map below.
const PM = { L: 30, R: 670, T: 20, B: 270, CELL: 40 };
const PIKA_M_PER_PX = 10 / PM.CELL;
// Synthetic alpine talus site (Lake Agnes trail, Lake Louise, Alberta) used only to
// anchor the demo's OSM base map — not a real survey location.
const PIKA_MAP_CENTER = { lat: 51.4193, lng: -116.2213 };

function pikaPxToLatLng(x, y) {
  const dxM = (x - (PM.L + PM.R) / 2) * PIKA_M_PER_PX;
  const dyM = ((PM.T + PM.B) / 2 - y) * PIKA_M_PER_PX; // screen y grows south, so flip
  const dLat = dyM / 111320;
  const dLng = dxM / (111320 * Math.cos(PIKA_MAP_CENTER.lat * Math.PI / 180));
  return [PIKA_MAP_CENTER.lat + dLat, PIKA_MAP_CENTER.lng + dLng];
}

const PIKA_WAYPOINTS = [
  { id: '1', x: 80,  y: 230 },
  { id: '2', x: 170, y: 195 },
  { id: '3', x: 260, y: 220 },
  { id: '4', x: 360, y: 180 },
  { id: '5', x: 460, y: 205 },
  { id: '6', x: 560, y: 165 },
];

const PIKA_OBS = [
  { obs: 1,  pointID: '1',  species: 'Pika',   distance: 4,  direction: 45,  visual: 'Y', comments: '',            x: 95,  y: 215, flag: null },
  { obs: 2,  pointID: '1',  species: 'Marmot', distance: 12, direction: 130, visual: 'Y', comments: '',            x: 110, y: 250, flag: null },
  { obs: 3,  pointID: '2',  species: 'Pika',   distance: 6,  direction: 300, visual: 'N', comments: 'Heard only',  x: 155, y: 178, flag: null },
  { obs: 4,  pointID: '3',  species: 'Pika',   distance: 3,  direction: 80,  visual: 'Y', comments: '',            x: 272, y: 208, flag: 'dup' },
  { obs: 5,  pointID: '3',  species: 'Pika',   distance: 3,  direction: 84,  visual: 'Y', comments: '',            x: 276, y: 210, flag: 'dup' },
  { obs: 6,  pointID: '4',  species: 'Marmot', distance: 9,  direction: 200, visual: 'Y', comments: '',            x: 345, y: 198, flag: null },
  { obs: 7,  pointID: '4',  species: 'Pika',   distance: 5,  direction: 15,  visual: '',  comments: '',            x: 365, y: 155, flag: 'warn' },
  { obs: 8,  pointID: '5',  species: 'Pika',   distance: 7,  direction: 250, visual: 'Y', comments: '',            x: 440, y: 222, flag: null },
  { obs: 9,  pointID: '12', species: 'Marmot', distance: 4,  direction: 60,  visual: 'Y', comments: '',            x: 630, y: 250, flag: 'pointid', unplaced: true },
  { obs: 10, pointID: '6',  species: 'Pika',   distance: 2,  direction: 100, visual: 'Y', comments: '',            x: 540, y: 185, flag: null },
  { obs: 11, pointID: '6',  species: 'Marmot', distance: 15, direction: 10,  visual: 'Y', comments: '',            x: 565, y: 135, flag: null },
];

function pikaObsMarkerStyle(o, selected) {
  const color = o.species === 'Pika' ? '#d97706' : '#2563eb';
  return {
    radius: selected ? 9 : 6.5,
    color: selected ? '#1B4332' : 'white',
    weight: selected ? 2 : 1.3,
    fillColor: color,
    fillOpacity: 0.85,
  };
}

function pikaFlagRingStyle(o) {
  if (o.flag === 'dup') return { radius: 11.5, color: '#dc2626', weight: 1.6, dashArray: '3,2', fill: false };
  if (o.flag === 'warn') return { radius: 11.5, color: '#d97706', weight: 1.6, dashArray: '3,2', fill: false };
  return null;
}

let pikaMap = null;
let pikaObsMarkers = {};
let pikaSelectedObs = null;

function initPikaLeafletMap() {
  const el = document.getElementById('pika-map-leaflet');
  if (!el || pikaMap || typeof L === 'undefined') return;

  pikaMap = L.map(el, { scrollWheelZoom: false }).setView([PIKA_MAP_CENTER.lat, PIKA_MAP_CENTER.lng], 18);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(pikaMap);
  L.control.scale({ metric: true, imperial: false }).addTo(pikaMap);

  const wpLatLngs = PIKA_WAYPOINTS.map(w => pikaPxToLatLng(w.x, w.y));
  L.polyline(wpLatLngs, { color: '#9CA3AF', weight: 1.5, dashArray: '5,4', interactive: false }).addTo(pikaMap);

  PIKA_WAYPOINTS.forEach((w, i) => {
    const icon = L.divIcon({
      className: 'pika-wp-icon-wrap',
      html: `<div class="pika-wp-box"></div><div class="pika-wp-label">${w.id}</div>`,
      iconSize: [10, 10],
      iconAnchor: [5, 5],
    });
    L.marker(wpLatLngs[i], { icon, interactive: false }).addTo(pikaMap);
  });

  PIKA_OBS.forEach(o => {
    const latlng = pikaPxToLatLng(o.x, o.y);

    if (o.unplaced) {
      const icon = L.divIcon({
        className: 'pika-unplaced-icon-wrap',
        html: `<div class="pika-unplaced-icon">?</div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const m = L.marker(latlng, { icon })
        .bindTooltip(`#${o.obs}`, { permanent: true, direction: 'bottom', offset: [0, 6], className: 'pika-obs-tooltip', opacity: 1 })
        .addTo(pikaMap);
      m.on('click', () => selectPikaObs(o.obs));
      pikaObsMarkers[o.obs] = m;
      return;
    }

    const ringStyle = pikaFlagRingStyle(o);
    if (ringStyle) L.circleMarker(latlng, { ...ringStyle, interactive: false }).addTo(pikaMap);

    const color = o.species === 'Pika' ? '#d97706' : '#2563eb';
    const m = L.circleMarker(latlng, pikaObsMarkerStyle(o, false))
      .bindTooltip(`#${o.obs}`, {
        permanent: true,
        direction: 'top',
        offset: [0, -8],
        className: 'pika-obs-tooltip',
        opacity: 1,
      })
      .addTo(pikaMap);
    m.getTooltip().setContent(`<span style="color:${color}">#${o.obs}</span>`);
    m.on('click', () => selectPikaObs(o.obs));
    pikaObsMarkers[o.obs] = m;
  });

  pikaMap.fitBounds(L.latLngBounds(wpLatLngs), { padding: [30, 30] });
}

function updatePikaMapSelection(obsNum) {
  if (pikaSelectedObs != null && pikaObsMarkers[pikaSelectedObs]) {
    const prev = PIKA_OBS.find(x => x.obs === pikaSelectedObs);
    if (prev && !prev.unplaced) pikaObsMarkers[pikaSelectedObs].setStyle(pikaObsMarkerStyle(prev, false));
  }
  pikaSelectedObs = obsNum;
  if (obsNum != null && pikaObsMarkers[obsNum]) {
    const cur = PIKA_OBS.find(x => x.obs === obsNum);
    if (cur && !cur.unplaced) {
      pikaObsMarkers[obsNum].setStyle(pikaObsMarkerStyle(cur, true));
      pikaObsMarkers[obsNum].bringToFront();
    }
  }
}

function pikaLegendHTML() {
  return `
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="background:#d97706"></span>Pika observation</span>
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="background:#2563eb"></span>Marmot observation</span>
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="background:#4B5563;border-radius:2px"></span>Transect waypoint</span>
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="border:1.6px dashed #dc2626;background:none"></span>Possible duplicate</span>
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="border:1.6px dashed #d97706;background:none"></span>Flagged / incomplete</span>
    <span class="pika-legend-item"><span class="pika-legend-swatch" style="border:1.6px dashed #9CA3AF;background:none"></span>PointID not found</span>
  `;
}

function pikaFlagPill(o) {
  if (o.flag === 'dup') return `<span class="pika-flag-pill pika-flag-pill-dup">Possible duplicate</span>`;
  if (o.flag === 'warn') return `<span class="pika-flag-pill pika-flag-pill-warn">Incomplete</span>`;
  if (o.flag === 'pointid') return `<span class="pika-flag-pill pika-flag-pill-warn">PointID not found</span>`;
  return `<span class="pika-flag-pill pika-flag-pill-ok">OK</span>`;
}

function buildPikaObsTable(selectedObs) {
  const rows = PIKA_OBS.map(o => {
    const rowClass = o.flag === 'dup' ? 'pika-tbl-row-dup' : (o.flag ? 'pika-tbl-row-warn' : '');
    const selClass = o.obs === selectedObs ? 'pika-tbl-row-selected' : '';
    return `<tr class="${rowClass} ${selClass}" data-obs="${o.obs}" style="cursor:pointer">
      <td>#${o.obs}</td><td>LLYK-T03</td><td>${o.pointID}</td><td>${o.species}</td>
      <td>${o.distance}</td><td>${o.direction}°</td><td>${o.visual || '<em>blank</em>'}</td>
      <td>${o.comments || ''}</td><td>${pikaFlagPill(o)}</td>
    </tr>`;
  }).join('');
  return `<table class="st-tbl"><thead><tr>
    <th>ObsNum</th><th>Transect</th><th>PointID</th><th>Species</th><th>Dist (m)</th><th>Dir</th><th>Visual</th><th>Comments</th><th>Flag</th>
  </tr></thead><tbody>${rows}</tbody></table>`;
}

function buildPikaChecksTable() {
  const rows = [
    ['Survey date vs. file name', 'ok', 'Match — 2026-06-02'],
    ['Transect name vs. reference list', 'ok', 'Match — LLYK-T03'],
    ['PointID numeric format', 'ok', 'All 11 PointIDs valid'],
    ['TransectFileName vs. XY files', 'warn', 'Auto-matched — Obs #9 uses a PointID not present in the XY file'],
    ['Observation completeness', 'warn', '1 flagged — Obs #7 is missing Visual'],
    ['Duplicate detection (10×10m grid)', 'warn', '1 possible duplicate — Obs #4 and #5 within ~0.5 m'],
    ['Survey info completion', 'warn', '1 field missing — Number of Observers'],
  ];
  const body = rows.map(([label, status, detail]) => {
    const pill = status === 'ok'
      ? '<span class="pika-flag-pill pika-flag-pill-ok">✓ Pass</span>'
      : '<span class="pika-flag-pill pika-flag-pill-warn">⚠ Flagged</span>';
    return `<tr><td>${label}</td><td>${pill}</td><td>${detail}</td></tr>`;
  }).join('');
  return `<table class="st-tbl"><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>${body}</tbody></table>`;
}

function buildPikaFlagList() {
  const items = [
    ['ok', '✓ Survey date matches file name'],
    ['ok', '✓ Transect name matches reference list'],
    ['ok', '✓ TransectFileName auto-matched to XY file'],
    ['warn', '⚠ 1 PointID not found in XY file (Obs #9)'],
    ['warn', '⚠ 1 incomplete observation (Obs #7)'],
    ['warn', '⚠ Possible duplicate — Obs #4 & #5'],
    ['warn', '⚠ 1 survey info field missing'],
  ];
  return items.map(([type, text]) => `<li class="pika-flag-${type}">${text}</li>`).join('');
}

function renderPikaObsDetail(obsNum) {
  const panel = document.getElementById('pika-obs-detail');
  if (!panel) return;
  const o = PIKA_OBS.find(x => x.obs === obsNum);
  if (!o) {
    panel.innerHTML = `<p class="st-note">Click a marker on the map, or pick an ObsNum above, to review an observation.</p>`;
    return;
  }
  panel.innerHTML = `
    <div class="pika-obs-detail-title">Observation #${o.obs} ${pikaFlagPill(o)}</div>
    <div class="pika-obs-detail-grid">
      <div><span>Transect</span>LLYK-T03</div>
      <div><span>PointID</span>${o.pointID}${o.flag === 'pointid' ? ' <span style="color:#991b1b">(not in XY file)</span>' : ''}</div>
      <div><span>Species</span>${o.species}</div>
      <div><span>Distance</span>${o.distance} m</div>
      <div><span>Direction</span>${o.direction}°</div>
      <div><span>Visual</span>${o.visual || '(blank)'}</div>
      <div><span>Comments</span>${o.comments || '—'}</div>
    </div>
  `;
}

function buildPikaSurveyPanel() {
  const fields = [
    ['Transect', 'LLYK-T03', false],
    ['Transect File Name', 'LLYK-T03_2026-06-02.xlsx', false],
    ['Date', '2026-06-02', false],
    ['Survey #', '1', false],
    ['Observers', 'M. Wrazej, J. Sinclair', false],
    ['Number of Observers', 'Missing', true],
    ['Time Start', '08:40', false],
    ['Time End', '11:15', false],
    ['Pika/Marmot Survey', 'Yes', false],
  ];
  return fields.map(([label, value, flagged]) => `
    <div class="pika-field${flagged ? ' pika-field-flagged' : ''}">
      <span>${label}</span>
      <div class="pika-field-value">${value}</div>
    </div>
  `).join('');
}

function attachPikaTableHandlers() {
  document.querySelectorAll('#pika-obs-tbl tr[data-obs]').forEach(row => {
    row.addEventListener('click', () => selectPikaObs(parseInt(row.dataset.obs, 10)));
  });
}

function selectPikaObs(obsNum) {
  updatePikaMapSelection(obsNum);
  renderPikaObsDetail(obsNum);
  const tbl = document.getElementById('pika-obs-tbl');
  if (tbl) tbl.innerHTML = buildPikaObsTable(obsNum);
  const sel = document.getElementById('pika-obs-select');
  if (sel) sel.value = String(obsNum);
  attachPikaTableHandlers();
}

let pikaSurveyOpen = false;
function togglePikaSurveyPanel() {
  const panel = document.getElementById('pika-survey-panel');
  const btn = document.getElementById('pika-survey-info-btn');
  if (!panel) return;
  pikaSurveyOpen = !pikaSurveyOpen;
  panel.hidden = !pikaSurveyOpen;
  if (pikaSurveyOpen) panel.innerHTML = buildPikaSurveyPanel();
  if (btn) btn.textContent = pikaSurveyOpen ? 'View / Edit All Survey Info ▴' : 'View / Edit All Survey Info ▾';
}

let pikaDemoInited = false;
function initPikaDemo() {
  if (pikaDemoInited) return;
  pikaDemoInited = true;

  document.getElementById('pika-flag-list').innerHTML = buildPikaFlagList();
  document.getElementById('pika-legend').innerHTML = pikaLegendHTML();
  document.getElementById('pika-checks-tbl').innerHTML = buildPikaChecksTable();
  document.getElementById('pika-obs-select').innerHTML = '<option value="">— Select —</option>' +
    PIKA_OBS.map(o => `<option value="${o.obs}">#${o.obs} — ${o.species} (PointID ${o.pointID})</option>`).join('');
  document.getElementById('pika-obs-tbl').innerHTML = buildPikaObsTable(null);

  initPikaLeafletMap();
  attachPikaTableHandlers();

  document.getElementById('pika-obs-select')?.addEventListener('change', e => {
    if (e.target.value) selectPikaObs(parseInt(e.target.value, 10));
  });

  document.getElementById('pika-survey-info-btn')?.addEventListener('click', togglePikaSurveyPanel);

  // Field unit / datasheet format toggles (visual only)
  document.querySelectorAll('#pika-unit-grp .st-radio-opt, #pika-format-grp .st-radio-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('.st-radio-grp').querySelectorAll('.st-radio-opt').forEach(b => b.classList.remove('st-radio-active'));
      btn.classList.add('st-radio-active');
    });
  });

  // Main tab switching
  document.querySelectorAll('#modal-pika .st-tabs-bar .st-tab[data-target]').forEach(btn => {
    btn.addEventListener('click', () => {
      const bar = btn.closest('.st-tabs-bar');
      bar.querySelectorAll('.st-tab').forEach(b => b.classList.remove('st-tab-active'));
      btn.classList.add('st-tab-active');
      const container = bar.parentElement;
      const target = btn.dataset.target;
      container.querySelectorAll(':scope > .st-panel').forEach(p => {
        p.classList.toggle('st-panel-hidden', p.id !== target);
      });
    });
  });

  document.getElementById('pika-dl-btn')?.addEventListener('click', () => {
    const btn = document.getElementById('pika-dl-btn');
    const orig = btn.textContent;
    btn.textContent = 'Demo only — no download';
    setTimeout(() => { btn.textContent = orig; }, 1800);
  });
}
