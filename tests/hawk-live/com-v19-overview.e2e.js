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
  /* W1b Executive Summary link refinement: native V1.9 destination where one exists, otherwise disabled in place */
  for (const [sel, t] of [['[data-cv-off="etr"]', 'Revenue Target Attainment'], ['[href^="#com-reporting?cvtab=finance"]', 'Total Guests'], ['[data-cv-off="aov"]', 'Average Order Value'], ['[data-cv-off="forecast"]', 'Country Forecast Accuracy'], ['[href^="#digital?cvtab=attribution"]', 'Coverage atribusi']]) ok(`Metrik existing tetap + tujuan V1.9/nonaktif: ${t}`, await p.locator(`.cv-ctx${sel}`, { hasText: t }).count() === 1);
  const panels = (await p.locator('.cv-grid .cv-panel .card-head h2').allInnerTexts()).map(s => s.replace(/\s*SIMULASI$/, '').trim());
  ok('8 panel V1.9 berurutan', panels.join('|') === 'Annual Revenue Comparison|Budget Realization|Return on Marketing Investment|Tracking by Channel Group|Tracking by Country|Cancellation Reason by Branch|Revenue by Branch|Executive Insight', panels.join('|'));
  ok('Annual lebih lebar, Budget & ROMI di kanan', await p.evaluate(() => { const a = document.querySelector('.cv-annual').getBoundingClientRect(), s = document.querySelector('.cv-side').getBoundingClientRect(); return a.width > s.width && s.left > a.left && Math.abs(s.top - a.top) < 2; }));
  ok('Executive Insight lebar penuh di bawah', await p.evaluate(() => { const i = document.querySelector('.cv-panel.insight').getBoundingClientRect(), g = document.querySelector('.cv-grid').getBoundingClientRect(); return Math.abs(i.width - g.width) < 2 && i.bottom >= g.bottom - 2; }));
  ok('Revenue by Branch = total revenue semua outlet', await p.evaluate(() => { const n = s => Number(s.replace(/\D/g, '')); const rows = [...document.querySelectorAll('.cv-branch tbody tr')].map(r => n(r.children[1].textContent)); return rows.length === 4 && rows.reduce((a, x) => a + x, 0) === n(document.querySelector('.cv-kpis .kpi .val').textContent); }));
  ok('Ringkasan role & Buat tindakan tetap tersedia', (await p.locator('.cv-role').count()) === 1 && (await p.locator('.cv-panel.insight button').count()) >= 1);
  await p.locator('.cv-kpis a.kpi-btn').first().click(); await p.waitForTimeout(200);
  ok('Total Revenue → Reporting Center › Finance References (V1.9 native)', (await hash()).startsWith('#com-reporting?cvtab=finance') && (await p.locator('#nav a.cur').innerText()).trim() === 'Reporting Center', await hash());
  await p.goBack(); await p.waitForTimeout(200);
  ok('Kembali (Back) ke Overview', (await hash()).startsWith('#commercial') && (await rev()) === 'Rp 4.130.000.000');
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
    const st = await p.evaluate(() => ({ h: location.hash, sel: document.querySelector('.cv-reports .selected')?.textContent, cur: document.querySelector('#nav a.cur')?.innerText.trim(), rep: document.querySelector('.cvr-report')?.innerText.length || 0, panels: document.querySelectorAll('.cvr-report .cv-panel').length, embed: !!document.querySelector('.cv-embed') }));
    ok(`Laporan "${name}" tetap di Overview dengan layout report V1.9 (panel, tanpa layar sumber di-embed)`, st.h.startsWith('#commercial?') && st.sel === name && st.cur === 'Overview' && st.rep > 200 && st.panels >= 1 && !st.embed, JSON.stringify(st));
  }
  /* F01: global Start/End Date per report data source */
  await p.goto(BASE + 'portal.html#commercial?report=social&start=2026-07-01&end=2026-07-15&r_src=hawk'); await p.waitForTimeout(250);
  ok('F01 Social (sumber harian): Start–End global berlaku, tanpa field tanggal internal', (await p.locator('.cv-range-line').innerText()).includes('2026-07-01 – 2026-07-15') && (await p.locator('.cv-date-scope.on[data-date-scope="day"]').count()) === 1 && (await p.locator('.cvr-report [name=range], .cvr-report [name=start]').count()) === 0);
  await p.selectOption('.cvr-filters [name=r_platform]', 'Instagram'); await p.waitForTimeout(250);
  ok('F01 Filter Platform Social tetap di Overview dan rentang global dipertahankan', (await hash()).startsWith('#commercial?') && (await hash()).includes('r_platform=Instagram') && (await hash()).includes('start=2026-07-01') && (await p.inputValue('.cvr-filters [name=r_platform]')) === 'Instagram');
  await p.goto(BASE + 'portal.html#commercial?report=funnel&start=2026-07-01&end=2026-07-20&r_src=hawk'); await p.waitForTimeout(250);
  ok('F01 Funnel (sumber bulanan): berlaku per bulan, label jujur, Periode internal disembunyikan', /menampilkan Juli 2026 \(bulan penuh/.test(await p.locator('.cv-date-scope').innerText()) && (await p.locator('.cvr-report[data-dates="month"]').count()) === 1 && (await p.locator('.cvr-report [name=period]').count()) === 0 && (await p.locator('.cv-report-head a.btn', { hasText: 'Buka di' }).getAttribute('href')).startsWith('#digital?cvtab=attribution&start=2026-07'));
  await p.goto(BASE + 'portal.html#commercial?report=ads&start=2026-07-20&end=2026-08-05&r_src=hawk'); await p.waitForTimeout(250);
  ok('F01 Ads lintas bulan: Data Not Available, tanpa angka', (await p.locator('.cv-unavailable').count()) === 1 && (await p.locator('.cvr-stat').count()) === 0);
  await p.goto(BASE + 'portal.html#commercial?report=content&r_src=hawk'); await p.waitForTimeout(250);
  ok('F01 Content (tanpa filter tanggal): global dinyatakan tidak berlaku', (await p.locator('.cv-date-scope.off[data-date-scope="none"]').innerText()).includes('tidak berlaku'));
  await p.goto(BASE + 'portal.html#commercial?start=2026-07-01&end=2026-07-31&r_src=hawk'); await p.waitForTimeout(200);
  await p.locator('.cv-reports a', { hasText: 'Marketing Funnel Overview' }).click(); await p.waitForTimeout(200);
  await p.locator('.cv-reports a', { hasText: 'Social Media Performance Overview' }).click(); await p.waitForTimeout(200);
  ok('Pindah report mempertahankan Start/End dan sumber Data HAWK', (await hash()).includes('r_src=hawk') && (await hash()).includes('start=2026-07-01') && (await hash()).includes('report=social') && (await p.inputValue('#cv-range [name=end]')) === '2026-07-31');
  await p.goBack(); await p.waitForTimeout(250);
  ok('Browser back kembali ke report sebelumnya dengan rentang sama', (await hash()).includes('report=funnel') && (await hash()).includes('start=2026-07-01') && (await p.locator('.cv-reports .selected').innerText()) === 'Marketing Funnel Overview');
  await p.goForward(); await p.waitForTimeout(250);
  ok('Browser forward kembali ke Social', (await hash()).includes('report=social'));
  await p.goto(BASE + 'portal.html#commercial?report=kol&r_src=hawk'); await p.waitForTimeout(250);
  await p.selectOption('.cvr-filters [name=r_type]', 'KOL'); await p.waitForTimeout(250);
  ok('Filter KOL di dalam Overview: tetap di Overview', (await hash()).startsWith('#commercial?') && (await hash()).includes('r_type=KOL') && (await p.locator('.cvr-report tbody tr').count()) === 3);
  ok('Tombol "Buka di …" ke tab V1.9 sumber (W1b navigation migration)', (await p.locator('.cv-report-head a.btn', { hasText: 'Buka di' }).getAttribute('href')).startsWith('#com-social?cvtab=kol'));
  for (const [r, menu] of [['sales-home', 'Sales'], ['pos', 'Operational'], ['hrd-home', 'HRD']]) {
    await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(350);
    ok(`Portal ${menu}: tanpa Overview/report Commercial`, await p.evaluate(() => document.body.dataset.activePortal !== 'Commercial' && !document.querySelector('.cv-overview, .cv-reports')));
  }
  /* F03 date validation (no RangeError) + F02 demo vs actual reference */
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(200);
  const dv = await p.evaluate(() => { const D = HL.cvDates, R = (q) => D.resolveRange(q, '2026-08-22'); return {
    bad: [D.isDate('2026-13-01'), D.isDate('2026-02-30'), D.isDate('2026-02-29'), D.isDate('abc'), D.isDate('')], leap: [D.isDate('2024-02-29'), D.isDate('2028-02-29')],
    rev: R({ start: '2026-08-10', end: '2026-08-01' }).error, miss: R({ start: '2026-08-01' }).error, fut: R({ start: '2026-08-01', end: '2026-08-22' }).error, inv: R({ start: '2026-13-01', end: '2026-08-10' }).error,
    leg13: R({ period: '2026-13' }).error, legOk: R({ period: '2026-07' }), legFut: R({ period: '2027-01' }).error,
    demo: D.CLOCK.mode + ' ' + D.refDate('demo'), act: D.refDate('actual', Date.UTC(2026, 11, 31, 16, 30)), first: D.defaultRange('2027-01-01'), mid: D.defaultRange('2026-12-17') }; });
  ok('F03 isDate: 2026-13-01, 30 Feb, 29 Feb non-kabisat, teks & kosong ditolak tanpa error', dv.bad.every(x => x === false), JSON.stringify(dv.bad));
  ok('F03 tahun kabisat 29 Feb diterima', dv.leap.every(Boolean));
  ok('F03 rentang terbalik, tanggal hilang, masa depan, tidak valid → pesan', /tidak boleh setelah/.test(dv.rev) && /wajib diisi berdua/.test(dv.miss) && /paling lambat kemarin/.test(dv.fut) && /tidak valid/.test(dv.inv), JSON.stringify([dv.rev, dv.miss, dv.fut, dv.inv]));
  ok('F03 link lama period divalidasi (2026-13, 2027-01 ditolak; 2026-07 bulan penuh)', /tidak valid/.test(dv.leg13) && /belum berjalan/.test(dv.legFut) && dv.legOk.start === '2026-07-01' && dv.legOk.end === '2026-07-31' && !dv.legOk.error);
  ok('F02 mode demo memakai CX.TODAY; mode actual = hari ini WITA (UTC+8)', dv.demo === 'demo 2026-08-22' && dv.act === '2027-01-01', dv.demo + ' / ' + dv.act);
  ok('F02 aturan default: tanggal 1 → bulan lalu penuh; lainnya awal bulan s.d. kemarin', dv.first.start === '2026-12-01' && dv.first.end === '2026-12-31' && dv.mid.start === '2026-12-01' && dv.mid.end === '2026-12-16');
  await p.goto(BASE + 'portal.html#commercial?start=2026-13-01&end=2026-08-10'); await p.waitForTimeout(200);
  ok('F03 URL dengan tanggal tidak valid: pesan, default dipakai, tanpa error halaman', /tidak valid/.test(await p.locator('.field-error').innerText()) && (await rev()) === 'Rp 4.130.000.000' && errors.length === 0);
  await p.goto(BASE + 'portal.html#commercial?period=2026-13'); await p.waitForTimeout(200);
  ok('F03 URL period=2026-13 tervalidasi', /Periode pada tautan tidak valid/.test(await p.locator('.field-error').innerText()) && errors.length === 0);
  /* visual refinement: V1.9 chart presentation on existing data */
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(250);
  const vz = await p.evaluate(() => ({ lines: document.querySelectorAll('.cv-annual svg polyline').length, area: document.querySelectorAll('.cv-annual svg path[opacity]').length, pts26: [...document.querySelectorAll('.cv-annual svg circle title')].filter(t => / 2026: /.test(t.textContent)).length, axis: [...document.querySelectorAll('.cv-annual svg text')].some(t => t.textContent === 'Rp 4.000.000.000'),
    budget: document.querySelector('.cv-budget svg text')?.textContent, budgetDl: document.querySelector('.cv-budget dl')?.innerText, romiBars: document.querySelectorAll('.cv-mini > div').length, romiCtx: document.querySelector('.cv-defs')?.innerText,
    ch: [...document.querySelectorAll('.cv-channel .cv-ranked-list a')].map(a => a.innerText), co: [...document.querySelectorAll('.cv-country .cv-ranked-list a span')].map(a => a.firstChild.textContent.trim()),
    cancelRows: document.querySelectorAll('.cv-cancel .cv-hbar').length, cancelSum: [...document.querySelectorAll('.cv-cancel .cv-hbar')].every(r => [...r.querySelectorAll('i')].reduce((s, i) => s + Number(i.title.split(': ')[1]), 0) === Number(r.querySelector('b').textContent)),
    ins: [...document.querySelectorAll('.cv-insights b')].map(b => b.textContent) }));
  ok('Annual: line per tahun + area 2026, 8 bulan 2026 saja (tanpa bulan buatan), sumbu Rupiah penuh', vz.lines >= 4 && vz.area === 1 && vz.pts26 === 8 && vz.axis, JSON.stringify([vz.lines, vz.area, vz.pts26, vz.axis]));
  ok('Budget donut: persen di tengah + pagu, realisasi, komitmen, sisa', vz.budget === '56%' && ['Total Budget', 'Realisasi', 'Komitmen terbuka', 'Sisa tersedia'].every(t => vz.budgetDl.includes(t)));
  ok('ROMI: bar pembanding 2 bulan, satu definisi; ROMI warisan, ROAS, CAC kontekstual', vz.romiBars === 2 && /ROMI warisan SER/.test(vz.romiCtx) && /ROAS/.test(vz.romiCtx) && /CAC/.test(vz.romiCtx));
  ok('Channel: pie + ranking berbasis revenue (definisi existing)', vz.ch.length === 4 && vz.ch.every(t => /Rp /.test(t)), JSON.stringify(vz.ch));
  ok('Country: Top 10 + Other → 9 kategori ditampilkan semua, urut terbesar', vz.co.length === 9 && vz.co[0] === 'Indonesia' && vz.co.slice(-2).join('|') === 'Lainnya|Tidak diketahui', JSON.stringify(vz.co));
  ok('Cancellation: stacked bar per alasan, segmen per outlet = jumlah existing', vz.cancelRows === 9 && vz.cancelSum);
  ok('Executive Insight: 4 kelompok V1.9', vz.ins.join('|') === 'Revenue & Customer Volume|Marketing Efficiency|Acquisition & Audience|Operational Opportunity', vz.ins.join('|'));
  await p.click('.cv-insight-detail summary'); await p.waitForTimeout(100);
  ok('Temuan/hipotesis/tindakan/PIC/review + Buat tindakan tetap ada di detail', (await p.locator('.cv-insight-detail th').allInnerTexts()).join('|').includes('Hipotesis') && (await p.locator('.cv-insight-detail button', { hasText: 'Buat tindakan' }).count()) >= 1);
  {
    const m = await b.newPage({ viewport: { width: 390, height: 844 } });
    await m.goto(BASE + 'portal.html#commercial'); await m.waitForSelector('.cv-kpis .kpi');
    await m.click('.cv-insight-detail summary'); await m.waitForTimeout(100);
    const r = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, btn: [...document.querySelectorAll('.cv-insight-detail button')].every(x => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= 390; }), cells: [...document.querySelectorAll('.cv-insight-detail td')].every(td => td.getBoundingClientRect().right <= 390 && td.scrollWidth <= td.clientWidth + 1), kpi: [...document.querySelectorAll('.cv-kpis .val')].every(v => v.scrollWidth <= v.clientWidth + 1) }));
    ok('F05 390px: Executive Insight detail terbaca penuh, tombol tidak terpotong', r.sw <= 390 && r.btn && r.cells, JSON.stringify(r));
    ok('390px: nominal KPI tidak terpotong', r.kpi);
    await m.close();
  }
  for (const w of [1280, 768, 390]) {
    const m = await b.newPage({ viewport: { width: w, height: 900 } });
    await m.goto(BASE + 'portal.html#commercial'); await m.waitForSelector('.cv-kpis .kpi');
    const r = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, cols: new Set([...document.querySelectorAll('.cv-kpis .kpi')].map(k => Math.round(k.getBoundingClientRect().left))).size, cut: [...document.querySelectorAll('.cv-kpis .val')].some(v => v.scrollWidth > v.clientWidth + 1) }));
    ok(`${w}px: tanpa scroll horizontal, KPI ${w <= 720 ? '1 kolom' : '3 kolom'}, nominal tidak terpotong`, r.sw <= w && r.cols === (w <= 720 ? 1 : 3) && !r.cut, JSON.stringify(r));
    await m.close();
  }
  ok('Tidak ada console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
