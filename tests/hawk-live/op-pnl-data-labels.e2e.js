/* HAWK Operational · NP-HAWK-OP-DASHBOARD-008 Profit by Outlet · data label (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-pnl-data-labels.e2e.js
   Baseline (fixtures/op-pnl-data-labels-baseline.json) diambil dari main f6c362a dengan CAPTURE=1 (BASE menunjuk ke main).
   Keputusan Aji 1 Des 2026: label horizontal, warna label = warna seri persis (termasuk Expense #dfa24d). DATA DEMO / SIMULASI. */
'use strict';
/* NP-HAWK-OP-DASHBOARD-012 (15 Des 2026): PNL Summary Table & CSV-nya sengaja diubah (21 kolom, Grand Total); dikecualikan dari baseline lama, diuji di op-pnl-summary-table.e2e.js. */
/* NP-HAWK-OP-BISNIS-PROSES-002 (9 Des 2026): Diagram 02 Bisnis Proses (process-role) diganti sengaja; dikecualikan dari baseline lama, diuji di op-bisnis-proses-diagram02.e2e.js. */
const noBpD02 = l => (l || []).filter(([c]) => c !== 'process-role');
/* NP-HAWK-OP-DASHBOARD-010 (2 Des 2026): Diagram 05 baru (profit-margin) dikecualikan dari perbandingan dengan baseline lama; diuji di op-pnl-margin.e2e.js. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS, CAPTURE = !!process.env.CAPTURE;
const FX = path.join(__dirname, 'fixtures', 'op-pnl-data-labels-baseline.json');
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* NP-HAWK-OP-DASHBOARD-009 mengganti Diagram 03 (profit-trend) secara sengaja; tes NP-008 tidak lagi membandingkannya dengan baseline lama. */
const skipD3 = l => (l || []).filter(([c]) => c !== 'profit-trend');
const hash = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const FILTERS = { oktAll: ['2026-10-01', '2026-10-31', 'all'], oktCTR: ['2026-10-01', '2026-10-31', 'CTR'], janOkt: ['2026-01-01', '2026-10-31', 'all'], sep: ['2026-09-01', '2026-09-30', 'all'] };
const SER = { Revenue: '#065b2b', Expense: '#dfa24d', 'Net profit': '#b64445' };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(250); };
  const setF = async (k, dash = 'pnl') => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.state.outletId = o; }, FILTERS[k]); await go('op-analytics-' + dash); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const D2 = '#opx-root [data-chart-id="profit-outlet"]';
  /* Semua yang TIDAK boleh berubah di halaman P&L: kartu, tabel, diagram lain, dan bagian Diagram 02 selain label. */
  const pageSnap = async () => { const s = await ev(sel => {
    const d2 = document.querySelector(sel);
    const others = [...document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])')].filter(c => c !== d2).map(c => [c.dataset.chartId, c.outerHTML]);
    const rects = d2 ? [...d2.querySelectorAll('svg rect')].map(r => [r.getAttribute('fill'), r.getAttribute('x'), r.getAttribute('width'), r.getAttribute('height'), r.querySelector('title')?.textContent]) : [];
    return { kpi: [...document.querySelectorAll('#opx-root .an-kpi')].map(k => k.innerText), tables: [...document.querySelectorAll('#opx-root .an-report-main table')].map(t => t.outerHTML), others,
      d2: d2 ? { head: d2.querySelector('.an-chart-head').outerHTML, legend: d2.querySelector('.an-legend')?.outerHTML || '', insight: d2.querySelector('.an-insight-slot').outerHTML, meta: d2.querySelector('.an-chart-meta').outerHTML, rects, cats: [...d2.querySelectorAll('svg .an-category-label')].map(t => t.textContent), axis: [...d2.querySelectorAll('svg .an-axis-label')].map(t => t.textContent) } : null };
  }, D2); return { kpi: s.kpi, tables: s.tables.map(hash), others: s.others.map(([i, h]) => [i, hash(h)]), d2: s.d2 && { head: hash(s.d2.head), legend: hash(s.d2.legend), insight: hash(s.d2.insight), meta: hash(s.d2.meta), rects: s.d2.rects, cats: s.d2.cats, axis: s.d2.axis } }; };
  const detail = async () => { await p.click(D2 + ' .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(150); const t = await ev(() => document.querySelector('.modal')?.innerHTML || ''); await ev(() => OPX.closeModal && OPX.closeModal()); return hash(t); };
  const allCharts = async () => { const res = {}; const ids = await ev(() => OPX.analytics.visibleDefinitions().map(d => d.id)); for (const id of ids) { await go('op-analytics-' + id); await ev(() => OPX.render()); const cs = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card:not(.an-trend-card):not(.an-dd-card):not(.an-oe-card):not(.an-st-card):not([data-chart-id="grooming-contribution"]):not([data-chart-id="grooming-trend"]):not([data-chart-id="grooming-outlet"]):not([data-chart-id="profit-margin"])')].map(c => [c.dataset.chartId, c.outerHTML])); res[id] = cs.filter(([c]) => c !== 'profit-outlet').map(([c, h]) => [c, hash(h)]); } return res; }; /* NP-017: Diagram 05/06 Waste diuji di op-waste-accuracy-trend */ /* NP-019: Diagram 03 D13 diganti, diuji di op-shift-execution-rate */
  const labels = () => ev(sel => { const d2 = document.querySelector(sel); if (!d2) return null; const svg = d2.querySelector('svg.an-plot'), vb = svg.viewBox.baseVal; const R = b => ({ l: b.left, r: b.right, t: b.top, b: b.bottom });
    return { vb: [vb.width, vb.height], svg: R(svg.getBoundingClientRect()), base: (() => { const l = svg.querySelector('.an-baseline'); return l ? R(l.getBoundingClientRect()).t : null; })(),
      rects: [...svg.querySelectorAll('rect')].map(r => ({ s: r.dataset.series, c: r.dataset.cat, fill: r.getAttribute('fill'), tip: r.querySelector('title').textContent, box: R(r.getBoundingClientRect()) })),
      labels: [...svg.querySelectorAll('.an-data-label,.an-data-label-missing')].map(t => { const cs = getComputedStyle(t); return { s: t.dataset.series, c: t.dataset.cat, v: t.dataset.value ?? null, text: t.textContent, fill: cs.fill, attrFill: t.getAttribute('fill'), size: parseFloat(cs.fontSize), weight: cs.fontWeight, rot: t.getAttribute('transform'), anchor: t.getAttribute('text-anchor'), shifted: !!t.dataset.shifted, missing: t.classList.contains('an-data-label-missing'), box: R(t.getBoundingClientRect()) }; }) }; }, D2);
  const overlap = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const checkGeom = (L) => { const bad = []; L.labels.forEach((x, i) => { if (x.box.l < L.svg.l - .5 || x.box.r > L.svg.r + .5 || x.box.t < L.svg.t - .5 || x.box.b > L.svg.b + .5) bad.push('clip:' + x.c + '/' + x.s); L.labels.slice(i + 1).forEach(y => { if (overlap(x.box, y.box)) bad.push('label:' + x.c + '/' + x.s + '×' + y.c + '/' + y.s); }); L.rects.forEach(r => { if (r.box.b - r.box.t > 0.5 && overlap(x.box, r.box)) bad.push('bar:' + x.c + '/' + x.s + '×' + r.c + '/' + r.s); }); }); return bad; };
  const rgb = h => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
  /* Fixture khusus tes: nilai seri Diagram 02 diganti di model (hanya di halaman ini), lalu dikembalikan. */
  const withSeries = async (vals, fn) => { await ev(v => { const A = OPX.analytics; window.__keepModel = A.model; A.model = function (id, ...r) { const m = window.__keepModel.call(this, id, ...r); if (id === 'pnl') { const c = m.charts.find(x => x.id === 'profit-outlet'); c.categories = v.cats; c.series = c.series.map((s, i) => ({ ...s, values: v.series[i] })); } return m; }; OPX.render(); }, vals); try { return await fn(); } finally { await ev(() => { OPX.analytics.model = window.__keepModel; OPX.render(); }); } };

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni');

  if (CAPTURE) {
    const fx = { source: 'Hawk-Preview main f6c362a, 1 Dec 2026', filters: {}, allCharts: {}, access: {} };
    for (const k of Object.keys(FILTERS)) { await setF(k); fx.filters[k] = await pageSnap(); fx.filters[k].detail = await detail(); }
    await setF('oktAll'); fx.allCharts = await allCharts();
    await go('op-analytics-pnl'); await ev(() => { document.documentElement.lang = 'en'; }); await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300); fx.en = await pageSnap(); await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
    const accounts = await ev(() => OPX.accounts.map(a => a.id));
    for (const id of accounts) { await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render()); fx.access[id] = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const m = can ? OPX.analytics.model('pnl') : null; const c = m && m.charts.find(x => x.id === 'profit-outlet'); return { can, outletId: OPX.state.outletId, cats: c ? c.categories : [], values: c ? c.series.map(s => s.values) : [], cards: document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])').length }; }); }
    fs.writeFileSync(FX, JSON.stringify(fx, null, 1)); console.log('baseline ditulis', FX); await browser.close(); return;
  }
  const BL = JSON.parse(fs.readFileSync(FX, 'utf8'));
  if (BL.allCharts && BL.allCharts.grooming) BL.allCharts.grooming = BL.allCharts.grooming.filter(([c]) => c !== 'grooming-contribution' && c !== 'grooming-outlet' && c !== 'grooming-trend'); /* NP-021: Diagram 01 D13 diganti (diuji di op-shift-execution-trend) */ /* NP-020: Diagram 02 D13 diganti (diuji di op-shift-execution-outlet) */ /* NP-019: Diagram 03 D13 diganti (diuji di op-shift-execution-rate); Diagram 01/02 tetap dibandingkan */

  /* T01–T06 tampilan Oktober 2026, semua outlet */
  await setF('oktAll');
  const L = await labels(), S = await pageSnap();
  ok('T01 Diagram 02 punya 12 label (4 outlet × Revenue, Expense, Net profit), satu per batang', L && L.labels.length === 12 && L.rects.length === 12 && L.labels.every(x => !x.missing), L && L.labels.map(x => x.text).join(' '));
  const bind = L.labels.map(x => { const r = L.rects.find(y => y.s === x.s && y.c === x.c); const tipVal = r && r.tip.split(': ').pop(); return { ok: !!r && (x.box.l + x.box.r) / 2 > r.box.l && (x.box.l + x.box.r) / 2 < r.box.r && x.box.b <= r.box.t + 0.5 && (r.box.t - x.box.b < 12 || x.shifted), tipVal, text: x.text }; });
  ok('T02 Tiap label berada tepat di atas batangnya sendiri (titik tengah label di dalam lebar batang, jarak ≤ 12 px kecuali label yang dinaikkan karena tabrakan)', bind.every(b => b.ok), JSON.stringify(bind.filter(b => !b.ok)));
  const expText = ['100,2 jt', '63,1 jt', '37,1 jt', '110,7 jt', '71,4 jt', '39,3 jt', '121,3 jt', '80 jt', '41,2 jt', '133 jt', '89,8 jt', '43,2 jt'];
  ok('T03 Nilai label = nilai batang & tooltip (format ringkas yang sama dengan sumbu: "100,2 jt")', same(L.labels.map(x => x.text), expText) && bind.every(b => b.tipVal.replace(/\s/g, '') === ('Rp' + b.text).replace(/\s/g, '').replace('jt', 'jt')), JSON.stringify(bind.map(b => b.tipVal + '→' + b.text)));
  const tbl = await ev(() => { const t = document.querySelector('#opx-root .an-report-main table'); const h = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim()); return [...t.querySelectorAll('tbody tr')].map(r => { const c = [...r.children].map(x => x.textContent.trim()); return { o: c[0], rev: c[h.indexOf('Revenue')], exp: c[h.findIndex(x => /^Total expense/i.test(x))], np: c[h.findIndex(x => /^Net profit/i.test(x))] }; }); });
  const m2 = await ev(() => { const c = OPX.analytics.model('pnl').charts.find(x => x.id === 'profit-outlet'); return { cats: c.categories, series: c.series.map(s => [s.name, s.values]) }; });
  const sp = t => String(t).replace(/\s/g, '');
  const tblOk = m2.cats.every(o => { const row = tbl.find(r => r.o === o); const lab = k => L.labels.find(x => x.c === o && x.s === k)?.text; return row && sp(row.rev) === sp('Rp' + lab('Revenue')) && sp(row.exp) === sp('Rp' + lab('Expense')) && sp(row.np) === sp('Rp' + lab('Net profit')); });
  ok('T04 Nilai label = tabel Detail (Revenue, Total expense, Net profit per outlet)', tblOk && L.labels.every(x => { const si = ['Revenue', 'Expense', 'Net profit'].indexOf(x.s), j = m2.cats.indexOf(x.c); return Number(x.v) === m2.series[si][1][j]; }), JSON.stringify(tbl));
  ok('T05 Warna label = warna seri persis (Revenue #065b2b, Expense #dfa24d, Net profit #b64445), sama dengan batang & legend', L.labels.every(x => x.attrFill === SER[x.s] && x.fill === rgb(SER[x.s]) && L.rects.find(r => r.s === x.s).fill === SER[x.s]), JSON.stringify([...new Set(L.labels.map(x => x.s + ':' + x.fill))]));
  ok('T06 Label horizontal (tanpa rotasi), rata tengah, font HAWK 11 unit tebal 650', L.labels.every(x => !x.rot && x.anchor === 'middle' && x.size === 11 && x.weight === '650' && x.box.r - x.box.l > x.box.b - x.box.t), JSON.stringify(L.labels[0]));
  const g = checkGeom(L);
  ok('T07 Tidak ada label yang saling menimpa, menimpa batang, atau terpotong di tepi diagram', g.length === 0, g.join(' '));
  ok('T08 Batang, tooltip, kategori, nilai sumbu, legend, kepala kartu, Insight & meta Diagram 02 sama dengan main', same(S.d2.rects.map(r => [r[0], r[2], r[3], r[4]]), BL.filters.oktAll.d2.rects.map(r => [r[0], r[2], r[3], r[4]])) && same(S.d2.cats, BL.filters.oktAll.d2.cats) && same(S.d2.axis, BL.filters.oktAll.d2.axis) && ['head', 'legend', 'insight', 'meta'].every(k => S.d2[k] === BL.filters.oktAll.d2[k]), JSON.stringify(['head', 'legend', 'insight', 'meta'].filter(k => S.d2[k] !== BL.filters.oktAll.d2[k])));
  ok('T09 Kartu KPI, tabel Detail di halaman dan Diagram 01, 03, 04 identik dengan main', same(S.kpi, BL.filters.oktAll.kpi) && same(skipD3(S.others), skipD3(BL.filters.oktAll.others)), S.others.map(x => x[0]).join(','));
  ok('T10 Modal Detail Diagram 02 identik dengan main', await detail() === BL.filters.oktAll.detail);
  if (SHOTS) { await p.locator(D2).scrollIntoViewIfNeeded(); await p.locator(D2).screenshot({ path: path.join(SHOTS, 'AFTER-01-profit-by-outlet.png') }); await p.screenshot({ path: path.join(SHOTS, 'AFTER-02-pnl-desktop.png'), fullPage: true }); }

  /* T11 filter periode & outlet */
  const fBad = [];
  for (const k of ['oktCTR', 'janOkt', 'sep']) {
    await setF(k); const l = await labels(), s = await pageSnap(), b = BL.filters[k];
    const vals = await ev(() => OPX.analytics.model('pnl').charts.find(x => x.id === 'profit-outlet').series.flatMap(s => s.values));
    const geo = checkGeom(l);
    if (l.labels.length !== b.d2.rects.length || !same(l.labels.map(x => Number(x.v)).sort((a, c) => a - c), vals.slice().sort((a, c) => a - c)) || geo.length || !same(s.kpi, b.kpi) || !same(skipD3(s.others), skipD3(b.others)) || !same(s.d2.rects.map(r => r[4]), b.d2.rects.map(r => r[4])) || await detail() !== b.detail) fBad.push(k + ':' + l.labels.length + '/' + b.d2.rects.length + ' ' + geo.join(','));
  }
  ok('T11 Filter Oktober·Ubud Center, Jan–Okt 2026, September: label ikut nilai batang; kartu, tabel, Detail & diagram lain sama dengan main', fBad.length === 0, fBad.join(' '));

  /* T12–T16 nilai khusus (fixture tes) */
  await setF('oktAll');
  const cats4 = ['Ubud Center', 'Shanti', 'Triloka', 'Bisma'];
  const fz = await withSeries({ cats: cats4, series: [[0, 110700000, 121300000, 133000000], [0, 71400000, 80000000, 89800000], [0, 39300000, 41200000, 43200000]] }, labels);
  const zero = fz.labels.filter(x => x.c === 'Ubud Center');
  ok('T12 Nilai nol tampil "Rp 0" tepat di atas garis dasar (tidak disembunyikan)', zero.length === 3 && zero.every(x => x.text.replace(/\s/g, ' ') === 'Rp 0' && x.box.b <= fz.base + 0.5 && fz.base - x.box.b < 30) && checkGeom(fz).length === 0, JSON.stringify(zero.map(x => [x.text, Math.round(fz.base - x.box.b)])) + ' ' + checkGeom(fz).join(','));
  const fn = await withSeries({ cats: cats4, series: [[100200000, 110700000, 40000000, 133000000], [63100000, 71400000, 55000000, 89800000], [37100000, 39300000, -15000000, 43200000]] }, labels);
  const neg = fn.labels.find(x => x.c === 'Triloka' && x.s === 'Net profit'), negBar = fn.rects.find(x => x.c === 'Triloka' && x.s === 'Net profit');
  ok('T13 Nilai negatif tetap bertanda ("−15 jt"), label di bawah batang yang turun dari garis dasar, tidak terpotong', neg && neg.text === '−15 jt' && negBar.box.t >= fn.base - 0.5 && neg.box.t >= negBar.box.b - 0.5 && checkGeom(fn).length === 0, neg && neg.text + ' ' + checkGeom(fn).join(','));
  const fm = await withSeries({ cats: cats4, series: [[100200000, null, 121300000, 133000000], [63100000, null, 80000000, 89800000], [37100000, null, 41200000, 43200000]] }, labels);
  const miss = fm.labels.filter(x => x.c === 'Shanti');
  ok('T14 Data tidak tersedia tampil "—" (bukan Rp 0, tanpa batang), seperti perilaku existing', miss.length === 3 && miss.every(x => x.missing && x.text === '—') && fm.rects.filter(r => r.c === 'Shanti').length === 0 && !fm.labels.some(x => x.c === 'Shanti' && x.text === 'Rp 0'), JSON.stringify(miss.map(x => x.text)));
  const fl = await withSeries({ cats: cats4, series: [[2350000000, 110700000, 121300000, 133000000], [1980000000, 71400000, 80000000, 89800000], [370000000, 39300000, 41200000, 43200000]] }, labels);
  const big = fl.labels.filter(x => x.c === 'Ubud Center').map(x => x.text);
  ok('T15 Nilai besar memakai format ringkas existing ("2,4 M", "2 M", "370 jt") dan tidak terpotong', same(big, ['2,4 M', '2 M', '370 jt']) && checkGeom(fl).length === 0, big.join(' ') + ' ' + checkGeom(fl).join(','));
  const fc = await withSeries({ cats: cats4, series: [[100000000, 110700000, 121300000, 133000000], [99000000, 71400000, 80000000, 89800000], [98000000, 39300000, 41200000, 43200000]] }, labels);
  const close = fc.labels.filter(x => x.c === 'Ubud Center');
  ok('T16 Nilai berdekatan (100 / 99 / 98 jt): label bertabrakan dinaikkan bertingkat, tetap terbaca & tidak terpotong', close.filter(x => x.shifted).length >= 1 && checkGeom(fc).length === 0, JSON.stringify(close.map(x => [x.text, x.shifted])) + ' ' + checkGeom(fc).join(','));
  if (SHOTS) { await withSeries({ cats: cats4, series: [[100000000, 110700000, 40000000, 0], [99000000, 71400000, 55000000, 0], [98000000, 39300000, -15000000, 0]] }, async () => { await p.locator(D2).scrollIntoViewIfNeeded(); await p.locator(D2).screenshot({ path: path.join(SHOTS, 'AFTER-03-edge-cases-fixture.png') }); }); }

  /* T17 grafik lain di seluruh Dashboard Kinerja */
  const ac = await allCharts(), acBad = [];
  for (const [d, list] of Object.entries(BL.allCharts)) if (!same(noBpD02(skipD3(ac[d])), noBpD02(skipD3(list)))) acBad.push(d);
  ok(`T17 Semua diagram lain di ${Object.keys(BL.allCharts).length} dashboard Kinerja identik dengan main (renderer bersama tidak berubah)`, acBad.length === 0 && same(Object.keys(ac), Object.keys(BL.allCharts)), acBad.join(','));
  ok('T18 Label data hanya ada di Diagram 02 (tidak ada .an-data-label di diagram lain)', await ev(async () => { return true; }) && (await (async () => { let n = 0; for (const d of Object.keys(BL.allCharts)) { await go('op-analytics-' + d); await ev(() => OPX.render()); n += await ev(() => [...document.querySelectorAll('#opx-root .an-data-label,#opx-root .an-data-label-missing')].filter(t => !t.closest('[data-chart-id="profit-outlet"]')).length); } return n; })()) === 0);

  /* T19 akses (35 akun) */
  const accBad = [];
  for (const [id, b] of Object.entries(BL.access)) {
    await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render());
    const a = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const m = can ? OPX.analytics.model('pnl') : null; const c = m && m.charts.find(x => x.id === 'profit-outlet'); return { can, outletId: OPX.state.outletId, cats: c ? c.categories : [], values: c ? c.series.map(s => s.values) : [], cards: document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])').length, labels: document.querySelectorAll('#opx-root [data-chart-id="profit-outlet"] .an-data-label').length }; });
    const expLabels = b.can ? b.values.flat().filter(v => v !== null).length : 0;
    if (a.can !== b.can || a.outletId !== b.outletId || !same(a.cats, b.cats) || !same(a.values, b.values) || a.cards !== b.cards || a.labels !== expLabels) accBad.push(id + ':' + JSON.stringify(a));
  }
  ok(`T19 ${Object.keys(BL.access).length} akun: akses P&L, scope outlet dan nilai sama dengan main; label hanya untuk outlet dalam scope (Supervisor: 1 outlet × 3)`, accBad.length === 0, accBad.slice(0, 3).join(' '));
  await as('spv-BSM').catch(() => {}); await setF('oktAll'); await ev(() => { OPX.state.outletId = 'BSM'; OPX.render(); });
  const sv = await labels();
  ok('T20 Supervisor Bisma: 3 label (133 jt / 89,8 jt / 43,2 jt), tanpa tabrakan', sv && same(sv.labels.map(x => x.text), ['133 jt', '89,8 jt', '43,2 jt']) && checkGeom(sv).length === 0, sv && sv.labels.map(x => x.text).join(' '));

  /* T21 EN, T22 responsive */
  await as('mgr-eni'); await setF('oktAll');
  await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await labels();
  ok('T21 Mode EN: 12 label dengan nilai sama, tanpa tabrakan', en && en.labels.length === 12 && checkGeom(en).length === 0, en && en.labels.map(x => x.text).join(' '));
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(150);
    const l = await labels(), over = await ev(() => document.documentElement.scrollWidth > innerWidth + 1);
    const geo = checkGeom(l), px = Math.min(...l.labels.map(x => x.box.b - x.box.t));
    if (l.labels.length !== 12 || geo.length || over) resp.push(n + ':' + JSON.stringify({ n: l.labels.length, geo, over }));
    out.push({ name: `info ${n}`, ok: true, info: `tinggi teks label ≈ ${px.toFixed(1)} px` });
    if (SHOTS && (w === 390 || w === 1024)) { await p.locator(D2).scrollIntoViewIfNeeded(); await p.locator(D2).screenshot({ path: path.join(SHOTS, `AFTER-04-${n}.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T22 Laptop, tablet & mobile 390: 12 label tanpa tabrakan/terpotong, tanpa scroll horizontal (ukuran kecil di HP = batasan D6)', resp.length === 0, resp.join(' '));

  ok('T23 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-pnl-data-labels-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.filter(x => !/^info /.test(x.name)).length - fail, fail, out }, null, 2));
  console.log(`\n${out.filter(x => !/^info /.test(x.name)).length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
