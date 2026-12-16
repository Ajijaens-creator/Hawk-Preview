/* HAWK Commercial · W1b Master UI V1.9 layout foundation (Layout First).
   Checks: Commercial-only styling marker, V1.9 menu with every existing route reachable, Overview structure,
   report navigation, Apply, placeholders, responsive width, and that other portals are not styled. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForSelector('.kpi-row .kpi');
  ok('Marker portal aktif = Commercial', (await p.evaluate(() => document.body.dataset.activePortal)) === 'Commercial');
  ok('Shell V1.9: sidebar 244px, topbar 64px', await p.evaluate(() => Math.round(document.querySelector('.sidebar').getBoundingClientRect().width) === 244 && Math.round(document.querySelector('.topbar').getBoundingClientRect().height) === 64));
  ok('Shell V1.9: padding konten 26px 28px', await p.evaluate(() => getComputedStyle(document.querySelector('.main')).padding.startsWith('26px 28px')));
  ok('Header Overview + deskripsi V1.9', (await p.locator('.page-head h1').innerText()) === 'Overview' && (await p.locator('.page-head p').innerText()) === 'Commercial reports and performance in one place.');
  ok('Kode layar F1-02 tetap tampil (Design Lock)', (await p.locator('.page-head .nv-tag').innerText()) === 'F1-02');
  const labels = (await p.locator('.cv-filters label').allInnerTexts()).map(s => s.split('\n')[0].trim());
  ok('Filter: Team, Member, Periode, Outlet, Start, End, Kondisi data', ['View by Team', 'View by Member', 'Periode', 'Outlet', 'Start Date', 'End Date', 'Kondisi data'].every(l => labels.includes(l)), labels.join('|'));
  ok('Start/End Date mengikuti periode (bukan hardcode Oktober)', (await p.locator('.cv-filters input[type=date]').first().inputValue()) === '2026-08-01' && (await p.locator('.cv-filters input[type=date]').nth(1).inputValue()) === '2026-08-31');
  ok('Member filter tidak mengatribusikan total tim ke individu', (await p.locator('.cv-filters [name=member] option').count()) === 1 && (await p.locator('#cv-scope-note').innerText()).includes('tidak diatribusikan'));
  ok('Report navigation: 11 laporan, Executive Performance Summary terpilih', (await p.locator('.cv-reports a').count()) === 11 && (await p.locator('.cv-reports .selected').innerText()) === 'Executive Performance Summary');
  const panels = (await p.locator('.cv-grid .cv-panel .card-head h2').allInnerTexts()).map(s => s.replace(/\s*SIMULASI$/, '').trim());
  ok('Panel V1.9 berurutan', panels.join('|') === 'Annual Revenue Comparison|Budget Realization|Return on Marketing Investment|Tracking by Channel Group|Tracking by Country|Cancellation Reason by Branch|Revenue by Branch|Executive Insight', panels.join('|'));
  ok('KPI V1.9: Total Revenue, Total Customers, Revenue per Guest', (await p.locator('.cv-kpis .kpi .lbl').allInnerTexts()).join('|') === 'Total Revenue|Total Customers|Revenue per Guest');
  ok('Revenue by Branch = total revenue semua outlet', await p.evaluate(() => { const n = s => Number(s.replace(/\D/g, '')); const rows = [...document.querySelectorAll('.cv-branch tbody tr')].map(r => n(r.children[1].textContent)); return rows.length === 4 && rows.reduce((a, x) => a + x, 0) === n(document.querySelector('.cv-kpis .kpi .val').textContent); }));
  await p.selectOption('#filters [name=outlet]', 'ubud'); await p.waitForTimeout(150);
  await p.selectOption('#filters [name=period]', '2026-07'); await p.waitForTimeout(150);
  await p.click('[data-action="nav:com-apply"]'); await p.waitForTimeout(150);
  ok('Apply mempertahankan filter (Juli · Ubud)', p.url().includes('period=2026-07') && p.url().includes('outlet=ubud') && (await p.locator('.kpi-row .kpi .val').first().innerText()) === 'Rp 1.520.000.000');
  await p.locator('.cv-reports a', { hasText: 'Website Project Execution' }).click(); await p.waitForTimeout(150);
  ok('Laporan tanpa sumber data: Data Not Available, tanpa angka, filter tetap', p.url().includes('report=website') && p.url().includes('outlet=ubud') && (await p.locator('.cv-unavailable').innerText()).includes('Data Not Available') && (await p.locator('.kpi-row').count()) === 0);
  await p.locator('.cv-reports a', { hasText: 'Media Partner & KOL Performance' }).click(); await p.waitForTimeout(200);
  ok('Laporan existing dibuka di layarnya (KOL · Performance)', p.url().includes('#kol?view=performance'));
  const routes = ['commercial-budget', 'budget-2027', 'campaign', 'studio', 'brand', 'digital', 'social', 'kol', 'attribution', 'mentor', 'commercial-team', 'commercial-kpi', 'commercial-status', 'commercial-dx'];
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(300);
  const inNav = await p.evaluate((rs) => rs.filter(r => !document.querySelector(`#nav a[href="#${r}"]`)), routes);
  ok('Semua route Commercial existing tetap ada di sidebar', inNav.length === 0, inNav.join(','));
  for (const [r, t] of [['com-my-workspace', 'My Workspace'], ['com-work-management', 'Work Management'], ['com-sales-b2b', 'Sales B2B'], ['com-reporting', 'Reporting Center'], ['com-asset-library', 'Asset Library'], ['com-settings', 'Settings']]) {
    await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(150);
    ok(`Placeholder ${t}: jelas "Belum tersedia", tetap di portal Commercial`, (await p.locator('h1').innerText()) === t && (await p.locator('.cv-unavailable h2').innerText()) === 'Belum tersedia' && (await p.evaluate(() => document.body.dataset.activePortal)) === 'Commercial');
  }
  for (const r of ['sales-home', 'pos', 'hrd-home']) {
    await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(200); await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(400);
    ok(`Pindah ke ${r}: styling Commercial tidak aktif`, await p.evaluate(() => document.body.dataset.activePortal !== 'Commercial' && getComputedStyle(document.querySelector('.main')).padding.startsWith('18px 22px') && Math.round(document.querySelector('.sidebar').getBoundingClientRect().width) === 252));
  }
  const m = await b.newPage({ viewport: { width: 390, height: 844 } });
  for (const r of ['commercial', 'commercial?report=seo', 'com-settings']) { await m.goto(BASE + 'portal.html#' + r); await m.waitForTimeout(300); const w = await m.evaluate(() => document.documentElement.scrollWidth); ok(`Mobile 390px tanpa scroll horizontal: ${r}`, w <= 390, String(w)); }
  ok('Tidak ada console error', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
