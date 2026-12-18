/* W1b · Overview Visual Identity & Chart Fidelity (Master UI V1.9).
   Design Demo (default source of the 10 non-Executive reports): V1.9 report structure, daily line charts with the
   V1.9 geometry/palette, DESIGN DEMO labelling, deterministic + isolated synthetic data (no HAWK state change, same
   date = same value), 93-day rule, tooltip, source toggle to Data HAWK; Commercial-scoped exception palette
   (V1.9 values only inside .cv-overview; other portals and global tokens unchanged); Executive keeps its layout.
   Run: node tests/hawk-live/com-v19-overview-fidelity.e2e.js (static server on :8811 or BASE). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const SPEC = {
  funnel: { stats: 0, scores: 5, lines: 0, panels: ['Awareness Breakdown', 'Interest Breakdown', 'Desire Breakdown', 'Leads Breakdown', 'Deals Breakdown', 'Insight Summary'] },
  ads: { stats: 8, lines: 4, panels: ['Return on Ad Spend', 'WhatsApp Leads', 'Digital Ads Impressions', 'Digital Ads Clicks', 'Ads by Platform', 'Insight Summary'] },
  seo: { stats: 4, lines: 0, panels: ['Technical Health Score', 'SEO Execution', 'Keyword Ranking & Activity Details'] },
  social: { stats: 8, lines: 3, panels: ['Reach by Platform', 'Interactions by Platform', 'New Followers by Platform', 'Content Published by Platform', 'Top Performing Content by Views', 'Insight Summary'] },
  units: { stats: 0, lines: 0, panels: ['Social Growth by Business Unit'] },
  content: { stats: 4, lines: 0, panels: ['Production by Format and Member', 'Work Evidence'] },
  design: { stats: 4, lines: 0, panels: ['Completion Status by Brand', 'Delivery Progress per Week', 'Brand Placement', 'Insight Summary'] },
  website: { stats: 4, lines: 0, panels: ['Project Status', 'Website Optimization'] },
  partnership: { stats: 4, lines: 0, panels: ['Sales Activity & Partner Performance'] },
  kol: { stats: 4, lines: 0, panels: ['KOL & Media Partner Performance'] }
};
const V19 = { p0: 'rgb(168, 175, 185)', p1: 'rgb(120, 132, 148)', p2: 'rgb(64, 86, 108)', p3: 'rgb(184, 155, 98)', line: 'rgb(226, 229, 233)', canvas: 'rgb(245, 246, 248)' };
(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const w of [1440, 1280, 768, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 } });
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    for (const [k, s] of Object.entries(SPEC)) {
      await p.goto(BASE + 'portal.html#commercial?report=' + k + '&start=2026-08-01&end=2026-08-21'); await p.waitForTimeout(300);
      const r = await p.evaluate(() => {
        const rep = document.querySelector('.cvr-report'), vw = document.documentElement.clientWidth;
        const panels = [...rep.querySelectorAll('.cvr-panel > .card-head h2')].map(h => h.textContent.trim());
        const lines = [...rep.querySelectorAll('svg.cvr-chart')];
        const pl = rep.querySelector('.cvr-line');
        const clipped = [...rep.querySelectorAll('.cvr-stat-val, .cvr-stat-label')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
        const over = [...rep.querySelectorAll('.card')].filter(c => c.getBoundingClientRect().right > vw + 1).length;
        return { src: rep.dataset.src, badge: !!document.querySelector('.cvr-dd-badge'), note: !!document.querySelector('.cvr-dd-note'), on: document.querySelector('.cvr-src a.on')?.textContent,
          stats: rep.querySelectorAll('.cvr-stat').length, scores: rep.querySelectorAll('.cvr-fscore').length, panels, lines: lines.length,
          pts: lines[0] ? lines[0].querySelectorAll('.cvr-hit').length : 0, vb: lines[0]?.getAttribute('viewBox'),
          sw: pl ? getComputedStyle(pl).strokeWidth : null, col: pl ? getComputedStyle(pl).stroke : null, grid: lines[0] ? getComputedStyle(lines[0].querySelector('.cvr-grid')).stroke : null,
          overflow: document.documentElement.scrollWidth > vw + 1, clipped, over, filters: rep.parentElement.querySelectorAll('.cvr-filters').length };
      });
      const panelsOk = JSON.stringify(r.panels) === JSON.stringify(s.panels);
      const chartOk = s.lines ? r.lines === s.lines && r.pts === 21 && r.vb === '0 0 640 220' && r.sw === '2.5px' && r.col === V19.p0 && r.grid === V19.line : r.lines === 0;
      ok(`${w}px ${k}: Design Demo default (badge+notice+toggle), struktur V1.9 (${s.stats} stat, ${s.panels.length} panel), ${s.lines ? s.lines + ' chart harian 21 titik, 640×220, 2.5px, palet V1.9' : 'tanpa chart garis'}, tanpa overflow/clipping`,
        r.src === 'design' && r.badge && r.note && r.on === 'Design Demo' && r.stats === s.stats && r.scores === (s.scores || 0) && panelsOk && chartOk && !r.overflow && !r.clipped && !r.over && r.filters === 0, JSON.stringify(r));
    }
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', e => errors.push(e.message));
  /* isolation: rendering every Design Demo report changes neither HAWK state nor localStorage */
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(400);
  const snap = () => p.evaluate(() => JSON.stringify(HL.state).length + '|' + JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])).length);
  const before = await snap();
  for (const k of Object.keys(SPEC)) { await p.evaluate((x) => { location.hash = 'commercial?report=' + x; }, k); await p.waitForTimeout(200); }
  ok('Isolasi: Design Demo tidak menulis ke state HAWK atau localStorage', (await snap()) === before);
  /* determinism: the same date gives the same value whatever the range */
  const tipOf = async (range, idx) => { await p.goto(BASE + 'portal.html#commercial?report=ads&' + range); await p.waitForTimeout(250); return p.evaluate((i) => document.querySelectorAll('.cvr-report svg.cvr-chart')[2].querySelectorAll('.cvr-hit')[i].getAttribute('data-cvr-tip'), idx); };
  const t1 = await tipOf('start=2026-08-01&end=2026-08-21', 9), t2 = await tipOf('start=2026-08-05&end=2026-08-15', 5);
  ok('Deterministik: impressions 10 Agu sama pada rentang berbeda', t1 && t1 === t2, t1 + ' / ' + t2);
  await p.goto(BASE + 'portal.html#commercial?report=ads&start=2026-08-01&end=2026-08-21'); await p.waitForTimeout(250);
  const k1 = await p.locator('.cvr-stat-val').first().innerText();
  await p.goto(BASE + 'portal.html#commercial?report=ads&start=2026-08-01&end=2026-08-21'); await p.waitForTimeout(250);
  ok('Deterministik: KPI sama pada muat ulang', k1 === await p.locator('.cvr-stat-val').first().innerText());
  /* tooltip */
  const hit = p.locator('.cvr-report svg.cvr-chart').nth(2).locator('.cvr-hit').nth(4);
  await hit.hover(); await p.waitForTimeout(150);
  const tip = await p.evaluate(() => { const t = document.querySelector('.cvr-tooltip'); return t && !t.hidden ? { title: t.querySelector('strong').textContent, rows: t.querySelectorAll('.cvr-tip-row').length } : null; });
  ok('Tooltip V1.9 muncul saat hover (tanggal + 3 platform + Overall)', tip && /5 Agu 2026/.test(tip.title) && tip.rows === 4, JSON.stringify(tip));
  /* 93-day rule */
  await p.goto(BASE + 'portal.html#commercial?report=social&start=2026-03-01&end=2026-08-21'); await p.waitForTimeout(300);
  ok('Rentang > 93 hari: chart harian diganti teks V1.9, KPI tetap', (await p.locator('.cvr-report svg.cvr-chart').count()) === 0 && (await p.locator('.cvr-report .cvr-empty').count()) === 3 && (await p.locator('.cvr-stat').count()) === 8);
  /* toggle to Data HAWK and back; Data HAWK keeps report filters and the DATA DEMO badge */
  await p.goto(BASE + 'portal.html#commercial?report=ads&start=2026-08-01&end=2026-08-21'); await p.waitForTimeout(250);
  await p.locator('.cvr-src a', { hasText: 'Data HAWK' }).click(); await p.waitForTimeout(300);
  ok('Toggle ke Data HAWK: sumber existing, filter Platform/Campaign, badge DATA DEMO, rentang tetap', (await p.evaluate(() => location.hash)).includes('r_src=hawk') && (await p.locator('.cvr-report[data-src="hawk"]').count()) === 1 && (await p.locator('.cvr-filters [name=r_platform]').count()) === 1 && (await p.locator('.cvr-head .badge.demo').innerText()).includes('DATA DEMO') && (await p.inputValue('#cv-range [name=start]')) === '2026-08-01');
  ok('Data HAWK Ads: seri harian tanpa sumber = teks V1.9 (tanpa bar chart, tanpa pemecahan angka bulanan)', (await p.locator('.cvr-report .cvr-col').count()) === 0 && (await p.locator('.cvr-report .cvr-empty').count()) === 3);
  await p.locator('.cvr-src a', { hasText: 'Design Demo' }).click(); await p.waitForTimeout(300);
  ok('Toggle kembali ke Design Demo', !(await p.evaluate(() => location.hash)).includes('r_src=hawk') && (await p.locator('.cvr-report[data-src="design"]').count()) === 1);
  /* exception scope: V1.9 surface + palette inside the Commercial Overview only */
  const ov = await p.evaluate(() => ({ canvas: getComputedStyle(document.querySelector('.main')).backgroundColor, card: getComputedStyle(document.querySelector('.cvr-report .card')).borderRadius, btn: getComputedStyle(document.querySelector('#cv-range .btn.primary')).backgroundImage }));
  ok('Overview: canvas V1.9, panel radius 9px, tombol utama tetap --gold-grad', ov.canvas === V19.canvas && ov.card === '9px' && /gradient/.test(ov.btn), JSON.stringify(ov));
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(350);
  const ex = await p.evaluate(() => ({ toggle: document.querySelectorAll('.cvr-src').length, year: getComputedStyle(document.querySelector('.cv-annual polyline:last-of-type')).stroke, kpis: document.querySelectorAll('.cv-kpis .kpi').length }));
  ok('Executive: tanpa toggle sumber, 3 KPI, warna chart V1.9 (2026 = muted gold)', ex.toggle === 0 && ex.kpis === 3 && ex.year === V19.p3, JSON.stringify(ex));
  for (const [r, portal] of [['commercial-budget', 'Commercial'], ['sales-home', 'Sales'], ['pos', 'Operational'], ['hrd-home', 'HRD']]) {
    await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(350);
    const o = await p.evaluate(() => ({ bg: getComputedStyle(document.querySelector('.main')).backgroundColor, v: getComputedStyle(document.querySelector('.main')).getPropertyValue('--cvr-p0').trim() }));
    ok(`${portal} (${r}): exception tidak berlaku di luar Overview (canvas hawk.css, tanpa --cvr-p0)`, o.bg !== V19.canvas && o.v === '', JSON.stringify(o));
  }
  ok('Tanpa console error / pageerror', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
