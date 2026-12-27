/* NV-17 Routine BHP Budget & Analysis (NP-HAWK-FINANCE-NV17-001).
   Empat tab dengan satu filter: Budget Overview, BHP Usage Plan, Purchase Plan, Actual & Variance.
   Semua angka dari HAWK.BHP (core/bhp.js). Halaman ini tidak membuat PR, PO, opname, atau adjustment;
   satu-satunya yang disimpan adalah toleransi (bhp.saveTolerance). */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const BHP = HAWK.BHP;
  const V = HAWK.views;
  const isN = (v) => typeof v === 'number' && Number.isFinite(v);
  const TABS = [['OVR', 'Budget Overview'], ['USE', 'BHP Usage Plan'], ['BUY', 'Purchase Plan'], ['VAR', 'Actual & Variance']];
  const NA = '<span class="muted" title="Data Not Available">N/A</span>';
  const money = (v) => (isN(v) ? U.rp(v) : NA);
  const short = (v) => (isN(v) ? U.rp(v, { short: true }) : 'N/A');
  const signed = (v, f) => (isN(v) ? (v > 0 ? '+' : '') + f(v) : NA);
  const pct = (v, d = 1) => (isN(v) ? U.pct(v, d) : 'N/A');
  const pp = (v) => `${U.num(v, 2)} pp`;
  const qty = (v) => (isN(v) ? Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 }) : NA);
  const badge = (k) => `<span class="badge ${BHP.STATUS[k].cls}" data-st="${k}">${BHP.STATUS[k].label}</span>`;
  const unitName = (s, bu, loc) => S.orgName(s, loc || bu);
  const adjLabel = { NONE: 'Tidak ada selisih', OPEN: 'Belum ada adjustment', NO_ADJUSTMENT: 'No Need Adjustment', CORRECTED: 'Corrected', JOURNAL: 'Posted ke stok, jurnal menunggu review Finance', POSTED: 'Posted', DRAFT: 'Draft', SUBMITTED: 'Menunggu approval', RETURNED: 'Dikembalikan', APPROVED: 'Disetujui, belum diposting' };
  const filterOf = (ctx) => ({ bu: ctx.L.fbu, loc: ctx.L.floc, fy: ctx.L.ffy, per: ctx.L.fper, from: ctx.L.ffrom, to: ctx.L.fto, cat: ctx.L.fcat, ver: ctx.L.fver });
  const perLabel = (f) => (f.per === 'FY' ? 'Annual' : f.per === 'YTD' ? 'YTD' : f.per === 'C' ? 'Custom' : 'Monthly');

  /* ---------- filter global: berlaku untuk keempat tab dan mengikuti lingkup akun ---------- */
  function filterBar(ctx, f, per) {
    const { s } = ctx;
    const sel = (k, label, opts, cur, dis) => `<div class="field"><label for="nv17-${k}">${label}</label><select class="inp" id="nv17-${k}" data-ch="flt" data-k="${k}" ${dis ? 'disabled' : ''}>${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    const months = U.BULAN.map((m, i) => [i + 1, m]);
    const kind = /^M/.test(f.per) ? 'M' : f.per;
    const bus = (f.acc.bus.length > 1 && f.acc.whole.length === f.acc.bus.length ? [['ALL', 'Spa + Essence']] : []).concat(f.acc.bus.map((b) => [b, S.orgName(s, b)]));
    const locs = f.bu === 'BU-SPA' ? (f.acc.whole.includes('BU-SPA') ? [['', 'Semua outlet']] : []).concat(f.acc.outlets.map((o) => [o, S.orgName(s, o)])) : [['', f.bu ? 'Tidak ada outlet' : 'Semua unit']];
    return `<div class="card p7-filters" id="nv17-filter"><div class="p7-fgrid">
      ${sel('fbu', 'Business Unit', bus, f.bu || 'ALL', bus.length < 2)}${sel('floc', 'Outlet', locs, f.loc, locs.length < 2)}
      ${sel('ffy', 'Fiscal Year', [[2026, 'FY2026'], [2027, 'FY2027']], f.fy)}
      ${sel('fkind', 'Period', [['M', 'Monthly'], ['YTD', 'YTD'], ['FY', 'Annual'], ['C', 'Custom']], kind)}
      ${kind === 'M' ? sel('fmonth', 'Bulan', months, +f.per.slice(1)) : ''}${kind === 'C' ? sel('ffrom', 'Dari', months, f.from) + sel('fto', 'Sampai', months.filter(([v]) => v >= f.from), f.to) : ''}
      ${sel('fcat', 'BHP Classification', Object.entries(BHP.CATS), f.cat)}${sel('fver', 'Budget Version', [['ORI', 'Original'], ['REV', 'Revised']], f.ver)}
      </div><div class="row" style="margin-top:10px"><span class="p7-chip on">${perLabel(f)} · ${BHP.span(per.mm, f.fy)}</span><span class="tiny muted">${per.av.length ? `Realisasi lengkap ${BHP.span(per.av, f.fy)}` : 'Belum ada bulan dengan realisasi lengkap di periode ini'}</span>${ui.demo('DATA CONTOH DEMO')}</div></div>`;
  }

  const issueBox = (list) => (list.length ? `<div class="alert info" id="nv17-issues">${ui.icon('alert', 16)}<span>${list.map(esc).join('<br>')}</span></div>` : '');
  const tolText = (t) => `${U.num(t.pct, t.pct % 1 ? 2 : 0)}%`;
  const tolSrc = { 'NV-17': 'diatur di NV-17', 'NV-15': 'dari NV-15', DEFAULT: 'nilai awal', WEIGHTED: 'rata-rata tertimbang budget' };

  /* ---------- Tab 1 ---------- */
  function compareChart(R) {
    const x = R.ev;
    const rows = [['Original Budget', x.original, '#8a8f98'], ['Flexible Budget', x.flexible, '#2f6fde'], ['Standard HPP', x.standard, '#12806f'], [R.f.cat === 'DIRECT' ? 'Actual HPP' : 'Actual', x.actual, '#c99a2e']];
    if (R.f.ver === 'REV') rows.splice(1, 0, ['Revised Budget', R.sum.revCmp, '#7b4bd6']);
    const max = Math.max(...rows.map((r) => (isN(r[1]) ? r[1] : 0)), 1);
    return `<div class="nv17-bars" role="img" aria-label="${esc(rows.map((r) => `${r[0]} ${short(r[1])}`).join(', '))}">${rows.map(([l, v, c]) => `<div class="nv17-bar"><span>${l}</span><div><i style="width:${isN(v) ? Math.max(0, (v / max) * 100) : 0}%;background:${c}"></i></div><b>${isN(v) ? short(v) : NA}</b></div>`).join('')}</div>`;
  }
  function overview(ctx, R) {
    const { s } = ctx;
    const { sum, ev, f, per } = R;
    const D = f.cat === 'DIRECT';
    const act = D ? 'Actual HPP' : 'Actual Expense';
    const cmp = per.av.length ? BHP.span(per.av, f.fy) : 'belum ada realisasi';
    const v = R.budgetVar;
    const k = (id, label, val, sub, cls = '') => `<div data-kpi="${id}">${ui.kpi(label, val, sub, cls)}</div>`;
    const na = D ? 'data belum tersedia' : 'tidak berlaku untuk biaya operasional';
    const kpis = `<div class="grid g5 keep2" id="nv17-kpi">
      ${k('targetRev', 'Target Revenue', short(sum.targetRev), 'Service, tanpa Retail')}
      ${k('actualRev', 'Actual Revenue', short(sum.actualRev), isN(sum.actualRev) ? `Service · ${cmp}` : 'belum tersedia')}
      ${k('original', 'Original Budget', short(sum.original), sum.budgetRef && sum.budgetRef.status === 'LOCKED' ? 'LOCKED, tidak berubah' : sum.budgetRef ? 'rencana, belum disetujui' : 'gabungan BU', f.ver === 'ORI' ? 'g-dark' : '')}
      ${k('flexible', 'Flexible Budget', short(sum.flexible), isN(sum.flexible) ? `analisis saja · ${cmp}` : na)}
      ${k('standard', 'Standard HPP', short(sum.standard), isN(sum.standard) ? `treatment aktual · ${cmp}` : na)}
      ${k('actual', act, short(sum.actual), isN(sum.actual) ? 'terverifikasi / posted' : 'belum tersedia', 'g-gold')}
      ${k('ratio', 'Target HPP Ratio', pct(ev.ratio, 2), !D ? na : sum.ratioDerived ? 'turunan: budget Product ÷ target Service' : 'dari NV-15')}
      ${k('ratioActual', 'Actual HPP Ratio', pct(ev.ratioActual, 2), isN(ev.ratioVar.pp) ? `${signed(ev.ratioVar.pp, pp)} dari target` : na)}
      ${k('variance', 'Budget Variance', isN(v.value) ? signed(v.value, short) : 'N/A', isN(v.pct) ? `${signed(v.pct, pct)} · ${cmp}` : 'belum dapat dibandingkan', v.status === 'OVER' ? 'p7-bad' : '')}
      ${k('remaining', 'Remaining Budget', short(R.remaining), isN(R.remaining) ? `${f.ver === 'REV' ? 'Revised' : 'Original'} − ${act}` : 'belum tersedia', isN(R.remaining) && R.remaining < 0 ? 'p7-bad' : '')}</div>`;
    const alerts = R.alerts.length
      ? `<div class="alert bad" id="nv17-alert">${ui.icon('alert', 16)}<span><b>Budget Alert: melewati toleransi ${tolText(sum.tol)}</b><br>${R.alerts.map((a) => `${act} ${pct(a.pct, 2)} di atas ${a.against}`).join('<br>')}</span></div>`
      : R.outletAlerts.length
        ? `<div class="alert warn" id="nv17-alert">${ui.icon('alert', 16)}<span><b>Budget Alert per unit</b><br>${R.outletAlerts.map((o) => esc(S.orgName(s, o))).join(', ')} melewati toleransi pada minimal satu pembanding. Total lingkup ini masih dalam toleransi.</span></div>`
        : isN(ev.actual) ? `<div class="alert ok" id="nv17-alert">${ui.icon('check', 16)}<span>Tidak ada selisih yang melewati toleransi ${tolText(sum.tol)} (${tolSrc[sum.tol.source]}).</span></div>` : '';
    const ver = `<div class="card"><h3>Versi budget dan komitmen</h3>${ui.table([{ h: 'Komponen', f: (r) => `<b>${r[0]}</b><div class="tiny muted">${r[2]}</div>` }, { h: BHP.span(per.mm, f.fy), num: true, f: (r) => money(r[1]) }], [
      ['Original Budget', sum.original, 'baseline, tidak pernah ditimpa'],
      ['Revised Budget', sum.revised, 'Original + revisi yang disetujui (NV-22)'],
      [act, sum.actual, 'hanya transaksi terverifikasi / posted'],
      ['Commitment / Outstanding', sum.commitment, per.cur ? 'terpisah, belum menjadi HPP' : 'hanya untuk periode yang memuat bulan berjalan'],
      ['Pemakaian menunggu posting jurnal', sum.pending, `belum masuk ${act}`],
    ])}</div>`;
    const chart = `<div class="card" id="nv17-chart"><div class="card-head"><h3>Budget vs realisasi, ${esc(cmp)}</h3><span class="r"><button class="btn sm" data-a="toVar">View Variance Detail</button></span></div>${compareChart(R)}<p class="tiny muted" style="margin:10px 0 0">Keempat angka memakai bulan yang sama, yaitu bulan dengan realisasi lengkap.</p></div>`;
    const cells = R.cells.length ? `<div class="card" id="nv17-units"><h3>Per outlet / unit, ${esc(cmp)}</h3>${ui.table([
      { h: 'Unit', f: (c) => `<b>${esc(unitName(s, c.bu, c.loc))}</b>` },
      { h: 'Original', num: true, f: (c) => short(c.ev.original) }, { h: 'Flexible', num: true, f: (c) => short(c.ev.flexible) }, { h: 'Standard', num: true, f: (c) => short(c.ev.standard) }, { h: 'Actual', num: true, f: (c) => `<b>${short(c.ev.actual)}</b>` },
      { h: 'Target ratio', num: true, f: (c) => pct(c.ev.ratio, 2) }, { h: 'Actual ratio', num: true, f: (c) => pct(c.ev.ratioActual, 2) },
      { h: 'vs Flexible', f: (c) => badge(c.ev.fbv.status) }, { h: 'vs Standard', f: (c) => badge(c.ev.shv.status) },
    ], R.cells)}</div>` : '';
    const retail = D && sum.retail && isN(sum.retail.hpp) ? `<p class="tiny muted" id="nv17-retail">HPP Retail ${short(sum.retail.hpp)} (revenue Retail ${short(sum.retail.rev)}) dicatat terpisah dan tidak masuk perhitungan Service di halaman ini.</p>` : '';
    return `${alerts}${kpis}<div class="grid g2">${chart}${ver}</div>${cells}${retail}${issueBox(sum.issues)}`;
  }

  /* ---------- Tab 2 & 3 ---------- */
  const planNote = (R) => (R.per.plan.length ? '' : `<div class="card">${ui.empty(`<b>Periode ${esc(BHP.span(R.per.mm, R.f.fy))} sudah lewat.</b><div class="tiny" style="margin:6px 0 10px">Rencana dihitung untuk bulan berjalan dan sesudahnya. Realisasinya ada di tab Actual & Variance.</div><button class="btn sm" data-a="planPer">Lihat bulan berjalan</button>`)}</div>`);
  const itemCols = (s) => [{ h: 'Item Code', f: (r) => `<span class="mono">${esc(r.item)}</span>` }, { h: 'Item Name', f: (r) => `<b>${esc(r.name)}</b>` }, { h: 'Outlet', f: (r) => (r.loc ? esc(S.orgName(s, r.loc)) : '—') }];
  const why = (r) => (r.issue ? `<div class="tiny bad-t nv17-why">${esc(r.issue)}</div>` : r.partial ? `<div class="tiny muted">${esc(r.partial)}</div>` : '');
  const totalTxt = (t) => `${money(t.value)}${t.missing ? `<div class="tiny muted">${t.missing} baris belum dapat dihitung</div>` : ''}`;
  function usage(ctx, R) {
    const { s, L } = ctx;
    const cur = ['live', 'plan'].includes(L.ut) ? L.ut : 'est';
    const sub = `<div class="seg" role="group" aria-label="Tampilan rencana">${[['est', 'Estimasi pemakaian'], ['live', 'Item budget bulan berjalan (MRF)'], ['plan', 'Rencana FY2027 per SKU']].map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}" data-a="sub" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (cur !== 'est') return `${sub}<p class="tiny muted" style="margin:0">Tampilan existing. Pilihan cabang atau budget ada di dalam tabel.</p>${HAWK.nv17Existing.render(ctx, cur)}`;
    if (!R.per.plan.length) return sub + planNote(R);
    const rows = BHP.usagePlan(s, R.f, R.per.plan);
    const t = BHP.total(rows, 'cost');
    return `${sub}<div class="card" id="nv17-usage"><div class="card-head"><h3>Estimasi pemakaian ${esc(BHP.span(R.per.plan, R.f.fy))}</h3><span class="r tiny muted">${R.f.cat === 'DIRECT' ? 'Rata-rata 3 bulan terakhir × musim × standard qty' : 'Kuantitas item budget bulanan'}</span></div>${ui.table([
      ...itemCols(s).slice(0, 2),
      { h: 'BHP Classification', f: (r) => BHP.CATS[r.cat] }, { h: 'Business Unit', f: (r) => esc(S.orgName(s, r.bu)) }, itemCols(s)[2],
      { h: 'Unit of Measure', f: (r) => esc(r.unit) },
      { h: 'Estimated Usage Quantity', num: true, f: (r) => qty(r.usage) + why(r) }, { h: 'Estimated Unit Cost', num: true, f: (r) => money(r.price) }, { h: 'Estimated Total Cost', num: true, f: (r) => `<b>${money(r.cost)}</b>` },
      { h: '', f: (r, i) => `<button class="btn sm ghost" data-a="detail" data-i="${i}">View Detail</button>` },
    ], rows, { empty: 'Tidak ada item BHP untuk filter ini.', foot: rows.length ? `<td colspan="8"><b>Total</b></td><td class="num"><b>${totalTxt(t)}</b></td><td></td>` : '' })}
      <p class="tiny muted" style="margin:8px 0 0">Jumlah treatment di sini adalah estimasi dari histori, bukan target penjualan. Data treatment dan ingredient masih contoh DEMO sampai terhubung ke HAWK ${ui.intBadge('TO VERIFY')}</p></div>`;
  }
  function detailModal(ctx, r) {
    const { s } = ctx;
    const src = r.source === 'TREATMENT' ? `Histori treatment ${r.basis.map((p) => `${U.BULAN[+p.slice(5) - 1]} ${p.slice(0, 4)}`).join(', ') || 'belum tersedia'}` : r.source === 'ITEM_BUDGET' ? 'Item budget bulanan (validasi MRF)' : 'Produksi Essence';
    const body = `<dl class="kv"><dt>Item</dt><dd>${esc(r.name)} <span class="mono tiny">${esc(r.item)}</span></dd><dt>Unit</dt><dd>${esc(unitName(s, r.bu, r.loc))}</dd><dt>Sumber</dt><dd>${esc(src)} ${ui.demo('DEMO')}</dd>${r.factor ? `<dt>Faktor periode</dt><dd>${U.num(r.factor, 3)} (musim bulan rencana ÷ rata-rata musim bulan histori)</dd>` : ''}<dt>Estimated Usage</dt><dd><b>${qty(r.usage)} ${esc(r.unit)}</b></dd></dl>${r.issue ? `<div class="alert warn" style="margin:10px 0">${ui.icon('alert', 16)}<span>${esc(r.issue)}</span></div>` : ''}${
      r.source === 'TREATMENT' && r.detail.length
        ? ui.table([
            { h: 'Treatment', f: (d) => `<b>${esc(d.name)}</b><div class="tiny muted">${d.treatment}</div>` },
            { h: 'Histori per bulan', f: (d) => d.hist.map((x) => U.num(x)).join(' · ') },
            { h: 'Estimated Treatment Qty', num: true, f: (d) => U.num(d.est) },
            { h: 'Standard qty', num: true, f: (d) => (isN(d.std) ? `${qty(d.std)} ${esc(d.stdUnit || '')}` : NA) },
            { h: 'Pemakaian', num: true, f: (d) => (isN(d.usage) ? `${qty(d.usage)} ${esc(r.unit)}` : NA) },
          ], r.detail)
        : r.detail.length ? ui.table([{ h: 'Periode', f: (d) => d.period }, { h: 'Qty item budget', num: true, f: (d) => `${qty(d.qty)} ${esc(r.unit)}` }], r.detail) : ''}`;
    ui.openModal('Sumber estimasi pemakaian', body);
  }
  function purchase(ctx, R) {
    const { s } = ctx;
    if (!R.per.plan.length) return planNote(R);
    const rows = BHP.purchasePlan(s, R.f, R.per.plan);
    const t = BHP.total(rows, 'buyCost');
    const central = BHP.central(s, rows.map((r) => r.item));
    return `<div class="card" id="nv17-purchase"><div class="card-head"><h3>Rencana pembelian ${esc(BHP.span(R.per.plan, R.f.fy))}</h3><span class="r">${ui.demo('INFORMASI SAJA')}</span></div>${ui.table([
      ...itemCols(s), { h: 'UoM', f: (r) => esc(r.unit) },
      { h: 'Estimated Usage', num: true, f: (r) => qty(r.usage) }, { h: 'Stock on Hand', num: true, f: (r) => qty(r.soh) },
      { h: 'Outstanding Order', num: true, f: (r) => qty(r.out) + (r.pos.length ? `<div class="tiny muted">${r.pos.map((p) => esc(p.po)).join(', ')}</div>` : '') },
      { h: 'Target Ending Stock', num: true, f: (r) => qty(r.target) }, { h: 'Estimated Purchase Quantity', num: true, f: (r) => `<b>${qty(r.qty)}</b>${why(r)}` },
      { h: 'Estimated Unit Price', num: true, f: (r) => money(r.price) }, { h: 'Estimated Purchase Cost', num: true, f: (r) => `<b>${money(r.buyCost)}</b>` },
    ], rows, { empty: 'Tidak ada item BHP untuk filter ini.', foot: rows.length ? `<td colspan="10"><b>Total</b></td><td class="num"><b>${totalTxt(t)}</b></td>` : '' })}
      <p class="tiny muted" style="margin:8px 0 0">Estimated Purchase = Usage + Target Ending Stock − Stock on Hand − Outstanding Order, minimal 0. Target Ending Stock memakai Min Stock NV-40. Stok dan PO adalah posisi ${U.date(s.meta.demoDate)}. Halaman ini tidak membuat PR, PO, atau komitmen.</p></div>
      ${central.length ? `<div class="card" id="nv17-central"><h3>Stok Gudang Pusat (belum dibagi ke outlet)</h3>${ui.table([{ h: 'Item', f: (c) => `<b>${esc(S.itemName(s, c.item))}</b> <span class="mono tiny">${esc(c.item)}</span>` }, { h: 'Stock on Hand', num: true, f: (c) => qty(c.soh) }, { h: 'Outstanding Order', num: true, f: (c) => qty(c.qty) + (c.pos.length ? `<div class="tiny muted">${c.pos.map((p) => esc(p.po)).join(', ')}</div>` : '') }], central)}</div>` : ''}`;
  }

  /* ---------- Tab 4 ---------- */
  function variance(ctx, R) {
    const { s } = ctx;
    const { sum, ev, f, per } = R;
    const D = f.cat === 'DIRECT';
    const act = D ? 'Verified Actual HPP' : 'Verified Actual Expense';
    const cmp = per.av.length ? BHP.span(per.av, f.fy) : 'periode ini';
    const rows = [['obv', 'Original Budget Variance', ev.obv, 'Original Budget'], ...(f.ver === 'REV' ? [['rbv', 'Revised Budget Variance', ev.rbv, 'Revised Budget']] : []), ['fbv', 'Flexible Budget Variance', ev.fbv, 'Flexible Budget'], ['shv', 'Standard HPP Variance', ev.shv, 'Standard HPP']];
    const none = (k) => (!D && k !== 'obv' && k !== 'rbv' ? 'Tidak berlaku: biaya operasional tidak dihitung dari treatment atau rasio HPP' : '');
    const tbl = `<div class="card" id="nv17-variance"><div class="card-head"><h3>Selisih budget dan HPP, ${esc(cmp)}</h3><span class="r row" style="gap:8px"><span class="badge" id="nv17-tol">Toleransi ${tolText(sum.tol)}, ${tolSrc[sum.tol.source]}</span>${ctx.can('bhp.saveTolerance') && BHP.canSetTolerance(s, ctx.user) ? '<button class="btn sm ghost" data-a="tol">Atur toleransi</button>' : ''}</span></div>${ui.table([
      { h: 'Selisih', f: (r) => `<b>${r[1]}</b>${r[2].note || none(r[0]) ? `<div class="tiny muted">${r[2].note || none(r[0])}</div>` : ''}` },
      { h: act, num: true, f: (r) => money(r[2].actual) }, { h: 'Pembanding', num: true, f: (r) => money(r[2].bench) },
      { h: 'Selisih (Rp)', num: true, f: (r) => `<b>${signed(r[2].value, U.rp)}</b>` }, { h: 'Selisih (%)', num: true, f: (r) => (isN(r[2].pct) ? signed(r[2].pct, (v) => pct(v, 2)) : NA) },
      { h: 'Status', f: (r) => badge(r[2].status) },
    ], rows, { rowAttr: (r) => `data-var="${r[0]}"` })}
      <div class="grid g4 keep2" style="margin-top:12px" id="nv17-ratio">${ui.kpi('Target HPP Ratio', pct(ev.ratio, 2), sum.ratioDerived && D ? 'turunan budget terkunci' : '')}${ui.kpi('Actual HPP Ratio', pct(ev.ratioActual, 2), 'Actual HPP ÷ Actual Revenue Service')}${ui.kpi('HPP Ratio Variance', isN(ev.ratioVar.pp) ? signed(ev.ratioVar.pp, pp) : 'N/A', 'percentage point')}${ui.kpi('Relatif terhadap target', isN(ev.ratioVar.relative) ? signed(ev.ratioVar.relative, (v) => pct(v, 2)) : 'N/A', badge(ev.ratioVar.status))}</div></div>`;
    const canOp = HAWK.roleAllows(HAWK.screen(46).roles, ctx.user);
    const st = sum.stock.filter((r) => r.qty);
    const stock = `<div class="card" id="nv17-stock"><div class="card-head"><h3>Selisih stok opname, ${esc(BHP.span(per.mm, f.fy))}</h3><span class="r">${canOp ? '<button class="btn sm ghost" data-nav="46">Buka Stock Opname (NV-46)</button>' : '<span class="tiny muted">Detail opname di luar akses peran ini</span>'}</span></div>${ui.table([
      { h: 'Item', f: (r) => `<b>${esc(S.itemName(s, r.item))}</b><div class="tiny muted">${esc(r.item)} · ${esc(S.orgName(s, r.org))}</div>` },
      { h: 'System', num: true, f: (r) => qty(r.system) }, { h: 'Physical', num: true, f: (r) => qty(r.physical) },
      { h: 'Stock Variance Quantity', num: true, f: (r) => `<b>${signed(r.qty, qty)}</b> <span class="tiny muted">${esc((S.item(s, r.item) || {}).unit || '')}</span>` }, { h: 'Stock Variance Value', num: true, f: (r) => signed(r.value, U.rp) },
      { h: 'Adjustment Category', f: (r) => (r.category ? esc(r.category) : '—') }, { h: 'Adjustment Status', f: (r) => esc(adjLabel[r.adjStatus] || ui.statusLabel(r.adjStatus)) },
      { h: 'Status', f: (r) => badge(r.status) }, { h: '', f: (r) => (canOp ? `<button class="btn sm ghost" data-nav="46" data-q='${esc(JSON.stringify({ op: r.opname }))}'>${esc(r.opname)}</button>` : esc(r.opname)) },
    ], st, { empty: sum.stock.length ? 'Tidak ada selisih pada opname periode ini.' : 'Data Not Available: belum ada hasil stock opname untuk lingkup dan periode ini.' })}</div>`;
    const actual = `<div class="card" id="nv17-actual"><h3>${act}, ${esc(BHP.span(per.mm, f.fy))}</h3>${ui.table([{ h: 'Komponen', f: (r) => `<b>${r[0]}</b><div class="tiny muted">${r[2]}</div>` }, { h: 'Nilai', num: true, f: (r) => money(r[1]) }], [
      ['Realisasi bulan lengkap', sum.actualCmp, per.av.length ? `${BHP.span(per.av, f.fy)}, realisasi DEMO` : 'belum ada'],
      ['Pemakaian bulan berjalan', sum.live, isN(sum.live) ? 'jurnal pemakaian yang sudah diposting' : 'belum ada jurnal pemakaian baru yang diposting'],
      ['Stock adjustment', sum.adj.mapped ? sum.adj.included : null, sum.adj.mapped ? 'adjustment dengan jurnal posted' : 'belum dihitung: akun 7110 Selisih Persediaan belum dipetakan Finance di NV-16'],
    ].concat([[`Total ${act}`, sum.actual, 'pembelian, penerimaan barang, dan pembayaran tidak dihitung sebagai HPP']]))}${sum.adj.waiting ? `<p class="tiny muted">Selisih posted ${U.rp(sum.adj.waiting)} masih terpisah sampai akun 7110 dipetakan.</p>` : ''}</div>`;
    return `${tbl}${stock}${actual}${issueBox(sum.issues)}`;
  }

  /* ---------- toleransi ---------- */
  function tolModal(ctx, R) {
    const { s } = ctx;
    const bus = BHP.BUS.filter((b) => S.userCovers(s, ctx.user, b));
    const bu = R.f.bu || bus[0];
    const cur = BHP.tolerance(s, { fy: R.f.fy, bu, cat: R.f.cat, per: R.f.per });
    const o = (list, v) => list.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const perName = (k) => (k === 'ALL' ? 'Semua periode' : U.BULAN[+k.slice(1) - 1]);
    const hist = (s.bhpTol || []).flatMap((r) => r.history.map((h) => ({ ...h, r }))).sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 8);
    ui.openModal('Toleransi selisih BHP', `<div class="grid g2">
      <div class="field"><label for="tol-fy">Fiscal Year</label><select class="inp" id="tol-fy">${o([['2026', 'FY2026'], ['2027', 'FY2027']], String(R.f.fy))}</select></div>
      <div class="field"><label for="tol-bu">Business Unit</label><select class="inp" id="tol-bu">${o(bus.map((b) => [b, S.orgName(s, b)]), bu)}</select></div>
      <div class="field"><label for="tol-cat">Kategori biaya</label><select class="inp" id="tol-cat">${o(Object.entries(BHP.CATS), R.f.cat)}</select></div>
      <div class="field"><label for="tol-per">Periode</label><select class="inp" id="tol-per">${o([['ALL', 'Semua periode']].concat(U.BULAN.map((m, i) => ['M' + String(i + 1).padStart(2, '0'), m])), /^M/.test(R.f.per) ? R.f.per : 'ALL')}</select></div>
      <div class="field"><label for="tol-pct">Toleransi (%)</label><input class="inp" id="tol-pct" type="number" min="0" max="100" step="0.01" value="${cur.pct}"><span class="hint">Kosongkan untuk kembali ke nilai awal.</span></div>
      <div class="field"><label for="tol-note">Catatan</label><input class="inp" id="tol-note" maxlength="160"></div></div>
      <p class="tiny muted">Hanya mengubah status selisih. Budget, termasuk yang LOCKED, dan transaksi tidak berubah.</p>
      <h3 style="margin-top:12px">Riwayat perubahan</h3>${ui.table([{ h: 'Waktu', f: (h) => U.datetime(h.ts) }, { h: 'Oleh', f: (h) => esc(S.userName(s, h.by)) }, { h: 'Berlaku untuk', f: (h) => `FY${h.r.fy} · ${esc(S.orgName(s, h.r.bu))} · ${BHP.CATS[h.r.cat]} · ${perName(h.r.per)}` }, { h: 'Perubahan', f: (h) => `${h.before}% → ${h.after}%${h.note ? `<div class="tiny muted">${esc(h.note)}</div>` : ''}` }], hist, { empty: 'Belum ada perubahan.' })}`,
      '<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="tolSave">Simpan toleransi</button>');
  }

  const compute = (ctx) => BHP.compute(ctx.s, ctx.user, filterOf(ctx), ctx.inScope);
  V[17] = {
    render(ctx) {
      const { L } = ctx;
      const R = compute(ctx);
      if (!R.ok) return `<div class="card">${ui.empty('<b>Tidak ada outlet Spa atau Essence dalam lingkup akses Anda.</b><div class="tiny" style="margin-top:6px">Halaman ini hanya untuk JAENS Spa dan JAENS Essence. Periksa juga pilihan Business Unit di bagian atas.</div>')}</div>`;
      if (!TABS.some(([k]) => k === L.t)) L.t = 'OVR';
      const body = { OVR: overview, USE: usage, BUY: purchase, VAR: variance }[L.t](ctx, R);
      return `<div class="stack" id="nv17">${filterBar(ctx, R.f, R.per)}${ui.tabs('t', TABS, L.t)}${body}</div>`;
    },
    actions: {
      ...HAWK.nv17Existing.actions,
      flt(el, ctx) {
        const { L } = ctx;
        const k = el.dataset.k;
        const v = el.value;
        if (k === 'fkind') L.fper = v === 'M' ? 'M' + ctx.s.meta.demoDate.slice(5, 7) : v;
        else if (k === 'fmonth') L.fper = 'M' + String(v).padStart(2, '0');
        else L[k] = v;
        if (k === 'fbu') L.floc = '';
        if (k === 'fbu' || k === 'floc') L.br = L.floc || undefined;
        ctx.rerender();
      },
      toVar(el, ctx) {
        ctx.L.t = 'VAR';
        ctx.rerender();
      },
      planPer(el, ctx) {
        ctx.L.ffy = 2026;
        ctx.L.fper = 'M' + ctx.s.meta.demoDate.slice(5, 7);
        ctx.rerender();
      },
      sub(el, ctx) {
        ctx.L.ut = el.dataset.v;
        ctx.rerender();
      },
      detail(el, ctx) {
        const R = compute(ctx);
        detailModal(ctx, BHP.usagePlan(ctx.s, R.f, R.per.plan)[+el.dataset.i]);
      },
      tol(el, ctx) {
        tolModal(ctx, compute(ctx));
      },
      tolSave(el, ctx) {
        const raw = ctx.val('tol-pct').trim();
        ctx.act('bhp.saveTolerance', { fy: +ctx.val('tol-fy'), bu: ctx.val('tol-bu'), cat: ctx.val('tol-cat'), per: ctx.val('tol-per'), pct: raw === '' ? null : +raw, note: ctx.val('tol-note') }, 'Toleransi tersimpan', () => ui.closeModal());
      },
    },
  };
})();
