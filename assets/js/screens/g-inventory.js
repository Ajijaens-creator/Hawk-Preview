/* Module G — Warehouse & Inventory (NV-38..46). Inventory/transfer = existing HAWK engine (TO VERIFY); bin/put-away = NEW. */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const vh = HAWK.vh;
  const esc = U.esc;
  const V = HAWK.views;
  const q = (o) => esc(JSON.stringify(o));
  const LT = { RECEIPT: ['Penerimaan', 'ok'], ISSUE: ['Pemakaian', 'info'], TRANSFER_OUT: ['Transfer keluar', 'warn'], TRANSFER_IN: ['Transfer masuk', 'ok'], ADJUST: ['Penyesuaian', 'violet'], RETURN: ['Retur', 'gold'] };
  const ltype = (t) => `<span class="badge ${(LT[t] || ['', ''])[1]}">${(LT[t] || [t])[0]}</span>`;
  const whsFor = (ctx) => ctx.s.warehouses.filter((w) => ctx.inScope(w.org));
  const stockFor = (ctx) => {
    const ids = whsFor(ctx).map((w) => w.id);
    return ctx.s.stock.filter((x) => ids.includes(x.wh));
  };
  /* Status stok = S.stockStatus (NP-HAWK-FINANCE-NV01-001 D1): Low = 0 < SOH ≤ Min, Negatif terpisah dari Habis. */
  const health = (x) => { const k = S.stockStatus(x); return [S.STOCK_STATUS[k].id, k === 'LOW' ? 'bad' : S.STOCK_STATUS[k].cls]; };
  const whSel = (ctx, id, cur, all) => `<select class="inp" style="max-width:260px" data-ch="${id}" aria-label="Gudang">${all ? `<option value="">Semua gudang</option>` : ''}${whsFor(ctx).map((w) => `<option value="${w.id}" ${w.id === cur ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select>`;
  const suggestBin = (s, whId, item) => {
    const r = S.stock(s, whId, item);
    const wh = S.wh(s, whId);
    return (r && r.bin) || wh.bins[0];
  };

  /* ---------- NV-38 Inventory Control Dashboard ----------
     NP-HAWK-FINANCE-NV38-ROLE-BASED-DASHBOARD-001 (Aji "setuju" D1–D16, 17 Des 2026 10:43 WITA).
     Satu render bersama untuk semua role ber-akses NV-38 (D1). Tidak ada rumus baru: status stok = S.stockStatus (NV-40),
     nilai = onHand × S.avgCost (NV-40), Order Status = HAWK.nv40Asset.track (NV-40 ORD), pergerakan = s.ledger.
     Section visibility lewat matriks NV38_SECTIONS (D13: saat ini = akses yang sudah ada, semua role NV-38). Monitoring saja — tidak ada aksi tulis. */
  const NV38_ROLES = ['WAREHOUSE', 'PURCHASING', 'FINANCE', 'BU_MANAGER', 'OWNER', 'SUPERVISOR', 'HEAD_DIV'];
  const NV38_SECTIONS = { OVERVIEW: NV38_ROLES, VALUATION: NV38_ROLES, PRIORITY: NV38_ROLES, ACTIVITY: NV38_ROLES, SLA: NV38_ROLES, MOVEMENT: NV38_ROLES, WORKBENCH: NV38_ROLES };
  const N38_INV_NV = [29, 32, 36, 39, 40, 41, 42, 43, 44, 45, 46]; // D10: tugas gudang/inventori; lainnya ke grup "Tugas di luar Gudang"
  const N38_ST = ['NORMAL', 'LOW', 'OUT', 'OVER', 'NEG'];
  const N38_PRIO = { NEG: 0, OUT: 1, LOW: 2 };
  const n38sec = (ctx, k) => (NV38_SECTIONS[k] || []).includes(ctx.role);
  const n38state = (k) => `<span class="badge ${k === 'BLOCKED' ? 'bad' : ''} nv38-state" data-state="${k}">${{ ZERO: 'ZERO', NA: 'NOT AVAILABLE', NAP: 'NOT APPLICABLE', BLOCKED: 'BLOCKED' }[k]}</span>`;
  const n38nonce = () => String(Date.now());
  function n38model(ctx) {
    const { s, L, user } = ctx;
    const whsAll = whsFor(ctx);
    if (L.wh && !whsAll.some((w) => w.id === L.wh)) delete L.wh; // filter gudang di luar scope dibuang (IMP-02)
    const whs = whsAll.filter((w) => !L.wh || w.id === L.wh);
    const whIds = whs.map((w) => w.id);
    const catOk = (item) => !L.cat || (S.item(s, item) || {}).cat === L.cat;
    const linesOk = (lines) => !L.cat || (lines || []).some((l) => catOk(l.item));
    const stock = s.stock.filter((x) => whIds.includes(x.wh) && catOk(x.item));
    const priced = (x) => !!(S.item(s, x.item) || {}).price;
    const val = (x) => x.onHand * S.avgCost(s, x.item);
    let trk = null, trkErr = '';
    try { trk = HAWK.nv40Asset && HAWK.nv40Asset.track ? HAWK.nv40Asset.track(ctx) : null; if (!trk) trkErr = 'Stock Order Tracking (NV-40) tidak dimuat'; } catch (e) { trkErr = e.message || String(e); }
    const trkBy = trk ? Object.fromEntries(trk.map((r) => [r.key, r])) : {};
    const prio = stock.filter((x) => N38_PRIO[S.stockStatus(x)] !== undefined).sort((a, b) => N38_PRIO[S.stockStatus(a)] - N38_PRIO[S.stockStatus(b)] || (a.min ? a.onHand / a.min : 0) - (b.min ? b.onHand / b.min : 0) || String(a.wh + a.item).localeCompare(String(b.wh + b.item)));
    const poIn = (p) => whIds.includes(p.deliverTo) && linesOk(p.lines);
    const incPo = s.pos.filter((p) => ['SENT', 'PARTIAL'].includes(p.status) && poIn(p));
    const incTr = s.transfers.filter((t) => ['REQUESTED', 'IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status) && (t.status !== 'DISCREPANCY' || S.trCalc(t).inTransit + S.trCalc(t).remDispatch > 0) && whIds.includes(t.to) && linesOk(t.lines)); // NV-44 STOCK-TRANSFER-001: masih ada qty yang akan tiba
    const partPo = s.pos.filter((p) => poIn(p) && (p.status === 'PARTIAL' || p.lines.some((l) => l.received > 0 && l.received < l.qty)));
    const putaway = s.grns.filter((g) => g.status === 'POSTED' && whIds.includes(g.wh) && linesOk(g.lines));
    const ready = s.mrfs.filter((m) => m.status === 'IN_FULFILLMENT' && whIds.includes(m.wh) && ctx.inScope(m.branch) && linesOk(m.lines)).map((m) => ({ m, f: S.mrfFulfillment(s, m) })).filter((x) => x.f.ready > x.f.issued);
    const back = [];
    partPo.forEach((p) => p.lines.forEach((l) => { if (l.received > 0 && l.received < l.qty && catOk(l.item)) back.push({ po: p, l, out: l.qty - l.received }); }));
    const whOrgs = whs.map((w) => w.org);
    const orgOk = (org) => !L.wh || whOrgs.includes(org) || whOrgs.some((o) => S.org(s, org) && S.org(s, org).parent === o);
    const F = HAWK.flow;
    let flowRows = [], flowErr = '';
    try { flowRows = F ? F.rows(s).filter((r) => ctx.inScope(r.branch) && whIds.includes(r.m.wh) && linesOk(r.m.lines)) : []; if (!F) flowErr = 'Flow engine tidak dimuat'; } catch (e) { flowErr = e.message || String(e); }
    const mrfIds = new Set(s.mrfs.filter((m) => whIds.includes(m.wh) && linesOk(m.lines)).map((m) => m.id));
    const issues = (s.flowIssues || []).filter((i) => i.status !== 'RESOLVED' && i.pic === 'WAREHOUSE' && (!i.branch || ctx.inScope(i.branch)) && (i.mrf ? mrfIds.has(i.mrf) : orgOk(i.branch) && !L.cat));
    const overdue = flowRows.filter((r) => r.open && r.j.active.some((a) => a.owner === 'WAREHOUSE' && a.sla === 'BREACH')); // satu MRF dihitung sekali (IMP-08)
    const moves = s.ledger.filter((l) => whIds.includes(l.wh) && catOk(l.item)).slice().sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
    const tasks = HAWK.tasks(s, user);
    return { whsAll, whs, whIds, stock, priced, val, trk, trkErr, trkBy, prio, incPo, incTr, partPo, putaway, ready, back, flowRows, flowErr, issues, overdue, moves, tasks };
  }
  /* IMP-11: setiap kartu → metrik yang sama dihitung dari daftar record yang ditampilkan (count = jumlah baris daftar). */
  function n38metric(ctx, M, k, arg) {
    const { s } = ctx;
    const whN = (id) => esc(S.whName(s, id));
    const itm = (id) => `${esc(S.itemName(s, id))} <span class="mono tiny muted">${esc(id)}</span>`;
    const stockCols = [{ h: 'Gudang', f: (x) => whN(x.wh) }, { h: 'Item', f: (x) => itm(x.item) }, { h: 'On hand', num: true, f: (x) => x.onHand }, { h: 'Min', num: true, f: (x) => x.min }, { h: 'Max', num: true, f: (x) => x.max }, { h: 'Status', f: (x) => esc(S.STOCK_STATUS[S.stockStatus(x)].label) }];
    if (k.startsWith('ST_')) {
      const st = k.slice(3);
      const rows = M.stock.filter((x) => S.stockStatus(x) === st);
      return { name: S.STOCK_STATUS[st].label, value: rows.length, unit: `baris item-lokasi · ${U.uniq(rows.map((x) => x.item)).length} produk unik`, src: 'Saldo stok gudang × item (s.stock) · S.stockStatus', feature: 'NV-40 Stock Movement & Availability', rows, cols: stockCols, nav: [40, { tab: 'MOV', st, r: n38nonce() }, 'Buka di NV-40'] };
    }
    if (k === 'VAL' || k === 'VALWH') {
      const rows = M.stock.filter((x) => k === 'VAL' || x.wh === arg);
      const ok = rows.filter(M.priced);
      return { name: k === 'VAL' ? 'Total Stock Value' : 'Stock Value · ' + S.whName(s, arg), value: U.rp(U.sum(ok, M.val)), unit: `Rp · ${rows.length} baris item-lokasi${rows.length - ok.length ? ` · ${rows.length - ok.length} baris tanpa harga master = NOT AVAILABLE (tidak dihitung, bukan nol)` : ''}`, src: 'On hand × S.avgCost (harga master item) — basis yang sama dengan NV-40', feature: 'NV-40 Stock Movement & Availability', rows, cols: stockCols.slice(0, 3).concat([{ h: 'Harga', num: true, f: (x) => (M.priced(x) ? U.rp(S.avgCost(s, x.item)) : n38state('NA')) }, { h: 'Nilai', num: true, f: (x) => (M.priced(x) ? U.rp(M.val(x)) : n38state('NA')) }]), nav: [40, { tab: 'MOV', r: n38nonce() }, 'Buka di NV-40'] };
    }
    if (k === 'INC') {
      const rows = M.incPo.map((p) => ({ t: 'PO', id: p.id, st: p.status, wh: p.deliverTo, d: p.promised || p.date })).concat(M.incTr.map((t) => ({ t: 'Transfer', id: t.id, st: t.status, wh: t.to, d: t.date })));
      return { name: 'Incoming Deliveries', value: rows.length, unit: `dokumen · ${M.incPo.length} PO + ${M.incTr.length} transfer`, src: 'PO SENT/PARTIAL ke gudang terfilter + transfer REQUESTED/IN_TRANSIT ke gudang terfilter', feature: 'NV-41 Incoming Deliveries', rows, cols: [{ h: 'Jenis', f: (r) => r.t }, { h: 'Dokumen', f: (r) => ui.id(r.id) }, { h: 'Status', f: (r) => esc(r.st) }, { h: 'Gudang tujuan', f: (r) => whN(r.wh) }, { h: 'Tanggal / janji', f: (r) => (r.d ? U.date(r.d) : '—') }], nav: [41, null, 'Buka NV-41'] };
    }
    if (k === 'PART') return { name: 'Partial Received', value: M.partPo.length, unit: 'dokumen PO', src: 'PO berstatus PARTIAL atau baris sudah diterima sebagian', feature: 'NV-41 / NV-42 PO Receiving', rows: M.partPo, cols: [{ h: 'PO', f: (p) => ui.id(p.id) }, { h: 'Status', f: (p) => esc(p.status) }, { h: 'Gudang', f: (p) => whN(p.deliverTo) }, { h: 'Diterima / dipesan', num: true, f: (p) => `${U.sum(p.lines, (l) => l.received)} / ${U.sum(p.lines, (l) => l.qty)}` }], nav: [41, null, 'Buka NV-41'] };
    if (k === 'PUT') return { name: 'Pending Put-Away', value: M.putaway.length, unit: 'dokumen GRN', src: 'GRN POSTED (sudah diposting, belum STORED di rak/bin)', feature: 'NV-43 Put-Away / QR Storage', rows: M.putaway, cols: [{ h: 'GRN', f: (g) => ui.id(g.id) }, { h: 'PO', f: (g) => ui.id(g.po) }, { h: 'Gudang', f: (g) => whN(g.wh) }, { h: 'Tanggal', f: (g) => U.date(g.date) }], nav: [43, null, 'Buka NV-43'] };
    if (k === 'READY') return { name: 'Ready to Release', value: M.ready.length, unit: `MRF · ${U.sum(M.ready, (x) => x.f.ready - x.f.issued)} unit siap diserahkan`, src: 'MRF IN_FULFILLMENT dengan qty siap > qty diserahkan (S.mrfFulfillment)', feature: 'NV-45 Stock Issue, Usage & Return', rows: M.ready, cols: [{ h: 'MRF', f: (x) => ui.id(x.m.id) }, { h: 'Outlet', f: (x) => esc(S.orgName(s, x.m.branch)) }, { h: 'Gudang', f: (x) => whN(x.m.wh) }, { h: 'Siap − diserahkan', num: true, f: (x) => x.f.ready - x.f.issued }], nav: [45, null, 'Buka NV-45'] };
    if (k === 'ISS') return { name: 'Warehouse Issues', value: M.issues.length, unit: 'isu terbuka (PIC Gudang)', src: 'Isu Control Tower (s.flowIssues) status ≠ RESOLVED, PIC WAREHOUSE', feature: 'NV-61 Procurement Flow Control Tower', rows: M.issues, cols: [{ h: 'Isu', f: (i) => ui.id(i.id) }, { h: 'MRF', f: (i) => (i.mrf ? ui.id(i.mrf) : '—') }, { h: 'Tahap', f: (i) => esc(i.stage || '—') }, { h: 'Prioritas', f: (i) => esc(i.priority || '—') }, { h: 'SLA', f: (i) => esc(i.sla || '—') }], nav: [61, null, 'Buka Control Tower (NV-61)'] };
    if (k === 'BACK') return { name: 'Backorder', value: M.back.length, unit: `baris PO · ${U.sum(M.back, (b) => b.out)} unit belum dikirim supplier`, src: 'Baris PO yang sudah diterima sebagian dan masih punya sisa (qty − received)', feature: 'NV-42 PO Receiving', rows: M.back, cols: [{ h: 'PO', f: (b) => ui.id(b.po.id) }, { h: 'Item', f: (b) => itm(b.l.item) }, { h: 'Dipesan', num: true, f: (b) => b.l.qty }, { h: 'Diterima', num: true, f: (b) => b.l.received }, { h: 'Sisa', num: true, f: (b) => b.out }], nav: [61, null, 'Buka Control Tower (NV-61)'] };
    if (k === 'OVD') return { name: 'Overdue Orders', value: M.overdue.length, unit: 'MRF (dihitung sekali per MRF)', src: 'MRF berjalan dengan tahap aktif milik Gudang yang lewat SLA (kebijakan SLA DEMO, belum disetujui)', feature: 'NV-61 Control Tower / NV-62 Order Journey', rows: M.overdue, cols: [{ h: 'MRF', f: (r) => `<button class="link" data-nav="62" data-q='${q({ mrf: r.id })}'>${esc(r.id)}</button>` }, { h: 'Outlet', f: (r) => esc(S.orgName(s, r.branch)) }, { h: 'Tahap lewat SLA', f: (r) => esc(r.j.active.filter((a) => a.owner === 'WAREHOUSE' && a.sla === 'BREACH').map((a) => a.label || a.stage).join(', ')) }], nav: [61, null, 'Buka Control Tower (NV-61)'] };
    return null;
  }
  function n38card(k, label, value, unit, extra) {
    return `<button class="card nv40-card nv38-card" data-a="n38card" data-k="${k}"${extra || ''}><span class="tiny muted">${label}</span><b class="nv40-cnum nv38-cnum">${value}</b><span class="tiny muted">${unit}</span></button>`;
  }
  V[38] = {
    render(ctx) {
      const { s, L } = ctx;
      const M = n38model(ctx);
      const filtersTxt = () => [ctx.scope.bu && ctx.scope.bu !== 'ALL' ? S.orgName(s, ctx.scope.bu) : 'Semua BU', ctx.scope.branch && ctx.scope.branch !== 'ALL' ? S.orgName(s, ctx.scope.branch) : 'Semua outlet', L.wh ? S.whName(s, L.wh) : 'Semua gudang', L.cat || 'Semua kategori'].map(esc).join(' · ');
      /* IMP-02 Global Filters — BU/Outlet = scope global (sama dengan NV-40/46), Gudang & Kategori lokal NV-38 */
      let scopeF = '';
      if (ctx.scope.fixed) scopeF = HAWK.fixedScopeSel(ctx);
      else {
        const myBus = S.bus(s).filter((b) => (ctx.user.scope || []).some((x) => x === b.id || S.buOf(s, x) === b.id));
        const bu = myBus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
        const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
        const br = outlets.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';
        scopeF = `<div class="field"><label for="nv38-bu">Business Unit</label><select class="inp" id="nv38-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
          <div class="field"><label for="nv38-br">Outlet</label><select class="inp" id="nv38-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
      }
      const cats = U.uniq(s.items.map((i) => i.cat));
      const filters = `<div class="card nv38-filters" id="nv38-filters"><div class="row between"><b class="small">Global Filter</b><span class="row" style="gap:8px"><span class="badge gold" id="nv38-rolebadge">${esc(HAWK.ROLE_LABEL[ctx.role] || ctx.role)} · monitoring</span><button class="btn sm ghost" data-a="n38reset" id="nv38-reset">↺ Reset Filter</button></span></div><div class="nv38-fgrid">${scopeF}
        <div class="field"><label for="nv38-wh">Warehouse</label><select class="inp" id="nv38-wh" data-ch="n38wh"><option value="">All Warehouses</option>${M.whsAll.map((w) => `<option value="${w.id}" ${w.id === L.wh ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="nv38-cat">Item Category</label><select class="inp" id="nv38-cat" data-ch="n38cat"><option value="">All Categories</option>${cats.map((c) => `<option value="${esc(c)}" ${c === L.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
        <p class="tiny muted" id="nv38-applied" style="margin:6px 0 0">Filter aktif: ${filtersTxt()}. Berlaku untuk semua kartu, grafik, tabel dan detail di halaman ini.</p></div>`;
      const sections = [filters];
      /* IMP-03 Inventory Overview */
      if (n38sec(ctx, 'OVERVIEW')) {
        const unc = M.stock.filter((x) => S.stockStatus(x) === 'UNCLASSIFIED').length;
        sections.push(`<div class="card" id="nv38-overview"><div class="card-head"><h3>Inventory Overview</h3><span class="r tiny muted">Basis: baris item-lokasi (gudang × item) · status = S.stockStatus NV-40</span></div><div class="nv40-cards nv38-cards5" id="nv38-stcards">${N38_ST.map((k) => { const r = M.stock.filter((x) => S.stockStatus(x) === k); return n38card('ST_' + k, esc(S.STOCK_STATUS[k].label), r.length || (M.stock.length ? '0' : n38state('ZERO')), `item-lokasi · ${U.uniq(r.map((x) => x.item)).length} produk unik`, ` data-st="${k}"`); }).join('')}</div>${unc ? `<p class="tiny warn-t" id="nv38-unc">${unc} baris Min/Max belum valid → Belum diklasifikasi (tidak dihitung sebagai Normal).</p>` : ''}${M.stock.length ? '' : `<p class="tiny muted">${n38state('ZERO')} Tidak ada saldo stok untuk filter ini.</p>`}</div>`);
      }
      /* IMP-04 Inventory Valuation */
      if (n38sec(ctx, 'VALUATION')) {
        const byWh = M.whs.map((w) => { const r = M.stock.filter((x) => x.wh === w.id); return { w, n: r.length, v: U.sum(r.filter(M.priced), M.val) }; });
        const ok = M.stock.filter(M.priced);
        const miss = M.stock.length - ok.length;
        sections.push(`<div class="grid g-1-2 nv38-valrow" id="nv38-valuation"><div class="nv38-valcard">${n38card('VAL', 'Total Stock Value', U.rp(U.sum(ok, M.val), { short: true }), `Rp · ${M.stock.length} baris item-lokasi · harga master (sama dengan NV-40)${miss ? ` · ${miss} tanpa harga = NOT AVAILABLE` : ''}`)}</div>
          <div class="card"><div class="card-head"><h3>Stock Value by Warehouse (Rp jt)</h3></div>${byWh.length ? ui.bars({ labels: byWh.map((x) => x.w.name.replace('Gudang ', '')), series: [{ name: 'Nilai', color: '#c99a2e', values: byWh.map((x) => Math.round(x.v / 1e5) / 10) }], h: 170 }) : n38state('ZERO')}
          <div class="nv38-whlist" id="nv38-whlist">${byWh.map((x) => `<button class="link small" data-a="n38card" data-k="VALWH" data-w="${x.w.id}">${esc(x.w.name.replace('Gudang ', ''))}: <b>${U.rp(x.v, { short: true })}</b></button>`).join(' · ')}</div></div></div>`);
      }
      /* IMP-05/06 Stock Priority List + Order Status (NV-40 ORD) */
      if (n38sec(ctx, 'PRIORITY')) {
        const nonce = n38nonce();
        const ost = (x) => {
          if (M.trkErr) return n38state('BLOCKED');
          const r = M.trkBy[x.wh + '|' + x.item];
          if (!r) return n38state('NA');
          const o = HAWK.nv40Asset.OST[r.st] || { l: r.st, cls: '' };
          const label = r.st === 'NONE' ? 'No Active Order' : o.l;
          return `<button class="nv40-ostbtn nv38-ost" data-nav="40" data-q='${q({ tab: 'ORD', key: r.key, r: nonce })}' title="${esc(o.d || '')}"><span class="badge ${o.cls}" data-ost="${r.st}">${esc(label)}</span></button>`;
        };
        const tbl = ui.table([
          { h: 'Warehouse', f: (x) => esc(S.whName(s, x.wh).replace('Gudang ', '')) },
          { h: 'Item', f: (x) => `<button class="link" data-nav="40" data-q='${q({ q: x.item, r: nonce })}'>${esc(S.itemName(s, x.item))}</button><div class="mono tiny muted">${esc(x.item)}</div>` },
          { h: 'Stock on Hand', num: true, f: (x) => x.onHand },
          { h: 'Reserved', num: true, f: (x) => x.reserved },
          { h: 'Min Stock', num: true, f: (x) => x.min },
          { h: 'Stock Status', f: (x) => { const h = health(x); return `<span class="badge ${h[1]}" data-sst="${S.stockStatus(x)}">${esc(S.STOCK_STATUS[S.stockStatus(x)].label)}</span>`; } },
          { h: 'Order Status', f: ost },
        ], M.prio.slice(0, 25), { empty: 'Tidak ada stok Negative / Out of Stock / Low Stock untuk filter ini (ZERO).' });
        sections.push(`<div class="card" id="nv38-priority"><div class="card-head"><h3>Stock Priority List</h3><span class="r"><button class="btn sm ghost" data-nav="40" data-q='${q({ tab: 'MOV', r: nonce })}' id="nv38-tomov">Stock Movement &amp; Availability ›</button></span></div>
          <p class="tiny muted" style="margin:0 0 6px">${M.prio.length} baris item-lokasi · urutan: Negative → Out of Stock → Low Stock (≤ Min), lalu rasio SOH/Min terendah. Order Status = Stock Order Tracking NV-40${M.trkErr ? ` (${n38state('BLOCKED')} ${esc(M.trkErr)})` : ''}.${M.prio.length > 25 ? ' Menampilkan 25 teratas.' : ''}</p>${tbl}</div>`);
      }
      /* IMP-07 Warehouse Activity + IMP-08 SLA & Exceptions */
      if (n38sec(ctx, 'ACTIVITY')) {
        const hasBins = M.whs.some((w) => (w.bins || []).length);
        sections.push(`<div class="card" id="nv38-activity"><div class="card-head"><h3>Warehouse Activity</h3><span class="r tiny muted">Monitoring — aksi dilakukan di fitur sumber</span></div><div class="nv40-cards nv38-cards4" id="nv38-actcards">
          ${n38card('INC', 'Incoming Deliveries', M.incPo.length + M.incTr.length, `dokumen · ${M.incPo.length} PO · ${M.incTr.length} transfer`)}
          ${n38card('PART', 'Partial Received', M.partPo.length, 'dokumen PO')}
          ${hasBins ? n38card('PUT', 'Pending Put-Away', M.putaway.length, 'GRN terposting, belum di rak') : `<div class="card nv40-card nv38-card" data-k="PUT"><span class="tiny muted">Pending Put-Away</span><b class="nv40-cnum">${n38state('NAP')}</b><span class="tiny muted">gudang terfilter tanpa rak/bin</span></div>`}
          ${n38card('READY', 'Ready to Release', M.ready.length, `MRF · ${U.sum(M.ready, (x) => x.f.ready - x.f.issued)} unit siap diserahkan`)}</div></div>`);
      }
      if (n38sec(ctx, 'SLA')) {
        const blocked = M.flowErr ? `<p class="tiny bad-t">${n38state('BLOCKED')} ${esc(M.flowErr)}</p>` : '';
        sections.push(`<div class="card ft-widget" id="nv38-sla"><div class="card-head"><h3>⏱ SLA gudang &amp; Exceptions</h3><span class="r">${ui.demo('SLA DEMO')} <button class="btn sm ghost" data-nav="61" id="nv38-toct">Control Tower ›</button></span></div><div class="nv40-cards nv38-cards3" id="nv38-slacards">
          ${n38card('ISS', 'Warehouse Issues', M.issues.length, 'isu terbuka · PIC Gudang')}
          ${n38card('BACK', 'Backorder', M.back.length, `baris PO · ${U.sum(M.back, (b) => b.out)} unit sisa`)}
          ${M.flowErr ? `<div class="card nv40-card nv38-card" data-k="OVD"><span class="tiny muted">Overdue Orders</span><b class="nv40-cnum">${n38state('BLOCKED')}</b></div>` : n38card('OVD', 'Overdue Orders', M.overdue.length, 'MRF · tahap Gudang lewat SLA')}</div>${blocked}
          <p class="tiny muted" style="margin:6px 0 0">Satuan berbeda per kartu dan tidak dijumlahkan. Overdue memakai kebijakan SLA yang ada (DEMO, belum disetujui); MRF tanpa tahap SLA Gudang tidak dianggap overdue.</p></div>`);
      }
      /* IMP-09 Recent Stock Movement */
      if (n38sec(ctx, 'MOVEMENT')) {
        const mv = M.moves.slice(0, 10);
        sections.push(`<div class="card" id="nv38-moves"><div class="card-head"><h3>Recent Stock Movement</h3><span class="r"><button class="btn sm ghost" data-nav="40" data-q='${q({ tab: 'LED', r: n38nonce() })}' id="nv38-toled">Stock Ledger ›</button></span></div>${mv.length ? ui.table([{ h: 'Date & Time', f: (l) => U.datetime(l.ts) }, { h: 'Movement Type', f: (l) => ltype(l.type) }, { h: 'Item', f: (l) => `${esc(S.itemName(s, l.item))} <span class="mono tiny muted">${esc(l.item)}</span>` }, { h: 'Quantity', num: true, f: (l) => `<b class="${l.qty < 0 ? 'bad-t' : 'ok-t'}">${l.qty > 0 ? '+' : ''}${l.qty}</b>` }, { h: 'Transaction Ref.', f: (l) => ui.id(l.ref) }], mv) : `<p class="small muted">${n38state('ZERO')} Belum ada pergerakan di Stock Ledger untuk filter ini.</p>`}<p class="tiny muted" style="margin:6px 0 0">Sumber tunggal: Stock Ledger NV-40 (${M.moves.length} baris untuk filter ini, 10 terbaru ditampilkan).</p></div>`);
      }
      /* IMP-10 Role-Based Warehouse Workbench */
      if (n38sec(ctx, 'WORKBENCH')) {
        const inv = M.tasks.filter((t) => N38_INV_NV.includes(t.nv));
        const other = M.tasks.filter((t) => !N38_INV_NV.includes(t.nv));
        const shortcuts = [40, 41, 42, 43, 44, 45, 46].filter((nv) => HAWK.canSee(ctx.role, nv) && HAWK.screen(nv));
        sections.push(`<div class="card" id="nv38-workbench"><div class="card-head"><h3>Warehouse Workbench</h3><span class="r"><button class="btn sm ghost" data-nav="2">My Tasks (NV-02) ›</button></span></div>
          <div id="nv38-wb-inv">${inv.length ? vh.taskList(ctx, inv.slice(0, 6)) : `<p class="small muted">${n38state('ZERO')} Tidak ada tugas gudang / inventori untuk Anda.</p>`}</div>
          ${other.length ? `<details class="nv38-other" id="nv38-wb-other"><summary class="small">Tugas di luar Gudang (${other.length}) — tetap ada di NV-02, tidak dipindah</summary>${vh.taskList(ctx, other.slice(0, 6))}</details>` : ''}
          ${shortcuts.length ? `<div class="row nv38-short" id="nv38-shortcuts" style="gap:6px;flex-wrap:wrap;margin-top:10px">${shortcuts.map((nv) => `<button class="btn sm ghost" data-nav="${nv}" data-sc="${nv}">NV-${nv} ${esc(HAWK.screen(nv).name)}</button>`).join('')}</div>` : ''}</div>`);
      }
      return `<div class="stack nv38">${sections.join('')}<p class="tiny muted">NV-38 adalah dashboard monitoring: tidak ada interaksi yang membuat atau mengubah transaksi. Status: ZERO = sumber terverifikasi tanpa record · NOT AVAILABLE = data sumber tidak tersedia · NOT APPLICABLE = workflow tidak berlaku · BLOCKED = dependensi teknis belum selesai.</p></div>`;
    },
    actions: {
      bu: (el) => HAWK.setScope(el.value, 'ALL'),
      br: (el, ctx) => HAWK.setScope(el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu, el.value),
      n38wh: (el, ctx) => { ctx.L.wh = el.value; ctx.rerender(); },
      n38cat: (el, ctx) => { ctx.L.cat = el.value; ctx.rerender(); },
      n38reset: (el, ctx) => { delete ctx.L.wh; delete ctx.L.cat; HAWK.setScope('ALL', 'ALL'); ctx.rerender(); },
      n38card: (el, ctx) => {
        const M = n38model(ctx);
        const m = n38metric(ctx, M, el.dataset.k, el.dataset.w);
        if (!m) return;
        const { s, L } = ctx;
        const filt = [ctx.scope.bu && ctx.scope.bu !== 'ALL' ? S.orgName(s, ctx.scope.bu) : 'Semua BU', ctx.scope.branch && ctx.scope.branch !== 'ALL' ? S.orgName(s, ctx.scope.branch) : 'Semua outlet', L.wh ? S.whName(s, L.wh) : 'Semua gudang', L.cat || 'Semua kategori'].map(esc).join(' · ');
        const navBtn = m.nav && HAWK.canSee(ctx.role, m.nav[0]) ? `<button class="btn" data-nav="${m.nav[0]}" ${m.nav[1] ? `data-q='${q(m.nav[1])}'` : ''} id="nv38-d-nav">${esc(m.nav[2])} ›</button>` : `<span class="tiny muted" id="nv38-d-nonav">Role Anda tidak memiliki akses ke ${esc(m.feature)} — detail cukup di panel ini.</span>`;
        ui.openModal('Detail · ' + esc(m.name), `<div id="nv38-detail" data-k="${esc(el.dataset.k)}" data-count="${m.rows.length}"><dl class="kv"><dt>Metric</dt><dd>${esc(m.name)}</dd><dt>Summary value</dt><dd id="nv38-d-val"><b>${m.value}</b></dd><dt>Counting unit</dt><dd>${esc(m.unit)}</dd><dt>Applied filters</dt><dd>${filt}</dd><dt>Source records</dt><dd>${esc(m.src)} — <b id="nv38-d-n">${m.rows.length}</b> record</dd><dt>Source feature</dt><dd>${esc(m.feature)}</dd></dl>${ui.table(m.cols, m.rows, { empty: 'Tidak ada record (ZERO) untuk filter ini.', maxH: 360 })}</div>`, `<button class="btn ghost" data-close-modal>Tutup</button>${navBtn}`);
      },
    },
  };

  /* ---------- NV-39 Warehouse, Rack & Bin ---------- */
  V[39] = {
    render(ctx) {
      const { s, L } = ctx;
      const whs = whsFor(ctx);
      const wh = S.wh(s, L.wh || ctx.q.wh) || whs[0];
      const rows = s.stock.filter((x) => x.wh === wh.id);
      const canAdd = ctx.can('bin.add');
      return `<div class="stack"><div class="card"><div class="row">${whSel(ctx, 'wh', wh.id)}<span class="small muted">${wh.racks.length} rak · ${wh.bins.length} bin · lokasi: ${esc(S.orgName(s, wh.org))}</span></div></div>
        <div class="grid g-2-1"><div class="card"><h3>Peta rak & bin — ${esc(wh.name)}</h3>${wh.racks.map((r) => `<div style="margin-bottom:12px"><div class="small" style="font-weight:700;margin-bottom:6px">Rak ${esc(r)}</div><div class="grid g3">${wh.bins.filter((b) => b.split('-')[1] === r).map((b) => {
          const items = rows.filter((x) => x.bin === b);
          return `<div class="p7" style="--pc:${items.length ? '#c99a2e' : '#ddd'}"><div class="nm">${ui.icon('rack', 14)} <span class="mono">${esc(b)}</span></div>${items.map((x) => `<div class="tiny">${esc(S.itemName(s, x.item))} · <b>${x.onHand}</b></div>`).join('') || '<div class="tiny muted">kosong</div>'}</div>`;
        }).join('')}</div></div>`).join('')}<p class="tiny muted">QR bin = kode bin (format <span class="mono">KOD-R-NN</span>). Data rak/bin tidak terlihat di HAWK v2.11.6 → ${ui.intBadge('NEW INTEGRATION REQUIRED')}.</p></div>
        <div class="card" style="align-self:start"><h3>${ui.icon('plus', 16)} Tambah bin</h3>${canAdd ? `<div class="field"><label>Kode bin</label><input class="inp" id="bin-code" placeholder="${esc(wh.bins[0].split('-')[0])}-C-01"></div><button class="btn block" style="margin-top:10px" data-a="add">Tambah ke ${esc(wh.name)}</button><p class="tiny muted">Validasi: format kode & tidak duplikat. Rak baru otomatis dibuat.</p>` : '<p class="small muted">Hanya Gudang / Admin yang dapat menambah bin.</p>'}</div></div></div>`;
    },
    actions: {
      wh(el, ctx) {
        ctx.L.wh = el.value;
        ctx.rerender();
      },
      add(el, ctx) {
        const wh = ctx.L.wh || whsFor(ctx)[0].id;
        ctx.act('bin.add', { wh, bin: ctx.val('bin-code').trim().toUpperCase() }, 'Bin ditambahkan');
      },
    },
  };

  /* ---------- NV-40 Stock Balance, Item Details & Ledger ---------- */
  V[40] = {
    render(ctx) {
      const { s, L } = ctx;
      if (ctx.q.r && ctx.q.r !== L._r) { L._r = ctx.q.r; L.wh = ''; L.item = ''; delete L.st; L.t = 'bal'; } // datang dari klik NV-01: filter lokal lama dibuang agar hasil = angka dashboard
      const cur = L.t || ctx.q.t || 'bal';
      const item = L.item !== undefined ? L.item : ctx.q.q && S.item(s, ctx.q.q) ? ctx.q.q : '';
      const wh = L.wh || '';
      const stf = L.st !== undefined ? L.st : S.STOCK_STATUS[ctx.q.st] ? ctx.q.st : ''; // ?st= dari NV-01 (klik donut)
      const st = stockFor(ctx).filter((x) => (!wh || x.wh === wh) && (!item || x.item === item) && (!stf || S.stockStatus(x) === stf));
      const led = s.ledger.filter((l) => whsFor(ctx).some((w) => w.id === l.wh) && (!wh || l.wh === wh) && (!item || l.item === item));
      const it = item && S.item(s, item);
      const filters = `<div class="card"><div class="row">${whSel(ctx, 'wh', wh, true)}<select class="inp" style="max-width:300px" data-ch="item" aria-label="Item"><option value="">Semua item</option>${s.items.map((i) => `<option value="${i.id}" ${i.id === item ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select><select class="inp" style="max-width:220px" data-ch="st" id="sb-status" aria-label="Status stok"><option value="">Semua status</option>${Object.entries(S.STOCK_STATUS).map(([k, v]) => `<option value="${k}" ${k === stf ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select><span class="small muted">Sumber: <span class="mono">stock.query</span> ${ui.intBadge('TO VERIFY')} (kolom SOURCE/REQUEST SOH di PR HAWK)</span></div></div>`;
      const itemCard = it
        ? `<div class="card"><div class="row" style="align-items:flex-start"><div style="font-size:36px">${vh.thumb(it)}</div><div style="flex:1"><h3 style="margin:0">${esc(it.name)} ${ui.p7(it.p)}</h3><div class="small muted">${it.id} · barcode ${it.barcode} · ${esc(it.unit)} · ${esc(it.cat)} · ${it.routine ? 'rutin' : 'non-rutin'}</div><div class="small">Harga standar ${U.rp(it.price)} · supplier utama ${ui.id(it.supplier)}</div></div><div style="text-align:right"><div class="tiny muted">Total on hand semua gudang</div><b style="font-size:22px">${S.totalStock(s, it.id)}</b> ${esc(it.unit)}</div></div></div>`
        : '';
      const bal = ui.table(
        [
          { h: 'Gudang', f: (x) => esc(S.whName(s, x.wh)) },
          { h: 'Item', f: (x) => `<button class="link" data-a="pick" data-p="${x.item}">${esc(S.itemName(s, x.item))}</button>` },
          { h: 'Bin', f: (x) => `<span class="mono small">${esc(x.bin || '—')}</span>` },
          { h: 'On hand', num: true, f: (x) => x.onHand },
          { h: 'Reservasi', num: true, f: (x) => x.reserved },
          { h: 'Tersedia', num: true, f: (x) => `<b>${x.onHand - x.reserved}</b>` },
          { h: 'Min / Maks', num: true, f: (x) => `${x.min} / ${x.max}` },
          { h: 'Nilai', num: true, f: (x) => U.rp(x.onHand * S.avgCost(s, x.item)) },
          { h: 'Status', f: (x) => { const h = health(x); return `<span class="badge ${h[1]}">${h[0]}</span>`; } },
        ],
        st,
        { foot: `<td colspan="3"><b>Total</b></td><td class="num"><b>${U.sum(st, (x) => x.onHand)}</b></td><td class="num">${U.sum(st, (x) => x.reserved)}</td><td class="num">${U.sum(st, (x) => x.onHand - x.reserved)}</td><td></td><td class="num"><b>${U.rp(U.sum(st, (x) => x.onHand * S.avgCost(s, x.item)))}</b></td><td></td>` }
      );
      const ledg = ui.table(
        [
          { h: 'ID', f: (l) => `<span class="mono tiny">${l.id}</span>` },
          { h: 'Waktu', f: (l) => U.datetime(l.ts) },
          { h: 'Jenis', f: (l) => ltype(l.type) },
          { h: 'Gudang', f: (l) => esc(S.whName(s, l.wh).replace('Gudang ', '')) },
          { h: 'Item', f: (l) => esc(S.itemName(s, l.item)) },
          { h: 'Qty', num: true, f: (l) => `<b class="${l.qty < 0 ? 'bad-t' : 'ok-t'}">${l.qty > 0 ? '+' : ''}${l.qty}</b>` },
          { h: 'Referensi', f: (l) => ui.id(l.ref) },
          { h: 'Cost center', f: (l) => `<span class="mono tiny">${esc(l.cc || '—')}</span>` },
          { h: 'Oleh', f: (l) => esc(S.userName(s, l.by)) },
          { h: 'Catatan', f: (l) => `<span class="tiny">${esc(l.note || '')}</span>` },
        ],
        led,
        { empty: 'Belum ada pergerakan untuk filter ini.', maxH: 520 }
      );
      return `<div class="stack">${filters}${itemCard}${ui.tabs('t', [['bal', 'Saldo stok', st.length], ['ledger', 'Ledger pergerakan', led.length]], cur)}<div class="card">${cur === 'bal' ? bal : ledg}</div>
        <p class="tiny muted">Tersedia = on hand − reservasi MRF. Reservasi dibuat saat MRF disetujui dan dilepas saat diserahkan. Ledger adalah sumber tunggal pergerakan — tidak ada buku stok kedua.</p></div>`;
    },
    actions: {
      wh(el, ctx) {
        ctx.L.wh = el.value;
        ctx.rerender();
      },
      st(el, ctx) {
        ctx.L.st = el.value;
        ctx.rerender();
      },
      item(el, ctx) {
        ctx.L.item = el.value;
        ctx.rerender();
      },
      pick(el, ctx) {
        ctx.L.item = el.dataset.p;
        ctx.rerender();
      },
    },
  };

  /* ---------- NV-41 Incoming Deliveries / Receiving Queue ---------- */
  V[41] = {
    render(ctx) {
      const { s } = ctx;
      const pos = s.pos.filter((p) => ['SENT', 'PARTIAL'].includes(p.status) && ctx.inScope(S.wh(s, p.deliverTo).org));
      const tr = s.transfers.filter((t) => ['REQUESTED', 'IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status) && S.trCalc(t).inTransit + S.trCalc(t).remDispatch > 0);
      const grnR = s.grns.filter((g) => g.status === 'RECEIVED');
      const grnP = s.grns.filter((g) => g.status === 'POSTED');
      const late = (p) => p.promised < s.meta.demoDate;
      return `<div class="stack"><div class="grid g4 keep2">${ui.kpi('PO menunggu diterima', pos.length, pos.filter(late).length + ' lewat janji', 'g-gold', 'truck')}${ui.kpi('Transfer masuk', tr.length, tr.filter((t) => S.trCalc(t).inTransit > 0).length + ' dalam perjalanan', '', 'arrow')}${ui.kpi('Fisik diterima, belum posting', grnR.length, 'GRN RECEIVED', '', 'check')}${ui.kpi('Menunggu put-away', grnP.length, 'GRN POSTED', '', 'rack')}</div>
        <div class="card"><h3>${ui.icon('truck', 16)} Purchase Order masuk</h3>${ui.table(
          [
            { h: 'PO', f: (p) => ui.id(p.id) + (p.emergency ? ' <span class="badge bad">DARURAT</span>' : '') },
            { h: 'Supplier', f: (p) => esc(S.supplierName(s, p.supplier)) },
            { h: 'Deliver to', f: (p) => esc(S.whName(s, p.deliverTo)) },
            { h: 'Janji kirim', f: (p) => U.date(p.promised) + (late(p) ? ' <span class="badge bad">terlambat</span>' : '') },
            { h: 'Item', f: (p) => p.lines.map((l) => `${esc(S.itemName(s, l.item))} ${l.qty - l.received}`).join('<br>') },
            { h: 'MRF', f: (p) => U.uniq(p.lines.flatMap((l) => (l.mrfRefs || []).map((m) => m.mrf))).map(ui.id).join(' ') || '<span class="tiny muted">replenishment</span>' },
            { h: 'Status', f: (p) => ui.status(p.status) },
            { h: '', f: (p) => (ctx.can('grn.receive') ? `<button class="btn sm" data-nav="42" data-q='${q({ po: p.id })}'>Terima (checklist)</button>` : '') },
          ],
          pos,
          { empty: 'Tidak ada PO yang menunggu penerimaan.' }
        )}</div>
        <div class="grid g2"><div class="card"><h3>${ui.icon('arrow', 16)} Transfer antar cabang</h3>${ui.table(
          [
            { h: 'Transfer', f: (t) => ui.id(t.id) },
            { h: 'Rute', f: (t) => `${esc(S.whName(s, t.from).replace('Gudang ', ''))} → ${esc(S.whName(s, t.to).replace('Gudang ', ''))}` },
            { h: 'Item', f: (t) => t.lines.map((l) => { const x = S.trLine(t, l); return `${esc(S.itemName(s, l.item))} × ${U.num(l.qty)}${x.inTransit && x.inTransit !== l.qty ? ` <span class="tiny muted">(dalam perjalanan ${U.num(x.inTransit)})</span>` : ''}`; }).join(', ') },
            { h: 'MRF', f: (t) => ui.id(t.mrf) },
            { h: 'Status', f: (t) => ui.status(t.status) },
            { h: '', f: (t) => (S.trCalc(t).inTransit > 0 && ctx.can('transfer.receive') ? `<button class="btn sm ok" data-a="recv" data-p="${t.id}">Terima</button>` : t.status === 'REQUESTED' ? `<button class="btn sm ghost" data-nav="44">Kirim (NV-44)</button>` : '') },
          ],
          tr,
          { empty: 'Tidak ada transfer masuk.' }
        )}</div>
        <div class="card"><h3>${ui.icon('check', 16)} GRN dalam proses</h3>${ui.table(
          [
            { h: 'GRN', f: (g) => ui.id(g.id) },
            { h: 'PO', f: (g) => ui.id(g.po) },
            { h: 'Gudang', f: (g) => esc(S.whName(s, g.wh).replace('Gudang ', '')) },
            { h: 'Status', f: (g) => ui.status(g.status) },
            { h: '', f: (g) => (g.status === 'RECEIVED' ? `<button class="btn sm" data-nav="42" data-q='${q({ po: g.po })}'>Posting</button>` : `<button class="btn sm" data-nav="43" data-q='${q({ id: g.id })}'>Put-away</button>`) },
          ],
          grnR.concat(grnP),
          { empty: 'Tidak ada GRN yang tertunda.' }
        )}</div></div></div>`;
    },
    actions: {
      recv(el, ctx) {
        ctx.act('transfer.receive', { id: el.dataset.p }, (t) => `${t.id} diterima di ${S.whName(ctx.s, t.to)}${t.mrf ? ' — siap diserahkan ke ' + t.mrf : ''}`);
      },
    },
  };

  /* ---------- NV-42 PO Receiving, Item Checklist & Document Scan ---------- */
  V[42] = {
    render(ctx) {
      const { s, q: qq, L } = ctx;
      const open = s.pos.filter((p) => ['SENT', 'PARTIAL'].includes(p.status) && ctx.inScope(S.wh(s, p.deliverTo).org));
      const pending = s.grns.find((g) => g.status === 'RECEIVED' && (!qq.po || g.po === qq.po));
      const po = s.pos.find((p) => p.id === (L.po || qq.po)) || (pending && S.findRecord(s, pending.po).rec) || open[0];
      const grnRecv = po && s.grns.find((g) => g.po === po.id && g.status === 'RECEIVED');
      const lastPosted = po && s.grns.find((g) => g.po === po.id && g.status === 'POSTED');
      const steps = ui.stepper(['Pilih PO', 'Checklist fisik', 'Posting inventory', 'Put-away (NV-43)'], grnRecv ? 2 : lastPosted ? 3 : po ? 1 : 0);
      const pick = `<div class="card"><div class="row"><label class="small" for="rc-po"><b>PO</b></label><select class="inp" id="rc-po" style="max-width:420px" data-ch="po">${open.map((p) => `<option value="${p.id}" ${po && p.id === po.id ? 'selected' : ''}>${p.id} · ${esc(S.supplierName(s, p.supplier))} → ${esc(S.whName(s, p.deliverTo).replace('Gudang ', ''))}</option>`).join('') || '<option>—</option>'}</select>${po ? ui.status(po.status) : ''}</div></div>`;
      if (!po) return `<div class="stack">${steps}<div class="card">${ui.empty('Tidak ada PO yang menunggu penerimaan. PO harus berstatus "Dikirim ke vendor".')}<div style="text-align:center"><button class="btn ghost" data-nav="36">Ke PO Register</button></div></div></div>`;
      const mrfs = U.uniq(po.lines.flatMap((l) => (l.mrfRefs || []).map((m) => m.mrf)));
      const head = `<div class="card"><dl class="kv"><dt>Supplier</dt><dd>${ui.id(po.supplier)} ${esc(S.supplierName(s, po.supplier))}</dd><dt>Deliver to</dt><dd>${esc(S.whName(s, po.deliverTo))}</dd><dt>Janji kirim</dt><dd>${U.date(po.promised)}</dd><dt>MRF asal</dt><dd>${mrfs.map(ui.id).join(' ') || '— (replenishment)'}</dd></dl></div>`;
      if (grnRecv) {
        return `<div class="stack">${steps}${head}<div class="card"><div class="card-head"><h3>${ui.id(grnRecv.id)} ${ui.status(grnRecv.status)}</h3></div>
          <div class="alert warn">${ui.icon('alert', 16)}<span>Penerimaan <b>fisik</b> sudah dicatat, tetapi <b>stok belum bertambah</b>. Posting memindahkan qty diterima-baik ke bin staging & membuat jurnal <i>Dr Persediaan / Cr GRNI</i> (PENDING_REVIEW di Finance).</span></div>
          ${ui.table([{ h: 'Item', f: (l) => esc(S.itemName(s, l.item)) }, { h: 'Sisa PO', num: true, f: (l) => l.expected }, { h: 'Diterima', num: true, f: (l) => l.received }, { h: 'Rusak / ditolak', num: true, f: (l) => (l.damaged ? `<b class="bad-t">${l.damaged}</b>` : 0) }, { h: 'Diterima baik', num: true, f: (l) => `<b>${l.accepted}</b>` }, { h: 'Backorder', num: true, f: (l) => l.expected - l.received }, { h: 'Catatan', f: (l) => esc(l.note) }], grnRecv.lines)}
          <div class="small" style="margin-top:8px">Dokumen: ${grnRecv.docs.map((d) => `<span class="badge">${esc(d)}</span>`).join(' ')}</div>
          <div class="row" style="justify-content:flex-end;margin-top:12px">${ctx.can('grn.post') ? `<button class="btn" data-a="post" data-p="${grnRecv.id}">Posting ke inventory →</button>` : '<span class="badge warn">Menunggu Gudang/Finance memposting</span>'}</div></div></div>`;
      }
      L.chk = L.chk || {};
      const rows = po.lines.map((l, i) => ({ l, i, out: l.qty - l.received })).filter((r) => r.out > 0);
      return `<div class="stack">${steps}${pick}${head}
        ${lastPosted ? `<div class="alert ok">${ui.icon('check', 16)}<span>${lastPosted.id} terposting. Lanjutkan penyimpanan rak: <button class="link" data-nav="43" data-q='${q({ id: lastPosted.id })}'>Put-away ${lastPosted.id}</button>${po.status === 'PARTIAL' ? ' · sisa backorder dapat diterima di bawah.' : ''}</span></div>` : ''}
        <div class="grid g-2-1"><div class="card"><h3>Checklist item (cocokkan dengan barang fisik)</h3>${ui.table(
          [
            { h: '✓', f: (r) => `<input type="checkbox" data-ch="chk" data-k="${r.i}" ${L.chk[r.i] ? 'checked' : ''} aria-label="Sudah dicek">` },
            { h: 'Item', f: (r) => `<b>${esc(S.itemName(s, r.l.item))}</b><div class="tiny muted mono">${S.item(s, r.l.item).barcode}</div>` },
            { h: 'Order', num: true, f: (r) => r.l.qty },
            { h: 'Sudah diterima', num: true, f: (r) => r.l.received },
            { h: 'Sisa', num: true, f: (r) => `<b>${r.out}</b>` },
            { h: 'Qty datang', num: true, f: (r) => `<input class="qty" type="number" min="0" max="${r.out}" id="rc-q-${r.i}" value="${r.out}" aria-label="Qty datang">` },
            { h: 'Rusak', num: true, f: (r) => `<input class="qty" type="number" min="0" id="rc-d-${r.i}" value="0" aria-label="Qty rusak">` },
            { h: 'Kedaluwarsa', f: (r) => (S.item(s, r.l.item).expiryTracked ? `<input class="inp" type="date" id="rc-e-${r.i}" aria-label="Tanggal kedaluwarsa">` : '<span class="tiny muted">tidak dilacak</span>') },
            { h: 'Catatan', f: (r) => `<input class="inp" id="rc-n-${r.i}" placeholder="opsional" style="min-width:120px">` },
          ],
          rows,
          { empty: 'Semua baris sudah diterima penuh.' }
        )}<p class="tiny muted" style="margin:8px 0 0">Qty datang &lt; sisa → PO menjadi <b>Diterima sebagian</b> (backorder tetap terbuka). Qty rusak dicatat sebagai <i>received rejected</i> (tab HAWK) dan tidak masuk stok.</p></div>
        <div class="card" style="align-self:start"><h3>${ui.icon('camera', 16)} Scan dokumen</h3><div class="scanbox" style="position:relative">${L.scanned ? `<div style="text-align:center"><div style="font-size:34px">📄</div><b class="small">surat_jalan_${esc(po.id)}.jpg</b><div class="tiny muted">tersimpan (simulasi)</div></div>` : `<div class="laser"></div><span class="small muted">Arahkan kamera ke surat jalan</span>`}</div>
          <button class="btn ghost block" style="margin-top:8px" data-a="scan">${L.scanned ? 'Scan ulang' : 'Ambil foto surat jalan (simulasi)'}</button>
          <p class="tiny muted">Tidak ada kamera/OCR nyata. File hanya dicatat sebagai lampiran GRN.</p>
          ${ctx.can('grn.receive') ? `<button class="btn block" style="margin-top:10px" data-a="receive" ${rows.length ? '' : 'disabled'}>Konfirmasi penerimaan fisik</button>` : '<p class="small muted">Hanya Gudang yang mengonfirmasi penerimaan.</p>'}</div></div></div>`;
    },
    actions: {
      po(el, ctx) {
        ctx.L.po = el.value;
        ctx.L.chk = {};
        ctx.L.scanned = false;
        ctx.rerender();
      },
      chk(el, ctx) {
        ctx.L.chk[el.dataset.k] = el.checked;
      },
      scan(el, ctx) {
        ctx.L.scanned = true;
        ctx.rerender();
      },
      receive(el, ctx) {
        const s = ctx.s;
        const open = s.pos.filter((p) => ['SENT', 'PARTIAL'].includes(p.status));
        const po = s.pos.find((p) => p.id === (ctx.L.po || ctx.q.po)) || open[0];
        const lines = po.lines.map((l, i) => {
          if (l.qty - l.received <= 0) return { received: 0 };
          return { received: +ctx.val('rc-q-' + i), damaged: +ctx.val('rc-d-' + i) || 0, note: ctx.val('rc-n-' + i), expiry: ctx.val('rc-e-' + i) || undefined };
        });
        const docs = ctx.L.scanned ? [`surat_jalan_${po.id}.jpg (scan simulasi)`] : ['Surat jalan (belum difoto)'];
        const r = ctx.act('grn.receive', { po: po.id, lines, docs }, (g) => `${g.id}: penerimaan fisik dicatat — lanjut posting`);
        if (r.ok) {
          ctx.L.po = po.id;
          ctx.L.scanned = false;
        }
      },
      post(el, ctx) {
        const r = ctx.act('grn.post', { id: el.dataset.p }, (g) => `${g.id} terposting — stok +, jurnal GRNI ${g.journal || ''} menunggu review`);
        if (r.ok) HAWK.go(43, { id: r.data.id });
      },
    },
  };

  /* ---------- NV-43 Put-Away / QR Storage Confirmation ---------- */
  V[43] = {
    render(ctx) {
      const { s, q: qq, L } = ctx;
      const list = s.grns.filter((g) => g.status === 'POSTED');
      const g = s.grns.find((x) => x.id === (L.id || qq.id) && x.status === 'POSTED') || list[0];
      const done = s.grns.filter((x) => x.status === 'STORED').slice(0, 5);
      L.bins = L.bins || {};
      if (!g)
        return `<div class="stack"><div class="card">${ui.empty('Tidak ada barang yang menunggu disimpan di rak.')}</div><div class="card"><h3>Put-away terakhir</h3>${ui.table([{ h: 'GRN', f: (x) => ui.id(x.id) }, { h: 'PO', f: (x) => ui.id(x.po) }, { h: 'Diterima oleh', f: (x) => (x.receivedBy ? `${esc(x.receivedBy.name)}<div class="tiny muted">${esc(x.receivedBy.title)} · ${esc(x.receivedBy.branchName)}</div>` : esc(S.userName(s, x.receiver))) }, { h: 'Bin', f: (x) => x.lines.map((l) => `${esc(S.itemName(s, l.item))} → <span class="mono">${esc(l.bin || '—')}</span>`).join('<br>') }], done)}</div></div>`;
      const wh = S.wh(s, g.wh);
      const po = S.findRecord(s, g.po).rec;
      const release = g.lines.flatMap((gl) => ((po.lines.find((l) => l.item === gl.item) || {}).mrfRefs || []).map((r) => ({ ...r, item: gl.item })));
      return `<div class="stack">${list.length > 1 ? `<div class="row small">Antrean: ${list.map((x) => `<button class="link" data-a="sel" data-p="${x.id}">${x.id}</button>`).join(' ')}</div>` : ''}
        <div class="grid g-2-1"><div class="card"><div class="card-head"><h3>${ui.id(g.id)} → ${esc(wh.name)}</h3><span class="r">${ui.status(g.status)}</span></div>${g.receivedBy ? `<p class="tiny muted" style="margin:0 0 8px">Diterima oleh ${esc(S.assignmentText(g.receivedBy))}</p>` : ''}
        ${g.lines.map((l, i) => {
          const sug = suggestBin(s, g.wh, l.item);
          const v = L.bins[i] || '';
          return `<div class="itemcard" style="margin-bottom:10px"><div style="font-size:28px">${vh.thumb(S.item(s, l.item))}</div><div style="flex:1"><b>${esc(S.itemName(s, l.item))}</b><div class="small">${l.accepted} ${esc(S.item(s, l.item).unit)} diterima baik${l.damaged ? ` · <span class="bad-t">${l.damaged} rusak (tidak disimpan)</span>` : ''}</div><div class="tiny muted">Saran AI/aturan: bin item yang sama <span class="mono">${esc(sug)}</span></div></div>
            <div style="min-width:190px"><div class="row" style="flex-wrap:nowrap;gap:6px"><input class="inp mono" id="pa-${i}" value="${esc(v)}" placeholder="${esc(sug)}" data-in="bin" data-k="${i}" list="bins-${g.wh}" aria-label="Kode bin"><button class="btn sm ghost" data-a="scan" data-k="${i}" data-v="${esc(sug)}" title="Scan QR bin (simulasi)">${ui.icon('scan', 14)}</button></div>${v ? (wh.bins.includes(v) ? '<span class="badge ok">Bin valid</span>' : '<span class="badge bad">Bin tidak dikenal</span>') : ''}</div></div>`;
        }).join('')}
        <datalist id="bins-${g.wh}">${wh.bins.map((b) => `<option value="${b}">`).join('')}</datalist>
        <div class="row" style="justify-content:flex-end">${ctx.can('grn.putaway') ? `<button class="btn" data-a="confirm" data-p="${g.id}">${ui.icon('check')} Konfirmasi simpan</button>` : `<span class="tiny muted" id="pa-readonly">Review / read-only — konfirmasi simpan hanya oleh Gudang (grn.putaway).</span><button class="btn" disabled>${ui.icon('check')} Konfirmasi simpan</button>`}</div></div>
        <div class="card" style="align-self:start"><h3>Dampak konfirmasi</h3><ul class="small" style="padding-left:18px;margin:0"><li>Lokasi bin dicatat per item (audit).</li><li>Qty dilepas ke MRF yang menunggu PO ini (FIFO) dan <b>direservasi</b> untuk pemohon.</li><li>Stok on hand tidak berubah lagi (sudah bertambah saat posting).</li></ul>
          <div class="hr"></div><div class="small"><b>MRF yang akan dilepas</b></div>${release.length ? release.map((r) => `<div class="row small" style="margin-top:6px">${ui.id(r.mrf)} <span class="muted">${esc(S.itemName(s, r.item))}</span></div>`).join('') : '<p class="tiny muted">Tidak ada — replenishment stok.</p>'}
          <p class="tiny muted" style="margin-top:10px"><span class="mono">grn.putaway</span> ${ui.intBadge('NEW INTEGRATION REQUIRED')}</p></div></div></div>`;
    },
    actions: {
      sel(el, ctx) {
        ctx.L.id = el.dataset.p;
        ctx.L.bins = {};
        ctx.rerender();
      },
      bin(el, ctx) {
        ctx.L.bins[el.dataset.k] = el.value.trim().toUpperCase();
      },
      scan(el, ctx) {
        ctx.L.bins[el.dataset.k] = el.dataset.v;
        ui.toast('QR bin terbaca: ' + el.dataset.v, 'ok', 'Scan simulasi — tidak ada kamera');
        ctx.rerender();
      },
      confirm(el, ctx) {
        const g = ctx.s.grns.find((x) => x.id === el.dataset.p);
        const bins = {};
        g.lines.forEach((l, i) => (bins[i] = (ctx.val('pa-' + i) || ctx.L.bins[i] || '').trim().toUpperCase()));
        const r = ctx.act('grn.putaway', { id: g.id, bins }, (x) => `${x.id} tersimpan di rak — MRF terkait siap diserahkan (NV-45)`);
        if (r.ok) ctx.L.bins = {};
      },
    },
  };

  /* ---------- NV-44 Inter-Branch Stock Transfer ----------
     NP-HAWK-FINANCE-NV44-STOCK-TRANSFER-001 (Aji "setuju" T1–T12, 17 Des 2026): satu render bersama untuk semua role NV-44
     (WHS, SPV, OWN, AST). Aksi mengikuti kontrak + lingkup (T3 Supervisor = outlet asal untuk kirim, outlet tujuan untuk terima).
     3 tab: Transfer Dashboard (6 kartu + register 14 kolom), Stock Transfer (header 10 field + baris 15 kolom), Transfer History (12 kolom).
     Detail 4 bagian di modal. Stok dari NV-40 (S.available, min/max baris stok); data tidak ada = "Not available", bukan 0. */
  const TRS = { DRAFT: ['Draft', ''], REQUESTED: ['Ready to Transfer', 'warn'], IN_TRANSIT: ['In Transit', 'info'], PARTIAL_RECEIVED: ['Partial Received', 'violet'], DISCREPANCY: ['Discrepancy', 'bad'], RECEIVED: ['Completed', 'ok'], CANCELLED: ['Cancelled', ''] };
  const trBadge = (st) => `<span class="badge ${(TRS[st] || ['', ''])[1]} nv44-st" data-st="${st}">${esc((TRS[st] || [st])[0])}</span>`;
  const SHIP = { NOT_DISPATCHED: ['Belum dikirim', ''], PARTIAL: ['Dikirim sebagian', 'warn'], DISPATCHED: ['Terkirim penuh', 'ok'] };
  const RECV = { NOT_RECEIVED: ['Belum diterima', ''], PARTIAL: ['Diterima sebagian', 'warn'], RECEIVED: ['Diterima penuh', 'ok'], DISCREPANCY: ['Selisih', 'bad'] };
  const lab = (M, k) => `<span class="badge ${(M[k] || ['', ''])[1]}">${esc((M[k] || [k])[0])}</span>`;
  const N44_CARDS = [['REQUESTED', 'Ready to Transfer'], ['IN_TRANSIT', 'In Transit'], ['PARTIAL_RECEIVED', 'Partial Received'], ['DISCREPANCY', 'Discrepancy'], ['RECEIVED', 'Completed'], ['CANCELLED', 'Cancelled']];
  const NA = '<span class="tiny muted nv44-na">Not available</span>';
  const st44 = () => HAWK.store.state;
  const qn = (n) => (n === null || n === undefined ? NA : U.num(n, Math.abs(n % 1) > 1e-9 ? 2 : 0));
  const whShort = (s, id) => esc(S.whName(s, id).replace('Gudang ', ''));
  const reqBy = (s, t) => (t.requestedBy && t.requestedBy.name) || (S.user(s, t.createdBy) || {}).name || (t.mrf ? 'Sistem (fulfillment MRF)' : ((t.history || [])[0] && (S.user(s, t.history[0].by) || {}).name) || '—');
  const n44vis = (ctx, s) => s.transfers.filter((t) => ctx.inScope((S.wh(s, t.from) || {}).org) || ctx.inScope((S.wh(s, t.to) || {}).org));
  const covers = (ctx, s, wh) => S.trCovers(s, ctx.user, (S.wh(s, wh) || {}).org);
  const canDisp = (ctx, s, t) => ctx.can('transfer.dispatch') && (ctx.role !== 'SUPERVISOR' || covers(ctx, s, t.from)) && !['DRAFT', 'CANCELLED', 'RECEIVED'].includes(t.status) && S.trCalc(t).remDispatch > 0;
  const canRecv = (ctx, s, t) => ctx.can('transfer.receive') && (!['STAFF', 'SUPERVISOR'].includes(ctx.role) || (ctx.user.scope || []).includes((S.wh(s, t.to) || {}).org)) && S.trCalc(t).inTransit > 0;
  const n44f = (L) => (L.f = L.f || { bu: '', from: '', to: '', per: '', type: '', st: '', q: '' });
  function n44filter(ctx, s, list, f, withSt) {
    const qq = String(f.q || '').trim().toLowerCase();
    return list.filter((t) => {
      if (f.bu && S.buOf(s, (S.wh(s, t.from) || {}).org) !== f.bu && S.buOf(s, (S.wh(s, t.to) || {}).org) !== f.bu) return false;
      if (f.from && t.from !== f.from) return false;
      if (f.to && t.to !== f.to) return false;
      if (f.per && String(t.date).slice(0, 7) !== f.per) return false;
      if (f.type && S.trType(t) !== f.type) return false;
      if (withSt && f.st && t.status !== f.st) return false;
      if (qq && ![t.id, t.mrf, t.memo, S.whName(s, t.from), S.whName(s, t.to), ...t.lines.map((l) => S.itemName(s, l.item))].some((x) => x && String(x).toLowerCase().includes(qq))) return false;
      return true;
    });
  }
  function n44filters(ctx, s, f, hist) {
    const whs = whsFor(ctx);
    const bus = U.uniq(whs.map((w) => S.buOf(s, w.org))).filter(Boolean);
    const pers = U.uniq(n44vis(ctx, s).map((t) => String(t.date).slice(0, 7))).sort().reverse();
    const sts = hist ? ['RECEIVED', 'CANCELLED'] : ['DRAFT', 'REQUESTED', 'IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'];
    const sel = (k, label, opts) => `<div class="field"><label>${label}</label><select class="inp" data-ch="n44f" data-k="${k}" id="nv44-f-${k}" aria-label="${label}"><option value="">Semua</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${f[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    return `<div class="card" id="nv44-filters"><div class="nv44-fgrid">${sel('bu', 'Business Unit', bus.map((b) => [b, S.orgName(s, b)]))}${sel('from', 'Dari Gudang', whs.map((w) => [w.id, w.name]))}${sel('to', 'Ke Gudang', whs.map((w) => [w.id, w.name]))}${sel('per', 'Periode', pers.map((p) => [p, U.BULAN[+p.slice(5, 7) - 1] + ' ' + p.slice(0, 4)]))}${sel('type', 'Tipe Transfer', [['MRF', 'PR/MRF'], ['MANUAL', 'Manual']])}${sel('st', 'Status', sts.map((k) => [k, TRS[k][0]]))}
      <div class="field"><label>Cari</label><input class="inp" id="nv44-f-q" data-ch="n44f" data-k="q" value="${esc(f.q || '')}" placeholder="No. transfer, item, MRF, memo"></div><div class="field"><label>&nbsp;</label><button class="btn ghost" data-a="n44reset" id="nv44-reset">Reset Filter</button></div></div>
      <p class="tiny muted" style="margin:6px 0 0">Pilihan & hasil dibatasi lingkup akun (gudang asal atau tujuan dalam lingkup).</p></div>`;
  }
  const actBtn = (ctx, s, t) => {
    const b = [`<button class="btn sm ghost" data-a="n44open" data-p="${t.id}">Detail</button>`];
    if (t.status === 'DRAFT' && (ctx.can('transfer.confirm') || t.createdBy === ctx.user.id)) b.push(`<button class="btn sm" data-a="n44edit" data-p="${t.id}">${ctx.can('transfer.confirm') ? 'Edit & Confirm' : 'Edit'}</button>`);
    /* tombol cepat (perilaku lama, dipakai Demo Center): kirim semua sisa / terima semua qty dalam perjalanan dalam kondisi baik */
    if (canDisp(ctx, s, t)) b.push(`<button class="btn sm" data-a="disp" data-p="${t.id}" title="Kirim semua sisa (${qn(S.trCalc(t).remDispatch)})">Kirim semua</button><button class="btn sm ghost" data-a="n44open" data-p="${t.id}" data-sec="disp">Kirim sebagian…</button>`);
    if (canRecv(ctx, s, t)) b.push(`<button class="btn sm ok" data-a="recv" data-p="${t.id}" title="Terima semua qty dalam perjalanan (${qn(S.trCalc(t).inTransit)}) dalam kondisi baik">Terima semua</button><button class="btn sm ghost" data-a="n44open" data-p="${t.id}" data-sec="recv">Terima sebagian / selisih…</button>`);
    return `<div class="row" style="gap:4px;flex-wrap:wrap">${b.join('')}</div>`;
  };
  function n44register(ctx, s, list) {
    return ui.table(
      [
        { h: 'Transfer Number', f: (t) => `<b class="mono">${esc(t.id)}</b>` },
        { h: 'Transfer Date', f: (t) => U.date(t.date) },
        { h: 'Required Date', f: (t) => (t.requiredDate ? U.date(t.requiredDate) : '<span class="tiny muted">—</span>') },
        { h: 'Transfer Type', f: (t) => (t.mrf ? '<span class="badge info">PR/MRF</span>' : '<span class="badge">Manual</span>') },
        { h: 'From Warehouse', f: (t) => whShort(s, t.from) },
        { h: 'To Warehouse', f: (t) => `<b>${whShort(s, t.to)}</b>` },
        { h: 'Total Items', num: true, f: (t) => `${t.lines.length} item` },
        { h: 'PR/MRF Reference', f: (t) => (t.mrf ? ui.id(t.mrf) : '<span class="tiny muted">—</span>') },
        { h: 'Shipment Status', f: (t) => (t.status === 'DRAFT' || t.status === 'CANCELLED' ? '<span class="tiny muted">—</span>' : lab(SHIP, S.trCalc(t).ship)) },
        { h: 'Receiving Status', f: (t) => (t.status === 'DRAFT' || t.status === 'CANCELLED' ? '<span class="tiny muted">—</span>' : lab(RECV, S.trCalc(t).recv)) },
        { h: 'Requested By', f: (t) => esc(reqBy(s, t)) },
        { h: 'Reason / Memo', f: (t) => `<span class="small">${esc(t.memo || (t.mrf ? 'Fulfillment ' + t.mrf : '—'))}</span>${t.exception ? ' <span class="badge warn" title="' + esc(t.exception.reason) + '">Min Stock exception</span>' : ''}` },
        { h: 'Transfer Status', f: (t) => trBadge(t.status) },
        { h: 'Action', f: (t) => actBtn(ctx, s, t) },
      ],
      list,
      { empty: 'Tidak ada transfer untuk filter ini.', rowAttr: (t) => `data-tr="${t.id}"` }
    );
  }
  function n44history(ctx, s, list) {
    const resMemo = (t) => {
      if (t.status === 'CANCELLED') return 'Batal: ' + (t.cancelReason || '—');
      const rs = (t.events || []).filter((e) => e.kind === 'RESOLUTION').map((e) => `${S.itemName(s, e.item)} ${e.dkind} → ${e.action} ${qn(e.qty)}${e.ref ? ' (' + e.ref + ')' : ''}`);
      const cl = (t.events || []).filter((e) => e.kind === 'CLOSE_REMAINING').map((e) => 'Sisa ditutup: ' + e.note);
      return [...rs, ...cl].join('; ') || t.memo || (t.mrf ? 'Fulfillment ' + t.mrf : '—');
    };
    const closed = (t) => t.closedAt || ((t.history || []).slice(-1)[0] || {}).ts || null;
    return ui.table(
      [
        { h: 'Transfer Number', f: (t) => `<b class="mono">${esc(t.id)}</b>` },
        { h: 'Transfer Date', f: (t) => U.date(t.date) },
        { h: 'Completed / Cancelled Date', f: (t) => U.date(closed(t)) },
        { h: 'Transfer Type', f: (t) => (t.mrf ? 'PR/MRF' : 'Manual') },
        { h: 'From Warehouse', f: (t) => whShort(s, t.from) },
        { h: 'To Warehouse', f: (t) => whShort(s, t.to) },
        { h: 'Total Items', num: true, f: (t) => `${t.lines.length} item` },
        { h: 'PR/MRF Reference', f: (t) => (t.mrf ? ui.id(t.mrf) : '—') },
        { h: 'Requested By', f: (t) => esc(reqBy(s, t)) },
        { h: 'Final Status', f: (t) => trBadge(t.status) },
        { h: 'Resolution / Memo', f: (t) => `<span class="small">${esc(resMemo(t))}</span>` },
        { h: 'Action', f: (t) => `<button class="btn sm ghost" data-a="n44open" data-p="${t.id}">Detail</button>` },
      ],
      list,
      { empty: 'Belum ada transfer selesai / batal untuk filter ini.', rowAttr: (t) => `data-tr="${t.id}"` }
    );
  }
  /* ---- form Stock Transfer (IMP-05/06/07/08/09/10/11) ---- */
  const fmNew = (ctx) => ({ id: null, from: '', to: '', requiredDate: '', memo: '', lines: [{ item: '', qty: '' }], exr: '', exc: false });
  const destOpts = (ctx, s, from) => {
    const wf = S.wh(s, from);
    return s.warehouses.filter((w) => w.id !== from && (!wf || S.buOf(s, w.org) === S.buOf(s, wf.org) || w.id === 'WH-PST' || wf.id === 'WH-PST') && (['SUPERVISOR', 'STAFF'].includes(ctx.role) ? covers(ctx, s, from) || covers(ctx, s, w.id) : covers(ctx, s, w.id) || ctx.user.superAdmin));
  };
  const fromOpts = (ctx, s) => (['SUPERVISOR', 'STAFF'].includes(ctx.role) ? s.warehouses.filter((w) => w.id !== 'WH-ZZZ' && (covers(ctx, s, w.id) || s.warehouses.some((x) => covers(ctx, s, x.id) && (S.buOf(s, x.org) === S.buOf(s, w.org) || w.id === 'WH-PST')))) : s.warehouses.filter((w) => covers(ctx, s, w.id) || ctx.user.superAdmin));
  function n44lineCalc(s, fm, l, i) {
    const r = fm.from && l.item ? S.stock(s, fm.from, l.item) : null;
    const d = fm.to && l.item ? S.stock(s, fm.to, l.item) : null;
    const qty = l.qty === '' || l.qty === null || l.qty === undefined ? null : +l.qty;
    const dupOf = l.item ? fm.lines.findIndex((x, j) => j < i && x.item === l.item) : -1;
    const sameQty = l.item ? U.sum(fm.lines.filter((x) => x.item === l.item), (x) => +x.qty || 0) : 0;
    const avail = r ? Math.max(0, r.onHand - r.reserved) : null;
    const rec = r ? Math.max(0, r.onHand - r.reserved - (r.min || 0)) : null;
    const err = [], warn = [];
    if (l.item && !r) err.push('Item tidak tercatat di gudang asal');
    if (dupOf >= 0) err.push(`Item sama dengan baris ${dupOf + 1} — gabungkan qty (validasi memakai total ${qn(sameQty)})`);
    if (qty !== null && l.item && !S.trQtyOk(s, l.item, qty)) err.push(`Qty harus > 0, maks ${S.trDec(s, l.item)} desimal (${(S.item(s, l.item) || {}).unit})`);
    if (r && sameQty > avail + 1e-9) err.push(`Melebihi stok tersedia (${qn(avail)})`);
    else if (r && qty && sameQty > rec + 1e-9) warn.push('MIN');
    if (d && qty && d.max && d.onHand + qty > d.max) warn.push('MAX');
    return { r, d, qty, avail, rec, err, warn, projO: r && qty ? r.onHand - qty : r ? r.onHand : null, projD: d ? d.onHand + (qty || 0) : qty ? qty : null, it: S.item(s, l.item) };
  }
  function n44form(ctx, s) {
    const L = ctx.L;
    const canDraft = ctx.can('transfer.saveDraft'), canConf = ctx.can('transfer.confirm'), canCreate = ctx.can('transfer.create');
    if (!canDraft && !canCreate) return `<div class="card" id="nv44-form"><p class="small muted" id="nv44-form-ro">Role ${esc(HAWK.ROLE_LABEL[ctx.role])} hanya dapat memantau transfer (tanpa membuat transfer).</p></div>`;
    const fm = (L.fm = L.fm || fmNew(ctx));
    const froms = fromOpts(ctx, s);
    const tos = fm.from ? destOpts(ctx, s, fm.from) : [];
    const items = fm.from ? s.stock.filter((x) => x.wh === fm.from).map((x) => x.item) : [];
    const calc = fm.lines.map((l, i) => n44lineCalc(s, fm, l, i));
    const anyMin = calc.some((c) => c.warn.includes('MIN')), anyErr = calc.some((c) => c.err.length);
    const head = (l, v) => `<div class="field"><label>${l}</label><div class="nv44-ro">${v}</div></div>`;
    const me = S.assignment(s, ctx.user);
    const rows = fm.lines.map((l, i) => {
      const c = calc[i];
      const opt = items.map((it) => `<option value="${it}" ${it === l.item ? 'selected' : ''}>${esc(S.itemName(s, it))}</option>`).join('');
      return `<tr data-li="${i}" class="${c.err.length ? 'nv44-err' : c.warn.length ? 'nv44-warn' : ''}">
        <td class="mono tiny">${c.it ? esc(c.it.barcode || '—') : '—'}</td>
        <td><select class="inp" data-ch="n44li" data-i="${i}" aria-label="Item baris ${i + 1}" id="nv44-it-${i}"><option value="">${fm.from ? 'Pilih item' : 'Pilih gudang asal dulu'}</option>${opt}</select>${c.err.map((e) => `<div class="tiny nv44-msg bad">${esc(e)}</div>`).join('')}${c.warn.includes('MIN') ? `<div class="tiny nv44-msg warn">⚠ Melewati Recommended Transferable — Min Stock asal tidak terjaga (proyeksi ${qn(c.projO)} vs Min ${qn(c.r.min)})</div>` : ''}${c.warn.includes('MAX') ? `<div class="tiny nv44-msg warn">⚠ Proyeksi tujuan ${qn(c.projD)} melewati Max Stock ${qn(c.d.max)} (peringatan saja)</div>` : ''}</td>
        <td>${c.it ? esc(c.it.unit) : '—'}</td>
        <td class="num">${c.r ? qn(c.r.onHand) : l.item ? NA : '—'}</td><td class="num">${c.r ? qn(c.r.reserved) : l.item ? NA : '—'}</td><td class="num"><b>${c.r ? qn(c.avail) : l.item ? NA : '—'}</b></td><td class="num">${c.r ? qn(c.r.min) : l.item ? NA : '—'}</td>
        <td class="num nv44-rec">${c.r ? qn(c.rec) : l.item ? NA : '—'}</td>
        <td class="num">${c.d ? qn(c.d.onHand) : l.item && fm.to ? NA : '—'}</td><td class="num">${c.d ? qn(c.d.min) : l.item && fm.to ? NA : '—'}</td><td class="num">${c.d ? qn(c.d.max) : l.item && fm.to ? NA : '—'}</td>
        <td><input class="inp nv44-qty" type="number" min="0" step="${l.item && S.trDec(s, l.item) ? '0.01' : '1'}" data-ch="n44lq" data-i="${i}" id="nv44-q-${i}" value="${esc(l.qty)}" aria-label="Transfer Qty baris ${i + 1}" style="width:90px"></td>
        <td class="num"><i>${c.r && c.qty ? qn(c.projO) : '—'}</i></td><td class="num"><i>${c.qty ? (c.d ? qn(c.projD) : qn(c.qty) + ' <span class="tiny muted">(baru)</span>') : '—'}</i></td>
        <td>${fm.lines.length > 1 ? `<button class="btn sm ghost" data-a="n44ldel" data-i="${i}" aria-label="Hapus baris ${i + 1}">✕</button>` : ''}</td></tr>`;
    }).join('');
    return `<div class="stack" id="nv44-form"><div class="card"><div class="card-head"><h3>${fm.id ? 'Draft ' + esc(fm.id) : 'Transfer baru'}</h3><span class="r tiny muted">Inventory PIC membuat & mengonfirmasi (Submit & Confirm) — tanpa review/approval terpisah</span></div>
      <div class="nv44-hgrid">${head('1. Transfer Number', fm.id ? `<b class="mono">${esc(fm.id)}</b>` : '<span class="muted">Otomatis saat disimpan (TR + periode + urut)</span>')}${head('2. Employee', esc(me ? me.name : ctx.user.name) + ' <span class="tiny muted">(otomatis dari akun)</span>')}${head('3. Transfer Date', U.date(s.meta.demoDate) + ' <span class="tiny muted">(otomatis)</span>')}${head('4. Transfer Type', 'Manual <span class="tiny muted">(PR/MRF dibuat otomatis dari fulfillment MRF)</span>')}
        <div class="field"><label>5. From Warehouse</label><select class="inp" data-ch="n44ff" id="nv44-from"><option value="">Pilih gudang asal</option>${froms.map((w) => `<option value="${w.id}" ${w.id === fm.from ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select></div>
        <div class="field"><label>6. To Warehouse</label><select class="inp" data-ch="n44ft" id="nv44-to"><option value="">${fm.from ? 'Pilih gudang tujuan' : 'Pilih asal dulu'}</option>${tos.map((w) => `<option value="${w.id}" ${w.id === fm.to ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}</select><span class="hint">Lintas BU hanya via Gudang Pusat HQ (lintas entitas menunggu Accounting)</span></div>
        <div class="field"><label>7. Required Date</label><input class="inp" type="date" id="nv44-rd" data-ch="n44rd" value="${esc(fm.requiredDate || '')}" min="${s.meta.demoDate}"></div>
        ${head('8. PR/MRF Reference', '— <span class="tiny muted">(Manual)</span>')}
        <div class="field"><label>9. Reason / Memo</label><input class="inp" id="nv44-memo" data-in="n44memo" value="${esc(fm.memo || '')}" placeholder="Mis. penyeimbangan stok"></div>
        ${head('10. Status', fm.id ? trBadge('DRAFT') : '<span class="muted">Baru (belum disimpan)</span>')}</div></div>
      <div class="card"><div class="card-head"><h3>Item transfer (multi-item)</h3><span class="r tiny muted">SOH / Reserved / Available / Min / Max dari NV-40 · Recommended = max(0, SOH − Reserved − Min)</span></div>
      ${'<div class="tbl-wrap"><table class="tbl nv44-lines"><thead><tr>' + ['Barcode', 'Item Name', 'Unit', 'Origin SOH', 'Origin Reserved', 'Origin Available', 'Origin Min', 'Recommended Transferable', 'Destination SOH', 'Destination Min', 'Destination Max', 'Transfer Qty', 'Projected Origin', 'Projected Destination', 'Action'].map((h, k) => `<th class="${k >= 3 && k !== 11 && k !== 14 ? 'num' : ''}">${h}</th>`).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>'}
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm ghost" data-a="n44ladd" id="nv44-ladd">+ Tambah baris</button><span class="tiny muted">Saldo sekarang vs proyeksi (miring) dibedakan; proyeksi asal = SOH − qty setelah dikirim.</span></div>
      ${anyMin ? `<div class="alert warn" id="nv44-minbox" style="margin-top:10px">${ui.icon('alert', 16)}<div style="flex:1"><b>Min Stock exception</b> — qty melewati Recommended Transferable namun masih ≤ stok tersedia.${canConf ? `<div class="field" style="margin-top:6px"><label>Alasan pengecualian (wajib)</label><textarea class="inp" rows="2" id="nv44-exr" data-in="n44exr">${esc(fm.exr || '')}</textarea></div><label class="row small" style="gap:6px"><input type="checkbox" id="nv44-exc" data-ch="n44exc" ${fm.exc ? 'checked' : ''}> Saya (Inventory PIC) mengonfirmasi pengecualian Min Stock ini</label>` : '<div class="small">Akun ini bukan Inventory PIC — simpan sebagai Draft agar dikonfirmasi Inventory PIC.</div>'}</div></div>` : ''}
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">${canDraft ? `<button class="btn ghost" data-a="n44draft" id="nv44-draft">Simpan Draft</button>` : ''}${canConf ? `<button class="btn" data-a="n44confirm" id="nv44-confirm" ${anyErr ? 'disabled' : ''}>Submit & Confirm</button>` : canCreate ? `<button class="btn" data-a="n44create" id="nv44-create" ${anyErr || anyMin ? 'disabled' : ''}>Ajukan transfer</button>` : ''}<button class="btn ghost" data-a="n44fnew" id="nv44-fnew">Reset form</button></div></div></div>`;
  }
  /* ---- detail (IMP-24) ---- */
  const SAMPLE44 = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#d9d4c7"/><rect x="25" y="25" width="70" height="40" rx="4" fill="#8a7b5a"/><text x="60" y="82" font-size="9" text-anchor="middle" fill="#333">contoh bukti</text></svg>');
  const ph44 = (L, k) => ((L.ph = L.ph || {})[k] = L.ph[k] || []);
  const picker44 = (L, k) => `<div class="nv44-ph" id="nv44-ph-${k}">${ph44(L, k).map((p, i) => `<span class="nv53-phi"><img src="${p}" alt="Bukti ${i + 1}"><button class="btn sm ghost" data-a="n44phDel" data-k="${k}" data-i="${i}" aria-label="Hapus foto">✕</button></span>`).join('')}${ph44(L, k).length < 3 ? `<label class="btn sm ghost">📷 Tambah foto<input type="file" accept="image/*" data-ch="n44phFile" data-k="${k}" hidden></label><button class="btn sm ghost" data-a="n44phSample" data-k="${k}" id="nv44-phs-${k}">🖼 Pakai foto contoh</button>` : ''}<span class="tiny muted">Foto DEMO (maks 3, disimpan di state browser)</span></div>`;
  const phRef44 = (L, k) => { const b = document.getElementById('nv44-ph-' + k); if (b) b.outerHTML = picker44(L, k); };
  function n44detail(ctx, id, sec) {
    const s = st44();
    const t = s.transfers.find((x) => x.id === id);
    if (!t) return ui.toast('Transfer ' + id + ' tidak ditemukan', 'bad');
    const L = ctx.L;
    L.tok = 'tk' + Date.now() + Math.random().toString(36).slice(2, 6);
    L.ph = {};
    L.dt = id;
    const k = S.trCalc(t);
    const usr = (uid) => esc((S.user(s, uid) || {}).name || (uid === 'SYS-RULE' ? 'Sistem AR-13' : uid || '—'));
    const info = [['Transfer Number', `<b class="mono">${esc(t.id)}</b>`], ['Transfer Date', U.datetime(t.date)], ['Transfer Type', t.mrf ? 'PR/MRF' : 'Manual'], ['PR/MRF Reference', t.mrf ? ui.id(t.mrf) : '—'], ['From Warehouse', esc(S.whName(s, t.from))], ['To Warehouse', esc(S.whName(s, t.to))], ['Required Date', t.requiredDate ? U.date(t.requiredDate) : '—'], ['Requested By', esc(reqBy(s, t))], ['Confirmed By', t.confirmedBy ? usr(t.confirmedBy) + ' · ' + U.datetime(t.confirmedAt) : '—'], ['Reason / Memo', esc(t.memo || '—')], ['Status', trBadge(t.status)], ['Shipment / Receiving', t.status === 'DRAFT' ? '—' : lab(SHIP, k.ship) + ' ' + lab(RECV, k.recv)]];
    const lines = ui.table(
      [
        { h: 'Item', f: (x) => esc(S.itemName(s, x.l.item)) + `<div class="tiny muted mono">${esc((S.item(s, x.l.item) || {}).barcode || '')}</div>` },
        { h: 'Unit', f: (x) => esc((S.item(s, x.l.item) || {}).unit || '') },
        { h: 'Requested', num: true, f: (x) => qn(x.c.qty) },
        { h: 'Dispatched', num: true, f: (x) => qn(x.c.dispatched) },
        { h: 'Remaining to Dispatch', num: true, f: (x) => qn(x.c.remDispatch) },
        { h: 'Received (fisik)', num: true, f: (x) => qn(x.c.received) },
        { h: 'Damaged', num: true, f: (x) => qn(x.c.damaged) },
        { h: 'Shortage', num: true, f: (x) => qn(x.c.shortage) },
        { h: 'Excess (observasi)', num: true, f: (x) => qn(x.c.excess) },
        { h: 'In Transit', num: true, f: (x) => `<b>${qn(x.c.inTransit)}</b>` },
        { h: 'Posted to Destination', num: true, f: (x) => qn(x.c.good) },
        { h: 'Closed / Resolved', num: true, f: (x) => `${qn(x.c.closed)} / ${qn(x.c.resolved)}` },
      ],
      t.lines.map((l) => ({ l, c: S.trLine(t, l) })),
      { rowAttr: (x, i) => `data-li="${i}"` }
    );
    const exBox = t.exception ? `<div class="alert warn" id="nv44-d-ex">${ui.icon('alert', 16)}<span><b>Min Stock exception</b> oleh ${usr(t.exception.by)} · ${U.datetime(t.exception.ts)} — ${esc(t.exception.reason)} (${t.exception.lines.map((x) => `${esc(S.itemName(s, x.item))} qty ${qn(x.qty)} > rekomendasi ${qn(x.rec)}`).join('; ')})</span></div>` : '';
    /* aksi */
    const A = [];
    if (canDisp(ctx, s, t)) {
      A.push(`<div class="card nv44-act" id="nv44-disp"><h4>Transfer Out Confirmation (Outlet Asal)</h4>${ui.table([
        { h: 'Item', f: (x) => esc(S.itemName(s, x.l.item)) }, { h: 'Unit', f: (x) => esc(S.item(s, x.l.item).unit) }, { h: 'Requested Qty', num: true, f: (x) => qn(x.c.qty) }, { h: 'Previously Dispatched', num: true, f: (x) => qn(x.c.dispatched) }, { h: 'Remaining to Dispatch', num: true, f: (x) => qn(x.c.remDispatch) },
        { h: 'Actual Transfer Out Qty', f: (x) => (x.c.remDispatch > 0 ? `<input class="inp" type="number" min="0" step="${S.trDec(s, x.l.item) ? '0.01' : '1'}" id="nv44-dq-${x.i}" aria-label="Qty kirim ${esc(S.itemName(s, x.l.item))}" style="width:100px">` : '—') },
      ], t.lines.map((l, i) => ({ l, i, c: S.trLine(t, l) })))}
      <div class="nv44-hgrid"><div class="field"><label>Shipping Date & Time</label><input class="inp" type="datetime-local" id="nv44-dat"></div><div class="field"><label>Confirmed By</label><div class="nv44-ro">${esc(ctx.user.name)} <span class="tiny muted">(otomatis)</span></div></div><div class="field" style="grid-column:span 2"><label>Reason / Memo</label><input class="inp" id="nv44-dnote" placeholder="Opsional untuk pengiriman normal"></div></div>
      <div class="field"><label>Shipping Evidence (opsional)</label>${picker44(L, 'disp')}</div><button class="btn" data-a="n44disp" data-p="${t.id}" id="nv44-dbtn">Konfirmasi kirim</button> <span class="tiny muted">Stok asal berkurang sejumlah qty kirim; sisa tetap menunggu pengiriman berikutnya.</span></div>`);
    }
    if (canRecv(ctx, s, t)) {
      A.push(`<div class="card nv44-act" id="nv44-recv"><h4>Transfer Received Confirmation (Outlet Tujuan)</h4>${ui.table([
        { h: 'Item', f: (x) => esc(S.itemName(s, x.l.item)) }, { h: 'Unit', f: (x) => esc(S.item(s, x.l.item).unit) }, { h: 'Actual Transfer Out', num: true, f: (x) => qn(x.c.dispatched) }, { h: 'Previously Received', num: true, f: (x) => qn(x.c.received) },
        { h: 'Actual Received Qty', f: (x) => (x.c.inTransit > 0 ? `<input class="inp" type="number" min="0" step="${S.trDec(s, x.l.item) ? '0.01' : '1'}" id="nv44-rq-${x.i}" placeholder="kosong = belum" aria-label="Qty diterima ${esc(S.itemName(s, x.l.item))}" style="width:90px">` : '—') },
        { h: 'Outstanding', num: true, f: (x) => qn(x.c.inTransit) },
        { h: 'Damaged Qty', f: (x) => (x.c.inTransit > 0 ? `<input class="inp" type="number" min="0" id="nv44-rd-${x.i}" style="width:70px" aria-label="Qty rusak">` : '—') },
        { h: 'Excess Qty', f: (x) => (x.c.inTransit > 0 ? `<input class="inp" type="number" min="0" id="nv44-rx-${x.i}" style="width:70px" aria-label="Qty lebih">` : '—') },
        { h: 'Sisa dinyatakan kurang', f: (x) => (x.c.inTransit > 0 ? `<label class="small row" style="gap:4px"><input type="checkbox" id="nv44-rs-${x.i}"> Discrepancy</label>` : '—') },
      ], t.lines.map((l, i) => ({ l, i, c: S.trLine(t, l) })))}
      <p class="tiny muted">Kosong = belum dikonfirmasi (bukan 0). Sisa yang tidak dicentang tetap In Transit (pengiriman bertahap, bukan selisih). Rusak & kurang tidak masuk stok tujuan sampai diselesaikan Inventory PIC; kelebihan hanya dicatat. Item Condition diturunkan dari qty rusak.</p>
      <div class="nv44-hgrid"><div class="field"><label>Receiving Date & Time</label><input class="inp" type="datetime-local" id="nv44-rat"></div><div class="field"><label>Confirmed By</label><div class="nv44-ro">${esc(ctx.user.name)} <span class="tiny muted">(otomatis)</span></div></div><div class="field" style="grid-column:span 2"><label>Reason / Receiving Note <span class="tiny muted">(wajib bila selisih/rusak/lebih)</span></label><input class="inp" id="nv44-rnote"></div></div>
      <div class="field"><label>Receiving Evidence <span class="tiny muted">(wajib bila selisih/rusak/lebih)</span></label>${picker44(L, 'recv')}</div><button class="btn ok" data-a="n44recv" data-p="${t.id}" id="nv44-rbtn">Konfirmasi terima</button></div>`);
    }
    const ctl = [];
    if (t.status === 'DRAFT' && (ctx.can('transfer.confirm') || t.createdBy === ctx.user.id)) ctl.push(`<button class="btn sm" data-a="n44edit" data-p="${t.id}" id="nv44-d-edit">${ctx.can('transfer.confirm') ? 'Edit & Submit & Confirm' : 'Edit Draft'}</button>`);
    if (['DRAFT', 'REQUESTED'].includes(t.status) && !t.mrf && ctx.can('transfer.cancel') && (t.createdBy === ctx.user.id || ctx.role === 'ASSET')) ctl.push(`<button class="btn sm bad" data-a="n44cancel" data-p="${t.id}" id="nv44-d-cancel">Batalkan transfer</button>`);
    if (ctx.can('transfer.closeRemaining') && !t.mrf && ['IN_TRANSIT', 'PARTIAL_RECEIVED', 'DISCREPANCY'].includes(t.status) && k.remDispatch > 0) ctl.push(`<button class="btn sm ghost" data-a="n44close" data-p="${t.id}" id="nv44-d-close">Tutup sisa kirim (${qn(k.remDispatch)})</button>`);
    /* journey */
    const evs = [...(t.history || []).map((h) => ({ ts: h.ts, by: h.by, t: h.action, note: h.note }))].sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
    const EVL = { AUTO_CREATE: 'Dibuat otomatis (MRF)', DRAFT: 'Draft disimpan', DRAFT_UPDATE: 'Draft diubah', CREATE: 'Submit & Confirm / dibuat (Ready to Transfer)', DISPATCH: 'Transfer Out (kirim)', RECEIVE: 'Transfer Received (terima)', INVESTIGATE: 'Catatan investigasi', EXPLAIN: 'Penjelasan outlet', RESOLVE: 'Penyelesaian selisih', CLOSE_REMAINING: 'Sisa kirim ditutup', CANCEL: 'Dibatalkan', AUTO_APPROVE: 'Auto' };
    const journey = `<ol class="nv44-journey">${evs.map((e) => `<li><b>${esc(EVL[e.t] || e.t)}</b> <span class="tiny muted">${U.datetime(e.ts)} · ${usr(e.by)}</span>${e.note ? `<div class="small">${esc(e.note)}</div>` : ''}</li>`).join('') || '<li class="muted">Belum ada kejadian.</li>'}</ol>
      ${(t.events || []).filter((e) => ['DISPATCH', 'RECEIPT'].includes(e.kind)).length ? ui.table([{ h: 'Event', f: (e) => esc(e.id) }, { h: 'Jenis', f: (e) => (e.kind === 'DISPATCH' ? 'Kirim' : 'Terima') }, { h: 'Waktu fisik', f: (e) => U.datetime(e.at) }, { h: 'Oleh', f: (e) => usr(e.by) }, { h: 'Qty', f: (e) => e.lines.map((x) => `${esc(S.itemName(s, x.item))} ${e.kind === 'DISPATCH' ? qn(x.qty) : qn(x.received) + (x.damaged ? ' (rusak ' + qn(x.damaged) + ')' : '') + (x.shortage ? ' kurang ' + qn(x.shortage) : '') + (x.excess ? ' lebih ' + qn(x.excess) : '')}`).join('<br>') }, { h: 'Catatan', f: (e) => esc(e.note || '—') }], t.events.filter((e) => ['DISPATCH', 'RECEIPT'].includes(e.kind))) : ''}`;
    /* discrepancy */
    const open = [];
    t.lines.forEach((l, i) => { const c = S.trLine(t, l); [['DAMAGED', c.openDamaged], ['SHORTAGE', c.openShortage], ['EXCESS', c.openExcess]].forEach(([kd, q]) => q > 0 && open.push({ i, l, kd, q })); });
    const KD = { DAMAGED: 'Rusak', SHORTAGE: 'Kurang (shortage)', EXCESS: 'Kelebihan (excess)' };
    const discEv = (t.events || []).filter((e) => ['INVESTIGATION', 'EXPLANATION', 'RESOLUTION'].includes(e.kind));
    const canRes = ctx.can('transfer.resolve') && t.status === 'DISCREPANCY';
    const canExp = ctx.can('transfer.explain') && t.status === 'DISCREPANCY' && (ctx.role === 'WAREHOUSE' || covers(ctx, s, t.from) || covers(ctx, s, t.to));
    const disc = `${open.length ? ui.table([
      { h: 'Item', f: (x) => esc(S.itemName(s, x.l.item)) }, { h: 'Jenis selisih', f: (x) => `<span class="badge ${x.kd === 'EXCESS' ? 'info' : 'bad'}">${KD[x.kd]}</span>` }, { h: 'Requested / Dispatched / Received', f: (x) => { const c = S.trLine(t, x.l); return `${qn(c.qty)} / ${qn(c.dispatched)} / ${qn(c.received)}`; } }, { h: 'Qty terbuka', num: true, f: (x) => `<b>${qn(x.q)}</b>` },
      { h: 'Penyelesaian (Inventory PIC)', f: (x) => (canRes ? `<div class="nv44-resf" data-li="${x.i}" data-kd="${x.kd}"><select class="inp" id="nv44-ra-${x.i}-${x.kd}">${(x.kd === 'EXCESS' ? ['NOTED'] : ['ACCEPT', 'WRITE_OFF']).map((a) => `<option value="${a}">${esc(S.TR.RES[a])}</option>`).join('')}</select><input class="inp" type="number" id="nv44-rqq-${x.i}-${x.kd}" value="${x.q}" style="width:80px" aria-label="Qty"><input class="inp" id="nv44-rref-${x.i}-${x.kd}" placeholder="Ref NV-46 / berita acara"><input class="inp" id="nv44-rn-${x.i}-${x.kd}" placeholder="Hasil investigasi (wajib)"><button class="btn sm" data-a="n44res" data-p="${t.id}" data-li="${x.i}" data-kd="${x.kd}">Simpan</button></div>` : '<span class="tiny muted">Menunggu Inventory PIC</span>') },
    ], open) : '<p class="small muted" id="nv44-d-nodisc">Tidak ada selisih terbuka.</p>'}
      ${ctx.can('transfer.investigate') && t.status === 'DISCREPANCY' ? `<div class="row" style="gap:6px;margin-top:8px"><input class="inp" id="nv44-inv" placeholder="Catatan investigasi Inventory PIC"><button class="btn sm ghost" data-a="n44inv" data-p="${t.id}">Catat investigasi</button></div>` : ''}
      ${canExp ? `<div class="stack" style="margin-top:8px"><div class="row" style="gap:6px"><input class="inp" id="nv44-exp" placeholder="Penjelasan outlet"><button class="btn sm ghost" data-a="n44exp" data-p="${t.id}">Kirim penjelasan</button></div>${picker44(L, 'exp')}</div>` : ''}
      ${discEv.length ? `<ul class="nv44-discev" id="nv44-d-discev">${discEv.map((e) => `<li data-kind="${e.kind}"><b>${e.kind === 'RESOLUTION' ? 'Resolusi: ' + esc(KD[e.dkind] || e.dkind) + ' → ' + esc(S.TR.RES[e.action] || e.action) : e.kind === 'INVESTIGATION' ? 'Investigasi Inventory PIC' : 'Penjelasan outlet ' + esc(e.side || '')}</b> <span class="tiny muted">${U.datetime(e.ts)} · ${usr(e.by)}</span><div class="small">${e.kind === 'RESOLUTION' ? `${esc(S.itemName(s, e.item))} ${qn(e.qty)}${e.ref ? ' · ref ' + esc(e.ref) : ''} — ` : ''}${esc(e.note || '')}</div></li>`).join('')}</ul>` : ''}`;
    /* documents & audit */
    const photos = (t.events || []).filter((e) => e.photos && e.photos.length);
    const aud = s.audit.filter((a) => a.ref === t.id);
    const docs = `${photos.length ? `<div class="row" style="gap:10px;flex-wrap:wrap">${photos.map((e) => `<div class="tiny"><b>${esc(e.id)}</b> ${esc(e.kind)}<div class="row" style="gap:4px">${e.photos.map((p, i) => `<img class="nv53-thumb" src="${p}" alt="Bukti ${esc(e.kind)} ${i + 1}">`).join('')}</div></div>`).join('')}</div>` : '<p class="small muted">Tidak ada bukti foto (opsional untuk transfer normal).</p>'}
      ${ui.table([{ h: 'Waktu', f: (a) => U.datetime(a.ts) }, { h: 'Aktor', f: (a) => usr(a.user) + ` <span class="tiny muted">${esc(HAWK.ROLE_LABEL[a.role] || a.role || '')}</span>` }, { h: 'Aksi', f: (a) => `<span class="mono tiny">${esc(a.op)}</span>` }, { h: 'Detail', f: (a) => esc(a.detail || '') }], aud, { empty: 'Belum ada audit (record seed).' })}`;
    const body = `<div class="nv44-detail" id="nv44-detail" data-tr="${esc(t.id)}" data-st="${t.status}">
      <section id="nv44-d-info"><h4>1. Transfer Information</h4><div class="nv44-hgrid">${info.map(([a, b]) => `<div class="field"><label>${a}</label><div class="nv44-ro">${b}</div></div>`).join('')}</div>${exBox}${lines}${ctl.length ? `<div class="row" style="gap:6px;margin-top:8px">${ctl.join('')}</div>` : ''}${A.join('')}</section>
      <section id="nv44-d-journey"><h4>2. Transfer Journey</h4>${journey}</section>
      <section id="nv44-d-disc"><h4>3. Discrepancy & Resolution</h4>${disc}</section>
      <section id="nv44-d-docs"><h4>4. Documents & Audit Trail</h4>${docs}</section></div>`;
    ui.openModal(`Transfer ${esc(t.id)} ${trBadge(t.status)}`, body);
    if (sec) setTimeout(() => { const e = document.getElementById(sec === 'disp' ? 'nv44-disp' : 'nv44-recv'); if (e) e.scrollIntoView({ block: 'start' }); }, 60);
  }
  const dtv = (id) => { const v = (document.getElementById(id) || {}).value; return v ? v.length === 16 ? v + ':00' : v : null; };
  const reopen = (ctx, id) => () => setTimeout(() => n44detail(ctx, id), 0);
  V[44] = {
    render(ctx) {
      const { L } = ctx;
      const s = ctx.s;
      const cur = L.t || 'DASH';
      const f = n44f(L);
      const vis = n44vis(ctx, s);
      if (ctx.q && ctx.q.id && ctx.q.r !== L.lastR) { L.lastR = ctx.q.r; const id = ctx.q.id; setTimeout(() => n44detail(ctx, id), 30); }
      const base = n44filter(ctx, s, vis, f, false);
      const cnt = (k) => base.filter((t) => t.status === k).length;
      const reg = n44filter(ctx, s, vis, f, true).filter((t) => !S.TR.FINAL.includes(t.status));
      const hist = n44filter(ctx, s, vis, f, true).filter((t) => S.TR.FINAL.includes(t.status));
      const tabs = ui.tabs('t', [['DASH', 'Transfer Dashboard', vis.filter((t) => !S.TR.FINAL.includes(t.status)).length], ['FORM', 'Stock Transfer'], ['HIST', 'Transfer History', vis.filter((t) => S.TR.FINAL.includes(t.status)).length]], cur);
      let body = '';
      if (cur === 'DASH')
        body = `${n44filters(ctx, s, f, false)}<div class="nv40-cards nv44-cards" id="nv44-cards">${N44_CARDS.map(([k, l]) => `<button class="card nv40-card ${f.st === k ? 'on' : ''}" data-a="n44card" data-k="${k}" id="nv44-c-${k}"><span class="tiny muted">${l}</span><b class="nv40-cnum">${cnt(k)}</b><span class="tiny muted">dokumen</span></button>`).join('')}</div>
          <div class="card" id="nv44-register"><div class="card-head"><h3>Transfer Register</h3><span class="r tiny muted">${reg.length} dokumen aktif (termasuk Draft: ${reg.filter((t) => t.status === 'DRAFT').length}) · kartu Completed/Cancelled membuka Transfer History</span></div>${n44register(ctx, s, reg)}</div>`;
      else if (cur === 'FORM') body = n44form(ctx, s);
      else body = `${n44filters(ctx, s, f, true)}<div class="card" id="nv44-history"><div class="card-head"><h3>Transfer History</h3><span class="r tiny muted">${hist.length} dokumen</span></div>${n44history(ctx, s, hist)}</div>`;
      return `<div class="stack" id="nv44" data-cur="${cur}"><div class="alert info">${ui.icon('arrow', 16)}<span>Transfer otomatis dari rencana fulfillment MRF (surplus donor = on hand − reservasi − minimum) tetap berjalan. Transfer manual: Inventory PIC membuat & Submit & Confirm (tanpa approval terpisah) → Outlet Asal konfirmasi kirim → Outlet Tujuan konfirmasi terima → selisih diinvestigasi Inventory PIC. ${ui.intBadge('TO VERIFY')}</span></div>${tabs}${body}</div>`;
    },
    actions: {
      n44f(el, ctx) { n44f(ctx.L)[el.dataset.k] = el.value; ctx.rerender(); },
      n44reset(el, ctx) { ctx.L.f = null; ctx.rerender(); },
      n44card(el, ctx) { const f = n44f(ctx.L); const k = el.dataset.k; if (S.TR.FINAL.includes(k)) { ctx.L.t = 'HIST'; f.st = k; } else f.st = f.st === k ? '' : k; ctx.rerender(); },
      n44open(el, ctx) { n44detail(ctx, el.dataset.p, el.dataset.sec); },
      disp(el, ctx) { ctx.act('transfer.dispatch', { id: el.dataset.p, token: 'q-' + el.dataset.p + '-' + Date.now() }, (t) => `${t.id} dikirim — stok asal berkurang`); },
      recv(el, ctx) { ctx.act('transfer.receive', { id: el.dataset.p, token: 'q-' + el.dataset.p + '-' + Date.now() }, (t) => `${t.id} diterima${t.mrf ? ' — siap diserahkan ke ' + t.mrf : ''}`); },
      n44edit(el, ctx) {
        const t = st44().transfers.find((x) => x.id === el.dataset.p);
        if (!t) return;
        ctx.L.fm = { id: t.id, from: t.from, to: t.to, requiredDate: t.requiredDate || '', memo: t.memo || '', lines: t.lines.map((l) => ({ item: l.item, qty: String(l.qty) })), exr: '', exc: false };
        ctx.L.t = 'FORM';
        ui.closeModal();
        ctx.rerender();
      },
      n44ff(el, ctx) { const fm = ctx.L.fm; fm.from = el.value; if (fm.to === fm.from || !destOpts(ctx, st44(), fm.from).some((w) => w.id === fm.to)) fm.to = ''; fm.lines = fm.lines.map((l) => ({ item: '', qty: l.qty })); ctx.rerender(); },
      n44ft(el, ctx) { ctx.L.fm.to = el.value; ctx.rerender(); },
      n44rd(el, ctx) { ctx.L.fm.requiredDate = el.value; },
      n44memo(el, ctx) { ctx.L.fm.memo = el.value; },
      n44exr(el, ctx) { ctx.L.fm.exr = el.value; },
      n44exc(el, ctx) { ctx.L.fm.exc = el.checked; },
      n44li(el, ctx) { ctx.L.fm.lines[+el.dataset.i].item = el.value; ctx.L.fm.exc = false; ctx.rerender(); },
      n44lq(el, ctx) { ctx.L.fm.lines[+el.dataset.i].qty = el.value; ctx.L.fm.exc = false; ctx.rerender(); }, // IMP-10: konfirmasi exception diulang bila qty/item berubah
      n44ladd(el, ctx) { ctx.L.fm.lines.push({ item: '', qty: '' }); ctx.rerender(); },
      n44ldel(el, ctx) { ctx.L.fm.lines.splice(+el.dataset.i, 1); ctx.L.fm.exc = false; ctx.rerender(); },
      n44fnew(el, ctx) { ctx.L.fm = fmNew(ctx); ctx.rerender(); },
      n44draft(el, ctx) {
        const fm = ctx.L.fm;
        ctx.act('transfer.saveDraft', { id: fm.id || undefined, from: fm.from, to: fm.to, requiredDate: fm.requiredDate || null, memo: fm.memo, lines: fm.lines }, (t) => `${t.id} tersimpan sebagai Draft`, (t) => (fm.id = t.id));
      },
      n44confirm(el, ctx) {
        const fm = ctx.L.fm;
        const d = ctx.act('transfer.saveDraft', { id: fm.id || undefined, from: fm.from, to: fm.to, requiredDate: fm.requiredDate || null, memo: fm.memo, lines: fm.lines }, null, (t) => (fm.id = t.id));
        if (!d.ok) return;
        ctx.act('transfer.confirm', { id: fm.id, exception: { reason: fm.exr, confirm: !!fm.exc } }, (t) => `${t.id} dikonfirmasi — Ready to Transfer (stok asal direservasi)`, (t) => { ctx.L.fm = fmNew(ctx); ctx.L.t = 'DASH'; });
      },
      n44create(el, ctx) {
        const fm = ctx.L.fm;
        ctx.act('transfer.create', { from: fm.from, to: fm.to, requiredDate: fm.requiredDate || null, memo: fm.memo, lines: fm.lines }, (t) => `${t.id} diajukan — Ready to Transfer`, () => { ctx.L.fm = fmNew(ctx); ctx.L.t = 'DASH'; });
      },
      n44disp(el, ctx) {
        const t = st44().transfers.find((x) => x.id === el.dataset.p);
        const lines = t.lines.map((l, i) => ({ li: i, qty: (document.getElementById('nv44-dq-' + i) || {}).value || '' })).filter((x) => x.qty !== '');
        ctx.act('transfer.dispatch', { id: t.id, lines, shippedAt: dtv('nv44-dat'), note: ctx.val('nv44-dnote'), photos: ph44(ctx.L, 'disp'), token: ctx.L.tok }, (x) => `${x.id} dikirim — status ${TRS[x.status][0]}`, reopen(ctx, t.id));
      },
      n44recv(el, ctx) {
        const t = st44().transfers.find((x) => x.id === el.dataset.p);
        const g = (p, i) => (document.getElementById(p + i) || {});
        const lines = t.lines.map((l, i) => ({ li: i, received: g('nv44-rq-', i).value === undefined ? '' : g('nv44-rq-', i).value, damaged: +g('nv44-rd-', i).value || 0, excess: +g('nv44-rx-', i).value || 0, short: !!g('nv44-rs-', i).checked })).filter((x) => x.received !== '' || x.excess > 0 || x.short);
        ctx.act('transfer.receive', { id: t.id, lines, receivedAt: dtv('nv44-rat'), note: ctx.val('nv44-rnote'), photos: ph44(ctx.L, 'recv'), token: ctx.L.tok }, (x) => `${x.id} diterima — status ${TRS[x.status][0]}`, reopen(ctx, t.id));
      },
      n44res(el, ctx) {
        const li = +el.dataset.li, kd = el.dataset.kd, k = li + '-' + kd;
        ctx.act('transfer.resolve', { id: el.dataset.p, li, kind: kd, action: ctx.val('nv44-ra-' + k), qty: +ctx.val('nv44-rqq-' + k), ref: ctx.val('nv44-rref-' + k), note: ctx.val('nv44-rn-' + k) }, (x) => `Selisih diselesaikan — ${x.id} ${TRS[x.status][0]}`, reopen(ctx, el.dataset.p));
      },
      n44inv(el, ctx) { ctx.act('transfer.investigate', { id: el.dataset.p, note: ctx.val('nv44-inv') }, 'Catatan investigasi tersimpan', reopen(ctx, el.dataset.p)); },
      n44exp(el, ctx) { ctx.act('transfer.explain', { id: el.dataset.p, note: ctx.val('nv44-exp'), photos: ph44(ctx.L, 'exp') }, 'Penjelasan outlet tersimpan', reopen(ctx, el.dataset.p)); },
      n44cancel(el, ctx) { const id = el.dataset.p; ui.ask('Batalkan transfer ' + id, 'Alasan pembatalan (wajib)', (note) => ctx.act('transfer.cancel', { id, note }, (x) => `${x.id} dibatalkan — reservasi dilepas`), { danger: true, ok: 'Batalkan' }); },
      n44close(el, ctx) { const id = el.dataset.p; ui.ask('Tutup sisa kirim ' + id, 'Alasan menutup sisa (wajib)', (note) => ctx.act('transfer.closeRemaining', { id, note }, (x) => `Sisa kirim ${x.id} ditutup`, reopen(ctx, id)), { ok: 'Tutup sisa' }); },
      n44phSample(el, ctx) { const a = ph44(ctx.L, el.dataset.k); if (a.length < 3) a.push(SAMPLE44); phRef44(ctx.L, el.dataset.k); },
      n44phDel(el, ctx) { ph44(ctx.L, el.dataset.k).splice(+el.dataset.i, 1); phRef44(ctx.L, el.dataset.k); },
      n44phFile(el, ctx) { const f = el.files && el.files[0]; const k = el.dataset.k; if (!f || !/^image\//.test(f.type)) return ui.toast('Pilih file gambar', 'bad'); const r = new FileReader(); r.onload = () => { const a = ph44(ctx.L, k); if (a.length < 3) a.push(r.result); phRef44(ctx.L, k); }; r.readAsDataURL(f); },
    },
  };

  /* ---------- NV-45 Stock Issue, Usage & Return ---------- */
  V[45] = {
    render(ctx) {
      const { s, L } = ctx;
      const cur = L.t || 'MRF';
      const ready = s.mrfs.filter((m) => m.status === 'IN_FULFILLMENT' && ctx.inScope(m.branch)).map((m) => ({ m, f: S.mrfFulfillment(s, m) }));
      const whs = whsFor(ctx);
      const wh = L.wh || whs[0].id;
      const st = s.stock.filter((x) => x.wh === wh);
      let body = '';
      if (cur === 'MRF')
        body = `<div class="card">${ui.table(
          [
            { h: 'MRF', f: (r) => ui.id(r.m.id) },
            { h: 'Pemohon', f: (r) => esc(S.userName(s, r.m.requester)) + `<div class="tiny muted">${esc(S.orgName(s, r.m.branch))}</div>` },
            { h: 'Item', f: (r) => vh.mrfItems(s, r.m) },
            { h: 'Pemenuhan', f: (r) => vh.fulfillBar(s, r.m) },
            { h: 'Siap diserahkan', num: true, f: (r) => `<b>${r.f.ready - r.f.issued}</b>` },
            { h: 'Diserahkan', num: true, f: (r) => `${r.f.issued} / ${r.f.requested}` },
            { h: '', f: (r) => (r.f.ready - r.f.issued > 0 && ctx.can('mrf.issue') ? `<button class="btn sm" data-a="issue" data-p="${r.m.id}">Serahkan ${r.f.ready - r.f.issued}</button>` : `<span class="tiny muted">${r.f.ready - r.f.issued > 0 ? '' : 'menunggu transfer/pembelian'}</span>`) },
          ],
          ready,
          { empty: 'Tidak ada MRF dalam pemenuhan.' }
        )}<p class="tiny muted" style="margin:8px 0 0">Serah terima = <i>stock issue</i>: on hand & reservasi berkurang, ledger ISSUE ke cost center MRF, jurnal pemakaian <i>Dr Beban BHP (akun 7P) / Cr Persediaan</i>. Inilah saat biaya diakui — bukan saat PO atau penerimaan.</p></div>`;
      else
        body = `<div class="grid g-2-1"><div class="card"><h3>Stok ${esc(S.whName(s, wh))}</h3>${ui.table([{ h: 'Item', f: (x) => esc(S.itemName(s, x.item)) }, { h: 'On hand', num: true, f: (x) => x.onHand }, { h: 'Reservasi', num: true, f: (x) => x.reserved }, { h: 'Tersedia', num: true, f: (x) => `<b>${x.onHand - x.reserved}</b>` }], st)}</div>
          <div class="card" style="align-self:start"><h3>${cur === 'USE' ? 'Pemakaian langsung' : 'Retur ke gudang'}</h3><div class="stack"><div class="field"><label>Gudang</label>${whSel(ctx, 'wh', wh)}</div>
          <div class="field"><label>Item</label><select class="inp" id="iu-item">${(cur === 'USE' ? st.filter((x) => x.onHand - x.reserved > 0) : st).map((x) => `<option value="${x.item}">${esc(S.itemName(s, x.item))}</option>`).join('')}</select></div>
          <div class="field"><label>Qty</label><input class="inp" type="number" id="iu-qty" value="1" min="1"></div><div class="field"><label>Keterangan</label><input class="inp" id="iu-note" value="${cur === 'USE' ? 'Pemakaian harian treatment' : 'Sisa tidak terpakai dikembalikan'}"></div>
          <button class="btn block" data-a="${cur === 'USE' ? 'use' : 'ret'}" ${ctx.can(cur === 'USE' ? 'stock.issueDirect' : 'stock.return') ? '' : 'disabled'}>${cur === 'USE' ? 'Catat pemakaian' : 'Catat retur'}</button>
          <p class="tiny muted">${cur === 'USE' ? 'Pemakaian tanpa MRF hanya dari stok tersedia (tidak memakai reservasi MRF lain).' : 'Retur menambah stok & membalik beban 7P.'}</p></div></div></div>`;
      return `<div class="stack">${ui.tabs('t', [['MRF', 'Serah terima MRF', ready.filter((r) => r.f.ready > r.f.issued).length], ['USE', 'Pemakaian langsung'], ['RET', 'Retur']], cur)}${body}</div>`;
    },
    actions: {
      wh(el, ctx) {
        ctx.L.wh = el.value;
        ctx.rerender();
      },
      issue(el, ctx) {
        ctx.act('mrf.issue', { id: el.dataset.p }, (m) => { const f = S.mrfFulfillment(ctx.s, m); return `${m.id}: ${f.issued}/${f.requested} diserahkan${m.status === 'FULFILLED' ? ' — MRF terpenuhi' : ''}`; });
      },
      use(el, ctx) {
        ctx.act('stock.issueDirect', { wh: ctx.L.wh || whsFor(ctx)[0].id, item: ctx.val('iu-item'), qty: +ctx.val('iu-qty'), note: ctx.val('iu-note') }, 'Pemakaian dicatat — beban 7P bertambah');
      },
      ret(el, ctx) {
        ctx.act('stock.return', { wh: ctx.L.wh || whsFor(ctx)[0].id, item: ctx.val('iu-item'), qty: +ctx.val('iu-qty'), note: ctx.val('iu-note') }, 'Retur dicatat');
      },
    },
  };

  /* ---------- NV-46 Inventory Accuracy Center — alur lama (Gudang/Finance/BU Manager) ---------- */
  V[46] = {
    render(ctx) {
      const { s, L } = ctx;
      const all = (s.opnames || []).filter((o) => ctx.inScope(S.wh(s, o.wh).org));
      const ops = all.filter((o) => !o.v2); // dokumen Inventory Accuracy Center (v2) diproses di NV-46 baru, bukan alur lama
      const counting = ops.find((o) => o.status === 'COUNTING');
      const submitted = ops.filter((o) => o.status === 'SUBMITTED');
      const whs = whsFor(ctx);
      const startCard = `<div class="card"><h3>Mulai opname</h3>${ctx.can('opname.start') ? `<div class="row"><select class="inp" id="op-wh" style="max-width:260px">${whs.map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select><button class="btn" data-a="start">Mulai hitung</button></div><p class="tiny muted">Sistem mengambil snapshot saldo saat mulai. Penghitung tidak melihat qty sistem (blind count) — ditampilkan setelah diajukan.</p>` : '<p class="small muted">Opname dimulai oleh Gudang.</p>'}</div>`;
      const countCard = counting
        ? `<div class="card"><div class="card-head"><h3>${esc(counting.id)} · ${esc(S.whName(s, counting.wh))}</h3><span class="r">${ui.status(counting.status)}</span></div>${ui.table(
            [
              { h: 'Item', f: (l) => esc(S.itemName(s, l.item)) },
              { h: 'Bin', f: (l) => `<span class="mono tiny">${esc((S.stock(s, counting.wh, l.item) || {}).bin || '')}</span>` },
              { h: 'Qty fisik', num: true, f: (l, i) => `<input class="qty" type="number" min="0" id="op-c-${i}" value="${L['c' + i] !== undefined ? L['c' + i] : ''}" data-in="cnt" data-k="${i}" aria-label="Qty fisik">` },
            ],
            counting.lines
          )}<div class="field" style="margin-top:10px"><label>Penjelasan selisih (wajib bila ada selisih)</label><input class="inp" id="op-note" value="${esc(L.note || '')}" data-in="note"></div>
          <div class="row" style="justify-content:space-between;margin-top:10px"><button class="btn ghost sm" data-a="fill">Isi = qty sistem (demo)</button>${ctx.can('opname.submit') ? `<button class="btn" data-a="submit" data-p="${counting.id}">Ajukan hasil hitung</button>` : ''}</div></div>`
        : '';
      const review = submitted.map((o) => `<div class="card"><div class="card-head"><h3>${esc(o.id)} · ${esc(S.whName(s, o.wh))}</h3><span class="r">${ui.status(o.status)}</span></div>${ui.table(
        [
          { h: 'Item', f: (l) => esc(S.itemName(s, l.item)) },
          { h: 'Sistem', num: true, f: (l) => l.system },
          { h: 'Fisik', num: true, f: (l) => l.counted },
          { h: 'Selisih', num: true, f: (l) => { const d = l.counted - l.system; return d ? `<b class="${d < 0 ? 'bad-t' : 'ok-t'}">${d > 0 ? '+' : ''}${d}</b>` : '0'; } },
          { h: 'Nilai', num: true, f: (l) => U.rp((l.counted - l.system) * S.avgCost(s, l.item)) },
        ],
        o.lines,
        { rowCls: (l) => (l.counted !== l.system ? 'sel' : '') }
      )}<p class="small">Penjelasan: ${esc(o.note || '—')}</p><div class="row" style="justify-content:flex-end">${ctx.can('opname.approve') ? `<button class="btn ok" data-a="approve" data-p="${o.id}">Setujui penyesuaian</button>` : '<span class="badge warn">Menunggu Finance / BU Manager</span>'}</div></div>`).join('');
      const hist = ops.filter((o) => o.status === 'APPROVED');
      if (ctx.q.r && ctx.q.r !== L._r) { L._r = ctx.q.r; delete L.open; }
      const open = L.open !== undefined ? L.open : ctx.q.status === 'open'; // ?status=open dari NV-01 (NP-HAWK-FINANCE-NV01-001 D4)
      const pend = ops.filter((o) => ['COUNTING', 'SUBMITTED'].includes(o.status));
      const viewOnly = !['opname.start', 'opname.submit', 'opname.approve'].some((op) => ctx.can(op));
      const openCard = open ? `<div class="card" id="op-open"><div class="card-head"><h3>Opname belum selesai</h3><span class="r"><span class="badge gold">${pend.length} dokumen</span> <button class="link small" data-a="allOp">Tutup filter</button></span></div>${ui.table([{ h: 'Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Gudang', f: (o) => esc(S.whName(s, o.wh)) }, { h: 'Mulai', f: (o) => U.date(o.date) }, { h: 'Item', num: true, f: (o) => o.lines.length }, { h: 'Status', f: (o) => ui.status(o.status) }], pend, { empty: 'Tidak ada stock opname yang belum selesai di scope ini.' })}</div>` : '';
      return `<div class="stack">${viewOnly ? `<div class="alert info" id="op-viewonly">${ui.icon('alert', 16)}<span>Akses <b>lihat saja</b> untuk role Anda — memulai, mengajukan, dan menyetujui opname tetap oleh Gudang / Finance / BU Manager.</span></div>` : ''}${openCard}<div class="alert warn">${ui.icon('alert', 16)}<span>Penyesuaian stok <b>wajib disetujui</b> Finance atau BU Manager (pemisahan tugas dari penghitung). Setelah disetujui: ledger ADJUST + jurnal selisih persediaan (menunggu review di NV-51).</span></div>
        <div class="grid g2">${counting ? countCard : startCard}<div class="card"><h3>Riwayat opname</h3>${ui.table([{ h: 'Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Gudang', f: (o) => esc(S.whName(s, o.wh)) }, { h: 'Tanggal', f: (o) => U.date(o.date) }, { h: 'Selisih', num: true, f: (o) => o.lines.filter((l) => l.counted !== l.system).length }, { h: 'Status', f: (o) => ui.status(o.status) }], ops, { empty: 'Belum ada opname dalam sesi demo ini.' })}${hist.length ? '' : ''}</div></div>${review}</div>`;
    },
    actions: {
      allOp(el, ctx) {
        ctx.L.open = false;
        ctx.rerender();
      },
      start(el, ctx) {
        ctx.L.note = '';
        Object.keys(ctx.L).forEach((k) => /^c\d+$/.test(k) && delete ctx.L[k]);
        ctx.act('opname.start', { wh: ctx.val('op-wh') }, (o) => `${o.id} dimulai — hitung fisik setiap item`);
      },
      cnt(el, ctx) {
        ctx.L['c' + el.dataset.k] = el.value;
      },
      note(el, ctx) {
        ctx.L.note = el.value;
      },
      fill(el, ctx) {
        const o = (ctx.s.opnames || []).find((x) => x.status === 'COUNTING');
        o.lines.forEach((l, i) => (ctx.L['c' + i] = l.system));
        ctx.rerender();
      },
      submit(el, ctx) {
        const o = ctx.s.opnames.find((x) => x.id === el.dataset.p);
        const counts = o.lines.map((l, i) => ctx.val('op-c-' + i));
        ctx.act('opname.submit', { id: o.id, counts, note: ctx.val('op-note') }, (x) => `${x.id} diajukan untuk persetujuan`);
      },
      approve(el, ctx) {
        ctx.act('opname.approve', { id: el.dataset.p }, 'Penyesuaian diposting — jurnal selisih menunggu review');
      },
    },
  };
})();

/* ======================================================================
   NV-40 Inventory Control Center — Inventory & Asset PIC (role ASSET). NP-HAWK-FINANCE-NV40-001, keputusan D1–D16
   (Aji, 2026-12-10 12:01 WITA). 6 tab dalam satu halaman. Tab 1/3/5/6 dibangun dari data DEMO yang sudah ada;
   Tab 2 (Stock Usage) & Tab 4 (Min & Max Setting) = NV-40 Addendum 001 (Aji, 2026-12-14, AD1–AD10): formula & parameter disetujui.
   Stock Order Tracking read-only: rantai MRF (PR) → PO (mrfRefs per alokasi) → GRN (terima fisik) → posting ledger.
   Tidak ada transaksi, approval, atau perubahan data dari layar ini.
   NP-HAWK-FINANCE-INVENTORY-ASSET-STANDARDIZATION-001 S1 (Aji, 17 Des 2026): satu implementasi untuk SEMUA role ber-akses NV-40
   (read-only, data = scope topbar/cabang masing-masing). Create/Edit Product, Min & Max, alasan usage tetap hanya role yang
   diizinkan contract (ASSET) — tombol disembunyikan via ctx.can dan engine menolak (FORBIDDEN).
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const qj = (o) => esc(JSON.stringify(o));
  /* STANDARDIZATION-001: penanda role di header layar Inventory & Asset bersama (NV-40/46/53) */
  HAWK.fixedScopeSel = (ctx) => `<div class="field"><label>Business Unit</label><select class="inp" id="inv-bu-fixed" disabled aria-label="Business Unit"><option>${esc(S.orgName(ctx.s, ctx.scope.bu) || ctx.scope.bu)}</option></select></div>
      <div class="field"><label>Outlet</label><select class="inp" id="inv-br-fixed" disabled aria-label="Outlet"><option>${esc(S.orgName(ctx.s, ctx.scope.branch) || ctx.scope.branch)}</option></select></div>`;
  HAWK.roleBadge = (ctx) => `<span class="badge gold" id="inv-rolebadge">${ctx.role === 'ASSET' ? 'Inventory &amp; Asset PIC' : esc(HAWK.ROLE_LABEL[ctx.role] || ctx.role) + ' · read-only'}</span>`;

  const TABS = { REG: 'Product Register', MOV: 'Stock Movement & Availability', USE: 'Stock Usage', LED: 'Stock Ledger', MM: 'Min & Max Setting', ITEM: 'Item Details', ORD: 'Stock Order Tracking' };
  const LT = { RECEIPT: 'Penerimaan', ISSUE: 'Pemakaian', TRANSFER_OUT: 'Transfer keluar', TRANSFER_IN: 'Transfer masuk', ADJUST: 'Penyesuaian', RETURN: 'Retur' };
  /* D7: label referensi → state dokumen yang ada (bukan status workflow baru) */
  const OST = {
    NO_PR: { l: 'No PR', cls: 'bad', d: 'SOH ≤ Min dan belum ada PR/PO aktif' },
    PENDING_APPROVAL: { l: 'Pending Approval', cls: 'warn', d: 'MRF diajukan (SUBMITTED/ESCALATED), menunggu approval' },
    PENDING_PO: { l: 'Pending PO', cls: 'warn', d: 'MRF disetujui, alokasi PURCHASE belum dibuatkan PO' },
    PO_CREATED: { l: 'PO Created', cls: 'info', d: 'PO DRAFT / PENDING_APPROVAL / APPROVED' },
    ON_DELIVERY: { l: 'On Delivery', cls: 'info', d: 'PO SENT ke vendor (bukan konfirmasi kurir); ETA = tanggal janji vendor' },
    PARTIAL_RECEIVED: { l: 'Partial Received', cls: 'gold', d: 'Sebagian qty PO sudah diterima' },
    RECEIVED: { l: 'Received', cls: 'gold', d: 'Barang diterima fisik (GRN), belum diposting ke stok' },
    STOCK_UPDATED: { l: 'Stock Updated', cls: 'ok', d: 'GRN diposting ke ledger (RECEIPT) — order selesai' },
    NONE: { l: 'Tidak ada order', cls: '', d: 'Stok di atas Min, tanpa PR/PO aktif' },
  };
  const STAGE = ['PENDING_APPROVAL', 'PENDING_PO', 'PO_CREATED', 'ON_DELIVERY', 'PARTIAL_RECEIVED', 'RECEIVED']; // urutan "paling awal terbuka" (D8)
  const CARDS = ['NO_PR', 'PENDING_APPROVAL', 'PENDING_PO', 'PO_CREATED', 'ON_DELIVERY', 'PARTIAL_RECEIVED'];
  const PR_ST = { SUBMITTED: 'Pending Approval', ESCALATED: 'Pending Approval (eskalasi)', REVISION: 'Returned', REJECTED: 'Rejected', CANCELLED: 'Cancelled', APPROVED: 'Approved', IN_FULFILLMENT: 'Approved · fulfillment', FULFILLED: 'Closed (fulfilled)', DRAFT: 'Draft' };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir' };
  const PAGE_SIZES = [10, 25, 50];
  const dash = '<span class="muted">—</span>';
  const num = (v) => (v === null || v === undefined ? dash : U.num ? U.num(v) : String(v));

  /* ---------- tracking model (D3, D5, D6, D11) ---------- */
  function poLineInfo(s, po, line) {
    const grns = s.grns.filter((g) => g.po === po.id).map((g) => {
      const gl = (g.lines || []).find((l) => l.item === line.item);
      return gl ? { id: g.id, status: g.status, date: g.date, received: gl.received, accepted: gl.accepted !== undefined ? gl.accepted : gl.received - (gl.damaged || 0), damaged: gl.damaged || 0, posted: g.status !== 'RECEIVED' } : null;
    }).filter(Boolean);
    const unposted = U.sum(grns.filter((g) => !g.posted), (g) => g.accepted);
    const outstanding = Math.max(0, line.qty - line.received); // per baris PO, tidak di-net lintas PO (D11)
    let stage;
    if (['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(po.status)) stage = 'PO_CREATED';
    else if (unposted > 0) stage = outstanding - unposted > 0 ? 'PARTIAL_RECEIVED' : 'RECEIVED';
    else if (po.status === 'PARTIAL' || (line.received > 0 && outstanding > 0)) stage = 'PARTIAL_RECEIVED';
    else if (po.status === 'SENT') stage = 'ON_DELIVERY';
    else stage = 'STOCK_UPDATED'; // RECEIVED dan semua GRN sudah diposting
    const bills = s.bills.filter((b) => b.po === po.id).map((b) => b.id);
    return { po: po.id, status: po.status, date: po.date, eta: po.promised || null, emergency: !!po.emergency, ordered: line.qty, received: line.received, rejected: line.rejected || 0, outstanding, unposted, grns, bills, mrfRefs: line.mrfRefs || [], stage, active: stage !== 'STOCK_UPDATED' };
  }

  function track(ctx) {
    const { s } = ctx;
    const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => w.id);
    /* baris = stok gudang×item; ditambah kombinasi yang hanya muncul di MRF/PO (tanpa saldo) agar order tidak hilang */
    const base = s.stock.filter((x) => whs.includes(x.wh));
    const have = new Set(base.map((x) => x.wh + '|' + x.item));
    const extra = [];
    const addKey = (wh, item) => { const k = wh + '|' + item; if (!whs.includes(wh) || have.has(k)) return; have.add(k); extra.push({ wh, item, onHand: null, reserved: null, min: null, max: null, bin: null, noStock: true }); };
    s.mrfs.forEach((m) => m.status !== 'DRAFT' && m.lines.forEach((l) => addKey(m.wh, l.item)));
    s.pos.forEach((po) => po.lines.forEach((l) => addKey(po.deliverTo, l.item)));
    return base.concat(extra).map((x) => {
      const prs = [];
      s.mrfs.forEach((m) => {
        if (m.wh !== x.wh || m.status === 'DRAFT') return;
        m.lines.forEach((l, li) => {
          if (l.item !== x.item) return;
          const purch = (l.alloc || []).filter((a) => a.path === 'PURCHASE');
          const pre = ['SUBMITTED', 'ESCALATED', 'REVISION', 'REJECTED', 'CANCELLED', 'APPROVED'].includes(m.status) && !purch.length;
          if (!pre && !purch.length) return; // dipenuhi lokal / transfer → bukan pengadaan
          const qty = pre ? l.qty : U.sum(purch, (a) => a.qty);
          const ordered = U.sum(purch.filter((a) => a.ref), (a) => a.qty);
          const stage = ['SUBMITTED', 'ESCALATED'].includes(m.status) ? 'PENDING_APPROVAL' : m.status === 'IN_FULFILLMENT' && qty - ordered > 0 ? 'PENDING_PO' : null;
          prs.push({ id: m.id, li, status: m.status, label: PR_ST[m.status] || m.status, date: m.date, qty, ordered: pre ? null : ordered, notOrdered: pre ? null : qty - ordered, pos: U.uniq(purch.filter((a) => a.ref).map((a) => a.ref)), stage, active: !!stage || (m.status === 'IN_FULFILLMENT' && ordered > 0) });
        });
      });
      const pos = [];
      s.pos.forEach((po) => po.deliverTo === x.wh && po.lines.forEach((l) => l.item === x.item && pos.push(poLineInfo(s, po, l))));
      const stages = prs.filter((p) => p.stage).map((p) => p.stage).concat(pos.filter((p) => p.active).map((p) => p.stage));
      const stockSt = S.stockStatus(x);
      let st = STAGE.find((k) => stages.includes(k));
      if (!st) st = ['LOW', 'OUT', 'NEG'].includes(stockSt) ? 'NO_PR' : pos.length ? 'STOCK_UPDATED' : 'NONE';
      const actPr = prs.filter((p) => p.active);
      const actPo = pos.filter((p) => p.active);
      const w = S.wh(s, x.wh);
      return {
        noStock: !!x.noStock, key: x.wh + '|' + x.item, x, wh: x.wh, item: x.item, it: S.item(s, x.item), org: w.org, outlet: w.name, stockSt, st, extra: Math.max(0, new Set(stages).size - 1), prs, pos, actPr, actPo,
        qtyPr: actPr.length ? U.sum(actPr, (p) => p.qty) : null,
        qtyPo: actPo.length ? U.sum(actPo, (p) => p.ordered) : null,
        received: actPo.length ? U.sum(actPo, (p) => p.received) : null,
        outstanding: actPo.length ? U.sum(actPo, (p) => p.outstanding) : null,
        dates: prs.map((p) => p.date).concat(pos.map((p) => p.date)).filter(Boolean),
      };
    });
  }

  /* ---------- helpers ---------- */
  const badge = (k) => `<span class="badge ${OST[k].cls} nv40-ost" data-ost="${k}" title="${esc(OST[k].d)}">${OST[k].l}</span>`;
  const sbadge = (k) => { const m = S.STOCK_STATUS[k]; return `<span class="badge ${k === 'LOW' ? 'bad' : m.cls} nv40-sst" data-sst="${k}">${m.label}</span>`; };
  const refSum = (ids) => (ids.length ? `<span class="mono small">${esc(ids[0])}</span>${ids.length > 1 ? ` <span class="badge">+${ids.length - 1}</span>` : ''}` : dash);
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    const t = String(s.meta.demoDate).slice(0, 7);
    const [y, m] = t.split('-').map(Number);
    const ym = (k) => { const dt = new Date(Date.UTC(y, m - 1 - k, 1)); return dt.toISOString().slice(0, 7); };
    const dd = String(d || '').slice(0, 7);
    if (per === 'MTD') return dd === t;
    if (per === 'PREV') return dd === ym(1);
    if (per === 'L3M') return dd >= ym(2) && dd <= t;
    return true;
  };
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { from: (pg - 1) * ps, ps, html: (shown) => `<div class="row nv2-pager nv40-pager" id="nv40-pager"><span class="tiny muted" id="nv40-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv40-ps">Baris</label><select class="inp sm" id="nv40-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === ps ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny" id="nv40-page">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>` };
  }
  const sel = (id, ch, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="${ch}">${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  function scopeSel(ctx) {
    const { s, user } = ctx;
    if (ctx.scope.fixed) return HAWK.fixedScopeSel(ctx); // STANDARDIZATION-001: Staff/Supervisor terkunci ke cabangnya
    const myBus = S.bus(s).filter((b) => (user.scope || []).some((x) => x === b.id || S.buOf(s, x) === b.id));
    const bu = myBus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
    const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
    const br = outlets.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';
    return `<div class="field"><label for="nv40-bu">Business Unit</label><select class="inp" id="nv40-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv40-br">Outlet</label><select class="inp" id="nv40-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
  }
  const searchBar = (ph, v) => `<div class="nv2-search nv40-search"><input class="inp" id="nv40-q" type="search" value="${esc(v || '')}" placeholder="${esc(ph)}" aria-label="Cari" data-ch="q"><button class="btn sm ghost" data-a="reset" id="nv40-reset">↺ Reset Filter</button></div>`;
  const exportBar = (rows) => `<div class="row nv40-exp"><span class="tiny muted">Export mengikuti tab, filter & scope aktif.</span><button class="btn sm" data-a="export" id="nv40-export" ${rows ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;
  const matchQ = (q, ...vals) => !q || vals.some((v) => String(v || '').toLowerCase().includes(q));

  /* ---------- per-tab data (dipakai render & export) ---------- */
  function movRows(ctx, rows) {
    const L = ctx.L;
    const q = String(L.m_q || '').trim().toLowerCase();
    return rows.filter((r) => !r.noStock && (!L.m_wh || r.wh === L.m_wh) && (!L.m_cat || r.it.cat === L.m_cat) && (!L.m_st || r.stockSt === L.m_st) && (!L.m_ost || r.st === L.m_ost) && matchQ(q, r.it.name, r.it.barcode, r.it.id));
  }
  function ordRows(ctx, rows) {
    const L = ctx.L;
    const s = ctx.s;
    const q = String(L.o_q || '').trim().toLowerCase();
    return rows.filter((r) => {
      if (L.o_key && r.key !== L.o_key) return false;
      if (L.o_cat && r.it.cat !== L.o_cat) return false;
      if (L.o_st && r.stockSt !== L.o_st) return false;
      if (L.o_ost && r.st !== L.o_ost) return false;
      if (L.o_per && !(r.dates.some((d) => inPeriod(s, L.o_per, d)) || r.actPr.length || r.actPo.length)) return false; // D10: outstanding periode lalu tetap tampil
      return matchQ(q, r.it.name, r.it.barcode, r.it.id, ...r.prs.map((p) => p.id), ...r.pos.map((p) => p.po));
    });
  }
  function ledRows(ctx) {
    const { s, L } = ctx;
    const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => w.id);
    const all = s.ledger.filter((l) => whs.includes(l.wh)).slice().sort((a, b) => String(a.ts).localeCompare(String(b.ts)) || String(a.id).localeCompare(String(b.id)));
    /* D12: saldo awal (turunan) = SOH sekarang − Σ mutasi; saldo berjalan per gudang×item */
    const bal = {};
    const open = {};
    all.forEach((l) => { const k = l.wh + '|' + l.item; open[k] = (open[k] || 0) + l.qty; });
    Object.keys(open).forEach((k) => { const [w, i] = k.split('|'); const r = S.stock(s, w, i); open[k] = (r ? r.onHand : 0) - open[k]; bal[k] = open[k]; });
    const rows = all.map((l) => { const k = l.wh + '|' + l.item; bal[k] += l.qty; return { l, k, bal: bal[k], open: open[k] }; });
    const q = String(L.l_q || '').trim().toLowerCase();
    return rows.filter((r) => (!L.l_wh || r.l.wh === L.l_wh) && (!L.l_item || r.l.item === L.l_item) && (!L.l_type || r.l.type === L.l_type) && matchQ(q, r.l.ref, r.l.id, S.itemName(s, r.l.item)));
  }

  /* ---------- NV-40 Addendum 001: Tab 2 Stock Usage & Tab 4 Min & Max Setting (AD1–AD10) ---------- */
  const USE_ST = S.INVU.USE_ST;
  const UST_CLS = { NORMAL: 'ok', ABNORMAL: 'bad', NO_OPNAME: '', NO_DATA: '' };
  const MM_ST = { BELOW: ['Di bawah rekomendasi', 'warn'], ABOVE: ['Di atas rekomendasi', 'info'], MATCH: ['Sesuai rekomendasi', 'ok'], NO_DATA: ['Belum ada rekomendasi', ''] };
  const f1 = (v, d = 2) => (v === null || v === undefined ? dash : (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('id-ID'));
  const seasonB = (k) => `<span class="badge ${k === 'HIGH' ? 'gold' : ''} nv40-season" data-season="${k}">${k === 'HIGH' ? 'High' : 'Low'}</span>`;
  const stockBase = (ctx) => { const whs = ctx.s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => w.id); return ctx.s.stock.filter((x) => whs.includes(x.wh)); };
  function usePeriods(s) {
    const cur = String(s.meta.demoDate).slice(0, 7);
    const ms = new Set([cur]);
    s.ledger.forEach((l) => ms.add(String(l.ts).slice(0, 7)));
    (s.opnames || []).forEach((o) => o.cutoff && ms.add(String(o.cutoff).slice(0, 7)));
    for (let k = 1; k <= 2; k++) { const [y, m] = cur.split('-').map(Number); ms.add(new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7)); }
    return [...ms].filter((m) => m <= cur).sort().reverse();
  }
  function useRows(ctx) {
    const { s, L } = ctx;
    const per = usePeriods(s).includes(L.u_per) ? L.u_per : String(s.meta.demoDate).slice(0, 7);
    const q = String(L.u_q || '').trim().toLowerCase();
    return stockBase(ctx).map((x) => ({ x, it: S.item(s, x.item), outlet: S.whName(s, x.wh), u: S.usageRow(s, x.wh, x.item, per) }))
      .filter((r) => (!L.u_wh || r.x.wh === L.u_wh) && (!L.u_cat || r.it.cat === L.u_cat) && (!L.u_st || r.u.st === L.u_st) && matchQ(q, r.it.name, r.it.barcode, r.it.id));
  }
  function mmRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.n_q || '').trim().toLowerCase();
    return stockBase(ctx).map((x) => {
      const rec = S.minMaxRec(s, x.wh, x.item);
      const st = rec.min === null ? 'NO_DATA' : x.min === rec.min && x.max === rec.max ? 'MATCH' : x.min < rec.min ? 'BELOW' : 'ABOVE';
      const last = (s.minMaxHistory || []).filter((h) => h.wh === x.wh && h.item === x.item).slice(-1)[0] || null;
      return { x, it: S.item(s, x.item), outlet: S.whName(s, x.wh), rec, st, last };
    }).filter((r) => (!L.n_wh || r.x.wh === L.n_wh) && (!L.n_cat || r.it.cat === L.n_cat) && (!L.n_st || r.st === L.n_st) && matchQ(q, r.it.name, r.it.barcode, r.it.id));
  }
  const cfgNote = (s) => { const c = S.invCfg(s); return `Parameter (Addendum NV-40, AD6): ADU maks. ${c.aduWindow} hari, pembagi = hari periode data (histori < ${c.aduMinDays} hari = indikatif), Safety Stock ${c.safetyDays} hari, Target Stock ${c.targetDays} hari, Abnormal |Variance %| > ${c.abnormalPct}%, High Season ${c.highMonths.map((m) => vhMonth(m)).join('–')} × ${String(c.highFactor).replace('.', ',')}, Low Season × ${c.lowFactor}.`; };
  const vhMonth = (m) => ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][m - 1];
  /* ---------- Tab 1 Product Register (NP-HAWK-FINANCE-NV40-PRODUCT-REGISTER-001 + READINESS-ADDENDUM-001 Kelompok 1) ----------
     Membaca & menulis Product Master yang sama (s.items — satu master, tanpa duplikat) lewat item.create / item.update (P2, role ASSET, P3).
     Item lama tanpa status / satuan beli / spec / foto = Not available (tidak dikarang, P1). Inactive tidak dapat dipakai di MRF/PO baru (P7);
     Purchase Unit + Conversion hanya informasi — PO/GRN tetap satuan inventory (P8). */
  const P_NA = (t) => `<span class="muted tiny nv40-pna" ${t ? `title="${esc(t)}"` : ''}>Not available</span>`;
  const P_BLK = (t) => `<span class="badge nv40-pblk" title="${esc(t)}">BLOCKED</span>`;
  const P_ST = { ACTIVE: ['Active', 'ok'], INACTIVE: ['Inactive', ''] };
  const pStatus = (it) => (it.status ? `<span class="badge ${P_ST[it.status][1]} nv40-pst" data-st="${it.status}">${P_ST[it.status][0]}</span>` : P_NA('Status belum diisi untuk item lama — isi lewat Edit'));
  const pConv = (it) => (it.purchaseUnit && it.conv ? `1 ${esc(it.purchaseUnit)} = ${it.conv} ${esc(it.unit)}` : P_NA());
  const pStKey = (it) => it.status || 'NA';
  function regRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.p_q || '').trim().toLowerCase();
    return s.items.filter((it) => (!L.p_cat || it.cat === L.p_cat) && (!L.p_st || pStKey(it) === L.p_st) && matchQ(q, it.id, it.barcode, it.name)).slice().sort((a, b) => a.id.localeCompare(b.id));
  }
  function regBody(ctx, cats) {
    const { s, L } = ctx;
    const list = regRows(ctx);
    const pg = pager(L, 'REG', list.length);
    const page = list.slice(pg.from, pg.from + pg.ps);
    const n = (k) => s.items.filter((it) => pStKey(it) === k).length;
    const na = n('NA');
    const card = (k, l, v, u) => `<div class="card nv46-vcard nv40-pcard" data-k="${k}"><span class="tiny muted">${esc(l)}</span><b>${v}</b><span class="tiny muted">${u}</span></div>`;
    const cards = `<div class="nv46-cards3" id="nv40-pcards">${card('ALL', 'Registered Products', s.items.length, 'item di Product Master')}${card('ACTIVE', 'Active Products', n('ACTIVE'), na ? `${na} item status belum diisi` : 'status Active')}${card('INACTIVE', 'Inactive Products', n('INACTIVE'), 'tidak dapat dipakai di MRF / PO baru')}</div>`;
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${sel('nv40-p-cat', 'p_cat', 'Item Category', 'Semua kategori', cats, L.p_cat)}${sel('nv40-p-st', 'p_st', 'Status', 'Semua status', [['ACTIVE', 'Active'], ['INACTIVE', 'Inactive'], ['NA', 'Status belum diisi']], L.p_st)}</div>${searchBar('Cari kode / barcode / nama item', L.p_q)}</div>`;
    const t = ui.table([
      { h: 'Item Code', f: (it) => `<span class="mono small">${esc(it.id)}</span>` },
      { h: 'Barcode', f: (it) => (it.barcode ? `<span class="mono small">${esc(it.barcode)}</span>` : P_NA()) },
      { h: 'Item Name', f: (it) => `<b>${esc(it.name)}</b>` },
      { h: 'Item Category', f: (it) => esc(it.cat || '—') },
      { h: 'Inventory Unit', f: (it) => esc(it.unit || '—') },
      { h: 'Purchase Unit', f: (it) => (it.purchaseUnit ? esc(it.purchaseUnit) : P_NA()) },
      { h: 'Conversion Qty', f: (it) => (it.purchaseUnit && it.conv ? `<span class="nv40-pconv">${it.conv}</span>` : P_NA()) },
      { h: 'Status', f: (it) => pStatus(it) },
      { h: 'Aksi', f: (it) => `<div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm ghost nv40-pdet" data-a="pdet" data-p="${esc(it.id)}">Detail</button>${ctx.can('item.update') ? `<button class="btn sm ghost nv40-pedit" data-a="pedit" data-p="${esc(it.id)}">Edit</button>` : ''}</div>` },
    ], page, { rowCls: () => 'nv40-prow', rowAttr: (it) => `data-item="${esc(it.id)}"`, empty: 'Tidak ada produk yang sesuai filter.' });
    return `${cards}<div class="row nv40-pacts" style="margin:10px 0;gap:10px;align-items:center">${ctx.can('item.create') ? `<button class="btn" data-a="pnew" id="nv40-p-new">+ Register New Product</button>` : ''}<span class="tiny muted">Registrasi &amp; edit tersimpan ke Product Master (item.create / item.update ${ui.intBadge ? ui.intBadge('NEW INTEGRATION REQUIRED') : ''}) dengan audit trail. Conversion Qty = informasi; PO &amp; GRN tetap memakai Inventory Unit.</span></div>${filt}
      <div class="card" id="nv40-body">${t}${pg.html(page.length)}<p class="tiny muted" style="margin:8px 0 0" id="nv40-p-note">Sumber: Product Master (satu master untuk MRF, PO, gudang &amp; NV-40 — tidak ada master duplikat). Field yang belum diisi pada item lama tampil Not available (bukan nol / bukan dikarang). Item Inactive tidak dapat dipakai di MRF / PO baru; dokumen yang sudah berjalan tetap lanjut.</p>${exportBar(list.length)}</div>`;
  }
  function prodDetail(ctx, id) {
    const s = ctx.s;
    const it = S.item(s, id);
    if (!it) return ui.toast('Produk tidak ditemukan', 'bad');
    const sup = it.supplier ? (s.suppliers.find((x) => x.id === it.supplier) || {}).name || it.supplier : '';
    const nStock = s.stock.filter((x) => x.item === it.id).length;
    const ph = (it.photos || []).length ? `<span class="nv40-pphotos">${it.photos.map((p, i) => `<img src="${p}" alt="Foto produk ${i + 1}" style="height:56px;border-radius:6px;margin-right:4px">`).join('')}</span>` : P_NA();
    const kv = [['Item Code', `<span class="mono">${esc(it.id)}</span>`], ['Barcode', it.barcode ? `<span class="mono">${esc(it.barcode)}</span>` : P_NA()], ['Item Name', esc(it.name)], ['Item Category', esc(it.cat || '—')], ['Inventory Unit', esc(it.unit || '—')], ['Purchase Unit', it.purchaseUnit ? esc(it.purchaseUnit) : P_NA()], ['Conversion Qty', pConv(it)], ['Specification', it.spec ? esc(it.spec) : P_NA()], ['Product Photo', ph], ['Status', pStatus(it)],
      ['Kategori 7P', esc(it.p || '—')], ['Rutin', it.routine ? 'Ya' : 'Tidak'], ['Supplier utama', esc(sup || '—')], ['Harga standar (master)', it.price ? U.rp(it.price) : '—'], ['Saldo di gudang', `${nStock} lokasi`]];
    const hist = (it.history || []).length ? `<h4 style="margin:12px 0 6px">Riwayat perubahan</h4>${ui.table([{ h: 'Waktu', f: (h) => U.datetime(h.ts) }, { h: 'Oleh', f: (h) => esc(S.userName(s, h.by)) }, { h: 'Perubahan', f: (h) => esc(h.event) }, { h: 'Alasan', f: (h) => (h.reason ? esc(h.reason) : '<span class="muted">—</span>') }], it.history, { rowCls: () => 'nv40-phist' })}` : '<p class="tiny muted" id="nv40-p-nohist">Belum ada perubahan tercatat (item dari data awal).</p>';
    ui.openModal('Product Details · ' + esc(it.name), `<div id="nv40-pdetail" data-item="${esc(it.id)}"><dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>${hist}</div>`,
      `<button class="btn ghost" data-close-modal>Tutup</button><button class="btn ghost" data-a="pToItem" data-p="${esc(it.id)}" id="nv40-p-toitem">Lihat Item Details</button>${ctx.can('item.update') ? `<button class="btn" data-a="pedit" data-p="${esc(it.id)}" id="nv40-p-edit">Edit</button>` : ''}`);
  }
  const pPhotos = (L) => `<div id="nv40-pf-photos" class="row" style="gap:6px;flex-wrap:wrap">${(L.pph || []).map((p, i) => `<span class="nv53-phi"><img src="${p}" alt="Foto ${i + 1}" style="height:56px"><button class="btn sm ghost" data-a="pPhDel" data-i="${i}" aria-label="Hapus foto">✕</button></span>`).join('')}${(L.pph || []).length < 3 ? `<label class="btn sm ghost">📷 Tambah foto<input type="file" accept="image/*" id="nv40-pf-photo" data-ch="pPhFile" hidden></label>` : ''}<span class="tiny muted">Gambar asli, maks 3 (DEMO: disimpan di state browser).</span></div>`;
  function prodForm(ctx, id) {
    const { s, L } = ctx;
    const it = id ? S.item(s, id) : null;
    if (id && !it) return ui.toast('Produk tidak ditemukan', 'bad');
    L.pph = it && it.photos ? it.photos.slice() : [];
    const cats = U.uniq(s.items.map((i) => i.cat)).filter(Boolean);
    const units = U.uniq(s.items.map((i) => i.unit)).filter(Boolean);
    const p7 = U.uniq(s.items.map((i) => i.p)).filter(Boolean);
    const locked = it && S.itemUsed(s, it.id);
    const f = (lid, label, input, hint) => `<div class="field"><label for="${lid}">${label}</label>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
    const inp = (lid, v, extra) => `<input class="inp" id="${lid}" value="${esc(v === undefined || v === null ? '' : v)}" ${extra || ''}>`;
    const dl = (lid, list) => `<datalist id="${lid}">${list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
    const body = `<div id="nv40-pform" data-mode="${it ? 'EDIT' : 'NEW'}"><p class="tiny muted" id="nv40-pform-note">Disimpan ke Product Master yang sama (tanpa master duplikat). Item Code permanen; nama + kategori dan barcode harus unik.</p>
      <div class="grid g2">${f('nv40-pf-code', 'Item Code', `<div class="row" style="gap:6px">${inp('nv40-pf-code', it ? it.id : '', it ? 'disabled' : 'placeholder="mis. BHP-009" style="text-transform:uppercase;flex:1"')}${it ? '' : '<button type="button" class="btn sm ghost" data-a="pSug" id="nv40-pf-sug">Usulkan kode</button>'}</div>`, it ? 'Kode tidak dapat diubah' : '<span id="nv40-pf-sughint">Manual: huruf besar, angka, tanda - (2–20 karakter). "Usulkan kode" memakai prefix yang sudah ada di kategori yang sama.</span>')}
      ${f('nv40-pf-bar', 'Barcode', `<div class="row" style="gap:6px">${inp('nv40-pf-bar', it && it.barcode, 'inputmode="numeric" placeholder="opsional, 8–14 digit" style="flex:1"')}<button type="button" class="btn sm ghost" data-a="pBar" id="nv40-pf-genbar">Buat barcode internal</button></div>`, 'Unik. Barcode pabrik diutamakan; barcode internal = EAN-13 prefix 20 (khusus internal), hanya bila barcode pabrik tidak ada')}
      ${f('nv40-pf-name', 'Item Name', inp('nv40-pf-name', it && it.name))}
      ${f('nv40-pf-cat', 'Item Category', inp('nv40-pf-cat', it && it.cat, 'list="nv40-pf-cats"') + dl('nv40-pf-cats', cats))}
      ${f('nv40-pf-unit', 'Inventory Unit', inp('nv40-pf-unit', it && it.unit, `list="nv40-pf-units" data-ch="pUnitChk" ${locked ? 'disabled' : ''}`) + dl('nv40-pf-units', units), locked ? 'Terkunci: item sudah punya stok / ledger / MRF / PO' : '<span id="nv40-pf-unitwarn-unit" class="warn-t"></span>')}
      ${f('nv40-pf-punit', 'Purchase Unit', inp('nv40-pf-punit', it && it.purchaseUnit, 'list="nv40-pf-units" data-ch="pUnitChk" placeholder="opsional, mis. karton"'), '<span id="nv40-pf-unitwarn-punit" class="warn-t"></span>')}
      ${f('nv40-pf-conv', 'Conversion Qty', inp('nv40-pf-conv', it && it.conv, 'inputmode="decimal" placeholder="1 satuan beli = … satuan inventory"'), 'Wajib bila Purchase Unit diisi; &gt; 0, maks. 2 angka desimal (mis. 0.25). Informasi saja — PO &amp; GRN tetap satuan inventory')}
      ${f('nv40-pf-status', 'Status', `<select class="inp" id="nv40-pf-status">${it && !it.status ? '<option value="">— belum diisi —</option>' : ''}<option value="ACTIVE" ${!it || it.status === 'ACTIVE' ? 'selected' : ''}>Active</option><option value="INACTIVE" ${it && it.status === 'INACTIVE' ? 'selected' : ''}>Inactive</option></select>`, 'Inactive: tidak dapat dipakai di MRF / PO baru; ditolak bila ada dokumen terbuka')}
      ${f('nv40-pf-p7', 'Kategori 7P', `<select class="inp" id="nv40-pf-p7">${p7.map((x) => `<option ${it && it.p === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`)}
      ${f('nv40-pf-sup', 'Supplier utama', `<select class="inp" id="nv40-pf-sup"><option value="">— tidak ada —</option>${(s.suppliers || []).map((x) => `<option value="${x.id}" ${it && it.supplier === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
      ${f('nv40-pf-price', 'Harga standar (Rp)', inp('nv40-pf-price', it && it.price, 'inputmode="numeric" placeholder="opsional"'))}
      ${f('nv40-pf-routine', 'Item rutin', `<label class="small"><input type="checkbox" id="nv40-pf-routine" ${it && it.routine ? 'checked' : ''}> Ya, item rutin</label>`)}
      ${f('nv40-pf-exp', 'Lacak kedaluwarsa', `<label class="small"><input type="checkbox" id="nv40-pf-exp" ${it && it.expiryTracked ? 'checked' : ''}> Catat tanggal kedaluwarsa saat penerimaan (GRN)</label>`)}</div>
      ${f('nv40-pf-spec', 'Specification', `<textarea class="inp" id="nv40-pf-spec" rows="2">${esc((it && it.spec) || '')}</textarea>`)}
      <div class="field"><label>Product Photo</label>${pPhotos(L)}</div>
      ${it ? f('nv40-pf-reason', 'Alasan perubahan', `<textarea class="inp" id="nv40-pf-reason" rows="2" placeholder="mis. supplier ganti kemasan"></textarea>`, 'Wajib (min. 5 karakter) bila mengubah Status, Inventory Unit, Purchase Unit, Conversion Qty atau Barcode') : ''}
      <div id="nv40-pf-sim" hidden></div></div>`;
    ui.openModal(it ? 'Edit Product · ' + esc(it.name) : 'Register New Product', body,
      `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="pSave" id="nv40-pf-save">${it ? 'Simpan Perubahan' : 'Register Product'}</button>`);
  }
  function prodSave(ctx) {
    const box = document.getElementById('nv40-pform');
    if (!box) return;
    const v = ctx.val;
    const data = { barcode: v('nv40-pf-bar').trim(), name: v('nv40-pf-name').trim(), cat: v('nv40-pf-cat').trim(), purchaseUnit: v('nv40-pf-punit').trim(), conv: v('nv40-pf-conv').trim(), spec: v('nv40-pf-spec').trim(), photos: ctx.L.pph || [], p: v('nv40-pf-p7'), supplier: v('nv40-pf-sup'), price: v('nv40-pf-price').trim(), routine: !!(document.getElementById('nv40-pf-routine') || {}).checked, expiryTracked: !!(document.getElementById('nv40-pf-exp') || {}).checked };
    const st = v('nv40-pf-status');
    if (st) data.status = st;
    const unitEl = document.getElementById('nv40-pf-unit');
    if (unitEl && !unitEl.disabled) data.unit = unitEl.value.trim();
    if (box.dataset.mode === 'NEW') {
      const ok = document.getElementById('nv40-pf-simok');
      const r = ctx.act('item.create', { id: v('nv40-pf-code').trim().toUpperCase(), ...data, confirmSimilar: !!(ok && ok.checked) }, (it) => `${it.id} terdaftar di Product Master`);
      if (r.ok) { ui.closeModal(); ctx.L.p_q = r.data.id; ctx.L.pg_REG = 1; ctx.rerender(); }
      else if (r.error.code === 'SIMILAR') {
        const sim = S.pmSimilar(ctx.s, data.name, null);
        const b = document.getElementById('nv40-pf-sim');
        if (b) { b.hidden = false; b.innerHTML = `<div class="alert warn" id="nv40-pf-simbox"><div><b>Produk mirip sudah ada di Product Master</b><ul class="tiny">${sim.map((x) => `<li><span class="mono">${esc(x.id)}</span> · ${esc(x.name)} · ${esc(x.cat || '—')}</li>`).join('')}</ul><label class="small"><input type="checkbox" id="nv40-pf-simok"> Sudah saya periksa — ini produk berbeda, tetap daftarkan</label><p class="tiny muted">Tidak ada penggabungan otomatis.</p></div></div>`; }
      }
    } else {
      const r = ctx.act('item.update', { id: v('nv40-pf-code'), changes: data, reason: v('nv40-pf-reason').trim() }, (it) => `${it.id} diperbarui`);
      if (r.ok) ui.closeModal();
    }
  }
  function useBody(ctx, cats) {
    const { s, L } = ctx;
    const pers = usePeriods(s);
    const per = pers.includes(L.u_per) ? L.u_per : pers[0];
    const list = useRows(ctx);
    const pg = pager(L, 'USE', list.length);
    const page = list.slice(pg.from, pg.from + pg.ps);
    const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => [w.id, w.name]);
    const pl = (ym) => { const p = S.invPeriod(s, ym); return `${vhMonth(+ym.slice(5))} ${ym.slice(0, 4)}${p.to < S.monthEnd(p.from) ? ' (s/d ' + U.date(p.to) + ')' : ''}`; };
    const vtxt = (r) => (r.u.vq === null ? `<span class="muted tiny">${r.u.st === 'NO_OPNAME' ? 'butuh 2 opname' : '—'}</span>` : `<b class="${r.u.vq > 0 ? 'bad-t' : r.u.vq < 0 ? 'ok-t' : ''}">${r.u.vq > 0 ? '+' : ''}${r.u.vq}</b>`);
    return `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-u-per', 'u_per', 'Periode', null, pers.map((m) => [m, pl(m)]), per)}${sel('nv40-u-wh', 'u_wh', 'Gudang', 'Semua gudang', whs, L.u_wh)}${sel('nv40-u-cat', 'u_cat', 'Item Category', 'Semua kategori', cats, L.u_cat)}${sel('nv40-u-st', 'u_st', 'Usage Status', 'Semua status', Object.entries(USE_ST), L.u_st)}</div>${searchBar('Cari item / kode / barcode', L.u_q)}</div>
      <div class="card" id="nv40-body">${ui.table([
        { h: 'Location', f: (r) => esc(r.outlet) },
        { h: 'Item', f: (r) => `<b>${esc(r.it.name)}</b><div class="tiny muted mono">${esc(r.it.id)} · ${esc(r.it.unit)}</div>` },
        { h: 'Season', f: (r) => seasonB(r.u.season) },
        { h: 'System Usage', num: true, f: (r) => `<b>${r.u.sys}</b>${r.u.sysN ? `<div class="tiny muted">${r.u.sysN} transaksi</div>` : ''}` },
        { h: 'Real Usage', num: true, f: (r) => (r.u.real === null ? `<span class="muted tiny">${r.u.st === 'NO_OPNAME' || r.u.st === 'NO_DATA' ? 'Belum ada opname' : '—'}</span>` : `<b>${r.u.real}</b><div class="tiny muted" title="Hitung awal ${esc(r.u.ru.open.op)} → hitung akhir ${esc(r.u.ru.close.op)}">${U.date(r.u.ru.open.ts)} → ${U.date(r.u.ru.close.ts)}</div>`) },
        { h: 'Variance Qty', num: true, f: vtxt },
        { h: 'Variance %', num: true, f: (r) => (r.u.vq === null ? dash : r.u.vp === null ? '<span class="muted" title="System Usage = 0">N/A</span>' : `${r.u.vp > 0 ? '+' : ''}${f1(r.u.vp, 1)}%`) },
        { h: 'Avg Daily Usage', num: true, f: (r) => `${f1(r.u.adu)}<div class="tiny muted">/ hari · ${r.u.days} hari</div>` },
        { h: 'Usage Status', f: (r) => `<span class="badge ${UST_CLS[r.u.st]} nv40-ust" data-ust="${r.u.st}">${esc(USE_ST[r.u.st])}</span>` },
        { h: 'Reason', f: (r) => (r.u.reason ? `<span class="small">${esc(S.IAC.REASONS[r.u.reason.code])}</span>${r.u.reason.note ? `<div class="tiny muted">${esc(r.u.reason.note)}</div>` : ''}<div class="tiny muted">${esc(S.userName(s, r.u.reason.by))} · ${U.datetime(r.u.reason.ts)}</div>${r.u.st === 'ABNORMAL' && ctx.can('usage.reason') ? `<button class="link tiny" data-a="ureason" data-k="${esc(r.x.wh + '|' + r.x.item)}">Ubah</button>` : ''}` : r.u.st === 'ABNORMAL' && ctx.can('usage.reason') ? `<button class="btn sm nv40-ureason" data-a="ureason" data-k="${esc(r.x.wh + '|' + r.x.item)}">Isi alasan</button><div class="tiny bad-t">wajib</div>` : dash) },
      ], page, { rowCls: () => 'nv40-urow', rowAttr: (r) => `data-key="${esc(r.x.wh + '|' + r.x.item)}" data-ust="${r.u.st}"`, empty: 'Tidak ada item yang sesuai filter.' })}${pg.html(page.length)}
      <p class="tiny muted" style="margin:8px 0 0" id="nv40-u-note">System Usage = Σ ISSUE − Σ RETURN di periode (ledger; transfer & adjustment tidak dihitung). Real Usage = hitung opname awal + (penerimaan + transfer masuk + retur) − transfer keluar − hitung opname akhir; butuh 2 opname final (opname akhir di periode). Variance = Real − System pada jendela hitung yang sama; % terhadap System (N/A bila System = 0). Avg Daily Usage = System Usage ÷ hari kalender periode. ${esc(cfgNote(s))}</p>${exportBar(list.length)}</div>`;
  }
  function mmBody(ctx, cats) {
    const { s, L } = ctx;
    const list = mmRows(ctx);
    const pg = pager(L, 'MM', list.length);
    const page = list.slice(pg.from, pg.from + pg.ps);
    const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => [w.id, w.name]);
    const can = ctx.can('minmax.set');
    return `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-n-wh', 'n_wh', 'Gudang', 'Semua gudang', whs, L.n_wh)}${sel('nv40-n-cat', 'n_cat', 'Item Category', 'Semua kategori', cats, L.n_cat)}${sel('nv40-n-st', 'n_st', 'Status rekomendasi', 'Semua status', Object.entries(MM_ST).map(([k, v]) => [k, v[0]]), L.n_st)}</div>${searchBar('Cari item / kode / barcode', L.n_q)}</div>
      <div class="card" id="nv40-body">${ui.table([
        { h: 'Location', f: (r) => esc(r.outlet) },
        { h: 'Item', f: (r) => `<b>${esc(r.it.name)}</b><div class="tiny muted mono">${esc(r.it.id)} · ${esc(r.it.unit)}</div>` },
        { h: 'Avg Daily Usage', num: true, f: (r) => (r.rec.adu ? `${f1(r.rec.adu.adu)}<div class="tiny muted">${r.rec.adu.days} hari · ${seasonB(r.rec.adu.season)}</div>${r.rec.adu.short ? `<span class="badge warn nv40-short" title="Histori pemakaian baru ${r.rec.adu.days} hari (${r.rec.adu.n} transaksi) — rekomendasi indikatif">Histori &lt; ${S.invCfg(s).aduMinDays} hari · indikatif</span>` : ''}` : `<span class="muted tiny">Data usage belum cukup</span>`) },
        { h: 'Lead Time', num: true, f: (r) => (r.rec.lt ? `${r.rec.lt.days} hari<div class="tiny ${r.rec.lt.source === 'DEFAULT' ? 'muted' : ''}">${esc(r.rec.lt.supplier)}${r.rec.lt.source === 'DEFAULT' ? ' · <span class="badge" title="Belum ada di master Lead Time Produk × Supplier — memakai lead time default supplier">default</span>' : ''}</div>` : `<span class="muted tiny">Belum tersedia</span>`) },
        { h: 'Safety Stock', num: true, f: (r) => (r.rec.ss === null ? dash : r.rec.ss) },
        { h: 'Max Coverage', num: true, f: (r) => (r.rec.cov === null ? dash : r.rec.cov) },
        { h: 'Rec. Min', num: true, f: (r) => (r.rec.min === null ? dash : `<b>${r.rec.min}</b>`) },
        { h: 'Rec. Max', num: true, f: (r) => (r.rec.max === null ? dash : `<b>${r.rec.max}</b>`) },
        { h: 'Current Min', num: true, f: (r) => `<b class="${r.st === 'BELOW' ? 'bad-t' : ''}">${num(r.x.min)}</b>` },
        { h: 'Current Max', num: true, f: (r) => `<b>${num(r.x.max)}</b><div class="tiny"><span class="badge ${MM_ST[r.st][1]} nv40-mmst" data-mmst="${r.st}">${MM_ST[r.st][0]}</span></div>` },
        { h: 'Last Updated', f: (r) => `${r.last ? `<span class="small">${esc(S.userName(s, r.last.by))}</span><div class="tiny muted">${U.datetime(r.last.ts)}</div>` : '<span class="tiny muted">Nilai awal (belum diubah)</span>'}${can ? `<div><button class="btn sm ghost nv40-mmedit" data-a="mmedit" data-k="${esc(r.x.wh + '|' + r.x.item)}">Ubah Min/Max</button></div>` : ''}` },
      ], page, { rowCls: () => 'nv40-nrow', rowAttr: (r) => `data-key="${esc(r.x.wh + '|' + r.x.item)}" data-mmst="${r.st}"`, empty: 'Tidak ada item yang sesuai filter.' })}${pg.html(page.length)}
      <p class="tiny muted" style="margin:8px 0 0" id="nv40-n-note">ADU = total System Usage pada periode data ÷ jumlah hari periode data (sejak pemakaian pertama, maks. ${S.invCfg(s).aduWindow} hari terakhir) × faktor season bulan berjalan. Histori &lt; ${S.invCfg(s).aduMinDays} hari ditandai indikatif. Safety Stock = ⌈ADU × ${S.invCfg(s).safetyDays}⌉; Max Coverage = ⌈ADU × ${S.invCfg(s).targetDays}⌉; Rec. Min = ⌈ADU × Lead Time⌉ + Safety Stock; Rec. Max = Rec. Min + Max Coverage (dibulatkan ke atas, satuan utuh). Lead time dari master Lead Time Produk × Supplier (Purchasing, NV-33) untuk supplier utama item; bila belum ada memakai default supplier. Simpan Min/Max tanpa approval — riwayat & audit tercatat.</p>${exportBar(list.length)}</div>`;
  }
  function ureasonModal(ctx, key) {
    const { s, L } = ctx;
    const [wh, item] = key.split('|');
    const per = usePeriods(s).includes(L.u_per) ? L.u_per : String(s.meta.demoDate).slice(0, 7);
    const u = S.usageRow(s, wh, item, per);
    const cur = u.reason || {};
    ui.openModal('Alasan pemakaian abnormal · ' + esc(S.itemName(s, item)) + ' @ ' + esc(S.whName(s, wh)), `<div id="nv40-ur" data-key="${esc(key)}" data-per="${esc(per)}"><dl class="kv"><dt>Periode</dt><dd>${esc(per)}</dd><dt>System / Real</dt><dd>${u.sysCmp} / ${u.real === null ? '—' : u.real}</dd><dt>Variance</dt><dd>${u.vq === null ? '—' : (u.vq > 0 ? '+' : '') + u.vq} (${u.vp === null ? 'N/A' : f1(u.vp, 1) + '%'})</dd></dl>
      <div class="field"><label for="nv40-ur-code">Alasan</label><select class="inp" id="nv40-ur-code"><option value="">Pilih alasan…</option>${Object.entries(S.IAC.REASONS).map(([k, v]) => `<option value="${k}" ${cur.code === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv40-ur-note">Catatan (wajib untuk Other)</label><textarea class="inp" id="nv40-ur-note" rows="2">${esc(cur.note || '')}</textarea></div><p class="tiny muted">Informasi untuk Finance/Outlet — tidak mengubah stok dan tidak butuh approval.</p></div>`,
      `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="ureasonSave" id="nv40-ur-save">Simpan alasan</button>`);
  }
  function mmModal(ctx, key) {
    const { s } = ctx;
    const [wh, item] = key.split('|');
    const x = S.stock(s, wh, item);
    const rec = S.minMaxRec(s, wh, item);
    const c = S.invCfg(s);
    const hist = (s.minMaxHistory || []).filter((h) => h.wh === wh && h.item === item).slice().reverse();
    const pre = (v, d) => (v === null || v === undefined ? d : v);
    const calc = rec.adu ? `<dl class="kv"><dt>System Usage</dt><dd>${rec.adu.qty} (total ${rec.adu.n} transaksi, periode data ${U.date(rec.adu.from)} – ${U.date(rec.adu.to)}) ÷ ${rec.adu.days} hari = ${f1(rec.adu.base, 3)}${rec.adu.short ? `<div class="tiny" id="nv40-mm-short"><span class="badge warn">Histori &lt; ${c.aduMinDays} hari · indikatif</span> rekomendasi dari histori pendek — periksa sebelum dipakai</div>` : ''}</dd><dt>Season</dt><dd>${rec.adu.season === 'HIGH' ? 'High' : 'Low'} × ${String(rec.adu.factor).replace('.', ',')} → ADU ${f1(rec.adu.adu, 3)}</dd><dt>Lead Time</dt><dd>${rec.lt ? `${rec.lt.days} hari (${esc(rec.lt.supplier)}${rec.lt.source === 'DEFAULT' ? ', default supplier' : ', master'})` : 'Belum tersedia'}</dd><dt>Safety Stock</dt><dd>⌈${f1(rec.adu.adu, 3)} × ${c.safetyDays}⌉ = ${rec.ss}</dd><dt>Max Coverage</dt><dd>⌈${f1(rec.adu.adu, 3)} × ${c.targetDays}⌉ = ${rec.cov}</dd><dt>Rekomendasi</dt><dd><b>Min ${pre(rec.min, '—')} · Max ${pre(rec.max, '—')}</b></dd></dl>` : `<div class="alert warn">${esc(rec.why)} — tidak ada rekomendasi; perubahan manual tetap boleh dengan alasan.</div>`;
    ui.openModal('Ubah Min/Max · ' + esc(S.itemName(s, item)) + ' @ ' + esc(S.whName(s, wh)), `<div id="nv40-mm" data-key="${esc(key)}">${calc}
      <div class="grid g2"><div class="field"><label for="nv40-mm-min">Min baru</label><input class="inp" id="nv40-mm-min" inputmode="numeric" value="${pre(rec.min, x.min)}"></div><div class="field"><label for="nv40-mm-max">Max baru</label><input class="inp" id="nv40-mm-max" inputmode="numeric" value="${pre(rec.max, x.max)}"></div></div>
      <p class="tiny muted">Saat ini: Min ${num(x.min)} · Max ${num(x.max)}. Bilangan bulat ≥ 0, Min ≤ Max.</p>
      <div class="field"><label for="nv40-mm-reason">Alasan (wajib bila berbeda dari rekomendasi)</label><textarea class="inp" id="nv40-mm-reason" rows="2"></textarea></div>
      <h4 style="margin:12px 0 6px">Riwayat Min/Max</h4>${hist.length ? ui.table([{ h: 'Waktu', f: (h) => U.datetime(h.ts) }, { h: 'Oleh', f: (h) => esc(S.userName(s, h.by)) }, { h: 'Min', f: (h) => `${h.oldMin} → <b>${h.min}</b>` }, { h: 'Max', f: (h) => `${h.oldMax} → <b>${h.max}</b>` }, { h: 'Rekomendasi', f: (h) => (h.recMin === null ? '—' : `${h.recMin} / ${h.recMax}`) }, { h: 'Alasan', f: (h) => esc(h.reason || '—') }], hist, { rowCls: () => 'nv40-mmh' }) : '<p class="small muted" id="nv40-mm-nohist">Belum ada perubahan — nilai saat ini adalah nilai awal.</p>'}</div>`,
      `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="mmSave" id="nv40-mm-save">Simpan Min/Max</button>`);
  }

  /* ---------- render ---------- */
  function render(ctx) {
    const { s, L } = ctx;
    if (ctx.q.r && ctx.q.r !== L._r) { // datang dari NV-01 / NV-03 / NV-04: filter lama dibuang
      Object.keys(L).forEach((k) => k !== 'ps' && delete L[k]);
      L._r = ctx.q.r;
      if (S.STOCK_STATUS[ctx.q.st]) { L.tab = 'MOV'; L.m_st = ctx.q.st; }
      if (ctx.q.q && S.item(s, ctx.q.q)) { L.tab = 'ITEM'; L.i_item = ctx.q.q; }
      if (TABS[ctx.q.tab]) L.tab = ctx.q.tab;
      if (ctx.q.key && L.tab === 'ORD') L.o_key = String(ctx.q.key); // NV-38 Order Status → baris produk-outlet yang sama (filter o_key yang sudah ada)
      if (ctx.q.new && L.tab === 'REG') L._openNew = 1; // NV-04 Register Produk
    }
    if (!TABS[L.tab]) L.tab = ctx.q.t === 'ledger' ? 'LED' : 'MOV';
    const tab = L.tab;
    let rows, err = '';
    try { rows = track(ctx); } catch (e) { err = e.message || String(e); rows = null; }
    const tabs = `<div class="tabs nv40-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    let body = '';
    const cats = U.uniq(s.items.map((i) => i.cat)).map((c) => [c, c]);
    const stOpts = Object.entries(S.STOCK_STATUS).map(([k, v]) => [k, v.label]);
    const ostOpts = Object.entries(OST).map(([k, v]) => [k, v.l]);
    const ordErr = `<div class="nv40-state" id="nv40-ord-error">${ui.icon('alert', 18)} <b>Data pengadaan gagal dimuat.</b> <span class="small muted">${esc(err)} — status order tidak ditampilkan (bukan "No PR").</span></div>`;

    if (tab === 'REG') {
      body = regBody(ctx, cats);
    } else if (tab === 'MOV') {
      const list = rows ? movRows(ctx, rows) : [];
      const pg = pager(L, 'MOV', list.length);
      const page = list.slice(pg.from, pg.from + pg.ps);
      const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => [w.id, w.name]);
      body = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-m-wh', 'm_wh', 'Gudang', 'Semua gudang', whs, L.m_wh)}${sel('nv40-m-cat', 'm_cat', 'Item Category', 'Semua kategori', cats, L.m_cat)}${sel('nv40-m-st', 'm_st', 'Stock Status', 'Semua status', stOpts, L.m_st)}${sel('nv40-m-ost', 'm_ost', 'Order Status', 'Semua order status', ostOpts, L.m_ost)}</div>${searchBar('Cari nama produk, barcode atau kode...', L.m_q)}</div>
        <div class="card" id="nv40-body">${err ? ordErr : ''}${rows ? ui.table([
          { h: 'Gudang', f: (r) => esc(r.outlet) },
          { h: 'Item', f: (r) => `<button class="link nv40-item" data-a="item" data-p="${esc(r.item)}">${esc(r.it.name)}</button><div class="tiny muted mono">${esc(r.item)}</div>` },
          { h: 'Bin', f: (r) => `<span class="mono small">${esc(r.x.bin || '—')}</span>` },
          { h: 'On hand', num: true, f: (r) => r.x.onHand },
          { h: 'Reservasi', num: true, f: (r) => r.x.reserved },
          { h: 'Tersedia', num: true, f: (r) => `<b>${r.x.onHand - r.x.reserved}</b>` },
          { h: 'Min', num: true, f: (r) => (typeof r.x.min === 'number' ? r.x.min : dash) },
          { h: 'Max', num: true, f: (r) => (typeof r.x.max === 'number' ? r.x.max : dash) },
          { h: 'Nilai', num: true, f: (r) => U.rp(r.x.onHand * S.avgCost(s, r.item)) },
          { h: 'Stock Status', f: (r) => sbadge(r.stockSt) },
          { h: 'Order Status', f: (r) => `<button class="nv40-ostbtn" data-a="toJourney" data-k="${esc(r.key)}" title="Buka Order Journey (NV-62)">${badge(r.st)}${r.extra ? ` <span class="badge">+${r.extra}</span>` : ''}</button>` },
        ], page, { rowAttr: (r) => `data-key="${esc(r.key)}"`, rowCls: () => 'nv40-mrow', empty: 'Tidak ada stok yang sesuai filter.' }) + pg.html(page.length) : ''}
        <p class="tiny muted" style="margin:8px 0 0">Tersedia = on hand − reservasi MRF. Order Status dari rantai MRF → PO → GRN → posting (bukan stok fisik). Baseline 12 kolom NB-40 belum tersedia — kolom di atas = kolom yang ada + Min/Max dipisah + Order Status.</p>${exportBar(list.length)}</div>`;
    } else if (tab === 'USE') {
      body = useBody(ctx, cats);
    } else if (tab === 'MM') {
      body = mmBody(ctx, cats);
    } else if (tab === 'LED') {
      const list = ledRows(ctx);
      const pg = pager(L, 'LED', list.length);
      const page = list.slice(pg.from, pg.from + pg.ps);
      const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => [w.id, w.name]);
      const single = L.l_wh && L.l_item;
      const openRow = single ? (() => { const k = L.l_wh + '|' + L.l_item; const any = ledRows({ ...ctx, L: { l_wh: L.l_wh, l_item: L.l_item } })[0]; const r = S.stock(s, L.l_wh, L.l_item); return `<div class="nv40-open" id="nv40-open">Saldo awal (turunan): <b>${any ? any.open : r ? r.onHand : 0}</b> ${esc((S.item(s, L.l_item) || {}).unit || '')} · saldo sekarang <b>${r ? r.onHand : '—'}</b></div>`; })() : '';
      body = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-l-wh', 'l_wh', 'Gudang', 'Semua gudang', whs, L.l_wh)}${sel('nv40-l-item', 'l_item', 'Item', 'Semua item', s.items.map((i) => [i.id, i.name]), L.l_item)}${sel('nv40-l-type', 'l_type', 'Transaction', 'Semua transaksi', Object.entries(LT), L.l_type)}</div>${searchBar('Cari referensi atau item...', L.l_q)}</div>
        <div class="card" id="nv40-body">${openRow}${ui.table([
          { h: 'Date', f: (r) => `<span class="nowrap">${U.datetime(r.l.ts)}</span>` },
          { h: 'Reference', f: (r) => `${ui.id(r.l.ref)}<div class="tiny muted">${esc(S.itemName(s, r.l.item))} · ${esc(S.whName(s, r.l.wh))}</div>` },
          { h: 'Transaction', f: (r) => `<span class="badge">${esc(LT[r.l.type] || r.l.type)}</span>` },
          { h: 'Stock In', num: true, f: (r) => (r.l.qty > 0 ? `<b class="ok-t">${r.l.qty}</b>` : dash) },
          { h: 'Stock Out', num: true, f: (r) => (r.l.qty < 0 ? `<b class="bad-t">${-r.l.qty}</b>` : dash) },
          { h: 'Balance', num: true, f: (r) => `<b class="${r.bal < 0 ? 'bad-t' : ''}">${r.bal}</b>` },
        ], page, { rowCls: () => 'nv40-lrow', rowAttr: (r) => `data-lg="${esc(r.l.id)}"`, empty: 'Belum ada pergerakan untuk filter ini.' })}${pg.html(page.length)}
        <p class="tiny muted" style="margin:8px 0 0">Ledger read-only, urut waktu lalu ID. Balance = saldo berjalan per gudang × item; saldo awal diturunkan dari SOH sekarang − Σ mutasi (data demo tidak punya entri saldo awal).</p>${exportBar(list.length)}</div>`;
    } else if (tab === 'ITEM') {
      const itemId = S.item(s, L.i_item) ? L.i_item : s.items[0].id;
      const it = S.item(s, itemId);
      const list = (rows || []).filter((r) => !r.noStock && r.item === itemId);
      body = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-i-item', 'i_item', 'Item', null, s.items.map((i) => [i.id, i.name + ' · ' + i.id]), itemId)}</div></div>
        <div class="card" id="nv40-body"><div class="nv40-prod" id="nv40-prod"><h3 style="margin:0">${esc(it.name)}</h3><dl class="kv"><dt>Kode</dt><dd class="mono">${esc(it.id)}</dd><dt>Barcode</dt><dd class="mono">${esc(it.barcode || '—')}</dd><dt>Kategori</dt><dd>${esc(it.cat || '—')}</dd><dt>Satuan inventory</dt><dd>${esc(it.unit)}</dd><dt>Harga standar</dt><dd>${U.rp(it.price)}</dd><dt>Supplier utama</dt><dd>${esc(S.supplierName(s, it.supplier))}</dd></dl></div>
        <h4 style="margin:14px 0 6px">Stock by Outlet</h4>${ui.table([
          { h: 'Outlet', f: (r) => esc(r.outlet) },
          { h: 'SOH', num: true, f: (r) => r.x.onHand },
          { h: 'Min', num: true, f: (r) => (typeof r.x.min === 'number' ? r.x.min : dash) },
          { h: 'Max', num: true, f: (r) => (typeof r.x.max === 'number' ? r.x.max : dash) },
          { h: 'Stock Value', num: true, f: (r) => U.rp(r.x.onHand * S.avgCost(s, r.item)) },
          { h: 'Status', f: (r) => sbadge(r.stockSt) },
        ], list, { rowCls: () => 'nv40-irow', empty: 'Item ini tidak punya saldo di outlet dalam scope.' })}
        <div class="row" style="margin-top:10px;gap:8px"><button class="btn sm ghost" data-a="toLed" data-p="${esc(itemId)}" id="nv40-to-led">Lihat Stock Ledger</button><button class="btn sm ghost" data-a="toOrdItem" data-p="${esc(itemId)}" id="nv40-to-ord">Lihat Stock Order Tracking</button></div>${exportBar(list.length)}</div>`;
    } else {
      if (!rows) body = `<div class="card">${ordErr}</div>`;
      else {
        const list = ordRows(ctx, rows);
        const base = ordRows({ ...ctx, L: { ...L, o_ost: '' } }, rows);
        const cnt = Object.fromEntries(CARDS.map((k) => [k, base.filter((r) => r.st === k).length]));
        const cards = `<div class="nv40-cards" id="nv40-cards">${CARDS.map((k) => `<button class="card nv40-card ${L.o_ost === k ? 'on' : ''}" data-a="card" data-v="${k}" data-k="${k}" title="${esc(OST[k].d)}"><span class="tiny muted">${OST[k].l}</span><b class="nv40-cnum">${cnt[k]}</b><span class="tiny muted">produk-outlet</span></button>`).join('')}</div>`;
        const pg = pager(L, 'ORD', list.length);
        const page = list.slice(pg.from, pg.from + pg.ps);
        const keyChip = L.o_key ? (() => { const r = rows.find((x) => x.key === L.o_key); return `<div class="row nv40-chip" id="nv40-keychip"><span class="badge gold">Filter: ${esc(r ? r.it.name + ' @ ' + r.outlet : L.o_key)}</span><button class="link small" data-a="clearKey">Hapus</button></div>`; })() : '';
        body = `${cards}<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${sel('nv40-o-cat', 'o_cat', 'Item Category', 'Semua kategori', cats, L.o_cat)}${sel('nv40-o-st', 'o_st', 'Stock Status', 'Semua status', stOpts, L.o_st)}${sel('nv40-o-ost', 'o_ost', 'Order Status', 'Semua order status', ostOpts, L.o_ost)}${sel('nv40-o-per', 'o_per', 'Periode', null, Object.entries(PERIODS), L.o_per || '')}</div>${searchBar('Cari nama produk, barcode, nomor PR atau PO...', L.o_q)}${keyChip}</div>
          <div class="card" id="nv40-body">${ui.table([
            { h: 'Item', f: (r) => `<b>${esc(r.it.name)}</b><div class="tiny muted mono">${esc(r.item)}</div>` },
            { h: 'Outlet', f: (r) => esc(r.outlet) },
            { h: 'Unit', f: (r) => esc(r.it.unit) },
            { h: 'SOH', num: true, f: (r) => (r.noStock ? `${dash}<div class="tiny muted">tanpa saldo</div>` : r.x.onHand) },
            { h: 'Min', num: true, f: (r) => (typeof r.x.min === 'number' ? r.x.min : dash) },
            { h: 'No. PR', f: (r) => refSum(r.actPr.map((p) => p.id)) },
            { h: 'Qty PR', num: true, f: (r) => num(r.qtyPr) },
            { h: 'No. PO', f: (r) => refSum(U.uniq(r.actPo.map((p) => p.po))) },
            { h: 'Qty PO', num: true, f: (r) => num(r.qtyPo) },
            { h: 'Received', num: true, f: (r) => num(r.received) },
            { h: 'Outstanding PO', num: true, f: (r) => (r.outstanding === null ? dash : `<b>${r.outstanding}</b>`) },
            { h: 'Order Status', f: (r) => `<button class="nv40-ostbtn" data-a="toJourney" data-k="${esc(r.key)}" title="Buka Order Journey (NV-62)">${badge(r.st)}${r.extra ? ` <span class="badge" title="Ada tahap lain di dokumen terkait">+${r.extra}</span>` : ''}</button>` },
            { h: 'Aksi', f: (r) => `<button class="btn sm ghost nv40-trk" data-a="trk" data-k="${esc(r.key)}">Tracking</button>` },
          ], page, { rowCls: () => 'nv40-orow', rowAttr: (r) => `data-key="${esc(r.key)}" data-st="${r.st}"`, empty: 'Tidak ada produk-outlet yang sesuai filter.' })}${pg.html(page.length)}
          <p class="tiny muted" style="margin:8px 0 0">1 baris = 1 produk-outlet (gudang). Kartu saling eksklusif: tiap baris dihitung sekali pada tahap paling awal yang masih terbuka; "+N" = ada tahap lain di dokumen terkait (lihat Tracking). Qty dari baris MRF/PO/GRN terkait, satu satuan inventory (tanpa konversi). "—" = tidak ada dokumen aktif. Periode = tanggal PR/PO; order aktif dari periode lalu tetap tampil. Read-only — tidak ada aksi pengadaan di sini.</p>${exportBar(list.length)}</div>`;
      }
    }
    return `<div class="stack nv40"><div class="nv40-head">${HAWK.roleBadge(ctx)}</div>${tabs}${body}</div>`;
  }

  function trackingModal(ctx, r) {
    const { s } = ctx;
    const prRows = r.prs.length ? ui.table([
      { h: 'PR', f: (p) => ui.id(p.id) }, { h: 'Tanggal', f: (p) => (p.date ? U.date(p.date) : dash) }, { h: 'Status', f: (p) => `<span class="badge ${p.active ? 'warn' : ''}">${esc(p.label)}</span>` },
      { h: 'Qty diminta', num: true, f: (p) => p.qty }, { h: 'Sudah di-PO', num: true, f: (p) => num(p.ordered) }, { h: 'Belum di-PO', num: true, f: (p) => num(p.notOrdered) },
      { h: 'Order Journey', f: (p) => `<button class="btn sm ghost nv40-jbtn" data-a="openJourney" data-m="${esc(p.id)}" data-li="${p.li}" data-it="${esc(r.item)}">Order Journey ›</button>` },
    ], r.prs) : '<p class="small muted" id="nv40-t-nopr">Tidak ada PR (MRF) pengadaan untuk produk-outlet ini.</p>';
    const poRows = r.pos.length ? ui.table([
      { h: 'PO', f: (p) => `${ui.id(p.po)}${p.emergency ? ' <span class="badge bad">Darurat</span>' : ''}${p.mrfRefs.length ? `<div class="tiny muted">dari ${esc(p.mrfRefs.map((m) => m.mrf + ' (' + m.qty + ')').join(', '))}</div>` : '<div class="tiny muted">tanpa PR (Purchasing)</div>'}` },
      { h: 'Status PO', f: (p) => `${ui.status(p.status)} ${badge(p.stage)}` }, { h: 'Ordered', num: true, f: (p) => p.ordered }, { h: 'Received', num: true, f: (p) => `${p.received}${p.rejected ? `<div class="tiny bad-t">ditolak ${p.rejected}</div>` : ''}${p.unposted ? `<div class="tiny muted">+${p.unposted} diterima, belum posting</div>` : ''}` },
      { h: 'Outstanding', num: true, f: (p) => `<b>${p.outstanding}</b>` }, { h: 'ETA (estimasi)', f: (p) => (p.eta && p.active ? U.date(p.eta) : dash) },
      { h: 'Penerimaan', f: (p) => (p.grns.length ? p.grns.map((g) => `${ui.id(g.id)} <span class="tiny">${g.received}${g.damaged ? ` (rusak ${g.damaged})` : ''} · ${g.posted ? 'diposting' : 'belum posting'}</span>`).join('<br>') : dash) + (p.bills.length ? `<div class="tiny muted">Bill: ${esc(p.bills.join(', '))}</div>` : '') },
    ], r.pos) : '<p class="small muted" id="nv40-t-nopo">Belum ada PO untuk produk-outlet ini.</p>';
    const ev = (label, ok, when) => `<li class="${ok ? 'done' : ''}"><span class="badge ${ok ? 'ok' : ''}">${ok ? '✓' : '○'}</span> ${label}${when ? ` <span class="tiny muted">${esc(when)}</span>` : ''}</li>`;
    const prog = r.pos.length ? r.pos.map((p) => {
      const po = s.pos.find((x) => x.id === p.po) || {};
      const h = (a) => ((po.history || []).find((x) => x.action === a) || {}).ts;
      const g1 = p.grns[0];
      const gp = p.grns.filter((g) => g.posted);
      return `<div class="nv40-prog"><b class="mono small">${esc(p.po)}</b><ul class="nv40-ev">${ev('PO Created', true, po.date ? U.datetime(po.date) : '')}${ev('On Delivery (PO dikirim ke vendor)', ['SENT', 'PARTIAL', 'RECEIVED'].includes(p.status), h('SEND') ? U.datetime(h('SEND')) : '')}${ev(`Barang Diterima${p.grns.length > 1 ? ' (' + p.grns.length + ' penerimaan)' : ''}`, !!g1, g1 && g1.date ? U.datetime(g1.date) : '')}${ev(p.outstanding > 0 && gp.length ? 'Stock Updated (sebagian)' : 'Stock Updated', gp.length > 0, gp.length ? gp.map((g) => g.id).join(', ') : '')}</ul></div>`;
    }).join('') : '<p class="small muted">Belum ada progres PO.</p>';
    const bu = S.buOf(s, r.org);
    const body = `<div class="nv40-trkd" id="nv40-trkd" data-key="${esc(r.key)}">
      <h4>1 · Product Information</h4><dl class="kv"><dt>Produk</dt><dd>${esc(r.it.name)} <span class="mono tiny">${esc(r.item)}</span></dd><dt>Business Unit</dt><dd>${esc(S.orgName(s, bu))}</dd><dt>Outlet</dt><dd>${esc(r.outlet)}</dd><dt>Satuan</dt><dd>${esc(r.it.unit)}</dd></dl>
      <h4>2 · Stock Summary</h4><dl class="kv"><dt>SOH</dt><dd>${r.noStock ? 'Tidak ada saldo stok untuk gudang ini' : r.x.onHand}</dd><dt>Min / Max</dt><dd>${num(r.x.min)} / ${num(r.x.max)}</dd><dt>Stock Status</dt><dd>${sbadge(r.stockSt)}</dd><dt>Order Status</dt><dd>${badge(r.st)}</dd></dl>
      <h4>3 · Purchase Request</h4>${prRows}
      <h4>4 · Purchase Order & Receiving</h4>${poRows}
      <h4>5 · Order Progress</h4>${prog}
      <p class="tiny muted">Tanggal hanya dari event yang tercatat; ETA = tanggal janji vendor (estimasi), bukan tanggal terima. Order Journey (NV-62) dibuka per PR (MRF); PO tanpa PR tidak memiliki Order Journey.</p></div>`;
    ui.openModal('Tracking · ' + esc(r.it.name) + ' @ ' + esc(r.outlet), body, `<button class="btn ghost" data-close-modal id="nv40-trk-back">← Kembali ke Stock Order Tracking</button><button class="btn" data-a="toJourney" data-k="${esc(r.key)}" id="nv40-trk-journey">Order Journey</button>`);
  }

  /* ---------- NV-62 Order Journey access (NP-HAWK-FINANCE-NV62-001 D1/D2/D18) ---------- */
  const CLOSED = ['FULFILLED', 'REJECTED', 'CANCELLED'];
  function ordersOf(ctx, r) {
    const out = [];
    ctx.s.mrfs.forEach((m) => {
      if (m.status === 'DRAFT' || m.wh !== r.wh || !ctx.inScope(m.branch)) return;
      m.lines.forEach((l, li) => {
        if (l.item !== r.item) return;
        const f = { qty: l.qty, issued: U.sum(l.alloc || [], (a) => a.issuedQty) };
        const pos = U.uniq((l.alloc || []).filter((a) => a.path === 'PURCHASE' && a.ref).map((a) => a.ref));
        const paths = U.uniq((l.alloc || []).map((a) => a.path));
        out.push({ m, li, l, pos, paths, active: !CLOSED.includes(m.status), fst: m.status === 'FULFILLED' ? 'Fulfilled' : CLOSED.includes(m.status) ? PR_ST[m.status] || m.status : !(l.alloc || []).length ? PR_ST[m.status] || m.status : f.issued >= f.qty ? 'Fulfilled' : `Outstanding ${f.qty - f.issued}` });
      });
    });
    return out.sort((a, b) => Number(b.active) - Number(a.active) || String(b.m.date).localeCompare(String(a.m.date)));
  }
  const goJourney = (o, r) => { ui.closeModal(); HAWK.go(62, { mrf: o.m.id, line: o.li, item: r.item, from: 40 }); };
  function orderTable(ctx, r, list) {
    return ui.table([
      { h: 'Request Reference', f: (o) => `<span class="mono small">${esc(o.m.id)}</span>${list.length > 1 && o.m.lines.length > 1 ? ` <span class="tiny muted">baris ${o.li + 1}</span>` : ''}` },
      { h: 'Request Date', f: (o) => U.date(o.m.date) },
      { h: 'Requested Qty', num: true, f: (o) => o.l.qty },
      { h: 'Unit', f: () => esc(r.it.unit) },
      { h: 'Related PO', f: (o) => (o.pos.length ? esc(o.pos.join(', ')) : dash) },
      { h: 'Fulfillment Status', f: (o) => `<span class="badge ${o.active ? 'info' : ''}">${esc(o.fst)}</span>${o.paths.length ? `<div class="tiny muted">${esc(o.paths.join(' + '))}</div>` : ''}` },
      { h: '', f: (o) => `<button class="btn sm nv40-jbtn" data-a="openJourney" data-m="${esc(o.m.id)}" data-li="${o.li}" data-it="${esc(r.item)}">Buka Order Journey</button>` },
    ], list, { rowCls: () => 'nv40-jrow', rowAttr: (o) => `data-mrf="${esc(o.m.id)}"` });
  }
  function journeyFor(ctx, key) {
    let rows;
    try { rows = track(ctx); } catch (e) { return ui.toast('Source Unavailable: ' + (e.message || e), 'bad'); }
    const r = rows.find((x) => x.key === key);
    if (!r) return ui.toast('Data tidak tersedia', 'bad');
    const all = ordersOf(ctx, r);
    const act = all.filter((o) => o.active);
    const hist = all.filter((o) => !o.active);
    const poNoPr = r.pos.filter((p) => !p.mrfRefs.length);
    const title = 'Order Journey · ' + esc(r.it.name) + ' @ ' + esc(r.outlet);
    const foot = '<button class="btn ghost" data-close-modal id="nv40-j-close">← Kembali</button>';
    if (!['NO_PR', 'NONE'].includes(r.st) && act.length === 1) return goJourney(act[0], r);
    if (!['NO_PR', 'NONE'].includes(r.st) && act.length > 1) {
      return ui.openModal(title, `<div id="nv40-jpick" data-key="${esc(key)}"><p class="small">Ada <b>${act.length}</b> order aktif untuk produk-outlet ini. Pilih order yang ingin diperiksa — sistem tidak memilih otomatis.</p>${orderTable(ctx, r, act)}${hist.length ? `<details class="small" style="margin-top:8px"><summary>Riwayat order selesai (${hist.length})</summary>${orderTable(ctx, r, hist)}</details>` : ''}</div>`, foot);
    }
    /* No PR / No Order Reference / PO tanpa PR — tidak ada journey yang dibuat atau ditebak */
    const state = r.st === 'NO_PR' ? ['No PR', 'Stok ≤ Min dan belum ada PR (MRF) atau PO aktif untuk produk-outlet ini. Tidak ada PR yang dibuat otomatis.'] : r.st === 'NONE' ? ['No Order Reference', 'Tidak ada order aktif untuk produk-outlet ini.'] : poNoPr.length ? ['PO tanpa PR', 'Order Status berasal dari PO yang dibuat Purchasing tanpa PR (MRF). Order Journey NV-62 membutuhkan referensi PR, sehingga journey tidak ditampilkan.'] : ['No Order Reference', 'Tidak ada PR (MRF) aktif yang terhubung ke produk-outlet ini.'];
    const poList = poNoPr.length ? `<p class="small" style="margin:8px 0 4px"><b>PO tanpa PR:</b></p>${ui.table([{ h: 'PO', f: (p) => `<span class="mono small">${esc(p.po)}</span>` }, { h: 'Status', f: (p) => badge(p.stage) }, { h: 'Ordered', num: true, f: (p) => p.ordered }, { h: 'Received', num: true, f: (p) => p.received }, { h: 'Outstanding', num: true, f: (p) => p.outstanding }], poNoPr)}` : '';
    return ui.openModal(title, `<div id="nv40-jnone" data-key="${esc(key)}" data-state="${esc(state[0])}"><div class="alert warn"><b>${esc(state[0])}</b> — ${esc(state[1])}</div>${poList}${hist.length ? `<p class="small" style="margin:10px 0 4px"><b>Riwayat order sebelumnya</b> (${hist.length})</p>${orderTable(ctx, r, hist)}` : ''}<p class="tiny muted">Tidak ada transaksi yang dibuat dari layar ini.</p></div>`, foot);
  }

  function exportXlsx(ctx) {
    const { s, L } = ctx;
    const rows = track(ctx);
    let head, data, name;
    if (L.tab === 'REG') { head = ['Item Code', 'Barcode', 'Item Name', 'Item Category', 'Inventory Unit', 'Purchase Unit', 'Conversion Qty', 'Status']; data = regRows(ctx).map((i) => [i.id, i.barcode || '', i.name, i.cat || '', i.unit || '', i.purchaseUnit || '', i.purchaseUnit && i.conv ? i.conv : '', i.status ? (i.status === 'ACTIVE' ? 'Active' : 'Inactive') : '']); name = 'ProductRegister'; }
    else if (L.tab === 'MOV') { head = ['Gudang', 'Kode', 'Item', 'Bin', 'On hand', 'Reservasi', 'Tersedia', 'Min', 'Max', 'Nilai', 'Stock Status', 'Order Status']; data = movRows(ctx, rows).map((r) => [r.outlet, r.item, r.it.name, r.x.bin || '', r.x.onHand, r.x.reserved, r.x.onHand - r.x.reserved, r.x.min, r.x.max, r.x.onHand * S.avgCost(s, r.item), S.STOCK_STATUS[r.stockSt].label, OST[r.st].l]); name = 'StockMovement'; }
    else if (L.tab === 'LED') { head = ['Date', 'Reference', 'Item', 'Gudang', 'Transaction', 'Stock In', 'Stock Out', 'Balance']; data = ledRows(ctx).map((r) => [r.l.ts, r.l.ref, S.itemName(s, r.l.item), S.whName(s, r.l.wh), LT[r.l.type] || r.l.type, r.l.qty > 0 ? r.l.qty : '', r.l.qty < 0 ? -r.l.qty : '', r.bal]); name = 'StockLedger'; }
    else if (L.tab === 'ITEM') { const id = S.item(s, L.i_item) ? L.i_item : s.items[0].id; head = ['Item', 'Outlet', 'SOH', 'Min', 'Max', 'Stock Value', 'Status']; data = rows.filter((r) => !r.noStock && r.item === id).map((r) => [r.it.name, r.outlet, r.x.onHand, r.x.min, r.x.max, r.x.onHand * S.avgCost(s, r.item), S.STOCK_STATUS[r.stockSt].label]); name = 'ItemDetails_' + id; }
    else if (L.tab === 'USE') { head = ['Location', 'Kode', 'Item', 'Unit', 'Season', 'System Usage', 'Real Usage', 'Variance Qty', 'Variance %', 'Avg Daily Usage', 'Usage Status', 'Reason']; data = useRows(ctx).map((r) => [r.outlet, r.it.id, r.it.name, r.it.unit, r.u.season === 'HIGH' ? 'High' : 'Low', r.u.sys, r.u.real === null ? '' : r.u.real, r.u.vq === null ? '' : r.u.vq, r.u.vp === null ? (r.u.vq === null ? '' : 'N/A') : Math.round(r.u.vp * 10) / 10, Math.round(r.u.adu * 100) / 100, USE_ST[r.u.st], r.u.reason ? S.IAC.REASONS[r.u.reason.code] + (r.u.reason.note ? ' — ' + r.u.reason.note : '') : '']); name = 'StockUsage'; }
    else if (L.tab === 'MM') { head = ['Location', 'Kode', 'Item', 'Unit', 'Avg Daily Usage', 'Lead Time (hari)', 'Lead Time Source', 'Safety Stock', 'Max Coverage', 'Rec. Min', 'Rec. Max', 'Current Min', 'Current Max', 'Last Updated']; data = mmRows(ctx).map((r) => [r.outlet, r.it.id, r.it.name, r.it.unit, r.rec.adu ? Math.round(r.rec.adu.adu * 1000) / 1000 : '', r.rec.lt ? r.rec.lt.days : '', r.rec.lt ? r.rec.lt.source : '', r.rec.ss === null ? '' : r.rec.ss, r.rec.cov === null ? '' : r.rec.cov, r.rec.min === null ? '' : r.rec.min, r.rec.max === null ? '' : r.rec.max, r.x.min, r.x.max, r.last ? r.last.ts + ' ' + S.userName(s, r.last.by) : '']); name = 'MinMaxSetting'; }
    else if (L.tab === 'ORD') { head = ['Item', 'Kode', 'Outlet', 'Unit', 'SOH', 'Min', 'No. PR', 'Qty PR', 'No. PO', 'Qty PO', 'Received', 'Outstanding PO', 'Order Status']; data = ordRows(ctx, rows).map((r) => [r.it.name, r.item, r.outlet, r.it.unit, r.x.onHand, r.x.min, r.actPr.map((p) => p.id).join(', '), r.qtyPr === null ? '' : r.qtyPr, U.uniq(r.actPo.map((p) => p.po)).join(', '), r.qtyPo === null ? '' : r.qtyPo, r.received === null ? '' : r.received, r.outstanding === null ? '' : r.outstanding, OST[r.st].l]); name = 'StockOrderTracking'; }
    else return;
    const file = `HAWK_NV40_${name}_${s.meta.demoDate}.xlsx`;
    const bytes = HAWK.P7.xlsx([{ name: name.slice(0, 28), rows: [head, ...data] }]);
    HAWK.lastExport = { name: file, rows: data.length, head, data };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    ui.toast(`Export ${data.length} baris`, 'ok', file);
  }

  const V40 = HAWK.views[40];
  const prevRender = V40.render;
  const prevMount = V40.mount;
  /* STANDARDIZATION-001 S1: render baru untuk semua role ber-akses (versi lama 2 tab tidak lagi dirutekan) */
  V40.render = (ctx) => render(ctx);
  V40.mount = (ctx) => (ctx.L._openNew ? (delete ctx.L._openNew, ctx.can('item.create') ? prodForm(ctx, null) : undefined) : undefined);
  const prevActs = V40.actions || {};
  const only = (name, fn) => fn; // satu implementasi untuk semua role; izin tulis ditegakkan ctx.can (UI) + engine (contract roles)
  const setF = (k) => only(k, (el, ctx) => { ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); });
  const TAB_KEYS = { MOV: ['m_wh', 'm_cat', 'm_st', 'm_ost', 'm_q'], USE: ['u_per', 'u_wh', 'u_cat', 'u_st', 'u_q'], LED: ['l_wh', 'l_item', 'l_type', 'l_q'], MM: ['n_wh', 'n_cat', 'n_st', 'n_q'], REG: ['p_cat', 'p_st', 'p_q'], ITEM: [], ORD: ['o_cat', 'o_st', 'o_ost', 'o_per', 'o_q', 'o_key'] };
  V40.actions = Object.assign({}, prevActs, {
    tab: only('tab', (el, ctx) => { ctx.L.tab = el.dataset.v; ctx.rerender(); }),
    m_wh: setF('m_wh'), m_cat: setF('m_cat'), m_st: setF('m_st'), m_ost: setF('m_ost'),
    l_wh: setF('l_wh'), l_item: setF('l_item'), l_type: setF('l_type'),
    i_item: setF('i_item'),
    o_cat: setF('o_cat'), o_st: setF('o_st'), o_ost: setF('o_ost'), o_per: setF('o_per'),
    u_per: setF('u_per'), u_wh: setF('u_wh'), u_cat: setF('u_cat'), u_st: setF('u_st'),
    n_wh: setF('n_wh'), n_cat: setF('n_cat'), n_st: setF('n_st'),
    ureason: only('ureason', (el, ctx) => ureasonModal(ctx, el.dataset.k)),
    ureasonSave: only('ureasonSave', (el, ctx) => { const box = document.getElementById('nv40-ur'); if (!box) return; const [wh, item] = box.dataset.key.split('|'); const r = ctx.act('usage.reason', { wh, item, period: box.dataset.per, code: ctx.val('nv40-ur-code'), note: ctx.val('nv40-ur-note') }, 'Alasan pemakaian tersimpan'); if (r.ok) ui.closeModal(); }),
    mmedit: only('mmedit', (el, ctx) => mmModal(ctx, el.dataset.k)),
    mmSave: only('mmSave', (el, ctx) => { const box = document.getElementById('nv40-mm'); if (!box) return; const [wh, item] = box.dataset.key.split('|'); const r = ctx.act('minmax.set', { wh, item, min: ctx.val('nv40-mm-min'), max: ctx.val('nv40-mm-max'), reason: ctx.val('nv40-mm-reason') }, (h) => `Min/Max ${h.min}/${h.max} tersimpan`); if (r.ok) ui.closeModal(); }),
    q: only('q', (el, ctx) => { const k = { REG: 'p_q', MOV: 'm_q', USE: 'u_q', LED: 'l_q', MM: 'n_q', ORD: 'o_q' }[ctx.L.tab]; if (k) ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    ps: only('ps', (el, ctx) => { ctx.L.ps = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    pg: only('pg', (el, ctx) => { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v || 1; ctx.rerender(); }),
    reset: only('reset', (el, ctx) => { (TAB_KEYS[ctx.L.tab] || []).forEach((k) => delete ctx.L[k]); ctx.L['pg_' + ctx.L.tab] = 1; HAWK.setScope('ALL', 'ALL'); }),
    bu: only('bu', (el) => HAWK.setScope(el.value, 'ALL')),
    br: only('br', (el, ctx) => HAWK.setScope(el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu, el.value)),
    item: only('item', (el, ctx) => { ctx.L.tab = 'ITEM'; ctx.L.i_item = el.dataset.p; ctx.rerender(); }),
    toOrd: only('toOrd', (el, ctx) => { ctx.L.tab = 'ORD'; ['o_cat', 'o_st', 'o_ost', 'o_per', 'o_q'].forEach((k) => delete ctx.L[k]); ctx.L.o_key = el.dataset.k; ctx.L.pg_ORD = 1; ctx.rerender(); }),
    toOrdItem: only('toOrdItem', (el, ctx) => { ctx.L.tab = 'ORD'; ['o_cat', 'o_st', 'o_ost', 'o_per', 'o_key'].forEach((k) => delete ctx.L[k]); ctx.L.o_q = (S.item(ctx.s, el.dataset.p) || {}).name || ''; ctx.L.pg_ORD = 1; ctx.rerender(); }),
    toLed: only('toLed', (el, ctx) => { ctx.L.tab = 'LED'; ['l_wh', 'l_type', 'l_q'].forEach((k) => delete ctx.L[k]); ctx.L.l_item = el.dataset.p; ctx.L.pg_LED = 1; ctx.rerender(); }),
    clearKey: only('clearKey', (el, ctx) => { delete ctx.L.o_key; ctx.rerender(); }),
    card: only('card', (el, ctx) => { ctx.L.o_ost = ctx.L.o_ost === el.dataset.v ? '' : el.dataset.v; ctx.L.pg_ORD = 1; ctx.rerender(); }),
    toJourney: only('toJourney', (el, ctx) => journeyFor(ctx, el.dataset.k)),
    openJourney: only('openJourney', (el, ctx) => { const m = ctx.s.mrfs.find((x) => x.id === el.dataset.m); if (!m) return ui.toast('Order tidak tersedia', 'bad'); ui.closeModal(); HAWK.go(62, { mrf: m.id, line: +el.dataset.li, item: el.dataset.it, from: 40 }); }),
    trk: only('trk', (el, ctx) => { const r = track(ctx).find((x) => x.key === el.dataset.k); if (r) trackingModal(ctx, r); else ui.toast('Data tidak tersedia', 'bad'); }),
    export: only('export', (el, ctx) => exportXlsx(ctx)),
    p_cat: setF('p_cat'),
    p_st: setF('p_st'),
    pSave: only('pSave', (el, ctx) => prodSave(ctx)),
    pSug: only('pSug', (el, ctx) => { const c = S.pmSuggestCode(ctx.s, ctx.val('nv40-pf-cat')); const h = document.getElementById('nv40-pf-sughint'); if (!c) { if (h) h.textContent = 'Belum ada pola kode di kategori ini — isi Item Code manual.'; return; } document.getElementById('nv40-pf-code').value = c; if (h) h.textContent = 'Usulan ' + c + ' (prefix kategori yang sudah ada). Boleh diubah.'; }),
    pBar: only('pBar', (el, ctx) => { const b = document.getElementById('nv40-pf-bar'); if (b.value.trim()) return ui.toast('Barcode sudah terisi — kosongkan dulu bila memang tidak ada barcode pabrik', 'bad'); b.value = S.pmNextBarcode(ctx.s); }),
    pUnitChk: only('pUnitChk', (el, ctx) => { const known = U.uniq(ctx.s.items.map((i) => String(i.unit || '').toLowerCase())); const w = document.getElementById(el.id === 'nv40-pf-unit' ? 'nv40-pf-unitwarn-unit' : 'nv40-pf-unitwarn-punit'); const val = el.value.trim().toLowerCase(); if (w) w.textContent = val && !known.includes(val) ? 'Satuan baru — belum dipakai produk lain. Pastikan penulisannya benar.' : ''; }),
    pPhDel: only('pPhDel', (el, ctx) => { ctx.L.pph.splice(+el.dataset.i, 1); const b = document.getElementById('nv40-pf-photos'); if (b) b.outerHTML = pPhotos(ctx.L); }),
    pPhFile: only('pPhFile', (el, ctx) => { const file = el.files && el.files[0]; if (!file || !/^image\//.test(file.type)) return ui.toast('Pilih file gambar', 'bad'); const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 640 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); (ctx.L.pph = ctx.L.pph || []).push(c.toDataURL('image/jpeg', 0.8)); const b = document.getElementById('nv40-pf-photos'); if (b) b.outerHTML = pPhotos(ctx.L); }; img.src = r.result; }; r.readAsDataURL(file); }),
    pdet: only('pdet', (el, ctx) => prodDetail(ctx, el.dataset.p)),
    pnew: only('pnew', (el, ctx) => prodForm(ctx, null)),
    pedit: only('pedit', (el, ctx) => prodForm(ctx, el.dataset.p)),
    pToItem: only('pToItem', (el, ctx) => { ui.closeModal(); ctx.L.tab = 'ITEM'; ctx.L.i_item = el.dataset.p; ctx.rerender(); }),
  });
  HAWK.nv40Asset = { track, render, regRows, OST, CARDS, ledRows, ordersOf, journeyFor, useRows, mmRows };
})();

/* ======================================================================
   NV-46 Inventory Accuracy Center — NP-HAWK-FINANCE-NV46-001 (Aji, 2026-12-10; keputusan D1–D20,
   approval adjustment hanya Asri & Meli, posting oleh Inventory PIC). Role ASSET: 5 tab (2 monitoring, 3 working).
   SUPERVISOR = proxy Outlet (D9): buat opname cabang, Reason & Evidence, Request Recount.
   FINANCE (Asri/Meli): kartu approval Stock Adjustment.
   STANDARDIZATION-001 S2/S3 (Aji, 17 Des 2026): OWNER, BU_MANAGER, WAREHOUSE, FINANCE memakai Center 5 tab yang sama (read-only;
   aksi iac/adj tetap ASSET via contract). Alur opname Gudang lama (opname.start/submit/approve) DIPERTAHANKAN apa adanya di
   bagian "Opname Gudang (alur lama)" sampai PIC Gudang + Accounting memutuskan (S3).
   Semua aksi lewat HAWK.api (kontrak iac.* / adj.*, status TO VERIFY / NEW INTEGRATION REQUIRED) — DEMO.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const IAC = S.IAC;

  const TABS = { DASH: 'Stock Opname Dashboard', SO: 'Stock Opname', DISC: 'Stock Discrepancy', ADJ: 'Stock Adjustment', HIST: 'Opname & Adjustment History' };
  const OPST = {
    PLANNED: ['Not Started', ''], COUNTING: ['In Progress', 'info'], SUBMITTED: ['Pending Review', 'warn'], INVESTIGATION: ['Pending Investigation', 'warn'],
    ADJUSTMENT: ['Pending Adjustment', 'gold'], NO_ADJUSTMENT: ['No Need Adjustment', 'ok'], COMPLETED: ['Completed', 'ok'], CANCELLED: ['Cancelled', 'bad'], APPROVED: ['Completed (alur lama)', 'ok'],
  };
  const DST = {
    PENDING_INVESTIGATION: ['Pending Investigation', 'warn'], WAITING_OUTLET: ['Waiting Outlet Response', 'info'], RESPONSE_RECEIVED: ['Response Received', 'gold'], RECOUNT_REQUIRED: ['Recount Required', 'warn'],
    UNDER_REVIEW: ['Under Review', 'info'], CORRECTION_REQUIRED: ['Correction Required', 'warn'], ADJUSTMENT_REQUIRED: ['Adjustment Required', 'gold'], NO_ADJUSTMENT: ['No Need Adjustment', 'ok'], CORRECTED: ['Corrected (source)', 'ok'], ADJUSTED: ['Adjusted', 'ok'],
  };
  const AST = { DRAFT: ['Draft', ''], PENDING_APPROVAL: ['Pending Approval', 'warn'], RETURNED: ['Returned', 'warn'], REJECTED: ['Rejected', 'bad'], APPROVED: ['Approved', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const PST = { NOT_POSTED: ['Not Posted', ''], POSTED: ['Posted', 'ok'] };
  const ACT = { NO_ADJUSTMENT: 'No Need Adjustment', CORRECTION: 'Correction Required', CORRECTED: 'Koreksi sumber terkonfirmasi', ADJUST: 'Adjustment Required', REVIEW: 'Under Review' };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir' };
  const PAGE_SIZES = [10, 25, 50];
  const dash = '<span class="muted nv46-na">—</span>';
  const bdg = (m, k, cls) => { const x = m[k] || [k, '']; return `<span class="badge ${x[1]} ${cls || ''}" data-st="${esc(k)}">${esc(x[0])}</span>`; };
  const n = (v) => (v === null || v === undefined ? dash : esc(String(v)));
  const sgn = (v) => (v === null || v === undefined ? dash : v === 0 ? '0' : `<b class="${v < 0 ? 'bad-t' : 'ok-t'}">${v > 0 ? '+' : ''}${v}</b>`);
  const rp = (v) => (v === null || v === undefined ? `<span class="muted nv46-na" title="Harga master tidak tersedia — bukan nol">n/a</span>` : U.rp(v));
  const dt = (v) => (v ? U.datetime(v) : dash);
  const dd = (v) => (v ? U.date(v) : dash);
  const who = (s, id) => (id ? esc(S.userName(s, id)) : dash);
  const matchQ = (q, ...vals) => !q || vals.some((v) => String(v || '').toLowerCase().includes(q));
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    const t = String(s.meta.demoDate).slice(0, 7);
    const [y, m] = t.split('-').map(Number);
    const ym = (k) => new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7);
    const x = String(d || '').slice(0, 7);
    if (per === 'MTD') return x === t;
    if (per === 'PREV') return x === ym(1);
    if (per === 'L3M') return x >= ym(2) && x <= t;
    return true;
  };

  /* ---------- model ---------- */
  const whOf = (s, o) => S.wh(s, o.wh) || {};
  const buName = (s, org) => { const b = S.buOf(s, org); return b ? S.orgName(s, b) : '—'; };
  const allOps = (ctx) => (ctx.s.opnames || []).filter((o) => ctx.inScope(whOf(ctx.s, o).org));
  const counted = (o) => o.lines.filter((l) => l.counted !== null && l.counted !== undefined).length;
  const discN = (o) => (['PLANNED', 'COUNTING'].includes(o.status) ? null : o.lines.filter((l) => S.iacVar(l) !== null && S.iacVar(l) !== 0).length);
  const prog = (o) => (o.lines.length ? Math.round((counted(o) / o.lines.length) * 100) : 0);
  const isOpen = (o) => IAC.OPEN.includes(o.status);
  const adjOpen = (a) => !['REJECTED', 'CANCELLED'].includes(a.status) && a.posting !== 'POSTED';
  const allAdj = (ctx) => (ctx.s.adjustments || []).filter((a) => ctx.inScope((S.wh(ctx.s, a.wh) || {}).org));
  const opOf = (s, id) => (s.opnames || []).find((o) => o.id === id);
  // Status & variance per baris (dipakai render dan pembaruan langsung saat mengetik). Presisi: bilangan bulat ≥ 0 (aturan engine iac.saveCount).
  const cntBadge = (raw, system) => {
    if (raw === '' || raw === null || raw === undefined) return '<span class="badge nv46-cst" data-st="NC">Not Counted</span>';
    if (!/^\d+$/.test(String(raw))) return '<span class="badge bad nv46-cst" data-st="INV">Invalid</span>';
    return +raw === system ? '<span class="badge ok nv46-cst" data-st="MATCH">Match</span>' : '<span class="badge warn nv46-cst" data-st="DISC">Discrepancy</span>';
  };
  const cntVar = (raw, system) => (raw === '' || raw === null || raw === undefined || !/^\d+$/.test(String(raw)) || system === null ? null : +raw - system);
  function discRows(ctx) {
    const { s } = ctx;
    const out = [];
    allOps(ctx).filter((o) => o.v2).forEach((o) => o.lines.forEach((l, li) => {
      if (!l.disc) return;
      const it = S.item(s, l.item) || {};
      const v = S.iacVar(l);
      const resp = l.disc.responses[l.disc.responses.length - 1];
      const note = l.disc.notes[l.disc.notes.length - 1];
      const adj = (s.adjustments || []).filter((a) => a.opname === o.id && a.li === li);
      out.push({ o, l, li, it, v, val: S.iacValue(s, l.item, v), resp, note, adj, key: o.id + '#' + li, org: whOf(s, o).org, outlet: whOf(s, o).name, reason: resp ? resp.reason : null, st: l.disc.status, date: o.date });
    }));
    return out;
  }
  function histRows(ctx) {
    const { s } = ctx;
    const ops = allOps(ctx).filter((o) => IAC.FINAL.includes(o.status)).map((o) => {
      const h = (o.history || []).find((x) => x.action === 'APPROVE');
      const adjs = (s.adjustments || []).filter((a) => a.opname === o.id && a.posting === 'POSTED');
      return { kind: 'SO', id: o.id, doc: o, type: 'Stock Opname', org: whOf(s, o).org, outlet: whOf(s, o).name, date: o.date, done: o.completedAt || (h && h.ts), by: o.completedBy || (h && h.by), total: o.lines.length, disc: discN(o), value: adjs.length ? U.sum(adjs, (a) => a.value || 0) : null, fin: o.status, items: o.lines.map((l) => l.item) };
    });
    const adjs = allAdj(ctx).filter((a) => a.posting === 'POSTED' || ['REJECTED', 'CANCELLED'].includes(a.status)).map((a) => {
      const last = (a.history || [])[a.history.length - 1] || {};
      return { kind: 'ADJ', id: a.id, doc: a, type: 'Stock Adjustment', org: (S.wh(s, a.wh) || {}).org, outlet: S.whName(s, a.wh), date: a.date, done: a.postedAt || last.ts, by: a.postedBy || last.by, total: null, disc: null, value: a.value, fin: a.posting === 'POSTED' ? 'POSTED' : a.status, items: [a.item], opname: a.opname };
    });
    return ops.concat(adjs).sort((a, b) => String(b.done || '').localeCompare(String(a.done || '')));
  }
  const FIN = { NO_ADJUSTMENT: 'No Need Adjustment', COMPLETED: 'Completed', APPROVED: 'Completed (alur lama)', POSTED: 'Posted', CANCELLED: 'Cancelled', REJECTED: 'Rejected' };
  const itemQ = (s, ids) => ids.map((i) => { const it = S.item(s, i) || {}; return `${it.name || ''} ${it.barcode || ''} ${i}`; }).join(' ');

  /* ---------- filtering per tab (dipakai render, kartu & export) ---------- */
  const typeOk = (L, o) => !L.chipType || (o && o.type === L.chipType);
  function dashOps(ctx) { const { s, L } = ctx; return allOps(ctx).filter((o) => (!L.d_per || inPeriod(s, L.d_per, o.date) || isOpen(o)) && (!L.d_type || o.type === L.d_type) && (!L.d_st || o.status === L.d_st)); }
  function soRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.so_q || '').trim().toLowerCase();
    return allOps(ctx).filter((o) => {
      if (L.so_st === 'ALL') { /* kartu Total Opname: semua dokumen */ } else if (L.so_st) { if (o.status !== L.so_st) return false; } else if (!isOpen(o)) return false;
      if (L.so_type && o.type !== L.so_type) return false;
      if (L.so_cat && !o.lines.some((l) => (S.item(s, l.item) || {}).cat === L.so_cat)) return false;
      if (L.so_per && !(inPeriod(s, L.so_per, o.date) || isOpen(o))) return false;
      return matchQ(q, o.id, itemQ(s, o.lines.map((l) => l.item)));
    });
  }
  function dRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.di_q || '').trim().toLowerCase();
    return discRows(ctx).filter((r) => (!L.di_ref || r.o.id === L.di_ref) && (!L.di_per || inPeriod(s, L.di_per, r.date) || !IAC.RESOLVED.includes(r.st)) && (!L.di_cat || r.it.cat === L.di_cat) && (!L.di_type || (L.di_type === 'SHORT' ? r.v < 0 : r.v > 0)) && (!L.di_st || r.st === L.di_st) && (!L.di_rs || r.reason === L.di_rs) && matchQ(q, r.o.id, r.it.name, r.it.barcode, r.l.item));
  }
  function aRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.a_q || '').trim().toLowerCase();
    return allAdj(ctx).filter((a) => (!L.a_unf || adjOpen(a)) && typeOk(L, opOf(s, a.opname)) && (!L.a_per || inPeriod(s, L.a_per, a.date) || adjOpen(a)) && (!L.a_rs || a.reason === L.a_rs) && (!L.a_ap || a.status === L.a_ap) && (!L.a_ps || a.posting === L.a_ps) && matchQ(q, a.id, a.opname, itemQ(s, [a.item])));
  }
  function hRows(ctx) {
    const { s, L } = ctx;
    const q = String(L.h_q || '').trim().toLowerCase();
    return histRows(ctx).filter((r) => (!L.chipType || (r.kind === 'SO' ? r.doc.type === L.chipType : typeOk(L, opOf(s, r.opname)))) && (!L.h_per || inPeriod(s, L.h_per, r.date)) && (!L.h_doc || r.kind === L.h_doc) && (!L.h_fin || r.fin === L.h_fin) && matchQ(q, r.id, r.opname, itemQ(s, r.items)));
  }

  /* ---------- UI helpers ---------- */
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { from: (pg - 1) * ps, ps, html: (shown) => `<div class="row nv2-pager nv40-pager"><span class="tiny muted" id="nv46-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv46-ps">Baris</label><select class="inp sm" id="nv46-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((x) => `<option value="${x}" ${x === ps ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>` };
  }
  const sel = (id, ch, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="${ch}">${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  function scopeSel(ctx) {
    const { s, user } = ctx;
    if (ctx.scope.fixed) return HAWK.fixedScopeSel(ctx); // STANDARDIZATION-001: Staff/Supervisor terkunci ke cabangnya
    const myBus = S.bus(s).filter((b) => (user.scope || []).some((x) => x === b.id || S.buOf(s, x) === b.id));
    const bu = myBus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
    const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
    const br = outlets.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';
    return `<div class="field"><label for="nv46-bu">Business Unit</label><select class="inp" id="nv46-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv46-br">Outlet</label><select class="inp" id="nv46-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
  }
  const searchBar = (v) => `<div class="nv2-search nv40-search"><input class="inp" id="nv46-q" type="search" value="${esc(v || '')}" placeholder="Cari item, barcode atau nomor dokumen..." aria-label="Cari" data-ch="q"><button class="btn sm ghost" data-a="reset" id="nv46-reset">↺ Reset Filter</button></div>`;
  const exportBar = (rows) => `<div class="row nv40-exp"><span class="tiny muted">Export mengikuti tab, filter & scope aktif.</span><button class="btn sm" data-a="export" id="nv46-export" ${rows ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;
  const perSel = (id, ch, cur, label) => sel(id, ch, label || 'Periode', null, Object.entries(PERIODS), cur);
  const typeOpts = Object.entries(IAC.TYPES);
  const opStOpts = Object.keys(OPST).filter((k) => k !== 'APPROVED').map((k) => [k, OPST[k][0]]);
  const chips = (L) => (L.chipType ? `<div class="row nv40-chip" id="nv46-chip"><span class="badge gold">Jenis opname: ${esc(IAC.TYPES[L.chipType])}</span><button class="link small" data-a="clearChip">Hapus filter ×</button></div>` : '') + (L.a_unf && L.tab === 'ADJ' ? `<div class="row nv40-chip" id="nv46-unf"><span class="badge gold">Adjustment belum selesai</span><button class="link small" data-a="clearUnf">Hapus filter ×</button></div>` : '') + (L.di_ref && L.tab === 'DISC' ? `<div class="row nv40-chip" id="nv46-ref"><span class="badge gold">Ref. ${esc(L.di_ref)}</span><button class="link small" data-a="clearRef">Hapus filter ×</button></div>` : '');
  const canAct = (ctx, op) => ctx.can(op);

  /* ---------- tabs ---------- */
  function dashTab(ctx) {
    const { s, L } = ctx;
    const ops = dashOps(ctx);
    const ids = new Set(ops.map((o) => o.id));
    const pendAdj = allAdj(ctx).filter((a) => adjOpen(a) && ids.has(a.opname));
    const C = [
      ['TOTAL', 'Total Opname', ops.length, 'dokumen opname'],
      ['PLANNED', 'Not Started', ops.filter((o) => o.status === 'PLANNED').length, 'dokumen terdaftar'],
      ['COUNTING', 'In Progress', ops.filter((o) => o.status === 'COUNTING').length, 'dokumen dihitung'],
      ['SUBMITTED', 'Pending Review', ops.filter((o) => o.status === 'SUBMITTED').length, 'dokumen'],
      ['NO_ADJUSTMENT', 'No Need Adjustment', ops.filter((o) => o.status === 'NO_ADJUSTMENT').length, 'dokumen final'],
      ['PADJ', 'Pending Adjustment', pendAdj.length, 'dokumen adjustment'],
    ];
    const cards = `<div class="nv40-cards nv46-cards" id="nv46-cards">${C.map(([k, l, v, u]) => `<button class="card nv40-card nv46-card" data-a="dcard" data-v="${k}" data-k="${k}"><span class="tiny muted">${l}</span><b class="nv40-cnum nv46-cnum">${v}</b><span class="tiny muted">${u}</span></button>`).join('')}</div><p class="tiny muted">Kartu tidak saling eksklusif: Total = semua dokumen opname; Pending Adjustment menghitung <b>dokumen adjustment</b> yang belum diposting/ditolak/dibatalkan.</p>`;
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${perSel('nv46-d-per', 'd_per', L.d_per)}${sel('nv46-d-type', 'd_type', 'Stock Opname Type', 'Semua jenis', typeOpts, L.d_type)}${sel('nv46-d-st', 'd_st', 'Stock Opname Status', 'Semua status', opStOpts, L.d_st)}</div></div>`;
    const prg = ops.filter((o) => ['PLANNED', 'COUNTING', 'SUBMITTED'].includes(o.status));
    const table = ui.table([
      { h: 'Outlet', f: (o) => esc(whOf(s, o).name) }, { h: 'Stock Opname Ref.', f: (o) => `<span class="mono small">${esc(o.id)}</span>` },
      { h: 'Total Item', num: true, f: (o) => o.lines.length }, { h: 'Counted Item', num: true, f: (o) => counted(o) },
      { h: 'Progress', num: true, f: (o) => prog(o) + '%' }, { h: 'Status', f: (o) => bdg(OPST, o.status, 'nv46-ost') },
      { h: '', f: (o) => `<div class="nv46-bar" role="progressbar" aria-valuenow="${prog(o)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${prog(o)}%"></span></div>` },
    ], prg, { empty: 'Belum ada stock opname yang berjalan di scope ini.', rowCls: () => 'nv46-prow', rowAttr: (o) => `data-a="openSo" data-p="${esc(o.id)}" tabindex="0" style="cursor:pointer"` });
    return `${filt}${cards}<div class="card"><div class="card-head"><h3>Stock Opname Progress by Outlet</h3><span class="r tiny muted">Progress = item terhitung valid / item wajib (0 = hitungan sah; kosong = belum)</span></div>${table}</div>`;
  }

  function soTab(ctx) {
    const { s, L } = ctx;
    if (L.so_id && opOf(s, L.so_id) && ctx.inScope(whOf(s, opOf(s, L.so_id)).org)) return soDetail(ctx, opOf(s, L.so_id));
    const cats = U.uniq(s.items.map((i) => i.cat)).map((c) => [c, c]);
    const rows = soRows(ctx);
    const pg = pager(L, 'SO', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'No. Stock Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>${o.v2 ? '' : ' <span class="badge" title="Dokumen alur lama (Gudang)">lama</span>'}` },
      { h: 'Business Unit', f: (o) => esc(buName(s, whOf(s, o).org)) }, { h: 'Outlet', f: (o) => esc(whOf(s, o).name) },
      { h: 'Stock Opname Date', f: (o) => dd(o.date) }, { h: 'Stock Cut-off', f: (o) => (o.v2 ? (o.cutoff ? U.datetime(o.cutoff) : '<span class="muted tiny">saat Mulai Hitung</span>') : dt(o.date)) },
      { h: 'PIC', f: (o) => who(s, o.pic || (o.history && o.history[0] && o.history[0].by)) }, { h: 'Total Item', num: true, f: (o) => o.lines.length },
      { h: 'Counted Item', num: true, f: (o) => counted(o) }, { h: 'Discrepancy Item', num: true, f: (o) => n(discN(o)) }, { h: 'Progress', num: true, f: (o) => prog(o) + '%' },
      { h: 'Status', f: (o) => bdg(OPST, o.status, 'nv46-ost') }, { h: 'Aksi', f: (o) => `<button class="btn sm ghost nv46-open" data-a="openSo" data-p="${esc(o.id)}">Detail</button>` },
    ], page, { empty: 'Tidak ada stock opname sesuai filter.', rowCls: () => 'nv46-sorow', rowAttr: (o) => `data-id-op="${esc(o.id)}" data-st="${o.status}"` });
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${perSel('nv46-so-per', 'so_per', L.so_per)}${sel('nv46-so-type', 'so_type', 'Stock Opname Type', 'Semua jenis', typeOpts, L.so_type)}${sel('nv46-so-st', 'so_st', 'Stock Opname Status', 'Belum selesai (default)', [['ALL', 'Semua (termasuk final)'], ...opStOpts], L.so_st)}${sel('nv46-so-cat', 'so_cat', 'Item Category', 'Semua kategori', cats, L.so_cat)}</div>${searchBar(L.so_q)}${chips(L)}</div>`;
    const create = canAct(ctx, 'iac.create') ? `<button class="btn" data-a="cNew" id="nv46-new-so">+ Stock Opname</button>` : '';
    return `<div class="row nv46-acts">${create}</div>${filt}<div class="card nv46-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }

  /* NP-HAWK-FINANCE-NV46-STOCK-COUNT-001: kontainer memakai data-op-id / data-adj-id, BUKAN data-id — data-id dipakai shell.js
     sebagai pemicu drawer dokumen (JSON + audit) untuk klik di mana pun di dalamnya, termasuk input Physical Stock. */
  function soDetail(ctx, o) {
    const { s, L } = ctx;
    const w = whOf(s, o);
    const draft = (L.cnt && L.cnt[o.id]) || {};
    const dirty = Object.keys(draft).some((i) => String(draft[i]) !== String(o.lines[i].counted === null ? '' : o.lines[i].counted));
    const valOf = (l, i) => (draft[i] !== undefined ? draft[i] : l.counted === null ? '' : l.counted);
    const lineSt = (l, i) => cntBadge(o.status === 'COUNTING' ? valOf(l, i) : l.counted, l.system);
    const varOf = (l, i) => cntVar(o.status === 'COUNTING' ? valOf(l, i) : l.counted, l.system);
    const detail = ui.table([
      { h: 'No', num: true, f: (l, i) => i + 1 }, { h: 'Barcode', f: (l) => `<span class="mono tiny">${esc((S.item(s, l.item) || {}).barcode || '')}</span>` },
      { h: 'Item', f: (l) => esc(S.itemName(s, l.item)) }, { h: 'Unit', f: (l) => esc((S.item(s, l.item) || {}).unit || '') },
      { h: 'System Stock', num: true, f: (l) => (l.system === null ? '<span class="muted tiny">snapshot saat mulai</span>' : `${l.system}${l.recounts && l.recounts.length ? ` <span class="badge" title="Snapshot baru saat recount">recount</span>` : ''}`) },
      { h: 'Physical Stock', num: true, f: (l, i) => (o.status === 'COUNTING' && canAct(ctx, 'iac.saveCount') ? `<input class="qty nv46-in" type="number" min="0" step="1" inputmode="numeric" id="nv46-c-${i}" value="${esc(String(valOf(l, i)))}" data-in="cnt" data-op="${esc(o.id)}" data-k="${i}" aria-label="Physical stock ${esc(S.itemName(s, l.item))}">` : n(l.counted)) },
      { h: 'Variance', num: true, f: (l, i) => sgn(varOf(l, i)) }, { h: 'Status', f: (l, i) => lineSt(l, i) },
    ], o.lines, { rowCls: () => 'nv46-crow' });
    const kv = [['No. Stock Opname', `<span class="mono">${esc(o.id)}</span>`], ['Stock Opname Type', esc(IAC.TYPES[o.type] || 'Alur lama (Gudang)')], ['Business Unit', esc(buName(s, w.org))], ['Outlet', esc(w.name)], ['Stock Opname Date', dd(o.date)], ['Stock Cut-off / Snapshot', o.v2 ? (o.cutoff ? `${U.datetime(o.cutoff)} <span class="tiny muted">(snapshot sistem, read-only)</span>` : '<span class="muted">Diambil otomatis saat Mulai Hitung</span>') : dt(o.date)], ['Item Category', esc(o.cat || '—')], ['PIC', who(s, o.pic)], ['Dibuat oleh', `${who(s, o.createdBy)} · ${dt(o.createdAt)}`], ['Status', bdg(OPST, o.status, 'nv46-ost')], ['Catatan', esc(o.note || '—')]];
    const total = o.lines.length;
    const cn = counted(o);
    const matched = o.lines.filter((l) => S.iacVar(l) === 0).length;
    const review = !['PLANNED', 'COUNTING'].includes(o.status) ? `<div class="nv46-rev" id="nv46-review"><div><span class="tiny muted">Total Item</span><b>${total}</b></div><div><span class="tiny muted">Counted Item</span><b>${cn}</b></div><div><span class="tiny muted">Matched Item</span><b>${matched}</b></div><div><span class="tiny muted">Discrepancy Item</span><b>${n(discN(o))}</b></div><div><span class="tiny muted">Snapshot</span><b class="small">${dt(o.cutoff)}</b></div></div>` : '';
    const open = o.lines.filter((l) => l.disc && !IAC.RESOLVED.includes(l.disc.status)).length;
    let acts = '';
    if (o.v2 && canAct(ctx, 'iac.start')) {
      if (o.status === 'PLANNED') acts = `<button class="btn" data-a="soStart" data-p="${esc(o.id)}" id="nv46-start">Start Counting</button>`;
      if (o.status === 'COUNTING') acts = `<button class="btn ghost" data-a="soSave" data-p="${esc(o.id)}" id="nv46-save">Save Draft</button><button class="btn" data-a="soSubmit" data-p="${esc(o.id)}" id="nv46-submit">Submit for Review</button>`;
      if (['PLANNED', 'COUNTING'].includes(o.status)) acts += `<input class="inp" id="nv46-cancel-r" placeholder="Alasan pembatalan" style="max-width:220px"><button class="btn ghost" data-a="soCancel" data-p="${esc(o.id)}" id="nv46-cancel">Batalkan</button>`;
      if (o.status === 'SUBMITTED') acts = `<button class="btn" data-a="soReview" data-p="${esc(o.id)}" id="nv46-rev-btn">Review selesai — ${discN(o) ? 'lanjut investigasi selisih' : 'No Need Adjustment'}</button>`;
      if (['INVESTIGATION', 'ADJUSTMENT'].includes(o.status)) acts = `<button class="btn ghost" data-a="toDisc" data-p="${esc(o.id)}" id="nv46-to-disc">Buka Stock Discrepancy (${open} terbuka)</button><button class="btn" data-a="soFinal" data-p="${esc(o.id)}" id="nv46-final" ${open ? 'disabled title="Masih ada selisih yang belum selesai"' : ''}>Finalize</button>`;
    }
    const histList = (o.history || []).map((h) => `<li><span class="mono tiny">${esc(U.datetime(h.ts))}</span> · ${esc(h.action)} · ${who(s, h.by)}${h.note ? ` — ${esc(h.note)}` : ''}</li>`).join('');
    return `<div class="card nv46-detail" id="nv46-so-detail" data-op-id="${esc(o.id)}"><div class="card-head"><button class="link small" data-a="soBack" id="nv46-back">← Kembali ke daftar Stock Opname</button>${dirty ? '<span class="badge warn" id="nv46-dirty">Perubahan belum disimpan</span>' : ''}</div>
      <dl class="kv nv46-kv">${kv.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>${review}
      <h4 style="margin:14px 0 6px">Stock Count Detail</h4>${detail}
      ${o.status === 'COUNTING' ? '<p class="tiny muted">Physical Stock: bilangan bulat ≥ 0 (satuan item tidak pecahan). Kosong = Not Counted; 0 = hitungan sah. Submit memerlukan semua item terhitung.</p>' : ''}
      <div class="row nv46-acts" style="margin-top:10px">${acts}</div>
      <details class="nv46-hist"><summary class="small">Riwayat dokumen (${(o.history || []).length})</summary><ul class="tiny">${histList}</ul></details></div>`;
  }

  function discTab(ctx) {
    const { s, L } = ctx;
    const rows = dRows(ctx);
    const short = rows.filter((r) => r.v < 0);
    const sur = rows.filter((r) => r.v > 0);
    const sum = (a) => (a.some((r) => r.val === null) ? null : U.sum(a, (r) => Math.abs(r.val)));
    const sv = sum(short), uv = sum(sur);
    const cards = `<div class="nv46-cards3" id="nv46-dcards"><div class="card nv46-vcard" data-k="SHORT"><span class="tiny muted">Shortage Value</span><b class="bad-t">${rp(sv)}</b><span class="tiny muted">${short.length} baris kurang</span></div><div class="card nv46-vcard" data-k="SURPLUS"><span class="tiny muted">Surplus Value</span><b class="ok-t">${rp(uv)}</b><span class="tiny muted">${sur.length} baris lebih</span></div><div class="card nv46-vcard" data-k="NET"><span class="tiny muted">Net Variance</span><b>${sv === null || uv === null ? rp(null) : U.rp(uv - sv)}</b><span class="tiny muted">Surplus − Shortage · harga master item (demo)</span></div></div>`;
    const cats = U.uniq(s.items.map((i) => i.cat)).map((c) => [c, c]);
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${perSel('nv46-di-per', 'di_per', L.di_per)}${sel('nv46-di-cat', 'di_cat', 'Item Category', 'Semua kategori', cats, L.di_cat)}${sel('nv46-di-type', 'di_type', 'Discrepancy Type', 'Semua', [['SHORT', 'Shortage (kurang)'], ['SURPLUS', 'Surplus (lebih)']], L.di_type)}${sel('nv46-di-st', 'di_st', 'Investigation Status', 'Semua status', Object.entries(DST).map(([k, v]) => [k, v[0]]), L.di_st)}${sel('nv46-di-rs', 'di_rs', 'Reason', 'Semua alasan', Object.entries(IAC.REASONS), L.di_rs)}</div>${searchBar(L.di_q)}${chips(L)}</div>`;
    const pg = pager(L, 'DISC', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'Ref. Stock Opname', f: (r) => `<span class="mono small">${esc(r.o.id)}</span>` }, { h: 'Outlet', f: (r) => esc(r.outlet) }, { h: 'Item', f: (r) => esc(r.it.name) }, { h: 'Unit', f: (r) => esc(r.it.unit) },
      { h: 'System Stock', num: true, f: (r) => n(r.l.system) }, { h: 'Physical Stock', num: true, f: (r) => n(r.l.counted) }, { h: 'Variance Qty', num: true, f: (r) => sgn(r.v) }, { h: 'Variance Value', num: true, f: (r) => rp(r.val) },
      { h: 'Reason', f: (r) => (r.resp ? esc(IAC.REASONS[r.resp.reason]) : dash) }, { h: 'Evidence', f: (r) => (r.resp ? '<span class="badge" title="Penyimpanan lampiran belum tersedia (BLOCKED)">Penjelasan saja</span>' : dash) },
      { h: 'Action Taken', f: (r) => (r.note ? esc(ACT[r.note.action]) : dash) }, { h: 'Status', f: (r) => bdg(DST, r.st, 'nv46-dst') },
      { h: 'Aksi', f: (r) => `<button class="btn sm ghost nv46-inv" data-a="inv" data-p="${esc(r.key)}">Investigasi</button>` },
    ], page, { empty: 'Tidak ada selisih sesuai filter.', rowCls: () => 'nv46-drow', rowAttr: (r) => `data-key="${esc(r.key)}" data-st="${r.st}"` });
    return `${filt}${cards}<div class="card nv46-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }

  function invModal(ctx, key) {
    const { s } = ctx;
    const r = discRows(ctx).find((x) => x.key === key);
    if (!r) return ui.toast('Data selisih tidak tersedia', 'bad');
    const { o, l, li } = r;
    const d = l.disc;
    const resolved = IAC.RESOLVED.includes(d.status);
    const activeAdj = S.iacActiveAdj(s, o.id, li);
    const can = (op) => ctx.can(op);
    const resp = d.responses.length ? d.responses.map((x) => `<div class="nv46-resp"><b>${esc(IAC.REASONS[x.reason])}</b>${x.recount ? ' <span class="badge warn">minta recount</span>' : ''}<div class="small">${esc(x.expl)}</div><div class="tiny muted">oleh ${who(s, x.by)} · ${dt(x.ts)} · Evidence: <span class="badge">lampiran belum tersedia (BLOCKED — storage)</span></div></div>`).join('') : '<p class="small muted">Belum ada respons Outlet. <span class="badge">Evidence: lampiran belum tersedia (BLOCKED — storage)</span></p>';
    const notes = d.notes.length ? `<ul class="small">${d.notes.map((x) => `<li><b>${esc(ACT[x.action])}</b> — ${esc(x.note)} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada catatan investigasi.</p>';
    const reqs = d.requests.length ? `<ul class="small">${d.requests.map((x) => `<li>${esc(x.note)} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada permintaan.</p>';
    const rec = l.recounts.length ? `<ul class="small" id="nv46-recounts">${l.recounts.map((x) => `<li>Sebelumnya fisik ${x.prevCounted} / sistem ${x.prevSystem} (snapshot ${esc(U.datetime(x.prevSnapshot))}) → fisik ${x.counted} / sistem ${x.system} — ${esc(x.reason)} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada recount.</p>';
    const A = [];
    if (!resolved && !activeAdj) {
      if (can('iac.requestReason') && d.status !== 'WAITING_OUTLET') A.push(`<div class="nv46-actrow"><input class="inp" id="nv46-rq-note" placeholder="Catatan permintaan ke Outlet"><button class="btn sm" data-a="rqReason" data-p="${esc(key)}" id="nv46-rq">Request Reason &amp; Evidence</button></div>`);
      if (can('iac.requestRecount') && d.status !== 'RECOUNT_REQUIRED') A.push(`<div class="nv46-actrow"><input class="inp" id="nv46-rc-note" placeholder="Alasan recount"><button class="btn sm ghost" data-a="rqRecount" data-p="${esc(key)}" id="nv46-rc">Request Recount</button></div>`);
      if (can('iac.recount') && d.status === 'RECOUNT_REQUIRED') A.push(`<div class="nv46-actrow"><input class="inp qty" type="number" min="0" step="1" id="nv46-rc-qty" placeholder="Fisik recount" style="max-width:130px"><input class="inp" id="nv46-rc-why" placeholder="Catatan recount"><button class="btn sm" data-a="recount" data-p="${esc(key)}" id="nv46-rc-save">Simpan Recount</button></div><p class="tiny muted">Hasil asli tetap tersimpan; recount memakai snapshot sistem baru saat recount.</p>`);
      if (can('iac.resolve')) {
        const opts = [['REVIEW', 'Review Response (Under Review)'], ['CORRECTION', 'Correction Required'], ...(d.status === 'CORRECTION_REQUIRED' ? [['CORRECTED', 'Koreksi sumber terkonfirmasi (tanpa adjustment)']] : []), ['ADJUST', 'Adjustment Required'], ['NO_ADJUSTMENT', 'No Need Adjustment']];
        A.push(`<div class="nv46-actrow"><select class="inp" id="nv46-res-a" style="max-width:260px">${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select><input class="inp" id="nv46-res-note" placeholder="Catatan investigasi (wajib)"><input class="inp" id="nv46-res-ref" placeholder="Ref. transaksi sumber (opsional)" style="max-width:200px"><button class="btn sm" data-a="resolve" data-p="${esc(key)}" id="nv46-res">Simpan keputusan</button></div>`);
      }
    }
    if (d.status === 'ADJUSTMENT_REQUIRED' && !activeAdj && can('adj.create')) A.push(`<div class="nv46-actrow"><button class="btn sm" data-a="adjFrom" data-p="${esc(key)}" id="nv46-adj-from">+ Buat Stock Adjustment</button></div>`);
    if (activeAdj) A.push(`<p class="small">Adjustment aktif: <span class="mono">${esc(activeAdj.id)}</span> ${bdg(AST, activeAdj.status)} ${bdg(PST, activeAdj.posting)}</p>`);
    const body = `<div class="nv46-invd" id="nv46-invd" data-key="${esc(key)}">
      <h4>1 · Product &amp; Reference</h4><dl class="kv"><dt>Stock Opname</dt><dd class="mono">${esc(o.id)}</dd><dt>Business Unit</dt><dd>${esc(buName(s, r.org))}</dd><dt>Outlet</dt><dd>${esc(r.outlet)}</dd><dt>Item</dt><dd>${esc(r.it.name)} <span class="mono tiny">${esc(l.item)}</span></dd><dt>Unit</dt><dd>${esc(r.it.unit)}</dd></dl>
      <h4>2 · Stock Comparison</h4><dl class="kv"><dt>System Stock (snapshot)</dt><dd>${n(l.system)}</dd><dt>Physical Stock</dt><dd>${n(l.counted)}</dd><dt>Variance Qty</dt><dd>${sgn(r.v)}</dd><dt>Variance Value</dt><dd>${rp(r.val)}</dd><dt>Snapshot</dt><dd>${dt(l.snapAt || o.cutoff)}</dd><dt>Status</dt><dd>${bdg(DST, d.status, 'nv46-dst')}</dd></dl>
      <h4>3 · Outlet Response</h4>${resp}
      <h4>4 · Inventory Investigation</h4><p class="tiny muted">Permintaan ke Outlet:</p>${reqs}<p class="tiny muted">Recount:</p>${rec}<p class="tiny muted">Catatan &amp; keputusan investigasi (terpisah dari respons Outlet):</p>${notes}
      <h4>5 · Related Actions</h4>${A.join('') || '<p class="small muted">Tidak ada aksi untuk status ini.</p>'}<div class="nv46-actrow"><button class="btn sm ghost" data-a="srcTx" data-p="${esc(l.item)}" id="nv46-src">Check Source Transaction (NV-40 Ledger)</button></div></div>`;
    ui.openModal('Investigasi · ' + r.it.name + ' @ ' + r.outlet, body, `<button class="btn ghost" data-close-modal id="nv46-inv-back">← Kembali ke Stock Discrepancy</button>`);
  }

  function adjTab(ctx) {
    const { s, L } = ctx;
    const rows = aRows(ctx);
    const pg = pager(L, 'ADJ', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'No. Adjustment', f: (a) => `<span class="mono small">${esc(a.id)}</span>` }, { h: 'Adjustment Date', f: (a) => dd(a.date) }, { h: 'Ref. Stock Opname', f: (a) => `<span class="mono small">${esc(a.opname)}</span>` },
      { h: 'Outlet', f: (a) => esc(S.whName(s, a.wh)) }, { h: 'Item', f: (a) => esc(S.itemName(s, a.item)) }, { h: 'Unit', f: (a) => esc((S.item(s, a.item) || {}).unit || '') },
      { h: 'Adjustment Qty', num: true, f: (a) => sgn(a.qty) }, { h: 'Adjustment Value', num: true, f: (a) => rp(a.value) }, { h: 'Reason', f: (a) => esc(IAC.REASONS[a.reason] || a.reason) },
      { h: 'Created By', f: (a) => who(s, a.createdBy) }, { h: 'Approved By', f: (a) => who(s, a.approvedBy) }, { h: 'Approval Status', f: (a) => bdg(AST, a.status, 'nv46-ast') }, { h: 'Posting Status', f: (a) => bdg(PST, a.posting, 'nv46-pst') },
      { h: 'Aksi', f: (a) => `<button class="btn sm ${a.status === 'APPROVED' && a.posting === 'NOT_POSTED' ? '' : 'ghost'} nv46-adet" data-a="adjDet" data-p="${esc(a.id)}">${a.status === 'APPROVED' && a.posting === 'NOT_POSTED' ? 'Post' : 'Detail'}</button>` },
    ], page, { empty: 'Tidak ada stock adjustment sesuai filter.', rowCls: () => 'nv46-arow', rowAttr: (a) => `data-id-adj="${esc(a.id)}"` });
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${perSel('nv46-a-per', 'a_per', L.a_per)}${sel('nv46-a-rs', 'a_rs', 'Reason', 'Semua alasan', Object.entries(IAC.REASONS), L.a_rs)}${sel('nv46-a-ap', 'a_ap', 'Approval Status', 'Semua', Object.entries(AST).map(([k, v]) => [k, v[0]]), L.a_ap)}${sel('nv46-a-ps', 'a_ps', 'Posting Status', 'Semua', Object.entries(PST).map(([k, v]) => [k, v[0]]), L.a_ps)}</div>${searchBar(L.a_q)}${chips(L)}</div>`;
    const create = ctx.can('adj.create') ? `<button class="btn" data-a="adjNew" id="nv46-new-adj">+ Adjustment</button>` : '';
    return `<div class="row nv46-acts">${create}<span class="tiny muted">Approval: Finance Manager (Asri) / GA Supervisor (Meli). Posting: Inventory PIC setelah Approved. Jurnal ke GL tetap direview Finance di NV-51.</span></div>${filt}<div class="card nv46-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }

  function adjModal(ctx, id) {
    const { s } = ctx;
    const a = (s.adjustments || []).find((x) => x.id === id);
    if (!a) return ui.toast('Adjustment tidak ditemukan', 'bad');
    const o = opOf(s, a.opname);
    const editable = ['DRAFT', 'RETURNED'].includes(a.status) && ctx.can('adj.update');
    const kv = [['No. Adjustment', `<span class="mono">${esc(a.id)}</span>`], ['Adjustment Date', dd(a.date)], ['Business Unit', esc(buName(s, (S.wh(s, a.wh) || {}).org))], ['Outlet', esc(S.whName(s, a.wh))], ['Ref. Stock Opname', `<span class="mono">${esc(a.opname)}</span> · baris ${a.li + 1}`], ['Item', `${esc(S.itemName(s, a.item))} <span class="mono tiny">${esc(a.item)}</span>`], ['Unit', esc((S.item(s, a.item) || {}).unit || '')], ['Adjustment Qty', sgn(a.qty)], ['Adjustment Value', rp(a.value)],
      ['Reason', editable ? `<select class="inp" id="nv46-ae-rs">${Object.entries(IAC.REASONS).map(([k, v]) => `<option value="${k}" ${k === a.reason ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : esc(IAC.REASONS[a.reason])],
      ['Investigation Notes', editable ? `<input class="inp" id="nv46-ae-notes" value="${esc(a.notes)}">` : esc(a.notes)], ['Evidence', '<span class="badge">Lampiran belum tersedia (BLOCKED — storage)</span>'],
      ['Created By', `${who(s, a.createdBy)} · ${dt(a.createdAt)}`], ['Approval Status', bdg(AST, a.status, 'nv46-ast')], ['Approved By', a.approvedBy ? `${who(s, a.approvedBy)} · ${dt(a.approvedAt)}` : dash], ['Catatan keputusan', esc(a.decisionNote || '—')],
      ['Posting Status', bdg(PST, a.posting, 'nv46-pst')], ['Posted By', a.postedBy ? `${who(s, a.postedBy)} · ${dt(a.postedAt)}` : dash], ['Stock Ledger', a.ledgerRef ? `<span class="mono">${esc(a.ledgerRef)}</span> <button class="link small" data-a="srcTx" data-p="${esc(a.item)}">NV-40</button>` : dash], ['Jurnal (NV-51)', a.journalRef ? `<span class="mono">${esc(a.journalRef)}</span> ${ui.status((s.journals.find((j) => j.id === a.journalRef) || {}).status || '')}` : dash]];
    const A = [];
    if (editable) A.push(`<button class="btn sm ghost" data-a="adjSave" data-p="${esc(a.id)}" id="nv46-ae-save">Save Draft</button>`, `<button class="btn sm" data-a="adjSubmit" data-p="${esc(a.id)}" id="nv46-ae-submit">Submit for Approval</button>`, `<input class="inp" id="nv46-ae-cr" placeholder="Alasan pembatalan" style="max-width:200px"><button class="btn sm ghost" data-a="adjCancel" data-p="${esc(a.id)}" id="nv46-ae-cancel">Batalkan</button>`);
    if (a.status === 'PENDING_APPROVAL') A.push('<span class="badge warn" id="nv46-wait-appr">Menunggu approval Finance (Asri / Meli)</span>');
    if (a.status === 'APPROVED' && a.posting === 'NOT_POSTED' && ctx.can('adj.post')) A.push(`<button class="btn ok" data-a="adjPost" data-p="${esc(a.id)}" id="nv46-post">Post Adjustment</button><span class="tiny muted">Approved / Not Posted — stok belum berubah sampai diposting.</span>`);
    if (a.posting === 'POSTED') A.push('<span class="badge ok" id="nv46-locked">Posted / Locked — tidak dapat diedit; koreksi lewat dokumen baru</span>');
    const histList = (a.history || []).map((h) => `<li><span class="mono tiny">${esc(U.datetime(h.ts))}</span> · ${esc(h.action)} · ${who(s, h.by)}${h.note ? ` — ${esc(h.note)}` : ''}</li>`).join('');
    const body = `<div id="nv46-adjd" data-adj-id="${esc(a.id)}"><dl class="kv nv46-kv">${kv.map(([x, y]) => `<dt>${x}</dt><dd>${y}</dd>`).join('')}</dl><div class="row nv46-acts" style="margin-top:10px">${A.join('')}</div><details class="nv46-hist" open><summary class="small">Riwayat approval & posting</summary><ul class="tiny">${histList}</ul></details>${o ? '' : ''}</div>`;
    ui.openModal('Stock Adjustment · ' + a.id, body, `<button class="btn ghost" data-close-modal id="nv46-adj-back">← Kembali</button>`);
  }

  function adjNewModal(ctx, preKey) {
    const { s } = ctx;
    const cand = discRows(ctx).filter((r) => r.st === 'ADJUSTMENT_REQUIRED' && !S.iacActiveAdj(s, r.o.id, r.li));
    const body = cand.length ? `<div id="nv46-adj-new"><div class="field"><label for="nv46-an-line">Selisih (Adjustment Required)</label><select class="inp" id="nv46-an-line">${cand.map((r) => `<option value="${esc(r.key)}" ${r.key === preKey ? 'selected' : ''}>${esc(r.o.id)} · ${esc(r.it.name)} · ${r.v > 0 ? '+' : ''}${r.v} ${esc(r.it.unit)}</option>`).join('')}</select><span class="hint">Qty = selisih terakhir hasil investigasi (tidak dapat diubah). Sumber lain belum ada di aturan bisnis saat ini.</span></div>
      <div class="field"><label for="nv46-an-rs">Reason</label><select class="inp" id="nv46-an-rs"><option value="">Pilih alasan</option>${Object.entries(IAC.REASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv46-an-notes">Investigation Notes</label><input class="inp" id="nv46-an-notes"></div><div class="field"><label>Evidence</label><span class="badge">Lampiran belum tersedia (BLOCKED — storage)</span></div></div>` : '<p class="small muted" id="nv46-adj-none">Belum ada selisih berstatus "Adjustment Required" tanpa adjustment aktif. Putuskan dulu lewat Stock Discrepancy → Investigasi.</p>';
    ui.openModal('+ Stock Adjustment', body, `<button class="btn ghost" data-close-modal>Batal</button>${cand.length ? '<button class="btn" data-a="adjCreate" id="nv46-an-save">Save Draft</button>' : ''}`);
  }

  function histTab(ctx) {
    const { s, L } = ctx;
    const rows = hRows(ctx);
    const pg = pager(L, 'HIST', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'Reference', f: (r) => `<span class="mono small">${esc(r.id)}</span>` }, { h: 'Document Type', f: (r) => esc(r.type) }, { h: 'Business Unit', f: (r) => esc(buName(s, r.org)) }, { h: 'Outlet', f: (r) => esc(r.outlet) },
      { h: 'Document Date', f: (r) => dd(r.date) }, { h: 'Completed Date', f: (r) => dt(r.done) }, { h: 'Total Item', num: true, f: (r) => n(r.total) }, { h: 'Discrepancy Item', num: true, f: (r) => n(r.disc) },
      { h: 'Adjustment Value', num: true, f: (r) => (r.value === null || r.value === undefined ? dash : U.rp(r.value)) }, { h: 'Completed By', f: (r) => who(s, r.by) },
      { h: 'Final Status', f: (r) => `<span class="badge ${['CANCELLED', 'REJECTED'].includes(r.fin) ? 'bad' : 'ok'} nv46-fin" data-st="${r.fin}">${esc(FIN[r.fin] || r.fin)}</span>` },
      { h: 'Aksi', f: (r) => `<button class="btn sm ghost" data-a="${r.kind === 'SO' ? 'histSo' : 'adjDet'}" data-p="${esc(r.id)}">Detail</button>` },
    ], page, { empty: 'Belum ada dokumen final sesuai filter.', rowCls: () => 'nv46-hrow', rowAttr: (r) => `data-ref="${esc(r.id)}"` });
    const filt = `<div class="card nv40-filter"><div class="nv40-fgrid">${scopeSel(ctx)}${perSel('nv46-h-per', 'h_per', L.h_per)}${sel('nv46-h-doc', 'h_doc', 'Document Type', 'Semua dokumen', [['SO', 'Stock Opname'], ['ADJ', 'Stock Adjustment']], L.h_doc)}${sel('nv46-h-fin', 'h_fin', 'Final Status', 'Semua status final', Object.entries(FIN), L.h_fin)}</div>${searchBar(L.h_q)}${chips(L)}</div>`;
    return `${filt}<div class="card nv46-tablecard"><p class="tiny muted">Read-only. Riwayat dokumen inventory (bukan Activity History pribadi NV-03).</p>${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }

  function soHistModal(ctx, id) {
    const { s } = ctx;
    const o = opOf(s, id);
    if (!o) return;
    const L2 = { cnt: {} };
    const html = soDetail({ ...ctx, L: L2, can: () => false }, o).replace(/<button class="link small" data-a="soBack"[^<]*<\/button>/, '');
    ui.openModal('Stock Opname · ' + o.id + ' (read-only)', html, '<button class="btn ghost" data-close-modal>Tutup</button>');
  }

  function createModal(ctx) {
    const { s, L, user } = ctx;
    const f = (L.cf = L.cf || { type: 'MONTHLY', date: s.meta.demoDate, pic: user.role === 'ASSET' ? user.id : '' });
    const whs = s.warehouses.filter((w) => S.userCovers(s, user, w.org) && (user.role !== 'SUPERVISOR' || (S.org(s, w.org) || {}).type === 'BRANCH'));
    const bus = U.uniq(whs.map((w) => S.buOf(s, w.org)));
    if (!bus.includes(f.bu)) f.bu = bus[0];
    const whIn = whs.filter((w) => S.buOf(s, w.org) === f.bu);
    if (!whIn.some((w) => w.id === f.wh)) f.wh = (whIn[0] || {}).id;
    const items = s.stock.filter((x) => x.wh === f.wh).map((x) => S.item(s, x.item)).filter(Boolean);
    const cats = U.uniq(items.map((i) => i.cat));
    const pics = s.users.filter((u) => ['ASSET', 'WAREHOUSE'].includes(u.role));
    const body = `<div id="nv46-create" class="nv46-form">
      <div class="field"><label>Stock Opname Number</label><input class="inp" value="Otomatis (OP-${esc(String(f.wh || '').slice(3))}-…)" disabled></div>
      ${sel('nv46-c-bu', 'cBu', 'Business Unit', null, bus.map((b) => [b, S.orgName(s, b)]), f.bu)}
      ${sel('nv46-c-wh', 'cWh', 'Outlet / Gudang', null, whIn.map((w) => [w.id, w.name]), f.wh)}
      ${sel('nv46-c-type', 'cType', 'Stock Opname Type', null, typeOpts, f.type)}
      <div class="field"><label for="nv46-c-date">Stock Opname Date</label><input class="inp" type="date" id="nv46-c-date" value="${esc(f.date)}" data-ch="cDate"></div><div class="field"><label for="nv46-c-due">Deadline (opsional)</label><input class="inp" type="date" id="nv46-c-due" value="${esc(f.dueDate || '')}"><span class="hint">Lewat deadline & belum final → insight Overdue Stock Opname</span></div>
      <div class="field"><label>Stock Cut-off</label><input class="inp" value="Otomatis = waktu snapshot saat Start Counting" disabled><span class="hint">Cut-off mundur belum didukung (saldo historis belum terverifikasi).</span></div>
      ${f.type === 'PARTIAL' ? sel('nv46-c-cat', 'cCat', 'Item Category', 'Pilih kategori', cats.map((c) => [c, c]), f.cat) : ''}
      ${f.type === 'SPECIAL' ? `<div class="field"><label>Item (Special)</label><div class="nv46-items">${items.map((i) => `<label class="small"><input type="checkbox" class="nv46-c-item" value="${esc(i.id)}" ${(f.items || []).includes(i.id) ? 'checked' : ''} data-ch="cItem"> ${esc(i.name)}</label>`).join('')}</div></div>` : ''}
      ${sel('nv46-c-pic', 'cPic', 'PIC', 'Pilih PIC', pics.map((u) => [u.id, `${u.name} — ${HAWK.ROLE_LABEL[u.role]}`]), f.pic)}
      <div class="field"><label for="nv46-c-note">Notes</label><input class="inp" id="nv46-c-note" value="${esc(f.note || '')}" data-ch="cNote"></div>
      <div class="field"><label>Status</label><span class="badge">Not Started (otomatis)</span></div></div>`;
    ui.openModal('+ Stock Opname', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="cSave" id="nv46-c-save">Simpan</button>`);
  }

  /* ---------- export ---------- */
  function exportXlsx(ctx) {
    const { s, L } = ctx;
    let head, data, name;
    if (L.tab === 'SO') { head = ['No. Stock Opname', 'Business Unit', 'Outlet', 'Stock Opname Date', 'Stock Cut-off', 'PIC', 'Total Item', 'Counted Item', 'Discrepancy Item', 'Progress %', 'Status']; data = soRows(ctx).map((o) => [o.id, buName(s, whOf(s, o).org), whOf(s, o).name, o.date, o.cutoff || '', S.userName(s, o.pic), o.lines.length, counted(o), discN(o) === null ? '' : discN(o), prog(o), OPST[o.status][0]]); name = 'StockOpname'; }
    else if (L.tab === 'DISC') { head = ['Ref. Stock Opname', 'Outlet', 'Item', 'Kode', 'Unit', 'System Stock', 'Physical Stock', 'Variance Qty', 'Variance Value', 'Reason', 'Action Taken', 'Status']; data = dRows(ctx).map((r) => [r.o.id, r.outlet, r.it.name, r.l.item, r.it.unit, r.l.system, r.l.counted, r.v, r.val === null ? '' : r.val, r.resp ? IAC.REASONS[r.resp.reason] : '', r.note ? ACT[r.note.action] : '', DST[r.st][0]]); name = 'StockDiscrepancy'; }
    else if (L.tab === 'ADJ') { head = ['No. Adjustment', 'Adjustment Date', 'Ref. Stock Opname', 'Outlet', 'Item', 'Unit', 'Adjustment Qty', 'Adjustment Value', 'Reason', 'Created By', 'Approved By', 'Approval Status', 'Posting Status']; data = aRows(ctx).map((a) => [a.id, a.date, a.opname, S.whName(s, a.wh), S.itemName(s, a.item), (S.item(s, a.item) || {}).unit || '', a.qty, a.value === null ? '' : a.value, IAC.REASONS[a.reason], S.userName(s, a.createdBy), a.approvedBy ? S.userName(s, a.approvedBy) : '', AST[a.status][0], PST[a.posting][0]]); name = 'StockAdjustment'; }
    else if (L.tab === 'HIST') { head = ['Reference', 'Document Type', 'Business Unit', 'Outlet', 'Document Date', 'Completed Date', 'Total Item', 'Discrepancy Item', 'Adjustment Value', 'Completed By', 'Final Status']; data = hRows(ctx).map((r) => [r.id, r.type, buName(s, r.org), r.outlet, r.date, r.done || '', r.total === null ? '' : r.total, r.disc === null ? '' : r.disc, r.value === null || r.value === undefined ? '' : r.value, r.by ? S.userName(s, r.by) : '', FIN[r.fin] || r.fin]); name = 'OpnameAdjustmentHistory'; }
    else return;
    const file = `HAWK_NV46_${name}_${s.meta.demoDate}.xlsx`;
    const bytes = HAWK.P7.xlsx([{ name: name.slice(0, 28), rows: [head, ...data] }]);
    HAWK.lastExport = { name: file, rows: data.length, head, data };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    ui.toast(`Export ${data.length} baris`, 'ok', file);
  }

  /* ---------- render ASSET ---------- */
  function render(ctx) {
    const { s, L } = ctx;
    if (ctx.q.r && ctx.q.r !== L._r) {
      Object.keys(L).forEach((k) => !['ps', 'cnt'].includes(k) && delete L[k]);
      L._r = ctx.q.r;
    }
    if (ctx.q.status === 'open' && L._open !== (ctx.q.r || 'open')) { L._open = ctx.q.r || 'open'; L.tab = 'SO'; delete L.so_st; delete L.so_id; }
    if (ctx.q.tab && TABS[ctx.q.tab] && L._qt !== ctx.q.tab + (ctx.q.r || '') + (ctx.q.id || '')) {
      L._qt = ctx.q.tab + (ctx.q.r || '') + (ctx.q.id || '');
      L.tab = ctx.q.tab;
      if (ctx.q.id && ctx.q.tab === 'SO') L.so_id = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'DISC') L.di_ref = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'ADJ') L.a_q = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'HIST') L.h_q = ctx.q.id;
    }
    if (!TABS[L.tab]) L.tab = 'DASH';
    const tabs = `<div class="tabs nv40-tabs nv46-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === L.tab ? 'on' : ''}" role="tab" aria-selected="${k === L.tab}" data-a="tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    let body;
    try {
      body = { DASH: dashTab, SO: soTab, DISC: discTab, ADJ: adjTab, HIST: histTab }[L.tab](ctx);
    } catch (e) {
      body = `<div class="card"><div class="alert bad" id="nv46-error">${ui.icon('alert', 16)}<span>Data Inventory Accuracy Center gagal dimuat: ${esc(e.message || String(e))}. Tidak ada data yang ditampilkan sebagai nol.</span></div></div>`;
    }
    return `<div class="stack nv46"><div class="nv40-head">${HAWK.roleBadge(ctx)} <span class="tiny muted">${TABS[L.tab] && ['DASH', 'HIST'].includes(L.tab) ? 'Monitoring' : 'Working page'}</span></div>${tabs}${body}</div>`;
  }

  /* ---------- Outlet (SUPERVISOR) panel — D9 ---------- */
  function renderOutlet(ctx) {
    const { s, user } = ctx;
    const ops = (s.opnames || []).filter((o) => o.v2 && S.userCovers(s, user, whOf(s, o).org));
    const req = [];
    ops.forEach((o) => o.lines.forEach((l, li) => l.disc && req.push({ o, l, li, key: o.id + '#' + li })));
    const waiting = req.filter((r) => r.l.disc.status === 'WAITING_OUTLET');
    const openDisc = req.filter((r) => !IAC.RESOLVED.includes(r.l.disc.status) && !S.iacActiveAdj(s, r.o.id, r.li));
    const t1 = ui.table([
      { h: 'Stock Opname', f: (r) => `<span class="mono small">${esc(r.o.id)}</span>` }, { h: 'Item', f: (r) => esc(S.itemName(s, r.l.item)) }, { h: 'Sistem', num: true, f: (r) => n(r.l.system) }, { h: 'Fisik', num: true, f: (r) => n(r.l.counted) }, { h: 'Selisih', num: true, f: (r) => sgn(S.iacVar(r.l)) },
      { h: 'Permintaan Inventory', f: (r) => esc((r.l.disc.requests[r.l.disc.requests.length - 1] || {}).note || '') }, { h: 'Aksi', f: (r) => `<button class="btn sm" data-a="oResp" data-p="${esc(r.key)}">Isi Reason &amp; Evidence</button>` },
    ], waiting, { empty: 'Tidak ada permintaan Reason & Evidence untuk cabang Anda.', rowCls: () => 'nv46-orow' });
    const t2 = ui.table([
      { h: 'Stock Opname', f: (r) => `<span class="mono small">${esc(r.o.id)}</span>` }, { h: 'Item', f: (r) => esc(S.itemName(s, r.l.item)) }, { h: 'Selisih', num: true, f: (r) => sgn(S.iacVar(r.l)) }, { h: 'Status', f: (r) => bdg(DST, r.l.disc.status, 'nv46-dst') },
      { h: 'Request Recount', f: (r) => (r.l.disc.status === 'RECOUNT_REQUIRED' ? '<span class="badge warn">Sudah diminta</span>' : `<span class="row" style="gap:6px"><input class="inp sm" id="nv46-orc-${esc(r.key.replace('#', '-'))}" placeholder="Alasan"><button class="btn sm ghost" data-a="oRecount" data-p="${esc(r.key)}">Request Recount</button></span>`) },
    ], openDisc, { empty: 'Tidak ada selisih terbuka di cabang Anda.', rowCls: () => 'nv46-orc' });
    const t3 = ui.table([{ h: 'Stock Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Gudang', f: (o) => esc(whOf(s, o).name) }, { h: 'Jenis', f: (o) => esc(IAC.TYPES[o.type]) }, { h: 'Tanggal', f: (o) => dd(o.date) }, { h: 'Item', num: true, f: (o) => o.lines.length }, { h: 'Status', f: (o) => bdg(OPST, o.status, 'nv46-ost') }], ops, { empty: 'Belum ada stock opname di cabang Anda.' });
    return `<div class="stack nv46 nv46-outlet"><div class="nv40-head"><span class="badge gold">Outlet · ${esc(S.orgName(s, (user.scope || [])[0]))}</span> <span class="tiny muted">Buat stock opname, isi Reason &amp; Evidence, minta recount. Input fisik, approval &amp; posting bukan wewenang Outlet.</span></div>
      <div class="row nv46-acts">${ctx.can('iac.create') ? '<button class="btn" data-a="cNew" id="nv46-new-so">+ Stock Opname</button>' : ''}</div>
      <div class="card"><h3>Permintaan Reason &amp; Evidence</h3>${t1}<p class="tiny muted">Lampiran bukti belum tersedia (penyimpanan file belum ada) — isi penjelasan tertulis.</p></div>
      <div class="card"><h3>Selisih terbuka · Request Recount</h3>${t2}</div>
      <div class="card"><h3>Stock Opname cabang</h3>${t3}</div></div>`;
  }
  function outletRespModal(ctx, key) {
    const { s } = ctx;
    const [id, li] = key.split('#');
    const o = opOf(s, id);
    const l = o && o.lines[+li];
    if (!l) return;
    const body = `<div id="nv46-oresp"><p class="small">${esc(o.id)} · ${esc(S.itemName(s, l.item))} · selisih ${sgn(S.iacVar(l))}</p>
      <div class="field"><label for="nv46-or-rs">Reason</label><select class="inp" id="nv46-or-rs"><option value="">Pilih alasan</option>${Object.entries(IAC.REASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv46-or-ex">Explanation</label><textarea class="inp" id="nv46-or-ex" rows="3" placeholder="Wajib; min. 10 karakter bila Other"></textarea></div>
      <div class="field"><label>Evidence</label><span class="badge">Lampiran belum tersedia (BLOCKED — storage)</span></div>
      <label class="small"><input type="checkbox" id="nv46-or-rc"> Minta recount</label></div>`;
    ui.openModal('Reason & Evidence', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="oSend" data-p="${esc(key)}" id="nv46-or-send">Kirim</button>`);
  }

  /* ---------- Finance approval card (Asri / Meli) — ditambahkan di NV-46 lama ---------- */
  function financeCard(ctx) {
    const { s, user } = ctx;
    const list = allAdj(ctx).filter((a) => a.status === 'PENDING_APPROVAL');
    const mine = IAC.ADJ_APPROVERS.includes(user.id);
    const t = ui.table([
      { h: 'No. Adjustment', f: (a) => `<span class="mono small">${esc(a.id)}</span>` }, { h: 'Ref. Opname', f: (a) => `<span class="mono small">${esc(a.opname)}</span>` }, { h: 'Outlet', f: (a) => esc(S.whName(s, a.wh)) }, { h: 'Item', f: (a) => esc(S.itemName(s, a.item)) },
      { h: 'Qty', num: true, f: (a) => sgn(a.qty) }, { h: 'Nilai', num: true, f: (a) => rp(a.value) }, { h: 'Reason', f: (a) => esc(IAC.REASONS[a.reason]) }, { h: 'Catatan', f: (a) => esc(a.notes) }, { h: 'Dibuat', f: (a) => who(s, a.createdBy) },
      { h: 'Aksi', f: (a) => (mine && a.createdBy !== user.id ? `<span class="row" style="gap:6px;flex-wrap:wrap"><input class="inp sm" id="nv46-fn-${esc(a.id)}" placeholder="Catatan (wajib utk return/reject)"><button class="btn sm ok" data-a="fDecide" data-v="APPROVE" data-p="${esc(a.id)}">Approve</button><button class="btn sm ghost" data-a="fDecide" data-v="RETURN" data-p="${esc(a.id)}">Return</button><button class="btn sm bad" data-a="fDecide" data-v="REJECT" data-p="${esc(a.id)}">Reject</button></span>` : '<span class="badge">Hanya Asri / Meli</span>') },
    ], list, { empty: 'Tidak ada stock adjustment yang menunggu approval.', rowCls: () => 'nv46-frow' });
    return `<div class="card" id="nv46-fin"><div class="card-head"><h3>Stock Adjustment — menunggu approval (Inventory Accuracy Center)</h3><span class="r badge gold">${list.length}</span></div>${t}<p class="tiny muted">Approval tidak memposting stok. Setelah Approved, Inventory PIC memposting; jurnal selisih masuk NV-51 (PENDING_REVIEW).</p></div>`;
  }

  /* ---------- wiring ---------- */
  const V46 = HAWK.views[46];
  const prevRender = V46.render;
  /* S3: alur lama Gudang tetap tersedia untuk role yang memang memakainya (opname.start/submit = Gudang, opname.approve = Finance/BU Manager) */
  const LEGACY_OPS = ['opname.start', 'opname.submit', 'opname.approve'];
  const legacySec = (ctx) => (LEGACY_OPS.some((op) => ctx.can(op)) || (ctx.s.opnames || []).some((o) => !o.v2 && ctx.inScope((ctx.s.warehouses.find((w) => w.id === o.wh) || {}).org))
    ? `<div class="card" id="nv46-legacy"><div class="card-head"><h3>Opname Gudang (alur lama)</h3><span class="r badge warn">Menunggu keputusan PIC Gudang &amp; Accounting</span></div>
      <p class="tiny muted" style="margin:0 0 8px">Alur opname gudang yang sudah berjalan sebelum Inventory Accuracy Center dipertahankan apa adanya (approve Finance / BU Manager, posting langsung). Opname dari Center di atas tidak bisa diproses lewat alur ini (engine mencegah posting ganda).</p>${prevRender(ctx)}</div>`
    : '');
  V46.render = (ctx) => {
    if (ctx.role === 'SUPERVISOR') return renderOutlet(ctx);
    const html = render(ctx); // S2: satu implementasi untuk ASSET, OWNER, BU_MANAGER, WAREHOUSE, FINANCE
    const fin = ctx.role === 'FINANCE' ? financeCard(ctx) : '';
    return `<div class="stack">${fin}${html}${ctx.role === 'ASSET' ? '' : legacySec(ctx)}</div>`;
  };
  const prevActs = V46.actions || {};
  /* aksi di dalam bagian alur lama → handler lama; selain itu → Center (izin tulis tetap ctx.can + engine) */
  const only = (name, fn) => (el, ctx, e) => (el && el.closest && el.closest('#nv46-legacy') && prevActs[name] ? prevActs[name](el, ctx, e) : fn(el, ctx, e));
  const keyOf = (k) => { const [id, li] = String(k).split('#'); return { id, li: +li }; };
  const reInv = (ctx, key) => (d) => setTimeout(() => invModal(HAWK.views[46] && ctx, key), 0);
  const FKEYS = { DASH: ['d_per', 'd_type', 'd_st'], SO: ['so_per', 'so_type', 'so_st', 'so_cat', 'so_q', 'so_id', 'chipType'], DISC: ['di_per', 'di_cat', 'di_type', 'di_st', 'di_rs', 'di_q', 'di_ref'], ADJ: ['a_per', 'a_rs', 'a_ap', 'a_ps', 'a_q', 'a_unf', 'chipType'], HIST: ['h_per', 'h_doc', 'h_fin', 'h_q', 'chipType'] };
  const setF = (k) => only(k, (el, ctx) => { ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); });
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const fresh = (ctx) => Object.assign({}, ctx, { s: HAWK.store.state });
  V46.actions = Object.assign({}, prevActs, {
    tab: only('tab', (el, ctx) => { ctx.L.tab = el.dataset.v; ctx.rerender(); }),
    d_per: setF('d_per'), d_type: setF('d_type'), d_st: setF('d_st'),
    so_per: setF('so_per'), so_type: setF('so_type'), so_st: setF('so_st'), so_cat: setF('so_cat'),
    di_per: setF('di_per'), di_cat: setF('di_cat'), di_type: setF('di_type'), di_st: setF('di_st'), di_rs: setF('di_rs'),
    a_per: setF('a_per'), a_rs: setF('a_rs'), a_ap: setF('a_ap'), a_ps: setF('a_ps'),
    h_per: setF('h_per'), h_doc: setF('h_doc'), h_fin: setF('h_fin'),
    q: only('q', (el, ctx) => { const k = { SO: 'so_q', DISC: 'di_q', ADJ: 'a_q', HIST: 'h_q' }[ctx.L.tab]; if (k) ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    ps: only('ps', (el, ctx) => { ctx.L.ps = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    pg: only('pg', (el, ctx) => { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v || 1; ctx.rerender(); }),
    reset: only('reset', (el, ctx) => { (FKEYS[ctx.L.tab] || []).filter((k) => k !== 'so_id').forEach((k) => delete ctx.L[k]); ctx.L['pg_' + ctx.L.tab] = 1; HAWK.setScope('ALL', 'ALL'); }), // draft hitung (L.cnt) tidak dihapus
    bu: only('bu', (el) => HAWK.setScope(el.value, 'ALL')),
    br: only('br', (el, ctx) => HAWK.setScope(el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu, el.value)),
    clearChip: only('clearChip', (el, ctx) => { delete ctx.L.chipType; ctx.rerender(); }),
    clearUnf: only('clearUnf', (el, ctx) => { delete ctx.L.a_unf; ctx.rerender(); }),
    clearRef: only('clearRef', (el, ctx) => { delete ctx.L.di_ref; ctx.rerender(); }),
    dcard: only('dcard', (el, ctx) => {
      const L = ctx.L;
      const k = el.dataset.v;
      const per = L.d_per || '';
      const type = L.d_type || '';
      if (k === 'NO_ADJUSTMENT') { FKEYS.HIST.forEach((x) => delete L[x]); L.tab = 'HIST'; L.h_doc = 'SO'; L.h_fin = 'NO_ADJUSTMENT'; L.h_per = per; if (type) L.chipType = type; }
      else if (k === 'PADJ') { FKEYS.ADJ.forEach((x) => delete L[x]); L.tab = 'ADJ'; L.a_unf = '1'; if (type) L.chipType = type; if (per) L.a_per = per; }
      else { FKEYS.SO.forEach((x) => delete L[x]); L.tab = 'SO'; L.so_st = k === 'TOTAL' ? 'ALL' : k; L.so_per = per; L.so_type = type; }
      if (L.d_st && k !== 'TOTAL') { /* filter status dashboard sudah terwakili oleh kartu */ }
      ctx.rerender();
    }),
    openSo: only('openSo', (el, ctx) => { ctx.L.tab = 'SO'; ctx.L.so_id = el.dataset.p; ctx.rerender(); }),
    soBack: only('soBack', (el, ctx) => { delete ctx.L.so_id; ctx.rerender(); }),
    cnt: only('cnt', (el, ctx) => {
      const L = ctx.L; L.cnt = L.cnt || {}; L.cnt[el.dataset.op] = L.cnt[el.dataset.op] || {}; L.cnt[el.dataset.op][el.dataset.k] = el.value;
      // IMP-04/05: Variance & Status diperbarui langsung tanpa render ulang (fokus & navigasi keyboard tetap)
      const o = opOf(ctx.s, el.dataset.op); const l = o && o.lines[+el.dataset.k]; const tr = el.closest('tr');
      if (!l || !tr) return;
      const td = tr.children;
      if (td[6]) td[6].innerHTML = sgn(cntVar(el.value, l.system));
      if (td[7]) td[7].innerHTML = cntBadge(el.value, l.system);
    }),
    soStart: only('soStart', (el, ctx) => ctx.act('iac.start', { id: el.dataset.p }, (o) => `${o.id}: snapshot diambil — mulai hitung`)),
    soSave: only('soSave', (el, ctx) => { const o = opOf(ctx.s, el.dataset.p); const counts = o.lines.map((l, i) => val('nv46-c-' + i)); ctx.act('iac.saveCount', { id: o.id, counts }, 'Draft hitung tersimpan', () => { delete (ctx.L.cnt || {})[o.id]; }); }),
    soSubmit: only('soSubmit', (el, ctx) => { const o = opOf(ctx.s, el.dataset.p); const counts = o.lines.map((l, i) => val('nv46-c-' + i)); ctx.act('iac.submit', { id: o.id, counts }, (x) => `${x.id} diajukan untuk review`, () => { delete (ctx.L.cnt || {})[o.id]; }); }),
    soCancel: only('soCancel', (el, ctx) => ctx.act('iac.cancel', { id: el.dataset.p, reason: val('nv46-cancel-r') }, 'Stock opname dibatalkan')),
    soReview: only('soReview', (el, ctx) => ctx.act('iac.review', { id: el.dataset.p }, (o) => (o.status === 'NO_ADJUSTMENT' ? 'Semua cocok — No Need Adjustment' : 'Selisih masuk Stock Discrepancy'))),
    soFinal: only('soFinal', (el, ctx) => ctx.act('iac.finalize', { id: el.dataset.p }, (o) => `${o.id} difinalisasi (${OPST[o.status][0]})`, () => { delete ctx.L.so_id; })),
    toDisc: only('toDisc', (el, ctx) => { FKEYS.DISC.forEach((x) => delete ctx.L[x]); ctx.L.tab = 'DISC'; ctx.L.di_ref = el.dataset.p; ctx.rerender(); }),
    histSo: only('histSo', (el, ctx) => soHistModal(ctx, el.dataset.p)),
    inv: only('inv', (el, ctx) => invModal(ctx, el.dataset.p)),
    rqReason: only('rqReason', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.requestReason', { id, lines: [li], note: val('nv46-rq-note') }, 'Permintaan Reason & Evidence dikirim ke Outlet', () => setTimeout(() => invModal(fresh(ctx), el.dataset.p), 0)); }),
    rqRecount: only('rqRecount', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.requestRecount', { id, li, reason: val('nv46-rc-note') }, 'Recount diminta', () => setTimeout(() => invModal(fresh(ctx), el.dataset.p), 0)); }),
    recount: only('recount', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.recount', { id, li, counted: val('nv46-rc-qty'), reason: val('nv46-rc-why') }, 'Recount dicatat — hasil asli tetap tersimpan', () => setTimeout(() => invModal(fresh(ctx), el.dataset.p), 0)); }),
    resolve: only('resolve', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.resolve', { id, li, action: val('nv46-res-a'), note: val('nv46-res-note'), ref: val('nv46-res-ref') || undefined }, 'Keputusan investigasi tersimpan', () => setTimeout(() => invModal(fresh(ctx), el.dataset.p), 0)); }),
    srcTx: only('srcTx', (el) => { ui.closeModal(); HAWK.go(40, { tab: 'LED', r: String(Date.now()) }); }),
    adjFrom: only('adjFrom', (el, ctx) => adjNewModal(ctx, el.dataset.p)),
    adjNew: only('adjNew', (el, ctx) => adjNewModal(ctx)),
    adjCreate: only('adjCreate', (el, ctx) => { const { id, li } = keyOf(val('nv46-an-line')); ctx.act('adj.create', { opname: id, li, reason: val('nv46-an-rs'), notes: val('nv46-an-notes') }, (a) => `${a.id} dibuat (Draft)`, (a) => { ui.closeModal(); FKEYS.ADJ.forEach((x) => delete ctx.L[x]); ctx.L.tab = 'ADJ'; setTimeout(() => adjModal(fresh(ctx), a.id), 0); }); }),
    adjDet: only('adjDet', (el, ctx) => adjModal(ctx, el.dataset.p)),
    adjSave: only('adjSave', (el, ctx) => ctx.act('adj.update', { id: el.dataset.p, reason: val('nv46-ae-rs'), notes: val('nv46-ae-notes') }, 'Draft adjustment tersimpan', () => setTimeout(() => adjModal(fresh(ctx), el.dataset.p), 0))),
    adjSubmit: only('adjSubmit', (el, ctx) => { const id = el.dataset.p; const r = ctx.act('adj.update', { id, reason: val('nv46-ae-rs'), notes: val('nv46-ae-notes') }); if (r.ok) ctx.act('adj.submit', { id }, 'Diajukan ke Finance (Asri / Meli)', () => setTimeout(() => adjModal(fresh(ctx), id), 0)); }),
    adjCancel: only('adjCancel', (el, ctx) => ctx.act('adj.cancel', { id: el.dataset.p, reason: val('nv46-ae-cr') }, 'Adjustment dibatalkan', () => setTimeout(() => adjModal(fresh(ctx), el.dataset.p), 0))),
    adjPost: only('adjPost', (el, ctx) => { el.disabled = true; const r = ctx.act('adj.post', { id: el.dataset.p }, (a) => `${a.id} diposting — ledger ${a.ledgerRef}`, () => setTimeout(() => adjModal(fresh(ctx), el.dataset.p), 0)); if (!r.ok) { el.disabled = false; const d = document.getElementById('nv46-adjd'); if (d && !document.getElementById('nv46-postfail')) d.insertAdjacentHTML('afterbegin', `<div class="alert bad" id="nv46-postfail">${ui.icon('alert', 16)}<span>Posting gagal: ${esc(r.error.message)}. Status tetap Approved / Not Posted.</span></div>`); } }),
    export: only('export', (el, ctx) => exportXlsx(ctx)),
    /* create form (modal) */
    cNew: only('cNew', (el, ctx) => { delete ctx.L.cf; createModal(ctx); }),
    cBu: only('cBu', (el, ctx) => { ctx.L.cf.bu = el.value; ctx.L.cf.wh = null; createModal(ctx); }),
    cWh: only('cWh', (el, ctx) => { ctx.L.cf.wh = el.value; ctx.L.cf.items = []; createModal(ctx); }),
    cType: only('cType', (el, ctx) => { ctx.L.cf.type = el.value; createModal(ctx); }),
    cDate: only('cDate', (el, ctx) => { ctx.L.cf.date = el.value; }),
    cCat: only('cCat', (el, ctx) => { ctx.L.cf.cat = el.value; }),
    cPic: only('cPic', (el, ctx) => { ctx.L.cf.pic = el.value; }),
    cNote: only('cNote', (el, ctx) => { ctx.L.cf.note = el.value; }),
    cItem: only('cItem', (el, ctx) => { ctx.L.cf.items = [...document.querySelectorAll('.nv46-c-item:checked')].map((x) => x.value); }),
    cSave: only('cSave', (el, ctx) => { const f = ctx.L.cf || {}; f.note = val('nv46-c-note'); f.date = val('nv46-c-date') || f.date; ctx.act('iac.create', { wh: f.wh, type: f.type, date: f.date, dueDate: val('nv46-c-due') || undefined, cat: f.cat, items: f.items, pic: f.pic, note: f.note }, (o) => `${o.id} dibuat — Not Started`, (o) => { ui.closeModal(); delete ctx.L.cf; if (ctx.role === 'ASSET') { ctx.L.tab = 'SO'; ctx.L.so_id = o.id; } }); }),
    /* outlet */
    oResp: only('oResp', (el, ctx) => outletRespModal(ctx, el.dataset.p)),
    oSend: only('oSend', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.outletResponse', { id, li, reason: val('nv46-or-rs'), expl: val('nv46-or-ex'), recount: !!(document.getElementById('nv46-or-rc') || {}).checked }, 'Reason & Evidence terkirim ke Inventory', () => ui.closeModal()); }),
    oRecount: only('oRecount', (el, ctx) => { const { id, li } = keyOf(el.dataset.p); ctx.act('iac.requestRecount', { id, li, reason: val('nv46-orc-' + id + '-' + li) }, 'Recount diminta ke Inventory'); }),
    /* finance */
    fDecide: only('fDecide', (el, ctx) => ctx.act('adj.decide', { id: el.dataset.p, decision: el.dataset.v, note: val('nv46-fn-' + el.dataset.p) }, (a) => `${a.id}: ${AST[a.status][0]}`)),
  });
  HAWK.nv46Asset = { render, discRows, histRows, OPST, DST, AST, PST };
})();
