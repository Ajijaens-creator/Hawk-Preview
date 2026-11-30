/* HAWK Operational · NP-HAWK-OP-CUSTOMER-SATISFACTION-001 Sembunyikan menu Customer Satisfaction (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-hide-customer-satisfaction.e2e.js
   Hanya visibilitas menu & shortcut. Baseline per akun diambil dari main d9bd36f (audit Phase 1, 29 Nov 2026). DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-satisfaction-nav-baseline.json'), 'utf8'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const ORDER11 = ['Revenue Overview', 'Profit & Loss', 'Capacity & Productivity', 'Waste & Accuracy', 'Customer Review', 'Rebooking Customer', 'Handling Complain', 'Grading FO', 'Team Competency', 'Operational Control', 'Bisnis Proses'];
const SAT = 'Customer Satisfaction';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (n) => { if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); };
  const openLib = () => ev(() => { const s = [...document.querySelectorAll('#nav .nav-sec')].find(x => /Dashboard Library/.test(x.textContent)); if (s && !s.classList.contains('open')) s.querySelector('.nav-sec-btn').click(); });
  const navDash = () => ev(() => [...document.querySelectorAll('#nav a[href^="#op-analytics-"]')].filter(a => !a.hidden && !a.closest('[hidden]')).map(a => a.textContent.trim()));
  const crumb = () => ev(() => (document.querySelector('.an-breadcrumb')?.textContent || '').replace(/\s+/g, ' ').trim());
  const satLinks = () => ev(() => [...document.querySelectorAll('a[href*="op-analytics-satisfaction"], [data-id="satisfaction"][data-act="analytics-open"], [data-id="satisfaction"][data-act="perf-source-dashboard"]')].map(x => (x.textContent || '').trim().slice(0, 40)));

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);

  /* T01 konfigurasi: hanya visibilitas */
  const cfg = await ev(() => ({ hidden: OPX.analytics.NAV_HIDDEN.slice(), defs: OPX.analytics.definitions.map(d => d.id), def: OPX.analytics.definitions.find(d => d.id === 'satisfaction'), route: typeof HL.REGISTRY['op-analytics-satisfaction'] }));
  ok('T01 A.NAV_HIDDEN memuat satisfaction; 14 definisi, urutan & judul tetap; rute tetap terdaftar', cfg.hidden.join() === 'tripadvisor,maintenance,satisfaction' && cfg.defs.length === 14 && cfg.defs[5] === 'satisfaction' && cfg.def.title === 'Customer Satisfaction & Complaints' && cfg.route === 'function', JSON.stringify(cfg.hidden));

  /* T02–T04 seluruh 35 akun: menu = baseline tanpa Customer Satisfaction; izin & URL langsung tetap */
  const navBad = [], accBad = [], dirBad = []; let hadSat = 0;
  for (const [id, b] of Object.entries(BL.accounts)) {
    await as(id); await go('op-dashboard'); await openLib();
    const nav = await navDash(); const want = b.nav.filter(n => !n.endsWith(SAT));
    if (b.nav.length !== want.length) hadSat++;
    if (nav.join('|') !== want.join('|') || nav.some(n => n.endsWith(SAT))) navBad.push(id + ':' + nav.length);
    await go('op-analytics-satisfaction');
    const d = await ev(() => ({ can: OPX.analytics.canViewDashboard('satisfaction'), crumb: (document.querySelector('.an-breadcrumb')?.textContent || '').replace(/\s+/g, ' ').trim(), charts: document.querySelectorAll('#opx-root .an-chart-card').length, cur: document.querySelectorAll('#nav a.cur[href^="#op-analytics-"]').length }));
    if (d.can !== b.direct.can) accBad.push(id);
    if (b.direct.can ? (d.crumb !== 'DASHBOARD / TIDAK DITAMPILKAN DI MENU' || d.charts !== b.direct.charts || d.cur !== 0) : (d.crumb !== '' || d.charts !== 0)) dirBad.push(id + ':' + d.crumb);
  }
  ok(`T02 ${Object.keys(BL.accounts).length} akun: menu = menu sebelumnya tanpa Customer Satisfaction (urutan relatif tetap); ${hadSat} akun yang dulu melihatnya kini tidak`, navBad.length === 0 && Object.keys(BL.accounts).length === 35 && hadSat === 15, navBad.join(' '));
  ok('T03 Izin (canViewDashboard) setiap akun sama dengan main', accBad.length === 0, accBad.join(' '));
  ok('T04 URL langsung: akun berhak tetap membuka dashboard lengkap ("TIDAK DITAMPILKAN DI MENU", tanpa menu lain tersorot); akun tanpa izin tetap ditolak; tanpa redirect', dirBad.length === 0, dirBad.join(' '));

  /* T05–T07 urutan & tanpa ruang kosong */
  await as('mgr-eni'); await go('op-analytics-revenue'); await openLib();
  const n11 = await navDash();
  ok('T05 Manager: 11 dashboard sesuai NV (Customer Review → Rebooking Customer)', n11.length === 11 && n11.every((n, i) => n.endsWith(ORDER11[i])), n11.length + ' item');
  ok('T06 Tidak ada elemen/placeholder menu Customer Satisfaction di sidebar', await ev(() => !document.querySelector('#nav a[href="#op-analytics-satisfaction"]') && ![...document.querySelectorAll('#nav .nav-sec')].find(x => /Dashboard Library/.test(x.textContent)).textContent.includes('Customer Satisfaction')));
  const gaps = await ev(() => { const a = [...document.querySelectorAll('#nav a[href^="#op-analytics-"]')].filter(x => !x.hidden).map(x => x.getBoundingClientRect()); const d = a.slice(1).map((r, i) => Math.round(r.top - a[i].top)); return [...new Set(d)]; });
  ok('T07 Jarak antar menu seragam (tanpa ruang kosong bekas menu)', gaps.length === 1, JSON.stringify(gaps));
  await go('op-analytics-reviews'); await shot('AFTER-01-sidebar-desktop');

  /* T08–T10 dashboard lain tetap */
  const rv = await ev(() => ({ cards: document.querySelectorAll('#opx-root .an-kpi').length, groups: document.querySelectorAll('#opx-root .an-kpi-groups h3, #opx-root .an-kpi-group-title').length, cur: document.querySelector('#nav a.cur')?.getAttribute('href') }));
  ok('T08 Customer Review: "05 DARI 11", 10 scorecard (CUSTOMER-REVIEW-001) tetap, menu aktif tersorot', (await crumb()) === 'DASHBOARD / 05 DARI 11' && rv.cards === 10 && rv.cur === '#op-analytics-reviews', JSON.stringify(rv));
  await go('op-analytics-retention');
  ok('T09 Rebooking Customer: "06 DARI 11", diagram tampil', (await crumb()) === 'DASHBOARD / 06 DARI 11' && (await p.locator('#opx-root .an-chart-card').count()) > 0);
  await go('op-analytics-complaints'); await shot('AFTER-02-handling-complain');
  ok('T10 Handling Complain: "07 DARI 11", diagram tampil', (await crumb()) === 'DASHBOARD / 07 DARI 11' && (await p.locator('#opx-root .an-chart-card').count()) > 0);

  /* T11 Customer Satisfaction via URL tetap lengkap */
  await go('op-analytics-satisfaction'); await shot('AFTER-03-satisfaction-direct');
  const sat = await ev(() => ({ h: document.querySelector('#opx-root h2')?.textContent, cards: [...document.querySelectorAll('#opx-root .an-kpi .an-kpi-label, #opx-root .an-kpi h3')].map(x => x.textContent.trim()).filter(Boolean).length, charts: document.querySelectorAll('#opx-root .an-chart-card').length, rows: document.querySelectorAll('#opx-root .an-detail-table tbody tr').length }));
  await p.click('#opx-root [data-act="analytics-tab"][data-id="entry"]'); await p.waitForTimeout(200);
  const entry = await ev(() => OPX.ui.analyticsTab === 'entry' && /verifikasi|Input|Catatan/i.test(document.querySelector('#opx-root').innerText));
  await ev(() => { OPX.ui.analyticsTab = 'dashboard'; });
  ok('T11 Customer Satisfaction via URL: judul, kartu, diagram, tabel dan Data & verifikasi tetap berfungsi', sat.h === 'Customer Satisfaction & Complaints' && sat.charts === BL.accounts['mgr-eni'].direct.charts && sat.rows > 0 && entry, JSON.stringify(sat));

  /* T12 tidak ada shortcut di halaman Operational, Strategis & RACE */
  await go('op-dashboard');
  const routes = await ev(() => [...new Set([...document.querySelectorAll('#nav a[href^="#op"]')].filter(a => !a.hidden).map(a => a.getAttribute('href').slice(1)))]);
  const sv = await ev(() => OPX.strategic.VIEWS.map(v => 'op-strategic-' + v.id));
  const leaks = [];
  for (const r of [...new Set(routes.concat(['op-strategic'], sv))].filter(r => r !== 'op-analytics-satisfaction')) { await go(r); const l = await satLinks(); if (l.length) leaks.push(r + ':' + l.join('/')); }
  ok(`T12 Tidak ada link/shortcut ke Customer Satisfaction di ${routes.length + sv.length} halaman Operational (Strategis, RACE, dashboard lain)`, leaks.length === 0, leaks.join(' '));
  /* NP-OP-NAV (30 Nov 2026): Dashboard Strategis disembunyikan; komponen yang disimpan diuji pada salinan halaman dengan menu dinyalakan. */
  const stratOn = async (pg, extra = (b) => b) => pg.route('**/ops-strategic.js', async route => { const r = await route.fetch(); const body = extra((await r.text()).replace('NAV_HIDDEN: true', 'NAV_HIDDEN: false')); await route.fulfill({ response: r, body }); });
  { const p4 = await ctx.newPage(); await stratOn(p4); await p4.goto(BASE + 'portal.html#op-dashboard'); await p4.waitForTimeout(500); await p4.evaluate(() => OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } })); await p4.goto(BASE + 'portal.html#op-strategic-customer'); await p4.waitForTimeout(400);
    if (SHOTS) await p4.screenshot({ path: path.join(SHOTS, 'AFTER-04-strategis-customer.png'), fullPage: true });
    ok('T13 Strategis → Customer: tombol "Buka Hospitality Case" & "Rebooking" tetap, tombol Customer Satisfaction hilang', await p4.evaluate(() => !!document.querySelector('#view a[href="#op-cases"]') && !!document.querySelector('#view a[href="#op-analytics-retention"]') && !document.querySelector('#view a[href="#op-analytics-satisfaction"]')));
    await p4.close(); }
  await go('op-race');
  const race = await ev(() => ({ rows: document.querySelectorAll('#view tbody tr').length, dash: document.querySelectorAll('#view [data-act="perf-source-dashboard"]').length, kontrak: document.querySelectorAll('#view [data-act="perf-indicator"]').length }));
  ok('T14 RACE Vegen: semua indikator & tombol Kontrak tetap; hanya 1 tombol Dashboard (indikator Satisfaction) yang hilang', race.kontrak === BL.race.kontrak && race.rows === BL.race.rows && race.dash === BL.race.dash - 1, JSON.stringify(race));

  /* T15 Ringkasan Owner: alasan kepuasan tetap tampil sebagai teks tanpa link (paksa ambang tinggi) */
  const p3 = await ctx.newPage();
  await stratOn(p3, b => b.replace('const FLAG = { sat: 95,', 'const FLAG = { sat: 101,'));
  await p3.goto(BASE + 'portal.html#op-strategic-owner'); await p3.waitForTimeout(500);
  await p3.evaluate(() => OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } })); await p3.goto(BASE + 'portal.html#op-strategic-owner'); await p3.waitForTimeout(400);
  const own = await p3.evaluate(() => ({ text: /Kepuasan di bawah 101%/.test(document.querySelector('#view').innerText), link: !!document.querySelector('#view a[href="#op-analytics-satisfaction"]') }));
  await p3.close();
  ok('T15 Ringkasan Owner: alasan "Kepuasan di bawah X%" tetap tampil, tanpa link ke Customer Satisfaction', own.text && !own.link, JSON.stringify(own));

  /* T16 Demo Center: langkah Jro Okta membuka Customer Review */
  const demo = await (await p.request.get(BASE + 'ops/ops-demo.js')).text();
  ok('T16 Demo Center DX-OP08 langkah Jro Okta diarahkan ke Customer Review, tidak ada langkah yang membuka Customer Satisfaction', /Tinjau hasil sebagai Jro Okta','hospitality','analytics','Buka Customer Review\.[^\n]*analyticsId:'reviews'/.test(demo) && !/analyticsId:'satisfaction'/.test(demo));

  /* T17 refresh, ganti role & outlet */
  await as('spv-shanti' in BL.accounts ? 'spv-shanti' : Object.keys(BL.accounts).find(k => BL.accounts[k].role === 'supervisor')); await go('op-analytics-revenue'); await p.reload(); await p.waitForTimeout(400); await openLib();
  const a1 = await navDash();
  await as('hosp-okta' in BL.accounts ? 'hosp-okta' : Object.keys(BL.accounts).find(k => BL.accounts[k].role === 'hospitality')); await go('op-analytics-revenue');
  const outs = await ev(() => [...document.querySelectorAll('#outlet-select option')].map(o => o.value).filter(Boolean));
  const sel = await p.$('#outlet-select');
  if (sel && outs[1]) { await sel.selectOption(outs[1]); await p.waitForTimeout(300); } const switched = await ev(() => document.querySelector("#outlet-select")?.value);
  await openLib(); const a2 = await navDash();
  ok('T17 Setelah refresh, ganti role dan ganti outlet: menu tetap tersembunyi', a1.length > 0 && a2.length > 0 && ![...a1, ...a2].some(n => n.endsWith(SAT)), a1.length + "/" + a2.length + " outlet=" + switched);

  /* T18 hitungan portal */
  ok('T18 Kartu portal Operational menghitung 11 dashboard di menu', await ev(() => HL.PORTALS.Operational.items.filter(i => /op-analytics-/.test(i[0]) && i[3] !== 'hidden').length === 11));

  /* T19 responsive */
  await as('mgr-eni'); const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [820, 1100, 'tablet-820'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-reviews'); await openLib();
    const r = await ev(() => ({ sat: !!document.querySelector('#nav a[href="#op-analytics-satisfaction"]'), crumb: (document.querySelector('.an-breadcrumb')?.textContent || '').replace(/\s+/g, ' ').trim(), over: document.documentElement.scrollWidth > innerWidth + 1 }));
    if (r.sat || r.crumb !== 'DASHBOARD / 05 DARI 11' || r.over) resp.push(n + ':' + JSON.stringify(r));
    if (w === 390) { await ev(() => document.querySelector('[data-act="nav-toggle"], .nav-toggle, #navToggle')?.click()); await p.waitForTimeout(250); await shot('AFTER-05-mobile-390'); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T19 Laptop, tablet dan mobile: menu tersembunyi, counter 05 DARI 11, tanpa scroll horizontal', resp.length === 0, resp.join(' '));

  /* T20 reaktivasi */
  const p2 = await ctx.newPage();
  await p2.route('**/ops/ops-analytics-data.js', async route => { const r = await route.fetch(); const body = (await r.text()).replace("A.NAV_HIDDEN=['tripadvisor','maintenance','satisfaction'];", "A.NAV_HIDDEN=['tripadvisor','maintenance'];"); await route.fulfill({ response: r, body }); });
  await p2.goto(BASE + 'portal.html#op-analytics-satisfaction'); await p2.waitForTimeout(500);
  await p2.evaluate(() => OPX.actions['account-select']({ dataset: { id: 'mgr-eni' } })); await p2.goto(BASE + 'portal.html#op-analytics-satisfaction'); await p2.waitForTimeout(400);
  const re = await p2.evaluate(() => ({ nav: [...document.querySelectorAll('#nav a[href^="#op-analytics-"]')].filter(a => !a.hidden).map(a => a.getAttribute('href').slice(14)), crumb: (document.querySelector('.an-breadcrumb')?.textContent || '').replace(/\s+/g, ' ').trim() }));
  await p2.close();
  ok('T20 Reaktivasi (hapus satisfaction dari NAV_HIDDEN): 12 menu kembali, Customer Satisfaction di posisi 06 DARI 12', re.nav.length === 12 && re.nav[5] === 'satisfaction' && re.crumb === 'DASHBOARD / 06 DARI 12', re.crumb);

  ok('T21 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-hide-customer-satisfaction-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
