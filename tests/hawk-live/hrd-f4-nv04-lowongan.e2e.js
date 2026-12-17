/* NP-HAWK-HRD-F4-NV04-003 · tab Lowongan Pekerjaan (Manajemen Rekrutmen) — konfirmasi PIC P01–P09, Demo Mode.
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f4-nv04-lowongan.e2e.js */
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
  const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HR.ensure(HL.state))));
  const sum = async (k) => +(await p.locator(`[data-nv043-sum="${k}"] .val`).innerText());
  const rows = () => p.locator('.nv043-tbl tbody tr');
  const row = (id) => p.locator(`.nv043-tbl tbody tr:has([data-nv043-id="${id}"])`);
  const menu = async (id) => { await p.keyboard.press('Escape'); await row(id).locator('.pk-menu summary').click(); await p.waitForTimeout(120); return row(id).locator('.pk-menu-list'); };
  const filter = async (name, value) => { await p.selectOption(`#filters [name=${name}]`, value); await p.waitForTimeout(350); };
  const U = (a, input) => p.evaluate(([a, input]) => HR.update(HL.state, a, { by: 'Uji', role: HL.prefs.role, ...input }), [a, input]);

  await p.goto(BASE + 'hrd.html#hrd-rec-manage'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await setRole('hrd'); await go('hrd-rec-manage?tab=vac');

  /* Struktur */
  ok('T01 Tab Lowongan Pekerjaan aktif, submenu Lowongan Pekerjaan tetap tersembunyi', (await p.locator('.nv04-top .tab.on').innerText()) === 'Lowongan Pekerjaan' && (await p.locator('#nav a[href="#hrd-rec-jobs"]').count()) === 0);
  ok('T02 Tombol + Lowongan Pekerjaan (staf HRD)', /Lowongan Pekerjaan/.test(await p.locator('[data-nv043-add]').innerText()));
  ok('T03 Judul tabel "Daftar Lowongan Pekerjaan"', (await p.locator('.nv04-list h2').innerText()) === 'Daftar Lowongan Pekerjaan');
  ok('T04 Kolom sesuai NV (10 kolom, Versi Kriteria disembunyikan)', JSON.stringify(await p.locator('.nv043-tbl th').allInnerTexts()) === JSON.stringify(['No.', 'Vacancy ID', 'Posisi', 'Outlet/Lokasi', 'Formasi', 'Platform Publikasi', 'Tautan (Profil Karier)', 'Status', 'Lamaran', 'Aksi']));
  ok('T05 Placeholder pencarian', (await p.locator('#nv043-q').getAttribute('placeholder')) === 'Cari ID lowongan, posisi, atau outlet...');
  ok('T06 Lima filter + Reset', JSON.stringify(await p.locator('#filters label').allInnerTexts().then(a => a.map(t => t.split('\n')[0].trim()))) === JSON.stringify(['Periode', 'Unit Bisnis', 'Outlet/Lokasi', 'Status Lowongan', 'Platform Publikasi']) && (await p.locator('[data-nv043-reset]').count()) === 1);
  await shot('NV04-003-01-after-tab-lowongan');

  /* Summary per Vacancy ID (P01, P06) */
  const s0 = await S(), vs = s0.vacancies;
  const g = (v) => v.status === 'Dipublikasikan' ? 'aktif' : v.status === 'Ditutup' ? 'ditutup' : 'nonaktif';
  ok('T07 Total = jumlah Vacancy ID (bukan formasi)', await sum('total') === vs.length, String(await sum('total')));
  ok('T08 Aktif = Dipublikasikan', await sum('aktif') === vs.filter(v => g(v) === 'aktif').length);
  ok('T09 Nonaktif = Draf + Internal', await sum('nonaktif') === vs.filter(v => g(v) === 'nonaktif').length);
  ok('T10 Ditutup = Ditutup', await sum('ditutup') === vs.filter(v => g(v) === 'ditutup').length);
  ok('T11 Total = Aktif + Nonaktif + Ditutup', await sum('total') === await sum('aktif') + await sum('nonaktif') + await sum('ditutup'));
  ok('T12 Label DATA DEMO di ringkasan', /DATA DEMO/.test(await p.locator('.nv04-note').innerText()));
  ok('T13 Status asli tidak diubah (tampil di bawah label)', /Dipublikasikan/.test(await row('VAC-2611-001').innerText()) && /Draf/.test(await row('VAC-2611-003').innerText()));
  ok('T14 Status chip: Aktif=ready, Nonaktif=planned, Ditutup=bad', (await row('VAC-2611-001').locator('.status-chip.ready').innerText()) === 'Aktif' && (await row('VAC-2611-003').locator('.status-chip.planned').innerText()) === 'Nonaktif' && (await row('VAC-2610-009').locator('.status-chip.bad').innerText()) === 'Ditutup');

  /* Tautan (P07) */
  ok('T15 Aktif: "Lihat Lowongan" teks saja', (await row('VAC-2611-001').locator('[data-nv043-link]').innerText()) === 'Lihat Lowongan');
  ok('T16 Ditutup: "Lihat Lowongan" + tidak menerima lamaran', (await row('VAC-2610-009').locator('[data-nv043-link]').count()) === 1 && /Tidak menerima lamaran/.test(await row('VAC-2610-009').innerText()));
  ok('T17 Nonaktif: tanpa tautan', (await row('VAC-2611-003').locator('[data-nv043-link]').count()) === 0 && /Belum dipublikasikan/.test(await row('VAC-2611-003').innerText()));
  /* NP-HAWK-HRD-F4-NV04-004 P11: seed contoh platform NP untuk VAC-2611-001/002; lowongan lain tetap "Belum diisi" (tidak diisi otomatis dari kanal) */
  const pfTxt = await p.locator('[data-nv043-pf]').allInnerTexts();
  ok('T18 Platform: seed NV04-004 di 001/002, lainnya "Belum diisi"', JSON.stringify(vs.find(v => v.id === 'VAC-2611-001').platforms) === '["IG","FB","JS","IN"]' && JSON.stringify(vs.find(v => v.id === 'VAC-2611-002').platforms) === '["GL","OTH"]' && vs.filter(v => !['VAC-2611-001', 'VAC-2611-002'].includes(v.id)).every(v => !(v.platforms || []).length) && pfTxt.filter(t => t.trim() === 'Belum diisi').length === vs.length - 2, pfTxt.join(' | '));
  const lam = await row('VAC-2611-001').locator('td:nth-child(9) a').getAttribute('href');
  ok('T19 Lamaran dihitung dari data kandidat & tertaut ke Kandidat', lam === '#hrd-rec-candidates?vac=VAC-2611-001' && +(await row('VAC-2611-001').locator('td:nth-child(9)').innerText()) === s0.f4.apps.filter(a => a.vac === 'VAC-2611-001').length);

  /* Menu ⋯ (P08) */
  let m = await menu('VAC-2611-001');
  const acts = async (ml) => (await ml.locator('[data-nv043-act]').evaluateAll(es => es.map(e => e.dataset.nv043Act)));
  ok('T20 Aktif: Lihat Detail, Edit, Kelola Platform, Lihat Pelamar, Tutup (tanpa Publikasikan, tanpa Hapus)', JSON.stringify(await acts(m)) === JSON.stringify(['detail', 'edit', 'platform', 'apps', 'close']) && !/Hapus/.test(await m.innerText()));
  ok('T21 Edit mengikuti editLock existing (tertaut permintaan → kunci dinyatakan)', /dikunci/.test(await m.innerText()) && (await m.locator('[data-nv043-act=edit]').getAttribute('href')) === '#hrd-rec-profile?edit=VAC-2611-001');
  await shot('NV04-003-02-menu-aktif', false);
  m = await menu('VAC-2611-003');
  ok('T22 Nonaktif (Draf, permintaan Disetujui): Publikasikan tersedia, tanpa Tutup', JSON.stringify(await acts(m)) === JSON.stringify(['detail', 'edit', 'platform', 'apps', 'publish']) && !(await m.locator('[data-nv043-act=publish]').isDisabled()));
  m = await menu('VAC-2610-009');
  ok('T23 Ditutup: tanpa Publikasikan & tanpa Tutup', JSON.stringify(await acts(m)) === JSON.stringify(['detail', 'edit', 'platform', 'apps']));
  await p.keyboard.press('Escape');

  /* Lihat Detail */
  m = await menu('VAC-2611-002'); await m.locator('[data-nv043-act=detail]').click(); await p.waitForTimeout(350);
  ok('T24 Lihat Detail menampilkan panel lowongan (versi kriteria tetap di detail)', (await p.locator('[data-nv043-detail="VAC-2611-002"]').count()) === 1 && /Versi kriteria/.test(await p.locator('[data-nv043-detail]').innerText()));
  await go('hrd-rec-manage?tab=vac');

  /* Kelola Platform (P03/P04/P09) */
  m = await menu('VAC-2611-001'); await m.locator('[data-nv043-act=platform]').click(); await p.waitForTimeout(200);
  const pd = p.locator('dialog[data-nv043-pfdlg]');
  ok('T25 Kelola Platform: 6 pilihan NV04-004 (Website Karier & WhatsApp jadi historis)', await pd.evaluate(d => d.open) && JSON.stringify((await pd.locator('.check').allInnerTexts()).map(t => t.trim())) === JSON.stringify(['Instagram', 'Facebook', 'JobStreet', 'Indeed', 'Glints', 'Lainnya']));
  for (const c of ['FB', 'IN']) await pd.locator(`[data-nv043-pfc][value=${c}]`).uncheck();
  await shot('NV04-003-03-kelola-platform', false);
  await pd.locator('button.btn:not(.ghost)').click(); await p.waitForTimeout(400);
  const s1 = await S(), v1 = s1.vacancies.find(v => v.id === 'VAC-2611-001');
  ok('T26 Platform tersimpan multi-pilih', JSON.stringify(v1.platforms) === '["IG","JS"]' && /Instagram, JobStreet/.test(await row('VAC-2611-001').locator('[data-nv043-pf]').innerText()));
  ok('T27 channels & sumber lamaran tidak berubah', JSON.stringify(v1.channels) === JSON.stringify(vs.find(v => v.id === 'VAC-2611-001').channels) && JSON.stringify(s1.f4.apps.map(a => a.channel)) === JSON.stringify(s0.f4.apps.map(a => a.channel)));
  ok('T28 Audit log & revisi tercatat', s1.audit.some(a => /Kelola platform/.test(a.action || a.title || JSON.stringify(a)) && /VAC-2611-001/.test(JSON.stringify(a))) && /Platform publikasi/.test(JSON.stringify(v1.revisions)));
  let err = ''; try { await U('vac-platforms', { id: 'VAC-2611-001', platforms: 'IG,TIKTOK' }); } catch (e) { err = e.message.split('\n')[0].replace(/^.*Error: /, ''); }
  ok('T29 Validasi kode platform', /tidak dikenal/.test(err), err);
  await setRole('hg-lead'); err = ''; try { await U('vac-platforms', { id: 'VAC-2611-001', platforms: 'IG' }); } catch (e) { err = e.message.split('\n')[0].replace(/^.*Error: /, ''); }
  ok('T30 RBAC: non-staf HRD ditolak di model', /Akses ditolak/.test(err), err);
  await setRole('hrd'); await go('hrd-rec-manage?tab=vac');

  /* Filter (P05, P06) */
  await filter('platform', 'JS');
  ok('T31 Filter Platform', await rows().count() === 1 && await sum('total') === 1);
  await filter('platform', 'none');
  ok('T32 Filter Platform "Belum diisi"', await rows().count() === vs.length - 2);
  await go('hrd-rec-manage?tab=vac'); await filter('period', '2026-11');
  ok('T33 Periode = bulan publikasi; Draf tanpa tanggal tidak masuk', await sum('total') === vs.filter(v => (v.published || '').startsWith('2026-11')).length && await row('VAC-2611-003').count() === 0);
  await go('hrd-rec-manage?tab=vac'); await filter('vstatus', 'nonaktif');
  ok('T34 Filter Status Nonaktif', await sum('total') === await sum('nonaktif') && await sum('aktif') === 0);
  await go('hrd-rec-manage?tab=vac'); await filter('bu', 'ENT-HQ');
  ok('T35 Unit Bisnis → Outlet cascading', JSON.stringify(await p.locator('#filters [name=outlet] option').allInnerTexts()) === JSON.stringify(['Semua', await p.evaluate(() => HR.HQ.name)]) && await sum('total') === vs.filter(v => v.location === 'LOC-HQ').length);
  await go('hrd-rec-manage?tab=vac');
  await p.fill('#nv043-q', 'bisma'); await p.press('#nv043-q', 'Enter'); await p.waitForTimeout(350);
  const ubd = vs.filter(v => v.location === 'OUT-BSM').length;
  ok('T36 Search outlet; summary tidak ikut search', await rows().count() === ubd && await sum('total') === vs.length, `${await rows().count()}/${ubd}/${await sum('total')}`);
  await p.fill('#nv043-q', 'VAC-2610'); await p.press('#nv043-q', 'Enter'); await p.waitForTimeout(350);
  ok('T37 Search ID lowongan', await rows().count() === 1);
  await p.fill('#nv043-q', 'zzz'); await p.press('#nv043-q', 'Enter'); await p.waitForTimeout(350);
  ok('T38 Empty state pencarian', /Tidak ada data yang sesuai/.test(await p.locator('.nv04-list .nv04-empty').innerText()));
  await filter('vstatus', 'aktif'); await p.click('[data-nv043-reset]'); await p.waitForTimeout(350);
  ok('T39 Reset mengosongkan search & filter, tetap di tab Lowongan', (await p.locator('.nv04-top .tab.on').innerText()) === 'Lowongan Pekerjaan' && await rows().count() === vs.length && (await p.inputValue('#nv043-q')) === '');

  /* Pagination */
  for (let i = 0; i < 9; i++) await U('profile-create', { title: `Uji Halaman ${i}`, position: 'POS-THR', outlet: 'OUT-UBD', count: 1, resp: 'Deskripsi uji halaman lowongan.' });
  await go('hrd-rec-manage?tab=vac&x=1');
  const tot = (await S()).vacancies.length;
  ok('T40 Pagination default 10 baris', await rows().count() === 10 && new RegExp(`1–10 dari ${tot}`).test(await p.locator('.nv04-pager').innerText()));
  await p.locator('.nv04-pages a[aria-label="Halaman berikutnya"]').click(); await p.waitForTimeout(350);
  ok('T41 Halaman 2, nomor urut lanjut; summary tidak ikut halaman', await rows().count() === tot - 10 && (await rows().first().locator('td').first().innerText()) === '11' && await sum('total') === tot);
  await p.selectOption('[data-nv04-per]', '25'); await p.waitForTimeout(350);
  ok('T42 Baris per halaman 25', await rows().count() === tot);

  /* Publikasikan & Tutup via menu (alur existing) */
  await go('hrd-rec-manage?tab=vac');
  m = await menu('VAC-2611-003'); await m.locator('[data-nv043-act=publish]').click(); await p.waitForTimeout(200);
  ok('T43 Publikasikan memakai dialog konfirmasi (tanpa dialog browser)', await p.locator('dialog[data-pk-dialog]').evaluate(d => d.open));
  await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(400);
  ok('T44 Publikasikan → Dipublikasikan lewat vac-publish, tetap di tab Lowongan', (await S()).vacancies.find(v => v.id === 'VAC-2611-003').status === 'Dipublikasikan' && (await p.locator('.nv04-top .tab.on').innerText()) === 'Lowongan Pekerjaan');
  m = await menu('VAC-2611-003'); await m.locator('[data-nv043-act=close]').click(); await p.waitForTimeout(200); await p.click('[data-pk-dlg-ok]'); await p.waitForTimeout(400);
  ok('T45 Tutup Lowongan → Ditutup (vac-close existing)', (await S()).vacancies.find(v => v.id === 'VAC-2611-003').status === 'Ditutup');

  /* + Lowongan Pekerjaan (P02) */
  const rq = await U('req-create', { position: 'POS-RCP', outlet: 'OUT-TRL', count: 2 });
  await setRole('ops-manager'); await U('req-approve', { id: rq }); await setRole('hrd'); await U('req-approve', { id: rq });
  await go('hrd-rec-manage?tab=vac&y=1');
  await p.click('[data-nv043-add]'); await p.waitForTimeout(200);
  const ad = p.locator('dialog[data-nv043-dlg]');
  ok('T46 + Lowongan Pekerjaan: daftar permintaan Disetujui tanpa lowongan', await ad.evaluate(d => d.open) && (await ad.locator(`tr:has-text("${rq}")`).count()) === 1);
  await shot('NV04-003-04-tambah-lowongan', false);
  await ad.locator(`tr:has-text("${rq}") [data-mode="Internal"]`).click(); await p.waitForTimeout(400);
  const nv = (await S()).vacancies.find(v => v.req === rq);
  ok('T47 Internal → lowongan baru Nonaktif (Internal), tanpa tautan publik', nv && nv.status === 'Internal' && (await row(nv.id).locator('[data-nv043-link]').count()) === 0);
  await p.click('[data-nv043-add]'); await p.waitForTimeout(200);
  ok('T48 Permintaan yang sudah punya lowongan tidak muncul lagi', (await ad.locator(`tr:has-text("${rq}")`).count()) === 0);
  await p.keyboard.press('Escape');

  /* RBAC */
  await setRole('outlet-spv'); await go('hrd-rec-manage?tab=vac');
  const spv = (await S()).vacancies.filter(v => v.location === 'OUT-UBD').length;
  ok('T49 Supervisor Ubud: hanya OUT-UBD, summary ikut RBAC, tanpa + & tanpa aksi staf', await sum('total') === spv && (await p.locator('[data-nv043-add]').count()) === 0 && (await p.locator('[data-nv043-act=platform], [data-nv043-act=close], [data-nv043-act=edit]').count()) === 0);
  await setRole('hrd');

  /* Route hidden & responsive */
  await go('hrd-rec-jobs');
  ok('T50 Route #hrd-rec-jobs (hidden) tetap memakai tampilan yang sama', (await p.locator('.nv043-tbl').count()) === 1);
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-rec-manage?tab=vac');
  ok('T51 Mobile 390 px tanpa scroll horizontal halaman', await p.evaluate(() => document.documentElement.scrollWidth) <= 392);
  await shot('NV04-003-05-mobile');
  await p.setViewportSize({ width: 820, height: 1100 }); await go('hrd-rec-manage?tab=vac');
  ok('T52 Tablet 820 px tanpa scroll horizontal halaman', await p.evaluate(() => document.documentElement.scrollWidth) <= 822);
  ok('Tanpa error JavaScript', errors.length === 0, errors.join(' | '));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-nv04-lowongan-results.json'), JSON.stringify(out, null, 2));
  await browser.close(); process.exit(fail ? 1 : 0);
})();
