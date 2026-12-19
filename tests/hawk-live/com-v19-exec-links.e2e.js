/* HAWK Commercial · W1b Executive Performance Summary Link Refinement.
   Every link in Overview › Executive Performance Summary (also when embedded in Reporting Center › Report Preview)
   either opens a native Commercial V1.9 menu tab (no legacy screen, no .cv-embed frame, no other portal) or is
   disabled in place (href="#", aria-disabled, tabindex -1, click prevented: no hash change, no hashchange event,
   no scroll jump). Swept across every demo role, data conditions, desktop and mobile; each distinct link is clicked
   and the rendered destination is inspected. Layout and figures are unchanged (same panels, same KPI values). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const MENUS = ['commercial', 'com-my-workspace', 'com-work-management', 'campaign', 'digital', 'com-social', 'studio', 'com-branding', 'com-sales-b2b', 'commercial-budget', 'com-xrace', 'com-reporting', 'com-asset-library', 'com-settings'];
const NATIVE = ['#com-reporting?cvtab=finance', '#commercial-budget?cvtab=overview', '#digital?cvtab=attribution', '#com-xrace?cvtab=daily'];
const STATES = ['', '?start=2026-08-01&end=2026-08-15', '?start=2026-07-01&end=2026-07-31', '?outlet=ubud', '?period=2026-08&outlet=ubud', '?start=2025-01-01&end=2025-01-31', '?state=loading', '?state=error'];
(async () => {
  const b = await chromium.launch(); const errors = [];
  const run = async (dev, vp, roles, scenes) => {
    const p = await b.newPage({ viewport: vp });
    p.on('pageerror', e => errors.push(dev + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(dev + ': ' + m.text()); });
    await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(200);
    const setRole = (r) => p.evaluate((r) => { localStorage.removeItem('hawk-integrated-demo-v1'); const pr = JSON.parse(localStorage.getItem('hawk-live-prefs-v1') || '{}'); pr.role = r; localStorage.setItem('hawk-live-prefs-v1', JSON.stringify(pr)); }, r);
    const links = () => p.evaluate(() => {
      /* loading / error simulation renders no Executive content (only the report header, filters and "Coba lagi") */
      const root = document.querySelector('#view .cv-report-content') || document.querySelector('#view .cv-overview');
      return [...root.querySelectorAll('a[href]')].filter(a => !a.closest('.cv-report-nav, nav, form, .cv-report-link') && !a.classList.contains('cv-report-link')).map(a => ({ href: a.getAttribute('href'), off: a.getAttribute('aria-disabled') === 'true', tab: a.getAttribute('tabindex'), key: a.dataset.cvOff || '', label: (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50) }));
    });
    /* 1 · static sweep: every role × data condition */
    for (const role of roles) {
      await setRole(role);
      for (const s of scenes) {
        await p.goto(BASE + 'portal.html' + s); await p.reload(); await p.waitForTimeout(220);
        const L = await links();
        const bad = L.filter(l => l.off ? !(l.href === '#' && l.tab === '-1' && l.key) : !NATIVE.some(n => l.href.startsWith(n)));
        const legacy = L.filter(l => /commercial-drill|#screens|#mrf|#reservation|#pos|#sales|#hrd|#finance|#operational/.test(l.href));
        ok(`${dev} ${role} ${s}: ${L.length} link · ${L.filter(l => l.off).length} nonaktif · semua native V1.9 / nonaktif`, bad.length === 0 && legacy.length === 0, JSON.stringify(bad.concat(legacy).slice(0, 3)));
      }
    }
    /* 2 · click every distinct link once (default role) */
    await setRole('commercial-manager');
    for (const s of scenes.filter(x => !/state=|2025-01/.test(x))) {
      await p.goto(BASE + 'portal.html' + s); await p.reload(); await p.waitForTimeout(220);
      const L = await links(); const seen = new Set();
      const uniq = L.map((l, i) => ({ ...l, i })).filter(l => { const k = (l.off ? 'off:' + l.key : l.href.split('&q=')[0]) + '|' + l.label.split(' ')[0]; if (seen.has(k)) return false; seen.add(k); return true; });
      let okOff = 0, okOn = 0; const fails = [];
      for (const l of uniq) {
        await p.goto(BASE + 'portal.html' + s); await p.waitForTimeout(200);
        await p.evaluate(() => { window.__hc = 0; window.addEventListener('hashchange', () => window.__hc++); });
        const el = p.locator('#view .cv-report-content a[href]:not(.cv-report-nav a)').nth(l.i);
        await el.evaluate(e => { const d = e.closest('details'); if (d) d.open = true; e.scrollIntoView({ block: 'center' }); });
        const before = await p.evaluate(() => ({ h: location.hash, y: Math.round(scrollY) }));
        await el.click({ force: true }); await p.waitForTimeout(260);
        const a = await p.evaluate(() => { const v = document.querySelector('#view'); return { h: location.hash, y: Math.round(scrollY), hc: window.__hc, portal: document.body.dataset.activePortal, embed: !!v.querySelector('.cv-embed'), tabs: !!v.querySelector('.cvw-tabs, .cv-tabs'), cur: [...document.querySelectorAll('#nav a.cur')].map(x => x.innerText.trim()), len: v.innerText.trim().length }; });
        if (l.off) { if (a.h === before.h && a.hc === 0 && a.y === before.y) okOff++; else fails.push(['off', l.label, JSON.stringify(a)]); }
        else {
          const route = l.href.slice(1).split('?')[0];
          if (a.h === l.href && MENUS.includes(route) && !a.embed && a.tabs && a.portal === 'Commercial' && a.len > 200) okOn++; else fails.push(['on', l.label, l.href, JSON.stringify(a)]);
        }
      }
      ok(`${dev} ${s}: klik ${okOn} link aktif → tab native V1.9 (tanpa frame), ${okOff} link nonaktif → tanpa perubahan hash/scroll`, fails.length === 0 && okOn > 0 && okOff > 0, JSON.stringify(fails.slice(0, 2)));
    }
    /* 3 · Buat tindakan (action, not navigation) → task link opens native Daily Race */
    await p.goto(BASE + 'portal.html#commercial?start=2026-08-01&end=2026-08-15'); await p.reload(); await p.waitForTimeout(220);
    await p.evaluate(() => { document.querySelector('.cv-insight-detail').open = true; });
    const h0 = await p.evaluate(() => location.hash);
    await p.locator('.cv-insight-detail [data-action="cx:task-create"]').first().click(); await p.waitForTimeout(260);
    const tl = await p.evaluate(() => { const d = document.querySelector('.cv-insight-detail'); if (d) d.open = true; return { h: location.hash, a: [...document.querySelectorAll('.cv-insight-detail a[href]')].map(a => a.getAttribute('href')) }; });
    ok(`${dev} Buat tindakan: tetap di Overview, tautan tugas → X-Race & KPI › Daily Race (V1.9) dengan rentang`, tl.h === h0 && tl.a.length >= 1 && tl.a.every(h => h === '#com-xrace?cvtab=daily&start=2026-08-01&end=2026-08-15'), JSON.stringify(tl));
    await p.locator('.cv-insight-detail a[href^="#com-xrace"]').first().click(); await p.waitForTimeout(260);
    ok(`${dev} tautan tugas membuka Daily Race V1.9 tanpa frame`, await p.evaluate(() => location.hash.startsWith('#com-xrace?cvtab=daily') && !document.querySelector('#view .cv-embed') && document.body.dataset.activePortal === 'Commercial'));
    await p.evaluate(() => localStorage.removeItem('hawk-integrated-demo-v1'));
    /* 4 · disabled state is accessible and visually quiet; layout untouched */
    await p.goto(BASE + 'portal.html#commercial'); await p.reload(); await p.waitForTimeout(220);
    const st = await p.evaluate(() => { const offs = [...document.querySelectorAll('#view a[data-cv-off]')]; const cs = offs.map(a => getComputedStyle(a).cursor); return { n: offs.length, title: offs.every(a => a.title.length > 10), cursor: cs.every(c => c === 'default'), ariaOk: offs.every(a => a.getAttribute('aria-disabled') === 'true' && a.getAttribute('href') === '#' && a.tabIndex === -1), over: document.documentElement.scrollWidth - innerWidth }; });
    ok(`${dev} link nonaktif: aria-disabled, tabindex -1, title alasan, cursor default (${st.n})`, st.n > 0 && st.title && st.cursor && st.ariaOk, JSON.stringify(st));
    ok(`${dev} halaman tidak overflow horizontal`, st.over <= 1, String(st.over));
    const kb = await p.evaluate(() => { const offs = new Set(document.querySelectorAll('#view a[data-cv-off]')); return [...document.querySelectorAll('#view a[href], #view button')].filter(e => e.tabIndex >= 0).some(e => offs.has(e)); });
    ok(`${dev} link nonaktif tidak masuk urutan Tab keyboard`, !kb);
    await p.close();
  };
  await run('desktop', { width: 1440, height: 1000 }, ['owner', 'commercial-manager', 'sales-manager', 'reservation-staff', 'b2b-staff', 'finance-manager', 'hrd'], STATES.map(s => '#commercial' + s).concat(['#com-reporting?cvtab=preview']));
  await run('mobile', { width: 390, height: 844 }, ['owner', 'commercial-manager'], ['#commercial', '#commercial?start=2026-08-01&end=2026-08-15', '#com-reporting?cvtab=preview']);

  /* 5 · figures and structure unchanged (same values as main baseline) */
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.goto(BASE + 'portal.html#commercial'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(250);
  const vals = await p.$$eval('.cv-kpis .kpi .val', e => e.map(x => x.innerText.trim()));
  ok('Nilai KPI tidak berubah (Rp 4.130.000.000 · 4.885 · Rp 740.940)', vals.join('|') === 'Rp 4.130.000.000|4.885|Rp 740.940', vals.join('|'));
  const panels = (await p.locator('.cv-grid .cv-panel .card-head h2').allInnerTexts()).map(s => s.replace(/\s*SIMULASI$/, '').trim());
  ok('8 panel V1.9 tetap berurutan', panels.join('|') === 'Annual Revenue Comparison|Budget Realization|Return on Marketing Investment|Tracking by Channel Group|Tracking by Country|Cancellation Reason by Branch|Revenue by Branch|Executive Insight', panels.join('|'));
  const labels = await p.$$eval('.cv-panel .card-head a', as => as.map(a => a.innerText.trim()));
  ok('Label "Rincian ›" tetap di setiap panel (7)', labels.length === 7 && labels.every(t => t === 'Rincian ›'), labels.join('|'));
  ok('Label role line tetap: Rincian revenue · Budget Management · Peta layar', (await p.locator('.cv-role-links').innerText()).replace(/\s+/g, ' ').trim() === 'Rincian revenue · Budget Management · Peta layar');
  /* the 10 other reports keep their own links (not touched by this change) */
  for (const r of ['funnel', 'kol']) { await p.goto(BASE + 'portal.html#commercial?report=' + r + '&r_src=hawk'); await p.waitForTimeout(220); ok(`Laporan ${r} (Data HAWK) tanpa link nonaktif Exec`, (await p.locator('#view a[data-cv-off]').count()) === 0); }
  /* legacy drill route itself stays reachable (W1c–W5 compatibility) */
  await p.goto(BASE + 'portal.html#commercial-drill?metric=revenue&period=2026-08'); await p.waitForTimeout(250);
  ok('Route F1-03 commercial-drill tetap ada (tidak dihapus)', (await p.locator('#view table').count()) > 0);
  await p.close();

  ok('Tidak ada console / page error', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\n${pass} lulus, ${fail} gagal`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
