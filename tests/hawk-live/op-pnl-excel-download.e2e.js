/* HAWK Operational · NP-HAWK-OP-DASHBOARD-012 v1.1 Download Excel PNL Summary Table (Playwright + openpyxl)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-pnl-excel-download.e2e.js
   Keputusan Aji 15 Des 2026 18:18 WITA ("oke" = E1–E8, audit operational/NP-HAWK-OP-DASHBOARD-012-v1.1-audit-phase1.md).
   File .xlsx ditangkap dari HLX.download, divalidasi dengan op-pnl-excel-validate.py (openpyxl) dan, bila ada, dibuka LibreOffice.
   Microsoft Excel tidak tersedia di lingkungan uji. Fixture hanya disuntikkan ke state halaman lalu dikembalikan.
   SHOTS=<dir> menyimpan bukti visual, XLSX_OUT=<dir> menyimpan file contoh. DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS, XOUT = process.env.XLSX_OUT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pnl-xlsx-'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HEAD = ['Outlet', 'Revenue', 'Laundry', 'Promotion', 'Food & Beverage', 'Body Care', 'Hair Care', 'Facial Care', 'Supplies', 'Flower Bath', 'Decoration', 'Cleanliness', 'Maintenance', 'Electricity', 'Water', 'Internet', 'Retail Cost', 'Shipping & Discount', 'Depreciation Costs', 'Total Expenses', 'Net Profit'];
const CATS = ['laundry', 'advertising', 'foodBeverage', 'bodyCare', 'hairCare', 'facialCare', 'supplies', 'flowerBath', 'decoration', 'cleaning', 'maintenance', 'electricity', 'water', 'internet', 'retailCost', 'shippingDiscount', 'depreciation'];
const NOTE = 'Rincian pengeluaran menampilkan kategori biaya dalam lingkup kontrol operasional. Total Expenses dan Net Profit bersumber dari data resmi Finance.';
const IDR = '"Rp"#,##0;[Red]-"Rp"#,##0';
const VALIDATE = path.join(__dirname, 'op-pnl-excel-validate.py');
const validate = files => JSON.parse(execFileSync('python3', ['-I', VALIDATE, ...files], { encoding: 'utf8' }));
let soffice = null; try { soffice = execFileSync('sh', ['-c', 'command -v soffice || true'], { encoding: 'utf8' }).trim() || null; } catch (e) { soffice = null; }

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }); if (XOUT) fs.mkdirSync(XOUT, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(250); };
  const setP = async (f, t, o) => { await ev(([f, t, o]) => { OPX.ui.analyticsFrom = f; OPX.ui.analyticsTo = t; OPX.ui.analyticsQuery = ''; OPX.ui.analyticsTablePages = {}; if (o) OPX.state.outletId = o; }, [f, t, o]); await go('op-analytics-pnl'); await ev(() => OPX.render()); await p.waitForTimeout(120); };
  const hook = () => ev(() => { window.__dl = []; window.__toast = []; if (!window.__keepDl) { window.__keepDl = HLX.download; window.__keepToast = OPX.toast; } HLX.download = (n, b, m) => { window.__dl.push({ n, m, b: Array.from(b) }); }; OPX.toast = m => { window.__toast.push(m); }; });
  const unhook = () => ev(() => { if (window.__keepDl) { HLX.download = window.__keepDl; OPX.toast = window.__keepToast; window.__keepDl = null; } });
  /* klik tombol nyata, tunggu selesai, simpan file ke TMP, kembalikan info + hasil validasi */
  let fileNo = 0;
  const download = async (tag) => { await hook(); await p.click('#opx-root [data-act="pnl-xlsx"]'); await p.waitForFunction(() => !OPX.ui.pnlXlsxBusy, null, { timeout: 5000 }); await p.waitForTimeout(60);
    const r = await ev(() => ({ dl: window.__dl.map(d => ({ n: d.n, m: d.m, b: d.b })), toast: window.__toast.slice() })); await unhook();
    const files = r.dl.map(d => { const f = path.join(TMP, `${++fileNo}-${d.n}`); fs.writeFileSync(f, Buffer.from(d.b)); if (XOUT && tag) fs.copyFileSync(f, path.join(XOUT, (tag === true ? '' : tag + '__') + d.n)); return f; });
    return { names: r.dl.map(d => d.n), mimes: r.dl.map(d => d.m), toast: r.toast, files, wb: files.length ? validate(files)[0] : null }; };
  const model = () => ev(() => { const m = OPX.analytics.model('pnl').table; return { cols: m.columns.map(c => c.key), rows: m.rows, total: m.totalRow, inc: m.totalIncomplete }; });
  const csv = () => ev(() => { let got = null; const keep = OPX.download; OPX.download = (n, d) => { got = d; }; try { OPX.actions['analytics-export']({ dataset: { id: 'pnl' } }); } finally { OPX.download = keep; } return got; });
  const parse = d => d.replace(/^﻿/, '').split('\r\n').map(l => l.match(/("([^"]|"")*"|[^,]+)/g).map(x => x.startsWith('"') ? x.slice(1, -1).replace(/""/g, '"') : x));
  const inject = (outlet, date, patch, del = []) => ev(([o, d, pt, dl]) => { const r = OPX.analytics.ensure().records.find(x => x.group === 'finance' && x.outlet === o && x.date === d); window.__keep = window.__keep || []; window.__keep.push([r, JSON.parse(JSON.stringify(r.values))]); Object.assign(r.values, pt); dl.forEach(k => delete r.values[k]); OPX.render(); }, [outlet, date, patch, del]);
  const restore = () => ev(() => { (window.__keep || []).reverse().forEach(([r, v]) => { r.values = v; }); window.__keep = []; OPX.render(); });
  const shot = async (name) => { if (!SHOTS) return; await ev(() => document.querySelectorAll('.toast,.toasts,[class*="toast"]').forEach(e => e.remove())); const l = p.locator('#opx-root .an-pnl-wide').first(); await l.scrollIntoViewIfNeeded(); await l.screenshot({ path: path.join(SHOTS, name) }); };
  const rowByName = (wb, n) => wb.rows.find(r => r.values[0] === n);

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await as('mgr-eni'); await setP('2026-10-01', '2026-10-31', 'all');

  /* TC-01 / TC-17 tombol */
  const btn = await ev(() => { const head = document.querySelector('#opx-root .an-pnl-wide .an-chart-head'), box = head.querySelector('.an-table-exports'); if (!box) return null; const kids = [...box.children].map(b => ({ act: b.dataset.act, txt: b.textContent.trim(), r: Math.round(b.getBoundingClientRect().right), l: Math.round(b.getBoundingClientRect().left) })); const x = box.querySelector('[data-act="pnl-xlsx"]'), cs = getComputedStyle(x);
    return { kids, headR: Math.round(head.getBoundingClientRect().right), title: head.querySelector('h3').textContent, titleW: head.querySelector('h3').scrollWidth <= head.querySelector('h3').clientWidth + 1, bg: cs.backgroundColor, color: cs.color, h: Math.round(x.getBoundingClientRect().height), csvH: Math.round(box.querySelector('[data-act="analytics-export"]').getBoundingClientRect().height), count: document.querySelectorAll('#opx-root [data-act="pnl-xlsx"]').length, tables: document.querySelectorAll('#opx-root .an-pnl-wide').length }; });
  ok('TC-17 Tombol "Download Excel" di kanan atas, tepat di kanan CSV (urutan CSV → Download Excel), paling kanan', btn && same(btn.kids.map(k => k.act), ['analytics-export', 'pnl-xlsx']) && btn.kids[1].txt === 'Download Excel' && btn.kids[1].l > btn.kids[0].r && Math.abs(btn.kids[1].r - btn.headR) <= 2, JSON.stringify(btn && btn.kids));
  ok('TC-17b Gaya tombol: latar hijau tua, teks putih, tinggi sejajar kontrol; judul tidak terpotong', btn.bg === 'rgb(11, 85, 39)' && btn.color === 'rgb(255, 255, 255)' && btn.h >= 26 && btn.h <= 36 && /^pnl summary table$/i.test(btn.title) && btn.titleW, `${btn.bg} ${btn.color} h=${btn.h} title=${btn.title}`);
  ok('TC-01 Tidak ada tabel/tombol ganda (1 tabel PNL, 1 tombol Excel); CSV tetap ada', btn.count === 1 && btn.tables === 1 && btn.kids[0].txt.includes('CSV'));
  const others = []; for (const id of ['revenue', 'capacity', 'process']) { await go('op-analytics-' + id); await ev(() => OPX.render()); others.push(await ev(() => !document.querySelector('#opx-root [data-act="pnl-xlsx"]'))); }
  ok('TC-34 Dashboard lain (Revenue, Capacity, Bisnis Proses) tidak mendapat tombol Excel PNL', others.every(Boolean));
  await setP('2026-10-01', '2026-10-31', 'all');
  if (SHOTS) await shot('01-csv-and-download-excel.png');

  /* TC-27 status proses + cegah klik ganda */
  await hook();
  const st = await ev(async () => { const b = () => document.querySelector('#opx-root [data-act="pnl-xlsx"]'); b().click(); const during = { txt: b().textContent.trim(), dis: b().disabled, busy: b().getAttribute('aria-busy'), spin: !!b().querySelector('.an-xlsx-spin') }; OPX.actions['pnl-xlsx'](); OPX.actions['pnl-xlsx'](); await new Promise(r => setTimeout(r, 400)); return { during, after: { txt: b().textContent.trim(), dis: b().disabled }, n: window.__dl.length, toast: window.__toast.slice() }; });
  if (SHOTS) { await ev(() => { OPX.ui.pnlXlsxBusy = true; OPX.render(); }); await shot('03-processing-state.png'); await ev(() => { OPX.ui.pnlXlsxBusy = false; OPX.render(); }); }
  await unhook();
  ok('TC-27 Saat proses: "Preparing Excel…" + ikon berputar, tombol nonaktif; klik berulang tidak membuat file ganda; tombol pulih', st.during.txt === 'Preparing Excel…' && st.during.dis && st.during.busy === 'true' && st.during.spin && st.n === 1 && st.after.txt === 'Download Excel' && !st.after.dis, JSON.stringify(st));
  ok('TC-27b Pesan sesudah file dibuat tidak mengklaim tersimpan di perangkat', st.toast.length === 1 && /disiapkan untuk diunduh/.test(st.toast[0]) && !/tersimpan|saved/i.test(st.toast[0]), st.toast[0]);

  /* TC-18..24 workbook utama (Oktober, semua outlet) */
  const d0 = await download(true), w = d0.wb, m0 = await model();
  ok('TC-18 File .xlsx valid (ZIP utuh, MIME spreadsheet), satu sheet "PNL Summary"', d0.names.length === 1 && /\.xlsx$/.test(d0.names[0]) && d0.mimes[0] === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' && w.zip_ok && same(w.sheets, ['PNL Summary']) && same(w.sheet_states, ['visible']), d0.names[0]);
  ok('TC-26 Nama file: PNL_Summary_All_Outlet_October_2026.xlsx', d0.names[0] === 'PNL_Summary_All_Outlet_October_2026.xlsx');
  ok('TC-19 Metadata: JAENS SPA (tebal hijau tua), PROFIT & LOSS SUMMARY REPORT, periode, outlet + IDR + DATA DEMO, baris 5 kosong', w.meta[0] === 'JAENS SPA' && w.meta_style.a1_bold && w.meta_style.a1_color === 'FF075322' && w.meta[1] === 'PROFIT & LOSS SUMMARY REPORT' && w.meta_style.a2_bold && w.meta[2] === 'Reporting Period: October 2026 (01/10/2026 – 31/10/2026)' && /^Outlet: All Outlet \(Ubud Center, Shanti, Triloka, Bisma\)/.test(w.meta[3]) && /IDR/.test(w.meta[3]) && /DATA DEMO/.test(w.meta[3]) && w.meta[4] === null, JSON.stringify(w.meta));
  ok('TC-20 / TC-02 Header baris 6 = 21 kolom A–U urutan NP (T Total Expenses, U Net Profit); tanpa People usage / Detail', same(w.header, HEAD) && w.max_col === 21 && w.header[19] === 'Total Expenses' && w.header[20] === 'Net Profit' && !w.header.some(h => /people|detail/i.test(h)));
  const numOk = w.rows.every(r => r.types.slice(1).every(t => t === 'n') && r.fmt.slice(1).every(f => f === IDR));
  ok('TC-21 Semua nilai uang = sel angka (bukan teks) dengan format Rupiah', numOk, w.rows[0].fmt[1]);
  const valsOk = m0.rows.every((r, i) => same(w.rows[i].values, m0.cols.map(k => r[k]))) && same(w.rows[4].values, m0.cols.map(k => k === 'outlet' ? 'GRAND TOTAL' : m0.total[k]));
  ok('TC-21b / TC-24 Presisi penuh = dataset tabel (4 outlet + GRAND TOTAL di baris 11), tidak dibulatkan', valsOk && w.rows.length === 5 && w.rows[4].r === 11);
  const c0 = parse(await csv());
  ok('TC-29 / 06.7 CSV dan Excel konsisten (header, outlet, angka, Grand Total identik)', same(c0[0], w.header) && c0.slice(1).every((r, i) => r.every((x, j) => j === 0 ? x === w.rows[i].values[0] : Number(x) === w.rows[i].values[j])), `${c0.length - 1} baris CSV`);
  ok('TC-22 Format: header hijau tua, teks putih tebal, wrap; outlet rata kiri, angka rata kanan; baris selang-seling', w.header_style.fill === 'FF075322' && w.header_style.font === 'FFFFFFFF' && w.header_style.bold && w.header_style.wrap && w.rows[0].align[0] === 'left' && w.rows[0].align[5] === 'right' && w.rows[0].fill[3] === null && w.rows[1].fill[3] === 'FFF6F8F5', JSON.stringify(w.header_style));
  ok('TC-22b Kolom Finance T/U berlatar hijau netral & tebal; GRAND TOTAL tebal berlatar hijau lembut', w.rows[0].fill[19] === 'FFEEF4EC' && w.rows[0].bold[19] && w.rows[0].bold[20] && !w.rows[0].bold[5] && w.rows[4].bold.every(Boolean) && w.rows[4].fill[0] === 'FFDCEAD7' && w.rows[4].fill[20] === 'FFCFE2C9');
  ok('TC-22c Lebar kolom terbaca (A 18, B 17, kategori 14, T/U 17)', same(w.widths, { A: 18, B: 17, C: 14, T: 17, U: 17 }), JSON.stringify(w.widths));
  ok('TC-23 Freeze Panes C7 (kolom A–B & header baris 6 beku)', w.freeze === 'C7');
  ok('05.16 Catatan Finance (teks NP persis) di bawah GRAND TOTAL + baris DATA DEMO; catatan di-merge A:U', w.notes[0] === NOTE && /DATA DEMO/.test(w.notes[w.notes.length - 1]) && w.merged.includes('A13:U13'), JSON.stringify(w.merged));
  ok('TC-31 / 06.6 Tanpa rumus, tautan eksternal, makro, sheet/kolom/baris tersembunyi', !w.has_formula && !w.has_external && !w.has_macro && !w.hidden_markup && !w.hidden_cols.length && !w.hidden_rows.length, w.parts.join(','));
  if (soffice) { let conv = false; try { execFileSync(soffice, ['--headless', '--convert-to', 'pdf', '--outdir', TMP, d0.files[0]], { stdio: 'ignore', timeout: 120000 }); conv = fs.existsSync(d0.files[0].replace(/\.xlsx$/, '.pdf')); } catch (e) { conv = false; }
    ok('TC-18b Workbook terbuka di LibreOffice (headless, konversi PDF berhasil) · Microsoft Excel tidak tersedia di lingkungan uji', conv); }

  /* TC-25 pencarian lokal & scroll tidak mengurangi cakupan */
  await ev(() => { OPX.ui.analyticsQuery = 'shanti'; OPX.render(); document.querySelector('#opx-root .an-pnl-scroll').scrollLeft = 600; });
  const dS = await download();
  ok('TC-25 Pencarian lokal ("shanti") & posisi scroll tidak mengurangi ekspor: tetap 4 outlet + GRAND TOTAL, 21 kolom', dS.wb.rows.length === 5 && dS.wb.max_col === 21 && same(dS.wb.rows.map(r => r.values), w.rows.map(r => r.values)));
  ok('05.5 Filter dashboard tidak berubah karena ekspor', await ev(() => OPX.ui.analyticsQuery === 'shanti' && OPX.ui.analyticsFrom === '2026-10-01' && OPX.state.outletId === 'all'));
  await ev(() => { OPX.ui.analyticsQuery = ''; OPX.render(); });

  /* TC-04 / TC-05 fixture Finance */
  const fx = { revenue: 100000000, expense: 65000000, netProfit: 33000000 }; const per = Math.round(40000000 / 17); CATS.forEach((k, i) => { fx[k] = i < 16 ? per : 40000000 - per * 16; });
  await inject('CTR', '2026-10-31', fx);
  const dF = await download('fixture-finance'); const ctr = rowByName(dF.wb, 'Ubud Center'), cF = parse(await csv()), ctrC = cF.find(r => r[0] === 'Ubud Center');
  const catSum = ctr.values.slice(2, 19).reduce((a, b) => a + b, 0);
  ok('TC-04 Total Expenses Excel = angka 65000000 (bukan Σ kategori 40000000); CSV 65000000', ctr.values[19] === 65000000 && ctr.types[19] === 'n' && catSum === 40000000 && ctrC[19] === '65000000');
  ok('TC-05 Net Profit Excel = angka 33000000 (bukan 35000000); CSV 33000000', ctr.values[20] === 33000000 && ctrC[20] === '33000000' && !dF.wb.has_formula);
  await restore();

  /* TC-06 / TC-07 / TC-15 Finance hilang */
  await inject('SHT', '2026-10-31', {}, ['expense', 'netProfit']);
  const dM = await download('missing-finance'); const sht = rowByName(dM.wb, 'Shanti'), gtM = rowByName(dM.wb, 'GRAND TOTAL'), cM = parse(await csv());
  ok('TC-06 / TC-07 Finance hilang → teks N/A (bukan 0 / subtotal / Revenue − Expenses) di Excel & CSV', sht.values[19] === 'N/A' && sht.values[20] === 'N/A' && sht.types[19] === 's' && cM.find(r => r[0] === 'Shanti')[20] === 'N/A');
  ok('TC-15 Grand Total tidak lengkap: T/U = N/A + kalimat penjelas di catatan; kolom lain tetap angka', gtM.values[19] === 'N/A' && gtM.values[20] === 'N/A' && typeof gtM.values[1] === 'number' && dM.wb.notes.some(n => /belum lengkap/.test(n) && /Total Expenses, Net Profit/.test(n)), JSON.stringify(dM.wb.notes));
  await restore();

  /* TC-08 nol vs hilang, TC-09 negatif */
  await inject('TRL', '2026-10-31', { laundry: 0 }, ['water']); await inject('BSM', '2026-10-31', { netProfit: -5000000 });
  const dZ = await download('zero-negative'); const trl = rowByName(dZ.wb, 'Triloka'), bsm = rowByName(dZ.wb, 'Bisma');
  ok('TC-08 Nol terverifikasi = angka 0; data hilang = N/A (bukan 0)', trl.values[2] === 0 && trl.types[2] === 'n' && trl.values[14] === 'N/A');
  ok('TC-09 Net Profit negatif tetap -5000000 (angka, format merah untuk negatif)', bsm.values[20] === -5000000 && bsm.types[20] === 'n' && bsm.fmt[20].includes('[Red]-'));
  await restore();

  /* TC-11 satu outlet, TC-12/13 periode, TC-28 tanpa data */
  await setP('2026-10-01', '2026-10-31', 'CTR'); const dC = await download('single-outlet');
  ok('TC-11 Satu outlet: nama file PNL_Summary_Ubud_Center_October_2026.xlsx, metadata Ubud Center, 1 baris + GRAND TOTAL = nilai outlet', dC.names[0] === 'PNL_Summary_Ubud_Center_October_2026.xlsx' && /^Outlet: Ubud Center ·/.test(dC.wb.meta[3]) && dC.wb.rows.length === 2 && same(dC.wb.rows[0].values.slice(1), dC.wb.rows[1].values.slice(1)), dC.names[0]);
  await setP('2026-09-01', '2026-09-30', 'all'); const dSep = await download(); const mSep = await model();
  ok('TC-12 Periode September: nama file September_2026, metadata & nilai September (bukan Oktober)', dSep.names[0] === 'PNL_Summary_All_Outlet_September_2026.xlsx' && /September 2026/.test(dSep.wb.meta[2]) && dSep.wb.rows[4].values[1] === mSep.total.revenue && mSep.total.revenue !== m0.total.revenue);
  await setP('2026-01-01', '2026-10-31', 'all'); const dR = await download('custom-range'); const mR = await model();
  ok('TC-13 Rentang kustom Jan–Okt: nama file 2026-01-01_to_2026-10-31, metadata 01/01/2026 – 31/10/2026, nilai = Σ 10 bulan', dR.names[0] === 'PNL_Summary_All_Outlet_2026-01-01_to_2026-10-31.xlsx' && /01\/01\/2026 – 31\/10\/2026/.test(dR.wb.meta[2]) && dR.wb.rows[4].values[19] === mR.total.expense, dR.names[0]);
  await setP('2026-01-01', '2026-12-31', 'all'); const dY = await download();
  ok('TC-26b Setahun penuh: nama file PNL_Summary_All_Outlet_2026.xlsx', dY.names[0] === 'PNL_Summary_All_Outlet_2026.xlsx', dY.names[0]);
  await setP('2026-11-01', '2026-11-30', 'all'); const dN = await download();
  ok('TC-28 Tanpa data terverifikasi (Nov): file tidak dibuat, pesan "Belum ada data…", tombol pulih', dN.names.length === 0 && /Belum ada data terverifikasi/.test(dN.toast[0] || '') && await ev(() => document.querySelector('#opx-root [data-act="pnl-xlsx"]').textContent.trim() === 'Download Excel'), dN.toast[0]);
  if (SHOTS) await shot('11-no-data.png');
  await setP('2026-10-01', '2026-10-31', 'all');
  await hook(); await ev(() => { window.__keepRep = HLX.xlsxReport; HLX.xlsxReport = () => { throw new Error('uji gagal'); }; });
  await p.click('#opx-root [data-act="pnl-xlsx"]'); await p.waitForFunction(() => !OPX.ui.pnlXlsxBusy); await p.waitForTimeout(60);
  const er = await ev(() => { HLX.xlsxReport = window.__keepRep; return { n: window.__dl.length, toast: window.__toast.slice(), txt: document.querySelector('#opx-root [data-act="pnl-xlsx"]').textContent.trim(), dash: !!document.querySelector('#opx-root .an-chart-card') }; }); await unhook();
  ok('TC-28b Gagal membuat workbook: pesan error jelas, tanpa file & tanpa pesan sukses palsu, tombol & dashboard tetap berfungsi', er.n === 0 && er.toast.length === 1 && /gagal dibuat/.test(er.toast[0]) && er.txt === 'Download Excel' && er.dash, JSON.stringify(er));

  /* TC-30 akses */
  await as('spv-SHT'); await setP('2026-10-01', '2026-10-31');
  const dV = await download();
  ok('TC-30 Supervisor Shanti: file PNL_Summary_Shanti_October_2026.xlsx hanya berisi Shanti; metadata tanpa outlet lain', dV.names[0] === 'PNL_Summary_Shanti_October_2026.xlsx' && dV.wb.rows.length === 2 && dV.wb.rows[0].values[0] === 'Shanti' && !/Ubud|Triloka|Bisma/.test(dV.wb.meta.join(' ')), dV.names[0]);
  const den = [];
  for (const id of ['head-reception-CTR', 'reception-CTR']) { await as(id); await setP('2026-10-01', '2026-10-31'); await hook(); await ev(() => OPX.actions['pnl-xlsx']()); await p.waitForTimeout(120); den.push(await ev(() => ({ btn: !!document.querySelector('#opx-root [data-act="pnl-xlsx"]'), n: window.__dl.length, t: window.__toast.slice(), r: OPX.pnlExcel.build() }))); await unhook(); }
  ok('TC-30b Head/staff tanpa akses P&L: tombol tidak tampil, aksi langsung ditolak, tidak ada file (RBAC existing)', den.every(d => !d.btn && d.n === 0 && /di luar lingkup/.test(d.t[0] || '') && d.r.error === 'denied'), JSON.stringify(den.map(d => d.t)));

  /* TC-33 responsif */
  await as('mgr-eni');
  for (const [wv, hv, tag] of [[1024, 800, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: wv, height: hv }); await setP('2026-10-01', '2026-10-31', 'all');
    const r = await ev(() => { const b = document.querySelector('#opx-root [data-act="pnl-xlsx"]').getBoundingClientRect(), c = document.querySelector('#opx-root .an-pnl-wide [data-act="analytics-export"]').getBoundingClientRect(), s = document.querySelector('#opx-root .an-pnl-wide').getBoundingClientRect(); return { doc: document.documentElement.scrollWidth, win: innerWidth, inBox: b.right <= s.right + 1 && b.left >= s.left - 1 && c.left >= s.left - 1, w: Math.round(b.width) }; });
    ok(`TC-33 ${tag} ${wv}px: CSV & Download Excel terlihat di dalam kartu, tanpa overflow halaman`, r.doc <= r.win && r.inBox && r.w > 40, JSON.stringify(r));
    if (SHOTS) await shot(`12-responsive-${tag}.png`);
  }
  await p.setViewportSize({ width: 1440, height: 950 });

  /* TC-01/TC-34 regresi ringkas: tabel v1.0 tetap sama dengan model, tidak ada tombol PDF */
  await setP('2026-10-01', '2026-10-31', 'all');
  const reg = await ev(() => ({ head: [...document.querySelectorAll('#opx-root .an-pnl-wide thead th')].length, total: !!document.querySelector('#opx-root .an-pnl-wide tfoot .an-total-row'), note: !!document.querySelector('#opx-root .an-pnl-wide .an-table-note'), pdf: /Download PDF/i.test(document.querySelector('#opx-root .an-pnl-wide').innerText), frozen: document.querySelectorAll('#opx-root .an-pnl-wide .an-frz-0').length }));
  ok('TC-01b Fungsi v1.0 tetap (22 header termasuk Detail, GRAND TOTAL, catatan, kolom beku); tidak ada Download PDF', reg.head === 22 && reg.total && reg.note && !reg.pdf && reg.frozen === 6, JSON.stringify(reg));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, '13-pnl-full-page.png'), fullPage: true });

  ok('Tanpa error konsol/halaman', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'op-pnl-excel-download-results.json'), JSON.stringify({ when: new Date().toISOString(), excel: 'Microsoft Excel tidak tersedia; validasi openpyxl + LibreOffice', out }, null, 1));
  await browser.close();
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); console.log('0 lulus, 1 gagal'); process.exit(1); });
