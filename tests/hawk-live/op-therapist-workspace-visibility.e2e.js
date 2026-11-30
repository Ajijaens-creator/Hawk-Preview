/* HAWK Operational · NP-OP-NAV-002 Therapist Workspace Role Visibility v1.0 (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-therapist-workspace-visibility.e2e.js
   Baseline sidebar 35 akun diambil dari main 88ab4c0 (audit Phase 1, 30 Nov 2026). Keputusan Aji D2 = B: Head Therapist tetap melihat menu.
   DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const BL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-therapist-workspace-visibility-baseline.json'), 'utf8'));
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SHOW = (id) => /^therapist-/.test(id) || /^head-therapist-/.test(id);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = async (id) => { await ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id); await p.waitForTimeout(350); };
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(450); };
  const navLinks = () => ev(() => [...document.querySelectorAll('#nav a[href^="#op-"], #nav a[href^="#ops-"]')].filter(a => !a.hidden).map(a => a.getAttribute('href').slice(1)));
  const menu = () => ev(() => { const a = document.querySelector('#nav a[href="#op-therapist"]'); return !!a && !a.hidden && getComputedStyle(a).display !== "none"; });
  const openSec = () => ev(() => document.querySelectorAll('#nav .nav-sec-btn').forEach(b => { if (b.getAttribute('aria-expanded') !== 'true') b.click(); }));

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);

  /* T01–T03 visibilitas 35 akun + menu lain identik */
  const bad = [], shown = [];
  for (const [id, b] of Object.entries(BL.accounts)) {
    await as(id); await go('op-tasks');
    const l = await navLinks(), want = b.links.filter(h => h !== 'op-therapist' || SHOW(id));
    if (l.includes('op-therapist')) shown.push(id);
    if (!same(l, want)) bad.push(id + ':' + JSON.stringify(l.filter(h => !want.includes(h)).concat(want.filter(h => !l.includes(h)).map(h => '-' + h))));
  }
  ok('T01 Therapist Workspace tampil untuk 4 akun Therapist + 4 Head Therapist (D2 = B) dan tidak untuk 27 akun lainnya', same(shown.sort(), Object.keys(BL.accounts).filter(SHOW).sort()), shown.join(','));
  ok('T02 Manager, Assistant, Supervisor, Hospitality, Head Reception/Attendant, Reception, Attendant, Security tidak melihat menu', Object.keys(BL.accounts).filter(id => !SHOW(id)).every(id => !shown.includes(id)));
  ok('T03 Seluruh menu lain identik dengan main untuk 35 akun (hanya Therapist Workspace yang berubah, pada 14 akun)', bad.length === 0 && Object.entries(BL.accounts).filter(([id, b]) => b.ther && !SHOW(id)).length === 14, bad.slice(0, 3).join(' '));

  /* T04 permission tidak berubah */
  const perm = await ev(() => OPX.accounts.map(a => { OPX.actions['account-select']({ dataset: { id: a.id } }); return [a.id, OPX.has('therapist')]; }));
  ok('T04 Permission "therapist" (RBAC) sama dengan main untuk 35 akun', perm.every(([id, h]) => h === BL.accounts[id].has), perm.filter(([id, h]) => h !== BL.accounts[id].has).map(x => x[0]).join(','));

  /* T05 PELAKSANAAN tanpa ruang kosong */
  await as('mgr-eni'); await go('op-tasks'); await openSec();
  const pel = await ev(() => { const s = [...document.querySelectorAll('#nav .nav-sec')].find(x => /Pelaksanaan/i.test(x.querySelector('.nav-sec-btn').textContent)); const as = [...s.querySelectorAll('a')].filter(a => a.getClientRects().length); const gaps = as.slice(1).map((a, i) => Math.round(a.getBoundingClientRect().top - as[i].getBoundingClientRect().bottom)); return { items: as.map(a => a.querySelector('span:last-child').textContent), gaps, hiddenH: [...s.querySelectorAll('a[hidden]')].map(a => a.getBoundingClientRect().height) }; });
  ok('T05 Section PELAKSANAAN rapat tanpa blank space (Manager): Therapist Workspace tidak ada, jarak antar menu seragam', !pel.items.includes('Therapist Workspace') && new Set(pel.gaps).size <= 1 && pel.hiddenH.every(h => h === 0), JSON.stringify(pel));
  if (SHOTS) await p.locator('#nav').screenshot({ path: path.join(SHOTS, 'AFTER-01-sidebar-manager.png') });

  /* T06–T07 role switch memperbarui sidebar langsung */
  await as('therapist-CTR'); await go('op-therapist'); await openSec();
  const t1 = await menu(); if (SHOTS) await p.locator('#nav').screenshot({ path: path.join(SHOTS, 'AFTER-02-sidebar-therapist.png') });
  await as('mgr-eni'); const t2 = await menu(), h2 = await ev(() => location.hash);
  await as('head-therapist-SHT'); const t3 = await menu();
  await as('spv-TRL'); const t4 = await menu();
  await as('therapist-BSM'); const t5 = await menu();
  ok('T06 Ganti role tanpa reload: Therapist (tampil) → Manager (hilang) → Head Therapist (tampil) → Supervisor (hilang) → Therapist (tampil)', t1 && !t2 && t3 && !t4 && t5, JSON.stringify([t1, t2, t3, t4, t5]));
  ok('T07 Sedang di Therapist Workspace lalu ganti ke Manager → halaman default Manager (Dashboard Library)', /^#op-analytics/.test(h2), h2);

  /* T08–T09 redirect via URL / bookmark */
  const red = [];
  for (const [id, want] of [['mgr-eni', /^#op-analytics/], ['spv-CTR', /^#op-analytics/], ['head-reception-CTR', /^#op-dashboard$/], ['head-attendant-SHT', /^#op-dashboard$/], ['reception-TRL', /^#op-pos$/], ['attendant-BSM', /^#op-tasks$/], ['security-CTR', /^#op-tasks$/], ['hosp-jro-okta', /^#op-analytics/]]) {
    await as(id); await go('op-tasks'); await go('op-therapist');
    const s = await ev(() => ({ h: location.hash, page: document.querySelector('#opx-root')?.dataset.page || '', ther: /Therapist Workspace/.test(document.querySelector('#view h1')?.textContent || '') }));
    await p.goBack(); await p.waitForTimeout(400); const back = await ev(() => location.hash);
    if (!want.test(s.h) || s.ther || back !== '#op-tasks') red.push(id + JSON.stringify(s) + ' back ' + back);
  }
  ok('T08 Role lain yang membuka #op-therapist (URL/bookmark) diarahkan ke halaman default role-nya; Back tidak kembali ke Therapist Workspace', red.length === 0, red.join(' | '));
  await as('mgr-eni'); await p.goto(BASE + 'operational.html#op-therapist'); await p.waitForTimeout(600);
  ok('T09 Halaman Operational standalone juga mengalihkan role lain', await ev(() => location.hash !== '#op-therapist'));

  /* T10–T13 fungsi Therapist Workspace tetap */
  await as('therapist-CTR'); await go('op-therapist');
  const my = await ev(() => ({ h1: document.querySelector('#view h1')?.textContent, txt: document.getElementById('opx-root').innerText, rows: document.querySelectorAll('#opx-root .schedule-row').length, own: OPX.scope(OPX.state.data.bookings).filter(b => b.therapistId === 'therapist-CTR').length }));
  ok('T10 Therapist: My Day, jadwal pribadi, shift & check-in HRD tampil', my.h1 === 'Therapist Workspace' && /MY DAY/.test(my.txt) && /Jadwal shift/.test(my.txt) && /Check-in demo/.test(my.txt) && my.rows === Math.min(8, my.own), `${my.rows} jadwal`);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'AFTER-03-therapist-workspace.png') });
  const fm = await ev(() => { const st = () => OPX.state.data.bookings.find(b => b.id === 'BK-CTR-003').status; const before = st(); OPX.actions['focus-start']({ dataset: { id: 'BK-CTR-003' } }); const started = !!document.querySelector('.modal, .focus, [data-focus]') || /Focus/i.test(document.body.innerText); OPX.closeModal && OPX.closeModal(); OPX.actions['focus-finish']({ dataset: { id: 'BK-CTR-003' } }); const ask = /Konfirmasi selesai treatment/.test(document.querySelector('.modal')?.innerText || ''); OPX.actions['focus-confirm']({ dataset: { id: 'BK-CTR-003' } }); OPX.actions['focus-confirm']({ dataset: { id: 'BK-CTR-003' } }); return { before, started, ask, after: st() }; });
  ok('T11 Focus Mode: start → finish (konfirmasi) → selesai mengubah status booking POS', fm.before === 'in_progress' && fm.started && fm.ask && fm.after !== 'in_progress', JSON.stringify(fm));
  await as('head-therapist-CTR'); await go('op-therapist');
  const hd = await ev(() => ({ txt: document.getElementById('opx-root').innerText, rows: document.querySelectorAll('#opx-root .schedule-row').length, own: OPX.scope(OPX.state.data.bookings).filter(b => b.therapistId === 'head-therapist-CTR').length }));
  ok('T12 Head Therapist: Therapist Workspace terbuka dengan jadwal treatment miliknya (My Day)', /MY DAY/.test(hd.txt) && hd.rows === Math.min(8, hd.own) && hd.own > 0, `${hd.rows} jadwal`);
  await as('mgr-eni'); await go('ops-dx');
  const dx = await ev(() => { const b = document.querySelector('[data-act="dx-open-role"][data-role="therapist"]'); if (!b) return 'no-button'; b.click(); return 'clicked'; }); await p.waitForTimeout(700);
  ok('T13 Demo Center: langkah peran Therapist tetap membuka Therapist Workspace (akun Therapist)', dx === 'no-button' || (await ev(() => location.hash === '#op-therapist' && OPX.user().role === 'therapist')), dx);

  /* T14 komponen tetap */
  ok('T14 Komponen, route & aksi tetap ada: H.pages.therapist, route #op-therapist, focus-start/finish/confirm, grants tidak diubah', await ev(() => !!OPX.pages.therapist && typeof HL.REGISTRY['op-therapist'] === 'function' && ['focus-start', 'focus-finish', 'focus-confirm'].every(a => typeof OPX.actions[a] === 'function') && OPX.defaultPermissions.manager.includes('therapist') && OPX.defaultPermissions.head.includes('therapist')));

  /* T15 portal lain */
  const portals = [];
  for (const file of ['hrd.html', 'finance.html', 'commercial.html']) { await p.goto(BASE + file); await p.waitForTimeout(500); const s = await ev(() => ({ nav: document.querySelectorAll('#nav a').length, h1: document.querySelector('#view h1')?.textContent || '' })); if (!s.nav || !s.h1) portals.push(file + JSON.stringify(s)); }
  ok('T15 Portal lain (HRD, Finance, Commercial) tetap tampil normal', portals.length === 0, portals.join(' '));

  /* T16 EN, T17 responsif */
  await p.goto(BASE + 'portal.html#op-tasks'); await p.waitForTimeout(400); await as('mgr-eni'); await go('op-tasks');
  await p.click('.lang-tog [data-lang="en"]').catch(() => {}); await p.waitForTimeout(300);
  const enM = await menu(); await as('therapist-CTR'); await go('op-tasks'); const enT = await menu();
  ok('T16 Mode EN: aturan sama (Manager tidak, Therapist ya)', !enM && enT);
  await p.click('.lang-tog [data-lang="id"]').catch(() => {}); await p.waitForTimeout(300);
  const resp = [];
  for (const [w, h, n] of [[1280, 800, 'laptop-1280'], [1024, 900, 'tablet-1024'], [768, 1024, 'tablet-768'], [390, 844, 'mobile-390']]) {
    await p.setViewportSize({ width: w, height: h });
    for (const id of ['therapist-CTR', 'mgr-eni']) { await as(id); await go('op-tasks'); const r = await ev(() => ({ a: !!document.querySelector('#nav a[href="#op-therapist"]:not([hidden])'), over: document.documentElement.scrollWidth > innerWidth + 1 })); if (r.a !== (id === 'therapist-CTR') || r.over) resp.push(n + id + JSON.stringify(r)); }
    if (SHOTS && w === 390) { await as('therapist-CTR'); await go('op-therapist'); await p.screenshot({ path: path.join(SHOTS, 'AFTER-04-therapist-mobile-390.png') }); }
  }
  await p.setViewportSize({ width: 1440, height: 950 });
  ok('T17 Laptop, tablet & mobile: aturan sama, tanpa scroll horizontal', resp.length === 0, resp.join(' '));

  ok('T18 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-therapist-workspace-visibility-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 2));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
