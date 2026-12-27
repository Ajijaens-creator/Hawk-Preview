/* HAWK Operational · NP-HAWK-OP-DASHBOARD-003 Rename D13 "Grooming Karyawan" → "Operational Control" (Playwright)
   python3 -m http.server 8811   lalu   BASE=http://localhost:8811/hawk-live/ node tests/hawk-live/op-rename-operational-control.e2e.js
   Hanya label. Nilai baseline D13 diambil dari main 755b6da (audit Phase 1, 29 Nov 2026). DATA DEMO / SIMULASI. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
const NAME = 'Operational Control';
const DESC = 'Pelaksanaan pemeriksaan grooming dan hasil kepatuhan per outlet.';
const OTHERS = { revenue: ['Revenue Overview', 'Revenue Overview'], pnl: ['Profit & Loss', 'Profit & Loss'], competency: [null, 'Team Competency'], process: [null, 'Bisnis Proses'], grading: [null, 'Grading FO'] };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (n) => { if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const ev = (fn, arg) => p.evaluate(fn, arg);
  const as = (id) => ev(i => OPX.actions['account-select']({ dataset: { id: i } }), id);
  const go = async (r) => { await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(300); };
  const openLib = () => ev(() => { const s = [...document.querySelectorAll('#nav .nav-sec')].find(x => /Dashboard Library/.test(x.textContent)); if (s && !s.classList.contains('open')) s.querySelector('.nav-sec-btn').click(); });
  const page = () => ev(() => ({ label: document.querySelector('#nav a[href="#op-analytics-grooming"]')?.lastChild.textContent.trim(), h1: document.querySelector('#view h1')?.textContent, desc: document.querySelector('.page-head p')?.textContent.trim(), crumb: (document.querySelector('.an-breadcrumb')?.textContent || '').replace(/\s+/g, ' ').trim(), tab: document.title, cur: document.querySelector('#nav a.cur')?.getAttribute('href') }));

  await go('op-dashboard'); await ev(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);

  /* T01 identitas tetap */
  const d = await ev(() => { const x = OPX.analytics.definitions.find(d => d.id === 'grooming'); return { i: OPX.analytics.definitions.indexOf(x), id: x.id, group: x.group, title: x.title, nav: x.navLabel, desc: x.description, route: typeof HL.REGISTRY['op-analytics-grooming'] === 'function', hidden: OPX.analytics.NAV_HIDDEN.slice() }; });
  ok('T01 D13 tetap: id grooming, posisi definisi 13, grup data grooming, rute terdaftar', d.i === 12 && d.id === 'grooming' && d.group === 'grooming' && d.route, JSON.stringify(d));
  ok('T02 title & navLabel = "Operational Control"; deskripsi tidak berubah', d.title === NAME && d.nav === NAME && d.desc === DESC);

  /* T03–T07 Manager desktop ID */
  await as('mgr-eni'); await go('op-analytics-grooming'); await openLib(); await p.waitForTimeout(150);
  const m = await page();
  ok('T03 Sidebar "Operational Control" dan judul halaman "Operational Control"', m.label === NAME && m.h1 === NAME, `${m.label} · ${m.h1}`);
  ok('T04 Deskripsi halaman tetap persis', m.desc === DESC, m.desc);
  ok('T05 Counter "DASHBOARD / 10 DARI 11" (Customer Satisfaction disembunyikan, NP-HAWK-OP-CUSTOMER-SATISFACTION-001) dan menu aktif tersorot', m.crumb === 'DASHBOARD / 10 DARI 11' && m.cur === '#op-analytics-grooming', m.crumb);
  const order = await ev(() => [...document.querySelectorAll('#nav a[href^="#op-analytics-"]')].filter(a => !a.hidden).map(a => a.getAttribute('href').slice(14)));
  ok('T06 Posisi menu tetap antara Team Competency dan Bisnis Proses; D09/D10 tetap tersembunyi', order[order.indexOf('grooming') - 1] === 'competency' && order[order.indexOf('grooming') + 1] === 'process' && order.length === 11 && !order.includes('tripadvisor') && !order.includes('maintenance') && d.hidden.join() === 'tripadvisor,maintenance,satisfaction', order.join(','));
  ok('T07 Judul tab browser mengikuti judul halaman (D2)', m.tab === 'HAWK ERP · ' + NAME, m.tab);
  await shot('AFTER-01-desktop-ID');

  /* T08 nilai D13 sama dengan baseline main */
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'op-d13-baseline.json'), 'utf8'));
  const now = await ev(() => { const m = OPX.analytics.model('grooming'); return { cards: m.cards.map(c => [c.key, c.value]), charts: m.charts.map(c => [c.id, c.title, JSON.stringify(c.series.map(s => s.values))]), verified: m.verifiedCount }; });
  /* NP-HAWK-OP-DASHBOARD-019 (25 Des 2026): Diagram 03 sengaja diganti SHIFT CHECKLIST EXECUTION RATE (diuji di op-shift-execution-rate); kartu & Diagram 01/02 tetap dibandingkan dengan baseline. */
  const same0 = (a, b) => JSON.stringify(a) === JSON.stringify(b); const keep = x => ({ ...x, cards: [], charts: [] }); /* NP-022 (26 Des 2026): 4 kartu diganti OPENING/CLOSING SHIFT EXECUTION (diuji di op-shift-scorecards) */ /* NP-021 (26 Des 2026): Diagram 01 diganti SHIFT CHECKLIST EXECUTION TREND BY OUTLET (diuji di op-shift-execution-trend) */ /* NP-020 (26 Des 2026): Diagram 02 diganti SHIFT CHECKLIST EXECUTION BY OUTLET (diuji di op-shift-execution-outlet) */
  ok('T08 Kartu, Diagram 01/02 dan nilai D13 identik dengan baseline (filter & data sama); Diagram 03 = Shift Checklist Execution Rate', JSON.stringify(keep(now)) === JSON.stringify(keep(base)) && same0(now.cards.map(c => c[0]), ['opening-execution', 'closing-execution']) && now.charts[0][0] === 'shift-execution-trend' && now.charts[1][0] === 'shift-execution-outlet' && now.charts[2][0] === 'shift-execution-rate', `${now.cards.length} kartu, ${now.charts.length} diagram, ${now.verified} data`);

  /* T09 interaksi tetap */
  await p.click('#opx-root [data-act="analytics-detail"] >> nth=0'); await p.waitForTimeout(200);
  const det = await ev(() => !!document.querySelector('.modal') && !/NaN|undefined/.test(document.querySelector('.modal').innerText)); await ev(() => OPX.closeModal && OPX.closeModal());
  /* NP-HAWK-OP-DASHBOARD-020/021: Insight dihapus dari Diagram 01–03 D13, jadi D13 tidak lagi punya tombol insight (insight dashboard lain diuji di op-shift-execution-trend T37). */
  const ins = await ev(() => document.querySelectorAll('#opx-root [data-act="analytics-insight"]').length === 0);
  await p.click('#opx-root [data-act="analytics-source"] >> nth=0'); await p.waitForTimeout(200);
  const src = await ev(() => document.querySelector('.modal')?.innerText.split('\n')[0] || ''); await ev(() => OPX.closeModal && OPX.closeModal());
  await p.click('#opx-root [data-act="analytics-tab"][data-id="entry"]'); await p.waitForTimeout(200);
  const entry = await ev(() => OPX.ui.analyticsTab === 'entry' && /verifikasi|Input|Catatan/i.test(document.querySelector('#opx-root').innerText));
  await ev(() => { OPX.ui.analyticsTab = 'dashboard'; OPX.render(); });
  await ev(() => { const f = document.querySelector('form[data-form="analytics-filter"]'); f.from.value = '2026-01-01'; f.to.value = '2026-10-31'; f.requestSubmit(); }); await p.waitForTimeout(250);
  const per = await ev(() => OPX.ui.analyticsFrom === '2026-01-01' && OPX.analytics.model('grooming').verifiedCount > 0);
  await ev(() => { OPX.state.outletId = 'CTR'; OPX.save(); OPX.render(); }); await p.waitForTimeout(200);
  const outl = await ev(() => OPX.analytics.records('grooming').every(r => r.outlet === 'CTR'));
  await ev(() => { OPX.state.outletId = 'all'; OPX.ui.analyticsFrom = '2026-10-01'; OPX.ui.analyticsTo = '2026-10-31'; OPX.save(); OPX.render(); });
  ok('T09 Detail, Insight, Data & verifikasi, filter periode dan outlet tetap berfungsi', det && ins && entry && per && outl, JSON.stringify({ det, ins, entry, per, outl }));
  ok('T10 Judul modal sumber data memakai nama baru (konsisten, D1)', /Sumber data · Operational Control/.test(src), src);

  /* T11 mode EN */
  await p.click('.lang-tog [data-lang=en]'); await p.waitForTimeout(300);
  const en = await page();
  ok('T11 Mode EN: sidebar & judul "Operational Control", deskripsi tidak berubah', en.label === NAME && en.h1 === NAME && en.desc === DESC, `${en.label} · ${en.h1}`);
  await shot('AFTER-02-desktop-EN');
  await p.click('.lang-tog [data-lang=id]'); await p.waitForTimeout(300);

  /* T12 semua akun */
  const accts = await ev(() => OPX.accounts.map(a => a.id)); const badR = [];
  for (const a of accts) {
    await as(a); await go('op-analytics-grooming'); const r = await page();
    const can = await ev(() => OPX.analytics.canViewDashboard('grooming'));
    if (!can || r.label !== NAME || r.h1 !== NAME || r.desc !== DESC) badR.push(a + ':' + JSON.stringify(r));
  }
  ok(`T12 ${accts.length} akun demo (semua role) tetap punya akses dan melihat "Operational Control"`, badR.length === 0, badR.slice(0, 2).join(' | '));

  /* T13 label & judul dashboard lain tidak berubah */
  await as('mgr-eni'); const oth = [];
  for (const [id, [h1, label]] of Object.entries(OTHERS)) { await go('op-analytics-' + id); const r = await ev((i) => ({ label: document.querySelector(`#nav a[href="#op-analytics-${i}"]`)?.lastChild.textContent.trim(), h1: document.querySelector('#view h1')?.textContent }), id); if (r.label !== label || (h1 && r.h1 !== h1)) oth.push(id + JSON.stringify(r)); }
  const titles = await ev(() => OPX.analytics.definitions.filter(d => d.id !== 'grooming').map(d => d.title).join('|'));
  ok('T13 Label & judul dashboard lain tidak berubah; tidak ada "Operational Control" lain', oth.length === 0 && !titles.includes(NAME), oth.join(' | '));
  await go('op-strategic');
  ok('T14 Komponen Dashboard Strategis tetap ada di kode; menu disembunyikan dan rute dialihkan ke Command Center (NP-OP-NAV)', await ev(() => !document.querySelector('#nav a[href="#op-strategic"]') && !!OPX.pages.strategic && OPX.strategic.VIEWS.length === 6 && location.hash === '#op-dashboard'));

  /* T15 mobile */
  await p.setViewportSize({ width: 390, height: 844 }); await go('op-analytics-grooming');
  const mob = await ev(() => { const h = document.querySelector('#view h1'); return { t: h.textContent, clip: h.scrollWidth > h.clientWidth + 1, over: document.documentElement.scrollWidth > window.innerWidth + 1 }; });
  ok('T15 Mobile 390px: judul tidak terpotong, tanpa scroll horizontal', mob.t === NAME && !mob.clip && !mob.over, JSON.stringify(mob));
  await shot('AFTER-03-mobile');

  ok('T16 Tidak ada error konsol/JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'op-rename-operational-control-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: out.length - fail, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
