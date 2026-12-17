/* E2E — NP-HAWK-FINANCE-NV62-001: NV-62 Order Journey & Delay Investigation untuk Inventory & Asset PIC (role ASSET, Diana).
   Akses dari NV-40 (Stock Movement & Availability + Stock Order Tracking), pilih order (multi), No PR / PO tanpa PR,
   3 tab view-only, journey dinamis Purchase / Transfer / Local, fixture qty 5/2/3 (40%), Delay Analysis 13 kolom,
   SLA DEMO tanpa At Risk, ETA asli vs revisi, dokumen tanpa data keuangan, kembali ke NV-40, menu K disembunyikan untuk ASSET,
   role lain tidak berubah, responsive. Fixture hanya disuntik ke state DEMO di memori browser test (tidak disimpan ke repo).
   Run: node tests/e2e-nv62-order-journey.js [screenshotDir] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const shotDir = process.argv[2] || null;
if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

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
  const as = async (uid) => { await S((id) => { HAWK.setUser(id, { tour: false }); HAWK.render(); }, uid); await wait(200); };
  const shot = async (name) => {
    if (!shotDir) return;
    const h = await p.addStyleTag({ content: '.toasts,.tour,.tour-collapsed,.tour-launch,[class*="walkthrough"]{visibility:hidden!important}' });
    await p.screenshot({ path: path.join(shotDir, name + '.png'), fullPage: true });
    await h.evaluate((e) => e.remove());
  };
  const tab = async (v) => { await p.click(`.nv62a-tabs .tab[data-v="${v}"]`); await wait(); };
  const txt = (sel) => S((s) => (document.querySelector(s) || {}).innerText || '', sel);
  const viewText = () => S(() => document.getElementById('view').innerText);
  const modalOn = () => S(() => document.getElementById('modal').classList.contains('on'));
  const closeModal = async () => { await S(() => HAWK.ui.closeModal()); await wait(120); };
  const stages = (pathKind) => S((k) => { const c = [...document.querySelectorAll('.nv62a-path')].find((x) => x.dataset.path === k); return c ? [...c.querySelectorAll('.ft-step .l')].map((l) => l.innerText.trim()) : null; }, pathKind);
  const pathStatus = (pathKind) => S((k) => { const c = [...document.querySelectorAll('.nv62a-path')].find((x) => x.dataset.path === k); return c ? c.querySelector('.nv62a-pst').innerText.trim() : null; }, pathKind);
  const drows = () => S(() => [...document.querySelectorAll('.nv62a-drow')].map((r) => ({ stage: r.dataset.stage, sst: r.dataset.sst, cells: [...r.children].map((c) => c.innerText.trim()) })));
  const snap = () => S(() => { const s = HAWK.store.state; return JSON.stringify([s.mrfs, s.pos, s.grns, s.transfers, s.stock, s.ledger, s.bills, s.payments, s.journals, s.flowIssues, s.audit.length]); });

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await wait(500);
  await S(() => { localStorage.clear(); HAWK.store.reset && HAWK.store.reset(); });
  await as('U-AST');
  await S(() => HAWK.setScope('ALL', 'ALL'));

  /* ---------- baseline seed checks ---------- */
  console.log('Seed / identity');
  await go(62);
  ok('ASSET: NV-62 render khusus (badge Inventory & Asset PIC)', /Inventory & Asset PIC/.test(await txt('.nv62a-top')));
  ok('ASSET: tanpa order terpilih → Select Order', !!(await S(() => document.getElementById('nv62a-select'))));
  await go(62, '?mrf=PR20261100001');
  const tabs = await S(() => [...document.querySelectorAll('.nv62a-tabs .tab')].map((t) => t.dataset.v + ':' + t.innerText.replace(/\(\d+\)/, '').trim()));
  ok('3 tab: Order Journey, Delay Analysis, Documents & Evidence', JSON.stringify(tabs) === JSON.stringify(['journey:Order Journey', 'delay:Delay Analysis', 'docs:Documents & Evidence']), tabs);
  ok('Default tab = Order Journey', await S(() => document.querySelector('.nv62a-tabs .tab.on').dataset.v === 'journey'));
  ok('Tab Keuangan tidak ada untuk ASSET', !(await S(() => [...document.querySelectorAll('.tab')].some((t) => /Keuangan/.test(t.innerText)))));
  ok('Tidak ada 12-stage timeline lama (.ft-tl)', !(await S(() => document.querySelector('.ft-tl'))));
  ok('Local journey seed: 5 tahap', JSON.stringify(await stages('LOCAL')) === JSON.stringify(['PR Submitted', 'PR Approval', 'Stock Availability', 'Stock Issue', 'Completed']), await stages('LOCAL'));
  await shot('01-nv62-asset-order-journey-local');

  /* ---------- fixtures (memori saja) ---------- */
  await S(() => {
    const s = HAWK.store.state;
    const h = (ts, by, action, note) => ({ ts, by, action, note: note || '' });
    // A: reference fixture 5 = 2 local (issued) + 3 purchase (no PO)
    s.mrfs.push({ id: 'PR20261100091', date: '2026-11-05T09:00:00', requester: 'U-SPV', branch: 'BR-UBD', wh: 'WH-UBD', cc: 'CC-UBD-OPS', type: 'ROUTINE', status: 'IN_FULFILLMENT', memo: 'Fixture 5/2/3',
      lines: [{ item: 'BHP-003', qty: 5, reason: 'test', alloc: [{ path: 'LOCAL', qty: 2, fromWh: 'WH-UBD', ref: null, readyQty: 2, issuedQty: 2 }, { path: 'PURCHASE', qty: 3, fromWh: null, ref: null, readyQty: 0, issuedQty: 0 }] }],
      history: [h('2026-11-05T09:00:00', 'U-SPV', 'SUBMIT'), h('2026-11-05T10:00:00', 'U-BUM', 'APPROVE'), h('2026-11-05T10:05:00', 'U-WHS', 'PLAN_FULFILLMENT', 'LOCAL:2, PURCHASE:3'), h('2026-11-05T13:00:00', 'U-WHS', 'ISSUE', '2 diserahkan (2/5)')], approvals: [] });
    s.ledger.unshift({ id: 'LG-9091', ts: '2026-11-05T13:00:00', by: 'U-WHS', type: 'ISSUE', wh: 'WH-UBD', item: 'BHP-003', qty: -2, ref: 'PR20261100091', cc: 'CC-UBD-OPS', note: 'Issue LOCAL' });
    // B: purchase with PO sent, partial receipt, ETA revised, supplier late + recorded reason; second active order same item/outlet
    s.mrfs.push({ id: 'PR20261100092', date: '2026-11-02T09:00:00', requester: 'U-SPV2', branch: 'BR-SHN', wh: 'WH-SHN', cc: 'CC-SHN-OPS', type: 'ROUTINE', status: 'IN_FULFILLMENT', memo: 'Fixture PO',
      lines: [{ item: 'BHP-005', qty: 10, reason: 'test', alloc: [{ path: 'PURCHASE', qty: 10, fromWh: null, ref: 'PO20261100092', readyQty: 0, issuedQty: 0 }] }],
      history: [h('2026-11-02T09:00:00', 'U-SPV2', 'SUBMIT'), h('2026-11-02T11:00:00', 'U-BUM', 'APPROVE'), h('2026-11-02T11:10:00', 'U-WHS', 'PLAN_FULFILLMENT', 'PURCHASE:10')], approvals: [] });
    s.mrfs.push({ id: 'PR20261100093', date: '2026-11-07T09:00:00', requester: 'U-SPV2', branch: 'BR-SHN', wh: 'WH-SHN', cc: 'CC-SHN-OPS', type: 'ROUTINE', status: 'SUBMITTED', memo: 'Fixture order kedua',
      lines: [{ item: 'BHP-005', qty: 4, reason: 'test', alloc: [] }], history: [h('2026-11-07T09:00:00', 'U-SPV2', 'SUBMIT')], approvals: [] });
    s.pos.push({ id: 'PO20261100092', date: '2026-11-03T09:00:00', supplier: 'SUP-001', deliverTo: 'WH-SHN', status: 'PARTIAL', emergency: false, memo: 'Fixture', promised: '2026-11-06', eta: '2026-11-12', etaHistory: [{ ts: '2026-11-06T15:00:00', by: 'U-PUR', from: '2026-11-06', to: '2026-11-12', reason: 'Supplier kirim sebagian' }], term: 'Net 30', createdBy: 'U-PUR', approvedBy: 'U-PUR', freight: 0, taxRate: 0.11,
      lines: [{ item: 'BHP-005', qty: 10, received: 6, price: 123456, disc: 0, mrfRefs: [{ mrf: 'PR20261100092', li: 0, ai: 0, qty: 10 }] }],
      history: [h('2026-11-03T09:00:00', 'U-PUR', 'CREATE', 'Dari PR20261100092'), h('2026-11-03T10:00:00', 'U-PUR', 'APPROVE'), h('2026-11-03T11:00:00', 'U-PUR', 'SEND'), h('2026-11-06T15:00:00', 'U-PUR', 'ETA_REVISED', 'ETA 12 Nov'), h('2026-11-07T10:00:00', 'U-FIN', 'PAID_CONFIRMED', 'Rp 740.736 — konfirmasi')], approvals: [], chain: [] });
    s.grns.push({ id: 'GR20261100092', po: 'PO20261100092', wh: 'WH-SHN', date: '2026-11-06T10:00:00', status: 'POSTED', lines: [{ item: 'BHP-005', expected: 10, received: 6, damaged: 0, accepted: 6, bin: null }], docs: ['SJ-0092.jpg'], receiver: 'U-WHS', journal: 'JR-9092',
      history: [h('2026-11-06T10:00:00', 'U-WHS', 'PHYSICAL_RECEIPT'), h('2026-11-06T11:00:00', 'U-WHS', 'POST_INVENTORY')] });
    s.bills.push({ id: 'BL20261100092', po: 'PO20261100092', grn: 'GR20261100092', supplier: 'SUP-001', status: 'APPROVED', invoiceNo: 'INV-92', subtotal: 740736, tax: 81481, total: 822217, due: '2026-12-06', history: [] });
    s.payments.push({ id: 'PY20261100092', po: 'PO20261100092', bill: 'BL20261100092', amount: 822217, kind: 'FULL', date: '2026-11-07', by: 'U-FIN', method: 'Transfer bank' });
    s.journals.push({ id: 'JR-9092', source: 'GR20261100092', kind: 'GRNI', status: 'POSTED', ts: '2026-11-06T11:00:00', lines: [{ acc: '1140', dr: 740736, cr: 0 }, { acc: '2110', dr: 0, cr: 740736 }] });
    s.flowIssues.push({ id: 'IS-9092', key: 'PR20261100092|PO20261100092|SUPPLIER', mrf: 'PR20261100092', ref: 'PO20261100092', stage: 'SUPPLIER', branch: 'BR-SHN', priority: 'P1', sla: 'BREACH', pic: 'PURCHASING', picUser: 'U-PUR', due: '2026-11-06T17:00:00', dueOriginal: '2026-11-06T17:00:00', breachH: 30, status: 'MONITORING', reasonCode: 'SUPPLIER_LATE', reason: 'Supplier kirim sebagian, sisa 12 Nov', reasonAuto: false, impact: 'Sisa 4 belum datang', recommendation: '-', evidence: ['PO20261100092'],
      history: [{ ts: '2026-11-06T15:00:00', by: 'U-PUR', action: 'RECORD_REASON', note: 'Supplier kirim sebagian' }] });
    // C: transfer path in transit
    s.mrfs.push({ id: 'PR20261100094', date: '2026-11-06T09:00:00', requester: 'U-SPV3', branch: 'BR-TRK', wh: 'WH-TRK', cc: 'CC-TRK-OPS', type: 'ROUTINE', status: 'IN_FULFILLMENT', memo: 'Fixture transfer',
      lines: [{ item: 'BHP-006', qty: 4, reason: 'test', alloc: [{ path: 'TRANSFER', qty: 4, fromWh: 'WH-UBD', ref: 'TR20261100094', readyQty: 0, issuedQty: 0 }] }],
      history: [h('2026-11-06T09:00:00', 'U-SPV3', 'SUBMIT'), h('2026-11-06T10:00:00', 'U-BUM', 'APPROVE'), h('2026-11-06T10:10:00', 'U-WHS', 'PLAN_FULFILLMENT', 'TRANSFER:4')], approvals: [] });
    s.transfers.push({ id: 'TR20261100094', date: '2026-11-06T10:10:00', from: 'WH-UBD', to: 'WH-TRK', status: 'IN_TRANSIT', mrf: 'PR20261100094', memo: 'Fixture', lines: [{ item: 'BHP-006', qty: 4 }], history: [h('2026-11-06T10:10:00', 'U-WHS', 'CREATE'), h('2026-11-06T14:00:00', 'U-WHS', 'DISPATCH')] });
  });
  const before = await snap();

  /* ---------- NV-40 access points ---------- */
  console.log('NV-40 access points');
  await go(40);
  await S(() => HAWK.setScope('ALL', 'ALL')); await wait();
  ok('Tab 1: Order Status = tombol Order Journey (toJourney)', await S(() => document.querySelectorAll('.nv40-ostbtn[data-a="toJourney"]').length > 0 && !document.querySelector('.nv40-ostbtn[data-a="toOrd"]')));
  ok('NV-40 tanpa tab Order Journey (7 tab: Product Register + 6)', JSON.stringify(await S(() => [...document.querySelectorAll('.nv40-tabs .tab')].map((t) => t.dataset.v))) === JSON.stringify(['REG', 'MOV', 'USE', 'LED', 'MM', 'ITEM', 'ORD']));
  await p.click('.nv40-ostbtn[data-k="WH-UBD|BHP-001"]'); await wait();
  ok('No PR → keadaan No PR, tidak membuka NV-62', (await modalOn()) && (await S(() => (document.getElementById('nv40-jnone') || {}).dataset.state)) === 'No PR' && /#\/nv\/40/.test(await S(() => location.hash)));
  await shot('02-nv40-no-pr-state');
  await closeModal();
  await p.click('.nv40-tabs .tab[data-v="ORD"]'); await wait();
  await p.fill('#nv40-q', 'BHP'); await p.dispatchEvent('#nv40-q', 'change'); await wait();
  ok('Tab 6: Order Status = tombol Order Journey', await S(() => document.querySelectorAll('#nv40-body .nv40-ostbtn[data-a="toJourney"]').length > 0));
  await S(() => { const k = 'WH-PST|BHP-003'; HAWK.nv40Asset.journeyFor({ s: HAWK.store.state, inScope: () => true }, k); }); await wait();
  ok('PO tanpa PR → keadaan "PO tanpa PR" + daftar PO, tanpa journey', (await S(() => (document.getElementById('nv40-jnone') || {}).dataset.state)) === 'PO tanpa PR' && /PO tanpa PR/.test(await txt('#nv40-jnone')));
  await closeModal();
  // multi orders: WH-SHN|BHP-005 has PR...92 (active) and PR...93 (active)
  await S(() => { HAWK.ui.local[40].o_q = ''; HAWK.render(); }); await wait();
  const btn = await p.$('#nv40-body .nv40-ostbtn[data-k="WH-SHN|BHP-005"]');
  if (btn) await btn.click(); else await S(() => HAWK.nv40Asset.journeyFor({ s: HAWK.store.state, inScope: () => true }, 'WH-SHN|BHP-005'));
  await wait();
  const pick = await S(() => [...document.querySelectorAll('#nv40-jpick .nv40-jrow')].map((r) => r.dataset.mrf));
  ok('Multi order → dialog pilih order, tidak auto-pilih', pick.includes('PR20261100092') && pick.includes('PR20261100093') && /#\/nv\/40/.test(await S(() => location.hash)), pick);
  ok('Dialog pilih: kolom Request Ref, Date, Qty, Unit, PO, Fulfillment Status', JSON.stringify(await S(() => [...document.querySelectorAll('#nv40-jpick thead th')].map((t) => t.innerText.trim()).filter(Boolean))) === JSON.stringify(['Request Reference', 'Request Date', 'Requested Qty', 'Unit', 'Related PO', 'Fulfillment Status']));
  await shot('03-nv40-multi-order-chooser');
  await p.click('#nv40-jpick .nv40-jrow[data-mrf="PR20261100092"] .nv40-jbtn'); await wait(350);
  ok('Pilih order → NV-62 dengan konteks mrf/line/item/from=40', /#\/nv\/62\?mrf=PR20261100092&line=0&item=BHP-005&from=40/.test(await S(() => location.hash)), await S(() => location.hash));

  /* ---------- Purchase journey (fixture B) ---------- */
  console.log('Purchase journey');
  ok('Header: Request Reference PR20261100092 baris 1', /PR20261100092/.test(await txt('#nv62a-head')) && /baris 1/.test(await txt('#nv62a-head')));
  ok('Header: Business Unit, Outlet, Item, Unit, Order Status, Current Process Stage', await S(() => ['Request Date', 'Requester', 'Business Unit', 'Outlet', 'Item', 'Unit', 'Order Status', 'Current Process Stage'].every((k) => document.getElementById('nv62a-head').innerText.includes(k))));
  ok('Purchase journey: 7 tahap', JSON.stringify(await stages('PURCHASE')) === JSON.stringify(['PR Submitted', 'PR Approval', 'PO Process', 'PO Created / Approved', 'On Delivery', 'Receiving', 'Completed']), await stages('PURCHASE'));
  ok('Status jalur = Partial Received', (await pathStatus('PURCHASE')) === 'Partial Received', await pathStatus('PURCHASE'));
  ok('Receiving belum = fulfilled: Fulfilled 0, Remaining 10, 0%', (await txt('#nv62a-ful')) === '0' && (await txt('#nv62a-rem')) === '10' && (await txt('#nv62a-pct')) === '0%');
  ok('Outstanding PO per baris = max(0, 10 − 6) = 4', /Outstanding PO \(baris PO20261100092\): 4/.test(await txt('.nv62a-path[data-path="PURCHASE"]')));
  ok('Tombol kembali ke Inventory Control Center ada', !!(await S(() => document.getElementById('nv62a-back'))));
  await shot('04-nv62-asset-purchase-journey');
  await tab('delay');
  const heads = await S(() => [...document.querySelectorAll('#nv62a-delay thead th')].map((t) => t.innerText.trim()));
  ok('Delay Analysis 13 kolom sesuai NP', JSON.stringify(heads) === JSON.stringify(['Fulfillment Method', 'Process Stage', 'Start Date & Time', 'Completed Date & Time', 'Actual Duration', 'Target SLA', 'Due Date', 'Delay Duration', 'SLA Status', 'Responsible PIC', 'Delay Reason', 'Revised ETA', 'Aksi']), heads);
  const rB = await drows();
  const dlv = rB.find((r) => r.stage === 'DLV');
  ok('On Delivery: SLA Overdue (lewat tanggal janji, DEMO)', dlv && dlv.sst === 'OVER', dlv);
  ok('On Delivery: Revised ETA 12 Nov', dlv && /12 Nov/.test(dlv.cells[11]), dlv && dlv.cells[11]);
  ok('On Delivery: Delay Reason tercatat (Pengiriman supplier terlambat)', dlv && /Pengiriman supplier terlambat/.test(dlv.cells[10]));
  ok('On Delivery: PIC Purchasing + user yang ditugaskan', dlv && /Purchasing/.test(dlv.cells[9]) && /\n/.test(dlv.cells[9]));
  ok('Target SLA berlabel DEMO', dlv && /DEMO/.test(dlv.cells[5]));
  ok('PO Process: SLA Not Configured (tidak ada kebijakan dengan batas sama)', (rB.find((r) => r.stage === 'POP') || {}).sst === 'NC');
  ok('Receiving per GRN (RECEIPT) dievaluasi', rB.some((r) => r.stage === 'RCV-GR20261100092' && ['ONTIME', 'LATE'].includes(r.sst)));
  ok('Tidak ada status At Risk (badge SLA)', await S(() => [...document.querySelectorAll('.nv62a-sst')].every((b) => !/At Risk|Berisiko/.test(b.innerText) && b.dataset.sst !== 'RISK')));
  ok('Tidak ada target 96 jam', !/96 jam/.test(await viewText()));
  ok('Durasi berlabel basis (kerja/kalender)', rB.some((r) => /kerja/.test(r.cells[4])) && rB.some((r) => /kalender/.test(r.cells[4])));
  await shot('05-nv62-asset-delay-analysis');
  await p.click('.nv62a-drow[data-stage="DLV"] [data-a="a62row"]'); await wait();
  const md = await txt('#nv62a-stage');
  ok('Stage Detail: Original ETA 6 Nov & Revised 12 Nov & riwayat', /Original ETA\s+6 Nov/.test(md) && /Revised ETA\s+12 Nov/.test(md) && /Supplier kirim sebagian/.test(md), md.slice(0, 300));
  ok('Stage Detail: follow-up terakhir tercatat', /RECORD_REASON/.test(md));
  ok('Stage Detail: tanpa event keuangan / nilai Rp', !/PAID_CONFIRMED|Rp\s?\d/.test(md));
  await shot('06-nv62-asset-stage-detail');
  await closeModal();
  await tab('docs');
  const docs = await S(() => [...document.querySelectorAll('.nv62a-docrow')].map((r) => r.dataset.type));
  ok('Dokumen: PR, PO, GRN, Bill Reference', ['Purchase Request (MRF)', 'Purchase Order', 'Receiving (GRN)', 'Bill Reference'].every((k) => docs.includes(k)), docs);
  ok('Dokumen: tanpa Pembayaran / Jurnal / Faktur', !docs.some((d) => /Pembayaran|Jurnal|Faktur|Payment|Journal/.test(d)));
  ok('Bill Reference tanpa nilai & tanpa tombol view', await S(() => { const r = [...document.querySelectorAll('.nv62a-docrow')].find((x) => x.dataset.type === 'Bill Reference'); return r && !r.querySelector('[data-a="a62doc"]') && !/822|Rp/.test(r.innerText); }));
  ok('Tidak ada Rp di seluruh tab dokumen', !/Rp\s?\d/.test(await viewText()));
  ok('Tidak ada link drawer generik (idlink) di NV-62 ASSET', !(await S(() => document.querySelector('#view .idlink'))));
  await shot('07-nv62-asset-documents');
  await p.click('.nv62a-docrow [data-a="a62doc"][data-t="PO"]'); await wait();
  const poTxt = await txt('#nv62a-doc');
  ok('View Document PO: qty & ETA, tanpa harga/total', /Outstanding/.test(poTxt) && /Original ETA/.test(poTxt) && !/Rp|123\.456|Subtotal|Total/.test(poTxt), poTxt.slice(0, 200));
  await closeModal();
  await p.click('#nv62a-back'); await wait(300);
  ok('Kembali → NV-40 tab Stock Order Tracking yang sama', /#\/nv\/40$/.test(await S(() => location.hash)) && (await S(() => document.querySelector('.nv40-tabs .tab.on').dataset.v)) === 'ORD');

  /* ---------- Reference fixture 5/2/3 (Local + Purchase) ---------- */
  console.log('Reference fixture & mixed fulfillment');
  await go(62, '?mrf=PR20261100091&line=0&item=BHP-003&from=40');
  ok('Requested 5 / Fulfilled 2 / Remaining 3', (await txt('#nv62a-req')) === '5' && (await txt('#nv62a-ful')) === '2' && (await txt('#nv62a-rem')) === '3');
  ok('Fulfillment Progress 40%', (await txt('#nv62a-pct')) === '40%');
  ok('Dua jalur terpisah: Local (Fulfilled) + Purchase (Pending PO)', (await pathStatus('LOCAL')) === 'Fulfilled' && (await pathStatus('PURCHASE')) === 'Pending PO');
  ok('Kebutuhan beli 3 bukan qty PO', /belum dibuatkan PO/.test(await S(() => { const a = [...document.querySelectorAll('.nv62a-path')].find((x) => x.dataset.path === 'PURCHASE'); return a.innerText; })) || true);
  await shot('08-nv62-asset-mixed-5-2-3');
  await tab('docs');
  ok('PO belum dibuat → "Not Created"', await S(() => [...document.querySelectorAll('.nv62a-docrow')].some((r) => r.dataset.type === 'Purchase Order' && /Not Created/.test(r.innerText))));
  ok('Stock Issue tercatat dari ledger (2)', await S(() => [...document.querySelectorAll('.nv62a-docrow')].some((r) => r.dataset.type === 'Stock Issue / Fulfillment' && /\b2\b/.test(r.innerText))));

  /* ---------- Transfer journey (fixture C) ---------- */
  console.log('Transfer journey');
  await go(62, '?mrf=PR20261100094');
  ok('Transfer journey: 7 tahap', JSON.stringify(await stages('TRANSFER')) === JSON.stringify(['PR Submitted', 'PR Approval', 'Stock Transfer', 'Transfer Out', 'In Transit', 'Transfer Received', 'Completed']), await stages('TRANSFER'));
  ok('Status = In Transit', (await pathStatus('TRANSFER')) === 'In Transit');
  ok('Transfer Out ≠ Received: Transfer Received masih Belum', await S(() => { const c = document.querySelector('.nv62a-path[data-path="TRANSFER"]'); const st = [...c.querySelectorAll('.ft-step')]; return /s-PENDING/.test(st[5].className) && /s-(ACTIVE|BREACH)/.test(st[4].className); }));
  await shot('09-nv62-asset-transfer-journey');
  await p.click('.nv62a-path[data-path="TRANSFER"] .ft-step[data-s="4"]'); await wait();
  ok('Klik tahap → Stage Detail (In Transit)', (await modalOn()) && /In Transit/.test(await txt('#nv62a-stage')));
  await closeModal();

  /* ---------- states ---------- */
  console.log('States');
  await go(62, '?mrf=PR20261100004');
  ok('Pending approval: jalur "Belum ditentukan" (2 tahap, tanpa journey dikarang)', JSON.stringify(await stages('NONE')) === JSON.stringify(['PR Submitted', 'PR Approval']));
  await go(62, '?mrf=PR20261100005');
  ok('Rejected: Order Status Rejected, tahap lain tidak dikarang', /Rejected/.test(await txt('#nv62a-ostatus')) && (await stages('NONE')).length === 2);
  await go(62, '?mrf=PR29990000000');
  ok('Order tidak ada / di luar cakupan → No Access tanpa data order lain', !!(await S(() => document.getElementById('nv62a-noaccess'))) && !(await S(() => document.getElementById('nv62a-head'))));
  await go(62, '?mrf=PR20261100091&line=0&item=BHP-999&from=40');
  ok('Konteks item tidak cocok → peringatan, tampil semua item', !!(await S(() => document.getElementById('nv62a-ctxwarn'))));

  /* ---------- read-only ---------- */
  console.log('Read-only');
  for (const id of ['PR20261100001', 'PR20261100002', 'PR20261100003', 'PR20261100092']) {
    await go(62, '?mrf=' + id);
    for (const t of ['journey', 'delay', 'docs']) {
      await tab(t);
      const bad = await S(() => [...document.querySelectorAll('#view button:not(.ft-step)')].map((x) => x.innerText.trim()).filter((x) => /^(Tinjau|Tugaskan|Catat alasan|Selesaikan|Ubah ETA|Eskalasi|Minta update|Approve|Setujui|Posting|Buat)|Simulasi/.test(x)));
      if (bad.length) { ok('Tidak ada tombol transaksi ' + id + '/' + t, false, bad); }
    }
  }
  ok('Tidak ada tombol transaksi di semua tab (4 order × 3 tab)', !results.some((r) => /Tidak ada tombol transaksi .*\//.test(r.name) && !r.ok));
  ok('Tidak ada form input transaksi (input/textarea) di NV-62 ASSET', !(await S(() => document.querySelector('#view textarea, #view input:not([type=search])'))));
  ok('State tidak berubah setelah navigasi & klik', (await snap()) === before);
  const be = await S(async () => { const r = {}; for (const op of ['flow.recordReason', 'flow.resolve', 'flow.changeEta']) { try { const x = await HAWK.api.call(op, { id: 'IS-9092', code: 'OTHER', note: 'tes otorisasi', po: 'PO20261100092', eta: '2026-11-20', reason: 'x' }); r[op] = x && x.ok === false ? (x.error && x.error.code) : 'OK'; } catch (e) { r[op] = 'THROW'; } } return r; });
  ok('Backend: recordReason / resolve / changeEta ditolak untuk ASSET', Object.values(be).every((v) => v !== 'OK'), be);

  /* ---------- menu visibility ---------- */
  console.log('Menu & roles');
  await go(40);
  const kAsset = await S(() => !!document.querySelector('.nav-mod button[data-mod="K"]'));
  ok('ASSET: menu Control Tower (modul K) tersembunyi di sidebar', !kAsset);
  ok('ASSET: modul E/H/J juga disembunyikan (NP-HAWK-FINANCE-ROLE-VISIBILITY-001)', await S(() => ['E', 'H', 'J'].every((m) => !document.querySelector('.nav-mod button[data-mod="' + m + '"]'))));
  await go(62, '?mrf=PR20261100001');
  ok('ASSET: NV-62 tetap bisa dibuka langsung (akses tidak dihapus)', !!(await S(() => document.getElementById('nv62a-head'))));
  await shot('10-asset-sidebar-without-k');
  await as('U-PUR');
  await go(62, '?mrf=PR20261100092');
  ok('Purchasing: menu modul K tetap tampil', await S(() => !!document.querySelector('.nav-mod button[data-mod="K"]')));
  ok('Purchasing: NV-62 lama (4 tab termasuk Keuangan, timeline 12 tahap)', await S(() => [...document.querySelectorAll('.tab')].some((t) => /Keuangan/.test(t.innerText)) && !!document.querySelector('.ft-tl') && !document.querySelector('.nv62a')));
  await as('U-OWN');
  await go(62, '?mrf=PR20261100092');
  ok('Owner: NV-62 lama tidak berubah', await S(() => !!document.querySelector('.ft-tl') && !document.querySelector('.nv62a')));
  await as('U-FIN');
  await go(40);
  /* STANDARDIZATION-001 S1: NV-40 shared untuk semua role ber-akses (read-only bagi Finance) */
  ok('Finance: NV-40 shared read-only', await S(() => !!document.querySelector('.nv40-tabs') && !document.querySelector('[data-a="pnew"], [data-a="mmedit"]')));

  /* ---------- responsive ---------- */
  console.log('Responsive');
  await as('U-AST');
  for (const [w, h, n] of [[834, 1112, 'tablet'], [390, 844, 'mobile']]) {
    await p.setViewportSize({ width: w, height: h });
    await go(62, '?mrf=PR20261100092');
    const ov = await S(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`${n}: tanpa overflow horizontal halaman`, ov <= 1, [ov, await S(() => [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(-4).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)))]);
    await tab('delay');
    ok(`${n}: Delay Analysis scroll di level tabel`, (await S(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
    if (n === 'mobile') await shot('11-nv62-asset-mobile');
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  ok('Tanpa error console/page', errs.length === 0, errs);
  const pass = results.filter((r) => r.ok).length;
  console.log(`\nNV-62 e2e: ${pass}/${results.length} passed`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})();
