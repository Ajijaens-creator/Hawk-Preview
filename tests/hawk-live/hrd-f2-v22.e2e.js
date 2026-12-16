/* HAWK HRD · NP-HAWK-HRD-F2-NV03-NV04-002 v2.2 Terintegrasi · Isolated Demo Mode · uji browser V01–V60 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/hrd-f2-v22.e2e.js
   SHOTS=<folder> untuk screenshot bukti. DATA DEMO / SIMULASI (200 karyawan fiktif DMO-). */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_|cartocdn|403/.test(m.text())) errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(220); };
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(150); };
  const cards = async () => Object.fromEntries(await p.locator('[data-v22-card]').evaluateAll(els => els.map(e => [e.dataset.v22Card, +e.querySelector('b').textContent])));
  const status = () => p.locator('#view .status').innerText().catch(() => '');
  const V = (fn, ...a) => p.evaluate(fn, ...a);
  const model = () => V(() => { const h = window.HL.state.hr || {}; return JSON.stringify({ q: h.queue, ov: h.f2 && h.f2.overrides, sch: h.f2 && h.f2.schedules, led: h.f2 && h.f2.ledger, cal: h.settings && h.settings.calendar, f7: h.f7 || null, today: HR.TODAY, kantor: HR2.SHIFTS.Kantor }); });
  const ls = (k) => V((k) => localStorage.getItem(k), k);
  const dl = async (fn) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), fn()]); return { name: d.suggestedFilename(), buf: fs.readFileSync(await d.path()) }; };
  const dlg = () => p.locator('[data-v22-dlg]');

  await go('hrd-home'); await V(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);
  await setRole('hrd');
  await V(() => { if (typeof HR7 !== 'undefined') HR7.ensure(window.HL.state.hr); });
  const m0 = await model(), nv03 = await ls('hawk.hrd.nv03.sim.v1'), nv04 = await ls('hawk.hrd.nv04.sim.v1');

  /* ---------- Jadwal Kerja ---------- */
  await go('hrd-schedule'); await shot('V22-01-jadwal-tetap');
  ok('V01 Default sumber Demo Mode v2.2, banner & pemilih sumber tampil', (await p.locator('[data-v22-banner]').count()) === 1 && (await p.locator('[data-v22-src="v22"].on').count()) === 1 && (await p.locator('h1').innerText()) === 'Jadwal Kerja');
  ok('V02 Tab Jadwal Tetap & Jadwal Shift (fitur v1 disembunyikan)', (await p.locator('[data-v22-tab]').allInnerTexts()).join('|') === 'Jadwal Tetap|Jadwal Shift' && !(await p.locator('#view').innerText()).includes('Generate DO') && (await p.locator('.nv03-tabs, [data-nv03-tab]').count()) === 0);
  const th = (await p.locator('.v22-tbl thead th').allInnerTexts()).map(t => t.trim());
  ok('V03 Kolom Jadwal Tetap: No, Nama, BU, Outlet, Position, Jadwal Kerja + checkbox', th.slice(1).join('|') === 'No|Nama Karyawan|Business Unit|Outlet|Position|Jadwal Kerja', th.join('|'));
  ok('V04 200 karyawan simulasi, default Jadwal Kantor sejak 1 Okt 2026', (await p.locator('.prs-tablecard h2').innerText()).includes('200 karyawan') && (await p.locator('[data-v22-jk="DMO-0001"]').innerText()).includes('Jadwal Kantor') && (await p.locator('[data-v22-jk="DMO-0001"]').innerText()).includes('1 Okt 2026'));
  await go('hrd-schedule?q=dmo-0003'); ok('V05 Search Jadwal Tetap (ID, tidak peka huruf besar)', (await p.locator('.v22-tbl tbody tr').count()) === 1 && (await p.locator('.v22-tbl tbody tr').innerText()).includes('Wayan Sari'));
  await go('hrd-schedule?q=zzzz'); ok('V06 Empty state pencarian', (await p.locator('[data-v22-state="empty"] h2').innerText()) === 'Karyawan tidak ditemukan.');
  await go('hrd-schedule?bu=ENT-HQ'); ok('V07 Filter BU Corporate = 60 karyawan Kantor', (await p.locator('.prs-tablecard h2').innerText()).includes('60 karyawan'));

  /* Master Jadwal Kerja */
  await p.click('[data-v22-atur]'); await p.waitForTimeout(150);
  ok('V08 Atur Jadwal Kerja → Master Jadwal Kerja berisi Jadwal Kantor', (await p.locator('[data-v22-jklist] tbody tr').count()) === 1 && (await p.locator('[data-v22-jklist] tbody tr').innerText()).includes('Jadwal Kantor'));
  await p.click('[data-v22-jklink="JK-KANTOR"]'); await p.waitForTimeout(150); await shot('V22-02-master-jadwal-kantor');
  const det = await p.locator('[data-v22-jkdetail]').innerText();
  ok('V09 Jadwal Kantor 7 hari kerja / 0 libur, 09.00–17.00, efektif 1 Okt 2026', (await p.locator('[data-v22-work]').innerText()) === '7' && (await p.locator('[data-v22-off]').innerText()) === '0' && det.includes('09.00') && det.includes('17.00') && det.includes('1 Okt 2026'));
  await p.click('[data-v22-jkarch="JK-KANTOR"]'); await p.waitForTimeout(100);
  ok('V10 Arsip Jadwal Kantor diblokir karena masih dipakai', (await p.locator('[data-v22-archblock]').count()) === 1 && (await p.locator('[data-v22-archblock]').innerText()).includes('200'));
  await p.click('[data-v22-dlg] [data-v22-close] >> nth=-1');
  await go('hrd-schedule?view=jk'); await p.click('[data-v22-jkadd]');
  await p.click('[data-v22-jksave]'); ok('V11 Validasi Nama Jadwal wajib', (await p.locator('[data-v22-err]').innerText()).includes('Nama Jadwal'));
  await p.fill('[data-v22-jkform] [name=name]', 'Jadwal Kantor'); await p.click('[data-v22-jksave]');
  ok('V12 Nama duplikat ditolak', (await p.locator('[data-v22-err]').innerText()).includes('sudah dipakai'));
  await p.fill('[data-v22-jkform] [name=name]', 'Kantor 5 Hari'); await p.selectOption('[name=d5]', 'DO'); await p.selectOption('[name=d6]', 'DO'); await p.click('[data-v22-jksave]'); await p.waitForTimeout(150);
  ok('V13 Tambah Master Jadwal Kerja (5 kerja / 2 libur)', (await p.locator('[data-v22-jklist] tbody tr').count()) === 2 && (await p.locator('[data-v22-jklist]').innerText()).includes('Kantor 5 Hari'));

  /* Bulk Update Jadwal Tetap */
  await go('hrd-schedule?q=DMO-000');
  await p.check('[data-v22-pickt="DMO-0005"]'); await p.check('[data-v22-pickt="DMO-0006"]');
  ok('V14 Checkbox → bar pilihan 2 karyawan', (await p.locator('[data-v22-selbar="tetap"] [data-v22-selcount]').innerText()) === '2');
  await p.click('[data-v22-bulkupd]'); await p.waitForTimeout(100);
  ok('V15 Dialog Ubah Jadwal Kerja menampilkan jumlah & nama karyawan', (await p.locator('[data-v22-bcount]').innerText()) === '2' && (await p.locator('[data-v22-names] li').count()) === 2);
  await p.selectOption('[data-v22-bulkform] [name=jk]', { label: 'Kantor 5 Hari' });
  await p.fill('[data-v22-bulkform] [name=eff]', '2026-11-13'); await p.click('[data-v22-bulksave]');
  ok('V16 Tanggal efektif ≤ hari sistem ditolak (tidak retroaktif)', (await p.locator('[data-v22-err]').innerText()).includes('minimal 14 Nov 2026'));
  await p.fill('[data-v22-bulkform] [name=eff]', '2026-11-16'); await p.click('[data-v22-bulksave]'); await p.waitForTimeout(150);
  ok('V17 Bulk Update tersimpan tanpa Reason/approval; jadwal baru tampil sebagai mendatang', (await status()).includes('2 karyawan') && (await p.locator('[data-v22-jk="DMO-0005"]').innerText()).includes('Kantor 5 Hari mulai 16 Nov 2026') && (await p.locator('[data-v22-jk="DMO-0005"]').innerText()).includes('Jadwal Kantor'));
  const ref = await V(() => [HL.V22.refOf('DMO-0005', '2026-11-14').code, HL.V22.refOf('DMO-0005', '2026-11-21').code, HL.V22.refOf('DMO-0005', '2026-11-20').code]);
  ok('V18 Efektif tanggal: sebelum 16 Nov tetap Jadwal Kantor, Sabtu sesudahnya Day Off', ref.join('|') === 'JKT|DO|JKT', ref.join('|'));
  ok('V19 Master Jadwal Kerja tidak ikut berubah', await V(() => HL.V22.load().jk.find(j => j.id === 'JK-KANTOR').v.length === 1));

  /* Jadwal Shift */
  await go('hrd-schedule?view=shift&w=2026-11-16'); await shot('V22-03-jadwal-shift');
  ok('V20 Jadwal Shift mingguan Senin–Minggu, semua karyawan dalam cakupan', (await p.locator('.v22-week-tbl thead th').count()) === 9 && (await p.locator('.prs-tablecard h2').innerText()).includes('200 karyawan') && (await p.locator('[data-v22-period]').innerText()) === '16 Nov 2026 – 22 Nov 2026');
  await go('hrd-schedule?view=shift&w=2026-11-16&q=DMO-0061');
  const c61 = await p.locator('[data-v22-cell="DMO-0061|2026-11-17"]').innerText();
  await p.click('[data-v22-cell="DMO-0061|2026-11-17"]'); await p.waitForTimeout(100);
  ok('V21 Klik cell membuka Pemilihan Shift (opsi Master Shift aktif + search)', (await p.locator('.v22-opt').count()) === 7 && (await p.locator('[data-v22-optq]').count()) === 1);
  await p.fill('[data-v22-optq]', 'sore'); await p.waitForTimeout(50);
  ok('V22 Search shift memfilter opsi', (await p.locator('.v22-opt:not([hidden])').count()) === 1);
  await p.check('.v22-opt input[value="SORE"]'); await p.click('[data-v22-cellsave]'); await p.waitForTimeout(150);
  ok('V23 Shift tersimpan pada tanggal tersebut', (await p.locator('[data-v22-cell="DMO-0061|2026-11-17"]').innerText()).includes('Sore') && c61 !== (await p.locator('[data-v22-cell="DMO-0061|2026-11-17"]').innerText()));
  await go('hrd-schedule?view=shift&w=2026-11-09&q=DMO-0061'); await p.click('[data-v22-cell="DMO-0061|2026-11-10"]'); await p.waitForTimeout(100);
  ok('V24 Tanggal berpresensi / sudah dinilai terkunci', (await p.locator('[data-v22-locked]').count()) === 1);
  await p.click('[data-v22-dlg] [data-v22-close] >> nth=-1');
  await go('hrd-schedule?view=shift&w=2026-10-19&q=DMO-0062'); await p.click('[data-v22-cell="DMO-0062|2026-10-19"]'); await p.waitForTimeout(100);
  ok('V25 Oktober terkunci (Payroll simulasi) → tidak dapat diubah', (await p.locator('[data-v22-locked]').count()) === 1);
  await p.click('[data-v22-dlg] [data-v22-close] >> nth=-1');

  /* Bulk Delete */
  await go('hrd-schedule?view=shift&w=2026-11-09&q=DMO-006');
  await p.check('[data-v22-picks="DMO-0061"]'); await p.check('[data-v22-picks="DMO-0062"]');
  await p.click('[data-v22-bulkdel]'); await p.waitForTimeout(100);
  ok('V26 Konfirmasi Bulk Delete: jumlah, periode, nama; tanpa Reason', (await p.locator('[data-v22-dcount]').innerText()) === '2' && (await p.locator('[data-v22-dperiod]').innerText()) === '9 Nov 2026 – 15 Nov 2026' && (await dlg().locator('textarea, [name=reason]').count()) === 0);
  await p.click('[data-v22-delgo]'); await p.waitForTimeout(100);
  const d1 = { del: +(await p.locator('[data-v22-del="Dihapus"]').innerText()), blk: +(await p.locator('[data-v22-del="Diblokir"]').innerText()) };
  ok('V27 Minggu 9–15 Nov: tanggal dinilai/berpresensi diblokir, sisanya terhapus', d1.blk >= 8 && d1.del >= 1, JSON.stringify(d1));
  await p.click('[data-v22-deldone]'); await p.waitForTimeout(100);
  await go('hrd-schedule?view=shift&w=2026-11-16&q=DMO-006');
  await p.check('[data-v22-picks="DMO-0063"]'); await p.click('[data-v22-bulkdel]'); await p.click('[data-v22-delgo]'); await p.waitForTimeout(100);
  ok('V28 Minggu mendatang: 7 Jadwal Shift terhapus, kembali ke Jadwal Tetap', (await p.locator('[data-v22-del="Dihapus"]').innerText()) === '7');
  await p.click('[data-v22-deldone]'); await p.waitForTimeout(100);
  const r63 = await V(() => HL.V22.refOf('DMO-0063', '2026-11-18'));
  ok('V29 Setelah hapus, referensi = Jadwal Tetap (Jadwal Kantor)', r63.kind === 'tetap' && r63.jk === 'JK-KANTOR');
  /* Lock November */
  await p.check('[data-v22-lock="2026-11"]'); await p.waitForTimeout(150);
  ok('V30 Toggle lock Payroll November (simulasi) melindungi tanggal mendatang', (await V(() => HL.V22.protect('DMO-0064', '2026-11-20'))) === 'Periode Payroll terkunci (simulasi)');
  await p.uncheck('[data-v22-lock="2026-11"]'); await p.waitForTimeout(150);

  /* Master Shift */
  await go('hrd-schedule?view=mshift'); await shot('V22-04-master-shift');
  const ms = await p.locator('[data-v22-mslist] tbody tr').allInnerTexts();
  ok('V31 Master Shift: Day Off terkunci, Jam Kantor, shift existing & lintas hari', ms.length === 7 && ms[0].includes('Terkunci') && ms.some(t => t.includes('Jam Kantor')) && ms.some(t => t.includes('lintas tengah malam')));
  await p.click('[data-v22-mslist] tr[data-ms="PAGI"] summary'); await p.click('[data-v22-msarch="PAGI"]'); await p.waitForTimeout(100);
  ok('V32 Arsip shift yang dipakai jadwal aktif/mendatang diblokir', (await p.locator('[data-v22-archblock]').count()) === 1);
  await p.click('[data-v22-dlg] [data-v22-close] >> nth=-1');
  await p.click('[data-v22-msadd]'); await p.fill('[data-v22-msform] [name=name]', 'Siang Uji'); await p.fill('[data-v22-msform] [name=start]', '11:00'); await p.fill('[data-v22-msform] [name=end]', '11:00'); await p.click('[data-v22-mssave]');
  ok('V33 Validasi jam mulai = jam selesai ditolak', (await p.locator('[data-v22-err]').innerText()).includes('tidak boleh sama'));
  await p.fill('[data-v22-msform] [name=end]', '19:00'); await p.click('[data-v22-mssave]'); await p.waitForTimeout(150);
  const sid = await V(() => HL.V22.load().ms.find(m => m.name === 'Siang Uji').id);
  await p.click(`tr[data-ms="${sid}"] summary`); await p.click(`[data-v22-msedit="${sid}"]`); await p.fill('[data-v22-msform] [name=start]', '12:00'); await p.click('[data-v22-mssave]'); await p.waitForTimeout(150);
  const ver = await V((id) => HL.V22.load().ms.find(m => m.id === id).v.map(v => v.eff + ' ' + v.start), sid);
  ok('V34 Edit jam membuat versi berlaku 14 Nov (histori tidak berubah)', ver.length === 2 && ver[1] === '2026-11-14 12:00', ver.join(','));
  await p.click(`tr[data-ms="${sid}"] summary`); await p.click(`[data-v22-msarch="${sid}"]`); await p.click('[data-v22-msarchgo]'); await p.waitForTimeout(150);
  await go('hrd-schedule?view=mshift&arch=1');
  ok('V35 Shift tidak terpakai bisa diarsipkan; tampil di tab Diarsipkan, tanpa Hapus Permanen', (await p.locator('[data-v22-mslist] tbody tr').count()) === 1 && !(await p.locator('#view').innerText()).match(/Hapus Permanen\b(?! )/));

  /* Import & Export Jadwal Shift */
  await go('hrd-schedule?view=shift&w=2026-11-16'); await p.click('[data-v22-import]');
  const csv = 'Employee ID,Tanggal,Kode Shift\nDMO-0070,2026-11-18,MALAM\nDMO-0070,2026-11-18,PAGI\nDMO-9999,2026-11-18,PAGI\nDMO-0071,2026-11-10,PAGI\nDMO-0072,2026-11-19,XYZ\nDMO-0073,2026-11-19,Sore\n';
  await p.setInputFiles('[data-v22-file]', { name: 'jadwal.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(150);
  await p.click('[data-v22-check]'); await p.waitForTimeout(100);
  const imp = { v: await p.locator('[data-v22-imp="Valid"]').innerText(), i: await p.locator('[data-v22-imp="Invalid"]').innerText(), d: await p.locator('[data-v22-imp="Duplikat"]').innerText() };
  ok('V36 Validasi Import: Valid/Invalid/Duplikat', imp.v === '2' && imp.i === '3' && imp.d === '1', JSON.stringify(imp));
  await p.click('[data-v22-impgo]'); await p.waitForTimeout(100);
  ok('V37 Import tersimpan dengan Batch IMP-V22-2611-001', (await p.locator('[data-v22-res="Batch ID"]').innerText()) === 'IMP-V22-2611-001' && (await p.locator('[data-v22-res="Berhasil"]').innerText()) === '2');
  await p.click('[data-v22-deldone]');
  ok('V38 Hasil import terbaca di Jadwal Shift', (await V(() => HL.V22.refOf('DMO-0073', '2026-11-19').code)) === 'SORE');
  await p.click('[data-v22-sexport]'); await p.check('[data-v22-expform] [name=fmt][value=csv]');
  const ex1 = await dl(() => p.click('[data-v22-expgo]'));
  const ex1t = ex1.buf.toString('utf8').replace(/^﻿/, '').split('\r\n');
  ok('V39 Ekspor Jadwal Shift CSV (header kompatibel template Import)', /^jadwal-shift-v22_2026-11-16_2026-11-22\.csv$/.test(ex1.name) && ex1t[0].startsWith('Employee ID,Tanggal,Kode Shift') && ex1t.length > 1000, ex1.name + ' ' + ex1t.length);

  await go('hrd-schedule?view=riwayat'); await shot('V22-05-riwayat');
  const log = await V(() => HL.V22.load().log.map(l => l.kind));
  ok('V40 Riwayat otomatis: bulk update, ubah shift, bulk delete, master, import', ['Bulk Update Jadwal Tetap', 'Ubah Jadwal Shift', 'Hapus Jadwal Shift (Bulk Delete)', 'Tambah Master Shift', 'Edit Master Shift', 'Arsip Master Shift', 'Tambah Master Jadwal Kerja'].every(k => log.includes(k)) && log.some(k => k.startsWith('Import Jadwal Shift IMP-V22')));

  /* ---------- Presensi ---------- */
  await go('hrd-presence?date=2026-11-11'); await shot('V22-06-harian-h1');
  ok('V41 Presensi v2.2: tab Harian/Ringkasan, 7 kartu (tanpa kartu DO/PH)', (await p.locator('[data-v22-ptab]').allInnerTexts()).join('|') === 'Harian|Ringkasan' && (await p.locator('[data-v22-card]').count()) === 7 && (await p.locator('[data-v22-card="do"],[data-v22-card="ph"]').count()) === 0);
  const h1 = await cards();
  ok('V42 H1 Rabu 11 Nov: 200 / Hadir 145 (12 terlambat) / Cuti 5 / Sakit-Izin 4 / Mangkir 46 / Belum 0', JSON.stringify(h1) === JSON.stringify({ total: 200, hadir: 145, late: 12, cuti: 5, sakit: 4, mangkir: 46, belum: 0 }), JSON.stringify(h1));
  const ph = (await p.locator('.v22-ptbl thead th').allInnerTexts()).map(t => t.trim());
  ok('V43 Tabel Harian 16 kolom', ph.length === 16 && ph.slice(1, 6).join('|') === 'Nama Karyawan|Outlet|Jadwal / Shift|Status|Masuk', ph.length);
  await go('hrd-presence?date=2026-11-12'); await shot('V22-07-harian-h2');
  const h2 = await cards();
  ok('V44 H2 Kamis 12 Nov: 200 / Hadir 150 (10) / Cuti 5 / Sakit-Izin 4 / Mangkir 38 / Belum 3', JSON.stringify(h2) === JSON.stringify({ total: 200, hadir: 150, late: 10, cuti: 5, sakit: 4, mangkir: 38, belum: 3 }), JSON.stringify(h2));
  const x = await V(() => { const S = HL.V22.statusOf; return { mlx: ['DMO-0181', 'DMO-0182', 'DMO-0183'].map(e => S(e, '2026-11-12').st), mlx2: S('DMO-0184', '2026-11-12').st, n7: ['DMO-0011', 'DMO-0012', 'DMO-0013', 'DMO-0014', 'DMO-0015'].map(e => S(e, '2026-11-10').late), ph1: S('DMO-0003', '2026-10-21').st, ph2: S('DMO-0002', '2026-10-31').st, pend: S('DMO-0020', '2026-11-04').st, rej: S('DMO-0021', '2026-11-05').st, dup: HL.V22.sumRow(HL.V22.empOf('DMO-0010'), '2026-11-09', '2026-11-09').actual, na: S('DMO-0198', '2026-11-03'), h3: S('DMO-0050', '2026-11-13').st }; });
  ok('V45 Shift lintas tengah malam tanpa Clock In = Belum Ada Status (dinilai 14 Nov)', x.mlx.every(s => s === 'Belum Ada Status') && x.mlx2 === 'Hadir', x.mlx.join(','));
  ok('V46 Toleransi 30 menit: 09.15=0, 09.30=0, 09.31=31, 09.45=45, 10.00=60', x.n7.join(',') === '0,0,31,45,60', x.n7.join(','));
  ok('V47 PH simulasi tanpa kerja = PH, bukan Mangkir (21 & 31 Okt)', x.ph1 === 'PH' && x.ph2 === 'PH');
  ok('V48 Cuti menunggu/ditolak tidak menjadi Cuti', x.pend === 'Mangkir' && x.rej === 'Mangkir', x.pend + '/' + x.rej);
  ok('V49 Presensi ganda dihitung sekali', x.dup === 1);
  ok('V50 Operasional tanpa Jadwal Shift: keterlambatan Data Unavailable (N12)', x.na.st !== 'Hadir' || x.na.lateNA === true, x.na.st);
  await go('hrd-presence?date=2026-11-13');
  ok('V51 H3 13 Nov (hari berjalan): Mangkir 0', (await cards()).mangkir === 0 && x.h3 !== 'Mangkir');
  await go('hrd-presence?date=2026-12-02');
  ok('V52 Tanggal di luar dataset = Data Unavailable', (await p.locator('[data-v22-state="unavailable"]').count()) === 1);
  await go('hrd-presence?date=2026-11-10&q=DMO-0014');
  ok('V53 Jam masuk/keluar dapat diklik (tombol Detail Presensi)', (await p.locator('.v22-ptbl button.prs-t[data-act="in"]').count()) === 1 && (await p.locator('.v22-ptbl button.prs-t[data-act="out"]').count()) === 1);
  await p.click('.v22-ptbl button.prs-t[data-act="in"]'); await p.waitForTimeout(120); await shot('V22-09-detail-presensi');
  const dt = await p.locator('[data-v22-pdetailbox]').innerText();
  ok('V53a Pop-up: identitas, tanggal, waktu & jenis aktivitas, 8 aktivitas', dt.includes('DMO-0014') && dt.includes('10 Nov 2026') && (await p.locator('[data-v22-dtime]').innerText()) === '09.45' && (await p.locator('[data-v22-acttype]').innerText()) === 'Presensi Masuk' && (await p.locator('[data-v22-act]').count()) === 8);
  ok('V53b Bukti sintetis berlabel Simulasi (S04): foto placeholder, perangkat, IP, GPS; radius 150 m; catatan tanpa data = Data Unavailable', (await p.locator('[data-v22-photo] img[data-v22-simphoto]').count()) === 1 && /simulasi/i.test(await p.locator('[data-v22-photo] img').getAttribute('alt')) && /\(simulasi\)/.test(await p.locator('[data-v22-dev]').innerText()) && /Simulasi/i.test(await p.locator('[data-v22-dev]').innerText()) && /Koordinat GPS: -?\d/.test(await p.locator('[data-v22-loc]').innerText()) && (await p.locator('[data-v22-loc]').innerText()).includes('radius 150 m') && (await p.locator('[data-v22-note]').innerText()).length > 0);
  ok('V53c Read-only: tanpa Setujui/Tolak, keterlambatan 45 menit', (await dlg().locator('button:has-text("Setujui"),button:has-text("Tolak")').count()) === 0 && dt.includes('READ-ONLY') && (await p.locator('[data-v22-dst]').innerText()).includes('45 menit'));
  await p.click('[data-v22-act="3"]'); await p.waitForTimeout(80);
  ok('V53d Pindah aktivitas → Presensi Keluar 17.05; aktivitas tanpa catatan = Data Unavailable', (await p.locator('[data-v22-dtime]').innerText()) === '17.05' && (await p.locator('[data-v22-acttype]').innerText()) === 'Presensi Keluar' && (await (async () => { await p.click('[data-v22-act="4"]'); await p.waitForTimeout(60); return (await p.locator('[data-v22-dtime]').innerText()).includes('Data Unavailable'); })()));
  await p.click('[data-v22-dlg] [data-v22-close] >> nth=-1');
  /* Ringkasan */
  const fx = await V(() => { const rows = [1, 2, 3, 4].map(i => HL.V22.sumRow(HL.V22.empOf('DMO-000' + i), '2026-10-01', '2026-10-31')); const s = k => rows.reduce((a, r) => a + r[k], 0); return { hk: s('hk'), hbk: s('hbk'), act: s('actual'), mk: s('mangkir'), tgt: s('target'), ad: s('active'), late: s('lateD') }; });
  const pct = (a, b) => (Math.round(a / b * 10000) / 100).toFixed(2);
  ok('V54 Fixture Oktober 4 karyawan: 91,35% / 13,71% / 8,42% (HK 80, HBK 15, Mangkir 17, Target 104, aktif 124, terlambat 8)', fx.hk === 80 && fx.hbk === 15 && fx.act === 95 && fx.mk === 17 && Math.abs(fx.tgt - 104) < 1e-9 && fx.ad === 124 && fx.late === 8 && pct(fx.act, fx.tgt) === '91.35' && pct(fx.mk, fx.ad) === '13.71' && pct(fx.late, fx.act) === '8.42', JSON.stringify(fx));
  const tg = await V(() => { const t = HL.V22.target, f = (v) => v === null ? 'null' : v.toFixed(2); return [f(t('2026-10-01', '2026-10-31')), f(t('2026-11-01', '2026-11-13')), f(t('2026-11-01', '2026-11-30')), f(t('2026-10-26', '2026-11-13')), f(t('2026-10-26', '2026-11-13', '2026-11-05')), f(t('2026-11-01', '2026-11-30', '2026-11-05')), f(t('2027-02-01', '2027-02-14')), f(t('2028-02-01', '2028-02-14')), f(t('2026-10-01', '2026-10-15')), f(t('2026-10-01', '2026-11-30', '2026-01-01', '2026-10-20')), f(t('2026-11-01', '2026-11-30', '2026-11-03', '2026-11-20'))]; });
  ok('V55 Target: 26,00 / 11,27 / 26,00 / 16,30 / join 7,80 / 22,53 / Feb 13,00 / kabisat 12,55 / 12,58 / resign 26 lalu 0 / N13 null', tg.join('|') === '26.00|11.27|26.00|16.30|7.80|22.53|13.00|12.55|12.58|26.00|null', tg.join('|'));
  const ad = await V(() => HL.V22.activeDays('DMO-0197', '2026-11-01', '2026-11-30'));
  ok('V56 Hari Kalender Aktif berhenti di Resign Date (DMO-0197 resign 12 Nov = 12 hari)', ad === 12, ad);
  await go('hrd-presence?tab=summary&from=2026-10-01&to=2026-10-31&q=Putu%20Ari'); await shot('V22-08-ringkasan');
  const pc = await p.locator('[data-v22-pcards]').innerText();
  ok('V57 Ringkasan Putu Ari Okt: 92,31% / 12,90% / 8,33% (2 desimal)', pc.includes('92,31%') && pc.includes('12,90%') && pc.includes('8,33%'), pc.replace(/\n/g, ' '));
  const sh = await p.locator('.v22-stbl thead tr').nth(1).locator('th').count(), grp = await p.locator('.v22-stbl .prs-grp th').evaluateAll(e => e.map(x => x.colSpan).join(','));
  ok('V58 Tabel Ringkasan 25 kolom, grup 4/3/11/7, tanpa kolom DO/PH', sh === 25 && grp === '4,3,11,7' && !(await p.locator('.v22-stbl thead').innerText()).match(/Day Off|Public Holiday/), sh + ' ' + grp);
  await go('hrd-presence?tab=summary&from=2026-10-26&to=2026-11-13&q=DMO-0195');
  ok('V59 Lintas bulan + join 5 Nov → Target 7,80', (await p.locator('[data-v22-c="target"]').innerText()) === '7,80');
  await go('hrd-presence?tab=summary&from=2026-10-01&to=2026-10-31');
  await p.click('[data-v22-expbtn]'); await p.click('[data-v22-pexport="summary"]'); await p.check('[data-v22-expform] [name=fmt][value=csv]');
  const ex2 = await dl(() => p.click('[data-v22-expgo]')), ex2t = ex2.buf.toString('utf8').replace(/^﻿/, '').split('\r\n');
  const row1 = ex2t.find(l => l.startsWith('DMO-0001,'));
  ok('V60 Ekspor Ringkasan CSV: tanpa DO/PH, 2 desimal', !/Day Off|Public Holiday|\bPH\b|\bDO\b/.test(ex2t[0]) && row1 && row1.split(',')[4] === '92.31', row1);
  await p.click('[data-v22-expbtn]'); await p.click('[data-v22-pexport="summary"]');
  const ex3 = await dl(() => p.click('[data-v22-expgo]'));
  ok('V61 Ekspor Ringkasan Excel (.xlsx)', /\.xlsx$/.test(ex3.name) && ex3.buf.slice(0, 2).toString() === 'PK', ex3.name);

  /* ---------- isolasi, sumber data, role ---------- */
  ok('V62 Model existing, kalender, HR.TODAY, SHIFTS.Kantor, Payroll & antrean approval tidak berubah', (await model()) === m0);
  ok('V63 Simulasi NV03/NV04 existing tidak tersentuh; v2.2 memakai key sendiri', (await ls('hawk.hrd.nv03.sim.v1')) === nv03 && (await ls('hawk.hrd.nv04.sim.v1')) === nv04 && !!(await ls('hawk.hrd.v22.sim.v1')));
  await go('hrd-presence?date=2026-11-12'); await p.click('[data-v22-src="existing"]'); await p.waitForTimeout(200);
  ok('V64 Pemilih sumber → Existing menampilkan halaman Presensi existing', (await p.locator('[data-prs-card]').count()) === 8 && (await p.locator('[data-v22-card]').count()) === 0);
  await p.click('[data-v22-src="v22"]'); await p.waitForTimeout(200);
  ok('V65 Kembali ke Demo Mode v2.2', (await p.locator('[data-v22-card]').count()) === 7);
  const emp = await V(() => HR.people(HR.ensure(HL.state), 'hrd')[0].id);
  await go(`hrd-schedule?emp=${emp}`);
  ok('V66 Deep link EMP- membuka data existing', (await p.locator('[data-v22-forced]').count()) === 1 && (await p.locator('[data-v22-banner]').count()) === 0, emp);
  await setRole('ops-manager'); await go('hrd-schedule');
  ok('V67 Operational Manager: cakupan DIV-OPS (140 operasional)', (await p.locator('.prs-tablecard h2').innerText()).includes('140 karyawan'));
  await setRole('hg-lead'); await go('hrd-schedule?view=shift');
  ok('V68 Human Growth Lead: lihat saja (tanpa checkbox, cell nonaktif, tanpa Import)', (await p.locator('[data-v22-picks]').count()) === 0 && (await p.locator('[data-v22-import]').count()) === 0 && (await p.locator('[data-v22-cell]:not([disabled])').count()) === 0);
  await setRole('outlet-spv'); await go('hrd-presence?date=2026-11-11');
  const spv = await cards();
  ok('V69 Supervisor outlet: hanya karyawan outlet-nya', spv.total > 0 && spv.total < 200, spv.total);
  await setRole('finance-manager'); await go('hrd-presence');
  ok('V70 Role tanpa akses people tidak melihat Demo Mode v2.2', (await p.locator('[data-v22-banner],[data-v22-src]').count()) === 0);
  await setRole('hrd'); await go('hrd-schedule'); await p.click('[data-v22-reset]'); await p.click('[data-v22-resetgo]'); await p.waitForTimeout(150);
  ok('V71 Reset simulasi mengembalikan dataset awal', (await V(() => HL.V22.load().log.length)) === 0 && (await ls('hawk.hrd.v22.sim.v1')) === null);
  ok('V72 Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(__dirname, 'hrd-f2-v22-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.filter(o => o.ok).length, fail, out }, null, 1));
  console.log(`\n${out.length - fail}/${out.length} lulus`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
