/* JAENS HRD · NP-HAWK-HRD-GLOBAL-FILTER-001 (parsial: Outlet + Position) di Direktori Karyawan F2-NV01.
   /api/hr dilayani api/_lib/hr-core.js asli dengan penyimpanan memori dan karyawan FIKTIF. Tidak ada data asli.
   python3 -m http.server 8811 lalu node tests/hawk-live/hrd-roster-global-filter.e2e.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { handle, hashPassword, LOCATIONS } = require('../../api/_lib/hr-core');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const mem = {}; const store = { async read(p) { return mem[p] || null; }, async write(p, t) { mem[p] = t; } };
const env = { HR_DATA_KEY: crypto.randomBytes(32).toString('base64'), HR_SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
  HR_BOOTSTRAP_USERS: JSON.stringify([{ email: 'owner@fiktif.test', name: 'Owner Fiktif', role: 'owner', hash: hashPassword('Awal-Fiktif-1') }, { email: 'lihat@fiktif.test', name: 'Viewer Fiktif', role: 'viewer', hash: hashPassword('Awal-Fiktif-2') }]) };
/* 40 karyawan fiktif: jabatan bergilir (termasuk satu jabatan berkarakter khusus dan satu kosong), sebagian sudah ditempatkan */
const JOBS = ['Therapist', 'Receptionist', 'Spa Supervisor', 'Staff "Admin" <b>& HR</b>', ''];
const LOCS = ['Spa Ubud', 'Spa Shanti', 'Office', null];
const fixture = Array.from({ length: 40 }, (_, i) => { const n = i + 1, id = String(n).padStart(3, '0'), loc = LOCS[n % 4];
  return { id, name: `Karyawan Fiktif ${id}`, job: JOBS[n % 5], fn: n % 2 ? 'Spa Operations' : 'Finance & Accounting', tabs: { pribadi: [{ k: 'Nama lengkap', v: `Karyawan Fiktif ${id}`, s: false }] }, sources: {},
    placement: loc ? { location: loc, division: 'Operational', basis: 'SK uji fiktif', by: 'uji', at: '2026-11-30T00:00:00Z' } : null }; });
const expect = (o, p) => fixture.filter(e => (!o || (e.placement && e.placement.location === o)) && (!p || e.job === p)).length;
let cookie = '';
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_|status of 401/.test(m.text())) errors.push(m.text()); });
  await p.route('**/api/hr*', async (route) => {
    const rq = route.request(), url = new URL(rq.url()); let body = {}; try { body = JSON.parse(rq.postData() || '{}'); } catch (e) {}
    try {
      const r = await handle({ env, store, now: () => Date.now() }, { op: url.searchParams.get('op'), method: rq.method(), query: Object.fromEntries(url.searchParams), body, cookie, header: rq.headers()['x-jaens-hr'], origin: rq.headers().origin, host: url.host });
      if (r.setCookie !== undefined) cookie = r.setCookie;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.body) });
    } catch (e) { await route.fulfill({ status: e.status || 500, contentType: 'application/json', body: JSON.stringify({ error: e.message }) }); }
  });
  const G = '[data-real-online] form.hro-global';
  const rows = () => p.locator('[data-real-online] tbody tr').count();
  const countLine = async () => Number((await p.locator('[data-real-online] p.small b').first().innerText()).match(/(\d+) orang/)[1]);
  const pick = async (name, v) => { await p.selectOption(`${G} select[name=${name}]`, v === '' ? { index: 0 } : { label: v }); await p.waitForTimeout(250); };
  const kpis = () => p.locator('[data-real-online] .kpi .val').allInnerTexts();
  const login = async (email, pw, next) => {
    await p.fill('form[data-hro=login] input[name=email]', email); await p.fill('form[data-hro=login] input[name=password]', pw); await p.click('form[data-hro=login] button[type=submit]'); await p.waitForTimeout(400);
    await p.fill('input[name=current]', pw); await p.fill('input[name=next]', next); await p.fill('input[name=again]', next); await p.click('form[data-hro=password] button[type=submit]'); await p.waitForTimeout(500);
  };

  /* TC-01 offline / server statis lokal: hanya ringkasan, tanpa Global Filter */
  await p.goto(BASE + 'portal.html#hrd-roster'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(700);
  ok('TC-01 Tanpa API (offline): ringkasan + 4 kartu + tabel fungsi tetap, Global Filter data asli tidak tampil', await p.locator('[data-real-summary] .kpi').count() === 4 && await p.locator('[data-real-summary] table').count() === 1 && await p.locator('form[data-hro=global]').count() === 0);
  /* TC-02 sebelum login: tidak ada pilihan dropdown dari data asli */
  await p.evaluate(() => localStorage.setItem('jaens-hr-api', '1')); await p.reload(); await p.waitForTimeout(800);
  const pre = await p.locator('#view').innerText();
  ok('TC-02 Sebelum login: form login, tanpa Global Filter dan tanpa nilai jabatan/lokasi', await p.locator('form[data-hro=login]').isVisible() && await p.locator('form[data-hro=global]').count() === 0 && !/Spa Supervisor|Staff "Admin"/.test(pre));
  await login('owner@fiktif.test', 'Awal-Fiktif-1', 'Baru-Fiktif-Kuat-1');
  fs.mkdirSync(path.join(__dirname, '.tmp'), { recursive: true }); const f = path.join(__dirname, '.tmp', 'export-gf-fiktif.json');
  fs.writeFileSync(f, JSON.stringify({ format: 'jaens-hr-export', version: 1, exportedAt: '2026-11-30T00:00:00Z', source: { pdfCount: 40, employees: 40 }, employees: fixture }));
  await p.setInputFiles('form[data-hro=import] input[type=file]', f); await p.click('form[data-hro=import] button[type=submit]'); await p.waitForTimeout(700); fs.unlinkSync(f);
  ok('Persiapan: impor 40 karyawan fiktif', /40 baru/.test(await p.locator('.hro-alert.ok').innerText()));

  /* TC-03..08 tampilan */
  const order = await p.locator('[data-real-online] > *').evaluateAll(els => els.map(e => e.matches('.hro-global') ? 'GF' : e.matches('.hro-user') ? 'USER' : e.matches('.kpis') ? 'KPI' : e.matches('.demo-banner') ? 'BANNER' : '').filter(Boolean));
  ok('TC-03 Global Filter paling atas, sebelum bar login, banner dan kartu', order[0] === 'GF' && order.indexOf('USER') < order.indexOf('KPI') && order.indexOf('BANNER') < order.indexOf('KPI'), order.join(' → '));
  const labels = await p.locator(`${G} label`).evaluateAll(els => els.map(e => e.childNodes[0].textContent.trim()));
  ok('TC-04 Tepat dua dropdown: Outlet | Position', JSON.stringify(labels) === '["Outlet","Position"]' && await p.locator(`${G} select`).count() === 2, labels.join(' | '));
  ok('TC-05 Business Unit, Department, Employee Status tidak ditampilkan (sumber belum ada)', !/Business Unit|Department|Status/i.test(await p.locator(G).innerText()));
  const d0 = await p.locator(`${G} select`).evaluateAll(els => els.map(s => s.selectedOptions[0].textContent));
  ok('TC-06 Default All Outlets / All Positions', JSON.stringify(d0) === '["All Outlets","All Positions"]', d0.join(' / '));
  const oOpts = (await p.locator(`${G} select[name=gOut] option`).allInnerTexts()).slice(1);
  ok('TC-07 Pilihan Outlet = daftar lokasi penempatan dari server (bukan hardcode di halaman)', JSON.stringify(oOpts) === JSON.stringify(LOCATIONS), oOpts.join(', '));
  const pOpts = (await p.locator(`${G} select[name=gPos] option`).allInnerTexts()).slice(1);
  const wantP = [...new Set(fixture.map(e => e.job).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  ok('TC-08 Pilihan Position = jabatan unik pada sumber, tanpa nilai kosong', JSON.stringify(pOpts) === JSON.stringify(wantP), pOpts.join(', '));
  ok('TC-09 Tanpa filter: semua 40 karyawan, 25 baris halaman 1', await countLine() === 40 && await rows() === 25);
  const k0 = await kpis();
  await shot('GF-01-awal');

  /* TC-10..15 penyaringan */
  await pick('gOut', 'Spa Ubud');
  const locs = await p.locator('[data-real-online] tbody tr td:nth-child(6)').allInnerTexts();
  ok('TC-10 Outlet = Spa Ubud: hanya karyawan berlokasi Spa Ubud', await countLine() === expect('Spa Ubud', '') && locs.length > 0 && locs.every(t => t.startsWith('Spa Ubud')), `${await countLine()} orang`);
  ok('TC-11 Fokus tetap di dropdown Outlet, tanpa tombol Terapkan', await p.evaluate(() => document.activeElement?.name === 'gOut') && await p.locator(`${G} button`).count() === 0);
  ok('TC-12 Tidak bertingkat: pilihan Position tidak berubah setelah Outlet dipilih', JSON.stringify((await p.locator(`${G} select[name=gPos] option`).allInnerTexts()).slice(1)) === JSON.stringify(wantP));
  await pick('gOut', ''); await pick('gPos', 'Therapist');
  const jobs = await p.locator('[data-real-online] tbody tr td:nth-child(4)').allInnerTexts();
  ok('TC-13 Position = Therapist: hanya jabatan Therapist', await countLine() === expect('', 'Therapist') && jobs.every(t => t.trim() === 'Therapist'), `${await countLine()} orang`);
  await pick('gOut', 'Spa Shanti');
  ok('TC-14 Kombinasi AND Outlet + Position', await countLine() === expect('Spa Shanti', 'Therapist'), `${await countLine()} = ${expect('Spa Shanti', 'Therapist')}`);
  await pick('gOut', 'Spa Triloka');
  ok('TC-15 Kombinasi kosong → "No Data", tabel disembunyikan', await p.locator('[data-hro-nodata]').isVisible() && /No Data/.test(await p.locator('[data-hro-nodata]').innerText()) && !(await p.locator('[data-real-online] .table-wrap').isVisible()));
  await shot('GF-02-no-data');
  ok('TC-16 Kartu statistik tidak ikut berubah (formula tetap)', JSON.stringify(await kpis()) === JSON.stringify(k0), (await kpis()).join(' · '));
  await pick('gOut', ''); await pick('gPos', '');
  ok('TC-17 Kembali ke All: daftar kembali 40 dan pesan No Data hilang', await countLine() === 40 && await p.locator('[data-hro-nodata]').count() === 0);

  /* TC-18..21 interaksi dengan fitur lama */
  await p.click('[data-hro-act=next]'); await p.waitForTimeout(250); await pick('gPos', 'Receptionist');
  ok('TC-18 Ganti filter mengembalikan ke halaman 1', /Halaman 1 dari/.test(await p.locator('.hro-pager').innerText()));
  await p.fill('form[data-hro=filter] input[name=q]', 'Fiktif 00'); await p.click('form[data-hro=filter] button[type=submit]'); await p.waitForTimeout(300);
  const want19 = fixture.filter(e => e.job === 'Receptionist' && e.name.includes('Fiktif 00')).length;
  ok('TC-19 Global Filter + pencarian lama berjalan bersama (AND), pilihan tetap', await countLine() === want19 && (await p.inputValue(`${G} select[name=gPos]`)) === 'Receptionist', `${await countLine()} = ${want19}`);
  await p.fill('form[data-hro=filter] input[name=q]', ''); await p.selectOption('form[data-hro=filter] select[name=st]', 'pending'); await p.click('form[data-hro=filter] button[type=submit]'); await p.waitForTimeout(300);
  ok('TC-20 Global Filter + filter Penetapan lama (AND)', await countLine() === fixture.filter(e => e.job === 'Receptionist' && !e.placement).length);
  await p.selectOption('form[data-hro=filter] select[name=st]', ''); await p.click('form[data-hro=filter] button[type=submit]'); await p.waitForTimeout(300); await pick('gPos', '');
  const special = wantP.find(j => j.includes('<b>'));
  await pick('gPos', special);
  ok('TC-21 Jabatan berkarakter khusus/HTML di-escape dan tersaring benar', await countLine() === expect('', special) && await p.locator('[data-real-online] td b:text("& HR")').count() === 0 && errors.length === 0);
  await pick('gPos', '');
  ok('TC-22 Tidak ada tombol Reset Filter pada Global Filter', !/reset/i.test(await p.locator(G).innerText()) && await p.locator(`${G} [data-action=filter-reset]`).count() === 0);

  /* TC-23 arsip demo tetap */
  await p.click('[data-arsip-show]'); await p.waitForTimeout(400);
  ok('TC-23 Arsip demo tetap bisa dibuka; setelah login hanya Global Filter data asli yang tampil (bukan mode demo)', await p.locator('.hr-arsip').count() === 1 && await p.locator('.hro-global').count() === 1 && await p.locator('[data-gf-demo-form]').count() === 0);
  await p.click('[data-arsip-hide]'); await p.waitForTimeout(400);

  /* TC-24..25 responsif */
  for (const [w, label] of [[900, 'tablet'], [390, 'mobile']]) {
    await p.setViewportSize({ width: w, height: w === 390 ? 844 : 950 }); await p.waitForTimeout(250);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`TC-${label === 'tablet' ? 24 : 25} Responsif ${label} ${w}px tanpa scroll horizontal`, sw <= w + 2, `scrollWidth ${sw}`);
    await shot(`GF-03-${label}`, label === 'mobile');
  }
  await p.setViewportSize({ width: 1440, height: 1000 }); await p.waitForTimeout(200);

  /* TC-26 keluar: filter dan pilihan hilang */
  await p.click('[data-hro-act=logout]'); await p.waitForTimeout(500);
  ok('TC-26 Keluar: Global Filter data asli dan daftar hilang, kembali ke ringkasan + login', await p.locator('form[data-hro=global]').count() === 0 && await p.locator('form[data-hro=login]').isVisible());
  /* TC-27 role lihat-saja: filter tersedia, tanpa hak tambahan */
  await login('lihat@fiktif.test', 'Awal-Fiktif-2', 'Baru-Fiktif-Kuat-2');
  ok('TC-27 Role Lihat saja: Global Filter tampil, Penempatan & Impor tetap tidak ada', await p.locator('.hro-global').count() === 1 && await p.locator('form[data-hro=place]').count() === 0 && await p.locator('form[data-hro=import]').count() === 0);
  ok('TC-28 Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-roster-global-filter-results.json'), JSON.stringify({ pass: out.filter(o => o.ok).length, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
  async function shot(n, full = false) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); } }
})();
