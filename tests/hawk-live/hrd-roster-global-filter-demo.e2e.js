/* JAENS HRD · NP-HAWK-HRD-GLOBAL-FILTER-001 mode demo: Global Filter Outlet + Position lewat pemilihan role (tanpa login HRD).
   Sumber = arsip demo sintetis sesuai cakupan role. Tidak ada data karyawan asli.
   python3 -m http.server 8811 lalu node tests/hawk-live/hrd-roster-global-filter-demo.e2e.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
const SHOTS = process.env.SHOTS;
const out = []; let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; out.push({ name, ok: !!cond, info }); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/net::ERR_/.test(m.text())) errors.push(m.text()); });
  const G = '[data-gf-demo-form]';
  const setRole = async (r) => { await p.selectOption('#role', r); await p.waitForTimeout(250); };
  const pick = async (name, v) => { await p.selectOption(`${G} select[name=${name}]`, v === '' ? { index: 0 } : { label: v }); await p.waitForTimeout(350); };
  const count = async () => { const t = await p.locator('.hr-arsip .active-filters').innerText().catch(() => ''); const m = t.match(/(\d+) orang/); return m ? Number(m[1]) : null; };
  const cells = (n) => p.locator(`.hr-arsip .tbl tbody tr td:nth-child(${n})`).allInnerTexts();
  const shot = async (n, full = false) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.evaluate(() => { document.querySelector('[data-gf-demo-form]')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); } };
  await p.goto(BASE + 'portal.html#hrd-roster'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(600);
  await setRole('hrd');

  const order = await p.locator('#view > *').evaluateAll(els => els.map(e => e.matches('[data-gf-demo-form]') ? 'GF' : e.matches('[data-real-summary]') ? 'SUMMARY' : '').filter(Boolean));
  ok('D-01 Manager HRD tanpa login: Global Filter tampil paling atas, sebelum ringkasan & kartu', order[0] === 'GF' && order[1] === 'SUMMARY', order.join(' → '));
  const labels = await p.locator(`${G} label`).evaluateAll(els => els.map(e => e.childNodes[0].textContent.trim()));
  const d0 = await p.locator(`${G} select`).evaluateAll(els => els.map(s => s.selectedOptions[0].textContent));
  ok('D-02 Dua dropdown Outlet | Position, default All Outlets / All Positions', labels.join('|') === 'Outlet|Position' && d0.join('|') === 'All Outlets|All Positions');
  ok('D-03 Ditandai mode demo (data sintetis), tanpa tombol Reset', /Mode demo/.test(await p.locator(G).innerText()) && await p.locator(`${G} button`).count() === 0);
  const k0 = await p.locator('[data-real-summary] .kpi .val').allInnerTexts();
  const oOpts = (await p.locator(`${G} select[name=outlet] option`).allInnerTexts()).slice(1);
  const pOpts = (await p.locator(`${G} select[name=position] option`).allInnerTexts()).slice(1);
  ok('D-04 Pilihan dari master demo (outlet + kantor, posisi yang terisi)', oOpts.includes('Spa Ubud') && oOpts.length >= 4 && pOpts.length >= 3, `${oOpts.length} outlet · ${pOpts.length} posisi`);
  await shot('GF-D01-manager-hrd');
  await pick('outlet', 'Spa Ubud');
  const loc = await cells(5); const n1 = await count();
  ok('D-05 Outlet = Spa Ubud: arsip demo terbuka dan hanya baris Spa Ubud', (await p.locator('.hr-arsip').count()) === 1 && n1 > 0 && loc.length > 0 && loc.every(t => t.trim() === 'Spa Ubud'), `${n1} orang`);
  ok('D-06 Fokus tetap di dropdown Outlet', await p.evaluate(() => document.activeElement?.dataset?.gfDemo === 'outlet'));
  const pAfter = (await p.locator(`${G} select[name=position] option`).allInnerTexts()).slice(1);
  ok('D-07 Tidak bertingkat: pilihan Position tetap sama', JSON.stringify(pAfter) === JSON.stringify(pOpts));
  await pick('position', 'Therapist');
  const pos = await cells(3); const n2 = await count();
  ok('D-08 Kombinasi AND Outlet + Position', n2 > 0 && n2 < n1 && pos.every(t => t.trim() === 'Therapist') && (await cells(5)).every(t => t.trim() === 'Spa Ubud'), `${n2} orang`);
  ok('D-09 Kartu ringkasan tidak berubah', JSON.stringify(await p.locator('[data-real-summary] .kpi .val').allInnerTexts()) === JSON.stringify(k0));
  ok('D-10 Filter lama arsip ikut sinkron (Outlet/Posisi)', (await p.inputValue('#filters [name=outlet]')) === 'OUT-UBD' && (await p.inputValue('#filters [name=position]')) !== '');
  await shot('GF-D02-hasil');
  await pick('outlet', 'Office Ubud');
  ok('D-11 Kombinasi kosong (Office + Therapist) → "No Data"', await p.locator('[data-gf-nodata]').isVisible() && /No Data/.test(await p.locator('[data-gf-nodata]').innerText()));
  await shot('GF-D03-no-data');
  await pick('outlet', ''); await pick('position', '');
  ok('D-12 Kembali ke All: No Data hilang, parameter filter kosong', await p.locator('[data-gf-nodata]').count() === 0 && !/[?&](outlet|position)=/.test(await p.evaluate(() => decodeURIComponent(location.hash))));

  /* RBAC demo */
  await setRole('outlet-spv'); await p.goto(BASE + 'portal.html#hrd-roster'); await p.waitForTimeout(400);
  await p.goto(BASE + 'portal.html#hrd-roster?arsip=1'); await p.waitForTimeout(400);
  const spv = (await p.locator(`${G} select[name=outlet] option`).allInnerTexts()).slice(1), spvArsip = (await p.locator('#filters [name=outlet] option').allInnerTexts()).slice(1);
  ok('D-13 Supervisor outlet: pilihan Outlet = cakupan RBAC role yang sama dengan roster demo (tidak lebih)', spv.length > 0 && JSON.stringify(spv) === JSON.stringify(spvArsip) && !spv.includes('Spa Bisma'), spv.join(', '));
  await p.goto(BASE + 'portal.html#hrd-roster?arsip=0'); await p.waitForTimeout(300);
  await setRole('therapist'); await p.waitForTimeout(300);
  const th = await p.locator(G).count() ? (await p.locator(`${G} select[name=outlet] option`).allInnerTexts()).slice(1) : [];
  ok('D-14 Therapist: tidak melihat outlet di luar dirinya', th.length <= 1, th.join(', ') || 'filter tidak tampil');
  await setRole('finance-manager'); await p.waitForTimeout(300);
  ok('D-15 Finance Manager (tanpa akses HRD): Global Filter tidak tampil', await p.locator(G).count() === 0);
  await setRole('hrd');

  /* responsif */
  for (const [w, label] of [[900, 'tablet'], [390, 'mobile']]) {
    await p.setViewportSize({ width: w, height: w === 390 ? 844 : 950 }); await p.goto(BASE + 'portal.html#hrd-roster?outlet=OUT-UBD'); await p.waitForTimeout(400);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`D-${label === 'tablet' ? 16 : 17} Responsif ${label} ${w}px tanpa scroll horizontal`, sw <= w + 2, `scrollWidth ${sw}`);
    await shot(`GF-D04-${label}`);
  }
  ok('D-18 Tanpa error console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'hrd-roster-global-filter-demo-results.json'), JSON.stringify({ pass: out.filter(o => o.ok).length, fail, out }, null, 1));
  console.log(`\n${out.length - fail} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
