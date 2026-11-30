/* HAWK Operational · NP-OP-NAV Hide Dashboard Strategis v1.0 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-hide-dashboard-strategis.e2e.js
   Baseline sidebar 35 akun diambil dari main 77c934a (audit Phase 1, 30 Nov 2026). DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-hide-dashboard-strategis-baseline.json'), 'utf8'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NAVS = ['Ringkasan Strategis', 'X-score Performa Tim', 'Kapasitas & Terapis', 'Customer Focus', 'HPP & Profitabilitas', 'Kesehatan Keuangan'];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r, page = 'portal.html') => { await p.goto(BASE + page + '#' + r); await p.waitForTimeout(450); };
  const navLinks = () => ev(() => [...document.querySelectorAll('#nav a[href^="#op-"], #nav a[href^="#ops-"]')].filter(a => !a.hidden).map(a => a.getAttribute('href').slice(1)));
  const openAll = () => ev(() => { document.querySelectorAll('#nav .nav-sec-btn, #nav .nav-tog').forEach(b => { if (b.getAttribute('aria-expanded') !== 'true') b.click(); }); });

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await as('mgr-eni'); await go('op-analytics-revenue'); await openAll(); await p.waitForTimeout(200);

  /* T01–T05 sidebar Manager */
  const nav = await ev(() => document.querySelector('#nav').innerText.split('\n').map(x => x.trim()).filter(Boolean));
  ok('T01 Parent menu "Dashboard Strategis" tidak tampil', !nav.includes('Dashboard Strategis') && !(await ev(() => !!document.querySelector('#nav a[href="#op-strategic"]'))));
  ok('T02 Keenam submenu tidak tampil (Ringkasan Strategis, X-score Performa Tim, Kapasitas & Terapis, Customer Focus, HPP & Profitabilitas, Kesehatan Keuangan)', NAVS.every(n => !nav.includes(n)) && (await ev(() => document.querySelectorAll('#nav a[href^="#op-strategic"]').length)) === 0, NAVS.filter(n => nav.includes(n)).join(', '));
  const lib = await ev(() => { const s = [...document.querySelectorAll('#nav .nav-sec')].find(x => /Dashboard Library/i.test(x.querySelector('.nav-sec-btn').textContent)); const kids = [...s.querySelectorAll('.nav-grp-kids a')]; return { items: kids.map(a => a.querySelector('span:last-child').textContent.trim()), grp: s.querySelectorAll('.nav-grp').length, emptyKids: [...document.querySelectorAll('#nav .nav-grp-kids')].filter(k => !k.children.length).length, emptySec: [...document.querySelectorAll('#nav .nav-sec')].filter(x => !x.querySelector('a')).length }; });
  ok('T03 Dashboard Library berakhir di "Bisnis Proses"; tanpa grup, separator atau kontainer kosong', lib.items[lib.items.length - 1] === 'Bisnis Proses' && lib.grp === 0 && lib.emptyKids === 0 && lib.emptySec === 0, `${lib.items.length} item · terakhir ${lib.items[lib.items.length - 1]}`);
  const gap = await ev(() => { const s = [...document.querySelectorAll('#nav .nav-sec')].find(x => /Dashboard Library/i.test(x.textContent)); const last = [...s.querySelectorAll('a')].pop().getBoundingClientRect(), next = s.nextElementSibling?.getBoundingClientRect(), box = s.getBoundingClientRect(); return { tail: Math.round(box.bottom - last.bottom), next: next ? Math.round(next.top - box.bottom) : null }; });
  ok('T04 Tidak ada ruang kosong di bawah Bisnis Proses (jarak ke seksi berikutnya ≤ spacing normal)', gap.tail <= 16, JSON.stringify(gap));
  if (SHOTS) { await p.locator('#nav').screenshot({ path: path.join(SHOTS, 'AFTER-01-sidebar-manager.png') }); }

  /* T05 35 akun: 0 item strategis; menu lain identik dengan main */
  const accBad = [], counts = {};
  for (const [id, b] of Object.entries(BL.accounts)) {
    await as(id); await go('op-dashboard');
    const l = await navLinks(); const expect = b.links.filter(h => !h.startsWith('op-strategic') && (h !== 'op-therapist' || /^(head-)?therapist-/.test(id))); /* NP-OP-NAV-002: Therapist Workspace hanya untuk Therapist + Head Therapist */
    counts[b.role] = (counts[b.role] || 0) + (b.strategic.length ? 1 : 0);
    if (l.some(h => h.startsWith('op-strategic')) || !same(l, expect)) accBad.push(id + ':' + JSON.stringify(l.filter(h => !expect.includes(h)).concat(expect.filter(h => !l.includes(h)))));
  }
  ok(`T05 35 akun: 0 menu Dashboard Strategis (sebelumnya terlihat oleh ${Object.values(counts).reduce((a, x) => a + x, 0)} akun); seluruh menu lain identik dengan main`, accBad.length === 0, accBad.slice(0, 3).join(' '));

  /* T06 permission & RBAC tidak berubah */
  const perm = await ev(() => OPX.accounts.map(a => { OPX.actions['account-select']({ dataset: { id: a.id } }); return [a.id, OPX.has('strategic'), OPX.strategic.visibleViews().map(v => v.id)]; }));
  ok('T06 Permission "strategic" dan akses per tampilan sama dengan main (RBAC tidak diubah)', perm.every(([id, has, vv]) => same(vv, BL.accounts[id].canAny)), perm.filter(([id, , vv]) => !same(vv, BL.accounts[id].canAny)).map(x => x[0]).join(','));

  /* T07–T09 redirect */
  await as('mgr-eni');
  const routes = ['op-strategic', ...(await ev(() => OPX.strategic.VIEWS.map(v => 'op-strategic-' + v.id)))];
  const red = [];
  for (const r of routes) {
    await go('op-analytics-revenue'); await go(r);
    const s = await ev(() => ({ hash: location.hash, h1: document.querySelector('#view h1')?.textContent, strat: !!document.querySelector('#opx-root[data-page="strategic"]') }));
    await p.goBack(); await p.waitForTimeout(400); const back = await ev(() => location.hash);
    if (s.hash !== '#op-dashboard' || s.h1 !== 'Operational Command Center' || s.strat || back !== '#op-analytics-revenue') red.push(r + ':' + JSON.stringify(s) + ' back ' + back);
  }
  ok('T07 Ketujuh rute Dashboard Strategis (bookmark/URL langsung) dialihkan ke Command Center; Back tidak kembali ke halaman tersembunyi', red.length === 0, red.join(' | '));
  await go('op-strategic-owner', 'operational.html');
  ok('T08 Halaman Operational standalone (operational.html) juga mengalihkan ke Command Center', await ev(() => location.hash === '#op-dashboard' && !document.querySelector('#opx-root[data-page="strategic"]')));
  await go('op-strategic-finance'); await p.reload(); await p.waitForTimeout(500);
  ok('T09 Halaman strategis yang sedang aktif (muat ulang) tetap berakhir di Command Center', await ev(() => location.hash === '#op-dashboard'));
  const red2 = [];
  for (const id of ['head-therapist-CTR', 'reception-SHT', 'security-BSM', 'spv-TRL', 'hosp-jro-okta']) { await as(id); await go('op-strategic-xscore'); const s = await ev(() => ({ hash: location.hash, can: OPX.allowed('dashboard'), denied: !!document.querySelector('.opx-denied') })); if (s.hash !== (s.can ? '#op-dashboard' : s.hash) || s.denied || s.hash.startsWith('#op-strategic')) red2.push(id + JSON.stringify(s)); }
  ok('T10 Peran lain (Supervisor, Hospitality, Head, Reception, Security) juga dialihkan ke halaman default yang tersedia', red2.length === 0, red2.join(' '));

  /* T11 komponen tetap ada di codebase */
  await as('mgr-eni');
  const keep = await ev(() => ({ page: !!OPX.pages.strategic && typeof OPX.pages.strategic.render === 'function', views: OPX.strategic.VIEWS.map(v => v.nav), reg: ['op-strategic', ...OPX.strategic.VIEWS.map(v => 'op-strategic-' + v.id)].every(r => typeof HL.REGISTRY[r] === 'function'), flag: OPX.strategic.NAV_HIDDEN }));
  ok('T11 Komponen tetap tersedia: H.pages.strategic, 6 tampilan, 7 rute terdaftar; hanya flag NAV_HIDDEN = true', keep.page && same(keep.views, NAVS) && keep.reg && keep.flag === true, JSON.stringify(keep));
  const render = await ev(() => { const keepF = OPX.strategic.NAV_HIDDEN; const res = []; try { for (const v of OPX.strategic.VIEWS) { OPX.ui.strategicId = v.id; const h = OPX.pages.strategic.render(); res.push(v.id + ':' + (h.length > 500 && !/NaN|undefined/.test(h))); } OPX.ui.strategicId = null; res.push('overview:' + (OPX.pages.strategic.render().length > 200)); } finally { OPX.strategic.NAV_HIDDEN = keepF; } return res; });
  ok('T12 Keenam tampilan + ikhtisar masih dapat dirender dari kode (tanpa NaN/undefined)', render.every(x => x.endsWith(':true')), render.join(' '));

  /* T13 Peta layar */
  await go('screens');
  ok('T13 Peta layar tidak lagi memuat baris Dashboard Strategis; workspace Operational lain tetap', await ev(() => !HL.SCREENS.some(s => s[3] === 'op-strategic') && HL.SCREENS.filter(s => s[2] === 'Operational OP').length === 17 && !/Dashboard Strategis/.test(document.querySelector('#view').innerText)));

  /* T14 semua menu lain tetap berfungsi (Manager) */
  await go('op-dashboard');
  const all = await navLinks(); const broken = [];
  for (const r of all) { await go(r); const s = await ev(() => ({ hash: location.hash, h1: document.querySelector('#view h1')?.textContent || '', denied: !!document.querySelector('.opx-denied'), nan: /\bNaN\b/.test(document.querySelector('#view')?.innerText || '') })); if (s.hash !== '#' + r || !s.h1 || s.denied || s.nan) broken.push(r + JSON.stringify(s)); }
  ok(`T14 ${all.length} menu Operational lain tetap terbuka (Manager)`, broken.length === 0 && all.length === BL.accounts['mgr-eni'].links.length - 7 - 1 /* NP-OP-NAV-002: tanpa Therapist Workspace */, broken.slice(0, 3).join(' '));

  /* T15 portal lain tidak terpengaruh */
  const portals = [];
  for (const [file, route] of [['hrd.html', ''], ['finance.html', ''], ['commercial.html', ''], ['portal.html', 'hrd'], ['portal.html', 'commercial']]) { await p.goto(BASE + file + (route ? '#' + route : '')); await p.waitForTimeout(500); const s = await ev(() => ({ nav: document.querySelectorAll('#nav a').length, strat: /Dashboard Strategis/.test(document.querySelector('#nav')?.innerText || ''), h1: document.querySelector('#view h1')?.textContent || '' })); if (!s.nav || s.strat || !s.h1) portals.push(file + route + JSON.stringify(s)); }
  ok('T15 Portal lain (HRD, Finance, Commercial) tetap tampil normal', portals.length === 0, portals.join(' '));

  /* T16 EN, T17 responsive */
  await go('op-analytics-revenue');
  await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300); await openAll();
  ok('T16 Mode EN: tidak ada menu strategis', await ev(() => document.querySelectorAll('#nav a[href^="#op-strategic"]').length === 0 && !/Strategic|Strategis/.test(document.querySelector('#nav').innerText)));
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h }); await go('op-analytics-revenue');
    await ev(() => { const m = document.querySelector('.menu-btn, #menu-toggle, [data-act="mobile-menu"], .nav-toggle'); if (m && innerWidth < 900) m.click(); }); await p.waitForTimeout(250); await openAll(); await p.waitForTimeout(150);
    const r = await ev(() => ({ strat: document.querySelectorAll('#nav a[href^="#op-strategic"]').length, txt: /Dashboard Strategis/.test(document.querySelector('#nav').innerText), over: document.documentElement.scrollWidth > innerWidth + 1 }));
    if (r.strat || r.txt || r.over) resp.push(n + JSON.stringify(r));
    if (SHOTS && w === 390) await p.screenshot({ path: path.join(SHOTS, 'AFTER-02-mobile-390.png') });
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T17 Laptop, tablet & mobile: menu tersembunyi, tanpa scroll horizontal', resp.length === 0, resp.join(' '));

  ok('T18 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-hide-dashboard-strategis-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
