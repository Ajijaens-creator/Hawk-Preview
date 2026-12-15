/* HAWK Operational · NP-HAWK-OP-DASHBOARD-012 PNL Summary Table 21 kolom & Operational Expense Breakdown (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-pnl-summary-table.e2e.js
   Keputusan Aji 15 Des 2026 ("oke" = D1–D8 sesuai rekomendasi audit operational/NP-HAWK-OP-DASHBOARD-012-audit-phase1.md).
   Fixture uji (TC-03..08) hanya disuntikkan ke state halaman tes lalu dikembalikan. SHOTS=<dir> menyimpan bukti visual.
   Semua angka = DATA DEMO / SIMULASI, bukan data resmi Finance. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HEAD = ['Outlet', 'Revenue', 'Laundry', 'Promotion', 'Food & Beverage', 'Body Care', 'Hair Care', 'Facial Care', 'Supplies', 'Flower Bath', 'Decoration', 'Cleanliness', 'Maintenance', 'Electricity', 'Water', 'Internet', 'Retail Cost', 'Shipping & Discount', 'Depreciation Costs', 'Total Expenses', 'Net Profit'];
const CATS = ['laundry', 'advertising', 'foodBeverage', 'bodyCare', 'hairCare', 'facialCare', 'supplies', 'flowerBath', 'decoration', 'cleaning', 'maintenance', 'electricity', 'water', 'internet', 'retailCost', 'shippingDiscount', 'depreciation'];
const NOTE = 'Rincian pengeluaran menampilkan kategori biaya dalam lingkup kontrol operasional. Total Expenses dan Net Profit bersumber dari data resmi Finance.';
const T = '#opx-root .an-pnl-wide';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(250); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const shot = async (name, scrollLeft) => { if (!SHOTS) return; await ev(() => document.querySelectorAll('.toast,.toasts,[class*="toast"]').forEach(e => e.remove())); const l = p.locator(T).first(); await l.scrollIntoViewIfNeeded(); if (scrollLeft !== undefined) await ev(x => { const w = document.querySelector('#opx-root .an-pnl-scroll'); w.scrollLeft = x === 'max' ? w.scrollWidth : x; }, scrollLeft); await l.screenshot({ path: path.join(SHOTS, name) }); };
  const grab = () => ev(() => { const t = document.querySelector('#opx-root .an-pnl-wide table'); if (!t) return null; const cells = tr => [...tr.children].map(x => x.textContent.replace(/[  ]/g, ' ').trim());
    return { head: [...t.querySelectorAll('thead th')].map(th => th.childNodes[0]?.textContent?.trim() || ''), sub: [...t.querySelectorAll('thead th')].map(th => th.querySelector('.an-th-sub')?.textContent || ''), rows: [...t.querySelectorAll('tbody tr')].map(cells), total: t.querySelector('tfoot tr') ? cells(t.querySelector('tfoot tr')) : null, note: document.querySelector('#opx-root .an-pnl-wide .an-table-note')?.textContent || '', negCells: [...t.querySelectorAll('td.an-neg')].length, incomplete: [...t.querySelectorAll('tfoot .an-incomplete')].length }; });
  const model = () => ev(() => { const m = OPX.analytics.model('pnl').table; return { cols: m.columns.map(c => c.key), rows: m.rows, total: m.totalRow, inc: m.totalIncomplete }; });
  const csv = () => ev(() => { let got = null; const keep = OPX.download; OPX.download = (n, d) => { got = { name: n, data: d }; }; try { OPX.actions['analytics-export']({ dataset: { id: 'pnl' } }); } finally { OPX.download = keep; } return got; });
  const parse = d => d.replace(/^﻿/, '').split('\r\n').map(l => l.match(/("([^"]|"")*"|[^,]+)/g).map(x => x.startsWith('"') ? x.slice(1, -1).replace(/""/g, '"') : x));
  const fin = () => ev(() => OPX.analytics.records('finance', true).map(r => ({ o: r.outlet, d: r.date, v: r.values })));
  const money = v => ev(x => OPX.analytics.format(x, 'currency'), v);
  /* fixture: ubah satu ledger di state halaman lalu kembalikan */
  const inject = (outlet, date, patch, del = []) => ev(([o, d, pt, dl]) => { const r = OPX.analytics.ensure().records.find(x => x.group === 'finance' && x.outlet === o && x.date === d); window.__keep = window.__keep || []; window.__keep.push([r, JSON.parse(JSON.stringify(r.values))]); Object.assign(r.values, pt); dl.forEach(k => delete r.values[k]); OPX.render(); }, [outlet, date, patch, del]);
  const restore = () => ev(() => { (window.__keep || []).reverse().forEach(([r, v]) => { r.values = v; }); window.__keep = []; OPX.render(); });

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni');
  const kpiBefore = async () => ev(() => [...document.querySelectorAll('#opx-root .an-kpi')].map(k => k.innerText));
  await setP('2026-10-01', '2026-10-31', 'all');

  /* TC-01 struktur kolom */
  let g = await grab();
  ok('TC-01 Tepat 21 kolom data dengan urutan NP + aksi Detail terpisah (kolom ke-22 tanpa label data)', g && same(g.head.slice(0, 21), HEAD) && g.head.length === 22 && g.head[21] === 'Detail' && await ev(() => !!document.querySelector('#opx-root .an-pnl-wide thead th:last-child .sr-only')), JSON.stringify(g && g.head));
  const m0 = await model();
  ok('TC-01b Model: 17 kategori biaya, tidak ada kolom tambahan (Other/Hidden/Subtotal/Difference)', m0.cols.length === 21 && same(m0.cols.slice(2, 19), CATS) && m0.cols[19] === 'expense' && m0.cols[20] === 'netProfit', m0.cols.join(','));
  ok('TC-01c Label sumber Finance hanya di header Total Expenses & Net Profit (bukan kolom)', g.sub.filter(Boolean).length === 2 && g.sub[19] === 'Sumber: Finance' && g.sub[20] === 'Sumber: Finance');
  if (SHOTS) await shot('01-initial-layout.png', 0);

  /* TC-02 People usage */
  const c0 = await csv(), rows0 = parse(c0.data);
  const peopleKept = await ev(() => { const s = OPX.analytics.schemas.finance.fields.some(f => f.key === 'peopleUsagePercent'); const r = OPX.analytics.records('finance', true); return s && r.length > 0 && r.every(x => Number.isFinite(Number(x.values.peopleUsagePercent))); });
  ok('TC-02 People usage tidak ada di tabel & CSV ini; field/data People usage tetap ada di ledger dan schema', !g.head.some(h => /people/i.test(h)) && !rows0[0].some(h => /people/i.test(h)) && peopleKept);

  /* Revenue tetap sumber existing: Σ revenue ledger Finance = kartu Total revenue */
  const f0 = await fin(), revAll = f0.reduce((a, r) => a + r.v.revenue, 0);
  const kpi0 = await kpiBefore();
  ok('Revenue tabel = Σ revenue ledger Finance per outlet; Grand Total Revenue = kartu KPI Total revenue', m0.rows.every(r => { const o = { 'Ubud Center': 'CTR', Shanti: 'SHT', Triloka: 'TRL', Bisma: 'BSM' }[r.outlet]; return r.revenue === f0.filter(x => x.o === o).reduce((a, x) => a + x.v.revenue, 0); }) && m0.total.revenue === revAll && kpi0[0].includes((await money(revAll)).replace(/\s/g, ' ').split(' ').pop()), kpi0[0].replace(/\n/g, ' '));

  /* TC-03 / TC-04 fixture: revenue 100 jt, 17 kategori = 40 jt, Total Expenses Finance 65 jt, Net Profit Finance 33 jt */
  const fx = { revenue: 100000000, expense: 65000000, netProfit: 33000000 }; const per = Math.round(40000000 / 17); CATS.forEach((k, i) => { fx[k] = i < 16 ? per : 40000000 - per * 16; });
  await inject('CTR', '2026-10-31', fx);
  let m = await model(), ctr = m.rows.find(r => r.outlet === 'Ubud Center');
  g = await grab(); const ctrRow = g.rows.find(r => r[0] === 'Ubud Center');
  const catSum = CATS.reduce((a, k) => a + ctr[k], 0);
  ok('TC-03 Total Expenses = nilai Finance 65 jt (bukan Σ 17 kategori 40 jt); tanpa kolom selisih/penyesuaian', catSum === 40000000 && ctr.expense === 65000000 && ctrRow[19] === await money(65000000) && g.head.length === 22, `Σcat=${catSum} exp=${ctr.expense} cell=${ctrRow[19]}`);
  ok('TC-04 Net Profit = nilai Finance 33 jt (bukan Revenue − Total Expenses 35 jt, bukan Revenue − Σ kategori 60 jt)', ctr.netProfit === 33000000 && ctrRow[20] === await money(33000000), ctrRow[20]);
  if (SHOTS) await shot('04-finance-columns.png', 'max');
  await restore();

  /* TC-05 / TC-06 / TC-13 Finance tidak tersedia → N/A tanpa fallback; Grand Total kolom itu N/A + penanda */
  await inject('SHT', '2026-10-31', {}, ['expense', 'netProfit']);
  m = await model(); g = await grab(); const sht = g.rows.find(r => r[0] === 'Shanti');
  ok('TC-05 Total Expenses Finance hilang → N/A (bukan subtotal kategori)', m.rows.find(r => r.outlet === 'Shanti').expense === null && sht[19] === 'N/A', sht[19]);
  ok('TC-06 Net Profit Finance hilang → N/A (bukan Revenue − Expenses)', m.rows.find(r => r.outlet === 'Shanti').netProfit === null && sht[20] === 'N/A', sht[20]);
  ok('TC-13 Grand Total tidak lengkap: kolom terdampak N/A + "data belum lengkap"; kolom lain tetap terisi; catatan menjelaskan', m.total.expense === null && m.total.netProfit === null && same(m.inc, ['expense', 'netProfit']) && g.total[19].startsWith('N/A') && g.total[20].startsWith('N/A') && g.incomplete === 2 && Number.isFinite(m.total.revenue) && /data belum lengkap/.test(g.note), g.total.slice(19).join(' | '));
  let c1 = parse((await csv()).data);
  ok('TC-05b CSV: nilai tidak tersedia ditulis N/A, termasuk Grand Total', c1.find(r => r[0] === 'Shanti')[19] === 'N/A' && c1.find(r => r[0] === 'GRAND TOTAL')[20] === 'N/A');
  if (SHOTS) await shot('09-missing-finance.png', 'max');
  await restore();

  /* TC-07 nol vs tidak tersedia */
  await inject('TRL', '2026-10-31', { laundry: 0 }, ['water']);
  g = await grab(); const trl = g.rows.find(r => r[0] === 'Triloka'); c1 = parse((await csv()).data); const trlC = c1.find(r => r[0] === 'Triloka');
  ok('TC-07 Nol terverifikasi tampil Rp 0, data hilang tampil N/A; di CSV 0 vs N/A', trl[2] === 'Rp 0' && trl[14] === 'N/A' && trlC[2] === '0' && trlC[14] === 'N/A', `${trl[2]} / ${trl[14]} · csv ${trlC[2]} / ${trlC[14]}`);
  await restore();

  /* TC-08 Net Profit negatif */
  await inject('BSM', '2026-10-31', { netProfit: -5000000 });
  g = await grab(); const bsm = g.rows.find(r => r[0] === 'Bisma'); c1 = parse((await csv()).data);
  ok('TC-08 Net Profit negatif tampil bertanda minus dengan gaya merah (bukan positif); CSV -5000000 numerik', /^-/.test(bsm[20]) && bsm[20].includes('5.000.000') && g.negCells >= 1 && c1.find(r => r[0] === 'Bisma')[20] === '-5000000', bsm[20]);
  if (SHOTS) await shot('10-negative-net-profit.png', 'max');
  await restore();

  /* TC-09 semua outlet + TC-12 Grand Total vertikal */
  m = await model(); g = await grab();
  const colSum = k => m.rows.reduce((a, r) => a + r[k], 0);
  ok('TC-09 All outlet: 4 outlet dalam lingkup tampil', same(g.rows.map(r => r[0]), ['Ubud Center', 'Shanti', 'Triloka', 'Bisma']));
  ok('TC-12 Grand Total = jumlah vertikal tiap kolom (Revenue, 17 kategori, Total Expenses, Net Profit masing-masing); bukan jumlah horizontal', m.cols.slice(1).every(k => m.total[k] === colSum(k)) && m.total.expense !== CATS.reduce((a, k) => a + m.total[k], 0) && g.total[0] === 'GRAND TOTAL');
  ok('TC-12b Grand Total bukan baris outlet (di tfoot, tanpa tombol Detail) dan Net Profit total = Σ Net Profit Finance outlet', g.rows.every(r => r[0] !== 'GRAND TOTAL') && await ev(() => !document.querySelector('#opx-root .an-pnl-wide tfoot [data-act]')) && m.total.netProfit === colSum('netProfit'));
  ok('Catatan informasi Finance tampil di bawah tabel (teks NP persis)', g.note === NOTE, g.note);
  if (SHOTS) await shot('05-grand-total.png', 0);
  if (SHOTS) await shot('06-all-outlet.png', 0);

  /* TC-16 search & pagination: Grand Total tetap cakupan filter penuh */
  await ev(() => { OPX.ui.analyticsQuery = 'shanti'; OPX.render(); });
  const gs = await grab();
  ok('TC-16 Pencarian tetap berfungsi (1 baris) & Grand Total tetap mewakili seluruh outlet filter', gs.rows.length === 1 && gs.rows[0][0] === 'Shanti' && same(gs.total, g.total));
  await ev(() => { OPX.ui.analyticsQuery = ''; OPX.render(); });
  ok('TC-16b Pagination & penghitung baris existing tetap ada', await ev(() => !!document.querySelector('#opx-root .an-pnl-wide .an-table-pagination') && /1–4 dari 4/.test(document.querySelector('#opx-root .an-pnl-wide .an-table-foot').textContent)));

  /* Detail baris & Sumber/riwayat */
  await p.click('#opx-root .an-pnl-wide tbody tr:first-child .an-row-open'); await p.waitForTimeout(150);
  const det = await ev(() => { const mm = document.querySelector('.modal'); const r = { dt: [...mm.querySelectorAll('dt')].map(x => x.textContent), txt: mm.textContent }; OPX.closeModal && OPX.closeModal(); return r; });
  ok('Detail baris tetap berfungsi: 21 field sesuai kolom, tanpa People usage', same(det.dt, HEAD) && !/people/i.test(det.txt), det.dt.length + ' field');
  await p.click('#opx-root .an-pnl-wide [data-act="analytics-source"]'); await p.waitForTimeout(150);
  const src = await ev(() => { const t = document.querySelector('.modal')?.textContent || ''; OPX.closeModal && OPX.closeModal(); return t; });
  ok('Lihat sumber & riwayat tetap terbuka (sumber Finance / Accounting)', /Finance/.test(src));

  /* TC-17 CSV */
  const cA = await csv(), rA = parse(cA.data);
  ok('TC-17 CSV: 21 header persis urutan NP, baris outlet + GRAND TOTAL, angka IDR mentah numerik', same(rA[0], HEAD) && rA.length === 6 && rA[5][0] === 'GRAND TOTAL' && rA.slice(1).every(r => r.length === 21 && r.slice(1).every(x => /^-?\d+$/.test(x))) && /demo/.test(cA.name), cA.name);
  ok('TC-17b CSV presisi sumber: nilai = model penuh (bukan format ringkas)', rA.slice(1, 5).every((r, i) => m.cols.slice(1).every((k, j) => Number(r[j + 1]) === m.rows[i][k])) && m.cols.slice(1).every((k, j) => Number(rA[5][j + 1]) === m.total[k]));

  /* TC-14 / TC-15 scroll & freeze (desktop) */
  const geo = async () => ev(() => { const w = document.querySelector('#opx-root .an-pnl-scroll'); const t = w.querySelector('table'); const L = sel => [...t.querySelectorAll(sel)].map(e => Math.round(e.getBoundingClientRect().left));
    const colX = tr => [...tr.children].map(c => [Math.round(c.getBoundingClientRect().left), Math.round(c.getBoundingClientRect().width)]);
    return { sw: w.scrollWidth, cw: w.clientWidth, doc: document.documentElement.scrollWidth, win: innerWidth, f0: L('.an-frz-0'), f1: L('.an-frz-1'), sticky: getComputedStyle(t.querySelector('td.an-frz-0')).position, bg: getComputedStyle(t.querySelector('tbody td.an-frz-1')).backgroundColor, h: colX(t.querySelector('thead tr')), b: colX(t.querySelector('tbody tr')), f: colX(t.querySelector('tfoot tr')), last: (() => { const r = t.querySelector('tbody tr td:last-child').getBoundingClientRect(), wr = w.getBoundingClientRect(); return [Math.round(r.right), Math.round(wr.right)]; })() }; });
  const g0 = await geo();
  await ev(() => { const w = document.querySelector('#opx-root .an-pnl-scroll'); w.scrollLeft = w.scrollWidth; }); await p.waitForTimeout(80);
  const g1 = await geo();
  ok('TC-14 Scroll horizontal di dalam tabel; dashboard tidak melebar; kolom terakhir (Detail) bisa dicapai', g0.sw > g0.cw && g0.doc <= g0.win && g1.last[0] <= g1.last[1] + 1, `sw=${g0.sw} cw=${g0.cw} doc=${g0.doc}`);
  ok('TC-15 Outlet & Revenue beku (sticky, latar solid) di header, baris dan Grand Total; posisinya tidak bergeser saat di-scroll', g0.sticky === 'sticky' && g0.bg !== 'rgba(0, 0, 0, 0)' && g0.f0.length === 6 && same(g0.f0, g1.f0) && same(g0.f1, g1.f1) && new Set(g1.f0).size === 1 && new Set(g1.f1).size === 1, `${g0.f0[0]}/${g0.f1[0]}`);
  ok('TC-15b Header, baris data dan Grand Total sejajar per kolom (tanpa tumpang tindih)', same(g1.h, g1.b) && same(g1.h, g1.f) && g1.h.every(([x, w], i) => i === 0 || i > 1 || x >= g1.h[i - 1][0] + g1.h[i - 1][1] - 1));
  if (SHOTS) await shot('02-frozen-columns.png', 'max');
  if (SHOTS) await shot('03-horizontal-scroll.png', 700);

  /* TC-10 satu outlet */
  await setP('2026-10-01', '2026-10-31', 'CTR'); m = await model(); g = await grab(); const cC = parse((await csv()).data);
  ok('TC-10 Satu outlet (Ubud Center): 1 baris, Grand Total = nilai outlet itu, CSV ikut', g.rows.length === 1 && g.rows[0][0] === 'Ubud Center' && m.cols.slice(1).every(k => m.total[k] === m.rows[0][k]) && cC.length === 3 && cC[1][0] === 'Ubud Center' && cC[2][0] === 'GRAND TOTAL');
  if (SHOTS) await shot('07-single-outlet.png', 0);

  /* TC-11 periode */
  await setP('2026-09-01', '2026-09-30', 'all'); m = await model(); const fS = await fin();
  const sepOk = m.rows.every(r => { const o = { 'Ubud Center': 'CTR', Shanti: 'SHT', Triloka: 'TRL', Bisma: 'BSM' }[r.outlet]; const L = fS.filter(x => x.o === o); return L.length === 1 && L[0].d === '2026-09-30' && m.cols.slice(1).every(k => r[k] === L[0].v[{ expense: 'expense' }[k] || k]); });
  const cS = parse((await csv()).data);
  ok('TC-11 Periode September: semua kolom & Finance dari ledger September; Grand Total & CSV ikut (tanpa nilai Oktober)', sepOk && Number(cS[5][1]) === m.total.revenue && m.total.revenue !== m0.total.revenue);
  if (SHOTS) await shot('08-period-september.png', 0);
  await setP('2026-01-01', '2026-10-31', 'all'); m = await model(); const fY = await fin();
  ok('TC-11b Periode Jan–Okt: tiap outlet = Σ 10 ledger bulanan per kolom', m.rows.every(r => { const o = { 'Ubud Center': 'CTR', Shanti: 'SHT', Triloka: 'TRL', Bisma: 'BSM' }[r.outlet]; const L = fY.filter(x => x.o === o); return L.length === 10 && m.cols.slice(1).every(k => r[k] === L.reduce((a, x) => a + x.v[k], 0)); }));
  await setP('2026-11-01', '2026-11-30', 'all'); m = await model(); g = await grab();
  ok('TC-11c Periode tanpa ledger (Nov): semua nilai N/A (bukan Rp 0), Grand Total N/A', m.rows.every(r => m.cols.slice(1).every(k => r[k] === null)) && m.cols.slice(1).every(k => m.total[k] === null) && g.rows.every(r => r.slice(1, 21).every(x => x === 'N/A')));
  await setP('2026-10-01', '2026-10-31', 'all');

  /* Data demo lama di browser (tanpa field baru) dilengkapi tanpa reset */
  const mig = await ev(() => { const st = OPX.analytics.ensure(); const r = st.records.find(x => x.group === 'finance'); const srt = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])); const keep = srt(r.values); delete r.values.laundry; delete r.values.netProfit; delete st.pnlDemo012; const n = st.records.length; OPX.analytics.ensure(); const res = { back: Number.isFinite(r.values.laundry) && Number.isFinite(r.values.netProfit), same: srt(r.values) === keep, n: st.records.length === n }; return res; });
  ok('Migrasi non-destruktif: ledger seed lama dilengkapi field demo PNL tanpa reset data', mig.back && mig.same && mig.n);

  /* TC-18 akses */
  const acc = [];
  for (const id of ['spv-SHT', 'head-reception-CTR', 'reception-CTR', 'therapist-BSM']) {
    await as(id); await ev(() => { OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; }); await go('op-analytics-pnl'); await ev(() => OPX.render());
    const r = await ev(() => { const can = OPX.analytics.canViewDashboard('pnl'); const t = OPX.analytics.model('pnl').table; let got = null, toast = ''; const keep = OPX.download, kt = OPX.toast; OPX.download = (n, d) => { got = d; }; OPX.toast = m => { toast = m; }; try { OPX.actions['analytics-export']({ dataset: { id: 'pnl' } }); } finally { OPX.download = keep; OPX.toast = kt; } return { can, rows: (t.rows || []).map(x => x.outlet), csv: got, toast, dom: !!document.querySelector('#opx-root .an-pnl-wide') }; });
    acc.push([id, r]);
  }
  const A = Object.fromEntries(acc);
  ok('TC-18 Supervisor Shanti hanya melihat & mengekspor baris Shanti (+ Grand Total Shanti)', A['spv-SHT'].can && same(A['spv-SHT'].rows, ['Shanti']) && parse(A['spv-SHT'].csv).length === 3);
  ok('TC-18b Head/staff tanpa akses P&L: tabel tidak tampil, model kosong, CSV ditolak (RBAC existing tidak diubah)', ['head-reception-CTR', 'reception-CTR', 'therapist-BSM'].every(id => !A[id].can && !A[id].dom && A[id].rows.length === 0 && A[id].csv === null), JSON.stringify(acc.map(([i, r]) => [i, r.can, r.toast])));

  /* TC-19 responsif */
  await as('mgr-eni');
  for (const [w, h, tag] of [[1024, 800, 'tablet'], [768, 1000, 'tablet-portrait'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h }); await setP('2026-10-01', '2026-10-31', 'all');
    const a = await geo(); await ev(() => { const x = document.querySelector('#opx-root .an-pnl-scroll'); x.scrollLeft = x.scrollWidth; }); await p.waitForTimeout(60); const b = await geo();
    const frozenW = b.h[0][1] + b.h[1][1];
    ok(`TC-19 ${tag} ${w}px: tanpa overflow halaman, Outlet+Revenue tetap beku & terbaca, kolom Finance/Detail tercapai`, a.doc <= a.win && same(a.f0, b.f0) && frozenW < b.cw * 0.75 && b.last[0] <= b.last[1] + 1, `doc=${a.doc} win=${a.win} frozen=${frozenW}/${b.cw}`);
    if (SHOTS) await shot(`11-responsive-${tag}.png`, 0);
  }
  await p.setViewportSize({ width: 1440, height: 950 });

  /* Preview-only control tidak dibuat */
  await setP('2026-10-01', '2026-10-31', 'all');
  ok('Shortcut preview "Lihat kolom Finance" tidak diimplementasikan', await ev(() => !/Lihat kolom Finance/i.test(document.body.innerText)));
  /* Tabel dashboard lain tidak memakai mode lebar */
  const others = [];
  for (const id of ['revenue', 'capacity', 'waste']) { await go('op-analytics-' + id); await ev(() => OPX.render()); others.push(await ev(() => !document.querySelector('#opx-root .an-pnl-wide') && !document.querySelector('#opx-root .an-table-note') && !document.querySelector('#opx-root .an-detail-table tfoot'))); }
  ok('TC-20 Tabel dashboard lain (Revenue, Capacity, Waste) tidak berubah ke mode PNL', others.every(Boolean));
  if (SHOTS) { await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.screenshot({ path: path.join(SHOTS, '12-pnl-full-page.png'), fullPage: true }); }

  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-pnl-summary-table-results.json'), JSON.stringify({ when: new Date().toISOString(), out }, null, 1));
  await browser.close();
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); console.log('0 lulus, 1 gagal'); process.exit(1); });
