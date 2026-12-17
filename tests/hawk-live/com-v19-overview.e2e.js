/* HAWK Commercial · Overview = Master UI V1.9 (W1b Overview Dashboard Alignment).
   Checks: header, report filters (Team/Member/Start/End/Apply/Reset), agreed default date range, 11 reports that stay
   on Overview, Executive Performance Summary (3 KPIs in full Rupiah, existing metrics kept with drill-downs, 8 panels
   in V1.9 order), outlet/condition filters, no artificial cross-month data, responsive widths, sidebar and portals untouched. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const REPORTS = ['Executive Performance Summary', 'Marketing Funnel Overview', 'Ads Performance & Profitability', 'SEO Funnel Performance & Execution', 'Social Media Performance Overview', 'Unit Business Social Growth', 'Content Production Report', 'Commercial Design Report', 'Website Project Execution', 'Sales & Partnership Development', 'Media Partner & KOL Performance'];
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + 'portal.html'); await p.evaluate(() => localStorage.clear());
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForSelector('.cv-kpis .kpi');
  const hash = () => p.evaluate(() => location.hash);
  const rev = () => p.locator('.cv-kpis .kpi .val').first().innerText();
  ok('Header V1.9: Overview + deskripsi', (await p.locator('.page-head h1').innerText()) === 'Overview' && (await p.locator('.page-head p').innerText()) === 'Commercial reports and performance in one place.');
  ok('Sidebar PR #93 tetap: Overview aktif, 14 menu, switcher Commercial', (await p.locator('#nav a.cur').innerText()).trim() === 'Overview' && (await p.locator('#nav .nav-items a').count()) === 14 && await p.locator('.cv-portal-switch').isVisible());
  const labels = (await p.locator('#cv-range label').allInnerTexts()).map(s => s.split('\n')[0].trim());
  ok('Filter V1.9: View by Team, View by Member, Start Date, End Date', labels.join('|') === 'View by Team|View by Member|Start Date|End Date', labels.join('|'));
  ok('Tombol Apply dan Reset', (await p.locator('#cv-range button[type=submit]').innerText()) === 'Apply' && (await p.locator('#cv-range [data-action="nav:com-reset"]').innerText()) === 'Reset');
  ok('Team & Member tidak berpura-pura berfungsi (nonaktif, total tidak diatribusikan ke individu)', await p.locator('#cv-range [name=team]').isDisabled() && await p.locator('#cv-range [name=member]').isDisabled() && (await p.locator('#cv-scope-note').innerText()).includes('tidak diatribusikan'));
  ok('Default rentang: awal bulan s.d. kemarin (WITA, tanggal acuan demo 22 Agu 2026)', (await p.inputValue('#cv-range [name=start]')) === '2026-08-01' && (await p.inputValue('#cv-range [name=end]')) === '2026-08-21');
  ok('Rentang parsial ditampilkan jujur sebagai data bulanan', /data SER per bulan: menampilkan Agustus 2026 \(bulan penuh\)/.test(await p.locator('.cv-range-line').first().innerText()));
  const reps = (await p.locator('.cv-reports a').allInnerTexts()).map(s => s.trim());
  ok('Report navigation: 11 laporan, nama & urutan V1.9', reps.join('|') === REPORTS.join('|'), reps.join('|'));
  ok('Default report: Executive Performance Summary', (await p.locator('.cv-reports .selected').innerText()) === REPORTS[0]);
  ok('KPI utama V1.9 (3, satu baris desktop)', (await p.locator('.cv-kpis .kpi .lbl').allInnerTexts()).join('|') === 'Total Revenue|Total Customers|Revenue per Guest' && await p.evaluate(() => { const t = [...document.querySelectorAll('.cv-kpis .kpi')].map(k => Math.round(k.getBoundingClientRect().top)); return new Set(t).size === 1; }));
  ok('Total Revenue dalam Rupiah penuh', (await rev()) === 'Rp 4.130.000.000', await rev());
  ok('Total Customers ≠ Total Guests (definisi existing)', (await p.locator('.cv-kpis .kpi .val').nth(1).innerText()) === '4.885' && (await p.locator('.cv-ctx', { hasText: 'Total Guests' }).innerText()).includes('5.574'));
  ok('Revenue per Guest = formula existing (Rp 740.940)', (await p.locator('.cv-kpis .kpi .val').nth(2).innerText()) === 'Rp 740.940');
  for (const [m, t] of [['etr', 'Revenue Target Attainment'], ['guests', 'Total Guests'], ['aov', 'Average Order Value'], ['forecast', 'Country Forecast Accuracy'], ['channel', 'Coverage atribusi']]) ok(`Metrik existing tetap + drill-down: ${t}`, await p.locator(`.cv-ctx[href*="metric=${m}"]`, { hasText: t }).count() === 1);
  const panels = (await p.locator('.cv-grid .cv-panel .card-head h2').allInnerTexts()).map(s => s.replace(/\s*SIMULASI$/, '').trim());
  ok('8 panel V1.9 berurutan', panels.join('|') === 'Annual Revenue Comparison|Budget Realization|Return on Marketing Investment|Tracking by Channel Group|Tracking by Country|Cancellation Reason by Branch|Revenue by Branch|Executive Insight', panels.join('|'));
  ok('Annual lebih lebar, Budget & ROMI di kanan', await p.evaluate(() => { const a = document.querySelector('.cv-annual').getBoundingClientRect(), s = document.querySelector('.cv-side').getBoundingClientRect(); return a.width > s.width && s.left > a.left && Math.abs(s.top - a.top) < 2; }));
  ok('Executive Insight lebar penuh di bawah', await p.evaluate(() => { const i = document.querySelector('.cv-panel.insight').getBoundingClientRect(), g = document.querySelector('.cv-grid').getBoundingClientRect(); return Math.abs(i.width - g.width) < 2 && i.bottom >= g.bottom - 2; }));
  ok('Revenue by Branch = total revenue semua outlet', await p.evaluate(() => { const n = s => Number(s.replace(/\D/g, '')); const rows = [...document.querySelectorAll('.cv-branch tbody tr')].map(r => n(r.children[1].textContent)); return rows.length === 4 && rows.reduce((a, x) => a + x, 0) === n(document.querySelector('.cv-kpis .kpi .val').textContent); }));
  ok('Ringkasan role & Buat tindakan tetap tersedia', (await p.locator('.cv-role').count()) === 1 && (await p.locator('.cv-panel.insight button').count()) >= 1);
  await p.locator('.cv-kpis a.kpi-btn').first().click(); await p.waitForTimeout(200);
  ok('Drill-down Total Revenue tetap ke F1-03 (sidebar Overview aktif)', (await hash()).startsWith('#commercial-drill?metric=revenue') && (await p.locator('#nav a.cur').innerText()).trim() === 'Overview');
  await p.click('a.back'); await p.waitForTimeout(200);
  ok('Kembali dari drill-down ke Overview', (await hash()).startsWith('#commercial') && (await rev()) === 'Rp 4.130.000.000');
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(200);
  await p.fill('#cv-range [name=start]', '2026-07-01'); await p.fill('#cv-range [name=end]', '2026-07-31'); await p.click('#cv-range button[type=submit]'); await p.waitForTimeout(200);
  ok('Apply rentang Juli', (await hash()).includes('start=2026-07-01') && (await rev()) === 'Rp 3.765.000.000', await rev());
  await p.selectOption('#filters [name=outlet]', 'ubud'); await p.waitForTimeout(200);
  ok('Outlet (fungsi existing) mempertahankan rentang', (await hash()).includes('start=2026-07-01') && (await hash()).includes('outlet=ubud') && (await rev()) === 'Rp 1.520.000.000', await rev());
  await p.fill('#cv-range [name=start]', '2026-07-15'); await p.fill('#cv-range [name=end]', '2026-08-10'); await p.click('#cv-range button[type=submit]'); await p.waitForTimeout(200);
  ok('Rentang lintas bulan: Data Not Available, tanpa angka artifisial', (await p.locator('.cv-unavailable').innerText()).includes('Data Not Available') && (await p.locator('.cv-kpis').count()) === 0);
  await p.click('[data-action="nav:com-reset"]'); await p.waitForTimeout(200);
  ok('Reset kembali ke default', (await hash()) === '#commercial' && (await p.inputValue('#cv-range [name=end]')) === '2026-08-21');
  await p.goto(BASE + 'portal.html#commercial?start=2026-08-01&end=2026-09-30'); await p.waitForTimeout(200);
  ok('End Date masa depan ditolak dengan pesan', /paling lambat kemarin/.test(await p.locator('.field-error').innerText()));
  await p.goto(BASE + 'portal.html#commercial?period=2026-09'); await p.waitForTimeout(200);
  ok('Periode belum ditutup (link lama): empty state, KPI "—"', (await p.locator('.empty-state').count()) >= 1 && (await rev()) === '—');
  await p.selectOption('#filters [name=state]', 'error'); await p.waitForTimeout(200);
  ok('Kondisi data error: tanpa angka', (await p.locator('.error-state').count()) === 1 && (await p.locator('.cv-kpis').count()) === 0);
  await p.click('[data-action="nav:com-retry"]'); await p.waitForTimeout(200);
  ok('Coba lagi tetap di Overview', (await hash()).startsWith('#commercial') && !(await hash()).includes('state='));
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(200);
  for (const name of REPORTS.slice(1)) {
    await p.locator('.cv-reports a', { hasText: name }).first().click(); await p.waitForTimeout(250);
    const st = await p.evaluate(() => ({ h: location.hash, sel: document.querySelector('.cv-reports .selected')?.textContent, cur: document.querySelector('#nav a.cur')?.innerText.trim(), emb: document.querySelector('.cv-embed')?.innerText.length || 0, na: !!document.querySelector('.cv-unavailable') }));
    const noSrc = ['Commercial Design Report', 'Website Project Execution', 'Sales & Partnership Development'].includes(name);
    ok(`Laporan "${name}" tetap di Overview${noSrc ? ' (Data Not Available)' : ' (layar existing tampil di dalam)'}`, st.h.startsWith('#commercial?') && st.sel === name && st.cur === 'Overview' && (noSrc ? st.na && !st.emb : st.emb > 200), JSON.stringify(st));
  }
  await p.goto(BASE + 'portal.html#commercial?report=social'); await p.waitForTimeout(250);
  await p.selectOption('.cv-embed [name=range]', 'lastmonth'); await p.click('.cv-embed button[type=submit]'); await p.waitForTimeout(250);
  ok('Filter Social di dalam Overview: tetap di Overview, Bulan Lalu diterapkan', (await hash()).startsWith('#commercial?') && (await hash()).includes('r_range=lastmonth') && /1 Jul 2026 – 31 Jul 2026/.test(await p.locator('.cv-embed').innerText()));
  await p.goto(BASE + 'portal.html#commercial?report=kol'); await p.waitForTimeout(250);
  await p.selectOption('.cv-embed form#filters [name=type]', 'KOL'); await p.waitForTimeout(250);
  ok('Filter KOL di dalam Overview: tetap di Overview', (await hash()).startsWith('#commercial?') && (await hash()).includes('r_type=KOL'));
  ok('Tombol "Buka di …" tetap tersedia ke layar sumber', (await p.locator('.cv-report-head a.btn', { hasText: 'Buka di' }).getAttribute('href')).startsWith('#kol'));
  for (const [r, menu] of [['sales-home', 'Sales'], ['pos', 'Operational'], ['hrd-home', 'HRD']]) {
    await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(350);
    ok(`Portal ${menu}: tanpa Overview/report Commercial`, await p.evaluate(() => document.body.dataset.activePortal !== 'Commercial' && !document.querySelector('.cv-overview, .cv-reports')));
  }
  for (const w of [1280, 768, 390]) {
    const m = await b.newPage({ viewport: { width: w, height: 900 } });
    await m.goto(BASE + 'portal.html#commercial'); await m.waitForSelector('.cv-kpis .kpi');
    const r = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cols: new Set([...document.querySelectorAll('.cv-kpis .kpi')].map(k => Math.round(k.getBoundingClientRect().left))).size }));
    ok(`${w}px: tanpa scroll horizontal, KPI ${w <= 720 ? '1 kolom' : '3 kolom'}`, r.sw <= w && r.cols === (w <= 720 ? 1 : 3), JSON.stringify(r));
    await m.close();
  }
  ok('Tidak ada console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
