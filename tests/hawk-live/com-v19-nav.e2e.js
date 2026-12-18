/* HAWK Commercial · W1b iterasi 2: struktur menu & navigasi = Master UI V1.9.
   14 menu datar dalam 4 grup, tab per halaman (nama, urutan, default), active state sidebar + tab,
   tab tanpa fungsi = Under Development, semua route/view Commercial existing tetap terjangkau
   (menu Commercial Operations: layout V1.9 di tab, layar existing lewat baris "Existing" .cvo-subtabs)
   (My Workspace › My Tasks: tampilan tugas Content Creator lama dijangkau lewat tautan .cvw-existing). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8811/hawk-live/';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name + (info ? ' · ' + info : '')); } };
const V19 = {
  'Workspace': { 'Overview': null, 'My Workspace': ['My Tasks', 'My Requests', 'My Calendar', 'My Approvals', 'My Performance'], 'Work Management': ['Board', 'List', 'Calendar', 'Requests', 'Review & Approval'] },
  'Commercial Operations': { 'Campaign Management': ['Campaign Planner', 'Campaign Board', 'Campaign Calendar', 'Campaign Performance', 'Templates'], 'Digital Growth': ['Paid Advertising', 'SEO & SEM', 'Website Management', 'Online Reputation', 'Audience & Attribution', 'Research & Experiments'], 'Social Media': ['Content Planning', 'Publishing Calendar', 'Social Media Analytics', 'KOL & Endorsement', 'Partnership Inquiries', 'Community Management'], 'Content Creator': ['Production Board', 'Production Calendar', 'Photo & Video Projects', 'Review & Revision'], 'Branding': ['Design Board', 'Design Requests', 'Brand Identity', 'Brand Placement', 'Design Performance'], 'Sales B2B': ['Sales Activities', 'Partner Visits & Follow-up', 'Target & Realization', 'B2B Performance'] },
  'Management & Performance': { 'Budget Management': ['Budget Overview', 'Budget Plan', 'Finance Status', 'Reconciliation'], 'X-Race & KPI': ['SER', 'Race Vegen', 'Race Beacon', 'Daily Race', 'Race 2 Re', 'KPI Realization', 'Performance'], 'Reporting Center': ['Report Sources', 'Data Validation', 'Finance References', 'Report Preview', 'Export'] },
  'Resources': { 'Asset Library': ['All Assets', 'Brand Assets', 'Photo Library', 'Video Library', 'Design Assets', 'Templates & References', 'Message Library'], 'Settings': ['Master References', 'Workflow Configuration', 'User & Access Information', 'System States'] }
};
(async () => {
  const b = await chromium.launch(); const errors = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(600);
  const groups = (await p.locator('#nav .nav-sec-btn').allInnerTexts()).map(s => s.trim());
  ok('4 grup menu sesuai V1.9', groups.join('|') === Object.keys(V19).join('|'), groups.join('|'));
  const side = await p.$$eval('#nav .nav-items a', as => as.filter(a => a.offsetParent && !a.classList.contains('nav-dx')).map(a => [a.getAttribute('href'), a.innerText.trim()]));
  const want = Object.values(V19).flatMap(g => Object.keys(g));
  ok('14 menu, nama & urutan identik V1.9', side.map(x => x[1]).join('|') === want.join('|'), side.map(x => x[1]).join('|'));
  ok('Sidebar tanpa submenu (datar seperti V1.9)', (await p.locator('#nav .nav-grp, #nav .nav-tog').count()) === 0);
  const reach = new Set();
  for (const [href, name] of side) {
    await p.goto(BASE + 'portal.html' + href); await p.waitForTimeout(250);
    const cur = (await p.locator('#nav a.cur').allInnerTexts()).map(s => s.trim());
    ok(`${name}: sidebar aktif`, cur.length === 1 && cur[0] === name, cur.join(','));
    ok(`${name}: judul halaman`, (await p.locator('h1').innerText()) === name);
    const exp = want.includes(name) && Object.values(V19).find(g => name in g)[name];
    if (!exp) { ok(`${name}: tanpa baris tab (report navigation V1.9, 11 laporan)`, (await p.locator('.cv-tabs').count()) === 0 && (await p.locator('.cv-reports a').count()) === 11); continue; }
    const tabs = await p.$$eval('.cv-tabs a', as => as.map(a => [a.getAttribute('href'), a.innerText.trim(), a.classList.contains('on')]));
    ok(`${name}: tab, nama & urutan identik V1.9`, tabs.map(t => t[1]).join('|') === exp.join('|'), tabs.map(t => t[1]).join('|'));
    ok(`${name}: tab default = ${exp[0]}`, tabs[0] && tabs[0][2] && tabs.filter(t => t[2]).length === 1);
    for (const [th, tn] of tabs) {
      await p.goto(BASE + 'portal.html' + th); await p.waitForTimeout(220);
      const st = await p.evaluate(() => ({ on: [...document.querySelectorAll('.cv-tabs a.on')].map(a => a.innerText.trim()), cur: [...document.querySelectorAll('#nav a.cur')].map(a => a.innerText.trim()), ud: !!document.querySelector('.cv-underdev'), len: document.querySelector('#view').innerText.length, subs: [...document.querySelectorAll('.cv-subtabs a, .cvw-existing')].map(a => a.getAttribute('href')) }));
      ok(`${name} › ${tn}: dapat dibuka, tab & sidebar aktif`, st.on.length === 1 && st.on[0] === tn && st.cur.join() === name && (st.ud || st.len > 150), JSON.stringify(st));
      reach.add(th.replace(/^#/, '')); st.subs.forEach(h => reach.add(h.replace(/^#/, '')));
    }
  }
  const existing = ['campaign?view=overview', 'campaign?view=board', 'campaign?view=list', 'campaign?view=templates', 'digital?view=funnel', 'digital?view=ads', 'digital?view=seo', 'digital?view=experiments', 'digital?view=quality', 'attribution', 'mentor', 'social?view=calendar', 'social?view=inbox', 'social?view=analytics', 'social?view=units', 'kol', 'studio?view=board', 'studio?view=calendar', 'studio?view=list', 'studio?view=library', 'studio?view=tasks', 'brand?view=foundation', 'brand?view=visibility', 'brand?view=calendar', 'brand?view=messages', 'commercial-budget?view=overview', 'commercial-budget?view=campaign', 'commercial-budget?view=requests', 'commercial-budget?view=timeline', 'commercial-budget?view=recon', 'budget-2027', 'commercial-team'];
  const miss = existing.filter(r => !reach.has(r));
  ok('Semua route/view Commercial existing terjangkau dari tab V1.9', miss.length === 0, miss.join(', '));
  /* W1b navigation migration: existing routes without a function of their own are aliases of their V1.9 tab */
  for (const [from, to] of [['campaign?view=calendar', '#campaign?cvtab=calendar'], ['brand?view=assets', '#com-asset-library?cvtab=brand'], ['commercial-kpi', '#com-xrace?cvtab=kpi'], ['commercial-status', '#com-xrace?cvtab=performance']]) {
    await p.goto(BASE + 'portal.html#' + from); await p.waitForTimeout(220);
    ok(`Alias #${from} → ${to} (tanpa layar lama)`, (await p.evaluate(() => location.hash)) === to && (await p.locator('.cv-tab-content, .cv-embed').count()) === 0);
  }
  for (const [route, menu, tab] of [['campaign-detail?id=CMP-001', 'Campaign Management', 'Campaign Planner'], ['kol?id=KOL-001', 'Social Media', 'KOL & Endorsement'], ['kol?view=pipeline', 'Social Media', 'KOL & Endorsement'], ['attribution?view=exceptions', 'Digital Growth', 'Audience & Attribution'], ['budget-2027?view=lines', 'Budget Management', 'Budget Plan'], ['commercial-drill?metric=revenue', 'Overview', null]]) {
    await p.goto(BASE + 'portal.html#' + route); await p.waitForTimeout(250);
    const cur = (await p.locator('#nav a.cur').allInnerTexts()).map(s => s.trim()).join(); const on = (await p.locator('.cv-tabs a.on').allInnerTexts()).join();
    ok(`Kontekstual ${route}: menu ${menu}${tab ? ' › ' + tab : ''} aktif`, cur === menu && (tab ? on === tab : true), `${cur} / ${on}`);
  }
  await p.goto(BASE + 'portal.html#digital?view=ads'); await p.waitForTimeout(250);
  ok('Baris view lama disembunyikan saat tab V1.9 menggantikannya', (await p.locator('nav.tabs[aria-label="Tampilan"]:visible').count()) === 0);
  await p.goto(BASE + 'portal.html#com-settings?cvtab=workflow'); await p.waitForTimeout(250);
  ok('Tab terakhir yang dulu Under Development kini berisi konten V1.9 (tanpa placeholder)', (await p.locator('.cv-underdev').count()) === 0 && (await p.locator('.cvo-body').innerText()).length > 60);
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto(BASE + 'portal.html#commercial'); await m.waitForTimeout(400);
  await m.click('#menu'); await m.waitForTimeout(350);
  await m.locator('#nav a', { hasText: 'Social Media' }).click(); await m.waitForTimeout(400);
  ok('Mobile: menu sidebar membuka Social Media dan menutup drawer', m.url().endsWith('#com-social') && !(await m.evaluate(() => document.body.classList.contains('nav-open'))));
  await m.locator('.cv-tabs a', { hasText: 'Community Management' }).click(); await m.waitForTimeout(350);
  ok('Mobile: tab dapat diklik (Community Management)', (await m.locator('.cv-tabs a.on').innerText()) === 'Community Management');
  ok('Mobile: tanpa scroll horizontal halaman', (await m.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await p.goto(BASE + 'portal.html#com-social'); await p.waitForTimeout(200); await p.evaluate(() => { location.hash = 'sales-home'; }); await p.waitForTimeout(300);
  ok('Pindah portal: Sales tanpa tab/marker Commercial', (await p.locator('.cv-tabs').count()) === 0 && (await p.evaluate(() => document.body.dataset.activePortal)) === 'Sales');
  ok('Pindah portal: switcher Commercial V1.9 tersembunyi di Sales', !(await p.locator('.cv-portal-switch').isVisible()));
  await p.goto(BASE + 'portal.html#commercial'); await p.waitForTimeout(300);
  ok('Sidebar: switcher portal "Commercial" tampil di bawah brand', (await p.locator('#sidebar .cv-portal-switch').isVisible()) && /Commercial/.test(await p.locator('.cv-portal-switch').innerText()));
  await p.click('.cv-portal-switch'); await p.waitForTimeout(250);
  ok('Sidebar: switcher membuka pemilih portal', await p.evaluate(() => document.querySelector('#picker').open));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('Tidak ada console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
})();
