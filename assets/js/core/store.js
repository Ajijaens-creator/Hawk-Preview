/* HAWK × JAENS Prototype — Central DEMO state engine.
   Single shared data model for every module. All mutations go through HAWK.api.call(op, payload)
   (see adapter.js) which dispatches to the handlers below in MOCK mode.
   This file is DOM-free so it can run in Node for automated workflow tests. */
(function (root) {
  'use strict';
  const HAWK = (root.HAWK = root.HAWK || {});
  const U = HAWK.U;

  class HawkError extends Error {
    constructor(code, message, detail) {
      super(message);
      this.code = code;
      this.detail = detail;
    }
  }
  HAWK.HawkError = HawkError;
  const fail = (code, msg, detail) => {
    throw new HawkError(code, msg, detail);
  };

  /* ======================= SELECTORS (pure reads) ======================= */
  const S = {};
  S.item = (s, id) => s.items.find((i) => i.id === id);
  S.itemName = (s, id) => (S.item(s, id) || {}).name || id;
  S.org = (s, id) => s.org.find((o) => o.id === id);
  S.orgName = (s, id) => (S.org(s, id) || {}).name || id;
  S.wh = (s, id) => s.warehouses.find((w) => w.id === id);
  S.whName = (s, id) => (S.wh(s, id) || {}).name || id;
  S.user = (s, id) => s.users.find((u) => u.id === id);
  S.userName = (s, id) => (id === 'SYS-RULE' ? 'Sistem (aturan AR-13)' : (S.user(s, id) || {}).name || id || '—');
  S.supplier = (s, id) => s.suppliers.find((x) => x.id === id);
  S.supplierName = (s, id) => (S.supplier(s, id) || {}).name || id;
  S.buOf = (s, orgId) => {
    let o = S.org(s, orgId);
    while (o && o.type !== 'BU' && o.type !== 'OFFICE') o = S.org(s, o.parent);
    return o ? o.id : null;
  };
  /* Where an account is assigned (from its org scope) — used to auto-fill who / outlet / division / BU on every order & receipt.
     Never taken from the form: the backend derives it from the logged-in account. */
  S.assignment = (s, u) => {
    u = typeof u === 'string' ? S.user(s, u) : u;
    if (!u) return null;
    const home = (u.scope || []).map((x) => S.org(s, x)).filter(Boolean);
    const unit = home.find((o) => o.type === 'BRANCH') || home.find((o) => o.type === 'DIVISION') || home[0] || null;
    const up = (type) => { let o = unit; while (o && o.type !== type) o = S.org(s, o.parent); return o; };
    const branch = unit && unit.type === 'BRANCH' ? unit : null;
    const div = up('DIVISION');
    let bu = unit;
    while (bu && bu.type !== 'BU' && bu.type !== 'OFFICE') bu = S.org(s, bu.parent);
    return {
      user: u.id, name: u.name, title: u.title || '', role: u.role,
      branch: branch ? branch.id : null, branchName: branch ? branch.name : home.length > 1 ? 'Multi-unit' : unit ? unit.name : '—',
      division: div ? div.name : '—',
      dept: u.dept || '—',
      reportsTo: u.reportsTo || null, reportsToName: u.reportsTo ? (S.user(s, u.reportsTo) || {}).name || u.reportsTo : null,
      bu: bu ? bu.id : null, buName: bu ? bu.name : home.length > 1 ? home.map((o) => o.name).join(', ') : '—',
      single: home.length === 1 && !!branch,
    };
  };
  S.assignmentText = (a) => (a ? [a.name, a.title, a.branchName, a.division && a.division !== '—' ? 'Divisi ' + a.division : '', a.dept && a.dept !== '—' ? 'Dept. ' + a.dept : '', a.buName].filter(Boolean).join(' · ') : '—');
  S.branches = (s, opts = {}) => s.org.filter((o) => o.type === 'BRANCH' && (opts.all || o.status === 'ACTIVE'));
  S.bus = (s) => s.org.filter((o) => (o.type === 'BU' || o.type === 'OFFICE') && o.scope === 'IN' && o.status === 'ACTIVE');
  S.whOfOrg = (s, orgId) => s.warehouses.find((w) => w.org === orgId);
  S.ccOfOrg = (s, orgId) => s.costCenters.find((c) => c.org === orgId);
  S.stock = (s, wh, item) => s.stock.find((x) => x.wh === wh && x.item === item);
  S.available = (s, wh, item) => {
    const r = S.stock(s, wh, item);
    return r ? Math.max(0, r.onHand - r.reserved) : 0;
  };
  S.totalStock = (s, item) => U.sum(s.stock.filter((x) => x.item === item), (x) => x.onHand);
  S.avgCost = (s, item) => (S.item(s, item) || {}).price || 0;

  S.lineValue = (s, line) => line.qty * S.avgCost(s, line.item);
  S.mrfValue = (s, m) => U.sum(m.lines, (l) => S.lineValue(s, l));

  /* Item budget (monthly BHP qty/value) — Workflow 03 */
  S.itemBudget = (s, branch, item, period = s.meta.period) => {
    const b = s.itemBudgets.find((x) => x.branch === branch && x.item === item && x.period === period);
    if (!b) return null;
    const cc = (S.ccOfOrg(s, branch) || {}).id;
    const issuedQty = -U.sum(
      s.ledger.filter((l) => l.type === 'ISSUE' && l.item === item && l.cc === cc && l.ts.slice(0, 7) === period && l.note !== 'Seed history'),
      (l) => l.qty
    );
    const actualQty = b.baseActualQty + issuedQty;
    // Commitment = approved MRF quantity not yet issued (demand-side). PO lines tied to MRFs are NOT added again (no double count).
    let commitQty = 0;
    let pendingQty = 0;
    s.mrfs
      .filter((m) => m.branch === branch && m.date.slice(0, 7) === period)
      .forEach((m) =>
        m.lines
          .filter((l) => l.item === item)
          .forEach((l) => {
            const issued = U.sum(l.alloc || [], (a) => a.issuedQty);
            if (['APPROVED', 'IN_FULFILLMENT'].includes(m.status)) commitQty += l.qty - issued;
            if (['SUBMITTED', 'ESCALATED'].includes(m.status)) pendingQty += l.qty;
          })
      );
    const price = S.avgCost(s, item);
    return { ...b, price, actualQty, commitQty, pendingQty, availableQty: b.qty - actualQty - commitQty, actualValue: actualQty * price, commitValue: commitQty * price };
  };

  S.mrfBudgetCheck = (s, m) => {
    const lines = m.lines.map((l) => {
      const it = S.item(s, l.item);
      if (!it.routine || m.type === 'NON_ROUTINE') return { item: l.item, kind: 'NON_ROUTINE', status: 'EXCEPTION_TRACK', qty: l.qty, value: l.qty * it.price };
      const b = S.itemBudget(s, m.branch, l.item);
      if (!b) return { item: l.item, kind: 'ROUTINE', status: 'NO_BUDGET', qty: l.qty, value: l.qty * it.price };
      // if this MRF is already approved its qty sits in commitQty; otherwise add it as projected
      const already = ['APPROVED', 'IN_FULFILLMENT', 'FULFILLED'].includes(m.status);
      const inPending = ['SUBMITTED', 'ESCALATED'].includes(m.status);
      const outstandingThis = already ? 0 : l.qty;
      const projectedQty = b.actualQty + b.commitQty + outstandingThis;
      const ratio = projectedQty / b.qty;
      const status = ratio > 1 ? 'OVER' : ratio >= 0.9 ? 'WARN' : 'OK';
      return { item: l.item, kind: 'ROUTINE', status, qty: l.qty, value: l.qty * it.price, budget: b, projectedQty, ratio, otherPendingQty: b.pendingQty - (inPending ? l.qty : 0) };
    });
    const worst = lines.some((x) => x.status === 'OVER' || x.status === 'NO_BUDGET') ? 'OVER' : lines.some((x) => x.status === 'EXCEPTION_TRACK') ? 'EXCEPTION' : lines.some((x) => x.status === 'WARN') ? 'WARN' : 'OK';
    return { lines, status: worst };
  };

  S.ancestors = (s, orgId) => { const out = []; let o = S.org(s, orgId); while (o) { out.push(o.id); o = S.org(s, o.parent); } return out; };
  /* Assistant Operational Manager covering this unit (Owner 8 Nov 2026: Spa MRF goes via the Assistant OM before the Operational Manager) */
  S.asstOmFor = (s, orgId) => { const up = S.ancestors(s, orgId); return s.users.find((u) => u.position === 'ASST_OM' && u.active !== false && (u.scope || []).some((x) => up.includes(x))) || null; };
  S.headDivFor = (s, orgId) => { const up = S.ancestors(s, orgId); return s.users.find((u) => u.role === 'HEAD_DIV' && u.position !== 'ASST_OM' && u.active !== false && (u.scope || []).some((x) => up.includes(x))) || null; };
  /* Can this user act on this approval step of this MRF? One rule for engine, inbox and buttons. */
  S.canApproveStep = (s, u, step, m) => {
    if (!u || !step) return false;
    if (step === 'ASST_OM') return u.position === 'ASST_OM' && (u.scope || []).some((x) => S.ancestors(s, m.branch).includes(x));
    if (step === 'HEAD_DIV' && u.position === 'ASST_OM') return false; // the assistant does not also sign as Operational Manager
    if (step !== u.role) return false;
    if (u.role === 'SUPERVISOR') return (u.scope || []).includes(m.branch);
    if (['HEAD_DIV', 'BU_MANAGER'].includes(u.role)) { const up = S.ancestors(s, m.branch); return (u.scope || []).some((x) => up.includes(x)); }
    return true;
  };
  /* Approval chain from the configurable approval matrix (NV-09) */
  S.mrfChain = (s, m) => {
    const v = S.mrfValue(s, m);
    const tier = s.approvalRules.filter((r) => r.doc === 'MRF' && r.active).find((r) => v > r.min - (r.min === 0 ? 1 : 0) && (r.max === null || v <= r.max)) ||
      s.approvalRules.find((r) => r.id === 'AR-01');
    const chain = tier.chain.slice();
    const bc = S.mrfBudgetCheck(s, m);
    const exc = s.approvalRules.find((r) => r.doc === 'MRF_EXCEPTION' && r.active);
    if (exc && (bc.status === 'OVER' || bc.status === 'EXCEPTION')) exc.chain.forEach((r) => !chain.includes(r) && chain.push(r));
    let hd = chain.indexOf('HEAD_DIV');
    // No division head (other than the assistant) over this unit → the BU Manager signs that level (e.g. Spa: the BU Operational Manager)
    if (hd >= 0 && !S.headDivFor(s, m.branch)) {
      if (chain.includes('BU_MANAGER')) chain.splice(hd, 1);
      else chain[hd] = 'BU_MANAGER';
    }
    const at = chain.indexOf('HEAD_DIV') >= 0 ? chain.indexOf('HEAD_DIV') : chain.indexOf('BU_MANAGER');
    if (at >= 0 && S.asstOmFor(s, m.branch)) chain.splice(at, 0, 'ASST_OM');
    return { chain, rule: tier.id, exception: bc.status === 'OVER' || bc.status === 'EXCEPTION' };
  };
  S.mrfNextApprover = (s, m) => {
    if (!['SUBMITTED', 'ESCALATED'].includes(m.status)) return null;
    const chain = m.chain || S.mrfChain(s, m).chain;
    const done = (m.approvals || []).length;
    return chain[done] || null;
  };

  /* MP-HAWK-14: per item, qty issued to the requester (mrf.issue) minus qty the staff already confirmed as handed over */
  S.handoverPending = (s, m) =>
    m.lines.map((l) => {
      const issued = U.sum(l.alloc || [], (a) => a.issuedQty);
      const confirmed = U.sum((m.handovers || []).flatMap((h) => h.lines.filter((x) => x.item === l.item)), (x) => x.qty);
      const short = U.sum((m.handovers || []).flatMap((h) => (h.short || []).filter((x) => x.item === l.item)), (x) => x.qty); // reported missing — goes to the Supervisor, not re-asked
      return { item: l.item, requested: l.qty, issued, confirmed, short, qty: Math.max(0, issued - confirmed - short) };
    });
  S.mrfFulfillment = (s, m) => {
    const req = U.sum(m.lines, (l) => l.qty);
    const all = m.lines.flatMap((l) => l.alloc || []);
    const byPath = (p) => all.filter((a) => a.path === p);
    const agg = (arr) => ({ qty: U.sum(arr, (a) => a.qty), ready: U.sum(arr, (a) => a.readyQty), issued: U.sum(arr, (a) => a.issuedQty) });
    return {
      requested: req,
      allocated: U.sum(all, (a) => a.qty),
      ready: U.sum(all, (a) => a.readyQty),
      issued: U.sum(all, (a) => a.issuedQty),
      LOCAL: agg(byPath('LOCAL')),
      TRANSFER: agg(byPath('TRANSFER')),
      PURCHASE: agg(byPath('PURCHASE')),
    };
  };

  S.poTotals = (s, po) => {
    const subtotal = U.sum(po.lines, (l) => l.qty * l.price * (1 - (l.disc || 0)));
    const tax = Math.round(subtotal * (po.taxRate || 0));
    return { subtotal, tax, freight: po.freight || 0, total: subtotal + tax + (po.freight || 0) };
  };
  S.poChain = (s, po) => {
    const t = S.poTotals(s, po).total;
    const rule = po.emergency
      ? s.approvalRules.find((r) => r.doc === 'EMERGENCY_PO')
      : s.approvalRules.filter((r) => r.doc === 'PO' && r.active).find((r) => t > r.min - (r.min === 0 ? 1 : 0) && (r.max === null || t <= r.max));
    return rule ? rule.chain.slice() : ['PURCHASING'];
  };
  /* NV-09 route simulator (pattern from Module B reference) — read-only, uses ACTIVE rules only */
  S.routeSim = (s, doc, amount, over) => {
    const v = +amount || 0;
    const rules = s.approvalRules.filter((r) => r.doc === doc && r.active);
    const tier = rules.find((r) => v > r.min - (r.min === 0 ? 1 : 0) && (r.max === null || v <= r.max));
    if (!tier) return { ok: false, chain: [], note: rules.length ? 'Nilai di luar semua rentang aturan aktif — tidak ada rute; perlu keputusan Owner' : 'Tidak ada aturan aktif untuk dokumen ini' };
    const chain = tier.chain.slice();
    const exc = doc === 'MRF' && over && s.approvalRules.find((r) => r.doc === 'MRF_EXCEPTION' && r.active);
    if (exc) exc.chain.forEach((r) => !chain.includes(r) && chain.push(r));
    return { ok: true, rule: tier, chain, exception: !!exc, post: tier.postApproval || null };
  };
  S.poNextApprover = (s, po) => (po.status === 'PENDING_APPROVAL' ? (po.chain || S.poChain(s, po))[(po.approvals || []).length] || null : null);

  /* 7P budget with dynamic actual/commitment/forecast — Workflow 01 / NV-23 */
  S.monthsElapsed = (s) => {
    const [, m, d] = s.meta.demoDate.split('-').map(Number);
    return m - 1 + d / 30;
  };
  S.dynamicActual = (s, bu, p) => {
    // consumption of inventory items (expense recognized at issue, not at PO or receipt)
    let v = 0;
    s.ledger.forEach((l) => {
      if (l.type !== 'ISSUE' || l.note === 'Seed history') return;
      const cc = s.costCenters.find((c) => c.id === l.cc);
      if (!cc || S.buOf(s, cc.org) !== bu) return;
      const it = S.item(s, l.item);
      if (it && it.p === p) v += -l.qty * it.price;
    });
    // maintenance work orders completed (direct OPEX Facility)
    if (p === 'FACILITY')
      s.workOrders.forEach((w) => {
        if (w.status === 'COMPLETED' && w.completedAt >= '2026-11-08' && S.buOf(s, (S.asset(s, w.asset) || {}).org) === bu) v += w.cost || 0;
      });
    return v;
  };
  S.dynamicCommit = (s, bu, p) => {
    let v = 0;
    s.mrfs.forEach((m) => {
      if (!['APPROVED', 'IN_FULFILLMENT'].includes(m.status) || S.buOf(s, m.branch) !== bu) return;
      m.lines.forEach((l) => {
        const it = S.item(s, l.item);
        if (it.p !== p) return;
        v += (l.qty - U.sum(l.alloc || [], (a) => a.issuedQty)) * it.price;
      });
    });
    return v;
  };
  S.budgetView = (s, id) => {
    const b = s.budgets.find((x) => x.id === id);
    if (!b) return null;
    const me = b.fy === 2026 ? S.monthsElapsed(s) : 0;
    const lines = b.lines.map((l) => {
      const dynA = b.fy === 2026 && l.cls === 'OPEX' ? S.dynamicActual(s, b.bu, l.p) : 0;
      const dynC = b.fy === 2026 && l.cls === 'OPEX' ? S.dynamicCommit(s, b.bu, l.p) : 0;
      const actual = l.baseActual + dynA;
      const commitment = l.baseCommit + dynC;
      const runRate = me ? l.baseActual / me : 0;
      const forecast = b.fy === 2026 ? Math.max(actual + commitment, actual + runRate * (12 - me)) : l.revised;
      return { ...l, actual, commitment, forecast, remaining: l.revised - actual - commitment, utilization: l.revised ? (actual + commitment) / l.revised : 0, dynActual: dynA, dynCommit: dynC };
    });
    // FY2026: forecast is the sum of the 7P budget-line forecasts (HAWK.P7) so NV-23 and the 7P cube reconcile to the rupiah
    if (b.fy === 2026 && HAWK.P7 && (s.p7lines || []).some((x) => x.budget === b.id)) {
      const cube = HAWK.P7.lines(s, 2026).filter((x) => x.budget === b.id);
      lines.forEach((l) => {
        const ls = cube.filter((x) => x.p === l.p && x.cls === l.cls);
        if (ls.length) l.forecast = U.sum(ls, (x) => x.forecast);
      });
    }
    const spend = lines.filter((l) => l.cls !== 'OUTCOME');
    const tot = (k) => U.sum(spend, (l) => l[k]);
    return { ...b, lines, totals: { original: tot('original'), revised: tot('revised'), actual: tot('actual'), commitment: tot('commitment'), forecast: tot('forecast') }, profit: lines.find((l) => l.cls === 'OUTCOME') || { p: 'PROFIT', cls: 'OUTCOME', original: 0, revised: 0, actual: 0, commitment: 0, forecast: 0, none: true } }; // cost-centre budgets (Shared Office) have no P7 target
  };

  S.asset = (s, id) => s.assets.find((a) => a.id === id);
  S.depreciation = (s, a, asOf = s.meta.demoDate) => {
    if (a && a.fin && a.fin.model === 'NV56' && a.cost > 0 && a.life > 0) return S.afcScheduled(s, a, asOf); // NV56-001 D5/D10: mulai bulan setelah Ready for Use, (cost − residu) / umur
    if (!(a && a.cost > 0 && a.life > 0 && a.acquired)) return { monthly: 0, accumulated: 0, book: 0, ageRatio: 0, none: true }; // NV53-001 D7: aset REGISTERED belum dikapitalisasi — tidak ada nilai/penyusutan (tampil "—", bukan 0)
    const months = Math.max(0, (Date.parse(asOf) - Date.parse(a.acquired)) / (30.4375 * 864e5));
    const monthly = a.cost / a.life;
    const acc = Math.min(a.cost, monthly * Math.floor(months));
    return { monthly, accumulated: acc, book: a.cost - acc, ageRatio: Math.min(1, months / a.life) };
  };

  /* NP-HAWK-FINANCE-NV01-001 D1 (Aji, 2026-12-10): one stock status per gudang × item record, shared by NV-01 and NV-40.
     Order: Negatif (< 0) → Habis (= 0) → Low (0 < SOH ≤ Min) → Overstock (> Max) → Normal.
     Min/Max kosong atau tidak valid (Min > Max) → UNCLASSIFIED, tidak pernah dianggap Normal. Rumus Min/Max tidak berubah. */
  S.STOCK_STATUS = {
    NORMAL: { label: 'Normal Stock', id: 'Normal', cls: 'ok', color: '#22a355' },
    LOW: { label: 'Low Stock', id: 'Stok rendah (≤ min)', cls: 'warn', color: '#e0a526' },
    OUT: { label: 'Out of Stock', id: 'Habis', cls: 'bad', color: '#d14343' },
    OVER: { label: 'Overstock', id: 'Di atas maksimum', cls: 'warn', color: '#f08a24' },
    NEG: { label: 'Negative Stock', id: 'Stok negatif', cls: 'violet', color: '#8b5cf6' },
    UNCLASSIFIED: { label: 'Belum diklasifikasi', id: 'Min/Max belum valid', cls: '', color: '#9aa1ab' },
  };
  S.stockStatus = (x) => {
    const n = (v) => typeof v === 'number' && isFinite(v);
    if (!n(x.onHand)) return 'UNCLASSIFIED';
    if (x.onHand < 0) return 'NEG';
    if (x.onHand === 0) return 'OUT';
    if (!n(x.min) || !n(x.max) || x.min < 0 || x.min > x.max) return 'UNCLASSIFIED';
    if (x.onHand <= x.min) return 'LOW';
    if (x.onHand > x.max) return 'OVER';
    return 'NORMAL';
  };
  /* NP-HAWK-FINANCE-NV01-001 D7: asset condition category for monitoring (derived, no new asset status).
     DISPOSED → null (tidak dihitung). Prioritas: Inactive (status ≠ ACTIVE) → Under Maintenance (WO OPEN/WAITING_PARTS)
     → Damaged (Rusak / Perlu perbaikan) → Good (Baik, Baru, Menurun). */
  S.ASSET_COND = {
    GOOD: { label: 'Good Condition', id: 'Kondisi baik', color: '#22a355' },
    MAINT: { label: 'Under Maintenance', id: 'Dalam maintenance', color: '#e0a526' },
    DAMAGED: { label: 'Damaged', id: 'Rusak', color: '#d14343' },
    INACTIVE: { label: 'Inactive', id: 'Tidak aktif', color: '#9aa1ab' },
  };
  S.assetCondition = (s, a) => {
    if (a.status === 'DISPOSED' || a.status === 'REGISTERED') return null; // NV53-001 D4/D17: Registered = belum diterima/dikapitalisasi, bukan aset fisik
    if (a.status !== 'ACTIVE') return 'INACTIVE';
    if ((s.workOrders || []).some((w) => w.asset === a.id && ['OPEN', 'WAITING_PARTS'].includes(w.status))) return 'MAINT';
    if (['Rusak', 'Perlu perbaikan'].includes(a.condition)) return 'DAMAGED';
    return 'GOOD';
  };

  /* NP-HAWK-FINANCE-NV03-001 D7: jadwal servis preventif = servis terakhir + interval (aturan yang sudah dipakai AI & NV-53).
     OVERDUE = jatuh tempo sebelum tanggal sistem; UPCOMING = jatuh tempo dari tanggal sistem s/d akhir bulan berjalan. */
  /* S.nextService: lihat blok NV-55 (sumber = Maintenance Schedule) */
  S.monthEnd = (iso) => { const [y, m] = iso.slice(0, 7).split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  S.serviceState = (s, a) => {
    if (!a || a.status !== 'ACTIVE') return null;
    const due = S.nextService(a, s);
    if (!due) return null;
    const today = s.meta.demoDate;
    return due < today ? 'OVERDUE' : due <= S.monthEnd(today) ? 'UPCOMING' : null;
  };

  /* Find any record by ID (drill-down engine) */
  S.findRecord = (s, id) => {
    if (!id) return null;
    const tables = [
      ['MRF', s.mrfs], ['PO', s.pos], ['TRANSFER', s.transfers], ['GRN', s.grns], ['DOC', s.docs], ['BILL', s.bills], ['JOURNAL', s.journals],
      ['ASSET', s.assets], ['MAINT', s.maintenance], ['WO', s.workOrders], ['ITEM', s.items], ['SUPPLIER', s.suppliers], ['PROJECT', s.projects],
      ['BUDGET', s.budgets], ['REVISION', s.budgetRevisions], ['OPNAME', s.opnames || []], ['PAYMENT', s.payments], ['TARGET', s.targets],
      ['AOPNAME', s.assetOpnames || []], ['ATRANSFER', s.assetTransfers || []], ['AADJ', s.assetAdjustments || []], // NV-53
      ['MSCHED', s.mschedules || []], // NV-55
      ['CAPDOC', s.capitalizations || []], ['DEPBATCH', s.depBatches || []], ['DISPOSAL', s.disposals || []], // NV-56
    ];
    for (const [type, arr] of tables) {
      const r = arr.find((x) => x.id === id);
      if (r) return { type, rec: r };
    }
    return null;
  };

  /* Trace graph — every document linked to an origin (audit requirement #7) */
  S.trace = (s, id) => {
    const seen = new Set();
    const out = [];
    const add = (x) => {
      if (!x || seen.has(x)) return;
      seen.add(x);
      out.push(x);
    };
    const visit = (x, depth) => {
      if (!x || depth > 6 || seen.has(x)) return;
      add(x);
      const f = S.findRecord(s, x);
      if (!f) return;
      const r = f.rec;
      const next = [];
      if (f.type === 'MRF') {
        r.lines.forEach((l) => (l.alloc || []).forEach((a) => a.ref && next.push(a.ref)));
        s.workOrders.forEach((w) => (w.parts || []).forEach((p) => p.mrf === r.id && next.push(w.id)));
      }
      if (f.type === 'PO') {
        r.lines.forEach((l) => (l.mrfRefs || []).forEach((m) => next.push(m.mrf)));
        s.grns.filter((g) => g.po === r.id).forEach((g) => next.push(g.id));
        s.bills.filter((b) => b.po === r.id).forEach((b) => next.push(b.id));
        s.docs.filter((d) => d.matchedPo === r.id).forEach((d) => next.push(d.id));
      }
      if (f.type === 'TRANSFER' && r.mrf) next.push(r.mrf);
      if (f.type === 'GRN') {
        next.push(r.po);
        s.journals.filter((j) => j.source === r.id).forEach((j) => next.push(j.id));
      }
      if (f.type === 'DOC') {
        if (r.matchedPo) next.push(r.matchedPo);
        if (r.bill) next.push(r.bill);
      }
      if (f.type === 'BILL') {
        if (r.po) next.push(r.po);
        if (r.grn) next.push(r.grn);
        if (r.doc) next.push(r.doc);
        s.journals.filter((j) => j.source === r.id).forEach((j) => next.push(j.id));
        s.payments.filter((p) => p.bill === r.id).forEach((p) => next.push(p.id));
      }
      if (f.type === 'JOURNAL') next.push(r.source);
      if (f.type === 'PAYMENT') next.push(r.bill);
      if (f.type === 'MAINT' && r.wo) next.push(r.wo);
      if (f.type === 'WO') {
        next.push(r.mt);
        next.push(r.asset);
        (r.parts || []).forEach((p) => p.mrf && next.push(p.mrf));
      }
      next.forEach((n) => visit(n, depth + 1));
    };
    visit(id, 0);
    return out;
  };

  /* ======================= DOMAIN HANDLERS (mock engine) ======================= */
  const H = {};
  const log = (s, ctx, op, ref, detail) => {
    s.audit.unshift({ id: 'AU-' + String(s.audit.length + 1).padStart(5, '0'), ts: ctx.now, user: ctx.user.id, role: ctx.user.role, op, ref, detail });
  };
  const hist = (rec, ctx, action, note) => (rec.history = rec.history || []).push({ ts: ctx.now, by: ctx.user.id, action, note });
  const need = (cond, code, msg) => {
    if (!cond) fail(code, msg);
  };
  const get = (arr, id, label) => {
    const r = arr.find((x) => x.id === id);
    if (!r) fail('NOT_FOUND', `${label} ${id} tidak ditemukan`);
    return r;
  };
  const stockRow = (s, wh, item) => {
    let r = S.stock(s, wh, item);
    if (!r) {
      r = { wh, item, onHand: 0, reserved: 0, min: 0, max: 0, bin: null };
      s.stock.push(r);
    }
    return r;
  };
  const ledger = (s, ctx, e) => {
    const id = 'LG-' + String(s.ledger.length + 1).padStart(4, '0');
    s.ledger.unshift({ id, ts: ctx.now, by: ctx.user.id, ...e });
    return id;
  };
  const journal = (s, ctx, source, kind, lines, memo) => {
    const id = U.nextId(s, 'JV');
    const dr = U.sum(lines, (l) => l.dr);
    const cr = U.sum(lines, (l) => l.cr);
    if (Math.round(dr) !== Math.round(cr)) fail('UNBALANCED', 'Jurnal tidak seimbang');
    s.journals.unshift({ id, ts: ctx.now, source, kind, status: 'PENDING_REVIEW', memo, lines });
    return id;
  };
  const P_ACC = { PRODUCT: '6100 Beban BHP — Product', FACILITY: '6110 Beban BHP — Facility', PLACE: '6120 Beban Kebersihan — Place', PROMOTION: '6130 Beban Promosi', PEOPLE: '6140 Beban SDM', PROCESS: '6150 Beban Proses & Sistem' };

  /* ---- Organization (Module B) ---- */
  H['org.upsertUnit'] = (s, p, ctx) => {
    need(p.name && p.type && p.parent, 'VALIDATION', 'Nama, tipe dan parent wajib diisi');
    if (p.id) {
      const o = get(s.org, p.id, 'Unit');
      if (p.code && p.code.toUpperCase() !== o.code) need(!s.org.some((x) => x.id !== o.id && x.code === p.code.toUpperCase()), 'DUPLICATE', 'Kode sudah dipakai unit lain — pilih kode unik');
      if (p.parent && p.parent !== o.parent) {
        // Module B reference rules: no circular hierarchy, parent must be ACTIVE
        let cur = p.parent;
        while (cur) { need(cur !== o.id, 'CIRCULAR', 'Hierarki melingkar tidak diizinkan'); const u = S.org(s, cur); cur = u && u.parent; }
        need((S.org(s, p.parent) || {}).status === 'ACTIVE', 'VALIDATION', 'Parent harus berstatus aktif');
        o.parent = p.parent;
      }
      Object.assign(o, { name: p.name, code: p.code ? p.code.toUpperCase() : o.code, location: p.location || o.location });
      log(s, ctx, 'org.upsertUnit', o.id, 'Ubah unit');
      return o;
    }
    const prefix = { BRANCH: 'BR', DIVISION: 'DV', BU: 'BU' }[p.type] || 'OR';
    const code = (p.code || p.name.replace(/[^A-Za-z]/g, '').slice(0, 3)).toUpperCase();
    const id = `${prefix}-${code}`;
    need(!S.org(s, id) && !s.org.some((x) => x.code === code), 'DUPLICATE', 'Kode unit sudah dipakai');
    need((S.org(s, p.parent) || {}).status === 'ACTIVE', 'VALIDATION', 'Parent harus berstatus aktif');
    const o = { id, type: p.type, code, name: p.name, parent: p.parent, status: 'ACTIVE', scope: 'IN', location: p.location };
    s.org.push(o);
    s.costCenters.push({ id: `CC-${code}-OPS`, name: 'Operasional ' + p.name, org: id });
    if (p.type === 'BRANCH' && p.createWarehouse !== false) {
      s.warehouses.push({ id: 'WH-' + code, name: 'Gudang ' + p.name, org: id, racks: ['A'], bins: [1, 2, 3].map((n) => `${code}-A-0${n}`) });
    }
    log(s, ctx, 'org.upsertUnit', id, 'Tambah unit ' + p.name);
    return o;
  };
  H['org.setStatus'] = (s, p, ctx) => {
    const o = get(s.org, p.id, 'Unit');
    need(o.type !== 'GROUP', 'FORBIDDEN', 'Grup tidak dapat diarsipkan');
    if (p.status === 'ARCHIVED') {
      const open = s.mrfs.some((m) => m.branch === o.id && ['SUBMITTED', 'APPROVED', 'IN_FULFILLMENT'].includes(m.status));
      need(!open, 'HAS_OPEN_TX', 'Unit masih memiliki MRF terbuka — selesaikan dulu sebelum diarsipkan');
      const whs = s.warehouses.filter((w) => w.org === o.id).map((w) => w.id);
      const openPo = s.pos.some((x) => whs.includes(x.deliverTo) && !['CLOSED', 'CANCELLED', 'RECEIVED'].includes(x.status));
      need(!openPo, 'HAS_OPEN_TX', 'Unit masih memiliki PO terbuka ke gudangnya');
      const kids = s.org.filter((x) => x.parent === o.id && x.status === 'ACTIVE');
      need(!kids.length, 'HAS_CHILDREN', 'Arsipkan dulu sub-unit aktif: ' + kids.map((x) => x.name).join(', '));
    } else if (p.status === 'ACTIVE' && o.parent) {
      need((S.org(s, o.parent) || {}).status === 'ACTIVE', 'VALIDATION', 'Aktifkan parent terlebih dahulu');
    }
    o.status = p.status;
    log(s, ctx, 'org.setStatus', o.id, p.status);
    return o;
  };
  H['cc.updateAllocation'] = (s, p, ctx) => {
    const a = s.sharedAllocations.find((x) => x.pool === p.pool);
    need(a, 'NOT_FOUND', 'Pool tidak ditemukan');
    need(!a.locked, 'LOCKED', 'Alokasi periode ini sudah dikunci Finance — buka kunci lewat prosedur koreksi (belum disimulasikan)');
    const total = U.sum(Object.values(p.splits));
    need(Math.abs(total - 1) < 0.0001, 'VALIDATION', 'Total persentase alokasi harus 100%');
    const before = JSON.stringify(a.splits);
    a.splits = p.splits;
    a.basis = p.basis || a.basis;
    a.reviews = {}; // a changed split must be reviewed again by every BU
    a.history = a.history || [];
    a.history.unshift({ ts: ctx.now, by: ctx.user.id, action: 'UPDATE', before, after: JSON.stringify(p.splits), note: p.note || '' });
    log(s, ctx, 'cc.updateAllocation', p.pool, JSON.stringify(p.splits));
    return a;
  };
  /* Shared office allocation workflow (MP-HAWK-09 scenario 6): Finance sets split → each BU reviews → Finance locks the period.
     No journal is posted here: the allocation basis feeds NV-52 reports only (posting rule TO VERIFY with HAWK Finance). */
  H['cc.reviewAllocation'] = (s, p, ctx) => {
    const a = s.sharedAllocations.find((x) => x.pool === p.pool);
    need(a, 'NOT_FOUND', 'Pool tidak ditemukan');
    need(!a.locked, 'LOCKED', 'Alokasi sudah dikunci');
    const bu = p.bu || ctx.user.scope.find((x) => a.splits[x] !== undefined);
    need(bu && a.splits[bu] !== undefined, 'VALIDATION', 'BU tidak termasuk dalam alokasi ini');
    if (ctx.user.role === 'BU_MANAGER') need(ctx.user.scope.includes(bu), 'FORBIDDEN', 'Hanya BU Manager unit terkait');
    need(['AGREE', 'DISPUTE'].includes(p.decision), 'VALIDATION', 'Pilih setuju atau keberatan');
    if (p.decision === 'DISPUTE') need(p.note && p.note.length >= 5, 'VALIDATION', 'Keberatan wajib disertai alasan');
    a.reviews = a.reviews || {};
    a.reviews[bu] = { by: ctx.user.id, at: ctx.now, decision: p.decision, note: p.note || '' };
    a.history = a.history || [];
    a.history.unshift({ ts: ctx.now, by: ctx.user.id, action: 'REVIEW_' + p.decision, note: `${bu}: ${p.note || ''}` });
    log(s, ctx, 'cc.reviewAllocation', p.pool, `${bu} ${p.decision}`);
    return a;
  };
  H['cc.lockAllocation'] = (s, p, ctx) => {
    const a = s.sharedAllocations.find((x) => x.pool === p.pool);
    need(a, 'NOT_FOUND', 'Pool tidak ditemukan');
    need(!a.locked, 'STATE', 'Sudah dikunci');
    const bus = Object.keys(a.splits).filter((k) => a.splits[k] > 0);
    const rv = a.reviews || {};
    const missing = bus.filter((b) => !rv[b]);
    need(!missing.length, 'VALIDATION', 'Menunggu review BU: ' + missing.join(', '));
    need(!bus.some((b) => rv[b].decision === 'DISPUTE'), 'VALIDATION', 'Ada keberatan BU — selesaikan dulu sebelum dikunci');
    a.locked = { by: ctx.user.id, at: ctx.now, period: p.period || s.meta.demoDate.slice(0, 7) };
    a.history = a.history || [];
    a.history.unshift({ ts: ctx.now, by: ctx.user.id, action: 'LOCK', note: 'Periode ' + a.locked.period });
    log(s, ctx, 'cc.lockAllocation', p.pool, 'Dikunci periode ' + a.locked.period);
    return a;
  };
  H['user.assignRole'] = (s, p, ctx) => {
    const u = get(s.users, p.id, 'Pengguna');
    need((HAWK.ROLES_ALL || []).includes(p.role), 'VALIDATION', 'Role tidak terdaftar');
    if (p.scope) need(Array.isArray(p.scope) && p.scope.length && p.scope.every((id) => S.org(s, id)), 'VALIDATION', 'Scope minimal 1 unit organisasi yang terdaftar');
    u.role = p.role;
    if (p.scope) u.scope = p.scope;
    log(s, ctx, 'user.assignRole', u.id, p.role);
    return u;
  };
  H['approval.updateRule'] = (s, p, ctx) => {
    const r = get(s.approvalRules, p.id, 'Aturan');
    if (p.min !== undefined) need(+p.min >= 0, 'VALIDATION', 'Batas minimum tidak boleh negatif');
    if (p.max !== undefined && p.max !== null) need(+p.max > +(p.min !== undefined ? p.min : r.min), 'VALIDATION', 'Batas maksimum harus lebih besar dari minimum');
    if (p.slaHours !== undefined) need(+p.slaHours > 0, 'VALIDATION', 'SLA harus > 0 jam');
    if (p.chain !== undefined) need(Array.isArray(p.chain) && p.chain.length, 'VALIDATION', 'Rantai minimal satu role');
    // Module B reference: an edit never changes the rule in force — it creates a DRAFT revision
    // that the Owner must publish (maker ≠ checker). The ACTIVE version keeps applying meanwhile.
    const changes = {};
    ['min', 'max', 'active', 'slaHours', 'chain'].forEach((k) => p[k] !== undefined && JSON.stringify(p[k]) !== JSON.stringify(r[k]) && (changes[k] = p[k]));
    need(Object.keys(changes).length, 'NO_CHANGE', 'Tidak ada perubahan');
    r.pending = { changes, by: ctx.user.id, ts: ctx.now, note: p.note || '' };
    log(s, ctx, 'approval.updateRule', r.id, 'Draft revisi aturan: ' + JSON.stringify(changes));
    return r;
  };
  H['approval.publishRule'] = (s, p, ctx) => {
    const r = get(s.approvalRules, p.id, 'Aturan');
    need(r.pending, 'STATE', 'Tidak ada draft revisi');
    need(r.pending.by !== ctx.user.id, 'SOD', 'Pembuat draft tidak boleh menerbitkan sendiri (maker-checker)');
    if (p.decision === 'APPROVE') {
      r.history = r.history || [];
      r.history.unshift({ ts: ctx.now, by: ctx.user.id, maker: r.pending.by, before: Object.fromEntries(Object.keys(r.pending.changes).map((k) => [k, r[k]])), after: r.pending.changes });
      Object.assign(r, r.pending.changes);
      r.version = (r.version || 1) + 1;
    }
    log(s, ctx, 'approval.publishRule', r.id, p.decision === 'APPROVE' ? 'Terbitkan v' + r.version : 'Tolak draft');
    r.pending = null;
    return r;
  };

  /* ---- Targets & Ambidex (Module C) ---- */
  H['target.save'] = (s, p, ctx) => {
    const t = get(s.targets, p.id, 'Target');
    need(['DRAFT', 'REVISION'].includes(t.status), 'LOCKED', 'Target yang sudah disetujui hanya dapat diubah lewat revisi');
    need(p.revenue > 0 && p.profit >= 0, 'VALIDATION', 'Revenue & profit harus valid');
    need(p.profit < p.revenue, 'VALIDATION', 'Target profit tidak boleh ≥ revenue');
    /* BUDGET7P-001 T3: rincian Service/Retail pada target yang sama; total BU tidak berubah. Tanpa retail di payload, porsi lama dipertahankan. */
    if (typeof t.retail === 'number') {
      const rt = p.retail === undefined || p.retail === '' ? Math.round(+p.revenue * (t.revenue ? t.retail / t.revenue : 0)) : +p.retail;
      need(Number.isFinite(rt) && rt >= 0 && rt < +p.revenue, 'VALIDATION', 'Revenue Retail harus ≥ 0 dan lebih kecil dari total target revenue');
      t.retail = rt;
    }
    Object.assign(t, { revenue: +p.revenue, profit: +p.profit });
    log(s, ctx, 'target.save', t.id, 'Simpan target');
    return t;
  };
  H['target.submit'] = (s, p, ctx) => {
    const t = get(s.targets, p.id, 'Target');
    need(t.status === 'DRAFT', 'STATE', 'Hanya draft yang dapat diajukan');
    t.status = 'SUBMITTED';
    log(s, ctx, 'target.submit', t.id, 'Ajukan target');
    return t;
  };
  H['target.approve'] = (s, p, ctx) => {
    const t = get(s.targets, p.id, 'Target');
    need(t.status === 'SUBMITTED', 'STATE', 'Target belum diajukan');
    t.status = p.decision === 'REJECT' ? 'DRAFT' : 'APPROVED';
    log(s, ctx, 'target.approve', t.id, t.status);
    return t;
  };
  H['project.propose'] = (s, p, ctx) => {
    need(p.name && p.capex >= 0, 'VALIDATION', 'Nama & nilai investasi wajib');
    const n = s.projects.filter((x) => x.id.startsWith('PRJ-2027')).length + 1;
    const pr = { id: 'PRJ-2027-' + String(n).padStart(2, '0'), name: p.name, bu: p.bu, type: p.type, capex: +p.capex, opex: +p.opex || 0, status: 'PROPOSED', owner: ctx.user.id, payback: +p.payback || null, irr: p.irr ? +p.irr : null, milestones: [] };
    s.projects.push(pr);
    log(s, ctx, 'project.propose', pr.id, 'Ajukan proyek');
    return pr;
  };
  H['project.decide'] = (s, p, ctx) => {
    const pr = get(s.projects, p.id, 'Proyek');
    need(pr.status === 'PROPOSED', 'STATE', 'Proyek tidak dalam status usulan');
    pr.status = p.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    if (pr.status === 'APPROVED' && !pr.milestones.length)
      pr.milestones = [{ name: 'Business case final', due: '2027-01-15', progress: 0, status: 'NOT_STARTED' }, { name: 'Eksekusi', due: '2027-04-30', progress: 0, status: 'NOT_STARTED' }];
    log(s, ctx, 'project.decide', pr.id, pr.status);
    return pr;
  };
  H['project.milestone'] = (s, p, ctx) => {
    const pr = get(s.projects, p.id, 'Proyek');
    const m = pr.milestones[p.index];
    need(m, 'NOT_FOUND', 'Milestone tidak ditemukan');
    m.progress = Math.max(0, Math.min(1, p.progress));
    m.status = m.progress >= 1 ? 'DONE' : m.progress > 0 ? 'ON_TRACK' : 'NOT_STARTED';
    if (pr.milestones.every((x) => x.status === 'DONE')) pr.status = 'COMPLETED';
    else if (pr.status === 'APPROVED') pr.status = 'IN_PROGRESS';
    log(s, ctx, 'project.milestone', pr.id, `${m.name} ${Math.round(m.progress * 100)}%`);
    return pr;
  };

  /* ---- 7P Budget (Module D) ---- */
  const recalc = (b) => {
    if (b.plan) b.lines = HAWK.planToLines(b.plan);
  };
  S.budgetStage = (s, b) => {
    if (b.status === 'DRAFT') return 'Draft';
    if (b.status === 'LOCKED') return 'Locked';
    const chain = s.approvalRules.find((r) => r.doc === 'BUDGET').chain;
    const step = chain[(b.approvals || []).length];
    return { HEAD_DIV: 'Head Review', FINANCE: 'Finance Review', OWNER: 'Owner Review', BU_MANAGER: 'BU Manager Review' }[step] || step;
  };
  H['budget.upsertPlanLine'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.plan, 'STATE', 'Budget ini tidak memakai perencanaan per baris');
    need(b.status === 'DRAFT', 'LOCKED', 'Hanya budget Draft yang dapat diedit — budget terkunci direvisi lewat NV-22');
    const name = String(p.name || '').trim();
    need(name && +p.qty > 0 && +p.price >= 0, 'VALIDATION', 'Isi nama, kuantitas (> 0), dan harga dengan benar');
    need((p.p === 'PROFIT') === (p.kind === 'PERFORMANCE'), 'VALIDATION', 'Profit (P7) wajib memakai klasifikasi PERFORMANCE, dan PERFORMANCE hanya untuk Profit');
    need(HAWK.KIND_CLS[p.kind], 'VALIDATION', 'Jenis dana tidak dikenal');
    need(p.p !== 'FINCOST' || b.fy >= HAWK.P_FINCOST.from, 'VALIDATION', 'Profit (Finance Cost) berlaku mulai FY' + HAWK.P_FINCOST.from);
    need(S.buOf(s, p.unit) === b.bu || p.unit === b.bu, 'VALIDATION', 'Unit harus milik BU budget ini');
    const amt = Math.round(+p.qty * +p.price);
    let l;
    if (p.line) {
      l = get(b.plan, p.line, 'Baris budget');
      need(l.unit === p.unit, 'VALIDATION', 'Unit baris tidak dapat dipindah — buat baris baru');
      need(l.p === p.p, 'VALIDATION', 'Kategori 7P baris existing dijaga untuk audit — buat baris baru');
      Object.assign(l, { name, qty: +p.qty, price: +p.price, kind: p.kind, stream: p.stream || l.stream, routine: !!p.routine, kpi: p.kpi || l.kpi, item: p.item || l.item, original: amt, revised: amt });
    } else {
      const n = Math.max(0, ...b.plan.map((x) => +x.id.slice(5) || 0)) + 1;
      l = { id: 'BL27-' + String(n).padStart(3, '0'), unit: p.unit, p: p.p, name, item: p.item || null, qty: +p.qty, price: +p.price, kind: p.kind, stream: p.stream || 'OPERATIONAL', routine: !!p.routine, kpi: p.kpi || '', original: amt, revised: amt, weights: s.season.map((x) => Math.round(x * 1000) / 10), project: null };
      b.plan.push(l);
    }
    recalc(b);
    log(s, ctx, 'budget.upsertPlanLine', b.id, `${p.line ? 'Ubah' : 'Tambah'} ${l.id} ${l.name} = ${amt}`);
    return l;
  };
  H['budget.setWeights'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'DRAFT', 'LOCKED', 'Distribusi bulanan hanya dapat diubah saat Draft');
    const l = get(b.plan || [], p.line, 'Baris budget');
    const w = (p.weights || []).map(Number);
    need(w.length === 12 && w.every((x) => Number.isFinite(x) && x >= 0), 'VALIDATION', 'Isi 12 persentase bulanan ≥ 0');
    const tot = U.sum(w);
    need(Math.abs(tot - 100) <= 0.11, 'VALIDATION', `Jumlah alokasi bulanan harus 100% (saat ini ${U.num(tot, 2)}%)`);
    l.weights = w;
    log(s, ctx, 'budget.setWeights', b.id, `${l.id} distribusi bulanan`);
    return l;
  };
  H['nonroutine.create'] = (s, p, ctx) => {
    const name = String(p.name || '').trim();
    need(name && +p.amount > 0 && p.reason && p.reason.length >= 5, 'VALIDATION', 'Nama, nilai (> 0), dan alasan (min. 5 karakter) wajib');
    need(p.p && p.p !== 'PROFIT', 'VALIDATION', 'Pilih kategori 7P belanja (bukan Profit)');
    const bu = S.buOf(s, p.unit) || p.unit;
    const n = s.nonRoutine.filter((x) => x.id.startsWith('NRB-2026')).length + 1;
    const r = { id: 'NRB-2026-' + String(n).padStart(2, '0'), name, bu, unit: p.unit, p: p.p, kind: p.kind || 'OPEX', amount: +p.amount, used: 0, status: 'SUBMITTED', reason: p.reason, by: ctx.user.id };
    s.nonRoutine.push(r);
    log(s, ctx, 'nonroutine.create', r.id, name);
    return r;
  };
  H['nonroutine.decide'] = (s, p, ctx) => {
    const r = get(s.nonRoutine, p.id, 'Permintaan non-rutin');
    need(r.status === 'SUBMITTED', 'STATE', 'Permintaan sudah diputuskan');
    need(r.by !== ctx.user.id, 'SOD', 'Pemisahan tugas: pengaju tidak boleh memutuskan permintaannya sendiri');
    if (p.decision === 'REJECT') need(p.note, 'VALIDATION', 'Alasan penolakan wajib');
    r.status = p.decision === 'REJECT' ? 'REJECTED' : 'APPROVED';
    r.decidedBy = ctx.user.id;
    r.note = p.note || '';
    log(s, ctx, 'nonroutine.decide', r.id, r.status);
    return r;
  };
  H['budget.updateLine'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'DRAFT', 'LOCKED', 'Budget terkunci — gunakan Revisi Budget (NV-22)');
    need(!b.plan, 'STATE', 'Budget ini disusun per baris — ubah lewat budget.upsertPlanLine');
    const l = b.lines[p.index];
    need(l, 'NOT_FOUND', 'Baris tidak ada');
    need(p.amount >= 0, 'VALIDATION', 'Nilai tidak boleh negatif');
    l.original = l.revised = +p.amount;
    log(s, ctx, 'budget.updateLine', b.id, `${l.p}/${l.cls} = ${p.amount}`);
    return b;
  };
  /* BUDGET7P-001 T6: parameter revenue-based budget (basis revenue dibaca dari NV-10, tidak diinput di sini) */
  H['budget.saveConfig'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'DRAFT', 'LOCKED', 'Parameter hanya dapat diubah saat Draft — budget terkunci direvisi lewat NV-22');
    need(b.cfg, 'STATE', 'Budget ini belum memakai parameter revenue-based');
    const P7 = HAWK.P7;
    const keys = P7.cfgKeys(s, b);
    const pct = (v, label) => {
      need(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100, 'VALIDATION', `${label} harus 0–100%`);
      return v;
    };
    const cfg = { minNet: pct(p.minNet, 'Minimum net profit'), tax: p.tax === null || p.tax === undefined ? null : pct(p.tax, 'Pajak'), alloc: {}, depts: {}, units: {} }; // pajak null = belum ditetapkan
    const own = P7.cfgDepts(s, b).map((d) => d.id);
    keys.forEach((k) => {
      const a = (p.alloc || {})[k];
      need(a, 'VALIDATION', 'Alokasi ' + P7.keyLabel(k) + ' belum diisi');
      cfg.alloc[k] = { pct: pct(a.pct, 'Alokasi ' + P7.keyLabel(k)), tol: pct(a.tol, 'Toleransi ' + P7.keyLabel(k)) };
      const ds = ((p.depts || {})[k] || []).filter((d) => d.pct !== 0);
      ds.forEach((d) => {
        need(own.includes(d.dept), 'VALIDATION', 'Departemen tidak terdaftar pada BU budget ini');
        pct(d.pct, 'Alokasi departemen ' + P7.keyLabel(k));
      });
      need(U.uniq(ds.map((d) => d.dept)).length === ds.length, 'VALIDATION', 'Departemen tercatat dua kali pada ' + P7.keyLabel(k));
      need(U.sum(ds, (d) => d.pct) <= 100 + 1e-6, 'VALIDATION', `Total alokasi departemen ${P7.keyLabel(k)} melebihi pagu (maks. 100%)`);
      cfg.depts[k] = ds.map((d) => ({ dept: d.dept, pct: d.pct }));
    });
    need(U.sum(keys.filter((k) => k !== 'PRODUCT_RETAIL'), (k) => cfg.alloc[k].pct) + (cfg.tax || 0) <= 100, 'VALIDATION', 'Total biaya 7P dan pajak melebihi 100% revenue');
    /* Pengaturan khusus outlet; kategori yang tidak diisi mengikuti BU. Tanpa units di payload, pengaturan lama dipertahankan. */
    const outlets = P7.cfgOutlets(s, b);
    Object.entries(p.units || (b.cfg.units || {})).forEach(([unit, m]) => {
      need(outlets.includes(unit), 'VALIDATION', 'Outlet tidak terdaftar pada BU budget ini');
      const own = {};
      Object.entries(m || {}).forEach(([k, a]) => {
        need(keys.includes(k) && a, 'VALIDATION', 'Kategori 7P outlet tidak dikenal');
        const nm = `${P7.keyLabel(k)} ${S.orgName(s, unit)}`;
        own[k] = { pct: pct(a.pct, 'Alokasi ' + nm), tol: pct(a.tol, 'Toleransi ' + nm) };
      });
      if (!Object.keys(own).length) return;
      cfg.units[unit] = own;
      need(U.sum(keys.filter((k) => k !== 'PRODUCT_RETAIL'), (k) => P7.unitAlloc(cfg, unit, k).pct) + (cfg.tax || 0) <= 100, 'VALIDATION', `Total biaya 7P ${S.orgName(s, unit)} melebihi 100% revenue`);
    });
    b.cfg = { v: P7.PLAN_VERSION, ...cfg, by: ctx.user.id, ts: ctx.now };
    const txt = (m) => Object.entries(m).map(([k, a]) => `${k} ${a.pct}%±${a.tol}%`).join(', ');
    log(s, ctx, 'budget.saveConfig', b.id, [`min. net ${cfg.minNet}%, pajak ${cfg.tax === null ? 'belum ditetapkan' : cfg.tax + '%'}`, txt(cfg.alloc), ...Object.entries(cfg.units).map(([u, m]) => `${u}: ${txt(m)}`)].join(' | '));
    return b.cfg;
  };
  /* BUDGET7P-001: Finance memetakan akun yang belum punya kategori 7P. Tidak membuat atau mengubah COA dan jurnal. */
  H['coa.save7PMapping'] = (s, p, ctx) => {
    const row = HAWK.P7.coaMap(s).find((x) => x.acc === p.acc);
    need(row, 'NOT_FOUND', 'Akun tidak ditemukan');
    need(!row.system, 'STATE', 'Akun ini sudah dipetakan oleh sistem');
    need(!p.p || HAWK.P7.coaTargets().includes(p.p), 'VALIDATION', 'Kategori 7P tidak dikenal');
    s.coa7p = s.coa7p || {};
    if (p.p) s.coa7p[p.acc] = { p: p.p, by: ctx.user.id, ts: ctx.now };
    else delete s.coa7p[p.acc];
    log(s, ctx, 'coa.save7PMapping', p.acc, `${row.p || 'belum dipetakan'} → ${p.p || 'belum dipetakan'}`);
    return HAWK.P7.coaMap(s).find((x) => x.acc === p.acc);
  };
  /* NV17-001 (T2): toleransi selisih BHP per tahun × BU × kategori × periode. Hanya indikator; budget (termasuk LOCKED) dan transaksi tidak disentuh. */
  H['bhp.saveTolerance'] = (s, p, ctx) => {
    const B = HAWK.BHP;
    need(B.canSetTolerance(s, ctx.user), 'FORBIDDEN', 'Toleransi hanya dapat diatur Finance Manager atau Owner');
    need([2026, 2027].includes(+p.fy), 'VALIDATION', 'Tahun fiskal tidak dikenal');
    need(B.BUS.includes(p.bu), 'VALIDATION', 'Business Unit di luar lingkup BHP rutin');
    need(S.userCovers(s, ctx.user, p.bu), 'FORBIDDEN', 'Business Unit di luar scope akun Anda');
    need(B.CATS[p.cat], 'VALIDATION', 'Kategori biaya tidak dikenal');
    need(/^(ALL|M(0[1-9]|1[0-2]))$/.test(p.per || ''), 'VALIDATION', 'Periode tidak dikenal');
    const reset = p.pct === null;
    need(reset || (typeof p.pct === 'number' && p.pct >= 0 && p.pct <= 100), 'VALIDATION', 'Toleransi harus angka 0 sampai 100');
    const key = { fy: +p.fy, bu: p.bu, cat: p.cat, per: p.per };
    s.bhpTol = s.bhpTol || [];
    let r = s.bhpTol.find((x) => Object.keys(key).every((k) => x[k] === key[k]));
    const before = B.tolerance(s, key).pct;
    if (!r) s.bhpTol.push((r = { id: `TOL-${key.fy}-${key.bu.slice(3)}-${key.cat}-${key.per}`, ...key, pct: null, history: [] }));
    r.pct = reset ? null : Math.round(p.pct * 100) / 100;
    const after = B.tolerance(s, key).pct;
    r.history.unshift({ ts: ctx.now, by: ctx.user.id, before, after, reset, note: String(p.note || '').trim() });
    log(s, ctx, 'bhp.saveTolerance', r.id, `${before}% → ${after}%${reset ? ' (kembali ke bawaan)' : ''}`);
    return r;
  };
  H['budget.submit'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'DRAFT', 'STATE', 'Hanya draft yang dapat diajukan');
    const tgt = s.targets.find((t) => t.fy === b.fy && t.bu === b.bu);
    const spend = U.sum(b.lines.filter((l) => l.cls !== 'OUTCOME'), (l) => l.revised);
    if (tgt) need(spend < tgt.revenue, 'VALIDATION', 'Total belanja melebihi target revenue');
    b.status = 'SUBMITTED';
    b.approvals = [];
    (b.history = b.history || []).push({ ts: ctx.now, by: ctx.user.id, action: 'SUBMIT', note: p.note || '' });
    log(s, ctx, 'budget.submit', b.id, 'Ajukan budget');
    return b;
  };
  H['budget.approve'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'SUBMITTED', 'STATE', 'Budget belum diajukan');
    const chain = s.approvalRules.find((r) => r.doc === 'BUDGET').chain;
    const step = chain[(b.approvals || []).length];
    const ok = (step === ctx.user.role && !(step === 'HEAD_DIV' && ctx.user.position === 'ASST_OM')) || (step === 'HEAD_DIV' && ctx.user.role === 'BU_MANAGER');
    need(ok, 'FORBIDDEN', `Menunggu approval ${step}`);
    need(p.decision !== 'REJECT' || (p.note && p.note.length >= 5), 'VALIDATION', 'Alasan pengembalian wajib (min. 5 karakter)');
    (b.history = b.history || []).push({ ts: ctx.now, by: ctx.user.id, action: p.decision === 'REJECT' ? 'RETURN' : 'APPROVE_' + step, note: p.note || '' });
    if (p.decision === 'REJECT') {
      b.status = 'DRAFT';
      b.approvals = [];
    } else {
      b.approvals.push({ by: ctx.user.id, role: ctx.user.role, ts: ctx.now });
      if (b.approvals.length === chain.length) {
        b.status = 'LOCKED';
        b.approvedBy = ctx.user.id;
        if (HAWK.P7 && HAWK.P7.takeSnapshot) HAWK.P7.takeSnapshot(s, b, ctx.now); // BUDGET7P-001 T5: target & parameter saat dikunci
      }
    }
    log(s, ctx, 'budget.approve', b.id, p.decision || 'APPROVE');
    return b;
  };
  H['budget.requestRevision'] = (s, p, ctx) => {
    const b = get(s.budgets, p.id, 'Budget');
    need(b.status === 'LOCKED', 'STATE', 'Revisi hanya untuk budget terkunci');
    need(p.reason && p.reason.length >= 5, 'VALIDATION', 'Alasan revisi wajib diisi');
    need(p.changes && p.changes.length, 'VALIDATION', 'Minimal satu perubahan');
    p.changes.forEach((c) => {
      if (c.line) {
        const l = get(b.plan || [], c.line, 'Baris budget');
        need(+c.newAmount > 0, 'VALIDATION', 'Nominal baru harus > 0');
        c.old = l.revised;
        c.p = l.p;
        c.delta = +c.newAmount - l.revised;
      }
    });
    if (!p.changes.some((c) => c.line)) need(Math.abs(U.sum(p.changes, (c) => +c.delta)) < 1 || p.allowNet, 'VALIDATION', 'Realokasi antar-7P harus net nol (total delta = 0)');
    const n = s.budgetRevisions.filter((r) => r.budget === b.id).length + 1;
    const r = { id: `REV-${b.fy}-${b.bu.slice(3)}-${String(n).padStart(2, '0')}`, budget: b.id, quarter: p.quarter || 'Q4', reason: p.reason, changes: p.changes, status: 'SUBMITTED', by: ctx.user.id, ts: ctx.now };
    s.budgetRevisions.push(r);
    log(s, ctx, 'budget.requestRevision', r.id, p.reason);
    return r;
  };
  H['budget.decideRevision'] = (s, p, ctx) => {
    const r = get(s.budgetRevisions, p.id, 'Revisi');
    need(r.status === 'SUBMITTED', 'STATE', 'Revisi sudah diputuskan');
    r.status = p.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    r.decidedBy = ctx.user.id;
    if (r.status === 'APPROVED') {
      const b = get(s.budgets, r.budget, 'Budget');
      r.changes.forEach((c) => {
        if (c.line) {
          const pl = b.plan.find((x) => x.id === c.line);
          pl.revised = +c.newAmount; // Original stays as approved baseline
          return;
        }
        const l = b.lines.find((x) => x.p === c.p && x.cls !== 'CAPEX' && x.cls !== 'OUTCOME') || b.lines.find((x) => x.p === c.p);
        l.revised += c.delta;
      });
      if (b.plan) {
        const prev = b.lines;
        b.lines = HAWK.planToLines(b.plan).map((nl) => {
          const o = prev.find((x) => x.p === nl.p && x.cls === nl.cls) || {};
          return { ...nl, baseActual: o.baseActual || 0, baseCommit: o.baseCommit || 0 };
        });
      }
      b.version += 1;
    }
    log(s, ctx, 'budget.decideRevision', r.id, r.status);
    return r;
  };

  /* ---- MRF (Module E) — maps to existing HAWK Purchase Request engine ---- */
  H['mrf.create'] = (s, p, ctx) => {
    const lines = (p.lines || []).filter((l) => l.item && l.qty > 0);
    need(lines.length, 'VALIDATION', 'Minimal satu item dengan qty > 0');
    const me = S.assignment(s, ctx.user);
    if (!p.branch && me && me.branch) p = Object.assign({}, p, { branch: me.branch }); // auto-filled from the account
    need(p.branch, 'VALIDATION', 'Unit / lokasi wajib');
    if (['STAFF', 'SUPERVISOR'].includes(ctx.user.role)) need((ctx.user.scope || []).includes(p.branch), 'FORBIDDEN', 'Akun outlet hanya bisa memesan untuk outlet tempat ia ditugaskan');
    lines.forEach((l) => need(Number.isInteger(+l.qty) && +l.qty <= 9999, 'VALIDATION', 'Qty harus bilangan bulat ≤ 9999'));
    lines.forEach((l) => need(!S.itemUsable || S.itemUsable(s, l.item), 'INACTIVE', `Item ${l.item} tidak aktif / tidak ada di Product Master`)); // P7
    const org = S.org(s, p.branch);
    need(org && org.status === 'ACTIVE', 'VALIDATION', 'Unit tidak aktif');
    const id = U.nextId(s, 'PR'); // HAWK PR numbering: MRF reuses the Purchase Request engine
    const wh = S.whOfOrg(s, p.branch) || s.warehouses.find((w) => w.id === 'WH-PST');
    const m = {
      id, date: ctx.now, requester: ctx.user.id, requestedBy: me, branch: p.branch, wh: wh.id, cc: (S.ccOfOrg(s, p.branch) || {}).id,
      type: p.type || 'ROUTINE', status: p.draft ? 'DRAFT' : 'SUBMITTED', memo: p.memo || '', purpose: p.purpose || 'Operasional harian',
      lines: lines.map((l) => ({ item: l.item, qty: +l.qty, reason: l.reason || '', alloc: [] })), approvals: [], history: [], links: p.links || {},
    };
    s.mrfs.unshift(m);
    const ch = S.mrfChain(s, m);
    m.chain = ch.chain;
    m.rule = ch.rule;
    m.budgetSnapshot = S.mrfBudgetCheck(s, m).status;
    hist(m, ctx, p.draft ? 'DRAFT' : 'SUBMIT');
    log(s, ctx, 'mrf.create', id, `${lines.length} item, ${p.draft ? 'draft' : 'diajukan'}`);
    return m;
  };
  H['mrf.submitDraft'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    need(['DRAFT', 'REVISION'].includes(m.status), 'STATE', 'MRF bukan draft/revisi');
    if (p.lines) (p.lines || []).forEach((l) => need(S.itemUsable(s, l.item), 'INACTIVE', `Item ${l.item} tidak aktif / tidak ada di Product Master`)); // P7
    if (p.lines) m.lines = p.lines.map((l) => ({ item: l.item, qty: +l.qty, reason: l.reason || '', alloc: [] }));
    m.status = 'SUBMITTED';
    m.approvals = [];
    m.chain = S.mrfChain(s, m).chain;
    hist(m, ctx, 'SUBMIT');
    log(s, ctx, 'mrf.submitDraft', m.id, 'Diajukan');
    return m;
  };
  H['mrf.decide'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    m.approvals = m.approvals || [];
    if (!m.chain) {
      const ch = S.mrfChain(s, m);
      m.chain = ch.chain;
      m.rule = ch.rule;
    }
    const step = S.mrfNextApprover(s, m);
    need(step, 'STATE', 'MRF tidak menunggu approval');
    need(S.canApproveStep(s, ctx.user, step, m), 'FORBIDDEN', `Langkah approval saat ini: ${(HAWK.ROLE_LABEL || {})[step] || step}`);
    need(!(m.approvals || []).some((a) => a.by === ctx.user.id), 'FORBIDDEN', 'Satu orang tidak boleh menyetujui dua langkah pada MRF yang sama');
    const d = p.decision;
    need(['APPROVE', 'REJECT', 'REVISION', 'ESCALATE'].includes(d), 'VALIDATION', 'Keputusan tidak dikenal');
    if (d !== 'APPROVE') need(p.note && p.note.trim().length >= 3, 'VALIDATION', 'Catatan wajib untuk tolak / revisi / eskalasi');
    hist(m, ctx, d, p.note);
    if (d === 'REJECT') m.status = 'REJECTED';
    else if (d === 'REVISION') {
      m.status = 'REVISION';
      m.approvals = [];
    } else if (d === 'ESCALATE') {
      m.status = 'ESCALATED';
      let esc = (s.approvalRules.find((r) => r.id === m.rule) || {}).escalateTo || 'BU_MANAGER';
      if (esc === 'HEAD_DIV' && ctx.user.position !== 'ASST_OM' && S.asstOmFor(s, m.branch) && !m.chain.includes('ASST_OM')) esc = 'ASST_OM'; // outlet supervisor escalates to the Assistant OM first
      m.chain = m.chain.slice(0, m.approvals.length).concat([esc], m.chain.slice(m.approvals.length + 1).filter((r) => r !== esc));
    } else {
      m.approvals.push({ by: ctx.user.id, role: step, ts: ctx.now, note: p.note || '' });
      if (m.approvals.length >= m.chain.length) {
        m.status = 'APPROVED';
        H['mrf.planFulfillment'](s, { id: m.id }, ctx); // Workflow 04 — automatic fulfillment path
      }
    }
    log(s, ctx, 'mrf.decide', m.id, d + (p.note ? ' — ' + p.note : ''));
    return m;
  };
  /* Workflow 04: local stock → other warehouse → supplier purchase. Sum of allocations always == requested qty. */
  H['mrf.planFulfillment'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    need(m.status === 'APPROVED', 'STATE', 'MRF belum disetujui');
    m.lines.forEach((l) => {
      need(!(l.alloc || []).length, 'STATE', 'Fulfillment sudah direncanakan');
      let rest = l.qty;
      l.alloc = [];
      const local = Math.min(rest, S.available(s, m.wh, l.item));
      if (local > 0) {
        stockRow(s, m.wh, l.item).reserved += local;
        l.alloc.push({ path: 'LOCAL', qty: local, fromWh: m.wh, ref: null, readyQty: local, issuedQty: 0 });
        rest -= local;
      }
      if (rest > 0) {
        const bu = S.buOf(s, m.branch);
        const donors = s.stock
          .filter((x) => x.item === l.item && x.wh !== m.wh)
          .filter((x) => {
            const w = S.wh(s, x.wh);
            return w && (S.buOf(s, w.org) === bu || w.id === 'WH-PST');
          })
          .map((x) => ({ x, surplus: x.onHand - x.reserved - x.min }))
          .filter((d) => d.surplus > 0)
          .sort((a, b) => b.surplus - a.surplus);
        for (const d of donors) {
          if (rest <= 0) break;
          const q = Math.min(rest, d.surplus);
          d.x.reserved += q;
          const tid = U.nextId(s, 'TR');
          s.transfers.unshift({ id: tid, date: ctx.now, from: d.x.wh, to: m.wh, status: 'REQUESTED', mrf: m.id, type: 'MRF', createdBy: ctx.user.id, requiredDate: null, memo: 'Fulfillment ' + m.id, lines: [{ item: l.item, qty: q, dispatched: 0, received: 0, damaged: 0, shortage: 0, excess: 0, closed: 0, res: {} }], events: [], history: [{ ts: ctx.now, by: ctx.user.id, action: 'AUTO_CREATE', note: 'Dari rencana fulfillment ' + m.id }] });
          l.alloc.push({ path: 'TRANSFER', qty: q, fromWh: d.x.wh, ref: tid, readyQty: 0, issuedQty: 0 });
          rest -= q;
        }
      }
      if (rest > 0) l.alloc.push({ path: 'PURCHASE', qty: rest, fromWh: null, ref: null, readyQty: 0, issuedQty: 0 });
      const total = U.sum(l.alloc, (a) => a.qty);
      if (total !== l.qty) fail('INVARIANT', 'Alokasi fulfillment tidak sama dengan qty diminta');
    });
    m.status = 'IN_FULFILLMENT';
    hist(m, ctx, 'PLAN_FULFILLMENT', m.lines.map((l) => l.alloc.map((a) => `${a.path}:${a.qty}`).join(', ')).join(' | '));
    log(s, ctx, 'mrf.planFulfillment', m.id, 'Rencana fulfillment otomatis');
    return m;
  };
  /* Issue everything that is physically ready for this MRF to the requester (stock issue → consumption) */
  H['mrf.issue'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    need(m.status === 'IN_FULFILLMENT', 'STATE', 'MRF tidak dalam proses fulfillment');
    let issuedTotal = 0;
    const jlines = [];
    m.lines.forEach((l) => {
      const it = S.item(s, l.item);
      l.alloc.forEach((a) => {
        const q = a.readyQty - a.issuedQty;
        if (q <= 0) return;
        const row = stockRow(s, m.wh, l.item);
        need(row.onHand >= q && row.reserved >= q, 'INVARIANT', 'Stok fisik/reservasi tidak cukup untuk issue');
        row.onHand -= q;
        row.reserved -= q;
        a.issuedQty += q;
        issuedTotal += q;
        ledger(s, ctx, { type: 'ISSUE', wh: m.wh, item: l.item, qty: -q, ref: m.id, cc: m.cc, note: `Issue ${a.path}` });
        jlines.push({ acc: P_ACC[it.p] || '6190 Beban Lain', cc: m.cc, dr: q * it.price, cr: 0 }, { acc: '1140 Persediaan BHP', cc: m.cc, dr: 0, cr: q * it.price });
      });
    });
    need(issuedTotal > 0, 'NOTHING_READY', 'Belum ada qty yang siap diserahkan');
    journal(s, ctx, m.id, 'CONSUMPTION', jlines, 'Pemakaian BHP ' + m.id);
    const f = S.mrfFulfillment(s, m);
    if (f.issued === f.requested) m.status = 'FULFILLED';
    hist(m, ctx, 'ISSUE', `${issuedTotal} diserahkan (${f.issued}/${f.requested})`);
    log(s, ctx, 'mrf.issue', m.id, `Issue ${issuedTotal}`);
    return m;
  };
  /* MP-HAWK-14: staff confirms the HANDOVER of goods already issued to them by the warehouse / authorized PIC (mrf.issue).
     This is an acknowledgement only — it is NOT a vendor Goods Receipt (GRN), moves no stock and posts no journal. */
  H['mrf.confirmHandover'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    const u = ctx.user;
    need(m.requester === u.id || (u.scope || []).includes(m.branch) || ['OWNER', 'ADMIN'].includes(u.role) || u.superAdmin, 'FORBIDDEN', 'Hanya pemohon atau akun outlet ' + S.orgName(s, m.branch));
    const pend = S.handoverPending(s, m);
    need(pend.some((x) => x.qty > 0), 'NOTHING_READY', 'Belum ada barang yang diserahkan gudang / PIC untuk dikonfirmasi');
    const lines = (p.lines || pend.map((x) => ({ item: x.item, qty: x.qty }))).map((l) => ({ item: l.item, qty: Math.max(0, Math.round(+l.qty || 0)) }));
    lines.forEach((l) => {
      const pd = pend.find((x) => x.item === l.item);
      need(pd, 'VALIDATION', 'Item tidak ada di permintaan ini');
      need(l.qty <= pd.qty, 'VALIDATION', `${S.itemName(s, l.item)}: maksimal ${pd.qty} (yang sudah diserahkan)`);
    });
    need(lines.some((l) => l.qty > 0), 'VALIDATION', 'Isi jumlah yang diterima');
    const short = lines.some((l) => l.qty < (pend.find((x) => x.item === l.item) || {}).qty);
    const condition = p.condition === 'ISSUE' || short ? 'ISSUE' : 'OK';
    if (condition === 'ISSUE') need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Jelaskan kekurangan / kerusakan (minimal 5 karakter)');
    m.handovers = m.handovers || [];
    const shortL = lines.map((l) => ({ item: l.item, qty: (pend.find((x) => x.item === l.item) || {}).qty - l.qty })).filter((x) => x.qty > 0);
    const h = { id: U.nextId(s, 'HO'), at: ctx.now, by: S.assignment(s, u), lines: lines.filter((l) => l.qty > 0), short: shortL, condition, note: p.note || '', photos: (p.photos || []).slice(0, 3), from: p.from || null, kind: 'HANDOVER' };
    m.handovers.push(h);
    hist(m, ctx, 'HANDOVER_CONFIRM', `${h.lines.map((l) => `${S.itemName(s, l.item)} ${l.qty}`).join(', ')} · ${condition === 'OK' ? 'sesuai & baik' : 'ada catatan: ' + h.note}`);
    log(s, ctx, 'mrf.confirmHandover', m.id, condition === 'OK' ? 'Serah terima sesuai' : 'Serah terima dengan catatan');
    return h;
  };
  H['mrf.cancel'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'MRF');
    need(['DRAFT', 'SUBMITTED', 'REVISION'].includes(m.status), 'STATE', 'MRF yang sudah disetujui tidak dapat dibatalkan pemohon');
    need(m.requester === ctx.user.id || ctx.user.role === 'ADMIN' || ctx.user.superAdmin, 'FORBIDDEN', 'Hanya pemohon');
    m.status = 'CANCELLED';
    hist(m, ctx, 'CANCEL', p.note);
    log(s, ctx, 'mrf.cancel', m.id, 'Batal');
    return m;
  };

  /* ---- Transfers (Module G, NV-44) ----
     NP-HAWK-FINANCE-NV44-STOCK-TRANSFER-001 (Aji "setuju" T1–T12, 17 Des 2026).
     Status tersimpan: DRAFT → REQUESTED (= Ready to Transfer) → IN_TRANSIT → PARTIAL_RECEIVED / DISCREPANCY → RECEIVED (= Completed) | CANCELLED.
     Kode lama REQUESTED/IN_TRANSIT/RECEIVED dipertahankan (T1: tanpa menulis ulang record historis); label tampilan dipetakan di UI.
     Per baris: qty diminta, dispatched, received (fisik tiba, termasuk rusak), damaged, shortage (kurang yang dikonfirmasi), excess (observasi, tidak diposting),
     closed (sisa kirim yang ditutup), res{} (penyelesaian per jenis). Stok: asal − saat kirim, tujuan + hanya qty baik saat terima (T8: rusak/kurang tidak diposting). */
  S.TR = {
    DEC: { kg: 2, l: 2, liter: 2, ml: 2 }, // T4: unit lain 0 desimal
    OPEN: ['REQUESTED', 'IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'],
    FINAL: ['RECEIVED', 'CANCELLED'],
    COND: { GOOD: 'Baik', DAMAGED: 'Rusak', MIXED: 'Sebagian rusak' },
    RES: { ACCEPT: 'Diterima sebagai stok layak (posting ke tujuan)', WRITE_OFF: 'Hapus / kerugian — referensi dokumen NV-46 / berita acara (tanpa posting dari NV-44)', NOTED: 'Dicatat — kelebihan fisik dihitung lewat opname NV-46 (tanpa posting)' },
  };
  S.trDec = (s, item) => S.TR.DEC[String((S.item(s, item) || {}).unit || '').toLowerCase()] || 0;
  S.trQtyOk = (s, item, q) => { const d = S.trDec(s, item); const n = +q; return Number.isFinite(n) && n > 0 && Math.abs(Math.round(n * 10 ** d) - n * 10 ** d) < 1e-9; };
  const rq = (n) => Math.round(n * 100) / 100; // presisi maks 2 desimal (T4)
  S.trCovers = (s, user, org) => { // akun mencakup org (langsung atau lewat induk BU/divisi)
    const sc = (user && user.scope) || [];
    let o = S.org(s, org);
    while (o) { if (sc.includes(o.id)) return true; o = S.org(s, o.parent); }
    return false;
  };
  S.trType = (t) => (t.mrf ? 'MRF' : 'MANUAL');
  /* angka per baris (record lama tanpa field turunan dibaca dari statusnya) */
  S.trLine = (t, l) => {
    const legacy = l.dispatched === undefined;
    const dispatched = legacy ? (['IN_TRANSIT', 'RECEIVED'].includes(t.status) ? l.qty : 0) : l.dispatched;
    const received = legacy ? (t.status === 'RECEIVED' ? l.qty : 0) : l.received || 0;
    const damaged = l.damaged || 0, shortage = l.shortage || 0, excess = l.excess || 0, closed = l.closed || 0;
    const res = l.res || {};
    const resd = (k) => U.sum(res[k] || [], (r) => r.qty);
    const good = rq(received - damaged + U.sum((res.DAMAGED || []).concat(res.SHORTAGE || []).filter((r) => r.action === 'ACCEPT'), (r) => r.qty));
    return {
      qty: l.qty, dispatched, received, damaged, shortage, excess, closed, good,
      remDispatch: Math.max(0, rq(l.qty - dispatched - closed)),
      inTransit: Math.max(0, rq(dispatched - received - shortage)),
      openDamaged: Math.max(0, rq(damaged - resd('DAMAGED'))),
      openShortage: Math.max(0, rq(shortage - resd('SHORTAGE'))),
      openExcess: Math.max(0, rq(excess - resd('EXCESS'))),
      resolved: rq(resd('DAMAGED') + resd('SHORTAGE')),
    };
  };
  S.trCalc = (t) => {
    const ls = t.lines.map((l) => S.trLine(t, l));
    const sum = (k) => rq(U.sum(ls, (x) => x[k]));
    const k = { lines: ls, qty: sum('qty'), dispatched: sum('dispatched'), received: sum('received'), good: sum('good'), remDispatch: sum('remDispatch'), inTransit: sum('inTransit'), openDisc: rq(sum('openDamaged') + sum('openShortage') + sum('openExcess')), closed: sum('closed') };
    k.ship = !k.dispatched ? 'NOT_DISPATCHED' : k.remDispatch > 0 ? 'PARTIAL' : 'DISPATCHED';
    k.recv = k.openDisc > 0 ? 'DISCREPANCY' : !k.received ? 'NOT_RECEIVED' : k.inTransit > 0 || k.remDispatch > 0 ? 'PARTIAL' : 'RECEIVED';
    return k;
  };
  /* IMP-22: status dokumen diturunkan dari kuantitas (bukan diketik) */
  const trStatus = (t) => {
    if (['DRAFT', 'CANCELLED'].includes(t.status)) return t.status;
    const k = S.trCalc(t);
    if (!k.dispatched) return 'REQUESTED';
    if (k.openDisc > 0) return 'DISCREPANCY';
    if (!k.remDispatch && !k.inTransit) return 'RECEIVED';
    return k.received > 0 ? 'PARTIAL_RECEIVED' : 'IN_TRANSIT';
  };
  const trNorm = (t) => { // isi field turunan record lama sekali (nilai identik dengan statusnya)
    t.lines.forEach((l) => { if (l.dispatched === undefined) { const x = S.trLine(t, l); Object.assign(l, { dispatched: x.dispatched, received: x.received, damaged: 0, shortage: 0, excess: 0, closed: 0, res: {} }); } l.res = l.res || {}; });
    t.events = t.events || [];
    t.type = t.type || S.trType(t);
  };
  const trSet = (s, t, ctx) => {
    const st = trStatus(t);
    if (st !== t.status) { t.status = st; if (S.TR.FINAL.includes(st)) t.closedAt = ctx.now; }
    return t;
  };
  const trEvent = (t, ctx, kind, e) => { const ev = { id: t.id + '-E' + String((t.events || []).length + 1).padStart(2, '0'), kind, ts: ctx.now, by: ctx.user.id, ...e }; (t.events = t.events || []).push(ev); return ev; };
  const trToken = (t, p) => need(!p.token || !(t.events || []).some((e) => e.token === p.token), 'DUPLICATE', 'Aksi ini sudah tercatat (klik ganda / kirim ulang diabaikan)');
  const trNote = (p) => String(p.note || '').trim();
  const trPhotos = (p) => (Array.isArray(p.photos) ? p.photos.filter((x) => typeof x === 'string' && /^data:image\//.test(x)).slice(0, 3) : []);
  /* T5 + T10: lingkup gudang & lintas BU */
  const trRoute = (s, p, ctx) => {
    need(p.from && p.to, 'VALIDATION', 'Gudang asal & tujuan wajib');
    need(p.from !== p.to, 'VALIDATION', 'Gudang asal & tujuan harus berbeda');
    const wf = S.wh(s, p.from), wt = S.wh(s, p.to);
    need(wf && wt, 'VALIDATION', 'Gudang tidak dikenal');
    const u = ctx.user;
    if (u.role === 'SUPERVISOR' || u.role === 'STAFF') need(S.trCovers(s, u, wf.org) || S.trCovers(s, u, wt.org), 'FORBIDDEN', 'Supervisor hanya dapat membuat transfer dengan outlet sendiri sebagai asal atau tujuan');
    else if (u.role !== 'SYSTEM' && !u.superAdmin && u.role !== 'ADMIN') need(S.trCovers(s, u, wf.org) && S.trCovers(s, u, wt.org), 'FORBIDDEN', 'Gudang asal / tujuan di luar lingkup akun');
    const sameBu = S.buOf(s, wf.org) === S.buOf(s, wt.org);
    need(sameBu || wf.id === 'WH-PST' || wt.id === 'WH-PST', 'CROSS_BU', 'Transfer lintas BU diblokir (kecuali dari/ke Gudang Pusat HQ) — perlakuan akuntansi lintas entitas belum dikonfirmasi Accounting');
  };
  /* IMP-08: baris valid + agregasi item yang sama */
  const trLines = (s, p, strict) => {
    const raw = (p.lines || []).filter((l) => l && l.item);
    need(raw.length, 'VALIDATION', 'Minimal satu item');
    const agg = {};
    raw.forEach((l) => {
      need(S.item(s, l.item), 'VALIDATION', `Item ${l.item} tidak ada di Product Master`);
      if (strict || (l.qty !== '' && l.qty !== null && l.qty !== undefined)) need(S.trQtyOk(s, l.item, l.qty), 'VALIDATION', `Qty ${S.itemName(s, l.item)} harus > 0 dengan maks ${S.trDec(s, l.item)} desimal (${S.item(s, l.item).unit})`);
      agg[l.item] = rq((agg[l.item] || 0) + (+l.qty || 0));
    });
    return Object.entries(agg).map(([item, qty]) => ({ item, qty }));
  };
  /* IMP-08/09/10: cek stok tersedia + pengecualian Min Stock */
  const trCheck = (s, from, lines) => lines.map((l) => {
    const r = S.stock(s, from, l.item);
    need(r, 'NO_STOCK', `${S.itemName(s, l.item)} tidak tercatat di gudang asal (bukan nol — data stok tidak ada)`);
    const avail = Math.max(0, rq(r.onHand - r.reserved));
    need(l.qty <= avail, 'INSUFFICIENT', `Stok tersedia ${S.itemName(s, l.item)} ${U.num(avail)} ${S.item(s, l.item).unit} — qty ${U.num(l.qty)} melebihi`);
    const rec = Math.max(0, rq(r.onHand - r.reserved - (r.min || 0)));
    return { item: l.item, qty: l.qty, avail, rec, below: l.qty > rec, projected: rq(r.onHand - r.reserved - l.qty), min: r.min || 0 };
  });
  const trException = (s, p, ctx, chk) => {
    const below = chk.filter((c) => c.below);
    if (!below.length) return null;
    need(ctx.user.role === 'ASSET', 'MIN_EXCEPTION', `Qty melewati Min Stock asal (${below.map((c) => S.itemName(s, c.item)).join(', ')}) — simpan sebagai Draft agar dikonfirmasi Inventory PIC`);
    const ex = p.exception || {};
    need(String(ex.reason || '').trim().length >= 5, 'MIN_EXCEPTION', 'Alasan pengecualian Min Stock wajib (min. 5 karakter)');
    need(ex.confirm === true, 'MIN_EXCEPTION', 'Konfirmasi eksplisit Inventory PIC untuk pengecualian Min Stock wajib dicentang');
    return { reason: String(ex.reason).trim(), by: ctx.user.id, ts: ctx.now, lines: below.map((c) => ({ item: c.item, qty: c.qty, rec: c.rec, min: c.min, projected: c.projected })) };
  };
  const trReserve = (s, t, chk) => chk.forEach((c) => (stockRow(s, t.from, c.item).reserved = rq(stockRow(s, t.from, c.item).reserved + c.qty)));
  const trHeader = (s, p, ctx) => ({ requiredDate: p.requiredDate || null, memo: String(p.memo || '').trim() });

  H['transfer.saveDraft'] = (s, p, ctx) => {
    trRoute(s, p, ctx);
    const lines = trLines(s, p, false);
    if (p.requiredDate) need(/^\d{4}-\d{2}-\d{2}$/.test(p.requiredDate), 'VALIDATION', 'Required Date tidak valid');
    let t;
    if (p.id) {
      t = get(s.transfers, p.id, 'Transfer');
      need(t.status === 'DRAFT', 'STATE', 'Hanya Draft yang dapat diubah');
      need(t.createdBy === ctx.user.id || ctx.user.role === 'ASSET', 'FORBIDDEN', 'Hanya pembuat Draft atau Inventory PIC');
      Object.assign(t, { from: p.from, to: p.to, ...trHeader(s, p, ctx), lines: lines.map((l) => ({ item: l.item, qty: l.qty })) });
      hist(t, ctx, 'DRAFT_UPDATE');
    } else {
      t = { id: U.nextId(s, 'TR'), date: ctx.now, from: p.from, to: p.to, status: 'DRAFT', mrf: null, type: 'MANUAL', createdBy: ctx.user.id, requestedBy: S.assignment(s, ctx.user), ...trHeader(s, p, ctx), lines: lines.map((l) => ({ item: l.item, qty: l.qty })), events: [], history: [] };
      hist(t, ctx, 'DRAFT');
      s.transfers.unshift(t);
    }
    log(s, ctx, 'transfer.saveDraft', t.id, 'Draft transfer disimpan');
    return t;
  };
  /* IMP-12: Submit & Confirm oleh Inventory PIC — validasi penuh, reservasi, → Ready to Transfer (tanpa posting fisik) */
  H['transfer.confirm'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(t.status === 'DRAFT', 'STATE', 'Hanya Draft yang dapat dikonfirmasi');
    trRoute(s, t, ctx);
    need(t.requiredDate, 'VALIDATION', 'Required Date wajib');
    const lines = trLines(s, t, true);
    const chk = trCheck(s, t.from, lines);
    const ex = trException(s, p, ctx, chk);
    trReserve(s, t, chk);
    t.lines = lines.map((l) => ({ item: l.item, qty: l.qty, dispatched: 0, received: 0, damaged: 0, shortage: 0, excess: 0, closed: 0, res: {} }));
    t.status = 'REQUESTED';
    t.confirmedBy = ctx.user.id; t.confirmedAt = ctx.now;
    if (ex) t.exception = ex;
    hist(t, ctx, 'CREATE', 'Submit & Confirm' + (ex ? ' · pengecualian Min Stock: ' + ex.reason : ''));
    log(s, ctx, 'transfer.confirm', t.id, ex ? 'Dikonfirmasi dengan pengecualian Min Stock' : 'Dikonfirmasi — Ready to Transfer');
    return t;
  };
  /* Jalur lama (Gudang/Supervisor/Inventory PIC): buat + langsung Ready; validasi baru berlaku */
  H['transfer.create'] = (s, p, ctx) => {
    trRoute(s, p, ctx);
    const lines = trLines(s, p, true);
    const chk = trCheck(s, p.from, lines);
    const ex = trException(s, p, ctx, chk);
    trReserve(s, p, chk);
    const id = U.nextId(s, 'TR');
    const t = { id, date: ctx.now, from: p.from, to: p.to, status: 'REQUESTED', mrf: null, type: 'MANUAL', createdBy: ctx.user.id, requestedBy: S.assignment(s, ctx.user), confirmedBy: ctx.user.id, confirmedAt: ctx.now, ...trHeader(s, p, ctx), lines: lines.map((l) => ({ item: l.item, qty: l.qty, dispatched: 0, received: 0, damaged: 0, shortage: 0, excess: 0, closed: 0, res: {} })), events: [], history: [] };
    if (ex) t.exception = ex;
    hist(t, ctx, 'CREATE', t.memo || (ex ? 'Pengecualian Min Stock: ' + ex.reason : ''));
    s.transfers.unshift(t);
    log(s, ctx, 'transfer.create', id, 'Transfer manual');
    return t;
  };
  /* IMP-14/17: konfirmasi kirim (Outlet Asal) — sebagian diperbolehkan; tanpa lines = kirim semua sisa (jalur lama & otomatis MRF) */
  H['transfer.dispatch'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(['REQUESTED', 'IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status), 'STATE', 'Transfer tidak menunggu pengiriman');
    trNorm(t);
    trToken(t, p);
    if (ctx.user.role === 'SUPERVISOR') need(S.trCovers(s, ctx.user, (S.wh(s, t.from) || {}).org), 'FORBIDDEN', 'Hanya Supervisor outlet asal yang dapat mengonfirmasi pengiriman');
    const plan = p.lines ? p.lines.filter((x) => x && x.qty !== '' && x.qty !== null && x.qty !== undefined) : t.lines.map((l, li) => ({ li, qty: S.trLine(t, l).remDispatch })).filter((x) => x.qty > 0);
    need(plan.length, 'VALIDATION', 'Tidak ada qty yang dikirim');
    const done = [];
    plan.forEach((x) => {
      const l = t.lines[x.li];
      need(l, 'VALIDATION', 'Baris transfer tidak dikenal');
      const q = +x.qty;
      need(S.trQtyOk(s, l.item, q), 'VALIDATION', `Qty kirim ${S.itemName(s, l.item)} harus > 0 (maks ${S.trDec(s, l.item)} desimal)`);
      const rem = S.trLine(t, l).remDispatch;
      need(q <= rem + 1e-9, 'OVER_DISPATCH', `Qty kirim ${S.itemName(s, l.item)} melebihi sisa yang harus dikirim (${U.num(rem)})`);
      const r = stockRow(s, t.from, l.item);
      need(r.onHand >= q - 1e-9, 'INSUFFICIENT', 'Stok fisik tidak cukup'); // IMP-08: validasi ulang saat kirim
      r.onHand = rq(r.onHand - q);
      r.reserved = Math.max(0, rq(r.reserved - q));
      l.dispatched = rq(l.dispatched + q);
      ledger(s, ctx, { type: 'TRANSFER_OUT', wh: t.from, item: l.item, qty: -q, ref: t.id, note: 'Ke ' + S.whName(s, t.to) });
      done.push({ li: x.li, item: l.item, qty: q });
    });
    trEvent(t, ctx, 'DISPATCH', { token: p.token || null, at: p.shippedAt || ctx.now, lines: done, note: trNote(p), photos: trPhotos(p), by2: S.assignment(s, ctx.user) });
    t.status = t.status === 'REQUESTED' ? 'IN_TRANSIT' : t.status;
    trSet(s, t, ctx);
    hist(t, ctx, 'DISPATCH', done.map((d) => `${S.itemName(s, d.item)} ${U.num(d.qty)}`).join(', '));
    log(s, ctx, 'transfer.dispatch', t.id, 'Dikirim');
    return t;
  };
  /* IMP-16/17/18: konfirmasi terima (Outlet Tujuan) — kumulatif, kosong ≠ nol; rusak & kurang tidak diposting; kelebihan dicatat saja */
  H['transfer.receive'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(['IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status), 'STATE', 'Transfer belum dikirim');
    if (['STAFF', 'SUPERVISOR'].includes(ctx.user.role)) need((ctx.user.scope || []).includes((S.wh(s, t.to) || {}).org), 'FORBIDDEN', 'Hanya akun di outlet tujuan yang bisa menerima transfer ini');
    trNorm(t);
    trToken(t, p);
    const plan = p.lines ? p.lines.filter((x) => x && ((x.received !== '' && x.received !== null && x.received !== undefined) || +x.excess > 0)) : t.lines.map((l, li) => ({ li, received: S.trLine(t, l).inTransit })).filter((x) => x.received > 0);
    need(plan.length, 'VALIDATION', 'Isi Actual Received Qty minimal satu baris (kosong tidak dianggap 0)');
    let exc = false;
    const done = [];
    plan.forEach((x) => {
      const l = t.lines[x.li];
      need(l, 'VALIDATION', 'Baris transfer tidak dikenal');
      const it = S.itemName(s, l.item);
      const out = S.trLine(t, l).inTransit;
      const got = x.received === '' || x.received === null || x.received === undefined ? 0 : +x.received;
      const dmg = +x.damaged || 0, xs = +x.excess || 0;
      need(Number.isFinite(got) && got >= 0 && (got === 0 || S.trQtyOk(s, l.item, got)), 'VALIDATION', `Qty diterima ${it} tidak valid (maks ${S.trDec(s, l.item)} desimal)`);
      need(got <= out + 1e-9, 'OVER_RECEIPT', `Qty diterima ${it} melebihi qty dalam perjalanan (${U.num(out)}) — catat kelebihan di kolom Excess`);
      need(dmg >= 0 && dmg <= got + 1e-9 && (dmg === 0 || S.trQtyOk(s, l.item, dmg)), 'VALIDATION', `Qty rusak ${it} harus 0–${U.num(got)}`);
      need(xs >= 0 && (xs === 0 || S.trQtyOk(s, l.item, xs)), 'VALIDATION', `Qty kelebihan ${it} tidak valid`);
      need(xs === 0 || got === out, 'VALIDATION', `Kelebihan ${it} hanya dicatat bila seluruh qty dalam perjalanan sudah diterima`);
      const short = x.short ? rq(out - got) : 0; // T: sisa dinyatakan kurang (bukan sekadar belum tiba)
      need(!(got === 0 && !short && !xs), 'VALIDATION', `Qty diterima ${it} = 0 hanya bila sisa dinyatakan kurang`);
      if (dmg || short || xs) exc = true;
      const good = rq(got - dmg);
      l.received = rq(l.received + got); l.damaged = rq(l.damaged + dmg); l.shortage = rq(l.shortage + short); l.excess = rq(l.excess + xs);
      if (good > 0) {
        const r = stockRow(s, t.to, l.item);
        r.onHand = rq(r.onHand + good);
        ledger(s, ctx, { type: 'TRANSFER_IN', wh: t.to, item: l.item, qty: good, ref: t.id, note: 'Dari ' + S.whName(s, t.from) });
        if (t.mrf) trMrfReady(s, t, l, good, ctx, r);
      }
      done.push({ li: x.li, item: l.item, received: got, good, damaged: dmg, shortage: short, excess: xs, condition: dmg ? (dmg === got ? 'DAMAGED' : 'MIXED') : 'GOOD' });
    });
    const note = trNote(p), photos = trPhotos(p);
    if (exc) { // IMP-18: bukti wajib untuk selisih / rusak
      need(note.length >= 5, 'EVIDENCE', 'Alasan / catatan penerimaan wajib untuk selisih, rusak, atau kelebihan (min. 5 karakter)');
      need(photos.length >= 1, 'EVIDENCE', 'Bukti foto wajib untuk selisih, rusak, atau kelebihan');
    }
    t.receivedBy = S.assignment(s, ctx.user);
    trEvent(t, ctx, 'RECEIPT', { token: p.token || null, at: p.receivedAt || ctx.now, lines: done, note, photos, exception: exc });
    trSet(s, t, ctx);
    hist(t, ctx, 'RECEIVE', done.map((d) => `${S.itemName(s, d.item)} ${U.num(d.received)}${d.damaged ? ' (rusak ' + U.num(d.damaged) + ')' : ''}${d.shortage ? ' kurang ' + U.num(d.shortage) : ''}${d.excess ? ' lebih ' + U.num(d.excess) : ''}`).join(', '));
    log(s, ctx, 'transfer.receive', t.id, exc ? 'Diterima dengan selisih' : 'Diterima');
    return t;
  };
  /* T9: MRF tetap otomatis; readyQty = qty baik yang benar-benar diterima */
  const trMrfReady = (s, t, l, good, ctx, r) => {
    r.reserved = rq(r.reserved + good); // stays reserved for the originating MRF
    const m = get(s.mrfs, t.mrf, 'MRF');
    m.lines.forEach((ml) => ml.item === l.item && ml.alloc.forEach((a) => { if (a.ref === t.id) a.readyQty = Math.min(a.qty, rq((a.readyQty || 0) + good)); }));
    hist(m, ctx, 'TRANSFER_RECEIVED', `${t.id}: ${U.num(good)} ${S.item(s, l.item).unit} siap diserahkan`);
  };
  /* IMP-19: investigasi (Inventory PIC) & penjelasan outlet */
  H['transfer.investigate'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(t.status === 'DISCREPANCY', 'STATE', 'Tidak ada selisih terbuka');
    need(trNote(p).length >= 5, 'VALIDATION', 'Catatan investigasi wajib (min. 5 karakter)');
    trEvent(t, ctx, 'INVESTIGATION', { note: trNote(p), finding: p.finding || null, photos: trPhotos(p) });
    hist(t, ctx, 'INVESTIGATE', trNote(p));
    log(s, ctx, 'transfer.investigate', t.id, 'Catatan investigasi');
    return t;
  };
  H['transfer.explain'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(t.status === 'DISCREPANCY', 'STATE', 'Tidak ada selisih terbuka');
    const side = S.trCovers(s, ctx.user, (S.wh(s, t.from) || {}).org) ? 'ASAL' : S.trCovers(s, ctx.user, (S.wh(s, t.to) || {}).org) ? 'TUJUAN' : null;
    need(side || ctx.user.role === 'WAREHOUSE', 'FORBIDDEN', 'Hanya outlet asal / tujuan');
    need(trNote(p).length >= 5, 'VALIDATION', 'Penjelasan wajib (min. 5 karakter)');
    trEvent(t, ctx, 'EXPLANATION', { side: side || 'GUDANG', note: trNote(p), photos: trPhotos(p) });
    hist(t, ctx, 'EXPLAIN', trNote(p));
    log(s, ctx, 'transfer.explain', t.id, 'Penjelasan outlet ' + (side || 'gudang'));
    return t;
  };
  /* IMP-20 (T7 opsi a): keputusan Inventory PIC; tidak ada posting adjustment dari NV-44 */
  H['transfer.resolve'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(t.status === 'DISCREPANCY', 'STATE', 'Tidak ada selisih terbuka');
    trNorm(t);
    const l = t.lines[p.li];
    need(l, 'VALIDATION', 'Baris transfer tidak dikenal');
    need(['DAMAGED', 'SHORTAGE', 'EXCESS'].includes(p.kind), 'VALIDATION', 'Jenis selisih tidak dikenal');
    const allowed = p.kind === 'EXCESS' ? ['NOTED'] : ['ACCEPT', 'WRITE_OFF'];
    need(allowed.includes(p.action), 'VALIDATION', 'Penyelesaian tidak sesuai jenis selisih');
    const x = S.trLine(t, l);
    const open = { DAMAGED: x.openDamaged, SHORTAGE: x.openShortage, EXCESS: x.openExcess }[p.kind];
    const q = +p.qty;
    need(S.trQtyOk(s, l.item, q) && q <= open + 1e-9, 'VALIDATION', `Qty penyelesaian 0 < qty ≤ ${U.num(open)}`);
    need(trNote(p).length >= 5, 'VALIDATION', 'Hasil investigasi / alasan wajib (min. 5 karakter)');
    const ref = String(p.ref || '').trim();
    if (p.action === 'WRITE_OFF') need(ref.length >= 3, 'VALIDATION', 'Referensi dokumen NV-46 / berita acara wajib untuk penghapusan');
    if (p.action === 'ACCEPT') {
      const r = stockRow(s, t.to, l.item);
      r.onHand = rq(r.onHand + q);
      ledger(s, ctx, { type: 'TRANSFER_IN', wh: t.to, item: l.item, qty: q, ref: t.id, note: `Resolusi selisih (${p.kind === 'DAMAGED' ? 'rusak → layak' : 'kurang → ditemukan'}) dari ${S.whName(s, t.from)}` });
      if (t.mrf) trMrfReady(s, t, l, q, ctx, r);
    }
    ((l.res = l.res || {})[p.kind] = l.res[p.kind] || []).push({ qty: q, action: p.action, ref: ref || null, note: trNote(p), by: ctx.user.id, ts: ctx.now });
    trEvent(t, ctx, 'RESOLUTION', { li: p.li, item: l.item, dkind: p.kind, action: p.action, qty: q, ref: ref || null, note: trNote(p) });
    trSet(s, t, ctx);
    hist(t, ctx, 'RESOLVE', `${S.itemName(s, l.item)} ${p.kind} ${U.num(q)} → ${p.action}${ref ? ' (' + ref + ')' : ''}`);
    log(s, ctx, 'transfer.resolve', t.id, `${p.kind} ${p.action}`);
    return t;
  };
  /* IMP-17: tutup sisa yang tidak akan dikirim (Inventory PIC); reservasi sisa dilepas */
  H['transfer.closeRemaining'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(['IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status), 'STATE', 'Sisa hanya dapat ditutup setelah ada pengiriman (sebelum kirim gunakan Batalkan)');
    need(!t.mrf, 'STATE', 'Sisa transfer MRF mengikuti alokasi MRF — tidak ditutup dari NV-44');
    need(trNote(p).length >= 5, 'VALIDATION', 'Alasan menutup sisa wajib (min. 5 karakter)');
    trNorm(t);
    const done = [];
    t.lines.forEach((l, li) => {
      if (p.li !== undefined && p.li !== null && +p.li !== li) return;
      const rem = S.trLine(t, l).remDispatch;
      if (rem <= 0) return;
      const r = stockRow(s, t.from, l.item);
      r.reserved = Math.max(0, rq(r.reserved - rem));
      l.closed = rq(l.closed + rem);
      done.push({ li, item: l.item, qty: rem });
    });
    need(done.length, 'VALIDATION', 'Tidak ada sisa yang perlu ditutup');
    trEvent(t, ctx, 'CLOSE_REMAINING', { lines: done, note: trNote(p) });
    trSet(s, t, ctx);
    hist(t, ctx, 'CLOSE_REMAINING', trNote(p));
    log(s, ctx, 'transfer.closeRemaining', t.id, 'Sisa kirim ditutup');
    return t;
  };
  /* IMP-25 (T6): batal hanya Draft/Ready, belum ada kiriman, bukan transfer MRF */
  H['transfer.cancel'] = (s, p, ctx) => {
    const t = get(s.transfers, p.id, 'Transfer');
    need(['DRAFT', 'REQUESTED'].includes(t.status), 'STATE', 'Transfer yang sudah dikirim tidak dapat dibatalkan — gunakan Tutup sisa / penyelesaian selisih');
    need(!t.mrf, 'STATE', 'Transfer otomatis MRF tidak dibatalkan dari NV-44');
    need(t.createdBy === ctx.user.id || ctx.user.role === 'ASSET', 'FORBIDDEN', 'Hanya pembuat atau Inventory PIC');
    need(trNote(p).length >= 5, 'VALIDATION', 'Alasan pembatalan wajib (min. 5 karakter)');
    trNorm(t);
    if (t.status === 'REQUESTED') t.lines.forEach((l) => { const r = stockRow(s, t.from, l.item); r.reserved = Math.max(0, rq(r.reserved - S.trLine(t, l).remDispatch)); });
    t.status = 'CANCELLED';
    t.closedAt = ctx.now;
    t.cancelReason = trNote(p);
    trEvent(t, ctx, 'CANCEL', { note: trNote(p) });
    hist(t, ctx, 'CANCEL', trNote(p));
    log(s, ctx, 'transfer.cancel', t.id, 'Dibatalkan');
    return t;
  };

  /* ---- Purchasing (Module F) — maps to existing HAWK Purchase Order engine ---- */
  S.pendingPurchase = (s) => {
    const out = [];
    s.mrfs.forEach((m) => {
      if (m.status !== 'IN_FULFILLMENT') return;
      m.lines.forEach((l, li) =>
        l.alloc.forEach((a, ai) => {
          if (a.path === 'PURCHASE' && !a.ref) out.push({ mrf: m.id, li, ai, item: l.item, qty: a.qty, wh: m.wh, branch: m.branch, date: m.date, supplier: S.item(s, l.item).supplier });
        })
      );
    });
    return out;
  };
  H['po.createFromMrf'] = (s, p, ctx) => {
    const picks = p.picks || []; // [{mrf, li, ai}]
    need(picks.length, 'VALIDATION', 'Pilih minimal satu kebutuhan');
    need(p.supplier, 'VALIDATION', 'Supplier wajib dipilih');
    const pend = S.pendingPurchase(s);
    const rows = picks.map((k) => {
      const r = pend.find((x) => x.mrf === k.mrf && x.li === k.li && x.ai === k.ai);
      need(r, 'STATE', 'Kebutuhan sudah dibuatkan PO');
      return r;
    });
    const wh = rows[0].wh;
    need(rows.every((r) => r.wh === wh), 'VALIDATION', 'Satu PO hanya untuk satu lokasi kirim (Deliver To)');
    const id = U.nextId(s, 'PO');
    const lines = [];
    rows.forEach((r) => {
      const q = s.quotations.find((x) => x.item === r.item && x.supplier === p.supplier);
      const price = (p.prices && p.prices[r.item]) || (q ? q.price : S.item(s, r.item).price);
      let line = lines.find((l) => l.item === r.item);
      if (!line) {
        line = { item: r.item, qty: 0, received: 0, price, disc: 0, mrfRefs: [] };
        lines.push(line);
      }
      line.qty += r.qty;
      line.mrfRefs.push({ mrf: r.mrf, li: r.li, ai: r.ai, qty: r.qty });
      const m = get(s.mrfs, r.mrf, 'MRF');
      m.lines[r.li].alloc[r.ai].ref = id;
      hist(m, ctx, 'PO_CREATED', `${id} untuk ${r.qty} ${S.item(s, r.item).unit}`);
    });
    const sup = S.supplier(s, p.supplier);
    const po = { id, date: ctx.now, supplier: p.supplier, deliverTo: wh, status: 'DRAFT', emergency: !!p.emergency, memo: p.memo || 'Konsolidasi MRF', promised: p.promised || '2026-11-11', term: sup.term, createdBy: ctx.user.id, approvedBy: null, freight: +p.freight || 0, taxRate: 0.11, lines, approvals: [], history: [] };
    hist(po, ctx, 'CREATE', 'Dari ' + U.uniq(rows.map((r) => r.mrf)).join(', '));
    s.pos.unshift(po);
    log(s, ctx, 'po.createFromMrf', id, `${lines.length} baris dari ${rows.length} kebutuhan MRF`);
    return po;
  };
  H['po.update'] = (s, p, ctx) => {
    const po = get(s.pos, p.id, 'PO');
    need(po.status === 'DRAFT', 'STATE', 'PO hanya dapat diubah saat draft');
    if (p.promised) po.promised = p.promised;
    if (p.memo !== undefined) po.memo = p.memo;
    if (p.freight !== undefined) po.freight = Math.max(0, +p.freight);
    (p.lines || []).forEach((pl, i) => {
      if (po.lines[i] && pl.price > 0) po.lines[i].price = +pl.price;
    });
    log(s, ctx, 'po.update', po.id, 'Ubah draft PO');
    return po;
  };
  H['po.submit'] = (s, p, ctx) => {
    const po = get(s.pos, p.id, 'PO');
    need(po.status === 'DRAFT', 'STATE', 'PO bukan draft');
    po.chain = S.poChain(s, po);
    po.approvals = [];
    po.status = 'PENDING_APPROVAL';
    hist(po, ctx, 'SUBMIT', 'Rantai: ' + po.chain.join(' → '));
    log(s, ctx, 'po.submit', po.id, 'Ajukan approval');
    return po;
  };
  H['po.decide'] = (s, p, ctx) => {
    const po = get(s.pos, p.id, 'PO');
    const step = S.poNextApprover(s, po);
    need(step, 'STATE', 'PO tidak menunggu approval');
    need(step === ctx.user.role, 'FORBIDDEN', 'Menunggu approval ' + step);
    if (p.decision === 'REJECT') {
      need(p.note, 'VALIDATION', 'Alasan penolakan wajib');
      po.status = 'DRAFT';
      po.approvals = [];
      hist(po, ctx, 'REJECT', p.note);
    } else {
      po.approvals.push({ by: ctx.user.id, role: ctx.user.role, ts: ctx.now });
      if (po.approvals.length >= po.chain.length) {
        po.status = 'APPROVED';
        po.approvedBy = ctx.user.id;
      }
      hist(po, ctx, 'APPROVE');
    }
    log(s, ctx, 'po.decide', po.id, p.decision || 'APPROVE');
    return po;
  };
  H['po.send'] = (s, p, ctx) => {
    const po = get(s.pos, p.id, 'PO');
    need(po.status === 'APPROVED', 'STATE', 'PO belum disetujui');
    po.status = 'SENT';
    hist(po, ctx, 'SEND', 'Dikirim ke vendor (simulasi — tidak ada email keluar)');
    log(s, ctx, 'po.send', po.id, 'Kirim ke vendor');
    return po;
  };
  H['po.emergency'] = (s, p, ctx) => {
    need(p.reason && p.reason.length >= 10, 'VALIDATION', 'Alasan darurat minimal 10 karakter');
    const it = S.item(s, p.item);
    need(it && p.qty > 0, 'VALIDATION', 'Item & qty wajib');
    need(it.status !== 'INACTIVE', 'INACTIVE', 'Item tidak aktif — tidak dapat dibeli (P7)');
    const rule = s.approvalRules.find((r) => r.doc === 'EMERGENCY_PO');
    const total = p.qty * (p.price || it.price) * 1.11;
    need(total <= rule.max, 'LIMIT', `Melebihi batas pembelian darurat ${U.rp(rule.max)} — gunakan PO standar`);
    const id = U.nextId(s, 'PO');
    const po = { id, date: ctx.now, supplier: p.supplier, deliverTo: p.wh, status: 'SENT', emergency: true, emergencyReason: p.reason, postApproval: 'PENDING', memo: 'PEMBELIAN DARURAT', promised: s.meta.demoDate, term: 'COD', createdBy: ctx.user.id, approvedBy: ctx.user.id, freight: 0, taxRate: 0.11,
      lines: [{ item: p.item, qty: +p.qty, received: 0, price: +(p.price || it.price), disc: 0, mrfRefs: [] }], approvals: [{ by: ctx.user.id, role: ctx.user.role, ts: ctx.now }], chain: rule.chain, history: [] };
    hist(po, ctx, 'EMERGENCY', p.reason);
    s.pos.unshift(po);
    log(s, ctx, 'po.emergency', id, 'Pembelian darurat — approval susulan ' + rule.postApproval);
    return po;
  };
  H['po.postApprove'] = (s, p, ctx) => {
    const po = get(s.pos, p.id, 'PO');
    need(po.emergency && po.postApproval === 'PENDING', 'STATE', 'Tidak ada approval susulan');
    po.postApproval = p.decision === 'REJECT' ? 'REJECTED' : 'APPROVED';
    hist(po, ctx, 'POST_APPROVAL', po.postApproval + (p.note ? ' — ' + p.note : ''));
    log(s, ctx, 'po.postApprove', po.id, po.postApproval);
    return po;
  };

  /* ---- Receiving & put-away (Module G, NV-41..43) ---- */
  H['grn.receive'] = (s, p, ctx) => {
    const po = get(s.pos, p.po, 'PO');
    need(['SENT', 'PARTIAL'].includes(po.status), 'STATE', 'PO belum dikirim ke vendor / sudah diterima penuh');
    const lines = po.lines.map((l, i) => {
      const inp = (p.lines || [])[i] || {};
      const outstanding = l.qty - l.received;
      const received = inp.received !== undefined ? +inp.received : outstanding;
      const damaged = +inp.damaged || 0;
      need(received >= 0 && damaged >= 0 && damaged <= received, 'VALIDATION', 'Qty rusak tidak boleh melebihi qty diterima');
      need(received <= outstanding, 'VALIDATION', `Qty diterima ${S.itemName(s, l.item)} melebihi sisa PO (${outstanding})`);
      const exp = String(inp.expiry || '').trim(); // Readiness K4 D3: expiry per baris GRN (item yang dilacak)
      if (exp) need(/^\d{4}-\d{2}-\d{2}$/.test(exp), 'VALIDATION', 'Tanggal kedaluwarsa tidak valid');
      return { item: l.item, expected: outstanding, received, damaged, accepted: received - damaged, bin: null, note: inp.note || '', ...(exp ? { expiry: exp } : {}) };
    });
    need(U.sum(lines, (l) => l.received) > 0, 'VALIDATION', 'Tidak ada barang yang diterima');
    const id = U.nextId(s, 'GR');
    const g = { id, po: po.id, wh: po.deliverTo, date: ctx.now, status: 'RECEIVED', lines, docs: p.docs || ['Surat Jalan (scan simulasi)'], receiver: ctx.user.id, receivedBy: S.assignment(s, ctx.user), history: [] };
    hist(g, ctx, 'PHYSICAL_RECEIPT', 'Penerimaan fisik — belum memengaruhi stok');
    s.grns.unshift(g);
    hist(po, ctx, 'GOODS_ARRIVED', id);
    log(s, ctx, 'grn.receive', id, 'Penerimaan fisik ' + po.id);
    return g;
  };
  H['grn.post'] = (s, p, ctx) => {
    const g = get(s.grns, p.id, 'GRN');
    need(g.status === 'RECEIVED', 'STATE', 'GRN sudah diposting');
    const po = get(s.pos, g.po, 'PO');
    const jl = [];
    g.lines.forEach((gl, i) => {
      const pl = po.lines.find((l) => l.item === gl.item);
      pl.received += gl.accepted;
      pl.rejected = (pl.rejected || 0) + gl.damaged;
      if (gl.accepted > 0) {
        stockRow(s, g.wh, gl.item).onHand += gl.accepted;
        ledger(s, ctx, { type: 'RECEIPT', wh: g.wh, item: gl.item, qty: gl.accepted, ref: g.id, note: 'Bin staging RCV — menunggu put-away' });
        const v = gl.accepted * pl.price;
        jl.push({ acc: '1140 Persediaan BHP', cc: 'CC-OFC-PUR', dr: v, cr: 0 }, { acc: '2120 Barang Diterima Belum Ditagih (GRNI)', cc: 'CC-OFC-PUR', dr: 0, cr: v });
      }
    });
    if (jl.length) g.journal = journal(s, ctx, g.id, 'GOODS_RECEIPT', jl, 'Penerimaan persediaan ' + po.id);
    const outstanding = U.sum(po.lines, (l) => l.qty - l.received);
    po.status = outstanding > 0 ? 'PARTIAL' : 'RECEIVED';
    g.status = 'POSTED';
    hist(g, ctx, 'POST_INVENTORY', 'Stok bertambah (bin staging)');
    hist(po, ctx, po.status === 'PARTIAL' ? 'PARTIAL_RECEIPT' : 'FULLY_RECEIVED', `Backorder: ${outstanding}`);
    log(s, ctx, 'grn.post', g.id, `Posting inventory; PO ${po.status}`);
    return g;
  };
  H['grn.putaway'] = (s, p, ctx) => {
    const g = get(s.grns, p.id, 'GRN');
    need(g.status === 'POSTED', 'STATE', 'GRN harus diposting sebelum put-away');
    const wh = S.wh(s, g.wh);
    const po = get(s.pos, g.po, 'PO');
    g.lines.forEach((gl, i) => {
      const bin = (p.bins || {})[i] || (p.bins || {})[gl.item];
      need(bin && wh.bins.includes(bin), 'VALIDATION', `Bin ${bin || '(kosong)'} tidak valid untuk ${wh.name}`);
      gl.bin = bin;
      const row = stockRow(s, g.wh, gl.item);
      row.bin = row.bin || bin;
      // release to MRFs waiting on this PO line (FIFO by MRF date)
      let qty = gl.accepted;
      const pl = po.lines.find((l) => l.item === gl.item);
      (pl.mrfRefs || []).forEach((ref) => {
        if (qty <= 0) return;
        const m = get(s.mrfs, ref.mrf, 'MRF');
        const a = m.lines[ref.li].alloc[ref.ai];
        const take = Math.min(qty, a.qty - a.readyQty);
        if (take > 0) {
          a.readyQty += take;
          row.reserved += take;
          qty -= take;
          hist(m, ctx, 'PURCHASE_READY', `${g.id}: ${take} ${S.item(s, gl.item).unit} tersimpan di ${bin}, siap diserahkan`);
        }
      });
    });
    g.status = 'STORED';
    hist(g, ctx, 'PUTAWAY', g.lines.map((l) => `${l.item}→${l.bin}`).join(', '));
    log(s, ctx, 'grn.putaway', g.id, 'Put-away dikonfirmasi');
    return g;
  };

  /* ---- Inventory ops (NV-45/46) ---- */
  H['stock.issueDirect'] = (s, p, ctx) => {
    const r = S.stock(s, p.wh, p.item);
    need(r && S.available(s, p.wh, p.item) >= p.qty && p.qty > 0, 'INSUFFICIENT', 'Stok tersedia tidak cukup');
    r.onHand -= +p.qty;
    const it = S.item(s, p.item);
    const cc = (S.ccOfOrg(s, S.wh(s, p.wh).org) || {}).id;
    ledger(s, ctx, { type: 'ISSUE', wh: p.wh, item: p.item, qty: -p.qty, ref: p.ref || 'ISSUE-DIRECT', cc, note: p.note || 'Pemakaian langsung' });
    journal(s, ctx, p.ref || 'ISSUE-DIRECT', 'CONSUMPTION', [{ acc: P_ACC[it.p], cc, dr: p.qty * it.price, cr: 0 }, { acc: '1140 Persediaan BHP', cc, dr: 0, cr: p.qty * it.price }], 'Pemakaian langsung');
    log(s, ctx, 'stock.issueDirect', p.item, `${p.qty} dari ${p.wh}`);
    return r;
  };
  H['stock.return'] = (s, p, ctx) => {
    need(p.qty > 0, 'VALIDATION', 'Qty retur > 0');
    const r = stockRow(s, p.wh, p.item);
    r.onHand += +p.qty;
    const it = S.item(s, p.item);
    const cc = (S.ccOfOrg(s, S.wh(s, p.wh).org) || {}).id;
    ledger(s, ctx, { type: 'RETURN', wh: p.wh, item: p.item, qty: +p.qty, ref: p.ref || 'RETURN', cc, note: p.note || 'Retur ke gudang' });
    journal(s, ctx, p.ref || 'RETURN', 'RETURN', [{ acc: '1140 Persediaan BHP', cc, dr: p.qty * it.price, cr: 0 }, { acc: P_ACC[it.p], cc, dr: 0, cr: p.qty * it.price }], 'Retur pemakaian');
    log(s, ctx, 'stock.return', p.item, `${p.qty} ke ${p.wh}`);
    return r;
  };
  H['opname.start'] = (s, p, ctx) => {
    s.opnames = s.opnames || [];
    const wh = S.wh(s, p.wh);
    need(wh, 'VALIDATION', 'Gudang wajib');
    need(!s.opnames.some((o) => o.wh === p.wh && o.status === 'COUNTING'), 'STATE', 'Opname gudang ini masih berjalan');
    const id = `OP-${p.wh.slice(3)}-${String(s.opnames.length + 1).padStart(3, '0')}`;
    const o = { id, wh: p.wh, date: ctx.now, status: 'COUNTING', lines: s.stock.filter((x) => x.wh === p.wh).map((x) => ({ item: x.item, system: x.onHand, counted: null })), history: [] };
    hist(o, ctx, 'START');
    s.opnames.unshift(o);
    log(s, ctx, 'opname.start', id, wh.name);
    return o;
  };
  H['opname.submit'] = (s, p, ctx) => {
    const o = get(s.opnames || [], p.id, 'Opname');
    need(!o.v2, 'STATE', 'Opname ini diproses lewat Inventory Accuracy Center');
    need(o.status === 'COUNTING', 'STATE', 'Opname tidak dalam penghitungan');
    o.lines.forEach((l, i) => {
      const c = p.counts[i];
      need(c !== undefined && c !== null && c !== '' && +c >= 0, 'VALIDATION', 'Semua item wajib dihitung');
      l.counted = +c;
    });
    const diff = o.lines.filter((l) => l.counted !== l.system);
    if (diff.length) need(p.note && p.note.length >= 5, 'VALIDATION', 'Ada selisih — penjelasan wajib');
    o.note = p.note;
    o.status = 'SUBMITTED';
    hist(o, ctx, 'SUBMIT', `${diff.length} selisih`);
    log(s, ctx, 'opname.submit', o.id, `${diff.length} selisih`);
    return o;
  };
  H['opname.approve'] = (s, p, ctx) => {
    const o = get(s.opnames || [], p.id, 'Opname');
    need(!o.v2, 'STATE', 'Opname ini diproses lewat Inventory Accuracy Center (Stock Adjustment terpisah) — cegah posting ganda');
    need(o.status === 'SUBMITTED', 'STATE', 'Opname belum diajukan');
    const jl = [];
    o.lines.forEach((l) => {
      const d = l.counted - l.system;
      if (!d) return;
      const r = stockRow(s, o.wh, l.item);
      need(r.onHand + d >= r.reserved, 'INVARIANT', `Penyesuaian ${l.item} membuat stok < reservasi`);
      r.onHand += d;
      ledger(s, ctx, { type: 'ADJUST', wh: o.wh, item: l.item, qty: d, ref: o.id, note: 'Penyesuaian opname' });
      const v = Math.abs(d) * S.avgCost(s, l.item);
      if (d > 0) jl.push({ acc: '1140 Persediaan BHP', cc: 'CC-OFC-FIN', dr: v, cr: 0 }, { acc: '7110 Selisih Persediaan', cc: 'CC-OFC-FIN', dr: 0, cr: v });
      else jl.push({ acc: '7110 Selisih Persediaan', cc: 'CC-OFC-FIN', dr: v, cr: 0 }, { acc: '1140 Persediaan BHP', cc: 'CC-OFC-FIN', dr: 0, cr: v });
    });
    if (jl.length) journal(s, ctx, o.id, 'STOCK_ADJUSTMENT', jl, 'Penyesuaian opname');
    o.status = 'APPROVED';
    hist(o, ctx, 'APPROVE');
    log(s, ctx, 'opname.approve', o.id, 'Penyesuaian diposting');
    return o;
  };

  /* ---- NV-46 Inventory Accuracy Center (NP-HAWK-FINANCE-NV46-001, keputusan Aji 2026-12-10 12:41–12:42 WITA) ----
     DEMO engine (TO VERIFY di HAWK). Opname v2: PLANNED → COUNTING → SUBMITTED → INVESTIGATION/ADJUSTMENT → NO_ADJUSTMENT/COMPLETED (CANCELLED).
     Discrepancy per baris opname; Stock Adjustment = dokumen terpisah per baris (ADJ…), approval ≠ posting:
       approve/return/reject hanya Finance Manager (Asri, U-FIN) & GA Supervisor (Meli, U-GAS), bukan pembuat;
       posting oleh Inventory PIC (ASSET) setelah Approved → ledger ADJUST (delta) + jurnal STOCK_ADJUSTMENT (GL tetap via NV-51). */
  S.IAC = {
    TYPES: { MONTHLY: 'Monthly Stock Opname', PARTIAL: 'Partial Stock Opname', SPECIAL: 'Special Stock Opname' },
    REASONS: { CONVERSION: 'Conversion Error', UNRECORDED: 'Unrecorded Transaction', TRANSFER: 'Transfer Discrepancy', COUNTING: 'Counting Error', USAGE: 'Usage Discrepancy', DAMAGED: 'Damaged Product', OTHER: 'Other' },
    ADJ_APPROVERS: ['U-FIN', 'U-GAS'],
    OPEN: ['PLANNED', 'COUNTING', 'SUBMITTED', 'INVESTIGATION', 'ADJUSTMENT'],
    FINAL: ['NO_ADJUSTMENT', 'COMPLETED', 'CANCELLED', 'APPROVED'],
    RESOLVED: ['NO_ADJUSTMENT', 'CORRECTED', 'ADJUSTED'],
  };
  S.userCovers = (s, user, org) => {
    const sc = (user && user.scope) || [];
    let o = S.org(s, org);
    while (o) { if (sc.includes(o.id)) return true; o = S.org(s, o.parent); }
    return false;
  };
  S.iacVar = (l) => (l.counted === null || l.counted === undefined || l.system === null || l.system === undefined ? null : l.counted - l.system);
  S.iacValue = (s, item, qty) => { const p = S.avgCost(s, item); return qty === null || !p ? null : qty * p; };
  S.iacActiveAdj = (s, opId, li) => (s.adjustments || []).find((a) => a.opname === opId && a.li === li && !['REJECTED', 'CANCELLED'].includes(a.status));
  /* status opname turunan dari baris selisih (tidak pernah final otomatis — finalisasi lewat iac.finalize) */
  const iacSync = (o) => {
    if (!['INVESTIGATION', 'ADJUSTMENT'].includes(o.status)) return;
    const open = o.lines.filter((l) => l.disc && !S.IAC.RESOLVED.includes(l.disc.status));
    if (!open.length) return; // semua selisih selesai → menunggu finalisasi manual (iac.finalize)
    o.status = open.length && open.every((l) => l.disc.status === 'ADJUSTMENT_REQUIRED') ? 'ADJUSTMENT' : 'INVESTIGATION';
  };
  const iacOp = (s, id) => { const o = get(s.opnames || [], id, 'Stock Opname'); need(o.v2, 'STATE', 'Dokumen ini memakai alur opname lama (NV-46 lama)'); return o; };
  const iacLine = (o, li) => { const l = o.lines[+li]; need(l, 'NOT_FOUND', 'Baris opname tidak ditemukan'); return l; };
  const whCovered = (s, ctx, wh) => need(S.userCovers(s, ctx.user, wh.org), 'FORBIDDEN', 'Gudang di luar scope akun Anda');
  const intQty = (v) => /^\d+$/.test(String(v).trim());

  H['iac.create'] = (s, p, ctx) => {
    s.opnames = s.opnames || [];
    const wh = S.wh(s, p.wh);
    need(wh, 'VALIDATION', 'Outlet / gudang wajib');
    whCovered(s, ctx, wh);
    if (ctx.user.role === 'SUPERVISOR') need(wh.org && S.org(s, wh.org) && S.org(s, wh.org).type === 'BRANCH', 'FORBIDDEN', 'Outlet hanya membuat opname untuk gudang cabangnya');
    need(S.IAC.TYPES[p.type], 'VALIDATION', 'Jenis stock opname wajib');
    need(/^\d{4}-\d{2}-\d{2}$/.test(p.date || ''), 'VALIDATION', 'Tanggal stock opname wajib');
    if (p.dueDate) need(/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) && p.dueDate >= p.date, 'VALIDATION', 'Deadline harus tanggal ≥ tanggal opname'); // Readiness K4 D1
    let rows = s.stock.filter((x) => x.wh === p.wh);
    if (p.type === 'PARTIAL') { need(p.cat, 'VALIDATION', 'Kategori item wajib untuk Partial Stock Opname'); rows = rows.filter((x) => (S.item(s, x.item) || {}).cat === p.cat); }
    if (p.type === 'SPECIAL') { need((p.items || []).length, 'VALIDATION', 'Pilih minimal satu item untuk Special Stock Opname'); rows = rows.filter((x) => p.items.includes(x.item)); }
    need(rows.length, 'VALIDATION', 'Tidak ada item bersaldo di gudang ini untuk cakupan tersebut');
    const items = rows.map((x) => x.item);
    const clash = s.opnames.find((o) => o.wh === p.wh && ['PLANNED', 'COUNTING', 'SUBMITTED'].includes(o.status) && o.lines.some((l) => items.includes(l.item)));
    need(!clash, 'STATE', `Item yang sama masih dalam opname terbuka ${clash && clash.id} (hindari hitung ganda)`);
    const pic = S.user(s, p.pic || ctx.user.id);
    need(pic && ['ASSET', 'WAREHOUSE'].includes(pic.role), 'VALIDATION', 'PIC harus Inventory PIC atau Gudang');
    const id = `OP-${p.wh.slice(3)}-${String(s.opnames.length + 1).padStart(3, '0')}`;
    const o = { id, v2: true, wh: p.wh, type: p.type, cat: p.type === 'PARTIAL' ? p.cat : null, date: p.date, dueDate: p.dueDate || null, cutoff: null, pic: pic.id, note: p.note || '', createdBy: ctx.user.id, createdAt: ctx.now, status: 'PLANNED', lines: items.map((item) => ({ item, system: null, counted: null, recounts: [] })), history: [] };
    hist(o, ctx, 'CREATE', S.IAC.TYPES[p.type]);
    s.opnames.unshift(o);
    log(s, ctx, 'iac.create', id, `${wh.name} · ${items.length} item`);
    return o;
  };
  H['iac.start'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(o.status === 'PLANNED', 'STATE', 'Opname tidak berstatus Not Started');
    whCovered(s, ctx, S.wh(s, o.wh));
    o.cutoff = ctx.now; // D11: cut-off = waktu snapshot (sistem), read-only
    o.lines.forEach((l) => { const r = S.stock(s, o.wh, l.item); l.system = r ? r.onHand : 0; l.counted = null; });
    o.status = 'COUNTING';
    hist(o, ctx, 'START', 'Snapshot ' + o.cutoff);
    log(s, ctx, 'iac.start', o.id, 'snapshot ' + o.cutoff);
    return o;
  };
  H['iac.saveCount'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(o.status === 'COUNTING', 'STATE', 'Opname tidak dalam penghitungan');
    const counts = p.counts || [];
    need(counts.length === o.lines.length, 'VALIDATION', 'Jumlah baris hitung tidak sesuai');
    counts.forEach((c) => need(c === null || c === '' || intQty(c), 'VALIDATION', 'Physical Stock harus bilangan bulat ≥ 0 (kosong = belum dihitung)'));
    let changed = 0;
    o.lines.forEach((l, i) => { const v = counts[i] === null || counts[i] === '' ? null : +counts[i]; if (v !== l.counted) { changed++; l.counted = v; } });
    if (p.note !== undefined) o.note = p.note;
    hist(o, ctx, 'SAVE_COUNT', `${changed} baris berubah`);
    log(s, ctx, 'iac.saveCount', o.id, `${changed} baris berubah`);
    return o;
  };
  H['iac.submit'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    if (p.counts) H['iac.saveCount'](s, { id: o.id, counts: p.counts }, ctx);
    need(o.status === 'COUNTING', 'STATE', 'Opname tidak dalam penghitungan');
    const empty = o.lines.filter((l) => l.counted === null).length;
    need(!empty, 'VALIDATION', `${empty} item belum dihitung — Physical Stock wajib diisi (0 bila memang kosong)`);
    o.status = 'SUBMITTED';
    o.submittedBy = ctx.user.id;
    o.submittedAt = ctx.now;
    const diff = o.lines.filter((l) => S.iacVar(l) !== 0).length;
    hist(o, ctx, 'SUBMIT', `${diff} selisih`);
    log(s, ctx, 'iac.submit', o.id, `${diff} selisih`);
    return o;
  };
  H['iac.review'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(o.status === 'SUBMITTED', 'STATE', 'Opname belum diajukan untuk review');
    const diff = o.lines.filter((l) => S.iacVar(l) !== 0);
    o.reviewedBy = ctx.user.id;
    o.reviewedAt = ctx.now;
    if (diff.length) {
      diff.forEach((l) => (l.disc = { status: 'PENDING_INVESTIGATION', requests: [], responses: [], notes: [], log: [] }));
      o.status = 'INVESTIGATION';
    } else {
      o.status = 'NO_ADJUSTMENT';
      o.completedBy = ctx.user.id;
      o.completedAt = ctx.now;
    }
    hist(o, ctx, 'REVIEW', diff.length ? `${diff.length} selisih → investigasi` : 'Semua cocok — No Need Adjustment');
    log(s, ctx, 'iac.review', o.id, diff.length ? `${diff.length} selisih` : 'tanpa selisih');
    return o;
  };
  H['iac.cancel'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(['PLANNED', 'COUNTING'].includes(o.status), 'STATE', 'Hanya opname Not Started / In Progress yang dapat dibatalkan');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib (min. 5 karakter)');
    o.status = 'CANCELLED';
    o.cancelReason = p.reason.trim();
    o.completedBy = ctx.user.id;
    o.completedAt = ctx.now;
    hist(o, ctx, 'CANCEL', o.cancelReason);
    log(s, ctx, 'iac.cancel', o.id, o.cancelReason);
    return o;
  };
  const discOf = (o, li) => { const l = iacLine(o, li); need(l.disc, 'STATE', 'Baris ini bukan selisih yang sedang diinvestigasi'); return l; };
  const openDisc = (l) => need(!S.IAC.RESOLVED.includes(l.disc.status), 'STATE', 'Selisih ini sudah diselesaikan');
  H['iac.requestReason'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(['INVESTIGATION', 'ADJUSTMENT'].includes(o.status), 'STATE', 'Opname tidak dalam investigasi');
    const lis = (p.lines || []).map(Number);
    need(lis.length, 'VALIDATION', 'Pilih minimal satu baris selisih');
    need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan permintaan wajib (min. 5 karakter)');
    lis.forEach((li) => { const l = discOf(o, li); openDisc(l); need(!S.iacActiveAdj(s, o.id, li), 'STATE', 'Baris sudah punya adjustment aktif'); l.disc.requests.push({ ts: ctx.now, by: ctx.user.id, note: p.note.trim() }); l.disc.status = 'WAITING_OUTLET'; l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'REQUEST_REASON' }); });
    iacSync(o);
    hist(o, ctx, 'REQUEST_REASON', `${lis.length} baris`);
    log(s, ctx, 'iac.requestReason', o.id, `${lis.length} baris`);
    return o;
  };
  H['iac.outletResponse'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    whCovered(s, ctx, S.wh(s, o.wh));
    const l = discOf(o, p.li);
    need(l.disc.status === 'WAITING_OUTLET', 'STATE', 'Tidak ada permintaan Reason & Evidence yang terbuka untuk baris ini');
    need(S.IAC.REASONS[p.reason], 'VALIDATION', 'Kategori alasan wajib');
    need(p.expl && p.expl.trim().length >= (p.reason === 'OTHER' ? 10 : 5), 'VALIDATION', p.reason === 'OTHER' ? 'Alasan "Other" wajib penjelasan (min. 10 karakter)' : 'Penjelasan wajib (min. 5 karakter)');
    const resp = { ts: ctx.now, by: ctx.user.id, reason: p.reason, expl: p.expl.trim(), recount: !!p.recount, evidence: null };
    l.disc.responses.push(Object.freeze(resp)); // respons Outlet tidak ditimpa — setiap respons disimpan
    l.disc.status = p.recount ? 'RECOUNT_REQUIRED' : 'RESPONSE_RECEIVED';
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'OUTLET_RESPONSE' });
    hist(o, ctx, 'OUTLET_RESPONSE', `${l.item}: ${S.IAC.REASONS[p.reason]}`);
    log(s, ctx, 'iac.outletResponse', o.id, `${l.item} · ${S.IAC.REASONS[p.reason]}`);
    return o;
  };
  H['iac.requestRecount'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    whCovered(s, ctx, S.wh(s, o.wh));
    const l = discOf(o, p.li);
    openDisc(l);
    need(!S.iacActiveAdj(s, o.id, +p.li), 'STATE', 'Baris sudah punya adjustment aktif — batalkan dulu');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan recount wajib (min. 5 karakter)');
    l.disc.status = 'RECOUNT_REQUIRED';
    l.disc.recountReq = { ts: ctx.now, by: ctx.user.id, reason: p.reason.trim() };
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'REQUEST_RECOUNT', note: p.reason.trim() });
    iacSync(o);
    hist(o, ctx, 'REQUEST_RECOUNT', l.item);
    log(s, ctx, 'iac.requestRecount', o.id, l.item);
    return o;
  };
  H['iac.recount'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    const l = discOf(o, p.li);
    need(l.disc.status === 'RECOUNT_REQUIRED', 'STATE', 'Recount belum diminta untuk baris ini');
    need(intQty(p.counted), 'VALIDATION', 'Hasil recount harus bilangan bulat ≥ 0');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Catatan recount wajib (min. 5 karakter)');
    const r = S.stock(s, o.wh, l.item);
    // D12: hasil asli dipertahankan; recount = snapshot baru saat recount (bukan snapshot cut-off lama)
    l.recounts.push({ ts: ctx.now, by: ctx.user.id, reason: p.reason.trim(), prevSystem: l.system, prevCounted: l.counted, prevSnapshot: l.snapAt || o.cutoff, system: r ? r.onHand : 0, counted: +p.counted });
    l.system = r ? r.onHand : 0;
    l.counted = +p.counted;
    l.snapAt = ctx.now;
    l.disc.status = 'UNDER_REVIEW';
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'RECOUNT', note: `${l.recounts[l.recounts.length - 1].prevCounted} → ${l.counted}` });
    iacSync(o);
    hist(o, ctx, 'RECOUNT', `${l.item}: ${l.counted} (sistem ${l.system})`);
    log(s, ctx, 'iac.recount', o.id, `${l.item} → ${l.counted}`);
    return o;
  };
  H['iac.resolve'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(['INVESTIGATION', 'ADJUSTMENT'].includes(o.status), 'STATE', 'Opname tidak dalam investigasi');
    const l = discOf(o, p.li);
    openDisc(l);
    const A = { NO_ADJUSTMENT: 'No Need Adjustment', CORRECTION: 'Correction Required', CORRECTED: 'Koreksi sumber terkonfirmasi', ADJUST: 'Adjustment Required', REVIEW: 'Under Review' };
    need(A[p.action], 'VALIDATION', 'Tindakan tidak dikenal');
    need(!S.iacActiveAdj(s, o.id, +p.li), 'STATE', 'Baris sudah punya adjustment aktif');
    need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan investigasi wajib (min. 5 karakter)');
    if (p.action === 'CORRECTED') need(l.disc.status === 'CORRECTION_REQUIRED', 'STATE', 'Tandai Correction Required lebih dulu');
    if (p.action === 'ADJUST') need(S.iacVar(l) !== 0, 'STATE', 'Tidak ada selisih tersisa untuk disesuaikan');
    l.disc.notes.push({ ts: ctx.now, by: ctx.user.id, action: p.action, note: p.note.trim() }); // catatan investigasi terpisah dari respons Outlet
    l.disc.status = { NO_ADJUSTMENT: 'NO_ADJUSTMENT', CORRECTION: 'CORRECTION_REQUIRED', CORRECTED: 'CORRECTED', ADJUST: 'ADJUSTMENT_REQUIRED', REVIEW: 'UNDER_REVIEW' }[p.action];
    if (p.ref) l.disc.sourceRef = String(p.ref).trim();
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: p.action });
    iacSync(o);
    hist(o, ctx, 'RESOLVE', `${l.item}: ${A[p.action]}`);
    log(s, ctx, 'iac.resolve', o.id, `${l.item} · ${A[p.action]}`);
    return o;
  };
  H['iac.finalize'] = (s, p, ctx) => {
    const o = iacOp(s, p.id);
    need(['INVESTIGATION', 'ADJUSTMENT'].includes(o.status), 'STATE', 'Opname tidak dalam tahap investigasi/adjustment');
    const open = o.lines.filter((l) => l.disc && !S.IAC.RESOLVED.includes(l.disc.status));
    need(!open.length, 'STATE', `${open.length} selisih belum selesai — opname belum dapat difinalisasi`);
    const adjusted = o.lines.some((l) => l.disc && l.disc.status === 'ADJUSTED');
    o.status = adjusted ? 'COMPLETED' : 'NO_ADJUSTMENT';
    o.completedBy = ctx.user.id;
    o.completedAt = ctx.now;
    hist(o, ctx, 'FINALIZE', adjusted ? 'Completed' : 'No Need Adjustment');
    log(s, ctx, 'iac.finalize', o.id, o.status);
    return o;
  };

  /* Stock Adjustment (dokumen per baris selisih) */
  const adjGet = (s, id) => get(s.adjustments || [], id, 'Stock Adjustment');
  H['adj.create'] = (s, p, ctx) => {
    s.adjustments = s.adjustments || [];
    const o = iacOp(s, p.opname);
    const l = discOf(o, p.li);
    need(l.disc.status === 'ADJUSTMENT_REQUIRED', 'STATE', 'Selisih belum diputuskan "Adjustment Required" oleh investigasi');
    need(!S.iacActiveAdj(s, o.id, +p.li), 'STATE', 'Baris ini sudah punya adjustment aktif (cegah duplikasi)');
    need(S.IAC.REASONS[p.reason], 'VALIDATION', 'Alasan adjustment wajib');
    need(p.notes && p.notes.trim().length >= 5, 'VALIDATION', 'Catatan investigasi wajib (min. 5 karakter)');
    const qty = S.iacVar(l);
    need(qty, 'STATE', 'Qty adjustment 0 — tidak perlu adjustment');
    const id = U.nextId(s, 'ADJ');
    const a = { id, date: s.meta.demoDate, wh: o.wh, opname: o.id, li: +p.li, item: l.item, qty, value: S.iacValue(s, l.item, qty), reason: p.reason, notes: p.notes.trim(), createdBy: ctx.user.id, createdAt: ctx.now, status: 'DRAFT', posting: 'NOT_POSTED', history: [] };
    hist(a, ctx, 'CREATE', `${qty > 0 ? '+' : ''}${qty}`);
    s.adjustments.unshift(a);
    log(s, ctx, 'adj.create', id, `${o.id} · ${l.item} ${qty}`);
    return a;
  };
  H['adj.update'] = (s, p, ctx) => {
    const a = adjGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(a.status), 'STATE', 'Hanya draft / returned yang dapat diubah');
    if (p.reason !== undefined) { need(S.IAC.REASONS[p.reason], 'VALIDATION', 'Alasan adjustment wajib'); a.reason = p.reason; }
    if (p.notes !== undefined) { need(p.notes.trim().length >= 5, 'VALIDATION', 'Catatan investigasi wajib (min. 5 karakter)'); a.notes = p.notes.trim(); }
    hist(a, ctx, 'EDIT');
    log(s, ctx, 'adj.update', a.id, 'draft diubah');
    return a;
  };
  H['adj.submit'] = (s, p, ctx) => {
    const a = adjGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(a.status), 'STATE', 'Adjustment tidak berstatus Draft / Returned');
    const o = iacOp(s, a.opname);
    const l = iacLine(o, a.li);
    need(S.iacVar(l) === a.qty, 'STATE', 'Qty adjustment tidak lagi sama dengan selisih terakhir (ada recount) — batalkan & buat ulang');
    a.status = 'PENDING_APPROVAL';
    a.submittedBy = ctx.user.id;
    a.submittedAt = ctx.now;
    hist(a, ctx, 'SUBMIT');
    log(s, ctx, 'adj.submit', a.id, 'menunggu approval Finance');
    return a;
  };
  H['adj.decide'] = (s, p, ctx) => {
    const a = adjGet(s, p.id);
    need(S.IAC.ADJ_APPROVERS.includes(ctx.user.id), 'FORBIDDEN', 'Approval Stock Adjustment hanya oleh Finance Manager (Asri) atau GA Supervisor (Meli)');
    need(a.status === 'PENDING_APPROVAL', 'STATE', 'Adjustment tidak menunggu approval');
    need(a.createdBy !== ctx.user.id && a.submittedBy !== ctx.user.id, 'SOD', 'Pembuat / pengaju tidak boleh menyetujui dokumennya sendiri');
    need(['APPROVE', 'RETURN', 'REJECT'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
    if (p.decision !== 'APPROVE') need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan wajib untuk return / reject (min. 5 karakter)');
    a.status = { APPROVE: 'APPROVED', RETURN: 'RETURNED', REJECT: 'REJECTED' }[p.decision];
    a.decidedBy = ctx.user.id;
    a.decidedAt = ctx.now;
    a.decisionNote = (p.note || '').trim();
    if (p.decision === 'APPROVE') { a.approvedBy = ctx.user.id; a.approvedAt = ctx.now; }
    if (p.decision === 'REJECT') {
      const o = iacOp(s, a.opname);
      const l = iacLine(o, a.li);
      l.disc.status = 'UNDER_REVIEW';
      l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'ADJ_REJECTED', note: a.id });
      iacSync(o);
    }
    hist(a, ctx, p.decision, a.decisionNote);
    log(s, ctx, 'adj.decide', a.id, a.status);
    return a;
  };
  H['adj.cancel'] = (s, p, ctx) => {
    const a = adjGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(a.status), 'STATE', 'Hanya draft / returned yang dapat dibatalkan');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib (min. 5 karakter)');
    a.status = 'CANCELLED';
    a.cancelReason = p.reason.trim();
    const o = iacOp(s, a.opname);
    const l = iacLine(o, a.li);
    l.disc.status = 'UNDER_REVIEW';
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'ADJ_CANCELLED', note: a.id });
    iacSync(o);
    hist(a, ctx, 'CANCEL', a.cancelReason);
    log(s, ctx, 'adj.cancel', a.id, a.cancelReason);
    return a;
  };
  H['adj.post'] = (s, p, ctx) => {
    const a = adjGet(s, p.id);
    need(a.status === 'APPROVED', 'STATE', 'Adjustment belum disetujui Finance');
    need(a.posting !== 'POSTED', 'STATE', 'Adjustment sudah diposting (cegah posting ganda)');
    const o = iacOp(s, a.opname);
    const l = iacLine(o, a.li);
    need(l.disc && l.disc.status === 'ADJUSTMENT_REQUIRED', 'STATE', 'Status selisih tidak lagi Adjustment Required');
    need(S.iacVar(l) === a.qty, 'STATE', 'Qty adjustment tidak sama dengan selisih terakhir');
    const r = stockRow(s, a.wh, a.item);
    need(r.onHand + a.qty >= r.reserved, 'INVARIANT', `Posting membuat stok ${a.item} < reservasi (${r.reserved}) — tidak diposting`);
    need(r.onHand + a.qty >= 0, 'INVARIANT', 'Posting membuat stok negatif — tidak diposting');
    r.onHand += a.qty; // D-delta: selisih per cut-off diterapkan ke saldo kini — mutasi setelah cut-off tidak dihitung dua kali
    a.ledgerRef = ledger(s, ctx, { type: 'ADJUST', wh: a.wh, item: a.item, qty: a.qty, ref: a.id, note: `Penyesuaian opname ${o.id}` });
    const v = Math.abs(a.value || 0);
    if (v) a.journalRef = journal(s, ctx, a.id, 'STOCK_ADJUSTMENT', a.qty > 0 ? [{ acc: '1140 Persediaan BHP', cc: 'CC-OFC-FIN', dr: v, cr: 0 }, { acc: '7110 Selisih Persediaan', cc: 'CC-OFC-FIN', dr: 0, cr: v }] : [{ acc: '7110 Selisih Persediaan', cc: 'CC-OFC-FIN', dr: v, cr: 0 }, { acc: '1140 Persediaan BHP', cc: 'CC-OFC-FIN', dr: 0, cr: v }], `Penyesuaian opname ${o.id}`);
    a.posting = 'POSTED';
    a.postedBy = ctx.user.id;
    a.postedAt = ctx.now;
    l.disc.status = 'ADJUSTED';
    l.disc.log.push({ ts: ctx.now, by: ctx.user.id, a: 'ADJ_POSTED', note: a.id });
    iacSync(o);
    hist(a, ctx, 'POST', `${a.ledgerRef}${a.journalRef ? ' · ' + a.journalRef : ''}`);
    log(s, ctx, 'adj.post', a.id, `${a.item} ${a.qty > 0 ? '+' : ''}${a.qty}`);
    return a;
  };
  H['bin.add'] = (s, p, ctx) => {
    const wh = get(s.warehouses, p.wh, 'Gudang');
    need(/^[A-Z]{3}-[A-Z]-\d{2}$/.test(p.bin), 'VALIDATION', 'Format bin: KOD-R-NN (contoh UBD-C-01)');
    need(!wh.bins.includes(p.bin), 'DUPLICATE', 'Bin sudah ada');
    wh.bins.push(p.bin);
    const rack = p.bin.split('-')[1];
    if (!wh.racks.includes(rack)) wh.racks.push(rack);
    log(s, ctx, 'bin.add', wh.id, p.bin);
    return wh;
  };

  /* ---- Finance: AI capture → match → verify → AP → payment (Module H) ---- */
  S.sampleDocs = (s) => {
    // deterministic "documents" a user can pick to simulate upload/photo — NO real OCR
    const poSup1 = s.pos.find((p) => p.supplier === 'SUP-001' && ['RECEIVED', 'PARTIAL'].includes(p.status) && !s.bills.some((b) => b.po === p.id && b.status !== 'VOID'));
    const mkLines = (po, priceAdj = 0) => po.lines.map((l) => ({ desc: S.itemName(s, l.item), item: l.item, qty: l.received, price: l.price + priceAdj }));
    const docs = [];
    if (poSup1)
      docs.push({ key: 'A', title: 'Faktur PT Aroma Bali Lestari — sesuai PO', file: 'faktur_ABL_0457.jpg', supplierText: 'PT AROMA BALI LESTARI', invoiceNo: 'ABL/INV/2026/11/0457', date: '2026-11-08', poText: poSup1.id, lines: mkLines(poSup1), conf: 0.96 });
    if (poSup1)
      docs.push({ key: 'B', title: 'Faktur PT Aroma Bali Lestari — harga berbeda', file: 'faktur_ABL_0458.jpg', supplierText: 'PT AROMA BALI LESTARI', invoiceNo: 'ABL/INV/2026/11/0458', date: '2026-11-08', poText: poSup1.id, lines: mkLines(poSup1, 2500), conf: 0.91 });
    docs.push({ key: 'C', title: 'Faktur UD Sumber Bersih — nomor sudah pernah dibayar', file: 'faktur_USB_0981.pdf', supplierText: 'UD SUMBER BERSIH', invoiceNo: 'USB/2026/10/0981', date: '2026-10-28', poText: 'PO20261000014', lines: [{ desc: 'Sabun Cair Antiseptik 5L', item: 'BHP-004', qty: 6, price: 145000 }], conf: 0.93 });
    const poLinen = s.pos.find((p) => p.id === 'PO20261100001' && ['RECEIVED', 'PARTIAL'].includes(p.status));
    if (poLinen) docs.push({ key: 'D', title: 'Faktur CV Tirta Linen — qty melebihi penerimaan', file: 'faktur_TL_1120.jpg', supplierText: 'CV TIRTA LINEN', invoiceNo: 'TL/1120/XI/26', date: '2026-11-08', poText: poLinen.id, lines: poLinen.lines.map((l) => ({ desc: S.itemName(s, l.item), item: l.item, qty: l.qty, price: l.price })), conf: 0.89 });
    return docs;
  };
  H['doc.capture'] = (s, p, ctx) => {
    const sample = S.sampleDocs(s).find((d) => d.key === p.sample);
    need(sample, 'NOT_FOUND', 'Contoh dokumen tidak tersedia (pastikan barang PO sudah diterima)');
    const id = U.nextId(s, 'DC');
    const subtotal = U.sum(sample.lines, (l) => l.qty * l.price);
    const tax = Math.round(subtotal * 0.11);
    const d = {
      id, ts: ctx.now, file: sample.file, title: sample.title, status: 'EXTRACTED', source: 'SIMULATED_AI_EXTRACTION',
      fields: { supplierText: sample.supplierText, invoiceNo: sample.invoiceNo, invoiceDate: sample.date, poText: sample.poText, subtotal, tax, total: subtotal + tax },
      lines: sample.lines.map((l) => ({ ...l })), confidence: { supplierText: 0.98, invoiceNo: sample.conf, invoiceDate: 0.95, poText: 0.92, total: 0.97 }, history: [],
    };
    hist(d, ctx, 'AI_EXTRACT', 'Ekstraksi AI (simulasi deterministik — tidak ada OCR nyata)');
    s.docs.unshift(d);
    log(s, ctx, 'doc.capture', id, sample.file);
    return d;
  };
  H['doc.match'] = (s, p, ctx) => {
    const d = get(s.docs, p.id, 'Dokumen');
    need(['EXTRACTED', 'MISMATCH', 'MATCHED'].includes(d.status), 'STATE', 'Dokumen sudah diverifikasi');
    const f = d.fields;
    const sup = s.suppliers.find((x) => x.name.toUpperCase().startsWith(f.supplierText.slice(0, 12)));
    const po = s.pos.find((x) => x.id === f.poText);
    const grns = po ? s.grns.filter((g) => g.po === po.id && g.status !== 'RECEIVED') : [];
    const dup = s.bills.find((b) => b.invoiceNo === f.invoiceNo && b.status !== 'VOID');
    const checks = [];
    checks.push({ key: 'supplier', label: 'Supplier dikenali', ok: !!sup, detail: sup ? sup.name : 'Tidak ada di master supplier' });
    checks.push({ key: 'po', label: 'PO ditemukan & milik supplier', ok: !!po && sup && po.supplier === sup.id, detail: po ? po.id : f.poText + ' tidak ada' });
    checks.push({ key: 'grn', label: 'Ada penerimaan barang terposting', ok: grns.length > 0, detail: grns.map((g) => g.id).join(', ') || 'Belum ada GRN terposting' });
    checks.push({ key: 'dup', label: 'Bukan faktur duplikat', ok: !dup, detail: dup ? `Nomor sama dengan ${dup.id} (${dup.status})` : 'Nomor faktur unik' });
    const lineChecks = d.lines.map((l) => {
      const pl = po && po.lines.find((x) => x.item === l.item);
      const recv = pl ? pl.received : 0;
      return { item: l.item, desc: l.desc, invQty: l.qty, recvQty: recv, poQty: pl ? pl.qty : 0, invPrice: l.price, poPrice: pl ? pl.price : null, qtyOk: !!pl && l.qty <= recv, priceOk: !!pl && Math.abs(l.price - pl.price) < 1 };
    });
    checks.push({ key: 'qty', label: 'Qty faktur ≤ qty diterima', ok: lineChecks.every((x) => x.qtyOk), detail: lineChecks.filter((x) => !x.qtyOk).map((x) => `${x.desc}: faktur ${x.invQty} vs terima ${x.recvQty}`).join('; ') || 'Sesuai' });
    checks.push({ key: 'price', label: 'Harga faktur = harga PO', ok: lineChecks.every((x) => x.priceOk), detail: lineChecks.filter((x) => !x.priceOk).map((x) => `${x.desc}: ${U.rp(x.invPrice)} vs PO ${U.rp(x.poPrice)}`).join('; ') || 'Sesuai' });
    d.match = { checks, lines: lineChecks, supplier: sup && sup.id, po: po && po.id, grn: grns.length ? grns[0].id : null, ts: ctx.now };
    d.matchedPo = po && po.id;
    d.status = checks.every((c) => c.ok) ? 'MATCHED' : 'MISMATCH';
    hist(d, ctx, 'THREE_WAY_MATCH', d.status);
    log(s, ctx, 'doc.match', d.id, d.status);
    return d;
  };
  H['doc.verify'] = (s, p, ctx) => {
    const d = get(s.docs, p.id, 'Dokumen');
    need(['MATCHED', 'MISMATCH'].includes(d.status), 'STATE', 'Jalankan pencocokan dulu');
    if (p.decision === 'REJECT') {
      need(p.note, 'VALIDATION', 'Alasan penolakan wajib');
      d.status = 'REJECTED';
      hist(d, ctx, 'REJECT', p.note);
      log(s, ctx, 'doc.verify', d.id, 'Ditolak: ' + p.note);
      return d;
    }
    const dup = d.match.checks.find((c) => c.key === 'dup');
    need(dup.ok, 'DUPLICATE', 'Faktur duplikat tidak dapat dibuatkan tagihan');
    need(d.match.checks.find((c) => c.key === 'po').ok, 'VALIDATION', 'PO tidak valid');
    if (d.status === 'MISMATCH') need(p.note && p.note.length >= 10, 'VALIDATION', 'Ada selisih — penjelasan verifikator minimal 10 karakter');
    const id = U.nextId(s, 'BL');
    const sub = d.fields.subtotal;
    const bill = { id, supplier: d.match.supplier, invoiceNo: d.fields.invoiceNo, invoiceDate: d.fields.invoiceDate, po: d.match.po, grn: d.match.grn, doc: d.id, subtotal: sub, tax: d.fields.tax, total: d.fields.total,
      status: 'DRAFT', due: '2026-12-08', matchStatus: d.status, exceptionNote: d.status === 'MISMATCH' ? p.note : null, verifiedBy: ctx.user.id, history: [] };
    hist(bill, ctx, 'AP_DRAFT', 'Dibuat setelah verifikasi manusia atas ' + d.id);
    s.bills.unshift(bill);
    d.status = 'VERIFIED';
    d.bill = id;
    hist(d, ctx, 'HUMAN_VERIFY', p.note || 'Sesuai');
    log(s, ctx, 'doc.verify', d.id, 'AP draft ' + id);
    return bill;
  };
  H['bill.approve'] = (s, p, ctx) => {
    const b = get(s.bills, p.id, 'Tagihan');
    need(b.status === 'DRAFT', 'STATE', 'Tagihan bukan draft');
    need(b.verifiedBy !== ctx.user.id || p.selfOk, 'SOD', 'Pemisahan tugas: verifikator tidak boleh menyetujui sendiri');
    const po = get(s.pos, b.po, 'PO');
    const recvValue = U.sum(po.lines, (l) => l.received * l.price);
    const grni = Math.min(b.subtotal, recvValue);
    const lines = [
      { acc: '2120 Barang Diterima Belum Ditagih (GRNI)', cc: 'CC-OFC-FIN', dr: grni, cr: 0 },
      { acc: '1150 PPN Masukan', cc: 'CC-OFC-FIN', dr: b.tax, cr: 0 },
    ];
    if (b.subtotal > grni) lines.push({ acc: '5190 Selisih Harga Pembelian', cc: 'CC-OFC-FIN', dr: b.subtotal - grni, cr: 0 });
    lines.push({ acc: '2110 Utang Usaha', cc: 'CC-OFC-FIN', dr: 0, cr: b.total });
    b.journal = journal(s, ctx, b.id, 'INVOICE_RECOGNITION', lines, 'Pengakuan utang ' + b.invoiceNo);
    b.status = 'APPROVED';
    b.approvedBy = ctx.user.id;
    hist(b, ctx, 'APPROVE', 'Siap dijadwalkan bayar');
    log(s, ctx, 'bill.approve', b.id, 'AP disetujui');
    return b;
  };
  H['bill.pay'] = (s, p, ctx) => {
    const b = get(s.bills, p.id, 'Tagihan');
    need(b.status === 'APPROVED', 'STATE', 'Tagihan belum disetujui');
    need(p.confirm === true, 'CONFIRM', 'Pembayaran butuh konfirmasi eksplisit manusia');
    const pid = 'PY-2611-' + String(s.payments.length + 1).padStart(4, '0');
    const amt = b.total - (b.advanceApplied || 0); // part already covered by an advance never leaves the bank twice
    s.payments.unshift({ id: pid, bill: b.id, amount: amt, date: s.meta.demoDate, method: 'Transfer bank (SIMULASI — tidak ada dana keluar)', status: 'PAID', by: ctx.user.id });
    journal(s, ctx, b.id, 'PAYMENT', [{ acc: '2110 Utang Usaha', cc: 'CC-OFC-FIN', dr: amt, cr: 0 }, { acc: '1110 Bank (DEMO)', cc: 'CC-OFC-FIN', dr: 0, cr: amt }], 'Pembayaran ' + b.invoiceNo);
    b.status = 'PAID';
    b.paidAt = ctx.now;
    hist(b, ctx, 'PAY', pid);
    log(s, ctx, 'bill.pay', b.id, 'Dibayar (simulasi) ' + pid);
    return b;
  };
  H['gl.post'] = (s, p, ctx) => {
    const j = get(s.journals, p.id, 'Jurnal');
    need(j.status === 'PENDING_REVIEW', 'STATE', 'Jurnal sudah diposting');
    j.status = 'POSTED';
    j.postedBy = ctx.user.id;
    j.postedAt = ctx.now;
    log(s, ctx, 'gl.post', j.id, 'Diteruskan ke HAWK Finance (simulasi)');
    return j;
  };

  /* ---- Order Sederhana (Simple Order) — rule-based automation, NOT AI ----
     Humans act at exactly three points: (1) order, (2) "Barang diterima", (3) Finance "Sudah dibayar".
     Everything in between is executed by the configurable rule AR-13 (NV-09) under the actor SYS-RULE,
     using the SAME engine handlers as the manual flow. Any rule miss falls back to the manual approval chain. */
  const SYS = { id: 'SYS-RULE', role: 'SYSTEM', name: 'Sistem — aturan otomatis AR-13', scope: [] };
  const sys = (ctx) => ({ user: SYS, now: ctx.now, by: ctx.user });
  const AUTO_DEFAULT = { id: 'AR-13', doc: 'AUTO_ORDER', max: 5000000, active: true };
  S.autoRule = (s) => s.approvalRules.find((r) => r.doc === 'AUTO_ORDER') || AUTO_DEFAULT;
  /* Which conditions an order must meet for straight-through processing. Pure read; used by UI preview and engine. */
  S.autoOrderCheck = (s, m) => {
    const rule = S.autoRule(s);
    const why = [];
    const v = S.mrfValue(s, m);
    if (!rule.active) why.push('Aturan order otomatis (AR-13) sedang nonaktif');
    if (m.type !== 'ROUTINE') why.push('Permintaan non-rutin');
    m.lines.forEach((l) => {
      const it = S.item(s, l.item);
      if (!it) return why.push('Item tidak dikenal');
      if (!it.routine) why.push(`${it.name} bukan barang rutin`);
      if (!it.supplier || !S.supplier(s, it.supplier)) why.push(`${it.name} belum punya supplier default`);
    });
    const bc = S.mrfBudgetCheck(s, m);
    bc.lines.forEach((x) => {
      if (x.status === 'OVER') why.push(`${S.itemName(s, x.item)} melebihi budget bulan ini (${U.pct(x.ratio)})`);
      if (x.status === 'NO_BUDGET') why.push(`${S.itemName(s, x.item)} belum ada budget-nya`);
    });
    if (rule.max !== null && v > rule.max) why.push(`Nilai ${U.rp(v)} di atas batas otomatis ${U.rp(rule.max)}`);
    return { ok: why.length === 0, why: U.uniq(why), value: v, rule: rule.id, max: rule.max, budget: bc.status };
  };
  S.poPaid = (s, po) => U.sum(s.payments.filter((p) => p.po === po.id || s.bills.some((b) => b.id === p.bill && b.po === po.id)), (p) => p.amount);
  S.poPayState = (s, po) => {
    const total = S.poTotals(s, po).total;
    const paid = S.poPaid(s, po);
    return { total, paid, rest: Math.max(0, total - paid), status: paid <= 0 ? 'UNPAID' : paid + 1 >= total ? 'PAID' : 'PARTIAL' };
  };
  S.simplePOs = (s, m) => U.uniq(m.lines.flatMap((l) => (l.alloc || []).filter((a) => a.path === 'PURCHASE' && a.ref).map((a) => a.ref))).map((id) => s.pos.find((p) => p.id === id)).filter(Boolean);
  S.simpleStage = (s, m) => {
    if (['REJECTED', 'CANCELLED'].includes(m.status)) return { key: 'STOP', label: m.status === 'REJECTED' ? 'Ditolak' : 'Dibatalkan', step: -1 };
    if (['SUBMITTED', 'ESCALATED', 'REVISION', 'DRAFT'].includes(m.status)) return { key: 'WAIT', label: 'Menunggu persetujuan ' + (HAWK.ROLE_LABEL[S.mrfNextApprover(s, m)] || 'atasan'), step: 0 };
    if (m.status === 'FULFILLED') return { key: 'DONE', label: 'Selesai — barang sudah diterima', step: 3 };
    const f = S.mrfFulfillment(s, m);
    const waiting = s.transfers.some((t) => t.mrf === m.id && ['IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status)) || S.simplePOs(s, m).some((p) => ['SENT', 'PARTIAL'].includes(p.status)) || f.ready > f.issued;
    return waiting ? { key: 'ARRIVE', label: f.issued ? 'Sebagian diterima — sisa sedang dikirim' : 'Sedang dikirim — tekan "Barang diterima" saat sampai', step: 2 } : { key: 'PROC', label: 'Diproses', step: 1 };
  };
  const autoBill = (s, ctx, g, po) => {
    // Bill = PO price × accepted qty of THIS receipt (invoice assumed equal to PO; the supplier's real invoice is still to be attached — TO VERIFY)
    const sub = U.sum(g.lines, (gl) => gl.accepted * po.lines.find((l) => l.item === gl.item).price);
    if (sub <= 0) return null;
    const tax = Math.round(sub * (po.taxRate || 0));
    const id = U.nextId(s, 'BL');
    const sc = sys(ctx);
    const bill = { id, supplier: po.supplier, invoiceNo: 'AUTO-' + g.id, invoiceDate: s.meta.demoDate, po: po.id, grn: g.id, doc: null, subtotal: sub, tax, total: sub + tax, status: 'APPROVED', due: '2026-12-08', matchStatus: 'MATCHED', auto: true,
      exceptionNote: null, verifiedBy: SYS.id, approvedBy: SYS.id, note: 'Tagihan otomatis = harga PO × qty diterima. Faktur asli supplier tetap dilampirkan (TO VERIFY).', history: [] };
    bill.journal = journal(s, sc, id, 'INVOICE_RECOGNITION', [
      { acc: '2120 Barang Diterima Belum Ditagih (GRNI)', cc: 'CC-OFC-FIN', dr: sub, cr: 0 },
      { acc: '1150 PPN Masukan', cc: 'CC-OFC-FIN', dr: tax, cr: 0 },
      { acc: '2110 Utang Usaha', cc: 'CC-OFC-FIN', dr: 0, cr: sub + tax },
    ], 'Pengakuan utang otomatis ' + po.id + ' / ' + g.id);
    hist(bill, sc, 'AUTO_BILL', 'PO = penerimaan (2-way match otomatis), aturan AR-13');
    s.bills.unshift(bill);
    // apply advance payment made before the goods arrived
    const adv = (po.prepaid || 0) - (po.prepaidApplied || 0);
    if (adv > 0) {
      const amt = Math.min(adv, bill.total);
      journal(s, sc, id, 'ADVANCE_APPLY', [{ acc: '2110 Utang Usaha', cc: 'CC-OFC-FIN', dr: amt, cr: 0 }, { acc: '1160 Uang Muka Pembelian (DEMO)', cc: 'CC-OFC-FIN', dr: 0, cr: amt }], 'Kompensasi uang muka ' + po.id);
      po.prepaidApplied = (po.prepaidApplied || 0) + amt;
      bill.advanceApplied = amt;
      if (amt + 1 >= bill.total) {
        bill.status = 'PAID';
        bill.paidAt = ctx.now;
      }
      hist(bill, sc, 'ADVANCE_APPLIED', U.rp(amt));
    }
    return bill;
  };
  /* AR-13 settings — editable by Finance, Super Admin (ADMIN) and Owner (Owner decision 8 Nov 2026). Applies to NEW orders only. */
  H['autoOrder.update'] = (s, p, ctx) => {
    need(['FINANCE', 'ADMIN', 'OWNER'].includes(ctx.user.role), 'FORBIDDEN', 'Hanya Finance, Super Admin, atau Owner');
    let r = s.approvalRules.find((x) => x.doc === 'AUTO_ORDER');
    if (!r) {
      r = { ...AUTO_DEFAULT, name: 'Order sederhana otomatis', condition: '', min: 0, chain: ['SYSTEM'], slaHours: 1 };
      s.approvalRules.push(r);
    }
    const max = p.max === undefined ? r.max : p.max === null ? null : Math.round(+p.max);
    need(max !== null && Number.isFinite(max) && max >= 0 && max <= 25000000, 'VALIDATION', 'Batas harus Rp0 – Rp25.000.000 (di atas itu wajib rantai BU Manager/Owner)');
    need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Alasan perubahan wajib (min. 5 karakter)');
    const before = { active: r.active, max: r.max };
    const after = { active: p.active === undefined ? r.active : !!p.active, max };
    need(before.active !== after.active || before.max !== after.max, 'VALIDATION', 'Tidak ada perubahan');
    Object.assign(r, after);
    r.version = (r.version || 1) + 1;
    r.changes = r.changes || [];
    r.changes.unshift({ ts: ctx.now, by: ctx.user.id, role: ctx.user.role, before, after, note: p.note.trim() });
    log(s, ctx, 'autoOrder.update', r.id, `v${r.version}: ${before.active ? 'aktif' : 'nonaktif'} ${U.rp(before.max)} → ${after.active ? 'aktif' : 'nonaktif'} ${U.rp(after.max)} — ${p.note.trim()}`);
    return r;
  };
  H['order.quick'] = (s, p, ctx) => {
    const m = H['mrf.create'](s, { branch: p.branch, type: 'ROUTINE', purpose: p.purpose || 'Operasional harian', memo: p.memo || 'Order sederhana', lines: p.lines }, ctx);
    m.simple = true;
    const chk = S.autoOrderCheck(s, m);
    m.autoCheck = { ok: chk.ok, why: chk.why, value: chk.value, rule: chk.rule, max: chk.max };
    const sc = sys(ctx);
    if (!chk.ok) {
      hist(m, sc, 'AUTO_CHECK', 'Tidak lolos aturan otomatis → approval manual: ' + chk.why.join('; '));
      log(s, sc, 'order.quick', m.id, 'Pengecualian → rantai manual ' + m.chain.join(' → '));
      return m;
    }
    m.chain = ['SYSTEM'];
    m.rule = chk.rule;
    m.approvals = [{ by: SYS.id, role: 'SYSTEM', ts: ctx.now, note: `Auto-approve ${chk.rule}: rutin, dalam budget 7P, ≤ ${U.rp(chk.max)}` }];
    m.status = 'APPROVED';
    hist(m, sc, 'AUTO_APPROVE', m.approvals[0].note);
    H['mrf.planFulfillment'](s, { id: m.id }, sc);
    s.transfers.filter((t) => t.mrf === m.id && t.status === 'REQUESTED').forEach((t) => {
      H['transfer.dispatch'](s, { id: t.id }, sc);
      t.auto = true;
    });
    const rows = S.pendingPurchase(s).filter((r) => r.mrf === m.id);
    const bySup = {};
    rows.forEach((r) => (bySup[r.supplier] = bySup[r.supplier] || []).push({ mrf: r.mrf, li: r.li, ai: r.ai }));
    Object.entries(bySup).forEach(([sup, picks]) => {
      const po = H['po.createFromMrf'](s, { picks, supplier: sup, memo: 'Order sederhana ' + m.id + ' (otomatis AR-13)' }, sc);
      po.auto = true;
      H['po.submit'](s, { id: po.id }, sc);
      po.approvals = po.chain.map(() => ({ by: SYS.id, role: 'SYSTEM', ts: ctx.now }));
      po.status = 'APPROVED';
      po.approvedBy = SYS.id;
      hist(po, sc, 'AUTO_APPROVE', `${chk.rule}: harga dari penawaran/master, total ${U.rp(S.poTotals(s, po).total)}`);
      H['po.send'](s, { id: po.id }, sc);
    });
    log(s, sc, 'order.quick', m.id, `Otomatis: ${rows.length} baris beli, ${s.transfers.filter((t) => t.mrf === m.id).length} transfer`);
    return m;
  };
  H['order.receive'] = (s, p, ctx) => {
    const m = get(s.mrfs, p.id, 'Pesanan');
    need(m.status === 'IN_FULFILLMENT', 'STATE', 'Pesanan belum disetujui atau sudah selesai');
    if (['STAFF', 'SUPERVISOR'].includes(ctx.user.role)) need(m.requester === ctx.user.id || ctx.user.scope.includes(m.branch), 'FORBIDDEN', 'Hanya pemesan / akun di outlet ini');
    const sc = sys(ctx);
    const got = {}; // item → qty physically received now (default: everything expected)
    (p.lines || []).forEach((l) => {
      need(Number.isInteger(+l.received) && +l.received >= 0 && (+l.damaged || 0) >= 0 && (+l.damaged || 0) <= +l.received, 'VALIDATION', 'Qty diterima/rusak tidak valid');
      got[l.item] = { received: +l.received, damaged: +l.damaged || 0 };
    });
    // stock already at the outlet (local reservation) or arriving by internal transfer counts first; the rest is the supplier delivery
    m.lines.forEach((l) => {
      if (!got[l.item]) return;
      const nonPo = U.sum(l.alloc.filter((a) => a.path !== 'PURCHASE'), (a) => a.qty - a.issuedQty);
      got[l.item].received = Math.max(0, got[l.item].received - nonPo);
    });
    s.transfers.filter((t) => t.mrf === m.id && ['IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status) && S.trCalc(t).inTransit > 0).forEach((t) => H['transfer.receive'](s, { id: t.id }, ctx));
    S.simplePOs(s, m).filter((po) => ['SENT', 'PARTIAL'].includes(po.status)).forEach((po) => {
      const lines = po.lines.map((l) => {
        const out = l.qty - l.received;
        const g = got[l.item];
        const rec = g ? Math.min(out, Math.max(0, g.received)) : out;
        if (g) g.received -= rec;
        return { received: rec, damaged: g ? Math.min(rec, g.damaged) : 0, note: p.note || '' };
      });
      if (!U.sum(lines, (l) => l.received)) return;
      const g = H['grn.receive'](s, { po: po.id, lines, docs: ['Konfirmasi "Barang diterima" oleh ' + ctx.user.name] }, ctx);
      H['grn.post'](s, { id: g.id }, sc);
      const wh = S.wh(s, g.wh);
      const bins = {};
      g.lines.forEach((gl, i) => (bins[i] = (S.stock(s, g.wh, gl.item) || {}).bin || wh.bins.find((b) => !/RCV/.test(b)) || wh.bins[0]));
      H['grn.putaway'](s, { id: g.id, bins }, sc);
      if (po.auto) autoBill(s, ctx, g, po);
    });
    const f = S.mrfFulfillment(s, m);
    need(f.ready > f.issued, 'NOTHING_READY', 'Belum ada barang yang bisa dikonfirmasi diterima');
    H['mrf.issue'](s, { id: m.id }, sc);
    const by = S.assignment(s, ctx.user);
    (m.receipts = m.receipts || []).push({ at: ctx.now, by, note: p.note || '' });
    hist(m, ctx, 'RECEIVED_BY_REQUESTER', `${p.note || 'Barang diterima'} — ${S.assignmentText(by)}`);
    log(s, ctx, 'order.receive', m.id, `Diterima ${ctx.user.name}; ${m.status}`);
    return m;
  };
  H['order.pay'] = (s, p, ctx) => {
    need(p.confirm === true, 'CONFIRM', 'Pembayaran butuh konfirmasi eksplisit manusia');
    const po = get(s.pos, p.po, 'PO');
    need(['SENT', 'PARTIAL', 'RECEIVED'].includes(po.status), 'STATE', 'PO belum dikirim ke supplier');
    const st = S.poPayState(s, po);
    need(st.rest > 0, 'DUPLICATE', 'PO ini sudah lunas — tidak bisa dibayar dua kali');
    let paid = 0;
    s.bills.filter((b) => b.po === po.id && b.status === 'APPROVED').forEach((b) => {
      H['bill.pay'](s, { id: b.id, confirm: true }, ctx);
      paid += s.payments.find((x) => x.bill === b.id).amount;
    });
    const rest = S.poPayState(s, po).rest;
    if (rest > 0) {
      const pid = 'PY-2611-' + String(s.payments.length + 1).padStart(4, '0');
      s.payments.unshift({ id: pid, po: po.id, bill: null, amount: rest, date: s.meta.demoDate, method: 'Transfer bank (SIMULASI — tidak ada dana keluar)', status: 'PAID', kind: 'ADVANCE', by: ctx.user.id });
      journal(s, ctx, po.id, 'ADVANCE_PAYMENT', [{ acc: '1160 Uang Muka Pembelian (DEMO)', cc: 'CC-OFC-FIN', dr: rest, cr: 0 }, { acc: '1110 Bank (DEMO)', cc: 'CC-OFC-FIN', dr: 0, cr: rest }], 'Uang muka ' + po.id + ' (barang belum/sebagian diterima)');
      po.prepaid = (po.prepaid || 0) + rest;
      paid += rest;
    }
    hist(po, ctx, 'PAID_CONFIRMED', `${U.rp(paid)} — konfirmasi "Sudah dibayar" oleh ${ctx.user.name}`);
    log(s, ctx, 'order.pay', po.id, 'Sudah dibayar ' + U.rp(paid));
    return po;
  };

  /* ---- Asset & facility (Module I) ---- */
  /* ===== NV-55 Asset Maintenance Center — NP-HAWK-FINANCE-NV55-001 (Aji "setuju semua" 2026-12-12 12:36 WITA, D1–D24) =====
     DEMO engine; semua kontrak TO VERIFY dan wajib ditegakkan backend.
     Request: Outlet (Supervisor/Staff) = Corrective & Inspection karena masalah; Asset PIC = Preventive / Scheduled Inspection dari jadwal (D5).
     Review = Asset PIC (D6) + Cost Requirement (D7). Approval biaya hanya bila Cost Required: Asri (U-FIN) / Meli (U-GAS), bukan pengaju (D8).
     WO: Asset PIC buat → Purchasing assign teknisi/vendor (D4) → Asset PIC (proxy Maintenance PIC, D3) mulai / minta suku cadang / input hasil →
     Asset PIC verifikasi → Supervisor outlet konfirmasi fungsi (D2) → Asset PIC selesaikan (D11). Selesai fisik ≠ biaya terverifikasi (POL-03):
     jurnal beban jasa dibuat saat Finance memverifikasi biaya aktual (D12); suku cadang tidak dijurnal ulang (sudah lewat MRF/stock issue).
     Penyelesaian tidak menulis kondisi master aset (perubahan kondisi = Asset Adjustment NV-53). Jadwal = record MS-… (D13/D14), reminder per jadwal (D15). */
  S.MNT = {
    APPROVERS: ['U-FIN', 'U-GAS'],
    KIND_TYPE: { ROUTINE: 'PREVENTIVE', DAMAGE: 'CORRECTIVE', FACILITY: 'CORRECTIVE', INSPECTION: 'INSPECTION' },
    TYPES: { PREVENTIVE: 'Preventive Maintenance', CORRECTIVE: 'Corrective Maintenance', INSPECTION: 'Inspection' },
    PRIORITY: { LOW: 'Normal', MEDIUM: 'High', HIGH: 'Urgent' },
    COST_REQ: { REQUIRED: 'Cost Required', NO_COST: 'No Cost Required', PENDING: 'Pending Cost Assessment' },
    MT_OPEN: ['SUBMITTED', 'ASSESSMENT', 'RETURNED', 'PENDING_APPROVAL', 'APPROVED', 'NO_APPROVAL', 'IN_PROGRESS'],
    WO_ACTIVE: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS', 'PENDING_VERIFICATION', 'PENDING_CONFIRMATION', 'READY'],
    FUNC: { FULL: 'Fully Functional', PARTIAL: 'Partially Functional', NOT: 'Not Functional', INSPECTED: 'Inspection Completed' },
    COST_ST: { PENDING: 'Pending', VERIFIED: 'Verified', NO_COST: 'No Cost / Not Applicable', RETURNED: 'Returned' },
    REMINDERS: { H30: 'H-30', H7: 'H-7', H1: 'H-1', DUE: 'Due Date', OVERDUE: 'Overdue' },
    REM_DEFAULT: { H30: false, H7: true, H1: true, DUE: true, OVERDUE: true },
    REM_DAYS: { H30: 30, H7: 7, H1: 1, DUE: 0 },
    UPCOMING_DAYS: 30,
    METHODS: { ACTUAL: 'Based on Actual Completion', FIXED: 'Fixed Schedule' },
    UNITS: { DAYS: 'Hari', MONTHS: 'Bulan' },
  };
  S.mntType = (m) => (m ? S.MNT.KIND_TYPE[m.kind || 'DAMAGE'] || 'CORRECTIVE' : null);
  /* tanggal kalender (YYYY-MM-DD, UTC) — bulan: tambah bulan kalender, tanggal dijepit ke akhir bulan (31 Jan + 1 bln = 28/29 Feb) */
  S.addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  S.addMonths = (d, n) => {
    const [y, m, day] = d.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(day, last));
    return t.toISOString().slice(0, 10);
  };
  S.msStep = (ms, d, k = 1) => (ms.unit === 'MONTHS' ? S.addMonths(d, ms.freq * k) : S.addDays(d, ms.freq * k));
  S.dayDiff = (a, b) => (a && b ? Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5) : null);
  S.msRemaining = (s, ms) => (ms && ms.next && ms.status === 'ACTIVE' ? S.dayDiff(ms.next, s.meta.demoDate) : null);
  /* status jadwal: Overdue / Due Today / Upcoming (≤30 hari) / Scheduled / Inactive / Cancelled */
  S.msState = (s, ms) => {
    if (!ms) return 'NONE';
    if (ms.status !== 'ACTIVE') return ms.status;
    const r = S.msRemaining(s, ms);
    if (r === null) return 'NOT_SCHEDULED';
    return r < 0 ? 'OVERDUE' : r === 0 ? 'DUE_TODAY' : r <= S.MNT.UPCOMING_DAYS ? 'UPCOMING' : 'SCHEDULED';
  };
  S.msOf = (s, assetId) => (s.mschedules || []).filter((x) => x.asset === assetId);
  /* D16: satu sumber jadwal — tanggal servis berikutnya = jadwal aktif paling awal aset itu */
  S.nextService = (a, s) => {
    const st = s || (HAWK.store && HAWK.store.state);
    if (!a || !st || !st.mschedules) return null;
    const ds = st.mschedules.filter((x) => x.asset === a.id && x.status === 'ACTIVE' && x.next).map((x) => x.next).sort();
    return ds[0] || null;
  };
  /* reminder aktif hari ini untuk satu jadwal (dihitung dari jadwal, bukan engine kedua); kunci unik jadwal+occurrence+event+penerima */
  S.msReminder = (s, ms) => {
    if (!ms || ms.status !== 'ACTIVE' || !ms.next) return null;
    const r = S.msRemaining(s, ms);
    const on = ms.reminders || {};
    if (r < 0) return on.OVERDUE ? { ev: 'OVERDUE', type: 'Overdue Maintenance', days: r } : null;
    if (r === 0) return on.DUE ? { ev: 'DUE', type: 'Maintenance Due Today', days: 0 } : null;
    const ev = ['H1', 'H7', 'H30'].find((k) => on[k] && r <= S.MNT.REM_DAYS[k]);
    return ev ? { ev, type: 'Upcoming Maintenance', days: r } : null;
  };
  S.msRemStatus = (s, ms) => {
    if (!ms) return 'NONE';
    const on = Object.keys(S.MNT.REMINDERS).filter((k) => (ms.reminders || {})[k]);
    if (!on.length) return 'DISABLED';
    if (ms.status !== 'ACTIVE') return 'INACTIVE';
    return S.msReminder(s, ms) ? 'TRIGGERED' : 'ENABLED';
  };
  S.msReminders = (s, user) => {
    const out = [];
    (s.mschedules || []).forEach((ms) => {
      const rem = S.msReminder(s, ms);
      if (!rem) return;
      const a = S.asset(s, ms.asset);
      if (!a || !['ACTIVE'].includes(a.status)) return;
      if (user && (ms.pic !== user.id || !S.userCovers(s, user, a.org))) return;
      out.push({ key: `${ms.id}|${ms.next}|${rem.ev}|${ms.pic}`, ms, asset: a, ...rem });
    });
    return out;
  };
  /* biaya suku cadang = nilai jurnal pemakaian (CONSUMPTION) MRF yang terhubung ke WO — sumber aktual, tidak dijurnal ulang (D12) */
  S.woPartCost = (s, w) => {
    const ids = (w.parts || []).map((p) => p.mrf);
    if (!ids.length) return { value: 0, known: true, pending: false };
    const live = (w.parts || []).filter((p) => !['REJECTED', 'CANCELLED'].includes((s.mrfs.find((m) => m.id === p.mrf) || {}).status)).map((p) => p.mrf);
    const js = s.journals.filter((j) => j.kind === 'CONSUMPTION' && ids.includes(j.source));
    const value = U.sum(js, (j) => U.sum(j.lines, (l) => l.dr));
    const done = live.every((id) => js.some((j) => j.source === id));
    return { value, known: js.length > 0, pending: !done };
  };
  S.woServiceCost = (w) => (w.costStatus === 'VERIFIED' || w.costStatus === 'NO_COST' ? (w.serviceCost === null || w.serviceCost === undefined ? null : w.serviceCost) : null);
  S.woEstimate = (s, w) => {
    const m = s.maintenance.find((x) => x.id === w.mt) || {};
    return w.estimate !== undefined ? w.estimate : m.estimate !== undefined ? m.estimate : w.legacyCost !== undefined ? w.legacyCost : null;
  };
  /* tracking suku cadang per baris WO: MRF → alokasi (stok / transfer / PO) → GRN → Bill; dicocokkan per id dokumen, bukan nama item */
  S.woPartTrack = (s, w) =>
    (w.parts || []).map((pt) => {
      const mrf = s.mrfs.find((m) => m.id === pt.mrf) || null;
      const line = mrf ? mrf.lines.find((l) => l.item === pt.item) || mrf.lines[0] : null;
      const pos = s.pos.filter((po) => po.lines.some((l) => (l.mrfRefs || []).some((r) => r.mrf === pt.mrf)));
      const ordered = U.sum(pos, (po) => U.sum(po.lines.filter((l) => (l.mrfRefs || []).some((r) => r.mrf === pt.mrf)), (l) => U.sum(l.mrfRefs.filter((r) => r.mrf === pt.mrf), (r) => r.qty)));
      const received = U.sum(pos, (po) => U.sum(po.lines.filter((l) => (l.mrfRefs || []).some((r) => r.mrf === pt.mrf)), (l) => Math.min(l.received || 0, U.sum(l.mrfRefs.filter((r) => r.mrf === pt.mrf), (r) => r.qty))));
      const grns = s.grns.filter((g) => pos.some((po) => po.id === g.po));
      const bills = s.bills.filter((b) => pos.some((po) => po.id === b.po));
      const issues = s.ledger.filter((l) => l.type === 'ISSUE' && l.ref === pt.mrf && l.item === pt.item);
      const avail = U.sum(s.stock.filter((r) => r.item === pt.item), (r) => r.onHand - (r.reserved || 0));
      const etas = pos.map((po) => po.promised).filter(Boolean).sort();
      const fulfilled = mrf && ['FULFILLED', 'CLOSED'].includes(mrf.status);
      return { item: pt.item, qty: pt.qty, unit: (S.item(s, pt.item) || {}).unit || '', mrf, line, pos, ordered, received, outstanding: Math.max(0, ordered - received), grns, bills, issues, issuedQty: -U.sum(issues, (l) => l.qty), avail, eta: etas[0] || null,
        status: !mrf ? 'Not available' : mrf.status === 'REJECTED' || mrf.status === 'CANCELLED' ? 'Cancelled' : fulfilled || (issues.length && -U.sum(issues, (l) => l.qty) >= pt.qty) ? 'Issued' : pos.length ? (ordered && received >= ordered ? 'Received' : received > 0 ? 'Partially Received' : 'Ordered') : mrf.status === 'SUBMITTED' ? 'Pending MRF Approval' : 'In Fulfillment' };
    });
  /* migrasi D13: satu jadwal "Servis rutin" per aset dari servis terakhir + interval hari (tanggal tidak berubah) */
  S.msMigrate = (s) => {
    let n = 0;
    /* STANDARDIZATION-001 S8: PIC default = user aktif pertama ber-role ASSET (bukan ID akun tetap). Jadwal yang sudah ada tidak diubah. */
    const astPic = ((s.users || []).find((u) => u.role === 'ASSET' && u.status !== 'INACTIVE') || {}).id || null;
    return (s.assets || [])
      .filter((a) => a.lastService && a.serviceIntervalDays && !['DISPOSED', 'REGISTERED'].includes(a.status))
      .map((a) => ({
        id: 'MS-' + String(++n).padStart(4, '0'), asset: a.id, activity: 'Servis rutin', freq: a.serviceIntervalDays, unit: 'DAYS', method: 'ACTUAL', anchor: a.lastService, lastDone: a.lastService, next: S.addDays(a.lastService, a.serviceIntervalDays), seq: 0,
        pic: astPic, reminders: { ...S.MNT.REM_DEFAULT }, status: a.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE', note: 'Migrasi dari servis terakhir + interval aset', migrated: true, occ: [], createdBy: 'SYSTEM', createdAt: (s.meta && s.meta.demoDate ? s.meta.demoDate + 'T00:00:00' : null), history: [{ ts: (s.meta && s.meta.demoDate ? s.meta.demoDate + 'T00:00:00' : null), by: 'SYSTEM', action: 'MIGRATE', note: `lastService ${a.lastService} + ${a.serviceIntervalDays} hari` }],
      }));
  };
  /* D21: normalisasi data lama (tanpa seed baru) — MT/WO sebelum NV55-001 + migrasi jadwal (D13) */
  S.mntMigrate = (s) => {
    if (HAWK.P7 && HAWK.P7.migrate) HAWK.P7.migrate(s); // BUDGET7P-001: state demo lama tanpa parameter revenue-based
    if (HAWK.BHP && HAWK.BHP.migrate) HAWK.BHP.migrate(s); // NV17-001: data contoh treatment & toleransi
    if (S.invMigrate) S.invMigrate(s); // NV-40 Addendum 001
    if (!s.mschedules) s.mschedules = S.msMigrate(s);
    (s.maintenance || []).forEach((m) => {
      if (m.costHistory) return;
      m.costHistory = [];
      m.origin = m.origin || (m.kind === 'ROUTINE' ? 'SCHEDULE' : 'OUTLET');
      m.legacy = true;
      if (m.status === 'APPROVED' && !m.wo) m.status = 'SUBMITTED'; // persetujuan Supervisor lama → review Asset PIC (D6)
      if (m.approval === undefined) m.approval = null;
    });
    (s.workOrders || []).forEach((w) => {
      if (w.results) return;
      w.results = [];
      w.confirmations = [];
      w.legacy = true;
      w.legacyCost = w.cost || 0;
      w.estimate = w.cost || 0;
      if (w.status === 'COMPLETED') { w.costStatus = 'PENDING'; w.serviceCost = null; }
      else if (w.status === 'OPEN' || w.status === 'WAITING_PARTS') w.status = w.status === 'OPEN' && !w.assignee ? 'OPEN' : w.status === 'OPEN' ? 'ASSIGNED' : 'WAITING_PARTS';
      w.cost = null;
    });
    if (S.afcMigrate) S.afcMigrate(s); // NV56-001 D7/D22
    return s;
  };
  const mntScope = (s, ctx, org) => need(org && S.userCovers(s, ctx.user, org), 'FORBIDDEN', 'Lokasi di luar scope akun Anda');
  const mntPhotos = (v) => {
    const ph = v || [];
    need(Array.isArray(ph) && ph.length <= 3 && ph.every((x) => typeof x === 'string' && /^data:image\//.test(x)), 'VALIDATION', 'Bukti harus berupa file gambar asli (maks. 3)');
    return ph.slice(0, 3);
  };
  const mntDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z'));
  const mtOrg = (s, m) => (m.asset ? (S.asset(s, m.asset) || {}).org : m.branch) || m.branch;
  const woOrg = (s, w) => { const m = s.maintenance.find((x) => x.id === w.mt) || {}; return (S.asset(s, w.asset) || {}).org || m.branch; };
  const woMt = (s, w) => s.maintenance.find((x) => x.id === w.mt) || null;
  const costHold = (m) => m && m.status === 'PENDING_APPROVAL';

  /* ---- Maintenance Request ---- */
  H['mt.create'] = (s, p, ctx) => {
    // MP-HAWK-14: laporan fasilitas boleh menyebut area (tanpa aset terdaftar)
    const a = p.asset ? get(s.assets, p.asset, 'Aset') : null;
    const me = S.assignment(s, ctx.user);
    const kind = p.kind || 'DAMAGE';
    need(['DAMAGE', 'ROUTINE', 'FACILITY', 'INSPECTION'].includes(kind), 'VALIDATION', 'Jenis maintenance tidak dikenal');
    const role = ctx.user.role;
    const scheduled = !!p.schedule;
    /* POL-01 / D5: Asset PIC hanya request rutin terjadwal (Preventive / Scheduled Inspection) dari jadwal; corrective & inspection karena masalah = Outlet */
    if (role === 'ASSET') {
      need(scheduled && ['ROUTINE', 'INSPECTION'].includes(kind), 'FORBIDDEN', 'Asset PIC hanya membuat request maintenance rutin terjadwal (Preventive / Scheduled Inspection) dari Maintenance Schedule. Kerusakan dilaporkan oleh Outlet.');
    } else {
      need(!scheduled && kind !== 'ROUTINE', 'FORBIDDEN', 'Request rutin terjadwal hanya dibuat oleh Asset PIC dari Maintenance Schedule');
    }
    let ms = null;
    if (scheduled) {
      ms = get(s.mschedules || [], p.schedule, 'Jadwal');
      need(ms.status === 'ACTIVE', 'STATE', 'Jadwal tidak aktif');
      need(a && ms.asset === a.id, 'VALIDATION', 'Aset tidak sesuai jadwal');
      need(!s.maintenance.some((m) => m.schedule === ms.id && m.occ === ms.next && S.MNT.MT_OPEN.includes(m.status)), 'DUPLICATE', 'Sudah ada request aktif untuk jadwal & tanggal jatuh tempo ini');
    }
    if (a) need(a.status === 'ACTIVE', 'STATE', 'Aset tidak aktif — maintenance hanya untuk aset aktif');
    const branch = a ? a.org : p.branch || (me && me.branch);
    need(a || (p.area && String(p.area).trim().length >= 3), 'VALIDATION', 'Pilih aset atau tulis area / fasilitas');
    need(branch && S.org(s, branch), 'VALIDATION', 'Lokasi wajib');
    if (['STAFF', 'SUPERVISOR'].includes(role)) need((ctx.user.scope || []).includes(branch), 'FORBIDDEN', 'Akun outlet hanya melapor untuk outlet tempat ia ditugaskan');
    else mntScope(s, ctx, branch);
    need(p.issue && String(p.issue).trim().length >= 5, 'VALIDATION', 'Uraian masalah / kebutuhan wajib (min. 5 karakter)');
    need(!p.priority || ['LOW', 'MEDIUM', 'HIGH'].includes(p.priority), 'VALIDATION', 'Prioritas tidak dikenal');
    need(!p.requiredDate || mntDate(p.requiredDate), 'VALIDATION', 'Tanggal dibutuhkan tidak valid');
    const id = U.nextId(s, 'MT');
    const m = { id, date: ctx.now, asset: a ? a.id : null, area: p.area || (a ? a.location : ''), kind, origin: scheduled ? 'SCHEDULE' : 'OUTLET', schedule: ms ? ms.id : null, occ: ms ? ms.next : null,
      photos: mntPhotos(p.photos), reporter: ctx.user.id, reportedBy: me, branch, issue: String(p.issue).trim(), reason: p.reason ? String(p.reason).trim() : '', priority: p.priority || 'MEDIUM', requiredDate: p.requiredDate || null,
      status: 'SUBMITTED', costReq: null, estimate: null, approval: null, wo: null, costHistory: [], history: [] };
    hist(m, ctx, 'SUBMIT');
    s.maintenance.unshift(m);
    log(s, ctx, 'mt.create', id, a ? a.name : m.area);
    return m;
  };
  H['mt.resubmit'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.id, 'Request');
    need(m.status === 'RETURNED', 'STATE', 'Hanya request yang dikembalikan yang dapat diajukan ulang');
    need(m.reporter === ctx.user.id, 'FORBIDDEN', 'Hanya pengaju yang dapat mengajukan ulang');
    if (p.issue !== undefined) { need(String(p.issue).trim().length >= 5, 'VALIDATION', 'Uraian wajib (min. 5 karakter)'); m.issue = String(p.issue).trim(); }
    if (p.reason !== undefined) m.reason = String(p.reason).trim();
    if (p.photos) m.photos = mntPhotos(p.photos);
    m.status = 'SUBMITTED';
    hist(m, ctx, 'RESUBMIT', p.note);
    log(s, ctx, 'mt.resubmit', m.id, 'Diajukan ulang');
    return m;
  };
  H['mt.cancel'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.id, 'Request');
    need(['SUBMITTED', 'RETURNED', 'ASSESSMENT'].includes(m.status) && !m.wo, 'STATE', 'Request tidak dapat dibatalkan pada status ini');
    need(m.reporter === ctx.user.id, 'FORBIDDEN', 'Hanya pengaju yang dapat membatalkan request');
    need(p.reason && String(p.reason).trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    m.status = 'CANCELLED';
    hist(m, ctx, 'CANCEL', String(p.reason).trim());
    log(s, ctx, 'mt.cancel', m.id, String(p.reason).trim());
    return m;
  };
  /* D6/D7: review Asset PIC + klasifikasi biaya. ACCEPT dengan REQUIRED → Pending Approval (Accounting); NO_COST → No Approval Required; PENDING → tetap menunggu asesmen */
  H['mt.review'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.id, 'Request');
    need(['SUBMITTED', 'ASSESSMENT'].includes(m.status), 'STATE', 'Request sudah ditinjau');
    mntScope(s, ctx, mtOrg(s, m));
    const d = p.decision;
    need(['ACCEPT', 'RETURN', 'REJECT'].includes(d), 'VALIDATION', 'Keputusan review tidak dikenal');
    if (d !== 'ACCEPT') {
      need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Catatan review wajib saat mengembalikan / menolak');
      need(!(d === 'RETURN' && m.origin === 'SCHEDULE' && m.reporter === ctx.user.id), 'VALIDATION', 'Request terjadwal milik sendiri: perbaiki lewat asesmen biaya, bukan dikembalikan');
      m.status = d === 'RETURN' ? 'RETURNED' : 'REJECTED';
    } else {
      need(['REQUIRED', 'NO_COST', 'PENDING'].includes(p.costReq), 'VALIDATION', 'Cost Requirement wajib dipilih');
      const prev = m.costReq;
      m.costReq = p.costReq;
      if (p.costReq === 'REQUIRED') {
        need(+p.estimate > 0, 'VALIDATION', 'Estimasi biaya wajib (> 0) untuk maintenance yang membutuhkan biaya');
        m.estimate = +p.estimate;
        m.status = 'PENDING_APPROVAL';
        m.approval = 'PENDING';
      } else if (p.costReq === 'NO_COST') {
        need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Dasar klasifikasi No Cost wajib dicatat (mis. teknisi internal tanpa suku cadang / cakupan garansi terkonfirmasi)');
        m.estimate = 0;
        m.status = 'NO_APPROVAL';
        m.approval = 'NOT_REQUIRED';
      } else {
        m.estimate = +p.estimate > 0 ? +p.estimate : null;
        m.status = 'ASSESSMENT';
        m.approval = null;
      }
      m.costHistory.push({ ts: ctx.now, by: ctx.user.id, from: prev, to: m.costReq, estimate: m.estimate, note: p.note || '' });
    }
    m.reviewedBy = ctx.user.id;
    m.reviewedAt = ctx.now;
    m.reviewNote = p.note ? String(p.note).trim() : '';
    hist(m, ctx, 'REVIEW_' + d, (p.costReq ? p.costReq + ' · ' : '') + (p.note || ''));
    log(s, ctx, 'mt.review', m.id, d === 'ACCEPT' ? m.status : d === 'RETURN' ? 'RETURNED' : 'REJECTED');
    return m;
  };
  /* D8: approval biaya oleh Accounting (Asri / Meli), bukan pengaju; hanya untuk Cost Required */
  H['mt.approveCost'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.id, 'Request');
    need(m.status === 'PENDING_APPROVAL' && m.costReq === 'REQUIRED', 'STATE', 'Request tidak menunggu approval biaya');
    need(S.MNT.APPROVERS.includes(ctx.user.id), 'FORBIDDEN', 'Approval biaya maintenance hanya oleh Finance Manager (Asri) atau General Accounting Supervisor (Meli)');
    need(m.reporter !== ctx.user.id && m.reviewedBy !== ctx.user.id, 'SOD', 'Pengaju / reviewer tidak boleh menyetujui biaya request-nya sendiri');
    mntScope(s, ctx, mtOrg(s, m));
    const d = p.decision;
    need(['APPROVE', 'RETURN', 'REJECT'].includes(d), 'VALIDATION', 'Keputusan tidak dikenal');
    if (d !== 'APPROVE') need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Alasan wajib');
    const w = m.wo ? s.workOrders.find((x) => x.id === m.wo) : null;
    if (d === 'REJECT') need(!w, 'STATE', 'Reassessment biaya pada WO berjalan: kembalikan (Return) ke Asset PIC, bukan ditolak');
    if (d === 'APPROVE') {
      m.approval = 'APPROVED';
      m.approvedEstimate = m.estimate;
      m.approvedBy = ctx.user.id;
      m.approvedAt = ctx.now;
      m.status = w ? 'IN_PROGRESS' : 'APPROVED';
      if (w) { w.estimate = m.estimate; hist(w, ctx, 'COST_REAPPROVED', U.rp(m.estimate)); }
    } else if (d === 'RETURN') {
      m.approval = 'RETURNED';
      if (w) {
        /* reassessment dikembalikan: klasifikasi & estimasi kembali ke yang terakhir disetujui; pengajuan tetap di histori */
        const last = [...m.costHistory].reverse().find((h) => h.reassess);
        m.costReq = (last && last.from) || m.costReq;
        m.estimate = m.costReq === 'NO_COST' ? 0 : m.approvedEstimate || 0;
        m.approval = m.costReq === 'NO_COST' ? 'NOT_REQUIRED' : 'APPROVED';
        m.status = 'IN_PROGRESS';
        m.reassessReturned = true;
      } else m.status = 'ASSESSMENT';
    } else {
      m.approval = 'REJECTED';
      m.status = 'REJECTED';
    }
    m.approvalNote = p.note ? String(p.note).trim() : '';
    hist(m, ctx, 'COST_' + d, p.note);
    log(s, ctx, 'mt.approveCost', m.id, d);
    return m;
  };
  /* D9: biaya tambahan ditemukan saat pekerjaan → reassessment → approval Accounting ulang; klasifikasi lama tetap di histori */
  H['mt.reassessCost'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.id, 'Request');
    const w = m.wo ? s.workOrders.find((x) => x.id === m.wo) : null;
    need(w && ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'].includes(w.status), 'STATE', 'Reassessment biaya hanya untuk WO yang masih berjalan');
    need(m.status !== 'PENDING_APPROVAL', 'STATE', 'Reassessment sedang menunggu approval Accounting');
    mntScope(s, ctx, mtOrg(s, m));
    const base = m.costReq === 'REQUIRED' ? m.approvedEstimate || m.estimate || 0 : 0;
    need(+p.estimate > base, 'VALIDATION', `Estimasi baru harus lebih besar dari estimasi yang sudah disetujui (${U.rp(base)})`);
    need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Alasan biaya tambahan wajib');
    m.costHistory.push({ ts: ctx.now, by: ctx.user.id, from: m.costReq, to: 'REQUIRED', estimate: +p.estimate, note: String(p.note).trim(), reassess: true });
    m.costReq = 'REQUIRED';
    m.estimate = +p.estimate;
    m.status = 'PENDING_APPROVAL';
    m.approval = 'PENDING';
    m.reassessReturned = false;
    hist(m, ctx, 'COST_REASSESS', `${U.rp(base)} → ${U.rp(+p.estimate)}: ${String(p.note).trim()}`);
    hist(w, ctx, 'COST_HOLD', 'Menunggu approval biaya tambahan');
    log(s, ctx, 'mt.reassessCost', m.id, U.rp(+p.estimate));
    return m;
  };

  /* ---- Work Order ---- */
  H['wo.create'] = (s, p, ctx) => {
    const m = get(s.maintenance, p.mt, 'Request');
    need(['APPROVED', 'NO_APPROVAL'].includes(m.status), 'STATE', m.status === 'PENDING_APPROVAL' ? 'Menunggu approval biaya Accounting' : m.status === 'ASSESSMENT' ? 'Cost Requirement belum ditentukan (Pending Cost Assessment)' : 'Request belum direview / tidak memenuhi syarat WO');
    need(m.costReq === 'NO_COST' ? m.approval === 'NOT_REQUIRED' : m.approval === 'APPROVED', 'STATE', 'Approval biaya belum lengkap');
    need(!m.wo || (s.workOrders.find((x) => x.id === m.wo) || {}).status === 'CANCELLED', 'DUPLICATE', 'Request ini sudah memiliki work order');
    if (m.asset) need((S.asset(s, m.asset) || {}).status === 'ACTIVE', 'STATE', 'Aset tidak aktif');
    mntScope(s, ctx, mtOrg(s, m));
    need(!p.target || mntDate(p.target), 'VALIDATION', 'Target selesai tidak valid');
    const id = U.nextId(s, 'WO');
    const w = { id, mt: m.id, asset: m.asset, schedule: m.schedule || null, date: ctx.now, desc: p.desc ? String(p.desc).trim() : m.issue, priority: m.priority, target: p.target || m.requiredDate || null, estimate: m.estimate || 0, needs: p.needs ? String(p.needs).trim() : '', notes: p.note ? String(p.note).trim() : '',
      assignee: null, vendor: null, status: 'OPEN', parts: [], results: [], confirmations: [], cost: null, costStatus: null, serviceCost: null, createdBy: ctx.user.id, history: [] };
    hist(w, ctx, 'CREATE');
    s.workOrders.unshift(w);
    m.wo = id;
    m.status = 'IN_PROGRESS';
    hist(m, ctx, 'WO_CREATED', id);
    log(s, ctx, 'wo.create', id, 'Work order dibuat');
    return w;
  };
  /* D4: Purchasing memilih teknisi / vendor (master supplier yang ada atau teknisi internal) — tidak membuat supplier / user baru */
  H['wo.assign'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(['OPEN', 'ASSIGNED'].includes(w.status), 'STATE', 'Teknisi / vendor hanya dapat ditetapkan sebelum pekerjaan dimulai');
    mntScope(s, ctx, woOrg(s, w));
    let name;
    if (p.vendor === 'INTERNAL') {
      need(p.name && String(p.name).trim().length >= 3, 'VALIDATION', 'Nama teknisi internal wajib');
      name = 'Teknisi internal — ' + String(p.name).trim();
    } else {
      const sup = get(s.suppliers, p.vendor, 'Vendor');
      need(sup.status === 'ACTIVE', 'STATE', 'Vendor tidak aktif');
      name = sup.name;
    }
    need(!p.plan || mntDate(p.plan), 'VALIDATION', 'Rencana mulai tidak valid');
    w.vendor = p.vendor;
    w.assignee = name;
    w.planStart = p.plan || null;
    w.assignNote = p.note ? String(p.note).trim() : '';
    w.assignedBy = ctx.user.id;
    w.assignedAt = ctx.now;
    w.status = 'ASSIGNED';
    hist(w, ctx, 'ASSIGN', name);
    log(s, ctx, 'wo.assign', w.id, name);
    return w;
  };
  H['wo.start'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(['ASSIGNED', 'WAITING_PARTS'].includes(w.status), 'STATE', w.status === 'OPEN' ? 'Teknisi / vendor belum ditetapkan Purchasing' : 'WO tidak dapat dimulai pada status ini');
    need(!costHold(woMt(s, w)), 'STATE', 'Menunggu approval biaya tambahan dari Accounting');
    mntScope(s, ctx, woOrg(s, w));
    if (!w.actualStart) w.actualStart = ctx.now.slice(0, 10);
    w.status = 'IN_PROGRESS';
    hist(w, ctx, w.status === 'WAITING_PARTS' ? 'RESUME' : 'START');
    log(s, ctx, 'wo.start', w.id, 'Pekerjaan dimulai');
    return w;
  };
  H['wo.requestPart'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(['IN_PROGRESS', 'WAITING_PARTS'].includes(w.status), 'STATE', 'Suku cadang hanya diminta saat pekerjaan berjalan');
    const mt = woMt(s, w);
    need(!costHold(mt), 'STATE', 'Menunggu approval biaya tambahan dari Accounting');
    need(!mt || mt.costReq !== 'NO_COST', 'STATE', 'Request diklasifikasikan No Cost — lakukan reassessment biaya (Cost Required) sebelum meminta suku cadang');
    mntScope(s, ctx, woOrg(s, w));
    const a = S.asset(s, w.asset) || { org: (mt || {}).branch, name: (mt || {}).area || 'fasilitas' };
    const mrf = H['mrf.create'](s, { branch: a.org, type: 'NON_ROUTINE', memo: `Suku cadang untuk ${w.id} (${a.name})`, purpose: 'Maintenance', lines: [{ item: p.item, qty: p.qty, reason: 'Work order ' + w.id }], links: { wo: w.id } }, ctx);
    w.parts.push({ item: p.item, qty: +p.qty, mrf: mrf.id, by: ctx.user.id, at: ctx.now });
    w.status = 'WAITING_PARTS';
    hist(w, ctx, 'PART_REQUEST', mrf.id);
    log(s, ctx, 'wo.requestPart', w.id, mrf.id);
    return { wo: w, mrf };
  };
  /* D3/D11: hasil dicatat Asset PIC sebagai proxy teknisi/vendor; hasil asli dipertahankan (array results) */
  H['wo.submitResult'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(['IN_PROGRESS', 'WAITING_PARTS'].includes(w.status), 'STATE', 'Hasil hanya dapat diinput saat pekerjaan berjalan');
    need(!costHold(woMt(s, w)), 'STATE', 'Menunggu approval biaya tambahan dari Accounting');
    mntScope(s, ctx, woOrg(s, w));
    const today = ctx.now.slice(0, 10);
    const start = p.start || w.actualStart || today;
    need(mntDate(start) && mntDate(p.finish), 'VALIDATION', 'Tanggal mulai & selesai aktual wajib');
    need(p.finish >= start, 'VALIDATION', 'Tanggal selesai tidak boleh sebelum tanggal mulai');
    need(p.finish <= today, 'VALIDATION', 'Tanggal selesai tidak boleh di masa depan');
    need(p.work && String(p.work).trim().length >= 5, 'VALIDATION', 'Pekerjaan yang dilakukan wajib diisi');
    need(p.result && String(p.result).trim().length >= 3, 'VALIDATION', 'Hasil maintenance wajib diisi');
    need(S.ACC.CONDITIONS.includes(p.condition), 'VALIDATION', 'Kondisi aktual aset wajib dipilih');
    need(p.serviceCost === undefined || p.serviceCost === null || p.serviceCost === '' || +p.serviceCost >= 0, 'VALIDATION', 'Biaya jasa yang dilaporkan tidak valid');
    w.actualStart = start;
    const r = { start, finish: p.finish, work: String(p.work).trim(), partsUsed: p.partsUsed ? String(p.partsUsed).trim() : '', service: p.service ? String(p.service).trim() : '', result: String(p.result).trim(), condition: p.condition, photos: mntPhotos(p.photos), note: p.note ? String(p.note).trim() : '',
      reportedCost: p.serviceCost === undefined || p.serviceCost === null || p.serviceCost === '' ? null : +p.serviceCost, by: ctx.user.id, at: ctx.now };
    w.results.push(r);
    w.actualFinish = p.finish;
    w.status = 'PENDING_VERIFICATION';
    hist(w, ctx, 'RESULT_SUBMIT', r.result);
    log(s, ctx, 'wo.submitResult', w.id, r.result);
    return w;
  };
  H['wo.verify'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(w.status === 'PENDING_VERIFICATION', 'STATE', 'WO tidak menunggu verifikasi');
    mntScope(s, ctx, woOrg(s, w));
    need(['OK', 'REWORK'].includes(p.decision), 'VALIDATION', 'Keputusan verifikasi tidak dikenal');
    if (p.decision === 'REWORK') need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Catatan rework wajib');
    const r = w.results[w.results.length - 1];
    r.verify = { decision: p.decision, note: p.note ? String(p.note).trim() : '', by: ctx.user.id, at: ctx.now };
    w.verifiedBy = ctx.user.id;
    w.verifiedAt = ctx.now;
    w.status = p.decision === 'OK' ? 'PENDING_CONFIRMATION' : 'IN_PROGRESS';
    hist(w, ctx, p.decision === 'OK' ? 'VERIFY' : 'REWORK', p.note);
    log(s, ctx, 'wo.verify', w.id, p.decision);
    return w;
  };
  /* D2/D11: konfirmasi fungsi oleh Supervisor outlet aset; Partially / Not Functional → rework (kembali In Progress) */
  H['wo.confirm'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(w.status === 'PENDING_CONFIRMATION', 'STATE', 'WO tidak menunggu konfirmasi outlet');
    const org = woOrg(s, w);
    need((ctx.user.scope || []).includes(org), 'FORBIDDEN', 'Konfirmasi hanya oleh Supervisor outlet tempat aset berada');
    const m = woMt(s, w);
    const insp = m && m.kind === 'INSPECTION';
    need(['FULL', 'PARTIAL', 'NOT', 'INSPECTED'].includes(p.result), 'VALIDATION', 'Hasil konfirmasi tidak dikenal');
    need(p.result !== 'INSPECTED' || insp, 'VALIDATION', '"Inspection Completed" hanya untuk aktivitas inspeksi');
    if (p.result !== 'FULL' && p.result !== 'INSPECTED') need(p.feedback && String(p.feedback).trim().length >= 5, 'VALIDATION', 'Feedback outlet wajib bila aset belum berfungsi penuh');
    const c = { result: p.result, feedback: p.feedback ? String(p.feedback).trim() : '', by: ctx.user.id, at: ctx.now };
    w.confirmations.push(c);
    w.status = ['FULL', 'INSPECTED'].includes(p.result) ? 'READY' : 'IN_PROGRESS';
    hist(w, ctx, 'OUTLET_CONFIRM', S.MNT.FUNC[p.result] + (c.feedback ? ' — ' + c.feedback : ''));
    log(s, ctx, 'wo.confirm', w.id, p.result);
    return w;
  };
  /* POL-03 / D12: selesai fisik tanpa menunggu biaya; tidak menulis kondisi master; tidak membuat jurnal; renew jadwal terkait (D14) */
  H['wo.complete'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(w.status === 'READY', 'STATE', w.status === 'COMPLETED' ? 'WO sudah selesai' : 'WO belum siap diselesaikan — butuh hasil, verifikasi Asset PIC dan konfirmasi outlet');
    mntScope(s, ctx, woOrg(s, w));
    const m = woMt(s, w);
    const r = w.results[w.results.length - 1];
    w.status = 'COMPLETED';
    w.completedAt = ctx.now;
    w.completedBy = ctx.user.id;
    w.notes = p.note ? String(p.note).trim() : w.notes;
    const noCost = m && m.costReq === 'NO_COST' && !(w.parts || []).length && !(r && r.reportedCost);
    w.costStatus = noCost ? 'NO_COST' : 'PENDING';
    if (noCost) w.serviceCost = 0;
    const a = S.asset(s, w.asset);
    if (a) {
      a.lastService = (r && r.finish) || ctx.now.slice(0, 10);
      a.history = a.history || [];
      a.history.unshift({ ts: ctx.now, event: `Maintenance selesai (${w.id}): ${r ? r.result : ''}${r && r.condition !== a.condition ? ` — kondisi aktual dilaporkan "${r.condition}" (master tidak diubah; gunakan Asset Adjustment NV-53)` : ''}`, by: ctx.user.id, ref: w.id });
    }
    if (m) {
      m.status = 'COMPLETED';
      hist(m, ctx, 'COMPLETE', w.id);
    }
    /* D14: renewal hanya untuk WO dari request terjadwal; idempotent per WO */
    if (m && m.schedule) {
      const ms = (s.mschedules || []).find((x) => x.id === m.schedule);
      if (ms && ms.status === 'ACTIVE' && !ms.occ.some((o) => o.wo === w.id)) {
        const done = (r && r.finish) || ctx.now.slice(0, 10);
        ms.occ.push({ due: m.occ || ms.next, doneOn: done, wo: w.id, mt: m.id });
        ms.lastDone = done;
        if (ms.method === 'FIXED') { ms.seq = (ms.seq || 0) + 1; ms.next = S.msStep(ms, ms.anchor, ms.seq); }
        else ms.next = S.msStep(ms, done);
        hist(ms, ctx, 'RENEW', `${w.id} selesai ${done} → berikutnya ${ms.next}`);
      }
    }
    hist(w, ctx, 'COMPLETE', p.note);
    log(s, ctx, 'wo.complete', w.id, 'Selesai fisik; biaya ' + S.MNT.COST_ST[w.costStatus]);
    return w;
  };
  H['wo.cancel'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(['OPEN', 'ASSIGNED'].includes(w.status), 'STATE', 'WO hanya dapat dibatalkan sebelum pekerjaan dimulai');
    mntScope(s, ctx, woOrg(s, w));
    need(p.reason && String(p.reason).trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    w.status = 'CANCELLED';
    w.cancelledBy = ctx.user.id;
    const m = woMt(s, w);
    if (m) {
      m.status = m.approval === 'NOT_REQUIRED' ? 'NO_APPROVAL' : 'APPROVED';
      hist(m, ctx, 'WO_CANCELLED', w.id);
    }
    hist(w, ctx, 'CANCEL', String(p.reason).trim());
    log(s, ctx, 'wo.cancel', w.id, String(p.reason).trim());
    return w;
  };
  /* Asset PIC melengkapi info biaya (nilai tagihan vendor & referensi) setelah dikembalikan Accounting */
  H['wo.costInfo'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(w.status === 'COMPLETED' && ['PENDING', 'RETURNED'].includes(w.costStatus), 'STATE', 'Info biaya hanya untuk WO selesai yang biayanya belum diverifikasi');
    mntScope(s, ctx, woOrg(s, w));
    need(p.amount !== undefined && p.amount !== '' && +p.amount >= 0, 'VALIDATION', 'Nilai biaya jasa wajib (≥ 0)');
    need(p.ref && String(p.ref).trim().length >= 3, 'VALIDATION', 'Referensi tagihan / invoice wajib');
    w.costInfo = { amount: +p.amount, ref: String(p.ref).trim(), note: p.note ? String(p.note).trim() : '', by: ctx.user.id, at: ctx.now };
    w.costStatus = 'PENDING';
    hist(w, ctx, 'COST_INFO', `${U.rp(+p.amount)} · ${String(p.ref).trim()}`);
    log(s, ctx, 'wo.costInfo', w.id, String(p.ref).trim());
    return w;
  };
  /* D12: Accounting memverifikasi biaya aktual setelah selesai fisik; jurnal beban jasa (PENDING_REVIEW → posting NV-51) hanya saat Verified & > 0 */
  H['wo.verifyCost'] = (s, p, ctx) => {
    const w = get(s.workOrders, p.id, 'WO');
    need(w.status === 'COMPLETED', 'STATE', 'Biaya diverifikasi setelah WO selesai fisik');
    need(w.costStatus === 'PENDING', 'STATE', w.costStatus === 'VERIFIED' ? 'Biaya sudah diverifikasi' : 'Biaya tidak menunggu verifikasi');
    need(S.MNT.APPROVERS.includes(ctx.user.id), 'FORBIDDEN', 'Verifikasi biaya maintenance hanya oleh Finance Manager (Asri) atau General Accounting Supervisor (Meli)');
    const org = woOrg(s, w);
    mntScope(s, ctx, org);
    const d = p.decision;
    need(['VERIFY', 'NO_COST', 'RETURN'].includes(d), 'VALIDATION', 'Keputusan tidak dikenal');
    const pc = S.woPartCost(s, w);
    if (d === 'RETURN') {
      need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Alasan pengembalian wajib');
      w.costStatus = 'RETURNED';
    } else if (d === 'NO_COST') {
      need(!(w.parts || []).length && pc.value === 0, 'VALIDATION', 'WO memakai suku cadang — tidak dapat diklasifikasikan No Cost');
      need(p.note && String(p.note).trim().length >= 5, 'VALIDATION', 'Dasar No Cost wajib dicatat');
      w.costStatus = 'NO_COST';
      w.serviceCost = 0;
    } else {
      need(p.serviceCost !== undefined && p.serviceCost !== '' && +p.serviceCost >= 0, 'VALIDATION', 'Biaya jasa aktual wajib diisi (0 bila tidak ada jasa eksternal)');
      if (+p.serviceCost > 0) need(p.ref && String(p.ref).trim().length >= 3, 'VALIDATION', 'Referensi tagihan / invoice wajib untuk biaya jasa');
      need(!pc.pending, 'STATE', 'Suku cadang belum seluruhnya dikeluarkan dari stok — biaya suku cadang belum final');
      w.serviceCost = +p.serviceCost;
      w.costRef = p.ref ? String(p.ref).trim() : '';
      w.costStatus = 'VERIFIED';
      if (w.serviceCost > 0) {
        const a = S.asset(s, w.asset) || { org };
        w.costJournal = journal(s, ctx, w.id, 'MAINTENANCE_EXPENSE', [{ acc: '6210 Beban Pemeliharaan — Facility', cc: (S.ccOfOrg(s, a.org || org) || {}).id, dr: w.serviceCost, cr: 0 }, { acc: '2130 Biaya Masih Harus Dibayar', cc: 'CC-OFC-FIN', dr: 0, cr: w.serviceCost }], `Biaya jasa WO ${w.id}${w.costRef ? ' · ' + w.costRef : ''}`);
      }
    }
    w.cost = d === 'RETURN' ? w.cost : (w.serviceCost || 0) + pc.value;
    w.costVerifiedBy = ctx.user.id;
    w.costVerifiedAt = ctx.now;
    w.costNote = p.note ? String(p.note).trim() : '';
    hist(w, ctx, 'COST_' + d, p.note);
    log(s, ctx, 'wo.verifyCost', w.id, S.MNT.COST_ST[w.costStatus]);
    return w;
  };

  /* ---- Maintenance Schedule (D13/D14) ---- */
  const msValidate = (s, p, ms) => {
    need(p.activity && String(p.activity).trim().length >= 3, 'VALIDATION', 'Aktivitas maintenance wajib');
    need(Number.isInteger(+p.freq) && +p.freq >= 1, 'VALIDATION', 'Frekuensi harus bilangan bulat positif');
    need(['DAYS', 'MONTHS'].includes(p.unit), 'VALIDATION', 'Satuan frekuensi tidak dikenal');
    need(p.unit === 'DAYS' ? +p.freq <= 3650 : +p.freq <= 120, 'VALIDATION', 'Frekuensi di luar batas (maks. 3650 hari / 120 bulan)');
    need(['ACTUAL', 'FIXED'].includes(p.method), 'VALIDATION', 'Metode jadwal tidak dikenal');
    need(!p.reminders || Object.keys(p.reminders).every((k) => S.MNT.REMINDERS[k]), 'VALIDATION', 'Pengaturan reminder tidak dikenal');
    if (!ms || p.anchor !== undefined) need(mntDate(p.anchor), 'VALIDATION', 'Tanggal jadwal awal wajib');
  };
  H['ms.create'] = (s, p, ctx) => {
    const a = get(s.assets, p.asset, 'Aset');
    need(a.status === 'ACTIVE', 'STATE', 'Jadwal hanya untuk aset aktif');
    mntScope(s, ctx, a.org);
    msValidate(s, p);
    const act = String(p.activity).trim();
    need(!(s.mschedules || []).some((x) => x.asset === a.id && x.status === 'ACTIVE' && x.activity.toLowerCase() === act.toLowerCase()), 'DUPLICATE', 'Aset ini sudah punya jadwal aktif untuk aktivitas yang sama');
    s.mschedules = s.mschedules || [];
    const max = s.mschedules.reduce((m, x) => Math.max(m, +x.id.slice(3) || 0), 0);
    const ms = { id: 'MS-' + String(max + 1).padStart(4, '0'), asset: a.id, activity: act, freq: +p.freq, unit: p.unit, method: p.method, anchor: p.anchor, lastDone: null, next: p.anchor, seq: 0, pic: ctx.user.id,
      reminders: { ...S.MNT.REM_DEFAULT, ...(p.reminders || {}) }, status: 'ACTIVE', note: p.note ? String(p.note).trim() : '', occ: [], createdBy: ctx.user.id, createdAt: ctx.now, history: [] };
    hist(ms, ctx, 'CREATE', `${ms.freq} ${S.MNT.UNITS[ms.unit]} · ${S.MNT.METHODS[ms.method]} · mulai ${ms.anchor}`);
    s.mschedules.push(ms);
    log(s, ctx, 'ms.create', ms.id, `${a.id} · ${act}`);
    return ms;
  };
  H['ms.update'] = (s, p, ctx) => {
    const ms = get(s.mschedules || [], p.id, 'Jadwal');
    need(ms.status !== 'CANCELLED', 'STATE', 'Jadwal sudah dibatalkan');
    const a = S.asset(s, ms.asset);
    mntScope(s, ctx, a && a.org);
    const nx = { activity: p.activity !== undefined ? p.activity : ms.activity, freq: p.freq !== undefined ? p.freq : ms.freq, unit: p.unit || ms.unit, method: p.method || ms.method, reminders: p.reminders };
    msValidate(s, { ...nx, anchor: p.next }, ms);
    const before = `${ms.activity} · ${ms.freq} ${S.MNT.UNITS[ms.unit]} · ${S.MNT.METHODS[ms.method]} · next ${ms.next}`;
    const anchorChanged = p.next && p.next !== ms.next;
    Object.assign(ms, { activity: String(nx.activity).trim(), freq: +nx.freq, unit: nx.unit, method: nx.method });
    if (p.reminders) ms.reminders = { ...ms.reminders, ...p.reminders };
    if (anchorChanged) {
      need(p.reason && String(p.reason).trim().length >= 5, 'VALIDATION', 'Alasan reschedule wajib');
      ms.next = p.next;
      if (ms.method === 'FIXED') { ms.anchor = p.next; ms.seq = 0; }
    }
    if (p.note !== undefined) ms.note = String(p.note).trim();
    hist(ms, ctx, anchorChanged ? 'RESCHEDULE' : 'UPDATE', `${before} → ${ms.activity} · ${ms.freq} ${S.MNT.UNITS[ms.unit]} · ${S.MNT.METHODS[ms.method]} · next ${ms.next}${p.reason ? ' — ' + p.reason : ''}`);
    log(s, ctx, 'ms.update', ms.id, anchorChanged ? 'Reschedule ' + ms.next : 'Update');
    return ms;
  };
  H['ms.setStatus'] = (s, p, ctx) => {
    const ms = get(s.mschedules || [], p.id, 'Jadwal');
    need(['ACTIVE', 'INACTIVE', 'CANCELLED'].includes(p.status) && p.status !== ms.status, 'VALIDATION', 'Status jadwal tidak valid');
    need(ms.status !== 'CANCELLED', 'STATE', 'Jadwal yang dibatalkan tidak dapat diaktifkan lagi');
    const a = S.asset(s, ms.asset);
    mntScope(s, ctx, a && a.org);
    if (p.status === 'ACTIVE') need(a && a.status === 'ACTIVE', 'STATE', 'Aset tidak aktif');
    need(p.reason && String(p.reason).trim().length >= 5, 'VALIDATION', 'Alasan wajib');
    const from = ms.status;
    ms.status = p.status;
    hist(ms, ctx, 'STATUS', `${from} → ${p.status}: ${String(p.reason).trim()}`);
    log(s, ctx, 'ms.setStatus', ms.id, p.status);
    return ms;
  };
  /* ===== NV-56 Asset Financial Center — NP-HAWK-FINANCE-NV56-001 (Aji "setuju semua" 2026-12-12 13:31 WITA, D1–D22) =====
     DEMO engine; semua kontrak NEW INTEGRATION REQUIRED dan wajib ditegakkan backend HAWK.
     Menggantikan asset.capitalize / asset.dispose lama (D21): tidak ada lagi kapitalisasi satu langkah, kapitalisasi oleh Asset PIC,
     atau pembuatan aset baru dari NV-56 — aset baru wajib lewat NV-53 (register → lengkapi info aktual).
     Peran (D1/D2): Asset PIC = ASSET (Diana) · Accounting = FINANCE · SPV Accounting = Meli (U-GAS) saja · Finance Manager = Asri (U-FIN) saja
     · Outlet = SUPERVISOR scope outlet aset (proxy). Approver ≠ pembuat / generator / reviewer dokumen yang sama; poster ≠ approver.
     Entitas akuntansi = proxy Business Unit (D3). Period lock belum ada (D4): periode tidak boleh di masa depan, berurutan, satu posting per aset per periode.
     Jurnal dibuat saat Post (setelah approval) langsung POSTED (D13) — tidak pernah PENDING_REVIEW di NV-51 sebelum approval. */
  S.AFC = {
    SPV: ['U-GAS'], // SPV Accounting (D1)
    FM: ['U-FIN'], // Finance Manager (D1)
    CUTOFF: '2026-10-31', // saldo awal migrasi (D7)
    FIRST_PERIOD: '2026-11', // batch depresiasi pertama (D7)
    ACC: {
      ASSET: '1510 Aset Tetap — Peralatan',
      ACCUM: '1519 Akumulasi Penyusutan',
      AUC: '1590 Aset Dalam Penyelesaian / Utang',
      DEP: '6220 Beban Penyusutan Aset Tetap', // akun baru D12
      LOSS: '7210 Rugi Pelepasan Aset',
      GAIN: '7220 Laba Pelepasan Aset', // akun baru D16
      RECV: '1130 Piutang Lain-lain — Penjualan Aset', // akun baru D16
      ACCRUED: '2130 Biaya Masih Harus Dibayar',
    },
    ACQ: { DIRECT: 'Direct Purchase', PROJECT: 'Construction / Project', MIGRATION: 'Existing Asset Migration', SUBSEQUENT: 'Subsequent Capitalization' },
    ACQ_BLOCKED: [], // D8 → Readiness K5 F3: Subsequent Capitalization dibuka (kebijakan DEMO)
    DEMO_POLICY: 'kebijakan DEMO — belum dikonfirmasi Accounting', // Readiness K5 F6
    METHOD: 'Garis lurus', // D9 — satu-satunya metode existing
    DSP_TYPES: { SALE: 'Sale', WRITE_OFF: 'Write-off', DONATION: 'Donation', SCRAP: 'Scrap' },
    CAP_OPEN: ['PENDING_VERIFICATION', 'RETURNED', 'PENDING_REVIEW', 'PENDING_APPROVAL', 'APPROVED'],
    DEP_OPEN: ['GENERATED', 'REVIEWED', 'APPROVED'],
    DSP_OPEN: ['PENDING_VERIFICATION', 'PENDING_REVIEW', 'PENDING_APPROVAL', 'APPROVED'],
    WARN_BELOW: 1000000, // D6: tanpa threshold minimum; hanya peringatan
  };
  const AFC = S.AFC;
  S.afcEntity = (s, org) => S.buOf(s, org);
  S.afcCc = (s, org) => {
    const c = S.ccOfOrg(s, org);
    if (c) return c.id;
    const bu = S.buOf(s, org);
    const x = s.costCenters.find((cc) => !cc.shared && S.buOf(s, cc.org) === bu);
    return (x || { id: 'CC-OFC-FIN' }).id;
  };
  S.ym = (d) => String(d || '').slice(0, 7);
  S.ymAdd = (ym, n) => S.addMonths(ym + '-01', n).slice(0, 7);
  S.ymEnd = (ym) => S.monthEnd(ym + '-01');
  S.ymDiff = (a, b) => { const [ya, ma] = a.split('-').map(Number); const [yb, mb] = b.split('-').map(Number); return (ya - yb) * 12 + (ma - mb); };
  /* Dasar finansial per aset. Aset lama (tanpa a.fin) = migrasi dengan formula lama (residu 0) — nilai hari ini tidak berubah (D7/D10). */
  S.afcBasis = (s, a) => {
    if (!a || !(a.cost > 0 && a.life > 0) || a.status === 'REGISTERED') return null;
    const f = a.fin || {};
    const residual = +f.residual || 0;
    const depreciable = Math.max(0, a.cost - residual);
    const monthly = depreciable / a.life;
    const opening = +f.openingAcc || 0;
    const depStart = f.depStart || AFC.FIRST_PERIOD;
    /* Readiness K5 F3/F4: perubahan prospektif — sisa nilai disusutkan rata atas sisa umur mulai periode `from` */
    const pr = f.prospect && f.prospect.months > 0 ? f.prospect : null;
    const m2 = pr ? Math.max(0, depreciable - pr.accAt) / pr.months : monthly;
    return { model: f.model || 'MIGRATION', cost: a.cost, residual, depreciable, life: a.life, monthly: m2, perPeriod: Math.round(m2), opening, depStart, readyForUse: f.readyForUse || null, prospect: pr };
  };
  S.afcLines = (s, assetId) => (s.depBatches || []).flatMap((b) => b.lines.filter((l) => l.asset === assetId).map((l) => ({ ...l, batch: b })));
  S.afcPostedAcc = (s, a) => { const b = S.afcBasis(s, a); if (!b) return null; return b.opening + U.sum(S.afcLines(s, a.id).filter((l) => l.batch.status === 'POSTED'), (l) => l.amount); };
  S.afcLastPosted = (s, a) => S.afcLines(s, a.id).filter((l) => l.batch.status === 'POSTED').map((l) => l.batch.period).sort().pop() || null;
  S.afcFully = (s, a) => { const b = S.afcBasis(s, a); return !!b && S.afcPostedAcc(s, a) >= b.depreciable - 0.5; };
  S.afcNbv = (s, a) => { const b = S.afcBasis(s, a); return b ? b.cost - S.afcPostedAcc(s, a) : null; };
  /* depresiasi per aset per periode — exclusion reasons, tanpa efek samping */
  S.afcDepFor = (s, a, period, exceptBatch) => {
    const b = S.afcBasis(s, a);
    if (!b) return { ex: 'Belum dikapitalisasi' };
    if (a.status === 'DISPOSED') return { ex: 'Aset sudah disposed (derecognized)' };
    if (period < b.depStart) return { ex: `Penyusutan mulai ${b.depStart}` };
    const dup = S.afcLines(s, a.id).find((l) => l.batch.period === period && l.batch.id !== exceptBatch && !['RETURNED', 'CANCELLED', 'REVERSED'].includes(l.batch.status));
    if (dup) return { ex: `Sudah ada di batch ${dup.batch.id} (${dup.batch.status})`, dup: dup.batch.id };
    const acc = S.afcPostedAcc(s, a);
    if (acc >= b.depreciable - 0.5) return { ex: 'Fully Depreciated', fully: true };
    const last = S.afcLastPosted(s, a);
    const need1 = last ? S.ymAdd(last, 1) : b.depStart;
    if (period !== need1) return { ex: period < need1 ? `Periode ${period} sudah lewat (berikutnya ${need1})` : `Periode ${need1} belum diposting (berurutan)` };
    const rem = b.depreciable - acc;
    const amount = Math.round(Math.min(b.perPeriod, rem) >= rem - 0.5 ? rem : b.perPeriod);
    return { amount, opening: b.cost - acc, closing: b.cost - acc - amount, accBefore: acc };
  };
  /* Jadwal (kalkulasi, belum diposting) untuk aset model NV-56 — dipakai S.depreciation */
  S.afcScheduled = (s, a, asOf) => {
    const b = S.afcBasis(s, a);
    const nOf = (from) => Math.max(0, S.ymDiff(S.ym(asOf), from) + (S.ymEnd(S.ym(asOf)) <= asOf ? 1 : 0));
    const n = nOf(b.depStart);
    const acc = b.prospect && S.ym(asOf) >= b.prospect.from ? Math.min(b.depreciable, b.prospect.accAt + b.monthly * Math.min(nOf(b.prospect.from), b.prospect.months)) : Math.min(b.depreciable, (b.prospect ? (b.depreciable / a.life) : b.monthly) * Math.min(n, b.life));
    return { monthly: b.monthly, accumulated: acc, book: a.cost - acc, ageRatio: Math.min(1, n / a.life) };
  };
  const afcSpv = (ctx) => need(AFC.SPV.includes(ctx.user.id), 'FORBIDDEN', 'Hanya SPV Accounting (Meli) yang berwenang');
  const afcFm = (ctx) => need(AFC.FM.includes(ctx.user.id), 'FORBIDDEN', 'Approval disposal hanya oleh Finance Manager (Asri)');
  const afcAsset = (ctx) => need(ctx.user.role === 'ASSET', 'FORBIDDEN', 'Hanya Asset PIC');
  const afcAcct = (ctx) => need(ctx.user.role === 'FINANCE', 'FORBIDDEN', 'Hanya Accounting (Finance)');
  const isoDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const money = (v, label, allowZero = true) => { const n = +v; need(v !== '' && v !== null && v !== undefined && isFinite(n) && (allowZero ? n >= 0 : n > 0), 'VALIDATION', label + ' wajib angka ' + (allowZero ? '≥ 0' : '> 0')); return Math.round(n); };
  const afcHist = (d, ctx, action, note) => (d.history = d.history || []).push({ ts: ctx.now, by: ctx.user.id, action, note: note || '' });
  const afcPhotos = (v) => { const ph = v || []; need(Array.isArray(ph) && ph.length <= 3 && ph.every((x) => typeof x === 'string' && /^data:image\//.test(x)), 'VALIDATION', 'Bukti harus berupa file gambar asli (maks. 3)'); return ph.slice(0, 3); };
  /* Posting atomik lewat engine jurnal + status POSTED (gl.post) — tanpa PENDING_REVIEW yang bisa di-bulk-post NV-51 */
  const afcPostJournal = (s, ctx, source, kind, lines, memo, entity) => {
    const id = journal(s, ctx, source, kind, lines.filter((l) => Math.round(l.dr) || Math.round(l.cr)).map((l) => ({ ...l, dr: Math.round(l.dr), cr: Math.round(l.cr) })), memo);
    const j = s.journals.find((x) => x.id === id);
    Object.assign(j, { status: 'POSTED', postedBy: ctx.user.id, postedAt: ctx.now, entity, origin: 'NV-56' });
    log(s, ctx, 'gl.post', j.id, 'Diposting dari NV-56 Asset Financial Center (simulasi)');
    return id;
  };
  const afcFailOrPost = (doc, ctx, errs) => {
    if (!errs.length) return false;
    doc.postStatus = 'FAILED';
    doc.postError = errs.join('; ');
    afcHist(doc, ctx, 'POST_FAILED', doc.postError);
    return true;
  };

  /* ---------- Capitalization (IMP-03/04/05) ---------- */
  const capOf = (s, id) => get(s.capitalizations || [], id, 'Dokumen kapitalisasi');
  const capOpen = (s, assetId) => (s.capitalizations || []).find((c) => c.asset === assetId && AFC.CAP_OPEN.includes(c.status));
  S.afcCapOpen = capOpen;
  H['cap.ready'] = (s, p, ctx) => {
    afcAsset(ctx);
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'REGISTERED', 'STATE', 'Ready for Use hanya untuk aset Registered (belum dikapitalisasi)');
    need(a.completedAt, 'STATE', 'Lengkapi informasi aktual aset (Stage 2, NV-53) sebelum konfirmasi siap pakai');
    need(isoDate(p.acquired), 'VALIDATION', 'Acquisition Date wajib');
    need(isoDate(p.readyForUse), 'VALIDATION', 'Ready for Use Date wajib');
    need(p.readyForUse >= p.acquired, 'VALIDATION', 'Ready for Use Date tidak boleh sebelum Acquisition Date');
    need(p.readyForUse <= s.meta.demoDate, 'VALIDATION', 'Ready for Use Date tidak boleh di masa depan');
    const c = capOpen(s, a.id);
    need(!c || c.status === 'RETURNED', 'STATE', `Dokumen ${c && c.id} sedang diproses Accounting — tanggal terkunci`);
    a.acquiredPlan = p.acquired;
    a.ready = { acquired: p.acquired, readyForUse: p.readyForUse, by: ctx.user.id, at: ctx.now, note: String(p.note || '').trim() };
    accHist(a, ctx, `Ready for Use dikonfirmasi: ${p.readyForUse} (perolehan ${p.acquired})`);
    log(s, ctx, 'cap.ready', a.id, p.readyForUse);
    return a;
  };
  H['cap.submit'] = (s, p, ctx) => {
    afcAsset(ctx);
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    if (p.acqType === 'SUBSEQUENT') return capSubmitSub(s, p, ctx, a);
    need(a.status === 'REGISTERED' && a.completedAt, 'STATE', 'Hanya aset Registered dengan informasi aktual lengkap (NV-53 Stage 2)');
    need(a.ready && a.ready.readyForUse, 'STATE', 'Konfirmasi Ready for Use Date terlebih dahulu');
    need(AFC.ACQ[p.acqType], 'VALIDATION', 'Acquisition Type wajib');
    need(!AFC.ACQ_BLOCKED.includes(p.acqType) && p.acqType !== 'MIGRATION', 'BLOCKED', `${AFC.ACQ[p.acqType]} belum tersedia — menunggu kebijakan & mekanisme Accounting`);
    const ref = String(p.acqRef || '').trim();
    need(ref.length >= 3, 'VALIDATION', 'Acquisition Reference wajib (nomor PR / PO / GRN / Bill / dokumen perolehan, atau kode proyek)');
    if (p.acqType === 'PROJECT') need(s.projects.some((x) => x.id === ref), 'VALIDATION', 'Kode proyek tidak ditemukan');
    const open = capOpen(s, a.id);
    if (open) {
      need(open.status === 'RETURNED', 'DUPLICATE', `Aset sudah punya dokumen kapitalisasi terbuka ${open.id}`);
      Object.assign(open, { acqType: p.acqType, acqRef: ref, notes: String(p.notes || '').trim(), photos: afcPhotos(p.photos), readyForUse: a.ready.readyForUse, acquired: a.ready.acquired, status: 'PENDING_VERIFICATION', submittedBy: ctx.user.id, submittedAt: ctx.now });
      afcHist(open, ctx, 'RESUBMIT', open.notes);
      log(s, ctx, 'cap.submit', open.id, 'RESUBMIT');
      return open;
    }
    s.capitalizations = s.capitalizations || [];
    const id = U.nextId(s, 'CS');
    const c = { id, ref: null, asset: a.id, org: a.org, entity: S.afcEntity(s, a.org), acqType: p.acqType, acqRef: ref, acquired: a.ready.acquired, readyForUse: a.ready.readyForUse, confirmedBy: a.ready.by, notes: String(p.notes || '').trim(), photos: afcPhotos(p.photos), receiving: 'Diterima (NV-53 Stage 2 ' + String(a.completedAt).slice(0, 10) + ')', status: 'PENDING_VERIFICATION', postStatus: 'NOT_POSTED', submittedBy: ctx.user.id, submittedAt: ctx.now, history: [] };
    afcHist(c, ctx, 'SUBMIT', `${AFC.ACQ[c.acqType]} · ${ref}`);
    s.capitalizations.unshift(c);
    accHist(a, ctx, 'Diajukan untuk kapitalisasi (' + id + ')', id);
    log(s, ctx, 'cap.submit', id, a.id);
    return c;
  };
  /* Readiness K5 F3: Subsequent Capitalization — aset Active, alur sama dengan kapitalisasi (verify → create → approve SPV → post) */
  const capSubmitSub = (s, p, ctx, a) => {
    need(a.status === 'ACTIVE' && S.afcBasis(s, a), 'STATE', 'Subsequent capitalization hanya untuk aset Active yang sudah punya nilai finansial');
    need(!S.afcDspOpen(s, a.id), 'STATE', 'Aset punya dokumen disposal terbuka');
    need(isoDate(p.date) && p.date <= s.meta.demoDate, 'VALIDATION', 'Tanggal penambahan / perbaikan wajib (tidak di masa depan)');
    const ref = String(p.acqRef || '').trim();
    need(ref.length >= 3, 'VALIDATION', 'Referensi dokumen penambahan wajib (PO / GRN / Bill / dokumen pekerjaan)');
    need(String(p.notes || '').trim().length >= 5, 'VALIDATION', 'Jelaskan komponen / perbaikan yang menambah manfaat aset (min. 5 karakter)');
    const open = capOpen(s, a.id);
    if (open) {
      need(open.status === 'RETURNED' && open.acqType === 'SUBSEQUENT', 'DUPLICATE', `Aset sudah punya dokumen kapitalisasi terbuka ${open.id}`);
      Object.assign(open, { acqRef: ref, notes: String(p.notes).trim(), photos: afcPhotos(p.photos), acquired: p.date, readyForUse: p.date, status: 'PENDING_VERIFICATION', submittedBy: ctx.user.id, submittedAt: ctx.now });
      afcHist(open, ctx, 'RESUBMIT', open.notes);
      log(s, ctx, 'cap.submit', open.id, 'RESUBMIT');
      return open;
    }
    s.capitalizations = s.capitalizations || [];
    const id = U.nextId(s, 'CS');
    const c = { id, ref: null, asset: a.id, org: a.org, entity: S.afcEntity(s, a.org), acqType: 'SUBSEQUENT', acqRef: ref, acquired: p.date, readyForUse: p.date, confirmedBy: ctx.user.id, notes: String(p.notes).trim(), photos: afcPhotos(p.photos), receiving: 'Penambahan pada aset Active (' + a.id + ')', status: 'PENDING_VERIFICATION', postStatus: 'NOT_POSTED', submittedBy: ctx.user.id, submittedAt: ctx.now, policy: AFC.DEMO_POLICY, history: [] };
    afcHist(c, ctx, 'SUBMIT', `${AFC.ACQ.SUBSEQUENT} · ${ref}`);
    s.capitalizations.unshift(c);
    accHist(a, ctx, 'Diajukan subsequent capitalization (' + id + ')', id);
    log(s, ctx, 'cap.submit', id, a.id + ' SUBSEQUENT');
    return c;
  };
  S.afcNextDep = (s, a) => { const b = S.afcBasis(s, a); if (!b) return null; const last = S.afcLastPosted(s, a); return last ? S.ymAdd(last, 1) : b.depStart; };
  S.afcInOpenBatch = (s, assetId) => S.afcLines(s, assetId).some((l) => AFC.DEP_OPEN.includes(l.batch.status));
  H['cap.verify'] = (s, p, ctx) => {
    afcAcct(ctx);
    const c = capOf(s, p.id);
    need(c.status === 'PENDING_VERIFICATION', 'STATE', 'Dokumen tidak menunggu verifikasi nilai');
    if (p.decision === 'RETURN' || p.decision === 'REJECT') {
      need(String(p.note || '').trim().length >= 5, 'VALIDATION', 'Catatan wajib (min. 5 karakter)');
      c.status = p.decision === 'RETURN' ? 'RETURNED' : 'REJECTED';
      if (c.status === 'REJECTED') Object.assign(c, { rejectedBy: ctx.user.id, rejectedAt: ctx.now });
      c.returnNote = String(p.note).trim();
      afcHist(c, ctx, p.decision, c.returnNote);
      log(s, ctx, 'cap.verify', c.id, p.decision);
      return c;
    }
    need(p.decision === 'VERIFY', 'VALIDATION', 'Keputusan tidak dikenal');
    const v = { purchase: money(p.purchase, 'Purchase Value', false), discount: money(p.discount || 0, 'Discount'), tax: money(p.tax || 0, 'Non-creditable Tax'), addCost: money(p.addCost || 0, 'Additional Capitalizable Cost') };
    need(v.discount < v.purchase, 'VALIDATION', 'Discount tidak boleh ≥ Purchase Value');
    v.total = v.purchase - v.discount + v.tax + v.addCost;
    need(v.addCost === 0 || String(p.addNote || '').trim().length >= 5, 'VALIDATION', 'Jelaskan Additional Capitalizable Cost (pengiriman / instalasi yang memenuhi kebijakan) — tidak semua biaya dapat dikapitalisasi');
    Object.assign(c, { value: { ...v, addNote: String(p.addNote || '').trim(), docRefs: String(p.docRefs || c.acqRef).trim() }, status: 'PENDING_REVIEW', verifiedBy: ctx.user.id, verifiedAt: ctx.now, belowWarn: v.total < AFC.WARN_BELOW });
    afcHist(c, ctx, 'VERIFY', `Total ${U.rp(v.total)}`);
    log(s, ctx, 'cap.verify', c.id, 'VERIFY');
    return c;
  };
  H['cap.create'] = (s, p, ctx) => {
    afcAcct(ctx);
    const c = capOf(s, p.id);
    need(c.status === 'PENDING_REVIEW', 'STATE', 'Nilai perolehan belum diverifikasi');
    const life = +p.life;
    need(Number.isInteger(life) && life >= 1 && life <= 600, 'VALIDATION', 'Useful Life wajib bilangan bulat 1–600 bulan');
    const residual = money(p.residual || 0, 'Residual Value');
    need(residual < c.value.total, 'VALIDATION', 'Residual Value harus < Total Capitalized Value');
    const a = get(s.assets, c.asset, 'Aset');
    if (c.acqType === 'SUBSEQUENT') {
      need(a.status === 'ACTIVE', 'STATE', 'Aset tidak Active');
      const res2 = p.residual === undefined || p.residual === null || p.residual === '' ? +((a.fin || {}).residual || 0) : money(p.residual, 'Residual Value');
      need(res2 < a.cost + c.value.total - S.afcPostedAcc(s, a), 'VALIDATION', 'Residual Value harus < nilai buku setelah penambahan');
      if (!c.ref) c.ref = U.nextId(s, 'CAP');
      Object.assign(c, { capDate: s.meta.demoDate, life, remLife: life, residual: res2, method: AFC.METHOD, category: AFC.ACC.ASSET, depStart: S.afcNextDep(s, a), entity: S.afcEntity(s, a.org), mapping: { dr: AFC.ACC.ASSET, cr: AFC.ACC.AUC }, status: 'PENDING_APPROVAL', createdBy: ctx.user.id, createdAt: ctx.now, approvedBy: null, approvedAt: null });
      afcHist(c, ctx, 'CREATE', `${c.ref} · subsequent · sisa umur ${life} bln · residu ${U.rp(res2)} (prospektif — ${AFC.DEMO_POLICY})`);
      log(s, ctx, 'cap.create', c.id, c.ref);
      return c;
    }
    need(a.status === 'REGISTERED', 'DUPLICATE', 'Aset sudah dikapitalisasi');
    const entity = S.afcEntity(s, a.org);
    need(entity, 'MAPPING', 'Entitas akuntansi (BU) aset tidak ditemukan');
    if (!c.ref) c.ref = U.nextId(s, 'CAP');
    Object.assign(c, { capDate: s.meta.demoDate, life, residual, method: AFC.METHOD, category: AFC.ACC.ASSET, depStart: S.ymAdd(S.ym(c.readyForUse), 1), entity, mapping: { dr: AFC.ACC.ASSET, cr: AFC.ACC.AUC }, status: 'PENDING_APPROVAL', createdBy: ctx.user.id, createdAt: ctx.now, approvedBy: null, approvedAt: null });
    afcHist(c, ctx, 'CREATE', `${c.ref} · umur ${life} bln · residu ${U.rp(residual)}`);
    log(s, ctx, 'cap.create', c.id, c.ref);
    return c;
  };
  H['cap.approve'] = (s, p, ctx) => {
    afcSpv(ctx);
    const c = capOf(s, p.id);
    need(c.status === 'PENDING_APPROVAL', 'STATE', 'Dokumen tidak menunggu approval');
    need(c.createdBy !== ctx.user.id && c.verifiedBy !== ctx.user.id, 'SOD', 'Pembuat / verifikator tidak boleh menyetujui dokumennya sendiri');
    const note = String(p.note || '').trim();
    if (p.decision === 'APPROVE') {
      Object.assign(c, { status: 'APPROVED', approvedBy: ctx.user.id, approvedAt: ctx.now, approvedTotal: c.value.total });
    } else {
      need(['RETURN', 'REJECT'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Return / Reject');
      c.status = p.decision === 'RETURN' ? 'PENDING_REVIEW' : 'REJECTED';
      c.returnNote = note;
      if (c.status === 'REJECTED') Object.assign(c, { rejectedBy: ctx.user.id, rejectedAt: ctx.now });
    }
    afcHist(c, ctx, p.decision, note);
    log(s, ctx, 'cap.approve', c.id, p.decision);
    return c;
  };
  H['cap.post'] = (s, p, ctx) => {
    afcAcct(ctx);
    const c = capOf(s, p.id);
    need(c.status === 'APPROVED', 'STATE', c.status === 'CAPITALIZED' ? 'Sudah diposting (Already Posted)' : 'Belum disetujui SPV Accounting');
    need(c.approvedBy !== ctx.user.id, 'SOD', 'Approver tidak boleh memposting dokumen yang ia setujui');
    const a = get(s.assets, c.asset, 'Aset');
    if (c.acqType === 'SUBSEQUENT') return capPostSub(s, ctx, c, a);
    const errs = [];
    if (a.status !== 'REGISTERED') errs.push('Duplicate: aset sudah dikapitalisasi');
    if (!c.entity || c.entity !== S.afcEntity(s, a.org)) errs.push('Entitas akuntansi tidak valid / berubah');
    if (c.capDate > s.meta.demoDate) errs.push('Periode akuntansi belum terbuka');
    if (c.approvedTotal !== c.value.total) errs.push('Nilai berubah setelah approval');
    if (afcFailOrPost(c, ctx, errs)) { log(s, ctx, 'cap.post', c.id, 'FAILED'); return c; }
    const cc = S.afcCc(s, a.org);
    const jv = afcPostJournal(s, ctx, a.id, 'CAPITALIZATION', [{ acc: AFC.ACC.ASSET, cc, dr: c.value.total, cr: 0 }, { acc: AFC.ACC.AUC, cc, dr: 0, cr: c.value.total }], `Kapitalisasi ${c.ref} ${a.name}`, c.entity);
    Object.assign(a, { acquired: c.acquired, cost: c.value.total, life: c.life, method: AFC.METHOD, status: 'ACTIVE', lastService: a.lastService || c.readyForUse, serviceIntervalDays: a.serviceIntervalDays || 180, source: c.acqType === 'PROJECT' ? c.acqRef : a.source || null, capitalizedBy: ctx.user.id, capitalizedAt: ctx.now, capJournal: jv, capRef: c.ref,
      fin: { model: 'NV56', residual: c.residual, depStart: c.depStart, readyForUse: c.readyForUse, openingAcc: 0, capDoc: c.id } });
    Object.assign(c, { status: 'CAPITALIZED', postStatus: 'POSTED', postedBy: ctx.user.id, postedAt: ctx.now, postDate: s.meta.demoDate, journal: jv, postError: null });
    afcHist(c, ctx, 'POST', jv);
    accHist(a, ctx, `Kapitalisasi ${c.ref} diposting (${U.rp(c.value.total)}, jurnal ${jv})`, c.ref);
    log(s, ctx, 'cap.post', c.id, jv);
    return c;
  };
  const capPostSub = (s, ctx, c, a) => {
    const errs = [];
    if (a.status !== 'ACTIVE') errs.push('Aset tidak Active');
    if (S.afcInOpenBatch(s, a.id)) errs.push('Aset ada di batch depresiasi yang belum diposting — selesaikan / batalkan batch dulu');
    if (!c.entity || c.entity !== S.afcEntity(s, a.org)) errs.push('Entitas akuntansi tidak valid / berubah');
    if (c.approvedTotal !== c.value.total) errs.push('Nilai berubah setelah approval');
    if (afcFailOrPost(c, ctx, errs)) { log(s, ctx, 'cap.post', c.id, 'FAILED'); return c; }
    const cc = S.afcCc(s, a.org);
    const from = S.afcNextDep(s, a);
    const accAt = S.afcPostedAcc(s, a);
    const jv = afcPostJournal(s, ctx, a.id, 'SUBSEQUENT', [{ acc: AFC.ACC.ASSET, cc, dr: c.value.total, cr: 0 }, { acc: AFC.ACC.AUC, cc, dr: 0, cr: c.value.total }], `Subsequent capitalization ${c.ref} ${a.name} [${AFC.DEMO_POLICY}]`, c.entity);
    const f = a.fin || {};
    c.prev = { cost: a.cost, residual: f.residual === undefined ? null : f.residual, life: a.life, prospect: f.prospect || null };
    a.cost += c.value.total;
    a.fin = { ...f, residual: c.residual, prospect: { from, accAt, months: c.remLife, by: c.id } };
    a.life = Math.max(0, S.ymDiff(from, f.depStart || AFC.FIRST_PERIOD)) + c.remLife;
    Object.assign(c, { status: 'CAPITALIZED', postStatus: 'POSTED', postedBy: ctx.user.id, postedAt: ctx.now, postDate: s.meta.demoDate, journal: jv, postError: null, prospectFrom: from });
    afcHist(c, ctx, 'POST', jv);
    accHist(a, ctx, `Subsequent capitalization ${c.ref} diposting (+${U.rp(c.value.total)}, jurnal ${jv}); penyusutan prospektif mulai ${from} atas sisa ${c.remLife} bln`, c.ref);
    log(s, ctx, 'cap.post', c.id, jv);
    return c;
  };
  H['cap.cancel'] = (s, p, ctx) => {
    const c = capOf(s, p.id);
    need(['PENDING_VERIFICATION', 'RETURNED', 'PENDING_REVIEW'].includes(c.status), 'STATE', 'Dokumen yang sudah dibuat Accounting tidak dapat dibatalkan dari sini');
    need((ctx.user.role === 'ASSET' && c.submittedBy === ctx.user.id) || ctx.user.role === 'FINANCE', 'FORBIDDEN', 'Hanya pengaju atau Accounting');
    need(String(p.reason || '').trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    c.status = 'CANCELLED';
    afcHist(c, ctx, 'CANCEL', String(p.reason).trim());
    log(s, ctx, 'cap.cancel', c.id, p.reason);
    return c;
  };

  /* ---------- Depreciation batch (IMP-06/07/08) ---------- */
  const depOf = (s, id) => get(s.depBatches || [], id, 'Batch depresiasi');
  const depHash = (lines) => lines.map((l) => `${l.asset}:${l.amount}:${l.opening}`).join('|');
  S.afcEligible = (s, entity, outlet, period, exceptBatch) => {
    const lines = [];
    const excluded = [];
    s.assets.filter((a) => a.cost > 0 && a.status !== 'REGISTERED' && S.afcEntity(s, a.org) === entity && (!outlet || a.org === outlet)).forEach((a) => {
      const d = S.afcDepFor(s, a, period, exceptBatch);
      if (d.ex) excluded.push({ asset: a.id, reason: d.ex, fully: !!d.fully });
      else lines.push({ asset: a.id, org: a.org, cc: S.afcCc(s, a.org), amount: d.amount, opening: d.opening, closing: d.closing, accBefore: d.accBefore, accAfter: d.accBefore + d.amount });
    });
    return { lines, excluded };
  };
  H['dep.generate'] = (s, p, ctx) => {
    afcAcct(ctx);
    need(p.entity && S.bus(s).some((b) => b.id === p.entity), 'VALIDATION', 'Entitas akuntansi (proxy BU) wajib dipilih');
    if (p.outlet) need(S.buOf(s, p.outlet) === p.entity, 'VALIDATION', 'Outlet bukan bagian entitas yang dipilih');
    need(/^\d{4}-\d{2}$/.test(String(p.period || '')), 'VALIDATION', 'Periode akuntansi wajib (YYYY-MM)');
    need(p.period <= S.ym(s.meta.demoDate), 'PERIOD', 'Periode masa depan tidak dapat diproses');
    const { lines, excluded } = S.afcEligible(s, p.entity, p.outlet || null, p.period);
    need(lines.length, 'NO_ELIGIBLE', 'Tidak ada aset eligible untuk entitas / outlet / periode ini');
    s.depBatches = s.depBatches || [];
    const id = U.nextId(s, 'DEP');
    lines.forEach((l, i) => (l.ref = `${id}-${String(i + 1).padStart(2, '0')}`));
    const b = { id, entity: p.entity, outlet: p.outlet || null, period: p.period, lines, excluded, total: U.sum(lines, (l) => l.amount), hash: depHash(lines), status: 'GENERATED', postStatus: 'NOT_POSTED', generatedBy: ctx.user.id, generatedAt: ctx.now, history: [] };
    afcHist(b, ctx, 'GENERATE', `${lines.length} aset · ${U.rp(b.total)} · dikecualikan ${excluded.length}`);
    s.depBatches.unshift(b);
    log(s, ctx, 'dep.generate', id, `${p.entity} ${p.period}`);
    return b;
  };
  H['dep.review'] = (s, p, ctx) => {
    afcSpv(ctx);
    const b = depOf(s, p.id);
    need(b.status === 'GENERATED', 'STATE', 'Batch tidak menunggu review');
    need(b.generatedBy !== ctx.user.id, 'SOD', 'Generator batch tidak boleh mereview batch sendiri');
    const note = String(p.note || '').trim();
    if (p.decision === 'RETURN') { need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Return'); b.status = 'RETURNED'; b.returnNote = note; }
    else { need(p.decision === 'REVIEW', 'VALIDATION', 'Keputusan tidak dikenal'); Object.assign(b, { status: 'REVIEWED', reviewedBy: ctx.user.id, reviewedAt: ctx.now, reviewedHash: b.hash }); }
    afcHist(b, ctx, p.decision, note);
    log(s, ctx, 'dep.review', b.id, p.decision);
    return b;
  };
  H['dep.approve'] = (s, p, ctx) => {
    afcSpv(ctx);
    const b = depOf(s, p.id);
    need(b.status === 'REVIEWED', 'STATE', 'Batch belum direview');
    need(b.generatedBy !== ctx.user.id, 'SOD', 'Generator batch tidak boleh menyetujui batch sendiri');
    const note = String(p.note || '').trim();
    if (p.decision === 'RETURN') { need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Return'); b.status = 'RETURNED'; b.returnNote = note; }
    else { need(p.decision === 'APPROVE', 'VALIDATION', 'Keputusan tidak dikenal'); need(b.reviewedHash === b.hash, 'STATE', 'Nilai batch berbeda dari yang direview'); Object.assign(b, { status: 'APPROVED', approvedBy: ctx.user.id, approvedAt: ctx.now, approvedHash: b.hash, approvedTotal: b.total }); }
    afcHist(b, ctx, p.decision, note);
    log(s, ctx, 'dep.approve', b.id, p.decision);
    return b;
  };
  H['dep.post'] = (s, p, ctx) => {
    afcAcct(ctx);
    const b = depOf(s, p.id);
    need(b.status === 'APPROVED', 'STATE', b.status === 'POSTED' ? 'Batch sudah diposting (Already Posted)' : 'Batch belum disetujui SPV Accounting');
    need(b.approvedBy !== ctx.user.id, 'SOD', 'Approver tidak boleh memposting batch yang ia setujui');
    /* D14: hitung ulang; nilai berbeda dari yang disetujui → Posting Failed, tanpa jurnal (atomik) */
    const errs = [];
    const fresh = b.lines.map((l) => { const a = S.asset(s, l.asset); const d = S.afcDepFor(s, a, b.period, b.id); return d.ex ? null : `${l.asset}:${d.amount}:${d.opening}`; });
    if (fresh.some((x) => x === null) || fresh.join('|') !== b.approvedHash) errs.push('Nilai / eligibilitas berubah setelah approval — batalkan batch & generate ulang');
    if (b.period > S.ym(s.meta.demoDate)) errs.push('Periode akuntansi belum terbuka');
    if (afcFailOrPost(b, ctx, errs)) { log(s, ctx, 'dep.post', b.id, 'FAILED'); return b; }
    const byCc = {};
    b.lines.forEach((l) => (byCc[l.cc] = (byCc[l.cc] || 0) + l.amount));
    const jl = [];
    Object.entries(byCc).forEach(([cc, v]) => { jl.push({ acc: AFC.ACC.DEP, cc, dr: v, cr: 0 }); jl.push({ acc: AFC.ACC.ACCUM, cc, dr: 0, cr: v }); });
    const jv = afcPostJournal(s, ctx, b.id, 'DEPRECIATION', jl, `Penyusutan ${b.period} · ${S.orgName(s, b.entity)}${b.outlet ? ' · ' + S.orgName(s, b.outlet) : ''}`, b.entity);
    Object.assign(b, { status: 'POSTED', postStatus: 'POSTED', postedBy: ctx.user.id, postedAt: ctx.now, journal: jv, postError: null });
    afcHist(b, ctx, 'POST', jv);
    b.lines.forEach((l) => accHist(S.asset(s, l.asset), ctx, `Penyusutan ${b.period} ${U.rp(l.amount)} diposting (${jv})`, b.id));
    log(s, ctx, 'dep.post', b.id, jv);
    return b;
  };
  H['dep.cancel'] = (s, p, ctx) => {
    afcAcct(ctx);
    const b = depOf(s, p.id);
    need(['GENERATED', 'RETURNED'].includes(b.status) || (b.status === 'APPROVED' && b.postStatus === 'FAILED'), 'STATE', 'Hanya batch Generated / Returned / Posting Failed yang dapat dibatalkan');
    need(String(p.reason || '').trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    b.status = 'CANCELLED';
    afcHist(b, ctx, 'CANCEL', String(p.reason).trim());
    log(s, ctx, 'dep.cancel', b.id, p.reason);
    return b;
  };

  /* ---------- Disposal (IMP-09/10/11) ---------- */
  const dspOf = (s, id) => get(s.disposals || [], id, 'Dokumen disposal');
  S.afcDspOpen = (s, assetId) => (s.disposals || []).find((d) => d.asset === assetId && (AFC.DSP_OPEN.includes(d.status) || (d.status === 'APPROVED')));
  const dspBack = (s, d, ctx) => { const a = S.asset(s, d.asset); if (a && a.status === 'PENDING_DISPOSAL') { a.status = d.prevStatus || 'ACTIVE'; accHist(a, ctx, `Disposal ${d.id} ${d.status === 'REJECTED' ? 'ditolak' : 'dibatalkan'} — status aset kembali ${a.status}`, d.id); } };
  H['dsp.create'] = (s, p, ctx) => {
    afcAsset(ctx);
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'ACTIVE', 'STATE', 'Disposal hanya untuk aset Active (yang sudah dikapitalisasi)');
    need(S.afcBasis(s, a), 'STATE', 'Aset belum punya nilai finansial');
    need(!S.afcDspOpen(s, a.id), 'DUPLICATE', 'Aset sudah punya dokumen disposal terbuka');
    need(AFC.DSP_TYPES[p.type], 'VALIDATION', 'Disposal Type wajib');
    const missing = !!p.missing;
    need(!missing || p.type === 'WRITE_OFF', 'VALIDATION', 'Aset hilang hanya dapat diproses sebagai Write-off (D15)');
    need(missing || S.isOutlet(s, a.org), 'BLOCKED', 'Aset non-outlet: eksekusi fisik belum punya PIC lokasi (D20) — disposal fisik belum dapat diusulkan');
    need(String(p.reason || '').trim().length >= 5, 'VALIDATION', 'Disposal Reason wajib (min. 5 karakter)');
    need(!p.proposedDate || isoDate(p.proposedDate), 'VALIDATION', 'Proposed Disposal Date tidak valid');
    need((S.assetQty(a) || 1) === 1 || p.full !== false, 'BLOCKED', 'Partial disposal (sebagian qty) belum didukung (D18)');
    s.disposals = s.disposals || [];
    const id = U.nextId(s, 'DSP');
    const d = { id, asset: a.id, org: a.org, entity: S.afcEntity(s, a.org), date: s.meta.demoDate, type: p.type, missing, reason: String(p.reason).trim(), proposedDate: p.proposedDate || null, refs: String(p.refs || '').trim(), photos: afcPhotos(p.photos), notes: String(p.notes || '').trim(), condition: a.condition || '', prevStatus: a.status,
      status: 'PENDING_VERIFICATION', approval: 'PENDING', physical: 'NOT_EXECUTED', postStatus: 'NOT_POSTED', requestedBy: ctx.user.id, createdAt: ctx.now, history: [] };
    afcHist(d, ctx, 'CREATE', `${AFC.DSP_TYPES[d.type]}${missing ? ' · aset hilang' : ''} · ${d.reason}`);
    s.disposals.unshift(d);
    a.status = 'PENDING_DISPOSAL';
    accHist(a, ctx, `Usulan disposal ${id} (${AFC.DSP_TYPES[d.type]}): ${d.reason}`, id);
    log(s, ctx, 'dsp.create', id, a.id);
    return d;
  };
  H['dsp.verify'] = (s, p, ctx) => {
    afcAsset(ctx);
    const d = dspOf(s, p.id);
    need(d.status === 'PENDING_VERIFICATION', 'STATE', 'Dokumen tidak menunggu verifikasi fisik');
    need(d.type, 'STATE', 'Lengkapi jenis & alasan disposal (dokumen migrasi) terlebih dahulu');
    need(S.ACC.CONDITIONS.includes(p.condition) || d.missing, 'VALIDATION', 'Kondisi fisik wajib dipilih');
    need(String(p.note || '').trim().length >= 5, 'VALIDATION', 'Hasil verifikasi wajib diisi');
    if (d.missing) need(String(p.refs || d.refs || '').trim().length >= 3, 'VALIDATION', 'Aset hilang: referensi Asset Opname / investigasi (NV-53) wajib — bukti fisik tidak direkayasa');
    const ph = afcPhotos(p.photos);
    need(d.missing || ph.length || d.photos.length, 'VALIDATION', 'Bukti foto kondisi fisik wajib (maks. 3)');
    Object.assign(d, { verify: { condition: d.missing ? 'Tidak ditemukan' : p.condition, note: String(p.note).trim(), photos: ph, refs: String(p.refs || '').trim() }, refs: String(p.refs || d.refs || '').trim(), status: 'PENDING_REVIEW', verifiedBy: ctx.user.id, verifiedAt: ctx.now });
    afcHist(d, ctx, 'VERIFY', d.verify.condition + ' · ' + d.verify.note);
    log(s, ctx, 'dsp.verify', d.id, d.verify.condition);
    return d;
  };
  S.afcDspCarry = (s, d) => { const a = S.asset(s, d.asset); return a ? { cost: a.cost, acc: S.afcPostedAcc(s, a), nbv: S.afcNbv(s, a) } : null; };
  H['dsp.review'] = (s, p, ctx) => {
    afcAcct(ctx);
    const d = dspOf(s, p.id);
    need(d.status === 'PENDING_REVIEW', 'STATE', 'Dokumen tidak menunggu review finansial');
    const note = String(p.note || '').trim();
    if (p.decision === 'RETURN') {
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Return');
      d.status = 'PENDING_VERIFICATION';
      d.returnNote = note;
      afcHist(d, ctx, 'RETURN', note);
      log(s, ctx, 'dsp.review', d.id, 'RETURN');
      return d;
    }
    need(p.decision === 'REVIEW', 'VALIDATION', 'Keputusan tidak dikenal');
    const proceeds = d.type === 'SALE' ? money(p.estProceeds, 'Estimated Proceeds') : 0;
    const cost = money(p.estCost || 0, 'Estimated Disposal Cost');
    const c = S.afcDspCarry(s, d);
    Object.assign(d, { review: { carryAt: s.meta.demoDate, cost: c.cost, acc: c.acc, nbv: c.nbv, estProceeds: proceeds, estCost: cost, estGain: proceeds - cost - c.nbv, tax: String(p.tax || '').trim(), note }, status: 'PENDING_APPROVAL', reviewedBy: ctx.user.id, reviewedAt: ctx.now });
    afcHist(d, ctx, 'REVIEW', `Estimasi ${d.review.estGain >= 0 ? 'laba' : 'rugi'} ${U.rp(Math.abs(d.review.estGain))}`);
    log(s, ctx, 'dsp.review', d.id, 'REVIEW');
    return d;
  };
  H['dsp.approve'] = (s, p, ctx) => {
    afcFm(ctx);
    const d = dspOf(s, p.id);
    need(d.status === 'PENDING_APPROVAL', 'STATE', 'Dokumen tidak menunggu approval');
    need(d.reviewedBy !== ctx.user.id && d.requestedBy !== ctx.user.id, 'SOD', 'Reviewer finansial tidak boleh menyetujui dokumen yang sama');
    const note = String(p.note || '').trim();
    if (p.decision === 'APPROVE') {
      if (d.missing) need(p.exception === true, 'VALIDATION', 'Aset hilang: centang persetujuan exception (tanpa eksekusi fisik)');
      Object.assign(d, { status: 'APPROVED', approval: 'APPROVED', approvedBy: ctx.user.id, approvedAt: ctx.now, exceptionApproved: !!d.missing, physical: d.missing ? 'PENDING_CONFIRMATION' : 'NOT_EXECUTED' });
    } else if (p.decision === 'RETURN') {
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Return');
      d.status = 'PENDING_REVIEW';
      d.returnNote = note;
    } else {
      need(p.decision === 'REJECT', 'VALIDATION', 'Keputusan tidak dikenal');
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Reject');
      Object.assign(d, { status: 'REJECTED', approval: 'REJECTED', rejectedBy: ctx.user.id, rejectedAt: ctx.now, returnNote: note });
      dspBack(s, d, ctx);
    }
    afcHist(d, ctx, p.decision, note);
    log(s, ctx, 'dsp.approve', d.id, p.decision);
    return d;
  };
  H['dsp.execute'] = (s, p, ctx) => {
    need(ctx.user.role === 'SUPERVISOR', 'FORBIDDEN', 'Eksekusi fisik oleh Outlet (Supervisor outlet aset)');
    const d = dspOf(s, p.id);
    need(S.isOutlet(s, d.org), 'BLOCKED', 'Aset non-outlet: eksekusi fisik belum punya PIC lokasi (D20)');
    need((ctx.user.scope || []).includes(d.org), 'FORBIDDEN', 'Aset di luar outlet Anda');
    need(d.status === 'APPROVED' && d.approval === 'APPROVED', 'STATE', 'Disposal belum disetujui Finance Manager');
    need(!d.missing, 'STATE', 'Aset hilang tidak dieksekusi fisik');
    need(d.physical === 'NOT_EXECUTED', 'STATE', 'Eksekusi sudah dicatat');
    need(isoDate(p.execDate) && p.execDate <= s.meta.demoDate, 'VALIDATION', 'Actual Execution Date wajib (tidak di masa depan)');
    need(p.execDate >= String(d.approvedAt).slice(0, 10), 'VALIDATION', 'Eksekusi tidak boleh sebelum tanggal approval');
    need(String(p.method || '').trim().length >= 3, 'VALIDATION', 'Disposal Method wajib');
    const ph = afcPhotos(p.photos);
    need(ph.length, 'VALIDATION', 'Bukti eksekusi (foto) wajib');
    Object.assign(d, { exec: { date: p.execDate, method: String(p.method).trim(), photos: ph, note: String(p.note || '').trim() }, executedBy: ctx.user.id, executedAt: ctx.now, physical: 'PENDING_CONFIRMATION' });
    afcHist(d, ctx, 'EXECUTE', `${p.execDate} · ${d.exec.method}`);
    log(s, ctx, 'dsp.execute', d.id, p.execDate);
    return d;
  };
  H['dsp.confirm'] = (s, p, ctx) => {
    afcAsset(ctx);
    const d = dspOf(s, p.id);
    need(d.status === 'APPROVED' && d.physical === 'PENDING_CONFIRMATION', 'STATE', 'Tidak ada eksekusi fisik yang menunggu konfirmasi');
    const note = String(p.note || '').trim();
    if (p.decision === 'REJECT') {
      need(!d.missing, 'STATE', 'Tidak ada eksekusi untuk ditolak');
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib');
      d.physical = 'NOT_EXECUTED';
      d.execRejected = (d.execRejected || 0) + 1;
      afcHist(d, ctx, 'CONFIRM_REJECT', note);
      log(s, ctx, 'dsp.confirm', d.id, 'REJECT');
      return d;
    }
    need(p.decision === 'CONFIRM', 'VALIDATION', 'Keputusan tidak dikenal');
    need(note.length >= 5, 'VALIDATION', 'Catatan konfirmasi wajib');
    const eff = d.missing ? p.date : d.exec.date;
    need(isoDate(eff) && eff <= s.meta.demoDate, 'VALIDATION', 'Tanggal efektif wajib (tidak di masa depan)');
    Object.assign(d, { physical: 'CONFIRMED', confirmedBy: ctx.user.id, confirmedAt: ctx.now, effectiveDate: eff, confirmNote: note });
    afcHist(d, ctx, 'CONFIRM', `${d.missing ? 'Tidak ditemukan (exception disetujui FM)' : 'Disposal fisik terkonfirmasi'} · efektif ${eff}`);
    accHist(S.asset(s, d.asset), ctx, `Disposal fisik ${d.missing ? '(aset hilang) ' : ''}dikonfirmasi efektif ${eff}`, d.id);
    log(s, ctx, 'dsp.confirm', d.id, 'CONFIRM');
    return d;
  };
  H['dsp.post'] = (s, p, ctx) => {
    afcAcct(ctx);
    const d = dspOf(s, p.id);
    need(d.status === 'APPROVED', 'STATE', d.status === 'COMPLETED' ? 'Disposal sudah diposting (Already Posted)' : 'Disposal belum disetujui Finance Manager');
    need(d.approvedBy !== ctx.user.id, 'SOD', 'Approver tidak boleh memposting disposal yang ia setujui');
    need(d.physical === 'CONFIRMED', 'STATE', 'Disposal fisik belum dikonfirmasi Asset PIC');
    const a = get(s.assets, d.asset, 'Aset');
    const proceeds = d.type === 'SALE' ? money(p.proceeds, 'Actual Disposal Proceeds') : 0;
    const dcost = money(p.cost || 0, 'Actual Disposal Cost');
    const errs = [];
    if (a.status !== 'PENDING_DISPOSAL') errs.push('Duplicate: status aset bukan Pending Disposal');
    if (!S.afcFully(s, a)) { const last = S.afcLastPosted(s, a); const needTo = S.ymAdd(S.ym(d.effectiveDate), -1); const b = S.afcBasis(s, a); if (needTo >= b.depStart && (!last || last < needTo)) errs.push(`Posting penyusutan s/d ${needTo} terlebih dahulu (terakhir ${last || 'saldo awal'})`); }
    if (d.entity !== S.afcEntity(s, a.org)) errs.push('Entitas akuntansi tidak valid');
    if (afcFailOrPost(d, ctx, errs)) { log(s, ctx, 'dsp.post', d.id, 'FAILED'); return d; }
    const acc = S.afcPostedAcc(s, a);
    const nbv = a.cost - acc;
    const gain = proceeds - dcost - nbv;
    const cc = S.afcCc(s, a.org);
    const L = [{ acc: AFC.ACC.ACCUM, cc, dr: acc, cr: 0 }, { acc: AFC.ACC.RECV, cc, dr: proceeds, cr: 0 }, { acc: AFC.ACC.ASSET, cc, dr: 0, cr: a.cost }, { acc: AFC.ACC.ACCRUED, cc, dr: 0, cr: dcost }];
    if (gain < 0) L.push({ acc: AFC.ACC.LOSS, cc, dr: -gain, cr: 0 });
    if (gain > 0) L.push({ acc: AFC.ACC.GAIN, cc, dr: 0, cr: gain });
    const jv = afcPostJournal(s, ctx, a.id, 'DISPOSAL', L, `Disposal ${d.id} ${AFC.DSP_TYPES[d.type]} ${a.name}`, d.entity);
    Object.assign(d, { status: 'COMPLETED', postStatus: 'POSTED', postedBy: ctx.user.id, postedAt: ctx.now, journal: jv, postError: null, actual: { proceeds, cost: dcost, acc, nbv, gain, cost0: a.cost } });
    Object.assign(a, { status: 'DISPOSED', disposedAt: d.effectiveDate, disposalDoc: d.id });
    afcHist(d, ctx, 'POST', jv);
    accHist(a, ctx, `Disposal ${d.id} diposting — derecognized efektif ${d.effectiveDate} (${gain >= 0 ? 'laba' : 'rugi'} ${U.rp(Math.abs(gain))}, jurnal ${jv})`, d.id);
    log(s, ctx, 'dsp.post', d.id, jv);
    return d;
  };
  H['dsp.cancel'] = (s, p, ctx) => {
    afcAsset(ctx);
    const d = dspOf(s, p.id);
    need(['PENDING_VERIFICATION', 'PENDING_REVIEW'].includes(d.status), 'STATE', 'Disposal yang sudah diajukan ke approval tidak dapat dibatalkan dari sini');
    need(String(p.reason || '').trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    d.status = 'CANCELLED';
    afcHist(d, ctx, 'CANCEL', String(p.reason).trim());
    dspBack(s, d, ctx);
    log(s, ctx, 'dsp.cancel', d.id, p.reason);
    return d;
  };

  /* ---------- Migrasi data lama (D7, D22) — tanpa seed baru, idempotent ---------- */
  S.afcMigrate = (s) => {
    if (!s.meta || !s.assets) return;
    s.capitalizations = s.capitalizations || [];
    s.depBatches = s.depBatches || [];
    s.disposals = s.disposals || [];
    s.assets.forEach((a) => {
      if (a.fin || !(a.cost > 0 && a.life > 0) || a.status === 'REGISTERED') return;
      const after = a.acquired && a.acquired > AFC.CUTOFF;
      const dep = S.depreciation(s, a, AFC.CUTOFF);
      a.fin = { model: 'MIGRATION', residual: 0, openingAcc: after ? 0 : Math.round(dep.accumulated), cutoff: AFC.CUTOFF, depStart: after ? S.ymAdd(S.ym(a.acquired), 1) : AFC.FIRST_PERIOD, readyForUse: null };
    });
    s.assets.filter((a) => a.status === 'PENDING_DISPOSAL' && !s.disposals.some((d) => d.asset === a.id && AFC.DSP_OPEN.includes(d.status))).forEach((a) => {
      const id = U.nextId(s, 'DSP');
      s.disposals.push({ id, asset: a.id, org: a.org, entity: S.afcEntity(s, a.org), date: null, type: null, missing: false, reason: 'Usulan disposal lama (sebelum NV-56) — jenis & alasan belum tercatat', proposedDate: null, refs: '', photos: [], notes: '', condition: a.condition || '', prevStatus: 'ACTIVE',
        status: 'PENDING_VERIFICATION', approval: 'PENDING', physical: 'NOT_EXECUTED', postStatus: 'NOT_POSTED', requestedBy: a.disposalBy || null, legacy: true, createdAt: null, history: [{ ts: null, by: 'SYSTEM', action: 'MIGRATE', note: 'Dokumen dibuat dari status PENDING_DISPOSAL lama; pengusul tidak tercatat (D22)' }] });
    });
  };
  H['dsp.complete'] = (s, p, ctx) => {
    /* legacy disposal (D22): Asset PIC melengkapi jenis & alasan sebelum verifikasi fisik */
    afcAsset(ctx);
    const d = dspOf(s, p.id);
    need(d.legacy && d.status === 'PENDING_VERIFICATION' && !d.type, 'STATE', 'Hanya dokumen migrasi yang belum lengkap');
    need(AFC.DSP_TYPES[p.type], 'VALIDATION', 'Disposal Type wajib');
    need(!p.missing || p.type === 'WRITE_OFF', 'VALIDATION', 'Aset hilang hanya Write-off');
    need(String(p.reason || '').trim().length >= 5, 'VALIDATION', 'Disposal Reason wajib');
    Object.assign(d, { type: p.type, missing: !!p.missing, reason: String(p.reason).trim(), date: d.date || s.meta.demoDate, completedBy: ctx.user.id });
    afcHist(d, ctx, 'COMPLETE', `${AFC.DSP_TYPES[d.type]} · ${d.reason}`);
    log(s, ctx, 'dsp.complete', d.id, d.type);
    return d;
  };


  /* ===== Readiness Addendum 001 · K5 Accounting (DEMO) — Aji "setuju semua" 2026-12-14 16:50 WITA =====
     Semua mekanisme berlabel "kebijakan DEMO — belum dikonfirmasi Accounting" (F6). Tidak mengubah seed.
     F1 verifikasi saldo awal migrasi (SPV Accounting Meli): input nilai sumber, sistem hanya menampilkan selisih — tanpa jurnal, nilai aset tidak diubah.
     F2 reversal jurnal NV-56: diajukan Accounting, disetujui Finance Manager (Asri), SoD; jurnal balik (Dr/Cr ditukar) di periode berjalan, jurnal asal ditandai REVERSED.
     F4 financial adjustment: hanya umur manfaat / nilai residu, prospektif, tanpa jurnal. Impairment / revaluasi tetap BLOCKED. */
  S.AFR = { TYPES: { REVERSAL: 'Authorized Reversal', ADJUSTMENT: 'Authorized Financial Adjustment' }, OPEN: ['PENDING_APPROVAL'], REV_KINDS: ['CAPITALIZATION', 'SUBSEQUENT', 'DEPRECIATION', 'DISPOSAL'] };
  const afrOf = (s, id) => get(s.afcRequests || [], id, 'Permintaan Accounting');
  S.afrOpen = (s, assetId) => (s.afcRequests || []).filter((r) => S.AFR.OPEN.includes(r.status) && (r.asset === assetId || (r.assets || []).includes(assetId)));
  /* dokumen sumber jurnal NV-56 → efek reversal */
  S.afcJournalDoc = (s, jid) => {
    const j = (s.journals || []).find((x) => x.id === jid);
    if (!j || j.origin !== 'NV-56') return null;
    if (j.kind === 'DEPRECIATION') { const b = (s.depBatches || []).find((x) => x.journal === jid); return b && { j, kind: 'DEPRECIATION', doc: b, assets: b.lines.map((l) => l.asset) }; }
    if (j.kind === 'DISPOSAL') { const d = (s.disposals || []).find((x) => x.journal === jid); return d && { j, kind: 'DISPOSAL', doc: d, assets: [d.asset] }; }
    if (j.kind === 'CAPITALIZATION' || j.kind === 'SUBSEQUENT') { const c = (s.capitalizations || []).find((x) => x.journal === jid); return c && { j, kind: j.kind, doc: c, assets: [c.asset] }; }
    return null;
  };
  /* syarat reversal (dicek saat diajukan & saat disetujui) — null = boleh */
  S.afcRevBlock = (s, jid) => {
    const x = S.afcJournalDoc(s, jid);
    if (!x) return 'Hanya jurnal NV-56 (kapitalisasi, subsequent, depresiasi, disposal) yang dapat di-reverse di sini';
    if (x.j.reversed) return `Jurnal sudah di-reverse (${x.j.reversed.journal})`;
    if (x.doc.status === 'REVERSED') return 'Dokumen sumber sudah REVERSED';
    const as = x.assets.map((id) => S.asset(s, id));
    if (as.some((a) => S.afcInOpenBatch(s, a.id))) return 'Ada batch depresiasi terbuka untuk aset ini — selesaikan / batalkan dulu';
    if (x.kind === 'DEPRECIATION') {
      if (as.some((a) => a.status === 'DISPOSED')) return 'Aset sudah disposed — reverse disposal terlebih dahulu';
      if (as.some((a) => S.afcLastPosted(s, a) !== x.doc.period)) return 'Reversal depresiasi harus dari periode terakhir yang diposting (berurutan mundur)';
      if (as.some((a) => a.fin && a.fin.prospect && a.fin.prospect.from > x.doc.period)) return 'Ada perubahan prospektif setelah periode ini — reverse perubahan tersebut terlebih dahulu';
    }
    if (x.kind === 'CAPITALIZATION') {
      const a = as[0];
      if (a.status !== 'ACTIVE') return 'Aset tidak Active';
      if (S.afcLines(s, a.id).some((l) => l.batch.status === 'POSTED')) return 'Sudah ada depresiasi diposting — reverse depresiasi terlebih dahulu (mundur dari periode terakhir)';
      if ((s.capitalizations || []).some((c) => c.asset === a.id && c.acqType === 'SUBSEQUENT' && c.status === 'CAPITALIZED')) return 'Ada subsequent capitalization — reverse terlebih dahulu';
      if (S.afcDspOpen(s, a.id)) return 'Aset punya dokumen disposal terbuka';
    }
    if (x.kind === 'SUBSEQUENT') {
      const a = as[0];
      if (a.status !== 'ACTIVE') return 'Aset tidak Active';
      if (!(a.fin && a.fin.prospect && a.fin.prospect.by === x.doc.id)) return 'Ada perubahan prospektif yang lebih baru — reverse yang terbaru terlebih dahulu';
      if (S.afcLines(s, a.id).some((l) => l.batch.status === 'POSTED' && l.batch.period >= x.doc.prospectFrom)) return 'Sudah ada depresiasi diposting setelah penambahan — reverse depresiasi terlebih dahulu';
    }
    if (x.kind === 'DISPOSAL' && as[0].status !== 'DISPOSED') return 'Aset tidak berstatus Disposed';
    return null;
  };
  H['afc.verifyOpening'] = (s, p, ctx) => {
    afcSpv(ctx);
    const a = get(s.assets, p.asset, 'Aset');
    need(a.fin && a.fin.model === 'MIGRATION', 'STATE', 'Verifikasi saldo awal hanya untuk aset migrasi');
    accScope(s, ctx, a.org);
    const srcCost = money(p.srcCost, 'Nilai perolehan sumber', false);
    const srcAcc = money(p.srcAcc, 'Akumulasi penyusutan sumber');
    need(srcAcc <= srcCost, 'VALIDATION', 'Akumulasi sumber tidak boleh > nilai perolehan sumber');
    const ref = String(p.srcRef || '').trim();
    need(ref.length >= 3, 'VALIDATION', 'Referensi dokumen sumber (FA register / GL / laporan audit) wajib');
    const v = { srcCost, srcAcc, srcNbv: srcCost - srcAcc, sysCost: a.cost, sysAcc: a.fin.openingAcc, sysNbv: a.cost - a.fin.openingAcc, cutoff: a.fin.cutoff, srcRef: ref, note: String(p.note || '').trim(), by: ctx.user.id, at: ctx.now, policy: AFC.DEMO_POLICY };
    v.varCost = v.sysCost - srcCost; v.varAcc = v.sysAcc - srcAcc; v.varNbv = v.sysNbv - v.srcNbv;
    v.status = v.varCost === 0 && v.varAcc === 0 ? 'VERIFIED' : 'VERIFIED_VARIANCE';
    need(v.status === 'VERIFIED' || v.note.length >= 5, 'VALIDATION', 'Ada selisih — catatan penjelasan wajib (min. 5 karakter)');
    (a.fin.openingChecks = a.fin.openingChecks || []).unshift(v);
    a.fin.openingCheck = v;
    accHist(a, ctx, `Saldo awal ${a.fin.cutoff} diverifikasi Accounting (${v.status === 'VERIFIED' ? 'sesuai sumber' : 'ada selisih NBV ' + U.rp(v.varNbv)}) — tanpa jurnal [${AFC.DEMO_POLICY}]`, ref);
    log(s, ctx, 'afc.verifyOpening', a.id, v.status);
    return v;
  };
  H['afc.reverseSubmit'] = (s, p, ctx) => {
    afcAcct(ctx);
    need(!AFC.FM.includes(ctx.user.id), 'SOD', 'Finance Manager adalah approver reversal — pengajuan oleh Accounting');
    const blk = S.afcRevBlock(s, p.journal);
    need(!blk, 'STATE', blk || '');
    const x = S.afcJournalDoc(s, p.journal);
    need(!(s.afcRequests || []).some((r) => r.type === 'REVERSAL' && r.journal === p.journal && S.AFR.OPEN.includes(r.status)), 'DUPLICATE', 'Jurnal ini sudah punya permintaan reversal terbuka');
    const reason = String(p.reason || '').trim();
    need(reason.length >= 10, 'VALIDATION', 'Alasan reversal wajib (min. 10 karakter)');
    s.afcRequests = s.afcRequests || [];
    const id = U.nextId(s, 'FAR');
    const r = { id, type: 'REVERSAL', journal: p.journal, kind: x.kind, doc: x.doc.id, asset: x.assets[0], assets: x.assets, entity: x.j.entity, reason, status: 'PENDING_APPROVAL', submittedBy: ctx.user.id, submittedAt: ctx.now, policy: AFC.DEMO_POLICY, history: [] };
    afcHist(r, ctx, 'SUBMIT', reason);
    s.afcRequests.unshift(r);
    log(s, ctx, 'afc.reverseSubmit', id, p.journal);
    return r;
  };
  H['afc.adjustSubmit'] = (s, p, ctx) => {
    afcAcct(ctx);
    need(!AFC.FM.includes(ctx.user.id), 'SOD', 'Finance Manager adalah approver — pengajuan oleh Accounting');
    need(!p.kind || ['LIFE_RESIDUAL'].includes(p.kind), 'BLOCKED', 'Impairment / revaluasi BLOCKED — kebijakan Accounting belum ada');
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'ACTIVE' && S.afcBasis(s, a), 'STATE', 'Hanya aset Active yang punya nilai finansial');
    need(!S.afcInOpenBatch(s, a.id), 'STATE', 'Aset ada di batch depresiasi terbuka');
    need(!S.afrOpen(s, a.id).length, 'DUPLICATE', 'Aset sudah punya permintaan Accounting terbuka');
    const hasLife = !(p.life === undefined || p.life === null || p.life === '');
    const hasRes = !(p.residual === undefined || p.residual === null || p.residual === '');
    need(hasLife || hasRes, 'VALIDATION', 'Isi sisa umur manfaat dan/atau nilai residu baru');
    const life = hasLife ? +p.life : null;
    need(!hasLife || (Number.isInteger(life) && life >= 1 && life <= 600), 'VALIDATION', 'Sisa umur manfaat: bilangan bulat 1–600 bulan');
    const residual = hasRes ? money(p.residual, 'Nilai residu') : null;
    const nbv = S.afcNbv(s, a);
    need(!hasRes || residual < nbv, 'VALIDATION', `Nilai residu harus < nilai buku saat ini (${U.rp(nbv)})`);
    const reason = String(p.reason || '').trim();
    need(reason.length >= 10, 'VALIDATION', 'Dasar perubahan estimasi wajib (min. 10 karakter)');
    const b = S.afcBasis(s, a);
    const consumed = Math.max(0, S.ymDiff(S.afcNextDep(s, a), b.depStart));
    const curRem = b.prospect ? Math.max(0, b.prospect.months - Math.max(0, S.ymDiff(S.afcNextDep(s, a), b.prospect.from))) : Math.max(0, a.life - consumed);
    s.afcRequests = s.afcRequests || [];
    const id = U.nextId(s, 'FAR');
    const r = { id, type: 'ADJUSTMENT', kind: 'LIFE_RESIDUAL', asset: a.id, assets: [a.id], entity: S.afcEntity(s, a.org), before: { remLife: curRem, residual: b.residual, life: a.life }, after: { remLife: hasLife ? life : curRem, residual: hasRes ? residual : b.residual }, reason, status: 'PENDING_APPROVAL', submittedBy: ctx.user.id, submittedAt: ctx.now, policy: AFC.DEMO_POLICY, history: [] };
    need(r.after.remLife > 0, 'VALIDATION', 'Sisa umur manfaat sudah 0 — isi sisa umur baru');
    need(r.after.remLife !== r.before.remLife || r.after.residual !== r.before.residual, 'NO_CHANGE', 'Tidak ada perubahan estimasi');
    afcHist(r, ctx, 'SUBMIT', reason);
    s.afcRequests.unshift(r);
    log(s, ctx, 'afc.adjustSubmit', id, a.id);
    return r;
  };
  H['afc.decide'] = (s, p, ctx) => {
    afcFm(ctx);
    const r = afrOf(s, p.id);
    need(r.status === 'PENDING_APPROVAL', 'STATE', 'Permintaan tidak menunggu approval');
    need(r.submittedBy !== ctx.user.id, 'SOD', 'Pengaju tidak boleh menyetujui permintaannya sendiri');
    const note = String(p.note || '').trim();
    need(['APPROVE', 'REJECT'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
    if (p.decision === 'REJECT') {
      need(note.length >= 5, 'VALIDATION', 'Catatan wajib untuk Reject');
      Object.assign(r, { status: 'REJECTED', decidedBy: ctx.user.id, decidedAt: ctx.now, decisionNote: note });
      afcHist(r, ctx, 'REJECT', note);
      log(s, ctx, 'afc.decide', r.id, 'REJECT');
      return r;
    }
    if (r.type === 'REVERSAL') {
      const blk = S.afcRevBlock(s, r.journal);
      need(!blk, 'STATE', blk || '');
      const x = S.afcJournalDoc(s, r.journal);
      const lines = x.j.lines.map((l) => ({ ...l, dr: l.cr, cr: l.dr }));
      const jv = afcPostJournal(s, ctx, r.id, 'REVERSAL', lines, `Reversal ${x.j.id} (${x.kind}) — ${r.reason} [${AFC.DEMO_POLICY}]`, x.j.entity);
      x.j.reversed = { journal: jv, req: r.id, by: ctx.user.id, at: ctx.now };
      const d = x.doc;
      const prevSt = d.status;
      d.status = 'REVERSED';
      Object.assign(d, { reversedBy: ctx.user.id, reversedAt: ctx.now, reversalJournal: jv, reversalReq: r.id, statusBeforeReversal: prevSt });
      afcHist(d, ctx, 'REVERSE', `${jv} · ${r.id}`);
      if (x.kind === 'DEPRECIATION') d.lines.forEach((l) => accHist(S.asset(s, l.asset), ctx, `Penyusutan ${d.period} di-reverse (${jv}) — periode dapat di-generate ulang`, r.id));
      if (x.kind === 'DISPOSAL') { const a = S.asset(s, d.asset); a.status = 'ACTIVE'; delete a.disposedAt; delete a.disposalDoc; accHist(a, ctx, `Disposal ${d.id} di-reverse (${jv}) — aset kembali Active; penyusutan dilanjutkan dari periode berikutnya yang belum diposting`, r.id); }
      if (x.kind === 'CAPITALIZATION') { const a = S.asset(s, d.asset); a.status = 'REGISTERED'; a.capReversed = { journal: jv, cap: d.ref, at: ctx.now }; delete a.capJournal; delete a.capRef; delete a.fin; accHist(a, ctx, `Kapitalisasi ${d.ref} di-reverse (${jv}) — aset kembali Registered, dapat diajukan ulang`, r.id); }
      if (x.kind === 'SUBSEQUENT') { const a = S.asset(s, d.asset); a.cost = d.prev.cost; a.life = d.prev.life; a.fin = { ...a.fin, residual: d.prev.residual === null ? 0 : d.prev.residual, prospect: d.prev.prospect }; if (!a.fin.prospect) delete a.fin.prospect; accHist(a, ctx, `Subsequent capitalization ${d.ref} di-reverse (${jv}) — nilai & estimasi kembali seperti sebelum penambahan`, r.id); }
      Object.assign(r, { status: 'APPROVED', decidedBy: ctx.user.id, decidedAt: ctx.now, decisionNote: note, reversalJournal: jv });
      afcHist(r, ctx, 'APPROVE', jv);
      log(s, ctx, 'afc.decide', r.id, 'APPROVE ' + jv);
      return r;
    }
    /* ADJUSTMENT: prospektif mulai periode berikutnya yang belum diposting; tanpa jurnal */
    const a = get(s.assets, r.asset, 'Aset');
    need(a.status === 'ACTIVE' && !S.afcInOpenBatch(s, a.id), 'STATE', 'Aset tidak Active / ada di batch depresiasi terbuka');
    need(r.after.residual < S.afcNbv(s, a), 'VALIDATION', 'Nilai residu ≥ nilai buku saat ini');
    const from = S.afcNextDep(s, a);
    const f = a.fin || {};
    r.prev = { residual: f.residual === undefined ? null : f.residual, life: a.life, prospect: f.prospect || null };
    a.fin = { ...f, residual: r.after.residual, prospect: { from, accAt: S.afcPostedAcc(s, a), months: r.after.remLife, by: r.id } };
    a.life = Math.max(0, S.ymDiff(from, f.depStart || AFC.FIRST_PERIOD)) + r.after.remLife;
    Object.assign(r, { status: 'APPROVED', decidedBy: ctx.user.id, decidedAt: ctx.now, decisionNote: note, effectiveFrom: from });
    afcHist(r, ctx, 'APPROVE', `Prospektif mulai ${from}`);
    accHist(a, ctx, `Financial adjustment ${r.id}: sisa umur ${r.before.remLife} → ${r.after.remLife} bln, residu ${U.rp(r.before.residual)} → ${U.rp(r.after.residual)} (prospektif mulai ${from}, tanpa jurnal) [${AFC.DEMO_POLICY}]`, r.id);
    log(s, ctx, 'afc.decide', r.id, 'APPROVE');
    return r;
  };
  /* F5: proyek ↔ aset — angka tidak diubah; hanya ditandai perlu rekonsiliasi Accounting */
  S.afcProjectRecon = (s) => (s.projects || []).map((pj) => {
    const linked = s.assets.filter((a) => a.source === pj.id || (a.acq && a.acq.project === pj.id) || (s.capitalizations || []).some((c) => c.asset === a.id && c.acqType === 'PROJECT' && c.acqRef === pj.id && c.status === 'CAPITALIZED') || (a.history || []).some((h) => String(h.event || '').includes(pj.id)));
    return { project: pj, assets: linked.map((a) => a.id), assetCost: linked.length ? U.sum(linked, (a) => +a.cost || 0) : null };
  }).filter((r) => r.assets.length);
  /* ===== NV-53 Asset Control Center — NP-HAWK-FINANCE-NV53-001 (Aji "setuju semua" 2026-12-12, D1–D20) =====
     DEMO engine; semua kontrak TO VERIFY / NEW INTEGRATION REQUIRED dan wajib ditegakkan backend.
     Registrasi 2 tahap (REGISTERED tanpa nilai/jurnal), edit master terbatas, Asset Opname, Asset Transfer, Asset Adjustment.
     Approval transfer & adjustment: Finance Asri (U-FIN) / Meli (U-GAS), bukan pembuat. Outlet = Supervisor cabangnya (proxy).
     Tidak pernah mengubah nilai perolehan, penyusutan, umur, nilai buku, status lifecycle, atau membuat jurnal. */
  S.ACC = {
    APPROVERS: ['U-FIN', 'U-GAS'],
    CONDITIONS: ['Baik', 'Baru', 'Menurun', 'Perlu perbaikan', 'Rusak'],
    COND: { GOOD: 'Good Condition', FAIR: 'Fair Condition', DAMAGED: 'Damaged', NI: 'Not Inspected' },
    STATUS: { REGISTERED: 'Registered', ACTIVE: 'Active', PENDING_DISPOSAL: 'Inactive', DISPOSED: 'Disposed' },
    FINDINGS: { MATCH: 'Match', NOT_FOUND: 'Not Found', DIFF_LOCATION: 'Different Location', QTY: 'Quantity Discrepancy', CONDITION: 'Condition Discrepancy', UNREGISTERED: 'Unregistered Asset', BARCODE: 'Barcode Discrepancy' },
    REASONS: { MOVED: 'Dipindahkan tanpa dokumen transfer', DAMAGED_USE: 'Rusak saat pemakaian', LOST: 'Hilang / tidak ditemukan', RECORD: 'Kesalahan pencatatan', REPAIR: 'Sedang diperbaiki / dipinjam', NEW_ITEM: 'Barang baru belum terdaftar', OTHER: 'Lainnya' },
    ADJ_TYPES: { IDENTITY: 'Identity Correction', CONDITION: 'Condition Adjustment', LOCATION: 'Location Correction', QUANTITY: 'Quantity Correction', CATEGORY: 'Category Correction' },
    IDENTITY_FIELDS: ['name', 'brand', 'model', 'serial'],
    MASTER_FIELDS: ['name', 'spec', 'brand', 'model', 'serial', 'warranty', 'photos', 'plannedLocation', 'barcode', 'vendor', 'warrantyStart', 'warrantyProvider', 'warrantyNotes'], // + Readiness K2 (A1–A3)
    AOP_OPEN: ['PLANNED', 'COUNTING', 'SUBMITTED', 'INVESTIGATION'],
    TR_OPEN: ['DRAFT', 'PENDING_APPROVAL', 'RETURNED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED'],
    ADJ_OPEN: ['DRAFT', 'PENDING_APPROVAL', 'RETURNED', 'APPROVED'],
  };
  S.assetQty = (a) => (a && Number.isInteger(a.qty) ? a.qty : 1);
  S.assetUnit = (a) => (a && a.unit) || 'unit';
  S.condCat = (c) => (!c ? 'NI' : ['Baik', 'Baru'].includes(c) ? 'GOOD' : c === 'Menurun' ? 'FAIR' : ['Rusak', 'Perlu perbaikan'].includes(c) ? 'DAMAGED' : null);
  S.isOutlet = (s, org) => (S.org(s, org) || {}).type === 'BRANCH';
  S.nextAssetCode = (s, org) => {
    const code = ((S.org(s, org) || {}).code || 'OFC').slice(0, 3);
    const max = s.assets.filter((a) => a.id.startsWith('AST-' + code + '-')).reduce((m, a) => Math.max(m, +a.id.slice(-4) || 0), 0);
    return `AST-${code}-${String(max + 1).padStart(4, '0')}`;
  };
  const normLoc = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  S.aopFindings = (l) => {
    if (l.unreg) return ['UNREGISTERED'];
    if (l.physQty === null || l.physQty === undefined) return [];
    if (l.physQty === 0) return ['NOT_FOUND'];
    const f = [];
    if (normLoc(l.actLocation) !== normLoc(l.regLocation)) f.push('DIFF_LOCATION');
    if (l.physQty !== l.regQty) f.push('QTY');
    if ((l.actCond || '') !== (l.regCond || '')) f.push('CONDITION');
    return f.length ? f : ['MATCH'];
  };
  S.aopChecked = (l) => l.physQty !== null && l.physQty !== undefined && (l.physQty === 0 || (!!String(l.actLocation || '').trim() && !!l.actCond));
  S.aopDisc = (l) => { const f = S.aopFindings(l); return f.length > 0 && !(f.length === 1 && f[0] === 'MATCH'); };
  S.accOpenTransfer = (s, assetId) => (s.assetTransfers || []).find((t) => t.asset === assetId && S.ACC.TR_OPEN.includes(t.status));
  S.accOpenAdj = (s, assetId, type) => (s.assetAdjustments || []).find((a) => a.asset === assetId && (!type || a.type === type) && S.ACC.ADJ_OPEN.includes(a.status));
  S.accOpenAop = (s, assetId) => (s.assetOpnames || []).find((o) => S.ACC.AOP_OPEN.includes(o.status) && o.lines.some((l) => l.asset === assetId));
  S.adjValue = (a, type) => (type === 'IDENTITY' ? Object.fromEntries(S.ACC.IDENTITY_FIELDS.map((k) => [k, a[k] || ''])) : type === 'CONDITION' ? a.condition || '' : type === 'LOCATION' ? a.location || '' : type === 'QUANTITY' ? S.assetQty(a) : type === 'CATEGORY' ? a.cat || '' : null);
  S.aopLineResolved = (s, o, li) => {
    const l = o.lines[li];
    if (!l.disc) return true;
    const d = l.disc;
    if (d.status === 'RESOLVED') return true;
    if (d.status !== 'FOLLOW_UP') return false;
    const ref = o.id + '#' + li;
    if (d.action === 'ADJUSTMENT') return (s.assetAdjustments || []).some((a) => a.aopRef === ref && a.application === 'APPLIED');
    if (d.action === 'TRANSFER') return (s.assetTransfers || []).some((t) => t.aopRef === ref && t.status === 'COMPLETED');
    if (d.action === 'REGISTER') return s.assets.some((a) => a.aopRef === ref);
    return false;
  };
  const accPhotos = (v) => {
    const ph = v || [];
    need(Array.isArray(ph) && ph.length <= 3 && ph.every((x) => typeof x === 'string' && /^data:image\//.test(x)), 'VALIDATION', 'Foto/bukti harus berupa file gambar asli (maks. 3); nama file saja tidak diterima');
    return ph.slice(0, 3);
  };
  const accScope = (s, ctx, org) => need(S.userCovers(s, ctx.user, org), 'FORBIDDEN', 'Lokasi di luar scope akun Anda');
  const accHist = (a, ctx, event, ref) => (a.history = a.history || []).unshift({ ts: ctx.now, event, by: ctx.user.id, ref: ref || null });
  const serialFree = (s, serial, exceptId) => need(!serial || !s.assets.some((x) => x.id !== exceptId && x.serial && x.serial.trim().toLowerCase() === String(serial).trim().toLowerCase()), 'DUPLICATE', 'Serial number sudah dipakai aset lain');
  const approver = (ctx, doc) => {
    need(S.ACC.APPROVERS.includes(ctx.user.id), 'FORBIDDEN', 'Approval hanya oleh Finance Manager (Asri) atau General Accounting Supervisor (Meli)');
    need(doc.createdBy !== ctx.user.id && doc.submittedBy !== ctx.user.id, 'SOD', 'Pembuat/pengaju tidak boleh menyetujui dokumennya sendiri');
  };

  /* ---- Registrasi 2 tahap & master ---- */
  H['asset.register'] = (s, p, ctx) => {
    need(p.name && String(p.name).trim().length >= 3, 'VALIDATION', 'Nama aset wajib (min. 3 karakter)');
    need(p.cat && String(p.cat).trim(), 'VALIDATION', 'Kategori aset wajib');
    need(p.org && S.org(s, p.org), 'VALIDATION', 'Business Unit / Outlet wajib');
    accScope(s, ctx, p.org);
    need(p.plannedLocation && String(p.plannedLocation).trim().length >= 3, 'VALIDATION', 'Lokasi rencana wajib');
    const qty = +p.qty;
    need(Number.isInteger(qty) && qty >= 1 && qty <= 999, 'VALIDATION', 'Quantity harus bilangan bulat 1–999');
    const name = String(p.name).trim();
    need(!s.assets.some((a) => a.status === 'REGISTERED' && a.org === p.org && a.name.trim().toLowerCase() === name.toLowerCase()), 'DUPLICATE', 'Aset dengan nama yang sama sudah terdaftar (Registered) di lokasi ini');
    if (p.aopRef) {
      const [oid, li] = String(p.aopRef).split('#');
      const o = get(s.assetOpnames || [], oid, 'Asset Opname');
      const l = o.lines[+li];
      need(l && l.unreg && l.disc && l.disc.status === 'FOLLOW_UP' && l.disc.action === 'REGISTER', 'STATE', 'Baris opname bukan temuan Unregistered Asset yang diputuskan untuk diregistrasi');
      need(!s.assets.some((a) => a.aopRef === p.aopRef), 'DUPLICATE', 'Temuan ini sudah diregistrasi');
    }
    const id = S.nextAssetCode(s, p.org);
    const a = { id, name, cat: String(p.cat).trim(), org: p.org, location: '', plannedLocation: String(p.plannedLocation).trim(), qty, unit: p.unit || 'unit', spec: p.spec || '', regDate: p.regDate || s.meta.demoDate, registeredBy: ctx.user.id, registeredAt: ctx.now,
      acquired: null, cost: null, life: null, method: null, status: 'REGISTERED', condition: '', lastService: null, serviceIntervalDays: null, source: null, brand: '', model: '', serial: '', warranty: '', photos: [], aopRef: p.aopRef || null, history: [] };
    accHist(a, ctx, 'Registrasi aset (pra-pengadaan) — belum diterima, belum dikapitalisasi', p.aopRef || null);
    s.assets.push(a);
    log(s, ctx, 'asset.register', id, name);
    S._bcAssign(s, a, ctx, 'REGISTER'); // NV53-ASSET-IDENTIFICATION-001 D5: barcode otomatis bila kode BU & kategori sudah ada
    return a;
  };
  H['asset.complete'] = (s, p, ctx) => {
    const a = get(s.assets, p.id, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'REGISTERED', 'STATE', 'Lengkapi informasi aktual hanya untuk aset Registered; aset aktif diubah lewat Edit Master / Transfer / Adjustment');
    need(p.location && String(p.location).trim().length >= 3, 'VALIDATION', 'Lokasi aktual wajib');
    need(S.ACC.CONDITIONS.includes(p.condition), 'VALIDATION', 'Kondisi aset wajib dipilih');
    need(p.serial || p.brand || p.model, 'VALIDATION', 'Isi minimal brand, model atau serial number sesuai barang yang diterima');
    serialFree(s, p.serial, a.id);
    const before = { location: a.location, condition: a.condition, brand: a.brand, model: a.model, serial: a.serial };
    Object.assign(a, { brand: (p.brand || '').trim(), model: (p.model || '').trim(), serial: (p.serial || '').trim(), location: String(p.location).trim(), condition: p.condition, warranty: p.warranty || '', photos: accPhotos(p.photos), completedBy: ctx.user.id, completedAt: ctx.now });
    accHist(a, ctx, 'Informasi aktual dilengkapi (Stage 2): ' + [a.brand, a.model, a.serial].filter(Boolean).join(' · '));
    log(s, ctx, 'asset.complete', a.id, JSON.stringify(before));
    return a;
  };
  /* ---------- READINESS-ADDENDUM-001 Kelompok 3 — relasi aset ↔ PR/PO/GRN/Bill (R1–R5) + dokumen aset DEMO (R6–R7) ---------- */
  S.ACQL = { PO_OK: ['APPROVED', 'SENT', 'PARTIAL', 'RECEIVED'], DOC_TYPES: { INVOICE: 'Invoice', WARRANTY: 'Warranty Card', RECEIVING: 'Receiving Evidence', SUPPORT: 'Supporting Documents' }, MAX_FILES: 3, MAX_BYTES: 1024 * 1024 };
  S.assetAcq = (s, a) => (a && a.acq) || null;
  S.assetsOnPoLine = (s, po, line, except) => s.assets.filter((x) => x.id !== except && x.acq && x.acq.po === po && x.acq.line === line).length;
  H['asset.linkAcquisition'] = (s, p, ctx) => {
    const a = get(s.assets, p.id, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'REGISTERED', 'STATE', 'Tautan pengadaan hanya dapat diubah sebelum aset dikapitalisasi (R5); aset existing/migrasi tetap Not available');
    if (p.unlink) {
      need(a.acq, 'NO_CHANGE', 'Aset belum punya tautan pengadaan');
      const old = a.acq;
      delete a.acq;
      accHist(a, ctx, `Tautan pengadaan dilepas (${old.po || old.project})`);
      log(s, ctx, 'asset.linkAcquisition', a.id, 'unlink');
      return a;
    }
    const acq = {};
    if (p.project) {
      const prj = (s.projects || []).find((x) => x.id === p.project);
      need(prj, 'NOT_FOUND', 'Proyek tidak ditemukan');
      acq.project = prj.id;
    }
    if (p.po) {
      const po = get(s.pos, p.po, 'PO');
      need(S.ACQL.PO_OK.includes(po.status), 'STATE', 'PO harus sudah disetujui (APPROVED / SENT / PARTIAL / RECEIVED)');
      const line = p.line === undefined || p.line === '' ? (po.lines.length === 1 ? 0 : -1) : +p.line;
      need(line >= 0 && po.lines[line], 'VALIDATION', 'Pilih baris PO');
      need(S.assetsOnPoLine(s, po.id, line, a.id) + 1 <= po.lines[line].qty, 'LIMIT', `Jumlah aset pada baris PO melebihi qty baris (${po.lines[line].qty})`);
      acq.po = po.id;
      acq.line = line;
      acq.item = po.lines[line].item;
      if (p.pr) {
        need((po.lines[line].mrfRefs || []).some((r) => r.mrf === p.pr) || po.lines.some((l) => (l.mrfRefs || []).some((r) => r.mrf === p.pr)), 'VALIDATION', 'PR bukan sumber PO ini (mrfRefs)');
        acq.pr = p.pr;
      }
      if (p.grn) {
        const g = get(s.grns, p.grn, 'GRN');
        need(g.po === po.id, 'VALIDATION', 'GRN bukan milik PO ini');
        acq.grn = g.id;
      }
      if (p.bill) {
        const b = get(s.bills, p.bill, 'Bill');
        need(b.po === po.id || (acq.grn && b.grn === acq.grn), 'VALIDATION', 'Bill bukan milik PO / GRN ini');
        acq.bill = b.id;
      }
      if (!a.vendor) a.vendor = po.supplier; // R2: vendor dari supplier PO
    } else need(acq.project, 'VALIDATION', 'Pilih PO (wajib) atau proyek sumber');
    need(!p.pr || acq.po, 'VALIDATION', 'PR hanya dapat ditautkan bersama PO');
    acq.by = ctx.user.id;
    acq.at = ctx.now;
    need(JSON.stringify({ ...acq, by: 0, at: 0 }) !== JSON.stringify({ ...(a.acq || {}), by: 0, at: 0 }), 'NO_CHANGE', 'Tidak ada perubahan');
    a.acq = acq;
    if (acq.project && !a.source) a.source = acq.project;
    accHist(a, ctx, 'Tautan pengadaan: ' + ['project', 'pr', 'po', 'grn', 'bill'].filter((k) => acq[k]).map((k) => `${k.toUpperCase()} ${acq[k]}`).join(' · '), acq.po || acq.project);
    log(s, ctx, 'asset.linkAcquisition', a.id, acq.po || acq.project);
    return a;
  };
  H['asset.attachDoc'] = (s, p, ctx) => {
    const a = get(s.assets, p.id, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status !== 'DISPOSED', 'STATE', 'Aset disposed tidak dapat diubah');
    need(S.ACQL.DOC_TYPES[p.type], 'VALIDATION', 'Jenis dokumen tidak dikenal');
    a.docs = a.docs || {};
    const cur = a.docs[p.type] || [];
    if (p.remove !== undefined) {
      need(cur[+p.remove], 'NOT_FOUND', 'Dokumen tidak ditemukan');
      const [d] = cur.splice(+p.remove, 1);
      accHist(a, ctx, `Dokumen dihapus: ${S.ACQL.DOC_TYPES[p.type]} — ${d.name}`);
      log(s, ctx, 'asset.attachDoc', a.id, 'remove ' + p.type);
      return a;
    }
    const f = p.file || {};
    need(typeof f.data === 'string' && /^data:(image\/[a-z+.-]+|application\/pdf);base64,/.test(f.data), 'VALIDATION', 'File harus gambar atau PDF asli (bukan nama file saja)');
    need(Math.floor((f.data.length - f.data.indexOf(',') - 1) * 3 / 4) <= S.ACQL.MAX_BYTES, 'LIMIT', 'Ukuran file maks. 1 MB (penyimpanan DEMO di browser)');
    need(cur.length < S.ACQL.MAX_FILES, 'LIMIT', `Maks. ${S.ACQL.MAX_FILES} file per jenis dokumen`);
    const d = { name: String(f.name || 'dokumen').slice(0, 80), mime: f.data.slice(5, f.data.indexOf(';')), data: f.data, by: ctx.user.id, ts: ctx.now };
    a.docs[p.type] = [...cur, d];
    accHist(a, ctx, `Dokumen ditambahkan: ${S.ACQL.DOC_TYPES[p.type]} — ${d.name}`);
    log(s, ctx, 'asset.attachDoc', a.id, p.type);
    return { id: a.id, type: p.type, name: d.name, n: a.docs[p.type].length };
  };
  S.assetVendor = (s, a) => { // A2: vendor dari Supplier Master atau teks bebas (di luar master)
    if (!a || !a.vendor) return null;
    const su = (s.suppliers || []).find((x) => x.id === a.vendor);
    return su ? { id: su.id, name: su.name, master: true } : { id: null, name: a.vendor, master: false };
  };
  H['asset.updateMaster'] = (s, p, ctx) => {
    const a = get(s.assets, p.id, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status !== 'DISPOSED', 'STATE', 'Aset disposed tidak dapat diubah');
    const keys = Object.keys(p.changes || {});
    need(keys.length, 'VALIDATION', 'Tidak ada perubahan');
    need(!keys.includes('barcode') || String(p.changes.barcode || '') === String(a.barcode || ''), 'FORBIDDEN', 'Barcode dibuat otomatis oleh sistem dan permanen — tidak dapat diketik / diubah (NV53-ASSET-IDENTIFICATION-001 D7)');
    if (keys.includes('barcode')) { delete p.changes.barcode; keys.splice(keys.indexOf('barcode'), 1); need(keys.length, 'VALIDATION', 'Tidak ada perubahan'); }
    const bad = keys.filter((k) => !S.ACC.MASTER_FIELDS.includes(k));
    need(!bad.length, 'FORBIDDEN', `Field ${bad.join(', ')} hanya dapat diubah lewat Asset Transfer / Asset Adjustment / NV-56`);
    if (keys.includes('plannedLocation')) need(a.status === 'REGISTERED', 'FORBIDDEN', 'Lokasi rencana hanya dapat diubah sebelum aset diterima');
    if (keys.includes('name')) need(String(p.changes.name).trim().length >= 3, 'VALIDATION', 'Nama aset min. 3 karakter');
    if (keys.includes('serial')) serialFree(s, p.changes.serial, a.id);
    if (keys.includes('barcode') && String(p.changes.barcode || '').trim()) { // A1: opsional, unik
      const bc = String(p.changes.barcode).trim();
      need(/^[A-Za-z0-9-]{4,32}$/.test(bc), 'VALIDATION', 'Barcode aset 4–32 karakter (huruf, angka, -)');
      need(!s.assets.some((x) => x.id !== a.id && x.barcode === bc), 'DUPLICATE', 'Barcode sudah dipakai aset lain');
    }
    const wS = keys.includes('warrantyStart') ? String(p.changes.warrantyStart || '').trim() : a.warrantyStart || '';
    const wE = keys.includes('warranty') ? String(p.changes.warranty || '').trim() : a.warranty || '';
    if (wS && wE) need(wS <= wE, 'VALIDATION', 'Warranty Start harus ≤ Warranty Expiry'); // A3
    const ch = {};
    keys.forEach((k) => {
      const v = k === 'photos' ? accPhotos(p.changes.photos) : String(p.changes[k] || '').trim();
      if (JSON.stringify(v) !== JSON.stringify(a[k] === undefined ? (k === 'photos' ? [] : '') : a[k])) ch[k] = { before: a[k] === undefined ? '' : a[k], after: v };
    });
    need(Object.keys(ch).length, 'VALIDATION', 'Tidak ada perubahan');
    Object.entries(ch).forEach(([k, v]) => (a[k] = v.after));
    accHist(a, ctx, 'Edit master: ' + Object.entries(ch).map(([k, v]) => k === 'photos' ? 'foto' : `${k} "${v.before || '—'}" → "${v.after || '—'}"`).join('; '));
    log(s, ctx, 'asset.updateMaster', a.id, Object.keys(ch).join(','));
    return a;
  };

  /* ---- Asset Opname ---- */
  const aopGet = (s, id) => get(s.assetOpnames || [], id, 'Asset Opname');
  const aopLine = (o, li) => { const l = o.lines[+li]; need(l, 'NOT_FOUND', 'Baris opname tidak ditemukan'); return l; };
  /* ---- NV53-ASSET-IDENTIFICATION-001: barcode aset permanen (D1–D14, Aji 15 Des 14:02 WITA) ----
     Format KODEBU-KODEKATEGORI-NNNN. Kode BU & kategori diisi manual oleh Asset PIC (BU default = kode master org).
     Barcode selalu otomatis (tidak diketik); nomor urut per BU×kategori tidak pernah dipakai ulang; kode diganti → barcode terbit tetap. */
  S.BC = { CODE_RE: /^[A-Z0-9]{2,6}$/, STATUS: { AVAILABLE: 'Available', NOT_GENERATED: 'Not Generated', BLOCKED: 'Blocked' } };
  S.bcCodes = (s) => {
    const c = s.barcodeCodes || {};
    const bu = {};
    s.org.filter((o) => (o.type === 'BU' || o.type === 'OFFICE') && o.scope !== 'OUT').forEach((o) => { bu[o.id] = (c.bu && c.bu[o.id]) || o.code; });
    return { bu, cat: { ...(c.cat || {}) } };
  };
  S.assetCats = (s) => U.uniq(s.assets.map((a) => a.cat).concat(Object.keys((s.barcodeCodes || {}).cat || {}))).filter(Boolean).sort();
  S.bcPrefix = (s, a) => { const c = S.bcCodes(s); const bu = c.bu[S.buOf(s, a.org)]; const cat = c.cat[a.cat]; return bu && cat ? `${bu}-${cat}` : null; };
  S.bcStatus = (s, a) => (a.barcode ? 'AVAILABLE' : 'NOT_GENERATED');
  S.bcWhyNot = (s, a) => { if (a.barcode) return ''; if (a.status === 'DISPOSED') return 'Aset disposed — tidak diberi barcode'; const c = S.bcCodes(s); if (!c.bu[S.buOf(s, a.org)]) return 'Kode Business Unit belum diisi'; if (!c.cat[a.cat]) return `Kode kategori "${a.cat}" belum diisi`; return 'Belum di-generate'; };
  S.assetByCode = (s, code) => { const k = String(code || '').trim().toUpperCase(); if (!k) return null; return s.assets.find((a) => String(a.barcode || '').toUpperCase() === k) || s.assets.find((a) => a.id.toUpperCase() === k) || null; };
  const bcAssign = (s, a, ctx, src) => {
    const prefix = S.bcPrefix(s, a);
    if (!prefix || a.barcode || a.status === 'DISPOSED') return null;
    s.barcodeSeq = s.barcodeSeq || {};
    const used = new Set(s.assets.map((x) => String(x.barcode || '').toUpperCase()).filter(Boolean));
    const re = new RegExp('^' + prefix.replace(/[-]/g, '\\-') + '-(\\d{4,})$');
    let n = Math.max(s.barcodeSeq[prefix] || 0, ...s.assets.map((x) => { const m = re.exec(String(x.barcode || '')); return m ? +m[1] : 0; }));
    let code;
    do { n += 1; code = `${prefix}-${String(n).padStart(4, '0')}`; } while (used.has(code));
    s.barcodeSeq[prefix] = n;
    const [buCode, catCode] = prefix.split('-');
    a.barcode = code;
    a.barcodeCtx = { bu: S.buOf(s, a.org), cat: a.cat, buCode, catCode, at: ctx.now, by: ctx.user.id, src };
    accHist(a, ctx, `Barcode ${code} diterbitkan (${src === 'REGISTER' ? 'otomatis saat registrasi' : src === 'SPLIT' ? 'kode aset hasil pecah transfer' : 'generate aset existing'}) — konteks ${buCode} × ${a.cat}`, code);
    log(s, ctx, 'asset.barcode', a.id, code);
    return code;
  };
  S._bcAssign = bcAssign;
  H['bc.setCode'] = (s, p, ctx) => {
    need(['BU', 'CAT'].includes(p.kind), 'VALIDATION', 'Jenis kode harus BU atau CAT');
    const code = String(p.code || '').trim().toUpperCase();
    need(S.BC.CODE_RE.test(code), 'VALIDATION', 'Kode 2–6 huruf kapital / angka, tanpa spasi atau tanda baca');
    const cur = S.bcCodes(s);
    const key = String(p.key || '').trim();
    if (p.kind === 'BU') need(Object.prototype.hasOwnProperty.call(cur.bu, key), 'VALIDATION', 'Business Unit tidak dikenal');
    else need(key.length >= 2 && S.assetCats(s).includes(key), 'VALIDATION', 'Kategori aset tidak dikenal (ambil dari kategori yang dipakai aset)');
    const map = p.kind === 'BU' ? cur.bu : cur.cat;
    need(!Object.entries(map).some(([k, v]) => k !== key && v === code), 'DUPLICATE', `Kode ${code} sudah dipakai ${p.kind === 'BU' ? 'Business Unit' : 'kategori'} lain`);
    need(map[key] !== code, 'NO_CHANGE', 'Kode sama dengan sebelumnya');
    const before = map[key] || null;
    s.barcodeCodes = s.barcodeCodes || { bu: {}, cat: {} };
    s.barcodeCodes[p.kind === 'BU' ? 'bu' : 'cat'] = { ...(s.barcodeCodes[p.kind === 'BU' ? 'bu' : 'cat'] || {}), [key]: code };
    (s.barcodeCodeHist = s.barcodeCodeHist || []).unshift({ ts: ctx.now, by: ctx.user.id, kind: p.kind, key, before, after: code, note: String(p.note || '').trim() });
    log(s, ctx, 'bc.setCode', key, `${p.kind} ${before || '—'} → ${code}`);
    return { kind: p.kind, key, before, after: code };
  };
  H['asset.genBarcode'] = (s, p, ctx) => {
    const ids = p.ids ? [].concat(p.ids) : [p.id];
    need(ids.length && ids.every(Boolean), 'VALIDATION', 'Pilih aset');
    const single = !p.ids;
    const generated = [], skipped = [];
    ids.forEach((id) => {
      const a = get(s.assets, id, 'Aset');
      if (!S.userCovers(s, ctx.user, a.org)) return skipped.push({ id, why: 'Di luar scope akun' });
      if (a.barcode) return skipped.push({ id, why: 'Sudah punya barcode ' + a.barcode });
      if (a.status === 'DISPOSED') return skipped.push({ id, why: 'Aset disposed' });
      const why = S.bcWhyNot(s, a);
      if (!S.bcPrefix(s, a)) return skipped.push({ id, why });
      generated.push({ id, barcode: bcAssign(s, a, ctx, 'GENERATE') });
    });
    if (single) need(generated.length, skipped[0] && /Sudah punya/.test(skipped[0].why) ? 'DUPLICATE' : 'VALIDATION', (skipped[0] || {}).why || 'Barcode tidak dapat dibuat');
    else need(generated.length, 'NO_CHANGE', 'Tidak ada aset yang memenuhi syarat (semua sudah punya barcode / kode belum diisi / disposed)');
    return { generated, skipped };
  };
  /* Scan barcode di Asset Opname (D12): menyimpan log scan; tidak mengisi qty/kondisi, tidak mengubah lokasi, tidak membuat transaksi */
  S.SCAN = { MATCH: ['Location Match', 'ok'], DISCREPANCY: ['Location Discrepancy', 'bad'], IN_TRANSIT: ['In Transit', 'gold'], PENDING_CONFIRMATION: ['Pending Transfer Confirmation', 'warn'], PENDING_APPROVAL: ['Pending Transfer Approval', 'warn'], APPROVED: ['Approved Transfer', 'info'], EXCEPTION: ['Transfer Exception', 'bad'], NOT_FOUND: ['Asset Not Found', 'bad'], DUPLICATE: ['Duplicate Scan', 'warn'], INACTIVE: ['Inactive Asset', 'warn'], DISPOSED: ['Disposed Asset', 'bad'], NOT_RECEIVED: ['Registered — belum diterima', 'warn'] };
  /* Validasi lokasi murni (dipakai scan lookup NV-53 & opname): bandingkan lokasi terdaftar (Asset Master) dengan konteks inspeksi */
  S.scanEval = (s, a, org, room) => {
    if (!a) return { result: 'NOT_FOUND' };
    const t = S.accOpenTransfer(s, a.id);
    const base = { asset: a.id, regOrg: a.org, regLocation: a.location || a.plannedLocation || '', transfer: t ? t.id : null, trStatus: t ? t.status : null };
    if (a.status === 'DISPOSED') return { ...base, result: 'DISPOSED' };
    if (a.status === 'REGISTERED') return { ...base, result: 'NOT_RECEIVED' };
    const roomDiff = !!(room && String(room).trim() && a.org === org && normLoc(room) !== normLoc(a.location));
    let result;
    if (t && t.status === 'IN_TRANSIT') result = org === t.toOrg ? 'PENDING_CONFIRMATION' : org === t.fromOrg ? 'IN_TRANSIT' : 'EXCEPTION';
    else if (t && t.status === 'RECEIVED') result = org === t.toOrg ? 'PENDING_CONFIRMATION' : 'EXCEPTION';
    else if (t && ['PENDING_APPROVAL', 'APPROVED'].includes(t.status)) result = org === a.org ? t.status : org === t.toOrg ? 'EXCEPTION' : 'DISCREPANCY';
    else result = org === a.org ? 'MATCH' : 'DISCREPANCY';
    if (a.status === 'PENDING_DISPOSAL' && result === 'MATCH') result = 'INACTIVE';
    return { ...base, result, roomDiff, inactive: a.status === 'PENDING_DISPOSAL' };
  };
  S.scanOpen = (o) => (o.scans || []).filter((x) => x.disc && x.disc.status === 'OPEN');
  H['aop.scan'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    accScope(s, ctx, o.org);
    need(o.status === 'COUNTING', 'STATE', 'Scan hanya saat Asset Opname In Progress');
    const code = String(p.code || '').trim();
    need(code, 'VALIDATION', 'Scan / ketik barcode');
    o.scans = o.scans || [];
    const a = S.assetByCode(s, code);
    const dup = o.scans.find((x) => (a ? x.asset === a.id : !x.asset && x.code.toUpperCase() === code.toUpperCase()));
    if (dup) return { result: 'DUPLICATE', code, asset: a ? a.id : null, prev: dup, opname: o.id };
    const ev = S.scanEval(s, a, o.org, p.room);
    const li = a ? o.lines.findIndex((l) => l.asset === a.id) : -1;
    const rec = { code, ts: ctx.now, by: ctx.user.id, room: String(p.room || '').trim(), inScope: li >= 0, li: li >= 0 ? li : null, ...ev, disc: ['DISCREPANCY', 'EXCEPTION'].includes(ev.result) ? { status: 'OPEN', notes: [] } : null };
    o.scans.push(rec);
    hist(o, ctx, 'SCAN', `${code} → ${S.SCAN[ev.result][0]}`);
    log(s, ctx, 'aop.scan', o.id, `${code} ${ev.result}`);
    return { ...rec, opname: o.id };
  };
  H['aop.resolveScan'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    accScope(s, ctx, o.org);
    need(['COUNTING', 'SUBMITTED', 'INVESTIGATION'].includes(o.status), 'STATE', 'Opname sudah selesai / dibatalkan');
    const x = (o.scans || [])[+p.idx];
    need(x && x.disc, 'NOT_FOUND', 'Temuan scan tidak ditemukan');
    need(x.disc.status === 'OPEN', 'STATE', 'Temuan scan sudah diputuskan');
    need(['RESOLVED', 'FOLLOW_UP_TRANSFER'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Reason wajib (min. 5 karakter)');
    if (p.decision === 'FOLLOW_UP_TRANSFER' && p.ref) { const t = (s.assetTransfers || []).find((y) => y.id === p.ref); need(t && t.asset === x.asset, 'VALIDATION', 'Ref. Asset Transfer bukan untuk aset ini'); }
    x.disc = { ...x.disc, status: p.decision, reason: p.reason.trim(), evidence: accPhotos(p.photos), ref: p.ref || null, by: ctx.user.id, at: ctx.now };
    hist(o, ctx, 'SCAN_RESOLVE', `${x.code}: ${p.decision}`);
    log(s, ctx, 'aop.resolveScan', o.id, `${x.code} ${p.decision}`);
    return o;
  };
  H['aop.create'] = (s, p, ctx) => {
    s.assetOpnames = s.assetOpnames || [];
    need(p.org && S.org(s, p.org), 'VALIDATION', 'Outlet wajib');
    accScope(s, ctx, p.org);
    if (ctx.user.role === 'SUPERVISOR') need(S.isOutlet(s, p.org), 'FORBIDDEN', 'Outlet hanya membuat Asset Opname untuk cabangnya');
    const pic = s.users.find((u) => u.id === p.pic);
    need(pic && pic.role === 'ASSET', 'VALIDATION', 'PIC harus Asset PIC (pemeriksa fisik)');
    const aDate = p.date || s.meta.demoDate;
    if (p.dueDate) need(/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) && p.dueDate >= aDate, 'VALIDATION', 'Deadline harus tanggal ≥ tanggal opname'); // Readiness K4 D2
    const pop = s.assets.filter((a) => a.org === p.org && ['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status) && (!p.cat || a.cat === p.cat));
    need(pop.length, 'VALIDATION', 'Tidak ada aset fisik (Active / Inactive) untuk diperiksa di lokasi ini');
    const clash = pop.find((a) => S.accOpenAop(s, a.id));
    need(!clash, 'DUPLICATE', `Aset ${clash && clash.id} sudah ada di Asset Opname lain yang belum selesai`);
    const id = U.nextId(s, 'AOP');
    const o = { id, org: p.org, date: p.date || s.meta.demoDate, dueDate: p.dueDate || null, cat: p.cat || '', pic: pic.id, note: p.note || '', status: 'PLANNED', createdBy: ctx.user.id, createdAt: ctx.now, cutoff: null,
      lines: pop.map((a) => ({ asset: a.id, regLocation: null, regQty: null, regCond: null, actLocation: '', physQty: null, actCond: '', recounts: [], disc: null })), history: [] };
    hist(o, ctx, 'CREATE', `${o.lines.length} aset`);
    s.assetOpnames.unshift(o);
    log(s, ctx, 'aop.create', id, `${o.lines.length} aset`);
    return o;
  };
  H['aop.start'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    accScope(s, ctx, o.org);
    need(o.status === 'PLANNED', 'STATE', 'Opname sudah dimulai');
    o.lines.forEach((l) => { const a = S.asset(s, l.asset); l.regLocation = a.location; l.regQty = S.assetQty(a); l.regCond = a.condition || ''; });
    o.cutoff = ctx.now;
    o.status = 'COUNTING';
    hist(o, ctx, 'START', 'Baseline register diambil');
    log(s, ctx, 'aop.start', o.id, 'baseline');
    return o;
  };
  const aopApply = (o, rows) => {
    (rows || []).forEach((r, i) => {
      const l = o.lines[i];
      if (!l || !r) return;
      const q = r.physQty === '' || r.physQty === null || r.physQty === undefined ? null : r.physQty;
      need(q === null || /^\d+$/.test(String(q)), 'VALIDATION', `Baris ${i + 1}: Physical Qty harus bilangan bulat ≥ 0`);
      l.physQty = q === null ? null : +q;
      if (l.physQty === 0) { need(!String(r.actLocation || '').trim() && !r.actCond, 'VALIDATION', `Baris ${i + 1}: aset tidak ditemukan — lokasi & kondisi aktual dikosongkan`); l.actLocation = ''; l.actCond = ''; }
      else { l.actLocation = String(r.actLocation || '').trim(); need(!r.actCond || S.ACC.CONDITIONS.includes(r.actCond), 'VALIDATION', `Baris ${i + 1}: kondisi tidak dikenal`); l.actCond = r.actCond || ''; }
    });
  };
  H['aop.save'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(o.status === 'COUNTING', 'STATE', 'Opname tidak dalam status In Progress');
    aopApply(o, p.lines);
    hist(o, ctx, 'SAVE', `${o.lines.filter(S.aopChecked).length}/${o.lines.length} diperiksa`);
    log(s, ctx, 'aop.save', o.id, 'draft');
    return o;
  };
  H['aop.addUnregistered'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(o.status === 'COUNTING', 'STATE', 'Temuan aset baru hanya dicatat saat pemeriksaan berjalan');
    need(p.name && String(p.name).trim().length >= 3 && p.location && String(p.location).trim().length >= 3, 'VALIDATION', 'Nama & lokasi aktual wajib');
    need(Number.isInteger(+p.qty) && +p.qty >= 1, 'VALIDATION', 'Qty bilangan bulat ≥ 1');
    need(S.ACC.CONDITIONS.includes(p.cond), 'VALIDATION', 'Kondisi wajib');
    o.lines.push({ asset: null, unreg: true, name: String(p.name).trim(), regLocation: '', regQty: 0, regCond: '', actLocation: String(p.location).trim(), physQty: +p.qty, actCond: p.cond, recounts: [], disc: null });
    hist(o, ctx, 'UNREGISTERED', p.name);
    log(s, ctx, 'aop.addUnregistered', o.id, p.name);
    return o;
  };
  H['aop.submit'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(o.status === 'COUNTING', 'STATE', 'Opname tidak dalam status In Progress');
    if (p.lines) aopApply(o, p.lines);
    const left = o.lines.filter((l) => !S.aopChecked(l)).length;
    need(!left, 'VALIDATION', `${left} aset belum diperiksa lengkap (qty, lokasi & kondisi aktual)`);
    o.status = 'SUBMITTED';
    o.submittedBy = ctx.user.id;
    o.submittedAt = ctx.now;
    hist(o, ctx, 'SUBMIT', `${o.lines.filter(S.aopDisc).length} temuan`);
    log(s, ctx, 'aop.submit', o.id, 'submit');
    return o;
  };
  H['aop.review'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(o.status === 'SUBMITTED', 'STATE', 'Opname belum diajukan');
    const d = o.lines.filter(S.aopDisc);
    d.forEach((l) => (l.disc = { status: 'PENDING_INVESTIGATION', requests: [], responses: [], notes: [], action: null, ref: null }));
    o.reviewedBy = ctx.user.id;
    o.reviewedAt = ctx.now;
    if (d.length || S.scanOpen(o).length) o.status = 'INVESTIGATION';
    else { o.status = 'NO_ADJUSTMENT'; o.completedBy = ctx.user.id; o.completedAt = ctx.now; }
    hist(o, ctx, 'REVIEW', d.length ? `${d.length} temuan → investigasi` : 'Semua Match');
    log(s, ctx, 'aop.review', o.id, String(d.length));
    return o;
  };
  H['aop.cancel'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(['PLANNED', 'COUNTING'].includes(o.status), 'STATE', 'Hanya opname Not Started / In Progress yang dapat dibatalkan');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib (min. 5 karakter)');
    o.status = 'CANCELLED';
    o.cancelReason = p.reason.trim();
    o.completedBy = ctx.user.id;
    o.completedAt = ctx.now;
    hist(o, ctx, 'CANCEL', o.cancelReason);
    log(s, ctx, 'aop.cancel', o.id, o.cancelReason);
    return o;
  };
  const aopDiscLine = (s, p) => { const o = aopGet(s, p.id); need(o.status === 'INVESTIGATION', 'STATE', 'Opname tidak dalam investigasi'); const l = aopLine(o, p.li); need(l.disc, 'STATE', 'Baris ini bukan temuan'); return { o, l }; };
  H['aop.requestReason'] = (s, p, ctx) => {
    const { o, l } = aopDiscLine(s, p);
    need(!['RESOLVED', 'FOLLOW_UP'].includes(l.disc.status), 'STATE', 'Temuan sudah diputuskan');
    need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan permintaan wajib (min. 5 karakter)');
    l.disc.requests.push({ ts: ctx.now, by: ctx.user.id, note: p.note.trim() });
    l.disc.status = 'WAITING_OUTLET';
    hist(o, ctx, 'REQUEST_REASON', `baris ${+p.li + 1}`);
    log(s, ctx, 'aop.requestReason', o.id, `baris ${+p.li + 1}`);
    return o;
  };
  H['aop.outletResponse'] = (s, p, ctx) => {
    const { o, l } = aopDiscLine(s, p);
    need(S.userCovers(s, ctx.user, o.org), 'FORBIDDEN', 'Outlet hanya merespons temuan di cabangnya');
    need(l.disc.status === 'WAITING_OUTLET', 'STATE', 'Tidak ada permintaan Reason & Evidence yang terbuka');
    need(S.ACC.REASONS[p.reason], 'VALIDATION', 'Pilih alasan');
    need(p.expl && p.expl.trim().length >= (p.reason === 'OTHER' ? 10 : 5), 'VALIDATION', p.reason === 'OTHER' ? 'Alasan Lainnya wajib dijelaskan (min. 10 karakter)' : 'Penjelasan wajib (min. 5 karakter)');
    l.disc.responses.push({ ts: ctx.now, by: ctx.user.id, reason: p.reason, expl: p.expl.trim(), photos: accPhotos(p.photos), request: (l.disc.requests[l.disc.requests.length - 1] || {}).note || '' });
    l.disc.status = 'RESPONSE_RECEIVED';
    hist(o, ctx, 'OUTLET_RESPONSE', `baris ${+p.li + 1}: ${S.ACC.REASONS[p.reason]}`);
    log(s, ctx, 'aop.outletResponse', o.id, `baris ${+p.li + 1}`);
    return o;
  };
  H['aop.recount'] = (s, p, ctx) => {
    const { o, l } = aopDiscLine(s, p);
    need(!['RESOLVED', 'FOLLOW_UP'].includes(l.disc.status), 'STATE', 'Temuan sudah diputuskan');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan recount wajib');
    const prev = { physQty: l.physQty, actLocation: l.actLocation, actCond: l.actCond };
    aopApply({ lines: [l] }, [{ physQty: p.physQty, actLocation: p.actLocation, actCond: p.actCond }]);
    need(S.aopChecked(l), 'VALIDATION', 'Hasil recount harus lengkap');
    l.recounts.push({ ts: ctx.now, by: ctx.user.id, reason: p.reason.trim(), prev, next: { physQty: l.physQty, actLocation: l.actLocation, actCond: l.actCond } });
    l.disc.status = 'UNDER_REVIEW';
    hist(o, ctx, 'RECOUNT', `baris ${+p.li + 1}`);
    log(s, ctx, 'aop.recount', o.id, `baris ${+p.li + 1}`);
    return o;
  };
  H['aop.resolve'] = (s, p, ctx) => {
    const { o, l } = aopDiscLine(s, p);
    need(!['RESOLVED', 'FOLLOW_UP'].includes(l.disc.status), 'STATE', 'Temuan sudah diputuskan');
    need(['NO_ADJUSTMENT', 'TRANSFER', 'ADJUSTMENT', 'REGISTER', 'MAINTENANCE', 'REVIEW'].includes(p.action), 'VALIDATION', 'Aksi tidak dikenal');
    need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan review Asset PIC wajib (min. 5 karakter)');
    if (p.action === 'REGISTER') need(l.unreg, 'VALIDATION', 'Registrasi hanya untuk temuan Unregistered Asset');
    if (['TRANSFER', 'ADJUSTMENT', 'MAINTENANCE'].includes(p.action)) need(!l.unreg, 'VALIDATION', 'Aset belum terdaftar — registrasi dulu');
    if (p.action === 'MAINTENANCE') { const m = s.maintenance.find((x) => x.id === p.ref); need(m && m.asset === l.asset, 'VALIDATION', 'Isi nomor Maintenance Request (NV-55) untuk aset ini'); }
    l.disc.notes.push({ ts: ctx.now, by: ctx.user.id, action: p.action, note: p.note.trim(), ref: p.ref || null });
    if (p.action === 'REVIEW') l.disc.status = 'UNDER_REVIEW';
    else if (['NO_ADJUSTMENT', 'MAINTENANCE'].includes(p.action)) { l.disc.status = 'RESOLVED'; l.disc.action = p.action; l.disc.ref = p.ref || null; }
    else { l.disc.status = 'FOLLOW_UP'; l.disc.action = p.action; }
    hist(o, ctx, 'RESOLVE', `baris ${+p.li + 1}: ${p.action}`);
    log(s, ctx, 'aop.resolve', o.id, `baris ${+p.li + 1}: ${p.action}`);
    return o;
  };
  H['aop.finalize'] = (s, p, ctx) => {
    const o = aopGet(s, p.id);
    need(o.status === 'INVESTIGATION', 'STATE', 'Opname tidak dalam investigasi');
    const open = o.lines.map((l, i) => i).filter((i) => !S.aopLineResolved(s, o, i));
    need(!open.length, 'STATE', `${open.length} temuan belum selesai (termasuk tindak lanjut yang belum diterapkan)`);
    need(!S.scanOpen(o).length, 'STATE', `${S.scanOpen(o).length} temuan scan (Location Discrepancy / Transfer Exception) belum diputuskan`);
    o.status = o.lines.some((l) => l.disc && l.disc.status === 'FOLLOW_UP') ? 'COMPLETED' : 'NO_ADJUSTMENT';
    o.completedBy = ctx.user.id;
    o.completedAt = ctx.now;
    hist(o, ctx, 'FINALIZE', o.status);
    log(s, ctx, 'aop.finalize', o.id, o.status);
    return o;
  };
  const aopRefOk = (s, ref, assetId, action) => {
    if (!ref) return null;
    const [oid, li] = String(ref).split('#');
    const o = aopGet(s, oid);
    const l = aopLine(o, li);
    need(l.asset === assetId && l.disc && l.disc.status === 'FOLLOW_UP' && l.disc.action === action, 'VALIDATION', 'Ref. Asset Opname tidak sesuai dengan aset / keputusan tindak lanjut');
    return ref;
  };

  /* ---- Asset Transfer ---- */
  const trGet = (s, id) => get(s.assetTransfers || [], id, 'Asset Transfer');
  const trEv = (t, ctx, a, note) => t.events.push({ a, by: ctx.user.id, ts: ctx.now, note: note || '' });
  /* S2: outlet → Supervisor outlet tsb; non-outlet → Asset PIC (dalam scope) */
  const trEndOk = (s, ctx, org, side, what) => {
    if (S.isOutlet(s, org)) need(ctx.user.role === 'SUPERVISOR' && S.userCovers(s, ctx.user, org), 'FORBIDDEN', `Hanya Supervisor outlet ${side} yang mengonfirmasi ${what}`);
    else need(ctx.user.role === 'ASSET' && S.userCovers(s, ctx.user, org), 'FORBIDDEN', `Lokasi ${side} non-outlet — konfirmasi ${what} oleh Asset PIC`);
  };
  S.trConfirmer = (s, org) => (S.isOutlet(s, org) ? 'SUPERVISOR' : 'ASSET');
  H['atr.create'] = (s, p, ctx) => {
    s.assetTransfers = s.assetTransfers || [];
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    need(a.status === 'ACTIVE', 'STATE', 'Hanya aset Active yang dapat ditransfer (Registered/Inactive/Disposed tidak)');
    need(S.org(s, p.toOrg), 'VALIDATION', 'Lokasi tujuan tidak dikenal');
    /* S2: non-outlet (Essence / Office / divisi) diizinkan dalam BU yang sama — konfirmasi oleh Asset PIC. S3: lintas BU tetap BLOCKED. */
    need(S.buOf(s, a.org) === S.buOf(s, p.toOrg), 'BLOCKED', 'Transfer lintas Business Unit BLOCKED — perpindahan kepemilikan antar entitas perlu review Finance');
    accScope(s, ctx, p.toOrg);
    need(p.toLocation && String(p.toLocation).trim().length >= 3, 'VALIDATION', 'Lokasi tujuan wajib');
    need(!(p.toOrg === a.org && normLoc(p.toLocation) === normLoc(a.location)), 'VALIDATION', 'Tujuan sama dengan lokasi saat ini');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan transfer wajib (min. 5 karakter)');
    const qty = p.qty === undefined || p.qty === null || p.qty === '' ? S.assetQty(a) : +p.qty;
    need(Number.isInteger(qty) && qty >= 1 && qty <= S.assetQty(a), 'VALIDATION', `Qty transfer 1–${S.assetQty(a)}`);
    /* S4: transfer sebagian (qty > 1) → kode aset baru saat diterima; nilai dibagi proporsional [konfirmasi Accounting tertunda] */
    need(!S.accOpenTransfer(s, a.id), 'DUPLICATE', 'Aset sudah punya transfer yang belum selesai');
    need(!S.accOpenAdj(s, a.id, 'LOCATION'), 'STATE', 'Aset punya Location Correction yang belum selesai');
    const id = U.nextId(s, 'ATR');
    const t = { id, date: p.date || s.meta.demoDate, asset: a.id, qty, partial: qty < S.assetQty(a), unit: S.assetUnit(a), fromOrg: a.org, fromLocation: a.location, toOrg: p.toOrg, toLocation: String(p.toLocation).trim(), reason: p.reason.trim(), photos: accPhotos(p.photos),
      aopRef: aopRefOk(s, p.aopRef, a.id, 'TRANSFER'), status: 'DRAFT', createdBy: ctx.user.id, createdAt: ctx.now, approvedBy: null, outBy: null, inBy: null, events: [] };
    trEv(t, ctx, 'CREATED');
    s.assetTransfers.unshift(t);
    log(s, ctx, 'atr.create', id, `${a.id} → ${p.toOrg}`);
    return t;
  };
  H['atr.submit'] = (s, p, ctx) => {
    const t = trGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(t.status), 'STATE', 'Transfer tidak dapat diajukan');
    const a = S.asset(s, t.asset);
    need(a.org === t.fromOrg && a.location === t.fromLocation && a.status === 'ACTIVE', 'CONFLICT', 'Lokasi/status aset sudah berubah sejak transfer dibuat — batalkan dan buat ulang');
    t.status = 'PENDING_APPROVAL';
    t.submittedBy = ctx.user.id;
    trEv(t, ctx, 'SUBMITTED', p.note);
    log(s, ctx, 'atr.submit', t.id, 'submit');
    return t;
  };
  H['atr.decide'] = (s, p, ctx) => {
    const t = trGet(s, p.id);
    need(t.status === 'PENDING_APPROVAL', 'STATE', 'Transfer tidak menunggu approval');
    approver(ctx, t);
    need(['APPROVE', 'RETURN', 'REJECT'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
    if (p.decision !== 'APPROVE') need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan wajib untuk Return / Reject');
    t.status = { APPROVE: 'APPROVED', RETURN: 'RETURNED', REJECT: 'REJECTED' }[p.decision];
    if (p.decision === 'APPROVE') { t.approvedBy = ctx.user.id; t.approvedAt = ctx.now; }
    t.decisionNote = p.note || '';
    trEv(t, ctx, t.status, p.note);
    log(s, ctx, 'atr.decide', t.id, t.status);
    return t;
  };
  H['atr.cancel'] = (s, p, ctx) => {
    const t = trGet(s, p.id);
    need(['DRAFT', 'PENDING_APPROVAL', 'RETURNED', 'APPROVED'].includes(t.status), 'STATE', 'Transfer yang sudah dilepas dari outlet asal tidak dapat dibatalkan (exception BLOCKED)');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    t.status = 'CANCELLED';
    trEv(t, ctx, 'CANCELLED', p.reason.trim());
    log(s, ctx, 'atr.cancel', t.id, p.reason.trim());
    return t;
  };
  H['atr.confirmOut'] = (s, p, ctx) => {
    const t = trGet(s, p.id);
    need(t.status === 'APPROVED', 'STATE', 'Transfer belum disetujui Finance');
    trEndOk(s, ctx, t.fromOrg, 'asal', 'barang keluar');
    const a = S.asset(s, t.asset);
    need(a.org === t.fromOrg && a.location === t.fromLocation && a.status === 'ACTIVE', 'CONFLICT', 'Data aset berubah sejak disetujui — transfer tidak dapat dilepas');
    t.status = 'IN_TRANSIT';
    t.outBy = ctx.user.id;
    t.outAt = ctx.now;
    trEv(t, ctx, 'TRANSFER_OUT', p.note);
    accHist(a, ctx, `Transfer keluar dari ${S.orgName(s, t.fromOrg)} (in transit)`, t.id);
    log(s, ctx, 'atr.confirmOut', t.id, 'out');
    return t;
  };
  H['atr.confirmIn'] = (s, p, ctx) => {
    const t = trGet(s, p.id);
    need(t.status === 'IN_TRANSIT', 'STATE', 'Transfer belum dikirim / sudah diterima');
    trEndOk(s, ctx, t.toOrg, 'tujuan', 'penerimaan');
    t.status = 'RECEIVED';
    t.inBy = ctx.user.id;
    t.inAt = ctx.now;
    t.receiveNote = (p.note || '').trim();
    t.receiveIssue = !!p.issue;
    trEv(t, ctx, 'RECEIVED', p.note);
    const a = S.asset(s, t.asset);
    if (a.org === t.fromOrg && a.location === t.fromLocation && a.status === 'ACTIVE' && t.partial && t.qty < S.assetQty(a)) {
      /* S4: pecah kode aset — qty & nilai proporsional (kebijakan DEMO, konfirmasi Accounting tertunda) */
      const tot = S.assetQty(a), q = t.qty, part = (v) => (typeof v === 'number' ? Math.round((v * q) / tot) : v);
      const nid = S.nextAssetCode(s, t.toOrg);
      const fin = a.fin ? { ...a.fin, residual: part(a.fin.residual), openingAcc: part(a.fin.openingAcc) } : a.fin;
      const n = { ...JSON.parse(JSON.stringify(a)), id: nid, org: t.toOrg, location: t.toLocation, qty: q, cost: part(a.cost), fin, splitFrom: a.id, splitRef: t.id, splitPolicy: 'DEMO — pembagian nilai proporsional qty, belum dikonfirmasi Accounting', history: [], photos: (a.photos || []).slice() };
      delete n.acq; delete n.docs; delete n.barcode; delete n.barcodeCtx; // D9: barcode tidak ikut disalin (permanen milik kode asal)
      if (a.fin) a.fin = { ...a.fin, residual: typeof a.fin.residual === 'number' ? a.fin.residual - fin.residual : a.fin.residual, openingAcc: typeof a.fin.openingAcc === 'number' ? a.fin.openingAcc - fin.openingAcc : a.fin.openingAcc };
      if (typeof a.cost === 'number') a.cost -= n.cost;
      a.qty = tot - q;
      s.assets.push(n);
      accHist(n, ctx, `Dipecah dari ${a.id} (${q}/${tot} ${S.assetUnit(a)}) via transfer sebagian → ${S.orgName(s, t.toOrg)} › ${t.toLocation} [nilai proporsional — DEMO]`, t.id);
      accHist(a, ctx, `Transfer sebagian ${q} ${S.assetUnit(a)} → kode baru ${nid}; sisa ${a.qty} ${S.assetUnit(a)} [nilai proporsional — DEMO]`, t.id);
      S._bcAssign(s, n, ctx, 'SPLIT');
      t.newAsset = nid;
      t.status = 'COMPLETED';
      t.events.push({ a: 'ASSET_SPLIT', by: 'SYSTEM', ts: ctx.now, note: `Kode aset baru ${nid} (qty ${q}); nilai dibagi proporsional — DEMO, konfirmasi Accounting tertunda` });
    } else if (a.org === t.fromOrg && a.location === t.fromLocation && a.status === 'ACTIVE') {
      a.org = t.toOrg;
      a.location = t.toLocation;
      accHist(a, ctx, `Lokasi diperbarui: ${S.orgName(s, t.fromOrg)} › ${t.fromLocation} → ${S.orgName(s, t.toOrg)} › ${t.toLocation}`, t.id);
      t.status = 'COMPLETED';
      t.events.push({ a: 'LOCATION_UPDATED', by: 'SYSTEM', ts: ctx.now, note: 'Pembaruan lokasi master oleh sistem setelah penerimaan' });
    } else {
      t.updateError = 'Data aset berubah saat transit — lokasi master tidak diperbarui, perlu review Asset PIC';
    }
    log(s, ctx, 'atr.confirmIn', t.id, t.status);
    return t;
  };

  /* ---- Asset Adjustment ---- */
  const aadjGet = (s, id) => get(s.assetAdjustments || [], id, 'Asset Adjustment');
  const aadjAfter = (s, a, type, after) => {
    if (type === 'IDENTITY') {
      need(after && typeof after === 'object', 'VALIDATION', 'Isi nilai identitas baru');
      const v = Object.fromEntries(S.ACC.IDENTITY_FIELDS.map((k) => [k, String(after[k] === undefined ? a[k] || '' : after[k]).trim()]));
      need(v.name.length >= 3, 'VALIDATION', 'Nama aset min. 3 karakter');
      serialFree(s, v.serial, a.id);
      return v;
    }
    if (type === 'CONDITION') { need(S.ACC.CONDITIONS.includes(after), 'VALIDATION', 'Kondisi tidak dikenal'); return after; }
    if (type === 'QUANTITY') { need(/^\d+$/.test(String(after)) && +after >= 1, 'VALIDATION', 'Quantity bilangan bulat ≥ 1 (aset hilang seluruhnya → disposal NV-56, bukan adjustment)'); return +after; }
    need(after && String(after).trim().length >= 2, 'VALIDATION', 'Nilai baru wajib');
    return String(after).trim();
  };
  H['aadj.create'] = (s, p, ctx) => {
    s.assetAdjustments = s.assetAdjustments || [];
    const a = get(s.assets, p.asset, 'Aset');
    accScope(s, ctx, a.org);
    need(['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status), 'STATE', 'Adjustment hanya untuk aset Active / Inactive (Registered → Edit Master; Disposed terkunci)');
    need(S.ACC.ADJ_TYPES[p.type], 'VALIDATION', 'Pilih jenis adjustment');
    need(!S.accOpenAdj(s, a.id, p.type), 'DUPLICATE', 'Sudah ada adjustment jenis ini yang belum selesai untuk aset tersebut');
    if (p.type === 'LOCATION') need(!S.accOpenTransfer(s, a.id), 'STATE', 'Aset sedang dalam transfer — koreksi lokasi menunggu transfer selesai');
    const before = S.adjValue(a, p.type);
    const after = aadjAfter(s, a, p.type, p.after);
    need(JSON.stringify(before) !== JSON.stringify(after), 'VALIDATION', 'Nilai After sama dengan Before');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan wajib (min. 5 karakter)');
    const id = U.nextId(s, 'AADJ');
    const d = { id, date: p.date || s.meta.demoDate, asset: a.id, org: a.org, type: p.type, before, after, reason: p.reason.trim(), notes: (p.notes || '').trim(), photos: accPhotos(p.photos), aopRef: aopRefOk(s, p.aopRef, a.id, 'ADJUSTMENT'),
      status: 'DRAFT', application: 'NOT_APPLIED', createdBy: ctx.user.id, createdAt: ctx.now, approvedBy: null, appliedBy: null, history: [] };
    hist(d, ctx, 'CREATE');
    s.assetAdjustments.unshift(d);
    log(s, ctx, 'aadj.create', id, `${a.id} ${p.type}`);
    return d;
  };
  H['aadj.update'] = (s, p, ctx) => {
    const d = aadjGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(d.status), 'STATE', 'Hanya Draft / Returned yang dapat diubah');
    const a = S.asset(s, d.asset);
    if (p.after !== undefined) { d.after = aadjAfter(s, a, d.type, p.after); d.before = S.adjValue(a, d.type); need(JSON.stringify(d.before) !== JSON.stringify(d.after), 'VALIDATION', 'Nilai After sama dengan Before'); }
    if (p.reason !== undefined) { need(p.reason.trim().length >= 5, 'VALIDATION', 'Alasan wajib (min. 5 karakter)'); d.reason = p.reason.trim(); }
    if (p.notes !== undefined) d.notes = p.notes.trim();
    if (p.photos !== undefined) d.photos = accPhotos(p.photos);
    hist(d, ctx, 'UPDATE');
    log(s, ctx, 'aadj.update', d.id, 'update');
    return d;
  };
  H['aadj.submit'] = (s, p, ctx) => {
    const d = aadjGet(s, p.id);
    need(['DRAFT', 'RETURNED'].includes(d.status), 'STATE', 'Adjustment tidak dapat diajukan');
    need(JSON.stringify(S.adjValue(S.asset(s, d.asset), d.type)) === JSON.stringify(d.before), 'CONFLICT', 'Data master berubah sejak adjustment dibuat — perbarui nilai After sebelum mengajukan');
    d.status = 'PENDING_APPROVAL';
    d.submittedBy = ctx.user.id;
    hist(d, ctx, 'SUBMIT');
    log(s, ctx, 'aadj.submit', d.id, 'submit');
    return d;
  };
  H['aadj.decide'] = (s, p, ctx) => {
    const d = aadjGet(s, p.id);
    need(d.status === 'PENDING_APPROVAL', 'STATE', 'Adjustment tidak menunggu approval');
    approver(ctx, d);
    need(['APPROVE', 'RETURN', 'REJECT'].includes(p.decision), 'VALIDATION', 'Keputusan tidak dikenal');
    if (p.decision !== 'APPROVE') need(p.note && p.note.trim().length >= 5, 'VALIDATION', 'Catatan wajib untuk Return / Reject');
    d.status = { APPROVE: 'APPROVED', RETURN: 'RETURNED', REJECT: 'REJECTED' }[p.decision];
    if (p.decision === 'APPROVE') { d.approvedBy = ctx.user.id; d.approvedAt = ctx.now; }
    d.decisionNote = p.note || '';
    hist(d, ctx, d.status, p.note);
    log(s, ctx, 'aadj.decide', d.id, d.status);
    return d;
  };
  H['aadj.cancel'] = (s, p, ctx) => {
    const d = aadjGet(s, p.id);
    need(['DRAFT', 'RETURNED', 'APPROVED'].includes(d.status) && d.application === 'NOT_APPLIED', 'STATE', 'Adjustment tidak dapat dibatalkan');
    need(p.reason && p.reason.trim().length >= 5, 'VALIDATION', 'Alasan pembatalan wajib');
    d.status = 'CANCELLED';
    hist(d, ctx, 'CANCEL', p.reason.trim());
    log(s, ctx, 'aadj.cancel', d.id, p.reason.trim());
    return d;
  };
  H['aadj.apply'] = (s, p, ctx) => {
    const d = aadjGet(s, p.id);
    need(d.status === 'APPROVED', 'STATE', 'Adjustment belum disetujui Finance');
    need(d.application === 'NOT_APPLIED', 'DUPLICATE', 'Adjustment sudah diterapkan');
    const a = S.asset(s, d.asset);
    accScope(s, ctx, a.org);
    need(['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status), 'STATE', 'Status aset sudah berubah');
    if (JSON.stringify(S.adjValue(a, d.type)) !== JSON.stringify(d.before)) {
      fail('CONFLICT', 'Data master berubah setelah approval — adjustment tidak diterapkan. Batalkan dan buat adjustment baru.');
    }
    if (d.type === 'IDENTITY') { serialFree(s, d.after.serial, a.id); S.ACC.IDENTITY_FIELDS.forEach((k) => (a[k] = d.after[k])); }
    else if (d.type === 'CONDITION') a.condition = d.after;
    else if (d.type === 'LOCATION') a.location = d.after;
    else if (d.type === 'QUANTITY') a.qty = d.after;
    else if (d.type === 'CATEGORY') a.cat = d.after;
    d.application = 'APPLIED';
    d.appliedBy = ctx.user.id;
    d.appliedAt = ctx.now;
    hist(d, ctx, 'APPLY');
    accHist(a, ctx, `${S.ACC.ADJ_TYPES[d.type]}: ${typeof d.before === 'object' ? JSON.stringify(d.before) : d.before} → ${typeof d.after === 'object' ? JSON.stringify(d.after) : d.after}`, d.id);
    log(s, ctx, 'aadj.apply', d.id, d.type);
    return d;
  };

  /* ---- AI insight workflow (Module J) — humans act, AI never executes ---- */
  H['insight.act'] = (s, p, ctx) => {
    need(['ACKNOWLEDGE', 'ASSIGN', 'DISMISS', 'DONE'].includes(p.action), 'VALIDATION', 'Aksi tidak dikenal');
    if (p.action === 'DISMISS') need(p.note, 'VALIDATION', 'Alasan diabaikan wajib');
    s.insightState[p.id] = { status: p.action, by: ctx.user.id, ts: ctx.now, note: p.note || '', owner: p.owner || null };
    log(s, ctx, 'insight.act', p.id, p.action + (p.note ? ' — ' + p.note : ''));
    return s.insightState[p.id];
  };


  /* ======================= NV-40 Addendum 001 (Aji, 2026-12-14 "setuju semua" AD1–AD10) =======================
     Stock Usage & Min & Max Setting (Inventory & Asset PIC) + master Lead Time Produk × Supplier (Purchasing).
     Read-only di atas ledger & opname; tidak mengubah ledger, nilai stok, opname/adjustment, atau jurnal.
     Data demo: tidak ada seed baru (AD10) — config & lead time dimigrasikan dari data existing (quotation). */
  S.INVU = {
    CFG: { aduWindow: 90, aduMinDays: 30, safetyDays: 3, targetDays: 14, abnormalPct: 10, highMonths: [5, 6, 7, 8, 9], highFactor: 1.2, lowFactor: 1 }, // P1–P6; P5 Aji 13:36 WITA
    FINAL: ['NO_ADJUSTMENT', 'COMPLETED', 'APPROVED'], // opname yang hitungannya final (APPROVED = alur lama)
    USE_ST: { NORMAL: 'Normal', ABNORMAL: 'Abnormal', NO_OPNAME: 'Belum ada opname', NO_DATA: 'Belum ada data' },
  };
  S.invMigrate = (s) => {
    if (!s.invConfig) s.invConfig = { ...S.INVU.CFG, highMonths: [...S.INVU.CFG.highMonths], source: 'NV-40 Addendum 001 (AD6, P5 Aji 2026-12-14)' };
    if (!s.leadTimes) {
      let n = 0;
      const seen = {};
      s.leadTimes = (s.quotations || []).filter((q) => q.item && q.supplier && +q.leadDays > 0).sort((a, b) => String(b.validUntil || '').localeCompare(String(a.validUntil || ''))).filter((q) => (seen[q.item + '|' + q.supplier] ? false : (seen[q.item + '|' + q.supplier] = true)))
        .map((q) => ({ id: 'LT-' + String(++n).padStart(4, '0'), item: q.item, supplier: q.supplier, days: +q.leadDays, note: 'Migrasi dari quotation ' + q.id, source: 'QUOTATION', ref: q.id, updatedBy: 'SYSTEM', updatedAt: (s.meta && s.meta.demoDate ? s.meta.demoDate + 'T00:00:00' : null), history: [] }));
    }
    if (!s.minMaxHistory) s.minMaxHistory = [];
    if (!s.usageReasons) s.usageReasons = [];
  };
  S.invCfg = (s) => s.invConfig || S.INVU.CFG;
  S.seasonOf = (s, ym) => (S.invCfg(s).highMonths.includes(+String(ym).slice(5, 7)) ? 'HIGH' : 'LOW');
  /* M4: lead time item untuk supplier utama (items.supplier); fallback default supplier (leadDays) */
  S.leadTimeFor = (s, item, supplier) => {
    const it = S.item(s, item);
    const sup = supplier || (it && it.supplier);
    if (!sup) return null;
    const row = (s.leadTimes || []).find((x) => x.item === item && x.supplier === sup);
    if (row) return { days: row.days, supplier: sup, source: 'MASTER', id: row.id };
    const su = (s.suppliers || []).find((x) => x.id === sup);
    return su && +su.leadDays > 0 ? { days: +su.leadDays, supplier: sup, source: 'DEFAULT', id: null } : null;
  };
  const dOf = (ts) => String(ts || '').slice(0, 10);
  /* U4: System Usage = Σ ISSUE (absolut) − Σ RETURN, rentang tanggal inklusif [from, to] (AD2) */
  S.sysUsage = (s, wh, item, from, to) => {
    let q = 0, n = 0;
    s.ledger.forEach((l) => {
      if (l.wh !== wh || l.item !== item || !['ISSUE', 'RETURN'].includes(l.type)) return;
      const d = dOf(l.ts);
      if (d < from || d > to) return;
      n++;
      q -= l.qty; // ISSUE qty negatif → +pemakaian; RETURN qty positif → −pemakaian
    });
    return { qty: q, n };
  };
  /* hitungan fisik final per gudang×item (opname selesai), urut waktu */
  S.invCounts = (s, wh, item) => {
    const out = [];
    (s.opnames || []).forEach((o) => {
      if (o.wh !== wh || !S.INVU.FINAL.includes(o.status)) return;
      (o.lines || []).forEach((l) => { if (l.item === item && l.counted !== null && l.counted !== undefined) out.push({ op: o.id, ts: l.snapAt || o.cutoff || o.date, counted: +l.counted }); });
    });
    return out.filter((c) => c.ts).sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  };
  /* U5 (AD3): Real Usage = hitung awal + (RECEIPT + TRANSFER_IN + RETURN) − TRANSFER_OUT − hitung akhir.
     Hitung akhir = opname final terakhir di periode; hitung awal = opname final sebelumnya. Jendela (awal, akhir]. */
  S.realUsage = (s, wh, item, from, to) => {
    const cs = S.invCounts(s, wh, item);
    const close = cs.filter((c) => dOf(c.ts) >= from && dOf(c.ts) <= to).pop();
    if (!close) return null;
    const open = cs.filter((c) => String(c.ts) < String(close.ts)).pop();
    if (!open) return null;
    let inQ = 0, outQ = 0, sys = 0;
    s.ledger.forEach((l) => {
      if (l.wh !== wh || l.item !== item || !(String(l.ts) > String(open.ts) && String(l.ts) <= String(close.ts))) return;
      if (['RECEIPT', 'TRANSFER_IN', 'RETURN'].includes(l.type)) inQ += l.qty;
      if (l.type === 'TRANSFER_OUT') outQ += -l.qty;
      if (l.type === 'ISSUE') sys += -l.qty;
      if (l.type === 'RETURN') sys -= l.qty;
    });
    return { qty: open.counted + inQ - outQ - close.counted, open, close, sysWindow: sys };
  };
  /* periode bulan: [awal bulan, akhir bulan atau tanggal bisnis bila bulan berjalan] */
  S.invPeriod = (s, ym) => {
    const today = s.meta.demoDate;
    const from = ym + '-01';
    const end = S.monthEnd(from);
    const to = end > today ? today : end;
    const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1);
    return { ym, from, to, days };
  };
  /* Tab 2 baris (U3–U10) */
  S.usageRow = (s, wh, item, ym) => {
    const cfg = S.invCfg(s);
    const per = S.invPeriod(s, ym);
    const su = S.sysUsage(s, wh, item, per.from, per.to);
    const ru = S.realUsage(s, wh, item, per.from, per.to);
    const sysCmp = ru ? ru.sysWindow : su.qty; // AD4: variance dibanding System Usage di jendela hitung yang sama
    const vq = ru ? ru.qty - sysCmp : null;
    const vp = ru ? (sysCmp === 0 ? null : (vq / sysCmp) * 100) : null;
    let st;
    if (!ru) st = su.n ? 'NO_OPNAME' : 'NO_DATA';
    else if (vq === 0) st = 'NORMAL';
    else st = sysCmp === 0 || Math.abs(vp) > cfg.abnormalPct ? 'ABNORMAL' : 'NORMAL'; // System 0 & Real ≠ 0 = pemakaian tidak tercatat
    const reason = (s.usageReasons || []).find((r) => r.wh === wh && r.item === item && r.period === ym) || null;
    return { wh, item, ym, season: S.seasonOf(s, ym), sys: su.qty, sysN: su.n, real: ru ? ru.qty : null, ru, sysCmp, vq, vp, adu: su.qty / per.days, days: per.days, st, reason };
  };
  /* M3 (AD5): ADU = System Usage 90 hari ÷ hari (min 30 bila histori lebih pendek) × faktor season bulan berjalan */
  S.aduMM = (s, wh, item) => {
    const cfg = S.invCfg(s);
    const to = s.meta.demoDate;
    const from = S.addDays(to, -(cfg.aduWindow - 1));
    const su = S.sysUsage(s, wh, item, from, to);
    if (!su.n || su.qty <= 0) return null;
    /* Pembagi dinamis (Aji 14 Des 2026): jumlah hari periode data = sejak pemakaian (ISSUE) pertama s.d. hari ini, maks. jendela 90 hari.
       aduMinDays tidak lagi menjadi batas bawah pembagi — hanya ambang tanda "histori pendek / indikatif". */
    const first = s.ledger.filter((l) => l.wh === wh && l.item === item && l.type === 'ISSUE').map((l) => dOf(l.ts)).sort()[0];
    const dataFrom = first && first > from ? first : from;
    const days = Math.min(cfg.aduWindow, Math.max(1, Math.round((Date.parse(to) - Date.parse(dataFrom)) / 864e5) + 1));
    const season = S.seasonOf(s, to.slice(0, 7));
    const factor = season === 'HIGH' ? cfg.highFactor : cfg.lowFactor;
    return { base: su.qty / days, adu: (su.qty / days) * factor, qty: su.qty, n: su.n, days, short: days < cfg.aduMinDays, season, factor, from: dataFrom, window: from, to };
  };
  /* M5–M8 (AD7): dibulatkan ke atas ke satuan utuh */
  S.minMaxRec = (s, wh, item) => {
    const cfg = S.invCfg(s);
    const a = S.aduMM(s, wh, item);
    const lt = S.leadTimeFor(s, item);
    if (!a) return { adu: null, lt, ss: null, cov: null, min: null, max: null, why: 'Data usage belum cukup' };
    const ss = Math.ceil(a.adu * cfg.safetyDays - 1e-9);
    const cov = Math.ceil(a.adu * cfg.targetDays - 1e-9);
    if (!lt) return { adu: a, lt, ss, cov, min: null, max: null, why: 'Lead time belum tersedia' };
    const min = Math.ceil(a.adu * lt.days - 1e-9) + ss;
    return { adu: a, lt, ss, cov, min, max: min + cov, why: null };
  };

  const intN = (v, lo) => /^\d+$/.test(String(v).trim()) && +v >= lo;
  /* AD9: master lead time produk × supplier — Purchasing */
  H['leadtime.upsert'] = (s, p, ctx) => {
    S.invMigrate(s);
    const it = S.item(s, p.item);
    need(it, 'NOT_FOUND', 'Item tidak ditemukan');
    const su = (s.suppliers || []).find((x) => x.id === p.supplier);
    need(su && su.status === 'ACTIVE', 'VALIDATION', 'Supplier tidak ditemukan / tidak aktif');
    need(intN(p.days, 1) && +p.days <= 365, 'VALIDATION', 'Lead time harus bilangan bulat 1–365 hari');
    let r = s.leadTimes.find((x) => x.item === p.item && x.supplier === p.supplier);
    const note = String(p.note || '').trim();
    if (r) {
      need(+p.days !== r.days || note !== (r.note || ''), 'NO_CHANGE', 'Tidak ada perubahan');
      r.history.push({ ts: ctx.now, by: ctx.user.id, from: r.days, to: +p.days, note });
      r.days = +p.days;
      r.note = note;
      r.source = 'MANUAL';
    } else {
      const max = s.leadTimes.reduce((m, x) => Math.max(m, +x.id.slice(3) || 0), 0);
      r = { id: 'LT-' + String(max + 1).padStart(4, '0'), item: p.item, supplier: p.supplier, days: +p.days, note, source: 'MANUAL', ref: null, history: [{ ts: ctx.now, by: ctx.user.id, from: null, to: +p.days, note }] };
      s.leadTimes.push(r);
    }
    r.updatedBy = ctx.user.id;
    r.updatedAt = ctx.now;
    log(s, ctx, 'leadtime.upsert', r.id, `${p.item} × ${p.supplier}: ${p.days} hari`);
    return r;
  };
  /* ---------- READINESS-ADDENDUM-001 Kelompok 1 — Product Master v2 (P1–P9, Aji 2026-12-14 16:50 WITA) ----------
     Satu master (s.items). Field baru opsional; item lama tanpa status = NOT AVAILABLE (bukan otomatis Active). */
  S.PM = {
    FIELDS: ['name', 'barcode', 'cat', 'unit', 'purchaseUnit', 'conv', 'status', 'spec', 'photos', 'p', 'routine', 'supplier', 'price', 'expiryTracked'],
    STATUS: { ACTIVE: 'Active', INACTIVE: 'Inactive' },
    MRF_OPEN: ['DRAFT', 'REVISION', 'SUBMITTED', 'ESCALATED', 'APPROVED', 'IN_FULFILLMENT'],
    PO_OPEN: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIAL'],
  };
  S.itemUsed = (s, id) => (s.ledger || []).some((l) => l.item === id) || (s.stock || []).some((x) => x.item === id && (x.onHand || x.reserved)) || (s.mrfs || []).some((m) => m.lines.some((l) => l.item === id)) || (s.pos || []).some((po) => po.lines.some((l) => l.item === id));
  S.itemOpenDocs = (s, id) => [
    ...(s.mrfs || []).filter((m) => S.PM.MRF_OPEN.includes(m.status) && m.lines.some((l) => l.item === id)).map((m) => m.id),
    ...(s.pos || []).filter((po) => S.PM.PO_OPEN.includes(po.status) && po.lines.some((l) => l.item === id)).map((po) => po.id),
  ];
  /* Readiness K4: overdue opname (D1–D2) + Near Expiry indikatif (D3–D4, tanpa lot) */
  S.K4 = { NEAR_DAYS: 30, AOP_FINAL: ['COMPLETED', 'NO_ADJUSTMENT', 'CANCELLED'] };
  S.nearExpiryDays = (s) => (s.invConfig && s.invConfig.nearExpiryDays) || S.K4.NEAR_DAYS;
  S.overdueOpnames = (s, today) => (s.opnames || []).filter((o) => o.v2 && o.dueDate && o.dueDate < today && !S.IAC.FINAL.includes(o.status));
  S.overdueAssetOpnames = (s, today) => (s.assetOpnames || []).filter((o) => o.dueDate && o.dueDate < today && !S.K4.AOP_FINAL.includes(o.status));
  S.nearExpiry = (s, today) => {
    const lim = S.nearExpiryDays(s);
    const out = [];
    (s.grns || []).forEach((g) => g.lines.forEach((l) => {
      if (!l.expiry || !l.accepted) return;
      const it = S.item(s, l.item);
      if (!it || !it.expiryTracked) return;
      const st = S.stock(s, g.wh, l.item);
      if (!st || st.onHand <= 0) return;
      const days = Math.round((new Date(l.expiry + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
      if (days <= lim) out.push({ grn: g.id, wh: g.wh, item: l.item, expiry: l.expiry, days, qty: l.accepted, onHand: st.onHand, expired: days < 0 });
    }));
    return out.sort((a, b) => a.days - b.days);
  };
  S.itemUsable = (s, id) => { const it = S.item(s, id); return !!it && it.status !== 'INACTIVE'; };
  const pmNorm = (s, it, k, v) => {
    if (k === 'photos') return accPhotos(v);
    if (k === 'routine' || k === 'expiryTracked') return !!v;
    if (k === 'conv') { if (v === '' || v === null || v === undefined) return null; const t = String(v).trim().replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(t) ? +t : v; } // PF3: maks. 2 desimal
    if (k === 'price') return v === '' || v === null || v === undefined ? null : /^\d+$/.test(String(v).trim()) ? +v : v;
    return String(v === undefined || v === null ? '' : v).trim();
  };
  const pmValidate = (s, it, id) => {
    need(String(it.name || '').length >= 3, 'VALIDATION', 'Item Name minimal 3 karakter');
    need(it.cat, 'VALIDATION', 'Item Category wajib');
    need(it.unit, 'VALIDATION', 'Inventory Unit wajib');
    need(it.p, 'VALIDATION', 'Kategori 7P wajib');
    const others = s.items.filter((x) => x.id !== id);
    need(!others.some((x) => String(x.name).trim().toLowerCase() === it.name.toLowerCase() && String(x.cat).trim().toLowerCase() === it.cat.toLowerCase()), 'DUPLICATE', 'Nama + kategori sudah ada di Product Master (cegah master ganda)');
    if (it.barcode) {
      need(/^\d{8,14}$/.test(it.barcode), 'VALIDATION', 'Barcode harus 8–14 digit angka');
      need(!others.some((x) => x.barcode && x.barcode === it.barcode), 'DUPLICATE', 'Barcode sudah dipakai item lain');
      if (/^20\d{11}$/.test(it.barcode)) need(S.ean13Check(it.barcode.slice(0, 12)) === +it.barcode[12], 'VALIDATION', 'Barcode internal (prefix 20) harus EAN-13 dengan check digit valid — gunakan tombol Buat barcode internal');
    }
    if (it.purchaseUnit) {
      need(typeof it.conv === 'number' && /^\d+(\.\d{1,2})?$/.test(String(it.conv)) && it.conv > 0 && it.conv <= 9999, 'VALIDATION', 'Conversion Qty wajib > 0 (maks. 9999, maks. 2 angka desimal) bila Purchase Unit diisi');
      it.conv = +it.conv;
      if (it.purchaseUnit.toLowerCase() === it.unit.toLowerCase()) need(it.conv === 1, 'VALIDATION', 'Purchase Unit sama dengan Inventory Unit → Conversion Qty harus 1');
    } else need(it.conv === null || it.conv === undefined || it.conv === '', 'VALIDATION', 'Conversion Qty hanya diisi bila Purchase Unit diisi');
    if (!it.purchaseUnit) it.conv = null;
    if (it.status) need(S.PM.STATUS[it.status], 'VALIDATION', 'Status harus Active / Inactive');
    if (it.supplier) need((s.suppliers || []).some((x) => x.id === it.supplier), 'VALIDATION', 'Supplier utama tidak ada di Supplier Master');
    if (it.price !== null && it.price !== undefined) { need(/^\d+$/.test(String(it.price)), 'VALIDATION', 'Harga standar harus bilangan bulat ≥ 0'); it.price = +it.price; }
  };
  /* PF1–PF7 (NP-HAWK-FINANCE-NV40-PRODUCT-REGISTER-FUNCTIONAL-001, Aji 15 Des 12:24 WITA "ikut rekomendasi") */
  S.ean13Check = (d12) => { const sum = String(d12).split('').reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0); return (10 - (sum % 10)) % 10; };
  // PF2: EAN-13 internal, prefix GS1 "20" (restricted circulation / internal) + 10 digit urut + check digit
  S.pmNextBarcode = (s) => {
    const used = new Set(s.items.map((x) => x.barcode).filter(Boolean));
    let n = s.items.reduce((m, x) => (/^20\d{11}$/.test(x.barcode || '') ? Math.max(m, +x.barcode.slice(2, 12)) : m), 0);
    let code;
    do { n += 1; const d12 = '20' + String(n).padStart(10, '0'); code = d12 + S.ean13Check(d12); } while (used.has(code));
    return code;
  };
  // PF1: usulan Item Code = prefix yang sudah dipakai di kategori yang sama + nomor berikutnya (bukan konvensi baru)
  S.pmSuggestCode = (s, cat) => {
    const c = String(cat || '').trim().toLowerCase();
    const rows = s.items.filter((x) => String(x.cat || '').trim().toLowerCase() === c).map((x) => /^(.*?)(\d+)$/.exec(x.id)).filter(Boolean);
    if (!rows.length) return null;
    const cnt = {};
    rows.forEach((m) => (cnt[m[1]] = (cnt[m[1]] || 0) + 1));
    const pre = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b))[0];
    const same = rows.filter((m) => m[1] === pre);
    const w = Math.max(...same.map((m) => m[2].length));
    let n = Math.max(...same.map((m) => +m[2]));
    let id;
    do { n += 1; id = pre + String(n).padStart(w, '0'); } while (S.item(s, id));
    return id;
  };
  // PF7: produk mirip (peringatan, tidak memblokir, tanpa merge otomatis)
  S.pmNorm = (t) => String(t || '').toLowerCase().replace(/\d+([.,]\d+)?\s*(ml|l|lt|liter|g|gr|gram|kg|pcs|lembar|lbr|cm|mm|m)\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  S.pmSimilar = (s, name, exceptId) => {
    const a = S.pmNorm(name);
    if (a.length < 3) return [];
    const ta = new Set(a.split(' '));
    return s.items.filter((x) => x.id !== exceptId).filter((x) => {
      const b = S.pmNorm(x.name);
      if (!b) return false;
      if (a === b || (b.length >= 4 && a.includes(b)) || (a.length >= 4 && b.includes(a))) return true;
      const tb = new Set(b.split(' '));
      const inter = [...ta].filter((w) => tb.has(w)).length;
      return inter / new Set([...ta, ...tb]).size >= 0.6;
    }).map((x) => ({ id: x.id, name: x.name, cat: x.cat }));
  };
  // PF6: alasan wajib untuk field sensitif
  S.PM.REASON_FIELDS = ['status', 'unit', 'purchaseUnit', 'conv', 'barcode'];
  H['item.create'] = (s, p, ctx) => {
    const id = String(p.id || '').trim().toUpperCase();
    need(/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(id), 'VALIDATION', 'Item Code 2–20 karakter: huruf besar, angka, tanda -');
    need(!S.item(s, id), 'DUPLICATE', 'Item Code sudah ada di Product Master');
    const it = { id };
    S.PM.FIELDS.forEach((k) => { if (p[k] !== undefined) it[k] = pmNorm(s, it, k, p[k]); });
    if (!it.status) it.status = 'ACTIVE';
    if (it.routine === undefined) it.routine = false;
    if (it.price === undefined) it.price = null;
    pmValidate(s, it, id);
    const sim = S.pmSimilar(s, it.name, id);
    need(!sim.length || p.confirmSimilar === true, 'SIMILAR', 'Produk mirip sudah ada: ' + sim.map((x) => `${x.id} ${x.name}`).join('; ') + '. Periksa dulu; centang "Tetap daftarkan" bila memang produk berbeda');
    Object.keys(it).forEach((k) => (it[k] === '' || it[k] === null) && k !== 'id' && delete it[k]);
    it.createdBy = ctx.user.id;
    it.createdAt = ctx.now;
    it.history = [{ ts: ctx.now, by: ctx.user.id, event: 'Registrasi produk' + (sim.length ? ' (dikonfirmasi berbeda dari: ' + sim.map((x) => x.id).join(', ') + ')' : '') }];
    s.items.push(it);
    log(s, ctx, 'item.create', id, it.name);
    return it;
  };
  H['item.update'] = (s, p, ctx) => {
    const it = get(s.items, p.id, 'Item');
    const keys = Object.keys(p.changes || {});
    need(keys.length, 'VALIDATION', 'Tidak ada perubahan');
    const bad = keys.filter((k) => !S.PM.FIELDS.includes(k));
    need(!bad.length, 'FORBIDDEN', `Field ${bad.join(', ')} tidak dapat diubah (Item Code permanen)`);
    const nx = { ...it };
    const ch = {};
    keys.forEach((k) => {
      const v = pmNorm(s, it, k, p.changes[k]);
      const old = it[k] === undefined ? (k === 'photos' ? [] : k === 'conv' || k === 'price' ? null : '') : it[k];
      if (JSON.stringify(v) !== JSON.stringify(old)) { ch[k] = { before: old, after: v }; nx[k] = v; }
    });
    need(Object.keys(ch).length, 'NO_CHANGE', 'Tidak ada perubahan');
    if (ch.unit) need(!S.itemUsed(s, it.id), 'STATE', 'Inventory Unit terkunci: item sudah punya stok / ledger / MRF / PO');
    if (ch.status && nx.status === 'INACTIVE') { const od = S.itemOpenDocs(s, it.id); need(!od.length, 'STATE', 'Tidak dapat dinonaktifkan: masih ada dokumen terbuka ' + od.join(', ')); }
    pmValidate(s, nx, it.id);
    Object.keys(ch).forEach((k) => { if (k === 'conv') ch[k].after = nx.conv; if (k === 'price') ch[k].after = nx.price; });
    if (!nx.purchaseUnit && it.conv !== undefined && it.conv !== null) ch.conv = { before: it.conv, after: null };
    const reason = String(p.reason || '').trim();
    const sens = Object.keys(ch).filter((k) => S.PM.REASON_FIELDS.includes(k));
    need(!sens.length || reason.length >= 5, 'VALIDATION', 'Alasan perubahan wajib (min. 5 karakter) untuk: ' + sens.join(', '));
    Object.entries(ch).forEach(([k, v]) => { if (v.after === '' || v.after === null) delete it[k]; else it[k] = v.after; });
    if (!it.purchaseUnit) delete it.conv;
    (it.history = it.history || []).unshift({ ts: ctx.now, by: ctx.user.id, reason: reason || null, changes: Object.entries(ch).map(([k, v]) => ({ field: k, before: k === 'photos' ? (v.before || []).length + ' foto' : v.before === undefined ? null : v.before, after: k === 'photos' ? (v.after || []).length + ' foto' : v.after })), event: 'Edit: ' + Object.entries(ch).map(([k, v]) => (k === 'photos' ? 'foto' : `${k} "${v.before === null || v.before === undefined || v.before === '' ? '—' : v.before}" → "${v.after === null || v.after === '' ? '—' : v.after}"`)).join('; ') });
    log(s, ctx, 'item.update', it.id, Object.keys(ch).join(',') + (reason ? ' · alasan: ' + reason : ''));
    return it;
  };
  /* S1 (Readiness K6): SLA per jenis pekerjaan NV-02 — diisi Owner; kosong = No Due Date. Jam kalender (bukan jam kerja). */
  S.SLA_JOBS = ['MT_APPROVAL', 'WO_CREATE', 'WO_START', 'WO_RESULT', 'WO_VERIFY', 'WO_COMPLETE', 'WO_COSTINFO', 'MRF_REVISION', 'OPNAME', 'DISC', 'ADJ_POST', 'ADJ_REV', 'AOPNAME', 'AOP_REVIEW', 'AADJ_APPLY', 'ASSET_REV', 'CAP_READY', 'CAP_SUBMIT', 'CAP_REV', 'DSP_VERIFY', 'DSP_CONFIRM'];
  S.slaHours = (s, job) => { const c = (s.slaConfig || {})[job]; return c && Number.isInteger(c.hours) ? c.hours : null; };
  S.slaDue = (s, job, from) => {
    const h = S.slaHours(s, job);
    if (h === null || !from) return null;
    const base = Date.parse(String(from).length <= 10 ? from + 'T00:00:00Z' : String(from).slice(0, 19) + 'Z');
    return Number.isNaN(base) ? null : new Date(base + h * 3600000).toISOString().slice(0, 19);
  };
  H['sla.set'] = (s, p, ctx) => {
    need(S.SLA_JOBS.includes(p.job), 'VALIDATION', 'Jenis pekerjaan tidak dikenal');
    const clear = p.hours === null || p.hours === undefined || p.hours === '';
    const h = clear ? null : +p.hours;
    need(clear || (Number.isInteger(h) && h >= 1 && h <= 720), 'VALIDATION', 'SLA dalam jam: bilangan bulat 1–720 (kosongkan untuk No Due Date)');
    s.slaConfig = s.slaConfig || {};
    const before = S.slaHours(s, p.job);
    need(before !== h, 'NO_CHANGE', 'Tidak ada perubahan');
    if (clear) delete s.slaConfig[p.job];
    else s.slaConfig[p.job] = { hours: h, by: ctx.user.id, at: ctx.now };
    (s.slaHistory = s.slaHistory || []).unshift({ job: p.job, before, after: h, by: ctx.user.id, at: ctx.now });
    log(s, ctx, 'sla.set', p.job, `${before === null ? '—' : before + ' jam'} → ${h === null ? '—' : h + ' jam'}`);
    return { job: p.job, hours: h };
  };
  /* AD8: Inventory PIC menyimpan Min/Max — tanpa approval, riwayat + audit; alasan wajib bila beda dari rekomendasi */
  H['minmax.set'] = (s, p, ctx) => {
    S.invMigrate(s);
    const r = S.stock(s, p.wh, p.item);
    need(r, 'NOT_FOUND', 'Baris stok gudang × item tidak ditemukan');
    need(intN(p.min, 0) && intN(p.max, 0), 'VALIDATION', 'Min dan Max harus bilangan bulat ≥ 0');
    const mn = +p.min, mx = +p.max;
    need(mn <= mx, 'VALIDATION', 'Min tidak boleh lebih besar dari Max');
    need(mn !== r.min || mx !== r.max, 'NO_CHANGE', 'Nilai sama dengan Min/Max saat ini');
    const rec = S.minMaxRec(s, p.wh, p.item);
    const reason = String(p.reason || '').trim();
    const differs = rec.min === null || mn !== rec.min || mx !== rec.max;
    need(!differs || reason, 'VALIDATION', 'Alasan wajib bila Min/Max berbeda dari rekomendasi');
    const max = s.minMaxHistory.reduce((m, x) => Math.max(m, +x.id.slice(4) || 0), 0);
    const h = { id: 'MMH-' + String(max + 1).padStart(4, '0'), wh: p.wh, item: p.item, oldMin: r.min, oldMax: r.max, min: mn, max: mx, recMin: rec.min, recMax: rec.max, adu: rec.adu ? Math.round(rec.adu.adu * 1000) / 1000 : null, lead: rec.lt ? rec.lt.days : null, reason, by: ctx.user.id, ts: ctx.now };
    s.minMaxHistory.push(h);
    r.min = mn;
    r.max = mx;
    log(s, ctx, 'minmax.set', h.id, `${p.wh} ${p.item}: Min ${h.oldMin}→${mn}, Max ${h.oldMax}→${mx}${reason ? ' — ' + reason : ''}`);
    return h;
  };
  /* U10: alasan pemakaian abnormal — informasi, tanpa approval & tanpa perubahan stok */
  H['usage.reason'] = (s, p, ctx) => {
    S.invMigrate(s);
    need(/^\d{4}-\d{2}$/.test(String(p.period || '')), 'VALIDATION', 'Periode tidak valid');
    need(S.stock(s, p.wh, p.item), 'NOT_FOUND', 'Baris stok gudang × item tidak ditemukan');
    need(S.IAC.REASONS[p.code], 'VALIDATION', 'Pilih alasan dari daftar');
    const note = String(p.note || '').trim();
    need(p.code !== 'OTHER' || note, 'VALIDATION', 'Catatan wajib untuk alasan Other');
    need(S.usageRow(s, p.wh, p.item, p.period).st === 'ABNORMAL', 'STATE', 'Alasan hanya untuk pemakaian berstatus Abnormal');
    let r = s.usageReasons.find((x) => x.wh === p.wh && x.item === p.item && x.period === p.period);
    if (!r) { r = { id: 'UR-' + String(s.usageReasons.length + 1).padStart(4, '0'), wh: p.wh, item: p.item, period: p.period, history: [] }; s.usageReasons.push(r); }
    else r.history.push({ ts: r.ts, by: r.by, code: r.code, note: r.note });
    Object.assign(r, { code: p.code, note, by: ctx.user.id, ts: ctx.now });
    log(s, ctx, 'usage.reason', r.id, `${p.wh} ${p.item} ${p.period}: ${S.IAC.REASONS[p.code]}${note ? ' — ' + note : ''}`);
    return r;
  };

  HAWK.selectors = S;
  HAWK.handlers = H;
  /* shared engine helpers for feature modules (spend.js) — same rules, same audit, same rollback */
  HAWK.engine = { log, hist, need, get, stockRow, ledger, journal, fail };

  /* ======================= STORE ======================= */
  const KEY = 'hawk-jaens-demo-state-v3';
  HAWK.STATE_KEY = KEY;
  HAWK.createStore = function (opts = {}) {
    let storage = null;
    try {
      storage = opts.storage !== undefined ? opts.storage : root.localStorage; // may throw in sandboxed frames
    } catch (e) {
      storage = null;
    }
    let state = null;
    try {
      const raw = storage && storage.getItem(KEY);
      if (raw) state = JSON.parse(raw);
      if (state && state.meta.schema !== HAWK.seed().meta.schema) state = null;
    } catch (e) {
      state = null;
    }
    if (!state) state = HAWK.seed();
    S.mntMigrate(state); // NV55-001 D13/D21
    const subs = new Set();
    const store = {
      get state() {
        return state;
      },
      /* revision tag: lets several app windows (Demo Experience Center frames) share ONE sandbox state */
      get rev() {
        return (state.meta && state.meta.rev) || '';
      },
      /* reload when another window saved a newer state (same browser origin only — not multi-user sync) */
      sync() {
        try {
          const raw = storage && storage.getItem(KEY);
          if (!raw) return false;
          const next = JSON.parse(raw);
          if (!next || !next.meta || next.meta.schema !== state.meta.schema || next.meta.rev === state.meta.rev) return false;
          state = next;
          S.mntMigrate(state);
          subs.forEach((f) => f('sync'));
          return true;
        } catch (e) {
          return false;
        }
      },
      save() {
        state.meta.rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        try {
          storage && storage.setItem(KEY, JSON.stringify(state));
        } catch (e) {
          /* storage full or blocked — demo continues in memory */
        }
      },
      reset() {
        state = HAWK.seed();
        S.mntMigrate(state);
        store.save();
        subs.forEach((f) => f('reset'));
      },
      subscribe(f) {
        subs.add(f);
        return () => subs.delete(f);
      },
      /* run a domain handler transactionally: on error the state is rolled back */
      exec(op, payload, user) {
        const h = H[op];
        if (!h) throw new HawkError('NO_HANDLER', 'Operasi belum disimulasikan: ' + op);
        store.sync(); // never act on a stale copy when another window changed the shared sandbox
        const snapshot = JSON.stringify(state);
        try {
          const ctx = { user, now: U.now(state) };
          const res = h(state, payload || {}, ctx);
          (HAWK.afterExec || []).forEach((f) => f(state, op, ctx));
          store.save();
          subs.forEach((f) => f(op));
          return res;
        } catch (e) {
          state = JSON.parse(snapshot);
          throw e;
        }
      },
    };
    return store;
  };
})(typeof window !== 'undefined' ? window : globalThis);
