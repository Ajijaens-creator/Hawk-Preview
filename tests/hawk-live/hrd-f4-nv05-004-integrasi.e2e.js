/* HAWK HRD F4-NV05-004 Manajemen Kandidat – Recruitment Process Integration · uji browser (Playwright)
   BASE=file:///…/hawk-live/ node tests/hawk-live/hrd-f4-nv05-004-integrasi.e2e.js · SHOTS=dir untuk screenshot */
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
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const R = 'hrd-rec-candidates';
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(220); };
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HL.state.hr)));
  const app = async (id) => (await S()).f4.apps.find(a => a.id === id);
  const apply = (a, i) => p.evaluate(([a, i]) => HL.apply(a, i), [a, i]);
  const sums = async () => (await p.locator('[data-nv05-sum] .val').allInnerTexts()).join('/');
  const rowsN = () => p.locator('.nv05-tbl tbody tr').count();
  const row = (id) => p.locator(`.nv05-tbl tr:has([data-nv05-id="${id}"])`);
  const menu = async (id) => { await go(R); await row(id).locator('details.pk-menu').evaluate(d => { d.open = true; }); await p.waitForTimeout(80); return row(id).locator('.pk-menu-list').innerText(); };
  const acts = async (id) => { await menu(id); return row(id).locator('a[data-nv05-act]').evaluateAll(es => es.map(e => e.dataset.nv05Act)); };
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  await setRole('hrd'); await go(R); await shot('NV05-004-01-manajemen-kandidat', true);

  /* T01–T06 */
  ok('T01 Submenu Manajemen Kandidat tetap (tidak di-rename/hide)', (await p.locator('nav a[href="#hrd-rec-candidates"]').count()) > 0 && /Manajemen Kandidat/.test(await p.locator('h1').innerText()));
  ok('T02 5 summary card tetap', (await p.locator('[data-nv05-sum]').count()) === 5);
  ok('T03/T04 2 tombol tetap', (await p.locator('[data-nv05-open]').count()) === 2);
  const heads = await p.locator('.nv05-tbl thead th').allInnerTexts();
  ok('T06 Kolom tabel sesuai NP (Platform)', heads.join('|') === 'No.|Application ID|Nama Kandidat|Lowongan|Outlet/Lokasi|Platform|Status Kandidat|Tanggal Interview|Aksi', heads.join('|'));
  ok('T06 Tanggal Interview format WITA', /16 Nov 2026, 10\.00 WITA/.test(await row('APP-2611-0003').innerText()), await row('APP-2611-0003').locator('[data-nv054-slot]').innerText());
  const filt = await p.locator('#filters label').allInnerTexts();
  ok('T05 Filter Periode, Lowongan, Outlet, Platform, Status', ['Periode', 'Lowongan', 'Outlet', 'Platform', 'Status Kandidat'].every((x, i) => filt[i] && filt[i].startsWith(x)), filt.map(x => x.split('\n')[0]).join(','));
  ok('T07 Filter Platform berisi 7 pilihan', (await p.locator('#filters [name=plat] option').allInnerTexts()).slice(1).join('|') === 'Website Karier|Instagram|Facebook|JobStreet|Indeed|Glints|Lainnya');
  const s0 = await sums();
  await go(`${R}?plat=JS`);
  ok('T05 Filter Platform JobStreet', (await rowsN()) === 1 && /APP-2611-0007/.test(await p.locator('.nv05-tbl').innerText()));
  ok('P07 Summary tidak mengikuti filter Platform', (await sums()) === s0, `${await sums()} vs ${s0}`);
  await go(`${R}?plat=OTH&status=belum`);
  ok('P08 Kode lama QR/WhatsApp tampil & difilter sebagai Lainnya', (await rowsN()) === 2 && /Lainnya · QR di outlet/.test(await p.locator('.nv05-tbl').innerText()) && /Lainnya · WhatsApp/.test(await p.locator('.nv05-tbl').innerText()));
  await shot('NV05-004-02-filter-platform-lainnya');

  /* T04 Tambah Kandidat: Platform + Lainnya, date/time picker */
  await go(`${R}?panel=cand`);
  const c = p.locator('[data-nv05-drawer="cand"] form');
  ok('T04 Label Platform (bukan Sumber Lamaran), tanpa Website Karier', /Platform/.test(await c.innerText()) && !/Sumber Lamaran/.test(await c.innerText()) && !(await c.locator('[name=ch] option').allInnerTexts()).some(x => /Website/.test(x)));
  ok('T09 Tambah Kandidat memakai date & time picker', (await c.locator('input[type=date][name=date]').count()) === 1 && (await c.locator('input[type=time][name=time]').count()) === 1);
  ok('T07 Field nama platform tersembunyi sebelum memilih Lainnya', await c.locator('[data-nv054-other]').isHidden());
  await c.locator('[name=name]').fill('Komang Sari Dewi'); await c.locator('[name=email]').fill('komang.sd@example.invalid'); await c.locator('[name=vac]').selectOption('VAC-2611-002');
  await c.locator('[name=ch]').selectOption('OTH');
  ok('T07 Pilih Lainnya → field nama platform muncul & wajib', await c.locator('[data-nv054-other]').isVisible() && await c.locator('[name=platformOther]').evaluate(e => e.required));
  await c.locator('[name=platformOther]').fill('Komunitas Spa Bali'); await c.locator('[name=date]').fill('2026-11-24'); await c.locator('[name=time]').fill('09:30');
  await shot('NV05-004-03-tambah-kandidat-lainnya');
  await c.locator('button.btn:has-text("Simpan Kandidat")').click(); await p.waitForTimeout(300);
  const man = (await S()).f4.apps.find(a => a.manual && a.cand !== 'CAN-0007' && a.platformOther);
  ok('T07 Kandidat baru: Lainnya · Komunitas Spa Bali, 24 Nov 2026 09.30 WITA, Diundang', man && /Lainnya · Komunitas Spa Bali[\s\S]*Diundang[\s\S]*24 Nov 2026, 09\.30 WITA/.test(await row(man.id).innerText()));

  /* T08.1 Diundang menu + T09 Reschedule */
  const X = 'APP-2611-0003';
  const a1 = (await acts(X)).join(); ok('T08.1 Menu Diundang (NV05-005 6 pilihan)', a1 === 'detail,cv,edit,resched,status,hist', a1);
  await shot('NV05-004-04-menu-diundang');
  await row(X).locator('[data-nv05-act="status"]').click(); await p.waitForTimeout(200); await p.check('[data-nv055-opt="Tidak Hadir"] input'); await p.click('[data-nv055-status] button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('T08.2 Tidak Hadir lewat Update Status Kandidat', /Tidak Hadir/.test(await row(X).innerText()));
  const a2 = (await acts(X)).join(); ok('T08.2 Menu Tidak Hadir', a2 === 'detail,cv,edit,resched,status,hist', a2);
  const before = await app(X), inv0 = await p.locator('[data-nv05-sum="diundang"] .val').innerText();
  await row(X).locator('[data-nv05-act="resched"]').click(); await p.waitForTimeout(200);
  const dlg = p.locator('[data-nv054-resched]');
  ok('T09 Pop-up Reschedule: nama, Application ID, posisi, jadwal sebelumnya read-only', (await dlg.count()) === 1 && (await dlg.locator('input[readonly]').count()) === 4 && /16 Nov 2026, 10\.00 WITA/.test(await dlg.locator('[data-nv054-prev]').inputValue()) && (await dlg.locator('input[readonly]').nth(1).inputValue()) === X);
  ok('T09 Date picker & time picker, minimal besok', (await dlg.locator('input[type=date]').getAttribute('min')) === '2026-11-14' && (await dlg.locator('input[type=time]').count()) === 1);
  await shot('NV05-004-05-reschedule-popup');
  await dlg.locator('[name=date]').fill('2026-11-16'); await dlg.locator('[name=time]').fill('10:00'); await dlg.locator('button.btn:has-text("Simpan Jadwal Baru")').click(); await p.waitForTimeout(250);
  const same = await app(X); ok('T09 Jadwal sama dengan sebelumnya ditolak (tidak ada perubahan)', same.interview.slot === '2026-11-16 10:00' && same.interview.history.length === before.interview.history.length && !!same.interview.noShow);
  await go(`${R}?app=${X}&view=resched`);
  await p.locator('[data-nv054-resched] [name=date]').fill('2026-11-19'); await p.locator('[data-nv054-resched] [name=time]').fill('13:30'); await p.locator('[data-nv054-resched] button.btn:has-text("Simpan Jadwal Baru")').click(); await p.waitForTimeout(300);
  const after = await app(X);
  ok('T09 Status kembali Diundang & tanggal baru tampil', /Diundang[\s\S]*19 Nov 2026, 13\.30 WITA/.test(await row(X).innerText()));
  ok('T09 Event ID & Interview ID sama (tanpa event ganda)', after.interview.eventId === before.interview.eventId && after.interview.id === before.interview.id);
  ok('T09 Jumlah Diundang tidak bertambah', (await p.locator('[data-nv05-sum="diundang"] .val').innerText()) === inv0);
  await go(`hrd-rec-interview`);
  ok('T13 Manajemen Interview ikut berubah (19 Nov 13.30, Menunggu Interview)', /19 Nov 2026, 13\.30[\s\S]*Menunggu Interview/.test(await p.locator(`tr:has-text("${X}")`).innerText()));
  await go(`${R}?app=${X}&view=hist`);
  const hh = await p.locator('[data-nv05-panel="hist"]').innerText();
  ok('T12 Riwayat Kandidat: kolom Jadwal Sebelumnya & Jadwal Baru', /Jadwal Sebelumnya/.test(hh) && /Jadwal Baru/.test(hh) && /Reschedule Interview[\s\S]*16 Nov 2026, 10\.00 WITA[\s\S]*19 Nov 2026, 13\.30 WITA/.test(hh));
  ok('T12 Riwayat lama tetap ada (undangan & tidak hadir)', /Undangan Interview/.test(hh) && /hadir/i.test(hh));
  await shot('NV05-004-06-riwayat-kandidat');

  /* T10 Diinterview & Penilaian */
  await go(`${R}?app=${X}&view=status`); await p.check('[data-nv055-opt="Diinterview"] input'); await p.click('[data-nv055-status] button.btn:has-text("Simpan")'); await p.waitForTimeout(250);
  ok('T10 Tandai Diinterview', /Diinterview/.test(await row(X).innerText()));
  const dis = async (s) => p.locator(`[data-nv055-opt="${s}"] input`).isDisabled();
  ok('T08.3 Menu Diinterview (6 pilihan tetap)', (await acts(X)).join() === 'detail,cv,edit,status,hist');
  await go(`${R}?app=${X}&view=status`);
  ok('T08.3 Keputusan nonaktif sebelum rubric, alasan + tautan form rubric existing', (await dis('Diterima')) && /Isi Penilaian Interview/.test(await p.locator('[data-nv055-opt="Diterima"]').innerText()) && (await p.locator(`[data-nv055-opt="Diterima"] a[href="#hrd-rec-interview?id=${X}"]`).count()) === 1);
  await apply('hr:iv-score', { id: X, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' });
  await go(`${R}?app=${X}&view=status`);
  ok('T10 Setelah rubric: Keputusan aktif (Manager HRD)', !(await dis('Diterima')) && !(await dis('Ditolak')));
  await setRole('hrd-ops'); await go(`${R}?app=${X}&view=status`);
  ok('RBAC Staf HRD: Keputusan nonaktif', (await dis('Diterima')) && /Keputusan oleh Manager HRD/.test(await p.locator('[data-nv055-opt="Diterima"]').innerText()));
  await setRole('hrd');
  await apply('hr:rec-decide', { id: X, value: 'Diterima', reason: 'Lolos semua kompetensi' });
  ok('T08.4 Diterima (menu 6 pilihan)', /Diterima/.test(await row(X).innerText()) && (await acts(X)).join() === 'detail,cv,edit,status,hist');
  await go(`${R}?app=${X}&view=status`);
  ok('T08.4 Menunggu Bergabung nonaktif sebelum Penawaran Kerja (tautan ke Penawaran)', (await dis('Menunggu Bergabung')) && (await p.locator(`[data-nv055-opt="Menunggu Bergabung"] a[href="#hrd-rec-offer?id=${X}"]`).count()) === 1);
  await apply('hr:offer-send', { id: X, start: '2026-11-13' }); await apply('hr:offer-respond', { id: X, answer: 'accept' });
  ok('T11 Menunggu Bergabung: menu tanpa Kontrak/Onboarding', (await acts(X)).join() === 'detail,cv,edit,status,hist');
  await go(`${R}?app=${X}&view=status`);
  ok('T11 Bergabung nonaktif sebelum kontrak (tautan Kontrak & Dokumen)', (await dis('Bergabung')) && /Kontrak belum ditandatangani/.test(await p.locator('[data-nv055-opt="Bergabung"]').innerText()) && (await p.locator(`[data-nv055-opt="Bergabung"] a[href="#hrd-rec-contract?id=${X}"]`).count()) === 1);
  await apply('hr:doc-verify', { id: X, kind: 'KTP' }); await apply('hr:doc-verify', { id: X, kind: 'Foto' }); await apply('hr:contract-sign', { id: X }); await apply('hr:onboard-create', { id: X });
  await go(`${R}?app=${X}&view=status`);
  ok('T11 Setelah kontrak & onboarding: Bergabung aktif', !(await dis('Bergabung')));
  await shot('NV05-004-07-menu-menunggu-bergabung');
  await go(`hrd-rec-place?id=${X}`); /* jalur Penempatan & Akun (sidebar) tetap */
  ok('T11 Konfirmasi Bergabung membuka Penempatan dengan tanggal bergabung aktual', /hrd-rec-place/.test(p.url()) && (await p.locator('form[data-submit="hr:place-approve"] input[type=date][name=joined]').count()) === 1);
  await shot('NV05-004-08-konfirmasi-bergabung');
  await p.locator('form[data-submit="hr:place-approve"] button.btn').click(); await p.waitForTimeout(300);
  const fin = await app(X);
  ok('T11 Bergabung + tanggal bergabung aktual tercatat', fin.placement?.joinedAt === '2026-11-13' && /Tanggal bergabung aktual[\s\S]*2026-11-13/.test(await p.locator('#view').innerText()));
  await go(R);
  ok('T08.6 Bergabung: menu read-only', /Bergabung/.test(await row(X).innerText()) && (await acts(X)).join() === 'detail,cv,hist' && (await row(X).locator('.pk-menu-list button[disabled]').count()) === 3);
  ok('T02 Summary Bergabung bertambah', (await p.locator('[data-nv05-sum="bergabung"] .val').innerText()) === '1');
  await go('hrd-rec-manage');
  ok('T14 Fulfilment Manajemen Rekrutmen ikut bertambah', /1\s*\/\s*\d|Terpenuhi/.test(await p.locator('#view').innerText()));
  await go(R); await shot('NV05-004-09-setelah-bergabung', true);

  /* mobile */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const rr of [R, `${R}?app=${man.id}&view=resched`, `${R}?app=${X}&view=hist`]) { await go(rr); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(`Mobile 390 px: ${rr}`, w <= 392, String(w)); }
  await go(`${R}?app=${man.id}&view=resched`); await shot('NV05-004-10-mobile-reschedule');
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv05-004-integrasi-results.json'), JSON.stringify(out, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
