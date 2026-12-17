/* NP-HAWK-HRD-F4-NV04-002 · tab Permintaan Tenaga (Manajemen Rekrutmen) — tampilan baru, data & aksi existing.
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f4-nv04-permintaan.e2e.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.evaluate((x) => { location.hash = '#' + x; }, h); await p.waitForTimeout(350); };
  const shot = async (n, full = true) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HR.ensure(HL.state).f4)));
  const sum = async (k) => +(await p.locator(`[data-nv04-sum="${k}"] .val`).innerText());
  const rowsN = () => p.locator('.nv04-tbl tbody tr').count();
  await p.goto(BASE + 'hrd.html#hrd-rec-manage'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await setRole('hrd'); await go('hrd-rec-manage');

  ok('T01 Submenu tetap "Manajemen Rekrutmen", Lowongan Pekerjaan tetap tersembunyi', (await p.locator('#nav a[href="#hrd-rec-manage"]').innerText()).includes('Manajemen Rekrutmen') && (await p.locator('#nav a[href="#hrd-rec-jobs"]').count()) === 0);
  /* Disesuaikan NP-HAWK-HRD-F4-NV04-004: judul Manajemen Rekrutmen, tab Lowongan disembunyikan, 12 kolom */
  ok('T02 Page ID F4-NV04, judul Manajemen Rekrutmen, deskripsi NP-004', /F4-NV04/.test(await p.locator('#view').innerText() + await p.locator('body').innerText()) && /^Manajemen Rekrutmen/.test(await p.locator('h1').innerText()) && /dalam satu halaman/.test(await p.locator('body').innerText()));
  ok('T03 Tab Lowongan Pekerjaan disembunyikan (NV04-004 T08)', (await p.locator('.nv04-top .tabs a').count()) === 0);
  ok('T03b Kolom tabel sesuai NV04-004', JSON.stringify(await p.locator('.nv04-tbl th').allInnerTexts()) === JSON.stringify(['No.', 'ID Permintaan', 'Posisi', 'Outlet/Lokasi', 'Platform Publikasi', 'Kebutuhan', 'Terpenuhi', 'Gap', '% Pemenuhan', 'Prioritas', 'Status', 'Aksi']));
  await shot('NV04-002-10-after-permintaan-tenaga');
  const f0 = await S();
  ok('T09 Total Kebutuhan = jumlah Formasi permintaan Disetujui (bukan jumlah dokumen)', await sum('total') === f0.reqs.filter(r => r.status === 'Disetujui').reduce((t, r) => t + r.count, 0), String(await sum('total')));
  ok('T10/T11 Terpenuhi (kontrak ditandatangani) & Belum Terpenuhi = Total − Terpenuhi', await sum('filled') === 0 && await sum('open') === await sum('total'));
  ok('T13 Label DATA DEMO dan sumber belum tersedia (carry-over) dinyatakan, bukan angka karangan', /DATA DEMO/.test(await p.locator('.nv04-note').innerText()) && /belum ditetapkan/.test(await p.locator('.nv04-note').innerText()));
  ok('T24 Prioritas belum ada di data → "—", bukan karangan', (await p.locator('.nv04-tbl tbody td:nth-child(10)').allInnerTexts()).every(t => t.trim() === '—'));
  ok('T25 Status turunan: In Progress (lowongan publik) & Open (belum publik), status asli tidak berubah', /In Progress/.test(await p.locator('tr:has-text("REQ-HR-2611-001")').innerText()) && /Open/.test(await p.locator('tr:has-text("REQ-HR-2611-003")').innerText()) && f0.reqs.every(r => ['Disetujui', 'Menunggu Persetujuan', 'Ditolak'].includes(r.status)));

  /* C03 form existing di pop-up */
  await p.click('[data-nv04-add]'); await p.waitForTimeout(200);
  const dlg = p.locator('dialog[data-nv04-dlg]');
  ok('T05 + Permintaan Tenaga membuka form existing di pop-up', await dlg.evaluate(d => d.open) && (await dlg.locator('form[data-submit="hr:req-create"] [name=position]').count()) === 1);
  await shot('NV04-002-11-form-permintaan', false);
  await dlg.locator('[name=count]').fill('0'); await dlg.locator('form button.btn').click(); await p.waitForTimeout(250);
  ok('T07 Validasi existing (formasi min 1) mencegah simpan', (await S()).reqs.length === f0.reqs.length);
  await p.click('dialog[data-nv04-dlg] [data-nv04-close]'); await p.waitForTimeout(150);
  ok('T07b Batal menutup pop-up tanpa menyimpan', !(await dlg.evaluate(d => d.open)) && (await S()).reqs.length === f0.reqs.length);
  await p.click('[data-nv04-add]'); await p.waitForTimeout(150);
  await p.locator('dialog[data-nv04-dlg] [name=position]').selectOption('POS-RCP'); await p.locator('dialog[data-nv04-dlg] [name=outlet]').selectOption('OUT-SHT'); await p.locator('dialog[data-nv04-dlg] [name=count]').fill('2');
  await p.locator('dialog[data-nv04-dlg] form button.btn').click(); await p.waitForTimeout(300);
  const f1 = await S(), nr = f1.reqs.slice(-1)[0];
  ok('T06 Submit valid → disimpan lewat req-create existing, status Menunggu Persetujuan', f1.reqs.length === f0.reqs.length + 1 && nr.status === 'Menunggu Persetujuan', nr.id);
  await go('hrd-rec-manage');
  ok('T08 Permintaan baru tidak masuk summary sebelum disetujui (usulan P02), tanpa bypass approval', await sum('total') === 5 && /Menunggu Persetujuan/.test(await p.locator(`tr:has-text("${nr.id}")`).innerText()));
  await p.click(`tr:has-text("${nr.id}") .pk-menu summary`); await p.waitForTimeout(100);
  ok('T26/T27 Menu ⋯: Manager HRD tidak bisa setujui tahap Operational Manager (nonaktif + alasan)', (await p.locator(`tr:has-text("${nr.id}") .pk-menu-list button[disabled]:has-text("Operational Manager")`).count()) === 1 && /Bukan wewenang/.test(await p.locator(`tr:has-text("${nr.id}") .pk-menu-list`).innerText()));
  await shot('NV04-002-12-menu-aksi', false);
  await p.keyboard.press("Escape"); await p.click(`tr:has-text("REQ-HR-2611-003") .pk-menu summary`); await p.waitForTimeout(100);
  const m3 = await p.locator('tr:has-text("REQ-HR-2611-003") .pk-menu-list').innerText();
  ok('T26 Menu ⋯ (NV04-004): 5 aksi NP + Publikasikan existing, tanpa Hapus', ['Lihat Detail', 'Edit Permintaan', 'Kelola Platform Publikasi', 'Riwayat Permintaan', 'Batalkan Permintaan', 'Publikasikan lowongan'].every(x => m3.includes(x)) && !/Hapus/.test(m3));
  await p.keyboard.press('Escape');

  /* Search */
  await p.fill('#nv04-q', 'REQ-HR-2611-002'); await p.press('#nv04-q', 'Enter'); await p.waitForTimeout(300);
  ok('T15 Search ID Permintaan', await rowsN() === 1 && /REQ-HR-2611-002/.test(await p.locator('.nv04-tbl tbody').innerText()));
  await p.fill('#nv04-q', 'therapist'); await p.press('#nv04-q', 'Enter'); await p.waitForTimeout(300);
  ok('T16 Search Posisi (tanpa beda huruf besar/kecil)', await rowsN() === 1 && /Therapist/.test(await p.locator('.nv04-tbl tbody').innerText()));
  ok('T31 Summary tidak ikut Search/halaman (tetap per filter)', await sum('total') === 5);
  await p.fill('#nv04-q', 'zzz'); await p.press('#nv04-q', 'Enter'); await p.waitForTimeout(300);
  ok('T17 Search tanpa hasil → empty state', /Tidak ada data yang sesuai/.test(await p.locator('.nv04-empty').innerText()));
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(300);

  /* Filter */
  await p.selectOption('#filters [name=bu]', 'ENT-HQ'); await p.waitForTimeout(300);
  ok('T19 Filter Unit Bisnis Office/HQ → hanya Office Ubud, summary ikut filter (P06)', await rowsN() === 1 && /Office Ubud/.test(await p.locator('.nv04-tbl tbody').innerText()) && await sum('total') === 1);
  ok('T19b Outlet cascading mengikuti Unit Bisnis (P05)', JSON.stringify(await p.locator('#filters [name=outlet] option').allInnerTexts()) === '["Semua","Office Ubud"]');
  await p.selectOption('#filters [name=bu]', 'ENT-SPA'); await p.waitForTimeout(300); await p.selectOption('#filters [name=outlet]', 'OUT-UBD'); await p.waitForTimeout(300);
  ok('T20 Filter Outlet Spa Ubud', await rowsN() === 1 && await sum('total') === 3);
  await shot('NV04-002-13-search-filter');
  await p.fill('#nv04-q', 'receptionist'); await p.press('#nv04-q', 'Enter'); await p.waitForTimeout(300);
  ok('T21 Kombinasi Search + Filter (AND)', await rowsN() === 0 && /Tidak ada data yang sesuai/.test(await p.locator('#view').innerText()));
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(300);
  ok('T22 Reset → semua filter default & search kosong (P08)', (await p.inputValue('#filters [name=bu]')) === '' && (await p.inputValue('#filters [name=outlet]')) === '' && (await p.inputValue('#filters [name=period]')) === '' && (await p.inputValue('#nv04-q')) === '' && await rowsN() === 4);
  const periods = await p.locator('#filters [name=period] option').allInnerTexts();
  await p.selectOption('#filters [name=period]', '2026-11'); await p.waitForTimeout(300);
  ok('T18 Filter Periode (bulan approval pertama, usulan P04)', periods.includes('November 2026') && await rowsN() === 3, periods.join(' | '));
  await p.click('[data-action="filter-reset"]'); await p.waitForTimeout(300);

  /* Detail */
  await p.click('[data-nv04-id="REQ-HR-2611-001"]'); await p.waitForTimeout(300);
  const det = await p.locator('[data-nv044-panel="detail"]').innerText();
  ok('T23 Klik ID → panel detail (tanpa route baru): sumber, lowongan (histori approval di Riwayat, NV04-004)', /#hrd-rec-manage/.test(p.url()) && /Utility Spa Ubud/.test(det) && /VAC-2611-001/.test(det));
  await shot('NV04-002-14-detail');
  await p.click('[data-nv044-panel] a[aria-label="Tutup"]'); await p.waitForTimeout(250);

  /* Pagination */
  await p.evaluate(() => { for (let i = 0; i < 9; i++) HL.apply('hr:req-create', { position: 'POS-THR', outlet: 'OUT-TRL', count: '1', shift: 'Pagi', skills: '', source: 'Uji pagination' }); });
  await go('hrd-rec-manage?tab=req'); await p.waitForTimeout(200);
  const total = (await S()).reqs.length;
  ok('T28a Default 10 baris per halaman', await rowsN() === 10 && new RegExp(`1–10 dari ${total}`).test(await p.locator('.nv04-pager').innerText()), String(total));
  await p.click('.nv04-pages a[aria-label="Halaman berikutnya"]'); await p.waitForTimeout(300);
  ok('T29 Next ke halaman 2', await rowsN() === total - 10 && /11–/.test(await p.locator('.nv04-pager').innerText()));
  ok('T31b Summary sama di halaman 2', await sum('total') === 5);
  await shot('NV04-002-15-pagination');
  await p.click('.nv04-pages a[aria-label="Halaman sebelumnya"]'); await p.waitForTimeout(300);
  ok('T29b Previous ke halaman 1', await rowsN() === 10);
  await p.selectOption('[data-nv04-per]', '25'); await p.waitForTimeout(300);
  ok('T28 Ubah baris per halaman ke 25', await rowsN() === total);
  await go('hrd-rec-manage?tab=req&page=2'); await p.selectOption('#filters [name=bu]', 'ENT-HQ'); await p.waitForTimeout(300);
  ok('T30 Filter dari halaman 2 → kembali ke halaman valid', await rowsN() === 1 && /1–1 dari 1/.test(await p.locator('.nv04-pager').innerText()));

  /* Lowongan tab & integrasi */
  await go('hrd-rec-manage?tab=vac');
  ok('T04 Tab Lowongan Pekerjaan: tampilan NV04-003 (kolom & aksi Tutup)', JSON.stringify(await p.locator('#view th').allInnerTexts()) === JSON.stringify(['No.', 'Vacancy ID', 'Posisi', 'Outlet/Lokasi', 'Formasi', 'Platform Publikasi', 'Tautan (Profil Karier)', 'Status', 'Lamaran', 'Aksi']) && (await p.locator('[data-pk-act="hr:vac-close"]').count()) >= 1);
  await shot('NV04-002-16-tab-lowongan');
  await go('hrd-rec-manage?profile=VAC-2611-003&position=POS-CRT&outlet=LOC-HQ&count=1');
  ok('T37 Tautan Aktifkan dari Profil Karier tetap membuka form tertaut', (await p.locator('[data-pk-req-note]').count()) === 1 && (await p.locator('form[data-submit="hr:req-create"]').count()) === 1);

  /* RBAC */
  await setRole('outlet-spv'); await go('hrd-rec-manage');
  const spv = await p.locator('.nv04-tbl tbody td:nth-child(4)').allInnerTexts();
  ok('T41 Supervisor Ubud hanya melihat permintaan Spa Ubud, summary ikut cakupan', spv.length > 0 && spv.every(t => t.trim() === 'Jaens Spa Center') && await sum('total') === 3);
  await setRole('therapist'); await go('hrd-rec-manage');
  ok('T27b ESS tetap ditolak (RBAC existing)', /Akses ditolak/.test(await p.locator('#view').innerText()));
  await setRole('hg-lead'); await go('hrd-rec-manage');
  ok('T27c HG Lead: tidak ada tombol + Permintaan Tenaga (hak buat existing)', (await p.locator('[data-nv04-add]').count()) === 0);

  /* Responsive */
  await setRole('hrd');
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-rec-manage?tab=req'); await p.waitForTimeout(300);
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  ok('T34 Mobile 390 px tanpa scroll horizontal halaman', w <= 392, String(w));
  await shot('NV04-002-17-mobile');
  await p.setViewportSize({ width: 820, height: 1100 }); await go('hrd-rec-manage?tab=req');
  ok('T33 Tablet 820 px tanpa scroll horizontal halaman', await p.evaluate(() => document.documentElement.scrollWidth) <= 822);
  ok('Tanpa error JavaScript', errors.length === 0, errors.join(' | '));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv04-permintaan-results.json'), JSON.stringify(out, null, 2));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
