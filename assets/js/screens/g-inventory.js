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

  /* ---------- NV-38 Inventory Control Dashboard ---------- */
  V[38] = {
    render(ctx) {
      const { s, user } = ctx;
      const st = stockFor(ctx);
      const val = U.sum(st, (x) => x.onHand * S.avgCost(s, x.item));
      const low = st.filter((x) => x.onHand < x.min);
      const incomingPo = s.pos.filter((p) => ['SENT', 'PARTIAL'].includes(p.status) && ctx.inScope(S.wh(s, p.deliverTo).org));
      const transit = s.transfers.filter((t) => ['REQUESTED', 'IN_TRANSIT'].includes(t.status));
      const putaway = s.grns.filter((g) => g.status === 'POSTED');
      const byWh = whsFor(ctx).map((w) => ({ w, v: U.sum(s.stock.filter((x) => x.wh === w.id), (x) => x.onHand * S.avgCost(s, x.item)) }));
      const moves = s.ledger.filter((l) => whsFor(ctx).some((w) => w.id === l.wh)).slice(0, 8);
      return `<div class="stack"><div class="grid g4 keep2">${ui.kpi('Nilai persediaan', U.rp(val, { short: true }), st.length + ' baris item-lokasi · harga standar', 'g-blue', 'box')}${ui.kpi('Di bawah minimum', low.length, 'perlu MRF / transfer', low.length ? 'g-gold' : '', 'alert')}${ui.kpi('Barang masuk', incomingPo.length + transit.length, incomingPo.length + ' PO · ' + transit.length + ' transfer', '', 'truck')}${ui.kpi('Menunggu put-away', putaway.length, 'GRN terposting, belum di rak', '', 'rack')}</div>
        <div class="grid g-2-1"><div class="card"><div class="card-head"><h3>Stok kritis</h3><span class="r"><button class="btn sm ghost" data-nav="40">Semua saldo</button></span></div>${ui.table(
          [
            { h: 'Gudang', f: (x) => esc(S.whName(s, x.wh).replace('Gudang ', '')) },
            { h: 'Item', f: (x) => `<button class="link" data-nav="40" data-q='${q({ q: x.item })}'>${esc(S.itemName(s, x.item))}</button>` },
            { h: 'On hand', num: true, f: (x) => x.onHand },
            { h: 'Reservasi', num: true, f: (x) => x.reserved },
            { h: 'Min', num: true, f: (x) => x.min },
            { h: 'Status', f: (x) => { const h = health(x); return `<span class="badge ${h[1]}">${h[0]}</span>`; } },
          ],
          low,
          { empty: 'Semua stok di atas minimum.' }
        )}</div>
        <div class="card"><h3>Meja kerja Gudang</h3>${vh.taskList(ctx, HAWK.tasks(s, user).slice(0, 6))}</div></div>
        <div class="grid g2"><div class="card"><h3>Nilai stok per gudang (Rp jt)</h3>${ui.bars({ labels: byWh.map((x) => x.w.name.replace('Gudang ', '')), series: [{ name: 'Nilai', color: '#2f6fde', values: byWh.map((x) => Math.round(x.v / 1e5) / 10) }], h: 170 })}</div>
        <div class="card"><div class="card-head"><h3>Pergerakan terbaru</h3><span class="r"><button class="btn sm ghost" data-nav="40" data-q='${q({ t: 'ledger' })}'>Ledger</button></span></div>${moves.length ? ui.table([{ h: 'Waktu', f: (l) => U.datetime(l.ts) }, { h: 'Jenis', f: (l) => ltype(l.type) }, { h: 'Item', f: (l) => esc(S.itemName(s, l.item)) }, { h: 'Qty', num: true, f: (l) => (l.qty > 0 ? '+' : '') + l.qty }, { h: 'Ref', f: (l) => ui.id(l.ref) }], moves) : ui.empty('Belum ada pergerakan baru sejak data demo dimuat.')}</div></div></div>`;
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
      const tr = s.transfers.filter((t) => ['REQUESTED', 'IN_TRANSIT'].includes(t.status));
      const grnR = s.grns.filter((g) => g.status === 'RECEIVED');
      const grnP = s.grns.filter((g) => g.status === 'POSTED');
      const late = (p) => p.promised < s.meta.demoDate;
      return `<div class="stack"><div class="grid g4 keep2">${ui.kpi('PO menunggu diterima', pos.length, pos.filter(late).length + ' lewat janji', 'g-gold', 'truck')}${ui.kpi('Transfer masuk', tr.length, tr.filter((t) => t.status === 'IN_TRANSIT').length + ' dalam perjalanan', '', 'arrow')}${ui.kpi('Fisik diterima, belum posting', grnR.length, 'GRN RECEIVED', '', 'check')}${ui.kpi('Menunggu put-away', grnP.length, 'GRN POSTED', '', 'rack')}</div>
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
            { h: 'Item', f: (t) => t.lines.map((l) => `${esc(S.itemName(s, l.item))} × ${l.qty}`).join(', ') },
            { h: 'MRF', f: (t) => ui.id(t.mrf) },
            { h: 'Status', f: (t) => ui.status(t.status) },
            { h: '', f: (t) => (t.status === 'IN_TRANSIT' && ctx.can('transfer.receive') ? `<button class="btn sm ok" data-a="recv" data-p="${t.id}">Terima</button>` : t.status === 'REQUESTED' ? `<button class="btn sm ghost" data-nav="44">Kirim (NV-44)</button>` : '') },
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
          return { received: +ctx.val('rc-q-' + i), damaged: +ctx.val('rc-d-' + i) || 0, note: ctx.val('rc-n-' + i) };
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
        <div class="row" style="justify-content:flex-end"><button class="btn" data-a="confirm" data-p="${g.id}">${ui.icon('check')} Konfirmasi simpan</button></div></div>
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

  /* ---------- NV-44 Inter-Branch Stock Transfer ---------- */
  V[44] = {
    render(ctx) {
      const { s, L } = ctx;
      const cur = L.t || 'OPEN';
      const all = s.transfers.filter((t) => ctx.inScope(S.wh(s, t.from).org) || ctx.inScope(S.wh(s, t.to).org));
      const list = all.filter((t) => (cur === 'OPEN' ? ['REQUESTED', 'IN_TRANSIT'].includes(t.status) : t.status === 'RECEIVED'));
      const whs = whsFor(ctx);
      const from = L.from || whs[0].id;
      const avail = s.stock.filter((x) => x.wh === from && x.onHand - x.reserved > 0);
      return `<div class="stack"><div class="alert info">${ui.icon('arrow', 16)}<span>Transfer otomatis dibuat dari rencana fulfillment MRF (surplus donor = on hand − reservasi − minimum). Transfer manual untuk penyeimbangan stok. Setara tombol <b>TRANSFER</b> di register PO Request HAWK ${ui.intBadge('TO VERIFY')}.</span></div>
        <div class="grid g-2-1"><div><div style="margin-bottom:10px">${ui.tabs('t', [['OPEN', 'Berjalan', all.filter((t) => t.status !== 'RECEIVED').length], ['DONE', 'Selesai', all.filter((t) => t.status === 'RECEIVED').length]], cur)}</div><div class="card">${ui.table(
          [
            { h: 'Transfer', f: (t) => ui.id(t.id) },
            { h: 'Tanggal', f: (t) => U.date(t.date) },
            { h: 'Dari → Ke', f: (t) => `${esc(S.whName(s, t.from).replace('Gudang ', ''))} → <b>${esc(S.whName(s, t.to).replace('Gudang ', ''))}</b>` },
            { h: 'Item', f: (t) => t.lines.map((l) => `${esc(S.itemName(s, l.item))} × ${l.qty}`).join('<br>') },
            { h: 'MRF', f: (t) => (t.mrf ? ui.id(t.mrf) : '<span class="tiny muted">manual</span>') },
            { h: 'Status', f: (t) => ui.status(t.status) },
            { h: '', f: (t) => (t.status === 'REQUESTED' && ctx.can('transfer.dispatch') ? `<button class="btn sm" data-a="disp" data-p="${t.id}">Kirim</button>` : t.status === 'IN_TRANSIT' && ctx.can('transfer.receive') ? `<button class="btn sm ok" data-a="recv" data-p="${t.id}">Terima</button>` : '') },
          ],
          list,
          { empty: 'Tidak ada transfer.' }
        )}</div></div>
        <div class="card" style="align-self:start"><h3>${ui.icon('plus', 16)} Transfer manual</h3>${ctx.can('transfer.create') ? `<div class="stack"><div class="field"><label>Dari gudang</label>${whSel(ctx, 'from', from)}</div>
          <div class="field"><label>Ke gudang</label><select class="inp" id="tr-to">${s.warehouses.filter((w) => w.id !== from).map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Item (tersedia)</label><select class="inp" id="tr-item">${avail.map((x) => `<option value="${x.item}">${esc(S.itemName(s, x.item))} — tersedia ${x.onHand - x.reserved}</option>`).join('') || '<option value="">Tidak ada stok tersedia</option>'}</select></div>
          <div class="field"><label>Qty</label><input class="inp" type="number" id="tr-qty" value="1" min="1"></div><div class="field"><label>Memo</label><input class="inp" id="tr-memo" value="Penyeimbangan stok"></div>
          <button class="btn block" data-a="create">Ajukan transfer</button></div>` : '<p class="small muted">Role ini tidak dapat membuat transfer.</p>'}</div></div></div>`;
    },
    actions: {
      from(el, ctx) {
        ctx.L.from = el.value;
        ctx.rerender();
      },
      create(el, ctx) {
        const from = ctx.L.from || whsFor(ctx)[0].id;
        ctx.act('transfer.create', { from, to: ctx.val('tr-to'), memo: ctx.val('tr-memo'), lines: [{ item: ctx.val('tr-item'), qty: +ctx.val('tr-qty') }] }, (t) => `${t.id} diajukan — stok asal direservasi`);
      },
      disp(el, ctx) {
        ctx.act('transfer.dispatch', { id: el.dataset.p }, (t) => `${t.id} dikirim — stok asal berkurang`);
      },
      recv(el, ctx) {
        ctx.act('transfer.receive', { id: el.dataset.p }, (t) => `${t.id} diterima${t.mrf ? ' — siap diserahkan ke ' + t.mrf : ''}`);
      },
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

  /* ---------- NV-46 Stock Opname, Adjustment & Discrepancy ---------- */
  V[46] = {
    render(ctx) {
      const { s, L } = ctx;
      const ops = (s.opnames || []).filter((o) => ctx.inScope(S.wh(s, o.wh).org));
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
   Tab 2 (Stock Usage) & Tab 4 (Min & Max Setting) = BLOCKED sampai baseline NB-40 tersedia (D1) — tanpa angka buatan.
   Stock Order Tracking read-only: rantai MRF (PR) → PO (mrfRefs per alokasi) → GRN (terima fisik) → posting ledger.
   Tidak ada transaksi, approval, atau perubahan data dari layar ini. Role lain tetap NV-40 lama.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const qj = (o) => esc(JSON.stringify(o));

  const TABS = { MOV: 'Stock Movement & Availability', USE: 'Stock Usage', LED: 'Stock Ledger', MM: 'Min & Max Setting', ITEM: 'Item Details', ORD: 'Stock Order Tracking' };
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
    const myBus = S.bus(s).filter((b) => (user.scope || []).includes(b.id));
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

  /* ---------- render ---------- */
  function render(ctx) {
    const { s, L } = ctx;
    if (ctx.q.r && ctx.q.r !== L._r) { // datang dari NV-01 / NV-03 / NV-04: filter lama dibuang
      Object.keys(L).forEach((k) => k !== 'ps' && delete L[k]);
      L._r = ctx.q.r;
      if (S.STOCK_STATUS[ctx.q.st]) { L.tab = 'MOV'; L.m_st = ctx.q.st; }
      if (ctx.q.q && S.item(s, ctx.q.q)) { L.tab = 'ITEM'; L.i_item = ctx.q.q; }
      if (TABS[ctx.q.tab]) L.tab = ctx.q.tab;
    }
    if (!TABS[L.tab]) L.tab = ctx.q.t === 'ledger' ? 'LED' : 'MOV';
    const tab = L.tab;
    let rows, err = '';
    try { rows = track(ctx); } catch (e) { err = e.message || String(e); rows = null; }
    const tabs = `<div class="tabs nv40-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${esc(l)}${['USE', 'MM'].includes(k) ? ' <span class="nv40-lock" title="Menunggu baseline NB-40">•</span>' : ''}</button>`).join('')}</div>`;
    let body = '';
    const cats = U.uniq(s.items.map((i) => i.cat)).map((c) => [c, c]);
    const stOpts = Object.entries(S.STOCK_STATUS).map(([k, v]) => [k, v.label]);
    const ostOpts = Object.entries(OST).map(([k, v]) => [k, v.l]);
    const ordErr = `<div class="nv40-state" id="nv40-ord-error">${ui.icon('alert', 18)} <b>Data pengadaan gagal dimuat.</b> <span class="small muted">${esc(err)} — status order tidak ditampilkan (bukan "No PR").</span></div>`;

    if (tab === 'MOV') {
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
          { h: 'Order Status', f: (r) => `<button class="nv40-ostbtn" data-a="toOrd" data-k="${esc(r.key)}" title="Buka Stock Order Tracking">${badge(r.st)}${r.extra ? ` <span class="badge">+${r.extra}</span>` : ''}</button>` },
        ], page, { rowAttr: (r) => `data-key="${esc(r.key)}"`, rowCls: () => 'nv40-mrow', empty: 'Tidak ada stok yang sesuai filter.' }) + pg.html(page.length) : ''}
        <p class="tiny muted" style="margin:8px 0 0">Tersedia = on hand − reservasi MRF. Order Status dari rantai MRF → PO → GRN → posting (bukan stok fisik). Baseline 12 kolom NB-40 belum tersedia — kolom di atas = kolom yang ada + Min/Max dipisah + Order Status.</p>${exportBar(list.length)}</div>`;
    } else if (tab === 'USE' || tab === 'MM') {
      const miss = tab === 'USE'
        ? ['Definisi 10 kolom baseline Stock Usage (NB-40)', 'Data Real Usage (pemakaian aktual) — tidak ada di sistem', 'Rumus variance & Average Daily Usage yang disetujui', 'Data High/Low Season', 'Mekanisme alasan & validasi pemakaian abnormal']
        : ['Definisi 11 kolom baseline Min & Max Setting (NB-40)', 'Formula register (Safety Stock, Maximum Coverage, Recommended Min/Max)', 'Data High/Low Season & Average Daily Usage', 'Mapping Lead Time per item (sumber Purchasing: supplier/quotation leadDays tersedia)', 'Operasi simpan Min/Max + audit (belum ada — perubahan API perlu approval)'];
      body = `<div class="card nv40-blocked" id="nv40-blocked">${ui.icon('alert', 18)} <b>${esc(TABS[tab])} — menunggu baseline NB-40</b><p class="small">Tab ini belum dapat ditampilkan tanpa mengarang formula atau data. Yang dibutuhkan:</p><ul class="small">${miss.map((m) => `<li>${esc(m)}</li>`).join('')}</ul><p class="tiny muted">Min & Max saat ini tetap terlihat (read-only) di Stock Movement & Availability dan Item Details.</p></div>`;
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
            { h: 'Order Status', f: (r) => `${badge(r.st)}${r.extra ? ` <span class="badge" title="Ada tahap lain di dokumen terkait">+${r.extra}</span>` : ''}` },
            { h: 'Aksi', f: (r) => `<button class="btn sm ghost nv40-trk" data-a="trk" data-k="${esc(r.key)}">Tracking</button>` },
          ], page, { rowCls: () => 'nv40-orow', rowAttr: (r) => `data-key="${esc(r.key)}" data-st="${r.st}"`, empty: 'Tidak ada produk-outlet yang sesuai filter.' })}${pg.html(page.length)}
          <p class="tiny muted" style="margin:8px 0 0">1 baris = 1 produk-outlet (gudang). Kartu saling eksklusif: tiap baris dihitung sekali pada tahap paling awal yang masih terbuka; "+N" = ada tahap lain di dokumen terkait (lihat Tracking). Qty dari baris MRF/PO/GRN terkait, satu satuan inventory (tanpa konversi). "—" = tidak ada dokumen aktif. Periode = tanggal PR/PO; order aktif dari periode lalu tetap tampil. Read-only — tidak ada aksi pengadaan di sini.</p>${exportBar(list.length)}</div>`;
      }
    }
    return `<div class="stack nv40"><div class="nv40-head"><span class="badge gold">Inventory &amp; Asset PIC</span></div>${tabs}${body}</div>`;
  }

  function trackingModal(ctx, r) {
    const { s } = ctx;
    const prRows = r.prs.length ? ui.table([
      { h: 'PR', f: (p) => ui.id(p.id) }, { h: 'Tanggal', f: (p) => (p.date ? U.date(p.date) : dash) }, { h: 'Status', f: (p) => `<span class="badge ${p.active ? 'warn' : ''}">${esc(p.label)}</span>` },
      { h: 'Qty diminta', num: true, f: (p) => p.qty }, { h: 'Sudah di-PO', num: true, f: (p) => num(p.ordered) }, { h: 'Belum di-PO', num: true, f: (p) => num(p.notOrdered) },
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
      <p class="tiny muted">Tanggal hanya dari event yang tercatat; ETA = tanggal janji vendor (estimasi), bukan tanggal terima. Order Journey (NV-62) belum ditautkan — menunggu review Module K.</p></div>`;
    ui.openModal('Tracking · ' + r.it.name + ' @ ' + r.outlet, body, `<button class="btn ghost" data-close-modal id="nv40-trk-back">← Kembali ke Stock Order Tracking</button>`);
  }

  function exportXlsx(ctx) {
    const { s, L } = ctx;
    const rows = track(ctx);
    let head, data, name;
    if (L.tab === 'MOV') { head = ['Gudang', 'Kode', 'Item', 'Bin', 'On hand', 'Reservasi', 'Tersedia', 'Min', 'Max', 'Nilai', 'Stock Status', 'Order Status']; data = movRows(ctx, rows).map((r) => [r.outlet, r.item, r.it.name, r.x.bin || '', r.x.onHand, r.x.reserved, r.x.onHand - r.x.reserved, r.x.min, r.x.max, r.x.onHand * S.avgCost(s, r.item), S.STOCK_STATUS[r.stockSt].label, OST[r.st].l]); name = 'StockMovement'; }
    else if (L.tab === 'LED') { head = ['Date', 'Reference', 'Item', 'Gudang', 'Transaction', 'Stock In', 'Stock Out', 'Balance']; data = ledRows(ctx).map((r) => [r.l.ts, r.l.ref, S.itemName(s, r.l.item), S.whName(s, r.l.wh), LT[r.l.type] || r.l.type, r.l.qty > 0 ? r.l.qty : '', r.l.qty < 0 ? -r.l.qty : '', r.bal]); name = 'StockLedger'; }
    else if (L.tab === 'ITEM') { const id = S.item(s, L.i_item) ? L.i_item : s.items[0].id; head = ['Item', 'Outlet', 'SOH', 'Min', 'Max', 'Stock Value', 'Status']; data = rows.filter((r) => !r.noStock && r.item === id).map((r) => [r.it.name, r.outlet, r.x.onHand, r.x.min, r.x.max, r.x.onHand * S.avgCost(s, r.item), S.STOCK_STATUS[r.stockSt].label]); name = 'ItemDetails_' + id; }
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
  V40.render = (ctx) => (ctx.role === 'ASSET' ? render(ctx) : prevRender(ctx));
  V40.mount = (ctx) => (ctx.role !== 'ASSET' && prevMount ? prevMount(ctx) : undefined);
  const prevActs = V40.actions || {};
  const only = (name, fn) => (el, ctx, e) => (ctx.role === 'ASSET' ? fn(el, ctx, e) : prevActs[name] && prevActs[name](el, ctx, e));
  const setF = (k) => only(k, (el, ctx) => { ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); });
  const TAB_KEYS = { MOV: ['m_wh', 'm_cat', 'm_st', 'm_ost', 'm_q'], LED: ['l_wh', 'l_item', 'l_type', 'l_q'], ITEM: [], ORD: ['o_cat', 'o_st', 'o_ost', 'o_per', 'o_q', 'o_key'] };
  V40.actions = Object.assign({}, prevActs, {
    tab: only('tab', (el, ctx) => { ctx.L.tab = el.dataset.v; ctx.rerender(); }),
    m_wh: setF('m_wh'), m_cat: setF('m_cat'), m_st: setF('m_st'), m_ost: setF('m_ost'),
    l_wh: setF('l_wh'), l_item: setF('l_item'), l_type: setF('l_type'),
    i_item: setF('i_item'),
    o_cat: setF('o_cat'), o_st: setF('o_st'), o_ost: setF('o_ost'), o_per: setF('o_per'),
    q: only('q', (el, ctx) => { const k = { MOV: 'm_q', LED: 'l_q', ORD: 'o_q' }[ctx.L.tab]; if (k) ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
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
    trk: only('trk', (el, ctx) => { const r = track(ctx).find((x) => x.key === el.dataset.k); if (r) trackingModal(ctx, r); else ui.toast('Data tidak tersedia', 'bad'); }),
    export: only('export', (el, ctx) => exportXlsx(ctx)),
  });
  HAWK.nv40Asset = { track, render, OST, CARDS, ledRows };
})();
