// ============================================================
// PHENOLOGY DATA EXPLORER DEMO
// ------------------------------------------------------------
// Mirrors the layout of the Streamlit + R mgcv Data Explorer:
// Data / GAM results (Plot, Seasonal Parameters, Trends, Fit
// details) / Compare methods. Sites, years and every number are
// synthetic; curves are drawn from a double logistic function.
// ============================================================

const PH_SITES = ['BNF_Meadow_01', 'YHO_Alpine_03'];
const PH_YEARS = [2022, 2023, 2024, 2025, 2026];
const PH_YEAR_COL = { 2022: '#9467bd', 2023: '#8c564b', 2024: '#1f77b4', 2025: '#ff7f0e', 2026: '#2ca02c' };
const PH_SITE_DASH = { BNF_Meadow_01: '', YHO_Alpine_03: '6,4' };
const PH_PARAMS = ['SnowFree', 'SOS', 'SPS', 'Peak', 'EPS', 'EOS', 'SnowCover'];
const PH_TREND_PARAMS = ['SnowFree', 'SOS', 'Peak', 'EOS', 'SnowCover', 'LOS'];

// Seeded XOR-shift random
function phRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}

// Double logistic (Beck) curve
function phBeck(doy, p) {
  const e1 = Math.min(700, Math.max(-700, -p.sl1 * (doy - p.sosP)));
  const e2 = Math.min(700, Math.max(-700, p.sl2 * (doy - p.eosP)));
  return p.gMin + (p.gMax - p.gMin) * (1 / (1 + Math.exp(e1)) + 1 / (1 + Math.exp(e2)) - 1);
}

// Made-up site-years: a shared "weather" offset per year plus site noise.
const PH_YEAR_SHIFT = { 2022: 5, 2023: -3, 2024: 4, 2025: -8, 2026: -1 };
function phBuildSiteYears() {
  const out = [];
  PH_SITES.forEach((site, si) => {
    const base = si === 0
      ? { melt: 152, sosP: 170, eosP: 246, gMin: 0.328, gMax: 0.447, cover: 284 }
      : { melt: 163, sosP: 180, eosP: 251, gMin: 0.312, gMax: 0.428, cover: 290 };
    PH_YEARS.forEach((year, yi) => {
      const r = phRand(1000 + si * 97 + yi * 13);
      const sh = PH_YEAR_SHIFT[year] + (r() - 0.5) * 5;
      const fall = (r() - 0.5) * 8 - sh * 0.25;
      const p = {
        gMin: base.gMin + (r() - 0.5) * 0.006,
        gMax: base.gMax + (r() - 0.5) * 0.012,
        sl1: 0.085 + (r() - 0.5) * 0.01,
        sl2: 0.08 + (r() - 0.5) * 0.01,
        sosP: base.sosP + sh,
        eosP: base.eosP + fall,
      };
      const meltTrue = Math.round(base.melt + sh * 1.1 + (r() - 0.5) * 3);
      const firstImage = year === 2022 ? 186 + si * 3 : null; // camera put out late in 2022
      out.push({
        key: `${site}|${year}`, site, year, p, seed: 77 + si * 31 + yi * 7,
        meltTrue, firstImage,
        snowCover: Math.round(base.cover + fall * 0.8 + (r() - 0.5) * 4),
        k: [20, 25, 25, 30, 25, 20, 25, 30, 25, 25][si * 5 + yi],
        dev: 0.981 + r() * 0.014,
      });
    });
  });
  return out;
}

const phState = {
  sites: new Set(PH_SITES),
  years: new Set([2024, 2025, 2026]),
  hiddenYears: new Set(),
  panels: 'site',
  thresh: 0.5,
  leaveSnow: false,
  leaveOut: new Set([2022]),
  corr: 'Spearman',
  within: true,
};
let phSY = [];

// Event days from the fitted curve
function phEvents(sy) {
  const { p } = sy;
  const amp = p.gMax - p.gMin;
  const at = f => p.gMin + f * amp;
  let peak = p.sosP, best = -1;
  for (let d = p.sosP; d <= p.eosP; d += 0.5) { const g = phBeck(d, p); if (g > best) { best = g; peak = d; } }
  const rise = f => { for (let d = 100; d <= peak; d += 0.5) if (phBeck(d, p) >= at(f)) return d; return peak; };
  const fall = f => { for (let d = peak; d <= 320; d += 0.5) if (phBeck(d, p) <= at(f)) return d; return 320; };
  let snowFree = Math.round(sy.meltTrue + (phState.thresh - 0.5) * 18);
  const atFirst = sy.firstImage != null && snowFree <= sy.firstImage;
  if (atFirst) snowFree = sy.firstImage;
  const ev = {
    SnowFree: snowFree, SOS: Math.round(rise(0.25)), SPS: Math.round(rise(0.9)), Peak: Math.round(peak),
    EPS: Math.round(fall(0.9)), EOS: Math.round(fall(0.25)), SnowCover: sy.snowCover,
  };
  ev.LOS = ev.SnowCover - ev.SnowFree;
  let ivi = 0;
  for (let d = ev.SnowFree; d <= ev.SnowCover; d++) ivi += phBeck(d, p) - p.gMin;
  ev.IVI = +ivi.toFixed(2);
  ev.atFirst = atFirst;
  return ev;
}

const phDoyToDate = (doy, year) => {
  const d = new Date(Date.UTC(year, 0, 1) + (doy - 1) * 864e5);
  return d.toISOString().slice(5, 10);
};

// ---------- SVG chart helpers ----------
function phFrame(W, H, opt = {}) {
  const m = { L: 44, R: 10, T: 14, B: 30 };
  const X0 = opt.x0 ?? 120, X1 = opt.x1 ?? 305, Y0 = opt.y0 ?? 0.29, Y1 = opt.y1 ?? 0.465;
  const x = v => m.L + (v - X0) / (X1 - X0) * (W - m.L - m.R);
  const y = v => H - m.B - (v - Y0) / (Y1 - Y0) * (H - m.T - m.B);
  return { W, H, m, x, y, X0, X1, Y0, Y1 };
}

function phAxes(f, { yTicks, xTicks, yLabel, xLabel, title }) {
  let s = '';
  yTicks.forEach(([v, l]) => {
    s += `<line x1="${f.m.L}" x2="${f.W - f.m.R}" y1="${f.y(v)}" y2="${f.y(v)}" stroke="#E5E7EB"/>`;
    s += `<text x="${f.m.L - 5}" y="${f.y(v) + 3.5}" text-anchor="end" font-size="9" fill="#6B7280">${l}</text>`;
  });
  xTicks.forEach(([v, l]) => {
    s += `<text x="${f.x(v)}" y="${f.H - f.m.B + 13}" text-anchor="middle" font-size="9" fill="#6B7280">${l}</text>`;
  });
  s += `<line x1="${f.m.L}" y1="${f.m.T}" x2="${f.m.L}" y2="${f.H - f.m.B}" stroke="#9CA3AF"/>`;
  s += `<line x1="${f.m.L}" y1="${f.H - f.m.B}" x2="${f.W - f.m.R}" y2="${f.H - f.m.B}" stroke="#9CA3AF"/>`;
  if (xLabel) s += `<text x="${(f.m.L + f.W - f.m.R) / 2}" y="${f.H - 3}" text-anchor="middle" font-size="9.5" fill="#4B5563">${xLabel}</text>`;
  if (yLabel) s += `<text x="10" y="${(f.m.T + f.H - f.m.B) / 2}" text-anchor="middle" font-size="9.5" fill="#4B5563" transform="rotate(-90 10 ${(f.m.T + f.H - f.m.B) / 2})">${yLabel}</text>`;
  if (title) s += `<text x="${f.m.L + 4}" y="${f.m.T - 3}" font-size="10" font-weight="600" fill="#1A202C">${title}</text>`;
  return s;
}

function phMarker(type, x, y, c) {
  switch (type) {
    case 'SnowFree': return `<path d="M${x},${y - 6} L${x + 6},${y} L${x},${y + 6} L${x - 6},${y} Z" fill="#fff" stroke="${c}" stroke-width="1.6"/>`;
    case 'SOS': return `<polygon points="${x},${y - 7} ${x - 6},${y + 4} ${x + 6},${y + 4}" fill="${c}"/>`;
    case 'Peak': {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 3.4 : 8;
        return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
      });
      return `<polygon points="${pts.join(' ')}" fill="${c}" stroke="#fff" stroke-width="0.8"/>`;
    }
    case 'EOS': return `<polygon points="${x},${y + 7} ${x - 6},${y - 4} ${x + 6},${y - 4}" fill="${c}"/>`;
    case 'SnowCover': return `<path d="M${x - 5},${y - 5} L${x + 5},${y + 5} M${x + 5},${y - 5} L${x - 5},${y + 5}" stroke="${c}" stroke-width="2"/>`;
    default: return '';
  }
}

const PH_MONTH_TICKS = [[121, 'May'], [152, 'Jun'], [182, 'Jul'], [213, 'Aug'], [244, 'Sep'], [274, 'Oct'], [305, 'Nov']];
const PH_GCC_TICKS = [0.30, 0.33, 0.36, 0.39, 0.42, 0.45].map(v => [v, v.toFixed(2)]);

function phSeasonSVG(f, list) {
  let s = phAxes(f, { yTicks: PH_GCC_TICKS, xTicks: PH_MONTH_TICKS, yLabel: 'gcc', xLabel: 'standard_doy' });
  list.forEach(({ sy, color, dash }) => {
    const ev = phEvents(sy);
    const p = sy.p;
    const r = phRand(sy.seed);
    const start = sy.firstImage ?? (sy.meltTrue - 14);
    // aggregated points (3-day 90th percentile)
    for (let d = start; d <= ev.SnowCover; d += 3) {
      const snowy = d < sy.meltTrue + 4;
      const g = phBeck(d, p) + (r() - 0.5) * 0.009 - (snowy ? 0.012 * r() : 0);
      if (g < f.Y0 || g > f.Y1) continue;
      if (snowy && phState.leaveSnow) {
        s += `<path d="M${f.x(d) - 3},${f.y(g) - 3} L${f.x(d) + 3},${f.y(g) + 3} M${f.x(d) + 3},${f.y(g) - 3} L${f.x(d) - 3},${f.y(g) + 3}" stroke="#9CA3AF" stroke-width="1.3"/>`;
      } else {
        s += `<circle cx="${f.x(d).toFixed(1)}" cy="${f.y(g).toFixed(1)}" r="2.3" fill="${color}" opacity="0.35"/>`;
      }
    }
    const fitStart = phState.leaveSnow ? Math.max(ev.SnowFree, sy.meltTrue + 4) : ev.SnowFree;
    const pts = [];
    for (let d = fitStart; d <= ev.SnowCover; d += 1.5) pts.push(`${f.x(d).toFixed(1)},${f.y(phBeck(d, p)).toFixed(1)}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>`;
    ['SnowFree', 'SOS', 'Peak', 'EOS', 'SnowCover'].forEach(k => {
      const d = ev[k];
      const g = phBeck(Math.max(fitStart, Math.min(ev.SnowCover, d)), p);
      s += phMarker(k, f.x(d), f.y(g), color);
    });
  });
  return s;
}

function phVisibleSiteYears() {
  return phSY.filter(sy => phState.sites.has(sy.site) && phState.years.has(sy.year));
}

function phRenderPlot() {
  const box = document.getElementById('ph-panels');
  const vis = phVisibleSiteYears().filter(sy => !phState.hiddenYears.has(sy.year));
  if (!phState.sites.size || !phState.years.size) {
    box.innerHTML = `<p class="st-note">Pick at least one site and one year in the sidebar.</p>`;
  } else if (phState.panels === 'site') {
    const sites = PH_SITES.filter(s => phState.sites.has(s));
    const W = sites.length > 1 ? 360 : 700;
    box.className = 'ph-panels' + (sites.length > 1 ? ' ph-panels-2' : '');
    box.innerHTML = sites.map(site => {
      const f = phFrame(W, 240);
      const list = vis.filter(sy => sy.site === site).map(sy => ({ sy, color: PH_YEAR_COL[sy.year] }));
      return `<div class="st-chart-wrap"><div class="ph-panel-title">${site}</div><svg viewBox="0 0 ${W} 240" class="pheno-svg">${phSeasonSVG(f, list)}</svg></div>`;
    }).join('');
  } else {
    box.className = 'ph-panels';
    const f = phFrame(700, 260);
    const list = vis.map(sy => ({ sy, color: PH_YEAR_COL[sy.year], dash: PH_SITE_DASH[sy.site] }));
    box.innerHTML = `<div class="st-chart-wrap"><svg viewBox="0 0 700 260" class="pheno-svg">${phSeasonSVG(f, list)}</svg></div>`;
  }
  const years = PH_YEARS.filter(y => phState.years.has(y));
  const shapes = [['SnowFree', 'SnowFree'], ['SOS', 'SOS'], ['Peak', 'Peak'], ['EOS', 'EOS'], ['SnowCover', 'SnowCover']]
    .map(([k, l]) => `<span class="st-legend-item"><svg width="16" height="16">${phMarker(k, 8, 8, '#4B5563')}</svg>${l}</span>`).join('');
  const siteKey = phState.panels === 'one'
    ? PH_SITES.filter(s => phState.sites.has(s)).map(s => `<span class="st-legend-item"><svg width="24" height="6"><line x1="0" y1="3" x2="24" y2="3" stroke="#4B5563" stroke-width="2" ${PH_SITE_DASH[s] ? `stroke-dasharray="${PH_SITE_DASH[s]}"` : ''}/></svg>${s}</span>`).join('')
    : '';
  document.getElementById('ph-legend').innerHTML =
    years.map(y => `<button type="button" class="st-legend-item ph-legend-year${phState.hiddenYears.has(y) ? ' ph-legend-off' : ''}" data-year="${y}">
      <span class="st-legend-line" style="background:${PH_YEAR_COL[y]}"></span>${y}</button>`).join('') + siteKey + shapes;
}

function phRenderSeasonal() {
  const rows = phVisibleSiteYears().map(sy => {
    const ev = phEvents(sy);
    const inc = !phState.leaveOut.has(sy.year);
    return `<tr${ev.atFirst ? ' class="ph-row-warn"' : ''}><td>${sy.site}</td><td>${sy.year}</td>` +
      PH_PARAMS.map(k => `<td title="${phDoyToDate(ev[k], sy.year)}">${ev[k]}</td>`).join('') +
      `<td>${ev.LOS}</td><td>${ev.IVI}</td><td>${ev.atFirst ? '<strong>True</strong>' : 'False'}</td><td>${inc ? 'True' : 'False'}</td></tr>`;
  }).join('');
  document.getElementById('ph-seasonal-tbl').innerHTML = `<table class="st-tbl"><thead><tr><th>site</th><th>year</th>` +
    PH_PARAMS.map(k => `<th>${k}</th>`).join('') +
    `<th>LOS</th><th>IVI</th><th>snowfree_at_first_image</th><th>included_in_trends</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------- Trends ----------
function phTrendData() {
  return phSY.filter(sy => phState.sites.has(sy.site) && !phState.leaveOut.has(sy.year))
    .map(sy => ({ sy, ev: phEvents(sy) }));
}

function phRenderTrends() {
  const data = phTrendData();
  const sites = PH_SITES.filter(s => phState.sites.has(s));
  const siteCol = { BNF_Meadow_01: '#1f77b4', YHO_Alpine_03: '#ff7f0e' };
  const years = PH_YEARS.filter(y => !phState.leaveOut.has(y));
  document.getElementById('ph-trends').innerHTML = PH_TREND_PARAMS.map(param => {
    const vals = data.map(d => d.ev[param]);
    if (!vals.length) return '';
    const lo = Math.min(...vals) - 6, hi = Math.max(...vals) + 6;
    const f = phFrame(230, 150, { x0: years[0] - 0.4, x1: years[years.length - 1] + 0.4, y0: lo, y1: hi });
    f.m.L = 34; f.m.B = 22; f.m.T = 18;
    const step = Math.max(5, Math.round((hi - lo) / 4 / 5) * 5);
    const yt = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) yt.push([v, v]);
    let s = phAxes(f, { yTicks: yt, xTicks: years.map(y => [y, `'${String(y).slice(2)}`]), title: param === 'LOS' ? 'LOS (days)' : `${param} (DOY)` });
    sites.forEach(site => {
      const pts = data.filter(d => d.sy.site === site).sort((a, b) => a.sy.year - b.sy.year);
      s += `<polyline points="${pts.map(d => `${f.x(d.sy.year)},${f.y(d.ev[param])}`).join(' ')}" fill="none" stroke="${siteCol[site]}" stroke-width="1.8"/>`;
      s += pts.map(d => `<circle cx="${f.x(d.sy.year)}" cy="${f.y(d.ev[param])}" r="3" fill="${siteCol[site]}"><title>${site} ${d.sy.year}: ${d.ev[param]}</title></circle>`).join('');
    });
    return `<div class="ph-trend-card"><svg viewBox="0 0 230 150" class="pheno-svg">${s}</svg></div>`;
  }).join('') + `<div class="ph-trend-key">${sites.map(s => `<span class="st-legend-item"><span class="st-legend-line" style="background:${siteCol[s]}"></span>${s}</span>`).join('')}</div>`;

  const warn = phSY.filter(sy => phState.sites.has(sy.site) && phEvents(sy).atFirst);
  document.getElementById('ph-snowfree-warn').innerHTML = warn.length
    ? `⚠ SnowFree is on the first image for ${warn.map(sy => `${sy.site} ${sy.year}`).join(', ')}: the camera started after melt-out, so SnowFree, LOS and IVI are not true values there.${warn.every(sy => phState.leaveOut.has(sy.year)) ? ' (Left out of the trends below.)' : ''}`
    : '';
  document.getElementById('ph-snowfree-warn').hidden = !warn.length;

  // correlation
  const P = PH_TREND_PARAMS;
  const cols = P.map(k => data.map(d => d.ev[k]));
  if (phState.within) {
    P.forEach((k, i) => {
      sites.forEach(site => {
        const idx = data.map((d, j) => d.sy.site === site ? j : -1).filter(j => j >= 0);
        const mean = idx.reduce((a, j) => a + cols[i][j], 0) / (idx.length || 1);
        idx.forEach(j => { cols[i][j] -= mean; });
      });
    });
  }
  const rank = a => {
    const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
    const r = new Array(a.length);
    for (let i = 0; i < o.length;) {
      let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
      for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const pear = (a, b) => {
    const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
    return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
  };
  const corr = (a, b) => phState.corr === 'Spearman' ? pear(rank(a), rank(b)) : pear(a, b);
  const n = data.length;
  const cell = 40, L = 70, T = 20;
  let s = '';
  P.forEach((pi, i) => {
    s += `<text x="${L - 6}" y="${T + i * cell + cell / 2 + 3}" text-anchor="end" font-size="9.5" fill="#374151">${pi}</text>`;
    s += `<text x="${L + i * cell + cell / 2}" y="${T - 6}" text-anchor="middle" font-size="9" fill="#374151">${pi}</text>`;
    P.forEach((pj, j) => {
      const r = i === j ? 1 : corr(cols[i], cols[j]);
      const a = Math.abs(r);
      const fill = r >= 0 ? `rgba(31,119,180,${0.12 + 0.8 * a})` : `rgba(214,39,40,${0.12 + 0.8 * a})`;
      s += `<rect x="${L + j * cell}" y="${T + i * cell}" width="${cell - 2}" height="${cell - 2}" rx="3" fill="${fill}"/>`;
      s += `<text x="${L + j * cell + cell / 2 - 1}" y="${T + i * cell + cell / 2}" text-anchor="middle" font-size="10" font-weight="600" fill="${a > 0.55 ? '#fff' : '#1f2937'}">${r.toFixed(2)}</text>`;
      s += `<text x="${L + j * cell + cell / 2 - 1}" y="${T + i * cell + cell / 2 + 11}" text-anchor="middle" font-size="7.5" fill="${a > 0.55 ? '#e5e7eb' : '#6b7280'}">n=${n}</text>`;
    });
  });
  document.getElementById('ph-corr').innerHTML = s;

  // summary table
  const rows = P.map(k => {
    const per = sites.map(site => data.filter(d => d.sy.site === site).map(d => [d.sy.year, d.ev[k]]));
    const sds = per.map(arr => { const m = arr.reduce((a, b) => a + b[1], 0) / arr.length; return Math.sqrt(arr.reduce((a, b) => a + (b[1] - m) ** 2, 0) / Math.max(1, arr.length - 1)); });
    const slopes = per.map(arr => { const mx = arr.reduce((a, b) => a + b[0], 0) / arr.length, my = arr.reduce((a, b) => a + b[1], 0) / arr.length; let sxy = 0, sxx = 0; arr.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }); return sxx ? sxy / sxx : 0; });
    const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    const sl = avg(slopes);
    return `<tr><td>${k}</td><td>${data.length}</td><td>${avg(sds).toFixed(1)} days</td><td>${sl > 0 ? '+' : ''}${sl.toFixed(1)} days/yr</td></tr>`;
  }).join('');
  document.getElementById('ph-trend-summary').innerHTML = `<table class="st-tbl"><thead><tr><th>parameter</th><th>site-years</th><th>year-to-year SD</th><th>avg change</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------- Fit details ----------
function phRenderDetails() {
  const rows = phVisibleSiteYears().map(sy => `<tr><td>${sy.site}</td><td>${sy.year}</td><td>ts</td><td>${sy.k}</td>
    <td>${(sy.k * 0.82).toFixed(1)}</td><td>${(sy.dev - 0.004).toFixed(3)}</td><td>${(sy.dev * 100).toFixed(1)}%</td>
    <td>${(-880 - sy.k * 1.3).toFixed(1)}</td><td>${phState.leaveSnow ? Math.max(0, sy.meltTrue + 4 - (sy.firstImage ?? sy.meltTrue - 14)) / 3 | 0 : 0}</td></tr>`).join('');
  document.getElementById('ph-metrics-tbl').innerHTML = `<table class="st-tbl"><thead><tr><th>site</th><th>year</th><th>basis</th>
    <th>selected_k</th><th>edf</th><th>adj_r²</th><th>dev_expl</th><th>REML</th><th>days_left_out_of_fit</th></tr></thead><tbody>${rows}</tbody></table>`;
  const ks = [10, 15, 20, 25, 30, 35, 40, 45, 50];
  const dv = [94.1, 96.8, 97.9, 98.6, 98.8, 98.9, 99.0, 99.0, 99.0];
  const sel = 3;
  document.getElementById('ph-k-tbl').innerHTML = `<table class="st-tbl"><thead><tr><th>k</th><th>edf</th><th>dev_expl</th><th>k_index</th><th>k_p_value</th><th>within_threshold</th><th></th></tr></thead><tbody>` +
    ks.map((k, i) => `<tr${i === sel ? ' class="ph-row-sel"' : ''}><td>${k}</td><td>${(k * 0.82).toFixed(1)}</td><td>${dv[i]}%</td>
      <td>${(0.96 + i * 0.02).toFixed(2)}</td><td>${(0.08 + i * 0.1).toFixed(2)}</td>
      <td>${dv[i] >= 0.99 * 99.0 ? '✓' : '✗'}</td><td>${i === sel ? '← selected' : ''}</td></tr>`).join('') + `</tbody></table>`;
}

// ---------- Data tab ----------
function phRenderPreview() {
  const r = phRand(5);
  const rows = [];
  phVisibleSiteYears().slice(0, 2).forEach(sy => {
    for (let i = 0; i < 5; i++) {
      const d = sy.meltTrue + i * 9;
      const g = phBeck(d, sy.p) + (r() - 0.5) * 0.008;
      rows.push(`<tr><td>${sy.site}</td><td>${sy.year}</td><td>${sy.year}-${phDoyToDate(d, sy.year)}</td><td>${d}</td>
        <td>${g.toFixed(4)}</td><td>${(0.33 + r() * 0.02).toFixed(4)}</td><td>${(1 - g - 0.33).toFixed(4)}</td>
        <td>${Math.min(1, 0.55 + i * 0.12).toFixed(2)}</td><td>${7 + Math.floor(r() * 3)}</td></tr>`);
    }
  });
  document.getElementById('ph-preview-tbl').innerHTML = `<table class="st-tbl"><thead><tr><th>site</th><th>year</th><th>date</th><th>standard_doy</th><th>gcc</th><th>rcc</th><th>bcc</th><th>visible_veg_fraction</th><th>n_images</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

// ---------- Compare ----------
const PH_METHODS = [
  { label: 'GAM (mgcv)', color: '#1f77b4', d: [0, 0, 0], rmse: 0.0061 },
  { label: 'Phenopix spline', color: '#d62728', d: [2, -1, -3], rmse: 0.0073 },
  { label: 'Double logistic + SG', color: '#2ca02c', d: [-3, 2, 3], rmse: 0.0082 },
];
function phRenderCompare() {
  const sy = phSY.find(s => s.key === 'BNF_Meadow_01|2025');
  const ev = phEvents(sy);
  const f = phFrame(700, 250);
  const on = PH_METHODS.filter((m, i) => document.querySelector(`.ph-cmp[data-m="${i}"]`).checked);
  let s = phAxes(f, { yTicks: PH_GCC_TICKS, xTicks: PH_MONTH_TICKS, yLabel: 'gcc', xLabel: 'standard_doy', title: 'BNF_Meadow_01 | 2025' });
  const r = phRand(sy.seed);
  for (let d = sy.meltTrue - 14; d <= ev.SnowCover; d += 1) {
    const g = phBeck(d, sy.p) + (r() - 0.5) * 0.02;
    s += `<circle cx="${f.x(d)}" cy="${f.y(g)}" r="2" fill="#6B7280" opacity="0.35"/>`;
  }
  on.forEach(m => {
    const p = { ...sy.p, sosP: sy.p.sosP + m.d[0], eosP: sy.p.eosP + m.d[2], gMax: sy.p.gMax + m.d[1] * 0.001 };
    const pts = []; for (let d = ev.SnowFree; d <= ev.SnowCover; d += 1.5) pts.push(`${f.x(d)},${f.y(phBeck(d, p))}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${m.color}" stroke-width="2"/>`;
    s += phMarker('SOS', f.x(ev.SOS + m.d[0]), f.y(phBeck(ev.SOS + m.d[0], p)), m.color);
    s += phMarker('Peak', f.x(ev.Peak + m.d[1]), f.y(phBeck(ev.Peak + m.d[1], p)), m.color);
    s += phMarker('EOS', f.x(ev.EOS + m.d[2]), f.y(phBeck(ev.EOS + m.d[2], p)), m.color);
  });
  document.getElementById('ph-cmp-svg').innerHTML = s;
  document.getElementById('ph-cmp-legend').innerHTML = `<span class="st-legend-item"><span class="st-legend-dot" style="background:#6B7280"></span>Daily GCC</span>` +
    on.map(m => `<span class="st-legend-item"><span class="st-legend-line" style="background:${m.color}"></span>${m.label}</span>`).join('');
  document.getElementById('ph-cmp-tbl').innerHTML = `<table class="st-tbl"><thead><tr><th>method</th><th>RMSE</th><th>SOS</th><th>Peak</th><th>EOS</th></tr></thead><tbody>` +
    on.map(m => `<tr><td>${m.label}</td><td>${m.rmse}</td><td>${ev.SOS + m.d[0]}</td><td>${ev.Peak + m.d[1]}</td><td>${ev.EOS + m.d[2]}</td></tr>`).join('') + `</tbody></table>`;
}

// ---------- Sidebar ----------
function phRenderSidebar() {
  document.getElementById('ph-load-years').innerHTML = PH_YEARS.map(y =>
    `<label class="ph-sb-check"><input type="checkbox" checked disabled> ${y} <span>all sites combined</span></label>`).join('');
  document.getElementById('ph-site-chips').innerHTML = PH_SITES.map(s =>
    `<button type="button" class="ph-chip${phState.sites.has(s) ? ' ph-chip-on' : ''}" data-site="${s}">${s}${phState.sites.has(s) ? ' ×' : ' +'}</button>`).join('');
  document.getElementById('ph-year-chips').innerHTML = PH_YEARS.map(y =>
    `<button type="button" class="ph-chip${phState.years.has(y) ? ' ph-chip-on' : ''}" data-year="${y}">${y}${phState.years.has(y) ? ' ×' : ' +'}</button>`).join('');
  const n = phVisibleSiteYears().length;
  document.getElementById('ph-banner').textContent =
    `✓ Loaded 5 combined years (2022–2026): 2 sites, 10 site-years, 1,312 rows. Showing ${n} site-year${n === 1 ? '' : 's'}.`;
  document.getElementById('ph-leaveout').innerHTML = PH_YEARS.map(y =>
    `<label class="st-toggle-lbl"><input type="checkbox" data-leave="${y}"${phState.leaveOut.has(y) ? ' checked' : ''}> ${y}${y === 2022 ? ' (partial season)' : ''}</label>`).join('');
}

function phRenderAll() {
  phRenderSidebar();
  phRenderPlot();
  phRenderSeasonal();
  phRenderTrends();
  phRenderDetails();
  phRenderPreview();
  if (!document.getElementById('ph-cmp-out').hidden) phRenderCompare();
}

let phInited = false;
function initPhenoDemo() {
  if (phInited) return;
  phInited = true;
  phSY = phBuildSiteYears();
  phRenderAll();
  const modal = document.getElementById('modal-phenology');

  modal.querySelector('.ph-sidebar').addEventListener('click', e => {
    const c = e.target.closest('.ph-chip');
    if (!c) return;
    if (c.dataset.site) {
      phState.sites.has(c.dataset.site) ? phState.sites.delete(c.dataset.site) : phState.sites.add(c.dataset.site);
    } else {
      const y = +c.dataset.year;
      phState.years.has(y) ? phState.years.delete(y) : phState.years.add(y);
    }
    phRenderAll();
  });

  // main tabs
  modal.querySelectorAll('#ph-main-tabs .st-tab').forEach(btn => btn.addEventListener('click', () => {
    modal.querySelectorAll('#ph-main-tabs .st-tab').forEach(b => b.classList.toggle('st-tab-active', b === btn));
    ['ph-panel-data', 'ph-panel-gam', 'ph-panel-compare'].forEach(id =>
      document.getElementById(id).classList.toggle('st-panel-hidden', id !== btn.dataset.target));
  }));
  // sub tabs
  modal.querySelectorAll('.st-subtab').forEach(btn => btn.addEventListener('click', () => {
    modal.querySelectorAll('.st-subtab').forEach(b => b.classList.toggle('st-subtab-active', b === btn));
    modal.querySelectorAll('.st-subpanel').forEach(p => p.classList.toggle('st-subpanel-active', p.id === btn.dataset.subtarget));
  }));

  document.getElementById('ph-panels-grp').addEventListener('click', e => {
    const o = e.target.closest('.st-radio-opt');
    if (!o) return;
    document.querySelectorAll('#ph-panels-grp .st-radio-opt').forEach(x => x.classList.toggle('st-radio-active', x === o));
    phState.panels = o.dataset.panels;
    phRenderPlot();
  });
  document.getElementById('ph-legend').addEventListener('click', e => {
    const b = e.target.closest('[data-year]');
    if (!b) return;
    const y = +b.dataset.year;
    phState.hiddenYears.has(y) ? phState.hiddenYears.delete(y) : phState.hiddenYears.add(y);
    phRenderPlot();
  });

  const sl = document.getElementById('ph-snow-thresh');
  sl.addEventListener('input', () => {
    phState.thresh = sl.value / 100;
    document.getElementById('ph-snow-val').textContent = phState.thresh.toFixed(2);
    phRenderAll();
  });
  document.getElementById('ph-leave-snow').addEventListener('change', e => {
    phState.leaveSnow = e.target.checked;
    phRenderAll();
  });
  document.getElementById('ph-leaveout').addEventListener('change', e => {
    const y = +e.target.dataset.leave;
    e.target.checked ? phState.leaveOut.add(y) : phState.leaveOut.delete(y);
    phRenderSeasonal();
    phRenderTrends();
  });
  document.getElementById('ph-corr-method').addEventListener('change', e => { phState.corr = e.target.value; phRenderTrends(); });
  document.getElementById('ph-within').addEventListener('change', e => { phState.within = e.target.checked; phRenderTrends(); });

  document.getElementById('ph-run-cmp').addEventListener('click', () => {
    document.getElementById('ph-cmp-out').hidden = false;
    phRenderCompare();
  });
  modal.querySelectorAll('.ph-cmp').forEach(cb => cb.addEventListener('change', () => {
    if (!document.getElementById('ph-cmp-out').hidden) phRenderCompare();
  }));

  modal.querySelectorAll('.st-dl-btn').forEach(btn => btn.addEventListener('click', () => {
    const orig = btn.textContent;
    btn.textContent = 'Demo only: no download';
    setTimeout(() => { btn.textContent = orig; }, 1800);
  }));
}
