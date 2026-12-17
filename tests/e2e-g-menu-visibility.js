/* E2E — NP-HAWK-FINANCE-G-MENU-VISIBILITY-001 (Aji, 17 Des 2026 12:40 WITA).
   NV-43 Put-Away dan NV-45 Stock Issue, Usage & Return disembunyikan dari sidebar Normal Mode Diana (ASSET)
   lewat registry navHide (presentation only). Role, contract, engine & data tidak berubah; akses langsung (URL) tetap.
   Info pengganti diverifikasi di NV-40: lokasi bin, Stock Usage (System/Real), Stock Ledger (ISSUE/RETURN).
   Run: node tests/e2e-g-menu-visibility.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
/* sidebar semua role sebelum NP ini (main 2a2cf62) — hanya ASSET yang boleh berubah */
const BEFORE = { WAREHOUSE: '1,2,3,4,25,28,36,38,39,40,41,42,43,44,45,46,48,58,61,62', SUPERVISOR: '1,2,3,4,16,17,23,24,25,26,27,28,29,30,37,38,40,41,44,45,46,48,53,55,56,58,61,62', ASSET: '1,2,3,4,40,43,44,45,46,53,54,55,56' };
const ASSET_AFTER = '1,2,3,4,40,44,46,53,54,55,56';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => { results.push({ name, ok: !!cond }); console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info))); };
  const wait = (ms = 200) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.render(); }, uid); await wait(150); };
  const go = async (nv) => { await S((n) => { HAWK.ui.closeModal(); location.hash = '#/nv/' + n; HAWK.render(); }, nv); await wait(250); };
  const view = () => S(() => (document.querySelector('#view') || {}).innerText || '');
  const side = () => S(() => [...document.querySelectorAll('aside a, aside button, nav a, nav button')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter((t) => /^NV-\d+/.test(t)).map((t) => +t.match(/^NV-(\d{2})/)[1]).join(','));
  const tab40 = async (k) => { await S((t) => { HAWK.ui.local[40] = Object.assign(HAWK.ui.local[40] || {}, { tab: t }); HAWK.render(); }, k); await wait(250); };
  const heads = () => S(() => [...document.querySelectorAll('#view thead th')].map((t) => t.innerText.trim()));
  const shot = async (name) => { if (!shotDir) return; const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch{visibility:hidden!important}' }); await p.screenshot({ path: path.join(shotDir, name + '.png') }); await h.evaluate((e) => e.remove()); };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600); await S(() => localStorage.clear()); await p.reload(); await wait(800);

  console.log('1 · Sidebar Diana (Normal Mode)');
  await as('U-AST'); await go(40);
  const sd = await side();
  ok('Sidebar Diana = 1-4, 40, 44, 46, 53-56', sd === ASSET_AFTER, sd);
  ok('NV-43 & NV-45 tidak ada di sidebar Diana', !/(^|,)4[35](,|$)/.test(sd));
  ok('NV-40, NV-44, NV-46 tetap di sidebar', [40, 44, 46].every((n) => sd.split(',').includes(String(n))));
  await shot('01-diana-sidebar-after');

  console.log('2 · Registry & izin tidak berubah');
  const reg = await S(() => [43, 45].map((n) => { const x = HAWK.SCREENS.find((s) => s.nv === n); return { nv: n, roles: x.roles.join(' '), navHide: (x.navHide || []).join(' '), canSee: HAWK.canSee('ASSET', n) }; }));
  ok('Role NV-43 tetap WAREHOUSE ASSET; navHide ASSET', reg[0].roles === 'WAREHOUSE ASSET' && reg[0].navHide === 'ASSET', reg[0]);
  ok('Role NV-45 tetap WAREHOUSE SUPERVISOR OWNER ASSET; navHide ASSET', reg[1].roles === 'WAREHOUSE SUPERVISOR OWNER ASSET' && reg[1].navHide === 'ASSET', reg[1]);
  ok('canSee ASSET NV-43/45 tetap true (akses review via URL)', reg.every((r) => r.canSee));
  const con = await S(() => ['grn.putaway', 'mrf.issue', 'stock.issueDirect', 'stock.return'].map((o) => o + ':' + HAWK.contract(o).roles.join(' ')).join('|'));
  ok('Contract operasional NV-43/45 tidak menyertakan ASSET (tidak berubah)', !/ASSET/.test(con), con);

  console.log('3 · Akses langsung tetap (read-only)');
  await go(43); ok('NV-43 tetap terbuka via URL untuk Diana', !/Akses dibatasi/.test(await view()));
  ok('NV-43 tanpa tombol Konfirmasi aktif untuk Diana', !(await S(() => !!document.querySelector('#view [data-a="confirm"]:not([disabled])'))));
  await shot('02-diana-nv43-direct');
  await go(45); ok('NV-45 tetap terbuka via URL untuk Diana', !/Akses dibatasi/.test(await view()));
  ok('NV-45 tanpa tombol Serahkan untuk Diana', (await S(() => document.querySelectorAll('#view [data-a="issue"]').length)) === 0);
  await shot('03-diana-nv45-direct');

  console.log('4 · Info pengganti di NV-40');
  await go(40);
  ok('NV-40 7 tab', (await S(() => document.querySelectorAll('.nv40-tabs .tab').length)) === 7);
  await tab40('MOV'); const hm = await heads();
  ok('Storage Location: kolom Bin di Stock Movement & Availability', hm.includes('Bin'), hm); await shot('04-nv40-bin');
  await tab40('USE'); const hu = await heads();
  ok('Stock Usage: System Usage, Real Usage, Variance tampil', ['System Usage', 'Real Usage', 'Variance Qty'].every((h) => hu.includes(h)), hu); await shot('05-nv40-usage');
  await tab40('LED'); const hl = await heads();
  ok('Stock Ledger: Stock In / Stock Out / Balance tampil', ['Stock In', 'Stock Out', 'Balance'].every((h) => hl.includes(h)), hl);
  const ltypes = await S(() => [...document.querySelectorAll('#view select option')].map((o) => o.textContent.trim()));
  ok('Stock Ledger: filter jenis Pemakaian (ISSUE) & Retur (RETURN) tersedia', ltypes.includes('Pemakaian') && ltypes.includes('Retur'), ltypes.slice(0, 20));
  await shot('06-nv40-ledger');
  await tab40('ORD'); ok('Stock Order Tracking (status MRF/serah terima) terbuka', !/Akses dibatasi/.test(await view()) && (await heads()).length > 0);
  await go(44); ok('NV-44 tetap berfungsi (3 tab)', (await S(() => document.querySelectorAll('#view .tabs [data-tab], #view .tabs button').length)) >= 3);
  await go(46); ok('NV-46 tetap berfungsi', await S(() => !!document.querySelector('.stack.nv46')));

  console.log('5 · Role lain tidak berubah');
  for (const [u, r] of [['U-WHS', 'WAREHOUSE'], ['U-SPV', 'SUPERVISOR']]) { await as(u); await go(40); const x = await side(); ok(`Sidebar ${r} sama seperti sebelumnya`, x === BEFORE[r], x); }
  await as('U-WHS'); await go(43); await shot('07-warehouse-sidebar-after');
  const own = await S(() => HAWK.SCREENS.filter((s) => HAWK.canSee('OWNER', s.nv) && !(s.navHide || []).includes('OWNER')).map((s) => s.nv));
  ok('OWNER tetap melihat NV-45', own.includes(45));

  console.log('6 · Mobile 390px');
  await p.setViewportSize({ width: 390, height: 844 }); await as('U-AST'); await go(40);
  const ms = await side(); ok('Mobile: menu Diana sama (tanpa NV-43/45)', ms === '' || ms === ASSET_AFTER, ms);

  ok('Tidak ada error halaman', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
