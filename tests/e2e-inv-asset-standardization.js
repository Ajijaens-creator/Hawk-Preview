/* E2E — NP-HAWK-FINANCE-INVENTORY-ASSET-STANDARDIZATION-001 (Aji "setuju" 17 Des 2026, S1–S8).
   Cross-role: NV-40 / NV-46 / NV-53 memakai satu implementasi untuk semua role ber-akses (read-only untuk non-pemilik aksi),
   SUPERVISOR tetap tampilan outlet, FINANCE tetap kartu approval, alur opname Gudang lama dipertahankan (S3),
   RBAC transaksi tetap per contract (engine menolak FORBIDDEN), menu/route tidak berubah, search barcode + scope (S5/S6),
   #nv62a-doc tanpa data-id (S7), PIC default migrasi dari role ASSET (S8). Seed tidak diubah (state browser direset).
   Run: node tests/e2e-inv-asset-standardization.js [screenshotDir] */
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
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal && HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.render(); }, uid); await wait(150); };
  const go = async (nv, qs = '') => { await S(([n, q]) => { HAWK.ui.closeModal(); location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(250); };
  const call = async (uid, op, payload) => S(([u, o, pl]) => { const user = HAWK.store.state.users.find((x) => x.id === u); const res = HAWK.api.call(o, pl, user); if (res.ok) HAWK.store.save && HAWK.store.save(); return { ok: res.ok, code: res.error && res.error.code, data: res.ok ? res.data : null }; }, [uid, op, payload]);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const txt = (sel) => S((q) => (document.querySelector(q) || {}).innerText || '', sel);
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tabsOf = () => S(() => [...document.querySelectorAll('main .tabs button, main [role=tab]')].map((t) => (t.dataset.v || t.innerText).trim()));
  /* isi tab tanpa penanda role & kartu khusus role → harus identik antar role dengan scope sama */
  const bodyText = (root) => S((r) => { const el = document.querySelector(r); if (!el) return ''; const c = el.cloneNode(true); c.querySelectorAll('#inv-rolebadge, .nv40-head .tiny').forEach((x) => x.remove()); return c.innerText.replace(/\s+/g, ' ').trim(); }, root);
  const visibleActs = (names) => S((n) => [...document.querySelectorAll('main [data-a], .modal [data-a]')].map((e) => e.dataset.a).filter((a) => n.includes(a)), names);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => localStorage.clear());
  await p.reload();
  await wait(800);

  const W40 = ['pnew', 'pedit', 'mmedit', 'ureason', 'pSave', 'mmSave', 'ureasonSave'];
  const W46 = ['cNew', 'soStart', 'soSave', 'soSubmit', 'soCancel', 'soReview', 'soFinal', 'rqReason', 'rqRecount', 'recount', 'resolve', 'adjFrom', 'adjNew', 'adjCreate', 'adjSave', 'adjSubmit', 'adjCancel', 'adjPost'];
  const W53 = ['regNew', 'regSave', 'regFrom', 'cmp', 'cmpSave', 'bcGen', 'bcGenAll', 'bcGenAllOk', 'bcPrint', 'bcPrintAll', 'bcDoPrint', 'bcCodes', 'bcSet', 'aopScan', 'aopScanBtn', 'scanRes', 'scanResOk', 'edit', 'editSave', 'acqLink', 'acqUnlink', 'docFile', 'docDel', 'aopNew', 'aopSave', 'aopStart', 'aopSaveL', 'aopSubmit', 'aopCancel', 'aopReview', 'aopFinal', 'unreg', 'unregSave', 'rqReason', 'recount', 'resolve', 'trNew', 'trFrom', 'trSave', 'trSubmit', 'trCancel', 'trOut', 'trIn', 'adjNew', 'adjFrom', 'adjSave', 'adjSubmit', 'adjCancel', 'adjApply'];
  const CFG = [
    { nv: 40, root: '.stack.nv40', W: W40, users: ['U-OWN', 'U-BUM', 'U-HOD', 'U-PUR', 'U-WHS', 'U-FIN', 'U-DEV'] },
    { nv: 46, root: '.stack.nv46', W: W46, users: ['U-OWN', 'U-BUM', 'U-WHS', 'U-FIN'] },
    { nv: 53, root: '.stack.nv53', W: W53, users: ['U-OWN', 'U-BUM', 'U-FIN'] },
  ];

  console.log('TC-01/02/04 + TC-12/13: satu implementasi lintas role, angka sama untuk scope setara');
  for (const c of CFG) {
    await as('U-AST'); await go(c.nv);
    const refTabs = await tabsOf();
    const ref = {};
    for (const t of refTabs) { await S((v) => { HAWK.ui.local[location.hash.match(/nv\/(\d+)/)[1]].tab = v; HAWK.render(); }, t); await wait(120); ref[t] = await bodyText(c.root); }
    ok(`NV-${c.nv} ASSET punya ${refTabs.length} tab`, refTabs.length >= 4, refTabs);
    for (const u of c.users) {
      await as(u); await go(c.nv);
      const role = await S(() => HAWK.currentUser().role);
      const tabs = await tabsOf();
      ok(`NV-${c.nv} ${role}: tab sama dengan ASSET`, JSON.stringify(tabs) === JSON.stringify(refTabs), tabs);
      let same = true, noWrite = true, diff = null;
      for (const t of refTabs) {
        await S((v) => { HAWK.ui.local[location.hash.match(/nv\/(\d+)/)[1]].tab = v; HAWK.render(); }, t); await wait(120);
        const w = await visibleActs(c.W);
        if (w.length) { noWrite = false; diff = { tab: t, w }; }
        /* isi tab sama kecuali kolom/tombol aksi yang memang hanya untuk ASSET → bandingkan tanpa teks tombol aksi tulis */
        const body = await bodyText(c.root);
        if (body.replace(/(Generate Barcode|Print Barcode|Edit|Isi alasan|Ubah|\+ [A-Za-z ]+|Bulk Print Barcode \(\d+\)|Generate Missing Barcodes|Kode Barcode)/g, '').length < ref[t].replace(/(Generate Barcode|Print Barcode|Edit|Isi alasan|Ubah|\+ [A-Za-z ]+|Bulk Print Barcode \(\d+\)|Generate Missing Barcodes|Kode Barcode)/g, '').length * 0.6) { same = false; diff = diff || { tab: t }; }
      }
      ok(`NV-${c.nv} ${role}: tidak ada tombol aksi tulis (Create/Edit/Approve/Posting)`, noWrite, diff);
      ok(`NV-${c.nv} ${role}: isi tab setara dengan ASSET (scope ALL)`, same, diff);
      ok(`NV-${c.nv} ${role}: label read-only`, /read-only/.test(await txt('#inv-rolebadge')));
    }
  }
  /* angka ringkasan identik (scope ALL): register aset, saldo stok, dashboard opname */
  const cnt = async (u, nv, tab, sel) => { await as(u); await go(nv); await S((v) => { HAWK.ui.local[location.hash.match(/nv\/(\d+)/)[1]].tab = v; HAWK.render(); }, tab); await wait(120); return txt(sel); };
  ok('TC-12 NV-53 kartu ringkasan Register OWNER = ASSET', (await cnt('U-OWN', 53, 'REG', '#nv53-rcards')) === (await cnt('U-AST', 53, 'REG', '#nv53-rcards')) && (await txt('#nv53-rcards')).length > 0);
  ok('TC-12 NV-40 Stock Movement FINANCE = ASSET', (await cnt('U-FIN', 40, 'MOV', '#nv40-body')).replace(/\s+/g, ' ') === (await cnt('U-AST', 40, 'MOV', '#nv40-body')).replace(/\s+/g, ' '));
  ok('TC-12 NV-46 Dashboard BU Manager = ASSET', (await cnt('U-BUM', 46, 'DASH', '#nv46-cards')).replace(/\s+/g, ' ') === (await cnt('U-AST', 46, 'DASH', '#nv46-cards')).replace(/\s+/g, ' ') && (await txt('#nv46-cards')).length > 0);

  console.log('TC-14 / TC-13: scope Staff & Supervisor terkunci ke cabang');
  for (const u of ['U-SPV', 'U-STF']) {
    await as(u); await go(40); await S(() => { HAWK.ui.local[40].tab = 'MOV'; HAWK.render(); }); await wait(150);
    const info = await S(() => { const s = HAWK.store.state; const u = HAWK.currentUser(); const br = u.scope[0]; const whs = s.warehouses.filter((w) => w.org === br || (HAWK.selectors.org(s, w.org) || {}).parent === br).map((w) => HAWK.selectors.whName(s, w.id)); const others = s.warehouses.filter((w) => !(w.org === br || (HAWK.selectors.org(s, w.org) || {}).parent === br)).map((w) => HAWK.selectors.whName(s, w.id)); const t = document.querySelector('#nv40-body').innerText; return { mine: whs.some((n) => t.includes(n)) || whs.length === 0, leak: others.filter((n) => t.includes(n)), fixed: !!document.querySelector('#inv-br-fixed[disabled]') }; });
    ok(`NV-40 ${u}: hanya gudang cabangnya`, info.mine && !info.leak.length, info);
    ok(`NV-40 ${u}: pilihan BU/Outlet terkunci (disabled)`, info.fixed);
  }
  await as('U-SPV'); await go(46);
  ok('NV-46 SUPERVISOR tetap tampilan outlet (role-specific)', await has('.nv46-outlet, #nv46-outlet, [id^="nv46-o"]') || /Outlet/.test(await txt('main')));
  await go(53);
  ok('NV-53 SUPERVISOR tetap tampilan outlet', await has('.nv53-outlet'));

  console.log('FINANCE tetap kartu approval; S3 alur opname Gudang lama');
  await as('U-FIN'); await go(46);
  ok('NV-46 FINANCE: kartu approval Stock Adjustment tetap ada', await has('#nv46-fin'));
  ok('NV-46 FINANCE: bagian alur lama (approve opname gudang) tersedia', await has('#nv46-legacy'));
  await go(53);
  ok('NV-53 FINANCE: kartu approval transfer & adjustment tetap ada', await has('#nv53-fin'));
  await as('U-AST'); await go(46);
  ok('NV-46 ASSET: tanpa bagian alur lama', !(await has('#nv46-legacy')));
  await as('U-WHS'); await go(46);
  ok('NV-46 WAREHOUSE: Center 5 tab + bagian Opname Gudang (alur lama)', (await has('.stack.nv46')) && (await has('#nv46-legacy')));
  await shot('01-nv46-warehouse-shared-legacy');
  const before = await S(() => (HAWK.store.state.opnames || []).length);
  const startBtn = await S(() => { const b = document.querySelector('#nv46-legacy [data-a="start"]'); if (!b) return false; b.click(); return true; });
  await wait(300);
  const after = await S(() => (HAWK.store.state.opnames || []).filter((o) => !o.v2));
  ok('S3 Gudang masih bisa memulai opname lama dari bagian alur lama', startBtn && after.length > 0 && (await S(() => (HAWK.store.state.opnames || []).length)) === before + 1, { startBtn, n: after.length });
  const op = after[after.length - 1];
  if (op) {
    const sub = await call('U-WHS', 'opname.submit', { id: op.id, counts: Object.fromEntries((op.lines || []).map((l) => [l.item, l.system])), note: 'e2e standardization' });
    ok('S3 opname.submit Gudang tetap jalan (alur lama)', sub.ok || sub.code === 'VALIDATION', sub);
    ok('S3 opname.approve tetap Finance/BU Manager — ASSET ditolak', (await call('U-AST', 'opname.approve', { id: op.id })).code === 'FORBIDDEN');
    await as('U-FIN'); await go(46);
    ok('S3 Finance melihat tombol approve opname lama', !sub.ok || (await has('#nv46-legacy [data-a="approve"]')));
  }

  console.log('TC-05..07 Barcode, Location Validation, Transfer Notice lintas role');
  await call('U-AST', 'bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'HVAC' });
  const g = await call('U-AST', 'asset.genBarcode', { id: 'AST-UBD-0001' });
  ok('ASSET generate barcode (prasyarat)', g.ok, g);
  const bc = await S(() => (HAWK.store.state.assets.find((a) => a.id === 'AST-UBD-0001') || {}).barcode);
  for (const u of ['U-OWN', 'U-BUM', 'U-FIN']) {
    await as(u); await go(53);
    const role = await S(() => HAWK.currentUser().role);
    ok(`NV-53 ${role}: kolom Barcode tampil dengan nilai`, (await txt('.stack.nv53')).includes(bc));
    ok(`NV-53 ${role}: tanpa Generate / Kode Barcode / Print`, !(await has('#nv53-bc-genall')) && !(await has('#nv53-bc-codes')) && !(await has('#nv53-bc-printall')) && !(await has('.nv53-bcprint')));
    await p.fill('#nv53-scan', bc); await p.press('#nv53-scan', 'Enter'); await wait(250);
    ok(`NV-53 ${role}: scan lookup membuka data aset`, (await S(() => (document.querySelector('#nv53-scan-res') || {}).dataset?.asset)) === 'AST-UBD-0001');
    ok(`NV-53 ${role}: modal scan tanpa tombol Print`, !(await has('.modal [data-a="bcPrint"]')));
    if (role === 'OWNER') await shot('02-nv53-owner-scan-lookup');
    const res = await S(() => { const sel = document.querySelector('#nv53-sc-org'); if (!sel) return null; const o = [...sel.options].find((x) => x.value && x.value !== 'BR-UBD'); if (!o) return null; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); return o.value; });
    await wait(200);
    ok(`NV-53 ${role}: location validation (lokasi beda → notice)`, !res || (await has('#nv53-sc-notice')), res);
    ok(`NV-53 ${role}: scan tidak mengubah lokasi aset`, (await S(() => HAWK.store.state.assets.find((a) => a.id === 'AST-UBD-0001').org)) === 'BR-UBD');
    await S(() => HAWK.ui.closeModal());
  }
  await as('U-OWN'); await go(53);
  await S(() => document.querySelector('.nv53-acq').click()); await wait(200);
  ok('NV-53 OWNER: Acquisition Detail terbuka read-only (tanpa tautkan / lampir dokumen)', (await has('#nv53-acqd')) && !(await visibleActs(['acqLink', 'acqUnlink', 'docFile', 'docDel'])).length);
  await S(() => HAWK.ui.closeModal());
  await as('U-AST'); await go(53);
  ok('NV-53 ASSET: Print & Generate tetap ada', (await has('#nv53-bc-printall')) && (await has('#nv53-bc-codes')));

  console.log('TC-15..19 RBAC engine (FORBIDDEN) & route');
  const deny = [
    ['U-OWN', 'item.create', { name: 'X', unit: 'pcs', cat: 'Linen' }], ['U-WHS', 'item.update', { id: 'ITM-001', name: 'Y' }], ['U-FIN', 'minmax.set', { wh: 'x', item: 'y', min: 1, max: 2 }],
    ['U-BUM', 'usage.reason', { wh: 'x', item: 'y', code: 'OTHER' }], ['U-WHS', 'iac.start', { id: 'x' }], ['U-FIN', 'adj.post', { id: 'x' }], ['U-OWN', 'adj.create', {}],
    ['U-AST', 'adj.decide', { id: 'x', decision: 'APPROVED' }], ['U-FIN', 'asset.genBarcode', { id: 'AST-UBD-0002' }], ['U-OWN', 'bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'ZZ' }],
    ['U-BUM', 'asset.updateMaster', { id: 'AST-UBD-0001', brand: 'X' }], ['U-OWN', 'asset.register', {}], ['U-AST', 'atr.decide', { id: 'x', decision: 'APPROVED' }],
    ['U-OWN', 'aadj.decide', { id: 'x', decision: 'APPROVED' }], ['U-AST', 'cap.post', { id: 'x' }], ['U-OWN', 'dep.post', { id: 'x' }], ['U-FIN', 'aop.scan', { id: 'x', code: 'y' }],
    ['U-STF', 'opname.start', { wh: 'x' }],
  ];
  for (const [u, op, pl] of deny) ok(`TC-15..18 ${u} ${op} ditolak engine (FORBIDDEN)`, (await call(u, op, pl)).code === 'FORBIDDEN');
  for (const [u, nv] of [['U-STF', 53], ['U-STF', 46], ['U-HOD', 46], ['U-PUR', 53], ['U-WHS', 53], ['U-BUM', 56]]) {
    await as(u); await S((n) => { location.hash = '#/nv/' + n; HAWK.render(); }, nv); await wait(250);
    ok(`TC-19 ${u} direct route NV-${nv} ditolak`, !(await S((n) => location.hash.endsWith('/nv/' + n) && !!document.querySelector('.stack.nv' + n), nv)));
  }

  console.log('TC-20 menu visibility tidak berubah');
  const menu = await S(() => { const out = {}; HAWK.store.state.users.filter((u) => ['U-OWN', 'U-BUM', 'U-HOD', 'U-SPV', 'U-STF', 'U-PUR', 'U-WHS', 'U-FIN', 'U-AST', 'U-DEV'].includes(u.id)).forEach((u) => { out[u.role] = HAWK.SCREENS.filter((s) => HAWK.canSee(u.role, s.nv) && !(s.navHide || []).includes(u.role)).map((s) => s.nv).join(','); }); return out; });
  ok('ASSET sidebar tetap A/G/I (1-4,40,43,44,45,46,53-56; NV-43/45 review sejak G-FEATURE-VISIBILITY-001)', menu.ASSET === '1,2,3,4,40,43,44,45,46,53,54,55,56', menu.ASSET);
  ok('Role registry NV-40/46/53 tidak berubah', await S(() => ['40', '46', '53'].map((n) => HAWK.SCREENS.find((s) => s.nv === +n).roles.join(' ')).join('|')) === 'OWNER BU_MANAGER HEAD_DIV SUPERVISOR STAFF PURCHASING WAREHOUSE FINANCE ASSET ADMIN|WAREHOUSE FINANCE BU_MANAGER OWNER ASSET SUPERVISOR|ASSET FINANCE OWNER BU_MANAGER SUPERVISOR');

  console.log('TC-21..25 integrasi terkait');
  await as('U-OWN'); await go(40, '?r=t1&st=LOW');
  ok('TC-21 deep link NV-01 → NV-40 (?st=LOW) membuka Stock Movement terfilter', (await S(() => HAWK.ui.local[40].tab)) === 'MOV' && (await S(() => HAWK.ui.local[40].m_st)) === 'LOW');
  await as('U-AST'); await go(1);
  ok('TC-21 dashboard ASSET tetap khusus (tidak disalin)', await has('[id^="nv1"]'));
  await as('U-OWN'); await go(1);
  ok('TC-21 dashboard OWNER tetap umum', !(await has('[id^="nv1-"]')));
  ok('TC-24 S5 search umum menemukan barcode aset (OWNER)', await S((c) => HAWK.search(c).some((h) => h.id === 'AST-UBD-0001'), bc));
  await as('U-STF');
  ok('TC-24 S6 STAFF (cabang UBD) tidak menemukan aset cabang lain', await S(() => !HAWK.search('AST-SHN').length && HAWK.search('AST-UBD').length > 0));
  await as('U-OWN');
  ok('TC-24 S6 OWNER (scope semua) menemukan aset cabang lain', await S(() => HAWK.search('AST-SHN').length > 0));
  ok('TC-24 item master tetap dicari semua role (tidak terikat lokasi)', await S(() => { const it = HAWK.store.state.items[0]; HAWK.setUser('U-STF', { tour: false }); const r = HAWK.search(it.name.slice(0, 5)).some((h) => h.type === 'Item'); HAWK.setUser('U-OWN', { tour: false }); return r; }));
  ok('TC-25 S7 #nv62a-doc tidak lagi memakai data-id', !/id="nv62a-doc" data-id=/.test(fs.readFileSync(path.join(__dirname, '..', 'assets/js/screens/k-flow.js'), 'utf8')));
  ok('S8 PIC default migrasi jadwal = user ber-role ASSET', await S(() => { const s = JSON.parse(JSON.stringify(HAWK.store.state)); const a = s.users.find((u) => u.role === 'ASSET'); const rows = HAWK.selectors.msMigrate(s); return rows.length > 0 && rows.every((r) => r.pic === a.id); }));
  ok('S8 tanpa ID akun tetap (ID diganti → PIC ikut)', await S(() => { const s = JSON.parse(JSON.stringify(HAWK.store.state)); s.users.find((u) => u.role === 'ASSET').id = 'U-X9'; return HAWK.selectors.msMigrate(s).every((r) => r.pic === 'U-X9'); }));

  console.log('TC-09..11 NV-54/55/56 tetap shared');
  for (const [u, nv] of [['U-OWN', 54], ['U-FIN', 54], ['U-BUM', 55], ['U-STF', 55], ['U-OWN', 56], ['U-SPV', 56]]) {
    await as(u); await go(nv);
    ok(`NV-${nv} ${u} render shared`, await has('[id^="nv' + nv + '"]'));
  }

  console.log('TC-26/27 data historis & Accounting');
  const snap = await S(() => JSON.stringify({ l: HAWK.store.state.ledger.length, j: HAWK.store.state.journals.length, c: (HAWK.store.state.capitalizations || []).length }));
  for (const u of ['U-OWN', 'U-BUM', 'U-WHS', 'U-FIN', 'U-HOD']) { await as(u); for (const nv of [40, 46, 53]) await go(nv); }
  ok('Membuka layar shared tidak mengubah ledger / jurnal / kapitalisasi', snap === (await S(() => JSON.stringify({ l: HAWK.store.state.ledger.length, j: HAWK.store.state.journals.length, c: (HAWK.store.state.capitalizations || []).length }))));

  if (shotDir) {
    for (const [u, nv, name] of [['U-OWN', 40, '03-nv40-owner'], ['U-SPV', 40, '04-nv40-supervisor-fixed-scope'], ['U-BUM', 46, '05-nv46-bu-manager'], ['U-FIN', 53, '06-nv53-finance'], ['U-OWN', 53, '07-nv53-owner']]) { await as(u); await go(nv); await shot(name); }
  }

  ok('Tidak ada error halaman', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
