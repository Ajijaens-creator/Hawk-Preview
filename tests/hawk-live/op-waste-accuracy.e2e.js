/* HAWK Operational · NP-HAWK-OP-DASHBOARD-016 v1.0 · Waste & Accuracy: TRACKING WASTE TABLE (10 kolom) & ACCURACY STOCK OPNAME TABLE
   (7 kolom) per outlet + bulan, CSV per tabel, dua Download Excel terpisah (Playwright + openpyxl).
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-waste-accuracy.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk membandingkan scorecard/diagram/dashboard lain dengan main.
   Aji 20 Des 2026 "susun dulu sesuai NP" (K1–K10). Target Accuracy resmi belum ada → N/A; GAP diuji dengan mengganti
   A.stockAccuracyTarget di browser uji saja. Fixture hanya di localStorage browser uji (Nov–Des 2026). Microsoft Excel tidak tersedia;
   file divalidasi openpyxl dan (bila ada) LibreOffice. DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'waste-acc-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= e;
const HW = ['Outlet', 'Month', 'Revenue Service', 'Waste BHP', '% BHP', 'Revenue Retail', 'Waste Retail', '% Retail', 'Total Waste', '% Total'];
const HA = ['Outlet', 'Month', 'Target Accuracy', 'Accuracy BHP', 'Accuracy Retail', 'GAP BHP', 'GAP Retail'];
const VALIDATE = path.join(__dirname, 'op-waste-accuracy-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }
const MINUS = '\u2212';

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-waste'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go(); };
  const model = () => ev(() => { const m = OPX.analytics.model('waste'); return { cards: m.cards, charts: m.charts, table: m.table, t: (m.tables || []).map(t => ({ title: t.title, cols: t.columns.map(c => c.label), rows: t.rows, variant: t.variant })) }; });
  const SEC = i => `#opx-root .an-detail-table:nth-of-type(${i + 1})`;
  const sec = async i => (await p.$$('#opx-root .an-detail-table'))[i];
  const hook = () => ev(() => { window.__dl = []; window.__csv = []; window.__toast = []; if (!window.__keep) window.__keep = { dl: HLX.download, toast: OPX.toast, hd: OPX.download };
    HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.download = (n, t) => { window.__csv.push({ n, t }); }; OPX.toast = msg => { window.__toast.push(msg); }; });
  const unhook = () => ev(() => { if (window.__keep) { HLX.download = window.__keep.dl; OPX.toast = window.__keep.toast; OPX.download = window.__keep.hd; window.__keep = null; } });
  let fileNo = 0;
  const ACT = ['waste-xlsx', 'accuracy-xlsx'], BUSY = ['wasteXlsxBusy', 'accuracyXlsxBusy'];
  const download = async (i, tag) => { await hook(); await ev(a => document.querySelector(`#opx-root [data-act="${a}"]`).click(), ACT[i]); await p.waitForFunction(b => !OPX.ui[b], BUSY[i], { timeout: 5000 }); await p.waitForTimeout(60);
    const r = await ev(() => ({ dl: window.__dl, toast: window.__toast.slice() })); await unhook();
    const files = r.dl.map(d => { const f = path.join(TMP, `${++fileNo}-${d.n}`); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT && tag) fs.copyFileSync(f, path.join(XOUT, tag + '__' + d.n)); return f; });
    return { names: r.dl.map(d => d.n), mimes: r.dl.map(d => d.m), toast: r.toast, files, v: files.length ? validate(files)[0] : null }; };
  const parse = line => { const o = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
  const csv = async (i, tag) => { await hook(); const b = (await p.$$('#opx-root .an-detail-table [data-act="analytics-export"]'))[i]; await b.click(); const r = await ev(() => ({ c: window.__csv.slice() })); await unhook();
    const t = r.c[0]?.t || ''; if (XOUT && tag) fs.writeFileSync(path.join(XOUT, tag + '__' + r.c[0]?.n), t);
    return { name: r.c[0]?.n, n: r.c.length, bom: t.charCodeAt(0) === 0xfeff, raw: t, rows: t.replace(/^\uFEFF/, '').split('\r\n').map(parse) }; };
  const rowsUi = i => ev(k => [...document.querySelectorAll('#opx-root .an-detail-table')[k].querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim())), i);
  const cls = i => ev(k => [...document.querySelectorAll('#opx-root .an-detail-table')[k].querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.className)), i);

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');
  if (SHOTS) { await (await sec(0)).screenshot({ path: path.join(SHOTS, '01-tracking-waste-oct-all.png') }); await (await sec(1)).screenshot({ path: path.join(SHOTS, '02-accuracy-oct-all.png') }); }

  /* ===== Struktur UI-01/02 ===== */
  let m = await model();
  const titles = await ev(() => [...document.querySelectorAll('#opx-root .an-detail-table h3')].map(h => getComputedStyle(h).textTransform === 'uppercase' ? h.textContent.toUpperCase() : h.textContent));
  ok('Judul tetap: TRACKING WASTE TABLE lalu ACCURACY STOCK OPNAME TABLE (urutan tetap)', same(titles, ['TRACKING WASTE TABLE', 'ACCURACY STOCK OPNAME TABLE']), titles.join(' | '));
  ok('UI-01 Tracking Waste tepat 10 kolom data, urutan NP', same(m.t[0].cols, HW), m.t[0].cols.join('|'));
  ok('UI-02 Accuracy tepat 7 kolom data, urutan NP (Baris Sesuai/Diperiksa dihapus)', same(m.t[1].cols, HA) && !m.t[1].cols.some(c => /baris/i.test(c)), m.t[1].cols.join('|'));
  const ths = await ev(() => [...document.querySelectorAll('#opx-root .an-detail-table')].map(s => [...s.querySelectorAll('thead th')].map(t => t.textContent.trim())));
  ok('Detail tetap kolom aksi terpisah sesudah kolom data', ths[0].length === 11 && ths[1].length === 8 && ths[0][10] === 'Detail' && ths[1][7] === 'Detail');

  /* ===== Oktober: 1 outlet + 1 bulan = 1 baris, rekonsiliasi ===== */
  const recs = await ev(() => { const A = OPX.analytics; return { w: A.records('waste', true).map(x => ({ o: x.outlet, d: x.date, ...x.values })), s: A.records('revenue', true).map(x => ({ o: x.outlet, d: x.date, c: x.values.category, a: x.values.amount })) }; });
  ok('FL-02 All Outlet Okt: 4 baris per tabel (1 per outlet), urut Ubud Center, Shanti, Triloka, Bisma; tanpa baris All Outlet', m.t[0].rows.map(r => r.outletId).join() === 'CTR,SHT,TRL,BSM' && m.t[1].rows.map(r => r.outletId).join() === 'CTR,SHT,TRL,BSM' && m.t[0].rows.every(r => r.month === '2026-10'));
  const sumW = (o, cat) => recs.w.filter(x => x.o === o && x.kind === 'Waste' && x.category === cat).reduce((a, x) => a + x.quantity * x.unitCost, 0);
  const sumS = (o, cat) => recs.s.filter(x => x.o === o && x.c === cat).reduce((a, x) => a + x.a, 0);
  ok('Revenue Service/Retail & Waste BHP/Retail per outlet = sumber terverifikasi (definisi & valuasi existing)', m.t[0].rows.every(r => r.service === sumS(r.outletId, 'Service') && r.retail === sumS(r.outletId, 'Retail') && r.bhp === sumW(r.outletId, 'BHP') && r.retailWaste === sumW(r.outletId, 'Retail')));
  const card = k => m.cards.find(c => c.label === k)?.value;
  ok('Rekonsiliasi: Σ Waste BHP/Retail/Total = scorecard Waste BHP / Waste retail / Total waste', m.t[0].rows.reduce((a, r) => a + r.bhp, 0) === card('Waste BHP') && m.t[0].rows.reduce((a, r) => a + r.retailWaste, 0) === card('Waste retail') && m.t[0].rows.reduce((a, r) => a + r.total, 0) === card('Total waste'));
  ok('Rekonsiliasi: Σ Revenue Service Okt = Rp 432.650.000 (sama dengan tabel lama)', m.t[0].rows.reduce((a, r) => a + r.service, 0) === 432650000 && m.t[0].rows.reduce((a, r) => a + r.retail, 0) === 32550000);
  ok('Rumus: % BHP, % Retail, % Total dari nilai sumber (bukan rata-rata/penjumlahan %)', m.t[0].rows.every(r => near(r.bhpPct, r.bhp / r.service * 100) && near(r.retailPct, r.retailWaste / r.retail * 100) && near(r.totalPct, (r.bhp + r.retailWaste) / (r.service + r.retail) * 100) && r.total === r.bhp + r.retailWaste));
  ok('TW-05 Waste Retail nol sah (Triloka) → Rp 0 dan 0,00%', (() => { const t = m.t[0].rows.find(r => r.outletId === 'TRL'); return t.retailWaste === 0 && t.retailPct === 0; })());
  const stockAcc = (o, cat) => { const rr = recs.w.filter(x => x.o === o && x.kind === 'Stock opname' && x.category === cat); return rr.length ? rr.filter(x => x.systemQty === x.countedQty).length / rr.length * 100 : null; };
  ok('Accuracy BHP = rumus existing per outlet; Retail N/A (tanpa baris stock opname Retail); Target & GAP N/A', m.t[1].rows.every(r => near(r.accBhp, stockAcc(r.outletId, 'BHP')) && r.accRetail === null && r.target === null && r.gapBhp === null && r.gapRetail === null));
  ok('Rumus accuracy existing tidak berubah: kartu Stock accuracy Okt = 75', card('Stock accuracy') === 75);
  let ui0 = await rowsUi(0), ui1 = await rowsUi(1);
  ok('Tampilan Okt Ubud Center: Rp penuh, persen 2 desimal', ui0[0][0] === 'Ubud Center' && ui0[0][1] === '2026-10' && /^Rp\s92\.110\.000$/.test(ui0[0][2].replace(/\s/g, ' ')) && ui0[0][4] === '0,49%' && ui0[0][9] === '0,60%', ui0[0].join('|'));
  ok('AC-07 Target N/A tetapi Accuracy BHP tetap tampil (75,00%)', ui1[0][2] === 'N/A' && ui1[0][3] === '75,00%' && ui1[0][4] === 'N/A' && ui1[0][5] === 'N/A');
  ok('UI-12 Tanpa Grand Total/subtotal', await ev(() => !document.querySelector('#opx-root .an-detail-table tfoot') && ![...document.querySelectorAll('#opx-root .an-detail-table tbody td:first-child')].some(td => /total/i.test(td.textContent))));

  /* ===== Jan–Okt: FL-04 ===== */
  await setP('2026-01-01', '2026-10-31', 'all'); m = await model();
  const keys = m.t[0].rows.map(r => r.outletId + r.month);
  ok('FL-04/TW-11 Jan–Okt: 40 baris (10 bulan × 4 outlet), tanpa duplikat outlet-bulan', m.t[0].rows.length === 40 && new Set(keys).size === 40 && m.t[1].rows.length === 40 && new Set(m.t[1].rows.map(r => r.outletId + r.month)).size === 40);
  ok('Urut bulan lalu outlet', m.t[0].rows[0].month === '2026-01' && m.t[0].rows[3].outletId === 'BSM' && m.t[0].rows[4].month === '2026-02');
  ok('UI-09 Paginasi 8 baris (40 baris = 5 halaman) tetap', /1–8 dari 40/.test(await p.textContent(SEC(0) + ' .an-table-foot')));
  await p.click(`${SEC(0)} [aria-label="Halaman berikutnya"]`); await p.waitForTimeout(100);
  ok('FL-08 Halaman 2 tanpa duplikat (Feb 2026 Ubud Center…)', /9–16 dari 40/.test(await p.textContent(SEC(0) + ' .an-table-foot')) && (await rowsUi(0))[0][1] === '2026-03');
  const xAll = await download(0, 'jan-oct-all'), cAll = await csv(0, 'jan-oct-all'); await download(1, 'jan-oct-all'); await csv(1, 'jan-oct-all');
  ok('EX-13/CSV-05 Excel & CSV mengekspor semua 40 baris (bukan halaman aktif)', xAll.v.rows.length === 40 && cAll.rows.length === 41);

  /* ===== FL-06 periode sebagian bulan (perilaku existing) ===== */
  await setP('2026-10-10', '2026-11-05', 'all'); m = await model();
  ok('FL-06 10 Okt–5 Nov: baris Okt berisi record dalam rentang saja (perilaku existing), tanpa baris Nov kosong', m.t[0].rows.length === 4 && m.t[0].rows.every(r => r.month === '2026-10') && m.t[0].rows.reduce((a, r) => a + r.service, 0) === 307120000);

  /* ===== FL-01 outlet tunggal ===== */
  await setP('2026-10-01', '2026-10-31', 'SHT'); m = await model();
  ok('FL-01/FL-05 Outlet Shanti: kedua tabel hanya Shanti', m.t[0].rows.length === 1 && m.t[0].rows[0].outlet === 'Shanti' && m.t[1].rows.length === 1 && m.t[1].rows[0].outletId === 'SHT');

  /* ===== Fixture Nov–Des 2026 (localStorage browser uji) ===== */
  await ev(() => { const st = OPX.analytics.ensure(); let n = 0; const add = (group, outlet, date, values, status = 'verified') => { st.records.push({ id: 'FIX-016-' + (++n), group, outlet, date, status, authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: date + 'T10:00:00+08:00', evidence: 'Fixture NP-016', values }); };
    const rev = (o, d, c, a) => add('revenue', o, d, { invoiceRef: 'FX16-' + o + '-' + n, category: c, amount: a, roomType: c === 'Retail' ? 'Retail' : 'Single Room' });
    const w = (o, d, c, q, u) => add('waste', o, d, { kind: 'Waste', category: c, item: 'Fixture ' + c, quantity: q, unitCost: u, systemQty: 0, countedQty: 0, unit: 'pcs', reason: 'Fixture' });
    const so = (o, d, c, sys, cnt) => add('waste', o, d, { kind: 'Stock opname', category: c, item: 'Fixture SO ' + c, quantity: 0, unitCost: 0, systemQty: sys, countedQty: cnt, unit: 'pcs', reason: 'Fixture' });
    /* Contoh NP (Ubud Center Des): Service 100 jt, BHP 1,5 jt, Retail 10 jt, Retail waste 200 rb → 1,50% · 2,00% · 1,7 jt · 1,5454…% */
    rev('CTR', '2026-12-02', 'Service', 60000000); rev('CTR', '2026-12-09', 'Service', 40000000); rev('CTR', '2026-12-02', 'Retail', 10000000);
    w('CTR', '2026-12-03', 'BHP', 1, 1000000); w('CTR', '2026-12-10', 'BHP', 2, 250000); w('CTR', '2026-12-03', 'Retail', 4, 50000);
    w('CTR', '2026-12-03', 'BHP', 9, 9999999, 'draft'); st.records[st.records.length - 1].status = 'draft'; /* belum terverifikasi: tidak dihitung */
    /* Shanti: Service nol → % BHP N/A; Retail 5 jt, waste 100 rb → 2,00%; waste BHP nol sah */
    rev('SHT', '2026-12-02', 'Service', 0); rev('SHT', '2026-12-02', 'Retail', 5000000); w('SHT', '2026-12-04', 'BHP', 0, 45000); w('SHT', '2026-12-04', 'Retail', 2, 50000);
    /* Triloka: revenue saja, tanpa catatan waste → waste N/A (bukan 0) */
    rev('TRL', '2026-12-02', 'Service', 20000000); rev('TRL', '2026-12-02', 'Retail', 3000000);
    /* Bisma: waste saja, tanpa revenue → revenue & % N/A; retail revenue nol & service nol → % Total N/A */
    w('BSM', '2026-12-05', 'BHP', 1, 30000); w('BSM', '2026-12-05', 'Retail', 1, 20000);
    /* Nov Ubud Center: penyebut negatif (koreksi) → % N/A; Retail tidak ada → % Total N/A */
    rev('CTR', '2026-11-02', 'Service', 1000000); rev('CTR', '2026-11-03', 'Service', -3000000); w('CTR', '2026-11-04', 'BHP', 1, 10000);
    /* Stock opname Des: CTR BHP 25 baris (24 sesuai = 96%), Retail 100 baris (99 sesuai = 99%); SHT Retail saja 2/2; TRL BHP 1/2 */
    for (let i = 0; i < 25; i++) so('CTR', '2026-12-15', 'BHP', 10, i === 0 ? 9 : 10);
    for (let i = 0; i < 100; i++) so('CTR', '2026-12-15', 'Retail', 5, i === 0 ? 4 : 5);
    so('SHT', '2026-12-15', 'Retail', 3, 3); so('SHT', '2026-12-16', 'Retail', 3, 3);
    so('TRL', '2026-12-15', 'BHP', 4, 4); so('TRL', '2026-12-15', 'BHP', 4, 3);
    so('CTR', '2026-11-20', 'BHP', 2, 2);
    OPX.save(); });
  await setP('2026-12-01', '2026-12-31', 'all'); m = await model();
  const W = o => m.t[0].rows.find(r => r.outletId === o), AC = o => m.t[1].rows.find(r => r.outletId === o);
  ok('TW-01 % BHP = 1,5 jt ÷ 100 jt = 1,50%', W('CTR').bhp === 1500000 && W('CTR').service === 100000000 && near(W('CTR').bhpPct, 1.5));
  ok('TW-02 % Retail = 200 rb ÷ 10 jt = 2,00%', W('CTR').retailWaste === 200000 && near(W('CTR').retailPct, 2));
  ok('TW-03 Total Waste = 1,7 jt', W('CTR').total === 1700000);
  ok('TW-04/TW-12 % Total = 1,7 jt ÷ 110 jt = 1,5454545…% (presisi penuh, tampil 1,55%)', near(W('CTR').totalPct, 1700000 / 110000000 * 100) && W('CTR').totalPct !== 1.55);
  ok('TW-14 % Total ≠ rata-rata (1,75%) atau jumlah (3,50%) persen kategori', !near(W('CTR').totalPct, 1.75, 1e-6) && !near(W('CTR').totalPct, 3.5, 1e-6));
  ok('Record draft tidak dihitung', W('CTR').bhp === 1500000);
  ok('TW-06 Revenue Service nol → % BHP N/A; waste BHP nol sah tetap Rp 0', W('SHT').service === 0 && W('SHT').bhp === 0 && W('SHT').bhpPct === null && near(W('SHT').retailPct, 2) && near(W('SHT').totalPct, 2));
  ok('TW-09 Tanpa catatan waste (Triloka) → Waste BHP/Retail, Total & semua % N/A (bukan 0)', [W('TRL').bhp, W('TRL').retailWaste, W('TRL').total, W('TRL').bhpPct, W('TRL').retailPct, W('TRL').totalPct].every(v => v === null) && W('TRL').service === 20000000);
  ok('TW-07/TW-08/TW-10 Tanpa revenue (Bisma) → revenue & semua % N/A, Total Waste tetap', W('BSM').service === null && W('BSM').retail === null && W('BSM').bhpPct === null && W('BSM').retailPct === null && W('BSM').totalPct === null && W('BSM').total === 50000);
  ui0 = await rowsUi(0);
  const uW = o => ui0.find(r => r[0] === o);
  ok('Tampilan contoh NP: 1,50% · 2,00% · Rp 1.700.000 · 1,55%', uW('Ubud Center')[4] === '1,50%' && uW('Ubud Center')[7] === '2,00%' && /Rp\s1\.700\.000/.test(uW('Ubud Center')[8]) && uW('Ubud Center')[9] === '1,55%', uW('Ubud Center').join('|'));
  ok('UI-13 Data hilang tampil N/A; tanpa NaN/Infinity/undefined', uW('Triloka')[3] === 'N/A' && uW('Triloka')[8] === 'N/A' && uW('Bisma')[2] === 'N/A' && uW('Shanti')[4] === 'N/A' && !ui0.flat().some(t => /NaN|Infinity|undefined/.test(t)));
  ok('TW-05 Nol sah tampil Rp 0 (Shanti Waste BHP)', /^Rp\s0$/.test(uW('Shanti')[3].replace(/\s/g, ' ')));
  ok('AC-08 Accuracy per kategori independen: BHP 96%, Retail 99% (Ubud Center)', near(AC('CTR').accBhp, 96) && near(AC('CTR').accRetail, 99));
  ok('AC-05 Tanpa baris BHP (Shanti) → Accuracy BHP N/A, Retail 100%', AC('SHT').accBhp === null && near(AC('SHT').accRetail, 100));
  ok('AC-06/AC-11 Tanpa baris Retail (Triloka) → Accuracy Retail N/A, tidak dikarang', near(AC('TRL').accBhp, 50) && AC('TRL').accRetail === null);
  ok('FL-10 Outlet tanpa stock opname (Bisma) tidak dibuat barisnya di Accuracy', !AC('BSM') && m.t[1].rows.length === 3);
  ok('AC-04 Target resmi tidak ada → Target & GAP N/A', m.t[1].rows.every(r => r.target === null && r.gapBhp === null && r.gapRetail === null));
  /* GAP: target diganti HANYA di browser uji (sumber resmi belum ada) */
  await ev(() => { OPX.analytics.__keepTarget = OPX.analytics.stockAccuracyTarget; OPX.analytics.stockAccuracyTarget = (o, month) => month === '2026-12' ? (o === 'TRL' ? 50 : 98) : month === '2026-11' ? 97 : null; });
  await go(); m = await model();
  ok('AC-01 Target 98, BHP 96 → GAP BHP −2 pp', near(AC('CTR').target, 98) && near(AC('CTR').gapBhp, -2));
  ok('AC-02 Target 98, Retail 99 → GAP Retail +1 pp', near(AC('CTR').gapRetail, 1));
  ok('AC-03 Target = Accuracy → GAP 0', AC('TRL').gapBhp === 0 && !Object.is(AC('TRL').gapBhp, -0));
  ok('AC-10 Target mengikuti periode (Nov 97, Des 98)', await (async () => { await setP('2026-11-01', '2026-12-31', 'CTR'); const mm = await model(); const r = mm.t[1].rows; return r.length === 2 && r[0].month === '2026-11' && r[0].target === 97 && near(r[0].gapBhp, 3) && r[1].target === 98; })());
  await setP('2026-12-01', '2026-12-31', 'all');
  ui1 = await rowsUi(1); const c1 = await cls(1); const uA = o => ui1.findIndex(r => r[0] === o);
  const iC = uA('Ubud Center'), iT = uA('Triloka'), iS = uA('Shanti');
  ok(`AC-12 GAP negatif: "${MINUS}2,00 pp", merah, tebal`, ui1[iC][5] === MINUS + '2,00 pp' && /an-gap-neg/.test(c1[iC][5]) && /an-dstrong/.test(c1[iC][5]), ui1[iC][5]);
  ok('AC-14 GAP positif: "+1,00 pp", hijau', ui1[iC][6] === '+1,00 pp' && /an-gap-pos/.test(c1[iC][6]));
  ok('AC-13 GAP nol: "0,00 pp" tanpa tanda, hijau', ui1[iT][5] === '0,00 pp' && /an-gap-pos/.test(c1[iT][5]));
  ok('GAP N/A abu-abu; warna hanya di sel GAP (bukan seluruh baris)', ui1[iS][5] === 'N/A' && /an-gap-na/.test(c1[iS][5]) && c1.every(r => r.slice(0, 5).every(c => !/an-gap/.test(c))));
  const col = await ev(() => { const s = document.querySelectorAll('#opx-root .an-detail-table')[1]; const td = [...s.querySelectorAll('tbody td')].filter(t => /an-gap-(neg|pos|na)/.test(t.className)); const g = k => td.find(t => t.className.includes(k)); return { neg: getComputedStyle(g('an-gap-neg')).color, pos: getComputedStyle(g('an-gap-pos')).color, na: getComputedStyle(g('an-gap-na')).color }; });
  ok('Warna GAP: merah / hijau / abu-abu', col.neg === 'rgb(181, 63, 62)' && col.pos === 'rgb(31, 106, 53)' && col.na === 'rgb(138, 143, 133)', JSON.stringify(col));
  const negZero = await ev(() => OPX.analytics.format(-0.001, 'pp') + '|' + OPX.analytics.format(-0, 'pp') + '|' + OPX.analytics.format(0.004, 'pp'));
  ok('Tanpa "−0,00 pp" akibat pembulatan/floating point', negZero === '0,00 pp|0,00 pp|0,00 pp', negZero);
  if (SHOTS) { await (await sec(1)).screenshot({ path: path.join(SHOTS, '07-accuracy-gap-neg-zero-pos.png') }); await (await sec(0)).screenshot({ path: path.join(SHOTS, '08-tracking-missing-data.png') }); }

  /* ===== Excel ===== */
  const xw = await download(0, 'fixture-dec'), vw = xw.v; const xa = await download(1, 'fixture-dec'), va = xa.v;
  ok('EX-01/EX-02 Dua workbook terpisah: Tracking_Waste_All_Outlet_December_2026.xlsx & Accuracy_Stock_Opname_All_Outlet_December_2026.xlsx', xw.names.length === 1 && xa.names.length === 1 && xw.names[0] === 'Tracking_Waste_All_Outlet_December_2026.xlsx' && xa.names[0] === 'Accuracy_Stock_Opname_All_Outlet_December_2026.xlsx' && /spreadsheetml/.test(xw.mimes[0]), xw.names[0] + ' / ' + xa.names[0]);
  ok('EX-21 ZIP valid, dibuka openpyxl; tanpa rumus/tautan eksternal/makro/sheet atau kolom tersembunyi', [vw, va].every(v => v.zip_ok && !v.has_formula && !v.has_external && !v.has_macro && !v.hidden_sheets.length && !v.hidden_cols.length));
  ok('Sheet "Tracking Waste" & "Accuracy Stock Opname"', same(vw.sheets, ['Tracking Waste']) && same(va.sheets, ['Accuracy Stock Opname']));
  ok('EX-05 Baris 1 JAENS SPA, 2 judul laporan (tebal), 3 outlet, 4 periode, 5 kosong', vw.meta[0] === 'JAENS SPA' && vw.a1_bold && vw.meta[1] === 'TRACKING WASTE REPORT' && vw.a2_bold && va.meta[1] === 'ACCURACY STOCK OPNAME REPORT' && vw.meta[2] === 'Outlet: All Outlet' && vw.meta[3] === 'Period: December 2026 (01 Dec 2026 – 31 Dec 2026)' && vw.meta[4] === null, vw.meta[3]);
  ok('EX-03/EX-04/EX-06 Header baris 6: 10 kolom A–J / 7 kolom A–G, hijau tua teks putih tebal; data mulai baris 7', same(vw.header, HW) && vw.max_col === 10 && same(va.header, HA) && va.max_col === 7 && vw.header_style.bold && /075322$/.test(vw.header_style.fill) && /FFFFFF$/.test(vw.header_style.color));
  ok('EX-07 Freeze panes C7 (kedua file)', vw.freeze === 'C7' && va.freeze === 'C7');
  const rw = o => vw.rows.find(r => r.values[0] === o), ra = o => va.rows.find(r => r.values[0] === o);
  ok('EX-11 Month = tanggal Excel (1 Des 2026) format yyyy-mm', [...vw.rows, ...va.rows].every(r => r.is_date[1] && r.fmt[1] === 'yyyy-mm' && r.values[1] === '2026-12-01'));
  ok('EX-08 Rupiah numerik penuh (100000000, 1500000) format Rp', rw('Ubud Center').values[2] === 100000000 && rw('Ubud Center').values[3] === 1500000 && rw('Ubud Center').values[8] === 1700000 && [2, 3, 5, 6, 8].every(i => rw('Ubud Center').types[i] === 'n' && /Rp/.test(rw('Ubud Center').fmt[i])));
  ok('EX-09 Persen = pecahan numerik (0,015 · 0,02 · 0,015454…) format 0.00%', near(rw('Ubud Center').values[4], 0.015) && near(rw('Ubud Center').values[7], 0.02) && near(rw('Ubud Center').values[9], 1700000 / 110000000) && [4, 7, 9].every(i => rw('Ubud Center').fmt[i] === '0.00%'));
  ok('Accuracy & Target = pecahan (0,98 · 0,96 · 0,99) format 0.00%', near(ra('Ubud Center').values[2], 0.98) && near(ra('Ubud Center').values[3], 0.96) && near(ra('Ubud Center').values[4], 0.99) && [2, 3, 4].every(i => ra('Ubud Center').fmt[i] === '0.00%'));
  ok('EX-10 GAP = angka poin persen (−2, 1, 0) dengan format pp (bukan %)', near(ra('Ubud Center').values[5], -2) && near(ra('Ubud Center').values[6], 1) && ra('Triloka').values[5] === 0 && ra('Ubud Center').types[5] === 'n' && /pp/.test(ra('Ubud Center').fmt[5]) && !/%/.test(ra('Ubud Center').fmt[5]), ra('Ubud Center').fmt[5]);
  ok('Warna GAP di Excel: negatif merah, positif/nol hijau', /B53F3E$/.test(ra('Ubud Center').color[5]) && /1F6A35$/.test(ra('Ubud Center').color[6]) && /1F6A35$/.test(ra('Triloka').color[5]));
  ok('EX-14 Data hilang tetap "N/A" (teks), bukan 0', rw('Triloka').values[3] === 'N/A' && rw('Triloka').types[3] === 's' && rw('Bisma').values[2] === 'N/A' && rw('Shanti').values[4] === 'N/A' && ra('Shanti').values[3] === 'N/A');
  ok('Nol sah tetap 0 numerik (Shanti Waste BHP)', rw('Shanti').values[3] === 0 && rw('Shanti').types[3] === 'n');
  ok('EX-15 Tanpa Grand Total/subtotal di bawah data', vw.after_last.every(c => c === null) && va.after_last.every(c => c === null) && vw.rows.length === 4 && va.rows.length === 3);
  ok('Gaya: Outlet/Month kiri, angka kanan, Total Waste & % Total tebal, baris selang-seling', rw('Ubud Center').align[0] === 'left' && rw('Ubud Center').align[2] === 'right' && rw('Ubud Center').align[9] === 'right' && rw('Ubud Center').bold[8] && rw('Ubud Center').bold[9] && !vw.rows[0].fill[0] && !!vw.rows[1].fill[0]);
  ok('Lebar kolom wajar (tidak kosong)', vw.widths.every(w => w >= 10) && va.widths.every(w => w >= 10), vw.widths.join(',') + ' / ' + va.widths.join(','));
  ok('EX-12 Excel = tabel = rentang filter (nilai sama per baris)', vw.rows.map(r => r.values[0]).join() === m.t[0].rows.map(r => r.outlet).join() && va.rows.map(r => r.values[0]).join() === m.t[1].rows.map(r => r.outlet).join());
  if (soffice && xw.files[0]) {
    const od = fs.mkdtempSync(path.join(os.tmpdir(), 'waste-lo-'));
    let pdf = false; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', od, xw.files[0], xa.files[0]], { stdio: 'ignore', timeout: 180000 }); pdf = fs.readdirSync(od).filter(f => f.endsWith('.pdf')).length === 2; if (XOUT && pdf) fs.readdirSync(od).forEach(f => fs.copyFileSync(path.join(od, f), path.join(XOUT, 'libreoffice__' + f))); } catch (e) { pdf = false; }
    ok('LibreOffice membuka & merender kedua workbook (bukan uji MS Excel)', pdf);
  } else console.log('· LibreOffice tidak tersedia, lewati render');

  /* ===== CSV per tabel ===== */
  const cw = await csv(0, 'fixture-dec'), ca = await csv(1, 'fixture-dec');
  ok('CSV-01/CSV-02 Tombol CSV tetap; tiap tabel mengekspor dirinya (1 file per klik)', cw.n === 1 && ca.n === 1 && cw.bom && cw.name === 'HAWK-waste-tracking-waste-demo-all.csv' && ca.name === 'HAWK-waste-accuracy-stock-opname-demo-all.csv', cw.name + ' / ' + ca.name);
  ok('CSV-03 Header 10 / 7 kolom sesuai urutan tabel; tanpa Detail', same(cw.rows[0], HW) && same(ca.rows[0], HA));
  const cr = o => cw.rows.find(r => r[0] === o), car = o => ca.rows.find(r => r[0] === o);
  ok('CSV-04 Angka konsisten dengan Excel: Rupiah penuh, % dalam satuan persen presisi penuh, GAP dalam pp', cr('Ubud Center')[2] === '100000000' && near(Number(cr('Ubud Center')[4]), 1.5) && near(Number(cr('Ubud Center')[9]), 1700000 / 110000000 * 100) && car('Ubud Center')[2] === '98' && near(Number(car('Ubud Center')[5]), -2) && near(Number(car('Ubud Center')[6]), 1));
  ok('CSV N/A tetap N/A, nol tetap 0', cr('Triloka')[3] === 'N/A' && cr('Shanti')[3] === '0' && car('Shanti')[3] === 'N/A');
  ok('CSV-06 Tanpa Grand Total/subtotal', cw.rows.length === 5 && ca.rows.length === 4 && !cw.rows.some(r => /total/i.test(r[0])));
  await ev(() => { OPX.analytics.stockAccuracyTarget = OPX.analytics.__keepTarget; });

  /* ===== Injeksi rumus ===== */
  await setP('2026-10-01', '2026-10-31', 'CTR');
  const inj = await ev(async () => { const o = OPX.outlets.find(x => x.id === 'CTR'), keep = o.short; o.short = '=HYPERLINK("http://contoh.invalid")'; const a = OPX.wasteExcel.build(), b = OPX.accuracyExcel.build(); const csvs = []; const hd = OPX.download; OPX.download = (n, t) => csvs.push(t);
    document.querySelectorAll('#opx-root .an-detail-table [data-act="analytics-export"]').forEach(btn => OPX.actions['analytics-export'](btn)); OPX.download = hd; o.short = keep; return { a: Array.from(a.bytes), b: Array.from(b.bytes), csvs }; });
  const fa = path.join(TMP, 'inj-a.xlsx'), fb = path.join(TMP, 'inj-b.xlsx'); fs.writeFileSync(fa, Buffer.from(inj.a)); fs.writeFileSync(fb, Buffer.from(inj.b)); const [via, vib] = validate([fa, fb]);
  ok('EX-20 Teks mirip rumus di Excel aman sebagai teks (quotePrefix, tanpa <f>)', [via, vib].every(v => !v.has_formula && v.rows.some(r => r.values[0] === '=HYPERLINK("http://contoh.invalid")' && r.quote[0] && r.types[0] === 's')));
  ok('CSV-08 Teks mirip rumus di CSV diawali apostrof', inj.csvs.length === 2 && inj.csvs.every(t => t.includes('"\'=HYPERLINK(""http://contoh.invalid"")"')));
  await setP('2026-10-01', '2026-10-31', 'CTR'); const xc = await download(0);
  ok('Nama file outlet tunggal: Tracking_Waste_Ubud_Center_October_2026.xlsx; baris 3 nama outlet lengkap', xc.names[0] === 'Tracking_Waste_Ubud_Center_October_2026.xlsx' && xc.v.meta[2] === 'Outlet: Jaens Spa Ubud Center');
  await setP('2026-10-10', '2026-11-05', 'SHT'); const xr = await download(1);
  ok('Nama file rentang: Accuracy_Stock_Opname_Shanti_20261010-20261105.xlsx', xr.names[0] === 'Accuracy_Stock_Opname_Shanti_20261010-20261105.xlsx', xr.names[0]);

  /* ===== Tombol, status, error, kosong ===== */
  await setP('2026-10-01', '2026-10-31', 'all');
  const u = await ev(() => [...document.querySelectorAll('#opx-root .an-detail-table')].map(s => { const b = s.querySelector('.an-xlsx-btn'), c = s.querySelector('[data-act="analytics-export"]'), h = s.querySelector('.an-chart-head').getBoundingClientRect(); return { right: b.getBoundingClientRect().left > c.getBoundingClientRect().right, edge: h.right - b.getBoundingClientRect().right < 4, txt: b.textContent.trim(), bg: getComputedStyle(b).backgroundColor, color: getComputedStyle(b).color, icon: !!b.querySelector('svg') }; }));
  ok('Tombol [CSV] [Download Excel] di kanan atas tiap tabel, hijau tua teks putih, ber-ikon', u.length === 2 && u.every(x => x.right && x.edge && x.txt === 'Download Excel' && /rgb\(11, 85, 39\)/.test(x.bg) && /rgb\(255, 255, 255\)/.test(x.color) && x.icon), JSON.stringify(u[0]));
  if (SHOTS) await p.locator(SEC(0) + ' .an-chart-head').screenshot({ path: path.join(SHOTS, '05-buttons-csv-excel.png') });
  const busy = await ev(async () => { const calls = []; const keep = HLX.download, toast = OPX.toast, msgs = []; HLX.download = n => calls.push(n); OPX.toast = m => msgs.push(m); OPX.actions['waste-xlsx'](); OPX.actions['waste-xlsx'](); const during = OPX.ui.wasteXlsxBusy, other = !!OPX.ui.accuracyXlsxBusy; const btn = document.querySelector('#opx-root [data-act="waste-xlsx"]'); const txt = btn.textContent, dis = btn.disabled;
    await new Promise(r => setTimeout(r, 300)); HLX.download = keep; OPX.toast = toast; return { calls: calls.length, during, other, txt, dis, after: !OPX.ui.wasteXlsxBusy && !document.querySelector('#opx-root [data-act="waste-xlsx"]').disabled, msgs }; });
  ok('EX-17 Klik ganda: 1 unduhan, "Preparing Excel...", tombol nonaktif lalu normal; tombol tabel lain tidak ikut sibuk', busy.calls === 1 && busy.during && !busy.other && /Preparing Excel\.\.\./.test(busy.txt) && busy.dis && busy.after && /File Excel disiapkan/.test(busy.msgs[0]), JSON.stringify(busy));
  const err = await ev(async () => { const keep = HLX.xlsxReport, toast = OPX.toast, msgs = [], dl = HLX.download, calls = []; HLX.xlsxReport = () => { throw new Error('uji'); }; HLX.download = n => calls.push(n); OPX.toast = m => msgs.push(m); const w = console.warn; console.warn = () => {}; OPX.actions['accuracy-xlsx'](); await new Promise(r => setTimeout(r, 300)); HLX.xlsxReport = keep; HLX.download = dl; OPX.toast = toast; console.warn = w; return { msgs, calls: calls.length, idle: !OPX.ui.accuracyXlsxBusy }; });
  ok('EX-18 Gagal membuat workbook → "Gagal menyiapkan file Excel", tanpa unduhan/pesan sukses', err.msgs.length === 1 && err.msgs[0] === 'Gagal menyiapkan file Excel' && err.calls === 0 && err.idle, err.msgs.join('|'));
  await setP('2027-02-01', '2027-02-28', 'all');
  const empty = await ev(() => { const msgs = [], toast = OPX.toast, calls = [], dl = HLX.download; OPX.toast = m => msgs.push(m); HLX.download = n => calls.push(n); OPX.actions['waste-xlsx'](); OPX.actions['accuracy-xlsx'](); OPX.toast = toast; HLX.download = dl; return { msgs, calls: calls.length, txt: [...document.querySelectorAll('#opx-root .an-detail-table tbody')].map(t => t.textContent.trim()) }; });
  ok('FL-07/EX-19 Tanpa data: empty state existing pada kedua tabel; Excel "Tidak ada data untuk diunduh"', empty.calls === 0 && same(empty.msgs, ['Tidak ada data untuk diunduh', 'Tidak ada data untuk diunduh']) && empty.txt.every(t => t === 'Tidak ada data pada periode dan pencarian ini.'), JSON.stringify(empty));
  if (SHOTS) await (await sec(0)).screenshot({ path: path.join(SHOTS, '09-empty-state.png') });

  /* ===== UI: freeze, responsif, pencarian, detail, sumber ===== */
  await setP('2026-01-01', '2026-10-31', 'all');
  for (const i of [0, 1]) {
    const f = await ev(k => { const s = document.querySelectorAll('#opx-root .an-detail-table')[k], w = s.querySelector('.table-wrap'), th = [...s.querySelectorAll('thead th')], td = [...s.querySelectorAll('tbody tr:first-child td')], cs = e => getComputedStyle(e);
      const sticky = [0, 1].every(j => cs(td[j]).position === 'sticky' && cs(th[j]).position === 'sticky'), bg = [0, 1].map(j => cs(td[j]).backgroundColor), x0 = [td[0].getBoundingClientRect().left, td[1].getBoundingClientRect().left];
      w.scrollLeft = 9999; const x1 = [td[0].getBoundingClientRect().left, td[1].getBoundingClientRect().left], gap = td[1].getBoundingClientRect().left - td[0].getBoundingClientRect().right, hdr = Math.abs(th[1].getBoundingClientRect().left - td[1].getBoundingClientRect().left), last = td[td.length - 1].getBoundingClientRect(), wr = w.getBoundingClientRect();
      const res = { sticky, bg, stay: Math.abs(x0[0] - x1[0]) < 1 && Math.abs(x0[1] - x1[1]) < 1, gap, hdr, lastVisible: last.right <= wr.right + 1, scrolls: w.scrollWidth > w.clientWidth }; w.scrollLeft = 0; return res; }, i);
    ok(`UI-0${3 + i}/UI-05 ${i ? 'Accuracy' : 'Tracking Waste'}: Outlet & Month beku saat scroll, header sejajar, latar opak, tanpa tumpang tindih, Detail terjangkau`, f.sticky && f.stay && f.hdr < 1 && Math.abs(f.gap) <= 1 && f.bg.every(x => !/rgba\(0, 0, 0, 0\)/.test(x)) && f.lastVisible, JSON.stringify(f));
  }
  if (SHOTS) { await p.locator(SEC(0) + ' .table-wrap').evaluate(w => { w.scrollLeft = 500; }); await (await sec(0)).screenshot({ path: path.join(SHOTS, '03-tracking-scrolled-frozen-outlet-month.png') }); await go(); }
  const align = await ev(() => { const td = [...document.querySelectorAll('#opx-root .an-detail-table')[0].querySelectorAll('tbody tr:first-child td')]; return td.slice(0, 10).map(t => getComputedStyle(t).textAlign); });
  ok('Rata: Outlet/Month kiri, mata uang & persen kanan', align[0] === 'left' && align[1] === 'left' && align.slice(2).every(a => a === 'right'), align.join(','));
  for (const [w, h, t] of [[1024, 800, 'UI-07 Tablet 1024'], [390, 844, 'Mobile 390']]) {
    await p.setViewportSize({ width: w, height: h }); await go();
    const r = await ev(() => { const s = [...document.querySelectorAll('#opx-root .an-detail-table')]; return { inner: s.map(x => x.querySelector('.table-wrap').scrollWidth >= x.querySelector('.table-wrap').clientWidth), page: document.documentElement.scrollWidth <= window.innerWidth + 1, btn: s.every(x => { const b = x.querySelector('.an-xlsx-btn').getBoundingClientRect(); return b.width > 0 && b.right <= window.innerWidth + 1; }), frozen: s.every(x => { const td = x.querySelectorAll('tbody tr:first-child td'), wr = x.querySelector('.table-wrap').getBoundingClientRect(); return td[1].getBoundingClientRect().right < wr.right - 40; }) }; });
    ok(`${t}: scroll hanya di dalam tabel, tanpa overflow halaman, tombol terjangkau, kolom beku tidak menutup semua isi`, r.page && r.btn && r.frozen, JSON.stringify(r));
    if (SHOTS) { await p.locator(SEC(0) + ' .table-wrap').evaluate(x => { x.scrollLeft = 300; }); await (await sec(0)).screenshot({ path: path.join(SHOTS, `0${w === 390 ? 6 : 4}-viewport-${w}-scrolled.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 }); await go();
  ok('UI-06 Desktop tanpa overflow halaman', await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await p.fill(SEC(0) + ' #analytics-table-query', 'Bisma'); await p.click(SEC(0) + ' [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('UI-08 Cari "Bisma" → 10 baris di kedua tabel (pencarian bersama existing)', /^10 baris/.test(await p.textContent(SEC(0) + ' .an-table-tools span')) && /^10 baris/.test(await p.textContent(SEC(1) + ' .an-table-tools span')));
  await p.fill(SEC(0) + ' #analytics-table-query', '2026-03'); await p.click(SEC(0) + ' [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('UI-08 Cari "2026-03" → 4 baris', (await rowsUi(0)).length === 4 && (await rowsUi(0)).every(r => r[1] === '2026-03'));
  const xs = await download(0), cs2 = await csv(1);
  ok('Ekspor mengabaikan pencarian (perilaku ekspor existing): 40 baris', xs.v.rows.length === 40 && cs2.rows.length === 41);
  await setP('2026-01-01', '2026-10-31', 'all');
  await p.click(`${SEC(1)} tbody tr:nth-child(2) [data-act="analytics-detail"]`); await p.waitForTimeout(200);
  let modal = await ev(() => (document.querySelector('.modal, [role="dialog"]') || {}).innerText || '');
  ok('UI-10 Detail Accuracy: outlet + bulan yang benar (Shanti 2026-01), 7 field, catatan basis', HA.every(h => modal.includes(h)) && /Shanti/.test(modal) && /2026-01/.test(modal) && /Basis demo/.test(modal), modal.slice(0, 120).replace(/\n/g, ' | '));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, '10-detail-accuracy.png') });
  await p.keyboard.press('Escape'); await go();
  await p.click(`${SEC(0)} tbody tr:nth-child(3) [data-act="analytics-detail"]`); await p.waitForTimeout(200);
  modal = await ev(() => (document.querySelector('.modal, [role="dialog"]') || {}).innerText || '');
  ok('UI-10 Detail Tracking Waste: Triloka 2026-01, 10 field', HW.every(h => modal.includes(h)) && /Triloka/.test(modal) && /2026-01/.test(modal));
  await p.keyboard.press('Escape'); await go();
  await p.click(SEC(1) + ' [data-act="analytics-source"]'); await p.waitForTimeout(200);
  ok('UI-11 Lihat sumber & riwayat tetap berfungsi', await ev(() => !!document.querySelector('.modal, [role="dialog"], .drawer')));
  await p.keyboard.press('Escape');

  /* ===== RBAC ===== */
  await as('spv-CTR'); await setP('2026-10-01', '2026-10-31');
  const spv = await ev(() => ({ can: OPX.analytics.canViewDashboard('waste'), t: (OPX.analytics.model('waste').tables || []).map(t => t.rows.map(r => r.outletId)) }));
  const xSpv = spv.can ? await download(0) : null, aSpv = spv.can ? await download(1) : null;
  ok('FL-09/EX-16 Supervisor Ubud Center: tabel & Excel hanya outlet sendiri', spv.can ? spv.t.every(r => r.length && r.every(o => o === 'CTR')) && xSpv.v.rows.every(r => r.values[0] === 'Ubud Center') && aSpv.v.rows.every(r => r.values[0] === 'Ubud Center') : true, `canView=${spv.can}`);
  const den = await ev(() => { const msgs = [], toast = OPX.toast; OPX.toast = m => msgs.push(m); const keep = OPX.analytics.canViewDashboard; OPX.analytics.canViewDashboard = () => false; OPX.actions['waste-xlsx'](); const b = OPX.wasteExcel.build(); OPX.analytics.canViewDashboard = keep; OPX.toast = toast; return { msgs, err: b.error }; });
  ok('Akses ditolak → ekspor ditolak di fungsi data (bukan hanya tombol)', den.err === 'denied' && den.msgs[0] === 'Ekspor di luar lingkup akun ini.');
  await as('mgr-eni');

  /* ===== Regresi ===== */
  await setP('2026-10-01', '2026-10-31', 'all');
  const capCsv = await (async () => { await p.goto(BASE + 'portal.html#op-analytics-capacity'); await p.waitForTimeout(250); await hook(); await p.click('#opx-root [data-act="analytics-export"]'); const r = await ev(() => window.__csv[0] || {}); await unhook(); return r; })();
  ok('CSV-09 CSV dashboard lain tetap (Capacity: nama & header NP-015)', capCsv.n === 'HAWK-capacity-demo-all.csv' && /Occupancy Room/.test(capCsv.t || ''));
  ok('Capacity & Revenue tetap tabel NP-015/NP-014', await (async () => { await p.goto(BASE + 'portal.html#op-analytics-revenue'); await p.waitForTimeout(250); const a = await ev(() => document.querySelector('#opx-root .an-daily h3').textContent === 'DAILY REVENUE PERFORMANCE' && !!document.querySelector('#opx-root [data-act="daily-rev-xlsx"]')); await p.goto(BASE + 'portal.html#op-analytics-capacity'); await p.waitForTimeout(250); return a && await ev(() => !!document.querySelector('#opx-root .an-daily-f2 [data-act="cap-xlsx"]') && !document.querySelector('#opx-root .an-acc7, #opx-root .an-waste10')); })());
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage({ viewport: { width: 1440, height: 950 } }); await q.goto(url + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(500);
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR', 'hosp-jro-okta']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; for (const [f, t] of [['2026-10-01', '2026-10-31'], ['2026-01-01', '2026-10-31']]) { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t;
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); if (d.id === 'grooming') { m.table = null; m.cards = null; /* NP-022: scorecard D13 diuji di op-shift-scorecards */ m.charts = m.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; /* NP-019 */ } /* NP-018: tabel D13 diuji di op-shift-checklist-summary */ o[acc + '/' + f + '/' + d.id] = d.id === 'waste' ? { cards: m.cards, charts: m.charts.filter(c => !c.trend) /* NP-017: Diagram 05/06 diuji di op-waste-accuracy-trend */, table: m.table, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : m; }); } } return JSON.stringify(o); });
      await q.goto(url + 'portal.html#op-analytics-waste'); await q.waitForTimeout(400);
      const dom = await q.evaluate(() => ({ kpi: (document.querySelector('#opx-root .an-kpis, #opx-root .an-kpi-grid') || {}).innerText || '', charts: [...document.querySelectorAll('#opx-root .an-chart-card:not(.an-trend-card)')].map(c => c.innerText) }));
      await q.close(); return { models: JSON.parse(r), dom }; };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b.models).filter(k => !same(a.models[k], b.models[k]));
    ok('Regresi vs main: kartu, diagram (termasuk Waste Contribution by Outlet), register Waste & seluruh dashboard lain identik (3 akun, 2 periode)', diff.length === 0, diff.join(','));
    ok('Regresi vs main: tampilan scorecard & 4 diagram Waste identik', same(a.dom, b.dom));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-waste-accuracy-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
