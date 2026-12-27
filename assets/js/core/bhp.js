/* Routine BHP Budget & Analysis (NP-HAWK-FINANCE-NV17-001) — mesin hitung NV-17, read-only.
   Bukan ledger, master, atau opname baru. Sumber yang dibaca:
   - budget & revenue: P7.performance (NV-10 / NV-15 / NV-16) · realisasi: baris budget 7P + jurnal pemakaian yang sudah diposting
   - stok: s.stock (NV-40) · PO: s.pos · opname & adjustment: s.opnames / s.adjustments (NV-46)
   - treatment, ingredient, dan histori treatment: s.bhp — fixture DEMO read-only, diganti data HAWK saat integrasi (BHP.SOURCE).
   Data yang tidak tersedia selalu null (N/A), tidak pernah nol. */
(function (root) {
  'use strict';
  const HAWK = (root.HAWK = root.HAWK || {});
  const U = HAWK.U;
  const S = HAWK.selectors;
  const P7 = HAWK.P7;
  const BHP = (HAWK.BHP = HAWK.BHP || {});

  const isN = (v) => typeof v === 'number' && Number.isFinite(v);
  const div = (a, b) => (isN(a) && isN(b) && b > 0 ? a / b : null);
  const sumAll = (xs) => (xs.length && xs.every(isN) ? U.sum(xs, (v) => v) : null); // satu nilai tidak tersedia → total tidak tersedia
  const r2 = (v) => (isN(v) ? Math.round(v * 100) / 100 : null);
  const EPS = 1e-9;
  const pad = (m) => String(m).padStart(2, '0');

  BHP.SOURCE = 'DEMO';
  BHP.DEFAULT_TOL = 5;
  BHP.BUS = ['BU-SPA', 'BU-ESS']; // lingkup NP: JAENS Spa (outlet) dan JAENS Essence
  BHP.CATS = { DIRECT: 'Direct HPP', OPEX: 'Operational Expense' };
  BHP.PO_OPEN = ['APPROVED', 'SENT', 'PARTIAL']; // F5: draft & menunggu approval tidak dihitung
  BHP.CENTRAL_WH = 'WH-PST'; // F6
  BHP.ACC_VARIANCE = '7110 Selisih Persediaan'; // F8
  BHP.HISTORY_MONTHS = 3; // F3
  BHP.STATUS = {
    FAVORABLE: { label: 'Favorable', cls: 'ok' },
    WITHIN: { label: 'Within Tolerance', cls: 'warn' },
    OVER: { label: 'Over Tolerance', cls: 'bad' },
    PENDING: { label: 'Pending Investigation', cls: 'violet' },
    NA: { label: 'Data Not Available', cls: '' },
  };

  /* ======================= data contoh DEMO (T1) ======================= */
  const DEMO_UNITS = { 'BHP-001': { unit: 'ml', per: 1000 }, 'BHP-002': { unit: 'gram', per: 500 }, 'BHP-005': { unit: 'ml', per: 10 }, 'BHP-008': { unit: 'gram', per: 1000 } }; // satuan pakai per 1 satuan stok
  const ing = (item, qty) => ({ item, qty, unit: DEMO_UNITS[item].unit });
  const DEMO_TREATMENTS = [
    { id: 'TRT-01', name: 'Balinese Massage 60 menit', mix: 0.3, ingredients: [ing('BHP-001', 50), ing('BHP-005', 1)] },
    { id: 'TRT-02', name: 'Balinese Massage 90 menit', mix: 0.2, ingredients: [ing('BHP-001', 75), ing('BHP-005', 1.5)] },
    { id: 'TRT-03', name: 'Coffee Body Scrub 60 menit', mix: 0.15, ingredients: [ing('BHP-001', 30), ing('BHP-002', 150)] },
    { id: 'TRT-04', name: 'Lulur Bali 90 menit', mix: 0.15, ingredients: [ing('BHP-001', 40), ing('BHP-008', 200), ing('BHP-005', 1)] },
    { id: 'TRT-05', name: 'Aromatherapy Massage 90 menit', mix: 0.12, ingredients: [ing('BHP-001', 60), ing('BHP-005', 3)] },
    { id: 'TRT-06', name: 'Royal Spa Package 120 menit', mix: 0.08, ingredients: [ing('BHP-001', 80), ing('BHP-002', 150), ing('BHP-008', 150), ing('BHP-005', 2)] },
  ];
  const DEMO_YEAR = { 'BR-UBD': 19550, 'BR-SHN': 26000, 'BR-TRK': 18900, 'BR-BSM': 15400 }; // treatment per tahun per outlet
  const season = (s) => s.season || (s.meta && s.meta.season) || Array(12).fill(1 / 12);

  BHP.migrate = (s) => {
    if (!s.bhpTol) s.bhpTol = [];
    if (s.bhp) return;
    const SEA = season(s);
    const history = [];
    Object.entries(DEMO_YEAR).filter(([id]) => S.org(s, id)).forEach(([branch, year]) => {
      for (let m = 1; m <= Math.floor(S.monthsElapsed(s)); m++)
        DEMO_TREATMENTS.forEach((t) => {
          const wobble = 0.96 + (P7.hash(branch + m + t.id) % 9) / 100; // 0,96..1,04 — tetap sama di setiap render
          history.push({ branch, period: `2026-${pad(m)}`, treatment: t.id, qty: Math.round(year * SEA[m - 1] * t.mix * wobble) });
        });
    });
    s.bhp = { source: 'DEMO', units: JSON.parse(JSON.stringify(DEMO_UNITS)), treatments: DEMO_TREATMENTS.map(({ mix, ...t }) => ({ ...JSON.parse(JSON.stringify(t)), bu: 'BU-SPA' })), history };
  };

  /* ======================= rumus murni (BL-01..BL-09) ======================= */
  /* BL-08 selisih = Actual − pembanding; pembanding nol / tidak tersedia → N/A. */
  BHP.variance = (actual, bench, tol = BHP.DEFAULT_TOL) => {
    const value = isN(actual) && isN(bench) ? actual - bench : null;
    const pct = value === null ? null : div(value, bench);
    let status = 'NA';
    if (value !== null && pct !== null) status = value <= EPS ? 'FAVORABLE' : pct * 100 <= tol + EPS ? 'WITHIN' : 'OVER';
    return { actual, bench, value, pct, tol, status };
  };
  BHP.evaluate = ({ targetRev = null, actualRev = null, ratio = null, original, flexible, standard = null, actual = null, tol = BHP.DEFAULT_TOL }) => {
    const ori = original !== undefined ? original : isN(targetRev) && isN(ratio) ? targetRev * ratio : null;
    const flex = flexible !== undefined ? flexible : isN(actualRev) && actualRev > 0 && isN(ratio) ? actualRev * ratio : null;
    const ratioActual = div(actual, actualRev);
    const obv = BHP.variance(actual, ori, tol);
    const fbv = BHP.variance(actual, flex, tol);
    const shv = BHP.variance(actual, standard, tol);
    /* BL-09: di bawah Original belum berarti efisien bila Flexible tidak ada atau terlampaui */
    if (obv.status === 'FAVORABLE' && fbv.status !== 'FAVORABLE') {
      obv.status = 'WITHIN';
      obv.note = fbv.status === 'NA' ? 'Di bawah Original Budget, tetapi belum bisa disebut efisien karena Flexible Budget tidak tersedia' : 'Di bawah Original Budget, tetapi di atas Flexible Budget sesuai revenue aktual';
    }
    const rv = BHP.variance(ratioActual, ratio, tol);
    return { original: ori, flexible: flex, standard, actual, ratio, ratioActual, obv, fbv, shv, ratioVar: { ...rv, pp: rv.value === null ? null : rv.value * 100, relative: rv.pct } };
  };
  /* BL-05 */
  BHP.purchaseQty = ({ usage, target, soh, outstanding }) => ([usage, target, soh, outstanding].every(isN) ? Math.max(0, r2(usage + target - soh - outstanding)) : null);
  /* BL-07 */
  BHP.stockVariance = (system, physical, price) => {
    const qty = isN(system) && isN(physical) ? physical - system : null;
    return { qty, value: qty === null || !isN(price) || price <= 0 ? null : qty * price };
  };

  /* ======================= klasifikasi, akses, periode ======================= */
  BHP.classOf = (it) => (!it || !it.routine ? null : it.p === 'PRODUCT' ? 'DIRECT' : ['PLACE', 'FACILITY'].includes(it.p) ? 'OPEX' : null); // F1: hanya pengelompokan NV-17
  const lineClass = (l) => (l.cls !== 'OPEX' ? null : l.p === 'PRODUCT' ? 'DIRECT' : (l.p === 'PLACE' && l.sub === 'Kebersihan & laundry') || (l.p === 'FACILITY' && l.kind === 'INVENTORY') ? 'OPEX' : null);
  const ACC_CLASS = { 6100: 'DIRECT', 6110: 'OPEX', 6120: 'OPEX' };

  BHP.outlets = (s) => {
    const order = Object.keys(s.branchRevenue || {}); // Center, Shanti, Triloka, Bisma
    const at = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
    return S.branches(s).filter((b) => S.buOf(s, b.id) === 'BU-SPA').map((b) => b.id).sort((a, b) => at(a) - at(b));
  };
  /* Unit yang boleh dilihat akun. inScope = pilihan lingkup di header (opsional). */
  BHP.access = (s, u, inScope = () => true) => {
    if (!u || !['OWNER', 'FINANCE', 'BU_MANAGER', 'HEAD_DIV', 'SUPERVISOR'].includes(u.role)) return { ok: false, bus: [], outlets: [], whole: [] };
    const all = BHP.outlets(s);
    const outlets = all.filter((id) => S.userCovers(s, u, id) && inScope(id));
    const ess = S.userCovers(s, u, 'BU-ESS') && inScope('BU-ESS');
    const bus = (outlets.length ? ['BU-SPA'] : []).concat(ess ? ['BU-ESS'] : []);
    return { ok: bus.length > 0, bus, outlets, whole: (outlets.length && outlets.length === all.length ? ['BU-SPA'] : []).concat(ess ? ['BU-ESS'] : []) };
  };
  BHP.canSetTolerance = (s, u) => !!u && (u.role === 'OWNER' || (u.role === 'FINANCE' && (S.user(s, u.reportsTo) || {}).role === 'OWNER')); // T2: Finance Manager & Owner

  /* Filter tidak pernah melebihi akses: pilihan di luar lingkup dikembalikan ke unit yang diizinkan. */
  BHP.normalize = (s, u, f = {}, inScope) => {
    const acc = BHP.access(s, u, inScope);
    const fy = +f.fy === 2027 ? 2027 : 2026;
    let bu = f.bu === 'ALL' ? '' : f.bu || acc.bus[0] || '';
    if (bu && !acc.bus.includes(bu)) bu = acc.bus[0] || '';
    if (!bu && acc.bus.length < 2) bu = acc.bus[0] || '';
    let loc = bu === 'BU-SPA' && acc.outlets.includes(f.loc) ? f.loc : '';
    if (!bu && acc.whole.length < acc.bus.length) bu = acc.bus[0];
    if (bu === 'BU-SPA' && !loc && !acc.whole.includes('BU-SPA')) loc = acc.outlets[0] || '';
    const per = /^(FY|YTD|C|M(0[1-9]|1[0-2]))$/.test(f.per || '') ? f.per : 'FY';
    const lim = (v, d) => (+v >= 1 && +v <= 12 ? Math.round(+v) : d);
    const from = lim(f.from, 1);
    return { acc, fy, bu, loc, per, from, to: Math.max(from, lim(f.to, 12)), cat: f.cat === 'OPEX' ? 'OPEX' : 'DIRECT', ver: f.ver === 'REV' ? 'REV' : 'ORI' };
  };
  BHP.period = (s, f) => {
    const year = +s.meta.demoDate.slice(0, 4);
    const cm = +s.meta.demoDate.slice(5, 7);
    const done = f.fy === year ? Array.from({ length: Math.floor(S.monthsElapsed(s)) }, (_, i) => i + 1) : [];
    const seq = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
    const mm = f.per === 'YTD' ? done : f.per === 'C' ? seq(f.from, f.to) : /^M/.test(f.per) ? [+f.per.slice(1)] : seq(1, 12);
    const cur = f.fy === year && mm.includes(cm) ? cm : null;
    return { mm, done, av: mm.filter((m) => done.includes(m)), plan: mm.filter((m) => f.fy > year || (f.fy === year && m >= cm)), cur };
  };
  BHP.span = (mm, fy) => (!mm.length ? '—' : mm.length === 1 ? `${U.BULAN[mm[0] - 1]} ${fy}` : `${U.BULAN[mm[0] - 1]}–${U.BULAN[mm[mm.length - 1] - 1]} ${fy}`);

  /* ======================= toleransi (T2) ======================= */
  /* NV-17 periode ini → NV-17 semua periode → toleransi Product NV-15 (rencana ber-parameter) → 5% */
  BHP.tolerance = (s, { fy, bu, cat, per }) => {
    const rec = (k) => (s.bhpTol || []).find((x) => x.fy === fy && x.bu === bu && x.cat === cat && x.per === k && isN(x.pct));
    const own = (/^M/.test(per || '') && rec(per)) || rec('ALL');
    if (own) return { pct: own.pct, source: 'NV-17', per: own.per };
    const b = s.budgets.find((x) => x.fy === fy && x.bu === bu);
    const a = cat === 'DIRECT' && b && P7.cfgOf(b) ? P7.cfgOf(b).alloc.PRODUCT : null;
    if (a && isN(a.tol)) return { pct: a.tol, source: 'NV-15', per: 'ALL' };
    return { pct: BHP.DEFAULT_TOL, source: 'DEFAULT', per: 'ALL' };
  };

  /* ======================= standard HPP (BL-03, BL-04) ======================= */
  const ingredientIssue = (s, x) => {
    const it = S.item(s, x.item);
    const cv = s.bhp.units[x.item];
    if (!it) return `Item ${x.item} tidak ada di Item Master`;
    if (!isN(x.qty) || x.qty <= 0) return `Standard qty ${it.name} belum diisi`;
    if (!cv || !isN(cv.per) || cv.per <= 0) return `Konversi satuan ${it.name} belum tersedia`;
    if (x.unit !== cv.unit) return `Satuan ${it.name} tidak cocok: ingredient ${x.unit || '—'}, konversi ${cv.unit}`;
    return null;
  };
  BHP.toStockUnit = (s, x) => (ingredientIssue(s, x) ? null : x.qty / s.bhp.units[x.item].per);
  BHP.standardHpp = (s, t) => {
    if (!t || !(t.ingredients || []).length) return { value: null, issues: [`Ingredient ${t ? t.name : 'treatment'} belum tersedia`] };
    const issues = t.ingredients.map((x) => ingredientIssue(s, x) || (S.avgCost(s, x.item) > 0 ? null : `Harga ${S.itemName(s, x.item)} belum tersedia`)).filter(Boolean);
    return { value: issues.length ? null : U.sum(t.ingredients, (x) => BHP.toStockUnit(s, x) * S.avgCost(s, x.item)), issues };
  };
  const histOf = (s, branch, fy, m) => s.bhp.history.filter((h) => h.branch === branch && h.period === `${fy}-${pad(m)}`);
  const standardFor = (s, outlets, fy, av) => {
    if (!av.length) return { value: null, issues: [] };
    const issues = [];
    const cost = {};
    let value = 0;
    outlets.forEach((o) => av.forEach((m) => {
      const h = histOf(s, o, fy, m);
      if (!h.length) return issues.push(`Histori treatment ${S.orgName(s, o)} ${U.BULAN[m - 1]} ${fy} belum tersedia`);
      h.forEach((x) => {
        cost[x.treatment] = cost[x.treatment] || BHP.standardHpp(s, s.bhp.treatments.find((t) => t.id === x.treatment));
        if (cost[x.treatment].value === null) issues.push(...cost[x.treatment].issues);
        else value += x.qty * cost[x.treatment].value;
      });
    }));
    return { value: issues.length ? null : value, issues: U.uniq(issues) };
  };

  /* ======================= realisasi (BL-06) ======================= */
  const orgOfCc = (s, id) => ((s.costCenters || []).find((c) => c.id === id) || {}).org;
  const inCell = (s, cell, org) => !!org && (cell.loc ? org === cell.loc : S.buOf(s, org) === cell.bu || org === cell.bu);
  /* Pemakaian (stock issue / retur) dari jurnal; penerimaan, pembelian, dan pembayaran bukan HPP. Jurnal bawaan seed sudah termasuk realisasi DEMO. */
  const usageJournals = (s, cell, cat, fy, mm) => {
    const out = { posted: 0, pending: 0, n: 0 };
    const seeded = (j) => s.ledger.some((g) => g.note === 'Seed history' && g.ref === j.source && g.ts === j.ts);
    (s.journals || []).filter((j) => ['CONSUMPTION', 'RETURN'].includes(j.kind) && +j.ts.slice(0, 4) === fy && mm.includes(+j.ts.slice(5, 7)) && !seeded(j)).forEach((j) =>
      j.lines.filter((l) => ACC_CLASS[l.acc.slice(0, 4)] === cat && inCell(s, cell, orgOfCc(s, l.cc))).forEach((l) => {
        out[j.status === 'POSTED' ? 'posted' : 'pending'] += (l.dr || 0) - (l.cr || 0);
        if (j.status === 'POSTED') out.n += 1;
      })
    );
    return out;
  };
  const varianceMapped = (s, cat) => {
    const m = (s.coa7p || {})[BHP.ACC_VARIANCE];
    return !!m && (cat === 'DIRECT' ? m.p === 'PRODUCT' : ['PLACE', 'FACILITY'].includes(m.p));
  };

  /* ======================= stok: opname & adjustment existing (BL-07) ======================= */
  const whIn = (s, cell) => s.warehouses.filter((w) => w.org && w.id !== BHP.CENTRAL_WH && inCell(s, cell, w.org));
  BHP.stockRows = (s, cell, cat, fy, mm, tol = BHP.DEFAULT_TOL) => {
    const whs = whIn(s, cell).map((w) => w.id);
    return (s.opnames || []).filter((o) => whs.includes(o.wh) && !['PLANNED', 'CANCELLED'].includes(o.status) && String(o.date || o.cutoff || '').slice(0, 4) === String(fy) && mm.includes(+String(o.date || o.cutoff).slice(5, 7))).flatMap((o) =>
      o.lines.map((l, li) => ({ l, li })).filter(({ l }) => BHP.classOf(S.item(s, l.item)) === cat && isN(l.counted) && isN(l.system)).map(({ l, li }) => {
        const v = BHP.stockVariance(l.system, l.counted, S.avgCost(s, l.item));
        const adj = S.iacActiveAdj(s, o.id, li) || null;
        const jr = (s.journals || []).find((j) => (adj ? j.id === adj.journalRef : !o.v2 && j.kind === 'STOCK_ADJUSTMENT' && j.source === o.id));
        const applied = adj ? adj.posting === 'POSTED' : !o.v2 && o.status === 'APPROVED';
        const resolved = applied || (l.disc && ['NO_ADJUSTMENT', 'CORRECTED'].includes(l.disc.status));
        const lack = v.qty < 0 ? div(-v.qty, l.system) : 0;
        const status = !v.qty ? 'FAVORABLE' : !resolved ? 'PENDING' : v.qty > 0 ? 'FAVORABLE' : lack === null ? 'NA' : lack * 100 <= tol + EPS ? 'WITHIN' : 'OVER';
        return { opname: o.id, date: o.date || o.cutoff, wh: o.wh, org: S.wh(s, o.wh).org, li, item: l.item, system: l.system, physical: l.counted, ...v, adj, category: adj ? S.IAC.REASONS[adj.reason] || adj.reason : null, applied, journalPosted: !!jr && jr.status === 'POSTED', adjStatus: !v.qty ? 'NONE' : applied ? (jr && jr.status !== 'POSTED' ? 'JOURNAL' : 'POSTED') : adj ? adj.status : l.disc && ['NO_ADJUSTMENT', 'CORRECTED'].includes(l.disc.status) ? l.disc.status : 'OPEN', status };
      })
    );
  };

  /* ======================= ringkasan per lingkup ======================= */
  const weight = (s, mm) => U.sum(mm, (m) => season(s)[m - 1]);
  function cellCalc(s, u, f, per, cell, lines) {
    const tol = BHP.tolerance(s, { fy: f.fy, bu: cell.bu, cat: f.cat, per: f.per });
    const issues = [];
    const b = s.budgets.find((x) => x.fy === f.fy && x.bu === cell.bu);
    const perf = (ver) => P7.performance(s, u, { fy: f.fy, bu: cell.bu, loc: cell.loc || undefined, per: 'FY', ver }).units[0];
    const pr = perf('ORI');
    const tw = weight(s, per.mm);
    const cw = weight(s, per.av);
    const aw = div(cw, weight(s, per.done));
    const scale = (v, k) => (isN(v) && isN(k) && per.mm.length ? v * k : null);
    const rowOf = (x) => ((x && x.service.rows.find((r) => r.key === 'PRODUCT')) || {}).budget;
    const own = lines.filter((l) => l.bu === cell.bu && (!cell.loc || l.loc === cell.loc) && lineClass(l) === f.cat);
    const direct = f.cat === 'DIRECT';
    const revT = pr ? pr.service.revT : null;
    let ori = direct ? rowOf(pr) : own.length ? U.sum(own, (l) => l.original) : null;
    let rev = direct ? rowOf(perf('')) : own.length ? U.sum(own, (l) => l.revised) : null;
    if (direct && cell.loc && f.fy >= HAWK.P_FINCOST.from && !isN(revT)) ori = rev = null; // pagu outlet butuh target revenue yang boleh dilihat peran ini
    if (!isN(ori)) { ori = null; issues.push(direct ? 'Original Budget belum tersedia untuk lingkup ini' : `Budget khusus BHP operasional belum dipisah untuk ${S.orgName(s, cell.loc || cell.bu)} FY${f.fy}`); }
    if (!isN(rev)) rev = null;
    if (!isN(revT)) issues.push((pr && pr.na) || 'Target Revenue Service belum tersedia');
    if (b && b.status !== 'LOCKED') issues.push(`Budget FY${f.fy} ${S.orgName(s, cell.bu)} belum disetujui (${S.budgetStage(s, b)}), angkanya masih rencana`);
    const actualRev = per.av.length ? scale(pr && pr.service.revA, aw) : null;
    const usage = usageJournals(s, cell, f.cat, f.fy, per.mm);
    const stock = BHP.stockRows(s, cell, f.cat, f.fy, per.mm, tol.pct);
    const mapped = varianceMapped(s, f.cat);
    const adjusted = stock.filter((r) => r.applied && r.journalPosted && isN(r.value));
    const adjValue = mapped ? -U.sum(adjusted, (r) => r.value) : 0; // stok kurang menambah HPP
    const base = own.length && per.av.length ? U.sum(own, (l) => l.baseActual) * aw : null;
    const actual = base === null && !usage.n && !adjValue ? null : (base || 0) + usage.posted + adjValue;
    if (!isN(actual)) issues.push(per.cur ? `Belum ada jurnal pemakaian baru yang diposting di ${BHP.span(per.mm, f.fy)}` : `Realisasi ${BHP.span(per.mm, f.fy)} belum tersedia`);
    let std = { value: null, issues: [] };
    if (direct && cell.bu === 'BU-ESS') std.issues = ['Standard HPP Essence TO VERIFY: formula HPP produksi Essence belum tersedia'];
    else if (direct) std = standardFor(s, cell.loc ? [cell.loc] : BHP.outlets(s), f.fy, per.av);
    issues.push(...std.issues);
    const facts = lines.flatMap((l) => l.facts).filter((x) => x.kind === 'COMMIT' && BHP.classOf(S.item(s, x.sku)) === f.cat && inCell(s, cell, x.org));
    const commitment = per.cur && own.length ? U.sum(own, (l) => l.baseCommit) + U.sum(facts, (x) => x.amount) : null;
    const ratio = direct ? div(ori, revT) : null;
    return {
      ...cell, tol, budgetRef: b || null, issues, ratioDerived: direct && f.fy < HAWK.P_FINCOST.from, ratio,
      targetRev: scale(revT, tw), actualRev, original: scale(ori, tw), revised: scale(rev, tw), oriCmp: per.av.length ? scale(ori, cw) : null, revCmp: per.av.length ? scale(rev, cw) : null,
      flexible: direct && isN(ratio) && isN(actualRev) && actualRev > 0 ? actualRev * ratio : null, standard: std.value, actual, actualCmp: base, live: usage.n ? usage.posted : null, pending: usage.pending, commitment, stock,
      adj: { mapped, included: adjValue, waiting: mapped ? 0 : U.sum(adjusted, (r) => Math.abs(r.value)) },
      retail: direct && pr && pr.retail ? { rev: per.av.length ? scale(pr.retail.revA, aw) : null, hpp: per.av.length ? scale(pr.retail.row.actual, aw) : null } : null,
    };
  }
  const evalOf = (c, cat) => ({ ...BHP.evaluate({ actualRev: cat === 'DIRECT' ? c.actualRev : null, ratio: c.ratio, original: c.oriCmp, flexible: c.flexible, standard: c.standard, actual: c.actualCmp, tol: c.tol.pct }), rbv: BHP.variance(c.actualCmp, c.revCmp, c.tol.pct) });

  /* Ringkasan NV-17 Tab 1 & Tab 4. Variance selalu membandingkan bulan yang sama: hanya bulan yang realisasinya lengkap. */
  BHP.compute = (s, u, filter, inScope) => {
    const f = BHP.normalize(s, u, filter, inScope);
    if (!f.acc.ok) return { ok: false, f };
    const per = BHP.period(s, f);
    const lines = P7.lines(s, f.fy);
    const top = (f.bu ? [f.bu] : f.acc.bus).map((bu) => cellCalc(s, u, f, per, { bu, loc: bu === 'BU-SPA' ? f.loc : '' }, lines));
    let sum = top[0];
    if (top.length > 1) {
      const add = (k) => sumAll(top.map((c) => c[k]));
      const w = U.sum(top, (c) => c.original || 0);
      sum = { bu: '', loc: '', issues: U.uniq(top.flatMap((c) => c.issues)), ratioDerived: top.some((c) => c.ratioDerived), budgetRef: null, stock: top.flatMap((c) => c.stock), live: BHP.total(top, 'live').value, retail: (top.find((c) => c.retail) || {}).retail || null,
        tol: { pct: w ? r2(U.sum(top, (c) => c.tol.pct * (c.original || 0)) / w) : BHP.DEFAULT_TOL, source: 'WEIGHTED' }, adj: { mapped: top.some((c) => c.adj.mapped), included: U.sum(top, (c) => c.adj.included), waiting: U.sum(top, (c) => c.adj.waiting) } };
      ['targetRev', 'actualRev', 'original', 'revised', 'oriCmp', 'revCmp', 'flexible', 'standard', 'actual', 'actualCmp', 'commitment', 'pending'].forEach((k) => (sum[k] = add(k)));
      sum.ratio = f.cat === 'DIRECT' ? div(sum.original, sum.targetRev) : null;
    }
    const ev = evalOf(sum, f.cat);
    const units = f.loc || (f.bu && f.bu !== 'BU-SPA') ? [] : (f.bu ? [] : top.filter((c) => c.bu !== 'BU-SPA')).concat(f.acc.outlets.map((loc) => cellCalc(s, u, f, per, { bu: 'BU-SPA', loc }, lines)));
    const cells = units.slice().sort((a, b) => (a.loc ? 0 : 1) - (b.loc ? 0 : 1)).map((c) => ({ ...c, ev: evalOf(c, f.cat) }));
    const budget = f.ver === 'REV' ? sum.revised : sum.original;
    const names = { obv: 'Original Budget', fbv: 'Flexible Budget', shv: 'Standard HPP', ratioVar: 'Target HPP Ratio' };
    const alerts = Object.keys(names).filter((k) => ev[k].status === 'OVER').map((k) => ({ key: k, against: names[k], ...ev[k] }));
    return { ok: true, f, per, sum, ev, cells, budget, remaining: isN(budget) && isN(sum.actual) ? budget - sum.actual : null, budgetVar: f.ver === 'REV' ? ev.rbv : ev.obv, alerts, outletAlerts: cells.filter((c) => ['obv', 'fbv', 'shv'].some((k) => c.ev[k].status === 'OVER')).map((c) => c.loc || c.bu) };
  };

  /* ======================= Tab 2: estimasi pemakaian (BL-04, F3) ======================= */
  /* Estimasi treatment = rata-rata 3 bulan lengkap terakhir × faktor musim bulan rencana. Bukan target yang diketik Finance. */
  BHP.estimateTreatments = (s, branch, planMonths) => {
    const SEA = season(s);
    const year = +s.meta.demoDate.slice(0, 4);
    const last = Math.floor(S.monthsElapsed(s));
    const basis = Array.from({ length: BHP.HISTORY_MONTHS }, (_, i) => last - i).filter((m) => m >= 1 && histOf(s, branch, year, m).length).reverse();
    if (!basis.length) return { basis: [], rows: null };
    const factor = U.sum(planMonths, (m) => SEA[m - 1]) / (U.sum(basis, (m) => SEA[m - 1]) / basis.length);
    const ids = U.uniq(basis.flatMap((m) => histOf(s, branch, year, m).map((h) => h.treatment)));
    return {
      basis: basis.map((m) => `${year}-${pad(m)}`), factor,
      rows: ids.map((id) => {
        const hist = basis.map((m) => U.sum(histOf(s, branch, year, m).filter((h) => h.treatment === id), (h) => h.qty));
        const avg = U.sum(hist, (v) => v) / basis.length;
        return { treatment: id, hist, avg, est: avg * factor };
      }),
    };
  };
  const usageRow = (s, f, bu, loc, item, x) => {
    const it = S.item(s, item);
    const price = S.avgCost(s, item) || null; // F7
    const usage = r2(x.usage);
    return { bu, loc, org: loc || bu, item, name: it.name, unit: it.unit, cat: f.cat, usage, price, cost: isN(usage) && price ? usage * price : null, issue: x.issue || (price ? null : 'Harga item belum tersedia'), partial: x.partial || null, detail: x.detail || [], source: x.source, basis: x.basis || [], factor: x.factor || null };
  };
  BHP.usagePlan = (s, f, planMonths) => {
    const orgs = f.loc ? [f.loc] : f.bu === 'BU-ESS' ? [] : f.acc.outlets;
    const ess = !f.loc && f.bu !== 'BU-SPA' && f.acc.bus.includes('BU-ESS');
    const rows = [];
    if (!planMonths.length) return rows;
    const routine = (org) => {
      const wh = S.whOfOrg(s, org);
      return s.items.filter((i) => BHP.classOf(i) === f.cat && (s.stock.some((r) => wh && r.wh === wh.id && r.item === i.id) || s.itemBudgets.some((b) => b.branch === org && b.item === i.id))).map((i) => i.id);
    };
    orgs.forEach((loc) => {
      if (f.cat === 'OPEX') {
        /* BL-11: BHP operasional tidak dihitung dari treatment, memakai kuantitas yang sudah direncanakan per bulan */
        routine(loc).forEach((item) => {
          const got = planMonths.map((m) => ({ m, b: s.itemBudgets.find((x) => x.branch === loc && x.item === item && x.period === `${f.fy}-${pad(m)}`) })).filter((x) => x.b);
          rows.push(usageRow(s, f, 'BU-SPA', loc, item, { usage: got.length ? U.sum(got, (x) => x.b.qty) : null, source: 'ITEM_BUDGET', issue: got.length ? null : 'Belum ada rencana kuantitas untuk periode ini', partial: got.length && got.length < planMonths.length ? `Hanya ${got.map((x) => U.BULAN[x.m - 1]).join(', ')}` : null, detail: got.map((x) => ({ period: x.b.period, qty: x.b.qty })) }));
        });
        return;
      }
      const est = BHP.estimateTreatments(s, loc, planMonths);
      if (!est.rows) return routine(loc).forEach((item) => rows.push(usageRow(s, f, 'BU-SPA', loc, item, { usage: null, source: 'TREATMENT', issue: 'Histori treatment outlet ini belum tersedia' })));
      const by = {};
      const broken = [];
      est.rows.forEach((r) => {
        const t = s.bhp.treatments.find((x) => x.id === r.treatment);
        if (!t || !(t.ingredients || []).length) return broken.push(`Ingredient ${t ? t.name : r.treatment} belum tersedia`);
        t.ingredients.filter((x) => BHP.classOf(S.item(s, x.item)) === 'DIRECT').forEach((x) => (by[x.item] = by[x.item] || []).push({ ...r, name: t.name, std: x.qty, stdUnit: x.unit, issue: ingredientIssue(s, x), usage: ingredientIssue(s, x) ? null : r.est * BHP.toStockUnit(s, x) }));
      });
      Object.keys(by).sort().forEach((item) => {
        const bad = by[item].map((d) => d.issue).concat(broken).filter(Boolean);
        rows.push(usageRow(s, f, 'BU-SPA', loc, item, { usage: bad.length ? null : U.sum(by[item], (d) => d.usage), issue: U.uniq(bad).join('; ') || null, detail: by[item], source: 'TREATMENT', basis: est.basis, factor: est.factor }));
      });
    });
    if (ess) routine('BU-ESS').forEach((item) => rows.push(usageRow(s, f, 'BU-ESS', '', item, { usage: null, source: 'PRODUCTION', issue: 'TO VERIFY: data produksi Essence belum tersedia' })));
    return rows;
  };

  /* ======================= Tab 3: rencana pembelian (BL-05) — informasi, tidak membuat PR / PO ======================= */
  BHP.outstanding = (s, wh, item) => {
    const it = S.item(s, item) || {};
    const ls = (s.pos || []).filter((p) => p.deliverTo === wh && BHP.PO_OPEN.includes(p.status)).flatMap((p) => p.lines.filter((l) => l.item === item).map((l) => ({ po: p.id, status: p.status, unit: l.unit, qty: Math.max(0, l.qty - (l.received || 0)) }))).filter((x) => x.qty > 0);
    const bad = ls.find((x) => x.unit && x.unit !== it.unit);
    return { qty: bad ? null : U.sum(ls, (x) => x.qty), pos: ls, issue: bad ? `Satuan ${bad.po} (${bad.unit}) berbeda dari satuan stok (${it.unit})` : null };
  };
  BHP.purchasePlan = (s, f, planMonths) =>
    BHP.usagePlan(s, f, planMonths).map((r) => {
      const wh = S.whOfOrg(s, r.org);
      const st = wh ? S.stock(s, wh.id, r.item) : null;
      const out = wh ? BHP.outstanding(s, wh.id, r.item) : { qty: null, pos: [], issue: 'Gudang outlet tidak ditemukan' };
      const soh = st && isN(st.onHand) ? st.onHand : null;
      const target = st && isN(st.min) ? st.min : null; // F4
      const qty = BHP.purchaseQty({ usage: r.usage, target, soh, outstanding: out.qty });
      return { ...r, wh: wh ? wh.id : null, soh, target, out: out.qty, pos: out.pos, qty, buyCost: isN(qty) && r.price ? qty * r.price : null, issue: r.issue || out.issue || (st ? null : `Item belum terdaftar di stok ${wh ? wh.name : 'outlet'}`) };
    });
  BHP.central = (s, items) => U.uniq(items).map((item) => ({ item, soh: (S.stock(s, BHP.CENTRAL_WH, item) || {}).onHand, ...BHP.outstanding(s, BHP.CENTRAL_WH, item) })).filter((x) => isN(x.soh) || x.pos.length);
  BHP.total = (rows, k) => ({ value: rows.some((r) => isN(r[k])) ? U.sum(rows.filter((r) => isN(r[k])), (r) => r[k]) : null, missing: rows.filter((r) => !isN(r[k])).length });
})(typeof window !== 'undefined' ? window : globalThis);
