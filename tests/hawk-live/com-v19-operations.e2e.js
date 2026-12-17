/* HAWK Commercial · Commercial Operations = Master UI V1.9 (W1b Batch 1, Layout First).
   Checks every tab of Campaign Management (5), Digital Growth (6), Social Media (6), Content Creator (4), Branding (5)
   and Sales B2B (4): tab order + default, V1.9 layout renders (records table / board / calendar / work view), page
   actions, toolbar filters + reset, record drawer (read-only, mutations disabled, link to existing screen), Add form
   (V1.9 fields, required validation, nothing created), "Existing" links to the original screens, Data Not Available
   instead of zero for sources without data, no state change, existing routes still render, mobile 390 without page
   overflow, no console errors. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const MENUS = {
  campaign: ['Campaign Management', 'Campaign Planner|Campaign Board|Campaign Calendar|Campaign Performance|Templates'],
  digital: ['Digital Growth', 'Paid Advertising|SEO & SEM|Website Management|Online Reputation|Audience & Attribution|Research & Experiments'],
  'com-social': ['Social Media', 'Content Planning|Publishing Calendar|Social Media Analytics|KOL & Endorsement|Partnership Inquiries|Community Management'],
  studio: ['Content Creator', 'Production Board|Production Calendar|Photo & Video Projects|Review & Revision'],
  'com-branding': ['Branding', 'Design Board|Design Requests|Brand Identity|Brand Placement|Design Performance'],
  'com-sales-b2b': ['Sales B2B', 'Sales Activities|Partner Visits & Follow-up|Target & Realization|B2B Performance']
};
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + 'portal.html'); await p.evaluate(() => localStorage.clear());
  const go = async (h) => { await p.goto(BASE + 'portal.html#' + h); await p.waitForTimeout(250); };
  const texts = (sel) => p.locator(sel).allInnerTexts().then(a => a.map(s => s.trim()));
  const state = () => p.evaluate(() => JSON.stringify(window.HL.state));
  await go('campaign');
  const before = await state();

  /* ---- every menu + tab ---- */
  let tabsSeen = 0;
  for (const [menu, [title, tabs]] of Object.entries(MENUS)) {
    await go(menu);
    ok(`${title}: judul halaman`, (await p.locator('.page-head h1').innerText()).trim() === title);
    ok(`${title}: tab V1.9 urut, default tab pertama`, (await texts('.cv-tabs a')).join('|') === tabs && (await texts('.cv-tabs a.on')).join() === tabs.split('|')[0], (await texts('.cv-tabs a')).join('|'));
    const ids = await p.evaluate(() => [...document.querySelectorAll('.cv-tabs a')].map(a => a.dataset.cvtab));
    for (const id of ids) {
      await go(`${menu}?cvtab=${id}`); tabsSeen++;
      const name = (await texts('.cv-tabs a.on')).join();
      const body = await p.locator('.cvo-body').count() ? (await p.locator('.cvo-body').innerText()).trim() : '';
      const act = await texts('.page-head .actions a');
      ok(`${title} › ${name}: isi V1.9 tampil + aksi header`, body.length > 40 && act.length >= 1 && /^\+ /.test(act[act.length - 1]), `${body.length} · ${act.join('|')}`);
    }
  }
  ok('Total 30 tab Commercial Operations diperiksa', tabsSeen === 30, String(tabsSeen));

  /* ---- Campaign: planner uses existing campaign master (no duplicate) ---- */
  await go('campaign');
  const n = await p.evaluate(() => window.HL.cvOps.SRC.campaign().length);
  ok('Campaign Planner: baris = campaign master existing (tanpa duplikat)', (await p.locator('.cvo-table tbody tr').count()) === n, String(n));
  ok('Campaign Planner: link ke layar existing tersedia', (await p.locator('.cvo-subtabs a').count()) >= 1);
  await go('campaign?cvtab=board'); ok('Campaign Board: lane status tampil', (await p.locator('.cvo-board, .cvw-board').count()) >= 1);
  await go('campaign?cvtab=calendar'); ok('Campaign Calendar: grid bulan Senin–Minggu', /Mon/.test(await p.locator('.cvo-body').innerText()));
  await go('campaign?cvtab=templates'); const tpl = await p.locator('.cvo-templates a').count();
  ok('Templates: template existing tampil dan bisa dipakai', tpl >= 1, String(tpl));

  /* ---- Record drawer: read-only ---- */
  await go('campaign');
  await p.locator('.cvo-table tbody tr a.cvw-link').first().click(); await p.waitForTimeout(250);
  ok('Drawer record: terbuka dengan judul', await p.locator('.cvw-drawer h2').count() === 1);
  ok('Drawer record: Save/Change Status disabled', await p.evaluate(() => [...document.querySelectorAll('.cvw-drawer .cvw-actions button')].every(b => b.disabled)));
  ok('Drawer record: field read-only', await p.evaluate(() => [...document.querySelectorAll('.cvw-drawer input, .cvw-drawer select, .cvw-drawer textarea')].every(e => e.disabled || e.readOnly)));
  ok('Drawer record: link ke aksi existing', await p.locator('.cvw-drawer a.cvw-link').count() >= 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('Drawer record: Esc menutup', await p.locator('.cvw-drawer').count() === 0);

  /* ---- Add form: validation only, nothing created ---- */
  await go('digital?cvtab=ads&add=ads');
  ok('Form Add Ads Performance: field V1.9', (await p.locator('.cvw-drawer [data-cvo-form] .cvw-field, .cvw-drawer [data-cvo-form] label').count()) >= 10);
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Form: field wajib kosong → pesan Required', (await p.locator('.cvw-drawer .cvw-error').count()) >= 1);
  await go('campaign?add=campaign');
  await p.evaluate(() => { const f = document.querySelector('[data-cvo-form]'); [...f.querySelectorAll('[required]')].forEach(el => { if (el.tagName === 'SELECT') el.selectedIndex = Math.max(1, el.selectedIndex); else el.value = el.type === 'date' ? '2026-08-10' : 'Demo'; }); f.elements.start.value = '2026-08-20'; f.elements.end.value = '2026-08-10'; });
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Form Campaign: End sebelum Start ditolak', /End Date must follow/.test(await p.locator('.cvw-drawer').innerText()));
  await p.evaluate(() => { const f = document.querySelector('[data-cvo-form]'); f.elements.end.value = '2026-08-30'; });
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Form Campaign: valid → pesan "record tidak dibuat" (bukan sukses palsu)', /record tidak dibuat/.test(await p.locator('.cvw-form-msg').innerText()));
  ok('Form Campaign: jumlah campaign tidak bertambah', await p.evaluate(() => window.HL.cvOps.SRC.campaign().length) === n);

  /* ---- Filters ---- */
  await go('digital?cvtab=seo');
  ok('Toolbar metrik: rentang tanggal + Apply + Reset Demo Period + All Dates', /Apply/.test(await p.locator('.cvo-toolbar').innerText()) && /Reset Demo Period/.test(await p.locator('.cvo-toolbar').innerText()) && /All Dates/.test(await p.locator('.cvo-toolbar').innerText()));
  await go('campaign?q=zzzz-no-match');
  ok('Search tanpa hasil → empty state No Records Yet', /No Records Yet/.test(await p.locator('.cvo-body').innerText()));
  await go('campaign?cvtab=planner&q=zzzz');
  await p.locator('.cvo-toolbar a:has-text("Reset")').first().click(); await p.waitForTimeout(200);
  ok('Reset Filters menghapus pencarian', !/q=/.test(await p.evaluate(() => location.hash)));

  /* ---- Data Not Available (N/A ≠ 0) ---- */
  await go('com-sales-b2b?cvtab=performance');
  const b2b = await p.locator('.cvo-body').innerText();
  ok('B2B Performance: tanpa sumber → Data Not Available / No Records, tanpa angka nol palsu', /Data Not Available|No Records Yet/.test(b2b) && !/Rp\s?0\b/.test(b2b));
  await go('com-sales-b2b?cvtab=target');
  ok('Target & Realization: tidak menyimpulkan target dari aktivitas', /No target or achievement is inferred/.test(await p.locator('.cvo-body').innerText()));
  ok('Sales B2B: aksi Voucher Design Request (request ke Branding, bukan voucher master)', (await texts('.page-head .actions a')).includes('+ Voucher Design Request'));

  /* ---- Work views reuse shared Work Management ---- */
  await go('studio');
  ok('Production Board: 6 lane Work Management bersama', (await p.locator('.cvw-lane').count()) === 6);
  ok('Production Board: record Content Studio tampil sebagai work item', /CNT-/.test(await p.locator('.cvo-body').innerText()));
  await go('com-branding?cvtab=design-requests');
  ok('Design Requests: tabel request bersama', (await p.locator('.cvo-body table').count()) >= 1);

  ok('State demo tidak berubah setelah semua interaksi V1.9 (tab, drawer, form, filter)', (await state()) === before);

  /* ---- Existing routes intact (existing screens may lazily initialise their own demo state) ---- */
  for (const r of ['social?view=calendar', 'social?view=units', 'kol', 'attribution', 'studio?view=board', 'campaign?view=templates']) {
    await go(r);
    ok(`Route existing #${r} tetap render (bukan layout V1.9)`, (await p.locator('.cvo-body').count()) === 0 && (await p.locator('#view').innerText()).trim().length > 40);
  }
  await go('social?view=calendar&range=custom&start=2026-08-03&end=2026-08-06');
  ok('Social existing: tab tetap membawa rentang tanggal (G2/G3)', await p.evaluate(() => [...document.querySelectorAll('.cv-tabs a')].some(a => /start=2026-08-03/.test(a.getAttribute('href')))));


  /* ---- Mobile 390 ---- */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const r of ['campaign', 'campaign?cvtab=calendar', 'digital', 'com-social?cvtab=publishing', 'studio', 'com-branding?cvtab=identity', 'com-sales-b2b']) {
    await go(r);
    ok(`390px #${r}: tanpa scroll horizontal halaman`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  ok('Tanpa error konsol', !errors.length, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
