/* HAWK HRD F4-NV05-005 Manajemen Kandidat · Action Menu Simplification · uji browser (Playwright)
   BASE=file:///…/hawk-live/ node tests/hawk-live/hrd-f4-nv05-005-action-menu.e2e.js · SHOTS=dir untuk screenshot */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
let fail = 0, pass = 0;
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const R = 'hrd-rec-candidates', X = 'APP-2611-0003';
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(220); };
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const app = (id) => p.evaluate((id) => JSON.parse(JSON.stringify(HR4.appOf(HL.state.hr, id))), id);
  const apply = (a, i) => p.evaluate(([a, i]) => HL.apply(a, i), [a, i]);
  const row = (id) => p.locator(`.nv05-tbl tr:has([data-nv05-id="${id}"])`);
  const open = async (id, q = '') => { await go(R + q); await row(id).locator('details.pk-menu').evaluate(d => { d.open = true; }); await p.waitForTimeout(80); };
  const items = async (id, q = '') => { await open(id, q); return row(id).locator('[data-nv05-act]').evaluateAll(es => es.map(e => [e.dataset.nv05Act, e.tagName === 'A', e.textContent.trim(), e.nextElementSibling?.classList.contains('pk-why') ? e.nextElementSibling.textContent : ''])); };
  const dlg = () => p.locator('[data-nv055-status]');
  const opt = (s) => p.locator(`[data-nv055-opt="${s}"]`);
  const on = async () => p.locator('[data-nv055-opt] input:not([disabled])').evaluateAll(es => es.map(e => e.value));
  const pick = async (s, note = '', joined = '') => { await opt(s).locator('input').check(); if (note) await dlg().locator('[name=note]').fill(note); if (joined) await dlg().locator('[name=joined]').fill(joined); await dlg().locator('button.btn:has-text("Simpan")').click(); await p.waitForTimeout(300); };
  const status = async (id) => { await go(`${R}?app=${id}&view=status`); };
  const sum = async (k) => p.locator(`[data-nv05-sum="${k}"] .val`).innerText();
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  await setRole('hrd'); await go(R);

  /* T01 Menu Aksi 6 pilihan */
  let it = await items(X);
  ok('T01 Menu ⋯ tepat 6 pilihan sesuai urutan NP', it.map(x => x[2]).join('|') === '👁 Lihat Detail Kandidat|📄 Lihat CV|✏️ Edit Kandidat|🗓 Reschedule Interview|🔄 Update Status Kandidat|🕘 Lihat Riwayat Kandidat', it.map(x => x[2]).join('|'));
  ok('T01 Diundang: semua 6 aktif', it.every(x => x[1]));
  const txt = await row(X).locator('.pk-menu-list').innerText();
  ok('T05 Kontrak & Dokumen dan Onboarding tidak tampil di menu', !/Kontrak|Onboarding|Penawaran|Penilaian|Tandai/.test(txt));
  await shot('NV05-005-01-menu-aksi-6-pilihan');
  it = await items('APP-2611-0002', '?status=belum');
  ok('T01 Belum Diundang: Reschedule & Update Status nonaktif dengan alasan', it.length === 6 && !it[3][1] && !it[4][1] && /Belum diundang|Detail Kandidat/.test(it[3][3]) && /Belum diundang/i.test(it[4][3]), it.map(x => x[0] + ':' + x[1]).join());

  /* T02/T03 Pop-up */
  await open(X); await row(X).locator('[data-nv05-act="status"]').click(); await p.waitForTimeout(220);
  ok('T02 Pop-up Update Status Kandidat terbuka', (await dlg().count()) === 1 && /Update Status Kandidat/.test(await dlg().locator('h2').innerText()));
  const ro = await dlg().locator('input[readonly]').evaluateAll(es => es.map(e => e.value));
  ok('T02 Nama, Application ID, Status Saat Ini read-only', ro.length === 3 && ro[1] === X && /^Diundang/.test(ro[2]), ro.join(' | '));
  ok('T02 7 pilihan status, single selection (radio)', (await dlg().locator('input[type=radio][name=status]').count()) === 7 && (await dlg().locator('[data-nv055-opt]').allInnerTexts()).map(t => t.split('\n')[0]).join('|') === 'Diundang|Diinterview|Tidak Hadir|Diterima|Ditolak|Menunggu Bergabung|Bergabung');
  ok('T03 Diundang: hanya Diinterview & Tidak Hadir aktif', (await on()).join() === 'Diinterview,Tidak Hadir', (await on()).join());
  ok('T03 Pilihan nonaktif menampilkan alasan', /Status saat ini/.test(await opt('Diundang').innerText()) && /belum diinterview/i.test(await opt('Diterima').innerText()));
  ok('T02 Catatan + tombol Batal & Simpan (gold)', (await dlg().locator('textarea[name=note]').count()) === 1 && (await dlg().locator('[data-nv055-cancel]').innerText()) === 'Batal' && (await dlg().locator('button.btn').innerText()) === 'Simpan');
  ok('T07 Tanggal Aktual Bergabung tersembunyi kecuali Bergabung', await dlg().locator('[data-nv055-join]').isHidden());
  await opt('Diinterview').locator('input').check();
  await shot('NV05-005-02-update-status-diundang');
  await dlg().locator('[data-nv055-cancel]').click(); await p.waitForTimeout(200);
  ok('T02 Batal menutup tanpa perubahan', (await dlg().count()) === 0 && /Diundang/.test(await row(X).innerText()));

  /* Tidak Hadir → Reschedule */
  const inv0 = await sum('diundang');
  await status(X); await pick('Tidak Hadir', 'Tidak datang tanpa kabar');
  ok('T02 Simpan Tidak Hadir → status & tabel diperbarui', /Tidak Hadir/.test(await row(X).innerText()) && (await app(X)).interview.noShow);
  ok('T08 Summary Diundang tidak berubah (kumulatif)', (await sum('diundang')) === inv0);
  await status(X);
  ok('T04 Tidak Hadir: Diinterview nonaktif, tautan Reschedule Interview', !(await on()).includes('Diinterview') && (await opt('Diundang').locator(`a[href*="view=resched"]`).count()) === 1);
  await go(`${R}?app=${X}&view=resched`);
  await p.locator('[data-nv054-resched] [name=date]').fill('2026-11-19'); await p.locator('[data-nv054-resched] [name=time]').fill('13:30'); await p.locator('[data-nv054-resched] button.btn:has-text("Simpan Jadwal Baru")').click(); await p.waitForTimeout(300);
  ok('T04 Reschedule Interview tetap berfungsi → Diundang', /Diundang[\s\S]*19 Nov 2026, 13\.30 WITA/.test(await row(X).innerText()));

  /* Diinterview → keputusan */
  await status(X); await pick('Diinterview');
  ok('T02 Diinterview tersimpan (data Manajemen Interview sama)', /Diinterview/.test(await row(X).innerText()) && (await app(X)).interview.attended);
  await go('hrd-rec-interview');
  ok('T06 Manajemen Interview ikut berubah', /Selesai|Diinterview/.test(await p.locator(`tr:has-text("${X}")`).innerText()));
  await status(X);
  ok('T03 Tanpa rubric: Diterima/Ditolak nonaktif + tautan Penilaian', (await on()).length === 0 && (await opt('Diterima').locator(`a[href="#hrd-rec-interview?id=${X}"]`).count()) === 1);
  await apply('hr:iv-score', { id: X, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' });
  await status(X);
  ok('T03 Rubric ada: Diterima & Ditolak aktif untuk Manager HRD', (await on()).join() === 'Diterima,Ditolak');
  await setRole('hrd-ops'); await status(X);
  ok('RBAC HRD Ops: keputusan nonaktif (Manager HRD)', (await on()).length === 0 && /Keputusan oleh Manager HRD/.test(await opt('Diterima').innerText()));
  await setRole('hrd'); await status(X);
  await opt('Diterima').locator('input').check(); await dlg().locator('[name=note]').fill('Lolos semua kompetensi');
  await shot('NV05-005-03-update-status-keputusan');
  await pick('Diterima', 'Lolos semua kompetensi');
  ok('T02 Diterima tersimpan + alasan keputusan = catatan', /Diterima/.test(await row(X).innerText()) && (await app(X)).decision.reason === 'Lolos semua kompetensi');
  await status(X);
  ok('P04 Menunggu Bergabung nonaktif sebelum penawaran (tautan Penawaran Kerja)', (await on()).length === 0 && (await opt('Menunggu Bergabung').locator(`a[href="#hrd-rec-offer?id=${X}"]`).count()) === 1);
  await apply('hr:offer-send', { id: X, start: '2026-11-13' });
  await status(X); await pick('Menunggu Bergabung');
  ok('T02 Menunggu Bergabung tersimpan (penawaran diterima)', /Menunggu Bergabung/.test(await row(X).innerText()) && (await app(X)).offer.status === 'Diterima kandidat');

  /* Bergabung */
  await status(X);
  ok('T05/P05 Bergabung nonaktif: kontrak belum ditandatangani + tautan Kontrak & Dokumen', (await on()).length === 0 && /Kontrak belum ditandatangani/.test(await opt('Bergabung').innerText()) && (await opt('Bergabung').locator(`a[href="#hrd-rec-contract?id=${X}"]`).count()) === 1);
  await shot('NV05-005-04-bergabung-dicegah');
  await opt('Bergabung').locator('a').click(); await p.waitForTimeout(250);
  ok('T05 Tautan membuka halaman Kontrak & Dokumen existing', /hrd-rec-contract\?id=/.test(p.url()) && (await p.locator('[data-action="hr:contract-sign"]').count()) === 1);
  await apply('hr:doc-verify', { id: X, kind: 'KTP' }); await apply('hr:doc-verify', { id: X, kind: 'Foto' }); await apply('hr:contract-sign', { id: X });
  await status(X);
  ok('T05 Onboarding belum: Bergabung nonaktif + tautan Onboarding', (await on()).length === 0 && (await opt('Bergabung').locator(`a[href="#hrd-rec-onboard?id=${X}"]`).count()) === 1);
  await go(`hrd-rec-onboard?id=${X}`); await p.locator('[data-action="hr:onboard-create"]').click(); await p.waitForTimeout(250);
  await status(X);
  ok('T07 Persyaratan lengkap: Bergabung aktif', (await on()).join() === 'Bergabung');
  await opt('Bergabung').locator('input').check(); await p.waitForTimeout(80);
  const j = dlg().locator('[data-nv055-join] input');
  ok('T07 Tanggal Aktual Bergabung tampil & wajib (min tanggal mulai, maks hari ini)', (await j.isVisible()) && (await j.evaluate(e => e.required)) && (await j.getAttribute('min')) === '2026-11-13' && (await j.getAttribute('max')) === '2026-11-13');
  await dlg().locator('[name=note]').fill('Mulai bertugas di outlet');
  await shot('NV05-005-05-bergabung-tanggal-aktual');
  const b0 = await sum('bergabung');
  await pick('Bergabung', 'Mulai bertugas di outlet', '2026-11-13');
  const fin = await app(X);
  ok('T07 Bergabung tersimpan + tanggal aktual', /Bergabung/.test(await row(X).innerText()) && fin.placement.joinedAt === '2026-11-13');
  ok('T08 Summary Bergabung +1', Number(await sum('bergabung')) === Number(b0) + 1, `${b0} → ${await sum('bergabung')}`);
  await shot('NV05-005-06-setelah-bergabung', true);
  it = await items(X);
  ok('T01 Status akhir: Edit, Reschedule, Update Status nonaktif', it.filter(x => x[1]).map(x => x[0]).join() === 'detail,cv,hist');
  await go('hrd-rec-manage');
  ok('T08 Fulfilment Manajemen Rekrutmen tersinkron', await p.evaluate(() => HL.state.hr.f4.reqs.some(r => HR4.filledOf(HL.state.hr, r) >= 1)));

  /* T09 Riwayat */
  await go(`${R}?app=${X}&view=hist`);
  const hh = await p.locator('[data-nv05-panel="hist"]').innerText();
  ok('T09 Riwayat: kolom Tgl Aktual Bergabung', /Tgl Aktual Bergabung/.test(hh));
  ok('T09 Riwayat: Update Status Kandidat prev → new + catatan', /Update Status Kandidat[\s\S]*Diundang → Tidak Hadir[\s\S]*Tidak datang tanpa kabar/.test(hh) && /Menunggu Bergabung → Bergabung[\s\S]*2026-11-13[\s\S]*Mulai bertugas di outlet/.test(hh));
  ok('T09 Riwayat lama tetap (Reschedule Interview)', /Reschedule Interview/.test(hh));
  await shot('NV05-005-07-riwayat-kandidat');

  /* T06 akses lain tetap */
  await go(`${R}?id=${X}`);
  const tabs = await p.locator('#view nav.tabs a').evaluateAll(a => a.map(x => x.getAttribute('href').split('?')[0]));
  ok('T05/T06 Detail Kandidat: tab Kontrak & Onboarding tetap', ['#hrd-rec-contract', '#hrd-rec-onboard'].every(x => tabs.includes(x)));
  const nav = await p.locator('nav a[href^="#hrd-rec"]').evaluateAll(a => a.map(x => x.getAttribute('href')));
  ok('T06 Sidebar tidak berubah (Onboarding tetap)', nav.includes('#hrd-rec-onboard') && nav.includes('#hrd-rec-candidates') && !nav.includes('#hrd-rec-contract'));
  /* Ditolak + RBAC kandidat */
  const Y = 'APP-2611-0007';
  await apply('hr:iv-attend', { id: Y }); await apply('hr:iv-score', { id: Y, s0: '2', s1: '2', s2: '2', s3: '2', note: 'Kurang' });
  await status(Y); await pick('Ditolak', 'ok');
  ok('Validasi: catatan keputusan min 5 karakter (tidak tersimpan)', /Diinterview/.test(await row(Y).innerText()) || (await app(Y)).decision == null);
  await status(Y); await pick('Ditolak', 'Kompetensi teknik belum memenuhi');
  ok('T02 Ditolak tersimpan', /Ditolak/.test(await row(Y).innerText()) && (await app(Y)).decision.value === 'Ditolak');
  /* mobile */
  await p.setViewportSize({ width: 390, height: 844 });
  await apply('hr:iv-schedule', { id: 'APP-2611-0001', date: '2026-11-20', time: '10:00', iv1: 'EMP-0145' });
  const mApp = await p.evaluate(() => HL.state.hr.f4.apps.find(a => HR4.candStatus(a) === 'Diundang')?.id);
  ok('Mobile: ada kandidat Diundang untuk uji', !!mApp);
  if (mApp) { await status(mApp); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok('Mobile 390 px: pop-up Update Status tanpa scroll horizontal', w <= 392, String(w)); await shot('NV05-005-08-mobile-update-status'); }
  ok('Tanpa error konsol', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
