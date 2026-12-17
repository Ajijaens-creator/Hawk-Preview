/* E2E — NP-HAWK-FINANCE-NV40-001: NV-40 Inventory Control Center untuk Inventory & Asset PIC (role ASSET, Diana).
   Identitas + 6 tab; Tab 1 (11 kolom, Order Status klik), Tab 3 Ledger 6 kolom + saldo berjalan, Tab 5 Item Details 6 kolom,
   Tab 6 Stock Order Tracking (6 kartu, 6 filter, 13 kolom, Tracking Detail), Tab 2/4 BLOCKED (menunggu NB-40),
   fixture kuantitas (multi PR→PO, multi GRN, outstanding), status mapping, error ≠ No PR, export, navigasi, role lain, responsive.
   Fixture hanya disuntik ke state DEMO di memori browser test (tidak disimpan ke repo).
   Run: node tests/e2e-nv40-inventory-control.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctxB = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  const p = await ctxB.newPage();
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
  const go = async (nv, qs = '') => { await S(([n, q]) => { location.hash = '#/nv/' + n + q; HAWK.render(); }, [nv, qs]); await wait(250); };
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv40-tabs .tab[data-v="${v}"]`); await wait(200); };
  const heads = () => S(() => [...document.querySelectorAll('#nv40-body table thead th')].map((t) => t.innerText.trim()));
  const total = () => S(() => { const c = document.getElementById('nv40-count'); const m = c && c.innerText.match(/dari (\d+)/); return m ? +m[1] : 0; });
  const setSel = async (id, v) => { await p.selectOption('#' + id, v); await wait(200); };
  const setQ = async (v) => { await p.fill('#nv40-q', v); await p.dispatchEvent('#nv40-q', 'change'); await wait(200); };
  const rowOf = (key) => S((k) => { const r = HAWK.nv40Asset.track({ s: HAWK.store.state, inScope: () => true }).find((x) => x.key === k); return r && { st: r.st, extra: r.extra, qtyPr: r.qtyPr, qtyPo: r.qtyPo, received: r.received, outstanding: r.outstanding, prs: r.prs.length, pos: r.pos.length, stockSt: r.stockSt }; }, key);
  const snap = () => S(() => { const s = HAWK.store.state; return JSON.stringify([s.items, s.stock, s.ledger, s.mrfs, s.pos, s.grns, s.bills, s.transfers, s.journals, s.audit.length]); });

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));

  /* ---------- fixtures (memori saja) ---------- */
  await S(() => {
    const s = HAWK.store.state;
    s.mrfs.push({ id: 'PR20260900091', date: '2026-09-01T09:00:00', requester: 'U-SPV2', branch: 'BR-SHN', wh: 'WH-SHN', cc: 'CC-SHN-OPS', type: 'ROUTINE', status: 'IN_FULFILLMENT', memo: 'Fixture multi PO',
      lines: [{ item: 'BHP-005', qty: 1000, reason: 'test', alloc: [{ path: 'PURCHASE', qty: 400, fromWh: null, ref: 'PO20260900081', readyQty: 0, issuedQty: 0 }, { path: 'PURCHASE', qty: 600, fromWh: null, ref: 'PO20260900082', readyQty: 0, issuedQty: 0 }] }], history: [] });
    const po = (id, wh, item, qty, received, status, refs, extra = {}) => ({ id, date: '2026-09-02T10:00:00', supplier: 'SUP-001', deliverTo: wh, status, emergency: false, memo: 'Fixture', promised: '2026-11-20', term: 'Net 30', createdBy: 'U-PUR', approvedBy: 'U-PUR', freight: 0, taxRate: 0.11, lines: [{ item, qty, received, price: 1000, disc: 0, mrfRefs: refs }], history: [{ ts: '2026-09-02T10:00:00', by: 'U-PUR', action: 'CREATE' }, { ts: '2026-09-03T10:00:00', by: 'U-PUR', action: 'SEND' }], approvals: [], chain: [], ...extra });
    s.pos.push(po('PO20260900081', 'WH-SHN', 'BHP-005', 400, 0, 'SENT', [{ mrf: 'PR20260900091', li: 0, ai: 0, qty: 400 }]));
    s.pos.push(po('PO20260900082', 'WH-SHN', 'BHP-005', 600, 500, 'PARTIAL', [{ mrf: 'PR20260900091', li: 0, ai: 1, qty: 600 }]));
    s.pos.push(po('PO20260900083', 'WH-TRK', 'BHP-006', 1000, 0, 'SENT', []));
    s.pos.push(po('PO20260900084', 'WH-TRK', 'BHP-007', 1000, 1000, 'RECEIVED', []));
    const g = (id, poId, wh, item, rec, status) => ({ id, po: poId, wh, date: '2026-10-01T10:00:00', status, lines: [{ item, expected: rec, received: rec, damaged: 0, accepted: rec, bin: null }], docs: [], receiver: 'U-WHS', history: [] });
    s.grns.push(g('GR20261000091', 'PO20260900082', 'WH-SHN', 'BHP-005', 300, 'STORED'), g('GR20261000092', 'PO20260900082', 'WH-SHN', 'BHP-005', 200, 'POSTED'));
    s.grns.push(g('GR20261000093', 'PO20260900083', 'WH-TRK', 'BHP-006', 1000, 'RECEIVED'));
    s.grns.push(g('GR20261000094', 'PO20260900084', 'WH-TRK', 'BHP-007', 1000, 'STORED'));
    HAWK.render();
  });
  await go(40);
  const before = await snap();

  console.log('IMP-01 — identity & tabs');
  ok('Judul Inventory Control Center + NV-40', await S(() => /Inventory Control Center/.test(document.querySelector('#view').innerText) && /NV-40/.test(document.querySelector('#view').innerText)));
  ok('Subtitle sesuai NP', await S(() => document.querySelector('#view').innerText.includes('Monitoring persediaan, analisis penggunaan, pengaturan stok dan tracking pengadaan.')));
  ok('Sidebar: NV-40 Inventory Control Center di Gudang & Inventory', await S(() => [...document.querySelectorAll('nav a, aside a, .sb a, [data-nav="40"]')].some((a) => /Inventory Control Center/.test(a.innerText))));
  const tabsL = await S(() => [...document.querySelectorAll('.nv40-tabs .tab')].map((t) => t.dataset.v));
  ok('7 tab horizontal berurutan (Product Register pertama)', JSON.stringify(tabsL) === JSON.stringify(['REG', 'MOV', 'USE', 'LED', 'MM', 'ITEM', 'ORD']), tabsL);
  ok('Default tab Stock Movement & Availability (aktif gold)', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'MOV'));
  await shot('01-header-tabs');

  console.log('IMP-02 — Stock Movement & Availability');
  let h = await heads();
  ok('Tab 1: 11 kolom, Min & Max terpisah, Order Status terakhir', JSON.stringify(h) === JSON.stringify(['Gudang', 'Item', 'Bin', 'On hand', 'Reservasi', 'Tersedia', 'Min', 'Max', 'Nilai', 'Stock Status', 'Order Status']), h);
  const stockN = await S(() => HAWK.store.state.stock.length);
  ok('Total baris = baris stok (tanpa baris order-only)', (await total()) === stockN);
  await setSel('nv40-m-st', 'LOW');
  ok('Filter Stock Status LOW = S.stockStatus', (await total()) === (await S(() => HAWK.store.state.stock.filter((x) => HAWK.selectors.stockStatus(x) === 'LOW').length)));
  await setSel('nv40-m-st', '');
  await setQ('8991001000011');
  ok('Search barcode → hanya BHP-001', await S(() => [...document.querySelectorAll('#nv40-body .nv40-mrow')].every((r) => r.dataset.key.endsWith('|BHP-001'))) && (await total()) > 0);
  await setQ('');
  await shot('03-stock-movement');
  await setSel('nv40-m-wh', 'WH-SHN');
  await p.click('.nv40-mrow[data-key="WH-SHN|BHP-005"] .nv40-ostbtn'); await wait(300);
  ok('Klik Order Status → Order Journey NV-62 untuk PR produk-outlet (NP-NV62 D1)', await S(() => /#\/nv\/62\?mrf=PR20260900091&line=0&item=BHP-005&from=40/.test(location.hash) && !!document.getElementById('nv62a-head')));
  await shot('04-order-status-click');
  await p.click('#nv62a-back'); await wait(300);
  ok('Kembali dari NV-62 → Stock Movement dengan filter gudang tetap', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'MOV' && document.getElementById('nv40-m-wh').value === 'WH-SHN'));
  await tab('MOV');
  await setSel('nv40-m-wh', 'WH-UBD');
  await p.click('.nv40-mrow[data-key="WH-UBD|BHP-001"] .nv40-item'); await wait();
  ok('Klik item → Item Details item tersebut', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'ITEM' && /Minyak Pijat Lavender/.test(document.getElementById('nv40-prod').innerText)));

  console.log('IMP-06 — Item Details');
  h = await heads();
  ok('Stock by Outlet tepat 6 kolom (Min & Max terpisah)', JSON.stringify(h) === JSON.stringify(['Outlet', 'SOH', 'Min', 'Max', 'Stock Value', 'Status']), h);
  ok('Baris = saldo BHP-001 di gudang dalam scope', (await S(() => document.querySelectorAll('.nv40-irow').length)) === (await S(() => HAWK.store.state.stock.filter((x) => x.item === 'BHP-001').length)));
  ok('Info produk: kode, barcode, kategori, satuan', await S(() => { const t = document.getElementById('nv40-prod').innerText; return /BHP-001/.test(t) && /8991001000011/.test(t) && /BHP Treatment/.test(t) && /botol/.test(t); }));
  ok('Tidak ada tombol transfer / adjustment', await S(() => !/Transfer|Adjust|Penyesuaian/i.test([...document.querySelectorAll('#nv40-body button')].map((b) => b.innerText).join())));
  await shot('08-item-details');
  await p.click('#nv40-to-led'); await wait();

  console.log('IMP-04 — Stock Ledger');
  h = await heads();
  ok('Ledger tepat 6 kolom', JSON.stringify(h) === JSON.stringify(['Date', 'Reference', 'Transaction', 'Stock In', 'Stock Out', 'Balance']), h);
  ok('Item Details → Ledger membawa filter item', await S(() => document.getElementById('nv40-l-item').value === 'BHP-001'));
  await setSel('nv40-l-item', 'BHP-003'); await setSel('nv40-l-wh', 'WH-SHN');
  const led = await S(() => { const r = HAWK.nv40Asset.ledgerTest; return [...document.querySelectorAll('.nv40-lrow')].map((tr) => [...tr.children].map((td) => td.innerText.trim())); });
  const soh = await S(() => HAWK.selectors.stock(HAWK.store.state, 'WH-SHN', 'BHP-003').onHand);
  ok('Saldo berjalan: baris terakhir = SOH sekarang', led.length > 0 && +led[led.length - 1][5] === soh, { led, soh });
  ok('Saldo awal (turunan) = SOH − Σ mutasi', await S((soh) => { const t = document.getElementById('nv40-open').innerText; return t.includes('Saldo awal') && t.includes(String(soh + 20)); }, soh));
  ok('Stock Out ditampilkan positif, Stock In "—"', led[0][4] === '20' && led[0][3] === '—', led[0]);
  ok('Ledger read-only (tanpa input/aksi edit)', await S(() => !document.querySelector('#nv40-body input, #nv40-body [data-a="edit"]')));
  await shot('06-stock-ledger');

  console.log('IMP-03/05 — Stock Usage & Min/Max (NV-40 Addendum 001; detail di e2e-nv40-addendum.js)');
  await tab('USE');
  ok('Stock Usage: tabel 10 kolom (Addendum, bukan lagi BLOCKED)', await S(() => !document.getElementById('nv40-blocked') && document.querySelectorAll('#nv40-body table thead th').length === 10));
  await shot('05-stock-usage');
  await tab('MM');
  ok('Min & Max: tabel 11 kolom (Addendum, bukan lagi BLOCKED)', await S(() => !document.getElementById('nv40-blocked') && document.querySelectorAll('#nv40-body table thead th').length === 11));
  await shot('07-minmax');

  console.log('IMP-07 — Stock Order Tracking');
  await tab('ORD');
  await p.click('#nv40-reset'); await wait(300);
  h = await heads();
  ok('Tracking tepat 13 kolom', JSON.stringify(h) === JSON.stringify(['Item', 'Outlet', 'Unit', 'SOH', 'Min', 'No. PR', 'Qty PR', 'No. PO', 'Qty PO', 'Received', 'Outstanding PO', 'Order Status', 'Aksi']), h);
  const cardsL = await S(() => [...document.querySelectorAll('.nv40-card')].map((c) => c.dataset.k));
  ok('6 kartu ringkasan berurutan', JSON.stringify(cardsL) === JSON.stringify(['NO_PR', 'PENDING_APPROVAL', 'PENDING_PO', 'PO_CREATED', 'ON_DELIVERY', 'PARTIAL_RECEIVED']), cardsL);
  ok('6 filter: BU, Outlet, Item Category, Stock Status, Order Status, Periode', await S(() => JSON.stringify([...document.querySelectorAll('.nv40-filter label')].map((l) => l.innerText.trim())) === JSON.stringify(['Business Unit', 'Outlet', 'Item Category', 'Stock Status', 'Order Status', 'Periode'])));
  ok('Search placeholder sesuai NP', await S(() => document.getElementById('nv40-q').placeholder === 'Cari nama produk, barcode, nomor PR atau PO...'));
  await shot('10-13-order-tracking');
  /* quantity fixtures */
  let r = await rowOf('WH-SHN|BHP-005');
  ok('PR 1.000 → PO 400 + 600: Qty PR 1.000, Qty PO 1.000', r.qtyPr === 1000 && r.qtyPo === 1000, r);
  ok('Receipts 300 + 200 → Received 500', r.received === 500, r);
  ok('Outstanding = (400−0) + (600−500) = 500, per baris PO', r.outstanding === 500, r);
  ok('Multi status: tahap paling awal (On Delivery) + "+1"', r.st === 'ON_DELIVERY' && r.extra === 1, r);
  ok('1 baris produk-outlet (stok tidak digandakan per PO)', (await S(() => HAWK.nv40Asset.track({ s: HAWK.store.state, inScope: () => true }).filter((x) => x.key === 'WH-SHN|BHP-005').length)) === 1);
  r = await rowOf('WH-TRK|BHP-006');
  ok('GRN diterima belum posting → Received (bukan Stock Updated), outstanding tetap 1.000', r.st === 'RECEIVED' && r.outstanding === 1000 && r.received === 0, r);
  r = await rowOf('WH-TRK|BHP-007');
  ok('PO diterima penuh & GRN diposting → Stock Updated, tidak aktif', r.st === 'STOCK_UPDATED' && r.outstanding === null, r);
  r = await rowOf('WH-UBD|BHP-005');
  ok('MRF SUBMITTED → Pending Approval, Qty PR = qty baris', r.st === 'PENDING_APPROVAL' && r.qtyPr === 14, r);
  r = await rowOf('WH-UBD|BHP-002');
  ok('Alokasi PURCHASE tanpa PO → Pending PO (hanya porsi beli)', r.st === 'PENDING_PO' && r.qtyPr === 3, r);
  r = await rowOf('WH-BSM|BHP-004');
  ok('PO PENDING_APPROVAL → PO Created', r.st === 'PO_CREATED', r);
  r = await rowOf('WH-SHN|BHP-004');
  ok('MRF REJECTED tidak dihitung aktif (bukan Pending Approval)', r.st !== 'PENDING_APPROVAL' && r.qtyPr === null && r.prs === 1, r);
  r = await rowOf('WH-UBD|BHP-001');
  ok('SOH ≤ Min tanpa PR/PO aktif → No PR', r.st === 'NO_PR' && ['LOW', 'OUT', 'NEG'].includes(r.stockSt), r);
  r = await rowOf('WH-PST|BHP-007');
  ok('PO tanpa saldo stok di gudang tujuan tetap tampil (tidak hilang)', r && r.st === 'ON_DELIVERY' && r.qtyPo === 400, r);
  const allRows = await S(() => HAWK.nv40Asset.track({ s: HAWK.store.state, inScope: () => true }));
  ok('Kartu No PR hanya baris SOH ≤ Min', allRows.filter((x) => x.st === 'NO_PR').every((x) => ['LOW', 'OUT', 'NEG'].includes(x.stockSt)));
  const cardN = await S(() => Object.fromEntries([...document.querySelectorAll('.nv40-card')].map((c) => [c.dataset.k, +c.querySelector('.nv40-cnum').innerText])));
  ok('Kartu = jumlah baris per status (saling eksklusif)', Object.entries(cardN).every(([k, n]) => n === allRows.filter((x) => x.st === k).length), cardN);
  await p.click('.nv40-card[data-k="PENDING_PO"]'); await wait();
  ok('Klik kartu → filter Order Status', await S(() => document.getElementById('nv40-o-ost').value === 'PENDING_PO' && [...document.querySelectorAll('.nv40-orow')].every((r) => r.dataset.st === 'PENDING_PO')) && (await total()) === cardN.PENDING_PO);
  await shot('16-pending-po');
  for (const [k, n] of [['NO_PR', '14-no-pr'], ['PENDING_APPROVAL', '15-pending-approval'], ['PO_CREATED', '17-po-created'], ['ON_DELIVERY', '18-on-delivery'], ['PARTIAL_RECEIVED', '19-partial']]) { await setSel('nv40-o-ost', k); await shot(n); }
  await setSel('nv40-o-ost', 'RECEIVED'); await shot('20-received');
  await setSel('nv40-o-ost', 'STOCK_UPDATED'); await shot('21-stock-updated');
  await p.click('#nv40-reset'); await wait(300);
  ok('Reset Filter: semua filter default', await S(() => ['nv40-o-cat', 'nv40-o-st', 'nv40-o-ost', 'nv40-o-per', 'nv40-q'].every((id) => document.getElementById(id).value === '') && document.getElementById('nv40-bu').value === 'ALL'));
  await setQ('PO20260900082');
  ok('Search nomor PO → baris terkait', await S(() => [...document.querySelectorAll('.nv40-orow')].map((r) => r.dataset.key).join() === 'WH-SHN|BHP-005'));
  await setQ('PR20260900091');
  ok('Search nomor PR → baris terkait', await S(() => [...document.querySelectorAll('.nv40-orow')].map((r) => r.dataset.key).join() === 'WH-SHN|BHP-005'));
  await setQ('');
  await setSel('nv40-o-per', 'MTD');
  ok('Periode bulan berjalan: order aktif periode lalu (Sep) tetap tampil', await S(() => [...document.querySelectorAll('.nv40-orow')].some((r) => r.dataset.key === 'WH-SHN|BHP-005')) || (await S(() => { const e = document.querySelector('.nv40-pager button[data-v="2"]'); return !!e; })));
  ok('Periode bulan berjalan: order selesai periode lalu tidak tampil', !(await S(() => HAWK.nv40Asset.track({ s: HAWK.store.state, inScope: () => true }) && [...document.querySelectorAll('.nv40-orow')].some((r) => r.dataset.key === 'WH-TRK|BHP-007'))));
  await setSel('nv40-o-per', '');
  await setSel('nv40-o-cat', 'Linen');
  ok('Filter Item Category', await S(() => [...document.querySelectorAll('.nv40-orow')].every((r) => HAWK.selectors.item(HAWK.store.state, r.dataset.key.split('|')[1]).cat === 'Linen')));
  await setSel('nv40-o-cat', '');
  await setSel('nv40-bu', 'BU-SPA'); await setSel('nv40-br', 'BR-TRK');
  ok('Outlet Triloka → hanya gudang Triloka', await S(() => [...document.querySelectorAll('.nv40-orow')].every((r) => r.dataset.key.startsWith('WH-TRK|'))) && (await total()) > 0);
  ok('Outlet bergantung BU', await S(() => [...document.querySelectorAll('#nv40-br option')].slice(1).every((o) => HAWK.selectors.buOf(HAWK.store.state, o.value) === 'BU-SPA')));
  await shot('12-filters');
  await setSel('nv40-bu', 'ALL');

  console.log('Tracking Detail');
  await setQ('PR20260900091');
  await p.click('.nv40-orow[data-key="WH-SHN|BHP-005"] .nv40-trk'); await wait(300);
  const td = await S(() => document.getElementById('nv40-trkd').innerText);
  ok('Detail: 6 bagian (produk, stok, PR, PO & receiving, progres, navigasi/catatan)', ['1 · Product Information', '2 · Stock Summary', '3 · Purchase Request', '4 · Purchase Order & Receiving', '5 · Order Progress'].every((x) => td.includes(x)) && /NV-62/.test(td));
  ok('Detail: 2 PO di bawah 1 PR dengan qty alokasi', /PO20260900081/.test(td) && /PO20260900082/.test(td) && /PR20260900091 \(400\)/.test(td) && /PR20260900091 \(600\)/.test(td));
  ok('Detail: 2 penerimaan untuk 1 PO', /GR20261000091/.test(td) && /GR20261000092/.test(td));
  ok('Detail: ETA estimasi hanya untuk PO aktif', /20 Nov 2026/.test(td));
  ok('Detail: Stock Updated (sebagian) untuk PO partial', /Stock Updated \(sebagian\)/.test(td));
  await shot('22-23-tracking-detail');
  await p.click('#nv40-trk-back'); await wait();
  ok('Kembali → filter/search Stock Order Tracking dipulihkan', await S(() => !document.getElementById('modal').classList.contains('on') && document.getElementById('nv40-q').value === 'PR20260900091' && document.querySelector('.nv40-tabs .tab.on').dataset.v === 'ORD'));
  await go(1); await go(40);
  ok('Pindah modul lalu kembali → tab & search dipulihkan', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'ORD' && document.getElementById('nv40-q').value === 'PR20260900091'));
  await shot('29-context-restore');
  await setQ('');

  console.log('Export');
  await setSel('nv40-o-ost', 'PENDING_PO');
  const dl = p.waitForEvent('download');
  await p.click('#nv40-export');
  const d = await dl;
  const exp = await S(() => HAWK.lastExport);
  ok('Export Excel (.xlsx) = baris terfilter', /\.xlsx$/.test(d.suggestedFilename()) && exp.rows === (await total()) && exp.head.length === 13, { f: d.suggestedFilename(), rows: exp.rows });
  ok('Export menyimpan angka & referensi (bukan teks)', exp.data.every((r) => typeof r[4] === 'number' && /PR\d+/.test(r[6])));
  await shot('30-export');
  await setSel('nv40-o-ost', '');

  console.log('States & read-only');
  await S(() => { HAWK.store.state.pos.push({ id: 'PO-BROKEN', status: 'SENT', deliverTo: 'WH-UBD', supplier: 'SUP-001', lines: null }); HAWK.render(); });
  await wait();
  ok('Sumber pengadaan gagal → pesan error, bukan No PR', await S(() => !!document.getElementById('nv40-ord-error') && !document.querySelector('.nv40-card')));
  await tab('MOV');
  ok('Tab 1 saat sumber gagal: error, tanpa Order Status palsu', await S(() => !!document.getElementById('nv40-ord-error') && !document.querySelector('[data-ost="NO_PR"]')));
  await shot('27-integration-error');
  await S(() => { HAWK.store.state.pos = HAWK.store.state.pos.filter((x) => x.id !== 'PO-BROKEN'); HAWK.render(); });
  ok('Tidak ada aksi pengadaan/transaksi di halaman', await S(() => !/Buat PO|Buat PR|Approve|Setujui|Terima barang|Posting/i.test([...document.querySelectorAll('#view button')].map((b) => b.innerText).join('|'))));
  ok('Monitoring tidak mengubah data sumber', (await snap()) === before);

  console.log('Integration & roles');
  await go(40, '?st=OUT&r=' + Date.now());
  ok('Dari NV-01/NV-03 (?st) → Tab 1 dengan Stock Status', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'MOV' && document.getElementById('nv40-m-st').value === 'OUT'));
  await go(40, '?q=BHP-003&r=' + Date.now());
  ok('Dari NV-04 hasil produk (?q) → Item Details item itu', await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v === 'ITEM' && /Handuk/.test(document.getElementById('nv40-prod').innerText)));
  for (const uid of ['U-WHS', 'U-FIN', 'U-OWN']) {
    await as(uid); await go(40);
    /* STANDARDIZATION-001 S1: satu implementasi untuk semua role ber-akses, read-only */
    ok(`${uid}: NV-40 shared (7 tab, read-only)`, await S(() => document.querySelectorAll('.nv40-tabs .tab').length === 7 && !document.querySelector('[data-a="pnew"], [data-a="pedit"], [data-a="mmedit"], [data-a="ureason"]')));
  }
  await shot('34-other-role');

  console.log('Responsive');
  await as('U-AST'); await go(40); await tab('ORD');
  for (const [w, hh, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: hh }); await wait(300);
    ok(`${n}: tanpa overflow horizontal halaman`, await S(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await S(() => document.documentElement.scrollWidth));
    ok(`${n}: tab dapat discroll horizontal`, await S(() => getComputedStyle(document.querySelector('.nv40-tabs')).overflowX === 'auto'));
    await shot('31-' + n);
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  ok('Tidak ada error JS', errs.length === 0, errs);
  const pass = results.filter((x) => x.ok).length;
  console.log(`\n${pass}/${results.length} lulus`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
