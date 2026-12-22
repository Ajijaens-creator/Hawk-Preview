/* NP-HAWK-HRD-F4-NV04-001 · Hide submenu Lowongan Pekerjaan (hide, bukan delete).
   python3 -m http.server 8811 (root repo) lalu node tests/hawk-live/hrd-f4-hide-jobs.e2e.js */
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
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const go = async (h) => { await p.goto(BASE + 'hrd.html#' + h); await p.reload(); await p.waitForTimeout(700); };
  const shot = async (n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  await p.goto(BASE + 'hrd.html#hrd-rec-manage'); await p.evaluate(() => localStorage.clear()); await go('hrd-rec-manage');
  const grp = p.locator('#nav .nav-grp:has(a[href="#hrd-recruit"])');
  const subs = await grp.locator('.nav-grp-kids a').evaluateAll(a => a.map(x => x.innerText.trim().replace(/\s+/g, ' ')));
  ok('T01 Submenu Lowongan Pekerjaan tidak tampil', !subs.includes('Lowongan Pekerjaan') && (await p.locator('#nav a[href="#hrd-rec-jobs"]').count()) === 0, subs.join(' | '));
  ok('T02 Urutan submenu lain sesuai NV After', JSON.stringify(subs) === JSON.stringify(AFTER));
  const gap = await grp.locator('.nav-grp-kids').evaluate(el => { const as = [...el.querySelectorAll('a')]; const gaps = as.slice(1).map((a, i) => a.getBoundingClientRect().top - as[i].getBoundingClientRect().bottom); return { min: Math.min(...gaps), max: Math.max(...gaps), empty: [...el.children].filter(c => !c.innerText.trim()).length }; });
  ok('T03 Tidak ada ruang kosong (jarak antar submenu seragam)', gap.max - gap.min < 1 && gap.empty === 0, JSON.stringify(gap));
  ok('Manajemen Rekrutmen aktif di sidebar', (await grp.locator('a.cur[href="#hrd-rec-manage"]').count()) === 1);
  await shot('F4NV04-10-after-sidebar');
  ok('T04 Manajemen Rekrutmen terbuka (judul NP-HAWK-HRD-F4-NV04-004)', /^Manajemen Rekrutmen/.test(await p.locator('#view h1').innerText()));
  ok('T05 Form & tabel Permintaan Tenaga tetap ada', (await p.locator('form[data-submit="hr:req-create"]').count()) === 1 && (await p.locator('#view th:has-text("ID Permintaan")').count()) === 1);
  await go('hrd-rec-manage?tab=vac'); await shot('F4NV04-11-after-manajemen-tab-lowongan');
  const vacRows = await p.locator('#view tbody tr').count();
  ok('T06 Daftar lowongan tersedia di tab Lowongan', vacRows >= 4, String(vacRows));
  const heads = await p.locator('#view th').allInnerTexts();
  ok('T07 Kolom & aksi pengelolaan lowongan lengkap', ['No.', 'Vacancy ID', 'Posisi', 'Outlet/Lokasi', 'Formasi', 'Platform Publikasi', 'Tautan (Profil Karier)', 'Status', 'Lamaran', 'Aksi'].every(h => heads.includes(h)) && (await p.locator('[data-pk-act="hr:vac-close"]').count()) >= 1, heads.join('|'));
  await go('hrd-rec-jobs'); await shot('F4NV04-12-after-route-lama');
  ok('T08 Route #hrd-rec-jobs tetap aktif (hide, bukan delete)', /Lowongan Pekerjaan/.test(await p.locator('#view h1').innerText()) && (await p.locator('#view tbody tr').count()) === vacRows);
  ok('T09 Data lowongan sama di route lama dan Manajemen Rekrutmen', (await p.locator('#view tbody tr').count()) === vacRows);
  await go('hrd-rec-profile');
  ok('T10 Profil Karier tetap terbuka', (await p.locator('#view').innerText()).length > 100 && !errors.length);
  await go('hrd-home');
  ok('KPI Lowongan di Dashboard HRD tetap menuju route lama', (await p.locator('a.kpi[href="#hrd-rec-jobs"]').count()) === 1);
  await p.setViewportSize({ width: 390, height: 844 }); await go('hrd-rec-manage');
  const navTxt = await p.locator('#nav').innerText();
  ok('T12 Mobile 390 px: tidak ada scroll horizontal & menu tetap tersembunyi', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 392 && !/Lowongan Pekerjaan/.test(navTxt));
  ok('Tidak ada error JS', errors.length === 0, errors.join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-f4-hide-jobs-results.json'), JSON.stringify({ pass: out.length - fail, fail, results: out }, null, 2));
  console.log(`${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
