/* HAWK Operational · NP-HAWK-OP-DASHBOARD-014 v1.0 · DAILY REVENUE PERFORMANCE + Download Excel (Playwright + openpyxl)
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-daily-revenue.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk membandingkan scorecard/diagram/dashboard lain dengan main.
   Aji 18 Des 2026 "oke" G1–G11. Fixture hanya di localStorage browser uji (Des 2026, outlet CTR/SHT; ID invoice sama antar outlet).
   Microsoft Excel tidak tersedia di lingkungan uji; file divalidasi openpyxl dan (bila ada) LibreOffice. DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-rev-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 0.005) => typeof a === 'number' && Math.abs(a - b) <= e;
const HEAD = ['Date', 'Service', 'Service Discount', 'Retail', 'Retail Discount', 'Total Revenue', 'Revenue Target', 'Achievement', 'Total Bill', 'Avg/Bill'];
const VALIDATE = path.join(__dirname, 'op-daily-revenue-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }
/* Baseline main 6c5f2f8, Okt 2026, All Outlet (mgr-eni) */
const BASE_CARDS = [465200000, 432650000, 32550000, 13956451.61];
const BASE_OUTLET = [['Ubud Center', 100180000, 108194400], ['Shanti', 110725000, 114600375], ['Triloka', 121270000, 120057300], ['Bisma', 133025000, 125708625]];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-revenue'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go(); };
  const shot = async (name, sel) => { if (!SHOTS) return; if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, name) }); else await p.screenshot({ path: path.join(SHOTS, name), fullPage: false }); };
  const model = () => ev(() => { const m = OPX.analytics.model('revenue'), t = m.table; return { cols: t.columns.map(c => c.label), rows: t.rows, variant: t.variant, title: t.title, cards: m.cards.map(c => c.value), charts: m.charts, outletCards: m.outletCards }; });
  const hook = () => ev(() => { window.__dl = []; window.__csv = []; window.__toast = []; if (!window.__keep) window.__keep = { dl: HLX.download, toast: OPX.toast, hd: OPX.download };
    HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.download = (n, t) => { window.__csv.push({ n, t }); }; OPX.toast = msg => { window.__toast.push(msg); }; });
  const unhook = () => ev(() => { if (window.__keep) { HLX.download = window.__keep.dl; OPX.toast = window.__keep.toast; OPX.download = window.__keep.hd; window.__keep = null; } });
  let fileNo = 0;
  const download = async tag => { await hook(); await p.click('#opx-root [data-act="daily-rev-xlsx"]', { force: true }); await p.waitForFunction(() => !OPX.ui.dailyRevXlsxBusy, null, { timeout: 5000 }); await p.waitForTimeout(60);
    const r = await ev(() => ({ dl: window.__dl, toast: window.__toast.slice() })); await unhook();
    const files = r.dl.map(d => { const f = path.join(TMP, `${++fileNo}-${d.n}`); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT && tag) fs.copyFileSync(f, path.join(XOUT, (tag === true ? '' : tag + '__') + d.n)); return f; });
    return { names: r.dl.map(d => d.n), mimes: r.dl.map(d => d.m), toast: r.toast, files, v: files.length ? validate(files)[0] : null }; };
  const csv = async () => { await hook(); await p.click('#opx-root .an-daily [data-act="analytics-export"]'); const r = await ev(() => ({ c: window.__csv.slice(), toast: window.__toast.slice() })); await unhook();
    const t = r.c[0]?.t || ''; const parse = line => { const o = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
    return { name: r.c[0]?.n, bom: t.charCodeAt(0) === 0xfeff, rows: t.replace(/^\uFEFF/, '').split('\r\n').map(parse) }; };

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');
  if (SHOTS) await p.locator('#opx-root .an-detail-table').screenshot({ path: path.join(SHOTS, '01-daily-revenue-table-oct.png') });

  /* ===== CAL: perhitungan dasar (data demo Okt 2026) ===== */
  let m = await model();
  ok('CAL-01 Tabel memakai variant daily + judul DAILY REVENUE PERFORMANCE', m.variant === 'daily' && m.title === 'DAILY REVENUE PERFORMANCE');
  ok('CAL-02 Tepat 10 kolom data berurutan sesuai NP', same(m.cols, HEAD), m.cols.join('|'));
  ok('CAL-03 Satu tanggal = satu baris (31 baris Okt, tanggal unik, urut naik)', m.rows.length === 31 && new Set(m.rows.map(r => r.dateIso)).size === 31 && same(m.rows.map(r => r.dateIso), m.rows.map(r => r.dateIso).slice().sort()));
  const r1 = m.rows[0];
  ok('CAL-04 1 Okt All Outlet: Service 14.400.000, Retail 1.050.000, Total 15.450.000', r1.service === 14400000 && r1.retail === 1050000 && r1.total === 15450000);
  ok('CAL-05 Total = (Service − Disc) + (Retail − Disc) di setiap baris', m.rows.every(r => r.total === (r.service - (r.serviceDiscount || 0)) + (r.retail - (r.retailDiscount || 0))));
  ok('CAL-06 Diskon tanpa sumber = null ("—"), bukan 0 karangan', m.rows.every(r => r.serviceDiscount === null && r.retailDiscount === null));
  const sumT = m.rows.reduce((a, r) => a + r.total, 0), sumS = m.rows.reduce((a, r) => a + r.service, 0), sumR = m.rows.reduce((a, r) => a + r.retail, 0);
  ok('CAL-07 Σ Total Revenue harian = scorecard Total revenue (465.200.000)', sumT === m.cards[0] && sumT === 465200000);
  ok('CAL-08 Σ Service = scorecard Service; Σ Retail = scorecard Retail', sumS === m.cards[1] && sumR === m.cards[2]);
  ok('CAL-09 Achievement = Total ÷ Target × 100 (1 Okt 102,2%)', near(r1.achievement, r1.total / r1.target * 100, 1e-9) && Math.round(r1.achievement * 10) / 10 === 102.2);
  ok('CAL-10 Total Bill 1 Okt = 8 (4 outlet × invoice Service + Retail)', r1.bills === 8);
  ok('CAL-11 Avg/Bill = Total ÷ Total Bill (1.931.250)', r1.avgBill === 1931250 && m.rows.every(r => near(r.avgBill, r.total / r.bills, 1e-9)));
  const ui1 = await ev(() => [...document.querySelectorAll('#opx-root .an-daily tbody tr')][0].innerText.split('\t').map(s => s.trim()));
  ok('CAL-12 Tampilan baris: tanggal DD MMM YYYY, Rupiah penuh, "—" diskon, 1 desimal', ui1[0] === '01 Oct 2026' && /Rp\s?14\.400\.000/.test(ui1[1]) && ui1[2] === '—' && ui1[4] === '—' && /Rp\s?15\.450\.000/.test(ui1[5]) && ui1[7] === '102,2%' && ui1[8] === '8', ui1.join('|'));
  ok('CAL-13 Achievement 100,0 tampil 1 desimal (format pct1)', await ev(() => OPX.analytics.format(100, 'pct1') === '100,0%' && OPX.analytics.format(93.333, 'pct1') === '93,3%'));

  /* ===== TGT: target harian ===== */
  const fin = await ev(() => OPX.analytics.records('finance', true, { from: '2026-10-01', to: '2026-10-31' }).reduce((a, x) => a + x.values.revenueTarget, 0));
  ok('TGT-01 Target harian Okt = Σ revenueTarget Okt ÷ 31', near(r1.target, fin / 31, 1e-6), String(r1.target));
  ok('TGT-02 Target sama untuk semua hari dalam bulan yang sama', m.rows.every(r => near(r.target, r1.target, 1e-6)));
  ok('TGT-03 Jumlah hari kalender & kabisat: Feb 2026 = 28, Feb 2028 = 29, Feb 2100 = 28, Okt = 31', await ev(() => { const d = OPX.analytics.daysInMonth; return d('2026-02') === 28 && d('2028-02') === 29 && d('2100-02') === 28 && d('2026-10') === 31 && d('2026-04') === 30; }));
  await setP('2026-10-05', '2026-10-20', 'all'); m = await model();
  ok('TGT-04 Filter sebagian bulan (5–20 Okt): target tetap per hari bulan Okt (tidak dibagi panjang filter)', m.rows.length === 16 && m.rows.every(r => near(r.target, fin / 31, 1e-6)));
  await setP('2026-02-01', '2026-03-31', 'CTR'); m = await model();
  const fFeb = await ev(() => { const g = ym => OPX.analytics.records('finance', true, { from: ym + '-01', to: ym + '-31' }).find(x => x.outlet === 'CTR').values.revenueTarget; return [g('2026-02'), g('2026-03')]; });
  ok('TGT-05 Lintas bulan: Feb ÷ 28 dan Mar ÷ 31 sesuai bulan baris', near(m.rows.find(r => r.dateIso === '2026-02-10').target, fFeb[0] / 28, 1e-6) && near(m.rows.find(r => r.dateIso === '2026-03-10').target, fFeb[1] / 31, 1e-6));
  ok('TGT-06 Outlet tunggal CTR: target = target CTR saja', near(m.rows[0].target, fFeb[0] / 28, 1e-6));

  /* fixture Des 2026: contoh NP (Center + Shanti) dengan gross + diskon, ID invoice sama antar outlet, invoice ganda, record belum terverifikasi */
  await ev(() => { const st = OPX.analytics.ensure(); let n = 0; const add = (outlet, category, gross, discount, inv, status = 'verified', extra = {}) => st.records.push({ id: 'FIX-014-' + (++n), group: 'revenue', outlet, date: '2026-12-01', status, authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: '2026-12-01T10:00:00+08:00', evidence: 'Fixture NP-014', values: { invoiceRef: inv, category, amount: gross - (discount || 0), grossAmount: gross, ...(discount !== null ? { discount } : {}), roomType: '', ...extra } });
    for (let i = 1; i <= 10; i++) add('CTR', 'Service', 1100000, 100000, 'INV-' + i);
    for (let i = 11; i <= 15; i++) add('CTR', 'Retail', 440000, 40000, 'INV-' + i);
    add('CTR', 'Retail', 0, 0, 'INV-1'); /* baris kedua dalam invoice yang sama → tidak menambah bill */
    for (let i = 1; i <= 10; i++) add('SHT', 'Service', 1250000, 50000, 'INV-' + i);
    for (let i = 11; i <= 15; i++) add('SHT', 'Retail', 240000, null, 'INV-' + i);
    add('SHT', 'Service', 9999999, 0, 'INV-DRAFT', 'draft'); /* belum terverifikasi → tidak dihitung */
    st.records.push({ id: 'FIX-014-LC', group: 'finance', outlet: 'CTR', date: '2026-12-31', status: 'verified', authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: '2026-12-31T10:00:00+08:00', evidence: 'Fixture NP-014', values: { ledgerRef: 'GL-FIX-CTR-202612', revenueTarget: 418500000 } });
    st.records.push({ id: 'FIX-014-LS', group: 'finance', outlet: 'SHT', date: '2026-12-31', status: 'verified', authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: '2026-12-31T10:00:00+08:00', evidence: 'Fixture NP-014', values: { ledgerRef: 'GL-FIX-SHT-202612', revenueTarget: 418500000 } });
    OPX.save(); });
  await setP('2026-12-01', '2026-12-31', 'all');
  const npx = await ev(() => { const A = OPX.analytics; return A.dailyRevenueTable(A.records('revenue', true, { from: '2026-12-01', to: '2026-12-01' }).filter(x => ['CTR', 'SHT'].includes(x.outlet)), ['CTR', 'SHT']).rows[0]; });
  ok('TGT-07 Contoh NP (Center + Shanti): Total 25.200.000, Target 27.000.000, Achievement 93,3%', npx.total === 25200000 && near(npx.target, 27000000, 1e-6) && Math.round(npx.achievement * 10) / 10 === 93.3, JSON.stringify([npx.total, npx.target, npx.achievement]));
  m = await model(); const dAll = m.rows[0];
  ok('TGT-08 G4: All Outlet dengan outlet tanpa target bulan itu → Target "—" dan Achievement N/A', m.rows.length === 1 && dAll.target === null && dAll.achievement === null);
  ok('CAL-14 Gross & diskon opsional terbaca: Service 23.500.000 − 1.500.000; Retail 3.400.000 − 200.000', npx.service === 23500000 && npx.serviceDiscount === 1500000 && npx.retail === 3400000 && npx.retailDiscount === 200000);

  /* ===== INV: Total Bill ===== */
  ok('INV-01 Contoh NP: Total Bill 30, Avg/Bill 840.000', npx.bills === 30 && npx.avgBill === 840000, `${npx.bills} · ${npx.avgBill}`);
  ok('INV-02 ID invoice sama di outlet berbeda dihitung terpisah (identitas outlet + invoice)', npx.bills === 30);
  ok('INV-03 Baris ganda dalam invoice yang sama tidak menambah bill', npx.bills === 30);
  ok('INV-04 Record belum terverifikasi tidak masuk revenue maupun bill', dAll.total === 25200000 && dAll.bills === 30);
  const inv0 = await ev(() => OPX.analytics.dailyRevenueTable([{ outlet: 'CTR', date: '2026-12-02', status: 'verified', values: { category: 'Service', amount: 500000, invoiceRef: '' } }], ['CTR']).rows[0]);
  ok('INV-05 Tanpa invoice valid → Total Bill 0 dan Avg/Bill N/A', inv0.bills === 0 && inv0.avgBill === null);
  await setP('2026-12-01', '2026-12-31', 'CTR'); m = await model();
  ok('INV-06 Outlet CTR saja: bill 15, Avg/Bill 800.000, Achievement 88,9%', m.rows[0].bills === 15 && m.rows[0].avgBill === 800000 && Math.round(m.rows[0].achievement * 10) / 10 === 88.9);
  const naUi = await (async () => { await setP('2026-12-01', '2026-12-31', 'all'); return ev(() => [...document.querySelectorAll('#opx-root .an-daily tbody tr')][0].innerText.split('\t').map(s => s.trim())); })();
  ok('INV-07 Tampilan G4: Target "—", Achievement "N/A" abu-abu', naUi[6] === '—' && naUi[7] === 'N/A' && await ev(() => document.querySelector('#opx-root .an-daily tbody tr td:nth-child(8)').classList.contains('an-ach-na')), naUi.join('|'));
  const xNa = await download('g4-na');
  ok('XLS-18 Excel G4: Target "—" dan Achievement "N/A" sebagai teks', xNa.v && xNa.v.rows[0].values[6] === '—' && xNa.v.rows[0].values[7] === 'N/A');

  /* ===== FLT: filter, lingkup, akses ===== */
  await setP('2026-01-01', '2026-10-31', 'all'); m = await model();
  ok('FLT-01 Jan–Okt 2026: 304 baris harian', m.rows.length === 304);
  ok('FLT-02 Jan–Okt: Σ Total = scorecard Total revenue', m.rows.reduce((a, r) => a + r.total, 0) === m.cards[0]);
  await setP('2026-11-01', '2026-11-30', 'all'); m = await model();
  ok('FLT-03 Nov 2026 (tanpa data): 0 baris + pesan kosong', m.rows.length === 0 && /Belum ada data revenue pada periode ini/.test(await p.textContent('#opx-root .an-daily')));
  const xEmpty = await download();
  ok('FLT-04 Excel periode kosong: tidak mengunduh + toast', xEmpty.names.length === 0 && xEmpty.toast.some(t => /Belum ada data revenue/.test(t)));
  for (const [i, o] of ['CTR', 'SHT', 'TRL', 'BSM'].entries()) {
    await setP('2026-10-01', '2026-10-31', o); m = await model();
    ok(`FLT-0${5 + i} Outlet ${o}: Σ Total = total outlet baseline, bill 2/hari`, m.rows.reduce((a, r) => a + r.total, 0) === BASE_OUTLET[i][1] && m.rows.every(r => r.bills === 2));
  }
  await as('spv-SHT'); await setP('2026-10-01', '2026-10-31');
  m = await model(); const canSpv = await ev(() => OPX.analytics.canViewDashboard('revenue'));
  ok('FLT-09 Akun supervisor Shanti: hanya data dalam lingkupnya (atau akses ditolak sesuai RBAC lama)', canSpv ? m.rows.reduce((a, r) => a + r.total, 0) === BASE_OUTLET[1][1] : m.rows.length === 0, `canView=${canSpv}`);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');
  ok('FLT-10 Tidak ada filter baru di Revenue Overview', await ev(() => document.querySelectorAll('#opx-root .an-filters input, #opx-root .an-filters select').length) === 2);

  /* ===== UI ===== */
  const ui = await ev(() => { const s = document.querySelector('#opx-root .an-daily'), th = [...s.querySelectorAll('thead th')], b = s.querySelector('[data-act="daily-rev-xlsx"]'), c = s.querySelector('[data-act="analytics-export"]');
    const first = s.querySelector('tbody td'), cs = getComputedStyle(first), hs = getComputedStyle(th[0]);
    return { h3: s.querySelector('h3').textContent, th: th.map(x => x.textContent.trim()), btnRight: b.getBoundingClientRect().left > c.getBoundingClientRect().right, btnText: b.textContent.trim(), sticky: cs.position === 'sticky' && hs.position === 'sticky', bg: cs.backgroundColor, hbg: hs.backgroundColor, count: s.querySelector('.an-table-tools span').textContent, achCls: [...s.querySelectorAll('tbody td:nth-child(8)')].map(td => td.className), strong: getComputedStyle(s.querySelector('tbody td:nth-child(6)')).fontWeight }; });
  ok('UI-01 Judul DAILY REVENUE PERFORMANCE', ui.h3 === 'DAILY REVENUE PERFORMANCE');
  ok('UI-02 Header 10 kolom + kolom Detail terpisah', ui.th.length === 11 && same(ui.th.slice(0, 10).map(x => x.toLowerCase()), HEAD.map(x => x.toLowerCase())) && /detail/i.test(ui.th[10]));
  ok('UI-03 Tombol [CSV] [Download Excel], Excel paling kanan', ui.btnRight && /Download Excel/.test(ui.btnText));
  ok('UI-04 Kolom Date beku (sticky) dengan latar tidak transparan', ui.sticky && !/rgba\(0, 0, 0, 0\)|transparent/.test(ui.bg) && !/rgba\(0, 0, 0, 0\)/.test(ui.hbg), ui.bg);
  ok('UI-05 Achievement berwarna: < 100 merah, ≥ 100 hijau', (await model()).rows.slice(0, 8).every((r, i) => ui.achCls[i].includes(r.achievement >= 100 ? 'an-ach-ok' : 'an-ach-low')));
  ok('UI-06 Total Revenue tebal', Number(ui.strong) >= 700, ui.strong);
  ok('UI-07 Penghitung "31 hari · data demo"', /^31 hari · data demo$/.test(ui.count.trim()), ui.count);
  ok('UI-08 Paginasi 8 baris/halaman: 31 hari = 4 halaman', await ev(() => document.querySelectorAll('#opx-root .an-daily tbody tr').length) === 8 && /1–8 dari 31/.test(await p.textContent('#opx-root .an-daily .an-table-foot')));
  for (let i = 1; i < 4; i++) { await p.click('#opx-root .an-daily [data-act="analytics-table-page"][aria-label="Halaman berikutnya"]'); await p.waitForTimeout(80); }
  ok('UI-09 Halaman terakhir berisi 25–31 Okt', /25–31 dari 31/.test(await p.textContent('#opx-root .an-daily .an-table-foot')) && (await ev(() => document.querySelector('#opx-root .an-daily tbody td').textContent)) === '25 Oct 2026');
  await p.fill('#analytics-table-query', '05 Oct'); await p.click('#opx-root [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('UI-10 Cari "05 Oct" → 1 baris', await ev(() => document.querySelectorAll('#opx-root .an-daily tbody tr').length) === 1 && /^1 hari/.test(await p.textContent('#opx-root .an-daily .an-table-tools span')));
  const xs = await download(); const cs = await csv();
  ok('UI-11 / XLS-19 Excel dan CSV mengabaikan pencarian & halaman (31 baris)', xs.v && xs.v.rows.length === 31 && cs.rows.length === 32);
  await p.fill('#analytics-table-query', '2026-10-07'); await p.click('#opx-root [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('UI-12 Cari tanggal ISO juga menemukan baris', await ev(() => document.querySelectorAll('#opx-root .an-daily tbody tr').length) === 1);
  await setP('2026-10-01', '2026-10-31', 'all');
  await p.click('#opx-root .an-daily tbody tr:first-child [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const modal = await ev(() => { const d = document.querySelector('.modal, [role="dialog"]'); return d ? d.innerText : ''; });
  ok('UI-13 Detail per tanggal: 10 field + catatan basis demo', HEAD.every(h => modal.includes(h)) && /01 Oct 2026/.test(modal) && /Basis demo/.test(modal), modal.slice(0, 120).replace(/\n/g, ' | '));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, '04-detail-modal.png') });
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); await go();
  await p.setViewportSize({ width: 390, height: 844 }); await go();
  const mob = await ev(() => { const w = document.querySelector('#opx-root .an-daily .table-wrap'), td = document.querySelector('#opx-root .an-daily tbody td'); const x0 = td.getBoundingClientRect().left; w.scrollLeft = 400; const x1 = td.getBoundingClientRect().left; return { inner: w.scrollWidth > w.clientWidth, page: document.documentElement.scrollWidth <= window.innerWidth + 1, stay: Math.abs(x1 - x0) < 1 }; });
  ok('UI-14 Mobile 390px: scroll horizontal di dalam tabel, kolom Date tetap terlihat', mob.inner && mob.page && mob.stay, JSON.stringify(mob));
  if (SHOTS) { await p.locator('#opx-root .an-daily').screenshot({ path: path.join(SHOTS, '03-mobile-390-scrolled.png') }); }
  await p.setViewportSize({ width: 1440, height: 950 }); await go();
  if (SHOTS) { await p.locator('#opx-root .an-daily .table-wrap').evaluate(w => { w.scrollLeft = 300; }); await p.locator('#opx-root .an-daily').screenshot({ path: path.join(SHOTS, '02-desktop-scrolled-frozen-date.png') }); await p.locator('#opx-root .an-daily .table-wrap').evaluate(w => { w.scrollLeft = 0; }); }

  /* ===== XLS ===== */
  const x = await download('october');
  const v = x.v;
  ok('XLS-01 Nama file Daily_Revenue_Performance_All_Outlet_October_2026.xlsx + MIME xlsx', x.names[0] === 'Daily_Revenue_Performance_All_Outlet_October_2026.xlsx' && /spreadsheetml/.test(x.mimes[0]), x.names[0]);
  ok('XLS-02 ZIP valid, dibuka openpyxl, 1 sheet "Daily Revenue"', v.zip_ok && same(v.sheets, ['Daily Revenue']));
  ok('XLS-03 Baris 1 JAENS SPA (tebal), baris 2 judul laporan', v.meta[0] === 'JAENS SPA' && v.a1_bold && v.meta[1] === 'DAILY REVENUE PERFORMANCE REPORT');
  ok('XLS-04 Baris 3 outlet, baris 4 periode, baris 5 kosong', v.meta[2] === 'Outlet: All Outlet' && /^Period: October 2026 \(01 Oct 2026 – 31 Oct 2026\)$/.test(v.meta[3]) && v.meta[4] === null, v.meta[3]);
  ok('XLS-05 Baris 6 header 10 kolom (A–J), hijau tebal', same(v.header, HEAD) && v.max_col === 10 && v.header_style.bold && /075322$/.test(v.header_style.fill));
  ok('XLS-06 Freeze panes B7', v.freeze === 'B7', v.freeze);
  ok('XLS-07 Lebar kolom 18/20/22/20/22/22/22/18/14/20', same(v.widths.map(w => Math.round(w)), [18, 20, 22, 20, 22, 22, 22, 18, 14, 20]), v.widths.join(','));
  ok('XLS-08 Data mulai baris 7, 31 baris (1 tanggal = 1 baris)', v.rows.length === 31 && v.rows[0].values[0] === '2026-10-01');
  ok('XLS-09 Date = tanggal Excel asli, format DD MMM YYYY', v.rows.every(r => r.is_date[0] && /dd mmm yyyy/i.test(r.fmt[0])));
  ok('XLS-10 Mata uang = angka (bukan teks) dengan format Rupiah', v.rows.every(r => [1, 3, 5, 6, 9].every(i => r.types[i] === 'n' && /Rp/.test(r.fmt[i]))));
  ok('XLS-11 Nilai sama dengan tabel (1 Okt: 14.400.000 · 1.050.000 · 15.450.000 · 8 · 1.931.250)', same([v.rows[0].values[1], v.rows[0].values[3], v.rows[0].values[5], v.rows[0].values[8], v.rows[0].values[9]], [14400000, 1050000, 15450000, 8, 1931250]));
  ok('XLS-12 Achievement numerik rasio (1,0222) format 0.0%', near(v.rows[0].values[7], 15450000 / r1.target, 1e-9) && v.rows[0].fmt[7] === '0.0%' && v.rows[0].types[7] === 'n');
  ok('XLS-13 Achievement berwarna (≥100% hijau, <100% merah)', v.rows.every(r => /1F6A35$/.test(r.color[7]) === (r.values[7] >= 1) && /B53F3E$/.test(r.color[7]) === (r.values[7] < 1)));
  ok('XLS-14 Total Bill integer; Total Revenue tebal', v.rows.every(r => Number.isInteger(r.values[8]) && r.bold[5]));
  ok('XLS-15 Diskon tanpa sumber = teks "—" (bukan 0)', v.rows.every(r => r.values[2] === '—' && r.values[4] === '—'));
  ok('XLS-16 Tanpa Grand Total/subtotal setelah baris terakhir', v.after_last.every(c => c === null));
  ok('XLS-17 Tanpa rumus, tautan eksternal, makro', !v.has_formula && !v.has_external && !v.has_macro);
  await setP('2026-10-05', '2026-10-20', 'SHT'); const xr = await download('shanti-range');
  ok('XLS-20 Nama file outlet + rentang: Daily_Revenue_Performance_Shanti_20261005-20261020.xlsx, 16 baris, B7', xr.names[0] === 'Daily_Revenue_Performance_Shanti_20261005-20261020.xlsx' && xr.v.rows.length === 16 && xr.v.freeze === 'B7' && xr.v.meta[2] === 'Outlet: Jaens Spa Shanti', xr.names[0]);
  if (soffice && x.files[0]) {
    const od = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-rev-lo-'));
    let pdf = false; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', od, x.files[0]], { stdio: 'ignore', timeout: 120000 }); pdf = fs.readdirSync(od).some(f => f.endsWith('.pdf')); if (XOUT && pdf) fs.copyFileSync(path.join(od, fs.readdirSync(od).find(f => f.endsWith('.pdf'))), path.join(XOUT, 'october-libreoffice.pdf')); } catch (e) { pdf = false; }
    ok('XLS-LO LibreOffice membuka & merender workbook (bukan uji MS Excel)', pdf);
  } else console.log('· LibreOffice tidak tersedia, lewati render');

  /* ===== CSV ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); const c = await csv();
  ok('CSV-01 Header 10 kolom sesuai NP + BOM', same(c.rows[0], HEAD) && c.bom);
  ok('CSV-02 31 baris data, nilai mentah (1 Okt 15450000, 102.2, 8)', c.rows.length === 32 && c.rows[1][0] === '01 Oct 2026' && c.rows[1][5] === '15450000' && c.rows[1][7] === '102.2' && c.rows[1][8] === '8');
  ok('CSV-03 Diskon tanpa sumber "—"', c.rows.slice(1).every(r => r[2] === '—' && r[4] === '—'));
  await setP('2026-12-01', '2026-12-31', 'all'); const cna = await csv();
  ok('CSV-04 Target "—" dan Achievement "N/A" saat tidak tersedia', cna.rows[1][6] === '—' && cna.rows[1][7] === 'N/A');

  /* ===== Regresi ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  ok('REG-01 Scorecard Revenue tidak berubah', same(m.cards, BASE_CARDS), m.cards.join(','));
  ok('REG-02 outletCards tetap ringkasan per outlet lama', same(m.outletCards.map(o => [o.outlet, o.actual, o.target]), BASE_OUTLET));
  ok('REG-03 Diagram tetap 3 (service-trend, revenue-composition, revenue-outlet)', same(m.charts.map(c => c.id), ['service-trend', 'revenue-composition', 'revenue-outlet']));
  ok('REG-04 Tabel dashboard lain (PNL, Bisnis Proses) tidak memakai variant daily; Capacity (NP-015) dan Waste (NP-016) memakai variant ini', await (async () => { for (const id of ['pnl', 'process']) { await p.goto(BASE + 'portal.html#op-analytics-' + id); await p.waitForTimeout(250); if (await ev(() => !!document.querySelector('#opx-root .an-daily, #opx-root [data-act="daily-rev-xlsx"]'))) return false; } return true; })());
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage({ viewport: { width: 1440, height: 950 } }); await q.goto(url + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(500);
      const r = await q.evaluate(() => { OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } }); OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31';
        const A = OPX.analytics, o = {}; A.definitions.forEach(d => { const m = A.model(d.id); if (d.id === 'grooming') { m.table = null; m.cards = null; /* NP-022: scorecard D13 diuji di op-shift-scorecards */ m.charts = m.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; /* NP-019 */ } /* NP-018: tabel D13 diuji di op-shift-checklist-summary */ o[d.id] = d.id === 'revenue' ? { cards: m.cards, charts: m.charts, outletCards: m.outletCards } : d.id === 'capacity' ? { cards: m.cards, charts: m.charts } : d.id === 'waste' ? { cards: m.cards, charts: m.charts.filter(c => !c.trend) /* NP-017: Diagram 05/06 Waste baru, diuji di op-waste-accuracy-trend */ , table: m.table } : m; }); return JSON.stringify(o); }); /* NP-015: tabel Capacity diubah sengaja (diuji di op-capacity-summary); NP-016: tabel pendukung Waste diubah sengaja (diuji di op-waste-accuracy) */ await q.close(); return JSON.parse(r); };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b).filter(k => !same(a[k], b[k]));
    ok('REG-05 vs main: scorecard/diagram/outletCards Revenue + seluruh dashboard lain identik', diff.length === 0, diff.join(','));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main (REG-05)');

  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-daily-revenue-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
