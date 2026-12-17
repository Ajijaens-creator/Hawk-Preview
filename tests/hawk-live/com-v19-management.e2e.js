/* HAWK Commercial · Management & Performance = Master UI V1.9 (W1b Batch 2, Layout First).
   Budget Management (4 tabs), X-Race & KPI (7) and Reporting Center (5): tab order + default, V1.9 content per tab,
   Start/End range + search, budget envelope from existing budget lines without prorating and N/A instead of zero,
   Finance status from existing MRF references (no ledger), reconciliation, X-Race Official Achievement / Score
   stay N/A / Pending Policy, Reporting sources coverage, validation source switch (no validation mutation),
   report preview of the existing Overview report, local CSV export, record drawer + add form (nothing created),
   existing screens intact, no state change, 390px without page overflow, no console errors. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const MENUS = {
  'commercial-budget': ['Budget Management', 'Budget Overview|Budget Plan|Finance Status|Reconciliation', 'Planning and authorized Finance references.'],
  'com-xrace': ['X-Race & KPI', 'SER|Race Vegen|Race Beacon|Daily Race|Race 2 Re|KPI Realization|Performance', 'Targets, daily evidence and weekly evaluation.'],
  'com-reporting': ['Reporting Center', 'Report Sources|Data Validation|Finance References|Report Preview|Export', 'Shared source records and report validation.']
};
(async () => {
  const b = await chromium.launch(); const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + 'portal.html'); await p.evaluate(() => localStorage.clear());
  const go = async (h) => { await p.goto(BASE + 'portal.html#' + h); await p.waitForTimeout(250); };
  const texts = (sel) => p.locator(sel).allInnerTexts().then(a => a.map(s => s.trim()));
  const body = () => p.locator('.cvo-body').innerText();
  const state = () => p.evaluate(() => JSON.stringify(window.HL.state));
  /* the existing Overview seeds its demo state lazily on first open; Report Preview renders that same Overview, so the baseline starts after it */
  await go('commercial'); await go('commercial-budget');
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
      ok(`${title} › ${t}: isi V1.9 + filter Start/End + Search`, (await body()).length > 60 && (await p.locator('.cvo-toolbar [name=start]').count()) === 1 && (await p.locator('.cvo-toolbar [name=q]').count()) === 1);
    }
  }
  ok('Total 16 tab Management & Performance diperiksa', seen === 16, String(seen));

  /* ---- Budget ---- */
  await go('commercial-budget');
  const cards = await texts('.cvo-stats .cvw-stat-label');
  ok('Budget Overview: 3 kartu Planned Envelope / Posted Actual / Open Commitment', cards.join('|') === 'Planned Envelope|Posted Actual|Open Commitment', cards.join('|'));
  const exp = await p.evaluate(() => { const d = SER.dataset(HL.state); return d.budgetLines.filter(b => b.period === '2026-08').reduce((s, b) => s + b.pagu, 0); });
  const env = await p.locator('.cvo-stats .cvw-stat').first().innerText();
  ok('Budget Overview: envelope = pagu penuh baris Agustus (tanpa prorata 1–22 Agu)', env.replace(/\D/g, '').includes(String(exp)), `${env} vs ${exp}`);
  ok('Budget Overview: Open Commitment tanpa referensi → N/A (bukan Rp 0)', /N\/A/.test(await p.locator('.cvo-stats .cvw-stat').nth(2).innerText()));
  ok('Budget Overview: panel kategori + Finance Status + records + catatan tanpa prorata', /Budget Plan by Category/.test(await body()) && /Finance Status/.test(await body()) && /not prorated/.test(await body()) && /No remaining balance is inferred/.test(await body()));
  await go('commercial-budget?cvtab=finance');
  ok('Finance Status: referensi MRF existing tampil (MRF-001)', /MRF-001/.test(await body()));
  await go('commercial-budget?cvtab=recon');
  ok('Reconciliation: tabel baris budget + Unmatched Finance References', /Budget Line Reconciliation/.test(await body()) && /Unmatched Finance References/.test(await body()) && /remain in Finance/.test(await body()));
  await go('commercial-budget?start=2026-07-01&end=2026-07-31');
  const env7 = await p.evaluate(() => SER.dataset(HL.state).budgetLines.filter(b => b.period === '2026-07').reduce((s, b) => s + b.pagu, 0));
  ok('Budget: rentang Juli → envelope Juli', (await p.locator('.cvo-stats .cvw-stat').first().innerText()).replace(/\D/g, '').includes(String(env7)));
  await go('commercial-budget?cvtab=plan&q=zzzz');
  ok('Budget Plan: pencarian tanpa hasil → No Records Yet', /No Records Yet/.test(await body()));

  /* ---- X-Race ---- */
  await go('com-xrace?cvtab=performance');
  ok('Performance: Official Achievement N/A', /Official Achievement\s*N\/A/.test(await p.locator('.cvo-stats').innerText()));
  ok('Performance: Official Score = Pending Policy di setiap baris', (await texts('.cvo-body tbody tr td:last-child')).every(s => s === 'Pending Policy'));
  ok('Performance: tanpa XScore/RSF terhitung, completed task ≠ KPI', /XScore and RSF are not inferred/.test(await body()) && /not a KPI achievement/.test(await body()));
  await go('com-xrace');
  ok('SER: record ilustratif ditandai Illustrative Demo', /Illustrative Demo/.test(await body()) && /XR-DEMO-SER-1/.test(await body()));
  await go('com-xrace?cvtab=daily');
  ok('Daily Race: tugas Daily Race existing + Dated Completed Work', /TASK-01/.test(await body()) && /Dated Completed Work/.test(await body()));
  await go('com-xrace?cvtab=kpi');
  ok('KPI Realization: belum ada evidence → No Records Yet', /No Records Yet/.test(await body()));

  /* ---- Reporting ---- */
  await go('com-reporting');
  ok('Report Sources: 3 kartu + Source & Coverage 6 area', (await texts('.cvo-stats .cvw-stat-label')).join('|') === 'Observation Types|Records in Range|Pending Validation' && /Commercial Management/.test(await body()) && /X-Race & KPI/.test(await body()));
  await go('com-reporting?cvtab=validation');
  await p.selectOption('.cvm-srcbar select[name=src]', 'budgetActual'); await p.waitForTimeout(300);
  ok('Data Validation: ganti sumber → tabel Budget / Finance Status', /src=budgetActual/.test(await p.evaluate(() => location.hash)) && /Budget \/ Finance Status Records/.test(await body()));
  ok('Data Validation: tombol validasi disabled (W1c)', await p.evaluate(() => [...document.querySelectorAll('.cvo-body .cvw-actions button')].length === 2 && [...document.querySelectorAll('.cvo-body .cvw-actions button')].every(x => x.disabled)));
  await go('com-reporting?cvtab=finance');
  ok('Finance References: basis Operational Provisional dari POS demo', /Operational Provisional/.test(await body()));
  await go('com-reporting?cvtab=preview');
  ok('Report Preview: laporan Overview tampil + Open in Overview', /Total Revenue/.test(await body()) && (await p.locator('.cvm-srcbar a:has-text("Open in Overview")').count()) === 1);
  await p.selectOption('.cvm-srcbar select[name=rep]', 'units'); await p.waitForTimeout(400);
  ok('Report Preview: pilih Unit Business Social Growth', /rep=units/.test(await p.evaluate(() => location.hash)) && /Unit Business Social Growth/.test(await body()));
  await go('com-reporting?cvtab=export');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-cvm-export] button')]);
  ok('Export: CSV lokal terunduh dengan nama sumber + periode', /^ads_2026-08-01_2026-08-22\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());

  /* ---- drawer + form ---- */
  await go('commercial-budget?cvtab=plan');
  await p.locator('.cvo-table tbody a.cvw-link').first().click(); await p.waitForTimeout(250);
  ok('Drawer Budget Plan: read-only + tombol disabled', await p.evaluate(() => [...document.querySelectorAll('.cvw-drawer input, .cvw-drawer textarea')].every(e => e.readOnly) && [...document.querySelectorAll('.cvw-drawer .cvw-actions button')].every(b => b.disabled)));
  await go('com-xrace?cvtab=vegen&add=vegen');
  await p.click('.cvw-drawer button[type=submit]'); await p.waitForTimeout(150);
  ok('Form Race Vegen: field wajib divalidasi, tidak membuat record', (await p.locator('.cvw-drawer .cvw-error').count()) >= 1);

  ok('State demo tidak berubah setelah semua interaksi', (await state()) === before);

  /* ---- existing screens intact ---- */
  for (const r of ['commercial-budget?view=overview', 'commercial-budget?view=requests', 'budget-2027', 'commercial-team', 'commercial-kpi']) {
    await go(r);
    ok(`Layar existing #${r} tetap render`, (await p.locator('.cvo-body').count()) === 0 && (await p.locator('#view').innerText()).trim().length > 40);
  }

  /* ---- mobile ---- */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const r of ['commercial-budget', 'commercial-budget?cvtab=recon', 'com-xrace?cvtab=performance', 'com-reporting', 'com-reporting?cvtab=preview']) {
    await go(r);
    ok(`390px #${r}: tanpa scroll horizontal halaman`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  ok('Tanpa error konsol', !errors.length, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
