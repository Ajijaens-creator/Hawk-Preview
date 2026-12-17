/* E2E — NP-HAWK-FINANCE-NV38-ROLE-BASED-DASHBOARD-001 (Aji "setuju" D1–D16, 17 Des 2026).
   NV-38 Inventory Control Dashboard: satu render bersama untuk 7 role ber-akses, Global Filter, 5 kartu status (S.stockStatus NV-40),
   valuasi (basis NV-40), Stock Priority List + Order Status (NV-40 track), Warehouse Activity, SLA & Exceptions, Recent Stock Movement
   (Stock Ledger), Workbench per role, detail kartu yang rekonsiliasi, empty state, tanpa aksi tulis. Seed tidak diubah (state browser direset).
   Run: node tests/e2e-nv38-role-dashboard.js [screenshotDir] */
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
  const as = async (uid) => { await S((id) => { HAWK.ui.closeModal(); HAWK.setUser(id, { tour: false }); HAWK.setScope('ALL', 'ALL'); HAWK.ui.local[38] = {}; HAWK.render(); }, uid); await wait(120); };
  const go = async (nv, qs = '') => { await S(([n, q]) => { HAWK.ui.closeModal(); location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(200); };
  const call = async (uid, op, payload) => S(([u, o, pl]) => { const user = HAWK.store.state.users.find((x) => x.id === u); const res = HAWK.api.call(o, pl, user); return { ok: res.ok, code: res.error && res.error.code }; }, [uid, op, payload]);
  const has = (sel) => S((q) => !!document.querySelector(q), sel);
  const cardV = (k) => S((key) => { const e = document.querySelector(`#view [data-a="n38card"][data-k="${key}"]`); return e ? e.querySelector('b').innerText.trim() : null; }, k);
  const openCard = async (k, w) => { await p.click(`#view [data-a="n38card"][data-k="${k}"]${w ? `[data-w="${w}"]` : ''}`); await wait(80); return S(() => { const d = document.querySelector('#nv38-detail'); return d ? { n: +d.dataset.count, val: document.querySelector('#nv38-d-val').innerText.trim(), rows: [...document.querySelectorAll('#nv38-detail tbody tr')].filter((r) => !/Tidak ada record \(ZERO\)/.test(r.innerText)).length, nav: !!document.querySelector('#nv38-d-nav'), txt: d.innerText } : null; }); };
  const closeM = () => S(() => HAWK.ui.closeModal());
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const stateLen = () => S(() => JSON.stringify(HAWK.store.state).length);

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(600);
  await S(() => localStorage.clear());
  await p.reload();
  await wait(800);

  const ROLES = { 'U-WHS': 'WAREHOUSE', 'U-PUR': 'PURCHASING', 'U-FIN': 'FINANCE', 'U-BUM': 'BU_MANAGER', 'U-OWN': 'OWNER', 'U-SPV': 'SUPERVISOR', 'U-HOD': 'HEAD_DIV' };
  const SECTIONS = ['#nv38-filters', '#nv38-overview', '#nv38-valuation', '#nv38-priority', '#nv38-activity', '#nv38-sla', '#nv38-moves', '#nv38-workbench'];
  const s0 = await stateLen();

  console.log('TC-01 / TC-26: satu versi untuk semua role ber-akses NV-38');
  const struct = {};
  for (const [u, role] of Object.entries(ROLES)) {
    await as(u); await go(38);
    const secs = await S((list) => list.filter((q) => document.querySelector(q)), SECTIONS);
    struct[u] = secs.join(',');
    ok(`${role}: 8 section bersama tampil`, secs.length === SECTIONS.length, secs);
    ok(`${role}: tidak ada widget SLA ganda`, (await S(() => document.querySelectorAll('#view .ft-widget').length)) === 1);
    ok(`${role}: tidak ada tombol aksi tulis di NV-38`, (await S(() => [...document.querySelectorAll('#view [data-a]')].map((e) => e.dataset.a).filter((a) => !/^n38/.test(a) && a !== 'tab').length)) === 0);
  }
  ok('Struktur section identik antar role', new Set(Object.values(struct)).size === 1);
  for (const u of ['U-AST', 'U-STF', 'U-DEV']) {
    const role = await S((id) => HAWK.store.state.users.find((x) => x.id === id).role, u);
    ok(`${u} (${role}) tetap tanpa akses NV-38 (tidak ada izin baru)`, !(await S((r) => HAWK.canSee(r, 38), role)));
  }

  console.log('TC-07..11: status & valuasi = NV-40 / NV-01');
  await as('U-OWN'); await go(38);
  const ref = await S(() => { const s = HAWK.store.state, Sx = HAWK.selectors; const c = {}; s.stock.forEach((x) => { const k = Sx.stockStatus(x); c[k] = (c[k] || 0) + 1; }); return { c, val: HAWK.U.sum(s.stock, (x) => x.onHand * Sx.avgCost(s, x.item)) }; });
  for (const k of ['NORMAL', 'LOW', 'OUT', 'OVER', 'NEG']) {
    const v = await cardV('ST_' + k);
    ok(`Kartu ${k} = S.stockStatus (${ref.c[k] || 0})`, +v === (ref.c[k] || 0), v);
    const d = await openCard('ST_' + k);
    ok(`Detail ${k}: count = baris = kartu`, d && d.n === (ref.c[k] || 0) && d.rows === (ref.c[k] || 0) && /item-lokasi/.test(d.txt) && /produk unik/.test(d.txt), d && { n: d.n, rows: d.rows });
    await closeM();
  }
  const dv = await openCard('VAL');
  ok('Total Stock Value detail = Σ onHand × avgCost (NV-40)', dv && dv.val === (await S((v) => HAWK.U.rp(v), ref.val)) && dv.n === 25, dv && dv.val);
  await closeM();
  const whVals = await S(() => [...document.querySelectorAll('#nv38-whlist [data-w]')].map((e) => e.dataset.w));
  let sumWh = 0;
  for (const w of whVals) { const d = await openCard('VALWH', w); sumWh += d.n; await closeM(); }
  ok('Stock Value by Warehouse: tiap gudang bisa dibuka, total baris = 25', whVals.length === 6 && sumWh === 25, { whVals, sumWh });
  ok('Chart nilai per gudang tampil', await has('#nv38-valuation svg, #nv38-valuation .bars, #nv38-valuation canvas'));
  await go(1);
  const n01 = await S(() => (document.querySelector('#view') || {}).innerText || '');
  ok('NV-01 (OWNER) tetap tampil normal setelah NV-38 dibuka', n01.length > 50);

  console.log('TC-13..15: Stock Priority List + Order Status');
  await go(38);
  const pr = await S(() => ({ n: document.querySelectorAll('#nv38-priority tbody tr').length, heads: [...document.querySelectorAll('#nv38-priority thead th')].map((t) => t.innerText.trim()), codes: [...document.querySelectorAll('#nv38-priority tbody tr .mono')].map((x) => x.innerText.trim()), sst: [...document.querySelectorAll('#nv38-priority [data-sst]')].map((x) => x.dataset.sst), ost: [...document.querySelectorAll('#nv38-priority [data-ost]')].map((x) => x.dataset.ost) }));
  ok('Priority list = LOW+OUT+NEG (9, bukan 6 seperti versi lama)', pr.n === (ref.c.LOW || 0) + (ref.c.OUT || 0) + (ref.c.NEG || 0), pr.n);
  ok('7 kolom sesuai NP', JSON.stringify(pr.heads) === JSON.stringify(['Warehouse', 'Item', 'Stock on Hand', 'Reserved', 'Min Stock', 'Stock Status', 'Order Status']), pr.heads);
  ok('Item code tampil di setiap baris', pr.codes.length === pr.n && pr.codes.every((c) => /^[A-Z]{2,3}-\d{3}$/.test(c)));
  const rank = { NEG: 0, OUT: 1, LOW: 2 };
  ok('Urutan prioritas Negative → Out → Low', pr.sst.every((x, i) => i === 0 || rank[pr.sst[i - 1]] <= rank[x]), pr.sst);
  const trk = await S(() => { const ctx = { s: HAWK.store.state, inScope: () => true }; return Object.fromEntries(HAWK.nv40Asset.track(ctx).map((r) => [r.key, r.st])); });
  const keys = await S(() => [...document.querySelectorAll('#nv38-priority .nv38-ost')].map((b) => JSON.parse(b.dataset.q).key));
  ok('Order Status = HAWK.nv40Asset.track (NV-40 ORD), tanpa status baru', keys.length === pr.n && keys.every((k, i) => trk[k] === pr.ost[i]), { keys, ost: pr.ost });
  await p.click('#nv38-priority .nv38-ost');
  await wait(250);
  ok('Klik Order Status → NV-40 tab Stock Order Tracking terfilter produk-outlet', (await S(() => location.hash.startsWith('#/nv/40') && HAWK.ui.local[40].tab === 'ORD' && !!HAWK.ui.local[40].o_key)) && (await has('#nv40-keychip')));
  await go(38);
  await p.click('#nv38-priority tbody tr button.link');
  await wait(250);
  ok('Klik Item → NV-40 Item Details', await S(() => location.hash.startsWith('#/nv/40') && HAWK.ui.local[40].tab === 'ITEM'));
  await go(38);
  await p.click('#nv38-tomov'); await wait(250);
  ok('Tombol Stock Movement & Availability → NV-40 MOV', await S(() => HAWK.ui.local[40].tab === 'MOV'));

  console.log('TC-02..06: Global Filter');
  await go(38);
  await p.selectOption('#nv38-bu', 'BU-ESS'); await wait(200);
  const essWh = await S(() => [...document.querySelectorAll('#nv38-wh option')].map((o) => o.value).filter(Boolean));
  ok('Filter BU → opsi gudang hanya BU terpilih', JSON.stringify(essWh) === JSON.stringify(['WH-ESS']), essWh);
  ok('Filter BU → kartu status ikut (Essence 1 baris)', (await S(() => [...document.querySelectorAll('#nv38-stcards b')].reduce((a, b) => a + (+b.innerText || 0), 0))) === 1);
  await p.click('#nv38-reset'); await wait(200);
  await p.selectOption('#nv38-br', 'BR-UBD'); await wait(200);
  ok('Filter Outlet → gudang Spa Center saja', JSON.stringify(await S(() => [...document.querySelectorAll('#nv38-wh option')].map((o) => o.value).filter(Boolean))) === JSON.stringify(['WH-UBD']));
  const ubdVal = await openCard('VAL'); await closeM();
  ok('Filter Outlet → valuasi 8 baris', ubdVal.n === 8, ubdVal.n);
  await p.click('#nv38-reset'); await wait(200);
  await p.selectOption('#nv38-wh', 'WH-UBD'); await wait(200);
  const whOnly = await openCard('VAL'); await closeM();
  ok('Filter Warehouse → 8 baris, priority list hanya gudang itu', whOnly.n === 8 && (await S(() => [...document.querySelectorAll('#nv38-priority tbody tr td:first-child')].every((t) => /Center/.test(t.innerText)))));
  ok('Filter tampil di detail kartu', /Spa Center/.test(whOnly.txt));
  await p.selectOption('#nv38-cat', 'Linen'); await wait(200);
  const lin = await S(() => { const s = HAWK.store.state; return s.stock.filter((x) => x.wh === 'WH-UBD' && HAWK.selectors.item(s, x.item).cat === 'Linen').length; });
  const linD = await openCard('VAL'); await closeM();
  ok('Filter Item Category bertumpuk dengan Warehouse', linD.n === lin, { linD: linD.n, lin });
  await p.click('#nv38-reset'); await wait(200);
  ok('Reset Filter → semua kembali', (await S(() => !HAWK.ui.local[38].wh && !HAWK.ui.local[38].cat)) && (await openCard('VAL')).n === 25);
  await closeM();
  await as('U-SPV'); await go(38);
  ok('SUPERVISOR: BU/Outlet terkunci, opsi gudang hanya outletnya', (await has('#inv-bu-fixed')) && JSON.stringify(await S(() => [...document.querySelectorAll('#nv38-wh option')].map((o) => o.value).filter(Boolean))) === JSON.stringify(['WH-UBD']));
  await S(() => { HAWK.ui.local[38].wh = 'WH-PST'; HAWK.render(); }); await wait(150);
  ok('SUPERVISOR: gudang di luar scope via state lokal dibuang (tidak bocor)', (await S(() => !HAWK.ui.local[38].wh)) && (await openCard('VAL')).n === 8);
  await closeM();

  console.log('TC-16..21: Warehouse Activity + SLA (skenario terisolasi di browser)');
  await as('U-WHS'); await go(38);
  ok('Awal: Incoming 1 (PO SENT), Partial/Put-away/Backorder 0', (await cardV('INC')) === '1' && (await cardV('PART')) === '0' && (await cardV('PUT')) === '0' && (await cardV('BACK')) === '0');
  const po = await S(() => HAWK.store.state.pos.find((x) => x.id === 'PO20261100001'));
  const r1 = await call('U-WHS', 'grn.receive', { po: po.id, lines: po.lines.map((l, i) => ({ received: i === 0 ? Math.max(1, l.qty - 1) : 0 })), docs: ['uji'] });
  ok('Penerimaan sebagian (aksi di NV-42, bukan NV-38) berhasil', r1.ok, r1);
  await go(38);
  const grn = await S(() => HAWK.store.state.grns[0].id);
  const r2 = await call('U-WHS', 'grn.post', { id: grn });
  ok('Posting GRN berhasil', r2.ok, r2);
  await go(38);
  const part = await openCard('PART'); await closeM();
  const back = await openCard('BACK'); await closeM();
  const put = await openCard('PUT'); await closeM();
  ok('Partial Received = 1 PO, detail 1 record', (await cardV('PART')) === '1' && part.n === 1);
  ok('Backorder = baris PO sisa, satuan baris PO', +(await cardV('BACK')) === back.n && back.n >= 1 && /baris PO/.test(back.txt));
  ok('Pending Put-Away = GRN POSTED, detail 1', (await cardV('PUT')) === '1' && put.n === 1 && put.nav);
  ok('Incoming tetap 1 (PO PARTIAL masih menunggu sisa)', (await cardV('INC')) === '1');
  const mv = await S(() => [...document.querySelectorAll('#nv38-moves tbody tr')].map((t) => t.innerText));
  ok('Recent Stock Movement menampilkan RECEIPT baru dari Stock Ledger (+qty)', /Penerimaan/.test(mv[0] || '') && /\+\d/.test(mv[0] || ''), mv[0]);
  const led = await S(() => HAWK.store.state.ledger.length);
  ok('Jumlah baris movement ≤ 10 dan berasal dari ledger', mv.length === Math.min(10, led));
  const iss = await openCard('ISS'); await closeM();
  ok('Warehouse Issues: hanya isu PIC Gudang (seed: isu Purchasing tidak dihitung)', iss.n === (await S(() => (HAWK.store.state.flowIssues || []).filter((i) => i.status !== 'RESOLVED' && i.pic === 'WAREHOUSE').length)));
  const ovd = await openCard('OVD'); await closeM();
  ok('Overdue Orders: unit MRF, dihitung sekali', /MRF/.test(ovd.txt) && ovd.n === +(await cardV('OVD')));
  ok('Label SLA DEMO tampil', /SLA DEMO/.test(await S(() => document.querySelector('#nv38-sla').innerText)));
  await p.click('#nv38-toct'); await wait(250);
  ok('Control Tower → NV-61', await S(() => location.hash.startsWith('#/nv/61')));
  await as('U-PUR'); await go(38);
  const putP = await openCard('PUT');
  ok('PURCHASING: detail Put-Away tanpa tombol ke NV-43 (tidak ada akses), tetap lihat record', putP.n === 1 && !putP.nav && (await has('#nv38-d-nonav')));
  await closeM();

  console.log('TC-22..25: summary ↔ detail semua kartu, semua role');
  for (const u of Object.keys(ROLES)) {
    await as(u); await go(38);
    const cards = await S(() => [...document.querySelectorAll('#view [data-a="n38card"]')].map((e) => ({ k: e.dataset.k, w: e.dataset.w || '', v: e.querySelector('b').innerText.trim() })));
    let bad = [];
    for (const c of cards) {
      const d = await openCard(c.k, c.w);
      if (!d || d.n !== d.rows) bad.push(c.k);
      else if (!/^ST_|^INC$|^PART$|^PUT$|^READY$|^ISS$|^BACK$|^OVD$/.test(c.k) ? d.val.replace(/\s/g, '') === '' : +c.v !== d.n) bad.push(c.k + ':' + c.v + '≠' + d.n);
      await closeM();
    }
    ok(`${ROLES[u]}: ${cards.length} kartu → detail rekonsiliasi`, bad.length === 0, bad);
  }

  console.log('TC-23: Workbench per role');
  await as('U-WHS'); await go(38);
  ok('WAREHOUSE: tugas gudang (PO receive) di workbench utama', /PO2026/.test(await S(() => document.querySelector('#nv38-wb-inv').innerText)));
  ok('WAREHOUSE: shortcut NV-40..46 sesuai akses', JSON.stringify(await S(() => [...document.querySelectorAll('#nv38-shortcuts [data-sc]')].map((x) => +x.dataset.sc))) === JSON.stringify([40, 41, 42, 43, 44, 45, 46]));
  await as('U-FIN'); await go(38);
  const fin = await S(() => ({ inv: document.querySelector('#nv38-wb-inv').innerText, other: !!document.querySelector('#nv38-wb-other'), otherTxt: (document.querySelector('#nv38-wb-other summary') || {}).innerText || '', sc: [...document.querySelectorAll('#nv38-shortcuts [data-sc]')].map((x) => +x.dataset.sc) }));
  const finTasks = await S(() => HAWK.tasks(HAWK.store.state, HAWK.store.state.users.find((u) => u.id === 'U-FIN')).length);
  ok('FINANCE: tugas non-gudang (budget/non-rutin/penyusutan) di grup "Tugas di luar Gudang", tidak dihapus', fin.other && new RegExp(`\\(${finTasks}\\)`).test(fin.otherTxt), fin);
  ok('FINANCE: shortcut hanya fitur yang bisa dibuka (40, 46)', JSON.stringify(fin.sc) === '[40,46]', fin.sc);
  await as('U-OWN'); await go(38);
  ok('OWNER: item non-rutin & investasi tetap terlihat di grup lain', /NRB-2026|PRJ-2027/.test(await S(() => (document.querySelector('#nv38-wb-other') || {}).innerHTML || '')));
  await as('U-SPV'); await go(38);
  ok('SUPERVISOR: approval MRF tetap di workbench utama', /PR2026/.test(await S(() => document.querySelector('#nv38-wb-inv').innerText)));

  console.log('TC-27/28: route & empty state');
  await as('U-AST'); await go(38);
  ok('ASSET membuka route #/nv/38 langsung → tidak dirender', !(await has('#nv38-filters')));
  await as('U-STF'); await go(38);
  ok('STAFF membuka route #/nv/38 langsung → tidak dirender', !(await has('#nv38-filters')));
  await as('U-OWN'); await go(38);
  await p.selectOption('#nv38-wh', 'WH-ESS'); await p.selectOption('#nv38-cat', 'Linen'); await wait(200);
  ok('Filter tanpa saldo → ZERO (bukan angka kosong) di Overview & Movement', (await S(() => !!document.querySelector('#nv38-overview .nv38-state[data-state="ZERO"]'))) && (await S(() => /ZERO/.test(document.querySelector('#nv38-moves').innerText))));
  await p.click('#nv38-reset'); await wait(150);

  console.log('TC-29..35: fitur lain tidak berubah');
  await as('U-AST'); await go(1);
  ok('NV-01 Diana tetap tampil (Inventory & Asset PIC)', /Total Stock/i.test(await S(() => document.querySelector('#view').innerText)));
  ok('Sidebar Diana tetap tanpa NV-38', !(await S(() => HAWK.canSee('ASSET', 38))));
  await go(40); ok('NV-40 tetap 7 tab', (await S(() => document.querySelectorAll('.nv40-tabs .tab').length)) === 7);
  await go(46); ok('NV-46 tampil', await has('.stack.nv46'));
  await go(53); ok('NV-53 tampil', await has('.stack.nv53'));
  await as('U-WHS'); await go(41);
  ok('Widget SLA gudang di NV-41 tetap ada', /SLA gudang/.test(await S(() => document.querySelector('#view').innerText)));
  await go(40, '?tab=ORD&key=WH-UBD%7CBHP-001&r=t1');
  ok('NV-40 menerima ?key (filter produk-outlet yang sudah ada)', await S(() => HAWK.ui.local[40].o_key === 'WH-UBD|BHP-001'));
  const snap = await S(() => JSON.stringify({ l: HAWK.store.state.ledger.length, j: HAWK.store.state.journals.length, po: HAWK.store.state.pos.map((x) => x.status).join(), g: HAWK.store.state.grns.length, m: HAWK.store.state.mrfs.map((x) => x.status).join() }));
  for (const u of Object.keys(ROLES)) { await as(u); await go(38); for (const k of ['VAL', 'INC', 'PUT', 'OVD']) { await openCard(k); await closeM(); } }
  ok('TC-35: membuka & klik NV-38 tidak membuat/mengubah transaksi', snap === (await S(() => JSON.stringify({ l: HAWK.store.state.ledger.length, j: HAWK.store.state.journals.length, po: HAWK.store.state.pos.map((x) => x.status).join(), g: HAWK.store.state.grns.length, m: HAWK.store.state.mrfs.map((x) => x.status).join() }))));

  if (shotDir) {
    await S(() => localStorage.clear()); await p.reload(); await wait(800);
    for (const [u, name] of [['U-WHS', '01-nv38-warehouse'], ['U-FIN', '02-nv38-finance'], ['U-SPV', '03-nv38-supervisor-fixed'], ['U-OWN', '04-nv38-owner']]) { await as(u); await go(38); await shot(name); }
    await as('U-OWN'); await go(38); await p.click('#view [data-a="n38card"][data-k="ST_LOW"]'); await wait(150); await shot('05-nv38-card-detail-low'); await closeM();
  }
  void s0;
  ok('Tidak ada error halaman', errs.length === 0, errs.slice(0, 5));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
