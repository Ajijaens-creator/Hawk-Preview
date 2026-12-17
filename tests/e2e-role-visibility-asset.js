/* E2E — NP-HAWK-FINANCE-ROLE-VISIBILITY-001: sidebar Inventory & Asset PIC (role ASSET) = Modul A, G, I saja.
   Modul E (NV-26/27/28), H (NV-48), J (NV-58), K (NV-62) disembunyikan lewat registry navHide (presentation only):
   route langsung, canSee, kontrak API, data dan menu role lain tidak berubah. NV-03 AI Insight punya pintu ke NV-58
   (tindak lanjut insight). Baseline sidebar 22 user diambil dari main 5ff2bba (sebelum perubahan).
   Run: node tests/e2e-role-visibility-asset.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
const BEFORE = {"U-OWN":"1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62","U-BUM":"1,2,3,4,5,7,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,28,29,30,31,33,34,36,37,38,40,46,47,48,50,52,53,54,55,57,58,59,60,61,62","U-HOD":"1,2,3,4,10,11,12,13,15,16,17,18,20,22,23,24,26,27,28,29,30,36,38,40,48,57,58,59,61,62","U-SPV":"1,2,3,4,16,17,23,24,25,26,27,28,29,30,37,38,40,41,44,45,46,48,53,55,56,58,61,62","U-STF":"1,2,3,4,24,25,26,27,28,40,48,55","U-PUR":"1,2,3,4,25,28,31,32,33,34,35,36,37,38,40,41,48,49,55,58,61,62","U-WHS":"1,2,3,4,25,28,36,38,39,40,41,42,43,44,45,46,48,58,61,62","U-FIN":"1,2,3,4,5,7,9,10,15,16,17,18,19,20,21,22,23,28,30,33,34,36,38,40,46,47,48,49,50,51,52,53,54,55,56,57,59,60,61,62","U-AST":"1,2,3,4,26,27,28,40,46,48,53,54,55,56,58","U-ADM":"1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62","U-SPV2":"1,2,3,4,16,17,23,24,25,26,27,28,29,30,37,38,40,41,44,45,46,48,53,55,56,58,61,62","U-SPV3":"1,2,3,4,16,17,23,24,25,26,27,28,29,30,37,38,40,41,44,45,46,48,53,55,56,58,61,62","U-SPV4":"1,2,3,4,16,17,23,24,25,26,27,28,29,30,37,38,40,41,44,45,46,48,53,55,56,58,61,62","U-RCP":"1,2,3,4,24,25,26,27,28,40,48,55","U-SEC":"1,2,3,4,24,25,26,27,28,40,48,55","U-AOM":"1,2,3,4,10,11,12,13,15,16,17,18,20,22,23,24,26,27,28,29,30,36,38,40,48,57,58,59,61,62","U-ATD":"1,2,3,4,24,25,26,27,28,40,48,55","U-GAS":"1,2,3,4,5,7,9,10,15,16,17,18,19,20,21,22,23,28,30,33,34,36,38,40,46,47,48,49,50,51,52,53,54,55,56,57,59,60,61,62","U-TAX":"1,2,3,4,5,7,9,10,15,16,17,18,19,20,21,22,23,28,30,33,34,36,38,40,46,47,48,49,50,51,52,53,54,55,56,57,59,60,61,62","U-HRD":"1,2,3,4,10,11,12,13,15,16,17,18,20,22,23,24,26,27,28,29,30,36,38,40,48,57,58,59,61,62","U-BUE":"1,2,3,4,5,7,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,28,29,30,31,33,34,36,37,38,40,46,47,48,50,52,53,54,55,57,58,59,60,61,62","U-DEV":"1,2,3,4,5,6,7,8,9,28,39,40,61,62"};
const ASSET_AFTER = '1,2,3,4,40,44,46,53,54,55,56'; // Aji 15 Des: NV-44 Stock Transfer dibuka untuk ASSET; Aji 17 Des: NV-43 & NV-45 untuk review (G-FEATURE-VISIBILITY-001), lalu disembunyikan dari sidebar (G-MENU-VISIBILITY-001, akses URL tetap)
const HIDDEN = [26, 27, 28, 43, 45, 48, 58, 62];

(async () => {
  const b = await chromium.launch();
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctxB.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => {
    results.push({ name, ok: !!cond });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info)));
  };
  const wait = (ms = 220) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const go = async (nv, qs = '') => { await S(([n, q]) => { location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(260); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(150); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: name.startsWith('02') });
    await h.evaluate((e) => e.remove());
  };
  const navList = () => S(() => [...document.querySelectorAll('#nav .nav-items a')].map((a) => +a.getAttribute('href').split('/').pop()).join(','));
  const navMods = () => S(() => [...document.querySelectorAll('#nav .nav-mod button[data-mod]')].map((x) => x.dataset.mod).join(','));
  const denied = () => S(() => /Akses dibatasi/.test(document.getElementById('view').innerText));
  const snap = () => S(() => JSON.stringify(HAWK.store.state));

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));

  console.log('Sidebar ASSET');
  await go(1);
  ok('ASSET: sidebar hanya modul A, G, I', (await navMods()) === 'A,G,I', await navMods());
  ok('ASSET: menu = NV-01..04, NV-40, NV-44, NV-46, NV-53..56', (await navList()) === ASSET_AFTER, await navList());
  ok('ASSET: modul E, H, J, K tidak dirender', await S(() => ['E', 'H', 'J', 'K'].every((m) => !document.querySelector('.nav-mod button[data-mod="' + m + '"]'))));
  ok('Registry: navHide ASSET tepat di NV-26/27/28/43/45/48/58/62', await S((h) => JSON.stringify(HAWK.SCREENS.filter((x) => (x.navHide || []).includes('ASSET')).map((x) => x.nv)) === JSON.stringify(h), HIDDEN));
  ok('Registry: canSee ASSET tetap true untuk semua layar yang disembunyikan', await S((h) => h.every((n) => HAWK.canSee('ASSET', n)), HIDDEN));
  ok('Kontrak tidak berubah: spend.capture / insight.act / mrf.create tetap izinkan ASSET', await S(() => ['spend.capture', 'insight.act', 'mrf.create'].every((op) => HAWK.contract(op).roles.includes('ASSET'))));
  await shot('01-asset-sidebar-after');

  console.log('Route langsung tetap bisa dibuka');
  for (const n of HIDDEN) {
    await go(n, n === 62 ? '?mrf=PR20261100001' : n === 28 ? '?id=PR20261100001' : '');
    const v = await S(() => document.getElementById('view').innerText.length);
    ok('ASSET: NV-' + n + ' tetap bisa dibuka langsung (tidak dibatasi)', !(await denied()) && v > 50);
  }

  console.log('Pintu alternatif');
  await go(3, '?tab=INS');
  ok('NV-03 AI Insight: kartu "Tindak lanjut insight AI" tampil', !!(await S(() => document.getElementById('nv3-fu58'))));
  await shot('02-nv03-followup-link');
  await p.click('#nv3-go58');
  await wait(300);
  ok('Klik → NV-58 terbuka', await S(() => location.hash.startsWith('#/nv/58')) && !(await denied()));
  ok('NV-58: kartu insight + tombol tindak lanjut (insight.act) tersedia', await S(() => document.querySelectorAll('.ai-card').length > 0 && !!document.querySelector('[data-ins-act]')));
  await shot('03-nv58-from-nv03');
  await go(40);
  await S(() => HAWK.openRecord('PR20261100001'));
  await wait(200);
  ok('Drawer MRF: tombol NV-28 & NV-62 tetap ada', await S(() => !!document.querySelector('#modal [data-nav="28"], .drawer [data-nav="28"]') && !!document.querySelector('#modal [data-nav="62"], .drawer [data-nav="62"]')));
  await S(() => HAWK.ui.closeModal && HAWK.ui.closeModal());
  await go(4);
  ok('NV-04 ASSET Quick Actions hanya menuju modul G/I', await S(() => [...document.querySelectorAll('#view [data-nav]')].map((x) => HAWK.screen(+x.dataset.nav)).filter(Boolean).every((s) => ['A', 'G', 'I'].includes(s.mod))));

  console.log('Role lain & bukan username');
  const others = Object.keys(BEFORE).filter((u) => u !== 'U-AST');
  const diff = [];
  for (const u of others) { await as(u); await go(1); const l = await navList(); if (l !== BEFORE[u]) diff.push([u, BEFORE[u], l]); }
  ok('Sidebar ' + others.length + ' user lain identik dengan baseline main 5ff2bba', diff.length === 0, diff);
  await as('U-AST');
  const st0 = await snap();
  await S(() => { const u = HAWK.store.state.users.find((x) => x.id === 'U-STF'); u._r = u.role; u.role = 'ASSET'; });
  await as('U-STF');
  await go(1);
  ok('User lain dengan role ASSET mendapat sidebar sama (berbasis role, bukan username)', (await navList()) === ASSET_AFTER, await navList());
  await S(() => { const u = HAWK.store.state.users.find((x) => x.id === 'U-STF'); u.role = u._r; delete u._r; });
  await as('U-AST');
  ok('State data kembali utuh', (await snap()) === st0);

  console.log('Rollback');
  await S(() => HAWK.SCREENS.forEach((x) => { if (x.navHide) { x._nh = x.navHide; x.navHide = x.navHide.filter((r) => r !== 'ASSET'); } }));
  await go(1);
  ok('Rollback (hapus ASSET dari navHide) mengembalikan menu E/H/J/K', (await navMods()) === 'A,E,G,H,I,J,K', await navMods());
  await S(() => HAWK.SCREENS.forEach((x) => { if (x._nh) { x.navHide = x._nh; delete x._nh; } }));
  await go(1);
  ok('Setelah dikembalikan: A, G, I', (await navMods()) === 'A,G,I');

  console.log('Responsive');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await go(1);
    ok(n + ': navigasi sama (A, G, I)', (await navMods()) === 'A,G,I' && (await navList()) === ASSET_AFTER);
    await go(3, '?tab=INS');
    ok(n + ': NV-03 tanpa overflow horizontal', (await S(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
    if (n === 'mobile') { await S(() => document.getElementById('sidebar').classList.add('on')); await wait(150); await shot('04-asset-nav-mobile'); await S(() => document.getElementById('sidebar').classList.remove('on')); }
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  ok('Tanpa error console/page', errs.length === 0, errs);
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nRole visibility e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
