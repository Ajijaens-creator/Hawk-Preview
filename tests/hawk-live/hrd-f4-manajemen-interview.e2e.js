/* NP-HAWK-HRD-F4 Manajemen Interview v1.0 · Hide Jadwal Interview (F4-NV07) + rename Interview & Praktik -> Manajemen Interview (label saja).
   BASE=file:///.../hawk-live/ node tests/hawk-live/hrd-f4-manajemen-interview.e2e.js  (opsional SHOT=dir untuk screenshot) */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOT = process.env.SHOT || '';
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
/* NP-HAWK-HRD-F4-Navigation-001: sidebar Rekrutmen = 5 submenu */
const AFTER = ['Profil · Karier', 'Manajemen Rekrutmen', 'Manajemen Kandidat', 'Onboarding', 'Penempatan & Akun'];
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.goto(BASE + 'hrd.html#' + h); await p.reload(); await p.waitForTimeout(700); };
  const shot = async (n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  await p.goto(BASE + 'hrd.html#hrd-rec-interview'); await p.evaluate(() => localStorage.clear()); await go('hrd-rec-candidates');
  const grp = p.locator('#nav .nav-grp:has(a[href="#hrd-recruit"])');
  const subs = await grp.locator('.nav-grp-kids a').evaluateAll(a => a.map(x => x.innerText.trim().replace(/\s+/g, ' ')));
  await shot('IV-10-after-sidebar-manajemen-interview');
  ok('AC01 Jadwal Interview tidak tampil di sidebar', !subs.includes('Jadwal Interview') && (await p.locator('#nav a[href="#hrd-rec-schedule"]').count()) === 0, subs.join(' | '));
  ok('AC02 (Navigation-001) Manajemen Interview & Interview & Praktik tidak tampil di sidebar', !subs.includes('Manajemen Interview') && !subs.includes('Interview & Praktik') && (await p.locator('#nav a[href="#hrd-rec-interview"]').count()) === 0);
  ok('AC03/AC08 Urutan submenu sesuai NP, tidak ada submenu baru', JSON.stringify(subs) === JSON.stringify(AFTER));
  await go('hrd-rec-interview');
  ok('AC04 Route #hrd-rec-interview tetap aktif (hide, bukan delete)', (await p.locator('#view h1').innerText()).includes('Manajemen Interview'));
  ok('AC05 Judul halaman Manajemen Interview (NP-NV08-001), tanpa tab baru', (await p.locator('#view h1').innerText()).includes('Manajemen Interview') && /Daftar Interview/.test(await p.locator('#view').innerText()) && (await p.locator('#view nav.tabs').count()) === 0);
  await go('hrd-rec-schedule'); await shot('IV-11-after-route-lama-jadwal');
  ok('AC04/AC06 Route #hrd-rec-schedule tetap aktif (hide, bukan delete)', /Jadwal Interview/.test(await p.locator('#view h1').innerText()) && (await p.locator('#view tbody tr').count()) === 3);
  await go('hrd-rec-candidates?status=belum');
  /* NV05-005: menu ⋯ tetap 6 pilihan; penjadwalan kandidat Shortlist lewat Lihat Detail Kandidat → tab Jadwal */
  const und = await p.locator('#view a[role=menuitem]:has-text("Lihat Detail Kandidat")').evaluateAll(a => a.map(x => x.getAttribute('href')));
  ok('AC09 Kandidat ⋯ Lihat Detail Kandidat menuju detail (tab Jadwal)', und.includes('#hrd-rec-candidates?id=APP-2611-0001'), und.join(','));
  await go('hrd-rec-candidates?id=APP-2611-0001');
  ok('AC09 Tab Jadwal di detail kandidat tetap ada', (await p.locator('#view nav.tabs a[href="#hrd-rec-schedule?id=APP-2611-0001"]').count()) === 1);
  await go('hrd-rec-schedule?id=APP-2611-0001'); await shot('IV-12-after-jadwalkan-via-kandidat');
  ok('AC06/AC09 Form penjadwalan tetap bisa dipakai HRD', (await p.locator('form[data-submit="hr:iv-schedule"]').count()) === 1);
  await p.locator('form[data-submit="hr:iv-schedule"] button.btn').click(); await p.waitForTimeout(800);
  await go('hrd-rec-interview');
  ok('AC09 Kandidat yang baru dijadwalkan muncul di Manajemen Interview', (await p.locator('#view [data-nv08-id="APP-2611-0001"]').count()) === 1);
  // AC07 role access: role non-rekrutmen tetap ditolak, role rekrutmen non-staff tetap bisa melihat
  await p.selectOption('#role', 'outlet-spv'); await p.waitForTimeout(300); await go('hrd-rec-interview');
  const spvNav = await p.locator('#nav').innerText();
  ok('AC07 Role Supervisor Outlet: akses route tetap, tanpa Jadwal Interview di sidebar', !/\bJadwal Interview\b/.test(spvNav) && (await p.locator('#view h1').innerText()).includes('Manajemen Interview'));
  await go('hrd-rec-schedule'); await p.selectOption('#role', 'finance-manager'); await p.waitForTimeout(500);
  const fin = await p.locator('#role').inputValue();
  ok('AC07 Guard route tidak berubah (role di luar Rekrutmen ditolak)', fin === 'finance-manager' && /tidak punya akses Rekrutmen/.test(await p.locator('#view').innerText()), fin);
  await p.evaluate(() => localStorage.clear());
  await p.evaluate(() => { localStorage.setItem('hawk.lang', 'en'); }); await go('hrd-rec-interview');
  ok('Label EN: Candidate Management (sidebar)', (await p.locator('#nav').evaluate(n => n.textContent)).includes('Candidate Management'));
  await p.evaluate(() => localStorage.clear());
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-rec-interview'); await shot('IV-13-after-mobile');
  ok('Tidak ada error JavaScript', !errors.length, errors.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-manajemen-interview-results.json'), JSON.stringify({ at: new Date().toISOString(), fail, out }, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
