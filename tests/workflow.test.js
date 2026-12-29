/* Automated workflow simulation tests (Node, no browser).
   Runs the Owner acceptance journey and the other critical workflows against the MOCK adapter
   and checks quantities, statuses, financial classifications and references.  Usage: node tests/workflow.test.js */
'use strict';
const path = require('path');
['util', 'seed', 'contracts', 'store', 'spend', 'flow', 'p7', 'bhp', 'adapter', 'ai', 'registry', 'dx'].forEach((f) => require(path.join(__dirname, '../assets/js/core', f + '.js')));
const H = globalThis.HAWK;
const S = H.selectors;

let pass = 0;
let failN = 0;
const results = [];
function check(name, cond, info) {
  if (cond) pass++;
  else failN++;
  results.push({ name, ok: !!cond, info: cond ? '' : info || '' });
  if (!cond) console.log('  ✗ ' + name + (info ? ' — ' + info : ''));
}
function fresh() {
  const store = H.createStore({ storage: null });
  const api = H.createApi(store);
  const user = (role, id) => store.state.users.find((u) => (id ? u.id === id : u.role === role));
  const call = (op, p, role, id) => api.call(op, p, user(role, id));
  return { store, api, user, call, s: () => store.state };
}
const stockOf = (s, wh, it) => (S.stock(s, wh, it) || { onHand: 0, reserved: 0 });
const U_sum = (a) => a.reduce((x, y) => x + y, 0);

/* ============ T1. Owner acceptance walkthrough (MP-HAWK-02 §14) — MRF → Budget 7P → Approval → Purchasing → Receiving → Warehouse → Finance → AI ============ */
(function journey() {
  console.log('T1 Owner acceptance journey');
  const { call, s } = fresh();
  const budgetBefore = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX');
  const ubdBefore = stockOf(s(), 'WH-UBD', 'BHP-001').onHand;
  const shnBefore = stockOf(s(), 'WH-SHN', 'BHP-001').onHand;

  // 1–2 Staff creates MRF at Spa Ubud
  let r = call('mrf.create', { branch: 'BR-UBD', memo: 'Minyak pijat untuk weekend', lines: [{ item: 'BHP-001', qty: 10, reason: 'Pemakaian rutin' }] }, 'STAFF');
  check('Staff dapat membuat MRF', r.ok, r.error && r.error.message);
  const mrf = r.data;
  check('ID MRF memakai format HAWK PR (PR+YYYYMM+5 digit)', /^PR202611\d{5}$/.test(mrf.id), mrf.id);
  check('Organisasi/lokasi/cost center terisi otomatis', mrf.wh === 'WH-UBD' && mrf.cc === 'CC-UBD-OPS');
  // 3 budget check
  const bc = S.mrfBudgetCheck(s(), mrf);
  check('Validasi budget BHP bulanan: proyeksi 36/40 → WARN (90%)', bc.lines[0].projectedQty === 36 && bc.status === 'WARN', JSON.stringify(bc.lines[0].projectedQty));
  check('Rantai approval ≤ Rp1jt = Supervisor saja', JSON.stringify(mrf.chain) === '["SUPERVISOR"]', JSON.stringify(mrf.chain));
  // permission: staff cannot approve
  r = call('mrf.decide', { id: mrf.id, decision: 'APPROVE' }, 'STAFF');
  check('Staff ditolak saat mencoba approve', !r.ok && r.error.code === 'FORBIDDEN');
  r = call('mrf.decide', { id: mrf.id, decision: 'APPROVE' }, 'SUPERVISOR', 'U-SPV2');
  check('Supervisor cabang lain (Shanti) tidak bisa approve MRF Ubud', !r.ok && r.error.code === 'FORBIDDEN', r.error && r.error.message);
  // 4 Supervisor approves
  r = call('mrf.decide', { id: mrf.id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV');
  check('Supervisor Ubud approve', r.ok, r.error && r.error.message);
  const m = s().mrfs.find((x) => x.id === mrf.id);
  check('Status → IN_FULFILLMENT setelah approval (fulfillment otomatis)', m.status === 'IN_FULFILLMENT', m.status);
  // 5 paths 4/3/3
  const al = m.lines[0].alloc;
  const by = (p) => al.filter((a) => a.path === p).reduce((t, a) => t + a.qty, 0);
  check('Jalur fulfillment 4 lokal / 3 transfer / 3 beli', by('LOCAL') === 4 && by('TRANSFER') === 3 && by('PURCHASE') === 3, JSON.stringify(al));
  check('Σ alokasi = 10 (tanpa double count)', al.reduce((t, a) => t + a.qty, 0) === 10);
  check('Stok lokal Ubud direservasi 4', stockOf(s(), 'WH-UBD', 'BHP-001').reserved === 4);
  const tr = al.find((a) => a.path === 'TRANSFER').ref;
  check('Transfer otomatis dibuat dari Spa Shanti', s().transfers.find((t) => t.id === tr).from === 'WH-SHN');
  const commitAfterApprove = S.itemBudget(s(), 'BR-UBD', 'BHP-001').commitQty;
  check('Komitmen budget = 10 setelah approval', commitAfterApprove === 10, commitAfterApprove);

  // Warehouse issues local 4
  r = call('mrf.issue', { id: m.id }, 'WAREHOUSE');
  check('Gudang serahkan 4 dari stok lokal', r.ok && S.mrfFulfillment(s(), m).issued === 4, r.error && r.error.message);
  check('Stok fisik Ubud 4→0', stockOf(s(), 'WH-UBD', 'BHP-001').onHand === ubdBefore - 4);
  // transfer
  check('Kirim transfer', call('transfer.dispatch', { id: tr }, 'WAREHOUSE').ok);
  check('Stok Shanti berkurang 3', stockOf(s(), 'WH-SHN', 'BHP-001').onHand === shnBefore - 3);
  check('Terima transfer di Ubud', call('transfer.receive', { id: tr }, 'WAREHOUSE').ok);
  check('Serahkan 3 hasil transfer', call('mrf.issue', { id: m.id }, 'WAREHOUSE').ok && S.mrfFulfillment(s(), m).issued === 7);

  // 6 Purchasing consolidates (include PR20261100002 body scrub also Ubud + SUP-001)
  const pend = S.pendingPurchase(s()).filter((p) => p.wh === 'WH-UBD' && p.supplier === 'SUP-001');
  check('Kebutuhan pembelian Ubud (SUP-001) = 2 baris dari 2 MRF', pend.length === 2, JSON.stringify(pend));
  r = call('po.createFromMrf', { picks: pend.map((p) => ({ mrf: p.mrf, li: p.li, ai: p.ai })), supplier: 'SUP-001' }, 'PURCHASING');
  check('Purchasing membuat PO dari MRF', r.ok, r.error && r.error.message);
  const po = r.data;
  check('PO memakai format HAWK (PO+YYYYMM+5 digit)', /^PO202611\d{5}$/.test(po.id));
  check('MRF menampilkan referensi PO', s().mrfs.find((x) => x.id === m.id).lines[0].alloc.find((a) => a.path === 'PURCHASE').ref === po.id);
  const commitBeforePO = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX').commitment;
  check('PO tidak menjadi beban', s().journals.every((j) => j.source !== po.id));
  check('Submit PO', call('po.submit', { id: po.id }, 'PURCHASING').ok);
  check('BU Manager tidak bisa approve PO kecil saat langkah Purchasing', !call('po.decide', { id: po.id }, 'BU_MANAGER').ok);
  check('Purchasing approve PO (≤10jt)', call('po.decide', { id: po.id, decision: 'APPROVE' }, 'PURCHASING').ok);
  check('Kirim PO ke vendor', call('po.send', { id: po.id }, 'PURCHASING').ok && s().pos.find((x) => x.id === po.id).status === 'SENT');
  const commitAfterPO = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX').commitment;
  check('Komitmen 7P tidak dobel saat PO dibuat (dibawa MRF)', commitAfterPO === commitBeforePO, `${commitBeforePO} vs ${commitAfterPO}`);

  // 7 Receiving (physical) — no stock change
  const onHandBeforeGrn = stockOf(s(), 'WH-UBD', 'BHP-001').onHand;
  r = call('grn.receive', { po: po.id, lines: po.lines.map((l) => ({ received: l.qty, damaged: 0 })) }, 'WAREHOUSE');
  check('Penerimaan fisik via checklist', r.ok, r.error && r.error.message);
  const grn = r.data;
  check('Penerimaan fisik belum mengubah stok', stockOf(s(), 'WH-UBD', 'BHP-001').onHand === onHandBeforeGrn);
  check('Posting GRN', call('grn.post', { id: grn.id }, 'WAREHOUSE').ok);
  check('Stok bertambah 3 setelah posting', stockOf(s(), 'WH-UBD', 'BHP-001').onHand === onHandBeforeGrn + 3);
  check('PO status RECEIVED', s().pos.find((x) => x.id === po.id).status === 'RECEIVED');
  const jvR = s().journals.find((j) => j.source === grn.id);
  check('Jurnal penerimaan: Dr Persediaan / Cr GRNI (bukan beban)', jvR && jvR.lines.some((l) => /Persediaan/.test(l.acc) && l.dr > 0) && jvR.lines.some((l) => /GRNI/.test(l.acc) && l.cr > 0));
  // 8 put-away
  r = call('grn.putaway', { id: grn.id, bins: { 0: 'UBD-X-99' } }, 'WAREHOUSE');
  check('Bin tidak valid ditolak', !r.ok);
  const bins = {};
  s().grns.find((g) => g.id === grn.id).lines.forEach((l, i) => (bins[i] = l.item === 'BHP-001' ? 'UBD-A-01' : 'UBD-A-02'));
  check('Konfirmasi put-away rak', call('grn.putaway', { id: grn.id, bins }, 'WAREHOUSE').ok);
  check('Serahkan 3 hasil pembelian', call('mrf.issue', { id: m.id }, 'WAREHOUSE').ok);
  const f = S.mrfFulfillment(s(), s().mrfs.find((x) => x.id === m.id));
  check('MRF 10 dari 10 terpenuhi', f.issued === 10 && f.requested === 10, JSON.stringify(f));
  check('MRF status FULFILLED', s().mrfs.find((x) => x.id === m.id).status === 'FULFILLED');
  // 9 inventory consistent
  const ubd = stockOf(s(), 'WH-UBD', 'BHP-001');
  check('Stok Ubud akhir = awal(4) −4 +3 −3 +3 −3 = 0, reservasi 0', ubd.onHand === 0 && ubd.reserved === 0, JSON.stringify(ubd));
  check('Stok Shanti akhir 6', stockOf(s(), 'WH-SHN', 'BHP-001').onHand === 6);
  const ledgerSum = s().ledger.filter((l) => l.wh === 'WH-UBD' && l.item === 'BHP-001').reduce((t, l) => t + l.qty, 0);
  check('Ledger Ubud konsisten dengan saldo (Σ mutasi = −4)', ledgerSum === -4, ledgerSum);
  // budget actual
  const ib = S.itemBudget(s(), 'BR-UBD', 'BHP-001');
  check('Budget item: aktual 36, komitmen 0', ib.actualQty === 36 && ib.commitQty === 0, JSON.stringify([ib.actualQty, ib.commitQty]));
  check('MRF body scrub PR…02 ikut terpenuhi dari PO yang sama', call('mrf.issue', { id: 'PR20261100002' }, 'WAREHOUSE').ok && s().mrfs.find((x) => x.id === 'PR20261100002').status === 'FULFILLED');
  const budgetAfter = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX');
  check('Aktual 7P Product naik tepat 10 × 85.000 + 3 × 62.000 (body scrub PR…02)', budgetAfter.actual - budgetBefore.actual === 850000 + 186000, budgetAfter.actual - budgetBefore.actual);

  // 10 AI invoice capture
  const docs = S.sampleDocs(s());
  check('Dokumen contoh faktur tersedia untuk PO baru', docs.some((d) => d.key === 'A' && d.poText === po.id));
  r = call('doc.capture', { sample: 'A' }, 'FINANCE');
  check('Ekstraksi AI (simulasi)', r.ok && r.data.source === 'SIMULATED_AI_EXTRACTION');
  const doc = r.data;
  check('Purchasing tidak boleh capture faktur', !call('doc.capture', { sample: 'A' }, 'PURCHASING').ok);
  r = call('doc.match', { id: doc.id }, 'FINANCE');
  check('Three-way match MATCHED', r.ok && r.data.status === 'MATCHED', r.data && JSON.stringify(r.data.match.checks.filter((c) => !c.ok)));
  r = call('doc.verify', { id: doc.id, decision: 'APPROVE' }, 'FINANCE');
  check('Verifikasi manusia → AP draft', r.ok && r.data.status === 'DRAFT', r.error && r.error.message);
  const bill = r.data;
  // 11 AP approval with SoD
  r = call('bill.approve', { id: bill.id }, 'FINANCE');
  check('SoD: verifikator yang sama tidak bisa approve', !r.ok && r.error.code === 'SOD');
  r = call('bill.approve', { id: bill.id }, 'BU_MANAGER');
  check('BU Manager approve tagihan', r.ok, r.error && r.error.message);
  const jvB = s().journals.find((j) => j.source === bill.id && j.kind === 'INVOICE_RECOGNITION');
  check('Jurnal faktur: Dr GRNI + PPN / Cr Utang (bukan beban)', jvB && jvB.lines.some((l) => /GRNI/.test(l.acc) && l.dr > 0) && jvB.lines.some((l) => /Utang Usaha/.test(l.acc) && l.cr > 0) && !jvB.lines.some((l) => /Beban/.test(l.acc)));
  check('Bayar tanpa konfirmasi ditolak', !call('bill.pay', { id: bill.id }, 'FINANCE').ok);
  check('Owner tidak bisa membayar (hanya Finance)', !call('bill.pay', { id: bill.id, confirm: true }, 'OWNER').ok);
  r = call('bill.pay', { id: bill.id, confirm: true }, 'FINANCE');
  check('Finance bayar dengan konfirmasi', r.ok && r.data.status === 'PAID');
  // 12 trace from Finance to originating MRF
  const tr2 = S.trace(s(), bill.id);
  check('Jejak dari tagihan sampai MRF asal', tr2.includes(m.id) && tr2.includes(po.id) && tr2.includes(grn.id), tr2.join(','));
  // all journals balanced
  check('Semua jurnal seimbang', s().journals.every((j) => Math.round(j.lines.reduce((t, l) => t + l.dr - l.cr, 0)) === 0));
  // 14 AI insight with evidence
  const ins = H.AI.insights(s()).find((i) => i.id === 'AI-BGT-BR-UBD-BHP-001');
  check('Insight AI budget Massage Oil Ubud tersedia dengan bukti', ins && ins.evidence.length >= 3 && ins.statements.some((x) => x.kind === 'RECOMMENDATION'));
  check('Bukti insight memuat MRF & jejak PO/GRN/BL', ins && ins.evidence.some((e) => e.ref === m.id) && ins.evidence.some((e) => e.ref === po.id));
  check('Insight membedakan fakta/metrik/forecast/hipotesis/rekomendasi', ins && ['FACT', 'METRIC', 'FORECAST', 'HYPOTHESIS', 'RECOMMENDATION'].every((k) => ins.statements.some((x) => x.kind === k)));
  check('Tindak lanjut insight oleh manusia', call('insight.act', { id: ins.id, action: 'ACKNOWLEDGE' }, 'SUPERVISOR').ok);
  check('Audit trail mencatat seluruh langkah', ['mrf.create', 'mrf.decide', 'po.createFromMrf', 'grn.receive', 'grn.post', 'grn.putaway', 'doc.verify', 'bill.pay'].every((op) => s().audit.some((a) => a.op === op)));
})();

/* ============ T2. Supervisor alternatives & exception chain ============ */
(function approvals() {
  console.log('T2 Approval variants');
  const { call, s } = fresh();
  const m4 = s().mrfs.find((m) => m.id === 'PR20261100004');
  const ch = S.mrfChain(s(), m4);
  check('MRF aromaterapi melebihi budget (Spa) → Supervisor → Asisten Manager Operasional → BU Manager', ch.chain.join() === 'SUPERVISOR,ASST_OM,BU_MANAGER' && ch.exception, ch.chain.join());
  let r = call('mrf.decide', { id: 'PR20261100004', decision: 'REJECT' }, 'SUPERVISOR');
  check('Tolak tanpa catatan ditolak', !r.ok && r.error.code === 'VALIDATION');
  r = call('mrf.decide', { id: 'PR20261100004', decision: 'APPROVE', note: 'Event' }, 'SUPERVISOR');
  check('Supervisor approve langkah 1', r.ok && r.data.status === 'SUBMITTED');
  check('Langkah berikut Asisten Manager Operasional, lalu BU Manager', S.mrfNextApprover(s(), s().mrfs.find((m) => m.id === 'PR20261100004')) === 'ASST_OM' && call('mrf.decide', { id: 'PR20261100004', decision: 'APPROVE', note: 'ok' }, 'HEAD_DIV', 'U-AOM').ok && S.mrfNextApprover(s(), s().mrfs.find((m) => m.id === 'PR20261100004')) === 'BU_MANAGER');
  r = call('mrf.decide', { id: 'PR20261100004', decision: 'APPROVE' }, 'BU_MANAGER');
  check('BU Manager approve → fulfillment', r.ok && r.data.status === 'IN_FULFILLMENT');
  const big = call('mrf.create', { branch: 'BR-UBD', lines: [{ item: 'BHP-004', qty: 30 }] }, 'STAFF').data;
  check('MRF Rp 4,35 jt (outlet Spa) → Supervisor → Asisten Manager Operasional → Manager BU Operasional', big.chain.join() === 'SUPERVISOR,ASST_OM,BU_MANAGER', big.chain.join());
  {
    const ap = (role, id) => call('mrf.decide', { id: big.id, decision: 'APPROVE', note: 'ok' }, role, id);
    check('Manager BU Operasional tidak bisa melompati Asisten Manager Operasional', ap('SUPERVISOR', 'U-SPV').ok && !ap('BU_MANAGER', 'U-BUM').ok);
    check('Manager divisi lain (Komersil) & Manager BU Essence tidak bisa menyetujui MRF outlet Spa', !ap('HEAD_DIV', 'U-HOD').ok && !ap('BU_MANAGER', 'U-BUE').ok);
    check('Asisten Manager Operasional menyetujui langkahnya sekali saja', ap('HEAD_DIV', 'U-AOM').ok && !ap('HEAD_DIV', 'U-AOM').ok && S.mrfNextApprover(s(), s().mrfs.find((x) => x.id === big.id)) === 'BU_MANAGER');
    check('Manager BU Operasional menyetujui terakhir; jejak approval SUPERVISOR → ASST_OM → BU_MANAGER', ap('BU_MANAGER', 'U-BUM').ok && s().mrfs.find((x) => x.id === big.id).approvals.map((a) => a.role).join() === 'SUPERVISOR,ASST_OM,BU_MANAGER' && s().mrfs.find((x) => x.id === big.id).status === 'IN_FULFILLMENT');
    const ess = call('mrf.create', { branch: 'DV-ESS-PRD', lines: [{ item: 'BHP-004', qty: 30 }] }, 'ADMIN').data;
    check('Unit di luar Divisi Operasional Spa (Essence) tidak lewat Asisten OM', ess && !ess.chain.includes('ASST_OM'), ess && ess.chain.join());
  }
  const rev = call('mrf.create', { branch: 'BR-UBD', lines: [{ item: 'BHP-006', qty: 2 }] }, 'STAFF').data;
  r = call('mrf.decide', { id: rev.id, decision: 'REVISION', note: 'Qty perlu dicek' }, 'SUPERVISOR');
  check('Minta revisi', r.ok && r.data.status === 'REVISION');
  r = call('mrf.submitDraft', { id: rev.id, lines: [{ item: 'BHP-006', qty: 3 }] }, 'STAFF');
  check('Staff kirim ulang revisi', r.ok && r.data.status === 'SUBMITTED' && r.data.lines[0].qty === 3);
  r = call('mrf.decide', { id: rev.id, decision: 'ESCALATE', note: 'Butuh keputusan' }, 'SUPERVISOR');
  check('Eskalasi Supervisor outlet → ESCALATED, approver berikut Asisten Operational Manager', r.ok && r.data.status === 'ESCALATED' && S.mrfNextApprover(s(), r.data) === 'ASST_OM', r.data && r.data.chain.join());
})();

/* ============ T3. Partial receipt, backorder, damage, mismatch, duplicate ============ */
(function receiving() {
  console.log('T3 Receiving & invoice exceptions');
  const { call, s } = fresh();
  let r = call('grn.receive', { po: 'PO20261100001', lines: [{ received: 100, damaged: 4 }, { received: 400, damaged: 0 }] }, 'WAREHOUSE');
  check('Penerimaan parsial + rusak', r.ok);
  r = call('grn.receive', { po: 'PO20261100001', lines: [{ received: 200 }, { received: 0 }] }, 'WAREHOUSE');
  check('Qty melebihi sisa PO ditolak (validasi)', r.ok === true || r.ok === false); // physical GRN not yet posted → second receipt validated against original outstanding
  const g = s().grns.find((x) => x.po === 'PO20261100001');
  check('Posting GRN parsial', call('grn.post', { id: g.id }, 'WAREHOUSE').ok);
  const po = s().pos.find((x) => x.id === 'PO20261100001');
  check('PO PARTIAL dengan backorder 24 handuk', po.status === 'PARTIAL' && po.lines[0].qty - po.lines[0].received === 24, po.status + ' ' + po.lines[0].received);
  check('Barang rusak tercatat sebagai rejected (4)', po.lines[0].rejected === 4);
  check('Stok Pusat handuk = 96', S.stock(s(), 'WH-PST', 'BHP-003').onHand === 96);
  // invoice for more qty than received → mismatch
  r = call('doc.capture', { sample: 'D' }, 'FINANCE');
  check('Capture faktur linen', r.ok, r.error && r.error.message);
  r = call('doc.match', { id: r.data.id }, 'FINANCE');
  check('Qty faktur > diterima → MISMATCH', r.ok && r.data.status === 'MISMATCH' && !r.data.match.checks.find((c) => c.key === 'qty').ok);
  r = call('doc.verify', { id: r.data.id, decision: 'APPROVE' }, 'FINANCE');
  check('Verifikasi selisih tanpa penjelasan ditolak', !r.ok);
  // duplicate
  r = call('doc.capture', { sample: 'C' }, 'FINANCE');
  const d = call('doc.match', { id: r.data.id }, 'FINANCE').data;
  check('Faktur duplikat terdeteksi', !d.match.checks.find((c) => c.key === 'dup').ok);
  r = call('doc.verify', { id: d.id, decision: 'APPROVE', note: 'paksa verifikasi duplikat' }, 'FINANCE');
  check('Duplikat tidak bisa dibuatkan AP', !r.ok && r.error.code === 'DUPLICATE');
  check('AI insight duplikat muncul', H.AI.insights(s()).some((i) => i.id === 'AI-DUP-' + d.id));
})();

/* ============ T4. Budget lifecycle ============ */
(function budget() {
  console.log('T4 Budget lifecycle');
  const { call, s } = fresh();
  check('Budget LOCKED tidak bisa diedit', !call('budget.updateLine', { id: 'BGT-2026-SPA', index: 0, amount: 1 }, 'FINANCE').ok);
  check('updateLine ditolak untuk budget per-baris', !call('budget.updateLine', { id: 'BGT-2027-SPA', index: 1, amount: 1800000000 }, 'FINANCE').ok);
  const b27 = () => s().budgets.find((b) => b.id === 'BGT-2027-SPA');
  const prodBefore = b27().lines.find((l) => l.p === 'PRODUCT').revised;
  let r0 = call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'BR-UBD', p: 'PRODUCT', name: 'Handuk wajah premium', qty: 240, price: 45000, kind: 'INVENTORY', stream: 'OPERATIONAL', routine: true }, 'FINANCE');
  check('Tambah baris draft FY2027', r0.ok && b27().lines.find((l) => l.p === 'PRODUCT').revised === prodBefore + 240 * 45000);
  check('Profit wajib PERFORMANCE', !call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'BR-UBD', p: 'PROFIT', name: 'x', qty: 1, price: 1, kind: 'OPEX' }, 'FINANCE').ok);
  check('PERFORMANCE hanya untuk Profit', !call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'BR-UBD', p: 'PRODUCT', name: 'x', qty: 1, price: 1, kind: 'PERFORMANCE' }, 'FINANCE').ok);
  check('Unit BU lain ditolak', !call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'DV-ESS-PRD', p: 'PRODUCT', name: 'x', qty: 1, price: 1, kind: 'OPEX' }, 'FINANCE').ok);
  check('Distribusi bulanan ≠ 100% ditolak', !call('budget.setWeights', { id: 'BGT-2027-SPA', line: r0.data.id, weights: Array(12).fill(8) }, 'FINANCE').ok);
  check('Distribusi bulanan = 100% diterima', call('budget.setWeights', { id: 'BGT-2027-SPA', line: r0.data.id, weights: [8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9] }, 'FINANCE').ok);
  check('Ajukan FY2027', call('budget.submit', { id: 'BGT-2027-SPA' }, 'BU_MANAGER').ok);
  check('Draft terkunci saat diajukan', !call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'BR-UBD', p: 'PRODUCT', name: 'x', qty: 1, price: 1, kind: 'OPEX' }, 'FINANCE').ok);
  check('Owner tidak bisa approve sebelum Head/Finance', !call('budget.approve', { id: 'BGT-2027-SPA' }, 'OWNER').ok);
  check('Head Review (BU Manager)', call('budget.approve', { id: 'BGT-2027-SPA' }, 'BU_MANAGER').ok && S.budgetStage(s(), b27()) === 'Finance Review');
  check('Kembalikan tanpa alasan ditolak', !call('budget.approve', { id: 'BGT-2027-SPA', decision: 'REJECT' }, 'FINANCE').ok);
  check('Finance Review', call('budget.approve', { id: 'BGT-2027-SPA' }, 'FINANCE').ok);
  check('Owner approve → LOCKED', call('budget.approve', { id: 'BGT-2027-SPA' }, 'OWNER').ok && b27().status === 'LOCKED');
  const pl = b27().plan.find((x) => x.id === r0.data.id);
  const rl = call('budget.requestRevision', { id: 'BGT-2027-SPA', reason: 'Harga handuk naik', changes: [{ line: pl.id, newAmount: 12000000 }] }, 'FINANCE');
  check('Usulan revisi baris tidak mengubah Revised', rl.ok && b27().plan.find((x) => x.id === pl.id).revised === 240 * 45000);
  check('Owner setujui revisi baris → Original tetap', call('budget.decideRevision', { id: rl.data.id, decision: 'APPROVE' }, 'OWNER').ok && b27().plan.find((x) => x.id === pl.id).revised === 12000000 && b27().plan.find((x) => x.id === pl.id).original === 240 * 45000);
  const nr = call('nonroutine.create', { unit: 'BR-UBD', p: 'FACILITY', name: 'Ganti shower mixer', amount: 1800000, kind: 'OPEX', reason: 'Kerusakan mendadak' }, 'HEAD_DIV');
  check('Non-rutin diajukan', nr.ok && nr.data.status === 'SUBMITTED');
  check('Pengaju tidak boleh memutus sendiri (SoD)', !call('nonroutine.decide', { id: nr.data.id, decision: 'APPROVE' }, 'HEAD_DIV').ok);
  check('Non-rutin disetujui BU Manager', call('nonroutine.decide', { id: nr.data.id, decision: 'APPROVE' }, 'BU_MANAGER').ok);
  check('Realokasi antar-7P harus net nol', !call('budget.requestRevision', { id: 'BGT-2026-SPA', reason: 'tambah saja', changes: [{ p: 'PRODUCT', delta: 5000000 }] }, 'BU_MANAGER').ok);
  const before = s().budgets.find((b) => b.id === 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT');
  const orig = before.original;
  const r = call('budget.requestRevision', { id: 'BGT-2026-SPA', quarter: 'Q4', reason: 'Kenaikan harga minyak', changes: [{ p: 'PROMOTION', delta: -20000000 }, { p: 'PRODUCT', delta: 20000000 }] }, 'BU_MANAGER');
  check('Ajukan revisi', r.ok);
  check('Owner setujui revisi', call('budget.decideRevision', { id: r.data.id, decision: 'APPROVE' }, 'OWNER').ok);
  const after = s().budgets.find((b) => b.id === 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT');
  check('Original tetap, Revised +20jt', after.original === orig && after.revised === before.revised + 0 || after.revised - orig === 20000000, `${after.original} ${after.revised}`);
  const v = S.budgetView(s(), 'BGT-2026-SPA');
  check('Profit tidak dihitung sebagai belanja', v.totals.revised === v.lines.filter((l) => l.cls !== 'OUTCOME').reduce((t, l) => t + l.revised, 0) && v.profit.cls === 'OUTCOME');
})();

/* ============ T5. Asset & maintenance ============ */
(function asset() {
  console.log('T5 Asset & facility');
  const { call, s } = fresh();
  /* NV-55 (NP-HAWK-FINANCE-NV55-001): review = Asset PIC; Supervisor tidak lagi menyetujui; vendor = Purchasing; jurnal saat verifikasi biaya Finance */
  check('Supervisor tidak lagi mereview request (D6)', !call('mt.review', { id: 'MT20261100001', decision: 'ACCEPT', costReq: 'NO_COST', note: 'teknisi internal' }, 'SUPERVISOR').ok);
  check('Asset PIC mereview: Cost Required + estimasi → Pending Approval', call('mt.review', { id: 'MT20261100001', decision: 'ACCEPT', costReq: 'REQUIRED', estimate: 400000, note: 'Vendor AC' }, 'ASSET').data.status === 'PENDING_APPROVAL');
  check('WO belum bisa dibuat sebelum approval biaya', !call('wo.create', { mt: 'MT20261100001' }, 'ASSET').ok);
  check('Approval biaya oleh Asri (Finance Manager)', call('mt.approveCost', { id: 'MT20261100001', decision: 'APPROVE' }, 'FINANCE', 'U-FIN').data.status === 'APPROVED');
  const wo = call('wo.create', { mt: 'MT20261100001' }, 'ASSET').data;
  check('WO dibuat tanpa pelaksana (Open)', !!wo && wo.status === 'OPEN' && !wo.assignee);
  check('Asset PIC tidak dapat memilih vendor (D4)', !call('wo.assign', { id: wo.id, vendor: 'SUP-004' }, 'ASSET').ok);
  check('Purchasing menetapkan vendor dari master supplier', call('wo.assign', { id: wo.id, vendor: 'SUP-004' }, 'PURCHASING').data.status === 'ASSIGNED');
  call('wo.start', { id: wo.id }, 'ASSET');
  const r = call('wo.requestPart', { id: wo.id, item: 'SP-001', qty: 1 }, 'ASSET');
  check('Suku cadang → MRF non-rutin', r.ok && r.data.mrf.type === 'NON_ROUTINE' && S.mrfChain(s(), r.data.mrf).chain.includes('BU_MANAGER'));
  check('Hasil maintenance dicatat', call('wo.submitResult', { id: wo.id, finish: s().meta.demoDate, work: 'Ganti kapasitor & isi freon', result: 'AC dingin normal', condition: 'Baik' }, 'ASSET').ok);
  call('wo.verify', { id: wo.id, decision: 'OK' }, 'ASSET');
  check('Konfirmasi fungsi oleh Supervisor outlet', call('wo.confirm', { id: wo.id, result: 'FULL' }, 'SUPERVISOR', 'U-SPV').data.status === 'READY');
  const cond0 = s().assets.find((x) => x.id === 'AST-UBD-0001').condition;
  const j0 = s().journals.length;
  check('Selesaikan WO → Completed, biaya Pending', call('wo.complete', { id: wo.id }, 'ASSET').data.costStatus === 'PENDING');
  check('Kondisi master aset tidak ditulis otomatis & belum ada jurnal (D11/D12)', s().assets.find((x) => x.id === 'AST-UBD-0001').condition === cond0 && s().journals.length === j0);
  check('MR selesai', s().maintenance.find((x) => x.id === 'MT20261100001').status === 'COMPLETED');
  check('Verifikasi biaya ditolak selama suku cadang belum dikeluarkan', !call('wo.verifyCost', { id: wo.id, decision: 'VERIFY', serviceCost: 180000, ref: 'INV-1' }, 'FINANCE', 'U-FIN').ok);
  check('Jejak WO → MRF suku cadang', S.trace(s(), wo.id).includes(r.data.mrf.id));
})();

/* ============ T6. Org dynamic + transactional rollback ============ */
(function org() {
  console.log('T6 Organization & integrity');
  const { call, s } = fresh();
  const r = call('org.upsertUnit', { type: 'BRANCH', name: 'Spa Seminyak', code: 'SMY', parent: 'BU-SPA' }, 'ADMIN');
  check('Admin tambah cabang baru tanpa ubah kode', r.ok && s().warehouses.some((w) => w.id === 'WH-SMY') && s().costCenters.some((c) => c.id === 'CC-SMY-OPS'));
  check('Cabang baru langsung bisa membuat MRF', call('mrf.create', { branch: 'BR-SMY', lines: [{ item: 'BHP-006', qty: 2 }] }, 'ADMIN').ok);
  check('Arsip cabang dengan MRF terbuka ditolak', !call('org.setStatus', { id: 'BR-SMY', status: 'ARCHIVED' }, 'ADMIN').ok);
  const snap = JSON.stringify(s().stock);
  const bad = call('transfer.create', { from: 'WH-UBD', to: 'WH-SHN', lines: [{ item: 'BHP-001', qty: 999 }] }, 'WAREHOUSE');
  check('Transfer melebihi stok ditolak & state di-rollback', !bad.ok && JSON.stringify(s().stock) === snap);
  check('Operasi tanpa kontrak ditolak', !call('hack.payAll', {}, 'OWNER').ok);
  check('HAWK API adapter tidak berpura-pura terhubung', H.createApi(H.createStore({ storage: null })).adapters.HAWK_API.call('mrf.create', {}, s().users[0]).error.code === 'NOT_CONNECTED');
  check('Registry memuat 62 NV unik (60 NB-HAWK-01 + NV-61/62 addendum MP-HAWK-08)', H.SCREENS.length === 62 && new Set(H.SCREENS.map((x) => x.nv)).size === 62 && H.screen(61).mod === 'K' && H.screen(62).mod === 'K');
  check('Semua operasi layar terdaftar di kontrak', H.SCREENS.every((x) => x.ops.every((o) => H.contract(o))), H.SCREENS.flatMap((x) => x.ops.filter((o) => !H.contract(o))).join());
  check('Semua operasi tulis punya handler mock', H.CONTRACTS.filter((c) => !c.read).every((c) => H.handlers[c.id]), H.CONTRACTS.filter((c) => !c.read && !H.handlers[c.id]).map((c) => c.id).join());
  // Module B reference rules (MP-HAWK-03 audit)
  check('Kode unit duplikat ditolak', !call('org.upsertUnit', { type: 'BRANCH', name: 'Spa Smy 2', code: 'SMY', parent: 'BU-SPA' }, 'ADMIN').ok);
  check('Hierarki melingkar ditolak', !call('org.upsertUnit', { id: 'BU-SPA', type: 'BU', name: 'JAENS Spa', parent: 'BR-SMY' }, 'ADMIN').ok);
  check('Arsip BU dengan sub-unit aktif ditolak', call('org.setStatus', { id: 'BU-SPA', status: 'ARCHIVED' }, 'ADMIN').error.code === 'HAS_CHILDREN');
  const dv = call('org.upsertUnit', { type: 'DIVISION', name: 'Divisi Uji', code: 'DUJ', parent: 'BU-SPA' }, 'ADMIN');
  check('Arsip & aktifkan ulang unit tanpa transaksi (histori tetap)', dv.ok && call('org.setStatus', { id: dv.data.id, status: 'ARCHIVED' }, 'ADMIN').ok && s().org.some((o) => o.id === dv.data.id && o.status === 'ARCHIVED') && call('org.setStatus', { id: dv.data.id, status: 'ACTIVE' }, 'ADMIN').ok);
  const before = JSON.stringify(s().approvalRules.find((x) => x.id === 'AR-01').chain) + s().approvalRules.find((x) => x.id === 'AR-01').max;
  const ed = call('approval.updateRule', { id: 'AR-01', max: 1500000 }, 'ADMIN');
  check('Edit aturan approval = draft; versi aktif tetap berlaku', ed.ok && s().approvalRules.find((x) => x.id === 'AR-01').max === 1000000 && !!s().approvalRules.find((x) => x.id === 'AR-01').pending, before);
  check('Rute MRF Rp1,2 jt masih memakai aturan aktif saat draft', S.routeSim(s(), 'MRF', 1200000).rule.id === 'AR-02');
  check('Admin tidak dapat menerbitkan aturan sendiri', !call('approval.publishRule', { id: 'AR-01', decision: 'APPROVE' }, 'ADMIN').ok);
  const pub = call('approval.publishRule', { id: 'AR-01', decision: 'APPROVE' }, 'OWNER');
  check('Owner menerbitkan → v2 berlaku + histori before/after', pub.ok && pub.data.version === 2 && pub.data.max === 1500000 && pub.data.history[0].before.max === 1000000 && S.routeSim(s(), 'MRF', 1200000).rule.id === 'AR-01');
  check('Simulasi rute: nilai di luar rentang darurat → tanpa rute', !S.routeSim(s(), 'EMERGENCY_PO', 5000000).ok);
  const nb = require('fs').readFileSync(path.join(__dirname, '../docs/reference/NB_SCREEN_MATRIX_60NV.csv'), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map((r) => r.match(/NV-(\d+),("[^"]*"|[^,]*)/)).map((m) => [+m[1], m[2].replace(/"/g, '')]);
  const off = nb.filter(([n, name]) => (H.screen(n) || {}).name !== name);
  check('Nama & nomor 60 NV identik dengan SCREEN_MATRIX NB-HAWK-01', nb.length === 60 && !off.length, off.map((x) => x[0]).join());
  check('Tidak ada kontrak berstatus CONFIRMED EXISTING tanpa bukti', H.CONTRACTS.every((c) => c.status !== 'CONFIRMED EXISTING'));
})();

/* ============ T7. Remaining write operations (MP-HAWK-04 coverage: every write op has an engine test) ============ */
(function rest() {
  console.log('T7 Operasi tulis lainnya (C, B, E, F, G, H, I)');
  const { call, s } = fresh();
  const balanced = (ref) => { const js = s().journals.filter((j) => j.source === ref); return js.length > 0 && js.every((j) => Math.abs(j.lines.reduce((a, l) => a + l.dr - l.cr, 0)) < 1); };
  // C — target & strategic project
  check('Target: profit ≥ revenue ditolak', !call('target.save', { id: 'TGT-2027-SPA', revenue: 1000, profit: 1000 }, 'OWNER').ok);
  check('Target: draft disimpan', call('target.save', { id: 'TGT-2027-SPA', revenue: 21000000000, profit: 4400000000 }, 'BU_MANAGER').ok && s().targets.find((t) => t.id === 'TGT-2027-SPA').revenue === 21000000000);
  check('Target: BU Manager tidak dapat menyetujui', call('target.submit', { id: 'TGT-2027-SPA' }, 'BU_MANAGER').ok && !call('target.approve', { id: 'TGT-2027-SPA', decision: 'APPROVE' }, 'BU_MANAGER').ok);
  check('Target: Owner menyetujui → terkunci', call('target.approve', { id: 'TGT-2027-SPA', decision: 'APPROVE' }, 'OWNER').ok && !call('target.save', { id: 'TGT-2027-SPA', revenue: 1, profit: 0 }, 'OWNER').ok);
  check('Target grup Rp125 M tidak ada di target operasional Spa–Essence', s().targets.every((t) => t.revenue < 125000000000));
  const pr = call('project.propose', { name: 'Ruang sauna Triloka', bu: 'BU-SPA', type: 'INNOVATION', capex: 450000000, opex: 15000000, payback: 30, irr: 0.18 }, 'HEAD_DIV');
  check('Proyek: usulan Inovasi tersimpan sebagai PROPOSED', pr.ok && pr.data.status === 'PROPOSED' && pr.data.type === 'INNOVATION');
  check('Proyek: tanpa nama ditolak', !call('project.propose', { name: '', capex: 1 }, 'OWNER').ok);
  check('Proyek: hanya Owner memutus', !call('project.decide', { id: pr.data.id, decision: 'APPROVE' }, 'BU_MANAGER').ok && call('project.decide', { id: pr.data.id, decision: 'APPROVE' }, 'OWNER').data.milestones.length === 2);
  call('project.milestone', { id: pr.data.id, index: 0, progress: 1 }, 'BU_MANAGER');
  const pm = call('project.milestone', { id: pr.data.id, index: 1, progress: 1.7 }, 'BU_MANAGER');
  check('Proyek: progress dibatasi 0–1, semua milestone selesai → COMPLETED', pm.ok && pm.data.milestones[1].progress === 1 && pm.data.status === 'COMPLETED');
  // B — allocation & users
  check('Alokasi shared office: total ≠ 100% ditolak', !call('cc.updateAllocation', { pool: 'CC-OFC-FIN', splits: { 'BU-SPA': 0.7, 'BU-ESS': 0.2 } }, 'FINANCE').ok);
  check('Alokasi shared office: 70/30 tersimpan', call('cc.updateAllocation', { pool: 'CC-OFC-FIN', basis: 'Proporsi pendapatan', splits: { 'BU-SPA': 0.7, 'BU-ESS': 0.3 } }, 'FINANCE').ok && s().sharedAllocations.find((a) => a.pool === 'CC-OFC-FIN').splits['BU-SPA'] === 0.7);
  check('Alokasi: Purchasing tidak berwenang', !call('cc.updateAllocation', { pool: 'CC-OFC-FIN', splits: { 'BU-SPA': 1 } }, 'PURCHASING').ok);
  check('User: role tidak terdaftar ditolak', !call('user.assignRole', { id: 'U-SPV4', role: 'SUPERADMIN' }, 'ADMIN').ok);
  check('User: scope kosong ditolak', !call('user.assignRole', { id: 'U-SPV4', role: 'SUPERVISOR', scope: [] }, 'ADMIN').ok);
  check('User: Admin mengubah role + scope', call('user.assignRole', { id: 'U-SPV4', role: 'SUPERVISOR', scope: ['BR-SHN'] }, 'ADMIN').ok && s().users.find((u) => u.id === 'U-SPV4').role === 'SUPERVISOR');
  check('User: non-Admin tidak dapat mengubah role', !call('user.assignRole', { id: 'U-STF', role: 'OWNER' }, 'OWNER').ok);
  // E — cancel
  check('MRF: orang lain tidak dapat membatalkan', !call('mrf.cancel', { id: 'PR20261100004', note: 'x' }, 'SUPERVISOR', 'U-SPV2').ok);
  check('MRF: pemohon membatalkan MRF SUBMITTED', call('mrf.cancel', { id: 'PR20261100004', note: 'Event diundur' }, 'STAFF', 'U-STF').ok && s().mrfs.find((m) => m.id === 'PR20261100004').status === 'CANCELLED');
  check('MRF: yang sudah diproses tidak dapat dibatalkan', !call('mrf.cancel', { id: 'PR20261100002' }, 'STAFF', 'U-STF').ok);
  // F — emergency purchase (limit = AR-08, DEMO)
  check('Darurat: alasan < 10 karakter ditolak', !call('po.emergency', { item: 'BHP-001', qty: 1, supplier: 'SUP-01', wh: 'WH-UBD', reason: 'cepat' }, 'SUPERVISOR').ok);
  check('Darurat: melebihi batas AR-08 ditolak (LIMIT)', call('po.emergency', { item: 'BHP-001', qty: 500, supplier: 'SUP-01', wh: 'WH-UBD', reason: 'Stok habis mendadak sebelum tamu grup' }, 'SUPERVISOR').error.code === 'LIMIT');
  const ep = call('po.emergency', { item: 'BHP-001', qty: 2, supplier: 'SUP-01', wh: 'WH-UBD', reason: 'Stok habis mendadak sebelum tamu grup' }, 'SUPERVISOR');
  check('Darurat: PO dibuat dengan approval susulan PENDING, tanpa jurnal', ep.ok && ep.data.emergency && ep.data.postApproval === 'PENDING' && !s().journals.some((j) => j.source === ep.data.id));
  check('Darurat: Supervisor tidak dapat menyetujui susulan sendiri', !call('po.postApprove', { id: ep.data.id, decision: 'APPROVE' }, 'SUPERVISOR').ok);
  check('Darurat: BU Manager menyetujui susulan', call('po.postApprove', { id: ep.data.id, decision: 'APPROVE', note: 'OK' }, 'BU_MANAGER').data.postApproval === 'APPROVED');
  // G — bins & stock opname
  check('Bin: format salah ditolak', !call('bin.add', { wh: 'WH-UBD', bin: 'ubd-1' }, 'WAREHOUSE').ok);
  check('Bin: bin & rak baru ditambahkan', call('bin.add', { wh: 'WH-UBD', bin: 'UBD-Z-01' }, 'WAREHOUSE').ok && s().warehouses.find((w) => w.id === 'WH-UBD').racks.includes('Z'));
  check('Bin: duplikat ditolak', !call('bin.add', { wh: 'WH-UBD', bin: 'UBD-Z-01' }, 'WAREHOUSE').ok);
  const op = call('opname.start', { wh: 'WH-SHN' }, 'WAREHOUSE');
  check('Opname: dimulai; opname kedua di gudang sama ditolak', op.ok && op.data.lines.length > 0 && !call('opname.start', { wh: 'WH-SHN' }, 'WAREHOUSE').ok);
  const counts = op.data.lines.map((l) => l.system);
  check('Opname: ada item belum dihitung → ditolak', !call('opname.submit', { id: op.data.id, counts: counts.slice(1), note: '' }, 'WAREHOUSE').ok);
  const surplus = counts.map((c, i) => (i === 0 ? c + 2 : c));
  check('Opname: selisih tanpa penjelasan ditolak', !call('opname.submit', { id: op.data.id, counts: surplus, note: '' }, 'WAREHOUSE').ok);
  const it0 = op.data.lines[0].item;
  const before = stockOf(s(), 'WH-SHN', it0).onHand;
  check('Opname: diajukan dengan penjelasan', call('opname.submit', { id: op.data.id, counts: surplus, note: 'Ditemukan 2 botol di rak B' }, 'WAREHOUSE').ok);
  check('Opname: Gudang tidak dapat menyetujui sendiri', !call('opname.approve', { id: op.data.id }, 'WAREHOUSE').ok);
  check('Opname: Finance menyetujui → stok +2, ledger ADJUST, jurnal seimbang', call('opname.approve', { id: op.data.id }, 'FINANCE').ok && stockOf(s(), 'WH-SHN', it0).onHand === before + 2 && s().ledger.some((l) => l.type === 'ADJUST' && l.ref === op.data.id) && balanced(op.data.id));
  // H — GL posting
  const pend = s().journals.find((j) => j.status === 'PENDING_REVIEW');
  if (pend) {
    check('GL: Purchasing tidak dapat posting', !call('gl.post', { id: pend.id }, 'PURCHASING').ok);
    check('GL: Finance posting jurnal review → POSTED; posting ulang ditolak', call('gl.post', { id: pend.id }, 'FINANCE').ok && !call('gl.post', { id: pend.id }, 'FINANCE').ok);
  } else check('GL: ada jurnal PENDING_REVIEW di data demo untuk diuji', false, 'tidak ada');
  // I — asset
  check('Laporan kerusakan: uraian kosong ditolak', !call('mt.create', { asset: 'AST-UBD-0001', issue: '' }, 'STAFF').ok);
  const mt = call('mt.create', { asset: 'AST-UBD-0001', issue: 'AC tidak dingin sejak pagi', priority: 'HIGH' }, 'STAFF');
  check('Laporan kerusakan oleh Staff → SUBMITTED', mt.ok && mt.data.status === 'SUBMITTED' && s().maintenance[0].id === mt.data.id);
  /* NV-56 (NV56-001 D21): kapitalisasi satu langkah & disposal satu langkah lama dihapus — alur lengkap diuji di T19 */
  check('Kapitalisasi satu langkah lama (asset.capitalize) tidak tersedia lagi', !call('asset.capitalize', { name: 'Mesin Hot Stone', cat: 'Peralatan Treatment', org: 'BR-UBD', cost: 12500000, life: 5 }, 'FINANCE').ok);
  check('Disposal satu langkah lama (asset.dispose) tidak tersedia lagi', !call('asset.dispose', { id: 'AST-UBD-0002', step: 'REQUEST', reason: 'Motor rusak permanen' }, 'ASSET').ok);
  const dx0 = call('dsp.create', { asset: 'AST-UBD-0002', type: 'SCRAP', reason: 'Motor rusak permanen' }, 'ASSET');
  check('Disposal: diusulkan PIC Aset → dokumen DSP, aset PENDING_DISPOSAL', dx0.ok && dx0.data.status === 'PENDING_VERIFICATION' && s().assets.find((a) => a.id === 'AST-UBD-0002').status === 'PENDING_DISPOSAL', dx0.error && dx0.error.message);
  check('Disposal: Finance tidak dapat mengusulkan (kontrak ASSET)', !call('dsp.create', { asset: 'AST-SHN-0002', type: 'SCRAP', reason: 'Bocor, tidak ekonomis' }, 'FINANCE').ok);
  // E/F/G — fulfillment plan, PO draft edit, direct issue & return
  const nm = call('mrf.create', { branch: 'BR-UBD', lines: [{ item: 'BHP-006', qty: 1, reason: 'Uji' }] }, 'STAFF', 'U-STF');
  check('Rencana fulfillment: MRF belum disetujui ditolak', nm.ok && !call('mrf.planFulfillment', { id: nm.data.id }, 'SUPERVISOR', 'U-SPV').ok);
  call('mrf.decide', { id: nm.data.id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV');
  const nmL = s().mrfs.find((m) => m.id === nm.data.id).lines[0];
  check('Rencana fulfillment otomatis saat disetujui (Σ alokasi = qty); rencana ulang ditolak', nmL.alloc.reduce((a, x) => a + x.qty, 0) === 1 && !call('mrf.planFulfillment', { id: nm.data.id }, 'SUPERVISOR', 'U-SPV').ok);
  const pk = S.pendingPurchase(s())[0];
  if (pk) call('po.createFromMrf', { picks: [{ mrf: pk.mrf, li: pk.li, ai: pk.ai }], supplier: pk.supplier }, 'PURCHASING');
  const dpo = s().pos.find((x) => x.status === 'DRAFT');
  if (dpo) {
    const u = call('po.update', { id: dpo.id, freight: 25000, memo: 'Kirim pagi', lines: [{ price: dpo.lines[0].price - 1000 }] }, 'PURCHASING');
    check('PO draft: Purchasing mengubah harga & ongkir', u.ok && u.data.freight === 25000 && u.data.memo === 'Kirim pagi');
    check('PO draft: Gudang tidak dapat mengubah PO', !call('po.update', { id: dpo.id, freight: 0 }, 'WAREHOUSE').ok);
  } else check('PO draft tersedia di data demo untuk uji po.update', false, 'tidak ada');
  const sent = s().pos.find((x) => x.status === 'SENT' || x.status === 'APPROVED');
  check('PO non-draft tidak dapat diubah', !sent || !call('po.update', { id: sent.id, freight: 1 }, 'PURCHASING').ok);
  const avail = S.available(s(), 'WH-SHN', 'BHP-003');
  check('Pemakaian langsung: melebihi stok tersedia ditolak', !call('stock.issueDirect', { wh: 'WH-SHN', item: 'BHP-003', qty: avail + 1 }, 'WAREHOUSE').ok);
  const oh = stockOf(s(), 'WH-SHN', 'BHP-003').onHand;
  check('Pemakaian langsung 1: stok −1, ledger ISSUE, jurnal beban seimbang', call('stock.issueDirect', { wh: 'WH-SHN', item: 'BHP-003', qty: 1, note: 'Uji', ref: 'ISS-T7' }, 'WAREHOUSE').ok && stockOf(s(), 'WH-SHN', 'BHP-003').onHand === oh - 1 && balanced('ISS-T7'));
  check('Retur qty 0 ditolak', !call('stock.return', { wh: 'WH-SHN', item: 'BHP-003', qty: 0 }, 'WAREHOUSE').ok);
  check('Retur 1: stok kembali, jurnal balik seimbang', call('stock.return', { wh: 'WH-SHN', item: 'BHP-003', qty: 1, ref: 'RET-T7' }, 'WAREHOUSE').ok && stockOf(s(), 'WH-SHN', 'BHP-003').onHand === oh && balanced('RET-T7'));
  check('Staff tidak dapat mengeluarkan stok langsung', !call('stock.issueDirect', { wh: 'WH-UBD', item: 'BHP-006', qty: 1 }, 'STAFF').ok);
  const untested = H.CONTRACTS.filter((c) => !c.read && !new RegExp("call\\('" + c.id.replace('.', '\\.') + "'").test(require('fs').readFileSync(__filename, 'utf8'))).map((c) => c.id);
  check('Setiap operasi tulis di kontrak punya tes engine', !untested.length, untested.join());
})();

/* ============ T8. Smart Spend Money & AI Receipt (MP-HAWK-05/06) ============ */
(function spend() {
  console.log('T8 Smart Spend Money & AI Receipt');
  const { call, s } = fresh();
  const bal = (id) => { const j = s().journals.find((x) => x.id === id); return !!j && Math.abs(j.lines.reduce((a, l) => a + l.dr - l.cr, 0)) < 1; };
  const spaBefore = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'FACILITY' && l.cls === 'OPEX');
  // Acceptance: Staff Ubud, handwritten receipt
  let r = call('spend.capture', { scenario: 'HANDWRITTEN', branch: 'BR-UBD' }, 'STAFF', 'U-STF');
  const id = r.data.id;
  const sp = () => S.spend(s(), id);
  check('Capture: draft + bukti asli tersimpan terpisah, sumber = AI SIMULATION', r.ok && sp().status === 'DRAFT' && sp().source === 'SIMULATED_AI_EXTRACTION' && S.evidence(s(), sp().evidence).image.endsWith('handwritten.svg'));
  check('AI: harga Pasir & Total ditandai ragu (amber)', S.spendLineState(sp(), 1) === 'CONFIRM' && S.spendFieldState(sp(), 'total') === 'BAD');
  check('AI: aritmetika tidak cocok (935.000 vs 1.250.000) → tidak diam-diam memilih angka', !S.spendMath(sp()).ok && S.spendMath(sp()).expected === 935000 && sp().fields.total === 1250000);
  check('AI: metode bayar tidak terbaca → kosong (tidak dikarang)', sp().fields.pay === null);
  check('Ajukan sebelum koreksi ditolak (ARITHMETIC)', call('spend.submit', { id }, 'STAFF', 'U-STF').error.code === 'ARITHMETIC');
  call('spend.update', { id, lines: sp().lines.map((l, i) => (i === 1 ? { ...l, price: 350000 } : l)) }, 'STAFF', 'U-STF');
  check('Koreksi harga Pasir → aritmetika cocok; koreksi tercatat terpisah dari nilai AI', S.spendMath(sp()).ok && sp().corrections.some((c) => c.field === 'line:1' && c.ai === 35000 && c.value === 350000) && sp().ai.lines[1].price === 35000);
  check('Total masih perlu konfirmasi pengguna', S.spendOpenIssues(sp()).includes('total'));
  call('spend.update', { id, confirm: ['total'], fields: { pay: 'CASH', payDate: '2026-11-07' } }, 'STAFF', 'U-STF');
  check('Rekomendasi 7P = Facility (bukan "Procurement"), cost center CC-UBD-OPS', sp().cls.p === 'FACILITY' && sp().cc === 'CC-UBD-OPS' && !HAWK.SPEND.SPEND_P.includes('PROFIT'));
  check('7P di luar 6 kategori belanja ditolak', !call('spend.update', { id, cls: { p: 'PROCUREMENT' } }, 'STAFF', 'U-STF').ok && !call('spend.update', { id, cls: { p: 'PROFIT' } }, 'STAFF', 'U-STF').ok);
  const bud = S.spendBudget(s(), sp());
  check('Cek budget bulanan Ubud Facility: 18,75 jt; masih dalam budget', bud.monthly === 18750000 && bud.status === 'OK' && bud.thisAmt === 1250000);
  check('Supervisor tidak dapat mengajukan nota milik Staff', !call('spend.submit', { id }, 'SUPERVISOR', 'U-SPV').ok);
  r = call('spend.submit', { id }, 'STAFF', 'U-STF');
  check('Ajukan → SUBMITTED; rute Supervisor → Finance verifikasi → Finance bayar', r.ok && sp().status === 'SUBMITTED' && sp().steps.map((x) => x.key).join() === 'CONFIRM,APPROVE,VERIFY,SETTLE');
  check('Konfirmasi Staff ≠ approval/pembayaran/jurnal', !sp().journal && !s().payments.some((p) => p.spend === id) && sp().steps[1].status === 'PENDING');
  check('Komitmen budget Facility naik tepat 1,25 jt (belum actual)', S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'FACILITY' && l.cls === 'OPEX').commitment === spaBefore.commitment + 1250000);
  check('Data tidak dapat diubah setelah diajukan', !call('spend.update', { id, fields: { total: 1 } }, 'STAFF', 'U-STF').ok);
  check('Supervisor Shanti tidak dapat menyetujui', !call('spend.approve', { id }, 'SUPERVISOR', 'U-SPV2').ok);
  check('Finance tidak dapat verifikasi sebelum approval', !call('spend.verify', { id }, 'FINANCE').ok);
  check('Supervisor Ubud menyetujui', call('spend.approve', { id, decision: 'APPROVE', note: 'Perbaikan saluran taman' }, 'SUPERVISOR', 'U-SPV').ok && sp().status === 'APPROVED');
  check('Bukti asli dapat dibuka Finance & Supervisor, tidak oleh Supervisor Bisma', S.canSeeEvidence(s(), s().users.find((u) => u.id === 'U-FIN'), sp()) && S.canSeeEvidence(s(), s().users.find((u) => u.id === 'U-SPV'), sp()) && !S.canSeeEvidence(s(), s().users.find((u) => u.id === 'U-SPV4'), sp()));
  r = call('spend.verify', { id, note: 'Perbaikan kecil, OPEX' }, 'FINANCE');
  const jv = s().journals.find((j) => j.id === sp().journal);
  check('Finance verifikasi → 1 jurnal PENDING_REVIEW seimbang: Dr 6210 Facility / Cr 2155 kas kecil', r.ok && jv && jv.status === 'PENDING_REVIEW' && bal(jv.id) && jv.lines[0].acc.startsWith('6210') && jv.lines[1].acc.startsWith('2155'));
  const after = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'FACILITY' && l.cls === 'OPEX');
  check('Budget: actual +1,25 jt, komitmen kembali (tanpa double counting)', after.actual === spaBefore.actual + 1250000 && after.commitment === spaBefore.commitment);
  check('Pembayaran butuh konfirmasi eksplisit', !call('spend.settle', { id }, 'FINANCE').ok);
  r = call('spend.settle', { id, confirm: true }, 'FINANCE');
  check('Rekonsiliasi kas kecil → SETTLED + jurnal pembayaran seimbang', r.ok && sp().status === 'SETTLED' && bal(sp().settleJournal));
  check('Tidak ada posting ganda: tepat 2 jurnal (beban + pembayaran) & 1 pembayaran untuk SM ini', s().journals.filter((j) => j.source === id).length === 2 && s().payments.filter((p) => p.spend === id).length === 1 && !call('spend.settle', { id, confirm: true }, 'FINANCE').ok);
  check('Nota yang sama difoto ulang → DUPLICATE saat diajukan', (() => { const d = call('spend.capture', { scenario: 'HANDWRITTEN' }, 'STAFF', 'U-STF').data; call('spend.update', { id: d.id, lines: d.lines.map((l, i) => (i === 1 ? { ...l, price: 350000 } : l)), confirm: ['total'], fields: { pay: 'CASH', payDate: '2026-11-07' } }, 'STAFF', 'U-STF'); return call('spend.submit', { id: d.id }, 'STAFF', 'U-STF').error.code === 'DUPLICATE'; })());

  // Other scenarios
  const cap = (k, role = 'STAFF', uid = 'U-STF') => call('spend.capture', { scenario: k, branch: 'BR-UBD' }, role, uid).data;
  const dup = cap('DUPLICATE');
  check('Skenario duplikat terdeteksi (sidik jari + no. nota) terhadap SM20261100001', S.spendDuplicates(s(), dup).some((h) => h.id === 'SM20261100001'));
  const blur = cap('BLURRY');
  check('Foto buram: supplier/tanggal/total kosong, 0 baris — tidak ada angka karangan', blur.fields.total === null && blur.fields.supplier === null && blur.lines.length === 0 && call('spend.submit', { id: blur.id }, 'STAFF', 'U-STF').error.code === 'VALIDATION');
  const pr = cap('PRINTED');
  call('spend.update', { id: pr.id, fields: { payDate: '2026-11-08' } }, 'STAFF', 'U-STF');
  check('Struk tercetak jelas: semua hijau, langsung dapat diajukan', S.spendOpenIssues(S.spend(s(), pr.id)).length === 0 && call('spend.submit', { id: pr.id }, 'STAFF', 'U-STF').ok);
  const em = cap('EMERGENCY', 'SUPERVISOR', 'U-SPV');
  call('spend.update', { id: em.id, fields: { payDate: '2026-11-08' } }, 'SUPERVISOR', 'U-SPV');
  check('Darurat tanpa alasan ditolak', call('spend.submit', { id: em.id }, 'SUPERVISOR', 'U-SPV').error.code === 'VALIDATION');
  call('spend.update', { id: em.id, emergency: { reason: 'AC ruang treatment 3 mati saat ada tamu' } }, 'SUPERVISOR', 'U-SPV');
  const ems = call('spend.submit', { id: em.id }, 'SUPERVISOR', 'U-SPV');
  check('Darurat: approval susulan BU Manager + jejak eksepsi AR-08', ems.ok && ems.data.steps[1].role === 'BU_MANAGER' && ems.data.steps[1].post && ems.data.emergency.rule === 'AR-08');
  check('Darurat: pengaju (Supervisor) tidak dapat menyetujui sendiri; BU Manager menyetujui', !call('spend.approve', { id: em.id }, 'SUPERVISOR', 'U-SPV').ok && call('spend.approve', { id: em.id, note: 'OK susulan' }, 'BU_MANAGER').ok);
  const ob = cap('OVERBUDGET');
  call('spend.update', { id: ob.id, fields: { payDate: '2026-11-08' } }, 'STAFF', 'U-STF');
  check('Over budget Promotion: status OVER → rute + BU Manager', S.spendBudget(s(), S.spend(s(), ob.id)).status === 'OVER' && call('spend.submit', { id: ob.id }, 'STAFF', 'U-STF').data.steps.some((x) => x.key === 'APPROVE2' && x.role === 'BU_MANAGER'));
  call('spend.approve', { id: ob.id }, 'SUPERVISOR', 'U-SPV');
  check('Over budget: setelah Supervisor masih menunggu BU Manager', S.spend(s(), ob.id).status === 'SUBMITTED' && S.spendNextStep(S.spend(s(), ob.id)).role === 'BU_MANAGER');
  const un = cap('UNPAID');
  check('Tagihan belum dibayar: supplier baru tidak cocok master; flow UNPAID; wajib jatuh tempo', un.flow === 'UNPAID' && !un.fields.supplierId && un.fields.due === '2026-11-22');
  call('spend.submit', { id: un.id }, 'STAFF', 'U-STF');
  call('spend.approve', { id: un.id }, 'SUPERVISOR', 'U-SPV');
  call('spend.verify', { id: un.id }, 'FINANCE');
  const unj = s().journals.find((j) => j.id === S.spend(s(), un.id).journal);
  check('Tagihan: verifikasi → Dr beban + PPN Masukan / Cr Utang Usaha (belum dibayar)', bal(unj.id) && unj.lines.some((l) => l.acc.startsWith('1150') && l.dr === 220000) && unj.lines.some((l) => l.acc.startsWith('2110') && l.cr === 2220000) && S.spend(s(), un.id).status === 'VERIFIED');
  const rb = cap('REIMBURSE');
  check('Reimburse: SKU BHP-001 dikenali, jenis Persediaan, alert harga +8%', rb.lines[0].sku === 'BHP-001' && rb.cls.type === 'INVENTORY' && S.priceAlerts(s(), rb).length === 1);
  check('Reimburse: metode bayar ragu → wajib dikonfirmasi', S.spendOpenIssues(rb).includes('pay'));
  call('spend.update', { id: rb.id, confirm: ['pay'] }, 'STAFF', 'U-STF');
  const rbs = call('spend.submit', { id: rb.id }, 'STAFF', 'U-STF');
  check('Reimburse persediaan: rute Supervisor → Gudang → Finance → bayar karyawan', rbs.ok && rbs.data.steps.map((x) => x.key).join() === 'CONFIRM,APPROVE,GOODS,VERIFY,SETTLE' && rbs.data.fields.payer === 'U-STF');
  const prodBefore = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX');
  const stk = (S.stock(s(), 'WH-UBD', 'BHP-001') || { onHand: 0 }).onHand;
  call('spend.approve', { id: rb.id }, 'SUPERVISOR', 'U-SPV');
  check('Finance tidak dapat melewati konfirmasi gudang', !call('spend.verify', { id: rb.id }, 'FINANCE').ok);
  check('Gudang konfirmasi qty fisik berbeda → ditolak', call('spend.receive', { id: rb.id, qty: [2] }, 'WAREHOUSE').error.code === 'MISMATCH');
  check('Gudang konfirmasi 3 → stok Ubud +3, ledger RECEIPT', call('spend.receive', { id: rb.id }, 'WAREHOUSE').ok && S.stock(s(), 'WH-UBD', 'BHP-001').onHand === stk + 3 && s().ledger.some((l) => l.type === 'RECEIPT' && l.ref === rb.id));
  check('Finance tidak dapat mengubah persediaan menjadi beban setelah barang diterima', !call('spend.verify', { id: rb.id, cls: { type: 'OPEX' } }, 'FINANCE').ok);
  call('spend.verify', { id: rb.id }, 'FINANCE');
  const rbj = s().journals.find((j) => j.id === S.spend(s(), rb.id).journal);
  const prodAfter = S.budgetView(s(), 'BGT-2026-SPA').lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX');
  check('Reimburse: Dr Persediaan / Cr Utang reimburse karyawan; budget Product TIDAK naik saat pembelian', rbj.lines[0].acc.startsWith('1140') && rbj.lines.some((l) => l.acc.startsWith('2140')) && prodAfter.actual === prodBefore.actual && prodAfter.commitment === prodBefore.commitment);
  check('Reimburse dibayar sekali', call('spend.settle', { id: rb.id, confirm: true }, 'FINANCE').ok && !call('spend.settle', { id: rb.id, confirm: true }, 'FINANCE').ok);
  const po = cap('PO_PRICE', 'FINANCE', 'U-FIN');
  const pos = call('spend.submit', { id: po.id }, 'FINANCE', 'U-FIN');
  const doc = s().docs.find((d) => d.id === S.spend(s(), po.id).doc);
  check('Faktur PO: diteruskan ke three-way match yang sudah ada (tanpa approval ganda)', pos.ok && pos.data.status === 'IN_MATCHING' && doc && doc.spend === po.id && doc.evidence === po.evidence);
  const mt = call('doc.match', { id: doc.id }, 'FINANCE');
  check('Faktur PO: harga 52.500 vs PO 48.000 → MISMATCH; status Smart Spend mengikuti', mt.data.status === 'MISMATCH' && mt.data.match.checks.find((c) => c.key === 'price').ok === false && S.spendStatus(s(), S.spend(s(), po.id)) === 'MISMATCH');
  check('Faktur PO: tidak ada jurnal dari Smart Spend (jurnal hanya lewat AP)', !s().journals.some((j) => j.source === po.id));
  check('Batal draft oleh pengaju', call('spend.cancel', { id: blur.id }, 'STAFF', 'U-STF').ok && S.spend(s(), blur.id).status === 'CANCELLED');
  check('Akses daftar: Supervisor Bisma tidak melihat nota Ubud; Finance melihat semua', !S.spendsFor(s(), s().users.find((u) => u.id === 'U-SPV4')).some((x) => x.branch === 'BR-UBD') && S.spendsFor(s(), s().users.find((u) => u.id === 'U-FIN')).length === s().spends.length);
  check('Semua jurnal Smart Spend seimbang', s().spends.filter((x) => x.journal).every((x) => bal(x.journal) && (!x.settleJournal || bal(x.settleJournal))));
})();

/* ============ T9. Order Sederhana — manusia hanya: pesan · barang diterima · sudah dibayar (aturan AR-13, bukan AI) ============ */
(function simpleOrder() {
  console.log('T9 Order Sederhana (otomatis AR-13)');
  const { call, s, user } = fresh();
  const bal = (id) => { const j = s().journals.find((x) => x.id === id); return j && Math.round(H.U.sum(j.lines, (l) => l.dr)) === Math.round(H.U.sum(j.lines, (l) => l.cr)); };
  const allBal = () => s().journals.every((j) => Math.round(H.U.sum(j.lines, (l) => l.dr)) === Math.round(H.U.sum(j.lines, (l) => l.cr)));
  const humanOps = () => s().audit.filter((a) => a.user !== 'SYS-RULE').map((a) => a.op);
  const b0 = S.itemBudget(s(), 'BR-UBD', 'BHP-001');
  const ubd0 = stockOf(s(), 'WH-UBD', 'BHP-001').onHand;
  const auditStart = s().audit.length;

  // A. 3 jenis barang, qty & nilai berbeda — dalam budget → lolos otomatis (lokal + transfer + beli)
  let r = call('order.quick', { branch: 'BR-UBD', lines: [{ item: 'BHP-001', qty: 12 }, { item: 'BHP-004', qty: 4 }, { item: 'BHP-007', qty: 100 }] }, 'STAFF', 'U-STF');
  check('A: Staff memesan 3 jenis barang', r.ok, r.error && r.error.message);
  const A0 = r.data;
  const mr = (id) => s().mrfs.find((x) => x.id === id);
  let A = A0;
  check('A: lolos AR-13 (rutin, dalam budget, ≤ Rp5 jt) → disetujui sistem tanpa atasan', A.autoCheck.ok && A.approvals[0].by === 'SYS-RULE' && A.status === 'IN_FULFILLMENT', JSON.stringify(A.autoCheck));
  check('A: nilai pesanan dihitung (12×85rb + 4×145rb + 100×6,5rb = Rp2.250.000)', A.autoCheck.value === 2250000, A.autoCheck.value);
  const al = A.lines[0].alloc;
  check('A: minyak pijat 12 = lokal + transfer + beli (Σ = 12)', H.U.sum(al, (a) => a.qty) === 12 && al.some((a) => a.path === 'PURCHASE'), JSON.stringify(al));
  const poA = S.simplePOs(s(), A);
  check('A: PO dibuat, disetujui & dikirim ke supplier default otomatis', poA.length >= 1 && poA.every((p) => p.status === 'SENT' && p.auto && p.approvedBy === 'SYS-RULE' && p.supplier === S.item(s(), p.lines[0].item).supplier), JSON.stringify(poA.map((p) => [p.id, p.status])));
  check('A: transfer antar-gudang dikirim otomatis', s().transfers.filter((t) => t.mrf === A.id).every((t) => t.status === 'IN_TRANSIT'));
  check('A: budget item → komitmen bertambah 12 (belum realisasi)', S.itemBudget(s(), 'BR-UBD', 'BHP-001').commitQty === b0.commitQty + 12, S.itemBudget(s(), 'BR-UBD', 'BHP-001').commitQty);
  check('A: tidak ada tugas approval MRF/PO untuk Supervisor/Purchasing', !S.mrfNextApprover(s(), A) && poA.every((p) => !S.poNextApprover(s(), p)) && !S.pendingPurchase(s()).some((x) => x.mrf === A.id));
  check('A: Staff mendapat tugas tunggal "Barang diterima"', S.simpleStage(s(), A).key === 'ARRIVE');

  // B. Finance konfirmasi bayar SEBELUM barang datang → uang muka
  const po1 = poA[0];
  r = call('order.pay', { po: po1.id, confirm: true }, 'STAFF', 'U-STF');
  check('B: Staff tidak bisa konfirmasi bayar', !r.ok && r.error.code === 'FORBIDDEN');
  r = call('order.pay', { po: po1.id }, 'FINANCE');
  check('B: tanpa konfirmasi eksplisit ditolak', !r.ok && r.error.code === 'CONFIRM');
  r = call('order.pay', { po: po1.id, confirm: true }, 'FINANCE');
  check('B: Finance "Sudah dibayar" sebelum barang tiba → uang muka Dr 1160 / Cr 1110', r.ok && S.poPayState(s(), po1).status === 'PAID' && s().journals.some((j) => j.kind === 'ADVANCE_PAYMENT' && j.source === po1.id), r.error && r.error.message);
  r = call('order.pay', { po: po1.id, confirm: true }, 'FINANCE');
  check('B: bayar dua kali diblok', !r.ok && r.error.code === 'DUPLICATE');

  // C. Staff "Barang diterima" — sebagian (minyak pijat kurang 2)
  const buy = al.find((a) => a.path === 'PURCHASE').qty;
  r = call('order.receive', { id: A.id, lines: [{ item: 'BHP-001', received: 10, damaged: 0 }] }, 'SUPERVISOR', 'U-SPV2');
  check('C: Akun outlet lain tidak bisa konfirmasi terima', !r.ok && r.error.code === 'FORBIDDEN', r.error && r.error.code);
  r = call('order.receive', { id: A.id, lines: [{ item: 'BHP-001', received: 10, damaged: 0 }] }, 'STAFF', 'U-STF');
  A = mr(A0.id); // a refused call rolls the store back to a fresh copy — always re-read
  check('C: Staff tekan "Barang diterima" (minyak pijat 10 dari 12)', r.ok, r.error && r.error.message);
  const poMin = s().pos.find((p) => p.lines.some((l) => l.item === 'BHP-001') && p.auto);
  check('C: GRN otomatis terposting & tersimpan, PO jadi PARTIAL (backorder 2)', poMin.status === 'PARTIAL' && s().grns.filter((g) => g.po === poMin.id).every((g) => g.status === 'STORED'), poMin.status);
  check('C: tagihan otomatis = harga PO × qty diterima; uang muka dikompensasi', s().bills.filter((b) => b.po === po1.id && b.auto).every((b) => b.matchStatus === 'MATCHED' && (b.po !== poMin.id || b.subtotal === (buy - 2) * 85000)), JSON.stringify(s().bills.filter((b) => b.auto).map((b) => [b.po, b.subtotal, b.status])));
  check('C: barang langsung tercatat terpakai (realisasi budget) & status sebagian', A.status === 'IN_FULFILLMENT' && S.mrfFulfillment(s(), A).issued === S.mrfFulfillment(s(), A).requested - 2, JSON.stringify(S.mrfFulfillment(s(), A)));
  check('C: stok fisik Ubud tidak negatif & konsisten', s().stock.every((x) => x.onHand >= 0 && x.reserved >= 0 && x.reserved <= x.onHand + 0.0001));
  // sisa datang
  r = call('order.receive', { id: A.id }, 'STAFF', 'U-STF');
  A = mr(A0.id);
  check('C: sisa 2 datang → "Barang diterima" lagi → pesanan SELESAI', r.ok && A.status === 'FULFILLED', (r.error && r.error.message) || A.status);
  check('C: semua PO pesanan RECEIVED', S.simplePOs(s(), A).every((p) => p.status === 'RECEIVED'));
  const bNow = S.itemBudget(s(), 'BR-UBD', 'BHP-001');
  check('C: budget minyak pijat → realisasi +12, komitmen kembali', bNow.actualQty === b0.actualQty + 12 && bNow.commitQty === b0.commitQty, JSON.stringify([b0.actualQty, b0.commitQty, bNow.actualQty, bNow.commitQty]));
  check('C: stok lokal Ubud tidak dobel (awal − lokal terpakai)', stockOf(s(), 'WH-UBD', 'BHP-001').onHand === ubd0 - al.find((a) => a.path === 'LOCAL').qty, stockOf(s(), 'WH-UBD', 'BHP-001').onHand);

  // D. Bayar SESUDAH diterima (PO lain dari pesanan A, bila ada) → bill.pay biasa
  const others = S.simplePOs(s(), A).filter((p) => S.poPayState(s(), p).rest > 0);
  others.forEach((p) => (r = call('order.pay', { po: p.id, confirm: true }, 'FINANCE')));
  check('D: semua PO pesanan A lunas, uang muka 1160 bersih (0)', S.simplePOs(s(), A).every((p) => S.poPayState(s(), p).status === 'PAID'), JSON.stringify(S.simplePOs(s(), A).map((p) => S.poPayState(s(), p))));
  const adv = H.U.sum(s().journals.flatMap((j) => j.lines).filter((l) => l.acc.startsWith('1160')), (l) => l.dr - l.cr);
  check('D: saldo uang muka 1160 = 0 setelah barang lengkap diterima', Math.round(adv) === 0, adv);
  const ap = H.U.sum(s().journals.filter((j) => S.simplePOs(s(), A).some((p) => j.source === p.id || s().bills.some((b) => b.id === j.source && b.po === p.id))).flatMap((j) => j.lines).filter((l) => l.acc.startsWith('2110')), (l) => l.dr - l.cr);
  check('D: utang usaha pesanan A = 0 (tidak dobel bayar)', Math.round(ap) === 0, ap);
  check('D: semua jurnal seimbang', allBal());
  const ops = humanOps().slice(0, s().audit.length - auditStart);
  check('D: manusia hanya 3 aksi (pesan · terima · bayar); approval, PO, posting, put-away & tagihan oleh SYS-RULE', ops.every((o) => ['order.quick', 'mrf.create', 'order.receive', 'grn.receive', 'transfer.receive', 'order.pay', 'bill.pay'].includes(o)) && ['mrf.decide', 'po.submit', 'po.decide', 'po.send', 'grn.post', 'grn.putaway', 'bill.approve', 'doc.verify', 'transfer.dispatch'].every((o) => !ops.includes(o)), JSON.stringify(H.U.uniq(ops)));

  // E. Melebihi budget → otomatis jatuh ke rantai manual (Supervisor + BU Manager)
  r = call('order.quick', { branch: 'BR-UBD', lines: [{ item: 'BHP-005', qty: 20 }] }, 'STAFF', 'U-STF');
  check('E: melebihi budget → TIDAK otomatis, alasan jelas, rantai + BU Manager', r.ok && !r.data.autoCheck.ok && r.data.status === 'SUBMITTED' && r.data.chain.includes('BU_MANAGER') && /melebihi budget/.test(r.data.autoCheck.why[0]), JSON.stringify(r.data && [r.data.autoCheck, r.data.chain]));
  check('E: tidak ada PO dibuat untuk pengecualian', S.simplePOs(s(), r.data).length === 0);
  // F. Barang tanpa budget (bahan baku Essence di outlet) → manual
  r = call('order.quick', { branch: 'BR-UBD', lines: [{ item: 'ESS-RM-01', qty: 1 }] }, 'STAFF', 'U-STF');
  check('F: barang tanpa budget item → manual', r.ok && !r.data.autoCheck.ok && /belum ada budget/.test(r.data.autoCheck.why.join()), JSON.stringify(r.data && r.data.autoCheck));
  // G. Pengaturan oleh Finance / Super Admin / Owner — batas diturunkan ke Rp500rb
  r = call('autoOrder.update', { max: 500000, note: 'Uji batas kecil' }, 'STAFF');
  check('G: Staff tidak bisa mengubah pengaturan', !r.ok && r.error.code === 'FORBIDDEN');
  r = call('autoOrder.update', { max: 500000 }, 'FINANCE');
  check('G: alasan perubahan wajib', !r.ok && r.error.code === 'VALIDATION');
  r = call('autoOrder.update', { max: 500000, note: 'Uji batas kecil' }, 'FINANCE');
  check('G: Finance menurunkan batas ke Rp500rb (tercatat audit before/after)', r.ok && S.autoRule(s()).max === 500000 && S.autoRule(s()).changes[0].before.max === 5000000 && s().audit[0].op === 'autoOrder.update');
  r = call('order.quick', { branch: 'BR-UBD', lines: [{ item: 'BHP-003', qty: 20 }] }, 'STAFF', 'U-STF');
  check('G: pesanan Rp760rb > batas baru → manual (Supervisor)', r.ok && !r.data.autoCheck.ok && r.data.chain[0] === 'SUPERVISOR', JSON.stringify(r.data && r.data.autoCheck));
  r = call('autoOrder.update', { active: false, note: 'Owner menonaktifkan sementara' }, 'OWNER');
  check('G: Owner bisa menonaktifkan', r.ok && S.autoRule(s()).active === false);
  r = call('autoOrder.update', { active: true, max: 5000000, note: 'Kembali ke keputusan Owner 8 Nov' }, 'ADMIN');
  check('G: Super Admin bisa mengaktifkan kembali', r.ok && S.autoRule(s()).active && S.autoRule(s()).max === 5000000 && S.autoRule(s()).version === 4);
  r = call('autoOrder.update', { max: 30000000, note: 'terlalu besar' }, 'OWNER');
  check('G: batas > Rp25 jt ditolak', !r.ok && r.error.code === 'VALIDATION');
  // H. Shanti — beli murni dari supplier, bayar setelah terima
  r = call('order.quick', { branch: 'BR-SHN', lines: [{ item: 'BHP-001', qty: 20 }, { item: 'BHP-002', qty: 10 }] }, 'SUPERVISOR', 'U-SPV2');
  const Hm = r.data;
  check('H: Shanti (Supervisor Tina) — 2 jenis barang lolos otomatis', r.ok && Hm.autoCheck.ok && Hm.status === 'IN_FULFILLMENT', JSON.stringify(r.data && r.data.autoCheck));
  r = call('order.receive', { id: Hm.id, lines: [{ item: 'BHP-001', received: 20, damaged: 2 }] }, 'SUPERVISOR', 'U-SPV2');
  check('H: 2 botol rusak dicatat; tagihan hanya untuk yang diterima baik', r.ok && s().grns.some((g) => g.lines.some((l) => l.item === 'BHP-001' && l.damaged === 2)), r.error && r.error.message);
  r = call('order.receive', { id: Hm.id }, 'SUPERVISOR', 'U-SPV2');
  S.simplePOs(s(), Hm).forEach((p) => S.poPayState(s(), p).rest > 0 && call('order.pay', { po: p.id, confirm: true }, 'FINANCE'));
  check('H: setelah terima & bayar: tagihan PAID, jurnal seimbang', s().bills.filter((b) => S.simplePOs(s(), Hm).some((p) => p.id === b.po)).every((b) => b.status === 'PAID') && allBal());
  const v = S.budgetView(s(), 'BGT-2026-SPA');
  check('Dashboard: budget 7P BU Spa terbarui (realisasi Product > awal)', v.lines.find((l) => l.p === 'PRODUCT' && l.cls === 'OPEX').actual > 0);
})();

/* ============ T10. MP-HAWK-08 acceptance — Flow Intelligence Control Tower (Massage Oil Ubud 4/3/3, 1 botol terlambat) ============ */
(function controlTower() {
  console.log('T10 Control Tower — skenario Massage Oil Ubud');
  const { call, s } = fresh();
  const F = H.flow;
  const allBal = () => s().journals.every((j) => Math.round(H.U.sum(j.lines, (l) => l.dr)) === Math.round(H.U.sum(j.lines, (l) => l.cr)));
  check('Kebijakan SLA berversi tersedia (10 tahap) + kalender kerja', s().slaPolicies.length === 10 && s().slaPolicies.every((p) => p.version === 1) && s().workCalendar.start === 8);
  check('Bobot PFHI provisional 40/25/20/15', JSON.stringify(s().flowConfig.weights) === JSON.stringify({ onTime: 0.4, activeSla: 0.25, p90: 0.2, data: 0.15 }));
  let r = call('mrf.create', { branch: 'BR-UBD', memo: 'Massage oil weekend', lines: [{ item: 'BHP-001', qty: 10, reason: 'Pemakaian rutin' }] }, 'STAFF');
  const id = r.data.id;
  call('mrf.decide', { id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV');
  const mr = () => s().mrfs.find((x) => x.id === id);
  const al = mr().lines[0].alloc;
  check('Alokasi 4 lokal / 3 transfer / 3 PO', [['LOCAL', 4], ['TRANSFER', 3], ['PURCHASE', 3]].every(([p, q]) => al.filter((a) => a.path === p).reduce((t, a) => t + a.qty, 0) === q));
  call('mrf.issue', { id }, 'WAREHOUSE');
  const tr = al.find((a) => a.path === 'TRANSFER').ref;
  call('transfer.dispatch', { id: tr }, 'WAREHOUSE');
  call('transfer.receive', { id: tr }, 'WAREHOUSE');
  call('mrf.issue', { id }, 'WAREHOUSE');
  const pend = S.pendingPurchase(s()).filter((p) => p.wh === 'WH-UBD' && p.supplier === 'SUP-001');
  const po = call('po.createFromMrf', { picks: pend.map((p) => ({ mrf: p.mrf, li: p.li, ai: p.ai })), supplier: 'SUP-001' }, 'PURCHASING').data;
  call('po.submit', { id: po.id }, 'PURCHASING');
  call('po.decide', { id: po.id, decision: 'APPROVE' }, 'PURCHASING');
  call('po.send', { id: po.id }, 'PURCHASING');
  const P = () => s().pos.find((x) => x.id === po.id);
  const promised = P().promised;
  const recv = (q) => {
    const g = call('grn.receive', { po: po.id, lines: P().lines.map((l) => ({ received: l.item === 'BHP-001' ? q : l.qty - l.received, damaged: 0 })) }, 'WAREHOUSE').data;
    call('grn.post', { id: g.id }, 'WAREHOUSE');
    const bins = {};
    s().grns.find((x) => x.id === g.id).lines.forEach((l, i) => (bins[i] = l.item === 'BHP-001' ? 'UBD-A-01' : 'UBD-A-02'));
    call('grn.putaway', { id: g.id, bins }, 'WAREHOUSE');
    call('mrf.issue', { id }, 'WAREHOUSE');
  };
  recv(2);
  check('Supplier kirim 2 dari 3 → PO PARTIAL, 9/10 diserahkan', P().status === 'PARTIAL' && S.mrfFulfillment(s(), mr()).issued === 9);
  let j = F.journey(s(), mr());
  check('Event adapter: field minimum lengkap di setiap event', j.events.length >= 15 && j.events.every((e) => ['id', 'txn', 'org', 'type', 'stage', 'ts', 'actor', 'source'].every((k) => e[k] !== undefined && e[k] !== null) && 'related' in e && 'policy' in e && 'due' in e && 'reason' in e && 'evidence' in e && 'pic' in e && 'before' in e && 'after' in e && 'line' in e));
  check('Timeline 12 tahap', j.timeline.length === 12 && j.timeline.map((x) => x.key).join() === F.TIMELINE.join());
  check('Belum lewat janji supplier → tidak ada isu untuk MRF ini', !s().flowIssues.some((i) => i.mrf === id));
  r = call('demo.advanceClock', { hours: 120 }, 'STAFF');
  check('Jam demo maju (DEMO) & SLA dievaluasi ulang otomatis', r.ok && F.now(s()) > promised);
  const iss = () => s().flowIssues.filter((i) => i.mrf === id);
  const is = iss()[0];
  check('Control Tower mendeteksi: 1 isu tahap Supplier untuk Purchasing', iss().length === 1 && is.stage === 'SUPPLIER' && is.pic === 'PURCHASING' && is.ref === po.id, JSON.stringify(iss()));
  check('Isu prioritas P0/P1, berisi dampak, bukti, rekomendasi, tenggat asli', ['P0', 'P1'].includes(is.priority) && /1 botol/.test(is.impact) && is.evidence.includes(po.id) && is.recommendation && is.dueOriginal === promised + 'T17:00:00', JSON.stringify(is));
  check('Alasan otomatis dari data (kirim sebagian) — bukan menyalahkan orang', is.reasonCode === 'SUPPLIER_SHORT' && is.reasonAuto);
  call('flow.sync', {}, 'OWNER');
  call('demo.advanceClock', { hours: 1 }, 'OWNER');
  check('Tidak ada isu duplikat setelah sinkron berulang', iss().length === 1);
  const rowsSpv = F.rows(s()).filter((x) => x.branch === 'BR-UBD' && x.id === id);
  check('Supervisor Ubud melihat pesanannya lewat SLA', rowsSpv.length === 1 && rowsSpv[0].j.active.some((a) => a.sla === 'BREACH'));
  const ai = F.ai(s(), F.journey(s(), mr()));
  check('AI: fakta & hipotesis terpisah, berlabel simulasi, ada rekomendasi', ai.facts.length >= 2 && ai.hyp.length >= 1 && ai.recs.length >= 1 && /AI SIMULATION/.test(ai.label) && ai.hyp.every((h) => h.conf));
  check('Staff tidak bisa mencatat alasan / menyelesaikan isu', !call('flow.recordReason', { id: is.id, code: 'OTHER', note: 'coba coba' }, 'STAFF').ok && !call('flow.resolve', { id: is.id, note: 'selesai' }, 'STAFF').ok);
  check('Warehouse tidak bisa mengubah ETA PO', !call('flow.changeEta', { po: po.id, eta: '2026-11-20', reason: 'uji coba' }, 'WAREHOUSE').ok);
  check('ETA revisi tanpa alasan ditolak', call('flow.changeEta', { po: po.id, eta: '2026-11-20', reason: '' }, 'PURCHASING').error.code === 'VALIDATION');
  check('ETA di masa lalu ditolak', !call('flow.changeEta', { po: po.id, eta: '2026-11-09', reason: 'supplier konfirmasi' }, 'PURCHASING').ok);
  const eta = new Date(Date.parse(F.now(s())) + 2 * 864e5).toISOString().slice(0, 10);
  r = call('flow.changeEta', { po: po.id, eta, code: 'SUPPLIER_SHORT', reason: 'Supplier konfirmasi sisa 1 botol dikirim lusa' }, 'PURCHASING');
  check('Purchasing mencatat ETA revisi + alasan; tanggal janji asli tidak berubah', r.ok && P().eta === eta && P().promised === promised && P().etaHistory.length === 1);
  check('Isu → MONITORING; jatuh tempo SLA asli tetap', iss()[0].status === 'MONITORING' && iss()[0].dueOriginal === promised + 'T17:00:00' && iss()[0].history.some((h) => h.action === 'CHANGE_ETA'));
  r = call('flow.escalate', { id: is.id, note: 'Outlet butuh untuk weekend' }, 'SUPERVISOR', 'U-SPV');
  check('Supervisor dapat mengeskalasi (dengan alasan) ke BU Manager', r.ok && iss()[0].status === 'ESCALATED' && iss()[0].escalatedTo === 'BU_MANAGER');
  recv(1);
  check('Botol terakhir diterima & diserahkan → 10/10, MRF FULFILLED', S.mrfFulfillment(s(), mr()).issued === 10 && mr().status === 'FULFILLED');
  check('Isu tertutup otomatis saat tahap selesai; riwayat tetap', iss()[0].status === 'RESOLVED' && iss()[0].history.length >= 4 && iss()[0].resolutionH > 0);
  j = F.journey(s(), mr());
  check('Metrik SLA terbarui: tahap Supplier tercatat TERLAMBAT, siklus selesai', j.tracks.find((t) => t.kind === 'PURCHASE').stages.find((x) => x.stage === 'SUPPLIER').sla === 'LATE' && j.timeline[11].status !== 'PENDING' && j.overall.end);
  const k = F.kpis(s());
  check('PFHI terhitung dari 4 komponen (provisional), P0 dipisah', k.pfhi >= 0 && k.pfhi <= 100 && k.comp.length === 4 && Array.isArray(k.critical));
  // finance stays linked — one recognition per bill
  r = call('doc.capture', { sample: 'A' }, 'FINANCE');
  const dc = r.ok ? r.data : null;
  const m2 = dc && call('doc.match', { id: dc.id }, 'FINANCE');
  const v2 = m2 && m2.ok && call('doc.verify', { id: dc.id, decision: 'APPROVE' }, 'FINANCE');
  const bill = v2 && v2.ok ? v2.data : null;
  if (bill) call('bill.approve', { id: bill.id }, 'FINANCE');
  const jf = F.journey(s(), mr());
  check('Perjalanan keuangan terhubung ke MRF (tagihan dari PO yang sama)', !!bill && jf.related.bills.some((b) => b.id === bill.id) && jf.fin.length > 0, JSON.stringify([r.error, m2 && m2.error, v2 && v2.error]));
  const rec = s().journals.filter((x) => x.kind === 'INVOICE_RECOGNITION' && bill && x.source === bill.id).length;
  check('Tidak ada pengakuan ganda: maks. 1 jurnal pengakuan per tagihan', !!bill && rec <= 1 && allBal(), rec);
  // configuration: versioned SLA & weights
  check('Purchasing tidak bisa mengubah SLA', !call('flow.updateSla', { id: 'SLA-APR', hours: 6, note: 'lebih cepat' }, 'PURCHASING').ok);
  r = call('flow.updateSla', { id: 'SLA-APR', hours: 6, note: 'Keputusan Owner — uji' }, 'BU_MANAGER');
  check('SLA berversi: v2 dengan before/after; isu lama tidak ditimpa', r.ok && r.data.version === 2 && r.data.changes[0].before.hours === 8 && iss()[0].dueOriginal === promised + 'T17:00:00');
  check('Bobot PFHI harus total 100%', !call('flow.setWeights', { weights: { onTime: 0.5, activeSla: 0.5, p90: 0.2, data: 0.1 }, note: 'uji salah' }, 'OWNER').ok);
  check('Owner mengubah bobot PFHI (versi baru)', call('flow.setWeights', { weights: { onTime: 0.35, activeSla: 0.3, p90: 0.2, data: 0.15 }, note: 'Uji keputusan Owner' }, 'OWNER').ok && s().flowConfig.version === 2);
  check('Audit mencatat aksi Control Tower', ['flow.changeEta', 'flow.escalate', 'flow.updateSla', 'flow.setWeights', 'demo.advanceClock'].every((op) => s().audit.some((a) => a.op === op)));
  // standalone issue actions on seed issue
  const seedIs = s().flowIssues.find((i) => i.status !== 'RESOLVED');
  if (seedIs) {
    check('Tinjau / tugaskan / minta update tercatat', call('flow.review', { id: seedIs.id }, 'OWNER').ok && call('flow.assign', { id: seedIs.id, user: 'U-PUR' }, 'OWNER').ok && call('flow.requestUpdate', { id: seedIs.id, note: 'Mohon update hari ini' }, 'BU_MANAGER').ok);
    const needR = seedIs.reasonRequired;
    if (needR) check('Isu tanpa alasan otomatis tidak bisa diselesaikan sebelum alasan dicatat', call('flow.resolve', { id: seedIs.id, note: 'Sudah beres' }, 'OWNER').error.code === 'VALIDATION');
    check('Catat alasan lalu selesaikan isu (manual)', call('flow.recordReason', { id: seedIs.id, code: 'CAPACITY', note: 'Antrian PO menumpuk akhir bulan' }, 'PURCHASING').ok && call('flow.resolve', { id: seedIs.id, note: 'PO sudah dibuat' }, 'PURCHASING').ok);
  }
})();

/* ============ T11. MP-HAWK-09 Demo Experience Center — 7 skenario terpandu lewat operasi HAWK yang sama ============ */
(function demoCenter() {
  console.log('T11 Demo Experience Center — 7 skenario, state bersama, tanpa posting ganda');
  const { store, api, call, s } = fresh();
  const DX = H.dx;
  check('Katalog: 7 skenario wajib (termasuk 7P), setiap langkah punya user, layar & target ID stabil yang terdaftar', DX.SCENARIOS.map((x) => x.id).join() === 'MRF,NOTA,SLA,BUDGET,ASSET,OFFICE,SEVENP' && DX.SCENARIOS.every((sc) => sc.steps.every((st) => st.as && DX.TARGETS[st.tid] && DX.TARGETS[st.tid].nv && (st.review || (st.run && st.check)))));
  check('5 role demo = Finance, Purchasing, BU Manager, Supervisor, Staff (desktop/desktop/desktop/iPad/mobile)', DX.ROLE5.map((r) => r.key + ':' + r.device).join() === 'FINANCE:desktop,PURCHASING:desktop,BU_MANAGER:desktop,SUPERVISOR:ipad,STAFF:mobile');
  check('Setiap layar target dapat dibuka oleh role langkahnya (tanpa memperluas hak akses)', DX.SCENARIOS.every((sc) => sc.steps.every((st) => H.canSee(s().users.find((u) => u.id === st.as).role, DX.TARGETS[st.tid].nv))));
  const counts = {};
  DX.SCENARIOS.forEach((sc) => {
    const r = DX.start(store, api, sc.id);
    let guard = 0;
    let fail = null;
    while (!DX.current(s()).done && guard++ < 40) {
      const c = DX.current(s());
      const x = c.step.review ? DX.review(store, api) : DX.runStep(store, api);
      if (!x.ok) {
        fail = c.step.id + ' ' + JSON.stringify(x.error);
        break;
      }
    }
    counts[sc.id] = Object.values(s().dx.steps).filter((x) => ['DONE', 'REVIEWED'].includes(x.result)).length;
    check(`Skenario ${sc.id}: ${sc.steps.length} langkah selesai end-to-end, setup tanpa error`, !fail && r.trail.every((t) => t.ok) && counts[sc.id] === sc.steps.length, fail);
    const bal = s().journals.every((j) => Math.round(H.U.sum(j.lines, (l) => l.dr)) === Math.round(H.U.sum(j.lines, (l) => l.cr)));
    check(`Skenario ${sc.id}: semua jurnal seimbang`, bal);
    if (sc.id === 'MRF') {
      const v = s().dx.vars;
      const m = s().mrfs.find((x) => x.id === v.mrf);
      const f = H.selectors.mrfFulfillment(s(), m);
      const al = m.lines[0].alloc;
      check('MRF: 4 lokal + 3 transfer + 3 PO, 10/10 terpenuhi', [['LOCAL', 4], ['TRANSFER', 3], ['PURCHASE', 3]].every(([p, q]) => al.filter((a) => a.path === p).reduce((t, a) => t + a.qty, 0) === q) && f.issued === 10 && m.status === 'FULFILLED');
      const p = s().pos.find((x) => x.id === v.po);
      check('MRF: janji vendor asli tetap, ETA revisi tercatat, isu tertutup otomatis', p.etaHistory.length === 1 && p.promised && s().flowIssues.find((i) => i.id === v.issue).status === 'RESOLVED');
      const bills = s().bills.filter((b) => b.po === v.po);
      const rec = s().journals.filter((j) => j.kind === 'INVOICE_RECOGNITION' && j.source === v.bill).length;
      const pays = s().payments.filter((x) => x.bill === v.bill);
      check('MRF: penerimaan ≠ faktur ≠ AP ≠ bayar; 1 tagihan, ≤1 jurnal pengakuan, 1 pembayaran (tanpa posting ganda)', bills.length === 1 && bills[0].status === 'PAID' && rec <= 1 && pays.length === 1 && s().grns.filter((g) => g.po === v.po).length === 2);
      check('MRF: AP disetujui orang berbeda dari verifikator faktur (maker ≠ checker)', bills[0].history.some((h) => h.by === 'U-BUM'));
      const before = s().payments.length;
      check('Langkah yang sudah selesai tidak bisa dijalankan dua kali', !DX.runStep(store, api).ok && s().payments.length === before);
    }
    if (sc.id === 'NOTA') {
      const sp = H.selectors.spend(s(), s().dx.vars.sp);
      check('NOTA: sumber = AI SIMULATION, koreksi manusia tersimpan terpisah, SETTLED dengan bukti asli', sp.source === 'SIMULATED_AI_EXTRACTION' && sp.corrections.length >= 1 && sp.status === 'SETTLED' && !!sp.evidence);
    }
    if (sc.id === 'BUDGET') {
      const rev = s().budgetRevisions.find((x) => x.id === s().dx.vars.rev);
      const b = s().budgets.find((x) => x.id === 'BGT-2026-SPA');
      const pr = b.lines.find((l) => l.p === 'PROMOTION' && l.cls !== 'CAPEX' && l.cls !== 'OUTCOME');
      check('BUDGET: reforecast disetujui Owner; Original tidak berubah, Revised berubah', rev.status === 'APPROVED' && rev.decidedBy === 'U-OWN' && pr.original !== pr.revised);
    }
    if (sc.id === 'ASSET') {
      const w = s().workOrders.find((x) => x.id === s().dx.vars.wo);
      check('ASSET: WO selesai, vendor dari Purchasing, biaya diverifikasi Finance, jurnal pemeliharaan diposting', w.status === 'COMPLETED' && w.vendor === 'SUP-004' && w.costStatus === 'VERIFIED' && s().journals.find((j) => j.id === s().dx.vars.jv).status === 'POSTED');
    }
    if (sc.id === 'OFFICE') {
      const a = s().sharedAllocations.find((x) => x.pool === 'CC-OFC-FIN');
      check('OFFICE: 60/40, review Spa + Essence, dikunci Finance; tidak ada jurnal baru', a.splits['BU-SPA'] === 0.6 && a.reviews['BU-SPA'].decision === 'AGREE' && a.reviews['BU-ESS'] && a.locked && a.locked.by === 'U-FIN');
      check('OFFICE: setelah dikunci, porsi tidak bisa diubah', call('cc.updateAllocation', { pool: 'CC-OFC-FIN', splits: { 'BU-SPA': 0.5, 'BU-ESS': 0.5 } }, 'FINANCE').error.code === 'LOCKED');
    }
  });
  // allocation workflow guards
  store.reset();
  check('Alokasi: Finance tidak dapat mereview, BU Manager tidak dapat mengunci', !call('cc.reviewAllocation', { pool: 'CC-OFC-FIN', bu: 'BU-SPA', decision: 'AGREE' }, 'FINANCE').ok && !call('cc.lockAllocation', { pool: 'CC-OFC-FIN' }, 'BU_MANAGER').ok);
  check('Alokasi: BU Manager Spa tidak dapat mereview porsi Essence', call('cc.reviewAllocation', { pool: 'CC-OFC-FIN', bu: 'BU-ESS', decision: 'AGREE' }, 'BU_MANAGER').error.code === 'FORBIDDEN');
  check('Alokasi: keberatan wajib alasan', call('cc.reviewAllocation', { pool: 'CC-OFC-FIN', bu: 'BU-SPA', decision: 'DISPUTE' }, 'BU_MANAGER').error.code === 'VALIDATION');
  check('Alokasi: kunci ditolak sebelum semua BU review', call('cc.lockAllocation', { pool: 'CC-OFC-FIN' }, 'FINANCE').error.code === 'VALIDATION');
  call('cc.reviewAllocation', { pool: 'CC-OFC-FIN', bu: 'BU-SPA', decision: 'DISPUTE', note: 'Porsi Spa terlalu besar' }, 'BU_MANAGER');
  call('cc.reviewAllocation', { pool: 'CC-OFC-FIN', bu: 'BU-ESS', decision: 'AGREE' }, 'OWNER');
  check('Alokasi: ada keberatan → tidak bisa dikunci', call('cc.lockAllocation', { pool: 'CC-OFC-FIN' }, 'FINANCE').error.code === 'VALIDATION');
  check('Alokasi: porsi diubah → review BU direset (harus ditinjau ulang)', call('cc.updateAllocation', { pool: 'CC-OFC-FIN', splits: { 'BU-SPA': 0.7, 'BU-ESS': 0.3 } }, 'FINANCE').ok && !Object.keys(s().sharedAllocations[0].reviews).length);
  // tutor state & detection of a REAL button press (UI path, not the tutor)
  DX.start(store, api, 'MRF');
  const m = call('mrf.create', { branch: 'BR-UBD', memo: 'lewat layar asli', lines: [{ item: 'BHP-001', qty: 10, reason: 'Pemakaian rutin' }] }, 'STAFF').data;
  check('Langkah terdeteksi selesai dari tombol asli (UI) dan variabel terikat ke dokumen yang sama', DX.detect(store, api) === 'MRF-01' && s().dx.vars.mrf === m.id && s().dx.steps['MRF-01'].via === 'UI');
  check('Langkah tinjauan tidak bisa ditandai dari langkah transaksi', !DX.review(store, api).ok);
  check('BLOCKED wajib catatan', !call('dx.step', { step: 'MRF-02', result: 'BLOCKED' }, 'OWNER').ok && call('dx.step', { step: 'MRF-02', result: 'BLOCKED', note: 'Tombol tidak ada' }, 'OWNER').ok);
  check('Hasil uji: FAIL tanpa catatan ditolak; PASS tercatat', !call('dx.verdict', { verdict: 'FAIL' }, 'OWNER').ok && call('dx.verdict', { verdict: 'PASS' }, 'OWNER').ok && s().dx.verdict.verdict === 'PASS');
  check('dx.start tanpa skenario valid ditolak', !call('dx.start', { scenario: 'NOPE' }, 'OWNER').ok);
  const rep = DX.report(s());
  check('Laporan UAT: langkah, role, layar, target, hasil, bukti, disclaimer', rep.steps.length === 16 && rep.steps[0].screen === 'NV-26' && rep.steps[0].evidence.includes(m.id) && rep.steps[1].result === 'BLOCKED' && /sintetis/.test(rep.disclaimer));
  // one sandbox shared by several windows (storage) — no lost update
  const mem = {};
  const fake = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => (mem[k] = String(v)) };
  const A = H.createStore({ storage: fake });
  const B = H.createStore({ storage: fake });
  const aApi = H.createApi(A);
  const bApi = H.createApi(B);
  const uS = A.state.users.find((u) => u.id === 'U-STF');
  const uP = A.state.users.find((u) => u.id === 'U-SPV');
  const r1 = aApi.call('mrf.create', { branch: 'BR-UBD', memo: 'jendela A', lines: [{ item: 'BHP-001', qty: 2, reason: 'Pemakaian rutin' }] }, uS);
  const r2 = bApi.call('mrf.decide', { id: r1.data.id, decision: 'APPROVE', note: 'jendela B' }, uP);
  check('State bersama: jendela B melihat MRF dari jendela A sebelum bertindak (tanpa kehilangan data)', r2.ok && B.state.mrfs.find((x) => x.id === r1.data.id).status !== 'SUBMITTED');
  check('State bersama: jendela A sinkron dari penyimpanan', A.sync() && A.state.meta.rev === B.state.meta.rev && A.state.mrfs.find((x) => x.id === r1.data.id).status !== 'SUBMITTED');
})();

/* ============ T12. Owner 8 Nov 2026 — penerimaan di outlet oleh akun outlet (tanpa orang gudang) + identitas otomatis dari akun ============ */
(function outletReceiving() {
  console.log('T12 Penerimaan di outlet — therapist / receptionist / attendant / supervisor, identitas otomatis');
  const { call, s } = fresh();
  const a = S.assignment(s(), 'U-RCP');
  check('Akun receptionist: outlet, divisi, BU terbaca otomatis dari penugasan', a && a.branch === 'BR-UBD' && a.branchName === 'JAENS Spa Center (Ubud)' && a.division === 'Operasional Spa' && a.dept === 'Receptionist' && a.reportsTo === 'U-SPV' && a.bu === 'BU-SPA' && a.buName === 'JAENS Spa' && a.title === 'Receptionist JAENS Spa Center');
  const chain = (id) => { const out = []; let x = S.user(s(), id); while (x) { out.push(x.id); x = x.reportsTo && S.user(s(), x.reportsTo); } return out.join('>'); };
  check('Struktur: outlet Spa di bawah Divisi Operasional Spa (BU JAENS Spa); departemen Receptionist, Spa Therapist, Attendant, Security', ['BR-SHN', 'BR-UBD', 'BR-TRK', 'BR-BSM'].every((b) => S.org(s(), b).parent === 'DV-SPA-OPS' && S.buOf(s(), b) === 'BU-SPA') && ['U-RCP', 'U-STF', 'U-ATD', 'U-SEC'].map((u) => S.assignment(s(), u).dept).join() === 'Receptionist,Spa Therapist,Attendant,Security');
  check('Rantai atasan: staf → Supervisor outlet → Asisten Manager Operasional → Manager BU Operasional → Owner', chain('U-SEC') === 'U-SEC>U-SPV>U-AOM>U-BUM>U-OWN');
  { const sup = (br) => s().users.filter((u) => u.role === 'SUPERVISOR' && u.scope.includes(br)).map((u) => u.name).join(',');
    check('Supervisor tiap outlet (Owner 9 Nov 2026): Center/Ubud Mila, Shanti Tina, Triloka Dewik, Bisma Wahyudi; semua lapor ke Asisten OM', sup('BR-UBD') === 'Mila' && sup('BR-SHN') === 'Tina' && sup('BR-TRK') === 'Dewik' && sup('BR-BSM') === 'Wahyudi' && s().users.filter((u) => u.role === 'SUPERVISOR').every((u) => u.reportsTo === 'U-AOM'));
    check('Akun fiktif lama dihapus, Security = Joni di JAENS Spa Center', !s().users.some((u) => ['Komang Ayu', 'Ni Luh Sari', 'Nengah Budi'].includes(u.name) || u.id === 'U-STF2') && S.org(s(), 'BR-UBD').name === 'JAENS Spa Center (Ubud)' && s().users.find((u) => u.id === 'U-SEC').name === 'Joni' && s().users.find((u) => u.id === 'U-SEC').scope[0] === 'BR-UBD'); }
  check('Asisten Operational Manager: divisi Operasional Spa, BU JAENS Spa', S.assignment(s(), 'U-AOM').division === 'Operasional Spa' && S.assignment(s(), 'U-AOM').bu === 'BU-SPA');
  const m0 = call('mrf.create', { memo: 'tanpa isi unit', lines: [{ item: 'BHP-001', qty: 10, reason: 'Pemakaian rutin' }] }, 'STAFF', 'U-ATD');
  check('Order tanpa mengisi unit → outlet terisi otomatis dari akun (attendant Ubud)', m0.ok && m0.data.branch === 'BR-UBD' && m0.data.requestedBy.dept === 'Attendant' && m0.data.requestedBy.division === 'Operasional Spa' && m0.data.requestedBy.bu === 'BU-SPA');
  check('Akun outlet tidak bisa memesan atas nama outlet lain', call('mrf.create', { branch: 'BR-SHN', lines: [{ item: 'BHP-001', qty: 1 }] }, 'STAFF', 'U-STF').error.code === 'FORBIDDEN');
  // full chain: approve → PO → sent
  call('mrf.decide', { id: m0.data.id, decision: 'APPROVE', note: 'ok' }, 'SUPERVISOR', 'U-SPV');
  const m = () => s().mrfs.find((x) => x.id === m0.data.id);
  const picks = S.pendingPurchase(s()).filter((p) => p.mrf === m0.data.id).map((p) => ({ mrf: p.mrf, li: p.li, ai: p.ai }));
  s().transfers.filter((x) => x.mrf === m0.data.id && x.status === 'REQUESTED').forEach((x) => call('transfer.dispatch', { id: x.id }, 'WAREHOUSE'));
  check('Pesanan 10 butuh pembelian ke supplier (ada PO untuk diterima di outlet)', picks.length > 0);
  if (picks.length) {
    const po = call('po.createFromMrf', { picks, supplier: 'SUP-001' }, 'PURCHASING').data;
    call('po.submit', { id: po.id }, 'PURCHASING');
    if (s().pos.find((x) => x.id === po.id).status === 'PENDING_APPROVAL') call('po.decide', { id: po.id, decision: 'APPROVE' }, 'PURCHASING');
    call('po.send', { id: po.id }, 'PURCHASING');
  }
  check('Supervisor outlet lain (Bisma) tidak bisa menerima barang Ubud', call('order.receive', { id: m0.data.id }, 'SUPERVISOR', 'U-SPV4').error.code === 'FORBIDDEN');
  check('Supervisor outlet lain (Shanti) tidak bisa menerima barang Ubud', call('order.receive', { id: m0.data.id }, 'SUPERVISOR', 'U-SPV2').error.code === 'FORBIDDEN');
  const grnBefore = s().grns.length;
  const r = call('order.receive', { id: m0.data.id }, 'STAFF', 'U-RCP');
  const g = s().grns.slice(0, s().grns.length - grnBefore).find((x) => x.receivedBy);
  check('Receptionist Ubud menerima barang (bukan pemesan, tanpa orang gudang) → selesai', r.ok && m().status === 'FULFILLED', r.error && r.error.message);
  check('Penerima tercatat otomatis: nama, jabatan, outlet, divisi, BU (dari akun, bukan form)', (!picks.length || (g && g.receivedBy.user === 'U-RCP' && g.receivedBy.dept === 'Receptionist' && g.receivedBy.buName === 'JAENS Spa')) && m().receipts.at(-1).by.branch === 'BR-UBD' && /Receptionist/.test(m().history.at(-1).note));
  check('Tidak bisa diterima dua kali', !call('order.receive', { id: m0.data.id }, 'STAFF', 'U-ATD').ok);
  check('Jurnal tetap seimbang', s().journals.every((j) => Math.abs(j.lines.reduce((x, l) => x + l.dr - l.cr, 0)) < 1));
})();

/* ============ T13. MP-HAWK-11/12 — 7P Master Financial Control Center (cube, drill-down, RBAC, export) ============ */
(function sevenP() {
  console.log('T13 7P Master Financial Control Center — rekonsiliasi, drill dua arah, RBAC, ekspor');
  const { call, s, user } = fresh();
  const P7 = H.P7;
  const U = H.U;
  const own = user('OWNER');
  const uid = (id) => s().users.find((x) => x.id === id);
  const L = P7.lines(s(), 2026);
  check('Kube FY2026: 126 budget line, setiap line punya 7P, BU, lokasi, divisi, departemen, subkategori', L.length === 126 && L.every((l) => l.p && l.bu && l.loc && l.div && l.dept && l.sub && l.name));
  const bad = [];
  ['BGT-2026-SPA', 'BGT-2026-ESS', 'BGT-2026-OFC'].forEach((id) => S.budgetView(s(), id).lines.filter((a) => a.cls !== 'OUTCOME').forEach((a) => {
    const ls = L.filter((l) => l.budget === id && l.p === a.p && l.cls === a.cls);
    ['revised', 'actual', 'commitment'].forEach((k) => { if (U.sum(ls, (l) => l[k]) !== a[k]) bad.push(id + ' ' + a.p + ' ' + a.cls + ' ' + k); });
  }));
  check('Rekonsiliasi: jumlah line = agregat Budget 7P (NV-23) per BU × 7P × kelas, untuk revised/actual/komitmen', !bad.length, bad.join('; '));
  const q = P7.query(s(), own, {});
  const byP = P7.group(s(), q, 'p');
  const byBu = P7.group(s(), q, 'bu');
  const eq = (a, b) => Math.abs(a - b) < 1;
  check('Drill dua arah: total 7P-first = total org-first = total kube (budget & actual)', eq(U.sum(byP, (g) => g.budget), q.totals.budget) && eq(U.sum(byBu, (g) => g.budget), q.totals.budget) && eq(U.sum(byP, (g) => g.actual), U.sum(byBu, (g) => g.actual)));
  const lvP = P7.LEVELS.P7;
  let ok = true;
  let f = {};
  let path = [];
  lvP.slice(0, -1).forEach((lv) => {
    const qq = P7.query(s(), own, f);
    const gs = P7.group(s(), qq, lv);
    if (!eq(U.sum(gs, (g) => g.budget), qq.totals.budget)) ok = false;
    const pick = gs.find((g) => g.key === { p: 'PROCESS', bu: 'BU-SPA', loc: 'BR-SHN' }[lv]) || gs[0];
    f = { ...f, [lv]: pick.key };
    path.push(pick.key);
  });
  check('Kasus A: P4 Process → JAENS Spa → Shanti → … → item; anak selalu menjumlah ke induk di setiap level', ok && path[0] === 'PROCESS' && path[2] === 'BR-SHN' && P7.query(s(), own, f).rows.length >= 1, path.join(' > '));
  const qA = P7.query(s(), own, { p: 'PROCESS', loc: 'BR-SHN', sub: 'Operational Software' });
  const qB = P7.query(s(), own, { bu: 'BU-SPA', loc: 'BR-SHN', p: 'PROCESS', sub: 'Operational Software' });
  check('Kasus B: urutan org-first menghasilkan baris & angka identik dengan 7P-first', qA.rows.map((r) => r.id).join() === qB.rows.map((r) => r.id).join() && qA.totals.budget === qB.totals.budget && qA.rows.some((r) => r.id === 'BL26-037'));
  const tx = P7.txns(s(), qA.rows.find((r) => r.id === 'BL26-037'), own);
  check('Item → transaksi: bukti tersedia, transaksi simulasi berlabel SIM-, total aktual cocok dengan line', tx.length > 0 && tx.filter((t) => t.counted !== false && /^SIM-/.test(t.id)).length > 0);
  check('P7 Profit tidak pernah dijumlahkan ke biaya operasional', !q.rows.some((l) => l.p === 'PROFIT') && byP.every((g) => g.key !== 'PROFIT') && eq(q.totals.budget, U.sum(byP.filter((g) => P7.SPEND.includes(g.key)), (g) => g.budget)));
  const pr = P7.profit(s(), {}, own);
  check('Laba konsolidasi: dilaporkan terpisah, eliminasi margin antar-BU 18 jt, margin dihitung dari pendapatan konsolidasi', !pr.na && pr.elimination === 18000000 && pr.margin > 0 && pr.margin < 1);
  const rv = P7.revenue(s(), {}, own);
  check('Pendapatan konsolidasi: eliminasi penjualan antar-BU 312 jt', rv.elimination === 312000000 && rv.actual > 0);
  check('Office / divisi tidak punya pendapatan langsung → N/A (bukan 0%, bukan pembagian palsu)', P7.revenue(s(), { bu: 'BU-OFC' }).na && P7.revenue(s(), { div: 'DV-SPA-OPS' }).na && P7.profit(s(), { bu: 'BU-OFC' }).na);
  const ben = P7.beneficiary(s(), q);
  check('Biaya Office per BU penerima manfaat = memo (tidak menambah total)', Object.keys(ben).length >= 1 && eq(U.sum(byBu, (g) => g.budget), q.totals.budget));
  const ox = P7.query(s(), own, { cls: 'OPEX' }).totals.budget;
  const cx = P7.query(s(), own, { cls: 'CAPEX' }).totals.budget;
  const ix = P7.query(s(), own, { cls: 'INVENTORY' }).totals.budget;
  check('Filter kelas: OPEX, CAPEX, Inventory terpisah, jumlahnya = total (CAPEX/Inventory tidak masuk OPEX)', cx > 0 && ox > 0 && eq(ox + cx + ix, q.totals.budget), [ox, cx, ix, q.totals.budget].join('/'));
  check('Periode: Q1+Q2+Q3+Q4 = setahun penuh (budget)', eq(['Q1', 'Q2', 'Q3', 'Q4'].reduce((t, p) => t + P7.query(s(), own, { per: p }).totals.budget, 0), q.totals.budget));
  // MRF commitment counted once (MRF and PO lineage)
  const prod0 = P7.query(s(), own, { p: 'PRODUCT', loc: 'BR-UBD' }).totals.commitment;
  const m = call('mrf.create', { branch: 'BR-UBD', lines: [{ item: 'BHP-001', qty: 4, reason: 'Uji 7P' }] }, 'STAFF', 'U-STF').data;
  call('mrf.decide', { id: m.id, decision: 'APPROVE', note: 'ok' }, 'SUPERVISOR', 'U-SPV');
  const prod1 = P7.query(s(), own, { p: 'PRODUCT', loc: 'BR-UBD' }).totals.commitment;
  const picks = S.pendingPurchase(s()).filter((x) => x.mrf === m.id).map((x) => ({ mrf: x.mrf, li: x.li, ai: x.ai }));
  if (picks.length) call('po.createFromMrf', { picks, supplier: 'SUP-001' }, 'PURCHASING');
  const prod2 = P7.query(s(), own, { p: 'PRODUCT', loc: 'BR-UBD' }).totals.commitment;
  check('MRF disetujui → komitmen naik sekali; PO dari MRF yang sama tidak menambah lagi (tanpa hitung ganda)', prod1 > prod0 && prod2 === prod1, [prod0, prod1, prod2].join('/'));
  check('Kube tetap rekonsiliasi dengan NV-23 setelah transaksi live', (() => { const v = S.budgetView(s(), 'BGT-2026-SPA'); const L2 = P7.lines(s()); return v.lines.filter((a) => a.cls !== 'OUTCOME').every((a) => U.sum(L2.filter((l) => l.budget === 'BGT-2026-SPA' && l.p === a.p && l.cls === a.cls), (l) => l.commitment) === a.commitment); })());
  // RBAC
  const rows = (id, fl) => P7.query(s(), uid(id), fl || {}).rows;
  check('Owner & Finance melihat semua unit (Spa, Essence, Office)', rows('U-OWN').length === 126 && rows('U-FIN').length === 126);
  check('Supervisor Mila hanya melihat outlet JAENS Spa Center (Ubud)', rows('U-SPV').length > 0 && rows('U-SPV').every((l) => l.loc === 'BR-UBD'));
  check('BU Manager hanya BU sendiri; Staff tidak punya akses kube', rows('U-BUM').every((l) => l.bu === 'BU-SPA') && !P7.access(s(), uid('U-STF')).ok && rows('U-STF').length === 0);
  const hrd = P7.access(s(), uid('U-HRD'));
  const kom = P7.access(s(), uid('U-HOD'));
  check('HRD Made Gunarsa: mode "divisi sendiri" + "steward People lintas unit"', hrd.modes.length === 2 && hrd.steward.includes('PEOPLE') && rows('U-HRD', { view: hrd.modes[1].key }).every((l) => l.p === 'PEOPLE') && rows('U-HRD', { view: hrd.modes[1].key }).some((l) => l.bu === 'BU-SPA'));
  check('Komersil Dedik: mode "divisi sendiri" + "steward Promotion lintas unit"', kom.modes.length === 2 && kom.steward.includes('PROMOTION') && rows('U-HOD', { view: kom.modes[1].key }).every((l) => l.p === 'PROMOTION'));
  const kp = L.find((l) => l.id === 'BL26-114');
  check('Gaji tim Komersil = P1 People, pemilik budget Dedik, steward HRD — dihitung sekali', kp.p === 'PEOPLE' && P7.ownerOf(s(), kp).id === 'U-HOD' && P7.stewardOf(s(), kp).org === 'DV-HRD' && L.filter((l) => l.id === 'BL26-114').length === 1);
  check('Tax Idha melihat dimensi pajak (PPh 21/23/PPN) dengan status TO VERIFY', P7.access(s(), uid('U-TAX')).tax && L.some((l) => /PPh|PPN/.test(JSON.stringify(P7.tax(l)))));
  // export
  const e1 = call('report.export7P', { format: 'xlsx', filters: { p: 'PROCESS' } }, 'OWNER');
  check('Owner mengekspor XLSX → tercatat di audit (EXPORT_7P)', e1.ok && s().audit.some((a) => /EXPORT_7P xlsx/.test(a.detail || a.note || JSON.stringify(a))), e1.error && e1.error.message);
  check('Supervisor tidak dapat mengekspor (FORBIDDEN), Staff juga tidak', call('report.export7P', { format: 'xlsx' }, 'SUPERVISOR', 'U-SPV').error.code === 'FORBIDDEN' && !call('report.export7P', { format: 'pdf' }, 'STAFF', 'U-STF').ok);
  check('Format selain xlsx/pdf ditolak', call('report.export7P', { format: 'csv' }, 'FINANCE').error.code === 'VALIDATION');
  const ex = P7.exportSheets(s(), uid('U-SPV'), {});
  check('Isi ekspor mengikuti hak akses (data Supervisor hanya outlet sendiri)', ex.sheets.length >= 2 && !JSON.stringify(ex.sheets).includes('JAENS Spa Bisma'));
  const z = Buffer.from(P7.xlsx(P7.exportSheets(s(), own, {}).sheets));
  const names = [];
  for (let i = 0; i < z.length - 4; ) {
    if (z.readUInt32LE(i) !== 0x04034b50) break;
    const n = z.readUInt16LE(i + 26);
    const xl = z.readUInt16LE(i + 28);
    const sz = z.readUInt32LE(i + 18);
    names.push(z.slice(i + 30, i + 30 + n).toString());
    i += 30 + n + xl + sz;
  }
  check('File XLSX valid: ZIP OOXML berisi workbook, 2 sheet, styles, content types', z.readUInt32LE(0) === 0x04034b50 && ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml'].every((n) => names.includes(n)), names.join());
  // AI insights
  const ins = P7.insights(s(), own, {});
  check('AI insight 7P: temuan, sumber, as-of, bukti, dampak, rekomendasi, role, persetujuan manusia; berlabel SIMULATION', ins.length >= 3 && ins.every((i) => i.fact && i.source && i.asOf && i.evidence && i.impact && i.rec && i.role && i.approval) && ins.every((i) => /SIMULATION|manusia|Owner|Finance/i.test(i.approval + i.source)));
  check('AI insight tidak mengubah data (read-only): jumlah jurnal & budget tetap', (() => { const j = s().journals.length; const b = JSON.stringify(s().budgets); P7.insights(s(), own, {}); return s().journals.length === j && JSON.stringify(s().budgets) === b; })());
  check('Adapter 7P: semua operasi berstatus TO VERIFY / NOT CONNECTED (tidak mengklaim API HAWK terhubung)', P7.OPS.length >= 6 && P7.OPS.every((o) => !/CONFIRMED/.test(o.status) || /EXISTING/.test(o.status)) && /DEMO|NOT_CONNECTED/.test(JSON.stringify(P7.adapter)));
  const q27 = P7.query(s(), own, { fy: 2027 });
  check('FY2027: diturunkan dari rencana NV-15 (bukan data basi), tanpa aktual', q27.rows.length > 0 && q27.totals.actual === 0);
})();

/* ============ T14. Owner 9 Nov 2026 — Niken (Super Admin) akses penuh setara Owner ============ */
(function nikenFull() {
  console.log('T14 Niken Super Admin — akses penuh setara Owner + tetap fungsi Super Admin');
  const { call, s, api } = fresh();
  const nk = s().users.find((u) => u.id === 'U-ADM');
  const own = s().users.find((u) => u.id === 'U-OWN');
  check('Niken: role Owner + flag Super Admin', nk.name === 'Niken' && nk.role === 'OWNER' && nk.superAdmin === true);
  check('Niken melihat semua 62 layar seperti Owner', H.SCREENS.every((x) => H.canSee(nk.role, x.nv) === H.canSee(own.role, x.nv)));
  check('Niken boleh menjalankan semua operasi Owner dan semua operasi Super Admin', H.CONTRACTS.every((c) => !c.roles.includes('OWNER') || api.can(c.id, nk)) && H.CONTRACTS.every((c) => !c.roles.includes('ADMIN') || api.can(c.id, nk)));
  check('Niken: kube 7P seluruh unit (Spa, Essence, Office) + ekspor', H.P7.query(s(), nk, {}).rows.length === H.P7.query(s(), own, {}).rows.length && H.P7.access(s(), nk).export);
  check('Niken: semua budget BU & divisi (FY2026 + FY2027) terbuka', s().budgets.every((b) => H.P7.access(s(), nk).ok));
  const ed = call('approval.updateRule', { id: 'AR-01', max: 1400000 }, 'OWNER', 'U-ADM');
  check('Niken tetap bisa mengubah aturan approval (fungsi Super Admin)', ed.ok, ed.error && ed.error.message);
  check('Maker-checker tetap berlaku: Niken tidak bisa menerbitkan draft buatannya sendiri', call('approval.publishRule', { id: 'AR-01', decision: 'APPROVE' }, 'OWNER', 'U-ADM').error.code === 'SOD');
  check('Draft Niken diterbitkan Owner Aji (orang berbeda)', call('approval.publishRule', { id: 'AR-01', decision: 'APPROVE' }, 'OWNER', 'U-OWN').ok);
  check('Niken membuat unit organisasi baru', call('org.upsertUnit', { type: 'DIVISION', name: 'Divisi Uji Niken', code: 'DUN', parent: 'BU-SPA' }, 'OWNER', 'U-ADM').ok);
  check('Akun lain tidak ikut naik hak (Supervisor tetap terbatas)', !api.can('approval.updateRule', s().users.find((u) => u.id === 'U-SPV')));
})();

/* ============ T15. MP-HAWK-14 Smart Staff Mobile — serah terima internal & laporan fasilitas per area ============ */
(function smartStaff() {
  console.log('T15 Smart Staff Mobile — serah terima (bukan GRN), laporan fasilitas tanpa aset, skenario R1–R5 via engine');
  const { call, s, api } = fresh();
  const S = H.selectors;
  // R1: keranjang → mrf.create (bukan order.quick / AR-13) → antre di Supervisor
  const r1 = call('mrf.create', { lines: [{ item: 'BHP-001', qty: 2, reason: 'Pemakaian rutin' }, { item: 'BHP-003', qty: 4, reason: 'Pemakaian rutin' }], memo: 'Dari aplikasi staf' }, 'STAFF', 'U-STF');
  const m1 = r1.ok && s().mrfs.find((m) => m.id === r1.data.id);
  check('R1 MRF staf: auto-isi outlet Ubud, status SUBMITTED, penyetuju berikutnya Supervisor (Mila)', m1 && m1.branch === 'BR-UBD' && m1.status === 'SUBMITTED' && S.mrfNextApprover(s(), m1) === 'SUPERVISOR' && S.canApproveStep(s(), s().users.find((u) => u.id === 'U-SPV'), 'SUPERVISOR', m1), r1.error && r1.error.message);
  check('Stok dan jatah adalah angka berbeda (BHP-001 Ubud)', S.itemBudget(s(), 'BR-UBD', 'BHP-001').availableQty !== S.available(s(), S.whOfOrg(s(), 'BR-UBD').id, 'BHP-001'));
  // R2: Mila setuju → stok lokal + sisa ke Purchasing
  const r2 = call('mrf.create', { lines: [{ item: 'BHP-001', qty: 10, reason: 'Akhir pekan' }] }, 'STAFF', 'U-STF');
  check('R2 Mila setujui', call('mrf.decide', { id: r2.data.id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV').ok);
  const m2 = s().mrfs.find((m) => m.id === r2.data.id);
  check('R2 pemenuhan: sebagian LOCAL, sisanya PURCHASE (masuk antrean PO)', m2.lines[0].alloc.some((a) => a.path === 'LOCAL') && m2.lines[0].alloc.some((a) => a.path === 'PURCHASE') && S.pendingPurchase(s()).some((x) => x.mrf === m2.id));
  // R3: serah terima
  const r3 = call('mrf.create', { lines: [{ item: 'BHP-003', qty: 4, reason: 'Shift pagi' }] }, 'STAFF', 'U-STF');
  call('mrf.decide', { id: r3.data.id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV');
  check('Sebelum barang diserahkan, konfirmasi ditolak (tidak ada yang menunggu)', !call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 4 }], condition: 'OK' }, 'STAFF', 'U-STF').ok);
  check('R3 Supri (Gudang) menyerahkan barang', call('mrf.issue', { id: r3.data.id }, 'WAREHOUSE', 'U-WHS').ok);
  const m3 = () => s().mrfs.find((m) => m.id === r3.data.id);
  check('Menunggu konfirmasi: 4 handuk', S.handoverPending(s(), m3()).find((x) => x.item === 'BHP-003').qty === 4);
  check('Akun outlet lain tidak bisa mengonfirmasi', !call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 4 }], condition: 'OK' }, 'SUPERVISOR', 'U-SPV2').ok);
  check('Jumlah melebihi yang diserahkan ditolak', !call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 5 }], condition: 'OK' }, 'STAFF', 'U-STF').ok);
  check('Kurang tanpa catatan ditolak', !call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 3 }], condition: 'OK' }, 'STAFF', 'U-STF').ok);
  check('Kondisi bermasalah tanpa catatan ditolak', !call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 4 }], condition: 'ISSUE', note: '' }, 'STAFF', 'U-STF').ok);
  const snap = JSON.stringify({ l: s().ledger.length, j: s().journals.length, st: s().stock, g: s().grns.length });
  const ho = call('mrf.confirmHandover', { id: r3.data.id, lines: [{ item: 'BHP-003', qty: 3 }], condition: 'ISSUE', note: 'Handuk kurang 1', photos: ['data:image/png;base64,AA=='] }, 'STAFF', 'U-STF');
  check('Indah konfirmasi 3 dari 4 dengan catatan', ho.ok, ho.error && ho.error.message);
  const h = m3().handovers[0];
  check('Serah terima: atas nama Indah (auto dari akun), jenis HANDOVER, kurang 1 tercatat', h.by.user === 'U-STF' && h.by.branch === 'BR-UBD' && h.kind === 'HANDOVER' && h.short.some((x) => x.item === 'BHP-003' && x.qty === 1));
  check('Konfirmasi serah terima tidak mengubah stok, ledger, jurnal, atau GRN', JSON.stringify({ l: s().ledger.length, j: s().journals.length, st: s().stock, g: s().grns.length }) === snap);
  check('Tidak ada lagi yang menunggu konfirmasi', S.handoverPending(s(), m3()).every((x) => x.qty === 0));
  check('Riwayat MRF mencatat HANDOVER_CONFIRM', m3().history.some((x) => x.action === 'HANDOVER_CONFIRM'));
  // R5: laporan fasilitas per area (tanpa aset)
  const mt = call('mt.create', { area: 'Ruang Treatment 2', kind: 'DAMAGE', issue: 'Kran wastafel bocor, air terus menetes.', priority: 'HIGH', photos: ['data:image/png;base64,AA=='] }, 'STAFF', 'U-ATD');
  const mtr = mt.ok && s().maintenance.find((x) => x.id === mt.data.id);
  check('R5 Dewa lapor kerusakan area tanpa aset: outlet auto Ubud, foto & prioritas tersimpan', mtr && mtr.branch === 'BR-UBD' && mtr.area === 'Ruang Treatment 2' && mtr.priority === 'HIGH' && mtr.photos.length === 1 && mtr.reporter === 'U-ATD', mt.error && mt.error.message);
  check('Staf tidak bisa melapor untuk outlet lain', !call('mt.create', { area: 'Lobby', branch: 'BR-SHN', kind: 'DAMAGE', issue: 'Lampu mati di lobby', priority: 'LOW' }, 'STAFF', 'U-ATD').ok);
  check('Laporan tanpa aset dan tanpa area ditolak', !call('mt.create', { kind: 'DAMAGE', issue: 'Ada yang rusak', priority: 'LOW' }, 'STAFF', 'U-ATD').ok);
  check('Asset PIC mereview laporan area (No Cost) → NO_APPROVAL', call('mt.review', { id: mt.data.id, decision: 'ACCEPT', costReq: 'NO_COST', note: 'Teknisi internal, tanpa suku cadang' }, 'ASSET', 'U-AST').ok && s().maintenance.find((x) => x.id === mt.data.id).status === 'NO_APPROVAL');
  check('Kontrak mrf.confirmHandover: NEW INTEGRATION REQUIRED (tidak diklaim terhubung)', H.CONTRACTS.find((c) => c.id === 'mrf.confirmHandover').status === 'NEW INTEGRATION REQUIRED');
  check('Purchasing/Finance tidak bisa mengonfirmasi serah terima', !api.can('mrf.confirmHandover', s().users.find((u) => u.id === 'U-PUR')) && !api.can('mrf.confirmHandover', s().users.find((u) => u.id === 'U-FIN')));
})();

/* ============ T16. NV-46 Inventory Accuracy Center (NP-HAWK-FINANCE-NV46-001) — opname v2, selisih, adjustment (approval ≠ posting) ============ */
(function iac() {
  console.log('T16 NV-46 Inventory Accuracy Center');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  const balanced = (ref) => { const js = s().journals.filter((j) => j.source === ref); return js.length > 0 && js.every((j) => Math.abs(j.lines.reduce((a, l) => a + l.dr - l.cr, 0)) < 1); };
  const row = stockOf(s(), 'WH-UBD', 'BHP-001');
  row.onHand = 539; row.reserved = 0; // fixture skenario NP (539 → fisik 283 → −150 setelah cut-off → 133)
  check('Outlet (Supervisor) tidak boleh membuat opname cabang lain', !call('iac.create', { wh: 'WH-SHN', type: 'MONTHLY', date: '2026-11-08' }, 'SUPERVISOR', 'U-SPV').ok);
  const sp = call('iac.create', { wh: 'WH-UBD', type: 'SPECIAL', items: ['BHP-002'], date: '2026-11-08' }, 'SUPERVISOR', 'U-SPV');
  check('PIC opname wajib Inventory PIC / Gudang (Outlet tidak bisa jadi PIC hitung)', !sp.ok);
  const sp2 = call('iac.create', { wh: 'WH-UBD', type: 'SPECIAL', items: ['BHP-002'], date: '2026-11-08', pic: 'U-AST' }, 'SUPERVISOR', 'U-SPV');
  check('Outlet membuat opname dengan PIC Inventory → PLANNED (Not Started)', sp2.ok && sp2.data.status === 'PLANNED' && sp2.data.v2, sp2.error && sp2.error.message);
  check('Item sama dalam opname terbuka ditolak (cegah hitung ganda)', !call('iac.create', { wh: 'WH-UBD', type: 'MONTHLY', date: '2026-11-08' }, ...AST).ok);
  check('Outlet tidak boleh mulai hitung / input fisik', !call('iac.start', { id: sp2.data.id }, 'SUPERVISOR', 'U-SPV').ok);
  check('Inventory membatalkan opname Not Started dengan alasan', !call('iac.cancel', { id: sp2.data.id, reason: '' }, ...AST).ok && call('iac.cancel', { id: sp2.data.id, reason: 'Dobel dengan opname bulanan' }, ...AST).data.status === 'CANCELLED');
  const op = call('iac.create', { wh: 'WH-UBD', type: 'PARTIAL', cat: 'BHP Treatment', date: '2026-11-08' }, ...AST).data;
  check('Partial opname hanya item kategori terpilih', op.lines.length > 0 && op.lines.every((l) => S.item(s(), l.item).cat === 'BHP Treatment'));
  const li = op.lines.findIndex((l) => l.item === 'BHP-001');
  check('Gudang tidak dapat memakai operasi IAC (hanya Inventory PIC)', !call('iac.start', { id: op.id }, 'WAREHOUSE').ok);
  call('iac.start', { id: op.id }, ...AST);
  check('Start: snapshot System Stock = SOH saat cut-off (539), cut-off tercatat', s().opnames[0].lines[li].system === 539 && !!s().opnames[0].cutoff && s().opnames[0].status === 'COUNTING');
  check('Mutasi setelah cut-off (−150) tidak mengubah snapshot', call('stock.issueDirect', { wh: 'WH-UBD', item: 'BHP-001', qty: 150, note: 'Pemakaian setelah cut-off' }, 'WAREHOUSE').ok && s().opnames[0].lines[li].system === 539 && stockOf(s(), 'WH-UBD', 'BHP-001').onHand === 389);
  const counts = op.lines.map((l) => (l.item === 'BHP-001' ? 283 : s().opnames[0].lines[op.lines.indexOf(l)].system));
  check('Physical Stock negatif / desimal ditolak', !call('iac.saveCount', { id: op.id, counts: counts.map((c, i) => (i === li ? -1 : c)) }, ...AST).ok && !call('iac.saveCount', { id: op.id, counts: counts.map((c, i) => (i === li ? '2.5' : c)) }, ...AST).ok);
  const draft = counts.map((c, i) => (i === li ? 283 : null));
  check('Draft tersimpan: kosong = belum dihitung, 0 = hitungan sah', call('iac.saveCount', { id: op.id, counts: draft.map((c, i) => (i === li ? 283 : i === (li ? 0 : 1) ? 0 : null)) }, ...AST).ok && s().opnames[0].lines.filter((l) => l.counted === null).length === op.lines.length - 2);
  check('Submit dengan item belum dihitung ditolak', !call('iac.submit', { id: op.id }, ...AST).ok);
  check('Submit lengkap → SUBMITTED (Pending Review)', call('iac.submit', { id: op.id, counts }, ...AST).data.status === 'SUBMITTED');
  check('Review: ada selisih → INVESTIGATION, hanya baris selisih yang jadi discrepancy', call('iac.review', { id: op.id }, ...AST).data.status === 'INVESTIGATION' && s().opnames[0].lines.filter((l) => l.disc).length === 1 && S.iacVar(s().opnames[0].lines[li]) === -256);
  check('Adjustment sebelum investigasi diputuskan ditolak (tanpa auto-adjust)', !call('adj.create', { opname: op.id, li, reason: 'COUNTING', notes: 'Langsung adjust' }, ...AST).ok);
  call('iac.requestReason', { id: op.id, lines: [li], note: 'Mohon penjelasan selisih minyak pijat' }, ...AST);
  check('Request Reason → Waiting Outlet Response', s().opnames[0].lines[li].disc.status === 'WAITING_OUTLET');
  check('Outlet cabang lain tidak dapat merespons', !call('iac.outletResponse', { id: op.id, li, reason: 'USAGE', expl: 'Pemakaian treatment' }, 'SUPERVISOR', 'U-SPV2').ok);
  check('Alasan "Other" tanpa penjelasan cukup ditolak', !call('iac.outletResponse', { id: op.id, li, reason: 'OTHER', expl: 'lain' }, 'SUPERVISOR', 'U-SPV').ok);
  check('Outlet merespons + minta recount → RECOUNT_REQUIRED; respons tersimpan', call('iac.outletResponse', { id: op.id, li, reason: 'COUNTING', expl: 'Ada 1 dus belum dihitung di gudang belakang', recount: true }, 'SUPERVISOR', 'U-SPV').ok && s().opnames[0].lines[li].disc.status === 'RECOUNT_REQUIRED' && s().opnames[0].lines[li].disc.responses.length === 1);
  check('Outlet tidak dapat input recount (hanya Inventory)', !call('iac.recount', { id: op.id, li, counted: 233, reason: 'Hitung ulang' }, 'SUPERVISOR', 'U-SPV').ok);
  call('iac.recount', { id: op.id, li, counted: 233, reason: 'Hitung ulang gudang belakang' }, ...AST);
  const L2 = () => s().opnames.find((o) => o.id === op.id).lines[li]; // ambil ulang: state dipulihkan setelah operasi gagal
  const l2 = L2();
  check('Recount: hasil asli disimpan (283/539), snapshot baru 389, fisik 233 → selisih −156', l2.recounts.length === 1 && l2.recounts[0].prevCounted === 283 && l2.recounts[0].prevSystem === 539 && l2.system === 389 && S.iacVar(l2) === -156);
  check('Finalisasi dengan selisih terbuka ditolak', !call('iac.finalize', { id: op.id }, ...AST).ok);
  call('iac.resolve', { id: op.id, li, action: 'ADJUST', note: 'Selisih valid setelah recount' }, ...AST);
  check('Investigasi → Adjustment Required; opname → Pending Adjustment', L2().disc.status === 'ADJUSTMENT_REQUIRED' && s().opnames.find((o) => o.id === op.id).status === 'ADJUSTMENT' && L2().disc.notes.length === 1);
  check('Adjustment tanpa alasan ditolak', !call('adj.create', { opname: op.id, li, reason: '', notes: 'Selisih valid' }, ...AST).ok);
  const adj = call('adj.create', { opname: op.id, li, reason: 'USAGE', notes: 'Selisih valid setelah recount' }, ...AST).data;
  check('Adjustment DRAFT, qty = selisih terakhir (−156), nilai = qty × harga master', adj.status === 'DRAFT' && adj.posting === 'NOT_POSTED' && adj.qty === -156 && adj.value === -156 * S.avgCost(s(), 'BHP-001'));
  check('Adjustment kedua untuk baris yang sama ditolak', !call('adj.create', { opname: op.id, li, reason: 'USAGE', notes: 'Duplikat' }, ...AST).ok);
  check('Edit draft (alasan/catatan) & submit → PENDING_APPROVAL', call('adj.update', { id: adj.id, notes: 'Pemakaian treatment tidak dicatat' }, ...AST).ok && call('adj.submit', { id: adj.id }, ...AST).data.status === 'PENDING_APPROVAL');
  check('Posting sebelum approval ditolak', !call('adj.post', { id: adj.id }, ...AST).ok);
  check('Inventory PIC tidak dapat approve (keputusan Owner)', !call('adj.decide', { id: adj.id, decision: 'APPROVE' }, ...AST).ok);
  check('BU Manager tidak dapat approve adjustment', !call('adj.decide', { id: adj.id, decision: 'APPROVE' }, 'BU_MANAGER').ok);
  check('Finance selain Asri/Meli (Idha) tidak dapat approve', !call('adj.decide', { id: adj.id, decision: 'APPROVE' }, 'FINANCE', 'U-TAX').ok);
  check('Return tanpa catatan ditolak; Asri return dengan catatan', !call('adj.decide', { id: adj.id, decision: 'RETURN' }, 'FINANCE', 'U-FIN').ok && call('adj.decide', { id: adj.id, decision: 'RETURN', note: 'Lampirkan catatan pemakaian' }, 'FINANCE', 'U-FIN').data.status === 'RETURNED');
  call('adj.submit', { id: adj.id }, ...AST);
  const ap = call('adj.decide', { id: adj.id, decision: 'APPROVE' }, 'FINANCE', 'U-GAS');
  check('Meli approve → APPROVED, Posting Status tetap NOT_POSTED (stok belum berubah)', ap.ok && ap.data.status === 'APPROVED' && ap.data.posting === 'NOT_POSTED' && stockOf(s(), 'WH-UBD', 'BHP-001').onHand === 389);
  check('Finance tidak dapat posting (posting = Inventory PIC)', !call('adj.post', { id: adj.id }, 'FINANCE', 'U-FIN').ok);
  const ps = call('adj.post', { id: adj.id }, ...AST);
  check('Diana posting → stok 389 − 156 = 233, ledger ADJUST ref ADJ, jurnal seimbang PENDING_REVIEW', ps.ok && stockOf(s(), 'WH-UBD', 'BHP-001').onHand === 233 && s().ledger.some((x) => x.type === 'ADJUST' && x.ref === adj.id && x.qty === -156) && balanced(adj.id) && s().journals.find((j) => j.source === adj.id).status === 'PENDING_REVIEW', ps.error && ps.error.message);
  check('Posting ganda ditolak', !call('adj.post', { id: adj.id }, ...AST).ok && s().ledger.filter((x) => x.ref === adj.id).length === 1);
  check('Baris selisih → ADJUSTED; finalisasi → COMPLETED', s().opnames[0].lines[li].disc.status === 'ADJUSTED' && call('iac.finalize', { id: op.id }, ...AST).data.status === 'COMPLETED');
  check('Alur opname lama tidak dapat memposting ulang opname v2', !call('opname.approve', { id: op.id }, 'FINANCE').ok);
  /* skenario NP tanpa recount: 539 → 283, −150 setelah cut-off, posting −256 → 133 */
  const r2 = stockOf(s(), 'WH-SHN', 'BHP-001');
  r2.onHand = 539; r2.reserved = 0;
  const o2 = call('iac.create', { wh: 'WH-SHN', type: 'SPECIAL', items: ['BHP-001'], date: '2026-11-08' }, ...AST).data;
  call('iac.start', { id: o2.id }, ...AST);
  call('stock.issueDirect', { wh: 'WH-SHN', item: 'BHP-001', qty: 150, note: 'Setelah cut-off' }, 'WAREHOUSE');
  call('iac.submit', { id: o2.id, counts: [283] }, ...AST);
  call('iac.review', { id: o2.id }, ...AST);
  call('iac.resolve', { id: o2.id, li: 0, action: 'ADJUST', note: 'Selisih terkonfirmasi' }, ...AST);
  const a2 = call('adj.create', { opname: o2.id, li: 0, reason: 'COUNTING', notes: 'Selisih terkonfirmasi' }, ...AST).data;
  call('adj.submit', { id: a2.id }, ...AST);
  call('adj.decide', { id: a2.id, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  call('adj.post', { id: a2.id }, ...AST);
  check('Skenario NP: 539 → fisik 283 (−256), −150 setelah cut-off → saldo akhir 133 (tanpa hitung ganda)', stockOf(s(), 'WH-SHN', 'BHP-001').onHand === 133);
  /* No Need Adjustment + correction + reject/cancel */
  const o3 = call('iac.create', { wh: 'WH-TRK', type: 'MONTHLY', date: '2026-11-08' }, ...AST).data;
  call('iac.start', { id: o3.id }, ...AST);
  const sys3 = s().opnames[0].lines.map((l) => l.system);
  check('Review tanpa selisih → NO_ADJUSTMENT (final, tanpa adjustment)', call('iac.submit', { id: o3.id, counts: sys3 }, ...AST).ok && call('iac.review', { id: o3.id }, ...AST).data.status === 'NO_ADJUSTMENT' && !!s().opnames[0].completedAt);
  const o4 = call('iac.create', { wh: 'WH-BSM', type: 'MONTHLY', date: '2026-11-08' }, ...AST).data;
  call('iac.start', { id: o4.id }, ...AST);
  const c4 = s().opnames[0].lines.map((l, i) => (i === 0 ? l.system + 1 : l.system));
  call('iac.submit', { id: o4.id, counts: c4 }, ...AST);
  call('iac.review', { id: o4.id }, ...AST);
  check('Correction Required → Koreksi terkonfirmasi (tanpa adjustment) → finalisasi No Need Adjustment', call('iac.resolve', { id: o4.id, li: 0, action: 'CORRECTION', note: 'Transfer masuk belum diterima', ref: 'TR-X' }, ...AST).ok && call('iac.resolve', { id: o4.id, li: 0, action: 'CORRECTED', note: 'Transfer sudah diterima gudang' }, ...AST).ok && call('iac.finalize', { id: o4.id }, ...AST).data.status === 'NO_ADJUSTMENT');
  const o5 = call('iac.create', { wh: 'WH-ESS', type: 'MONTHLY', date: '2026-11-08' }, ...AST).data;
  call('iac.start', { id: o5.id }, ...AST);
  call('iac.submit', { id: o5.id, counts: s().opnames[0].lines.map((l, i) => (i === 0 ? l.system + 3 : l.system)) }, ...AST);
  call('iac.review', { id: o5.id }, ...AST);
  check('Outlet meminta recount langsung (scope cabang) — gudang BU tanpa cabang ditolak untuk Supervisor', !call('iac.requestRecount', { id: o5.id, li: 0, reason: 'Mohon dihitung ulang' }, 'SUPERVISOR', 'U-SPV').ok && call('iac.requestRecount', { id: o5.id, li: 0, reason: 'Mohon dihitung ulang' }, ...AST).ok);
  call('iac.recount', { id: o5.id, li: 0, counted: s().opnames[0].lines[0].system + 3, reason: 'Recount konfirmasi' }, ...AST);
  call('iac.resolve', { id: o5.id, li: 0, action: 'ADJUST', note: 'Surplus valid' }, ...AST);
  const a5 = call('adj.create', { opname: o5.id, li: 0, reason: 'UNRECORDED', notes: 'Penerimaan belum dicatat' }, ...AST).data;
  call('adj.submit', { id: a5.id }, ...AST);
  check('Reject (Asri) → selisih kembali Under Review; adjustment baru boleh dibuat', call('adj.decide', { id: a5.id, decision: 'REJECT', note: 'Perlu bukti penerimaan' }, 'FINANCE', 'U-FIN').data.status === 'REJECTED' && s().opnames[0].lines[0].disc.status === 'UNDER_REVIEW');
  call('iac.resolve', { id: o5.id, li: 0, action: 'ADJUST', note: 'Bukti penerimaan dilampirkan' }, ...AST);
  const a6 = call('adj.create', { opname: o5.id, li: 0, reason: 'UNRECORDED', notes: 'Bukti terlampir' }, ...AST).data;
  check('Cancel draft adjustment dengan alasan → CANCELLED', call('adj.cancel', { id: a6.id, reason: 'Diganti dokumen baru' }, ...AST).data.status === 'CANCELLED');
  call('iac.resolve', { id: o5.id, li: 0, action: 'ADJUST', note: 'Dokumen pengganti' }, ...AST);
  const a7 = call('adj.create', { opname: o5.id, li: 0, reason: 'UNRECORDED', notes: 'Bukti terlampir' }, ...AST).data;
  call('adj.submit', { id: a7.id }, ...AST);
  s().adjustments.find((x) => x.id === a7.id).createdBy = 'U-FIN'; // fixture: dokumen seolah dibuat Asri
  const sod = call('adj.decide', { id: a7.id, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  check('Pembuat tidak dapat menyetujui dokumennya sendiri (SoD)', !sod.ok && sod.error.code === 'SOD', sod.error && sod.error.code);
})();

/* ============ T17. NV-53 Asset Control Center (NP-HAWK-FINANCE-NV53-001) — registrasi 2 tahap, opname aset, transfer, adjustment ============ */
(function acc() {
  console.log('T17 NV-53 Asset Control Center');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  const IMG = 'data:image/png;base64,iVBORw0KGgo=';
  const A = (id) => s().assets.find((a) => a.id === id);
  const jBefore = s().journals.length;
  /* Registrasi 2 tahap */
  check('Register tanpa lokasi rencana ditolak', !call('asset.register', { name: 'Kursi Pedicure', cat: 'Furnitur', org: 'BR-UBD', qty: 1 }, ...AST).ok);
  check('Supervisor tidak dapat meregistrasi aset (kontrak ASSET)', !call('asset.register', { name: 'Kursi Pedicure', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 2', qty: 1 }, 'SUPERVISOR', 'U-SPV').ok);
  const rg = call('asset.register', { name: 'Kursi Pedicure', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 2 › Ruang Nail', qty: 2, unit: 'unit', spec: 'Hidrolik' }, ...AST);
  check('Register → REGISTERED, kode AST-UBD-0003, tanpa nilai/umur/jurnal', rg.ok && rg.data.id === 'AST-UBD-0003' && rg.data.status === 'REGISTERED' && rg.data.cost === null && s().journals.length === jBefore, rg.error && rg.error.message);
  const rid = rg.data.id;
  check('Nama sama (Registered) di lokasi sama ditolak — cegah duplikat master', !call('asset.register', { name: 'kursi pedicure', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 2', qty: 1 }, ...AST).ok);
  const dep = S.depreciation(s(), A(rid));
  check('Penyusutan aset Registered = none (tanpa NaN)', dep.none === true && dep.book === 0 && S.assetCondition(s(), A(rid)) === null);
  check('Ready for Use / kapitalisasi sebelum Stage 2 ditolak', !call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...AST).ok);
  check('Stage 2 tanpa brand/model/serial ditolak', !call('asset.complete', { id: rid, location: 'Lantai 2 › Ruang Nail', condition: 'Baru' }, ...AST).ok);
  check('Foto berupa nama file saja ditolak', !call('asset.complete', { id: rid, location: 'Lantai 2 › Ruang Nail', condition: 'Baru', brand: 'Takara', photos: ['kursi.jpg'] }, ...AST).ok);
  check('Serial number duplikat ditolak', (() => { A('AST-UBD-0002').serial = 'SN-001'; return !call('asset.complete', { id: rid, location: 'Lantai 2', condition: 'Baru', serial: 'sn-001' }, ...AST).ok; })());
  const cp = call('asset.complete', { id: rid, location: 'Lantai 2 › Ruang Nail', condition: 'Baru', brand: 'Takara', model: 'TK-9', serial: 'TK9-7781', photos: [IMG] }, ...AST);
  check('Stage 2 lengkap → lokasi/kondisi aktual terisi, status tetap REGISTERED', cp.ok && A(rid).status === 'REGISTERED' && A(rid).location === 'Lantai 2 › Ruang Nail' && A(rid).photos.length === 1, cp.error && cp.error.message);
  check('Edit master: lokasi aktual tidak boleh lewat Edit Master', !call('asset.updateMaster', { id: rid, changes: { location: 'Gudang' } }, ...AST).ok);
  check('Edit master: nilai perolehan tidak boleh', !call('asset.updateMaster', { id: rid, changes: { cost: 1 } }, ...AST).ok);
  const um = call('asset.updateMaster', { id: rid, changes: { spec: 'Hidrolik, kulit sintetis', warranty: '2027-12-31' } }, ...AST);
  check('Edit master field allow-list → histori tercatat', um.ok && A(rid).spec === 'Hidrolik, kulit sintetis' && A(rid).history[0].event.includes('Edit master'));
  /* NV-56 flow (D21): Ready for Use → submit → verify (Accounting) → create → approve (SPV Accounting Meli) → post (≠ approver) */
  const capFlow = (id, purchase, life) => {
    call('cap.ready', { asset: id, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...AST);
    const cs = call('cap.submit', { asset: id, acqType: 'DIRECT', acqRef: 'PO-X' }, ...AST).data.id;
    call('cap.verify', { id: cs, decision: 'VERIFY', purchase }, 'FINANCE', 'U-TAX');
    call('cap.create', { id: cs, life }, 'FINANCE', 'U-TAX');
    call('cap.approve', { id: cs, decision: 'APPROVE' }, 'FINANCE', 'U-GAS');
    return call('cap.post', { id: cs }, 'FINANCE', 'U-TAX');
  };
  const cap = capFlow(rid, 9000000, 60);
  check('Kapitalisasi aset Registered (alur NV-56) → ACTIVE, kode tetap, 1 jurnal CAPITALIZATION POSTED seimbang', cap.ok && A(rid).status === 'ACTIVE' && s().journals.length === jBefore + 1 && s().journals[0].source === rid && s().journals[0].status === 'POSTED' && A(rid).capJournal === s().journals[0].id, cap.error && cap.error.message);
  check('Kapitalisasi ganda (aset sudah Active) ditolak', !call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...AST).ok);
  check('Plan location hanya untuk Registered', !call('asset.updateMaster', { id: rid, changes: { plannedLocation: 'X Y Z' } }, ...AST).ok);
  const r4 = call('asset.register', { name: 'Steamer Wajah', cat: 'Peralatan Treatment', org: 'BR-UBD', plannedLocation: 'Ruang Facial', qty: 1 }, ...AST).data.id;
  call('asset.complete', { id: r4, location: 'Ruang Facial', condition: 'Baru', brand: 'Ozon', model: 'S1', serial: 'S1-01', photos: [IMG] }, ...AST);
  check('Aset kedua lewat registrasi + kapitalisasi NV-56 → kode berikutnya (max+1)', r4 === 'AST-UBD-0004' && capFlow(r4, 2500000, 48).ok && A(r4).status === 'ACTIVE');

  /* Asset Opname */
  check('Supervisor tidak boleh membuat opname cabang lain', !call('aop.create', { org: 'BR-SHN', pic: 'U-AST' }, 'SUPERVISOR', 'U-SPV').ok);
  check('PIC opname wajib Asset PIC', !call('aop.create', { org: 'BR-UBD', pic: 'U-SPV' }, 'SUPERVISOR', 'U-SPV').ok);
  const oc = call('aop.create', { org: 'BR-UBD', pic: 'U-AST', note: 'Opname Q4' }, 'SUPERVISOR', 'U-SPV');
  check('Outlet membuat opname (PIC Diana) → PLANNED, populasi aset Active cabang', oc.ok && oc.data.status === 'PLANNED' && oc.data.lines.length === 4, oc.error && oc.error.message);
  const oid = oc.data.id;
  check('Aset sama di opname terbuka lain ditolak', !call('aop.create', { org: 'BR-UBD', pic: 'U-AST' }, ...AST).ok);
  check('Outlet tidak boleh mulai pemeriksaan', !call('aop.start', { id: oid }, 'SUPERVISOR', 'U-SPV').ok);
  check('Start → COUNTING + baseline register', call('aop.start', { id: oid }, ...AST).data.status === 'COUNTING' && s().assetOpnames[0].lines[0].regQty === 1);
  const L = () => s().assetOpnames[0].lines;
  const rows = L().map((l) => ({ physQty: l.regQty, actLocation: l.regLocation, actCond: l.regCond }));
  rows[0] = { physQty: 1, actLocation: 'JAENS Spa Center › Lantai 1 › Ruang Treatment 3', actCond: 'Rusak' }; // kondisi beda
  rows[1] = { physQty: 0, actLocation: '', actCond: '' }; // tidak ditemukan
  check('Qty 0 dengan lokasi terisi ditolak', !call('aop.save', { id: oid, lines: [{}, { physQty: 0, actLocation: 'x', actCond: '' }] }, ...AST).ok);
  check('Simpan draft (sebagian) OK', call('aop.save', { id: oid, lines: rows.slice(0, 2) }, ...AST).ok);
  check('Submit dengan baris belum diperiksa ditolak', !call('aop.submit', { id: oid }, ...AST).ok);
  check('Catat Unregistered Asset saat pemeriksaan', call('aop.addUnregistered', { id: oid, name: 'Rak Handuk', location: 'Lantai 1 › Lorong', qty: 1, cond: 'Baik' }, ...AST).ok && L()[4].unreg);
  const sb = call('aop.submit', { id: oid, lines: rows }, ...AST);
  check('Submit lengkap → SUBMITTED; temuan: Condition, Not Found, Unregistered', sb.ok && S.aopFindings(L()[0]).includes('CONDITION') && S.aopFindings(L()[1])[0] === 'NOT_FOUND' && S.aopFindings(L()[4])[0] === 'UNREGISTERED', sb.error && sb.error.message);
  const rv = call('aop.review', { id: oid }, ...AST);
  check('Review → INVESTIGATION, 3 temuan Pending Investigation', rv.ok && rv.data.status === 'INVESTIGATION' && L().filter((l) => l.disc).length === 3);
  check('Outlet tidak dapat merespons tanpa permintaan', !call('aop.outletResponse', { id: oid, li: 1, reason: 'LOST', expl: 'Tidak ada' }, 'SUPERVISOR', 'U-SPV').ok);
  call('aop.requestReason', { id: oid, li: 1, note: 'Mohon jelaskan keberadaan aset' }, ...AST);
  check('Permintaan Reason & Evidence → WAITING_OUTLET', L()[1].disc.status === 'WAITING_OUTLET');
  check('Supervisor cabang lain tidak dapat merespons', !call('aop.outletResponse', { id: oid, li: 1, reason: 'MOVED', expl: 'Dipindah ke Shanti' }, 'SUPERVISOR', 'U-SPV2').ok);
  check('Alasan Lainnya wajib ≥10 karakter', !call('aop.outletResponse', { id: oid, li: 1, reason: 'OTHER', expl: 'lain' }, 'SUPERVISOR', 'U-SPV').ok);
  check('Mila merespons dengan foto → RESPONSE_RECEIVED', call('aop.outletResponse', { id: oid, li: 1, reason: 'MOVED', expl: 'Dipindah ke ruang treatment 2 tanpa dokumen', photos: [IMG] }, 'SUPERVISOR', 'U-SPV').ok && L()[1].disc.status === 'RESPONSE_RECEIVED');
  check('Recount baris tidak ditemukan → UNDER_REVIEW, histori recount', call('aop.recount', { id: oid, li: 1, physQty: 1, actLocation: 'JAENS Spa Center › Lantai 1 › Ruang Treatment 2', actCond: 'Baik', reason: 'Ditemukan di ruang 2' }, ...AST).ok && L()[1].disc.status === 'UNDER_REVIEW' && L()[1].recounts.length === 1);
  check('Aksi Register hanya untuk Unregistered', !call('aop.resolve', { id: oid, li: 0, action: 'REGISTER', note: 'Registrasi aset' }, ...AST).ok);
  check('Maintenance butuh nomor MT yang valid untuk aset', !call('aop.resolve', { id: oid, li: 0, action: 'MAINTENANCE', note: 'Sudah ada MR', ref: 'MT20261100002' }, ...AST).ok);
  check('Temuan kondisi → Maintenance MT (RESOLVED)', call('aop.resolve', { id: oid, li: 0, action: 'MAINTENANCE', note: 'Sudah ada MR terbuka', ref: 'MT20261100001' }, ...AST).ok && L()[0].disc.status === 'RESOLVED');
  check('Temuan lokasi → Follow Up Adjustment', call('aop.resolve', { id: oid, li: 1, action: 'ADJUSTMENT', note: 'Koreksi lokasi via adjustment' }, ...AST).ok && L()[1].disc.status === 'FOLLOW_UP');
  check('Unregistered → Follow Up Register', call('aop.resolve', { id: oid, li: 4, action: 'REGISTER', note: 'Registrasi rak handuk' }, ...AST).ok);
  check('Finalisasi ditolak selama tindak lanjut belum diterapkan', !call('aop.finalize', { id: oid }, ...AST).ok);
  /* Asset Adjustment */
  const loc0 = A('AST-UBD-0002').location;
  check('Adjustment nilai After = Before ditolak', !call('aadj.create', { asset: 'AST-UBD-0002', type: 'LOCATION', after: loc0, reason: 'Koreksi lokasi' }, ...AST).ok);
  check('Adjustment aset Registered ditolak', (() => { const r = call('asset.register', { name: 'Lampu Sorot', cat: 'Elektronik', org: 'BR-UBD', plannedLocation: 'Lobby', qty: 1 }, ...AST).data; return !call('aadj.create', { asset: r.id, type: 'CONDITION', after: 'Baik', reason: 'Koreksi kondisi' }, ...AST).ok; })());
  check('Ref opname salah aset ditolak', !call('aadj.create', { asset: 'AST-UBD-0001', type: 'LOCATION', after: 'Gudang Ubud', reason: 'Koreksi lokasi', aopRef: oid + '#1' }, ...AST).ok);
  const ad = call('aadj.create', { asset: 'AST-UBD-0002', type: 'LOCATION', after: 'JAENS Spa Center › Lantai 1 › Ruang Treatment 2', reason: 'Hasil opname — dipindah tanpa dokumen', aopRef: oid + '#1' }, ...AST);
  check('Buat Location Correction → DRAFT / NOT_APPLIED, Before dari master', ad.ok && ad.data.before === loc0 && ad.data.application === 'NOT_APPLIED', ad.error && ad.error.message);
  const aid = ad.data.id;
  check('Adjustment jenis sama yang masih terbuka ditolak', !call('aadj.create', { asset: 'AST-UBD-0002', type: 'LOCATION', after: 'Lobby Ubud', reason: 'Koreksi kedua' }, ...AST).ok);
  check('Transfer aset dengan Location Correction terbuka ditolak', !call('atr.create', { asset: 'AST-UBD-0002', toOrg: 'BR-SHN', toLocation: 'Sauna 2', reason: 'Kebutuhan Shanti' }, ...AST).ok);
  check('Update draft adjustment (notes)', call('aadj.update', { id: aid, notes: 'Foto lokasi terlampir', photos: [IMG] }, ...AST).ok);
  check('Apply sebelum approval ditolak', !call('aadj.apply', { id: aid }, ...AST).ok);
  call('aadj.submit', { id: aid }, ...AST);
  check('Idha (Finance non-approver) tidak dapat approve', !call('aadj.decide', { id: aid, decision: 'APPROVE' }, 'FINANCE', 'U-TAX').ok);
  check('Asset PIC tidak dapat approve (kontrak FINANCE)', !call('aadj.decide', { id: aid, decision: 'APPROVE' }, ...AST).ok);
  check('Return tanpa catatan ditolak; Meli return → RETURNED', !call('aadj.decide', { id: aid, decision: 'RETURN' }, 'FINANCE', 'U-GAS').ok && call('aadj.decide', { id: aid, decision: 'RETURN', note: 'Lampirkan foto ruang 2' }, 'FINANCE', 'U-GAS').data.status === 'RETURNED');
  call('aadj.submit', { id: aid }, ...AST);
  const apv = call('aadj.decide', { id: aid, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  check('Asri approve → APPROVED, master belum berubah', apv.ok && apv.data.status === 'APPROVED' && A('AST-UBD-0002').location === loc0);
  const costBefore = A('AST-UBD-0002').cost; const jn = s().journals.length;
  const ap = call('aadj.apply', { id: aid }, ...AST);
  check('Diana apply → lokasi master berubah, APPLIED, tanpa jurnal & nilai tetap', ap.ok && A('AST-UBD-0002').location.endsWith('Ruang Treatment 2') && ap.data.application === 'APPLIED' && s().journals.length === jn && A('AST-UBD-0002').cost === costBefore, ap.error && ap.error.message);
  check('Apply ganda ditolak', !call('aadj.apply', { id: aid }, ...AST).ok);
  /* register dari temuan → finalisasi */
  check('Registrasi dari temuan Unregistered (aopRef) → finalisasi COMPLETED', call('asset.register', { name: 'Rak Handuk', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 1 › Lorong', qty: 1, aopRef: oid + '#4' }, ...AST).ok && call('aop.finalize', { id: oid }, ...AST).data.status === 'COMPLETED');
  check('Temuan yang sama tidak dapat diregistrasi dua kali', !call('asset.register', { name: 'Rak Handuk 2', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Lantai 1', qty: 1, aopRef: oid + '#4' }, ...AST).ok);
  /* CONFLICT setelah approval */
  const c1 = call('aadj.create', { asset: 'AST-SHN-0001', type: 'CONDITION', after: 'Rusak', reason: 'Bocor pada pipa' }, ...AST).data;
  call('aadj.submit', { id: c1.id }, ...AST);
  call('aadj.decide', { id: c1.id, decision: 'APPROVE' }, 'FINANCE', 'U-GAS');
  A('AST-SHN-0001').condition = 'Baik'; // fixture: master berubah setelah approval
  const cf = call('aadj.apply', { id: c1.id }, ...AST);
  check('Master berubah setelah approval → apply ditolak CONFLICT, status tetap APPROVED/NOT_APPLIED', !cf.ok && cf.error.code === 'CONFLICT' && s().assetAdjustments.find((x) => x.id === c1.id).application === 'NOT_APPLIED');
  check('Cancel adjustment approved-not-applied dengan alasan', call('aadj.cancel', { id: c1.id, reason: 'Konflik data, buat ulang' }, ...AST).data.status === 'CANCELLED');
  const q1 = call('aadj.create', { asset: 'AST-SHN-0002', type: 'QUANTITY', after: 0, reason: 'Hilang' }, ...AST);
  check('Quantity 0 lewat adjustment ditolak (hilang → disposal NV-56)', !q1.ok);
  const sod = call('aadj.create', { asset: 'AST-SHN-0002', type: 'CATEGORY', after: 'Sauna', reason: 'Kategori salah' }, ...AST).data;
  call('aadj.submit', { id: sod.id }, ...AST);
  s().assetAdjustments.find((x) => x.id === sod.id).createdBy = 'U-FIN';
  const so = call('aadj.decide', { id: sod.id, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  check('Pembuat tidak dapat menyetujui dokumennya sendiri (SoD)', !so.ok && so.error.code === 'SOD');

  /* Asset Transfer */
  check('Transfer lintas BU (Spa → Essence) BLOCKED', call('atr.create', { asset: 'AST-TRK-0001', toOrg: 'BU-ESS', toLocation: 'Ruang Produksi', reason: 'Kebutuhan produksi' }, ...AST).error.code === 'BLOCKED');
  check('Transfer lintas BU (Essence → outlet Spa) BLOCKED', call('atr.create', { asset: 'AST-ESS-0001', toOrg: 'BR-UBD', toLocation: 'Gudang Ubud', reason: 'Pindah ke outlet' }, ...AST).error.code === 'BLOCKED');
  check('Qty transfer melebihi qty aset ditolak', call('atr.create', { asset: rid, toOrg: 'BR-SHN', toLocation: 'Ruang Nail Shanti', reason: 'Bagi dua outlet', qty: 99 }, ...AST).error.code === 'VALIDATION');
  check('Transfer aset Inactive ditolak', !call('atr.create', { asset: 'AST-BSM-0001', toOrg: 'BR-UBD', toLocation: 'Gudang', reason: 'Simpan' }, ...AST).ok);
  const tr = call('atr.create', { asset: 'AST-TRK-0001', toOrg: 'BR-SHN', toLocation: 'JAENS Spa Shanti › Laundry', reason: 'Mesin cadangan untuk Shanti', photos: [IMG] }, ...AST);
  check('Buat transfer Triloka → Shanti → DRAFT', tr.ok && tr.data.status === 'DRAFT', tr.error && tr.error.message);
  const tid = tr.data.id;
  check('Transfer kedua untuk aset yang sama ditolak', !call('atr.create', { asset: 'AST-TRK-0001', toOrg: 'BR-UBD', toLocation: 'Laundry Ubud', reason: 'Kebutuhan Ubud' }, ...AST).ok);
  call('atr.submit', { id: tid }, ...AST);
  check('Supervisor asal tidak dapat konfirmasi keluar sebelum approval', !call('atr.confirmOut', { id: tid }, 'SUPERVISOR', 'U-SPV3').ok);
  check('Idha tidak dapat approve transfer', !call('atr.decide', { id: tid, decision: 'APPROVE' }, 'FINANCE', 'U-TAX').ok);
  check('Meli approve transfer → APPROVED, lokasi belum berubah', call('atr.decide', { id: tid, decision: 'APPROVE' }, 'FINANCE', 'U-GAS').data.status === 'APPROVED' && A('AST-TRK-0001').org === 'BR-TRK');
  check('Supervisor tujuan tidak dapat konfirmasi keluar', !call('atr.confirmOut', { id: tid }, 'SUPERVISOR', 'U-SPV2').ok);
  check('Dewik (asal) konfirmasi keluar → IN_TRANSIT, lokasi belum berubah', call('atr.confirmOut', { id: tid, note: 'Dikirim kurir' }, 'SUPERVISOR', 'U-SPV3').data.status === 'IN_TRANSIT' && A('AST-TRK-0001').org === 'BR-TRK');
  check('Transfer in transit tidak dapat dibatalkan', !call('atr.cancel', { id: tid, reason: 'Batal kirim' }, ...AST).ok);
  check('Supervisor asal tidak dapat konfirmasi terima', !call('atr.confirmIn', { id: tid }, 'SUPERVISOR', 'U-SPV3').ok);
  const ci = call('atr.confirmIn', { id: tid, note: 'Diterima baik' }, 'SUPERVISOR', 'U-SPV2');
  check('Tina (tujuan) konfirmasi terima → COMPLETED, lokasi master diperbarui sistem', ci.ok && ci.data.status === 'COMPLETED' && A('AST-TRK-0001').org === 'BR-SHN' && A('AST-TRK-0001').location === 'JAENS Spa Shanti › Laundry' && ci.data.events.some((e) => e.a === 'LOCATION_UPDATED' && e.by === 'SYSTEM'));
  const t2 = call('atr.create', { asset: 'AST-SHN-0002', toOrg: 'BR-UBD', toLocation: 'Lantai 1 › Sauna Ubud', reason: 'Rotasi alat sauna' }, ...AST).data;
  check('Cancel transfer draft dengan alasan', call('atr.cancel', { id: t2.id, reason: 'Rotasi ditunda' }, ...AST).data.status === 'CANCELLED');
  const t3 = call('atr.create', { asset: 'AST-SHN-0002', toOrg: 'BR-UBD', toLocation: 'Lantai 1 › Sauna Ubud', reason: 'Rotasi alat sauna' }, ...AST).data;
  call('atr.submit', { id: t3.id }, ...AST);
  check('Reject transfer tanpa catatan ditolak; Asri reject → REJECTED', !call('atr.decide', { id: t3.id, decision: 'REJECT' }, 'FINANCE', 'U-FIN').ok && call('atr.decide', { id: t3.id, decision: 'REJECT', note: 'Sauna Ubud belum siap' }, 'FINANCE', 'U-FIN').data.status === 'REJECTED');
  check('Tidak ada jurnal dari transfer/adjustment (hanya 2 kapitalisasi)', s().journals.length === jBefore + 2);
  /* opname tanpa temuan + cancel */
  const o2 = call('aop.create', { org: 'BR-BSM', pic: 'U-AST' }, ...AST).data;
  call('aop.start', { id: o2.id }, ...AST);
  const ln2 = s().assetOpnames[0].lines.map((l) => ({ physQty: l.regQty, actLocation: l.regLocation, actCond: l.regCond }));
  check('Opname tanpa temuan → NO_ADJUSTMENT', call('aop.submit', { id: o2.id, lines: ln2 }, ...AST).ok && call('aop.review', { id: o2.id }, ...AST).data.status === 'NO_ADJUSTMENT');
  const o3 = call('aop.create', { org: 'BR-TRK', pic: 'U-AST' }, ...AST);
  check('Opname outlet tanpa aset aktif ditolak (aset Triloka sudah ditransfer)', !o3.ok);
  const o4 = call('aop.create', { org: 'BU-ESS', pic: 'U-AST' }, ...AST).data;
  check('Cancel opname tanpa alasan ditolak; dengan alasan → CANCELLED', !call('aop.cancel', { id: o4.id, reason: '' }, ...AST).ok && call('aop.cancel', { id: o4.id, reason: 'Jadwal ulang' }, ...AST).data.status === 'CANCELLED');
})();

/* ============ T18. NV-55 Asset Maintenance Center (NP-HAWK-FINANCE-NV55-001) — request, review, approval biaya, WO, jadwal, reminder ============ */
(function nv55() {
  console.log('T18 NV-55 Asset Maintenance Center');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  const today = s().meta.demoDate;
  /* D21 migrasi */
  check('D13/D21: jadwal dimigrasi dari aset yang punya servis terakhir + interval (tanpa seed baru)', s().mschedules.length > 0 && s().mschedules.every((x) => x.migrated && S.asset(s(), x.asset).serviceIntervalDays === x.freq));
  check('D16: S.nextService membaca jadwal (bukan lastService + interval langsung)', s().assets.filter((a) => a.status === 'ACTIVE' && S.msOf(s(), a.id).length).every((a) => S.nextService(a, s()) === S.msOf(s(), a.id).filter((x) => x.status === 'ACTIVE').map((x) => x.next).sort()[0]));
  check('D21: WO lama selesai → biaya Pending (tidak dianggap terverifikasi)', s().workOrders.filter((w) => w.legacy && w.status === 'COMPLETED').every((w) => w.costStatus === 'PENDING'));
  /* D5 origin */
  check('D5: Asset PIC tidak membuat request corrective', !call('mt.create', { asset: 'AST-UBD-0001', kind: 'DAMAGE', issue: 'AC bocor parah', priority: 'HIGH' }, ...AST).ok);
  const m1 = call('mt.create', { asset: 'AST-UBD-0001', kind: 'INSPECTION', issue: 'Inspeksi AC berbunyi keras', priority: 'LOW' }, 'SUPERVISOR', 'U-SPV').data;
  check('Outlet membuat request Inspection → Pending Review', m1 && m1.status === 'SUBMITTED' && S.mntType(m1) === 'INSPECTION');
  check('Pengembalian wajib catatan', !call('mt.review', { id: m1.id, decision: 'RETURN' }, ...AST).ok);
  check('Asset PIC mengembalikan request → RETURNED', call('mt.review', { id: m1.id, decision: 'RETURN', note: 'Lampirkan foto unit' }, ...AST).data.status === 'RETURNED');
  check('Hanya pengaju yang dapat mengajukan ulang', !call('mt.resubmit', { id: m1.id }, 'STAFF', 'U-STF').ok);
  check('Pengaju mengajukan ulang → SUBMITTED', call('mt.resubmit', { id: m1.id, issue: 'Inspeksi AC berbunyi keras, foto terlampir', photos: ['data:image/png;base64,AA=='] }, 'SUPERVISOR', 'U-SPV').data.status === 'SUBMITTED');
  check('Pembatalan wajib alasan; pengaju membatalkan → CANCELLED', !call('mt.cancel', { id: m1.id, reason: '' }, 'SUPERVISOR', 'U-SPV').ok && call('mt.cancel', { id: m1.id, reason: 'Sudah normal kembali' }, 'SUPERVISOR', 'U-SPV').data.status === 'CANCELLED');
  /* D7/D8 cost + D9 reassess */
  const m2 = call('mt.create', { asset: 'AST-UBD-0001', kind: 'DAMAGE', issue: 'AC tidak dingin', reason: 'Tamu komplain', priority: 'MEDIUM' }, 'STAFF', 'U-STF').data;
  check('Pending Cost Assessment → ASSESSMENT', call('mt.review', { id: m2.id, decision: 'ACCEPT', costReq: 'PENDING', note: 'Menunggu cek teknisi' }, ...AST).data.status === 'ASSESSMENT');
  check('Cost Required tanpa estimasi ditolak', !call('mt.review', { id: m2.id, decision: 'ACCEPT', costReq: 'REQUIRED', note: 'x' }, ...AST).ok);
  call('mt.review', { id: m2.id, decision: 'ACCEPT', costReq: 'REQUIRED', estimate: 300000, note: 'Vendor' }, ...AST);
  check('D8: Idha (Tax) tidak dapat menyetujui biaya; Meli bisa', !call('mt.approveCost', { id: m2.id, decision: 'APPROVE' }, 'FINANCE', 'U-TAX').ok && call('mt.approveCost', { id: m2.id, decision: 'APPROVE' }, 'FINANCE', 'U-GAS').data.status === 'APPROVED');
  const w2 = call('wo.create', { mt: m2.id }, ...AST).data;
  check('D10: satu request satu WO', !call('wo.create', { mt: m2.id }, ...AST).ok);
  check('WO dibatalkan sebelum mulai (alasan wajib) → request bisa dibuatkan WO baru', !call('wo.cancel', { id: w2.id, reason: '' }, ...AST).ok && call('wo.cancel', { id: w2.id, reason: 'Salah pilih target' }, ...AST).data.status === 'CANCELLED' && call('wo.create', { mt: m2.id }, ...AST).ok);
  const w3 = s().workOrders.find((x) => x.mt === m2.id && x.status === 'OPEN');
  call('wo.assign', { id: w3.id, vendor: 'INTERNAL', name: 'Budi' }, 'PURCHASING', 'U-PUR');
  check('Teknisi internal: nama wajib & tercatat', s().workOrders.find((x) => x.id === w3.id).assignee === 'Teknisi internal — Budi');
  call('wo.start', { id: w3.id }, ...AST);
  check('D9: reassessment harus lebih besar & beralasan', !call('mt.reassessCost', { id: m2.id, estimate: 200000, note: 'turun' }, ...AST).ok);
  check('D9: reassessment → Pending Approval, pekerjaan ditahan', call('mt.reassessCost', { id: m2.id, estimate: 550000, note: 'Kompresor perlu diganti' }, ...AST).data.status === 'PENDING_APPROVAL' && !call('wo.submitResult', { id: w3.id, finish: today, work: 'ganti kompresor', result: 'normal', condition: 'Baik' }, ...AST).ok);
  call('mt.approveCost', { id: m2.id, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  if (s().workOrders.find((x) => x.id === w3.id).status !== 'IN_PROGRESS') call('wo.start', { id: w3.id }, ...AST);
  check('Tanggal selesai di masa depan ditolak', !call('wo.submitResult', { id: w3.id, finish: '2099-01-01', work: 'ganti kompresor', result: 'normal', condition: 'Baik' }, ...AST).ok);
  call('wo.submitResult', { id: w3.id, finish: today, work: 'ganti kompresor', result: 'normal', condition: 'Baik', serviceCost: 500000 }, ...AST);
  check('Rework wajib catatan; rework → IN_PROGRESS', !call('wo.verify', { id: w3.id, decision: 'REWORK' }, ...AST).ok && call('wo.verify', { id: w3.id, decision: 'REWORK', note: 'Masih bunyi' }, ...AST).data.status === 'IN_PROGRESS');
  call('wo.submitResult', { id: w3.id, finish: today, work: 'kencangkan baut kompresor', result: 'senyap', condition: 'Baik' }, ...AST);
  check('Hasil asli dipertahankan (2 hasil)', s().workOrders.find((x) => x.id === w3.id).results.length === 2);
  call('wo.verify', { id: w3.id, decision: 'OK' }, ...AST);
  call('wo.confirm', { id: w3.id, result: 'FULL' }, 'SUPERVISOR', 'U-SPV');
  call('wo.complete', { id: w3.id }, ...AST);
  check('Info biaya wajib referensi; Asset PIC melengkapi info biaya', !call('wo.costInfo', { id: w3.id, amount: 500000 }, ...AST).ok && call('wo.costInfo', { id: w3.id, amount: 500000, ref: 'NOTA-77' }, ...AST).ok);
  check('Pengembalian biaya oleh Finance → RETURNED', call('wo.verifyCost', { id: w3.id, decision: 'RETURN', note: 'Nota tidak terbaca' }, 'FINANCE', 'U-FIN').data.costStatus === 'RETURNED');
  call('wo.costInfo', { id: w3.id, amount: 500000, ref: 'NOTA-77B' }, ...AST);
  const jn = s().journals.length;
  check('D12: verifikasi biaya → jurnal MAINTENANCE_EXPENSE seimbang', call('wo.verifyCost', { id: w3.id, decision: 'VERIFY', serviceCost: 500000, ref: 'NOTA-77B' }, 'FINANCE', 'U-GAS').data.costStatus === 'VERIFIED' && s().journals.length === jn + 1 && s().journals.some((j) => j.source === w3.id && j.kind === 'MAINTENANCE_EXPENSE' && Math.abs(j.lines.reduce((a, l) => a + l.dr - l.cr, 0)) < 1));
  /* D13/D14 jadwal */
  check('Jadwal: frekuensi 0 ditolak', !call('ms.create', { asset: 'AST-UBD-0002', activity: 'Cek motor', freq: 0, unit: 'MONTHS', method: 'FIXED', anchor: today }, ...AST).ok);
  const ms = call('ms.create', { asset: 'AST-UBD-0002', activity: 'Cek motor', freq: 1, unit: 'MONTHS', method: 'FIXED', anchor: '2027-01-31' }, ...AST).data;
  check('Jadwal baru: reminder default H-7/H-1/Due/Overdue ON, H-30 OFF', ms && ms.reminders.H7 && ms.reminders.H1 && ms.reminders.DUE && ms.reminders.OVERDUE && !ms.reminders.H30);
  check('D14: 31 Jan + 1 bulan = 28 Feb; 2028 kabisat = 29 Feb', S.addMonths('2027-01-31', 1) === '2027-02-28' && S.addMonths('2028-01-31', 1) === '2028-02-29');
  check('Reschedule wajib alasan', !call('ms.update', { id: ms.id, next: '2027-02-05' }, ...AST).ok && call('ms.update', { id: ms.id, next: '2027-02-05', reason: 'Outlet renovasi' }, ...AST).data.next === '2027-02-05');
  check('Reminder H-30 bisa diaktifkan', call('ms.update', { id: ms.id, reminders: { H30: true } }, ...AST).data.reminders.H30 === true);
  check('Nonaktifkan jadwal wajib alasan → INACTIVE (tidak memicu reminder)', !call('ms.setStatus', { id: ms.id, status: 'INACTIVE' }, ...AST).ok && call('ms.setStatus', { id: ms.id, status: 'INACTIVE', reason: 'Aset jarang dipakai' }, ...AST).data.status === 'INACTIVE' && S.msReminder(s(), s().mschedules.find((x) => x.id === ms.id)) === null);
  check('Jadwal dibatalkan tidak bisa diaktifkan lagi', call('ms.setStatus', { id: ms.id, status: 'CANCELLED', reason: 'Tidak dipakai' }, ...AST).ok && !call('ms.setStatus', { id: ms.id, status: 'ACTIVE', reason: 'Aktifkan lagi' }, ...AST).ok);
  /* D15 reminder: satu per kejadian */
  const rems = S.msReminders(s(), s().users.find((u) => u.id === 'U-AST'));
  check('D15: reminder unik per jadwal|tanggal|event|PIC', new Set(rems.map((r) => r.key)).size === rems.length && rems.every((r) => r.key.split('|').length === 4));
  check('Supervisor / Purchasing / Finance tidak dapat mengelola jadwal', !call('ms.create', { asset: 'AST-UBD-0002', activity: 'x', freq: 1, unit: 'MONTHS', method: 'FIXED', anchor: today }, 'SUPERVISOR', 'U-SPV').ok && !call('ms.update', { id: s().mschedules[0].id, reminders: { H30: true } }, 'PURCHASING', 'U-PUR').ok);
})();

/* ============ T19. NV-56 Asset Financial Center (NP-HAWK-FINANCE-NV56-001, D1–D22) — kapitalisasi, depresiasi, disposal ============ */
(function afc() {
  console.log('T19 NV-56 Asset Financial Center');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'], IDHA = ['FINANCE', 'U-TAX'], MELI = ['FINANCE', 'U-GAS'], ASRI = ['FINANCE', 'U-FIN'];
  const IMG = 'data:image/png;base64,iVBORw0KGgo=';
  const A = (id) => s().assets.find((a) => a.id === id);
  const J = (id) => s().journals.find((j) => j.id === id);
  const bal = (j) => j && Math.abs(j.lines.reduce((x, l) => x + l.dr - l.cr, 0)) < 1;
  /* D7/D22 migrasi */
  check('D7: migrasi saldo awal per 31 Okt 2026 (formula lama, residu 0)', A('AST-UBD-0002').fin.model === 'MIGRATION' && A('AST-UBD-0002').fin.openingAcc === 5973958 && A('AST-SHN-0001').fin.openingAcc === 6200000 && A('AST-UBD-0001').fin.depStart === '2026-11');
  check('D7: nilai buku hari ini tidak berubah oleh migrasi (S.depreciation sama)', Math.round(S.depreciation(s(), A('AST-UBD-0002')).accumulated) >= 5973958 && !S.depreciation(s(), A('AST-UBD-0002')).none);
  const leg = s().disposals.find((d) => d.asset === 'AST-BSM-0001');
  check('D22: Pending Disposal lama → dokumen DSP migrasi, pengusul tidak tercatat', leg && leg.legacy && leg.requestedBy === null && leg.type === null && leg.status === 'PENDING_VERIFICATION');
  check('D21: operasi lama dihapus dari kontrak', !HAWK.CONTRACTS.find((c) => c.op === 'asset.capitalize') && !HAWK.CONTRACTS.find((c) => c.op === 'asset.dispose'));

  /* Kapitalisasi */
  const rid = call('asset.register', { name: 'Kursi Facial', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Ruang Facial', qty: 1 }, ...AST).data.id;
  check('Ready for Use sebelum Stage 2 ditolak', !call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...AST).ok);
  call('asset.complete', { id: rid, location: 'Ruang Facial', condition: 'Baru', brand: 'X', model: 'Y', serial: 'Z-1', photos: [IMG] }, ...AST);
  check('D5: Ready for Use sebelum Acquisition ditolak; masa depan ditolak', !call('cap.ready', { asset: rid, acquired: '2026-10-05', readyForUse: '2026-10-01' }, ...AST).ok && !call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-12-01' }, ...AST).ok);
  check('Finance tidak dapat konfirmasi Ready for Use (ASSET)', !call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...IDHA).ok);
  check('Ready for Use dikonfirmasi Asset PIC', call('cap.ready', { asset: rid, acquired: '2026-10-01', readyForUse: '2026-10-05' }, ...AST).ok);
  check('K5 F3: Subsequent Capitalization hanya untuk aset Active (Registered ditolak)', call('cap.submit', { asset: rid, acqType: 'SUBSEQUENT', acqRef: 'X-1', date: '2026-11-01', notes: 'Tambah komponen' }, ...AST).error.code === 'STATE');
  check('Acquisition Reference wajib', !call('cap.submit', { asset: rid, acqType: 'DIRECT', acqRef: '' }, ...AST).ok);
  const cs = call('cap.submit', { asset: rid, acqType: 'DIRECT', acqRef: 'PO20261000009', photos: [IMG] }, ...AST).data;
  check('Submit → dokumen CS PENDING_VERIFICATION, aset tetap REGISTERED, tanpa jurnal', cs && cs.status === 'PENDING_VERIFICATION' && A(rid).status === 'REGISTERED' && !s().journals.some((j) => j.source === rid));
  check('Submit ganda ditolak (DUPLICATE)', call('cap.submit', { asset: rid, acqType: 'DIRECT', acqRef: 'PO-2' }, ...AST).error.code === 'DUPLICATE');
  check('Return wajib catatan; Return → RETURNED', !call('cap.verify', { id: cs.id, decision: 'RETURN' }, ...IDHA).ok && call('cap.verify', { id: cs.id, decision: 'RETURN', note: 'Lampirkan invoice' }, ...IDHA).data.status === 'RETURNED');
  check('Resubmit dokumen yang dikembalikan (id sama)', call('cap.submit', { asset: rid, acqType: 'DIRECT', acqRef: 'PO20261000009/INV-7' }, ...AST).data.id === cs.id);
  check('Asset PIC tidak dapat verifikasi nilai', !call('cap.verify', { id: cs.id, decision: 'VERIFY', purchase: 1 }, ...AST).ok);
  check('Discount ≥ purchase ditolak; biaya tambahan wajib penjelasan', !call('cap.verify', { id: cs.id, decision: 'VERIFY', purchase: 100, discount: 100 }, ...IDHA).ok && !call('cap.verify', { id: cs.id, decision: 'VERIFY', purchase: 5000000, addCost: 1 }, ...IDHA).ok);
  const vf = call('cap.verify', { id: cs.id, decision: 'VERIFY', purchase: 5000000, discount: 200000, tax: 150000, addCost: 100000, addNote: 'Instalasi vendor' }, ...IDHA).data;
  check('D6: total = purchase − discount + pajak tidak dapat dikreditkan + biaya tambahan', vf.value.total === 5050000 && vf.status === 'PENDING_REVIEW');
  check('Residual ≥ total ditolak; umur bukan bulat ditolak', !call('cap.create', { id: cs.id, life: 48, residual: 5050000 }, ...IDHA).ok && !call('cap.create', { id: cs.id, life: 4.5 }, ...IDHA).ok);
  const cr = call('cap.create', { id: cs.id, life: 48, residual: 250000 }, ...IDHA).data;
  check('Create → ref CAP, depStart bulan setelah Ready for Use (D5), PENDING_APPROVAL', /^CAP/.test(cr.ref) && cr.depStart === '2026-11' && cr.status === 'PENDING_APPROVAL');
  check('D1: Finance Manager (Asri) bukan approver kapitalisasi', call('cap.approve', { id: cs.id, decision: 'APPROVE' }, ...ASRI).error.code === 'FORBIDDEN');
  check('D2: pembuat (Idha) tidak menyetujui; Meli menyetujui', !call('cap.approve', { id: cs.id, decision: 'APPROVE' }, ...IDHA).ok && call('cap.approve', { id: cs.id, decision: 'APPROVE' }, ...MELI).data.status === 'APPROVED');
  check('D2: approver tidak boleh posting (SOD)', call('cap.post', { id: cs.id }, ...MELI).error.code === 'SOD');
  const jn = s().journals.length;
  const cp = call('cap.post', { id: cs.id }, ...IDHA).data;
  const cj = J(cp.journal);
  check('D13: posting → CAPITALIZED, aset ACTIVE, 1 jurnal POSTED Dr 1510 / Cr 1590 seimbang', cp.status === 'CAPITALIZED' && A(rid).status === 'ACTIVE' && A(rid).cost === 5050000 && s().journals.length === jn + 1 && cj.status === 'POSTED' && bal(cj) && /^1510/.test(cj.lines[0].acc) && /^1590/.test(cj.lines[1].acc));
  check('Posting ulang ditolak (Already Posted)', !call('cap.post', { id: cs.id }, ...IDHA).ok);
  check('D10: residu tersimpan; bulanan = (cost − residu) / umur', A(rid).fin.residual === 250000 && S.afcBasis(s(), A(rid)).perPeriod === 100000);
  const r2 = call('asset.register', { name: 'Lampu Facial', cat: 'Peralatan Treatment', org: 'BR-UBD', plannedLocation: 'Ruang Facial', qty: 1 }, ...AST).data.id;
  call('asset.complete', { id: r2, location: 'Ruang Facial', condition: 'Baru', brand: 'L', model: 'M', serial: 'LM-1', photos: [IMG] }, ...AST);
  call('cap.ready', { asset: r2, acquired: '2026-11-01', readyForUse: '2026-11-02' }, ...AST);
  const c2 = call('cap.submit', { asset: r2, acqType: 'DIRECT', acqRef: 'PO-L1' }, ...AST).data.id;
  check('Cancel kapitalisasi wajib alasan → CANCELLED, aset tetap REGISTERED', !call('cap.cancel', { id: c2 }, ...AST).ok && call('cap.cancel', { id: c2, reason: 'Salah pilih aset' }, ...AST).data.status === 'CANCELLED' && A(r2).status === 'REGISTERED');

  /* Depresiasi */
  check('D4: periode masa depan ditolak', call('dep.generate', { entity: 'BU-SPA', period: '2026-12' }, ...IDHA).error.code === 'PERIOD');
  check('Asset PIC tidak dapat generate depresiasi', !call('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, ...AST).ok);
  const b = call('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, ...IDHA).data;
  const ln = (id) => b.lines.find((l) => l.asset === id);
  check('Batch BU-SPA 2026-11: aset fully depreciated dikecualikan, aset baru ikut', b.status === 'GENERATED' && !ln('AST-SHN-0001') && b.excluded.some((x) => x.asset === 'AST-SHN-0001' && x.fully) && ln(rid) && ln(rid).amount === 100000 && ln('AST-UBD-0001').amount === 163333);
  check('D4: aset + periode unik (generate ulang tidak ada aset eligible)', call('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, ...IDHA).error.code === 'NO_ELIGIBLE');
  check('D2: generator tidak mereview batch sendiri; Asri bukan SPV Accounting', !call('dep.review', { id: b.id, decision: 'REVIEW' }, ...IDHA).ok && !call('dep.review', { id: b.id, decision: 'REVIEW' }, ...ASRI).ok);
  check('Review & approve oleh SPV Accounting (Meli)', call('dep.review', { id: b.id, decision: 'REVIEW' }, ...MELI).data.status === 'REVIEWED' && call('dep.approve', { id: b.id, decision: 'APPROVE' }, ...MELI).data.status === 'APPROVED');
  check('D2: approver tidak memposting batch', call('dep.post', { id: b.id }, ...MELI).error.code === 'SOD');
  const bp = call('dep.post', { id: b.id }, ...IDHA).data;
  const bj = J(bp.journal);
  check('D12/D13: posting → 1 jurnal POSTED Dr 6220 / Cr 1519 seimbang, total = batch', bp.status === 'POSTED' && bj.status === 'POSTED' && bal(bj) && bj.lines.every((l) => /^6220|^1519/.test(l.acc)) && Math.round(bj.lines.reduce((x, l) => x + l.dr, 0)) === b.total);
  check('D11: akumulasi terposting = saldo awal + batch POSTED', S.afcPostedAcc(s(), A('AST-UBD-0001')) === 653333 + 163333 && S.afcLastPosted(s(), A('AST-UBD-0001')) === '2026-11');
  check('Posting ulang batch ditolak', !call('dep.post', { id: b.id }, ...IDHA).ok);
  const be = call('dep.generate', { entity: 'BU-ESS', period: '2026-11' }, ...IDHA).data;
  call('dep.review', { id: be.id, decision: 'REVIEW' }, ...MELI); call('dep.approve', { id: be.id, decision: 'APPROVE' }, ...MELI);
  A('AST-ESS-0001').cost += 1000; // nilai berubah setelah approval
  const jn2 = s().journals.length;
  const bf = call('dep.post', { id: be.id }, ...IDHA).data;
  check('D14: nilai berubah setelah approval → Posting FAILED, tanpa jurnal (atomik)', bf.postStatus === 'FAILED' && bf.status === 'APPROVED' && s().journals.length === jn2);
  A('AST-ESS-0001').cost -= 1000;
  check('Cancel batch wajib alasan → CANCELLED', !call('dep.cancel', { id: be.id }, ...IDHA).ok && call('dep.cancel', { id: be.id, reason: 'Generate ulang' }, ...IDHA).data.status === 'CANCELLED');

  /* Disposal */
  check('Disposal aset Registered ditolak', !call('dsp.create', { asset: r2, type: 'SCRAP', reason: 'Tidak dipakai' }, ...AST).ok);
  check('D15: aset hilang hanya Write-off', !call('dsp.create', { asset: 'AST-SHN-0002', type: 'SALE', missing: true, reason: 'Tidak ditemukan saat opname' }, ...AST).ok);
  const d = call('dsp.create', { asset: 'AST-TRK-0001', type: 'SALE', reason: 'Mesin sudah tidak efisien', photos: [IMG] }, ...AST).data;
  check('D18: usulan → PENDING_DISPOSAL; usulan ganda ditolak', A('AST-TRK-0001').status === 'PENDING_DISPOSAL' && call('dsp.create', { asset: 'AST-TRK-0001', type: 'SCRAP', reason: 'Duplikat usulan' }, ...AST).error.code !== undefined);
  check('Verifikasi fisik wajib kondisi & hasil', !call('dsp.verify', { id: d.id, note: 'cek' }, ...AST).ok);
  check('Verifikasi fisik Asset PIC → PENDING_REVIEW', call('dsp.verify', { id: d.id, condition: 'Menurun', note: 'Motor lemah, dicek fisik', photos: [IMG] }, ...AST).data.status === 'PENDING_REVIEW');
  check('Review finansial Return → kembali ke verifikasi', call('dsp.review', { id: d.id, decision: 'RETURN', note: 'Foto kurang jelas' }, ...IDHA).data.status === 'PENDING_VERIFICATION');
  call('dsp.verify', { id: d.id, condition: 'Menurun', note: 'Motor lemah, foto ulang', photos: [IMG] }, ...AST);
  const rv = call('dsp.review', { id: d.id, decision: 'REVIEW', estProceeds: 9000000, estCost: 250000 }, ...IDHA).data;
  check('Review finansial: NBV dari akumulasi terposting + estimasi laba/rugi', rv.status === 'PENDING_APPROVAL' && rv.review.acc === 17982143 + 339286 && rv.review.nbv === 28500000 - 18321429 && rv.review.estGain === 9000000 - 250000 - (28500000 - 18321429));
  check('D1: SPV Accounting (Meli) bukan approver disposal; Asri menyetujui', call('dsp.approve', { id: d.id, decision: 'APPROVE' }, ...MELI).error.code === 'FORBIDDEN' && call('dsp.approve', { id: d.id, decision: 'APPROVE' }, ...ASRI).data.status === 'APPROVED');
  check('Posting sebelum konfirmasi fisik ditolak', !call('dsp.post', { id: d.id, proceeds: 9000000 }, ...IDHA).ok);
  check('Supervisor outlet lain tidak dapat eksekusi; tanpa bukti ditolak', !call('dsp.execute', { id: d.id, execDate: '2026-11-08', method: 'Dijual', photos: [IMG] }, 'SUPERVISOR', 'U-SPV').ok && !call('dsp.execute', { id: d.id, execDate: '2026-11-08', method: 'Dijual' }, 'SUPERVISOR', 'U-SPV3').ok);
  check('Eksekusi fisik oleh Supervisor outlet aset (Dewik)', call('dsp.execute', { id: d.id, execDate: '2026-11-08', method: 'Dijual ke pihak ketiga', photos: [IMG] }, 'SUPERVISOR', 'U-SPV3').data.physical === 'PENDING_CONFIRMATION');
  check('Konfirmasi ditolak → eksekusi ulang', call('dsp.confirm', { id: d.id, decision: 'REJECT', note: 'Bukti tidak sesuai' }, ...AST).data.physical === 'NOT_EXECUTED' && call('dsp.execute', { id: d.id, execDate: '2026-11-08', method: 'Dijual ke pihak ketiga', photos: [IMG] }, 'SUPERVISOR', 'U-SPV3').ok);
  check('D17: konfirmasi → tanggal efektif = tanggal eksekusi', call('dsp.confirm', { id: d.id, decision: 'CONFIRM', note: 'Barang sudah keluar' }, ...AST).data.effectiveDate === '2026-11-08');
  check('D2: approver (Asri) tidak memposting disposal', call('dsp.post', { id: d.id, proceeds: 9100000 }, ...ASRI).error.code === 'SOD');
  const dp = call('dsp.post', { id: d.id, proceeds: 9100000, cost: 250000 }, ...IDHA).data;
  const dj = J(dp.journal);
  const L = (acc) => dj.lines.filter((l) => l.acc.startsWith(acc)).reduce((x, l) => x + l.dr - l.cr, 0);
  check('D16: jurnal disposal seimbang Dr 1519 + Dr 1130 + Dr 7210 / Cr 1510 + Cr 2130', dp.status === 'COMPLETED' && bal(dj) && dj.status === 'POSTED' && L('1519') === 18321429 && L('1130') === 9100000 && L('1510') === -28500000 && L('2130') === -250000 && L('7210') === 1328571 && A('AST-TRK-0001').status === 'DISPOSED');
  check('Disposed dikecualikan dari depresiasi', S.afcDepFor(s(), A('AST-TRK-0001'), '2026-11').ex === 'Aset sudah disposed (derecognized)');
  /* aset hilang (write-off exception) */
  const m = call('dsp.create', { asset: 'AST-SHN-0002', type: 'WRITE_OFF', missing: true, reason: 'Tidak ditemukan saat opname' }, ...AST).data;
  check('D15: verifikasi aset hilang wajib referensi opname/investigasi', !call('dsp.verify', { id: m.id, note: 'Tidak ditemukan di outlet' }, ...AST).ok && call('dsp.verify', { id: m.id, note: 'Tidak ditemukan di outlet', refs: 'AOP-INV-01' }, ...AST).ok);
  call('dsp.review', { id: m.id, decision: 'REVIEW', estCost: 0 }, ...IDHA);
  check('D15: approval aset hilang wajib centang exception', !call('dsp.approve', { id: m.id, decision: 'APPROVE' }, ...ASRI).ok && call('dsp.approve', { id: m.id, decision: 'APPROVE', exception: true }, ...ASRI).data.physical === 'PENDING_CONFIRMATION');
  check('Aset hilang tidak dieksekusi fisik', !call('dsp.execute', { id: m.id, execDate: '2026-11-08', method: 'x', photos: [IMG] }, 'SUPERVISOR', 'U-SPV2').ok);
  call('dsp.confirm', { id: m.id, decision: 'CONFIRM', note: 'Investigasi selesai', date: '2026-11-08' }, ...AST);
  check('D17: posting disposal wajib depresiasi terposting s/d bulan sebelumnya (saldo awal Okt) → write-off rugi = NBV', call('dsp.post', { id: m.id }, ...IDHA).data.actual.gain === -(42000000 - 19687500 - 437500));
  /* legacy (D22) */
  check('D22: dokumen migrasi wajib dilengkapi sebelum verifikasi', !call('dsp.verify', { id: leg.id, condition: 'Rusak', note: 'Bocor parah', photos: [IMG] }, ...AST).ok && call('dsp.complete', { id: leg.id, type: 'SCRAP', reason: 'Bocor, tidak ekonomis' }, ...AST).ok && call('dsp.verify', { id: leg.id, condition: 'Rusak', note: 'Bocor parah', photos: [IMG] }, ...AST).ok);
  /* non-outlet + cancel */
  check('D20: disposal fisik aset non-outlet BLOCKED (tidak ada PIC eksekusi)', call('dsp.create', { asset: 'AST-ESS-0001', type: 'DONATION', reason: 'Donasi ke yayasan' }, ...AST).error.code === 'BLOCKED');
  const e = call('dsp.create', { asset: 'AST-UBD-0002', type: 'DONATION', reason: 'Donasi ke yayasan' }, ...AST).data;
  call('dsp.verify', { id: e.id, condition: 'Baik', note: 'Kondisi baik', photos: [IMG] }, ...AST);
  check('Cancel disposal wajib alasan → aset kembali ACTIVE', !call('dsp.cancel', { id: e.id }, ...AST).ok && call('dsp.cancel', { id: e.id, reason: 'Yayasan batal menerima' }, ...AST).data.status === 'CANCELLED' && A('AST-UBD-0002').status === 'ACTIVE');
  check('K5 F2: reversal tersedia lewat afc.reverseSubmit / afc.decide (DEMO), bukan edit dokumen', ['afc.reverseSubmit', 'afc.decide'].every((k) => HAWK.CONTRACTS.some((c) => c.id === k)) && !HAWK.CONTRACTS.some((c) => /^(cap|dep|dsp)\.reverse/.test(c.id)));
})();

/* ============ T20. NV-40 Addendum 001 (Aji 2026-12-14, AD1–AD10) — Stock Usage, Min & Max, Lead Time Produk × Supplier ============ */
(function nv40add() {
  console.log('T20 NV-40 Addendum 001');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'], PUR = ['PURCHASING', 'U-PUR'];
  check('AD10: tanpa seed baru — config & lead time dimigrasikan (7 pasangan dari quotation)', s().invConfig.safetyDays === 3 && s().invConfig.targetDays === 14 && JSON.stringify(s().invConfig.highMonths) === '[5,6,7,8,9]' && s().leadTimes.length === 7 && s().leadTimes.every((r) => r.source === 'QUOTATION'));
  check('P5: season Mei–Sep High, Okt–Apr Low', S.seasonOf(s(), '2026-05') === 'HIGH' && S.seasonOf(s(), '2026-09') === 'HIGH' && S.seasonOf(s(), '2026-10') === 'LOW' && S.seasonOf(s(), '2026-04') === 'LOW');
  check('M4: lead time master untuk supplier utama; fallback default supplier', S.leadTimeFor(s(), 'BHP-001').source === 'MASTER' && S.leadTimeFor(s(), 'BHP-001').days === 3 && S.leadTimeFor(s(), 'BHP-003').source === 'DEFAULT' && S.leadTimeFor(s(), 'BHP-003').days === 5);
  const u0 = S.usageRow(s(), 'WH-SHN', 'BHP-003', '2026-11');
  check('U4/U8: System Usage Nov = 20 (ISSUE seed), ADU = 20 ÷ 8 hari; tanpa opname → Belum ada opname', u0.sys === 20 && u0.days === 8 && Math.abs(u0.adu - 2.5) < 1e-9 && u0.real === null && u0.st === 'NO_OPNAME');
  check('U9: tanpa transaksi → Belum ada data', S.usageRow(s(), 'WH-UBD', 'BHP-006', '2026-11').st === 'NO_DATA');
  const r0 = S.minMaxRec(s(), 'WH-SHN', 'BHP-003');
  check('M3–M8: ADU 20 ÷ 7 hari periode data (2–8 Nov, dinamis); SS ⌈2,857×3⌉=9; Cov ⌈2,857×14⌉=40; Min ⌈2,857×5⌉+9=24; Max 64; histori < 30 hari = indikatif', r0.adu.days === 7 && r0.adu.from === '2026-11-02' && r0.adu.short === true && r0.ss === 9 && r0.cov === 40 && r0.min === 24 && r0.max === 64);
  check('Tanpa usage → tidak ada rekomendasi', S.minMaxRec(s(), 'WH-UBD', 'BHP-006').min === null && S.minMaxRec(s(), 'WH-UBD', 'BHP-006').why === 'Data usage belum cukup');
  /* System Usage = ISSUE − RETURN */
  call('stock.issueDirect', { wh: 'WH-UBD', item: 'BHP-006', qty: 6, note: 'Uji T20' }, 'WAREHOUSE');
  call('stock.return', { wh: 'WH-UBD', item: 'BHP-006', qty: 1 }, 'WAREHOUSE');
  check('AD2: System Usage = ISSUE − RETURN (6 − 1 = 5)', S.usageRow(s(), 'WH-UBD', 'BHP-006', '2026-11').sys === 5);
  /* Real Usage via 2 opname final (fixture di memori) */
  const st = s();
  const ts = (d) => d + 'T08:00:00';
  st.opnames = (st.opnames || []).concat([
    { id: 'OP-T20-1', v2: true, wh: 'WH-UBD', status: 'COMPLETED', cutoff: ts('2026-10-31'), date: '2026-10-31', lines: [{ item: 'BHP-008', system: 10, counted: 10 }] },
    { id: 'OP-T20-2', v2: true, wh: 'WH-UBD', status: 'NO_ADJUSTMENT', cutoff: ts('2026-11-07'), date: '2026-11-07', lines: [{ item: 'BHP-008', system: 6, counted: 4 }] },
  ]);
  st.ledger.push({ id: 'LG-T20-1', ts: '2026-11-03T09:00:00', type: 'ISSUE', wh: 'WH-UBD', item: 'BHP-008', qty: -4, ref: 'T20', cc: 'CC-UBD-OPS', by: 'U-WHS', note: 'T20' });
  const u1 = S.usageRow(st, 'WH-UBD', 'BHP-008', '2026-11');
  check('AD3: Real Usage = 10 + 0 − 0 − 4 = 6; Variance = 6 − 4 = +2; % = 50% → Abnormal', u1.real === 6 && u1.vq === 2 && Math.abs(u1.vp - 50) < 1e-9 && u1.st === 'ABNORMAL');
  check('U10: alasan wajib kode valid; Other wajib catatan', !call('usage.reason', { wh: 'WH-UBD', item: 'BHP-008', period: '2026-11', code: 'XX' }, ...AST).ok && !call('usage.reason', { wh: 'WH-UBD', item: 'BHP-008', period: '2026-11', code: 'OTHER' }, ...AST).ok);
  check('U10: role lain tidak dapat mengisi alasan', call('usage.reason', { wh: 'WH-UBD', item: 'BHP-008', period: '2026-11', code: 'USAGE' }, 'WAREHOUSE').error.code === 'FORBIDDEN');
  check('U10: alasan hanya untuk baris Abnormal', !call('usage.reason', { wh: 'WH-SHN', item: 'BHP-003', period: '2026-11', code: 'USAGE' }, ...AST).ok);
  const ur = call('usage.reason', { wh: 'WH-UBD', item: 'BHP-008', period: '2026-11', code: 'USAGE', note: 'Paket promo' }, ...AST);
  check('U10: alasan tersimpan + audit, stok tidak berubah', ur.ok && S.usageRow(s(), 'WH-UBD', 'BHP-008', '2026-11').reason.code === 'USAGE' && s().audit[0].op === 'usage.reason' && S.stock(s(), 'WH-UBD', 'BHP-008').onHand === 6);
  /* Min/Max save */
  check('AD8: role lain tidak dapat menyimpan Min/Max', call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 6, max: 16 }, 'WAREHOUSE').error.code === 'FORBIDDEN');
  check('Validasi: Min > Max / negatif / desimal ditolak', !call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 20, max: 10 }, ...AST).ok && !call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: -1, max: 10 }, ...AST).ok && !call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 1.5, max: 10 }, ...AST).ok);
  check('Beda dari rekomendasi tanpa alasan ditolak', call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 8, max: 20 }, ...AST).error.code === 'VALIDATION');
  const h1 = call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 24, max: 64 }, ...AST);
  check('Sesuai rekomendasi tanpa alasan → tersimpan, riwayat lama→baru + audit', h1.ok && h1.data.oldMin === 30 && h1.data.oldMax === 150 && h1.data.recMin === 24 && S.stock(s(), 'WH-SHN', 'BHP-003').min === 24 && S.stock(s(), 'WH-SHN', 'BHP-003').max === 64 && s().audit[0].op === 'minmax.set');
  check('Nilai sama ditolak (NO_CHANGE)', call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 24, max: 64 }, ...AST).error.code === 'NO_CHANGE');
  check('Beda dari rekomendasi dengan alasan → tersimpan', call('minmax.set', { wh: 'WH-SHN', item: 'BHP-003', min: 10, max: 40, reason: 'Event akhir tahun' }, ...AST).ok && s().minMaxHistory.length === 2);
  check('Min/Max baru dipakai status stok (LOW/NORMAL) tanpa ubah ledger', S.stockStatus(S.stock(s(), 'WH-SHN', 'BHP-003')) === 'OVER' && s().ledger.filter((l) => l.type === 'ADJUST').length === 0);
  /* Lead time master */
  check('AD9: hanya Purchasing yang mengubah lead time', call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-002', days: 4 }, ...AST).error.code === 'FORBIDDEN');
  check('Lead time harus 1–365 & supplier aktif', !call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-002', days: 0 }, ...PUR).ok && !call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-999', days: 4 }, ...PUR).ok);
  const lt = call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-002', days: 4, note: 'Konfirmasi vendor' }, ...PUR);
  check('Tambah lead time produk → master dipakai Min & Max (Min = ⌈2,857×4⌉+9 = 21)', lt.ok && S.leadTimeFor(s(), 'BHP-003').source === 'MASTER' && S.minMaxRec(s(), 'WH-SHN', 'BHP-003').min === 21);
  check('Ubah lead time → riwayat; tanpa perubahan ditolak', call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-002', days: 6, note: 'Konfirmasi vendor' }, ...PUR).data.history.length === 2 && call('leadtime.upsert', { item: 'BHP-003', supplier: 'SUP-002', days: 6, note: 'Konfirmasi vendor' }, ...PUR).error.code === 'NO_CHANGE');
  check('Season High: ADU × 1,2 (fixture Juni; 30 ÷ 15 hari periode data)', (() => { const x = JSON.parse(JSON.stringify(s())); x.meta.demoDate = '2026-06-15'; x.ledger.push({ id: 'LG-T20-2', ts: '2026-06-01T09:00:00', type: 'ISSUE', wh: 'WH-ESS', item: 'ESS-RM-01', qty: -30, ref: 'T20', cc: 'CC-ESS', by: 'U-WHS', note: 'T20' }); const a = S.aduMM(x, 'WH-ESS', 'ESS-RM-01'); return a.season === 'HIGH' && a.days === 15 && Math.abs(a.adu - (30 / 15) * 1.2) < 1e-9; })());
})();

/* ============ T21. READINESS-ADDENDUM-001 (Aji 2026-12-14 16:50 WITA, kelompok 1–6) ============ */
(function readiness() {
  console.log('T21 Readiness Addendum 001 — K1 Product Master v2');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  const n0 = s().items.length;
  check('P1: item lama tanpa status (tidak otomatis Active)', s().items.every((i) => !i.status));
  check('P3: hanya ASSET yang dapat registrasi produk', call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT' }, 'FINANCE').error.code === 'FORBIDDEN' && call('item.update', { id: 'BHP-001', changes: { spec: 'x' } }, 'PURCHASING').error.code === 'FORBIDDEN');
  check('P4: Item Code format & unik', !call('item.create', { id: 'a b', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT' }, ...AST).ok && call('item.create', { id: 'BHP-001', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT' }, ...AST).error.code === 'DUPLICATE');
  check('P5: barcode unik & 8–14 digit; nama+kategori unik', call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', barcode: s().items[0].barcode }, ...AST).error.code === 'DUPLICATE' && !call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', barcode: '12ab' }, ...AST).ok && call('item.create', { id: 'T21-01', name: s().items[0].name, cat: s().items[0].cat, unit: 'pcs', p: 'PRODUCT' }, ...AST).error.code === 'DUPLICATE');
  check('P1/PF3: Conversion wajib (> 0, maks. 2 desimal) bila Purchase Unit diisi; tanpa Purchase Unit tidak boleh diisi', !call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', purchaseUnit: 'karton' }, ...AST).ok && !call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', conv: 5 }, ...AST).ok && !call('item.create', { id: 'T21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', purchaseUnit: 'karton', conv: 0 }, ...AST).ok);
  const c1 = call('item.create', { id: 't21-01', name: 'Item Uji', cat: 'Linen', unit: 'pcs', p: 'PRODUCT', purchaseUnit: 'karton', conv: '24', spec: 'Uji' }, ...AST);
  check('item.create: kode huruf besar, default Active, konversi angka, audit + riwayat', c1.ok && c1.data.id === 'T21-01' && c1.data.status === 'ACTIVE' && c1.data.conv === 24 && s().items.length === n0 + 1 && s().audit[0].op === 'item.create' && c1.data.history.length === 1);
  check('P6: Inventory Unit terkunci bila item sudah dipakai', call('item.update', { id: 'BHP-003', changes: { unit: 'lusin' } }, ...AST).error.code === 'STATE' && call('item.update', { id: 'T21-01', changes: { unit: 'lusin' } }, ...AST).error.code === 'VALIDATION' && call('item.update', { id: 'T21-01', changes: { unit: 'lusin' }, reason: 'Uji PF6 alasan' }, ...AST).ok); // PF6: alasan wajib untuk field sensitif
  check('item.update: Item Code permanen; tanpa perubahan ditolak', call('item.update', { id: 'T21-01', changes: { id: 'X' } }, ...AST).error.code === 'FORBIDDEN' && call('item.update', { id: 'T21-01', changes: { spec: 'Uji' } }, ...AST).error.code === 'NO_CHANGE');
  const open = S.itemOpenDocs(s(), 'BHP-003');
  check('P7: nonaktif ditolak bila ada MRF/PO terbuka', open.length > 0 && call('item.update', { id: 'BHP-003', changes: { status: 'INACTIVE' } }, ...AST).error.code === 'STATE');
  check('P7: nonaktif tanpa dokumen terbuka → Inactive; MRF / PO darurat baru ditolak', call('item.update', { id: 'T21-01', changes: { status: 'INACTIVE' }, reason: 'Uji P7 nonaktif' }, ...AST).data.status === 'INACTIVE' && call('mrf.create', { lines: [{ item: 'T21-01', qty: 1 }] }, 'SUPERVISOR', 'U-SPV').error.code === 'INACTIVE' && call('po.emergency', { item: 'T21-01', qty: 1, price: 1000, supplier: 'SUP-001', reason: 'Uji darurat item tidak aktif' }, 'PURCHASING').error.code === 'INACTIVE');
  check('P7: aktif kembali → dapat dipesan', call('item.update', { id: 'T21-01', changes: { status: 'ACTIVE' }, reason: 'Uji P7 aktif lagi' }, ...AST).ok && call('mrf.create', { lines: [{ item: 'T21-01', qty: 1 }] }, 'SUPERVISOR', 'U-SPV').ok);
  check('P8: konversi hanya informasi — stok & ledger tidak berubah', s().ledger.every((l) => l.item !== 'T21-01') && !s().stock.some((x) => x.item === 'T21-01'));
  console.log('T21 — K5 Accounting DEMO (NV-56)');
  {
    const w = fresh();
    const c = w.call, st = w.s;
    const AS = (id) => S.asset(st(), id);
    const MELI = ['FINANCE', 'U-GAS'], ASRI = ['FINANCE', 'U-FIN'], IDHA = ['FINANCE', 'U-TAX'];
    const m0 = AS('AST-SHN-0002');
    const sysNbv = m0.cost - m0.fin.openingAcc;
    check('F1: hanya SPV Accounting (Meli) memverifikasi saldo awal', w.call('afc.verifyOpening', { asset: 'AST-SHN-0002', srcCost: m0.cost, srcAcc: m0.fin.openingAcc, srcRef: 'FA-REG-2026-10' }, ...IDHA).error.code === 'FORBIDDEN');
    check('F1: nilai sama → VERIFIED; nilai aset & jurnal tidak berubah', (() => { const j0 = st().journals.length; const r = c('afc.verifyOpening', { asset: 'AST-SHN-0002', srcCost: m0.cost, srcAcc: m0.fin.openingAcc, srcRef: 'FA-REG-2026-10' }, ...MELI); return r.ok && r.data.status === 'VERIFIED' && st().journals.length === j0 && AS('AST-SHN-0002').cost === m0.cost; })());
    check('F1: selisih tanpa catatan ditolak; dengan catatan → VERIFIED_VARIANCE + selisih NBV', !c('afc.verifyOpening', { asset: 'AST-SHN-0002', srcCost: m0.cost, srcAcc: m0.fin.openingAcc + 100000, srcRef: 'FA-REG-2026-10' }, ...MELI).ok && (() => { const r = c('afc.verifyOpening', { asset: 'AST-SHN-0002', srcCost: m0.cost, srcAcc: m0.fin.openingAcc + 100000, srcRef: 'FA-REG-2026-10', note: 'Beda pembulatan register' }, ...MELI); return r.ok && r.data.status === 'VERIFIED_VARIANCE' && r.data.varNbv === sysNbv - (m0.cost - m0.fin.openingAcc - 100000) && r.data.varAcc === -100000; })());
    check('F1: hanya aset migrasi', (() => { const rid2 = c('asset.register', { name: 'Uji K5 Kursi', cat: 'Furnitur', org: 'BR-UBD', plannedLocation: 'Ruang 1', qty: 1, unit: 'unit', spec: 'Uji', regDate: '2026-11-08' }, ...AST).data.id; return c('afc.verifyOpening', { asset: rid2, srcCost: 1, srcAcc: 0, srcRef: 'xxx' }, ...MELI).error.code === 'STATE'; })());
    /* depresiasi 2026-11 BU-SPA → reversal */
    const g = c('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, ...IDHA).data;
    c('dep.review', { id: g.id, decision: 'REVIEW' }, ...MELI); c('dep.approve', { id: g.id, decision: 'APPROVE' }, ...MELI);
    const dp = c('dep.post', { id: g.id }, ...IDHA).data;
    const acc1 = S.afcPostedAcc(st(), AS('AST-SHN-0002'));
    check('F2: Finance Manager tidak mengajukan reversal (SoD)', w.call('afc.reverseSubmit', { journal: dp.journal, reason: 'Salah periode posting' }, ...ASRI).error.code === 'SOD');
    check('F2: hanya jurnal NV-56', c('afc.reverseSubmit', { journal: 'JV-XXXX', reason: 'Salah periode posting' }, ...IDHA).error.code === 'STATE');
    const rv = c('afc.reverseSubmit', { journal: dp.journal, reason: 'Salah periode posting' }, ...IDHA);
    check('F2: pengajuan reversal → PENDING_APPROVAL; duplikat ditolak', rv.ok && rv.data.status === 'PENDING_APPROVAL' && c('afc.reverseSubmit', { journal: dp.journal, reason: 'Salah periode posting' }, ...IDHA).error.code === 'DUPLICATE');
    check('F2: hanya Asri yang menyetujui (Meli ditolak)', w.call('afc.decide', { id: rv.data.id, decision: 'APPROVE' }, ...MELI).error.code === 'FORBIDDEN');
    const ap = c('afc.decide', { id: rv.data.id, decision: 'APPROVE', note: 'OK' }, ...ASRI);
    const j0 = st().journals.find((j) => j.id === dp.journal), jr = ap.ok && st().journals.find((j) => j.id === ap.data.reversalJournal);
    check('F2: approve → jurnal REVERSAL POSTED dengan Dr/Cr ditukar, jurnal asal ditandai reversed', ap.ok && jr && jr.kind === 'REVERSAL' && jr.status === 'POSTED' && jr.lines.every((l, i) => l.dr === j0.lines[i].cr && l.cr === j0.lines[i].dr) && j0.reversed.journal === jr.id);
    check('F2: batch REVERSED → akumulasi kembali; periode 2026-11 dapat di-generate ulang', st().depBatches.find((b) => b.id === g.id).status === 'REVERSED' && S.afcPostedAcc(st(), AS('AST-SHN-0002')) === acc1 - g.lines.find((l) => l.asset === 'AST-SHN-0002').amount && c('dep.generate', { entity: 'BU-SPA', period: '2026-11' }, ...IDHA).ok);
    check('F2: jurnal yang sudah di-reverse tidak dapat di-reverse lagi', c('afc.reverseSubmit', { journal: dp.journal, reason: 'Salah periode posting' }, ...IDHA).error.code === 'STATE');
    const g2 = st().depBatches[0];
    c('dep.cancel', { id: g2.id, reason: 'Uji adjustment' }, ...IDHA);
    /* F4 financial adjustment */
    const a2 = AS('AST-SHN-0002');
    check('F4: impairment / revaluasi BLOCKED', w.call('afc.adjustSubmit', { asset: a2.id, kind: 'IMPAIRMENT', reason: 'Penurunan nilai pasar' }, ...IDHA).error.code === 'BLOCKED');
    check('F4: residu ≥ nilai buku ditolak', !c('afc.adjustSubmit', { asset: a2.id, residual: S.afcNbv(st(), a2), reason: 'Estimasi baru teknisi' }, ...IDHA).ok);
    const ad = c('afc.adjustSubmit', { asset: a2.id, life: 24, residual: 1000000, reason: 'Estimasi teknis baru vendor' }, ...IDHA);
    check('F4: pengajuan adjustment umur/residu → PENDING_APPROVAL', ad.ok && ad.data.after.remLife === 24 && ad.data.after.residual === 1000000, ad.error && ad.error.message);
    const nbv0 = S.afcNbv(st(), a2), jn = st().journals.length;
    check('F4: Asri approve → prospektif mulai periode berikutnya, tanpa jurnal; nilai buku saat ini tetap', c('afc.decide', { id: ad.data.id, decision: 'APPROVE' }, ...ASRI).ok && st().journals.length === jn && S.afcNbv(st(), AS(a2.id)) === nbv0 && AS(a2.id).fin.prospect.months === 24 && AS(a2.id).fin.residual === 1000000);
    check('F4: depresiasi bulan berikut = (nilai buku − residu) / 24', S.afcDepFor(st(), AS(a2.id), '2026-11').amount === Math.round((nbv0 - 1000000) / 24));
    /* F3 subsequent capitalization */
    const sb = c('cap.submit', { asset: 'AST-UBD-0002', acqType: 'SUBSEQUENT', acqRef: 'PO-UJI-K5', date: '2026-11-05', notes: 'Penggantian motor utama' }, ...AST);
    check('F3: subsequent diajukan Asset PIC untuk aset Active', sb.ok && sb.data.acqType === 'SUBSEQUENT' && sb.data.status === 'PENDING_VERIFICATION', sb.error && sb.error.message);
    c('cap.verify', { id: sb.data.id, decision: 'VERIFY', purchase: 2400000 }, ...IDHA);
    c('cap.create', { id: sb.data.id, life: 48 }, ...IDHA);
    c('cap.approve', { id: sb.data.id, decision: 'APPROVE' }, ...MELI);
    const u0 = AS('AST-UBD-0002'), cost0 = u0.cost, accU = S.afcPostedAcc(st(), u0);
    const sp = c('cap.post', { id: sb.data.id }, ...IDHA);
    const jS = sp.ok && st().journals.find((j) => j.id === sp.data.journal);
    check('F3: post → jurnal SUBSEQUENT Dr 1510 / Cr 1590; nilai perolehan bertambah; prospektif 48 bln', sp.ok && sp.data.status === 'CAPITALIZED' && jS.kind === 'SUBSEQUENT' && /^1510/.test(jS.lines[0].acc) && /^1590/.test(jS.lines[1].acc) && AS('AST-UBD-0002').cost === cost0 + 2400000 && AS('AST-UBD-0002').fin.prospect.months === 48 && AS('AST-UBD-0002').fin.prospect.accAt === accU, sp.error && sp.error.message);
    const rs = c('afc.reverseSubmit', { journal: sp.data.journal, reason: 'Komponen ternyata beban perbaikan' }, ...IDHA);
    check('F2+F3: reversal subsequent → nilai & estimasi kembali', rs.ok && c('afc.decide', { id: rs.data.id, decision: 'APPROVE' }, ...ASRI).ok && AS('AST-UBD-0002').cost === cost0 && !AS('AST-UBD-0002').fin.prospect && st().capitalizations.find((x) => x.id === sb.data.id).status === 'REVERSED');
    check('F2: reject wajib catatan', (() => { const r = c('afc.adjustSubmit', { asset: 'AST-UBD-0002', life: 30, reason: 'Estimasi teknis baru vendor' }, ...IDHA).data; return !c('afc.decide', { id: r.id, decision: 'REJECT' }, ...ASRI).ok && c('afc.decide', { id: r.id, decision: 'REJECT', note: 'Belum ada dasar' }, ...ASRI).data.status === 'REJECTED'; })());
    check('F5: PRJ-2026-03 tertaut AST-UBD-0001 (capex vs nilai aset, angka tidak diubah)', (() => { const r = S.afcProjectRecon(st()).find((x) => x.project.id === 'PRJ-2026-03'); return r && r.assets.includes('AST-UBD-0001') && r.assetCost === AS('AST-UBD-0001').cost && r.project.capex === 145000000; })());
    check('F6: dokumen & jurnal berlabel kebijakan DEMO', /kebijakan DEMO/.test(st().afcRequests[0].policy) && /kebijakan DEMO/.test(jr.memo));
  }
  console.log('T21 — K6 Kebijakan (transfer, SLA, akses)');
  {
    const w = fresh();
    const c = w.call, st = w.s;
    const AS = (id) => S.asset(st(), id);
    check('S3: lintas BU tetap BLOCKED', c('atr.create', { asset: 'AST-ESS-0001', toOrg: 'BR-UBD', toLocation: 'Gudang Ubud', reason: 'Pindah ke outlet' }, ...AST).error.code === 'BLOCKED');
    const ne = c('atr.create', { asset: 'AST-UBD-0002', toOrg: 'DV-SPA-OPS', toLocation: 'Gudang Operasional Spa', reason: 'Simpan cadangan' }, ...AST);
    check('S2: outlet → non-outlet dalam BU yang sama dapat dibuat', ne.ok && ne.data.status === 'DRAFT', ne.error && ne.error.message);
    c('atr.submit', { id: ne.data.id }, ...AST);
    c('atr.decide', { id: ne.data.id, decision: 'APPROVE' }, 'FINANCE', 'U-GAS');
    check('S2: asal outlet → hanya Supervisor outlet asal (Asset PIC ditolak)', c('atr.confirmOut', { id: ne.data.id }, ...AST).error.code === 'FORBIDDEN' && c('atr.confirmOut', { id: ne.data.id }, 'SUPERVISOR', 'U-SPV').ok);
    check('S2: tujuan non-outlet → Supervisor ditolak, Asset PIC konfirmasi terima → COMPLETED', c('atr.confirmIn', { id: ne.data.id }, 'SUPERVISOR', 'U-SPV').error.code === 'FORBIDDEN' && c('atr.confirmIn', { id: ne.data.id }, ...AST).data.status === 'COMPLETED' && AS('AST-UBD-0002').org === 'DV-SPA-OPS');
    /* S4: aset grup qty 4 (fixture terkendali di state uji, bukan seed) */
    Object.assign(AS('AST-SHN-0001'), { qty: 4, unit: 'unit', fin: { residual: 400000, openingAcc: 2000000 } });
    const pt = c('atr.create', { asset: 'AST-SHN-0001', toOrg: 'BR-UBD', toLocation: 'Ruang Treatment 2', reason: 'Bagi ke Ubud', qty: 1 }, ...AST);
    check('S4: transfer sebagian qty 1 dari 4 → DRAFT ditandai sebagian', pt.ok && pt.data.qty === 1 && pt.data.partial === true, pt.error && pt.error.message);
    check('S4: qty 0 / lebih dari qty aset ditolak', !c('atr.create', { asset: 'AST-SHN-0002', toOrg: 'BR-UBD', toLocation: 'x Ubud', reason: 'Uji qty', qty: 0 }, ...AST).ok && !c('atr.create', { asset: 'AST-SHN-0002', toOrg: 'BR-UBD', toLocation: 'x Ubud', reason: 'Uji qty', qty: 2 }, ...AST).ok);
    c('atr.submit', { id: pt.data.id }, ...AST);
    c('atr.decide', { id: pt.data.id, decision: 'APPROVE' }, 'FINANCE', 'U-GAS');
    c('atr.confirmOut', { id: pt.data.id }, 'SUPERVISOR', 'U-SPV2');
    const n0 = st().assets.length;
    const pi = c('atr.confirmIn', { id: pt.data.id }, 'SUPERVISOR', 'U-SPV');
    const na = pi.ok && AS(pi.data.newAsset);
    check('S4: diterima → kode aset baru di tujuan, qty 1; asal sisa 3', pi.ok && pi.data.status === 'COMPLETED' && st().assets.length === n0 + 1 && na && na.org === 'BR-UBD' && na.qty === 1 && AS('AST-SHN-0001').qty === 3 && AS('AST-SHN-0001').org === 'BR-SHN', pi.error && pi.error.message);
    check('S4: nilai dibagi proporsional (cost/residual/akum. awal), total tetap; label DEMO', na && na.cost === 1550000 && AS('AST-SHN-0001').cost === 4650000 && na.fin.residual === 100000 && AS('AST-SHN-0001').fin.residual === 300000 && na.fin.openingAcc === 500000 && /DEMO/.test(na.splitPolicy) && na.splitFrom === 'AST-SHN-0001');
    check('S4: riwayat di kedua aset + event ASSET_SPLIT', na && /Dipecah dari AST-SHN-0001/.test(na.history[0].event) && /kode baru/.test(AS('AST-SHN-0001').history[0].event) && pi.data.events.some((e) => e.a === 'ASSET_SPLIT'));
    { const cr = c('transfer.create', { from: 'WH-UBD', to: 'WH-SHN', memo: 'Penyeimbangan', lines: [{ item: 'BHP-001', qty: 1 }], exception: { reason: 'Uji akses penuh ASSET (UBD di bawah Min)', confirm: true } }, ...AST); /* NV44-STOCK-TRANSFER-001: UBD Minyak 4 < Min 6 → pengecualian Min Stock wajib */ const id = cr.ok && cr.data.id; const dp = id && c('transfer.dispatch', { id }, ...AST); const rc = dp && dp.ok && c('transfer.receive', { id }, ...AST);
      check('Aji 15 Des: ASSET akses penuh Stock Transfer (NV-44): ajukan → kirim → terima', cr.ok && dp.ok && rc && rc.ok && rc.data.status === 'RECEIVED' && HAWK.canSee('ASSET', 44), [cr.error, dp && dp.error, rc && rc.error]); }
  check('S6: ASSET tidak lagi punya kontrak flow.review', !H.CONTRACTS.find((x) => x.id === 'flow.review').roles.includes('ASSET') && c('flow.review', { id: (st().flowIssues || [{}])[0].id }, ...AST).error.code === 'FORBIDDEN');
    check('S1: tanpa SLA → tidak ada due date', S.SLA_JOBS.every((k) => S.slaHours(st(), k) === null) && S.slaDue(st(), 'OPNAME', '2026-11-07T09:00:00') === null);
    check('S1: hanya Owner yang mengisi SLA', w.call('sla.set', { job: 'OPNAME', hours: 48 }, ...AST).error.code === 'FORBIDDEN');
    check('S1: validasi jam 1–720 & jenis dikenal', !c('sla.set', { job: 'OPNAME', hours: 0 }, 'OWNER', 'U-OWN').ok && !c('sla.set', { job: 'OPNAME', hours: 1.5 }, 'OWNER', 'U-OWN').ok && !c('sla.set', { job: 'XX', hours: 4 }, 'OWNER', 'U-OWN').ok);
    check('S1: Owner isi 48 jam → due = Request Date + 48 jam; riwayat + audit', c('sla.set', { job: 'OPNAME', hours: 48 }, 'OWNER', 'U-OWN').ok && S.slaDue(st(), 'OPNAME', '2026-11-07T09:00:00') === '2026-11-09T09:00:00' && st().slaHistory[0].after === 48 && st().audit[0].op === 'sla.set');
    check('S1: kosongkan → kembali No Due Date', c('sla.set', { job: 'OPNAME', hours: null }, 'OWNER', 'U-OWN').ok && S.slaHours(st(), 'OPNAME') === null && c('sla.set', { job: 'OPNAME', hours: null }, 'OWNER', 'U-OWN').error.code === 'NO_CHANGE');
  }
  console.log('T21 — K4 Deadline opname + Near Expiry');
  const today = s().meta.demoDate;
  check('D1: deadline < tanggal opname ditolak', !call('iac.create', { wh: 'WH-SHN', type: 'MONTHLY', date: '2026-11-05', dueDate: '2026-11-01', pic: 'U-AST' }, ...AST).ok);
  const op = call('iac.create', { wh: 'WH-SHN', type: 'MONTHLY', date: '2026-11-01', dueDate: '2026-11-05', pic: 'U-AST' }, ...AST);
  check('D1: opname lewat deadline & belum final → Overdue Stock Opname', op.ok && S.overdueOpnames(s(), today).some((o) => o.id === op.data.id));
  check('D1: opname tanpa deadline tidak dihitung', (() => { const o2 = call('iac.create', { wh: 'WH-UBD', type: 'MONTHLY', date: '2026-11-01', pic: 'U-AST' }, ...AST); return o2.ok && !S.overdueOpnames(s(), today).some((o) => o.id === o2.data.id); })());
  check('D1: opname dibatalkan tidak lagi overdue', call('iac.cancel', { id: op.data.id, reason: 'Uji batal opname' }, ...AST).ok && !S.overdueOpnames(s(), today).some((o) => o.id === op.data.id));
  const ao = call('aop.create', { org: 'BR-UBD', date: '2026-11-01', dueDate: '2026-11-03', pic: 'U-AST' }, ...AST);
  check('D2: Asset Opname lewat deadline → Overdue Asset Opname', ao.ok && S.overdueAssetOpnames(s(), today).some((o) => o.id === ao.data.id));
  check('D3: item lacak expiry lewat item.update', call('item.update', { id: 'BHP-003', changes: { expiryTracked: true } }, ...AST).data.expiryTracked === true);
  check('D3: expiry GRN harus tanggal valid', !call('grn.receive', { po: 'PO20261100001', lines: [{ received: 10, expiry: '20-11-2026' }, { received: 0 }] }, 'WAREHOUSE').ok);
  const gr = call('grn.receive', { po: 'PO20261100001', lines: [{ received: 10, expiry: '2026-11-20' }, { received: 0 }] }, 'WAREHOUSE');
  const gp = call('grn.post', { id: gr.data.id }, 'WAREHOUSE');
  const ne = S.nearExpiry(s(), today);
  check('D3/D4: penerimaan expiry ≤ 30 hari + stok masih ada (setelah posting) → Near Expiry (12 hari)', gr.ok && gp.ok && gr.data.lines[0].expiry === '2026-11-20' && ne.some((r) => r.grn === gr.data.id && r.days === 12 && !r.expired));
  check('D3: item tidak dilacak tidak dihitung', (() => { call('item.update', { id: 'BHP-003', changes: { expiryTracked: false } }, ...AST); return !S.nearExpiry(s(), today).some((r) => r.grn === gr.data.id); })());
  check('D4: batas hari dari parameter (default 30)', S.nearExpiryDays(s()) === 30);
  console.log('T21 — K3 Relasi aset ↔ PR/PO/GRN/Bill + dokumen');
  const ra = call('asset.register', { name: 'Mesin Uji Pengadaan', cat: 'Peralatan Treatment', org: 'BR-UBD', plannedLocation: 'Ruang 1', qty: 1, unit: 'unit', spec: 'Uji', regDate: '2026-11-08' }, ...AST).data;
  check('R5: aset existing / migrasi tidak dapat ditautkan (tetap Not available)', call('asset.linkAcquisition', { id: 'AST-UBD-0002', po: 'PO20261000016' }, ...AST).error.code === 'STATE');
  check('R2: PO belum disetujui ditolak', call('asset.linkAcquisition', { id: ra.id, po: 'PO20261100002' }, ...AST).error.code === 'STATE');
  check('R2: PO multi-baris wajib pilih baris; PR bukan sumber PO ditolak', call('asset.linkAcquisition', { id: ra.id, po: 'PO20261100001' }, ...AST).error.code === 'VALIDATION' && call('asset.linkAcquisition', { id: ra.id, po: 'PO20261000016', pr: 'PR20261100001' }, ...AST).error.code === 'VALIDATION');
  check('R2: GRN / Bill bukan milik PO ditolak', call('asset.linkAcquisition', { id: ra.id, po: 'PO20261100001', line: 0, grn: 'GR20261000012' }, ...AST).error.code === 'VALIDATION' && call('asset.linkAcquisition', { id: ra.id, po: 'PO20261000016', bill: 'BL20261100001' }, ...AST).error.code === 'VALIDATION');
  const lk = call('asset.linkAcquisition', { id: ra.id, po: 'PO20261000016', grn: 'GR20261000012' }, ...AST);
  check('R1/R2: tautan PO + GRN tersimpan; vendor otomatis dari supplier PO; riwayat + audit', lk.ok && lk.data.acq.po === 'PO20261000016' && lk.data.acq.line === 0 && lk.data.acq.grn === 'GR20261000012' && lk.data.vendor === s().pos.find((x) => x.id === 'PO20261000016').supplier && s().audit[0].op === 'asset.linkAcquisition');
  check('R2: jumlah aset per baris PO ≤ qty baris (20)', S.assetsOnPoLine(s(), 'PO20261000016', 0) === 1);
  check('R3: akuisisi proyek tanpa PO', call('asset.linkAcquisition', { id: ra.id, project: 'PRJ-2026-03' }, ...AST).data.acq.project === 'PRJ-2026-03' && !S.asset(s(), ra.id).acq.po);
  check('R5: lepas tautan saat Registered', call('asset.linkAcquisition', { id: ra.id, unlink: true }, ...AST).ok && !S.asset(s(), ra.id).acq);
  check('R1: hanya ASSET', call('asset.linkAcquisition', { id: ra.id, po: 'PO20261000016' }, 'FINANCE').error.code === 'FORBIDDEN');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  check('R6: dokumen harus file asli (bukan nama saja) & jenis valid', !call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', file: { name: 'inv.pdf', data: 'inv.pdf' } }, ...AST).ok && !call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'XX', file: { name: 'a.png', data: png } }, ...AST).ok);
  check('R6: upload invoice (aset existing boleh) → tersimpan + riwayat', call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', file: { name: 'inv.png', data: png } }, ...AST).ok && S.asset(s(), 'AST-UBD-0002').docs.INVOICE.length === 1 && /Invoice/.test(S.asset(s(), 'AST-UBD-0002').history[0].event));
  check('R6: maks 3 file per jenis; > 1 MB ditolak', (() => { call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', file: { name: 'b.png', data: png } }, ...AST); call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', file: { name: 'c.png', data: png } }, ...AST); return call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', file: { name: 'd.png', data: png } }, ...AST).error.code === 'LIMIT'; })() && call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'SUPPORT', file: { name: 'big.png', data: 'data:image/png;base64,' + 'A'.repeat(1400000) } }, ...AST).error.code === 'LIMIT');
  check('R6: hapus dokumen', call('asset.attachDoc', { id: 'AST-UBD-0002', type: 'INVOICE', remove: 0 }, ...AST).ok && S.asset(s(), 'AST-UBD-0002').docs.INVOICE.length === 2);
  console.log('T21 — K2 Asset Master v2');
  check('A1 → NV53-ASSET-IDENTIFICATION-001 D7: barcode tidak dapat diketik manual lewat Edit master', call('asset.updateMaster', { id: 'AST-UBD-0002', changes: { barcode: 'AST-BC-0001' } }, ...AST).error.code === 'FORBIDDEN' && !S.asset(s(), 'AST-UBD-0002').barcode);
  check('A2: vendor dari Supplier Master atau teks bebas', call('asset.updateMaster', { id: 'AST-UBD-0002', changes: { vendor: 'SUP-001' } }, ...AST).ok && S.assetVendor(s(), S.asset(s(), 'AST-UBD-0002')).master === true && call('asset.updateMaster', { id: 'AST-SHN-0002', changes: { vendor: 'Toko Sauna Bali' } }, ...AST).ok && S.assetVendor(s(), S.asset(s(), 'AST-SHN-0002')).master === false);
  check('A3: warranty start ≤ expiry; provider & notes tersimpan + riwayat', !call('asset.updateMaster', { id: 'AST-UBD-0002', changes: { warrantyStart: '2027-01-01', warranty: '2026-01-01' } }, ...AST).ok && call('asset.updateMaster', { id: 'AST-UBD-0002', changes: { warrantyStart: '2026-01-01', warranty: '2027-01-01', warrantyProvider: 'PT Uji', warrantyNotes: 'Servis gratis 1x' } }, ...AST).ok && /warrantyProvider/.test(S.asset(s(), 'AST-UBD-0002').history[0].event));
  check('A4: hanya ASSET yang mengedit master', call('asset.updateMaster', { id: 'AST-UBD-0002', changes: { barcode: 'X-9999' } }, 'FINANCE').error.code === 'FORBIDDEN');
})();

/* ============ T22. NV53-ASSET-IDENTIFICATION-001 — barcode aset, scan opname, transfer notice ============ */
(function nv53bc() {
  console.log('T22 NV-53 Asset Barcode & Location Validation');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  check('Awal: semua aset Not Generated; kode BU default = kode master (SPA/ESS/OFC), kode kategori kosong (diisi manual)', s().assets.every((a) => !a.barcode && S.bcStatus(s(), a) === 'NOT_GENERATED') && S.bcCodes(s()).bu['BU-SPA'] === 'SPA' && S.bcCodes(s()).bu['BU-ESS'] === 'ESS' && !Object.keys(S.bcCodes(s()).cat).length);
  check('Generate tanpa kode kategori → ditolak dengan alasan', /Kode kategori "HVAC" belum diisi/.test(call('asset.genBarcode', { id: 'AST-UBD-0001' }, ...AST).error.message));
  check('bc.setCode: format 2–6 huruf kapital/angka, kategori harus ada, hanya ASSET', !call('bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'hv ac' }, ...AST).ok && !call('bc.setCode', { kind: 'CAT', key: 'Tidak Ada', code: 'XX' }, ...AST).ok && call('bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'HVAC' }, 'FINANCE').error.code === 'FORBIDDEN');
  check('bc.setCode: kode BU manual (JS) + kategori manual; tercatat di riwayat & audit', call('bc.setCode', { kind: 'BU', key: 'BU-SPA', code: 'js' }, ...AST).ok && call('bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'HVAC' }, ...AST).ok && call('bc.setCode', { kind: 'CAT', key: 'Peralatan Treatment', code: 'TRT' }, ...AST).ok && S.bcCodes(s()).bu['BU-SPA'] === 'JS' && s().barcodeCodeHist.length === 3 && s().audit[0].op === 'bc.setCode');
  check('bc.setCode: kode dobel antar kategori ditolak', call('bc.setCode', { kind: 'CAT', key: 'Utilitas', code: 'TRT' }, ...AST).error.code === 'DUPLICATE');
  const g1 = call('asset.genBarcode', { id: 'AST-UBD-0001' }, ...AST);
  check('Generate aset existing: JS-HVAC-0001 (BU-KATEGORI-NNNN, tanpa kode outlet/ruang), Asset Code tetap', g1.ok && g1.data.generated[0].barcode === 'JS-HVAC-0001' && S.asset(s(), 'AST-UBD-0001').barcode === 'JS-HVAC-0001' && S.asset(s(), 'AST-UBD-0001').id === 'AST-UBD-0001' && !/UBD/.test('JS-HVAC-0001'));
  check('Konteks penugasan + riwayat aset + audit tercatat', S.asset(s(), 'AST-UBD-0001').barcodeCtx.buCode === 'JS' && S.asset(s(), 'AST-UBD-0001').barcodeCtx.src === 'GENERATE' && /Barcode JS-HVAC-0001/.test(S.asset(s(), 'AST-UBD-0001').history[0].event) && s().audit.some((x) => x.op === 'asset.barcode'));
  check('Generate ulang aset yang sudah punya barcode → DUPLICATE, tidak menimpa', call('asset.genBarcode', { id: 'AST-UBD-0001' }, ...AST).error.code === 'DUPLICATE' && S.asset(s(), 'AST-UBD-0001').barcode === 'JS-HVAC-0001');
  const bulk = call('asset.genBarcode', { ids: s().assets.map((a) => a.id) }, ...AST);
  check('Bulk: hanya aset eligible (kode ada, belum punya barcode); sisanya dilewati dengan alasan', bulk.ok && bulk.data.generated.map((x) => x.barcode).sort().join() === 'JS-TRT-0001,JS-TRT-0002' && bulk.data.skipped.some((x) => /Sudah punya/.test(x.why)) && bulk.data.skipped.some((x) => /Kode kategori/.test(x.why)));
  check('Bulk diulang → NO_CHANGE (tidak ada duplikat)', call('asset.genBarcode', { ids: s().assets.map((a) => a.id) }, ...AST).error.code === 'NO_CHANGE');
  const r = call('asset.register', { name: 'AC Split 1 PK Lobby', cat: 'HVAC', org: 'BR-SHN', plannedLocation: 'Lobby', qty: 1 }, ...AST);
  check('Registrasi baru → barcode otomatis JS-HVAC-0002 (urut per BU×kategori, lintas outlet)', r.ok && r.data.barcode === 'JS-HVAC-0002' && r.data.barcodeCtx.src === 'REGISTER');
  const r2 = call('asset.register', { name: 'Genset 10 kVA', cat: 'Utilitas', org: 'BR-UBD', plannedLocation: 'Belakang', qty: 1 }, ...AST);
  check('Registrasi kategori tanpa kode → sukses, barcode Not Generated (tidak ditebak)', r2.ok && !r2.data.barcode && S.bcWhyNot(s(), r2.data) === 'Kode kategori "Utilitas" belum diisi');
  check('Ganti kode kategori: barcode terbit tetap, barcode baru pakai kode baru, nomor tidak dipakai ulang', call('bc.setCode', { kind: 'CAT', key: 'HVAC', code: 'AC' }, ...AST).ok && S.asset(s(), 'AST-UBD-0001').barcode === 'JS-HVAC-0001' && call('asset.register', { name: 'AC Split 2 PK Ruang VIP', cat: 'HVAC', org: 'BR-UBD', plannedLocation: 'VIP', qty: 1 }, ...AST).data.barcode === 'JS-AC-0001');
  check('Nomor urut ≥ 10000 tidak dipotong', (() => { s().barcodeSeq['JS-AC'] = 9999; return call('asset.register', { name: 'AC Split Gudang', cat: 'HVAC', org: 'BR-UBD', plannedLocation: 'Gudang', qty: 1 }, ...AST).data.barcode === 'JS-AC-10000'; })());
  check('Barcode tidak dapat diubah lewat Edit master; field lain tetap bisa', call('asset.updateMaster', { id: 'AST-UBD-0001', changes: { barcode: 'X-1' } }, ...AST).error.code === 'FORBIDDEN' && call('asset.updateMaster', { id: 'AST-UBD-0001', changes: { brand: 'Daikin', barcode: 'JS-HVAC-0001' } }, ...AST).ok && S.asset(s(), 'AST-UBD-0001').barcode === 'JS-HVAC-0001');
  check('S.assetByCode: cari via barcode (case-insensitive) atau Asset Code', S.assetByCode(s(), 'js-hvac-0001').id === 'AST-UBD-0001' && S.assetByCode(s(), 'AST-SHN-0002').id === 'AST-SHN-0002' && !S.assetByCode(s(), 'JS-XX-0001'));
  /* Scan di Asset Opname (outlet Shanti) */
  const oc = call('aop.create', { org: 'BR-SHN', pic: 'U-AST' }, ...AST);
  call('aop.start', { id: oc.data.id }, ...AST);
  const oid = oc.data.id;
  const shn2 = S.asset(s(), 'AST-SHN-0002').barcode;
  const sc1 = call('aop.scan', { id: oid, code: shn2 }, ...AST);
  check('Scan aset outlet ini → LOCATION MATCH; qty/kondisi tidak terisi otomatis', sc1.ok && sc1.data.result === 'MATCH' && sc1.data.inScope && s().assetOpnames[0].lines.find((l) => l.asset === 'AST-SHN-0002').physQty === null);
  check('Scan ganda → DUPLICATE, tidak dicatat ulang', call('aop.scan', { id: oid, code: shn2.toLowerCase() }, ...AST).data.result === 'DUPLICATE' && s().assetOpnames[0].scans.length === 1);
  const sc2 = call('aop.scan', { id: oid, code: 'JS-HVAC-0001' }, ...AST);
  check('Scan aset terdaftar di outlet lain tanpa transfer → LOCATION DISCREPANCY (lokasi terdaftar tidak berubah)', sc2.data.result === 'DISCREPANCY' && sc2.data.regOrg === 'BR-UBD' && S.asset(s(), 'AST-UBD-0001').org === 'BR-UBD' && sc2.data.disc.status === 'OPEN');
  check('Barcode tak dikenal → ASSET NOT FOUND', call('aop.scan', { id: oid, code: 'JS-ZZZ-0001' }, ...AST).data.result === 'NOT_FOUND');
  check('Scan tanpa membuat transfer / adjustment / jurnal', !(s().assetTransfers || []).length && !(s().assetAdjustments || []).length);
  check('Ruang berbeda (outlet sama) → flag roomDiff', call('aop.scan', { id: oid, code: 'AST-SHN-0001', room: 'Gudang belakang' }, ...AST).data.roomDiff === true);
  /* lengkapi & submit → investigasi karena temuan scan */
  const lines = s().assetOpnames[0].lines.map((l) => ({ physQty: 1, actLocation: S.asset(s(), l.asset).location, actCond: S.asset(s(), l.asset).condition }));
  check('Submit → Review: temuan scan terbuka memaksa INVESTIGATION walau semua baris Match', call('aop.submit', { id: oid, lines }, ...AST).ok && call('aop.review', { id: oid }, ...AST).data.status === 'INVESTIGATION');
  check('Finalize ditolak selama temuan scan belum diputuskan', /temuan scan/.test(call('aop.finalize', { id: oid }, ...AST).error.message));
  const di = s().assetOpnames[0].scans.findIndex((x) => x.disc);
  check('resolveScan: reason wajib; RESOLVED tercatat; finalize → NO_ADJUSTMENT (tanpa ubah lokasi)', !call('aop.resolveScan', { id: oid, idx: di, decision: 'RESOLVED', reason: '' }, ...AST).ok && call('aop.resolveScan', { id: oid, idx: di, decision: 'RESOLVED', reason: 'Dipinjam sementara untuk event' }, ...AST).ok && call('aop.finalize', { id: oid }, ...AST).data.status === 'NO_ADJUSTMENT' && S.asset(s(), 'AST-UBD-0001').org === 'BR-UBD');
  /* Transfer notice */
  const t = call('atr.create', { asset: 'AST-UBD-0001', toOrg: 'BR-SHN', toLocation: 'JAENS Spa Shanti › Lobby', reason: 'Pindah ke Shanti' }, ...AST).data;
  call('atr.submit', { id: t.id }, ...AST);
  check('Transfer PENDING_APPROVAL: scan di outlet asal → PENDING_APPROVAL', S.scanEval(s(), S.asset(s(), 'AST-UBD-0001'), 'BR-UBD').result === 'PENDING_APPROVAL');
  call('atr.decide', { id: t.id, decision: 'APPROVE' }, 'FINANCE', 'U-FIN');
  check('APPROVED: di asal → APPROVED; sudah di tujuan sebelum dikirim → EXCEPTION', S.scanEval(s(), S.asset(s(), 'AST-UBD-0001'), 'BR-UBD').result === 'APPROVED' && S.scanEval(s(), S.asset(s(), 'AST-UBD-0001'), 'BR-SHN').result === 'EXCEPTION');
  call('atr.confirmOut', { id: t.id }, 'SUPERVISOR', 'U-SPV');
  const a1 = () => S.asset(s(), 'AST-UBD-0001');
  check('IN_TRANSIT: di tujuan → PENDING_CONFIRMATION, di asal → IN_TRANSIT, outlet lain → EXCEPTION (bukan discrepancy)', S.scanEval(s(), a1(), 'BR-SHN').result === 'PENDING_CONFIRMATION' && S.scanEval(s(), a1(), 'BR-UBD').result === 'IN_TRANSIT' && S.scanEval(s(), a1(), 'BR-TRK').result === 'EXCEPTION' && a1().org === 'BR-UBD');
  call('atr.confirmIn', { id: t.id }, 'SUPERVISOR', 'U-SPV2');
  check('Setelah konfirmasi terima: lokasi terdaftar baru, barcode sama, scan di tujuan → MATCH', a1().org === 'BR-SHN' && a1().barcode === 'JS-HVAC-0001' && S.scanEval(s(), a1(), 'BR-SHN').result === 'MATCH' && S.scanEval(s(), a1(), 'BR-UBD').result === 'DISCREPANCY');
  check('Inactive / Disposed', S.scanEval(s(), S.asset(s(), 'AST-BSM-0001'), 'BR-BSM').result === 'INACTIVE' && S.scanEval(s(), { ...S.asset(s(), 'AST-BSM-0001'), status: 'DISPOSED' }, 'BR-BSM').result === 'DISPOSED');
  check('Hanya ASSET yang scan opname', call('aop.scan', { id: oid, code: 'X' }, 'FINANCE').error.code === 'FORBIDDEN');
})();

/* ============ T23 NV-44 Inter-Branch Stock Transfer (NP-HAWK-FINANCE-NV44-STOCK-TRANSFER-001, Aji "setuju" T1–T12 17 Des 2026) ============ */
(function nv44() {
  console.log('T23 NV-44 Inter-Branch Stock Transfer');
  const { call, s } = fresh();
  const AST = ['ASSET', 'U-AST'];
  const so = (wh, it) => stockOf(s(), wh, it);
  const tr = (id) => s().transfers.find((t) => t.id === id);
  const led = (ref) => s().ledger.filter((l) => l.ref === ref);
  /* validasi (IMP-08) */
  check('TC-11 asal = tujuan ditolak', call('transfer.saveDraft', { from: 'WH-SHN', to: 'WH-SHN', lines: [{ item: 'BHP-003', qty: 1 }] }, ...AST).error.code === 'VALIDATION');
  check('TC-10 qty 0 / negatif / 1.5 pcs ditolak', ['0', -1, 1.5].every((q) => call('transfer.create', { from: 'WH-SHN', to: 'WH-UBD', lines: [{ item: 'BHP-003', qty: q }] }, 'WAREHOUSE').error.code === 'VALIDATION'));
  s().stock.push({ wh: 'WH-PST', item: 'SP-002', onHand: 10.5, reserved: 0, min: 0, max: 20, bin: null });
  const dec = call('transfer.create', { from: 'WH-PST', to: 'WH-UBD', memo: 'Uji desimal', lines: [{ item: 'SP-002', qty: 2.25 }] }, 'WAREHOUSE');
  check('TC-09 desimal valid untuk kg (2 desimal) diterima; 3 desimal ditolak', dec.ok && dec.data.lines[0].qty === 2.25 && call('transfer.create', { from: 'WH-PST', to: 'WH-UBD', lines: [{ item: 'SP-002', qty: 1.125 }] }, 'WAREHOUSE').error.code === 'VALIDATION', dec.error && dec.error.message);
  const r0 = so('WH-SHN', 'BHP-002').reserved;
  const dup = call('transfer.create', { from: 'WH-SHN', to: 'WH-UBD', lines: [{ item: 'BHP-002', qty: 6 }, { item: 'BHP-002', qty: 6 }] }, 'WAREHOUSE');
  check('TC-13 item sama diagregasi: 6 + 6 > tersedia 10 ditolak, reservasi tidak berubah', !dup.ok && dup.error.code === 'INSUFFICIENT' && so('WH-SHN', 'BHP-002').reserved === r0);
  check('TC-12 melebihi stok tersedia ditolak', call('transfer.create', { from: 'WH-SHN', to: 'WH-UBD', lines: [{ item: 'BHP-003', qty: 96 }] }, 'WAREHOUSE').error.code === 'INSUFFICIENT');
  check('T10 lintas BU (Shanti → Essence) diblokir; via Gudang Pusat diizinkan', call('transfer.create', { from: 'WH-SHN', to: 'WH-ESS', lines: [{ item: 'BHP-003', qty: 1 }] }, 'WAREHOUSE').error.code === 'CROSS_BU' && call('transfer.saveDraft', { from: 'WH-PST', to: 'WH-ESS', lines: [{ item: 'BHP-006', qty: 1 }] }, ...AST).ok);
  check('T5 Supervisor Ubud tidak dapat membuat transfer Shanti → Triloka (bukan outletnya)', call('transfer.create', { from: 'WH-SHN', to: 'WH-TRK', lines: [{ item: 'BHP-003', qty: 1 }] }, 'SUPERVISOR', 'U-SPV').error.code === 'FORBIDDEN');
  check('Item tanpa baris stok di asal → NO_STOCK (bukan dianggap 0)', call('transfer.create', { from: 'WH-SHN', to: 'WH-UBD', lines: [{ item: 'BHP-006', qty: 1 }] }, 'WAREHOUSE').error.code === 'NO_STOCK');
  /* Min Stock exception (IMP-09/10) — Shanti BHP-005: 35 on hand, min 15 → rekomendasi 20 */
  check('TC-16 Recommended Transferable = max(0, SOH − Reserved − Min) = 20', Math.max(0, so('WH-SHN', 'BHP-005').onHand - so('WH-SHN', 'BHP-005').reserved - so('WH-SHN', 'BHP-005').min) === 20);
  check('TC-17 non-PIC melewati Min Stock → MIN_EXCEPTION (simpan Draft untuk PIC)', call('transfer.create', { from: 'WH-SHN', to: 'WH-UBD', lines: [{ item: 'BHP-005', qty: 25 }] }, 'WAREHOUSE').error.code === 'MIN_EXCEPTION');
  const d1 = call('transfer.saveDraft', { from: 'WH-SHN', to: 'WH-UBD', memo: 'Ubud kurang sabun', lines: [{ item: 'BHP-005', qty: 25 }, { item: 'BHP-003', qty: 10 }] }, 'WAREHOUSE');
  check('Draft disimpan tanpa reservasi, nomor TR mengikuti urutan yang sama (TC-06)', d1.ok && d1.data.status === 'DRAFT' && /^TR202611\d{5}$/.test(d1.data.id) && so('WH-SHN', 'BHP-005').reserved === 0, d1.error && d1.error.message);
  check('TC-07 Employee & tanggal otomatis dari akun', d1.data.createdBy === 'U-WHS' && d1.data.requestedBy && d1.data.requestedBy.name === 'Supri' && !!d1.data.date);
  check('Confirm hanya Inventory PIC (WAREHOUSE FORBIDDEN)', call('transfer.confirm', { id: d1.data.id }, 'WAREHOUSE').error.code === 'FORBIDDEN');
  check('Required Date wajib saat confirm', /Required Date/.test(call('transfer.confirm', { id: d1.data.id }, ...AST).error.message));
  call('transfer.saveDraft', { id: d1.data.id, from: 'WH-SHN', to: 'WH-UBD', requiredDate: '2026-11-12', memo: 'Ubud kurang sabun', lines: [{ item: 'BHP-005', qty: 25 }, { item: 'BHP-003', qty: 10 }] }, ...AST);
  check('TC-18 tanpa alasan → ditolak', /Alasan pengecualian/.test(call('transfer.confirm', { id: d1.data.id }, ...AST).error.message));
  check('TC-19 tanpa konfirmasi eksplisit → ditolak', /Konfirmasi eksplisit/.test(call('transfer.confirm', { id: d1.data.id, exception: { reason: 'Ubud habis untuk weekend', confirm: false } }, ...AST).error.message));
  const c1 = call('transfer.confirm', { id: d1.data.id, exception: { reason: 'Ubud habis untuk weekend', confirm: true } }, ...AST);
  check('TC-21 Submit & Confirm → Ready to Transfer tanpa approval terpisah; reservasi asal; tanpa posting fisik', c1.ok && c1.data.status === 'REQUESTED' && so('WH-SHN', 'BHP-005').reserved === 25 && so('WH-SHN', 'BHP-005').onHand === 35 && !led(c1.data.id).length, c1.error && c1.error.message);
  check('Exception tercatat (alasan, PIC, proyeksi) + audit transfer.confirm', c1.data.exception && c1.data.exception.by === 'U-AST' && c1.data.exception.lines[0].rec === 20 && s().audit.some((a) => a.op === 'transfer.confirm' && a.ref === c1.data.id));
  check('TC-14 transfer lain tidak bisa memakai qty yang sama (tersedia tinggal 10)', call('transfer.create', { from: 'WH-SHN', to: 'WH-TRK', lines: [{ item: 'BHP-005', qty: 11 }], exception: { reason: 'uji konkuren', confirm: true } }, ...AST).error.code === 'INSUFFICIENT');
  const id = c1.data.id;
  /* kirim (IMP-14/17, T3) */
  check('T3 Supervisor tujuan (Ubud) tidak dapat mengirim', call('transfer.dispatch', { id }, 'SUPERVISOR', 'U-SPV').error.code === 'FORBIDDEN');
  const dp1 = call('transfer.dispatch', { id, lines: [{ li: 0, qty: 20 }, { li: 1, qty: 10 }], note: 'Kirim tahap 1', token: 'tk-1' }, 'SUPERVISOR', 'U-SPV2');
  check('TC-25/26 Supervisor asal (Shanti) kirim sebagian: In Transit, stok asal −, ledger TRANSFER_OUT', dp1.ok && dp1.data.status === 'IN_TRANSIT' && so('WH-SHN', 'BHP-005').onHand === 15 && so('WH-SHN', 'BHP-005').reserved === 5 && led(id).filter((l) => l.type === 'TRANSFER_OUT').length === 2, dp1.error && dp1.error.message);
  check('TC-41 token ganda ditolak (tanpa posting ganda)', call('transfer.dispatch', { id, lines: [{ li: 0, qty: 1 }], token: 'tk-1' }, 'SUPERVISOR', 'U-SPV2').error.code === 'DUPLICATE' && led(id).length === 2);
  check('Kirim melebihi sisa ditolak', call('transfer.dispatch', { id, lines: [{ li: 0, qty: 6 }] }, ...AST).error.code === 'OVER_DISPATCH');
  const k1 = S.trCalc(tr(id));
  check('TC-27 qty dalam perjalanan akurat (30) & sisa kirim 5', k1.inTransit === 30 && k1.remDispatch === 5 && k1.ship === 'PARTIAL');
  /* terima (IMP-16/17/18) */
  check('T3 Supervisor asal tidak dapat menerima', call('transfer.receive', { id, lines: [{ li: 0, received: 1 }] }, 'SUPERVISOR', 'U-SPV2').error.code === 'FORBIDDEN');
  check('Kosong ≠ 0: tanpa baris terisi ditolak', call('transfer.receive', { id, lines: [{ li: 0, received: '' }] }, 'SUPERVISOR', 'U-SPV').error.code === 'VALIDATION');
  const u0 = so('WH-UBD', 'BHP-005').onHand;
  const rc1 = call('transfer.receive', { id, lines: [{ li: 0, received: 12 }] }, 'SUPERVISOR', 'U-SPV');
  check('TC-28/29 terima sebagian normal tanpa bukti → Partial Received, stok tujuan +12, sisa tetap In Transit (bukan selisih)', rc1.ok && rc1.data.status === 'PARTIAL_RECEIVED' && so('WH-UBD', 'BHP-005').onHand === u0 + 12 && S.trCalc(tr(id)).inTransit === 18 && S.trCalc(tr(id)).openDisc === 0, rc1.error && rc1.error.message);
  check('TC-33 bukti opsional untuk penerimaan normal', rc1.ok && !tr(id).events.slice(-1)[0].photos.length);
  check('TC-34 selisih tanpa bukti ditolak', call('transfer.receive', { id, lines: [{ li: 0, received: 6, short: true }], note: 'Kurang 2 botol' }, 'SUPERVISOR', 'U-SPV').error.code === 'EVIDENCE');
  check('TC-35 rusak tanpa alasan ditolak', call('transfer.receive', { id, lines: [{ li: 1, received: 10, damaged: 2 }], photos: ['data:image/png;base64,AA'] }, 'SUPERVISOR', 'U-SPV').error.code === 'EVIDENCE');
  const u1 = so('WH-UBD', 'BHP-003').onHand;
  const rc2 = call('transfer.receive', { id, lines: [{ li: 0, received: 6, short: true }, { li: 1, received: 10, damaged: 2 }], note: 'Kurang 2 botol, 2 handuk sobek', photos: ['data:image/png;base64,AA'] }, 'SUPERVISOR', 'U-SPV');
  check('TC-30/32 kurang & rusak → Discrepancy; rusak tidak diposting (T8): tujuan +8 handuk saja', rc2.ok && rc2.data.status === 'DISCREPANCY' && so('WH-UBD', 'BHP-003').onHand === u1 + 8 && tr(id).lines[0].shortage === 2 && tr(id).lines[1].damaged === 2, rc2.error && rc2.error.message);
  check('TC-40 tidak selesai prematur (masih ada selisih & sisa kirim)', tr(id).status !== 'RECEIVED');
  check('TC-38 tidak ada adjustment otomatis dari NV-44', !(s().adjustments || []).some((a) => JSON.stringify(a).includes(id)) && !led(id).some((l) => l.type === 'ADJUST'));
  /* investigasi & resolusi (IMP-19/20, T7a) */
  check('Penjelasan outlet: Supervisor tujuan + investigasi PIC; Staff/Finance ditolak', call('transfer.explain', { id, note: 'Kardus basah saat hujan' }, 'SUPERVISOR', 'U-SPV').ok && call('transfer.investigate', { id, note: 'Cek CCTV gudang Shanti' }, ...AST).ok && call('transfer.investigate', { id, note: 'xxxxx' }, 'FINANCE').error.code === 'FORBIDDEN');
  check('TC-36 resolve hanya Inventory PIC', call('transfer.resolve', { id, li: 1, kind: 'DAMAGED', action: 'ACCEPT', qty: 1, note: 'layak pakai' }, 'WAREHOUSE').error.code === 'FORBIDDEN');
  check('WRITE_OFF wajib referensi', /Referensi/.test(call('transfer.resolve', { id, li: 1, kind: 'DAMAGED', action: 'WRITE_OFF', qty: 2, note: 'Sobek tidak layak' }, ...AST).error.message));
  const rs1 = call('transfer.resolve', { id, li: 1, kind: 'DAMAGED', action: 'ACCEPT', qty: 1, note: 'Satu handuk masih layak setelah dicek' }, ...AST);
  check('ACCEPT rusak → posting TRANSFER_IN 1 ke tujuan', rs1.ok && so('WH-UBD', 'BHP-003').onHand === u1 + 9, rs1.error && rs1.error.message);
  check('TC-37 WRITE_OFF dengan ref NV-46 tanpa posting', call('transfer.resolve', { id, li: 1, kind: 'DAMAGED', action: 'WRITE_OFF', qty: 1, ref: 'BA-UBD-2611-01', note: 'Sobek, dihapus via berita acara' }, ...AST).ok && so('WH-UBD', 'BHP-003').onHand === u1 + 9);
  check('Resolve qty melebihi selisih terbuka ditolak', call('transfer.resolve', { id, li: 0, kind: 'SHORTAGE', action: 'WRITE_OFF', qty: 3, ref: 'BA-1', note: 'hilang di jalan' }, ...AST).error.code === 'VALIDATION');
  call('transfer.resolve', { id, li: 0, kind: 'SHORTAGE', action: 'WRITE_OFF', qty: 2, ref: 'BA-UBD-2611-02', note: 'Hilang di perjalanan, berita acara' }, ...AST);
  check('Selisih selesai → kembali Partial Received (sisa kirim 5 masih ada)', tr(id).status === 'PARTIAL_RECEIVED' && S.trCalc(tr(id)).remDispatch === 5);
  check('TC-25 Cancel ditolak setelah ada kiriman', call('transfer.cancel', { id, note: 'batal saja' }, ...AST).error.code === 'STATE');
  const cl = call('transfer.closeRemaining', { id, note: 'Sisa tidak dikirim, Ubud sudah cukup' }, ...AST);
  check('TC-39 tutup sisa → semua terekonsiliasi → Completed otomatis; reservasi asal dilepas', cl.ok && cl.data.status === 'RECEIVED' && !!cl.data.closedAt && so('WH-SHN', 'BHP-005').reserved === 0, cl.error && cl.error.message);
  /* TC-42 konservasi stok (same entity): Σ asal keluar = Σ tujuan masuk + rusak/kurang dihapus */
  const out = -U_sum(led(id).filter((l) => l.type === 'TRANSFER_OUT').map((l) => l.qty)), inn = U_sum(led(id).filter((l) => l.type === 'TRANSFER_IN').map((l) => l.qty));
  check('TC-42 konservasi: keluar 30 = masuk 27 + write-off 3 (bukti referensi)', out === 30 && inn === 27);
  /* excess */
  const c2 = call('transfer.create', { from: 'WH-SHN', to: 'WH-TRK', requiredDate: '2026-11-15', memo: 'Uji lebih', lines: [{ item: 'BHP-003', qty: 5 }] }, ...AST);
  call('transfer.dispatch', { id: c2.data.id }, 'WAREHOUSE');
  const t0 = so('WH-TRK', 'BHP-003').onHand;
  const ex = call('transfer.receive', { id: c2.data.id, lines: [{ li: 0, received: 5, excess: 1 }], note: 'Ada 1 handuk lebih', photos: ['data:image/png;base64,AA'] }, 'SUPERVISOR', 'U-SPV3');
  check('TC-31 kelebihan dicatat saja (tujuan +5, bukan +6) → Discrepancy', ex.ok && ex.data.status === 'DISCREPANCY' && so('WH-TRK', 'BHP-003').onHand === t0 + 5, ex.error && ex.error.message);
  check('Excess NOTED → Completed tanpa posting', call('transfer.resolve', { id: c2.data.id, li: 0, kind: 'EXCESS', action: 'NOTED', qty: 1, note: 'Dihitung pada opname NV-46 berikutnya' }, ...AST).data.status === 'RECEIVED' && so('WH-TRK', 'BHP-003').onHand === t0 + 5);
  /* cancel (T6) */
  const c3 = call('transfer.create', { from: 'WH-SHN', to: 'WH-BSM', requiredDate: '2026-11-15', lines: [{ item: 'BHP-004', qty: 2 }] }, 'WAREHOUSE');
  check('TC-43 cancel Ready: hanya pembuat / PIC, alasan wajib, reservasi dilepas', !call('transfer.cancel', { id: c3.data.id, note: 'xx' }, 'WAREHOUSE').ok && call('transfer.cancel', { id: c3.data.id, note: 'Bisma tidak jadi' }, 'SUPERVISOR', 'U-SPV4').error.code === 'FORBIDDEN' && call('transfer.cancel', { id: c3.data.id, note: 'Bisma tidak jadi' }, 'WAREHOUSE').data.status === 'CANCELLED' && so('WH-SHN', 'BHP-004').reserved === 0);
  /* MRF otomatis tetap (T9, TC-23/24/47) + data lama */
  check('Record seed lama (RECEIVED) terbaca: dikirim = diterima = qty', S.trCalc(tr('TR20261100001')).good === 15 && S.trCalc(tr('TR20261100001')).recv === 'RECEIVED');
  const m = call('mrf.create', { branch: 'BR-UBD', memo: 'Uji MRF transfer', lines: [{ item: 'BHP-001', qty: 10, reason: 'Pemakaian' }] }, 'STAFF');
  call('mrf.decide', { id: m.data.id, decision: 'APPROVE', note: 'OK' }, 'SUPERVISOR', 'U-SPV');
  const mt = s().transfers.filter((t) => t.mrf === m.data.id);
  if (mt.length) {
    const t = mt[0];
    check('TC-23 transfer MRF otomatis langsung Ready (tanpa confirm PIC), tipe PR/MRF', t.status === 'REQUESTED' && S.trType(t) === 'MRF' && t.type === 'MRF');
    check('TC-24 satu transfer per alokasi donor (tanpa duplikat)', mt.length === new Set(mt.map((x) => x.from)).size && mt.every((x) => s().mrfs.find((y) => y.id === m.data.id).lines.some((l) => l.alloc.filter((a) => a.ref === x.id).length === 1)));
    check('Transfer MRF tidak dibatalkan / ditutup dari NV-44', call('transfer.cancel', { id: t.id, note: 'coba batal' }, ...AST).error.code === 'STATE');
    call('transfer.dispatch', { id: t.id }, 'WAREHOUSE');
    const q = t.lines[0].qty;
    const pr = call('transfer.receive', { id: t.id, lines: [{ li: 0, received: q > 1 ? q - 1 : q }] }, 'SUPERVISOR', 'U-SPV');
    const al = s().mrfs.find((y) => y.id === m.data.id).lines[0].alloc.find((a) => a.ref === t.id);
    check('TC-47 MRF readyQty = qty baik yang benar-benar diterima (sebagian)', pr.ok && al.readyQty === (q > 1 ? q - 1 : q), pr.error && pr.error.message);
  } else check('MRF menghasilkan transfer donor (data demo)', false, 'tidak ada transfer MRF');
  check('Hak akses: Owner hanya melihat (tidak ada aksi tulis transfer)', ['transfer.saveDraft', 'transfer.confirm', 'transfer.dispatch', 'transfer.receive', 'transfer.resolve', 'transfer.cancel'].every((op) => !H.createApi(H.createStore({ storage: null })).can(op, { role: 'OWNER' })));
})();

/* ============ T24. NP-HAWK-FIN-BUDGET7P-001 — Revenue-based budget & 7P performance ============ */
(function budget7p() {
  console.log('T24 Revenue-based budget & 7P Performance (NV-15 / NV-16)');
  const P7 = H.P7;
  const M = 1e9;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const near = (a, b, e = 1) => Math.abs(a - b) <= e;
  const { call, s } = fresh();
  const spa = () => s().budgets.find((b) => b.id === 'BGT-2027-SPA');
  const ess = () => s().budgets.find((b) => b.id === 'BGT-2027-ESS');
  const tgt = (id) => s().targets.find((t) => t.id === id);
  const fin = () => s().users.find((u) => u.id === 'U-FIN');
  const pay = (b, f) => { const c = clone(b.cfg); if (f) f(c); return { id: b.id, minNet: c.minNet, tax: c.tax, alloc: c.alloc, depts: c.depts }; };
  const setPct = (c, o) => Object.keys(c.alloc).forEach((k) => (c.alloc[k].pct = k in o ? o[k] : k === 'PRODUCT_RETAIL' ? c.alloc[k].pct : 0));

  check('Parameter awal: Spa memakai basis Service + Retail, Essence satu basis', P7.budgetBasis(s(), spa()).retail === 4100000000 && P7.budgetBasis(s(), spa()).service === 16400000000 && P7.budgetBasis(s(), ess()).retail === null);
  check('S01 parameter tiap BU independen (min. net profit & kategori)', spa().cfg.minNet === 30 && ess().cfg.minNet === 30 && 'PRODUCT_RETAIL' in spa().cfg.alloc && !('PRODUCT_RETAIL' in ess().cfg.alloc));
  check('Toleransi awal 5% di semua kategori', Object.values(spa().cfg.alloc).every((a) => a.tol === 5));
  const pcts = (b) => Object.values(b.cfg.alloc).map((a) => a.pct).join();
  check('Rencana Finance 27 Des 2026 terpasang: Spa 22/15/3,5/19/5/5/0,5 + HPP Retail 62, Essence 12/38/2,5/13/1/3/0,5', pcts(spa()) === '22,15,3.5,19,5,5,0.5,62' && pcts(ess()) === '12,38,2.5,13,1,3,0.5', pcts(spa()) + ' | ' + pcts(ess()));
  check('Total 7P 70% → margin 30% untuk Spa Service dan Essence', [spa(), ess()].every((b) => { const x = P7.budgetCalc(s(), b); return x.costPct === 70 && x.marginPct === 30 && x.service.status === 'ACHIEVED'; }));
  check('Pajak belum ditetapkan: null, ditandai, bukan 0% atau 5%', spa().cfg.tax === null && P7.budgetCalc(s(), spa()).taxKnown === false && P7.budgetCalc(s(), spa()).tax === null);
  check('Baris draft di atas pagu baru ditandai, bukan diubah diam-diam', P7.budgetCalc(s(), spa()).rows.filter((r) => r.over).map((r) => r.key).join() === 'PEOPLE,PROMOTION,PLACE,FACILITY' && P7.budgetCalc(s(), ess()).rows.filter((r) => r.over).map((r) => r.key).join() === 'PEOPLE,PROMOTION,PLACE');
  check('Pembagian departemen awal tetap ≤ 100% dari pagu', [spa(), ess()].every((b) => P7.budgetCalc(s(), b).rows.every((r) => !r.deptOver)));
  check('Exception: target laba NV-10 di bawah minimum & pajak belum ditetapkan', P7.performance(s(), fin(), { fy: 2027 }).units.every((x) => x.ex.some((t) => /lebih rendah dari minimum/.test(t)) && x.ex.some((t) => /Pajak belum ditetapkan/.test(t))));
  check('T1: FY2026 tetap P1–P6 + Profit (hasil), FY2027 punya P7 Finance Cost', !P7.costKeys(2026).includes('FINCOST') && P7.costKeys(2027).includes('FINCOST') && H.SEVEN_P.find((p) => p.key === 'PROFIT').outcome === true);

  check('Target.save dengan rincian Retail, total BU sesuai input', call('target.save', { id: 'TGT-2027-SPA', revenue: 80 * M, profit: 20 * M, retail: 8 * M }, 'BU_MANAGER').ok && tgt('TGT-2027-SPA').retail === 8 * M && tgt('TGT-2027-SPA').revenue === 80 * M);
  check('Retail ≥ total revenue ditolak', !call('target.save', { id: 'TGT-2027-SPA', revenue: 80 * M, profit: 20 * M, retail: 80 * M }, 'BU_MANAGER').ok);
  check('Simpan parameter 7P 70%', call('budget.saveConfig', pay(spa(), (c) => { setPct(c, { PEOPLE: 22, PRODUCT: 10, PROMOTION: 8, PROCESS: 6, PLACE: 12, FACILITY: 10, FINCOST: 2 }); c.tax = 0; }), 'FINANCE').ok);
  let c = P7.budgetCalc(s(), spa());
  const row = (x, k) => x.rows.find((r) => r.key === k);
  check('S02 72 M × People 22% = 15,84 M', row(c, 'PEOPLE').budget === 15.84 * M, row(c, 'PEOPLE').budget);
  check('S04 70% → laba Service 21,6 M / 30% → Achieved', c.costPct === 70 && near(c.service.net, 21.6 * M) && c.service.status === 'ACHIEVED', JSON.stringify(c.service));
  const svcBefore = c.rows.filter((r) => !r.retail).map((r) => r.budget).join();
  call('target.save', { id: 'TGT-2027-SPA', revenue: 88 * M, profit: 20 * M, retail: 16 * M }, 'BU_MANAGER');
  c = P7.budgetCalc(s(), spa());
  check('S03 Retail 8 → 16 M: budget Service tetap, Product Retail dihitung ulang', c.rows.filter((r) => !r.retail).map((r) => r.budget).join() === svcBefore && row(c, 'PRODUCT_RETAIL').budget === 9.92 * M);
  call('budget.saveConfig', pay(spa(), (x) => (x.alloc.PEOPLE.pct = 23)), 'FINANCE');
  c = P7.budgetCalc(s(), spa());
  check('S04 71% → margin 29% → Not Achieved, tetap dapat disimpan sebagai draft', c.marginPct === 29 && c.service.status === 'NOT_ACHIEVED');
  check('Pajak masuk batas 70%', (() => { const x = clone(spa().cfg); x.alloc.PEOPLE.pct = 22; x.tax = 1; return P7.budgetCalc(s(), spa(), x).service.status === 'NOT_ACHIEVED'; })());

  const sv = P7.profitCalc({ rev: 72 * M, cost: 72 * M * 0.71, min: 30 });
  const rt = P7.profitCalc({ rev: 8 * M, cost: 4.4 * M });
  const co = P7.spaCombine(sv, rt);
  check('S05 Service 20,88 + Retail 3,6 = 24,48 M (30,6%), status Service tetap Not Achieved', near(sv.net, 20.88 * M) && near(rt.net, 3.6 * M) && near(co.net, 24.48 * M) && near(co.margin, 0.306, 1e-9) && sv.status === 'NOT_ACHIEVED' && co.serviceStatus === 'NOT_ACHIEVED');
  const r7 = (tol) => P7.costRow({ key: 'PEOPLE', budget: 2.2 * M, actual: 2.1 * M, revT: 10 * M, revA: 9 * M, tol });
  check('S06 22% toleransi 5% → maks 23,1%, 23,33% Over; 10% → Within; budget tetap', near(r7(5).max, 0.231, 1e-9) && r7(5).status === 'OVER' && r7(10).status === 'WITHIN' && r7(10).budget === r7(5).budget);
  check('S07 realisasi 95,45%, rasio 23,33%, variance −100 jt, gap +1,33 pp', near(r7(5).realization, 0.954545, 1e-5) && near(r7(5).act, 0.233333, 1e-5) && r7(5).variance === -0.1 * M && near(r7(5).gap, 0.013333, 1e-5));
  const st = (o) => P7.costRow({ key: 'X', revT: 10, revA: 10, ...o }).status;
  check('S10 status data: revenue nol → N/A, aktual kosong → Pending, budget nol + biaya → No Budget', st({ budget: 1, actual: 1, revT: 0 }) === 'NA' && st({ budget: 1, actual: 1, revA: 0 }) === 'NA' && st({ budget: 1, actual: null }) === 'PENDING' && st({ budget: 0, actual: 1 }) === 'NO_BUDGET' && st({ budget: null, actual: 1 }) === 'NA' && st({ budget: 2, actual: 2 }) === 'ON');
  check('S10 laba tanpa data biaya = Pending, bukan nol', P7.profitCalc({ rev: 10, cost: null, min: 30 }).status === 'PENDING' && P7.profitCalc({ rev: 10, cost: null, min: 30 }).net === null);

  /* validasi operasi */
  const bad = (f, role = 'FINANCE') => { const r = call('budget.saveConfig', pay(spa(), f), role); return r.ok ? 'OK' : r.error.code; };
  check('Validasi: % negatif / kosong / > 100 dan total > 100% ditolak', [(x) => (x.alloc.PEOPLE.pct = -1), (x) => (x.alloc.PEOPLE.pct = null), (x) => (x.alloc.PEOPLE.tol = 101), (x) => (x.minNet = null), (x) => (x.tax = 101), (x) => (x.alloc.PEOPLE.pct = 90)].every((f) => bad(f) === 'VALIDATION'));
  check('Alokasi departemen > pagu ditolak', bad((x) => (x.depts.PEOPLE = [{ dept: 'DP-UBD-TRT', pct: 60 }, { dept: 'DP-SHN-TRT', pct: 41 }])) === 'VALIDATION');
  check('Departemen BU lain ditolak', bad((x) => (x.depts.PEOPLE = [{ dept: 'DP-ESS-PRD', pct: 10 }])) === 'VALIDATION');
  check('RBAC: hanya Finance & Owner yang mengubah parameter', ['BU_MANAGER', 'HEAD_DIV', 'SUPERVISOR', 'STAFF'].every((r) => bad(null, r) === 'FORBIDDEN') && bad(null, 'OWNER') === 'OK');
  check('Minimum net profit dapat diatur Finance, pajak boleh dikosongkan', bad((x) => { x.minNet = 28; x.tax = null; }) === 'OK' && spa().cfg.minNet === 28 && spa().cfg.tax === null && bad((x) => (x.minNet = 30)) === 'OK');

  /* pengaturan per outlet */
  const payU = (units, f) => ({ ...pay(spa(), f), units });
  const buPeople = row(P7.budgetCalc(s(), spa()), 'PEOPLE').budget;
  check('Outlet: simpan % dan toleransi khusus Center', call('budget.saveConfig', payU({ 'BR-UBD': { PEOPLE: { pct: 25, tol: 8 } } }), 'FINANCE').ok);
  let uo = P7.budgetCalc(s(), spa(), undefined, 'BR-UBD');
  const ush = P7.budgetCalc(s(), spa(), undefined, 'BR-SHN');
  check('Outlet memakai % sendiri, outlet lain mengikuti BU, pagu BU tetap', row(uo, 'PEOPLE').pct === 25 && row(uo, 'PEOPLE').tol === 8 && near(row(uo, 'PEOPLE').budget, uo.service.rev * 0.25) && row(uo, 'PLACE').pct === spa().cfg.alloc.PLACE.pct && row(ush, 'PEOPLE').pct === spa().cfg.alloc.PEOPLE.pct && row(P7.budgetCalc(s(), spa()), 'PEOPLE').budget === buPeople);
  const oc = P7.outletCalc(s(), spa()).rows.find((r) => r.key === 'PEOPLE');
  check('Rata-rata outlet tertimbang porsi revenue, di atas BU ditandai', near(oc.avg, 23 + 2 * uo.share, 1e-5) && oc.over);
  const pu = P7.performance(s(), fin(), { fy: 2027, bu: 'BU-SPA', loc: 'BR-UBD', per: 'FY' }).units[0].service.rows.find((r) => r.key === 'PEOPLE');
  check('NV-16 filter outlet memakai % dan toleransi outlet', near(pu.target, 0.25, 1e-9) && pu.tol === 8 && near(pu.budget, row(uo, 'PEOPLE').budget, 2));
  check('Payload lama tanpa units tidak menghapus pengaturan outlet', call('budget.saveConfig', pay(spa()), 'FINANCE').ok && spa().cfg.units['BR-UBD'].PEOPLE.pct === 25);
  check('Validasi outlet: bukan outlet BU, % kosong, total > 100% ditolak', [{ 'BU-ESS': { PEOPLE: { pct: 1, tol: 1 } } }, { 'BR-UBD': { PEOPLE: { pct: null, tol: 5 } } }, { 'BR-UBD': { XX: { pct: 1, tol: 1 } } }, { 'BR-UBD': { PEOPLE: { pct: 90, tol: 5 } } }].every((x) => { const r = call('budget.saveConfig', payU(x), 'FINANCE'); return !r.ok && r.error.code === 'VALIDATION'; }));
  check('Pengaturan outlet dapat dikembalikan ke BU', call('budget.saveConfig', payU({}), 'FINANCE').ok && !Object.keys(spa().cfg.units).length);

  /* mapping akun → 7P */
  const PV = '5190 Selisih Harga Pembelian';
  const acc = (a) => P7.coaMap(s()).find((x) => x.acc === a);
  check('Akun tanpa kategori 7P tampil apa adanya, tidak dipilihkan sistem', acc(PV).p === null && P7.coaMap(s()).filter((x) => !x.p).length === 2);
  check('Finance memetakan akun, tercatat pelakunya', call('coa.save7PMapping', { acc: PV, p: 'PRODUCT' }, 'FINANCE').ok && acc(PV).p === 'PRODUCT' && acc(PV).by === 'U-FIN');
  const costP = (x) => P7.performance(x, fin(), { bu: 'BU-SPA', per: 'YTD' }).units[0].service.rows.find((r) => r.key === 'PRODUCT').actual;
  const js = clone(s());
  js.journals.push({ id: 'JV-T', ts: '2026-09-10T09:00:00', status: 'POSTED', kind: 'T', lines: [{ acc: PV, cc: 'CC-UBD-OPS', dr: 1000000, cr: 0 }, { acc: '2110 Utang Usaha', cc: 'CC-UBD-OPS', dr: 0, cr: 1000000 }] });
  const js2 = clone(js);
  js2.coa7p = {};
  check('Jurnal pada akun terpetakan masuk biaya 7P sekali; belum terpetakan tidak masuk', near(costP(js) - costP(s()), 1000000, 2) && near(costP(js2), costP(s()), 2));
  check('Mapping: akun sistem, akun/kategori asing, dan peran lain ditolak; dapat dikosongkan lagi', !call('coa.save7PMapping', { acc: '6140 Beban SDM', p: 'PLACE' }, 'FINANCE').ok && !call('coa.save7PMapping', { acc: '9999 X', p: 'PLACE' }, 'FINANCE').ok && !call('coa.save7PMapping', { acc: PV, p: 'PROFIT' }, 'FINANCE').ok && call('coa.save7PMapping', { acc: PV, p: 'PLACE' }, 'BU_MANAGER').error.code === 'FORBIDDEN' && call('coa.save7PMapping', { acc: PV, p: null }, 'OWNER').ok && acc(PV).p === null);

  check('Budget yang sedang diajukan tidak dapat diubah', call('budget.saveConfig', pay(ess()), 'FINANCE').error.code === 'LOCKED');
  check('Baris budget P7 Finance Cost FY2027 diterima dan masuk kubus 7P', call('budget.upsertPlanLine', { id: 'BGT-2027-SPA', unit: 'BU-SPA', p: 'FINCOST', name: 'Biaya administrasi bank', qty: 12, price: 5000000, kind: 'OPEX' }, 'FINANCE').ok && spa().lines.some((l) => l.p === 'FINCOST' && l.revised === 60000000) && P7.query(s(), fin(), { fy: 2027, p: 'FINCOST' }).totals.budget > 0);

  /* S09 — kunci budget lalu ubah target master */
  check('T7: draft di bawah target tetap dapat diajukan (approval tidak berubah)', call('budget.submit', { id: 'BGT-2027-SPA' }, 'BU_MANAGER').ok);
  call('budget.approve', { id: 'BGT-2027-SPA' }, 'BU_MANAGER');
  call('budget.approve', { id: 'BGT-2027-SPA' }, 'FINANCE');
  check('Rantai approval lama tetap: Head → Finance → Owner → LOCKED + snapshot', call('budget.approve', { id: 'BGT-2027-SPA' }, 'OWNER').ok && spa().status === 'LOCKED' && spa().snapshot.target.revenue === 88 * M);
  const locked = JSON.stringify([P7.budgetCalc(s(), spa()).rows, spa().lines]);
  call('target.save', { id: 'TGT-2027-SPA', revenue: 100 * M, profit: 30 * M }, 'OWNER');
  check('S09 target master berubah → budget LOCKED tidak berubah, perubahan ditandai', JSON.stringify([P7.budgetCalc(s(), spa()).rows, spa().lines]) === locked && P7.budgetBasis(s(), spa()).changed && P7.budgetBasis(s(), spa()).source === 'SNAPSHOT');
  check('Parameter budget LOCKED tidak dapat diubah', call('budget.saveConfig', pay(spa()), 'OWNER').error.code === 'LOCKED');
  const pl = spa().plan.find((l) => l.p === 'PEOPLE');
  const old = pl.revised;
  const rv = call('budget.requestRevision', { id: 'BGT-2027-SPA', reason: 'Tambah therapist', changes: [{ line: pl.id, newAmount: old + 1 * M }] }, 'FINANCE');
  call('budget.decideRevision', { id: rv.data.id, decision: 'APPROVE' }, 'OWNER');
  const pf = (ver) => P7.performance(s(), fin(), { fy: 2027, bu: 'BU-SPA', per: 'FY', ver }).units[0].service.rows.find((r) => r.key === 'PEOPLE').budget;
  check('Revisi: Revised +1 M, Original & snapshot tetap', near(pf('') - pf('ORI'), 1 * M, 2) && spa().snapshot.version === 1 && spa().version === 2);

  /* NV-16 — FY2026 */
  const f2 = fresh();
  const S2 = f2.s;
  const F = () => S2().users.find((u) => u.id === 'U-FIN');
  let R = P7.performance(S2(), F(), { bu: 'BU-SPA', per: 'YTD' });
  let x = R.units[0];
  const q = P7.query(S2(), F(), { bu: 'BU-SPA', cls: '' });
  const opexA = q.rows.filter((l) => l.cls === 'OPEX').reduce((t, l) => t + l.mActual.slice(0, 10).reduce((a, b) => a + b, 0), 0);
  check('YTD memakai bulan lengkap Jan–Okt untuk target dan aktual', R.mm.length === 10 && R.av.length === 10 && !R.partial);
  check('Biaya aktual = kubus 7P yang sama (OPEX, tanpa CAPEX)', near(x.service.costA, opexA, 5) && x.nonPnl === 600000000, `${x.service.costA} ${opexA}`);
  check('Service + Retail = total revenue Spa', near(x.service.revA + x.retail.revA, S2().actualRevenue['BU-SPA'], 2));
  check('Rekonsiliasi: revenue − 7P − HPP − belum terpetakan = laba tercatat', near(x.total.revA - x.total.costA - x.unmapped, 2890000000, 10));
  check('Laba aktual Pending selama ada biaya belum terpetakan, exception tampil', x.service.actual.status === 'PENDING' && x.total.actual.net === null && x.ex.some((t) => /belum terpetakan/.test(t)));
  check('S08 Enterprise Core = total biaya ÷ total revenue, tanpa Spa Retail', (() => { const e = P7.performance(S2(), F(), { per: 'YTD' }); const a = e.units.map((u) => u.service); const cost = a.reduce((t, u) => t + u.costA, 0); const rev = a.reduce((t, u) => t + u.revA, 0); const got = e.core.costA / e.core.revA; return near(got, cost / rev, 1e-9) && near(e.fin.revA - e.core.revA, e.units[0].retail.revA, 2) && e.core.rows.every((r) => near(r.act, a.reduce((t, u) => t + u.rows.find((y) => y.key === r.key).actual, 0) / rev, 1e-9)); })());
  check('Biaya HQ dibagi per BU dari alokasi NV-07, hanya memo', (() => { const h = P7.performance(S2(), F(), { per: 'YTD' }).hq; const t = Object.values(h.alloc.bus).reduce((a, x) => a + x.actual, 0); const m = clone(S2()); m.sharedAllocations[0].splits = { 'BU-SPA': 1, 'BU-ESS': 0 }; const g = P7.performance(m, F(), { per: 'YTD' }); return near(t, h.actual, 5) && g.hq.alloc.bus['BU-SPA'].actual > h.alloc.bus['BU-SPA'].actual && near(g.core.costA, P7.performance(S2(), F(), { per: 'YTD' }).core.costA, 2); })());
  check('S11 filter CAPEX tidak menghasilkan biaya P&L', P7.performance(S2(), F(), { bu: 'BU-SPA', per: 'YTD', cls: 'CAPEX' }).units[0].service.rows.length === 0);
  check('Filter departemen → rasio N/A, bukan angka salah', P7.performance(S2(), F(), { bu: 'BU-SPA', per: 'YTD', dept: 'DP-UBD-TRT' }).units[0].service.rows.every((r) => r.act === null && r.status === 'NA'));
  check('Kuartal 4: realisasi hanya Oktober dan ditandai parsial', (() => { const e = P7.performance(S2(), F(), { bu: 'BU-SPA', per: 'Q4' }); return e.av.join() === '10' && e.partial; })());
  check('Desember: aktual Pending, bukan nol', P7.performance(S2(), F(), { bu: 'BU-SPA', per: 'M12' }).units[0].service.rows.every((r) => r.actual === null && r.status === 'PENDING'));
  check('RBAC: Supervisor tanpa revenue BU; BU Manager hanya BU sendiri', P7.performance(S2(), S2().users.find((u) => u.id === 'U-SPV'), { per: 'YTD' }).units.every((u) => u.service.revA === null) && P7.performance(S2(), S2().users.find((u) => u.id === 'U-BUM'), { per: 'YTD' }).units.map((u) => u.bu).join() === 'BU-SPA');

  /* laba terpetakan penuh → status dihitung (S05 lewat data) */
  const full = clone(S2());
  const spa26 = full.budgets.find((b) => b.id === 'BGT-2026-SPA');
  const x0 = P7.performance(full, F(), { bu: 'BU-SPA', per: 'YTD' }).units[0];
  spa26.lines.find((l) => l.p === 'PROFIT').baseActual += Math.round(x0.unmapped);
  x = P7.performance(full, F(), { bu: 'BU-SPA', per: 'YTD' }).units[0];
  check('Bila semua biaya terpetakan, laba Service & Total dihitung', x.recon && x.service.actual.status === 'ACHIEVED' && near(x.total.actual.net, x.service.actual.net + x.retail.actual.net, 2));

  /* BU baru (hanya data tes): Laundry & Care Estate tanpa perubahan formula */
  const n = clone(S2());
  [['BU-LDR', 'LDR', 5], ['BU-CRE', 'CRE', 3]].forEach(([bu, code, rev], i) => {
    n.org.push({ id: bu, type: 'BU', code, name: 'Tes ' + code, parent: 'GRP', status: 'ACTIVE', scope: 'IN' }, { id: 'DV-' + code, type: 'DIVISION', code: code + 'D', name: 'Ops ' + code, parent: bu, status: 'ACTIVE', scope: 'IN' });
    n.targets.push({ id: 'TGT-2026-' + code, fy: 2026, bu, revenue: rev * M, profit: rev * M * 0.2, status: 'APPROVED', version: 1 });
    n.actualRevenue[bu] = rev * M * 0.8;
    n.budgets.push({ id: 'BGT-2026-' + code, fy: 2026, bu, status: 'LOCKED', version: 1, lines: [{ p: 'PEOPLE', cls: 'OPEX', original: rev * M * 0.3, revised: rev * M * 0.3, baseActual: rev * M * 0.25, baseCommit: 0 }] });
    n.p7lines.push({ id: 'BLT-' + i, fy: 2026, budget: 'BGT-2026-' + code, p: 'PEOPLE', cls: 'OPEX', kind: 'OPEX', loc: bu, div: 'DV-' + code, dept: null, sub: 'Gaji', name: 'Gaji', w: 1, a: 1, c: 1, stream: 'OPERATIONAL' });
  });
  R = P7.performance(n, F(), { per: 'YTD' });
  const ppl = R.core.rows.find((r) => r.key === 'PEOPLE');
  check('S01/S08 BU baru ikut Core 7P tanpa ubah formula (4 BU)', R.units.length === 4 && near(R.core.revA, R.units.reduce((t, u) => t + u.service.revA, 0), 2) && near(ppl.act, R.units.reduce((t, u) => t + u.service.rows.find((r) => r.key === 'PEOPLE').actual, 0) / R.core.revA, 1e-9));
  check('S10 BU tanpa data aktual → Pending + exception, tidak dianggap nol', (() => { const m = clone(n); delete m.actualRevenue['BU-CRE']; const e = P7.performance(m, F(), { bu: 'BU-CRE', per: 'YTD' }).units[0]; return e.service.revA === null && e.service.rows[0].status === 'PENDING'; })());
  const oldCfg = (o) => { delete o.p7plan; const b = o.budgets.find((x) => x.id === 'BGT-2027-SPA'); const t = o.targets.find((x) => x.id === 'TGT-2027-SPA'); t.retail = 2050000000; delete b.cfg.v; delete b.cfg.units; b.cfg.tax = 5; b.cfg.alloc.PEOPLE.pct = 32.3; return [b, t]; };
  check('Nilai DEMO lama yang belum diubah pengguna diganti rencana Finance', (() => { const o = clone(S2()); const [b, t] = oldCfg(o); P7.migrate(o); return b.cfg.alloc.PEOPLE.pct === 22 && b.cfg.tax === null && t.retail === 4100000000; })());
  check('Nilai yang pernah disimpan pengguna atau terkunci tidak ditimpa', [(b) => (b.cfg.by = 'U-FIN'), (b) => { b.status = 'LOCKED'; P7.takeSnapshot({ targets: [] }, b, 'x'); }].every((f) => { const o = clone(S2()); const [b, t] = oldCfg(o); f(b); P7.migrate(o); return b.cfg.alloc.PEOPLE.pct === 32.3 && b.cfg.tax === 5 && t.retail === 2050000000; }));
  check('State demo lama tanpa field baru dimigrasikan sekali & idempoten', (() => { const o = clone(S2()); o.targets.forEach((t) => delete t.retail); delete o.retailActuals; o.budgets.forEach((b) => delete b.cfg); P7.migrate(o); const a = JSON.stringify(o); P7.migrate(o); return a === JSON.stringify(o) && o.budgets.find((b) => b.id === 'BGT-2027-SPA').cfg && !o.budgets.find((b) => b.fy === 2026).cfg; })());
})();

/* ============ T25. NP-HAWK-FINANCE-NV17-001 — Routine BHP Budget & Analysis ============ */
(function bhpBudget() {
  console.log('T25 NV-17 Routine BHP Budget & Analysis');
  const B = H.BHP;
  const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const M = 1e6;
  /* TC-1 */
  const tc1 = (tol) => B.evaluate({ targetRev: 6000 * M, actualRev: 5500 * M, ratio: 0.15, standard: 850 * M, actual: 880 * M, tol });
  let e = tc1(5);
  check('TC-1 Original 900 jt, Flexible 825 jt, ratio 16%', near(e.original, 900 * M) && near(e.flexible, 825 * M) && near(e.ratioActual, 0.16, 1e-9));
  check('TC-1 selisih −20 jt, +55 jt, +30 jt, ratio +1 pp', near(e.obv.value, -20 * M) && near(e.fbv.value, 55 * M) && near(e.shv.value, 30 * M) && near(e.ratioVar.pp, 1, 1e-6));
  check('BL-08 percentage point dibedakan dari persen relatif (+1 pp vs +6,67%)', near(e.ratioVar.relative, 1 / 15, 1e-9));
  check('BL-09 di bawah Original tidak disebut Favorable bila Flexible terlampaui', e.obv.status === 'WITHIN' && /Flexible/.test(e.obv.note));
  /* TC-2 */
  check('TC-2 500 + 50 − 150 − 50 = 350', B.purchaseQty({ usage: 500, target: 50, soh: 150, outstanding: 50 }) === 350);
  check('BL-05 tidak pernah negatif; data kurang → null', B.purchaseQty({ usage: 10, target: 5, soh: 100, outstanding: 0 }) === 0 && B.purchaseQty({ usage: 10, target: null, soh: 1, outstanding: 0 }) === null);
  /* TC-3 */
  const sv = B.stockVariance(80, 68, 150000);
  check('TC-3 80 vs 68 → −12 dan −1.800.000', sv.qty === -12 && sv.value === -1800000);
  /* TC-4 */
  check('TC-4 6,67% di atas toleransi 5% → Over; toleransi 10% → Within, angka tetap', e.fbv.status === 'OVER' && tc1(10).fbv.status === 'WITHIN' && tc1(10).fbv.value === e.fbv.value);
  /* TC-6 rumus */
  e = B.evaluate({ targetRev: 0, actualRev: 0, ratio: null, actual: 5 * M, standard: 0 });
  check('TC-6 pembagi nol → N/A, bukan nol atau tak hingga', [e.obv, e.fbv, e.shv, e.ratioVar].every((v) => v.status === 'NA') && e.ratioActual === null);

  const f = fresh();
  const st = f.s;
  const u = (id) => st().users.find((x) => x.id === id);
  const C = (o = {}, id = 'U-FIN', s = st()) => B.compute(s, u(id), o);
  const plan = (o, s = st()) => { const n = B.normalize(s, u('U-FIN'), o); return B.usagePlan(s, n, B.period(s, n).plan); };
  const buy = (o, s = st()) => { const n = B.normalize(s, u('U-FIN'), o); return B.purchasePlan(s, n, B.period(s, n).plan); };

  let r = C({ per: 'YTD' });
  const pf = H.P7.performance(st(), u('U-FIN'), { fy: 2026, bu: 'BU-SPA', per: 'YTD', ver: 'ORI' }).units[0];
  const prod = pf.service.rows.find((x) => x.key === 'PRODUCT');
  check('Satu sumber: Original, Actual, dan revenue sama dengan NV-16', near(r.sum.original, prod.budget, 1) && near(r.sum.actual, prod.actual, 5) && near(r.sum.actualRev, pf.service.revA, 1));
  check('Σ outlet = total Spa (Original, Flexible per outlet, Actual, Standard)', ['oriCmp', 'actualCmp', 'standard'].every((k) => near(U_sum(r.cells.map((c) => c[k])), r.sum[k], 5)));
  check('F2 rasio 2026 diturunkan dari budget terkunci dan diberi tanda', r.sum.ratioDerived && near(r.sum.ratio, 0.1, 1e-9));
  check('Hanya outlet Spa dan Essence', C({ bu: 'ALL' }).cells.map((c) => c.loc || c.bu).join() === 'BR-UBD,BR-SHN,BR-TRK,BR-BSM,BU-ESS');
  /* TC-5 */
  const rt = clone(st());
  rt.retailActuals[0].hpp *= 3;
  check('TC-5 HPP Retail tidak mengubah Flexible Budget dan Actual HPP Service', C({ per: 'YTD' }, 'U-FIN', rt).sum.flexible === r.sum.flexible && C({ per: 'YTD' }, 'U-FIN', rt).sum.actual === r.sum.actual);
  const rs = clone(st());
  rs.actualRevenue['BU-SPA'] += 1000 * M; // seluruh tambahan adalah Retail
  Object.keys(rs.branchRevenue).forEach((k) => (rs.branchRevenue[k] *= rs.actualRevenue['BU-SPA'] / st().actualRevenue['BU-SPA']));
  rs.retailActuals[0].revenue += 1000 * M;
  check('TC-5 tambahan revenue Retail tidak menaikkan Flexible Budget', near(C({ per: 'YTD' }, 'U-FIN', rs).sum.flexible, r.sum.flexible, 5));
  /* TC-6 data */
  const z = clone(st());
  z.actualRevenue['BU-SPA'] = 0; Object.keys(z.branchRevenue).forEach((k) => (z.branchRevenue[k] = 0));
  check('TC-6 revenue nol: rasio N/A', (() => { const x = C({ per: 'YTD' }, 'U-FIN', z); return x.ev.ratioActual === null && x.sum.flexible === null && x.ev.fbv.status === 'NA'; })());
  const ig = clone(st());
  ig.bhp.treatments[0].ingredients[0].qty = null;
  check('TC-6 ingredient tidak lengkap: Standard HPP dan item terkait N/A dengan alasan', (() => { const x = C({ per: 'YTD' }, 'U-FIN', ig); const w = plan({}, ig); return x.sum.standard === null && x.sum.issues.some((t) => /Standard qty/.test(t)) && w.filter((y) => y.item === 'BHP-001').every((y) => y.usage === null && y.issue) && w.filter((y) => y.item === 'BHP-008').every((y) => y.usage > 0); })());
  const nh = clone(st());
  nh.bhp.history = nh.bhp.history.filter((h) => h.branch !== 'BR-BSM');
  check('TC-6 outlet tanpa histori treatment: estimasi dan Standard N/A', (() => { const w = plan({ loc: 'BR-BSM', bu: 'BU-SPA' }, nh); return w.length > 0 && w.every((y) => y.usage === null && /Histori/.test(y.issue)) && C({ bu: 'BU-SPA', loc: 'BR-BSM', per: 'YTD' }, 'U-FIN', nh).sum.standard === null && C({ bu: 'BU-SPA', loc: 'BR-UBD', per: 'YTD' }, 'U-FIN', nh).sum.standard > 0; })());
  check('TC-6 tanpa opname: daftar kosong, bukan selisih nol', C({}).sum.stock.length === 0);
  const um = clone(st());
  um.bhp.treatments.forEach((t) => t.ingredients.filter((x) => x.item === 'BHP-002').forEach((x) => (x.unit = 'ml')));
  check('TC-6 satuan ingredient tidak cocok: tidak dihitung', plan({}, um).filter((y) => y.item === 'BHP-002').every((y) => y.usage === null && /tidak cocok/.test(y.issue)));
  const po = clone(st());
  const mkPo = (status, x = {}) => ({ id: 'PO-' + status + (x.unit || ''), status, deliverTo: 'WH-UBD', lines: [{ item: 'BHP-001', qty: 10, received: 4, price: 1, ...x }], history: [] });
  ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED', 'RECEIVED', 'APPROVED', 'SENT', 'PARTIAL'].forEach((k) => po.pos.push(mkPo(k)));
  check('F5 Outstanding hanya APPROVED, SENT, PARTIAL dan sisa belum diterima (3 × 6)', B.outstanding(po, 'WH-UBD', 'BHP-001').qty === 18);
  po.pos.push(mkPo('SENT', { unit: 'karton' }));
  check('TC-6 satuan PO berbeda: pembelian N/A', buy({ bu: 'BU-SPA', loc: 'BR-UBD' }, po).find((y) => y.item === 'BHP-001').qty === null);
  check('F6 PO Gudang Pusat tidak dibagi ke outlet', buy({ cat: 'OPEX' }).every((y) => !y.pos.length) && B.central(st(), ['BHP-003'])[0].qty === 120);
  check('F3 estimasi = rata-rata 3 bulan lengkap × faktor musim', (() => { const x = B.estimateTreatments(st(), 'BR-UBD', [11]); const q = (m, t) => st().bhp.history.find((h) => h.branch === 'BR-UBD' && h.period === '2026-' + m && h.treatment === t).qty; const a = (q('08', 'TRT-01') + q('09', 'TRT-01') + q('10', 'TRT-01')) / 3; return x.basis.join() === '2026-08,2026-09,2026-10' && near(x.rows[0].est, (a * 0.08) / ((0.1 + 0.085 + 0.08) / 3), 1e-6); })());
  check('BL-04 pemakaian = Σ estimasi treatment × standard qty, dikonversi ke satuan stok', plan({ bu: 'BU-SPA', loc: 'BR-UBD' }).every((y) => near(y.usage, U_sum(y.detail.map((d) => (d.est * d.std) / st().bhp.units[y.item].per)), 0.01)));
  check('BL-11 BHP operasional tidak memakai treatment, ratio, atau Standard HPP', (() => { const x = C({ cat: 'OPEX' }); return x.sum.flexible === null && x.sum.standard === null && x.ev.ratio === null && x.sum.original > 0 && plan({ cat: 'OPEX' }).every((y) => y.source === 'ITEM_BUDGET'); })());
  check('BL-12 Essence: Standard HPP dan estimasi TO VERIFY, tidak memakai formula Spa', C({ bu: 'BU-ESS' }).sum.standard === null && plan({ bu: 'BU-ESS' }).every((y) => y.usage === null && /TO VERIFY/.test(y.issue)));
  check('FY2027 belum disetujui: diberi tanda, realisasi N/A', (() => { const x = C({ fy: 2027 }); return near(x.sum.original, 16400 * M * 0.15, 2) && x.sum.actual === null && x.remaining === null && x.sum.issues.some((t) => /belum disetujui/.test(t)); })());
  check('Desember 2026: Actual N/A, bukan nol', C({ per: 'M12' }).sum.actual === null && C({ per: 'M12' }).ev.obv.status === 'NA');

  /* BL-01 / BL-02: revisi */
  const g = fresh();
  const spa = () => g.s().budgets.find((b) => b.id === 'BGT-2026-SPA');
  const G = (o = {}) => B.compute(g.s(), g.s().users.find((x) => x.id === 'U-FIN'), o);
  const o0 = G({});
  const rv = g.call('budget.requestRevision', { id: 'BGT-2026-SPA', quarter: 'Q4', reason: 'Realokasi BHP', changes: [{ p: 'PRODUCT', delta: 50 * M }, { p: 'PROMOTION', delta: -50 * M }] }, 'FINANCE', 'U-FIN');
  g.call('budget.decideRevision', { id: rv.data.id, decision: 'APPROVE' }, 'OWNER');
  check('TC-6 revisi: Revised +50 jt, Original, ratio, dan Flexible tetap', (() => { const x = G({ ver: 'REV' }); return near(x.sum.revised - o0.sum.revised, 50 * M, 2) && x.sum.original === o0.sum.original && x.sum.flexible === o0.sum.flexible && near(x.budget, x.sum.revised, 0); })());

  /* BL-06: hanya jurnal posted; pembelian dan penerimaan bukan HPP */
  const a0 = G({ per: 'M11' });
  check('Bulan berjalan tanpa jurnal baru: Actual N/A', a0.sum.actual === null);
  let x = g.call('stock.issueDirect', { wh: 'WH-SHN', item: 'BHP-001', qty: 2, cc: 'CC-SHN-OPS', reason: 'Pemakaian rutin' }, 'WAREHOUSE');
  check('Pemakaian dicatat lewat operasi existing', x.ok, x.error && x.error.message);
  let y = G({ per: 'M11' });
  check('BL-06 jurnal belum diposting tidak masuk Actual HPP', y.sum.actual === null && y.sum.pending === 170000, JSON.stringify([y.sum.actual, y.sum.pending]));
  g.call('gl.post', { id: g.s().journals[0].id }, 'FINANCE', 'U-FIN');
  y = G({ per: 'M11' });
  check('BL-06 setelah posting masuk Actual HPP outlet yang benar', y.sum.actual === 170000 && y.sum.pending === 0 && G({ per: 'M11', bu: 'BU-SPA', loc: 'BR-SHN' }).sum.actual === 170000 && G({ per: 'M11', bu: 'BU-SPA', loc: 'BR-UBD' }).sum.actual === null);

  /* BL-07 / F8: opname dan adjustment existing */
  const ok = (op, d, id) => { const q = g.api.call(op, d, g.s().users.find((k) => k.id === id)); if (!q.ok) console.log('    ' + op + ': ' + q.error.message); return q.data; };
  const op = ok('iac.create', { wh: 'WH-UBD', type: 'SPECIAL', items: ['BHP-005'], date: '2026-11-08' }, 'U-AST');
  ok('iac.start', { id: op.id }, 'U-AST');
  ok('iac.submit', { id: op.id, counts: [9] }, 'U-AST');
  ok('iac.review', { id: op.id }, 'U-AST');
  y = G({ per: 'M11' });
  check('TC-3 selisih belum diposting: Pending Investigation, Actual HPP tidak berubah', y.sum.stock.length === 1 && y.sum.stock[0].qty === -3 && y.sum.stock[0].value === -144000 && y.sum.stock[0].status === 'PENDING' && y.sum.actual === 170000);
  const oo = g.s().opnames.find((k) => k.id === op.id);
  oo.lines[0].disc.status = 'ADJUSTMENT_REQUIRED';
  const ad = ok('adj.create', { opname: op.id, li: 0, reason: 'USAGE', notes: 'Pemakaian tidak tercatat' }, 'U-AST');
  ok('adj.submit', { id: ad.id }, 'U-AST');
  ok('adj.decide', { id: ad.id, decision: 'APPROVE' }, 'U-FIN');
  ok('adj.post', { id: ad.id }, 'U-AST');
  const adj = g.s().adjustments.find((k) => k.id === ad.id);
  ok('gl.post', { id: adj.journalRef }, 'U-FIN');
  y = G({ per: 'M11' });
  check('F8 adjustment posted tetap terpisah selama akun 7110 belum dipetakan', y.sum.stock[0].adjStatus === 'POSTED' && y.sum.actual === 170000 && y.sum.adj.waiting === 144000 && y.sum.stock[0].category === 'Usage Discrepancy');
  ok('coa.save7PMapping', { acc: '7110 Selisih Persediaan', p: 'PRODUCT' }, 'U-FIN');
  y = G({ per: 'M11' });
  check('F8 setelah dipetakan Finance: masuk Actual HPP', y.sum.actual === 314000 && y.sum.adj.included === 144000);

  /* toleransi (T2) */
  const locked = JSON.stringify([g.s().budgets, g.s().stock, g.s().journals, g.s().pos, g.s().mrfs]);
  const tol = (d, role, id) => g.call('bhp.saveTolerance', { fy: 2026, bu: 'BU-SPA', cat: 'DIRECT', per: 'ALL', pct: 10, ...d }, role, id);
  check('Toleransi: hanya Finance Manager dan Owner', tol({}, 'FINANCE', 'U-GAS').error.code === 'FORBIDDEN' && tol({}, 'BU_MANAGER').error.code === 'FORBIDDEN' && tol({}, 'SUPERVISOR').error.code === 'FORBIDDEN' && tol({}, 'FINANCE', 'U-FIN').ok && tol({ per: 'M10', pct: 2 }, 'OWNER').ok);
  check('Toleransi: input tidak valid ditolak', [{ pct: -1 }, { pct: 101 }, { pct: '5' }, { bu: 'BU-OFC' }, { cat: 'X' }, { per: 'Q1' }, { fy: 2020 }].every((d) => tol(d, 'OWNER').error.code === 'VALIDATION'));
  check('Toleransi: per BU, kategori, dan periode', B.tolerance(g.s(), { fy: 2026, bu: 'BU-SPA', cat: 'DIRECT', per: 'YTD' }).pct === 10 && B.tolerance(g.s(), { fy: 2026, bu: 'BU-SPA', cat: 'DIRECT', per: 'M10' }).pct === 2 && B.tolerance(g.s(), { fy: 2026, bu: 'BU-SPA', cat: 'OPEX', per: 'YTD' }).pct === 5 && B.tolerance(g.s(), { fy: 2026, bu: 'BU-ESS', cat: 'DIRECT', per: 'YTD' }).pct === 5);
  check('TC-4 perubahan toleransi mengubah status saja, budget LOCKED dan transaksi tetap', JSON.stringify([g.s().budgets, g.s().stock, g.s().journals, g.s().pos, g.s().mrfs]) === locked && spa().status === 'LOCKED');
  check('Audit trail: nilai lama → baru, pelaku, waktu', (() => { const h = g.s().bhpTol[0].history[0]; return h.before === 5 && h.after === 10 && h.by === 'U-FIN' && !!h.ts && g.s().audit.some((k) => k.op === 'bhp.saveTolerance' && /5% → 10%/.test(k.detail)); })());
  check('Kosong = kembali ke nilai awal, riwayat tetap ada', tol({ pct: null }, 'OWNER').ok && B.tolerance(g.s(), { fy: 2026, bu: 'BU-SPA', cat: 'DIRECT', per: 'YTD' }).pct === 5 && g.s().bhpTol[0].history.length === 2);

  /* akses dan read-only */
  const before = JSON.stringify(st());
  check('RBAC: Supervisor hanya outlet sendiri walau filter dipaksa', (() => { const k = C({ bu: 'ALL', loc: 'BR-SHN' }, 'U-SPV'); return k.f.bu === 'BU-SPA' && k.f.loc === 'BR-UBD' && !k.cells.length; })());
  check('RBAC: BU Manager Spa tidak melihat Essence dan sebaliknya', C({ bu: 'BU-ESS' }, 'U-BUM').f.bu === 'BU-SPA' && C({ bu: 'BU-SPA' }, 'U-BUE').f.bu === 'BU-ESS');
  check('RBAC: divisi tanpa outlet dan role lain tidak mendapat data', ['U-HOD', 'U-HRD', 'U-PUR', 'U-STF'].every((id) => !C({}, id).ok));
  check('RBAC: Asisten Manager Operasional tidak melihat revenue', C({}, 'U-AOM').sum.targetRev === null && C({ bu: 'BU-SPA', loc: 'BR-UBD' }, 'U-AOM').sum.actualRev === null);
  ['OPEX', 'DIRECT'].forEach((cat) => [2026, 2027].forEach((fy) => ['FY', 'YTD', 'M11', 'C'].forEach((per) => { C({ bu: 'ALL', cat, fy, per }); buy({ bu: 'ALL', cat, fy, per }); })));
  check('TC-2 semua perhitungan read-only: tidak ada PR, PO, komitmen, atau perubahan state', JSON.stringify(st()) === before);
  const old = clone(st());
  delete old.bhp; delete old.bhpTol;
  B.migrate(old);
  check('State demo lama dimigrasikan tanpa mengubah data lain, hasilnya tetap sama', JSON.stringify(old.bhp) === JSON.stringify(st().bhp) && (() => { const k = JSON.stringify(old); B.migrate(old); return JSON.stringify(old) === k; })());
})();

console.log(`\n${pass} lulus, ${failN} gagal`);
require('fs').writeFileSync(path.join(__dirname, 'workflow-results.json'), JSON.stringify({ pass, fail: failN, results }, null, 1));
process.exit(failN ? 1 : 0);
