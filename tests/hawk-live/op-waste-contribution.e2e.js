/* HAWK Operational · NP-HAWK-OP-DASHBOARD-007 Diagram 04 Waste Contribution by Outlet (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-waste-contribution.e2e.js
   Baseline kartu, Diagram 01–03, tabel dan akses diambil dari main c8d59fc (audit Phase 1, 29 Nov 2026). DATA DEMO / SIMULASI.
   NP-HAWK-OP-DASHBOARD-016 (20 Des 2026): kedua tabel pendukung diganti per outlet + bulan; T19 kini membandingkan baris tabel lama yang dibangun ulang
   dari record yang sama (bukti sumber/rumus tidak berubah), bukan tampilan tabel. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-waste-contribution-baseline.json'), 'utf8'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FILTERS = { oktAll: ['2026-10-01', '2026-10-31', 'all'], oktCTR: ['2026-10-01', '2026-10-31', 'CTR'], janOkt: ['2026-01-01', '2026-10-31', 'all'], sep: ['2026-09-01', '2026-09-30', 'all'] };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); };
  const setF = async (k) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.state.outletId = o; }, FILTERS[k]); await go('op-analytics-waste'); await ev(() => OPX.render()); await p.waitForTimeout(150); };
  const D4 = '#opx-root [data-chart-id="waste-contribution"]';
  const d4 = () => p.locator(D4);
  const nb = x => JSON.parse(JSON.stringify(x).replace(/\u00a0/g, ' '));
  const view = async () => nb(await ev(sel => { const c = document.querySelector(sel); if (!c) return null; return { idx: c.querySelector('.an-widget-index')?.textContent, title: c.querySelector('h3')?.textContent, svg: [...c.querySelectorAll('svg text')].map(t => t.textContent), rows: [...c.querySelectorAll('.an-donut-row')].map(r => ({ o: r.querySelector('span').textContent, pct: r.querySelector('strong').textContent, val: r.querySelector('small').textContent, color: r.querySelector('i').style.background })), slices: c.querySelectorAll('svg circle[stroke-dasharray]').length, tips: [...c.querySelectorAll('svg circle title')].map(t => t.textContent), meta: c.querySelector('.an-chart-meta')?.textContent || '', text: c.innerText }; }, D4));
  const modalText = () => ev(() => document.querySelector('.modal')?.innerText || '');
  const closeModal = () => ev(() => OPX.closeModal && OPX.closeModal());
  /* Fixture: catatan waste demo diganti sementara di halaman, lalu dikembalikan. */
  const withFixture = async (rows, fn = 'model') => nb(await ev(([rows, fn]) => {
    const st = OPX.analytics.ensure(), keep = st.records; const tpl = keep.find(r => r.group === 'waste' && r.status === 'verified');
    st.records = keep.filter(r => r.group !== 'waste').concat(rows.map((x, i) => ({ ...tpl, id: 'FX-W-' + i, outlet: x.outlet, date: x.date || '2026-10-10', status: x.status || 'verified', createdAt: '2026-10-10T08:00', values: { ...tpl.values, kind: x.kind || 'Waste', category: x.category || 'BHP', quantity: x.q === undefined ? 1 : x.q, unitCost: x.cost } })));
    try { const m = OPX.analytics.model('waste'), c = m.charts.find(x => x.id === 'waste-contribution'); OPX.render(); const el = document.querySelector('#opx-root [data-chart-id="waste-contribution"]'); return { cats: c.categories, vals: c.series[0].values, total: m.cards[0].value, focus: c.insight.focus, rows: el ? [...el.querySelectorAll('.an-donut-row')].map(r => [r.querySelector('span').textContent, r.querySelector('strong').textContent, r.querySelector('small').textContent]) : [], center: el ? [...el.querySelectorAll('svg text')].map(t => t.textContent) : [], slices: el ? [...el.querySelectorAll('svg circle[stroke-dasharray]')].filter(x => parseFloat(x.getAttribute('stroke-dasharray')) > 0).length : 0, empty: el ? (el.querySelector('.an-empty-chart')?.innerText || '') : 'NOCARD' }; }
    finally { st.records = keep; OPX.render(); }
  }, [rows, fn]));

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setF('oktAll');

  /* T01–T05 tampilan Okt 2026 */
  const m = await ev(() => { const x = OPX.analytics.model('waste'); const r = OPX.analytics.records('waste').filter(y => y.values.kind === 'Waste'); const by = {}; r.forEach(y => { by[y.outlet] = (by[y.outlet] || 0) + Number(y.values.quantity) * Number(y.values.unitCost); }); return { ids: x.charts.map(c => c.id), c: x.charts[3], card: x.cards[0].value, recount: OPX.outlets.map(o => by[o.id] || 0), labels: OPX.outlets.map(o => o.short) }; });
  ok('T01 Diagram 04 "Waste Contribution by Outlet" (donut) ditambahkan sebagai diagram ke-4, Diagram 01–03 tetap urutannya', same(m.ids.slice(0, 4), ['waste-trend', 'waste-ytd', 'accuracy-outlet', 'waste-contribution']) /* NP-017: Diagram 05/06 sesudahnya */ && m.c.type === 'donut' && m.c.title === 'Waste Contribution by Outlet' && m.c.width === 'half', m.ids.join(','));
  ok('T02 Nilai per outlet = hitung ulang independen (quantity × Nilai satuan referensi, BHP + Retail, Verified); total = kartu Total waste', same(m.c.categories, m.labels) && same(m.c.series[0].values, m.recount) && m.recount.reduce((a, b) => a + b, 0) === m.card && m.card === BL.filters.oktAll.cards[0].value, JSON.stringify(m.c.series[0].values) + ' = ' + m.card);
  const v = await view();
  ok('T03 Tengah donut: TOTAL WASTE / nominal penuh / BHP + Retail', v && same(v.svg, ['TOTAL WASTE', 'Rp 2.250.000', 'BHP + Retail']) && /04/.test(v.idx), v && v.svg.join(' | '));
  ok('T04 Legend: warna, outlet, % dan nilai gabungan (palet existing); persentase dihitung', v.rows.length === 4 && same(v.rows.map(r => r.o), ['Ubud Center', 'Shanti', 'Triloka', 'Bisma']) && same(v.rows.map(r => r.pct), ['26,7%', '26,7%', '20%', '26,7%']) && same(v.rows.map(r => r.val), ['Rp 600.000', 'Rp 600.000', 'Rp 450.000', 'Rp 600.000']) && same(v.rows.map(r => r.color), ['rgb(7, 83, 34)', 'rgb(228, 162, 80)', 'rgb(184, 68, 66)', 'rgb(179, 197, 103)']), JSON.stringify(v.rows.map(r => [r.o, r.pct])));
  ok('T05 Tooltip irisan: outlet, nilai gabungan, %; footer "Komposisi · tanpa penilaian baik/buruk"', v.slices === 4 && v.tips[0] === 'Ubud Center: Rp 600.000 (26,7%)' && /Komposisi · tanpa penilaian baik\/buruk/.test(v.meta), v.tips[0]);
  ok('T06 Tidak ada nilai/persentase BHP atau Retail terpisah di Diagram 04, tanpa panel breakdown, tabel atau kartu baru', !/Waste BHP|Waste retail|Retail\s*:|BHP\s*:|Breakdown/i.test(v.text.replace('BHP + Retail', '')) && await ev(() => document.querySelectorAll('#opx-root .an-kpi').length) === BL.filters.oktAll.cards.length && await ev(() => document.querySelectorAll('#opx-root .an-report-main table').length) === BL.filters.oktAll.tablesHTML.length);
  await d4().scrollIntoViewIfNeeded(); if (SHOTS) { await p.screenshot({ path: path.join(SHOTS, 'AFTER-01-dashboard-desktop.png') }); await d4().screenshot({ path: path.join(SHOTS, 'AFTER-02-diagram04.png') }); }
  const pos = await ev(sel => { const a = document.querySelector('#opx-root [data-chart-id="accuracy-outlet"]').getBoundingClientRect(), b = document.querySelector(sel).getBoundingClientRect(); return { right: b.left > a.right - 1, sameRow: Math.abs(a.top - b.top) < 2 }; }, D4);
  ok('T07 Desktop: Diagram 04 berada di kanan Diagram 03 (baris sama)', pos.right && pos.sameRow, JSON.stringify(pos));

  /* T08–T15 perhitungan (fixture terpisah dari data demo) */
  const f1 = await withFixture([{ outlet: 'CTR', cost: 800000 }, { outlet: 'SHT', cost: 500000 }, { outlet: 'TRL', cost: 400000 }, { outlet: 'BSM', cost: 300000 }]);
  ok('T08 Fixture NP 800/500/400/300 rb → total Rp 2.000.000; 40% / 25% / 20% / 15%', same(f1.vals, [800000, 500000, 400000, 300000]) && f1.total === 2000000 && same(f1.rows.map(r => r[1]), ['40%', '25%', '20%', '15%']) && f1.center[1] === 'Rp 2.000.000', JSON.stringify(f1.rows));
  ok('T09 Insight berbasis data: terbesar Ubud Center (40%), terkecil Bisma (15%), total & cakupan, tanpa grading', /Total waste BHP \+ Retail Rp\s?2\.000\.000 untuk semua outlet dalam akses Anda/.test(f1.focus) && /terbesar Ubud Center \(Rp\s?800\.000, 40%\)/.test(f1.focus) && /terkecil Bisma \(Rp\s?300\.000, 15%\)/.test(f1.focus) && !/baik|buruk|grade|grading/i.test(f1.focus.replace('bukan penilaian kinerja', '')), f1.focus);
  const f2 = await withFixture([{ outlet: 'CTR', cost: 800000 }, { outlet: 'SHT', cost: 500000 }]);
  ok('T10 Dua outlet bernilai (800/500 rb) → 61,5% / 38,5% (61,54/38,46); outlet nol tampil 0% tanpa irisan', same(f2.vals, [800000, 500000, 0, 0]) && f2.rows[0][1] === '61,5%' && f2.rows[1][1] === '38,5%' && f2.rows[2][1] === '0%' && f2.rows[3][1] === '0%' && f2.slices === 2 && Math.abs(800 / 1300 * 100 - 61.54) < 0.01, JSON.stringify(f2.rows));
  const fB = await withFixture([{ outlet: 'CTR', cost: 100000, category: 'BHP' }, { outlet: 'SHT', cost: 300000, category: 'BHP' }]), fR = await withFixture([{ outlet: 'CTR', cost: 100000, category: 'Retail' }, { outlet: 'SHT', cost: 300000, category: 'Retail' }]);
  ok('T11 Hanya BHP atau hanya Retail tetap dihitung (25% / 75%)', same(fB.vals, [100000, 300000, 0, 0]) && same(fR.vals, [100000, 300000, 0, 0]) && fB.rows[0][1] === '25%' && fR.rows[1][1] === '75%');
  const fZ = await withFixture([{ outlet: 'CTR', cost: 0 }, { outlet: 'SHT', cost: 0, q: 0 }]);
  ok('T12 Semua nol → pesan existing "Total nol", tanpa NaN', /Total nol/.test(fZ.empty) && !/NaN|Infinity/.test(JSON.stringify(fZ)), fZ.empty.slice(0, 60));
  const fS = await withFixture([{ outlet: 'CTR', cost: 100000 }, { outlet: 'SHT', cost: 900000, status: 'submitted' }, { outlet: 'TRL', cost: 900000, status: 'rejected' }, { outlet: 'BSM', cost: 50000, kind: 'Stock opname' }]);
  ok('T13 Submitted/Rejected dan Stock opname tidak dihitung (hanya Waste Verified)', same(fS.vals, [100000, 0, 0, 0]) && fS.total === 100000, JSON.stringify(fS.vals));
  const fD = await withFixture([{ outlet: 'CTR', cost: 100000, date: '2026-10-01' }, { outlet: 'SHT', cost: 200000, date: '2026-10-31' }, { outlet: 'TRL', cost: 999000, date: '2026-09-30' }, { outlet: 'BSM', cost: 999000, date: '2026-11-01' }]);
  ok('T14 Batas tanggal: 1 dan 31 Okt masuk, 30 Sep dan 1 Nov tidak', same(fD.vals, [100000, 200000, 0, 0]), JSON.stringify(fD.vals));
  const fN = await ev(() => { const st = OPX.analytics.ensure(), keep = st.records, tpl = keep.find(r => r.group === 'waste' && r.status === 'verified'); OPX.outlets.push({ id: 'FXN', short: 'Outlet Baru', name: 'Outlet Baru (fixture)' }); st.records = keep.filter(r => r.group !== 'waste').concat([{ ...tpl, id: 'FX-N1', outlet: 'CTR', date: '2026-10-10', values: { ...tpl.values, kind: 'Waste', quantity: 1, unitCost: 300000 } }, { ...tpl, id: 'FX-N2', outlet: 'FXN', date: '2026-10-10', values: { ...tpl.values, kind: 'Waste', quantity: 1, unitCost: 100000 } }]); try { const c = OPX.analytics.model('waste').charts.find(x => x.id === 'waste-contribution'); return { cats: c.categories, vals: c.series[0].values }; } finally { st.records = keep; OPX.outlets.pop(); OPX.render(); } });
  ok('T15 Outlet baru dari master outlet tampil otomatis (tidak di-hardcode)', fN.cats.includes('Outlet Baru') && fN.vals[fN.cats.indexOf('Outlet Baru')] === 100000, JSON.stringify(fN));

  /* T16–T18 Detail, Insight, Lihat standar */
  await setF('oktAll');
  await d4().locator('.an-visual-button').click(); await p.waitForTimeout(250);
  const dt = await modalText();
  ok('T16 Detail standar: nilai gabungan per outlet saja (tanpa kolom BHP/Retail)', /Ubud Center/.test(dt) && /Triloka/.test(dt) && /450\.000/.test(dt) && !/Waste BHP|Waste retail|\bRetail\b(?! *$)/.test(dt.replace('BHP + Retail', '')) && /Telusuri data sumber/.test(dt), dt.slice(0, 160).replace(/\n/g, ' '));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'AFTER-03-detail.png') });
  await closeModal();
  await d4().locator('[data-act="analytics-insight"]').first().click(); await p.waitForTimeout(250);
  const ins = await modalText();
  ok('T17 Insight Diagram 04: total, outlet terbesar & terkecil dari data, cakupan filter', /Total waste BHP \+ Retail Rp\s?2\.250\.000/.test(ins) && /Ubud Center, Shanti, Bisma \(Rp\s?600\.000, 26,7% masing-masing\)/.test(ins) && /terkecil Triloka \(Rp\s?450\.000, 20%\)/.test(ins), (ins.match(/Total waste BHP[^\n]*/) || [''])[0]);
  await closeModal(); await go('op-analytics-waste');
  await d4().locator('[data-act="analytics-standard"]').first().click(); await p.waitForTimeout(250);
  ok('T18 Lihat standar Diagram 04 terbuka (mekanisme existing)', /Standar/i.test(await modalText()));
  await closeModal();

  /* T19–T21 filter & bagian lain identik dengan main */
  const regress = [];
  for (const k of Object.keys(FILTERS)) {
    await setF(k);
    const x = await ev(() => { const m = OPX.analytics.model('waste'); const cards = [...document.querySelectorAll('#opx-root .an-chart-card')].map(c => c.innerText); /* NP-016: kedua tabel pendukung sengaja diganti (per outlet + bulan). Baris tabel lama dibangun ulang dari record yang sama dengan rumus lama untuk membuktikan sumber, valuasi & rumus accuracy tidak berubah. */ const A = OPX.analytics, r = A.records('waste', true), waste = r.filter(x => x.values.kind === 'Waste'), stock = r.filter(x => x.values.kind === 'Stock opname'), sales = A.records('revenue'), v = (x, k) => Number(x.values[k]) || 0, val = rr => rr.reduce((a, x) => a + v(x, 'quantity') * v(x, 'unitCost'), 0), sum = (rr, f) => rr.reduce((a, x) => a + f(x), 0), pct = (n, d) => d > 0 ? n / d * 100 : null; const months = [...new Set(waste.map(x => x.date.slice(0, 7)))].sort(), sm = [...new Set(stock.map(x => x.date.slice(0, 7)))].sort(); const legacy = r.length ? [months.map(month => ({ month, service: sales.length ? sum(sales.filter(x => x.date.startsWith(month) && x.values.category === 'Service'), x => v(x, 'amount')) : null, bhp: val(waste.filter(x => x.date.startsWith(month) && x.values.category === 'BHP')), retail: sales.length ? sum(sales.filter(x => x.date.startsWith(month) && x.values.category === 'Retail'), x => v(x, 'amount')) : null, retailWaste: val(waste.filter(x => x.date.startsWith(month) && x.values.category === 'Retail')) })), sm.map(month => { const rr = stock.filter(x => x.date.startsWith(month)), matched = rr.filter(x => v(x, 'systemQty') === v(x, 'countedQty')).length; return { month, target: null, accuracy: pct(matched, rr.length), matched, checked: rr.length }; })] : [[], []]; return { cards: m.cards, charts: m.charts, table: m.table, legacy, chartHTML: cards, kpiHTML: document.querySelector('#opx-root .an-kpis, #opx-root .an-kpi-grid')?.innerText || [...document.querySelectorAll('#opx-root .an-kpi')].map(y => y.innerText).join('|'), tablesHTML: [...document.querySelectorAll('#opx-root .an-report-main table')].map(t => t.innerText) }; });
    const b = BL.filters[k];
    if (!same(x.cards, b.cards)) regress.push(k + ':cards'); if (!same(x.charts.slice(0, 3), b.charts)) regress.push(k + ':charts');
    if (!same(x.table, b.table) || !same(x.legacy, b.tables.map(t => t.rows))) regress.push(k + ':tables'); /* NP-016: tablesHTML tidak dibandingkan lagi (tampilan tabel diganti NP-016) */
    if (x.kpiHTML !== b.kpiHTML || !same(x.chartHTML.slice(0, 3), b.chartHTML)) regress.push(k + ':dom');
    const c4 = x.charts[3], tot = c4 ? c4.series[0].values.reduce((a, y) => a + y, 0) : null;
    if (b.cards[0].value !== null && tot !== b.cards[0].value) regress.push(k + ':total ' + tot + '≠' + b.cards[0].value);
    if (k === 'oktCTR' && !same(c4.series[0].values, [600000])) regress.push('CTR ' + JSON.stringify(c4.series[0].values));
    if (k === 'sep' && /NaN|Infinity|undefined/.test(x.chartHTML[3] || '')) regress.push('sep NaN');
  }
  ok('T19 Filter Okt semua / CTR / Jan–Okt / Sep: kartu, Diagram 01–03, kedua tabel dan teks tampilan identik dengan main', !regress.some(r => /cards|charts|tables|dom/.test(r)), regress.join(' '));
  ok('T20 Total Diagram 04 = kartu Total waste di keempat filter (Okt 2.250.000 · CTR 600.000 · Jan–Okt 21.082.500 · Sep 2.200.500)', !regress.some(r => /total|CTR|NaN/.test(r)) && BL.filters.janOkt.cards[0].value === 21082500 && BL.filters.sep.cards[0].value === 2200500, regress.join(' '));
  await setF('janOkt');
  const jo = await view();
  ok('T21 Jan–Okt: nominal penuh Rp 21.082.500 muat di tengah donut', jo.svg[1] === 'Rp 21.082.500' && await ev(sel => { const c = document.querySelector(sel); const t = c.querySelectorAll('svg text')[1].getBBox(); return t.width < 103; }, D4), jo.svg.join(' | '));
  if (SHOTS) { await d4().scrollIntoViewIfNeeded(); await d4().screenshot({ path: path.join(SHOTS, 'AFTER-04-diagram04-jan-okt.png') }); }

  /* T22 akses 35 akun */
  const accBad = [];
  for (const [id, b] of Object.entries(BL.access)) {
    await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-waste'); await ev(() => OPX.render());
    const a = await ev(() => { const can = OPX.analytics.canViewDashboard('waste'); const r = can ? OPX.analytics.records('waste') : []; const m = can ? OPX.analytics.model('waste') : null; const c4 = m ? m.charts.find(x => x.id === 'waste-contribution') : null; return { can, records: r.length, outlets: [...new Set(r.map(x => x.outlet))].sort(), totalWaste: m ? m.cards[0].value : null, charts: document.querySelectorAll('#opx-root .an-chart-card:not(.an-trend-card)').length /* NP-017: Diagram 05/06 tidak dihitung */, outletId: OPX.state.outletId, d4: c4 ? c4.series[0].values.reduce((x, y) => x + y, 0) : null, d4cats: c4 ? c4.categories : [] }; });
    const expCharts = b.charts ? b.charts + 1 : 0;
    if (a.can !== b.can || a.records !== b.records || !same(a.outlets, b.outlets) || a.totalWaste !== b.totalWaste || a.outletId !== b.outletId || a.charts !== expCharts || (b.totalWaste !== null && a.d4 !== b.totalWaste) || (b.can && b.outlets.length === 1 && !same(a.d4cats.length, 1))) accBad.push(id + ':' + JSON.stringify(a));
  }
  ok('T22 35 akun: akses, scope outlet, catatan dan Total waste sama dengan main; Diagram 04 hanya outlet dalam scope dan total = kartu', accBad.length === 0, accBad.slice(0, 3).join(' '));

  /* T23 EN, T24 responsive */
  await as('mgr-eni'); await setF('oktAll');
  await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await view();
  ok('T23 Mode EN: Diagram 04 tampil dengan 4 outlet dan nominal penuh', en && en.rows.length === 4 && en.svg.includes('Rp 2.250.000'), en && en.svg.join(' | '));
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-waste');
    const r = await ev(sel => { const c = document.querySelector(sel), d3 = document.querySelector('#opx-root [data-chart-id="accuracy-outlet"]'); const rows = [...c.querySelectorAll('.an-donut-row')]; const vis = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; }; const a = d3.getBoundingClientRect(), b = c.getBoundingClientRect(); return { rows: rows.length, txt: rows.every(x => vis(x.querySelector('strong')) && vis(x.querySelector('small'))), detail: vis(c.querySelector('[data-act="analytics-detail"]')), after: b.top >= a.top - 1 && (b.left > a.right - 1 || b.top >= a.bottom - 1), over: document.documentElement.scrollWidth > innerWidth + 1 }; }, D4);
    if (r.rows !== 4 || !r.txt || !r.detail || !r.after || r.over) resp.push(n + ':' + JSON.stringify(r));
    if (SHOTS && (w === 390 || w === 1024)) { await d4().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `AFTER-05-${n}.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T24 Laptop, tablet & mobile: Diagram 04 setelah/di kanan Diagram 03, legend terlihat, Detail dapat diklik, tanpa scroll horizontal', resp.length === 0, resp.join(' '));

  ok('T25 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-waste-contribution-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
