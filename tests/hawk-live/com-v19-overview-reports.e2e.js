/* W1b · Overview remaining reports = Master UI V1.9 report layout (10 reports; Executive Performance Summary unchanged).
   Checks per report: V1.9 section order (stat rows, panels, Insight Summary), stat count, grid columns per viewport,
   no page overflow / clipped values / overlapping siblings at 1440/1280/768/390, Data Not Available states carry no
   figures, report filters stay on Overview, source links remain, Executive keeps its own layout, no console errors.
   Run: node tests/hawk-live/com-v19-overview-reports.e2e.js (static server on :8811 or BASE). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const SPEC = {
  funnel: { stats: 0, scores: 5, panels: ['Awareness Breakdown', 'Interest Breakdown', 'Desire Breakdown', 'Leads Breakdown', 'Deals Breakdown', 'Insight Summary'] },
  ads: { stats: 8, panels: ['Return on Ad Spend', 'WhatsApp Leads', 'Digital Ads Impressions', 'Digital Ads Clicks', 'Ads by Platform', 'Insight Summary'] },
  seo: { stats: 4, panels: ['Technical Health Score', 'SEO Execution', 'Keyword Ranking & Activity Details'] },
  social: { stats: 8, panels: ['Reach by Platform', 'Interactions by Platform', 'New Followers by Platform', 'Content Published by Platform', 'Top Performing Content by Views', 'Insight Summary'] },
  units: { stats: 0, panels: ['Social Growth by Business Unit'] },
  content: { stats: 4, panels: ['Production by Format and Member', 'Work Evidence'] },
  design: { stats: 4, panels: ['Completion Status by Brand', 'Delivery Progress per Week', 'Brand Placement', 'Insight Summary', 'Design Work & Placements'] },
  website: { stats: 4, panels: ['Project Status', 'Website Optimization', 'Recorded Website Milestones'] },
  partnership: { stats: 4, panels: ['B2B Activities'] },
  kol: { stats: 3, panels: ['Media Partner & KOL'] }
};
const COLS = { 1440: { stats: 4, two: 2, funnel: 5 }, 1280: { stats: 4, two: 2, funnel: 5 }, 768: { stats: 2, two: 1, funnel: 3 }, 390: { stats: 2, two: 1, funnel: 2 } };
(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const w of [1440, 1280, 768, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 } });
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    for (const [k, s] of Object.entries(SPEC)) {
      await p.goto(BASE + 'portal.html#commercial?report=' + k + '&r_src=hawk'); await p.waitForTimeout(350);
      const r = await p.evaluate(() => {
        const rep = document.querySelector('.cvr-report'); if (!rep) return null;
        const cols = (sel) => { const e = rep.querySelector(sel); return e ? getComputedStyle(e).gridTemplateColumns.split(' ').length : 0; };
        const overlap = [...rep.querySelectorAll('.cvr-stats, .cvr-two, .cvr-funnel, .cvr-funnel-detail')].some(g => { const rs = [...g.children].map(c => c.getBoundingClientRect()); return rs.some((a, i) => rs.some((c, j) => j > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)); });
        const clipped = [...rep.querySelectorAll('.cvr-stat-val, .cvr-contrib-val strong, .card-head h2')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
        const cardOver = [...rep.querySelectorAll('.card')].filter(c => c.getBoundingClientRect().right > rep.getBoundingClientRect().right + 1).length;
        const na = [...rep.querySelectorAll('.cvr-na, .cvr-stat-na')];
        return {
          stats: rep.querySelectorAll('.cvr-stat').length, scores: rep.querySelectorAll('.cvr-fscore').length,
          panels: [...rep.querySelectorAll('.cv-panel > .card-head h2')].map(h => h.textContent.trim()),
          cStats: cols('.cvr-stats'), cTwo: cols('.cvr-two'), cFunnel: cols('.cvr-funnel'),
          overflow: document.documentElement.scrollWidth > innerWidth, overlap, clipped, cardOver,
          naOk: na.every(e => /Data Not Available/.test(e.innerText) && !/\d{2,}/.test((e.querySelector('.cvr-stat-val') || { innerText: '' }).innerText)),
          embed: !!document.querySelector('.cv-embed'), src: document.querySelector('.cv-report-head a.btn')?.getAttribute('href') || ''
        };
      });
      if (!r) { ok(`${w}px ${k}: report V1.9 dirender`, false); continue; }
      const c = COLS[w];
      const order = JSON.stringify(r.panels) === JSON.stringify(s.panels);
      const grid = (!r.stats || r.cStats === c.stats) && (r.cTwo === 0 || r.cTwo === c.two) && (!s.scores || r.cFunnel === c.funnel);
      ok(`${w}px ${k}: struktur V1.9 (${s.stats} stat, ${s.panels.length} panel berurutan), grid ${c.stats}/${c.two} kolom, tanpa overflow/overlap/clipping, Data Not Available tanpa angka`,
        order && r.stats === s.stats && (s.scores || 0) === r.scores && grid && !r.overflow && !r.overlap && !r.clipped && !r.cardOver && r.naOk && !r.embed && r.src.startsWith('#'), JSON.stringify(r));
    }
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(400);
  ok('Executive Performance Summary tetap layout sendiri (3 KPI, panel exec, tanpa layout report baru)', (await p.locator('.cv-kpis .kpi').count()) === 3 && (await p.locator('.cvr-report').count()) === 0 && (await p.locator('.cv-panel', { hasText: 'Annual Revenue Comparison' }).count()) === 1);
  await p.goto(BASE + 'portal.html#commercial?report=ads&start=2026-08-01&end=2026-08-21&r_src=hawk'); await p.waitForTimeout(300);
  await p.selectOption('.cvr-filters [name=r_platform]', 'Google Ads'); await p.waitForTimeout(300);
  ok('Filter Platform Ads tetap di Overview (r_platform) dan tabel hanya Google Ads', (await p.evaluate(() => location.hash)).includes('r_platform=Google') && (await p.locator('.cvr-report tbody tr').count()) === 1);
  await p.goto(BASE + 'portal.html#commercial?report=social&start=2026-07-20&end=2026-08-05&r_src=hawk'); await p.waitForTimeout(300);
  ok('Social lintas bulan: metrik platform Data Not Available, publikasi tetap dihitung', (await p.locator('.cvr-stat-na').count()) === 7 && (await p.locator('.cvr-stat', { hasText: 'Content Published' }).locator('.cvr-stat-val').innerText()) !== '—');
  await p.goto(BASE + 'portal.html#commercial?report=design&start=2026-08-01&end=2026-08-07&r_src=hawk'); await p.waitForTimeout(300);
  ok('Design mengikuti rentang tanggal (minggu pertama Agustus: 1 baris minggu)', (await p.locator('.cv-panel', { hasText: 'Delivery Progress per Week' }).locator('tbody tr').count()) === 1);
  await p.goto(BASE + 'portal.html#digital?view=ads'); await p.waitForTimeout(300);
  ok('Layar sumber Digital Growth tidak memakai layout report Overview', (await p.locator('.cvr-report').count()) === 0 && (await p.locator('.kpi').count()) >= 1);
  ok('Tanpa error konsol', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
