/* HAWK Commercial · Overview card & button refinement = Master UI V1.9 (W1b, Overview only).
   All 11 Overview reports at 1440/1280/768/390: V1.9 card shape (radius 9, 1px border, no shadow),
   white KPI cards (Owner exception, Overview only), V1.9 button and report-selector shape, compact filter
   fields, full Rupiah values not cut, no page overflow. The same screens opened from their own menus keep
   the HAWK gradient KPI and HAWK button shape. Primary button keeps --gold-grad (Design Lock). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const R = ['exec', 'funnel', 'ads', 'seo', 'social', 'units', 'content', 'design', 'website', 'partnership', 'kol'];
(async () => {
  const b = await chromium.launch(); const errors = [];
  for (const w of [1440, 1280, 768, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } });
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/cartocdn/.test(m.text())) errors.push(m.text()); });
    for (const k of R) {
      await p.goto(BASE + 'portal.html#commercial' + (k === 'exec' ? '' : '?report=' + k)); await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const cs = (sel) => [...document.querySelectorAll('.cv-overview ' + sel)].map(e => getComputedStyle(e));
        return {
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          cut: [...document.querySelectorAll('.cv-overview .kpi .val')].filter(v => v.scrollWidth > v.clientWidth + 1).length,
          cards: cs('.card, .kpi').every(c => c.borderRadius === '9px' && c.boxShadow === 'none'),
          kpiWhite: cs('.kpi').every(c => c.backgroundImage === 'none'),
          btn: cs('.btn').every(c => c.borderRadius === '6px' && c.boxShadow === 'none'),
          primaryGold: cs('.cv-filters .btn.primary').every(c => /gradient/.test(c.backgroundImage)),
          links: cs('.cv-report-link').length === 11 && cs('.cv-report-link').every(c => c.borderRadius === '6px' && parseFloat(c.fontSize) === 12),
          fields: cs('.cv-filters select, .cv-filters input[type=date]').every(c => c.borderRadius === '6px' && c.paddingTop === '8px')
        };
      });
      ok(`${w}px ${k}: card/KPI V1.9 (radius 9, tanpa shadow, KPI putih), button & selector V1.9, field compact, Rupiah utuh, tanpa overflow`, !r.overflow && !r.cut && r.cards && r.kpiWhite && r.btn && r.primaryGold && r.links && r.fields, JSON.stringify(r));
    }
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  for (const r of ['digital?view=ads', 'social?view=analytics', 'studio?view=board']) {
    await p.goto(BASE + 'portal.html#' + r); await p.waitForTimeout(500);
    const s = await p.evaluate(() => { const k = document.querySelector('#view .kpi[class*="g-"]'), bt = document.querySelector('#view .btn'); return { grad: !k || getComputedStyle(k).backgroundImage !== 'none', rad: bt ? getComputedStyle(bt).borderRadius : '' }; });
    ok(`Layar sumber #${r} tetap gaya HAWK (KPI gradien, button HAWK)`, s.grad && s.rad !== '6px', JSON.stringify(s));
  }
  ok('Tanpa error konsol', !errors.length, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})();
