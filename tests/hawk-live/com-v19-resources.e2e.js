/* HAWK Commercial · Resources = Master UI V1.9 (W1b Batch 3, Layout First).
   Asset Library (7 tabs) and Settings (4 tabs): tab order + default, asset records read from existing Content Studio
   assets, brand messages, campaign templates and versioned work items (no new asset master), grid/list switch,
   status/brand/search/archived filters, empty state, asset drawer with version history and disabled actions,
   Add Reference validate-only form with duplicate check (nothing created/uploaded), Settings reference directory,
   workflow rules, demo identity, the nine system state presentations, existing screens intact, no state change,
   no Under Development placeholder left in any Commercial menu, 390px without page overflow, no console errors. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const MENUS = {
  'com-asset-library': ['Asset Library', 'All Assets|Brand Assets|Photo Library|Video Library|Design Assets|Templates & References|Message Library', 'Find, review and reuse shared assets and references.'],
  'com-settings': ['Settings', 'Master References|Workflow Configuration|User & Access Information|System States', 'Reference information, preferences and system behavior.']
};
const STATES = ['Empty', 'No Results', 'Loading', 'Validation Error', 'Permission Denied', 'Data Unavailable', 'Success', 'Connection Error', 'Unsaved Changes'];
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + 'portal.html'); await p.evaluate(() => localStorage.clear());
  const go = async (h) => { await p.goto(BASE + 'portal.html#' + h); await p.waitForTimeout(250); };
  const texts = (sel) => p.locator(sel).allInnerTexts().then(a => a.map(s => s.trim()));
  const body = () => p.locator('.cvo-body').innerText();
  const state = () => p.evaluate(() => JSON.stringify(window.HL.state));
  await go('commercial'); await go('com-asset-library');
  const before = await state();

  let seen = 0;
  for (const [menu, [title, tabs, purpose]] of Object.entries(MENUS)) {
    await go(menu);
    ok(`${title}: judul + deskripsi V1.9`, (await p.locator('.page-head h1').innerText()).trim() === title && (await p.locator('.page-head p').first().innerText()).trim() === purpose);
    ok(`${title}: tab V1.9 urut, default tab pertama`, (await texts('.cv-tabs a')).join('|') === tabs && (await texts('.cv-tabs a.on')).join() === tabs.split('|')[0], (await texts('.cv-tabs a')).join('|'));
    const ids = await p.evaluate(() => [...document.querySelectorAll('.cv-tabs a')].map(a => a.dataset.cvtab));
    for (const id of ids) {
      await go(`${menu}?cvtab=${id}`); seen++;
      const t = (await texts('.cv-tabs a.on')).join();
      ok(`${title} › ${t}: isi V1.9 tanpa Under Development`, (await body()).length > 60 && (await p.locator('.cv-underdev').count()) === 0);
    }
  }
  ok('Total 11 tab Resources diperiksa', seen === 11, String(seen));

  /* ---- Asset Library ---- */
  await go('com-asset-library');
  const labels = await texts('.cvo-stats .cvw-stat-label');
  ok('All Assets: 4 kartu V1.9', labels.join('|') === 'Available Assets|Approved Outputs|Awaiting Review|Raw & References', labels.join('|'));
  ok('All Assets: grid kartu tampil + kartu ber-ID aset Content Studio existing', (await p.locator('.cvr-grid .cvr-card').count()) > 5 && /AST-001/.test(await body()));
  ok('All Assets: pesan brand + template kampanye ikut dari sumber existing (tanpa master baru)', /MSG-001/.test(await body()) && (await p.locator('.cvr-card:has-text("Templates & References")').count()) > 0);
  ok('Tombol header "+ Add Reference"', (await p.locator('.page-head a:has-text("Add Reference")').count()) === 1);
  await p.locator('.cvo-toolbar a:has-text("List View")').click(); await p.waitForTimeout(250);
  ok('List View: tabel dengan kolom Asset/Category/Owner/Status/Version', /lv=list/.test(await p.evaluate(() => location.hash)) && (await texts('.cvo-body thead th')).join('|') === 'Asset|Category|Owner|Status|Version');
  await p.locator('.cvo-toolbar a:has-text("Grid View")').click(); await p.waitForTimeout(250);
  ok('Grid View kembali', (await p.locator('.cvr-grid').count()) === 1);
  await p.selectOption('.cvo-toolbar select[name=st]', 'Approved'); await p.waitForTimeout(300);
  ok('Filter status Approved → hanya Approved', (await p.locator('.cvr-card').count()) > 0 && (await texts('.cvr-card .cvw-tags')).every(s => /Approved/.test(s)));
  await go('com-asset-library?q=zzzz');
  ok('Pencarian tanpa hasil → empty state + Clear Filters', /No assets found/.test(await body()) && (await p.locator('.cvo-body a:has-text("Clear Filters")').count()) === 1);
  await go('com-asset-library?cvtab=photo');
  ok('Photo Library tanpa record → empty state jujur (bukan data palsu)', /No asset of this category is recorded/.test(await body()));
  await go('com-asset-library?cvtab=messages');
  ok('Message Library: hanya kategori Message Library', (await p.locator('.cvr-card').count()) > 0 && (await texts('.cvr-thumb span')).every(s => s === 'Message Library'));
  await go('com-asset-library?cvtab=video');
  ok('Video Library: aset format Reels/Video', (await p.locator('.cvr-card').count()) > 0);

  /* drawer */
  await go('com-asset-library');
  await p.locator('.cvr-card').first().click(); await p.waitForTimeout(250);
  ok('Drawer aset: Owner / Source Reference / Source Work', (await p.locator('.cvw-drawer').count()) === 1 && /Source Reference/.test(await p.locator('.cvw-drawer').innerText()) && /Source Work/.test(await p.locator('.cvw-drawer').innerText()));
  ok('Drawer aset: Reuse / Edit / Archive disabled', await p.evaluate(() => { const bs = [...document.querySelectorAll('.cvw-drawer .cvw-actions button')]; return bs.length === 3 && bs.every(x => x.disabled); }));
  await go('com-asset-library?rec=NOPE');
  ok('Drawer aset tidak dikenal → Asset Not Found', /Asset Not Found/.test(await p.locator('.cvw-drawer').innerText()));
  await go('com-asset-library?rec=AST-001');
  ok('Drawer AST-001: version history + link ke layar existing Content Studio', /AST-001/.test(await p.locator('.cvw-drawer').innerText()) && (await p.locator('.cvw-drawer a[href^="#studio"]').count()) >= 1);

  /* add reference form */
  await go('com-asset-library?add=ref');
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Add Reference: field wajib divalidasi', (await p.locator('.cvw-drawer .cvw-error').count()) === 2 && /required/.test(await p.locator('.cvw-form-msg').innerText()));
  const dup = await p.evaluate(() => CX.TEMPLATES[0].objective);
  await p.fill('.cvw-drawer [name=title]', 'Test reference'); await p.fill('.cvw-drawer [name=reference]', dup);
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Add Reference: referensi duplikat ditolak', /already exists/.test(await p.locator('.cvw-form-msg').innerText()));
  await p.fill('.cvw-drawer [name=reference]', 'demo://new-reference-' + Date.now());
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Add Reference: lulus validasi tapi tidak disimpan/diunggah (W1c)', /tidak disimpan/.test(await p.locator('.cvw-form-msg').innerText()));
  await go('com-asset-library?q=new-reference');
  ok('Add Reference: tidak ada record baru', /No assets found/.test(await body()));

  /* ---- Settings ---- */
  await go('com-settings');
  ok('Master References: direktori referensi + catatan tanpa master baru', /Reference Directory/.test(await body()) && /No new master is created/.test(await body()));
  await go('com-settings?cvtab=workflow');
  ok('Workflow Configuration: aturan + perubahan butuh keputusan resmi', /Workflow Rules/.test(await body()) && /Creative Approval/.test(await body()) && /not available here/.test(await body()) && (await p.locator('.cvo-body form, .cvo-body button:not([disabled])').count()) === 0);
  await go('com-settings?cvtab=access');
  const acc = await body();
  ok('User & Access: demo role (bukan source fungsi) + catatan bukan login nyata', /Demo Role/.test(acc) && !/=>|function/.test(acc) && /not login or real role switching/.test(acc));
  ok('User & Access: Asset View preference → link Grid/List Asset Library', (await p.locator('.cvo-body a[href="#com-asset-library?lv=list"]').count()) === 1);
  await go('com-settings?cvtab=states');
  for (const s of STATES) {
    await p.locator('.cvr-states a', { hasText: new RegExp('^' + s + '$') }).click(); await p.waitForTimeout(150);
    ok(`System State: ${s}`, (await p.locator('.cvr-state').getAttribute('data-state')) === s);
  }
  await p.locator('.cvr-states a', { hasText: /^Success$/ }).click(); await p.waitForTimeout(150);
  ok('System State Success: menyatakan tidak ada yang disimpan', /Nothing was saved/.test(await p.locator('.cvr-state').innerText()));
  await p.locator('.cvr-states a', { hasText: /^Data Unavailable$/ }).click(); await p.waitForTimeout(150);
  ok('System State Data Unavailable: N/A bukan nol', /N\/A is not zero/.test(await p.locator('.cvr-state').innerText()));

  ok('State demo tidak berubah setelah semua interaksi', (await state()) === before);

  /* ---- no Under Development anywhere in Commercial ---- */
  const left = await p.evaluate(() => [...document.querySelectorAll('#nav a')].map(a => a.getAttribute('href')));
  let under = [];
  for (const h of left) {
    if (!h || !h.startsWith('#')) continue;
    await go(h.slice(1));
    const tabsHere = await p.evaluate(() => [...document.querySelectorAll('.cv-tabs a')].map(a => a.getAttribute('href')));
    for (const t of tabsHere) { await go(t.slice(1)); if (await p.locator('.cv-underdev').count()) under.push(t); }
  }
  ok('Tidak ada tab Commercial yang masih Under Development', under.length === 0, under.join(', '));

  /* ---- existing screens intact ---- */
  for (const r of ['studio?view=library', 'brand?view=assets', 'brand?view=messages', 'campaign?view=templates']) {
    await go(r);
    ok(`Layar existing #${r} tetap render`, (await p.locator('.cvo-body').count()) === 0 && (await p.locator('#view').innerText()).trim().length > 40);
  }

  /* ---- mobile ---- */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const r of ['com-asset-library', 'com-asset-library?lv=list', 'com-asset-library?rec=AST-001', 'com-settings', 'com-settings?cvtab=access', 'com-settings?cvtab=states']) {
    await go(r);
    ok(`390px #${r}: tanpa scroll horizontal halaman`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  ok('Tanpa error konsol', !errors.length, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
