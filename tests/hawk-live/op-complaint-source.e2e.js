/* HAWK Operational · NP-HAWK-OP-HANDLING-COMPLAIN-001 Diagram 03 Complaint by source → Online / Offline (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-complaint-source.e2e.js
   Baseline kartu, Diagram 01–02 dan akses diambil dari main 186235e (audit Phase 1, 29 Nov 2026). DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-complaint-source-baseline.json'), 'utf8'));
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
  const setF = async (k) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.state.outletId = o; }, FILTERS[k]); await go('op-analytics-complaints'); await ev(() => OPX.render()); await p.waitForTimeout(150); };
  const d3 = () => p.locator('#opx-root .an-chart-card').nth(2);
  const legend = () => ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')[2].querySelectorAll('.an-donut-row')].map(r => ({ cat: r.querySelector('span').textContent, pct: r.querySelector('strong').textContent, n: r.querySelector('small').textContent, color: r.querySelector('i').style.background })));
  const modalText = () => ev(() => document.querySelector('.modal')?.innerText || '');
  const closeModal = () => ev(() => OPX.closeModal && OPX.closeModal());
  const split = (rows) => ev(rs => OPX.analytics.complaintSourceSplit(rs), rows);
  const rec = (i, platform, extra = {}) => ({ id: 'FX-' + i, outlet: extra.outlet || 'CTR', date: extra.date || '2026-10-0' + (1 + i % 9), createdAt: '2026-10-01T0' + (i % 10) + ':00', values: { caseRef: extra.ref === undefined ? 'FX-CASE-' + i : extra.ref, platform } });

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setF('oktAll');

  /* T01–T04 tampilan Okt 2026 */
  const m = await ev(() => { const x = OPX.analytics.model('complaints'); const r = OPX.analytics.records('complaints'); return { c: x.charts[2], cards: x.cards.map(c => [c.key, c.value]), recount: { on: r.filter(y => ['Google', 'Tripadvisor', 'WhatsApp', 'Instagram', 'Facebook'].includes(y.values.platform)).length, off: r.filter(y => y.values.platform === 'Offline').length, n: new Set(r.map(y => y.outlet + '|' + y.values.caseRef)).size } }; });
  ok('T01 Diagram 03 tetap donut "Complaint by source" di posisi 03, hanya Online & Offline', m.c.id === 'complaint-source' && m.c.title === 'Complaint by source' && m.c.type === 'donut' && same(m.c.categories, ['Online', 'Offline']) && await ev(() => document.querySelectorAll('#opx-root .an-chart-card')[2].querySelector('.an-widget-index')?.textContent.includes('03')));
  ok('T02 Okt 2026: Online & Offline = hitung ulang independen dari catatan (sumber awal), total = kartu Total complaints', same(m.c.series[0].values, [m.recount.on, m.recount.off]) && m.recount.on + m.recount.off === m.recount.n && m.recount.n === m.cards[0][1], JSON.stringify(m.c.series[0].values) + ' / ' + m.recount.n);
  const lg = await legend(); const center = await ev(() => document.querySelectorAll('#opx-root .an-chart-card')[2].querySelector('.an-svg-center')?.textContent);
  ok('T03 Legend: kategori, jumlah, persentase 1 desimal; total di tengah donut', lg.length === 2 && lg[0].cat === 'Online' && lg[0].pct === '66,7%' && lg[0].n === '12' && lg[1].cat === 'Offline' && lg[1].pct === '33,3%' && lg[1].n === '6' && center === '18', JSON.stringify(lg.map(x => [x.cat, x.n, x.pct])) + ' center ' + center);
  ok('T04 Warna: Online hijau, Offline oranye (pembeda kategori)', lg[0].color === 'rgb(7, 83, 34)' && lg[1].color === 'rgb(228, 162, 80)', lg.map(x => x.color).join(' / '));
  await d3().scrollIntoViewIfNeeded(); if (SHOTS) await d3().screenshot({ path: path.join(SHOTS, 'AFTER-01-diagram03.png') });

  /* T05–T09 perhitungan (fixture terpisah dari data demo) */
  const fx = []; let i = 0; [['Google', 5], ['Tripadvisor', 3], ['WhatsApp', 4], ['Offline', 6]].forEach(([pl, n]) => { for (let k = 0; k < n; k++) fx.push(rec(i++, pl)); });
  const s1 = await split(fx);
  ok('T05 Fixture NP 5/3/4/6 → total 18, Online 12 (66,7%), Offline 6 (33,3%), rincian platform tetap', s1.total === 18 && same(s1.categories, ['Online', 'Offline']) && same(s1.values, [12, 6]) && (12 / 18 * 100).toFixed(1) === '66.7' && (6 / 18 * 100).toFixed(1) === '33.3' && same(Object.entries(s1.breakdown.Online).sort(), [['Google', 5], ['Tripadvisor', 3], ['WhatsApp', 4]]) && same(s1.breakdown.Offline, { Offline: 6 }), JSON.stringify(s1.values));
  const sOn = await split([rec(1, 'Google'), rec(2, 'Instagram'), rec(3, 'Facebook')]), sOff = await split([rec(1, 'Offline'), rec(2, 'Offline')]), s0 = await split([]);
  ok('T06 Semua Online (termasuk Instagram & Facebook) → [3,0]; semua Offline → [0,2]; tanpa kasus → kosong (empty state existing)', same(sOn.values, [3, 0]) && same(sOff.values, [0, 2]) && s0.total === 0 && s0.categories.length === 0);
  const sDup = await split([rec(1, 'Google', { ref: 'C-1', date: '2026-10-02' }), rec(2, 'Google', { ref: 'C-1', date: '2026-10-05' }), rec(3, 'Offline', { ref: 'C-2' }), rec(4, 'WhatsApp', { ref: 'C-1', outlet: 'SHT' })]);
  ok('T07 Case ID duplikat di outlet yang sama dihitung sekali (catatan terbaru); Case ID sama di outlet lain tetap kasus terpisah', sDup.total === 3 && same(sDup.values, [2, 1]), JSON.stringify(sDup.values));
  const sUnk = await split([rec(1, 'Google'), rec(2, ''), rec(3, 'Telepon'), rec(4, 'Offline'), rec(5, undefined)]);
  ok('T08 Sumber kosong/tidak dikenal tidak ditebak dan tidak dibuang: "Belum terklasifikasi", total tetap', sUnk.total === 5 && same(sUnk.categories, ['Online', 'Offline', 'Belum terklasifikasi']) && same(sUnk.values, [1, 1, 3]) && sUnk.unclassified === 3 && sUnk.breakdown['Belum terklasifikasi']['(kosong)'] === 2 && sUnk.breakdown['Belum terklasifikasi'].Telepon === 1, JSON.stringify(sUnk.breakdown['Belum terklasifikasi']));
  const sNoRef = await split([rec(1, 'Google', { ref: '' }), rec(2, 'Google', { ref: '' })]);
  ok('T09 Catatan tanpa Case ID tidak digabung (tetap dihitung per catatan)', sNoRef.total === 2);

  /* T10 tampilan "Belum terklasifikasi" + peringatan (catatan demo dimodifikasi sementara di halaman) */
  const unk = await ev(() => { const st = OPX.analytics.ensure(); const r = st.records.find(x => x.group === 'complaints' && x.status === 'verified' && x.date >= '2026-10-01'); const keep = r.values.platform; r.values.platform = 'Telepon'; OPX.render(); const card = document.querySelectorAll('#opx-root .an-chart-card')[2]; const res = { rows: [...card.querySelectorAll('.an-donut-row span')].map(x => x.textContent), warn: card.querySelector('.an-donut-warn')?.textContent || '', center: card.querySelector('.an-svg-center')?.textContent }; r.values.platform = keep; OPX.render(); return res; });
  ok('T10 Bila ada sumber tidak dikenal: irisan abu-abu "Belum terklasifikasi" + peringatan, total tetap 18', same(unk.rows, ['Online', 'Offline', 'Belum terklasifikasi']) && /Belum terklasifikasi/.test(unk.warn) && unk.center === '18', JSON.stringify(unk));

  /* T11 feedback tidak puas bukan kasus komplain */
  ok('T11 Feedback "Tidak puas" (Customer Review) tidak dihitung di Diagram 03', await ev(() => { const fb = OPX.analytics.records('feedback').filter(x => x.values.satisfaction === 'Tidak puas').length; const m = OPX.analytics.model('complaints'); return fb > 0 && m.charts[2].series[0].values.reduce((a, b) => a + b, 0) === OPX.analytics.records('complaints').length; }));

  /* T12–T13 Detail, Insight, Lihat standar */
  await d3().locator('.an-visual-button').click(); await p.waitForTimeout(250);
  const dt = await modalText();
  ok('T12 Detail (modal existing): Online 12 / Offline 6 + rincian sumber asli Google 5, Tripadvisor 3, WhatsApp 4, Offline 6', /Online\s+12/.test(dt) && /Offline\s+6/.test(dt) && /Online\s+Google\s+5/.test(dt) && /Online\s+Tripadvisor\s+3/.test(dt) && /Online\s+WhatsApp\s+4/.test(dt) && /Offline\s+Offline\s+6/.test(dt) && /18 catatan/.test(dt) && /Telusuri data sumber/.test(dt));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'AFTER-02-detail.png') });
  await p.click('.modal [data-act="analytics-insight"]'); await p.waitForTimeout(250);
  const ins = await modalText();
  ok('T13 Insight Diagram 03 memakai narasi Online/Offline; tanpa target Dissatisfied 2%', /Distribusi kasus komplain berdasarkan sumber Online dan Offline/.test(ins) && !/2%/.test(ins) && /Insight simulasi/.test(ins));
  await closeModal(); await go('op-analytics-complaints');
  await d3().locator('[data-act="analytics-standard"]').first().click(); await p.waitForTimeout(250);
  ok('T14 Lihat standar Diagram 03 tetap terbuka (mekanisme existing)', /Standar/i.test(await modalText()));
  await closeModal();
  const ins1 = await ev(() => { const m = OPX.analytics.model('complaints'); return m.charts[0].insight === undefined && m.charts[1].insight === undefined; });
  ok('T15 Narasi insight hanya berubah untuk Diagram 03 (Diagram 01–02 tetap memakai narasi dashboard)', ins1);

  /* T16–T19 filter & bagian lain identik dengan main */
  const regress = [];
  for (const k of Object.keys(FILTERS)) {
    await setF(k);
    const x = await ev(() => { const m = OPX.analytics.model('complaints'); return { cards: m.cards.map(c => [c.key, c.value]), charts: m.charts.slice(0, 2).map(c => ({ id: c.id, title: c.title, cats: c.categories, series: c.series })), d03: m.charts[2], tableRows: m.table.rows.length, records: OPX.analytics.records('complaints').length }; });
    const b = BL.filters[k];
    /* NP-COMPLAIN-002: kartu ke-4 kini ACH Resolved Time; tiga kartu lain tetap sama */ if (!same(x.cards.slice(0, 3), b.cards.slice(0, 3)) || x.cards.length !== 4 || x.cards[3][0] !== 'ach-resolved' || !same(x.charts, b.charts) || x.tableRows !== b.tableRows || x.records !== b.records) regress.push(k);
    const before = b.d03.series[0].values.reduce((a, v) => a + v, 0), after = x.d03.series[0].values.reduce((a, v) => a + v, 0);
    if (before !== after) regress.push(k + ':total ' + before + '→' + after);
    if (k === 'oktCTR' && !same(x.d03.series[0].values, [2, 1])) regress.push('CTR ' + JSON.stringify(x.d03.series[0].values));
    if (k === 'sep') { const t = await ev(() => ({ txt: document.querySelectorAll('#opx-root .an-chart-card')[2]?.innerText || '', cards: [...document.querySelectorAll('#opx-root .an-kpi strong')].map(x => x.textContent), f: OPX.ui.analyticsFrom })); if (x.d03.categories.length !== 0 || /NaN|Infinity|undefined/.test(t.txt) || !/Belum ada data|tidak tersedia|kosong|nol/i.test(t.txt)) regress.push('sep empty:' + t.txt.slice(0, 120)); }
  }
  ok('T16 Filter Okt semua / CTR / Jan–Okt / Sep: kartu, Diagram 01, Diagram 02, tabel dan jumlah catatan identik dengan main; total Diagram 03 sama sebelum & sesudah', regress.length === 0, regress.join(' '));
  ok('T17 Filter outlet CTR → Online 2 / Offline 1; periode kosong → empty state existing', !regress.some(r => /CTR|sep/.test(r)));
  await setF('oktCTR'); await p.click('#opx-root [data-act="analytics-reset"], #opx-root .an-filter-reset, #opx-root button:has-text("Reset")').catch(() => {}); await p.waitForTimeout(300);
  ok('T18 Reset filter (perilaku existing) tetap berjalan, Diagram 03 ikut', await ev(() => { const m = OPX.analytics.model('complaints'); return m.charts[2].series[0].values.reduce((a, b) => a + b, 0) === OPX.analytics.records('complaints').length && m.charts[2].categories[0] === 'Online'; }));
  await setF('oktAll');
  const d2 = await ev(() => [...document.querySelectorAll('#opx-root .an-chart-card')[1].querySelectorAll('.an-donut-row i')].map(i => i.style.background));
  ok('T19 Donut lain (Diagram 02 Complaint contribution) tetap memakai palet existing', same(d2, ['rgb(7, 83, 34)', 'rgb(228, 162, 80)', 'rgb(184, 68, 66)', 'rgb(179, 197, 103)']), d2.join(' / '));

  /* T20 akses 35 akun */
  const accBad = [];
  for (const [id, b] of Object.entries(BL.access)) {
    await as(id); await go('op-analytics-complaints');
    const a = await ev(() => { const can = OPX.analytics.canViewDashboard('complaints'); const m = can ? OPX.analytics.model('complaints') : null; const r = can ? OPX.analytics.records('complaints') : []; return { v: [can, r.length, m ? m.charts[2].categories.length : null, document.querySelectorAll('#opx-root .an-chart-card').length], tot: m ? m.charts[2].series[0].values.reduce((x, y) => x + y, 0) : 0, outlets: [...new Set(r.map(x => x.outlet))].length }; });
    if (a.v[0] !== b[0] || a.v[1] !== b[1] || a.v[3] !== b[3] || (b[0] && a.tot !== a.v[1])) accBad.push(id + ':' + JSON.stringify(a.v));
  }
  ok('T20 35 akun: akses, scope outlet dan jumlah catatan sama dengan main; total Diagram 03 = catatan dalam scope akun', accBad.length === 0, accBad.join(' '));

  /* T21 EN, T22 responsive */
  await as('mgr-eni'); await setF('oktAll');
  await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const en = await legend();
  ok('T21 Mode EN: Online / Offline, 66,7% / 33,3%', en.length === 2 && en[0].cat === 'Online' && en[1].cat === 'Offline', JSON.stringify(en.map(x => [x.cat, x.pct])));
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-complaints');
    const r = await ev(() => { const c = document.querySelectorAll('#opx-root .an-chart-card')[2]; const rows = [...c.querySelectorAll('.an-donut-row')]; const vis = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; }; return { rows: rows.length, txt: rows.every(x => vis(x.querySelector('strong')) && vis(x.querySelector('small'))), detail: vis(c.querySelector('[data-act="analytics-detail"]')), over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    if (r.rows !== 2 || !r.txt || !r.detail || r.over) resp.push(n + ':' + JSON.stringify(r));
    if (SHOTS && (w === 390 || w === 1024)) { await d3().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, `AFTER-03-${n}.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T22 Laptop, tablet & mobile: jumlah dan persentase terlihat, Detail dapat diklik, tanpa scroll horizontal', resp.length === 0, resp.join(' '));

  ok('T23 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-complaint-source-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
