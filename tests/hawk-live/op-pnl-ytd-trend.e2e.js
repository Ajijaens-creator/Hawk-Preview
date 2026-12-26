/* HAWK Operational · NP-HAWK-OP-DASHBOARD-009 Diagram 03 Net Profit Trend – YTD (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-pnl-ytd-trend.e2e.js
   Baseline (fixtures/op-pnl-ytd-trend-baseline.json) diambil dari main f342ad0 dengan CAPTURE=1 (BASE menunjuk ke main).
   Keputusan Aji 2 Des 2026 ("oke" untuk D1–D9). Fixture nilai hanya disuntikkan di halaman tes, lalu dikembalikan. DATA DEMO / SIMULASI. */
'use strict';
/* NP-HAWK-OP-DASHBOARD-012 (15 Des 2026): PNL Summary Table & CSV-nya sengaja diubah (21 kolom, Grand Total); dikecualikan dari baseline lama, diuji di op-pnl-summary-table.e2e.js. */
/* NP-HAWK-OP-BISNIS-PROSES-002 (9 Des 2026): Diagram 02 Bisnis Proses (process-role) diganti sengaja; dikecualikan dari baseline lama, diuji di op-bisnis-proses-diagram02.e2e.js. */
const noBpD02 = l => (l || []).filter(([c]) => c !== 'process-role');
/* NP-HAWK-OP-DASHBOARD-010 (2 Des 2026): Diagram 05 baru (profit-margin) dikecualikan dari perbandingan dengan baseline lama; diuji di op-pnl-margin.e2e.js. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS, CAPTURE = !!process.env.CAPTURE;
const FX = path.join(__dirname, 'fixtures', 'op-pnl-ytd-trend-baseline.json');
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hash = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16);
const nb = s => String(s).replace(/[  ]/g, ' ');
const FILTERS = { oktAll: ['2026-10-01', '2026-10-31', 'all'], oktCTR: ['2026-10-01', '2026-10-31', 'CTR'], janOkt: ['2026-01-01', '2026-10-31', 'all'], sep: ['2026-09-01', '2026-09-30', 'all'] };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(250); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; if (o) OPX.state.outletId = o; }, [f, t, o]); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const setF = (k) => setP(...FILTERS[k]);
  const D3 = '#opx-root [data-chart-id="profit-trend"]';
  /* Semua yang tidak boleh berubah: KPI, tabel, Diagram 01/02/04 (termasuk label NP-008 di Diagram 02). */
  const pageSnap = async () => { const s = await ev(() => ({ kpi: [...document.querySelectorAll('#opx-root .an-kpi')].map(k => k.innerText), tables: [...document.querySelectorAll('#opx-root .an-report-main table')].map(t => t.outerHTML), others: [...document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])')].filter(c => c.dataset.chartId !== 'profit-trend').map(c => [c.dataset.chartId, c.outerHTML]), filters: document.querySelector('#opx-root .an-filters')?.outerHTML || '', ui: [OPX.ui.analyticsFrom, OPX.ui.analyticsTo, OPX.state.outletId] }));
    return { kpi: s.kpi, tables: s.tables.map(hash), others: s.others.map(([i, h]) => [i, hash(h)]), filters: hash(s.filters), ui: s.ui }; };
  const detailOf = async (chartId) => { await p.click(`#opx-root [data-chart-id="${chartId}"] .an-chart-head [data-act="analytics-detail"]`); await p.waitForTimeout(150); const t = await ev(() => document.querySelector('.modal')?.innerHTML || ''); await ev(() => OPX.closeModal && OPX.closeModal()); return t; };
  const allCharts = async () => { const res = {}; const ids = await ev(() => OPX.analytics.visibleDefinitions().map(d => d.id)); for (const id of ids) { await go('op-analytics-' + id); await ev(() => OPX.render()); const cs = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card:not(.an-trend-card):not(.an-dd-card):not(.an-oe-card):not(.an-st-card):not([data-chart-id="grooming-contribution"]):not([data-chart-id="grooming-trend"]):not([data-chart-id="grooming-outlet"]):not([data-chart-id="profit-margin"])')].map(c => [c.dataset.chartId, c.outerHTML])); res[id] = cs.filter(([c]) => c !== 'profit-trend').map(([c, h]) => [c, hash(h)]); } return res; }; /* NP-017: Diagram 05/06 Waste diuji di op-waste-accuracy-trend */ /* NP-019: Diagram 03 D13 diganti, diuji di op-shift-execution-rate */

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni');

  if (CAPTURE) {
    const fx = { source: 'Hawk-Preview main f342ad0, 2 Dec 2026', filters: {}, allCharts: {}, access: {} };
    for (const k of Object.keys(FILTERS)) { await setF(k); fx.filters[k] = await pageSnap(); fx.filters[k].details = {}; for (const c of ['profit-contribution', 'profit-outlet', 'expense-outlet']) fx.filters[k].details[c] = hash(await detailOf(c)); }
    await setF('oktAll'); fx.allCharts = await allCharts();
    const accounts = await ev(() => OPX.accounts.map(a => a.id));
    for (const id of accounts) { await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render()); fx.access[id] = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const r = can ? OPX.analytics.records('finance', true, { from: '2026-01-01', to: '2026-10-31' }) : []; return { can, outletId: OPX.state.outletId, ytdOutlets: [...new Set(r.map(x => x.outlet))].sort(), ytdRecords: r.length, cards: document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])').length }; }); }
    fs.writeFileSync(FX, JSON.stringify(fx, null, 1)); console.log('baseline ditulis', FX); await browser.close(); return;
  }
  const BL = JSON.parse(fs.readFileSync(FX, 'utf8'));
  if (BL.allCharts && BL.allCharts.grooming) BL.allCharts.grooming = BL.allCharts.grooming.filter(([c]) => c !== 'grooming-contribution' && c !== 'grooming-outlet' && c !== 'grooming-trend'); /* NP-021: Diagram 01 D13 diganti (diuji di op-shift-execution-trend) */ /* NP-020: Diagram 02 D13 diganti (diuji di op-shift-execution-outlet) */ /* NP-019: Diagram 03 D13 diganti (diuji di op-shift-execution-rate); Diagram 01/02 tetap dibandingkan */
  const view = () => ev(sel => { const c = document.querySelector(sel); if (!c) return null; const svg = c.querySelector('svg.an-plot'); const R = b => ({ l: b.left, r: b.right, t: b.top, b: b.bottom });
    return { order: [...c.children].map(x => x.className.split(' ')[0]), idx: c.querySelector('.an-widget-index')?.textContent, title: c.querySelector('h3')?.textContent, period: c.querySelector('.an-ytd-period')?.innerText || '', legend: [...c.querySelectorAll('.an-legend-item')].map(b => b.textContent.trim() + ':' + b.querySelector('i').style.background),
      empty: !!c.querySelector('.an-empty-chart'), svg: svg ? R(svg.getBoundingClientRect()) : null,
      series: svg ? [...svg.querySelectorAll('.an-ytd-series')].map(g => ({ o: g.dataset.outlet, lines: g.querySelectorAll('polyline').length, stroke: g.querySelector('polyline')?.getAttribute('stroke') || g.querySelector('circle')?.getAttribute('fill'), pts: [...g.querySelectorAll('circle')].map(cc => ({ m: cc.dataset.month, v: Number(cc.dataset.value), fill: cc.getAttribute('fill'), tip: cc.querySelector('title').textContent, cy: Number(cc.getAttribute('cy')) })) })) : [],
      months: svg ? [...svg.querySelectorAll('.an-ytd-month')].map(t => t.textContent) : [], baseline: !!(svg && svg.querySelector('.an-baseline')),
      zeroY: (() => { if (!svg) return null; const bl = svg.querySelector('.an-baseline'); if (bl) return Number(bl.getAttribute('y1')); const lab = [...svg.querySelectorAll('.an-axis-label')].find(t => /^Rp\s?0$/.test(t.textContent.replace(/\s/g, ' '))); return lab ? Number(lab.getAttribute('y')) - 4 : null; })(),
      labels: svg ? [...svg.querySelectorAll('.an-ytd-label')].map(t => ({ o: t.dataset.outlet, m: t.dataset.month, v: Number(t.dataset.value), text: t.textContent, fill: t.getAttribute('fill'), box: R(t.getBoundingClientRect()) })) : [],
      chips: [...c.querySelectorAll('.an-ytd-chip')].map(x => x.innerText.replace(/\s+/g, ' ').trim()), monthHead: c.querySelector('.an-ytd-month .an-ytd-head span')?.textContent || '', note: c.querySelector('.an-ytd-note')?.innerText || '',
      items: [...c.querySelectorAll('.an-ytd-item')].map(x => ({ o: x.dataset.outlet, v: x.querySelector('strong').textContent, d: x.querySelector('small').textContent, color: x.querySelector('i').style.background, inc: x.classList.contains('is-incomplete') })),
      totalBox: !!c.querySelector('.an-ytd-total') || /TOTAL NET PROFIT YTD/i.test(c.innerText), /* kotak total dihapus (permintaan Aji, 2 Des 2026) */
      total: (() => { const y = OPX.analytics.profitYtd(); return { v: y.total, inc: !y.complete, scope: y.scopeLabel }; })(), /* total tetap dihitung model → Detail & Insight */
      insight: c.querySelector('.an-insight-slot').innerText, meta: c.querySelector('.an-chart-meta').innerText, text: c.innerText }; }, D3);
  const overlap = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const geo = v => { const bad = []; v.labels.forEach((x, i) => { if (x.box.l < v.svg.l - .5 || x.box.r > v.svg.r + .5 || x.box.t < v.svg.t - .5 || x.box.b > v.svg.b + .5) bad.push('clip:' + x.o); v.labels.slice(i + 1).forEach(y => { if (overlap(x.box, y.box)) bad.push(x.o + '×' + y.o); }); }); return bad; };
  const recompute = (from, to) => ev(([from, to]) => { const r = OPX.analytics.records('finance', true, { from, to }); const o = {}; r.forEach(x => { const k = x.outlet, m = x.date.slice(0, 7); o[k] = o[k] || {}; o[k][m] = (o[k][m] || 0) + (Number(x.values.revenue) - Number(x.values.expense)); }); return o; }, [from, to]);
  const money = v => nb(new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(v));
  /* Fixture: ledger Finance diganti sementara (template = ledger demo), nilai {outlet:{'YYYY-MM': netProfit|null}}. */
  const withLedger = async (spec, cutoff, fn, outlet = 'all') => { await ev(([spec]) => { const st = OPX.analytics.ensure(); window.__keepRecs = st.records; const tpl = st.records.find(r => r.group === 'finance'); const rows = []; Object.entries(spec).forEach(([o, ms]) => Object.entries(ms).forEach(([m, np]) => { if (np === null) return; const [y, mm] = m.split('-').map(Number), last = new Date(Date.UTC(y, mm, 0)).getUTCDate(); rows.push({ ...tpl, id: 'FX-F-' + o + m, outlet: o, date: m + '-' + String(last).padStart(2, '0'), status: 'verified', values: { ...tpl.values, revenue: 500000000 + np, expense: 500000000 } }); })); st.records = st.records.filter(r => r.group !== 'finance').concat(rows); }, [spec]);
    try { await setP(cutoff.slice(0, 8) + '01', cutoff, outlet); return await fn(); } finally { await ev(() => { OPX.analytics.ensure().records = window.__keepRecs; OPX.render(); }); } };
  const OUT = ['CTR', 'SHT', 'TRL', 'BSM'], NAMES = ['Ubud Center', 'Shanti', 'Triloka', 'Bisma'];

  /* T01–T09 tampilan Oktober 2026, semua outlet (data demo) */
  await setF('oktAll');
  const v = await view(), rc = await recompute('2026-01-01', '2026-10-31');
  ok('T01 Diagram 03 "Net Profit Trend – YTD", urutan: kepala+Detail → periode YTD → legend → grafik → nilai bulanan → ringkasan → Insight → footer', v.idx === 'DIAGRAM 03' && v.title === 'Net Profit Trend – YTD' && same(v.order, ['an-chart-head', 'an-ytd-period', 'an-chart-legend', 'an-visual-button', 'an-ytd-month', 'an-ytd-summary', 'an-insight-slot', 'an-chart-meta']) && nb(v.period).includes('Januari–Oktober 2026 | Semua outlet'), v.order.join(',') + ' · ' + v.period);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt'];
  ok('T02 Multi-series: 4 garis (satu per outlet), 10 bulan Jan→Okt kronologis, 40 titik', v.series.length === 4 && same(v.series.map(s => s.o), NAMES) && same(v.months, months) && v.series.every(s => s.pts.length === 10 && s.lines === 1) && v.series.flatMap(s => s.pts).length === 40, v.months.join(' '));
  const valOk = v.series.every((s, i) => s.pts.every((pt, j) => Math.abs(pt.v - Math.round(rc[OUT[i]][pt.m] * 100) / 100) < 0.01 && pt.m === '2026-' + String(j + 1).padStart(2, '0')));
  const notCum = v.series.every((s, i) => s.pts.some((pt, j) => j > 0 && pt.v < s.pts[j - 1].v)) || v.series.every((s, i) => s.pts[9].v < s.pts.reduce((a, b) => a + b.v, 0) / 2);
  ok('T03 Nilai titik = net profit BULANAN hasil hitung ulang independen (Σ revenue − Σ expense ledger per outlet-bulan), bukan akumulasi', valOk && notCum, 'Okt ' + v.series.map(s => s.pts[9].v).join('/'));
  const d1 = await ev(() => [...document.querySelectorAll('#opx-root [data-chart-id="profit-contribution"] .an-donut-row')].map(r => r.querySelector('span').textContent + ':' + r.querySelector('i').style.background));
  const rgbOf = h => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
  ok('T04 Warna outlet = warna Diagram 01 (Ubud #075322, Shanti #e4a250, Triloka #b84442, Bisma #b3c567) pada garis, titik, legend, label & ringkasan', same(v.legend, d1) && v.series.every((s, i) => rgbOf(s.stroke) === d1[i].split(':')[1] && s.pts.every(pt => pt.fill === s.stroke)) && v.items.every((it, i) => it.color === d1[i].split(':')[1]) && v.labels.every(l => l.fill === v.series.find(s => s.o === l.o).stroke), JSON.stringify(d1));
  ok('T05 Label data hanya pada titik terakhir (Okt) tiap outlet, nilai sama dengan titik, tanpa tumpang tindih/terpotong', v.labels.length === 4 && v.labels.every(l => l.m === '2026-10' && l.v === v.series.find(s => s.o === l.o).pts[9].v) && same(v.labels.map(l => nb(l.text)).sort(), ['37,1 jt', '39,3 jt', '41,2 jt', '43,2 jt']) && geo(v).length === 0, v.labels.map(l => l.text).join(' ') + ' ' + geo(v).join(','));
  ok('T06 Tooltip tiap titik: bulan + tahun, outlet, net profit bulanan (contoh "Oktober 2026 · Ubud Center: Rp 37,1 jt")', v.series.every(s => s.pts.every(pt => /^\S+ 2026 · /.test(pt.tip) && pt.tip.includes(s.o + ':'))) && nb(v.series[0].pts[9].tip) === 'Oktober 2026 · Ubud Center: Rp 37,1 jt', v.series[0].pts[9].tip);
  ok('T07 Nilai bulanan Oktober 2026 di bawah grafik (bukan akumulasi): 37,1 / 39,3 / 41,2 / 43,2 jt, total bulan Rp 160,8 jt', /OKTOBER 2026/.test(v.monthHead) && same(v.chips.map(nb), ['Ubud Center Rp 37,1 jt', 'Shanti Rp 39,3 jt', 'Triloka Rp 41,2 jt', 'Bisma Rp 43,2 jt', 'Total bulan ini Rp 160,8 jt']), v.chips.join(' | '));
  const ytd = OUT.map(o => Object.values(rc[o]).reduce((a, b) => a + b, 0)), tot = ytd.reduce((a, b) => a + b, 0);
  ok('T08 NET PROFIT YTD SUMMARY per outlet = Σ bulanan (presisi penuh); kotak TOTAL NET PROFIT YTD dihapus dari diagram (permintaan Aji 2 Des); total model = Σ outlet = Rp 1.411.682.949; tanpa garis gabungan/kumulatif', same(v.items.map(i => nb(i.v)), ytd.map(money)) && v.items.every(i => !i.inc && /Jan–Okt 2026 · 10 bulan/.test(i.d)) && !v.totalBox && v.total.v === tot && tot === 1411682949 && !v.total.inc && v.series.length === 4, v.items.map(i => i.v).join(' / ') + ' → model ' + v.total.v + ' · box ' + v.totalBox);
  const det = await detailOf('profit-trend'), detTxt = nb(await (async () => { await p.click(D3 + ' .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(150); const t = await ev(() => document.querySelector('.modal')?.innerText || ''); await ev(() => OPX.closeModal()); return t; })());
  ok('T09 Detail Diagram 03: periode YTD, tabel bulan × outlet + total bulan, baris Net Profit YTD per outlet & total, 40 catatan', /Januari–Oktober 2026 \| Semua outlet/.test(detTxt) && /data-ytd-detail/.test(det) && /Oktober 2026\tRp 37,1 jt\tRp 39,3 jt\tRp 41,2 jt\tRp 43,2 jt\tRp 160,8 jt/.test(detTxt) && detTxt.includes('Net Profit YTD\t' + ytd.map(money).join('\t') + '\t' + money(tot)) && /40 catatan/.test(detTxt), detTxt.slice(0, 120));
  await p.click(D3 + ' [data-act="analytics-insight"]'); await p.waitForTimeout(150); const ins = nb(await ev(() => document.querySelector('.modal')?.innerText || '')); await ev(() => OPX.closeModal());
  ok('T10 Insight (kartu & modal) dari data YTD: periode, tertinggi Bisma Juli, terendah Ubud Center Januari, total YTD; tanpa standar baru', /Periode Januari–Oktober 2026/.test(nb(v.insight)) && /tertinggi Bisma pada Juli 2026/.test(nb(v.insight)) && /terendah Ubud Center pada Januari 2026/.test(nb(v.insight)) && nb(v.insight).includes(money(tot)) && /Januari–Oktober 2026 \| Semua outlet/.test(ins) && /Total Net Profit YTD \(Januari–Oktober 2026\)/.test(ins) && /periode YTD diagram ini/.test(ins) && /Standar belum ditetapkan/.test(v.insight) && /lebih tinggi lebih baik/.test(v.meta), nb(v.insight).slice(0, 160));
  if (SHOTS) { await p.locator(D3).scrollIntoViewIfNeeded(); await p.locator(D3).screenshot({ path: path.join(SHOTS, 'AFTER-01-diagram03-ytd.png') }); await p.click(D3 + ' .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, 'AFTER-02-diagram03-detail.png') }); await ev(() => OPX.closeModal()); await p.screenshot({ path: path.join(SHOTS, 'AFTER-03-pnl-page.png'), fullPage: true }); }

  /* T11 komponen lain & filter global tidak berubah (vs main) */
  const fBad = [];
  for (const k of Object.keys(FILTERS)) { await setF(k); const s = await pageSnap(), b = BL.filters[k]; for (const c of ['profit-contribution', 'profit-outlet', 'expense-outlet']) if (hash(await detailOf(c)) !== b.details[c]) fBad.push(k + ':detail-' + c); if (!same(s.kpi, b.kpi) || !same(s.others, b.others) || s.filters !== b.filters || !same(s.ui, b.ui)) fBad.push(k + ':' + ['kpi', 'tables', 'others', 'filters', 'ui'].filter(x => !same(s[x], b[x])).join('/')); }
  ok('T11 Oktober, Oktober·Ubud Center, Jan–Okt, September: KPI, Diagram 01, Diagram 02 (label NP-008), Diagram 04, tabel, Detail & filter global identik dengan main; filter global tidak diubah', fBad.length === 0, fBad.join(' '));
  const ul = await ev(() => document.querySelectorAll('#opx-root [data-chart-id="profit-outlet"] .an-data-label').length);
  await setF('oktAll'); const ul2 = await ev(() => document.querySelectorAll('#opx-root [data-chart-id="profit-outlet"] .an-data-label').length);
  ok('T12 NP-008 tetap: Diagram 02 punya 12 label data (semua outlet)', ul2 === 12, ul + '/' + ul2);

  /* T13–T19 fixture & periode */
  const NP = { CTR: [29, 31, 28, 34, 36, 32, 39, 43, 40, 37.1], SHT: [23, 26, 29, 27, 32, 35, 38, 36, 41, 39.3], TRL: [18, 21, 24, 28, 26, 30, 33, 38, 39, 41.2], BSM: [15, 19, 22, 24, 29, 31, 35, 39, 41, 43.2] };
  const spec = {}; OUT.forEach(o => { spec[o] = {}; NP[o].forEach((x, i) => { spec[o]['2026-' + String(i + 1).padStart(2, '0')] = Math.round(x * 1e6); }); });
  const f1 = await withLedger(spec, '2026-10-31', view);
  ok('T13 Fixture NP 5.17: 40 titik sesuai tabel, YTD 349,1 / 326,3 / 298,2 / 298,2 jt, Okt total 160,8 jt, total model Rp 1.271.800.000 (tanpa kotak total)', f1.series.every((s, i) => same(s.pts.map(x => x.v), NP[OUT[i]].map(x => Math.round(x * 1e6)))) && same(f1.items.map(i => nb(i.v)), [349.1, 326.3, 298.2, 298.2].map(x => money(Math.round(x * 1e6)))) && f1.total.v === 1271800000 && !f1.totalBox && nb(f1.chips[4]) === 'Total bulan ini Rp 160,8 jt', f1.items.map(i => i.v).join(' / ') + ' → ' + f1.total.v);
  if (SHOTS) await withLedger(spec, '2026-10-31', async () => { await p.locator(D3).scrollIntoViewIfNeeded(); await p.locator(D3).screenshot({ path: path.join(SHOTS, 'AFTER-04-fixture-np-5-17.png') }); });
  const f2 = await withLedger({ CTR: { '2026-01': 10e6, '2026-02': -3e6, '2026-03': 5e6 } }, '2026-03-31', view);
  const s2 = f2.series.find(s => s.o === 'Ubud Center');
  ok('T14 Negatif: 10 → −3 → 5 jt; titik Feb di bawah garis Rp 0; YTD Rp 12.000.000; warna outlet tetap', s2 && same(s2.pts.map(x => x.v), [10e6, -3e6, 5e6]) && f2.zeroY !== null && s2.pts[1].cy > f2.zeroY && f2.baseline && nb(f2.items.find(i => i.o === 'Ubud Center').v) === money(12e6) && s2.pts.every(x => x.fill === '#075322'), s2 && s2.pts.map(x => x.cy + '').join(','));
  if (SHOTS) await withLedger({ CTR: { '2026-01': 10e6, '2026-02': -3e6, '2026-03': 5e6 }, SHT: { '2026-01': 8e6, '2026-03': 6e6 }, TRL: { '2026-01': 0, '2026-02': 0, '2026-03': 0 } }, '2026-03-31', async () => { await p.locator(D3).scrollIntoViewIfNeeded(); await p.locator(D3).screenshot({ path: path.join(SHOTS, 'AFTER-05-fixture-negative-zero-missing.png') }); });
  const f3 = await withLedger({ CTR: { '2026-01': 0, '2026-02': 0 } }, '2026-02-28', view);
  ok('T15 Nol terkonfirmasi: titik di Rp 0 (bukan "belum tersedia"), YTD Rp 0', f3.series.find(s => s.o === 'Ubud Center').pts.length === 2 && f3.series.find(s => s.o === 'Ubud Center').pts.every(x => x.v === 0 && Math.abs(x.cy - f3.zeroY) < 0.6) && nb(f3.items.find(i => i.o === 'Ubud Center').v) === 'Rp 0', JSON.stringify(f3.items[0]));
  const f4 = await withLedger({ CTR: { '2026-01': 10e6, '2026-02': null, '2026-03': 5e6 }, SHT: { '2026-01': 1e6, '2026-02': 1e6, '2026-03': 1e6 }, TRL: { '2026-01': 1e6, '2026-02': 1e6, '2026-03': 1e6 }, BSM: { '2026-01': 1e6, '2026-02': 1e6, '2026-03': 1e6 } }, '2026-03-31', async () => { const x = await view(); await p.click(D3 + ' .an-chart-head [data-act="analytics-detail"]'); await p.waitForTimeout(150); x.det = nb(await ev(() => document.querySelector('.modal').innerText)); await ev(() => OPX.closeModal()); return x; });
  const s4 = f4.series.find(s => s.o === 'Ubud Center'), i4 = f4.items.find(i => i.o === 'Ubud Center');
  ok('T16 Data hilang (Feb Ubud): tidak ada titik/nol, garis tidak menyambung, ringkasan "Belum lengkap · 2 dari 3 bulan" Rp 15.000.000, total model ditandai belum lengkap, Detail "Belum tersedia"', same(s4.pts.map(x => x.m), ['2026-01', '2026-03']) && s4.lines === 0 && nb(i4.v) === money(15e6) && i4.inc && /Belum lengkap · 2 dari 3 bulan/.test(i4.d) && f4.total.inc && !f4.totalBox && /Februari 2026\tBelum tersedia/.test(f4.det) && !/Februari 2026\tRp 0/.test(f4.det), i4.d + ' · total inc ' + f4.total.inc);
  /* periode: cutoff menentukan tahun & bulan terakhir (D1/D2), tanpa data masa depan */
  const pBad = [];
  for (const [f, t, n, lbl] of [['2026-01-01', '2026-01-31', 1, 'Januari 2026'], ['2026-03-01', '2026-03-31', 3, 'Januari–Maret 2026'], ['2026-06-01', '2026-06-30', 6, 'Januari–Juni 2026'], ['2026-07-01', '2026-10-31', 10, 'Januari–Oktober 2026']]) {
    await setP(f, t, 'all'); const x = await view(); const r = await recompute(t.slice(0, 4) + '-01-01', t);
    if (x.months.length !== n || !x.period.includes(lbl) || x.series.some((s, i) => s.pts.length !== n || s.pts.some(pt => Math.abs(pt.v - Math.round(r[OUT[i]][pt.m] * 100) / 100) > 0.01))) pBad.push(t + ':' + x.months.length + ' ' + x.period);
  }
  ok('T17 Cutoff Jan / Mar / Jun / Okt (dari tanggal apa pun): Diagram 03 = Jan → bulan cutoff tahun yang sama; nilai = hitung ulang', pBad.length === 0, pBad.join(' '));
  await setP('2026-12-01', '2026-12-31', 'all'); const dec = await view();
  ok('T18 Desember 2026: 12 bulan; Nov–Des belum ada ledger → tidak ada titik, ringkasan & total "belum lengkap" (tidak diisi nol)', dec.months.length === 12 && dec.series.every(s => s.pts.length === 10) && dec.items.every(i => i.inc && /10 dari 12 bulan/.test(i.d)) && dec.total.inc && !dec.totalBox, dec.items[0].d);
  await setP('2026-12-15', '2027-02-28', 'all'); const y27 = await view(); const k27 = await ev(() => OPX.analytics.model('pnl').cards.map(c => c.value));
  ok('T19 Filter lintas tahun 15 Des 2026 – 28 Feb 2027: tahun laporan = 2027 (Jan–Feb 2027), tanpa data 2026; tidak ada ledger → periode tetap tampil + empty state existing', nb(y27.period).includes('Januari–Februari 2027') && y27.empty && y27.series.length === 0 && await ev(() => { const y = OPX.analytics.profitYtd(); return y.year === '2027' && y.months.length === 2 && y.recordCount === 0 && y.total === null; }), JSON.stringify(k27));
  await setP('2026-10-01', '2026-10-15', 'all'); const part = await view();
  ok('T20 Cutoff tengah bulan 15 Okt: periode "1 Januari–15 Oktober 2026", tanda cutoff, Okt belum tersedia (ledger akhir bulan), YTD Jan–Sep ditandai belum lengkap', nb(part.period).includes('1 Januari 2026–15 Oktober 2026') && /Cutoff 2026-10-15/.test(part.period) && part.series.every(s => s.pts.length === 9) && /belum tutup buku/.test(part.note) && part.items.every(i => i.inc && /9 dari 10 bulan/.test(i.d)) && part.total.inc && !part.totalBox, part.period + ' · ' + part.note);

  /* T21 filter outlet, T22 akses 35 akun */
  await setP('2026-10-01', '2026-10-31', 'CTR'); const one = await view();
  ok('T21 Filter outlet Ubud Center: 1 garis + 1 ringkasan, total model = YTD Ubud Center (scope Ubud Center), tanpa kotak total', one.series.length === 1 && one.items.length === 1 && one.total.scope === 'Ubud Center' && one.total.v === ytd[0] && !one.totalBox && nb(one.period).includes('| Ubud Center'), one.total.scope + ' ' + one.total.v);
  const accBad = [];
  for (const [id, b] of Object.entries(BL.access)) {
    await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render());
    const a = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const c = can ? OPX.analytics.model('pnl').charts.find(x => x.id === 'profit-trend') : null; return { can, outletId: OPX.state.outletId, d3: c ? c.ytd.outlets.filter(o => o.available).map(o => o.id).sort() : [], recs: c ? c.ytd.recordCount : 0, cards: document.querySelectorAll('#opx-root .an-chart-card:not([data-chart-id="profit-margin"])').length, lines: document.querySelectorAll('#opx-root [data-chart-id="profit-trend"] .an-ytd-series').length }; });
    if (a.can !== b.can || a.outletId !== b.outletId || a.cards !== b.cards || !same(a.d3, b.ytdOutlets) || a.recs !== b.ytdRecords || a.lines !== b.ytdOutlets.length) accBad.push(id + ':' + JSON.stringify(a));
  }
  ok(`T22 ${Object.keys(BL.access).length} akun: akses P&L & scope sama dengan main; data historis Diagram 03 hanya outlet dalam akses (Supervisor 1 garis, 10 ledger)`, accBad.length === 0, accBad.slice(0, 3).join(' '));
  await as('spv-BSM'); await setP('2026-10-01', '2026-10-31', 'BSM'); const spv = await view();
  ok('T23 Supervisor Bisma: 1 garis Bisma warna hijau muda #b3c567 (terikat outlet), total model scope Bisma, tanpa kotak total', spv.series.length === 1 && spv.series[0].o === 'Bisma' && spv.series[0].stroke === '#b3c567' && spv.total.scope === 'Bisma' && !spv.totalBox, spv.series.map(s => s.o + s.stroke).join());

  /* T24 diagram lain di seluruh dashboard */
  await as('mgr-eni'); await setF('oktAll');
  const ac = await allCharts(), acBad = Object.entries(BL.allCharts).filter(([d, l]) => !same(noBpD02(ac[d]), noBpD02(l))).map(([d]) => d);
  ok(`T24 Semua diagram lain di ${Object.keys(BL.allCharts).length} dashboard identik dengan main; varian YTD hanya di Diagram 03 P&L`, acBad.length === 0 && same(Object.keys(ac), Object.keys(BL.allCharts)), acBad.join(','));
  let ytdElsewhere = 0; for (const d of Object.keys(BL.allCharts)) { await go('op-analytics-' + d); await ev(() => OPX.render()); ytdElsewhere += await ev(() => [...document.querySelectorAll('#opx-root .an-ytd-plot,#opx-root .an-ytd-summary')].filter(x => !x.closest('[data-chart-id="profit-trend"]')).length); }
  ok('T25 Tidak ada grafik garis lain yang memakai varian YTD', ytdElsewhere === 0);

  /* T26 EN, T27 responsive */
  await setF('oktAll'); await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await view();
  ok('T26 Mode EN: 4 garis, ringkasan tetap, total model tetap, tanpa kotak total', en && en.series.length === 4 && en.items.length === 4 && en.total.v === tot && !en.totalBox, en && en.total.v);
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(150);
    const x = await view(), r = await ev(sel => { const c = document.querySelector(sel), d2 = document.querySelector('#opx-root [data-chart-id="profit-outlet"]'); const cut = [...c.querySelectorAll('.an-ytd-item strong,.an-ytd-chip')].some(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > c.getBoundingClientRect().right + 1); return { below: c.getBoundingClientRect().top >= d2.getBoundingClientRect().bottom - 1, cut, over: document.documentElement.scrollWidth > innerWidth + 1 }; }, D3);
    if (x.series.length !== 4 || geo(x).length || !r.below || r.cut || r.over) resp.push(n + ':' + JSON.stringify({ g: geo(x), ...r }));
    out.push({ name: `info ${n}`, ok: true, info: `tinggi label ≈ ${Math.min(...x.labels.map(l => l.box.b - l.box.t)).toFixed(1)} px` });
    if (SHOTS && (w === 390 || w === 1024)) { await p.locator(D3).scrollIntoViewIfNeeded(); await p.locator(D3).screenshot({ path: path.join(SHOTS, `AFTER-06-${n}.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T27 Laptop, tablet & mobile 390: Diagram 03 di bawah Diagram 01/02, label tidak bertumpuk, nilai ringkasan tidak terpotong, tanpa scroll horizontal', resp.length === 0, resp.join(' '));
  ok('T28 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const real = out.filter(x => !/^info /.test(x.name));
  fs.writeFileSync(path.join(__dirname, 'op-pnl-ytd-trend-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: real.length - fail, fail, out }, null, 2));
  console.log(`\n${real.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
