/* NP-HAWK-HRD-F4-NV08-001 · Manajemen Interview Enhancement (Demo Mode, usulan C01–C08).
   BASE=file:///.../hawk-live/ node tests/hawk-live/hrd-f4-nv08-manajemen-interview.e2e.js  (opsional SHOTS=dir untuk screenshot) */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const R = 'hrd-rec-interview';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(250); };
  const text = () => p.locator('#view').innerText();
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HL.state.hr)));
  const app = async (id) => (await S()).f4.apps.find(a => a.id === id);
  const sum = async (k) => Number((await p.locator(`[data-nv08-sum="${k}"] .val`).innerText()).replace(/\./g, ''));
  const sums = async () => [await sum('menunggu'), await sum('diinterview'), await sum('tidakHadir')].join('/');
  const rowsN = () => p.locator('.nv08-tbl tbody tr').count();
  const row = (id) => p.locator(`.nv08-tbl tr:has([data-nv08-id="${id}"])`);
  const menuOf = async (id) => { await row(id).locator('.pk-menu summary').click(); await p.waitForTimeout(80); return row(id).locator('.pk-menu-list [role=menuitem]').evaluateAll(es => es.map(e => e.innerText.trim())); };
  const candStatus = async (id) => { await go('hrd-rec-candidates'); return p.locator(`.nv05-tbl tr:has([data-nv05-id="${id}"])`).innerText(); };

  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  await setRole('hrd');
  await go('hrd-candidates'); await go('hrd-rec-candidates'); const candBefore = await p.locator('.nv05-summary').innerText(); const candHead = await p.locator('.nv05-tbl thead').innerText();
  await go(R); await shot('01-manajemen-interview');
  const t0 = await text();
  /* T01 */
  ok('AC01 Judul Manajemen Interview + deskripsi baru', /Manajemen Interview/.test(await p.locator('#view h1').innerText()) && /Kelola jadwal dan kehadiran interview kandidat\./.test(await p.locator('#view').innerText() + await p.locator('body').innerText()));
  ok('AC01 Route & kode F4-NV08 tetap (submenu hidden sejak Navigation-001)', (await p.locator('#nav a[href="#hrd-rec-interview"]').count()) === 0 && /F4-NV08/.test(await p.locator('body').innerText()));
  /* T02 */
  const keys = await p.locator('[data-nv08-sum]').evaluateAll(es => es.map(e => e.dataset.nv08Sum));
  ok('AC02 Tiga summary: Menunggu Interview, Diinterview, Tidak Hadir', keys.join() === 'menunggu,diinterview,tidakHadir' && !/Diterima|Ditolak|Bergabung/.test(await p.locator('.nv08-summary').innerText()), keys.join());
  ok('AC03 Summary dari data Demo Mode (APP-0003 & APP-0007 menunggu)', (await sums()) === '2/0/0', await sums());
  /* T05 */
  const head = await p.locator('.nv08-tbl thead th').evaluateAll(es => es.map(e => e.innerText.trim()));
  ok('AC06 Judul tabel Daftar Interview + 7 kolom NV v1.1', /Daftar Interview/.test(t0) && head.join('|') === 'Application ID|Nama Kandidat|Lowongan|Outlet/Lokasi|Jadwal Interview (WITA)|Status Interview|Aksi', head.join('|'));
  ok('AC07 Kolom Rubric & Tahap tidak tampil di tabel utama', !head.includes('Rubric') && !head.includes('Tahap'));
  ok('T05 Lowongan dan Outlet dipisah, format WITA', /APP-2611-0003[\s\S]*Ni Putu Ayu Kirana[\s\S]*Therapist[\s\S]*Jaens Spa Center[\s\S]*16 Nov 2026, 10\.00[\s\S]*Menunggu Interview/.test(await row('APP-2611-0003').innerText()) && /Ni Nyoman Aprilioni[\s\S]*Receptionist[\s\S]*Jaens Spa Bisma[\s\S]*20 Nov 2026, 10\.00/.test(await row('APP-2611-0007').innerText()));
  ok('T05 Tidak ada tombol Tambah Kandidat / info teknis kalender di tabel', !/Tambah Kandidat|GCAL-EVT|Event ID/.test(await p.locator('.nv08-list').innerText()));
  const hdrBg = await p.locator('.nv08-tbl thead th').first().evaluate(e => getComputedStyle(e).backgroundColor);
  ok('T10 Header tabel hitam, chip Menunggu gold', /rgb\((2[0-9]|1[0-9]|[0-9]), /.test(hdrBg) && (await row('APP-2611-0003').locator('.status-chip.nv08-wait').count()) === 1, hdrBg);
  ok('AC17 Jadwal Interview tetap hidden di sidebar', (await p.locator('#nav a[href="#hrd-rec-schedule"]').count()) === 0);

  /* T06 menu */
  const m1 = await menuOf('APP-2611-0003'); await shot('02-menu-aksi-menunggu', false);
  ok('AC08 Menu Menunggu Interview: 5 aksi berurutan', m1.join('|') === 'Lihat Detail Kandidat|Ubah Jadwal Interview|Diinterview|Tidak Hadir|Riwayat Interview', m1.join('|'));
  ok('AC09 Tanpa kata Tandai, tanpa Diterima/Ditolak/Bergabung', !m1.some(x => /Tandai|Diterima|Ditolak|Bergabung/.test(x)));

  /* T07 Tidak Hadir + TS06 batal */
  await row('APP-2611-0003').locator('[data-nv08-act="noshow"]').click(); await p.waitForTimeout(150);
  ok('AC10 Pop-up konfirmasi Tidak Hadir', await p.locator('[data-pk-dialog]').evaluate(d => d.open) && /Tidak Hadir\?/.test(await p.locator('[data-pk-dialog] h2').innerText()));
  await shot('03-popup-tidak-hadir', false);
  await p.click('[data-pk-dlg-cancel]'); await p.waitForTimeout(150);
  ok('TS06 Batal pop-up: status tidak berubah', !(await app('APP-2611-0003')).interview.noShow && (await sums()) === '2/0/0');
  await menuOf('APP-2611-0003'); await row('APP-2611-0003').locator('[data-nv08-act="noshow"]').click(); await p.waitForTimeout(150);
  await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(300);
  ok('TS03/AC11 Tidak Hadir tersimpan, Summary diperbarui', /Tidak Hadir/.test(await row('APP-2611-0003').innerText()) && (await sums()) === '1/0/1', await sums());
  const m2 = await menuOf('APP-2611-0003');
  ok('AC08 Menu Tidak Hadir: Detail, Ubah Jadwal, Riwayat', m2.join('|') === 'Lihat Detail Kandidat|Ubah Jadwal Interview|Riwayat Interview', m2.join('|'));
  ok('AC12 Kandidat tersinkron: Tidak Hadir', /Tidak Hadir/.test(await candStatus('APP-2611-0003')));

  /* T07 Ubah Jadwal (TS04/TS05) */
  const before = await app('APP-2611-0003'), nIv = (await S()).f4.apps.filter(a => a.interview).length;
  await go(R); await menuOf('APP-2611-0003'); await row('APP-2611-0003').locator('[data-nv08-act="jadwal"]').click(); await p.waitForTimeout(200);
  ok('AC05 Panel Ubah Jadwal memakai form penjadwalan existing', (await p.locator('[data-nv08-panel="jadwal"] form[data-submit="hr:iv-schedule"]').count()) === 1 && (await p.locator('[data-nv08-noshow-note]').count()) === 1);
  await p.fill('[data-nv08-panel="jadwal"] [name=date]', '2026-11-18'); await p.fill('[data-nv08-panel="jadwal"] [name=time]', '14:00'); await shot('04-ubah-jadwal', false);
  await p.click('[data-nv08-panel="jadwal"] button.btn:has-text("Simpan Jadwal")'); await p.waitForTimeout(300);
  const after = await app('APP-2611-0003'), nIv2 = (await S()).f4.apps.filter(a => a.interview).length;
  ok('TS04/AC13 Jadwal ulang Tidak Hadir → Menunggu Interview', /18 Nov 2026, 14\.00[\s\S]*Menunggu Interview/.test(await row('APP-2611-0003').innerText()) && (await sums()) === '2/0/0', await sums());
  ok('TS05/AC16 Tanpa duplikasi, Interview ID & Event ID tetap', nIv2 === nIv && after.interview.id === before.interview.id && after.interview.eventId === before.interview.eventId && after.interview.slot === '2026-11-18 14:00');
  ok('AC12 Kandidat kembali Diundang setelah dijadwalkan ulang', /Diundang/.test(await candStatus('APP-2611-0003')));
  await go(`${R}?app=APP-2611-0003&view=hist`); await shot('05-riwayat-interview', false);
  const h = await p.locator('[data-nv08-panel="hist"]').innerText();
  ok('TS10/AC14 Riwayat: jadwal awal, tidak hadir, jadwal ulang, catatan ketidakhadiran', /Dijadwalkan\b/.test(h) && /Kandidat tidak hadir/.test(h) && /Dijadwalkan ulang dari 2026-11-16 10:00/.test(h) && /Catatan ketidakhadiran[\s\S]*Dijadwalkan ulang/.test(h));
  ok('TS13 Info kalender (Event ID, sinkron) tetap ada di Riwayat', /GCAL-EVT-0001/.test(h) && /Tersinkron/.test(h));

  /* T07 Diinterview (TS02) + Rubric dependency (C01) */
  await go(R); await menuOf('APP-2611-0007'); await row('APP-2611-0007').locator('[data-nv08-act="attend"]').click(); await p.waitForTimeout(150);
  await shot('06-popup-diinterview', false);
  ok('AC10 Pop-up konfirmasi Diinterview', /Diinterview\?/.test(await p.locator('[data-pk-dialog] h2').innerText()) && /rubric/.test(await p.locator('[data-pk-dlg-body]').innerText()));
  await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(300);
  ok('TS02/AC11 Diinterview tersimpan, Summary diperbarui', /Diinterview/.test(await row('APP-2611-0007').innerText()) && (await sums()) === '1/1/0', await sums());
  await shot('07-setelah-status', true);
  const m3 = await menuOf('APP-2611-0007');
  ok('AC08 Menu Diinterview: Detail & Riwayat saja', m3.join('|') === 'Lihat Detail Kandidat|Riwayat Interview', m3.join('|'));
  ok('AC12 Kandidat tersinkron: Diinterview', /Diinterview/.test(await candStatus('APP-2611-0007'))); await shot('08-sinkron-kandidat', true);
  await go('hrd-rec-offer');
  ok('AC21 C01: tanpa rubric belum masuk Keputusan (tanpa bypass)', !/APP-2611-0007/.test(await text()));
  await go('hrd-rec-interview?id=APP-2611-0007');
  ok('AC20/TS15 Form rubric existing tetap tersedia', (await p.locator('form[data-submit="hr:iv-score"]').count()) === 1);
  for (let i = 0; i < 4; i++) await p.selectOption(`form[data-submit="hr:iv-score"] [name=s${i}]`, '4');
  await p.fill('form[data-submit="hr:iv-score"] [name=note]', 'Simulasi reservasi rapi'); await p.click('form[data-submit="hr:iv-score"] button.btn'); await p.waitForTimeout(300);
  await go('hrd-rec-offer');
  ok('TS11/AC21 Setelah rubric, kandidat masuk Keputusan (persyaratan existing)', /APP-2611-0007/.test(await text()) && (await app('APP-2611-0007')).stage === 'Keputusan');
  await go('hrd-rec-offer?id=APP-2611-0007');
  await p.selectOption('form[data-submit="hr:rec-decide"] [name=value]', 'Diterima'); await p.fill('form[data-submit="hr:rec-decide"] [name=reason]', 'Rubric 4, siap shift sore'); await p.click('form[data-submit="hr:rec-decide"] button.btn'); await p.waitForTimeout(300);
  ok('TS14 Status Diterima tidak regresi karena sinkron interview', /Diterima/.test(await candStatus('APP-2611-0007')));
  await go(R);
  ok('T02 Kandidat yang lanjut ke Keputusan tetap tercatat Diinterview', /Diinterview/.test(await row('APP-2611-0007').innerText()) && (await sums()) === '1/1/0');

  /* T03 search & filter (TS07/TS08) */
  await p.fill('#nv08-q', 'aprilioni'); await p.click('.nv04-search button'); await p.waitForTimeout(250);
  ok('AC04 Search nama', (await rowsN()) === 1 && (await sums()) === '1/1/0');
  await go(`${R}?q=therapist`); ok('AC04 Search posisi', (await rowsN()) === 1);
  await go(`${R}?q=APP-2611-0007`); ok('AC04 Search Application ID', (await rowsN()) === 1);
  await go(R); await p.selectOption('#filters [name=outlet]', 'OUT-UBD'); await p.waitForTimeout(250);
  ok('AC04 Filter Outlet + summary ikut filter', (await rowsN()) === 1 && (await sums()) === '1/0/0', await sums());
  await p.click('#filters [data-action="filter-reset"]'); await p.waitForTimeout(250);
  await p.selectOption('#filters [name=status]', 'Diinterview'); await p.waitForTimeout(250);
  ok('AC04 Filter Status Interview (summary tidak ikut)', (await rowsN()) === 1 && (await sums()) === '1/1/0');
  await p.selectOption('#filters [name=vac]', 'VAC-2611-001'); await p.waitForTimeout(250);
  ok('AC04 Filter Lowongan + summary ikut filter', (await rowsN()) === 0 && (await sums()) === '1/0/0' && (await p.locator('.nv04-empty').count()) === 1);
  await p.click('#filters [data-action="filter-reset"]'); await p.waitForTimeout(250);
  ok('TS08 Reset ke default', (await rowsN()) === 2 && !/status|vac|outlet/.test(await p.evaluate(() => location.hash)));
  await p.selectOption('#filters [name=period]', '2026-11'); await p.waitForTimeout(250);
  ok('C03 Filter Periode = bulan jadwal interview', (await rowsN()) === 2 && (await p.locator('#filters [name=period] option').allInnerTexts()).includes('November 2026'));

  /* T09 pagination */
  await p.evaluate(() => { const f4 = HL.state.hr.f4, base = f4.apps.find(a => a.id === 'APP-2611-0003'); for (let i = 0; i < 11; i++) { const c = JSON.parse(JSON.stringify(base)); c.id = `APP-2611-09${String(i).padStart(2, '0')}`; c.interview.id = `IV-PG-${i}`; c.interview.slot = `2026-11-2${i % 9 + 1} 09:00`; f4.apps.push(c); } localStorage.setItem('hawk-integrated-demo-v1', JSON.stringify(HL.state)); });
  await go(R); await p.reload(); await p.waitForTimeout(300);
  ok('AC15 Pagination default 10 baris', (await rowsN()) === 10 && /Menampilkan 1–10 dari 13 data/.test(await p.locator('.nv04-pager').innerText()));
  await p.click('.nv04-pager a[aria-label="Halaman berikutnya"]'); await p.waitForTimeout(250);
  ok('TS09 Halaman 2', (await rowsN()) === 3 && /11–13 dari 13/.test(await p.locator('.nv04-pager').innerText()));
  await p.selectOption('[data-nv08-per]', '25'); await p.waitForTimeout(250);
  ok('TS09 Baris per halaman 25', (await rowsN()) === 13);
  ok('T02 Summary tidak ikut pagination, dihitung per Application ID', (await sums()) === '12/1/0', await sums());
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200); await setRole('hrd');

  /* regresi & out of scope */
  await go('hrd-rec-candidates');
  ok('AC18/TS12 Kandidat: summary & kolom tidak berubah (5 summary, kolom sama)', (await p.locator('[data-nv05-sum]').count()) === 5 && (await p.locator('.nv05-tbl thead').innerText()) === candHead && candBefore.length > 0);
  await go('hrd-rec-schedule');
  ok('AC16/TS13 Route Jadwal Interview tetap aktif', /Jadwal Interview/.test(await p.locator('#view h1').innerText()));
  await go('hrd-rec-offer');
  ok('AC19 Halaman Keputusan & Penawaran tetap', /Keputusan & Penawaran/.test(await p.locator('#view h1').innerText()));
  /* role */
  await setRole('outlet-spv'); await go(R);
  const spvMenu = (await rowsN()) ? await menuOf((await p.locator('[data-nv08-id]').first().getAttribute('data-nv08-id'))) : [];
  ok('Role Supervisor Outlet: hanya Lihat Detail & Riwayat', spvMenu.every(x => /Lihat Detail|Riwayat/.test(x)), spvMenu.join('|'));
  await setRole('finance-manager'); await go(R);
  ok('Role di luar Rekrutmen tetap ditolak', /tidak punya akses Rekrutmen/.test(await text()));
  await p.evaluate(() => localStorage.clear()); await p.reload(); await setRole('hrd');
  await p.setViewportSize({ width: 390, height: 844 }); await go(R); await shot('09-mobile', true);
  ok('Mobile: summary & tabel tampil', (await p.locator('[data-nv08-sum]').count()) === 3 && (await rowsN()) === 2);
  ok('AC22 Tidak ada error JavaScript', !errors.length, errors.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv08-manajemen-interview-results.json'), JSON.stringify({ at: new Date().toISOString(), fail, out }, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
