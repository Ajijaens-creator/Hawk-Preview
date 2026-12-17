/* E2E — NP-HAWK-FINANCE-G-FEATURE-VISIBILITY-001 (Aji, 17 Des 2026 11:24 WITA).
   NV-43 Put-Away dan NV-45 Stock Issue, Usage & Return terlihat & bisa dibuka Diana (ASSET) untuk review.
   Tidak ada izin tulis baru: contract grn.putaway / mrf.issue / stock.issueDirect / stock.return tidak berubah,
   engine menolak ASSET (FORBIDDEN), tombol aksi disembunyikan/disabled. Fitur G lain & role lain tidak berubah.
   Run: node tests/e2e-g-visibility-asset.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  const results = [];
  const ok = (name, cond, info) => {
    results.push({ name, ok: !!cond });
    console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || info === undefined ? '' : ' — ' + JSON.stringify(info)));
  };
  const wait = (ms = 200) => p.waitForTimeout(ms);
  const S = (fn, arg) => p.evaluate(fn, arg);
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.render(); }, uid); await wait(120); };
  const go = async (nv) => { await S((n) => { HAWK.ui.closeModal(); location.hash = '#/nv/' + n; HAWK.render(); }, nv); await wait(200); };
  const call = async (uid, op, payload) => S(([u, o, pl]) => { const user = HAWK.store.state.users.find((x) => x.id === u); const res = HAWK.api.call(o, pl, user); return { ok: res.ok, code: res.error && res.error.code }; }, [uid, op, payload]);
  const view = () => S(() => (document.querySelector('#view') || {}).innerText || '');
  const sideG = () => S(() => [...document.querySelectorAll('aside a, aside button, nav a, nav button')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter((t) => /^NV-\d+/.test(t)).map((t) => +t.match(/^NV-(\d+)/)[1]));
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => localStorage.clear());
  await p.reload();
  await wait(800);

  console.log('Sidebar & akses Diana');
  await as('U-AST'); await go(40);
  const side = await sideG();
  /* G-MENU-VISIBILITY-001 (Aji, 17 Des 12:40 WITA): NV-43/45 disembunyikan dari sidebar Diana (navHide), akses review via URL tetap */
  ok('Sidebar G Diana: NV-40, 44, 46 (NV-43/45 disembunyikan G-MENU-VISIBILITY-001)', [40, 44, 46].every((n) => side.includes(n)) && ![43, 45].some((n) => side.includes(n)), side);
  ok('Modul lain tetap: A (1–4) dan I (53–56) terlihat', [1, 2, 3, 4, 53, 54, 55, 56].every((n) => side.includes(n)), side);
  ok('Modul yang disembunyikan tetap tersembunyi (26/27/28/48/58/61/62, NV-38/39/41/42)', [26, 27, 28, 48, 58, 61, 62, 38, 39, 41, 42].every((n) => !side.includes(n)), side);
  await shot('01-diana-sidebar');

  console.log('NV-43 review');
  await go(43);
  ok('NV-43 terbuka untuk Diana (tidak "Akses dibatasi")', !/Akses dibatasi/.test(await view()) && /Put-away terakhir|menunggu disimpan/i.test(await view()));
  await shot('02-nv43-diana-empty-seed');
  /* simulasi terisolasi di browser: Gudang menerima & memposting GRN agar form put-away bisa direview */
  const po = await S(() => HAWK.store.state.pos.find((x) => x.status === 'SENT'));
  const r1 = await call('U-WHS', 'grn.receive', { po: po.id, docs: ['uji'] });
  const gid = await S(() => HAWK.store.state.grns[0].id);
  const r2 = await call('U-WHS', 'grn.post', { id: gid });
  ok('Simulasi terisolasi: Gudang menerima & memposting GRN', r1.ok && r2.ok, { r1, r2 });
  await as('U-AST'); await go(43);
  const v43 = await S(() => ({ confirm: !!document.querySelector('#view [data-a="confirm"]'), disabled: !!document.querySelector('#view button[disabled]'), ro: !!document.querySelector('#pa-readonly'), bins: document.querySelectorAll('#view [data-in="bin"]').length }));
  ok('NV-43: form put-away & tabel tampil untuk review', v43.bins > 0, v43);
  ok('NV-43: tombol Konfirmasi simpan tidak aktif untuk Diana (read-only)', !v43.confirm && v43.disabled && v43.ro, v43);
  await shot('03-nv43-diana-review');
  const r3 = await call('U-AST', 'grn.putaway', { id: gid, bins: {} });
  ok('Engine menolak grn.putaway untuk ASSET (FORBIDDEN)', !r3.ok && r3.code === 'FORBIDDEN', r3);
  await as('U-WHS'); await go(43);
  ok('Gudang tetap bisa Konfirmasi simpan', await S(() => !!document.querySelector('#view [data-a="confirm"]')));

  console.log('NV-45 review');
  await as('U-AST'); await go(45);
  ok('NV-45 terbuka untuk Diana', !/Akses dibatasi/.test(await view()));
  const v45 = await S(() => ({ issue: document.querySelectorAll('#view [data-a="issue"]').length, tabs: [...document.querySelectorAll('#view .tabs button, #view [role=tab]')].map((t) => (t.dataset.v || t.innerText).trim()) }));
  ok('NV-45: tidak ada tombol Serahkan untuk Diana', v45.issue === 0, v45);
  await shot('04-nv45-diana-mrf');
  for (const t of ['USE', 'RET']) {
    await S((tt) => { HAWK.ui.local[45] = Object.assign(HAWK.ui.local[45] || {}, { t: tt }); HAWK.render(); }, t); await wait(150);
    const btn = await S((tt) => { const e = document.querySelector(`#view [data-a="${tt === 'USE' ? 'use' : 'ret'}"]`); return e ? e.disabled : null; }, t);
    ok(`NV-45 tab ${t}: form tampil, tombol simpan disabled`, btn === true, btn);
    if (t === 'USE') await shot('05-nv45-diana-usage');
  }
  for (const [op, pl] of [['mrf.issue', { id: 'PR20261100002' }], ['stock.issueDirect', { wh: 'WH-UBD', item: 'BHP-001', qty: 1, note: 'x' }], ['stock.return', { wh: 'WH-UBD', item: 'BHP-001', qty: 1, note: 'x' }]]) {
    const r = await call('U-AST', op, pl);
    ok(`Engine menolak ${op} untuk ASSET (FORBIDDEN)`, !r.ok && r.code === 'FORBIDDEN', r);
  }
  await as('U-WHS'); await go(45);
  await S(() => { HAWK.ui.local[45] = Object.assign(HAWK.ui.local[45] || {}, { t: 'USE' }); HAWK.render(); }); await wait(150);
  ok('Gudang tetap bisa mencatat pemakaian (tombol aktif)', await S(() => { const e = document.querySelector('#view [data-a="use"]'); return !!e && !e.disabled; }));

  console.log('Kontrak & role lain tidak berubah');
  const roles = await S(() => Object.fromEntries(['grn.putaway', 'mrf.issue', 'stock.issueDirect', 'stock.return'].map((o) => [o, HAWK.CONTRACTS.find ? (HAWK.CONTRACTS.find((c) => c.op === o || c.id === o) || {}).roles : (HAWK.CONTRACTS[o] || {}).roles])));
  ok('Contract roles tetap', JSON.stringify(roles) === JSON.stringify({ 'grn.putaway': ['WAREHOUSE'], 'mrf.issue': ['WAREHOUSE', 'SUPERVISOR'], 'stock.issueDirect': ['WAREHOUSE', 'SUPERVISOR'], 'stock.return': ['WAREHOUSE', 'SUPERVISOR'] }), roles);
  const others = await S(() => ({ 43: ['WAREHOUSE', 'PURCHASING', 'FINANCE', 'BU_MANAGER', 'SUPERVISOR', 'HEAD_DIV', 'STAFF', 'ADMIN'].filter((r) => HAWK.canSee(r, 43)), 45: ['WAREHOUSE', 'PURCHASING', 'FINANCE', 'BU_MANAGER', 'SUPERVISOR', 'HEAD_DIV', 'STAFF', 'ADMIN'].filter((r) => HAWK.canSee(r, 45)) }));
  ok('Role lain: akses NV-43/45 sama seperti sebelumnya', JSON.stringify(others) === JSON.stringify({ 43: ['WAREHOUSE'], 45: ['WAREHOUSE', 'SUPERVISOR'] }), others);
  await as('U-AST');
  for (const nv of [40, 44, 46]) { await go(nv); ok(`NV-${nv} tetap terbuka untuk Diana`, !/Akses dibatasi/.test(await view())); }
  await go(40); ok('NV-40 7 tab (versi terbaru)', (await S(() => document.querySelectorAll('.nv40-tabs .tab').length)) === 7);
  await go(46); ok('NV-46 Inventory Accuracy Center (versi terbaru)', await S(() => !!document.querySelector('.stack.nv46')));

  ok('Tidak ada error halaman', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
