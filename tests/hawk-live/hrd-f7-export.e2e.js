/* NP F7-NV04 Revisi v1.2 · Payroll Export per Legal Entity (Copy · CSV · Export Excel) · DEMO MODE · uji browser (Playwright, klik nyata)
   python3 -m http.server 8812   lalu   BASE=http://localhost:8812/hawk-live/ node tests/hawk-live/hrd-f7-export.e2e.js
   SHOTS=<folder> untuk screenshot & contoh file. File .xlsx juga dibaca ulang dengan openpyxl (parser independen). Data sintetis. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8812/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nv04x-'));
const inspect = (f) => JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'fixtures', 'xlsx-inspect.py'), f], { encoding: 'utf8' }));
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const EARN = ['Gaji Pokok', 'Tunjangan Jabatan', 'Tunjangan Transport', 'Tunjangan Makan', 'Komisi Therapist', 'Incentive', 'Commission', 'Bonus Kerja', 'Lembur', 'THR'];
const DED = ['BPJS Ketenagakerjaan', 'BPJS Kesehatan', 'PPh 21', 'Cicilan Kasbon', 'Cicilan Koperasi', 'Denda Meeting', 'Unpaid Leave'];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 950 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errors = [], net = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  p.on('request', r => { if (r.method() !== 'GET' || !r.url().startsWith(BASE.replace(/hawk-live\/$/, ''))) net.push(r.method() + ' ' + r.url()); });
  const go = async (r) => { const u = BASE + 'hrd.html#' + r; if (p.url() === u) await p.reload(); else await p.goto(u); await p.waitForTimeout(250); };
  const shot = async (n, sel) => { if (!SHOTS) return; await p.evaluate(() => document.querySelectorAll('.topbar, .demo-banner').forEach(e => { e.style.position = 'static'; })); if (sel) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + '.png') }); else await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }); };
  const keep = (f, n) => { if (SHOTS) fs.copyFileSync(f, path.join(SHOTS, n)); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const status = () => p.locator('#view .status').first().innerText().catch(() => '');
  const U = (role, a, i) => p.evaluate(([role, a, i]) => { try { const r = HR.update(window.HL.state, a, { role, by: role === 'hrd' ? 'Made Gunarsa (Manager HRD)' : role, ...i }); localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(window.HL.state)); return 'OK:' + r; } catch (e) { return e.message; } }, [role, a, i]);
  const M = (fn, arg) => p.evaluate(([f, a]) => { const h = HR.ensure(window.HL.state); HR.EXT.ensure?.(h); return new Function('h', 'a', 'return (' + f + ')(h, a)')(h, a); }, [fn.toString(), arg]);
  const X = (role, inp) => M((h, a) => { try { const x = HR7.nv04ExportData(h, a[0], a[1]); return { batch: x.batch, n: x.totals.n, status: x.status, file: x.file('xlsx') }; } catch (e) { return e.message; } }, [role, inp]);
  const batch = (le, m, y) => M((h, a) => { const b = HR7.nv04Batch(h, a[0], a[1], a[2]); if (!b) return null; const ls = HR7.nv04Lines(h, b); return { id: b.id, status: b.status, emps: b.emps, t: HR7.nv04Totals(ls), hist: b.history.length, sig: ls.map(l => l.emp + ':' + l.thp).join() }; }, [le, m, y]);
  const A = { month: 11, year: 2026 };
  const dl = async (fmt) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click(`[data-nv04-export="${fmt}"]`)]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return { name: d.suggestedFilename(), file: f }; };
  const csv = async () => { const d = await dl('csv'); const raw = fs.readFileSync(d.file, 'utf8'); return { ...d, raw, rows: parseCsv(raw.replace(/^﻿/, '')).filter(r => r.length > 1) }; };
  const xlsx = async () => { const d = await dl('xlsx'); return { ...d, x: inspect(d.file) }; };
  const noDl = async (fmt) => { let got = false; const h = () => { got = true; }; p.on('download', h); await p.click(`[data-nv04-export="${fmt}"]`); await p.waitForTimeout(500); p.off('download', h); return !got; };

  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await setRole('hrd');
  for (const le of ['LE-UBD', 'LE-SHT', 'LE-TRL', 'LE-BSM']) await U('hrd', 'nv04-generate', { le, ...A });
  const B = {}; for (const le of ['LE-UBD', 'LE-SHT', 'LE-TRL', 'LE-BSM']) B[le] = await batch(le, 11, 2026);

  /* ---------- Tombol ---------- */
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const btns = await p.locator('[data-nv04-export-bar] button').allInnerTexts();
  const inRekap = await p.locator('section.card:has(table.nv04-rekap) [data-nv04-export-bar]').count();
  ok('TC-01 Detail Payroll: tombol [Copy] [CSV] [Export Excel] di kartu Rekap Payroll Karyawan + info cakupan seluruh batch', JSON.stringify(btns.map(s => s.trim())) === '["Copy","CSV","Export Excel"]' && inRekap === 1 && new RegExp(`seluruh ${B['LE-SHT'].emps.length} karyawan batch PAY-SHT-2611-01`).test(await p.locator('[data-nv04-export-scope]').innerText()), btns.join('|'));
  await go('hrd-pay-process?m=11&y=2026');
  ok('TC-01b Tidak ada tombol export global di halaman utama Proses Payroll', (await p.locator('[data-nv04-export]').count()) === 0);
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  await shot('NV04X-01-tombol-export', 'section.card:has(table.nv04-rekap)');

  /* ---------- Isolasi per Legal Entity (CSV) ---------- */
  const others = (le) => Object.entries(B).filter(([k]) => k !== le).flatMap(([, v]) => v.emps);
  const C = {};
  for (const [le, tc, nm] of [['LE-SHT', 'TC-02', 'Shanti'], ['LE-UBD', 'TC-03', 'Ubud'], ['LE-TRL', 'TC-04', 'Triloka'], ['LE-BSM', 'TC-05', 'Bisma']]) {
    await go(`hrd-pay-process?m=11&y=2026&le=${le}`);
    const c = await csv(); C[le] = c; const body = c.rows.slice(1, -1), emps = body.map(r => r[6]);
    ok(`${tc} Export Jaens Spa ${nm} → hanya data ${nm} (${B[le].emps.length} karyawan, LE ID ${le} di setiap baris, tanpa karyawan Legal Entity lain)`, body.length === B[le].emps.length && body.every(r => r[0] === le && r[2] === B[le].id) && emps.every(e => B[le].emps.includes(e)) && !emps.some(e => others(le).includes(e)) && new Set(emps).size === emps.length, `${body.length} baris`);
  }
  if (SHOTS) keep(C['LE-SHT'].file, 'Payroll_Jaens_Spa_Shanti_2026-11_DRAFT.csv');

  /* ---------- Periode ---------- */
  await U('hrd', 'nv04-generate', { le: 'LE-UBD', month: 12, year: 2026 });
  await go('hrd-pay-process?m=12&y=2026&le=LE-UBD');
  const dec = await csv();
  ok('TC-06 Ganti periode (Desember 2026) → export mengikuti batch PAY-UBD-2612-01, periode 2026-12', dec.name === 'Payroll_Jaens_Spa_Ubud_2026-12_DRAFT.csv' && dec.rows.slice(1).every(r => r[2] === 'PAY-UBD-2612-01' && r[3] === '2026-12'));
  ok('TC-39 Data lintas periode tidak tercampur (Nov vs Des: Batch ID & periode berbeda per file)', C['LE-UBD'].rows.slice(1).every(r => r[2] === 'PAY-UBD-2611-01' && r[3] === '2026-11'));

  /* ---------- CSV ---------- */
  const c0 = C['LE-SHT'], H0 = c0.rows[0];
  const ix = (n) => H0.indexOf(n);
  ok('TC-07 CSV valid: UTF-8 BOM, satu tabel, header, seluruh karyawan + baris TOTAL, identitas LE/periode/batch/status di setiap baris', c0.raw.startsWith('﻿') && H0.slice(0, 5).join('|') === 'Legal Entity ID|Legal Entity|Payroll Batch ID|Periode Payroll|Status Payroll' && c0.rows.every(r => r.length === H0.length) && c0.rows[c0.rows.length - 1][7] === 'TOTAL' && c0.rows.slice(1).every(r => r[4] === 'Draft'));
  const csvTotal = (n) => Number(c0.rows[c0.rows.length - 1][ix(n)]);
  ok('TC-25 Nominal CSV numerik tanpa pemisah ribuan; TOTAL = total batch', c0.rows.slice(1).every(r => /^\d+$/.test(r[ix('Take-home Pay')]) && /^\d+$/.test(r[ix('Total Bruto')])) && csvTotal('Take-home Pay') === B['LE-SHT'].t.thp && csvTotal('Total Bruto') === B['LE-SHT'].t.gross && csvTotal('Total Potongan') === B['LE-SHT'].t.ded);
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const kpiThp = await p.evaluate(() => [...document.querySelectorAll('#view table.nv04-rekap tbody tr')].pop().lastElementChild.innerText);
  ok('TC-25c TOTAL file = TOTAL Take-home Pay yang tampil di tabel Rekap (tanpa filter)', Number(kpiThp.replace(/\D/g, '')) === csvTotal('Take-home Pay'), kpiThp);
  ok('TC-10a CSV memuat seluruh komponen (10 pendapatan, Total Bruto, 7 potongan, Total Potongan, THP) terpisah', [...EARN, 'Total Bruto', ...DED, 'Total Potongan', 'Take-home Pay'].every(n => H0.includes(n)) && ix('Komisi Therapist') !== ix('Commission') && ix('BPJS Ketenagakerjaan') !== ix('BPJS Kesehatan') && ix('Total Bruto') > ix('THR') && ix('Total Potongan') > ix('Unpaid Leave') && !H0.some(h => /Reimburse/i.test(h)));
  ok('TC-27 Nama file sesuai Legal Entity, periode, status', c0.name === 'Payroll_Jaens_Spa_Shanti_2026-11_DRAFT.csv');

  /* ---------- Excel (Draft) ---------- */
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const e0 = await xlsx(), D0 = e0.x.data['Payroll Detail'], S0 = e0.x.data['Payroll Summary'];
  if (SHOTS) keep(e0.file, e0.name);
  ok('TC-08 Excel .xlsx valid (dibuka openpyxl), bukan HTML/CSV ganti ekstensi', fs.readFileSync(e0.file).slice(0, 2).toString() === 'PK' && !!D0 && e0.name === 'Payroll_Jaens_Spa_Shanti_2026-11_DRAFT.xlsx');
  ok('TC-09 Workbook dua worksheet: Payroll Detail & Payroll Summary', JSON.stringify(e0.x.sheets) === '["Payroll Detail","Payroll Summary"]');
  const hr0 = D0.hdr.row, head = D0.rows[hr0 - 1], data = D0.rows.slice(hr0, -1), tot = D0.rows[D0.rows.length - 1];
  const col = (n) => head.indexOf(n);
  const meta = Object.fromEntries(D0.rows.slice(2, 12).map(r => [r[0], r[3]]));
  ok('TC-14 Export Draft: header laporan (BU, LE, LE ID, Batch ID, periode, rentang, status Draft + laporan sementara, waktu export)', /PAYROLL REPORT – JAENS SPA SHANTI/.test(D0.rows[0][0]) && /Jaens Spa/.test(meta['Business Unit']) && meta['Legal Entity'] === 'Jaens Spa Shanti' && meta['Legal Entity ID'] === 'LE-SHT' && meta['Payroll Batch ID'] === 'PAY-SHT-2611-01' && meta['Periode Payroll'] === 'November 2026' && meta['Rentang Tanggal Payroll'] === '26 Oktober 2026 – 25 November 2026' && /^Draft · LAPORAN SEMENTARA/.test(meta['Status Payroll']) && /WITA/.test(meta['Tanggal & waktu export']), JSON.stringify(meta));
  ok('TC-10 Payroll Detail: identitas + seluruh komponen batch dengan urutan Pendapatan → Total Bruto → Potongan → Total Potongan → THP', ['No.', 'Employee ID', 'Nama Karyawan', 'Jabatan', 'Outlet', 'Status Karyawan'].every((n, i) => head[i] === n) && EARN.every((n, i) => col(n) === col('Gaji Pokok') + i) && col('Total Bruto') === col('THR') + 1 && DED.every((n, i) => col(n) === col('Total Bruto') + 1 + i) && col('Total Potongan') === col('Unpaid Leave') + 1 && col('Take-home Pay') === col('Total Potongan') + 1 && data.length === B['LE-SHT'].emps.length);
  const sumCol = (n) => data.reduce((s, r) => s + (r[col(n)] || 0), 0);
  ok('TC-11a Baris TOTAL Detail = jumlah baris = total batch (Bruto, Potongan, THP)', tot[2] === 'TOTAL' && tot[col('Take-home Pay')] === B['LE-SHT'].t.thp && sumCol('Take-home Pay') === B['LE-SHT'].t.thp && tot[col('Total Bruto')] === B['LE-SHT'].t.gross && tot[col('Total Potongan')] === B['LE-SHT'].t.ded && [...EARN, ...DED].every(n => tot[col(n)] === sumCol(n)));
  const sv = Object.fromEntries(S0.rows.filter(r => r[0] && typeof r[1] === 'number').map(r => [r[0], r[1]]));
  ok('TC-11 Payroll Summary: total karyawan/aktif/resign + total per komponen + Bruto/Potongan/THP sesuai batch', sv['Total Karyawan'] === B['LE-SHT'].t.n && sv['Karyawan Aktif dalam batch'] === B['LE-SHT'].t.active && sv['Karyawan Resign dalam batch'] === B['LE-SHT'].t.resign && EARN.concat(DED).every(n => sv[n] === tot[col(n)]) && sv['Total Bruto'] === B['LE-SHT'].t.gross && sv['Total Potongan'] === B['LE-SHT'].t.ded && sv['Take-home Pay'] === B['LE-SHT'].t.thp && S0.rows.some(r => r[0] === 'Payroll Batch ID' && r[1] === 'PAY-SHT-2611-01'), JSON.stringify(sv));
  ok('TC-25b Nominal Excel numeric dengan format Rupiah', data.every(r => typeof r[col('Take-home Pay')] === 'number') && Object.keys(D0.fmts).some(f => /Rp/.test(f)) && Object.keys(S0.fmts).some(f => /Rp/.test(f)), JSON.stringify(D0.fmts));
  ok('TC-26 Employee ID disimpan sebagai teks (format @)', D0.idType[0] === 'str' && D0.idType[1] === '@');
  ok('Excel formatting: header gelap + font putih tebal, freeze pane di header, auto filter tabel Detail, tanpa formula', D0.hdr.fill === 'FF111111' && D0.hdr.font === 'FFFFFFFF' && D0.hdr.bold && D0.freeze === `D${hr0 + 1}` && D0.filter === `A${hr0}:${String.fromCharCode(64 + Math.floor(head.length / 26))}${String.fromCharCode(65 + (head.length - 1) % 26)}${hr0 + data.length}`.replace(/^A(\d+):@/, 'A$1:') && D0.formulas === 0 && S0.formulas === 0, `${D0.freeze} ${D0.filter}`);
  ok('Prorata tampil sebagai informasi (Hari Aktif / Hari Periode), bukan komponen nominal', col('Hari Aktif / Hari Periode (Prorata)') > -1 && col('Hari Aktif / Hari Periode (Prorata)') < col('Gaji Pokok') && data.every(r => /^\d+\/\d+$/.test(r[col('Hari Aktif / Hari Periode (Prorata)')])));

  /* ---------- Copy ---------- */
  await p.click('[data-nv04-export="copy"]'); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  const tsv = clip.trim().split(/\r?\n/).map(r => r.split('\t'));
  ok('TC-12 Copy: TSV (header + seluruh karyawan + TOTAL) ke clipboard, notifikasi sukses', tsv.length === B['LE-SHT'].emps.length + 2 && JSON.stringify(tsv[0]) === JSON.stringify(H0) && tsv[tsv.length - 1][7] === 'TOTAL' && Number(tsv[tsv.length - 1][ix('Take-home Pay')]) === B['LE-SHT'].t.thp && /tersalin ke clipboard/.test(await status()));
  await shot('NV04X-02-copy-berhasil');
  await p.evaluate(() => { window.__clipW = navigator.clipboard.writeText; navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); window.__exec = document.execCommand; document.execCommand = () => false; });
  await p.click('[data-nv04-export="copy"]'); await p.waitForTimeout(300);
  ok('Copy gagal (clipboard ditolak) → pesan kesalahan, tanpa notifikasi berhasil', /Clipboard tidak dapat diakses/.test(await status()) && await p.locator('#view .status.error').count() === 1);
  await p.evaluate(() => { navigator.clipboard.writeText = window.__clipW; document.execCommand = window.__exec; });

  /* ---------- Search / filter tidak membatasi export ---------- */
  const one = (await M((h) => HR7.nv04Batch(h, 'LE-SHT', 11, 2026).emps[0]));
  await go(`hrd-pay-process?m=11&y=2026&le=LE-SHT&q=${one}`);
  const shownN = await p.locator('table.nv04-rekap tbody tr').count();
  const cs = await csv();
  ok(`TC-21 Search satu karyawan (tabel ${shownN - 1} baris) → export tetap seluruh ${B['LE-SHT'].emps.length} karyawan`, shownN === 2 && cs.rows.length - 2 === B['LE-SHT'].emps.length);
  await go('hrd-pay-process?m=11&y=2026&le=LE-UBD&st=Resign');
  const cr = await csv();
  ok('TC-22 Filter Status Resign (Rekap tanpa pagination; filter tampilan apa pun) → export tetap seluruh batch Ubud', cr.rows.length - 2 === B['LE-UBD'].emps.length);
  const res = cr.rows.find(r => r[6] === 'EMP-0016');
  ok('TC-19 Karyawan resign dalam batch (EMP-0016, resign 13 Nov) tetap disertakan dengan status Resign', !!res && res[10] === 'Resign');
  const ub = C['LE-UBD'].rows.map(r => r[6]), sh = C['LE-SHT'].rows.map(r => r[6]);
  ok('TC-20 Lintas outlet: EMP-0007 (Ubud, bekerja di outlet Shanti) hanya di export Ubud satu kali; tidak masuk Shanti', ub.filter(e => e === 'EMP-0007').length === 1 && !sh.includes('EMP-0007'));

  /* ---------- Status & ketersediaan ---------- */
  await go('hrd-pay-process?m=12&y=2026&le=LE-SHT');
  ok('TC-13 Payroll belum dibuat → tombol export nonaktif + informasi; model menolak', (await p.locator('[data-nv04-export]:disabled').count()) === 3 && /belum dibuat/.test(await p.locator('[data-nv04-export-scope]').innerText()) && /belum dibuat/.test(await X('hrd', { le: 'LE-SHT', month: 12, year: 2026 })));
  await shot('NV04X-03-belum-dibuat', '[data-nv04-nobatch]');
  for (const a of ['nv04-pull', 'nv04-validate', 'nv04-review']) await U('hrd', a, { le: 'LE-SHT', ...A });
  const rv = await batch('LE-SHT', 11, 2026);
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const eR = await xlsx();
  ok('TC-15 Export Reviewed → status & nama file mengikuti batch (REVIEWED)', rv.status === 'Reviewed' && eR.name === 'Payroll_Jaens_Spa_Shanti_2026-11_REVIEWED.xlsx' && eR.x.data['Payroll Detail'].rows.some(r => r[0] === 'Status Payroll' && /^Reviewed/.test(r[3])), rv.status);
  await U('hrd', 'nv04-approve', { le: 'LE-SHT', ...A });
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const eA = await xlsx();
  ok('TC-16 Export Approved → APPROVED, bukan laporan sementara, nominal = data Approved', eA.name === 'Payroll_Jaens_Spa_Shanti_2026-11_APPROVED.xlsx' && eA.x.data['Payroll Detail'].rows.some(r => r[0] === 'Status Payroll' && r[3] === 'Approved') && eA.x.data['Payroll Summary'].rows.find(r => r[0] === 'Take-home Pay')[1] === B['LE-SHT'].t.thp);
  await U('hrd', 'nv04-lock', { le: 'LE-SHT', ...A });
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  await shot('NV04X-04-detail-shanti-locked');
  const eL = await xlsx(), cL = await csv();
  if (SHOTS) { keep(eL.file, eL.name); keep(cL.file, cL.name); }
  const DL = eL.x.data['Payroll Detail'];
  ok('TC-17 Export Locked → snapshot payroll terkunci (LOCKED, sumber snapshot)', eL.name === 'Payroll_Jaens_Spa_Shanti_2026-11_LOCKED.xlsx' && cL.name === 'Payroll_Jaens_Spa_Shanti_2026-11_LOCKED.csv' && DL.rows.some(r => r[0] === 'Sumber Data' && /^Snapshot payroll Locked/.test(r[3])) && cL.rows.slice(1).every(r => r[4] === 'Locked'));
  /* perubahan setelah Lock: ganti nama LE, resign karyawan, nonaktifkan komponen → export historis tetap */
  const lockedRows = JSON.stringify(DL.rows.slice(DL.hdr.row));
  await U('hrd', 'nv04-le-sim', { op: 'rename', id: 'LE-SHT', name: 'Jaens Spa Shanti Baru' });
  await U('hrd', 'nv04-life-sim', { emp: sh[1], resign: '2026-11-01' });
  await U('hrd', 'component-status', { id: 'RUL-COM-D', to: 'Inactive', reason: 'uji export historis' });
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const eL2 = await xlsx(), DL2 = eL2.x.data['Payroll Detail'];
  ok('TC-18 Master Data berubah setelah Lock (nama LE, status karyawan) → export historis tidak berubah', JSON.stringify(DL2.rows.slice(DL2.hdr.row)) === lockedRows && eL2.name === eL.name && /JAENS SPA SHANTI$/.test(DL2.rows[0][0]));
  ok('TC-24 Komponen historis yang kini Inactive (Commission) tetap ada sesuai snapshot', DL2.rows[DL2.hdr.row - 1].includes('Commission'));
  await U('hrd', 'nv04-le-sim', { op: 'rename', id: 'LE-SHT', name: 'Jaens Spa Shanti' });

  /* ---------- Komponen dinamis, konsistensi, snapshot hilang (salinan state; data asli tidak disentuh) ---------- */
  const dyn = await M((h) => { const c = JSON.parse(JSON.stringify(h)); const b = HR7.nv04Batch(c, 'LE-SHT', 11, 2026); for (const l of b.snapshot.lines) { l.earn.push({ id: 'RUL-NEW-D', name: 'Tunjangan Baru (uji)', amount: 1000 }); l.gross += 1000; l.thp += 1000; } b.snapshot.totals = HR7.nv04Totals(b.snapshot.lines); const x = HR7.nv04ExportData(c, 'hrd', { le: 'LE-SHT', month: 11, year: 2026 }); const u = HR7.nv04Batch(c, 'LE-UBD', 11, 2026); const xu = HR7.nv04ExportData(c, 'hrd', { le: 'LE-UBD', month: 11, year: 2026 }); return [x.comps.earn.map(e => e.id).join(), xu.comps.earn.some(e => e.id === 'RUL-NEW-D'), x.totals.thp - HR7.nv04Totals(HR7.nv04Batch(h, 'LE-SHT', 11, 2026).snapshot.lines).thp, u.status]; });
  ok('TC-23 Komponen baru pada batch → kolom bertambah (per Component ID); batch lain/historis tanpa komponen itu tidak berubah', /RUL-THR,RUL-NEW-D$/.test(dyn[0]) && dyn[1] === false && dyn[2] === 1000 * B['LE-SHT'].emps.length, JSON.stringify(dyn));
  const inc = await M((h) => { const c = JSON.parse(JSON.stringify(h)); const b = HR7.nv04Batch(c, 'LE-SHT', 11, 2026); b.snapshot.lines[0].thp += 5; try { HR7.nv04ExportData(c, 'hrd', { le: 'LE-SHT', month: 11, year: 2026 }); return 'lolos'; } catch (e) { return e.message; } });
  ok('TC-32 Data payroll tidak konsisten → export dihentikan dengan pesan jelas', /tidak konsisten/.test(inc), inc);
  const nos = await M((h) => { const c = JSON.parse(JSON.stringify(h)); const b = HR7.nv04Batch(c, 'LE-SHT', 11, 2026); b.snapshot = null; try { HR7.nv04ExportData(c, 'hrd', { le: 'LE-SHT', month: 11, year: 2026 }); return 'lolos'; } catch (e) { return e.message; } });
  ok('TC-34 Snapshot Locked tidak tersedia → export ditolak, tidak memakai data pengganti', /Snapshot payroll Locked tidak tersedia/.test(nos), nos);

  /* ---------- Hak akses & manipulasi ---------- */
  const deny = await Promise.all(['owner', 'hrd-ops', 'finance-manager', 'therapist'].map(r => X(r, { le: 'LE-SHT', ...A })));
  ok('TC-28 Pengguna tanpa kewenangan (Owner, Staf HRD, Finance Manager, ESS) → export ditolak di model (bukan sekadar tombol)', deny.every(m => /Akses ditolak/.test(m)) && /Akses ditolak/.test(await U('owner', 'nv04-export', { le: 'LE-SHT', ...A, format: 'csv' })), deny[0]);
  await setRole('owner'); await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  ok('TC-28b Owner membuka Detail Payroll → akses ditolak, tanpa tombol export', (await p.locator('[data-nv04-export]').count()) === 0 && /Akses ditolak/.test(await p.locator('#view').innerText()));
  await setRole('hrd');
  ok('TC-29 Minta batch Legal Entity lain (LE Ubud + Batch ID Shanti) → ditolak', /Batch payroll tidak ditemukan/.test(await X('hrd', { le: 'LE-UBD', ...A, batch: 'PAY-SHT-2611-01' })));
  ok('TC-30 Manipulasi Batch ID / Legal Entity / periode → data tidak ter-export', /Batch payroll tidak ditemukan/.test(await X('hrd', { le: 'LE-SHT', ...A, batch: 'PAY-SHT-2611-99' })) && /Legal Entity tidak valid/.test(await X('hrd', { le: 'LE-XYZ', ...A })) && /Periode payroll tidak valid/.test(await X('hrd', { le: 'LE-SHT', month: 13, year: 2026 })));
  await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  await p.evaluate(() => document.querySelector('[data-nv04-export="csv"]').dataset.batch = 'PAY-UBD-2611-01');
  ok('TC-30b Atribut tombol dimanipulasi (Batch ID Ubud di halaman Shanti) → tanpa file, pesan kesalahan', await noDl('csv') && /Batch payroll tidak ditemukan/.test(await status()));

  /* ---------- Formula injection ---------- */
  const bsmEmp = B['LE-BSM'].emps[0];
  await M((h, a) => { h.people.find(x => x.id === a).name = '=HYPERLINK("http://contoh.invalid","x")'; localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(window.HL.state)); return 1; }, bsmEmp);
  await go('hrd-pay-process?m=11&y=2026&le=LE-BSM');
  const fc = await csv(), fx = await xlsx(), fr = fx.x.data['Payroll Detail'].rows.find(r => r[1] === bsmEmp);
  ok('TC-31 Teks menyerupai formula tidak dieksekusi (CSV diawali \', XLSX teks inlineStr tanpa formula)', fc.rows.find(r => r[6] === bsmEmp)[7].startsWith("'=") && fr && fr[2] === '=HYPERLINK("http://contoh.invalid","x")' && fx.x.data['Payroll Detail'].formulas === 0);

  /* ---------- Input belum disimpan ---------- */
  await go('hrd-pay-process?m=11&y=2026&le=LE-TRL');
  const trEmp = B['LE-TRL'].emps[0];
  await go(`hrd-pay-process?m=11&y=2026&le=LE-TRL&emp=${trEmp}`);
  await p.fill('[data-nv04-form] input[name="RUL-INC-D"]', '777000');
  await p.click('[data-nv04-export="csv"]'); await p.waitForTimeout(200);
  const warn = await p.locator('[data-nv04-dlg="export-warn"][open]').innerText().catch(() => '');
  await shot('NV04X-05-peringatan-belum-disimpan');
  await p.click('[data-nv04-dlg="export-warn"] [data-nv04-close]'); await p.waitForTimeout(300);
  const cancelled = !(await p.locator('[data-nv04-dlg="export-warn"][open]').count());
  const [d33] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), (async () => { await p.click('[data-nv04-export="csv"]'); await p.waitForTimeout(150); await p.click('[data-nv04-export-go]'); })()]);
  const f33 = path.join(tmp, 'tc33.csv'); await d33.saveAs(f33);
  const r33 = parseCsv(fs.readFileSync(f33, 'utf8').replace(/^﻿/, '')); const h33 = r33[0];
  ok('TC-33 Input belum disimpan → peringatan; Batal tanpa file; Lanjutkan memakai data tersimpan (perubahan tidak ikut), input layar tetap', /belum disimpan/.test(warn) && cancelled && r33.find(r => r[6] === trEmp)[h33.indexOf('Incentive')] === '0' && await p.inputValue('[data-nv04-form] input[name="RUL-INC-D"]') === '777000');

  /* ---------- Tidak mengubah payroll ---------- */
  const before = await Promise.all(['LE-UBD', 'LE-TRL'].map(le => batch(le, 11, 2026)));
  const aud0 = await M((h) => h.audit.length);
  await go('hrd-pay-process?m=11&y=2026&le=LE-UBD');
  for (let i = 0; i < 3; i++) { await csv(); await xlsx(); }
  const after = await Promise.all(['LE-UBD', 'LE-TRL'].map(le => batch(le, 11, 2026)));
  ok('TC-35 Export berulang tidak mengubah data/status/histori payroll', JSON.stringify(before) === JSON.stringify(after));
  ok('TC-36/TC-38 Status Approval & Lock dan histori batch tidak terdampak export', after[0].status === before[0].status && after[0].hist === before[0].hist && (await batch('LE-SHT', 11, 2026)).status === 'Locked');
  const logs = await M((h, n) => h.audit.slice(0, h.audit.length - n).filter(a => a.action === 'Export payroll Legal Entity (demo)').map(a => a.detail + '|' + a.by), aud0);
  ok('Log aktivitas export: user, LE ID, Batch ID, periode, status, format, waktu; tanpa nominal gaji', logs.length === 6 && logs.every(l => /PAY-UBD-2611-01 · LE-UBD · periode 2611 · \w+ · (CSV|XLSX) · \d+ karyawan\|Made Gunarsa/.test(l) && !/Rp|\d{5,}/.test(l.replace(/PAY-UBD-2611-01|2611/g, ''))), logs[0]);
  await go('hrd-audit');
  await shot('NV04X-06-audit-log');

  /* ---------- Responsif & environment ---------- */
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-pay-process?m=11&y=2026&le=LE-SHT');
  const bb = await p.locator('[data-nv04-export-bar]').boundingBox();
  ok('Responsive (390 px): grup tombol export tidak melebar keluar layar', bb && bb.x >= 0 && bb.x + bb.width <= 391);
  await shot('NV04X-07-mobile', 'section.card:has(table.nv04-rekap)');
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('TC-40 Environment safety: tanpa request jaringan non-GET/eksternal selama export', net.length === 0, net.slice(0, 3).join(' | '));
  ok('Tanpa error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(__dirname, 'hrd-f7-export-results.json'), JSON.stringify(out, null, 1));
  await browser.close();
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
