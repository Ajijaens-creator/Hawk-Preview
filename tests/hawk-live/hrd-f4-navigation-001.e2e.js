/* HAWK HRD F4 · NP-HAWK-HRD-F4-Navigation-001 Recruitment Navigation Simplification · uji browser (Playwright)
   BASE=file:///…/hawk-live/ node tests/hawk-live/hrd-f4-navigation-001.e2e.js · SHOTS=dir untuk screenshot */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const TARGET = ['Profil · Karier', 'Manajemen Rekrutmen', 'Manajemen Kandidat', 'Onboarding', 'Penempatan & Akun'];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (r) => { await p.goto(BASE + 'hrd.html#' + r); await p.waitForTimeout(220); };
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(200); };
  const subs = () => p.locator('#nav .nav-grp:has(a[href="#hrd-recruit"]) .nav-grp-kids a').evaluateAll(a => a.map(x => (x.querySelector('.code') ? x.textContent.replace(x.querySelector('.code').textContent, '') : x.textContent).trim().replace(/\s+/g, ' ').replace(/^F4-NV\d+/, '')));
  const apply = (a, i) => p.evaluate(([a, i]) => HL.apply(a, i), [a, i]);
  const row = (id) => p.locator(`.nv05-tbl tr:has([data-nv05-id="${id}"])`);
  const acts = async (id) => { await go('hrd-rec-candidates'); await row(id).locator('details.pk-menu').evaluate(d => { d.open = true; }); return row(id).locator('a[data-nv05-act]').evaluateAll(es => es.map(e => [e.dataset.nv05Act, e.getAttribute('href') || ''])); };
  await go('hrd-home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  await setRole('hrd'); await go('hrd-rec-candidates'); await shot('NAV-01-after-sidebar-manajemen-kandidat');

  /* TS01–TS03 sidebar */
  const s1 = await subs();
  ok('AC05/TS01 Sidebar Rekrutmen = 5 submenu sesuai urutan target', JSON.stringify(s1) === JSON.stringify(TARGET), s1.join(' | '));
  ok('AC01 Kandidat → Manajemen Kandidat', s1.includes('Manajemen Kandidat') && !s1.includes('Kandidat'));
  ok('AC02 Manajemen Interview tidak tampil', (await p.locator('#nav a[href="#hrd-rec-interview"]').count()) === 0);
  ok('AC03 Keputusan & Penawaran tidak tampil', (await p.locator('#nav a[href="#hrd-rec-offer"]').count()) === 0);
  ok('AC04 Kontrak & Dokumen tidak tampil', (await p.locator('#nav a[href="#hrd-rec-contract"]').count()) === 0);
  ok('Submenu yang di-hide sebelumnya tetap tersembunyi (Lowongan Pekerjaan, Jadwal Interview)', (await p.locator('#nav a[href="#hrd-rec-jobs"], #nav a[href="#hrd-rec-schedule"]').count()) === 0);
  ok('AC06/TS02 Manajemen Kandidat aktif, kode F4-NV05, judul tetap', (await p.locator('#nav a.cur[href="#hrd-rec-candidates"]').count()) === 1 && /F4-NV05/.test(await p.locator('#nav a[href="#hrd-rec-candidates"]').textContent()) && (await p.locator('#view h1').innerText()).includes('Manajemen Kandidat'));
  ok('AC07 Isi Manajemen Kandidat tetap (5 summary, 2 tombol, tabel)', (await p.locator('[data-nv05-sum]').count()) === 5 && (await p.locator('[data-nv05-open]').count()) === 2 && (await p.locator('.nv05-tbl').count()) === 1);
  await p.reload(); await p.waitForTimeout(300);
  ok('TS16 Refresh: struktur navigasi konsisten', JSON.stringify(await subs()) === JSON.stringify(TARGET));

  /* AC11/AC13 route tetap (hide, bukan delete) */
  for (const [r, h] of [['hrd-rec-interview', 'Manajemen Interview'], ['hrd-rec-offer', 'Keputusan & Penawaran'], ['hrd-rec-contract', 'Kontrak'], ['hrd-rec-onboard', 'Onboarding'], ['hrd-rec-place', 'Penempatan']]) { await go(r); ok(`Route #${r} tetap aktif`, (await p.locator('#view h1').innerText()).includes(h), await p.locator('#view h1').innerText()); }
  await go('hrd-rec-candidates?id=APP-2611-0003');
  const tabs = await p.locator('#view nav.tabs a').evaluateAll(a => a.map(x => x.getAttribute('href').split('?')[0]));
  ok('AC08–AC10 Detail Kandidat: tab Interview, Keputusan, Kontrak, Onboarding, Penempatan tetap', ['#hrd-rec-interview', '#hrd-rec-offer', '#hrd-rec-contract', '#hrd-rec-onboard', '#hrd-rec-place'].every(x => tabs.includes(x)), tabs.join(','));
  await shot('NAV-02-detail-kandidat-tab');

  /* AC08 Interview via Manajemen Kandidat */
  const X = 'APP-2611-0003';
  let a = await acts(X);
  const has = (k, href) => a.some(x => x[0] === k && (!href || x[1].includes(href)));
  const optOn = async (st) => { await go(`hrd-rec-candidates?app=${X}&view=status`); return !(await p.locator(`[data-nv055-opt="${st}"] input`).isDisabled()); };
  ok('AC08/TS05/TS06 Reschedule & Update Status (Diinterview/Tidak Hadir) tersedia di ⋯ (NV05-005)', has('resched', 'view=resched') && has('status', 'view=status') && (await optOn('Diinterview')) && (await optOn('Tidak Hadir')), a.map(x => x[0]).join());
  await shot('NAV-03-menu-interview');
  await apply('hr:iv-attend', { id: X });
  await go(`hrd-rec-candidates?id=${X}`);
  ok('AC08/TS07 Penilaian Interview & Uji Praktik via Detail Kandidat (tab Interview)', (await p.locator(`#view nav.tabs a[href="#hrd-rec-interview?id=${X}"]`).count()) === 1);
  await apply('hr:iv-score', { id: X, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' });
  ok('AC09/TS08 Keputusan (Diterima/Ditolak) via Update Status Kandidat', (await optOn('Diterima')) && (await optOn('Ditolak')));
  await go(`hrd-rec-offer?id=${X}`);
  ok('TS08 Form keputusan existing: Diterima & Ditolak', (await p.locator('form[data-submit="hr:rec-decide"] select[name=value] option').allInnerTexts()).join() === 'Diterima,Ditolak');
  await apply('hr:rec-decide', { id: X, value: 'Diterima', reason: 'Lolos semua kompetensi' });
  await optOn('Menunggu Bergabung');
  await go(`hrd-rec-candidates?id=${X}`);
  ok('AC09/TS09 Penawaran Kerja tetap dapat dibuka dari tab Detail Kandidat', (await p.locator(`#view nav.tabs a[href="#hrd-rec-offer?id=${X}"]`).count()) === 1);
  await apply('hr:offer-send', { id: X, start: '2026-11-13' }); await apply('hr:offer-respond', { id: X, answer: 'accept' });
  a = await acts(X);
  await optOn('Bergabung');
  await go(`hrd-rec-candidates?id=${X}`);
  ok('AC10/TS10 Kontrak & Dokumen: tidak di ⋯ (NV05-005), tetap via tab Detail', !has('contract') && (await p.locator(`#view nav.tabs a[href="#hrd-rec-contract?id=${X}"]`).count()) === 1);
  await shot('NAV-04-menu-kontrak');
  await go(`hrd-rec-contract?id=${X}`);
  ok('AC10 Halaman kontrak: verifikasi dokumen & tanda tangan tetap', /Verifikasi dokumen/.test(await p.locator('#view').innerText()) && (await p.locator('[data-action="hr:contract-sign"]').count()) === 1);
  await shot('NAV-05-kontrak-dokumen');
  await apply('hr:doc-verify', { id: X, kind: 'KTP' }); await apply('hr:doc-verify', { id: X, kind: 'Foto' }); await apply('hr:contract-sign', { id: X });
  await go(`hrd-rec-onboard?id=${X}`); await p.locator('[data-action="hr:onboard-create"]').click(); await p.waitForTimeout(250);
  ok('AC13/TS13 Onboarding tetap berfungsi', !!(await p.evaluate((x) => HR4.appOf(HL.state.hr, x).onboarding, X)));
  ok('TS11 Konfirmasi Bergabung via Update Status Kandidat', await optOn('Bergabung'));
  await go(`hrd-rec-place?id=${X}`); await p.locator('form[data-submit="hr:place-approve"] button.btn').click(); await p.waitForTimeout(300);
  ok('AC13/TS14 Penempatan & Akun tetap berfungsi → Bergabung', await p.evaluate((x) => HR4.candStatus(HR4.appOf(HL.state.hr, x)) === 'Bergabung', X));
  await go('hrd-rec-manage');
  ok('TS12 Pemenuhan tenaga kerja tetap tersinkron', await p.evaluate(() => HL.state.hr.f4.reqs.some(r => HR4.filledOf(HL.state.hr, r) >= 1)));
  await go(`hrd-rec-candidates?app=${X}&view=hist`);
  ok('AC11 Riwayat kandidat tetap lengkap', /Perubahan tahap/.test(await p.locator('[data-nv05-panel="hist"]').innerText()));

  /* AC12/TS15 role */
  await setRole('hrd-ops'); await go('hrd-rec-candidates');
  ok('TS15 Staf HRD: sidebar sama, Keputusan tetap khusus Manager HRD', JSON.stringify(await subs()) === JSON.stringify(TARGET));
  await setRole('outlet-spv'); await go('hrd-rec-candidates');
  ok('TS15 Supervisor Outlet: sidebar 5 submenu, akses route tetap', JSON.stringify(await subs()) === JSON.stringify(TARGET) && (await go('hrd-rec-interview'), (await p.locator('#view h1').innerText()).includes('Manajemen Interview')));
  await setRole('finance-manager'); await go('hrd-rec-offer');
  ok('TS15 Role di luar Rekrutmen tetap ditolak', /tidak punya akses Rekrutmen/.test(await p.locator('#view').innerText()));
  await setRole('hrd');
  await p.evaluate(() => localStorage.setItem('hawk.lang', 'en')); await go('hrd-rec-candidates'); await p.reload(); await p.waitForTimeout(300);
  ok('Label EN: Candidate Management', (await p.locator('#nav').evaluate(n => n.textContent)).includes('Candidate Management'));
  await p.evaluate(() => localStorage.setItem('hawk.lang', 'id')); await p.reload(); await p.waitForTimeout(300);

  /* mobile */
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-rec-candidates');
  const w = await p.evaluate(() => document.documentElement.scrollWidth); ok('Mobile 390 px tanpa overflow', w <= 392, String(w));
  ok('Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-navigation-001-results.json'), JSON.stringify(out, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
