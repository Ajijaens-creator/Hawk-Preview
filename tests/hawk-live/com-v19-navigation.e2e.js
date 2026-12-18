/* HAWK Commercial · W1b Navigation & Legacy Route Migration.
   Commercial V1.9 is the single primary UI: every internal Commercial link lands on a V1.9 tab, report, drawer or
   (for existing screens that still hold demo actions, exports or analysis not rebuilt in V1.9 = W1c) inside the V1.9
   frame (.cv-embed: menu › tab, function name, way back). Legacy routes without a function of their own are aliases of
   their V1.9 tab (history entry replaced, one hop, context kept). Runtime check, not a text search: every destination
   is opened and the rendered page is inspected. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const MENUS = ['com-my-workspace', 'com-work-management', 'campaign', 'digital', 'com-social', 'studio', 'com-branding', 'com-sales-b2b', 'commercial-budget', 'com-xrace', 'com-reporting', 'com-asset-library', 'com-settings'];
const REPORTS = ['exec', 'funnel', 'ads', 'seo', 'social', 'units', 'content', 'design', 'website', 'partnership', 'kol'];
const ALIAS = [['campaign?view=calendar&period=2026-07&outlet=ubud', '#campaign?cvtab=calendar&mo=2026-07&outlet=ubud'], ['brand?view=assets&q=Logo', '#com-asset-library?cvtab=brand&q=Logo'], ['commercial-kpi', '#com-xrace?cvtab=kpi'], ['commercial-status', '#com-xrace?cvtab=performance']];
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (h) => { await p.goto(BASE + 'portal.html' + h); await p.waitForTimeout(200); };
  const hash = () => p.evaluate(() => location.hash);
  const page = () => p.evaluate(() => { const v = document.querySelector('#view'); return { hash: location.hash, portal: document.body.dataset.activePortal, embed: !!v.querySelector('.cv-embed'), inner: !!v.querySelector('.cv-tab-content'), framed: !v.querySelector('.cv-tab-content') || !!v.querySelector('.cv-embed .cv-tab-content'), ov: !!v.querySelector('.cv-overview'), tabs: !!v.querySelector('.cv-tabs, .cvw-tabs'), len: v.innerText.trim().length, cur: [...document.querySelectorAll('#nav a.cur')].map(a => a.innerText.trim()) }; });

  /* 1 · V1.9 start set: 14 menus, every tab, 11 reports × Design Demo / Data HAWK */
  await go('#commercial');
  const start = ['#commercial'];
  REPORTS.forEach(r => { start.push('#commercial?report=' + r); start.push('#commercial?report=' + r + '&r_src=hawk'); });
  for (const m of MENUS) {
    await go('#' + m);
    const st = await page();
    ok(`${m}: menu opens the V1.9 layout`, !st.embed && !st.inner && st.tabs && st.len > 80, JSON.stringify(st));
    const tabs = await p.$$eval('.cv-tabs a, .cvw-tabs a', as => as.map(a => a.getAttribute('href')));
    tabs.forEach(t => start.push(t));
  }
  const uniq = [...new Set(start)];
  ok('Start set: 14 menus + all tabs + 22 Overview report views', uniq.length > 80, String(uniq.length));

  /* 2 · Runtime sweep: open every internal link found on every V1.9 page and inspect the rendered destination */
  const links = new Map();
  for (const h of uniq) {
    await go(h);
    const st = await page();
    if (st.embed || st.inner) { ok(`Start page ${h} is V1.9`, false, JSON.stringify(st)); continue; }
    const ls = await p.$$eval('#view a[href^="#"], #nav a[href^="#"]', as => as.map(a => [a.getAttribute('href'), (a.innerText || '').trim().slice(0, 40)]));
    ls.forEach(([href, label]) => { const k = href.split('?')[0] + '?' + new URLSearchParams(href.split('?')[1] || '').getAll('view').join() + '|' + (new URLSearchParams(href.split('?')[1] || '').get('cvtab') || '') + '|' + ['rec', 'work', 'id', 'content', 'new', 'add'].filter(x => new URLSearchParams(href.split('?')[1] || '').has(x)).join(); if (!links.has(k)) links.set(k, { href, label, from: h }); });
  }
  let commercial = 0, bad = [], embedded = 0;
  for (const { href, label, from } of links.values()) {
    await go(href);
    const st = await page();
    if (st.portal !== 'Commercial' || /^#commercial-dx/.test(st.hash)) continue; /* Demo Experience Center has its own test-lab layout (checked below) */
    commercial++;
    if (st.embed) embedded++;
    if (!st.framed || st.len < 40 || (!st.tabs && !st.ov && !st.embed)) bad.push(`${from} → ${href} (${label}) ${JSON.stringify(st)}`);
  }
  ok(`Sweep: ${commercial} Commercial destinations opened, none renders an existing screen outside the V1.9 frame or a blank page`, bad.length === 0 && commercial > 150, bad.slice(0, 5).join(' || '));
  ok(`Sweep: existing screens reached from V1.9 always sit in the V1.9 frame (${embedded})`, embedded > 10);

  /* 3 · Aliases: direct URL, context kept, history entry replaced, no loop */
  for (const [from, to] of ALIAS) {
    await go('#commercial-budget?cvtab=plan');
    await p.evaluate((h) => { location.hash = h; }, from); await p.waitForTimeout(250);
    const st = await page();
    ok(`Alias #${from} → ${to}`, st.hash === to && !st.embed && !st.inner && st.tabs, st.hash);
    await p.goBack(); await p.waitForTimeout(200);
    ok(`Alias #${from}: Back returns to the previous page (no redirect loop)`, (await hash()) === '#commercial-budget?cvtab=plan', await hash());
    await p.goForward(); await p.waitForTimeout(200);
    ok(`Alias #${from}: Forward returns to the V1.9 tab`, (await hash()) === to, await hash());
    await p.reload(); await p.waitForTimeout(250);
    ok(`Alias #${from}: refresh stays on the V1.9 tab`, (await hash()) === to && !(await page()).inner);
  }

  /* 4 · Existing screens with unique functions: V1.9 frame, labelled by function, way back to the V1.9 tab */
  const embeds = [['digital?view=ads', 'digital', 'ads', 'Ads Analysis'], ['social?view=calendar&range=custom&start=2026-08-03&end=2026-08-06', 'com-social', 'publishing', 'Publication Calendar'], ['kol', 'com-social', 'kol', 'KOL Pipeline'], ['studio?view=board', 'studio', 'board', 'Production Board'], ['commercial-budget?view=requests', 'commercial-budget', 'finance', 'MRF Requests'], ['budget-2027', 'commercial-budget', 'plan', 'Master Budget 2027'], ['commercial-team', 'com-xrace', 'daily', 'Ambidex'], ['brand?view=messages', 'com-asset-library', 'messages', 'Message Library'], ['digital?view=quality', 'com-reporting', 'validation', 'Data Quality'], ['mentor', 'digital', 'research', 'AI Marketing Mentor'], ['attribution', 'digital', 'attribution', 'Attribution'], ['campaign-detail?id=CMP-002', 'campaign', 'planner', 'Campaign Detail'], ['kol?id=KOL-001', 'com-social', 'kol', 'KOL Detail'], ['studio?view=tasks', 'com-my-workspace', 'tasks', 'Content Production Tasks']];
  for (const [r, menu, tab, label] of embeds) {
    await go('#' + r);
    const st = await page();
    const head = await p.evaluate(() => { const e = document.querySelector('.cv-embed'); return e ? { h: e.querySelector('h2').innerText, k: e.querySelector('.cv-embed-kicker').innerText, back: (e.querySelector('.cv-embed-back') || {}).getAttribute?.('href') } : null; });
    ok(`#${r}: inside the V1.9 frame, labelled "${label}"`, st.embed && head && head.h.includes(label) && /Existing workflow/i.test(head.k), JSON.stringify(head));
    const tabsV19 = await p.$$eval('.cv-tabs a', as => as.every(a => /cvtab=/.test(a.getAttribute('href'))));
    ok(`#${r}: V1.9 tab row opens V1.9 tabs only`, tabsV19);
    if (head && head.back) { await p.click('.cv-embed-back'); await p.waitForTimeout(200); const s2 = await page(); ok(`#${r}: "‹ back" opens ${menu} › ${tab} (V1.9)`, s2.hash === `#${menu}?cvtab=${tab}` && !s2.embed && !s2.inner, s2.hash); }
  }
  /* range context travels from an existing screen to the V1.9 tab row */
  await go('#social?view=calendar&range=custom&start=2026-08-03&end=2026-08-06');
  const tabHref = await p.locator('.cv-tabs a', { hasText: 'Social Media Analytics' }).getAttribute('href');
  ok('Tab row from an existing screen keeps the date range', tabHref === '#com-social?cvtab=analytics&start=2026-08-03&end=2026-08-06', tabHref);
  /* legacy demo actions still work inside the frame (no logic change) */
  await go('#kol?view=pipeline');
  const adv = p.locator('.cv-embed [data-action="cx:kol-advance"]').first();
  if (await adv.count()) { await adv.click(); await p.waitForTimeout(250); ok('Existing demo action inside the frame still runs (KOL advance) and stays in the frame', /tersimpan|berlaku/i.test(await p.locator('.status').innerText()) && (await page()).embed); }
  else ok('Existing demo action inside the frame still runs (KOL advance)', false, 'no kol-advance button');

  /* 5 · Overview drill-downs → V1.9 destinations with context */
  for (const r of REPORTS.filter(x => x !== 'exec')) for (const src of ['', '&r_src=hawk']) {
    await go(`#commercial?report=${r}&start=2026-08-01&end=2026-08-15${src}`);
    const h = await p.locator('.cv-report-head a.btn', { hasText: 'Buka di' }).getAttribute('href');
    ok(`Overview ${r}${src ? ' (Data HAWK)' : ''}: "Buka di" → V1.9 tab with range`, /^#[a-z0-9-]+\?cvtab=[a-z-]+&start=2026-08-01&end=2026-08-15$/.test(h), h);
    await p.click('.cv-report-head a.btn:has-text("Buka di")'); await p.waitForTimeout(200);
    const st = await page();
    ok(`Overview ${r}${src ? ' (Data HAWK)' : ''}: "Buka di" opens the V1.9 tab`, !st.embed && !st.inner && st.tabs, st.hash);
  }
  await go('#commercial?report=kol&r_src=hawk');
  const row = await p.locator('.cvr-report table a').first().getAttribute('href');
  ok('Overview KOL report: partner row → Social Media › KOL & Endorsement record drawer', /^#com-social\?cvtab=kol&rec=/.test(row), row);
  await p.locator('.cvr-report table a').first().click(); await p.waitForTimeout(250);
  ok('KOL record drawer opens on the V1.9 tab', (await p.locator('.cvw-drawer, .cvw-overlay').count()) > 0 && !(await page()).embed);
  for (const [r, title, want] of [['content', 'Production by Format and Member', '#studio?cvtab=board'], ['design', 'Completion Status by Brand', '#com-branding?cvtab=identity'], ['design', 'Brand Placement', '#com-branding?cvtab=placement'], ['kol', 'Media Partner & KOL', '#com-social?cvtab=kol']]) {
    await go(`#commercial?report=${r}&r_src=hawk`);
    const h = await p.evaluate((t) => { const pn = [...document.querySelectorAll('.cvr-panel')].find(x => x.querySelector('h2,h3')?.innerText.trim() === t); const a = pn && pn.querySelector('.card-head a, a.cv-more, a.more'); return a ? a.getAttribute('href') : null; }, title);
    ok(`Overview ${r} › ${title}: "Rincian" → ${want}`, h === want, String(h));
  }
  /* Executive Summary: drill keeps the Overview range, Back returns to the same Overview; Budget → V1.9 Budget Management */
  await go('#commercial?start=2026-08-01&end=2026-08-15');
  await p.locator('.cv-kpis a.kpi-btn').first().click(); await p.waitForTimeout(250);
  let st = await page();
  ok('Exec KPI drill: F1-03 inside the V1.9 Overview frame, Overview active', st.hash.startsWith('#commercial-drill?metric=revenue') && /ovs=2026-08-01/.test(st.hash) && /ove=2026-08-15/.test(st.hash) && st.embed && st.cur.join() === 'Overview', st.hash);
  const tabsKeep = await p.$$eval('#view nav.tabs a', as => as.every(a => /ovs=2026-08-01/.test(a.getAttribute('href'))));
  ok('Drill metric tabs keep the Overview range', tabsKeep);
  await p.click('a.back'); await p.waitForTimeout(250);
  ok('Drill "Kembali ke Overview" → same Overview range', (await hash()) === '#commercial?start=2026-08-01&end=2026-08-15', await hash());
  const budget = await p.evaluate(() => { const pn = [...document.querySelectorAll('.cv-panel')].find(x => /Budget Realization/.test(x.innerText)); const a = pn && pn.querySelector('.card-head a'); return a && a.getAttribute('href'); });
  ok('Exec Budget Realization → Budget Management › Budget Overview (V1.9) with range', budget === '#commercial-budget?cvtab=overview&start=2026-08-01&end=2026-08-15', String(budget));
  await p.goBack(); await p.waitForTimeout(200);
  ok('Back from Overview returns to the drill (history intact)', (await hash()).startsWith('#commercial-drill'));

  /* 6 · Cross-portal navigation unchanged */
  await go('#commercial');
  await p.goto(BASE + 'portal.html#hrd'); await p.waitForTimeout(250);
  ok('Cross-portal: HRD opens, no Commercial alias applied', (await p.evaluate(() => document.body.dataset.activePortal)) !== 'Commercial');
  await p.goto(BASE + 'portal.html#commercial-dx'); await p.waitForTimeout(250);
  ok('Demo Experience Center (Commercial) still opens', (await p.locator('#view').innerText()).trim().length > 100);

  /* 7 · Mobile 390: frame stacks, no horizontal overflow, drawer opens */
  await p.setViewportSize({ width: 390, height: 844 });
  for (const h of ['#digital?view=ads', '#commercial-drill?metric=revenue&period=2026-08', '#com-social?cvtab=kol&rec=KOL-001']) {
    await go(h);
    const m = await p.evaluate(() => { const e = document.querySelector('.cv-embed-head'); return { col: e ? getComputedStyle(e).flexDirection : 'none', over: document.documentElement.scrollWidth - innerWidth }; });
    ok(`Mobile 390 ${h}: frame stacked, page does not overflow horizontally`, (m.col === 'column' || m.col === 'none') && m.over <= 1, JSON.stringify(m));
  }

  ok('No console / page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\n${pass} lulus, ${fail} gagal`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
