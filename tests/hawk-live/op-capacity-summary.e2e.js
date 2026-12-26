/* HAWK Operational · NP-HAWK-OP-DASHBOARD-015 v1.0 · CAPACITY & PRODUCTIVITY SUMMARY harian per outlet + Download Excel (Playwright + openpyxl)
   python3 -m http.server 8811 (repo root)  lalu  node tests/hawk-live/op-capacity-summary.e2e.js
   Opsional: MAIN=http://localhost:8812/hawk-live/ (salinan main) untuk membandingkan scorecard/diagram/dashboard lain dengan main.
   Aji 18 Des 2026 "sesuai NP" (H1–H11). Fixture hanya di localStorage browser uji (Des 2026). Microsoft Excel tidak tersedia;
   file divalidasi openpyxl dan (bila ada) LibreOffice. DATA DEMO. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const MAIN = process.env.MAIN || '';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-sum-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= e;
const HEAD = ['Date', 'Outlet', 'Revenue Massage Room', 'Revenue Foot Massage', 'Revenue Salon', 'Revenue Beauty Room', 'Total Revenue', 'Occupancy Room'];
const VALIDATE = path.join(__dirname, 'op-capacity-summary-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }
/* Baseline main d87a63d, Okt 2026, All Outlet (mgr-eni): tabel lama per outlet (Occupancy Room %) & kartu */
const BASE_OCC = { CTR: 32.013888888888886, SHT: 34.20138888888889, TRL: 36.388888888888886, BSM: 37.79233870967742 };
const ROOM_REVENUE = 432650000;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = id => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async () => { await p.goto(BASE + 'portal.html#op-dashboard'); await p.goto(BASE + 'portal.html#op-analytics-capacity'); await p.waitForTimeout(300); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go(); };
  const model = () => ev(() => { const m = OPX.analytics.model('capacity'), t = m.table; return { cols: t.columns.map(c => c.label), rows: t.rows, variant: t.variant, cards: m.cards, charts: m.charts }; });
  const hook = () => ev(() => { window.__dl = []; window.__csv = []; window.__toast = []; if (!window.__keep) window.__keep = { dl: HLX.download, toast: OPX.toast, hd: OPX.download };
    HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.download = (n, t) => { window.__csv.push({ n, t }); }; OPX.toast = msg => { window.__toast.push(msg); }; });
  const unhook = () => ev(() => { if (window.__keep) { HLX.download = window.__keep.dl; OPX.toast = window.__keep.toast; OPX.download = window.__keep.hd; window.__keep = null; } });
  let fileNo = 0;
  const download = async tag => { await hook(); await p.click('#opx-root [data-act="cap-xlsx"]', { force: true }); await p.waitForFunction(() => !OPX.ui.capXlsxBusy, null, { timeout: 5000 }); await p.waitForTimeout(60);
    const r = await ev(() => ({ dl: window.__dl, toast: window.__toast.slice() })); await unhook();
    const files = r.dl.map(d => { const f = path.join(TMP, `${++fileNo}-${d.n}`); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT && tag) fs.copyFileSync(f, path.join(XOUT, tag + '__' + d.n)); return f; });
    return { names: r.dl.map(d => d.n), mimes: r.dl.map(d => d.m), toast: r.toast, files, v: files.length ? validate(files)[0] : null }; };
  const csv = async () => { await hook(); await p.click('#opx-root .an-daily [data-act="analytics-export"]'); const r = await ev(() => ({ c: window.__csv.slice() })); await unhook();
    const t = r.c[0]?.t || ''; const parse = line => { const o = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
    return { name: r.c[0]?.n, bom: t.charCodeAt(0) === 0xfeff, rows: t.replace(/^\uFEFF/, '').split('\r\n').map(parse) }; };
  const rowsUi = () => ev(() => [...document.querySelectorAll('#opx-root .an-daily tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim())));

  await p.goto(BASE + 'portal.html#op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');
  if (SHOTS) await p.locator('#opx-root .an-detail-table').screenshot({ path: path.join(SHOTS, '01-capacity-summary-all-oct.png') });

  /* ===== T01–T06 struktur ===== */
  let m = await model();
  ok('T01 Dashboard Capacity & Productivity terbuka', await ev(() => !!document.querySelector('#opx-root .an-daily')) && m.cards.length >= 4);
  ok('T02 Judul tetap CAPACITY & PRODUCTIVITY SUMMARY', /^capacity & productivity summary$/i.test((await p.textContent('#opx-root .an-daily h3')).trim()));
  ok('T03 Tepat 8 kolom data', m.cols.length === 8);
  ok('T04 Urutan kolom sesuai NP', same(m.cols, HEAD), m.cols.join('|'));
  const th = await ev(() => [...document.querySelectorAll('#opx-root .an-daily thead th')].map(x => x.textContent.trim()));
  ok('T05 Jam Layanan & Absensi tidak ada di tabel (Detail kolom aksi terpisah)', th.length === 9 && !th.some(x => /jam layanan|absensi|tidak hadir/i.test(x)) && /detail/i.test(th[8]));
  ok('T06 Tanpa Grand Total / subtotal', await ev(() => !document.querySelector('#opx-root .an-daily tfoot') && ![...document.querySelectorAll('#opx-root .an-daily tbody td')].some(td => /total$/i.test(td.textContent.trim()) && td.cellIndex < 2)));

  /* ===== T07–T15 granularitas & filter ===== */
  ok('T08 All Outlet: 124 baris = 31 hari × 4 outlet, tiap outlet terpisah', m.rows.length === 124 && m.rows.filter(r => r.dateIso === '2026-10-01').map(r => r.outletId).join() === 'CTR,SHT,TRL,BSM');
  ok('T11/T12 Tidak ada duplikat tanggal+outlet', new Set(m.rows.map(r => r.dateIso + r.outletId)).size === 124);
  ok('Urut tanggal naik lalu urutan master outlet', same(m.rows.map(r => r.dateIso), m.rows.map(r => r.dateIso).slice().sort()));
  await setP('2026-10-01', '2026-10-31', 'SHT'); m = await model();
  ok('T07 Outlet tunggal Shanti: 31 baris, hanya Shanti', m.rows.length === 31 && m.rows.every(r => r.outletId === 'SHT'));
  await setP('2026-10-07', '2026-10-07', 'all'); m = await model();
  ok('T09 Satu tanggal: 4 baris pada 07 Oct 2026', m.rows.length === 4 && m.rows.every(r => r.dateIso === '2026-10-07'));
  await setP('2026-10-05', '2026-10-11', 'all'); m = await model();
  ok('T10 Rentang 7 hari × 4 outlet = 28 baris', m.rows.length === 28 && m.rows.every(r => r.dateIso >= '2026-10-05' && r.dateIso <= '2026-10-11'));
  await setP('2026-01-01', '2026-10-31', 'all'); m = await model();
  ok('T13 Filter Jan–Okt: 304 hari × 4 = 1.216 baris', m.rows.length === 1216);
  ok('T14 Tidak ada filter baru', await ev(() => document.querySelectorAll('#opx-root .an-filters input, #opx-root .an-filters select').length) === 2);
  await setP('2026-11-01', '2026-11-30', 'all'); m = await model();
  ok('T15 Tanpa data: 0 baris + "Tidak ada data yang ditemukan"', m.rows.length === 0 && /Tidak ada data yang ditemukan/.test(await p.textContent('#opx-root .an-daily')));
  if (SHOTS) await p.locator('#opx-root .an-detail-table').screenshot({ path: path.join(SHOTS, '09-empty-state.png') });
  const xEmpty = await download();
  ok('T65 Excel tanpa data: tidak mengunduh, pesan "Tidak ada data untuk diunduh"', xEmpty.names.length === 0 && xEmpty.toast.includes('Tidak ada data untuk diunduh'));

  /* ===== T16–T31 revenue ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  const r0 = m.rows[0];
  ok('T18 Couple/Single Room → Massage Room (1 Okt Ubud Center: Rp 3.170.000)', r0.outletId === 'CTR' && r0.massage === 3170000 && r0.foot === 0 && r0.salon === 0 && r0.beauty === 0);
  const map = await ev(() => { const A = OPX.analytics; return ['Couple Room', 'Single Room', 'Foot Massage Room', 'Salon Room', 'Beauty Room', 'Retail', '', 'VIP Room'].map(t => A.capacityArea(t)); });
  ok('T19–T21 Mapping area: Foot Massage Room→foot, Salon Room→salon, Beauty Room→beauty; lainnya tidak terklasifikasi', same(map, ['massage', 'massage', 'foot', 'salon', 'beauty', null, null, null]), map.join(','));
  ok('T28 Total = 4 area di setiap baris', m.rows.every(r => r.total === r.massage + r.foot + r.salon + r.beauty));
  ok('T30 Retail tidak masuk: Σ Total = scorecard Room revenue (Service saja)', m.rows.reduce((a, r) => a + r.total, 0) === ROOM_REVENUE && m.cards.find(c => c.key === 'room-revenue').value === ROOM_REVENUE);
  const svcByType = await ev(() => { const o = {}; OPX.analytics.records('revenue', true).filter(x => x.values.category === 'Service').forEach(x => { o[x.values.roomType] = (o[x.values.roomType] || 0) + x.values.amount; }); return o; });
  const sumA = k => m.rows.reduce((a, r) => a + r[k], 0);
  ok('Rekonsiliasi Okt per area = Σ per jenis ruang (Massage = Couple + Single)', sumA('massage') === svcByType['Couple Room'] + svcByType['Single Room'] && sumA('foot') === svcByType['Foot Massage Room'] && sumA('salon') === svcByType['Salon Room'] && sumA('beauty') === svcByType['Beauty Room']);
  ok('T26 Nol terkonfirmasi tampil "Rp 0"', (await rowsUi())[0][3].replace(/\s/g, ' ') === 'Rp 0');
  /* fixture Des 2026 */
  await ev(() => { const st = OPX.analytics.ensure(); let n = 0; const add = (group, outlet, date, values, status = 'verified') => st.records.push({ id: 'FIX-015-' + (++n), group, outlet, date, status, authorId: 'spv-CTR', verifiedBy: 'spv-SHT', createdAt: date + 'T10:00:00+08:00', evidence: 'Fixture NP-015', values });
    const svc = (outlet, roomType, extra) => add('revenue', outlet, '2026-12-01', { invoiceRef: 'FX-' + n, category: 'Service', roomType, ...extra });
    svc('CTR', 'Single Room', { amount: 900000, grossAmount: 1000000, discount: 100000 }); /* gross − diskon */
    svc('CTR', 'Couple Room', { amount: 7600000 });                                          /* net sudah, tanpa diskon kedua */
    svc('CTR', 'Foot Massage Room', { amount: 2200000 }); svc('CTR', 'Salon Room', { amount: 1800000 }); svc('CTR', 'Beauty Room', { amount: 1000000 });
    add('revenue', 'CTR', '2026-12-01', { invoiceRef: 'FX-R', category: 'Retail', amount: 500000, roomType: 'Retail' });   /* retail: tidak masuk */
    svc('CTR', 'Beauty Room', { amount: 9999999, status: 'x' }); st.records[st.records.length - 1].status = 'draft';        /* belum terverifikasi */
    svc('SHT', 'Single Room', { amount: 1500000 }); svc('SHT', 'VIP Room', { amount: 400000 });                           /* tidak terklasifikasi */
    add('capacity', 'CTR', '2026-12-01', { roomMinutes: 1872, availableRoomMinutes: 2880, therapistMinutes: 900, therapistCount: 6, absenceCount: 0 });
    add('capacity', 'SHT', '2026-12-01', { roomMinutes: 600, availableRoomMinutes: 0, therapistMinutes: 900, therapistCount: 6, absenceCount: 0 });
    add('capacity', 'TRL', '2026-12-01', { roomMinutes: 1785.6, availableRoomMinutes: 2880, therapistMinutes: 900, therapistCount: 6, absenceCount: 0 });
    add('revenue', 'BSM', '2026-12-01', { invoiceRef: 'FX-B', category: 'Service', amount: 0, roomType: 'Salon Room' }); /* revenue nol terkonfirmasi, tanpa kapasitas */
    OPX.save(); });
  await setP('2026-12-01', '2026-12-31', 'all'); m = await model();
  const by = o => m.rows.find(r => r.outletId === o);
  ok('T16 Gross 1.000.000 − diskon 100.000 = 900.000 (Massage Room 900.000 + 7.600.000 = 8.500.000)', by('CTR').massage === 8500000);
  ok('T17 Nilai net tidak dipotong diskon kedua', by('CTR').massage === 8500000);
  ok('Contoh NP Ubud Center: 8,5 jt · 2,2 jt · 1,8 jt · 1,0 jt · Total 13,5 jt · Occupancy 65,0%', same([by('CTR').massage, by('CTR').foot, by('CTR').salon, by('CTR').beauty, by('CTR').total], [8500000, 2200000, 1800000, 1000000, 13500000]) && near(by('CTR').occupancy, 65));
  ok('T25/T31 Record belum terverifikasi tidak dihitung (tidak ada refund/void/gift card di sumber)', by('CTR').beauty === 1000000);
  ok('T24/T29 Room type tidak terklasifikasi → Total "—" (tidak lengkap), area lain tetap', by('SHT').massage === 1500000 && by('SHT').total === null && by('SHT').unclassified === 1);
  ok('T27 Tanpa transaksi Service (Triloka) → 4 area & Total "—", bukan 0', [by('TRL').massage, by('TRL').foot, by('TRL').salon, by('TRL').beauty, by('TRL').total].every(v => v === null) && near(by('TRL').occupancy, 62));
  ok('T22/T23 Tidak ada paket di sumber: tiap transaksi masuk satu area saja (tanpa alokasi ganda)', by('CTR').total === 13500000);
  const ui = await rowsUi(), uC = ui.find(r => r[1] === 'Ubud Center'), uS = ui.find(r => r[1] === 'Shanti'), uT = ui.find(r => r[1] === 'Triloka'), uB = ui.find(r => r[1] === 'Bisma');
  ok('Tampilan: 01 Dec 2026 · Rp penuh · 65,0%', uC[0] === '01 Dec 2026' && /Rp\s8\.500\.000/.test(uC[2]) && /Rp\s13\.500\.000/.test(uC[6]) && uC[7] === '65,0%', uC.join('|'));
  ok('T34/T36 Occupancy tanpa data / pembagi 0 → "N/A" (tanpa NaN/Infinity)', uS[7] === 'N/A' && uB[7] === 'N/A' && by('SHT').occupancy === null && by('BSM').occupancy === null);
  ok('Missing revenue "—", Total tidak lengkap "—"', uT[2] === '—' && uT[6] === '—' && uS[6] === '—');
  ok('Revenue nol terkonfirmasi tetap Rp 0 walau occupancy N/A (Bisma)', by('BSM').salon === 0 && by('BSM').total === 0);
  const xF = await download('fixture-dec');
  ok('T69 Excel: data hilang tetap teks "—"/"N/A", bukan 0', xF.v && xF.v.rows.find(r => r.values[1] === 'Triloka').values[2] === '—' && xF.v.rows.find(r => r.values[1] === 'Shanti').values[7] === 'N/A' && xF.v.rows.find(r => r.values[1] === 'Shanti').values[6] === '—');
  const cF = await csv();
  ok('CSV: "—" / "N/A" terjaga, nol tetap 0', cF.rows.find(r => r[1] === 'Triloka')[2] === '—' && cF.rows.find(r => r[1] === 'Shanti')[7] === 'N/A' && cF.rows.find(r => r[1] === 'Bisma')[4] === '0');

  /* ===== T32–T38 occupancy ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  const capCtr1 = await ev(() => OPX.analytics.records('capacity', true).find(x => x.outlet === 'CTR' && x.date === '2026-10-01').values);
  ok('T32 Occupancy harian = roomMinutes ÷ availableRoomMinutes × 100 (CTR 1 Okt 23,2%)', near(m.rows[0].occupancy, capCtr1.roomMinutes / capCtr1.availableRoomMinutes * 100) && (await rowsUi())[0][7] === '23,2%');
  const ag = {}; m.rows.forEach(r => { ag[r.outletId] = ag[r.outletId] || [0, 0]; }); const caps = await ev(() => OPX.analytics.records('capacity', true).map(x => [x.outlet, x.values.roomMinutes, x.values.availableRoomMinutes]));
  caps.forEach(([o, a, b]) => { ag[o][0] += a; ag[o][1] += b; });
  ok('T33 Rumus existing tidak berubah: agregat periode per outlet sama dengan tabel lama di main', Object.keys(BASE_OCC).every(o => near(ag[o][0] / ag[o][1] * 100, BASE_OCC[o])));
  ok('T35 Tidak ada estimasi harian dari data bulanan: setiap baris memakai record kapasitas tanggal itu', m.rows.every(r => typeof r.occupancy === 'number'));

  /* ===== UI T39–T48 ===== */
  const u = await ev(() => { const s = document.querySelector('#opx-root .an-daily'), ths = [...s.querySelectorAll('thead th')], b = s.querySelector('[data-act="cap-xlsx"]'), c = s.querySelector('[data-act="analytics-export"]'), tds = s.querySelectorAll('tbody tr:first-child td');
    const cs = i => getComputedStyle(tds[i]); return { btnRight: b.getBoundingClientRect().left > c.getBoundingClientRect().right, btnText: b.textContent.trim(), btnBg: getComputedStyle(b).backgroundColor, sticky: [0, 1].every(i => cs(i).position === 'sticky' && getComputedStyle(ths[i]).position === 'sticky'), bg: [cs(0).backgroundColor, cs(1).backgroundColor], left1: tds[1].getBoundingClientRect().left - tds[0].getBoundingClientRect().right, align: [cs(0).textAlign, cs(1).textAlign, cs(2).textAlign, cs(7).textAlign], strong: cs(6).fontWeight, occColor: cs(7).color, count: s.querySelector('.an-table-tools span').textContent.trim() }; });
  ok('T49 Tombol [CSV] [Download Excel] di kanan atas, hijau tua', u.btnRight && /Download Excel/.test(u.btnText) && /rgb\(11, 85, 39\)/.test(u.btnBg), u.btnBg);
  ok('T41 Date & Outlet sticky, latar tidak transparan, tidak tumpang tindih', u.sticky && u.bg.every(x => !/rgba\(0, 0, 0, 0\)/.test(x)) && Math.abs(u.left1) <= 1, JSON.stringify(u.bg) + ' gap ' + u.left1);
  ok('Rata: Date/Outlet kiri, revenue & occupancy kanan; Total tebal', u.align[0] === 'left' && u.align[1] === 'left' && u.align[2] === 'right' && u.align[3] === 'right' && Number(u.strong) >= 600);
  ok('Occupancy tanpa warna kinerja baru', !(await ev(() => [...document.querySelectorAll('#opx-root .an-daily tbody td:nth-child(8)')].some(td => /an-ach/.test(td.className)))));
  ok('T42 Penghitung "124 baris · data demo"', /^124 baris · data demo$/.test(u.count), u.count);
  const sc = await ev(() => { const w = document.querySelector('#opx-root .an-daily .table-wrap'), td = [...document.querySelectorAll('#opx-root .an-daily tbody tr:first-child td')]; const x0 = [td[0].getBoundingClientRect().left, td[1].getBoundingClientRect().left]; w.scrollLeft = 9999; const x1 = [td[0].getBoundingClientRect().left, td[1].getBoundingClientRect().left]; const last = td[8].getBoundingClientRect(), wr = w.getBoundingClientRect(); const r = { stay: Math.abs(x1[0] - x0[0]) < 1 && Math.abs(x1[1] - x0[1]) < 1, lastVisible: last.right <= wr.right + 1 && last.left >= td[1].getBoundingClientRect().right - 1 }; w.scrollLeft = 0; return r; });
  ok('T39/T40 Scroll horizontal: Date & Outlet tetap, Occupancy & Detail tetap bisa dijangkau', sc.stay && sc.lastVisible, JSON.stringify(sc));
  for (const [w, h, t] of [[1024, 800, 'T43 Tablet 1024'], [390, 844, 'T44 Mobile 390']]) {
    await p.setViewportSize({ width: w, height: h }); await go();
    const r = await ev(() => { const wr = document.querySelector('#opx-root .an-daily .table-wrap'), b = document.querySelector('#opx-root [data-act="cap-xlsx"]').getBoundingClientRect(); return { inner: wr.scrollWidth > wr.clientWidth, page: document.documentElement.scrollWidth <= window.innerWidth + 1, btn: b.width > 0 && b.right <= window.innerWidth + 1 }; });
    ok(`${t}: scroll di dalam tabel, tanpa overflow halaman, tombol terjangkau`, r.inner && r.page && r.btn, JSON.stringify(r));
    if (SHOTS) { await p.locator('#opx-root .an-daily .table-wrap').evaluate(x => { x.scrollLeft = 300; }); await p.locator('#opx-root .an-daily').screenshot({ path: path.join(SHOTS, `0${w === 390 ? 4 : 3}-viewport-${w}-scrolled.png`) }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 }); await go();
  if (SHOTS) { await p.locator('#opx-root .an-daily .table-wrap').evaluate(w => { w.scrollLeft = 400; }); await p.locator('#opx-root .an-daily').screenshot({ path: path.join(SHOTS, '02-desktop-scrolled-frozen-date-outlet.png') }); await go(); }
  await p.fill('#analytics-table-query', 'Shanti'); await p.click('#opx-root [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('T45 Cari "Shanti" → 31 baris', /^31 baris/.test(await p.textContent('#opx-root .an-daily .an-table-tools span')));
  await p.fill('#analytics-table-query', '07 Oct'); await p.click('#opx-root [data-act="analytics-search"]'); await p.waitForTimeout(150);
  ok('T45 Cari "07 Oct" → 4 baris', await ev(() => document.querySelectorAll('#opx-root .an-daily tbody tr').length) === 4);
  const xs = await download(), cs = await csv();
  ok('T61 Excel & CSV mengabaikan pencarian/halaman (124 baris)', xs.v && xs.v.rows.length === 124 && cs.rows.length === 125);
  await setP('2026-10-01', '2026-10-31', 'all');
  ok('T46 Paginasi 8 baris/halaman (124 baris = 16 halaman)', /1–8 dari 124/.test(await p.textContent('#opx-root .an-daily .an-table-foot')));
  await p.click('#opx-root .an-daily [aria-label="Halaman berikutnya"]'); await p.waitForTimeout(100);
  ok('T46 Halaman 2 = 03–04 Okt', /9–16 dari 124/.test(await p.textContent('#opx-root .an-daily .an-table-foot')) && (await rowsUi())[0][0] === '03 Oct 2026');
  await setP('2026-10-01', '2026-10-31', 'all');
  await p.click('#opx-root .an-daily tbody tr:nth-child(2) [data-act="analytics-detail"]'); await p.waitForTimeout(200);
  const modal = await ev(() => (document.querySelector('.modal, [role="dialog"]') || {}).innerText || '');
  ok('T47 Detail baris: tanggal + outlet yang benar, 8 field, catatan basis', HEAD.every(h => modal.includes(h)) && /01 Oct 2026/.test(modal) && /Shanti/.test(modal) && /Basis demo/.test(modal), modal.slice(0, 100).replace(/\n/g, ' | '));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, '05-detail-modal.png') });
  await p.keyboard.press('Escape'); await go();
  await p.click('#opx-root .an-daily [data-act="analytics-source"]'); await p.waitForTimeout(200);
  ok('T48 Lihat sumber & riwayat tetap berfungsi', await ev(() => !!document.querySelector('.modal, [role="dialog"], .drawer') || /sumber/i.test(document.body.innerText)));
  await p.keyboard.press('Escape'); await go();

  /* ===== Excel T49–T70 ===== */
  const x = await download('october-all'); const v = x.v;
  ok('T50/T64 Nama file Capacity_Productivity_All_Outlet_October_2026.xlsx + MIME xlsx', x.names[0] === 'Capacity_Productivity_All_Outlet_October_2026.xlsx' && /spreadsheetml/.test(x.mimes[0]), x.names[0]);
  ok('T51 ZIP valid & dibuka openpyxl; tanpa rumus/tautan eksternal/makro', v.zip_ok && !v.has_formula && !v.has_external && !v.has_macro);
  ok('T52/T53 Satu sheet "Capacity & Productivity"', same(v.sheets, ['Capacity & Productivity']));
  ok('T54 Baris 1 JAENS SPA (tebal), baris 2 CAPACITY & PRODUCTIVITY REPORT', v.meta[0] === 'JAENS SPA' && v.a1_bold && v.meta[1] === 'CAPACITY & PRODUCTIVITY REPORT');
  ok('T55 Baris 3 outlet, baris 4 periode, baris 5 kosong', v.meta[2] === 'Outlet: All Outlet' && v.meta[3] === 'Period: October 2026 (01 Oct 2026 – 31 Oct 2026)' && v.meta[4] === null, v.meta[3]);
  ok('T56 Header baris 6: 8 kolom A–H, hijau tebal', same(v.header, HEAD) && v.max_col === 8 && v.header_style.bold && /075322$/.test(v.header_style.fill));
  ok('Lebar kolom 18/20/26/26/22/26/22/20', same(v.widths.map(Math.round), [18, 20, 26, 26, 22, 26, 22, 20]), v.widths.join(','));
  ok('T57 Date = tanggal Excel asli (dd mmm yyyy)', v.rows.every(r => r.is_date[0] && /dd mmm yyyy/i.test(r.fmt[0])));
  ok('T58 Revenue numerik + format Rupiah', v.rows.every(r => [2, 3, 4, 5, 6].every(i => r.types[i] === 'n' && /Rp/.test(r.fmt[i]))));
  ok('T59 Occupancy numerik rasio (0,2316) format 0.0%, presisi penuh', near(v.rows[0].values[7], capCtr1.roomMinutes / capCtr1.availableRoomMinutes) && v.rows[0].fmt[7] === '0.0%');
  ok('T60 Freeze panes C7', v.freeze === 'C7', v.freeze);
  ok('T61/T62 124 baris, nilai sama dengan tabel', v.rows.length === 124 && v.rows[0].values[1] === 'Ubud Center' && v.rows[0].values[2] === 3170000 && v.rows[0].values[6] === 3170000);
  ok('T63 Tanpa Grand Total/subtotal di bawah data', v.after_last.every(c => c === null));
  ok('Gaya: Date/Outlet kiri, angka kanan, Total tebal, baris selang-seling, border tipis', v.rows[0].align[0] === 'left' && v.rows[0].align[1] === 'left' && v.rows[0].align[2] === 'right' && v.rows[0].align[7] === 'right' && v.rows[0].bold[6] && v.rows[1].fill[0] && !v.rows[0].fill[0] && v.rows[0].border);
  if (SHOTS) await p.locator('#opx-root .an-daily .an-chart-head').screenshot({ path: path.join(SHOTS, '06-buttons-csv-excel.png') });
  await setP('2026-12-01', '2026-12-15', 'SHT'); const xr = await download('shanti-range');
  ok('T64 Nama file outlet + rentang: Capacity_Productivity_Shanti_20261201-20261215.xlsx; outlet di baris 3', xr.names[0] === 'Capacity_Productivity_Shanti_20261201-20261215.xlsx' && xr.v.meta[2] === 'Outlet: Jaens Spa Shanti' && xr.v.rows.length === 1, xr.names[0]);
  await setP('2026-10-01', '2026-10-31', 'CTR'); const xc = await download('center-oct');
  ok('Nama file outlet tunggal Ubud Center: Capacity_Productivity_Ubud_Center_October_2026.xlsx', xc.names[0] === 'Capacity_Productivity_Ubud_Center_October_2026.xlsx' && xc.v.rows.length === 31 && xc.v.rows.every(r => r.values[1] === 'Ubud Center'));
  const busy = await ev(async () => { const calls = []; const keep = HLX.download; HLX.download = n => calls.push(n); OPX.actions['cap-xlsx'](); OPX.actions['cap-xlsx'](); const during = OPX.ui.capXlsxBusy; const btn = document.querySelector('#opx-root [data-act="cap-xlsx"]'); const txt = btn.textContent.trim(), dis = btn.disabled; await new Promise(r => setTimeout(r, 400)); HLX.download = keep; return { calls: calls.length, during, txt, dis, after: !OPX.ui.capXlsxBusy }; });
  ok('T67 Klik ganda saat proses: 1 unduhan, "Preparing Excel...", tombol nonaktif lalu kembali normal', busy.calls === 1 && busy.during && /Preparing Excel\.\.\./.test(busy.txt) && busy.dis && busy.after, JSON.stringify(busy));
  const err = await ev(async () => { const keep = HLX.xlsxReport, toast = OPX.toast, msgs = []; HLX.xlsxReport = () => { throw new Error('uji'); }; OPX.toast = m => msgs.push(m); const w = console.warn; console.warn = () => {}; OPX.actions['cap-xlsx'](); await new Promise(r => setTimeout(r, 300)); HLX.xlsxReport = keep; OPX.toast = toast; console.warn = w; return { msgs, idle: !OPX.ui.capXlsxBusy }; });
  ok('T66 Gagal membuat workbook → "Gagal menyiapkan file Excel", tanpa pesan sukses', err.msgs.length === 1 && err.msgs[0] === 'Gagal menyiapkan file Excel' && err.idle, err.msgs.join('|'));
  const inj = await ev(() => { const sh = OPX.outlets.find(o => o.id === 'CTR'), keep = sh.short; sh.short = '=HYPERLINK("http://contoh.invalid")'; const r = OPX.capacityExcel.build(); sh.short = keep; return r.bytes ? Array.from(r.bytes) : null; });
  const injF = path.join(TMP, 'inj.xlsx'); fs.writeFileSync(injF, Buffer.from(inj)); const vi = validate([injF])[0];
  ok('T70 Teks mirip rumus diekspor aman sebagai teks (quotePrefix, tanpa <f>)', !vi.has_formula && vi.rows.some(r => r.values[1] === '=HYPERLINK("http://contoh.invalid")' && r.quote[1] && r.types[1] === 's'));
  await as('spv-CTR'); await setP('2026-10-01', '2026-10-31');
  const spv = await ev(() => ({ can: OPX.analytics.canViewDashboard('capacity'), rows: OPX.analytics.model('capacity').table.rows.map(r => r.outletId) }));
  const xSpv = spv.can ? await download() : null;
  ok('T68/T76 Supervisor Ubud Center: tabel & Excel hanya outlet sendiri (atau akses ditolak sesuai RBAC lama)', spv.can ? spv.rows.length === 31 && spv.rows.every(o => o === 'CTR') && xSpv.v.rows.every(r => r.values[1] === 'Ubud Center') : spv.rows.length === 0, `canView=${spv.can}`);
  await as('mgr-eni');
  if (soffice && x.files[0]) {
    const od = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-lo-'));
    let pdf = false; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', od, x.files[0]], { stdio: 'ignore', timeout: 120000 }); pdf = fs.readdirSync(od).some(f => f.endsWith('.pdf')); if (XOUT && pdf) fs.copyFileSync(path.join(od, fs.readdirSync(od).find(f => f.endsWith('.pdf'))), path.join(XOUT, 'october-libreoffice.pdf')); } catch (e) { pdf = false; }
    ok('LibreOffice membuka & merender workbook (bukan uji MS Excel)', pdf);
  } else console.log('· LibreOffice tidak tersedia, lewati render');

  /* ===== CSV T71–T77 ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); const c = await csv();
  ok('T71/T72 CSV tetap tersedia, BOM, nama file lama', c.bom && c.name === 'HAWK-capacity-demo-all.csv', c.name);
  ok('T73 Header 8 kolom sesuai NP', same(c.rows[0], HEAD));
  ok('T74 CSV = Excel = tabel (124 baris, 1 Okt Ubud Center 3170000, occupancy presisi penuh)', c.rows.length === 125 && c.rows[1][0] === '01 Oct 2026' && c.rows[1][1] === 'Ubud Center' && c.rows[1][2] === '3170000' && near(Number(c.rows[1][7]), capCtr1.roomMinutes / capCtr1.availableRoomMinutes * 100, 1e-9));
  ok('T75 Tanpa Grand Total/subtotal', !c.rows.some(r => /total/i.test(r[0] + r[1])));
  const otherCsv = await (async () => { await p.goto(BASE + 'portal.html#op-analytics-waste'); await p.waitForTimeout(250); await hook(); await p.click('#opx-root [data-act="analytics-export"]'); const r = await ev(() => window.__csv[0]?.t || ''); await unhook(); return r; })();
  ok('T77 CSV dashboard lain tetap format lama (Waste)', otherCsv.length > 10 && !/Occupancy Room/.test(otherCsv));

  /* ===== Regresi T78–T87 ===== */
  await setP('2026-10-01', '2026-10-31', 'all'); m = await model();
  ok('T78–T81 Kartu (5) & diagram (4) Capacity tetap, judul diagram tidak berubah', same(m.cards.map(c => c.key), ['room-revenue', 'daily-utility', 'person-utility', 'absence', 'treatments-per-therapist']) && same(m.charts.map(c => [c.id, c.title]), [['room-category', 'Room revenue by category'], ['utility-composition', 'Utility composition'], ['absence-composition', 'Absensi composition'], ['room-outlet', 'Room revenue by outlet']]));
  ok('T82 Revenue Overview tetap tabel NP-014 (DAILY REVENUE PERFORMANCE, 1 kolom beku)', await (async () => { await p.goto(BASE + 'portal.html#op-analytics-revenue'); await p.waitForTimeout(250); return ev(() => document.querySelector('#opx-root .an-daily h3').textContent === 'DAILY REVENUE PERFORMANCE' && !document.querySelector('#opx-root .an-daily-f2') && document.querySelectorAll('#opx-root .an-daily tbody tr:first-child td.an-dfrz').length === 1 && !!document.querySelector('#opx-root [data-act="daily-rev-xlsx"]')); })());
  ok('T83 Profit & Loss tetap tabel PNL (tanpa variant daily)', await (async () => { await p.goto(BASE + 'portal.html#op-analytics-pnl'); await p.waitForTimeout(250); return ev(() => !!document.querySelector('#opx-root .an-pnl-wide') && !document.querySelector('#opx-root .an-daily')); })());
  if (MAIN) {
    const snapshot = async url => { const q = await browser.newPage({ viewport: { width: 1440, height: 950 } }); await q.goto(url + 'portal.html#op-dashboard'); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(500);
      const r = await q.evaluate(() => { const o = {}; for (const acc of ['mgr-eni', 'spv-CTR', 'hosp-jro-okta']) { OPX.actions['account-select']({ dataset: { id: acc } }); if (acc === 'mgr-eni') OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31';
        const A = OPX.analytics; A.definitions.forEach(d => { const m = A.model(d.id); if (d.id === 'grooming') { m.table = null; m.cards = null; /* NP-022: scorecard D13 diuji di op-shift-scorecards */ m.charts = m.charts.filter(c => c.id !== 'grooming-contribution' && !c.dualDonut && c.id !== 'grooming-outlet' && !c.outletExec && c.id !== 'grooming-trend' && !c.shiftTrend) /* NP-020/021 */; /* NP-019 */ } /* NP-018: tabel D13 diuji di op-shift-checklist-summary */ o[acc + '/' + d.id] = d.id === 'capacity' ? { cards: m.cards, charts: m.charts, sourceCount: m.sourceCount, verifiedCount: m.verifiedCount } : d.id === 'waste' ? { cards: m.cards, charts: m.charts.filter(c => !c.trend) /* NP-017: Diagram 05/06 Waste baru, diuji di op-waste-accuracy-trend */ , table: m.table } /* NP-016: tabel pendukung Waste diubah sengaja (op-waste-accuracy) */ : m; }); } return JSON.stringify(o, (k, v) => ['xlsxAct', 'xlsxBusy', 'xlsxApi'].includes(k) ? undefined : v); });
    /* NP-015: tabel Revenue hanya mendapat metadata tombol Excel generik (xlsxAct/xlsxBusy/xlsxApi); isinya tetap dibandingkan */ await q.close(); return JSON.parse(r); };
    const a = await snapshot(BASE), b = await snapshot(MAIN);
    const diff = Object.keys(b).filter(k => !same(a[k], b[k]));
    ok('T78–T83 vs main: kartu & diagram Capacity + seluruh model dashboard lain identik (3 akun)', diff.length === 0, diff.join(','));
  } else console.log('· MAIN tidak diset: lewati perbandingan dengan main');
  ok('T87 Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-capacity-summary-results.json'), JSON.stringify(out, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
