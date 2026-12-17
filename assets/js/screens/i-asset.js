/* Module I — Asset & Facility (NV-53..56). Maps to HAWK Asset Management & Work Order (TO VERIFY). */
/* NV53-ASSET-IDENTIFICATION-001 D10: Code 128 (set B) encoder → SVG, tanpa library eksternal. Hanya karakter ASCII 32–126. */
(function () {
  'use strict';
  const P = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
  const START_B = 104, STOP = 106;
  /* → daftar nilai simbol (start, data, checksum, stop) */
  function values(text) {
    const t = String(text || '');
    if (!t.length || /[^\x20-\x7e]/.test(t)) throw new Error('Code 128-B hanya ASCII 32–126');
    const v = [START_B];
    for (const ch of t) v.push(ch.charCodeAt(0) - 32);
    let sum = START_B;
    for (let i = 1; i < v.length; i++) sum += v[i] * i;
    v.push(sum % 103, STOP);
    return v;
  }
  /* lebar modul bergantian bar/space, diawali bar */
  const widths = (text) => values(text).map((x) => P[x]).join('').split('').map(Number);
  function svg(text, o) {
    o = o || {};
    const w = widths(text), q = o.quiet === undefined ? 10 : o.quiet, h = o.height || 40, m = o.module || 1;
    const total = (w.reduce((a, b) => a + b, 0) + q * 2) * m;
    let x = q * m, bars = '';
    w.forEach((n, i) => { if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${n * m}" height="${h}"/>`; x += n * m; });
    return `<svg xmlns="http://www.w3.org/2000/svg" class="c128" viewBox="0 0 ${total} ${h}" width="${o.width || total}" height="${o.h || h}" preserveAspectRatio="none" role="img" aria-label="Barcode ${String(text).replace(/"/g, '')}" data-code="${String(text).replace(/"/g, '')}"><rect width="${total}" height="${h}" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
  }
  window.HAWK.code128 = { values, widths, svg, PATTERNS: P };
})();

(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const V = HAWK.views;
  const q = (o) => esc(JSON.stringify(o));
  const short = (v) => U.rp(v, { short: true });
  const nextDue = (a) => S.nextService(a, HAWK.store.state); // NV55-001 D16: sumber = Maintenance Schedule
  const assetsFor = (ctx) => ctx.s.assets.filter((a) => ctx.inScope(a.org));
  const condB = (c) => `<span class="badge ${c === 'Baik' || c === 'Baru' ? 'ok' : c === 'Rusak' || c === 'Perlu perbaikan' ? 'bad' : 'warn'}">${esc(c)}</span>`;
  const reportForm = (ctx, assets, sel) => `<div class="stack"><div class="field"><label>Aset</label><select class="inp" id="mt-asset">${assets.filter((a) => a.status === 'ACTIVE').map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)} — ${esc(S.orgName(ctx.s, a.org))}</option>`).join('')}</select></div>
    <div class="field"><label>Uraian masalah *</label><textarea class="inp" id="mt-issue" rows="2" placeholder="Contoh: AC menetes & kurang dingin"></textarea></div><div class="field"><label>Prioritas</label><select class="inp" id="mt-prio"><option value="HIGH">Tinggi — mengganggu tamu</option><option value="MEDIUM" selected>Sedang</option><option value="LOW">Rendah</option></select></div>
    <button class="btn block" data-a="report">Laporkan kerusakan</button></div>`;
  const report = (el, ctx) => ctx.act('mt.create', { asset: ctx.val('mt-asset'), issue: ctx.val('mt-issue'), priority: ctx.val('mt-prio') }, (m) => `${m.id} dilaporkan — menunggu tinjauan supervisor`);

  /* ---------- NV-53 Asset Register ---------- */
  V[53] = {
    render(ctx) {
      const { s, L } = ctx;
      if (ctx.q.r && ctx.q.r !== L._r) { L._r = ctx.q.r; L.cat = ''; delete L.cond; delete L.svc; } // datang dari klik NV-01 / NV-03
      const all = assetsFor(ctx);
      const cat = L.cat || '';
      const CONDS = { CURRENT: 'Semua aset (tanpa disposed)', ...Object.fromEntries(Object.entries(S.ASSET_COND).map(([k, v]) => [k, v.label])) };
      const cond = L.cond !== undefined ? L.cond : CONDS[ctx.q.cond] ? ctx.q.cond : ''; // ?cond= dari NV-01 (NP-HAWK-FINANCE-NV01-001 D8)
      const SVC = { OVERDUE: 'Servis terlambat', UPCOMING: 'Servis jatuh tempo bulan ini' };
      const svc = L.svc !== undefined ? L.svc : SVC[ctx.q.svc] ? ctx.q.svc : ''; // ?svc= dari NV-03 AI Insight (NP-HAWK-FINANCE-NV03-001 D9)
      const list = all.filter((a) => (!cat || a.cat === cat) && (!cond || (cond === 'CURRENT' ? !!S.assetCondition(s, a) : S.assetCondition(s, a) === cond)) && (!svc || S.serviceState(s, a) === svc));
      const dep = (a) => S.depreciation(s, a);
      const due = all.filter((a) => a.status === 'ACTIVE' && nextDue(a) && nextDue(a) <= s.meta.demoDate);
      return `<div class="stack"><div class="grid g4 keep2">${ui.kpi('Aset terdaftar', all.length, all.filter((a) => a.status === 'ACTIVE').length + ' aktif', 'g-gold', 'asset')}${ui.kpi('Nilai perolehan', short(U.sum(all, (a) => a.cost)), 'DEMO', '', 'finance')}${ui.kpi('Nilai buku', short(U.sum(all.filter((a) => a.status !== 'DISPOSED'), (a) => dep(a).book)), 'garis lurus', 'g-blue', 'budget')}${ui.kpi('Servis jatuh tempo', due.length, 'preventif', due.length ? 'g-violet' : '', 'wrench')}</div>
        <div class="card"><div class="row" style="margin-bottom:10px"><select class="inp" style="max-width:220px" data-ch="cat" aria-label="Kategori"><option value="">Semua kategori</option>${U.uniq(all.map((a) => a.cat)).map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select class="inp" style="max-width:240px" data-ch="cond" id="ar-cond" aria-label="Kondisi aset"><option value="">Semua (termasuk disposed)</option>${Object.entries(CONDS).map(([k, v]) => `<option value="${k}" ${k === cond ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><select class="inp" style="max-width:240px" data-ch="svc" id="ar-svc" aria-label="Jadwal servis"><option value="">Semua jadwal servis</option>${Object.entries(SVC).map(([k, v]) => `<option value="${k}" ${k === svc ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><span class="small muted" id="ar-count">${list.length} aset · nilai buku ${short(U.sum(list.filter((a) => a.status !== 'DISPOSED'), (a) => dep(a).book))}</span><span class="small muted">Sumber: Asset Management HAWK ${ui.intBadge('TO VERIFY')}</span></div>${ui.table(
          [
            { h: 'Aset', f: (a) => `<button class="link" data-nav="54" data-q='${q({ id: a.id })}'><b>${esc(a.name)}</b></button><div class="tiny muted mono">${a.id}</div>` },
            { h: 'Kategori', f: (a) => esc(a.cat) },
            { h: 'Lokasi', f: (a) => `<span class="small">${esc(a.location)}</span>` },
            { h: 'Perolehan', num: true, f: (a) => (a.cost > 0 ? U.rp(a.cost) + `<div class="tiny muted">${U.date(a.acquired)}</div>` : '<span class="muted" title="Belum dikapitalisasi">n/a</span>') },
            { h: 'Nilai buku', num: true, f: (a) => (a.cost > 0 ? U.rp(dep(a).book) : '<span class="muted" title="Belum dikapitalisasi">n/a</span>') },
            { h: 'Umur pakai', f: (a) => `<div style="min-width:90px">${ui.bar(dep(a).ageRatio, dep(a).ageRatio > 0.85 ? 'bad' : dep(a).ageRatio > 0.6 ? 'warn' : 'ok')}<span class="tiny">${U.pct(dep(a).ageRatio)}</span></div>` },
            { h: 'Kondisi', f: (a) => (a.condition ? condB(a.condition) : '<span class="badge">Not Inspected</span>') },
            { h: 'Servis berikut', f: (a) => (nextDue(a) ? `<span class="${nextDue(a) <= s.meta.demoDate ? 'bad-t' : ''}">${U.date(nextDue(a))}</span>` : '—') },
            { h: 'Status', f: (a) => (a.status === 'REGISTERED' ? '<span class="badge info">Registered</span>' : ui.status(a.status)) },
          ],
          list
        )}</div></div>`;
    },
    actions: {
      cat(el, ctx) {
        ctx.L.cat = el.value;
        ctx.rerender();
      },
      cond(el, ctx) {
        ctx.L.cond = el.value;
        ctx.rerender();
      },
      svc(el, ctx) {
        ctx.L.svc = el.value;
        ctx.rerender();
      },
    },
  };

  /* ---------- NV-54 Asset Detail ---------- */
  V[54] = {
    render(ctx) {
      const { s, L, q: qq } = ctx;
      const all = assetsFor(ctx);
      if (qq.r && qq.id && qq.r !== L._r) { L._r = qq.r; delete L.id; } // ?id=…&r= dari hasil NV-04: buka aset yang diklik, bukan pilihan lama
      const a = all.find((x) => x.id === (L.id || qq.id)) || all[0];
      if (!a) return ui.empty('Tidak ada aset dalam scope.');
      const d = S.depreciation(s, a);
      const reg = a.status === 'REGISTERED' || !(a.cost > 0); // NV53-001 D7: belum dikapitalisasi — tanpa nilai/penyusutan
      const nd = nextDue(a);
      const pts = reg ? [] : Array.from({ length: 6 }, (_, i) => Math.round((a.life / 5) * i));
      const mts = s.maintenance.filter((m) => m.asset === a.id);
      const wos = s.workOrders.filter((w) => w.asset === a.id);
      return `<div class="stack"><div class="card"><div class="row"><select class="inp" style="max-width:360px" data-ch="sel" aria-label="Aset">${all.map((x) => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)} · ${x.id}</option>`).join('')}</select>${a.status === 'REGISTERED' ? '<span class="badge info">Registered</span>' : ui.status(a.status)} ${a.condition ? condB(a.condition) : '<span class="badge">Not Inspected</span>'}</div></div>
        <div class="grid g-2-1"><div class="card"><h3>${esc(a.name)}</h3><div class="grid g2"><dl class="kv"><dt>ID</dt><dd class="mono">${a.id}</dd><dt>Kategori</dt><dd>${esc(a.cat)}</dd><dt>Lokasi</dt><dd>${esc(a.location)}</dd><dt>Unit</dt><dd>${esc(S.orgName(s, a.org))}</dd><dt>Sumber</dt><dd>${a.source ? ui.id(a.source) : '—'}</dd><dt>Qty</dt><dd>${S.assetQty(a)} ${esc(S.assetUnit(a))}</dd>${a.plannedLocation ? `<dt>Lokasi rencana</dt><dd>${esc(a.plannedLocation)}</dd>` : ''}${a.brand || a.model || a.serial ? `<dt>Brand / Model / SN</dt><dd>${esc([a.brand, a.model, a.serial].filter(Boolean).join(' · '))}</dd>` : ''}${a.warranty ? `<dt>Garansi s.d.</dt><dd>${U.date(a.warranty)}</dd>` : ''}${a.spec ? `<dt>Spesifikasi</dt><dd>${esc(a.spec)}</dd>` : ''}${(a.photos || []).length ? `<dt>Foto</dt><dd>${a.photos.map((p, i) => `<img src="${p}" alt="Foto aset ${i + 1}" class="nv53-thumb">`).join('')}</dd>` : ''}</dl>
          ${reg ? `<dl class="kv" id="nv54-reg"><dt>Status</dt><dd><span class="badge info">Registered</span> belum dikapitalisasi</dd><dt>Perolehan / penyusutan / nilai buku</dt><dd><span class="muted">n/a — nilai diakui saat kapitalisasi di NV-56</span></dd><dt>Kondisi</dt><dd>${a.condition ? esc(a.condition) : 'Not Inspected'}</dd></dl>` : `<dl class="kv"><dt>Perolehan</dt><dd>${U.rp(a.cost)} · ${U.date(a.acquired)}</dd><dt>Metode</dt><dd>${esc(a.method)}, ${a.life} bln</dd><dt>Penyusutan / bln</dt><dd>${U.rp(d.monthly)}</dd><dt>Akumulasi</dt><dd>${U.rp(d.accumulated)}</dd><dt>Nilai buku</dt><dd><b>${U.rp(d.book)}</b></dd><dt>Servis terakhir / berikut</dt><dd>${U.date(a.lastService)} / <span class="${nd && nd <= s.meta.demoDate ? 'bad-t' : ''}">${nd ? U.date(nd) : '—'}</span></dd></dl>`}</div>
          ${reg ? '' : `<h3 style="margin-top:12px">Kurva nilai buku</h3>`}${reg ? '' : ui.line({ labels: pts.map((m) => 'bln ' + m), series: [{ name: 'Nilai buku', color: '#64748b', values: pts.map((m) => Math.round((a.cost - Math.min(a.cost, (a.cost / a.life) * m)) / 1e5) / 10) }], h: 140, fmt: (v) => U.num(v, 1) + ' jt' })}${reg && ['ASSET', 'FINANCE'].includes(ctx.role) && a.completedAt ? `<p class="small"><button class="btn sm ghost" data-nav="56" data-q='${q({ sec: 'cap', id: a.id })}'>Kapitalisasi di NV-56</button></p>` : ''}</div>
        <div class="stack"><div class="card"><h3>${ui.icon('wrench', 16)} Laporkan kerusakan</h3>${ctx.can('mt.create') ? reportForm(ctx, [a], a.id) : '<p class="small muted">Role ini tidak dapat melapor.</p>'}</div>
          <div class="card"><h3>Riwayat aset</h3>${a.history.length ? `<ul class="tl">${a.history.map((h) => `<li><b>${esc(h.event)}</b>${h.ref ? ' ' + ui.id(h.ref) : ''}<div class="t">${U.datetime(h.ts)} · ${esc(S.userName(s, h.by))}</div></li>`).join('')}</ul>` : '<p class="small muted">—</p>'}</div></div></div>
        <div class="card"><h3>Permintaan perbaikan & work order</h3>${ui.table([{ h: 'Dokumen', f: (x) => ui.id(x.id) }, { h: 'Uraian', f: (x) => esc(x.issue || x.notes || x.assignee) }, { h: 'Status', f: (x) => ui.status(x.status) }], mts.concat(wos), { empty: 'Belum ada.' })}</div></div>`;
    },
    actions: {
      sel(el, ctx) {
        ctx.L.id = el.value;
        ctx.rerender();
      },
      report,
    },
  };

  /* NV-55: lihat IIFE "NV-55 Asset Maintenance Center" di akhir file (NP-HAWK-FINANCE-NV55-001) */

  /* NV-56: lihat IIFE "NV-56 Asset Financial Center" di akhir file (NP-HAWK-FINANCE-NV56-001) */
})();

/* ======================================================================
   NV-53 Asset Control Center — NP-HAWK-FINANCE-NV53-001 (Aji "setuju semua" 2026-12-12, D1–D20).
   ASSET (Diana): 4 tab — Asset Register (default), Asset Opname, Asset Transfer, Asset Adjustment.
   SUPERVISOR = proxy Outlet (D2): opname cabang, Reason & Evidence, konfirmasi keluar / terima transfer.
   FINANCE: register lama + kartu approval transfer & adjustment (hanya Asri / Meli, bukan pembuat — D3).
   OWNER / BU MANAGER: register lama read-only.
   STANDARDIZATION-001 S4 (Aji, 17 Des 2026): ASSET, OWNER, BU_MANAGER, FINANCE memakai Center 4 tab yang sama (read-only untuk
   non-ASSET; FINANCE tetap kartu approval). Barcode, filter barcode, scan lookup + notifikasi lokasi/transfer untuk semua role tsb.
   Generate barcode, Kode Barcode, cetak label, dan semua aksi asset/aop/atr/aadj tetap role contract (ASSET). Semua aksi lewat HAWK.api (kontrak asset.* / aop.* / atr.* / aadj.*) — DEMO.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  /* S4: cetak label = pekerjaan pengelola barcode (role yang boleh asset.genBarcode, saat ini ASSET) */
  const canPrint = (ctx) => ctx.can('asset.genBarcode');
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const ACC = S.ACC;
  const q = (o) => esc(JSON.stringify(o));

  const TABS = { REG: 'Asset Register', AOP: 'Asset Opname', ATR: 'Asset Transfer', AADJ: 'Asset Adjustment' };
  const ASTATUS = { REGISTERED: ['Registered', 'info'], ACTIVE: ['Active', 'ok'], PENDING_DISPOSAL: ['Inactive', 'warn'], DISPOSED: ['Disposed', 'bad'] };
  const CONDB = { GOOD: 'ok', FAIR: 'warn', DAMAGED: 'bad', NI: '' };
  const ACQ = { PENDING: ['Pending Acquisition', 'warn'], CAPITALIZED: ['Capitalized', 'ok'], MIGRATED: ['Migrated / existing', ''] };
  const OPST = { PLANNED: ['Not Started', ''], COUNTING: ['In Progress', 'info'], SUBMITTED: ['Pending Review', 'warn'], INVESTIGATION: ['Investigation', 'warn'], COMPLETED: ['Completed', 'ok'], NO_ADJUSTMENT: ['No Need Adjustment', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const DST = { PENDING_INVESTIGATION: ['Pending Investigation', 'warn'], WAITING_OUTLET: ['Waiting Outlet Response', 'info'], RESPONSE_RECEIVED: ['Response Received', 'gold'], UNDER_REVIEW: ['Under Review', 'info'], FOLLOW_UP: ['Follow-up Required', 'gold'], RESOLVED: ['Resolved', 'ok'] };
  const ACTS = { NO_ADJUSTMENT: 'No Need Adjustment', MAINTENANCE: 'Maintenance Request (NV-55)', TRANSFER: 'Asset Transfer', ADJUSTMENT: 'Asset Adjustment', REGISTER: 'Asset Registration', REVIEW: 'Under Review' };
  const TRST = { DRAFT: ['Draft', ''], PENDING_APPROVAL: ['Pending Approval', 'warn'], RETURNED: ['Returned', 'warn'], REJECTED: ['Rejected', 'bad'], APPROVED: ['Approved', 'info'], IN_TRANSIT: ['In Transit', 'gold'], RECEIVED: ['Received — lokasi belum diperbarui', 'warn'], COMPLETED: ['Completed', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const APST = { DRAFT: ['Draft', ''], PENDING_APPROVAL: ['Pending Approval', 'warn'], RETURNED: ['Returned', 'warn'], REJECTED: ['Rejected', 'bad'], APPROVED: ['Approved', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const APPL = { NOT_APPLIED: ['Not Applied', ''], APPLIED: ['Applied', 'ok'] };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir', YTD: 'Tahun berjalan' };
  const PAGE_SIZES = [10, 25, 50];
  const SAMPLE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#d9d4c7"/><rect x="22" y="22" width="76" height="46" rx="4" fill="#8a7a5c"/><circle cx="60" cy="45" r="12" fill="#e8dcc0"/><text x="60" y="86" font-size="8" text-anchor="middle" fill="#4a4030">FOTO CONTOH (DEMO)</text></svg>');
  const BLOCKED = (t) => `<span class="badge nv53-blk" title="${esc(t)}">BLOCKED</span>`;

  const dash = '<span class="muted nv53-na">—</span>';
  const na = (t) => `<span class="muted nv53-na" title="${esc(t)}">n/a</span>`;
  const bdg = (m, k, cls) => { const x = m[k] || [k, '']; return `<span class="badge ${x[1]} ${cls || ''}" data-st="${esc(k)}">${esc(x[0])}</span>`; };
  const dt = (v) => (v ? U.datetime(v) : dash);
  const dd = (v) => (v ? U.date(v) : dash);
  const who = (s, id) => (id ? esc(S.userName(s, id)) : dash);
  const matchQ = (qq, ...vals) => !qq || vals.some((v) => String(v || '').toLowerCase().includes(qq));
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    if (!d) return false;
    const t = String(s.meta.demoDate).slice(0, 7);
    const [y, m] = t.split('-').map(Number);
    const ym = (k) => new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7);
    const x = String(d).slice(0, 7);
    if (per === 'MTD') return x === t;
    if (per === 'PREV') return x === ym(1);
    if (per === 'L3M') return x >= ym(2) && x <= t;
    if (per === 'YTD') return x.slice(0, 4) === t.slice(0, 4) && x <= t;
    return true;
  };
  const buName = (s, org) => { const b = S.buOf(s, org); return b ? S.orgName(s, b) : '—'; };
  const outletName = (s, org) => (S.isOutlet(s, org) ? S.orgName(s, org) : `${S.orgName(s, org)} <span class="tiny muted">(non-outlet)</span>`);
  const outletTxt = (s, org) => S.orgName(s, org);
  const condCell = (c) => { const k = S.condCat(c); return k ? `<span class="badge ${CONDB[k]} nv53-cond" data-c="${k}" title="${esc(c || 'Belum diperiksa')}">${esc(ACC.COND[k])}</span>` : `<span class="badge" title="Nilai tersimpan tidak dikenal">${esc(c)}</span>`; };
  const condRaw = (c) => (c ? `${condCell(c)}<div class="tiny muted">${esc(c)}</div>` : condCell(c)); // opname: teks tersimpan ikut tampil agar temuan kondisi jelas
  const condTxt = (c) => { const k = S.condCat(c); return k ? ACC.COND[k] : c; };
  const qtyU = (a) => `${S.assetQty(a)} ${esc(S.assetUnit(a))}`;
  const photosHtml = (ph) => ((ph || []).length ? `<span class="nv53-thumbs">${ph.map((p, i) => `<img src="${p}" alt="Foto ${i + 1}" class="nv53-thumb">`).join('')}</span>` : dash);

  /* ---------- model ---------- */
  const capJournal = (s, a) => a.capJournal || ((s.journals || []).find((j) => j.source === a.id && j.kind === 'CAPITALIZATION') || {}).id || null;
  const acqStatus = (s, a) => (a.status === 'REGISTERED' ? 'PENDING' : capJournal(s, a) || a.source ? 'CAPITALIZED' : 'MIGRATED');
  const capitalized = (a) => !['REGISTERED', 'DISPOSED'].includes(a.status) && a.cost > 0;
  const nextMaint = (s, a) => (a.status === 'ACTIVE' ? S.nextService(a, s) : null);
  const assetsIn = (ctx) => ctx.s.assets.filter((a) => ctx.inScope(a.org));
  const aops = (ctx) => (ctx.s.assetOpnames || []).filter((o) => ctx.inScope(o.org));
  const atrs = (ctx) => (ctx.s.assetTransfers || []).filter((t) => ctx.inScope(t.fromOrg)); // D18: BU/Outlet transfer = asal
  const aadjs = (ctx) => (ctx.s.assetAdjustments || []).filter((d) => ctx.inScope(d.org));
  const aopOf = (s, id) => (s.assetOpnames || []).find((o) => o.id === id);
  const lineName = (s, l) => (l.unreg ? l.name : (S.asset(s, l.asset) || {}).name || l.asset);
  const req = (o) => o.lines.filter((l) => !l.unreg);
  const checkedN = (o) => req(o).filter(S.aopChecked).length;
  const matchedN = (o) => (o.status === 'PLANNED' ? 0 : req(o).filter((l) => S.aopChecked(l) && !S.aopDisc(l)).length);
  const discAssetN = (o) => o.lines.filter((l) => S.aopChecked(l) && S.aopDisc(l)).length;
  const prog = (o) => (req(o).length ? Math.round((checkedN(o) / req(o).length) * 100) : 0);
  const aopFinal = (o) => ['COMPLETED', 'NO_ADJUSTMENT', 'CANCELLED'].includes(o.status);
  const lastResp = (l) => (l.disc && l.disc.responses.length ? l.disc.responses[l.disc.responses.length - 1] : null);
  const valTxt = (type, v) => (type === 'IDENTITY' && v && typeof v === 'object' ? ACC.IDENTITY_FIELDS.map((k) => `${k}: ${v[k] || '—'}`).join(' · ') : type === 'CONDITION' ? `${condTxt(v)} (${v || '—'})` : String(v === null || v === undefined || v === '' ? '—' : v));

  /* ---------- filtering (dipakai tabel, kartu & export) ---------- */
  function regBase(ctx) {
    const { s, L } = ctx;
    const qq = String(L.r_q || '').trim().toLowerCase();
    return assetsIn(ctx).filter((a) => (!L.r_cat || a.cat === L.r_cat) && (!L.r_per || a.status === 'REGISTERED' || inPeriod(s, L.r_per, a.acquired)) && matchQ(qq, a.id, a.name, a.serial, a.brand, a.model, a.aopRef, a.barcode));
  }
  const regStatusOk = (L, a) => !L.r_st || (L.r_st === 'CURRENT' ? a.status !== 'DISPOSED' : L.r_st === 'CAPITALIZED' ? capitalized(a) : a.status === L.r_st);
  const nv1Ok = (s, L, a) => (!L.r_nv1 || (L.r_nv1 === 'CURRENT' ? !!S.assetCondition(s, a) : S.assetCondition(s, a) === L.r_nv1)) && (!L.r_svc || S.serviceState(s, a) === L.r_svc);
  const regRows = (ctx) => regBase(ctx).filter((a) => (!ctx.L.r_bc || (ctx.L.r_bc === 'Y' ? !!a.barcode : !a.barcode && a.status !== 'DISPOSED')) && regStatusOk(ctx.L, a) && (!ctx.L.r_cond || S.condCat(a.condition) === ctx.L.r_cond) && nv1Ok(ctx.s, ctx.L, a));
  function aopRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.o_q || '').trim().toLowerCase();
    return aops(ctx).filter((o) => (!L.o_st || o.status === L.o_st) && (!L.o_cat || o.lines.some((l) => !l.unreg && (S.asset(s, l.asset) || {}).cat === L.o_cat)) && (!L.o_per || !aopFinal(o) || inPeriod(s, L.o_per, o.date)) && (!L.o_fd || o.lines.some((l) => S.aopFindings(l).includes(L.o_fd))) && matchQ(qq, o.id, ...o.lines.map((l) => `${l.asset || ''} ${lineName(s, l)} ${(S.asset(s, l.asset) || {}).serial || ''}`)));
  }
  const trOpen = (t) => ACC.TR_OPEN.includes(t.status);
  function atrRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.t_q || '').trim().toLowerCase();
    return atrs(ctx).filter((t) => (!L.t_per || trOpen(t) || inPeriod(s, L.t_per, t.date)) && (!L.t_to || t.toOrg === L.t_to) && (!L.t_st || (L.t_st === 'RECV' ? ['RECEIVED', 'COMPLETED'].includes(t.status) : t.status === L.t_st)) && (!L.t_ap || apOfTr(t) === L.t_ap) && matchQ(qq, t.id, t.asset, (S.asset(s, t.asset) || {}).name, (S.asset(s, t.asset) || {}).serial, t.aopRef));
  }
  const apOfTr = (t) => (['APPROVED', 'IN_TRANSIT', 'RECEIVED', 'COMPLETED'].includes(t.status) || (t.status === 'CANCELLED' && t.approvedBy) ? 'APPROVED' : t.status === 'CANCELLED' ? 'CANCELLED' : t.status);
  const adjPending = (d) => ACC.ADJ_OPEN.includes(d.status) && d.application === 'NOT_APPLIED';
  function aadjRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.d_q || '').trim().toLowerCase();
    return aadjs(ctx).filter((d) => (!L.d_pend || adjPending(d)) && (!L.d_done || d.application === 'APPLIED') && (!L.d_per || adjPending(d) || inPeriod(s, L.d_per, d.date)) && (!L.d_type || d.type === L.d_type) && (!L.d_ap || d.status === L.d_ap) && (!L.d_appl || d.application === L.d_appl) && matchQ(qq, d.id, d.asset, (S.asset(s, d.asset) || {}).name, (S.asset(s, d.asset) || {}).serial, d.aopRef));
  }

  /* ---------- UI helpers ---------- */
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { from: (pg - 1) * ps, ps, html: (shown) => `<div class="row nv2-pager nv40-pager"><span class="tiny muted" id="nv53-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv53-ps">Baris</label><select class="inp sm" id="nv53-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((x) => `<option value="${x}" ${x === ps ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>` };
  }
  const sel = (id, ch, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" ${ch ? `data-ch="${ch}"` : ''}>${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const myBus = (ctx) => S.bus(ctx.s).filter((b) => (ctx.user.scope || []).includes(b.id) || ctx.role === 'OWNER');
  const locsOf = (ctx, bu) => ctx.s.org.filter((o) => ['BRANCH', 'DIVISION', 'BU', 'OFFICE'].includes(o.type) && o.status === 'ACTIVE' && o.scope === 'IN' && (bu ? S.buOf(ctx.s, o.id) === bu : myBus(ctx).some((b) => b.id === S.buOf(ctx.s, o.id))));
  function scopeSel(ctx, label) {
    const { s } = ctx;
    const bus = myBus(ctx);
    const bu = bus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
    const outs = locsOf(ctx, bu === 'ALL' ? null : bu).filter((o) => o.type !== 'BU' && o.type !== 'OFFICE');
    const br = outs.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';
    return `<div class="field"><label for="nv53-bu">${label ? 'Source ' : ''}Business Unit</label><select class="inp" id="nv53-bu" data-ch="bu"><option value="ALL">All Business Units</option>${bus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv53-br">${label ? 'Source ' : ''}Outlet</label><select class="inp" id="nv53-br" data-ch="br"><option value="ALL">All Outlets</option>${outs.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
  }
  const perSel = (id, ch, cur, label) => sel(id, ch, label, null, Object.entries(PERIODS), cur);
  const searchBar = (v, ph) => `<div class="nv2-search nv40-search nv53-search"><input class="inp" id="nv53-q" type="search" value="${esc(v || '')}" placeholder="${esc(ph)}" aria-label="Cari" data-ch="q"><button class="btn sm ghost" data-a="reset" id="nv53-reset">↺ Reset Filter</button></div><p class="tiny muted nv53-nobc">Pencarian: kode, nama, serial, brand, model, barcode. Barcode dibuat otomatis (Kode BU–Kategori–Nomor) — aset tanpa barcode tampil Not Generated.</p>`;
  const exportBar = (n) => `<div class="row nv40-exp nv53-exp"><span class="tiny muted">Export mengikuti tab, filter & scope aktif.</span><button class="btn sm" data-a="export" id="nv53-export" ${n ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;
  const chip = (txt, a) => `<div class="row nv40-chip nv53-chip"><span class="badge gold">${esc(txt)}</span><button class="link small" data-a="${a}">Hapus filter ×</button></div>`;
  const cardBtn = (k, label, value, unit, extra) => `<button class="card nv40-card nv53-card" data-a="card" data-v="${k}" data-k="${k}"><span class="tiny muted">${esc(label)}</span><b class="nv40-cnum nv53-cnum">${value}</b><span class="tiny muted">${unit}</span>${extra || ''}</button>`;
  const cats = (s) => U.uniq(s.assets.map((a) => a.cat)).sort().map((c) => [c, c]);

  /* ---------- photo picker (mekanisme foto DEMO, sama dengan Smart Staff: gambar asli, maks 3, data:image) ---------- */
  const phStore = (L) => (L.ph = L.ph || {});
  const picker = (L, key) => { const ph = phStore(L)[key] || []; return `<div class="nv53-ph" id="nv53-ph-${key}">${ph.map((p, i) => `<span class="nv53-phi"><img src="${p}" alt="Foto ${i + 1}"><button class="btn sm ghost" data-a="phDel" data-k="${key}" data-i="${i}" aria-label="Hapus foto">✕</button></span>`).join('')}${ph.length < 3 ? `<label class="btn sm ghost nv53-phadd">📷 Tambah foto<input type="file" accept="image/*" data-ch="phFile" data-k="${key}" hidden></label><button class="btn sm ghost" data-a="phSample" data-k="${key}" id="nv53-phs-${key}">🖼 Pakai foto contoh</button>` : ''}<span class="tiny muted">Foto DEMO (disimpan di state browser, maks 3; produksi: object storage). Dokumen PDF ${BLOCKED('Penyimpanan dokumen belum tersedia')}</span></div>`; };
  const phRefresh = (L, key) => { const el = document.getElementById('nv53-ph-' + key); if (el) el.outerHTML = picker(L, key); };
  function readPhoto(file, cb) {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => { const k = Math.min(1, 640 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.7)); };
      img.onerror = () => cb(null);
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  /* ================= NV53-ASSET-IDENTIFICATION-001 — barcode, cetak label, scan & validasi lokasi ================= */
  const C128 = HAWK.code128;
  const bcCell = (s, a) => (a.barcode ? `<span class="mono small nv53-bc" data-bc="${esc(a.barcode)}">${esc(a.barcode)}</span>` : `<span class="badge nv53-bcng" data-st="NOT_GENERATED" title="${esc(S.bcWhyNot(s, a))}">Not Generated</span>`);
  const SCANTXT = {
    MATCH: 'Lokasi aset sesuai dengan lokasi terdaftar di sistem. Kondisi, qty & penyelesaian opname tetap diperiksa terpisah.',
    DISCREPANCY: 'Aset ditemukan di lokasi berbeda tanpa Asset Transfer yang menjelaskan perbedaan ini. Lokasi terdaftar TIDAK diubah otomatis.',
    IN_TRANSIT: 'Transfer Out sudah dikonfirmasi; outlet tujuan belum mengonfirmasi penerimaan.',
    PENDING_CONFIRMATION: 'Aset berada di outlet tujuan; penerimaan belum dikonfirmasi lewat workflow transfer. Scan tidak mengonfirmasi penerimaan.',
    PENDING_APPROVAL: 'Transfer sudah diajukan, menunggu approval Accounting. Aset masih tercatat di lokasi asal.',
    APPROVED: 'Transfer disetujui; pengiriman fisik (Transfer Out) belum dikonfirmasi.',
    EXCEPTION: 'Lokasi scan tidak cocok dengan asal / tujuan maupun status transfer terverifikasi — perlu review.',
    NOT_FOUND: 'Barcode / Asset Code tidak dikenal di Asset Master.',
    DUPLICATE: 'Aset ini sudah di-scan di opname ini — tidak dicatat ulang, qty tidak bertambah.',
    INACTIVE: 'Aset Inactive (usulan disposal) — tidak dipakai untuk layanan.',
    DISPOSED: 'Aset sudah Disposed — tidak semestinya ada secara fisik; perlu review.',
    NOT_RECEIVED: 'Aset masih Registered (belum diterima / dikapitalisasi).',
  };
  const locTxt = (s, org, loc) => `${esc(buName(s, org))} › ${esc(S.orgName(s, org))}${loc ? ' › ' + esc(loc) : ''}`;
  function scanNotice(ctx, ev, insp) {
    const { s } = ctx;
    const a = ev.asset ? S.asset(s, ev.asset) : null;
    const lbl = S.SCAN[ev.result] || [ev.result, ''];
    const t = ev.transfer ? (s.assetTransfers || []).find((x) => x.id === ev.transfer) : null;
    const tr = t ? `<dl class="kv nv53-sc-tr"><dt>Transfer Reference</dt><dd><button class="link mono small" data-nav="53" data-q='${q({ tab: 'ATR', id: t.id, r: String(Date.now()) })}'>${esc(t.id)}</button> ${bdg(TRST, t.status)}</dd><dt>Origin</dt><dd>${locTxt(s, t.fromOrg, t.fromLocation)}</dd><dt>Destination</dt><dd>${locTxt(s, t.toOrg, t.toLocation)}</dd><dt>Transfer Out Date</dt><dd>${t.outAt ? U.datetime(t.outAt) : dash}</dd><dt>Receiving Status</dt><dd>${t.inAt ? 'Diterima ' + U.datetime(t.inAt) : t.status === 'IN_TRANSIT' ? '<b>Menunggu konfirmasi penerimaan outlet tujuan</b>' : 'Belum dikirim'}</dd></dl>` : '';
    const reg = a ? `<dl class="kv"><dt>Asset Barcode</dt><dd class="mono">${esc(a.barcode || '—')}</dd><dt>Asset Name</dt><dd>${esc(a.name)}</dd><dt>Registered Location</dt><dd>${locTxt(s, a.org, a.location || a.plannedLocation)}</dd>${insp ? `<dt>Actual Inspection Location</dt><dd>${locTxt(s, insp.org, insp.room)}</dd>` : ''}</dl>` : '';
    const room = ev.roomDiff ? '<p class="small warn-t nv53-sc-room">Ruang / lokasi inspeksi berbeda dari ruang terdaftar (outlet sama) — catat di kolom Actual Location opname.</p>' : '';
    const acts = a ? `<div class="row nv53-sc-acts"><button class="btn sm ghost" data-nav="54" data-q='${q({ id: a.id, r: String(Date.now()) })}'>View Asset Detail</button><button class="btn sm ghost" data-nav="54" data-q='${q({ id: a.id, tab: 'LOC', r: String(Date.now()) })}'>View Location History</button><button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'ATR', id: a.id, r: String(Date.now()) })}'>Check Asset Transfer</button></div>` : '';
    const rec = ['DISCREPANCY', 'EXCEPTION'].includes(ev.result) ? '<p class="tiny muted">Tindak lanjut: catat Reason &amp; Evidence dan investigasi lewat Asset Opname (temuan scan), atau ajukan Asset Transfer bila perpindahan sah. Tidak ada transfer / adjustment otomatis.</p>' : '';
    return `<div class="nv53-sc-notice ${lbl[1]}" id="nv53-sc-notice" data-res="${esc(ev.result)}"><b class="nv53-sc-lbl">${esc(lbl[0].toUpperCase())}</b><p class="small">${esc(SCANTXT[ev.result] || '')}</p>${reg}${room}${tr}${rec}${acts}</div>`;
  }
  /* Scan lookup (Asset Register / Transfer): hanya membaca — tidak menyimpan apa pun */
  function scanModal(ctx, code) {
    const { s, L } = ctx;
    const a = S.assetByCode(s, code);
    L.scanCode = code;
    if (!a) { ui.openModal('Scan Barcode', `<div id="nv53-scan-res" data-code="${esc(code)}">${scanNotice(ctx, { result: 'NOT_FOUND' })}<p class="tiny muted">Kode: <span class="mono">${esc(code)}</span> · gunakan pencarian manual bila label rusak.</p></div>`, '<button class="btn ghost" data-close-modal>Tutup</button>'); return; }
    const t = S.accOpenTransfer(s, a.id);
    const f = [['Asset Code', `<span class="mono">${esc(a.id)}</span>`], ['Barcode ID', a.barcode ? `<span class="mono">${esc(a.barcode)}</span>` : bcCell(s, a)], ['Asset Name', esc(a.name)], ['Asset Category', esc(a.cat)], ['Current Business Unit', esc(buName(s, a.org))], ['Current Outlet', outletName(s, a.org)], ['Current Room / Location', esc(a.location || ('Rencana: ' + (a.plannedLocation || '—')))], ['Asset Condition', condCell(a.condition)], ['Asset Status', bdg(ASTATUS, a.status)], ['Current Transfer Status', t ? `${bdg(TRST, t.status)} <span class="mono tiny">${esc(t.id)}</span>` : '<span class="muted small">Tidak ada transfer aktif</span>']];
    const orgs = s.org.filter((o) => ['BRANCH', 'BU', 'OFFICE'].includes(o.type) && o.scope !== 'OUT');
    const ins = L.scanOrg ? { org: L.scanOrg, room: L.scanRoom || '' } : null;
    const ev = ins ? S.scanEval(s, a, ins.org, ins.room) : null;
    const body = `<div id="nv53-scan-res" data-asset="${esc(a.id)}"><dl class="kv nv53-sc-kv" id="nv53-sc-kv">${f.map(([x, y]) => `<dt>${x}</dt><dd>${y}</dd>`).join('')}</dl>
      <div class="grid g2 nv53-sc-ctx"><div class="field"><label for="nv53-sc-org">Lokasi inspeksi (outlet / BU) — dipilih pemeriksa</label><select class="inp" id="nv53-sc-org" data-ch="scanCtx"><option value="">— pilih lokasi inspeksi —</option>${orgs.map((o) => `<option value="${o.id}" ${L.scanOrg === o.id ? 'selected' : ''}>${esc(S.orgName(s, o.id))}</option>`).join('')}</select></div><div class="field"><label for="nv53-sc-room">Ruang / lokasi aktual (opsional)</label><input class="inp" id="nv53-sc-room" value="${esc(L.scanRoom || '')}" data-ch="scanCtx"></div></div>
      ${ev ? scanNotice(ctx, ev, ins) : '<p class="tiny muted" id="nv53-sc-hint">Pilih lokasi inspeksi untuk validasi lokasi. Lokasi tidak diambil dari akun / perangkat / barcode.</p>'}
      <p class="tiny muted">Scan hanya membaca data terkini dari Asset Master — tidak mengubah master, tidak membuat transfer / adjustment / jurnal.</p></div>`;
    ui.openModal('Scan Barcode · ' + (a.barcode || a.id), body, `${a.barcode && canPrint(ctx) ? `<button class="btn ghost" data-a="bcPrint" data-p="${esc(a.id)}">Print Barcode</button>` : ''}<button class="btn ghost" data-close-modal>Tutup</button>`);
  }
  /* Label 50×30 mm: JAENS ENTERPRISES, barcode Code 128, Barcode ID, nama aset, Asset Code (tanpa outlet / ruang) */
  const labelHtml = (a) => `<div class="nv53-lbl" data-bc="${esc(a.barcode)}"><div class="nv53-lbl-co">JAENS ENTERPRISES</div>${C128.svg(a.barcode, { height: 40, width: '100%', h: '11mm' })}<div class="nv53-lbl-id mono">${esc(a.barcode)}</div><div class="nv53-lbl-nm">${esc(a.name)}</div>${a.id !== a.barcode ? `<div class="nv53-lbl-ac mono">${esc(a.id)}</div>` : ''}</div>`;
  function printModal(ctx, ids) {
    const list = ids.map((id) => S.asset(ctx.s, id)).filter((a) => a && a.barcode);
    if (!list.length) return ui.toast('Tidak ada aset dengan barcode untuk dicetak', 'bad');
    ctx.L.printIds = list.map((a) => a.id);
    ui.openModal(`Print Barcode · ${list.length} label`, `<p class="tiny muted">Label 50 × 30 mm · Code 128 · cetak ulang tidak membuat identitas baru. Printer &amp; scanner fisik belum diverifikasi.</p><div class="nv53-lbls" id="nv53-lbls">${list.map(labelHtml).join('')}</div>`, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="bcDoPrint" id="nv53-bc-doprint">Cetak ${list.length} label</button>`);
  }
  function doPrint(ctx) {
    const list = (ctx.L.printIds || []).map((id) => S.asset(HAWK.store.state, id)).filter((a) => a && a.barcode);
    let box = document.getElementById('hawk-print');
    if (!box) { box = document.createElement('div'); box.id = 'hawk-print'; document.body.appendChild(box); }
    box.innerHTML = list.map(labelHtml).join('');
    HAWK.lastPrint = { size: '50x30mm', symbology: 'CODE128-B', codes: list.map((a) => a.barcode), at: new Date().toISOString() };
    (HAWK.printImpl || window.print).call(window);
  }
  function codesModal(ctx) {
    const { s } = ctx;
    const c = S.bcCodes(s);
    const edit = ctx.can('bc.setCode');
    const row = (kind, key, label, cur, master, i) => `<tr data-kind="${kind}" data-key="${esc(key)}"><td>${esc(label)}</td>${kind === 'BU' ? `<td class="mono">${esc(master)}</td>` : ''}<td class="mono nv53-bcc-cur">${cur ? esc(cur) : '<span class="badge" data-st="NONE">Belum diisi</span>'}</td><td>${edit ? `<span class="row" style="gap:6px;flex-wrap:nowrap"><input class="inp sm" id="nv53-bcc-${kind}-${i}" value="${esc(cur || '')}" maxlength="6" style="max-width:96px" aria-label="Kode ${esc(label)}"><button class="btn sm ghost" data-a="bcSet" data-k="${kind}" data-i="${i}" data-key="${esc(key)}">Simpan</button></span>` : ''}</td></tr>`;
    const bus = Object.keys(c.bu);
    const cats = S.assetCats(s);
    const hist = (s.barcodeCodeHist || []).slice(0, 10).map((h) => `<li><span class="mono tiny">${esc(U.datetime(h.ts))}</span> · ${esc(h.kind)} ${esc(h.kind === 'BU' ? S.orgName(s, h.key) : h.key)}: ${esc(h.before || '—')} → <b>${esc(h.after)}</b> · ${who(s, h.by)}</li>`).join('');
    ui.openModal('Kode Barcode Aset', `<div id="nv53-bcc"><p class="tiny muted">Format barcode: <b>KODE BU – KODE KATEGORI – NOMOR URUT</b> (contoh SPA-HVAC-0001). Kode diisi manual (2–6 huruf kapital / angka, unik); barcode selalu dibuat otomatis. Mengganti kode <b>tidak mengubah</b> barcode yang sudah terbit; nomor urut tidak pernah dipakai ulang.</p>
      <h4>Business Unit</h4><table class="tbl" id="nv53-bcc-bu"><thead><tr><th>Business Unit</th><th>Kode master</th><th>Kode barcode</th><th></th></tr></thead><tbody>${bus.map((b, i) => row('BU', b, S.orgName(s, b), c.bu[b], (S.org(s, b) || {}).code, i)).join('')}</tbody></table>
      <h4 style="margin-top:12px">Asset Category</h4><table class="tbl" id="nv53-bcc-cat"><thead><tr><th>Kategori</th><th>Kode barcode</th><th></th></tr></thead><tbody>${cats.map((k, i) => row('CAT', k, k, c.cat[k], '', i)).join('')}</tbody></table>
      <details class="nv46-hist" style="margin-top:10px"><summary class="small">Riwayat perubahan kode (${(s.barcodeCodeHist || []).length})</summary><ul class="tiny">${hist}</ul></details></div>`, '<button class="btn ghost" data-close-modal>Tutup</button>');
  }
  function genAllModal(ctx) {
    const { s } = ctx;
    const cand = assetsIn(ctx).filter((a) => !a.barcode && a.status !== 'DISPOSED');
    const ok = cand.filter((a) => S.bcPrefix(s, a));
    const no = cand.filter((a) => !S.bcPrefix(s, a));
    ctx.L.genIds = ok.map((a) => a.id);
    ui.openModal('Generate Missing Barcodes', `<div id="nv53-genall"><p class="small">Akan dibuat <b id="nv53-genall-n">${ok.length}</b> barcode baru. Barcode yang sudah ada tidak ditimpa; aset Disposed dilewati; Asset Code & nilai aset tidak berubah.</p>${ok.length ? `<ul class="tiny">${ok.map((a) => `<li><span class="mono">${esc(a.id)}</span> ${esc(a.name)} → <span class="mono">${esc(S.bcPrefix(s, a))}-…</span></li>`).join('')}</ul>` : ''}${no.length ? `<p class="small warn-t">${no.length} aset belum bisa dibuat (kode belum diisi):</p><ul class="tiny">${no.map((a) => `<li><span class="mono">${esc(a.id)}</span> — ${esc(S.bcWhyNot(s, a))}</li>`).join('')}</ul>` : ''}</div>`, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="bcGenAllOk" id="nv53-genall-ok" ${ok.length ? '' : 'disabled'}>Generate ${ok.length} barcode</button>`);
  }
  function bcBar(ctx, rows) {
    const { s, L } = ctx;
    const base = regBase(ctx).filter((a) => a.status !== 'DISPOSED');
    const w = base.filter((a) => a.barcode).length;
    const pr = rows.filter((a) => a.barcode).length;
    const can = ctx.can('asset.genBarcode');
    return `<div class="card nv53-bcbar" id="nv53-bcbar"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
      <button class="nv53-bcind ${L.r_bc === 'Y' ? 'on' : ''}" data-a="bcF" data-v="Y" id="nv53-bc-with">Assets With Barcode <b>${w}</b></button>
      <button class="nv53-bcind ${L.r_bc === 'N' ? 'on' : ''}" data-a="bcF" data-v="N" id="nv53-bc-without">Assets Without Barcode <b>${base.length - w}</b></button>
      <span class="row" style="gap:6px;flex-wrap:nowrap"><input class="inp" id="nv53-scan" placeholder="Scan / ketik barcode lalu Enter" aria-label="Scan barcode" autocomplete="off" data-ch="scanLook" style="min-width:220px"><button class="btn sm" data-a="scanBtn" id="nv53-scan-btn">Scan Barcode</button></span>
      ${can ? '<button class="btn sm ghost" data-a="bcGenAll" id="nv53-bc-genall">Generate Missing Barcodes</button>' : ''}
      ${canPrint(ctx) ? `<button class="btn sm ghost" data-a="bcPrintAll" id="nv53-bc-printall" ${pr ? '' : 'disabled'}>Bulk Print Barcode (${pr})</button>` : ''}
      ${ctx.can('bc.setCode') ? '<button class="btn sm ghost" data-a="bcCodes" id="nv53-bc-codes">Kode Barcode</button>' : ''}</div>
      <p class="tiny muted">Barcode permanen BU–Kategori–Nomor (tidak berubah saat transfer / ganti nama / kategori). Scanner keyboard-wedge: arahkan kursor ke kolom scan. Bulk print mengikuti filter aktif.</p></div>`;
  }

  /* ================= TAB 1 — Asset Register ================= */
  function regTab(ctx) {
    const { s, L } = ctx;
    const base = regBase(ctx).filter((a) => !L.r_cond || S.condCat(a.condition) === L.r_cond);
    const cur = base.filter((a) => a.status !== 'DISPOSED');
    const cap = base.filter(capitalized);
    const qtySum = (arr) => U.sum(arr, S.assetQty);
    const C = [
      ['CURRENT', 'Total Registered Assets', cur.length, `record · ${qtySum(cur)} unit fisik/rencana (termasuk Registered, tanpa Disposed)`],
      ['CAPITALIZED', 'Acquisition Value', U.rp(U.sum(cap, (a) => a.cost)), `${cap.length} aset terkapitalisasi, belum disposed`],
      ['CAPITALIZED', 'Net Book Value', U.rp(U.sum(cap, (a) => S.depreciation(s, a).book)), 'garis lurus (S.depreciation, sama dengan NV-56)'],
      ['ACTIVE', 'Active Assets', base.filter((a) => a.status === 'ACTIVE').length, 'record berstatus Active'],
      ['PENDING_DISPOSAL', 'Inactive Assets', base.filter((a) => a.status === 'PENDING_DISPOSAL').length, 'record Inactive (usulan disposal)'],
      ['REGISTERED', 'Pending Acquisition', base.filter((a) => a.status === 'REGISTERED').length, 'Registered — belum diterima / dikapitalisasi'],
    ];
    const cards = `<div class="nv40-cards nv53-cards" id="nv53-rcards">${C.map(([k, l, v, u], i) => cardBtn(k, l, v, esc(u)).replace('data-k="', `data-i="${i}" data-k="`)).join('')}</div><p class="tiny muted">Total menghitung <b>record aset</b> (aset grup = 1 record; qty unit ditampilkan terpisah). Acquisition Value &amp; Net Book Value hanya aset terkapitalisasi yang belum disposed; aset Registered tidak punya nilai (bukan nol). NV-01 menghitung aset fisik (tanpa Registered) sehingga totalnya bisa berbeda.</p>`;
    const filt = `<div class="card nv40-filter nv53-filter"><div class="nv40-fgrid nv53-fgrid">${scopeSel(ctx)}${sel('nv53-r-cat', 'r_cat', 'Asset Category', 'Semua kategori', cats(s), L.r_cat)}${sel('nv53-r-cond', 'r_cond', 'Asset Condition', 'Semua kondisi', Object.entries(ACC.COND), L.r_cond)}${sel('nv53-r-st', 'r_st', 'Asset Status', 'Semua status', [['CURRENT', 'Semua kecuali Disposed'], ['CAPITALIZED', 'Terkapitalisasi (Active + Inactive)'], ...Object.entries(ASTATUS).map(([k, v]) => [k, v[0]])], L.r_st)}${perSel('nv53-r-per', 'r_per', L.r_per, 'Acquisition Period')}</div>${searchBar(L.r_q, 'Cari nama aset, kode aset, serial number...')}</div>`;
    const rows = regRows(ctx);
    const pg = pager(L, 'REG', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'Asset Code', f: (a) => `<button class="link mono small" data-nav="54" data-q='${q({ id: a.id, r: 'nv53' })}'>${esc(a.id)}</button>` },
      { h: 'Barcode', f: (a) => bcCell(s, a) },
      { h: 'Asset Name', f: (a) => `<button class="link" data-nav="54" data-q='${q({ id: a.id, r: 'nv53' })}'><b>${esc(a.name)}</b></button>${a.serial ? `<div class="tiny muted">SN ${esc(a.serial)}</div>` : ''}` },
      { h: 'Asset Category', f: (a) => esc(a.cat) }, { h: 'Business Unit', f: (a) => esc(buName(s, a.org)) }, { h: 'Outlet', f: (a) => outletName(s, a.org) },
      { h: 'Location / Room', f: (a) => (a.location ? `<span class="small">${esc(a.location)}</span>` : `<span class="small muted">Rencana: ${esc(a.plannedLocation || '—')}</span>`) },
      { h: 'Quantity', num: true, f: (a) => S.assetQty(a) }, { h: 'Unit', f: (a) => esc(S.assetUnit(a)) },
      { h: 'Acquisition Date', f: (a) => (a.acquired ? dd(a.acquired) : na('Belum dikapitalisasi')) },
      { h: 'Acquisition Value', num: true, f: (a) => (a.cost > 0 ? U.rp(a.cost) : na('Belum dikapitalisasi — nilai belum diakui')) },
      { h: 'Accumulated Depreciation', num: true, f: (a) => (a.cost > 0 ? U.rp(S.depreciation(s, a).accumulated) : na('Belum dikapitalisasi')) },
      { h: 'Net Book Value', num: true, f: (a) => (a.cost > 0 ? U.rp(a.status === 'DISPOSED' ? 0 : S.depreciation(s, a).book) : na('Belum dikapitalisasi')) },
      { h: 'Useful Life', f: (a) => (a.life ? `${a.life} bln` : na('Belum dikapitalisasi')) },
      { h: 'Asset Condition', f: (a) => condCell(a.condition) },
      { h: 'Next Maintenance', f: (a) => { const n = nextMaint(s, a); return n ? `<button class="link small ${n < s.meta.demoDate ? 'bad-t' : ''}" data-nav="55" data-q='${q({ tab: 'SCH', asset: a.id, r: 'nv53' })}'>${U.date(n)}</button>` : dash; } },
      { h: 'Asset Status', f: (a) => bdg(ASTATUS, a.status, 'nv53-ast') },
      { h: 'Acquisition Status', f: (a) => `<button class="link nv53-acq" data-a="acq" data-p="${esc(a.id)}">${bdg(ACQ, acqStatus(s, a))}</button>` },
      { h: 'Aksi', f: (a) => regActs(ctx, a) },
    ], page, { empty: 'Tidak ada aset sesuai filter.', rowCls: () => 'nv53-rrow', rowAttr: (a) => `data-asset="${esc(a.id)}" data-st="${a.status}"` });
    const create = ctx.can('asset.register') ? `<button class="btn" data-a="regNew" id="nv53-new-reg">+ Register Asset</button>` : '';
    const chips = (L.r_nv1 ? chip('NV-01: ' + (L.r_nv1 === 'CURRENT' ? 'Semua aset fisik (tanpa Registered & Disposed)' : S.ASSET_COND[L.r_nv1].label), 'clrNv1') : '') + (L.r_svc ? chip(L.r_svc === 'OVERDUE' ? 'Servis terlambat' : 'Servis jatuh tempo bulan ini', 'clrSvc') : '') + (L.r_st ? chip('Status: ' + ({ CURRENT: 'Semua kecuali Disposed', CAPITALIZED: 'Terkapitalisasi' }[L.r_st] || ASTATUS[L.r_st][0]), 'clrRegSt') : '');
    return `${filt}${cards}<div class="row nv53-acts">${create}<span class="tiny muted">Registrasi tidak membuat nilai aset, jurnal, penyusutan, atau stok fisik. Kapitalisasi tetap di NV-56.</span></div>${bcBar(ctx, rows)}${chips}${L.r_bc ? chip(L.r_bc === 'Y' ? 'Barcode: Available' : 'Barcode: Not Generated', 'clrBc') : ''}<div class="card nv53-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }
  function regActs(ctx, a) {
    const b = [];
    if (a.status === 'REGISTERED' && ctx.can('asset.complete')) b.push(`<button class="btn sm ${a.completedAt ? 'ghost' : ''} nv53-cmp" data-a="cmp" data-p="${esc(a.id)}">${a.completedAt ? 'Ubah info aktual' : 'Lengkapi info aktual'}</button>`);
    if (a.status === 'REGISTERED' && a.completedAt) b.push(`<button class="btn sm ghost" data-nav="56" data-q='${q({ sec: 'cap', id: a.id })}'>Kapitalisasi (NV-56)</button>`);
    if (a.status !== 'DISPOSED' && ctx.can('asset.updateMaster')) b.push(`<button class="btn sm ghost nv53-edit" data-a="edit" data-p="${esc(a.id)}">Edit master</button>`);
    if (!a.barcode && a.status !== 'DISPOSED' && ctx.can('asset.genBarcode')) b.push(`<button class="btn sm ghost nv53-bcgen" data-a="bcGen" data-p="${esc(a.id)}">Generate Barcode</button>`);
    if (a.barcode && canPrint(ctx)) b.push(`<button class="btn sm ghost nv53-bcprint" data-a="bcPrint" data-p="${esc(a.id)}">Print Barcode</button>`);
    b.push(`<button class="btn sm ghost" data-nav="54" data-q='${q({ id: a.id, r: 'nv53' })}'>Detail</button>`);
    return `<span class="row nv53-rowacts">${b.join('')}</span>`;
  }

  function regModal(ctx, pre) {
    const { s, L } = ctx;
    const f = (L.rf = L.rf || Object.assign({ qty: 1, unit: 'unit', regDate: s.meta.demoDate }, pre || {}));
    const bus = myBus(ctx).map((b) => b.id);
    if (!bus.includes(f.bu)) f.bu = f.org ? S.buOf(s, f.org) : bus[0];
    const locs = locsOf(ctx, f.bu);
    if (!locs.some((o) => o.id === f.org)) f.org = (locs.find((o) => S.isOutlet(s, o.id)) || locs[0] || {}).id;
    const body = `<div id="nv53-reg" class="nv53-form"><p class="tiny muted">Stage 1 — sebelum pengadaan. Tidak menandai aset diterima, tidak mengakui nilai, tidak membuat jurnal/penyusutan. Serial &amp; kondisi diisi setelah barang diterima (Stage 2).</p>
      <div class="field"><label>Asset Code</label><input class="inp" value="Otomatis (${esc(S.nextAssetCode(s, f.org))})" disabled></div>
      <div class="field"><label for="nv53-rg-name">Asset Name *</label><input class="inp" id="nv53-rg-name" value="${esc(f.name || '')}"></div>
      <div class="field"><label for="nv53-rg-cat">Asset Category *</label><input class="inp" id="nv53-rg-cat" list="nv53-cats" value="${esc(f.cat || '')}"><datalist id="nv53-cats">${cats(s).map(([c]) => `<option value="${esc(c)}">`).join('')}</datalist><span class="hint">Kategori dari master aset yang ada; master kategori terpisah belum ada (TO VERIFY).</span></div>
      ${sel('nv53-rg-bu', 'rgBu', 'Business Unit *', null, bus.map((b) => [b, S.orgName(s, b)]), f.bu)}
      ${sel('nv53-rg-org', 'rgOrg', 'Outlet / Lokasi *', null, locs.map((o) => [o.id, o.name + (S.isOutlet(s, o.id) ? '' : ' (non-outlet)')]), f.org)}
      <div class="field"><label for="nv53-rg-loc">Planned Location *</label><input class="inp" id="nv53-rg-loc" value="${esc(f.plannedLocation || '')}" placeholder="Contoh: Lantai 2 › Ruang Nail"></div>
      <div class="grid g2"><div class="field"><label for="nv53-rg-qty">Quantity *</label><input class="inp" type="number" min="1" step="1" id="nv53-rg-qty" value="${esc(String(f.qty))}"></div><div class="field"><label for="nv53-rg-unit">Unit</label><select class="inp" id="nv53-rg-unit">${['unit', 'set', 'pcs'].map((u) => `<option ${u === f.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>
      <div class="field"><label for="nv53-rg-spec">Specification</label><input class="inp" id="nv53-rg-spec" value="${esc(f.spec || '')}"></div>
      <div class="field"><label for="nv53-rg-date">Registration Date</label><input class="inp" type="date" id="nv53-rg-date" value="${esc(f.regDate)}"></div>
      ${f.aopRef ? `<div class="field"><label>Ref. Asset Opname (temuan Unregistered)</label><span class="mono">${esc(f.aopRef)}</span></div>` : ''}
      <div class="field"><label>Link pengadaan (PR/PO)</label><span class="small muted">Link pengadaan belum tersedia ${BLOCKED('Tidak ada relasi aset ↔ PR/PO/GRN/Bill di data model')}</span></div></div>`;
    ui.openModal('+ Register Asset', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="regSave" id="nv53-rg-save">Simpan (Registered)</button>`);
  }
  function cmpModal(ctx, id) {
    const { s, L } = ctx;
    const a = S.asset(s, id);
    if (!a) return;
    phStore(L)['cmp'] = phStore(L)['cmp'] || (a.photos || []).slice();
    const body = `<div id="nv53-cmp" class="nv53-form" data-rec="${esc(a.id)}"><p class="small"><b class="mono">${esc(a.id)}</b> · ${esc(a.name)} · ${qtyU(a)} · rencana: ${esc(a.plannedLocation || '—')}</p><p class="tiny muted">Stage 2 — setelah barang diterima. Kode aset tetap sama (tidak dibuat kode baru).</p>
      <div class="grid g3"><div class="field"><label for="nv53-c-brand">Brand</label><input class="inp" id="nv53-c-brand" value="${esc(a.brand || '')}"></div><div class="field"><label for="nv53-c-model">Model</label><input class="inp" id="nv53-c-model" value="${esc(a.model || '')}"></div><div class="field"><label for="nv53-c-serial">Serial Number</label><input class="inp" id="nv53-c-serial" value="${esc(a.serial || '')}"></div></div>
      <span class="hint">Minimal satu dari brand / model / serial. Serial number unik. Aset grup: satu record &amp; satu kode (alokasi serial per unit tidak dibuat — mekanisme belum ada).</span>
      <div class="field"><label for="nv53-c-loc">Actual Location *</label><input class="inp" id="nv53-c-loc" value="${esc(a.location || a.plannedLocation || '')}"></div>
      ${sel('nv53-c-cond', '', 'Asset Condition *', 'Pilih kondisi', ACC.CONDITIONS.map((c) => [c, `${condTxt(c)} — ${c}`]), a.condition)}
      <div class="field"><label for="nv53-c-war">Warranty Expiry</label><input class="inp" type="date" id="nv53-c-war" value="${esc(a.warranty || '')}"></div>
      <div class="field"><label>Asset Photo</label>${picker(L, 'cmp')}</div></div>`;
    ui.openModal('Lengkapi informasi aktual · ' + a.id, body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="cmpSave" data-p="${esc(a.id)}" id="nv53-c-save">Simpan</button>`);
  }
  function editModal(ctx, id) {
    const { s, L } = ctx;
    const a = S.asset(s, id);
    if (!a) return;
    phStore(L)['edit'] = (a.photos || []).slice();
    const body = `<div id="nv53-edit" class="nv53-form" data-rec="${esc(a.id)}"><p class="small"><b class="mono">${esc(a.id)}</b> · ${bdg(ASTATUS, a.status)}</p>
      <div class="field"><label for="nv53-e-name">Asset Name</label><input class="inp" id="nv53-e-name" value="${esc(a.name)}"></div>
      <div class="field"><label for="nv53-e-spec">Description / Specification</label><input class="inp" id="nv53-e-spec" value="${esc(a.spec || '')}"></div>
      <div class="grid g3"><div class="field"><label for="nv53-e-brand">Brand</label><input class="inp" id="nv53-e-brand" value="${esc(a.brand || '')}"></div><div class="field"><label for="nv53-e-model">Model</label><input class="inp" id="nv53-e-model" value="${esc(a.model || '')}"></div><div class="field"><label for="nv53-e-serial">Serial Number</label><input class="inp" id="nv53-e-serial" value="${esc(a.serial || '')}"></div></div>
      <div class="grid g3"><div class="field"><label>Barcode</label><div id="nv53-e-bar" class="nv53-e-bar">${a.barcode ? `<span class="mono">${esc(a.barcode)}</span>` : bcCell(s, a)}</div><span class="tiny muted">Otomatis &amp; permanen — tidak diketik manual</span></div><div class="field"><label for="nv53-e-vsel">Vendor (Supplier Master)</label><select class="inp" id="nv53-e-vsel"><option value="">— tidak ada / di luar master —</option>${(s.suppliers || []).map((x) => `<option value="${x.id}" ${a.vendor === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label for="nv53-e-vtxt">Vendor di luar master</label><input class="inp" id="nv53-e-vtxt" value="${esc(a.vendor && !(s.suppliers || []).some((x) => x.id === a.vendor) ? a.vendor : '')}" placeholder="isi bila tidak ada di Supplier Master"></div></div>
      <div class="grid g3"><div class="field"><label for="nv53-e-wstart">Warranty Start</label><input class="inp" type="date" id="nv53-e-wstart" value="${esc(a.warrantyStart || '')}"></div><div class="field"><label for="nv53-e-war">Warranty Expiry</label><input class="inp" type="date" id="nv53-e-war" value="${esc(a.warranty || '')}"></div><div class="field"><label for="nv53-e-wprov">Warranty Provider</label><input class="inp" id="nv53-e-wprov" value="${esc(a.warrantyProvider || '')}"></div></div>
      <div class="field"><label for="nv53-e-wnote">Warranty Notes</label><input class="inp" id="nv53-e-wnote" value="${esc(a.warrantyNotes || '')}"></div>
      ${a.status === 'REGISTERED' ? `<div class="field"><label for="nv53-e-plan">Planned Location (sebelum diterima)</label><input class="inp" id="nv53-e-plan" value="${esc(a.plannedLocation || '')}"></div>` : ''}
      <div class="field"><label>Photo</label>${picker(L, 'edit')}</div>
      <div class="nv53-lock"><b class="small">Tidak dapat diubah di sini</b><ul class="tiny muted"><li>Lokasi fisik → Asset Transfer; lokasi tercatat salah, kondisi, qty, kategori → Asset Adjustment</li><li>Nilai perolehan, umur, akumulasi penyusutan, nilai buku → NV-56 (Finance)</li></ul></div></div>`;
    ui.openModal('Edit Asset Master · ' + a.id, body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="editSave" data-p="${esc(a.id)}" id="nv53-e-save">Simpan perubahan</button>`);
  }
  /* R6–R7: dokumen aset DEMO (gambar/PDF ≤ 1 MB, maks 3 per jenis) + invoice dari Bill tertaut */
  function docBlock(ctx, a, edit) {
    const s = ctx.s;
    const k = S.assetAcq(s, a) || {};
    const bill = k.bill ? s.bills.find((b) => b.id === k.bill) : null;
    return `<div class="nv53-docs" id="nv53-docs-${esc(a.id)}">${Object.entries(S.ACQL.DOC_TYPES).map(([t, l]) => { const list = (a.docs && a.docs[t]) || []; const fromBill = t === 'INVOICE' && bill && bill.doc ? `<div class="tiny nv53-doc-bill">Dari Bill ${ui.id(bill.id)}: dokumen ${ui.id(bill.doc)}</div>` : ''; return `<div class="nv53-doct" data-t="${t}"><b class="small">${l}</b>${list.map((d, i) => `<div class="tiny nv53-doc"><a href="${d.data}" download="${esc(d.name)}" target="_blank" rel="noopener">${esc(d.name)}</a> <span class="muted">${esc(d.mime)} · ${U.date(d.ts)}</span>${edit ? ` <button class="btn sm ghost" data-a="docDel" data-p="${esc(a.id)}" data-t="${t}" data-i="${i}" aria-label="Hapus dokumen">✕</button>` : ''}</div>`).join('')}${fromBill}${!list.length && !fromBill ? '<div class="tiny muted">Not available</div>' : ''}${edit && list.length < S.ACQL.MAX_FILES ? `<label class="btn sm ghost">+ Upload<input type="file" accept="image/*,application/pdf" data-ch="docFile" data-p="${esc(a.id)}" data-t="${t}" hidden></label>` : ''}</div>`; }).join('')}<p class="tiny muted">Penyimpanan DEMO di browser (gambar / PDF asli ≤ 1 MB, maks 3 per jenis). Produksi: object storage di Hawk-RnD.</p></div>`;
  }
  function acqModal(ctx, id) {
    const { s } = ctx;
    const a = S.asset(s, id);
    if (!a) return;
    const st = acqStatus(s, a);
    const cj = capJournal(s, a);
    const k = S.assetAcq(s, a) || {};
    const reg = a.status === 'REGISTERED';
    const na = (t) => `<p class="small muted nv53-acq-na">Not available — ${esc(t)}</p>`;
    const none = reg ? 'belum ditautkan' : a.registeredAt ? 'tidak ditautkan sebelum kapitalisasi' : 'data akuisisi sebelum sistem (aset existing / migrasi)';
    const po = k.po ? s.pos.find((x) => x.id === k.po) : null;
    const g = k.grn ? s.grns.find((x) => x.id === k.grn) : null;
    const canL = reg && ctx.can('asset.linkAcquisition');
    const pos = s.pos.filter((x) => S.ACQL.PO_OK.includes(x.status));
    const form = canL ? `<div class="card nv53-acqform" id="nv53-acq-form"><b class="small">Tautkan pengadaan (R1)</b><div class="grid g3">
        <div class="field"><label for="nv53-ak-po">PO (wajib)</label><select class="inp" id="nv53-ak-po"><option value="">—</option>${pos.map((x) => `<option value="${x.id}" ${k.po === x.id ? 'selected' : ''}>${x.id} · ${esc(S.supplierName(s, x.supplier))}</option>`).join('')}</select></div>
        <div class="field"><label for="nv53-ak-line">Baris PO (no.)</label><input class="inp" id="nv53-ak-line" inputmode="numeric" value="${k.line === undefined ? '' : k.line + 1}" placeholder="1"></div>
        <div class="field"><label for="nv53-ak-pr">PR / MRF (opsional)</label><input class="inp" id="nv53-ak-pr" value="${esc(k.pr || '')}" placeholder="PR2026…"></div>
        <div class="field"><label for="nv53-ak-grn">GRN (opsional)</label><select class="inp" id="nv53-ak-grn"><option value="">—</option>${s.grns.map((x) => `<option value="${x.id}" ${k.grn === x.id ? 'selected' : ''}>${x.id} · ${x.po}</option>`).join('')}</select></div>
        <div class="field"><label for="nv53-ak-bill">Bill (opsional)</label><select class="inp" id="nv53-ak-bill"><option value="">—</option>${s.bills.map((x) => `<option value="${x.id}" ${k.bill === x.id ? 'selected' : ''}>${x.id} · ${x.po || ''}</option>`).join('')}</select></div>
        <div class="field"><label for="nv53-ak-prj">Proyek sumber (opsional)</label><select class="inp" id="nv53-ak-prj"><option value="">—</option>${(s.projects || []).map((x) => `<option value="${x.id}" ${k.project === x.id ? 'selected' : ''}>${x.id} · ${esc(x.name)}</option>`).join('')}</select></div></div>
        <div class="row" style="gap:6px"><button class="btn sm" data-a="acqLink" data-p="${esc(a.id)}" id="nv53-ak-save">Simpan tautan</button>${a.acq ? `<button class="btn sm ghost" data-a="acqUnlink" data-p="${esc(a.id)}" id="nv53-ak-unlink">Lepas tautan</button>` : ''}<span class="tiny muted">Divalidasi: PO ≥ Approved, PR = sumber PO, GRN/Bill milik PO. Terkunci setelah kapitalisasi.</span></div></div>` : '';
    const docs = docBlock(ctx, a, ctx.can('asset.attachDoc') && a.status !== 'DISPOSED');
    const body = `<div id="nv53-acqd" data-rec="${esc(a.id)}"><p class="small">Status: ${bdg(ACQ, st)}${reg ? '' : ' · tautan pengadaan terkunci (aset sudah aktif)'}</p>
      <h4>1 · Asset Information</h4><dl class="kv"><dt>Asset Code</dt><dd class="mono">${esc(a.id)}</dd><dt>Asset Name</dt><dd>${esc(a.name)}</dd><dt>Business Unit</dt><dd>${esc(buName(s, a.org))}</dd><dt>Outlet</dt><dd>${outletName(s, a.org)}</dd><dt>Planned Location</dt><dd>${esc(a.plannedLocation || a.location || '—')}</dd><dt>Quantity</dt><dd>${qtyU(a)}</dd></dl>
      <h4>2 · Purchase Request</h4>${k.pr ? `<p class="small" id="nv53-acq-pr">${ui.id(k.pr)}</p>` : na(k.po ? 'PO tanpa PR tertaut' : none)}
      <h4>3 · Purchase Order</h4>${po ? `<p class="small" id="nv53-acq-po">${ui.id(po.id)} · baris ${k.line + 1} (${esc(S.itemName(s, k.item) || k.item)}) · ${ui.status(po.status)} · ${esc(S.supplierName(s, po.supplier))}</p>` : na(k.project ? 'akuisisi proyek ' + k.project + ' tanpa PO' : none)}
      <h4>4 · Receiving</h4>${g ? `<p class="small" id="nv53-acq-grn">${ui.id(g.id)} · ${ui.status(g.status)} · ${U.date(g.date)}</p>` : na(po ? 'GRN belum ditautkan — status diterima tidak disimpulkan' : none)}
      ${form}
      <h4>5 · Financial Reference</h4><dl class="kv"><dt>Bill Reference</dt><dd>${k.bill ? ui.id(k.bill) : '<span class="muted small">Not available</span>'}</dd><dt>Capitalization Reference</dt><dd>${cj ? ui.id(cj) : a.source ? ui.id(a.source) + ' <span class="tiny muted">(sumber proyek / PO)</span>' : dash}</dd><dt>Capitalization Status</dt><dd>${st === 'PENDING' ? 'Belum dikapitalisasi (NV-56)' : st === 'CAPITALIZED' ? 'Capitalized' + (a.capitalizedAt ? ' · ' + U.datetime(a.capitalizedAt) : '') : 'Aset existing / migrasi — tanpa referensi kapitalisasi di demo'}</dd></dl>
      <h4>6 · Dokumen aset (R6)</h4>${docs}
      <h4>7 · Navigation</h4><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm ghost" data-nav="54" data-q='${q({ id: a.id, r: 'nv53' })}'>Asset Detail (NV-54)</button><button class="btn sm ghost" data-nav="56" data-q='${q({ sec: 'cap', id: a.id })}'>NV-56</button></div></div>`;
    ui.openModal('Acquisition Tracking · ' + a.id, body, `<button class="btn ghost" data-close-modal id="nv53-acq-back">← Kembali ke Asset Register</button>`);
  }

  /* ================= TAB 2 — Asset Opname ================= */
  function aopTab(ctx) {
    const { s, L } = ctx;
    if (L.o_id && aopOf(s, L.o_id) && ctx.inScope(aopOf(s, L.o_id).org)) return aopDetail(ctx, aopOf(s, L.o_id));
    const rows = aopRows(ctx);
    const live = rows.filter((o) => o.status !== 'CANCELLED');
    const tot = U.sum(live, (o) => req(o).length);
    const chk = U.sum(live, checkedN);
    const C = [
      ['TOTAL', 'Total Assets to Check', tot, 'aset wajib diperiksa'], ['CHECKED', 'Checked Assets', chk, 'aset diperiksa lengkap'], ['NOTCHECKED', 'Not Checked', tot - chk, 'aset belum diperiksa'],
      ['MATCH', 'Matched Assets', U.sum(live, matchedN), 'aset tanpa temuan'], ['DISC', 'Discrepancy Assets', U.sum(live, discAssetN), 'aset dengan ≥1 temuan (dihitung sekali)'], ['SUBMITTED', 'Pending Review', rows.filter((o) => o.status === 'SUBMITTED').length, '<b>dokumen</b> menunggu review'],
    ];
    const cards = `<div class="nv40-cards nv53-cards" id="nv53-ocards">${C.map(([k, l, v, u]) => cardBtn(k, l, v, u)).join('')}</div><p class="tiny muted">Kartu aset menghitung baris aset terdaftar dari dokumen sesuai filter (tanpa Cancelled); temuan Unregistered masuk Discrepancy. Pending Review menghitung dokumen.</p>`;
    const filt = `<div class="card nv40-filter nv53-filter"><div class="nv40-fgrid nv53-fgrid">${scopeSel(ctx)}${sel('nv53-o-cat', 'o_cat', 'Asset Category', 'Semua kategori', cats(s), L.o_cat)}${perSel('nv53-o-per', 'o_per', L.o_per, 'Periode (Opname Date)')}${sel('nv53-o-st', 'o_st', 'Opname Status', 'Semua status', Object.entries(OPST).map(([k, v]) => [k, v[0]]), L.o_st)}${sel('nv53-o-fd', 'o_fd', 'Finding', 'Semua temuan', Object.entries(ACC.FINDINGS).filter(([k]) => k !== 'BARCODE'), L.o_fd)}</div>${searchBar(L.o_q, 'Cari nomor opname, nama / kode aset, serial number...')}${L.o_card ? chip('Kartu: ' + L.o_card, 'clrCard') : ''}</div>`;
    const pg = pager(L, 'AOP', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'No. Asset Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Business Unit', f: (o) => esc(buName(s, o.org)) }, { h: 'Outlet', f: (o) => outletName(s, o.org) },
      { h: 'Opname Date', f: (o) => dd(o.date) }, { h: 'PIC', f: (o) => who(s, o.pic) }, { h: 'Total Asset', num: true, f: (o) => req(o).length }, { h: 'Checked Asset', num: true, f: (o) => checkedN(o) },
      { h: 'Matched Asset', num: true, f: (o) => (o.status === 'PLANNED' ? dash : matchedN(o)) }, { h: 'Discrepancy Asset', num: true, f: (o) => (o.status === 'PLANNED' ? dash : discAssetN(o)) },
      { h: 'Progress', num: true, f: (o) => `${prog(o)}%<div class="nv46-bar nv53-bar" role="progressbar" aria-valuenow="${prog(o)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${prog(o)}%"></span></div>` },
      { h: 'Status', f: (o) => bdg(OPST, o.status, 'nv53-ost') }, { h: 'Aksi', f: (o) => `<button class="btn sm ghost nv53-oopen" data-a="openAop" data-p="${esc(o.id)}">Detail</button>` },
    ], page, { empty: 'Belum ada Asset Opname sesuai filter.', rowCls: () => 'nv53-orow', rowAttr: (o) => `data-id-op="${esc(o.id)}" data-st="${o.status}"` });
    const create = ctx.can('aop.create') ? `<button class="btn" data-a="aopNew" id="nv53-new-aop">+ Asset Opname</button>` : '';
    return `${filt}${cards}<div class="row nv53-acts">${create}<span class="tiny muted">Populasi = aset Active + Inactive di lokasi (Registered &amp; Disposed tidak diperiksa). Progress = aset diperiksa lengkap / aset wajib.</span></div><div class="card nv53-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }
  function aopNewModal(ctx) {
    const { s, L, user } = ctx;
    const f = (L.of = L.of || { date: s.meta.demoDate, pic: user.role === 'ASSET' ? user.id : '' });
    const locs = s.org.filter((o) => ['BRANCH', 'DIVISION', 'BU', 'OFFICE'].includes(o.type) && o.status === 'ACTIVE' && o.scope === 'IN' && S.userCovers(s, user, o.id) && (user.role !== 'SUPERVISOR' || S.isOutlet(s, o.id)) && s.assets.some((a) => a.org === o.id && ['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status)));
    const bus = U.uniq(locs.map((o) => S.buOf(s, o.id)));
    if (!bus.includes(f.bu)) f.bu = bus[0];
    const inBu = locs.filter((o) => S.buOf(s, o.id) === f.bu);
    if (!inBu.some((o) => o.id === f.org)) f.org = (inBu[0] || {}).id;
    const pics = s.users.filter((u) => u.role === 'ASSET');
    const pop = s.assets.filter((a) => a.org === f.org && ['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status));
    const body = `<div id="nv53-aop-new" class="nv53-form">
      <div class="field"><label>Asset Opname Number</label><input class="inp" value="Otomatis (AOP…)" disabled></div>
      ${sel('nv53-on-bu', 'onBu', 'Business Unit', null, bus.map((b) => [b, S.orgName(s, b)]), f.bu)}
      ${sel('nv53-on-org', 'onOrg', 'Outlet / Lokasi', null, inBu.map((o) => [o.id, o.name]), f.org)}
      <div class="field"><label for="nv53-on-date">Opname Date</label><input class="inp" type="date" id="nv53-on-date" value="${esc(f.date)}"></div><div class="field"><label for="nv53-on-due">Deadline (opsional)</label><input class="inp" type="date" id="nv53-on-due"><span class="hint">Lewat deadline & belum selesai → insight Overdue Asset Opname</span></div>
      ${sel('nv53-on-cat', 'onCat', 'Asset Category', 'Semua kategori di lokasi ini', U.uniq(pop.map((a) => a.cat)).map((c) => [c, c]), f.cat)}
      ${sel('nv53-on-pic', '', 'PIC (pemeriksa fisik)', 'Pilih PIC', pics.map((u) => [u.id, `${u.name} — ${HAWK.ROLE_LABEL[u.role]}`]), f.pic)}
      <div class="field"><label for="nv53-on-note">Notes</label><input class="inp" id="nv53-on-note" value="${esc(f.note || '')}"></div>
      <p class="tiny muted">${pop.filter((a) => !f.cat || a.cat === f.cat).length} aset akan diperiksa. Status awal: Not Started. Aset yang sedang ada di opname lain yang belum selesai ditolak.</p></div>`;
    ui.openModal('+ Asset Opname', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="aopSave" id="nv53-on-save" ${f.org ? '' : 'disabled'}>Simpan</button>`);
  }
  function aopDetail(ctx, o) {
    const { s, L } = ctx;
    const editing = o.status === 'COUNTING' && ctx.can('aop.save');
    const lineSt = (l) => (l.disc ? bdg(DST, l.disc.status, 'nv53-dst') : !S.aopChecked(l) ? '<span class="badge nv53-cst" data-st="NC">Not Checked</span>' : S.aopDisc(l) ? '<span class="badge warn nv53-cst" data-st="DISC">Discrepancy</span>' : '<span class="badge ok nv53-cst" data-st="OK">Checked</span>');
    const fnd = (l) => { const f = S.aopFindings(l); return f.length ? f.map((k) => `<span class="badge ${k === 'MATCH' ? 'ok' : 'warn'} nv53-fd" data-f="${k}">${esc(ACC.FINDINGS[k])}</span>`).join(' ') : '<span class="muted small">Belum diperiksa</span>'; };
    const detail = ui.table([
      { h: 'No', num: true, f: (l, i) => i + 1 },
      { h: 'Asset Code', f: (l) => (l.unreg ? '<span class="badge gold">Belum terdaftar</span>' : `<button class="link mono small" data-nav="54" data-q='${q({ id: l.asset, r: 'nv53' })}'>${esc(l.asset)}</button>`) },
      { h: 'Asset Name', f: (l) => esc(lineName(s, l)) },
      { h: 'Registered Location', f: (l) => (l.regLocation === null ? '<span class="muted tiny">baseline saat mulai</span>' : esc(l.regLocation || '—')) },
      { h: 'Actual Location', f: (l, i) => (editing && !l.unreg ? `<input class="inp sm nv53-in" id="nv53-al-${i}" value="${esc(l.actLocation || '')}" aria-label="Actual location baris ${i + 1}">` : esc(l.actLocation || '—')) },
      { h: 'Registered Qty', num: true, f: (l) => (l.regQty === null ? dash : l.regQty) },
      { h: 'Physical Qty', num: true, f: (l, i) => (editing && !l.unreg ? `<input class="qty nv53-in" type="number" min="0" step="1" id="nv53-pq-${i}" value="${l.physQty === null || l.physQty === undefined ? '' : l.physQty}" aria-label="Physical qty baris ${i + 1}">` : l.physQty === null || l.physQty === undefined ? dash : l.physQty) },
      { h: 'Registered Condition', f: (l) => (l.regCond === null ? dash : l.unreg ? dash : condRaw(l.regCond)) },
      { h: 'Actual Condition', f: (l, i) => (editing && !l.unreg ? `<select class="inp sm nv53-in" id="nv53-ac-${i}" aria-label="Actual condition baris ${i + 1}"><option value="">—</option>${ACC.CONDITIONS.map((c) => `<option value="${c}" ${c === l.actCond ? 'selected' : ''}>${esc(condTxt(c))} (${esc(c)})</option>`).join('')}</select>` : l.actCond ? condRaw(l.actCond) : dash) },
      { h: 'Finding', f: (l) => fnd(l) },
      { h: 'Reason', f: (l) => { const r = lastResp(l); return r ? esc(ACC.REASONS[r.reason]) : dash; } },
      { h: 'Evidence', f: (l) => { const r = lastResp(l); return r ? photosHtml(r.photos) : dash; } },
      { h: 'Action Required', f: (l) => (l.disc ? (l.disc.action ? esc(ACTS[l.disc.action]) + (l.disc.ref ? ` ${ui.id(l.disc.ref)}` : '') : '<span class="small">Investigasi</span>') : dash) },
      { h: 'Status', f: (l, i) => lineSt(l) + (l.disc && ['INVESTIGATION', 'COMPLETED', 'NO_ADJUSTMENT'].includes(o.status) ? ` <button class="btn sm ghost nv53-inv" data-a="inv" data-p="${esc(o.id)}#${i}">${o.status === 'INVESTIGATION' ? 'Investigasi' : 'Detail'}</button>` : '') },
    ], o.lines, { rowCls: () => 'nv53-crow', rowAttr: (l, i) => `data-li="${i}"` });
    const kv = [['No. Asset Opname', `<span class="mono">${esc(o.id)}</span>`], ['Business Unit', esc(buName(s, o.org))], ['Outlet', outletName(s, o.org)], ['Opname Date', dd(o.date)], ['Baseline register', o.cutoff ? `${U.datetime(o.cutoff)} <span class="tiny muted">(diambil saat Mulai, tidak berubah walau master berubah)</span>` : '<span class="muted">Diambil otomatis saat Mulai Pemeriksaan</span>'], ['Asset Category', esc(o.cat || 'Semua')], ['PIC', who(s, o.pic)], ['Dibuat oleh', `${who(s, o.createdBy)} · ${dt(o.createdAt)}`], ['Status', bdg(OPST, o.status, 'nv53-ost')], ['Catatan', esc(o.note || '—')]];
    const open = o.lines.map((l, i) => i).filter((i) => !S.aopLineResolved(s, o, i)).length;
    let acts = '';
    if (ctx.can('aop.start')) {
      if (o.status === 'PLANNED') acts = `<button class="btn" data-a="aopStart" data-p="${esc(o.id)}" id="nv53-start">Mulai Pemeriksaan</button>`;
      if (o.status === 'COUNTING') acts = `<button class="btn ghost" data-a="aopSaveL" data-p="${esc(o.id)}" id="nv53-save">Simpan Draft</button><button class="btn ghost" data-a="unreg" data-p="${esc(o.id)}" id="nv53-unreg">+ Aset belum terdaftar</button><button class="btn" data-a="aopSubmit" data-p="${esc(o.id)}" id="nv53-submit">Kirim untuk Review</button>`;
      if (['PLANNED', 'COUNTING'].includes(o.status)) acts += `<input class="inp" id="nv53-cancel-r" placeholder="Alasan pembatalan" style="max-width:220px"><button class="btn ghost" data-a="aopCancel" data-p="${esc(o.id)}" id="nv53-cancel">Batalkan</button>`;
      if (o.status === 'SUBMITTED') acts = `<button class="btn" data-a="aopReview" data-p="${esc(o.id)}" id="nv53-review">Review selesai — ${discAssetN(o) ? 'lanjut investigasi temuan' : 'No Need Adjustment'}</button>`;
      if (o.status === 'INVESTIGATION') acts = `<button class="btn" data-a="aopFinal" data-p="${esc(o.id)}" id="nv53-final" ${open ? 'disabled title="Masih ada temuan / tindak lanjut yang belum selesai"' : ''}>Finalize (${open} terbuka)</button>`;
    }
    const histList = (o.history || []).map((h) => `<li><span class="mono tiny">${esc(U.datetime(h.ts))}</span> · ${esc(h.action)} · ${who(s, h.by)}${h.note ? ` — ${esc(h.note)}` : ''}</li>`).join('');
    return `<div class="card nv53-detail" id="nv53-aop-detail" data-rec="${esc(o.id)}"><div class="card-head"><button class="link small" data-a="aopBack" id="nv53-back">← Kembali ke daftar Asset Opname</button></div>
      <dl class="kv nv46-kv nv53-kv">${kv.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
      <h4 style="margin:14px 0 6px">Asset Opname Detail</h4>${detail}
      ${aopScanSec(ctx, o)}
      ${editing ? '<p class="tiny muted">Physical Qty bilangan bulat ≥ 0; kosong = belum diperiksa (bukan nol). Qty 0 = tidak ditemukan → lokasi &amp; kondisi aktual dikosongkan. Scan barcode tidak mengisi qty / kondisi; hasil scan tercatat di Log Scan Barcode.</p>' : ''}
      <div class="row nv53-acts" style="margin-top:10px">${acts}</div>
      <details class="nv46-hist"><summary class="small">Riwayat dokumen (${(o.history || []).length})</summary><ul class="tiny">${histList}</ul></details></div>`;
  }
  /* D12/D13: Scan Barcode di Asset Opname — log scan + temuan Location Discrepancy / Transfer Exception */
  function aopScanSec(ctx, o) {
    const { s, L } = ctx;
    const scans = o.scans || [];
    const canScan = o.status === 'COUNTING' && ctx.can('aop.scan');
    const canRes = ['COUNTING', 'SUBMITTED', 'INVESTIGATION'].includes(o.status) && ctx.can('aop.resolveScan');
    if (!scans.length && !canScan) return '';
    const last = L.aopScan && L.aopScan.opname === o.id ? L.aopScan : null;
    const DS = { OPEN: ['Open — perlu investigasi', 'bad'], RESOLVED: ['Resolved', 'ok'], FOLLOW_UP_TRANSFER: ['Follow-up Asset Transfer', 'info'] };
    const bar = canScan ? `<div class="row nv53-aop-scanbar" style="gap:6px;flex-wrap:wrap;align-items:center"><input class="inp" id="nv53-aop-scan" placeholder="Scan / ketik barcode lalu Enter" autocomplete="off" data-ch="aopScan" data-p="${esc(o.id)}" aria-label="Scan barcode opname" style="min-width:220px"><input class="inp" id="nv53-aop-room" placeholder="Ruang aktual (opsional)" value="${esc(L.aopRoom || '')}" style="max-width:200px"><button class="btn sm" data-a="aopScanBtn" data-p="${esc(o.id)}" id="nv53-aop-scan-btn">Scan Barcode</button><span class="tiny muted">Konteks inspeksi = outlet opname ini (${esc(S.orgName(s, o.org))}).</span></div>` : '';
    const notice = last ? scanNotice(ctx, last, { org: o.org, room: last.room }) : '';
    const t = scans.length ? ui.table([
      { h: 'Waktu', f: (x) => `<span class="mono tiny">${esc(U.datetime(x.ts))}</span>` },
      { h: 'Barcode', f: (x) => `<span class="mono small">${esc(x.code)}</span>` },
      { h: 'Asset', f: (x) => (x.asset ? `<button class="link mono small" data-nav="54" data-q='${q({ id: x.asset, r: 'nv53' })}'>${esc(x.asset)}</button> ${esc((S.asset(s, x.asset) || {}).name || '')}` : dash) },
      { h: 'Registered Location', f: (x) => (x.regOrg ? locTxt(s, x.regOrg, x.regLocation) : dash) },
      { h: 'Result', f: (x) => bdg(S.SCAN, x.result, 'nv53-scr') + (x.roomDiff ? ' <span class="badge warn">Ruang berbeda</span>' : '') + (x.asset && !x.inScope && x.result === 'MATCH' ? ' <span class="tiny muted">di luar daftar opname</span>' : '') },
      { h: 'Transfer', f: (x) => (x.transfer ? `<span class="mono tiny">${esc(x.transfer)}</span>` : dash) },
      { h: 'Investigasi', f: (x, i) => (x.disc ? bdg(DS, x.disc.status, 'nv53-scd') + (x.disc.reason ? `<div class="tiny">${esc(x.disc.reason)}</div>` : '') + (x.disc.status === 'OPEN' && canRes ? ` <button class="btn sm ghost" data-a="scanRes" data-p="${esc(o.id)}" data-i="${i}">Reason &amp; Evidence</button>` : '') : dash) },
    ], scans, { rowCls: () => 'nv53-scrow', rowAttr: (x, i) => `data-si="${i}" data-res="${esc(x.result)}"` }) : '<p class="tiny muted">Belum ada scan.</p>';
    const open = S.scanOpen(o).length;
    return `<div class="card nv53-aop-scans" id="nv53-aop-scans"><h4 style="margin:0 0 6px">Log Scan Barcode <span class="tiny muted">${scans.length} scan · ${open} temuan terbuka</span></h4>${bar}${notice}${t}<p class="tiny muted">Scan tidak mengisi Physical Qty / kondisi, tidak menyelesaikan opname dan tidak mengubah lokasi terdaftar. Scan ganda tidak dicatat ulang. Temuan scan wajib diputuskan sebelum Finalize.</p></div>`;
  }
  function scanResModal(ctx, id, i) {
    const o = (ctx.s.assetOpnames || []).find((x) => x.id === id);
    const x = o && (o.scans || [])[+i];
    if (!x) return;
    ui.openModal('Reason & Evidence · ' + x.code, `<div id="nv53-scres"><p class="small">${esc(S.SCAN[x.result][0])} — terdaftar di ${x.regOrg ? locTxt(ctx.s, x.regOrg, x.regLocation) : '—'}; ditemukan di ${esc(S.orgName(ctx.s, o.org))}.</p>
      <div class="field"><label for="nv53-scr-dec">Keputusan</label><select class="inp" id="nv53-scr-dec"><option value="RESOLVED">Resolved — perbedaan sudah dijelaskan</option><option value="FOLLOW_UP_TRANSFER">Follow-up Asset Transfer (workflow transfer biasa)</option></select></div>
      <div class="field"><label for="nv53-scr-reason">Reason *</label><textarea class="inp" id="nv53-scr-reason" rows="2"></textarea></div>
      <div class="field"><label for="nv53-scr-ref">Ref. Asset Transfer (opsional)</label><input class="inp" id="nv53-scr-ref" placeholder="ATR…"></div>
      ${picker(ctx.L, 'scr')}<p class="tiny muted">Tidak ada transfer / adjustment otomatis. Lokasi terdaftar hanya berubah lewat transfer yang diterima atau Location Correction yang disetujui.</p></div>`, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="scanResOk" data-p="${esc(id)}" data-i="${i}" id="nv53-scr-ok">Simpan</button>`);
  }
  function unregModal(ctx, id) {
    const body = `<div id="nv53-unreg-f" class="nv53-form"><p class="tiny muted">Dicatat sebagai temuan <b>Unregistered Asset</b>. Registrasi baru hanya setelah diverifikasi (aksi Asset Registration di investigasi) — tidak otomatis.</p>
      <div class="field"><label for="nv53-u-name">Nama barang *</label><input class="inp" id="nv53-u-name"></div><div class="field"><label for="nv53-u-loc">Lokasi aktual *</label><input class="inp" id="nv53-u-loc"></div>
      <div class="grid g2"><div class="field"><label for="nv53-u-qty">Qty *</label><input class="inp" type="number" min="1" step="1" id="nv53-u-qty" value="1"></div>${sel('nv53-u-cond', '', 'Kondisi *', 'Pilih', ACC.CONDITIONS.map((c) => [c, `${condTxt(c)} — ${c}`]), '')}</div></div>`;
    ui.openModal('+ Aset belum terdaftar', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="unregSave" data-p="${esc(id)}" id="nv53-u-save">Catat temuan</button>`);
  }
  function invModal(ctx, key) {
    const { s, L } = ctx;
    const [id, li] = key.split('#');
    const o = aopOf(s, id);
    const l = o && o.lines[+li];
    if (!l || !l.disc) return ui.toast('Temuan tidak tersedia', 'bad');
    const d = l.disc;
    const decided = ['RESOLVED', 'FOLLOW_UP'].includes(d.status);
    const can = (op) => ctx.can(op) && o.status === 'INVESTIGATION';
    const a = S.asset(s, l.asset);
    const ref = o.id + '#' + li;
    const resp = d.responses.length ? d.responses.map((x) => `<div class="nv46-resp nv53-resp"><b>${esc(ACC.REASONS[x.reason])}</b><div class="small">${esc(x.expl)}</div>${x.request ? `<div class="tiny muted">Permintaan: ${esc(x.request)}</div>` : ''}<div class="tiny muted">oleh ${who(s, x.by)} · ${dt(x.ts)}</div>${photosHtml(x.photos)}</div>`).join('') : '<p class="small muted">Belum ada respons Outlet.</p>';
    const reqs = d.requests.length ? `<ul class="small">${d.requests.map((x) => `<li>${esc(x.note)} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada permintaan.</p>';
    const rec = l.recounts.length ? `<ul class="small" id="nv53-recounts">${l.recounts.map((x) => `<li>Sebelumnya qty ${x.prev.physQty} · ${esc(x.prev.actLocation || '—')} · ${esc(x.prev.actCond || '—')} → qty ${x.next.physQty} · ${esc(x.next.actLocation || '—')} · ${esc(x.next.actCond || '—')} — ${esc(x.reason)} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada recount.</p>';
    const notes = d.notes.length ? `<ul class="small">${d.notes.map((x) => `<li><b>${esc(ACTS[x.action])}</b> — ${esc(x.note)}${x.ref ? ' ' + ui.id(x.ref) : ''} <span class="tiny muted">${who(s, x.by)} · ${dt(x.ts)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada catatan review.</p>';
    const A = [];
    if (!decided) {
      if (can('aop.requestReason') && d.status !== 'WAITING_OUTLET') A.push(`<div class="nv46-actrow"><input class="inp" id="nv53-rq-note" placeholder="Catatan permintaan ke Outlet"><button class="btn sm" data-a="rqReason" data-p="${esc(key)}" id="nv53-rq">Request Reason &amp; Evidence</button></div>${S.isOutlet(s, o.org) ? '' : '<p class="tiny muted">Lokasi non-outlet: belum ada user Outlet penjawab (BLOCKED) — gunakan recount / review.</p>'}`);
      if (can('aop.recount') && !l.unreg) A.push(`<div class="nv46-actrow"><input class="inp qty" type="number" min="0" step="1" id="nv53-rc-qty" placeholder="Qty" style="max-width:90px"><input class="inp" id="nv53-rc-loc" placeholder="Lokasi aktual" value="${esc(l.actLocation || '')}"><select class="inp" id="nv53-rc-cond" style="max-width:170px"><option value="">Kondisi</option>${ACC.CONDITIONS.map((c) => `<option value="${c}">${esc(condTxt(c))} (${esc(c)})</option>`).join('')}</select><input class="inp" id="nv53-rc-why" placeholder="Alasan recount"><button class="btn sm ghost" data-a="recount" data-p="${esc(key)}" id="nv53-rc">Simpan Recount</button></div><p class="tiny muted">Hasil pemeriksaan awal tetap tersimpan di riwayat recount.</p>`);
      if (can('aop.resolve')) {
        const opts = Object.entries(ACTS).filter(([k]) => (l.unreg ? ['REGISTER', 'NO_ADJUSTMENT', 'REVIEW'].includes(k) : k !== 'REGISTER'));
        const mts = l.asset ? s.maintenance.filter((m) => m.asset === l.asset) : [];
        A.push(`<div class="nv46-actrow"><select class="inp" id="nv53-res-a" style="max-width:240px">${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select><input class="inp" id="nv53-res-note" placeholder="Catatan review Asset PIC (wajib)">${mts.length ? `<select class="inp" id="nv53-res-ref" style="max-width:200px"><option value="">Ref. Maintenance (untuk aksi Maintenance)</option>${mts.map((m) => `<option value="${m.id}">${m.id} · ${esc(m.status)}</option>`).join('')}</select>` : '<input type="hidden" id="nv53-res-ref" value="">'}<button class="btn sm" data-a="resolve" data-p="${esc(key)}" id="nv53-res">Simpan keputusan</button></div><p class="tiny muted">Transfer / Adjustment / Registrasi → status Follow-up; dokumennya dibuat terpisah (tidak otomatis). Maintenance butuh nomor MT dari NV-55. Disposal tidak pernah otomatis.</p>`);
      }
    }
    if (d.status === 'FOLLOW_UP' && o.status === 'INVESTIGATION') {
      const done = S.aopLineResolved(s, o, +li);
      if (done) A.push(`<p class="small"><span class="badge ok">Tindak lanjut selesai</span></p>`);
      else if (d.action === 'TRANSFER' && ctx.can('atr.create')) A.push(`<div class="nv46-actrow"><button class="btn sm" data-a="trFrom" data-p="${esc(ref)}" id="nv53-fu-tr">+ Buat Asset Transfer (ref. opname)</button></div>`);
      else if (d.action === 'ADJUSTMENT' && ctx.can('aadj.create')) A.push(`<div class="nv46-actrow"><button class="btn sm" data-a="adjFrom" data-p="${esc(ref)}" id="nv53-fu-adj">+ Buat Asset Adjustment (ref. opname)</button></div>`);
      else if (d.action === 'REGISTER' && ctx.can('asset.register')) A.push(`<div class="nv46-actrow"><button class="btn sm" data-a="regFrom" data-p="${esc(ref)}" id="nv53-fu-reg">+ Register Asset (temuan terverifikasi)</button></div>`);
      const docs = [...(s.assetTransfers || []).filter((t) => t.aopRef === ref).map((t) => `${ui.id(t.id)} ${bdg(TRST, t.status)}`), ...(s.assetAdjustments || []).filter((x) => x.aopRef === ref).map((x) => `${ui.id(x.id)} ${bdg(APST, x.status)} ${bdg(APPL, x.application)}`), ...s.assets.filter((x) => x.aopRef === ref).map((x) => `${ui.id(x.id)} ${bdg(ASTATUS, x.status)}`)];
      if (docs.length) A.push(`<p class="small">Dokumen tindak lanjut: ${docs.join(' · ')}</p>`);
    }
    const body = `<div class="nv46-invd nv53-invd" id="nv53-invd" data-key="${esc(key)}">
      <h4>1 · Asset &amp; Reference</h4><dl class="kv"><dt>Asset Opname</dt><dd class="mono">${esc(o.id)} · baris ${+li + 1}</dd><dt>Outlet</dt><dd>${outletName(s, o.org)}</dd><dt>Aset</dt><dd>${l.unreg ? `${esc(l.name)} <span class="badge gold">Belum terdaftar</span>` : `${esc(a.name)} <span class="mono tiny">${esc(a.id)}</span>`}</dd><dt>Finding</dt><dd>${S.aopFindings(l).map((k) => esc(ACC.FINDINGS[k])).join(', ')}</dd><dt>Status</dt><dd>${bdg(DST, d.status, 'nv53-dst')}</dd></dl>
      <h4>2 · Baseline vs Aktual</h4><dl class="kv"><dt>Lokasi</dt><dd>${esc(l.regLocation || '—')} → <b>${esc(l.actLocation || '—')}</b></dd><dt>Qty</dt><dd>${l.regQty} → <b>${l.physQty}</b></dd><dt>Kondisi</dt><dd>${esc(l.regCond || '—')} → <b>${esc(l.actCond || '—')}</b></dd></dl>
      <h4>3 · Outlet Reason &amp; Evidence</h4>${resp}
      <h4>4 · Review Asset PIC</h4><p class="tiny muted">Permintaan ke Outlet:</p>${reqs}<p class="tiny muted">Recount:</p>${rec}<p class="tiny muted">Keputusan (terpisah dari respons Outlet):</p>${notes}
      <h4>5 · Resolution Actions</h4>${A.join('') || '<p class="small muted">Tidak ada aksi untuk status ini.</p>'}${l.asset ? `<div class="nv46-actrow"><button class="btn sm ghost" data-nav="54" data-q='${q({ id: l.asset, r: 'nv53' })}' id="nv53-src">Check Source Transaction (riwayat aset NV-54)</button></div>` : ''}</div>`;
    ui.openModal('Investigasi · ' + lineName(s, l), body, `<button class="btn ghost" data-close-modal id="nv53-inv-back">← Kembali ke Asset Opname</button>`);
  }

  /* ================= TAB 3 — Asset Transfer ================= */
  function atrTab(ctx) {
    const { s, L } = ctx;
    const rows = atrRows(ctx);
    const C = [
      ['PENDING_APPROVAL', 'Pending Approval', rows.filter((t) => t.status === 'PENDING_APPROVAL').length, 'dokumen menunggu Finance'],
      ['IN_TRANSIT', 'In Transit', rows.filter((t) => t.status === 'IN_TRANSIT').length, 'dokumen dikirim outlet asal'],
      ['RECV', 'Received', rows.filter((t) => ['RECEIVED', 'COMPLETED'].includes(t.status)).length, `dokumen diterima · ${rows.filter((t) => t.status === 'COMPLETED').length} Completed, ${rows.filter((t) => t.status === 'RECEIVED').length} lokasi belum diperbarui`],
    ];
    const cards = `<div class="nv46-cards3 nv53-cards3" id="nv53-tcards">${C.map(([k, l, v, u]) => cardBtn(k, l, v, esc(u))).join('')}</div>`;
    const dests = s.org.filter((o) => S.isOutlet(s, o.id) && o.status === 'ACTIVE');
    const filt = `<div class="card nv40-filter nv53-filter"><div class="nv40-fgrid nv53-fgrid">${scopeSel(ctx, true)}${perSel('nv53-t-per', 't_per', L.t_per, 'Periode (Transfer Date)')}${sel('nv53-t-to', 't_to', 'Destination Outlet', 'Semua tujuan', dests.map((o) => [o.id, o.name]), L.t_to)}${sel('nv53-t-st', 't_st', 'Transfer Status', 'Semua status', [['RECV', 'Received + Completed'], ...Object.entries(TRST).map(([k, v]) => [k, v[0]])], L.t_st)}${sel('nv53-t-ap', 't_ap', 'Approval Status', 'Semua', Object.entries(APST).map(([k, v]) => [k, v[0]]), L.t_ap)}</div>${searchBar(L.t_q, 'Cari nomor transfer, kode / nama aset, serial number...')}</div>`;
    const pg = pager(L, 'ATR', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'No. Asset Transfer', f: (t) => `<span class="mono small">${esc(t.id)}</span>` }, { h: 'Transfer Date', f: (t) => dd(t.date) },
      { h: 'Asset Code', f: (t) => `<button class="link mono small" data-nav="54" data-q='${q({ id: t.asset, r: 'nv53' })}'>${esc(t.asset)}</button>` }, { h: 'Asset Name', f: (t) => esc((S.asset(s, t.asset) || {}).name || '') },
      { h: 'Quantity', num: true, f: (t) => `${t.qty} ${esc(t.unit)}` }, { h: 'From Business Unit', f: (t) => esc(buName(s, t.fromOrg)) }, { h: 'From Outlet', f: (t) => esc(outletTxt(s, t.fromOrg)) }, { h: 'From Location', f: (t) => `<span class="small">${esc(t.fromLocation)}</span>` },
      { h: 'To Business Unit', f: (t) => esc(buName(s, t.toOrg)) }, { h: 'To Outlet', f: (t) => esc(outletTxt(s, t.toOrg)) }, { h: 'To Location', f: (t) => `<span class="small">${esc(t.toLocation)}</span>` }, { h: 'Transfer Reason', f: (t) => `<span class="small">${esc(t.reason)}</span>` },
      { h: 'Created By', f: (t) => who(s, t.createdBy) }, { h: 'Approved By', f: (t) => who(s, t.approvedBy) }, { h: 'Confirmed Out By', f: (t) => who(s, t.outBy) }, { h: 'Received By', f: (t) => who(s, t.inBy) },
      { h: 'Transfer Status', f: (t) => bdg(TRST, t.status, 'nv53-tst') }, { h: 'Aksi', f: (t) => `<button class="btn sm ${['DRAFT', 'RETURNED'].includes(t.status) ? '' : 'ghost'} nv53-topen" data-a="trDet" data-p="${esc(t.id)}">${['DRAFT', 'RETURNED'].includes(t.status) ? 'Ajukan' : 'Detail'}</button>` },
    ], page, { empty: 'Belum ada Asset Transfer sesuai filter.', rowCls: () => 'nv53-trow', rowAttr: (t) => `data-id-tr="${esc(t.id)}" data-st="${t.status}"` });
    const create = ctx.can('atr.create') ? `<button class="btn" data-a="trNew" id="nv53-new-tr">+ Asset Transfer</button>` : '';
    const scanT = `<div class="row nv53-atr-scan" style="gap:6px;flex-wrap:nowrap;margin:6px 0"><input class="inp" id="nv53-scan-t" placeholder="Scan barcode aset (identifikasi + status transfer)" autocomplete="off" data-ch="scanLook" aria-label="Scan barcode transfer" style="min-width:260px"><button class="btn sm" data-a="scanBtn" id="nv53-scan-t-btn">Scan Barcode</button><span class="tiny muted">Scan tidak mengonfirmasi keluar / terima — tetap lewat tombol konfirmasi workflow.</span></div>`;
    return `${filt}${cards}${scanT}<div class="row nv53-acts">${create}<span class="tiny muted">Approval: Finance (Asri / Meli). Konfirmasi keluar/terima: Supervisor outlet (asal/tujuan), Asset PIC untuk lokasi non-outlet. Lokasi master diperbarui sistem setelah penerimaan. Transfer sebagian (qty &gt; 1) memecah kode aset — nilai proporsional <span class="badge warn">DEMO</span>. Lintas BU ${BLOCKED('D15')}.</span></div>${L.t_st ? chip('Status: ' + (L.t_st === 'RECV' ? 'Received + Completed' : TRST[L.t_st][0]), 'clrTrSt') : ''}<div class="card nv53-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }
  function trNewModal(ctx, pre) {
    const { s, L } = ctx;
    const f = (L.tf = L.tf || Object.assign({ date: s.meta.demoDate }, pre || {}));
    const elig = s.assets.filter((a) => a.status === 'ACTIVE' && ctx.inScope(a.org) && S.userCovers(s, ctx.user, a.org));
    if (!elig.some((a) => a.id === f.asset)) f.asset = (elig[0] || {}).id;
    const a = S.asset(s, f.asset);
    /* S2: tujuan = outlet atau lokasi non-outlet (BU / divisi) dalam BU yang sama */
    const dests = a ? s.org.filter((o) => ['BRANCH', 'DIVISION', 'BU', 'OFFICE'].includes(o.type) && o.status === 'ACTIVE' && S.buOf(s, o.id) === S.buOf(s, a.org) && S.userCovers(s, ctx.user, o.id)) : [];
    if (!dests.some((o) => o.id === f.toOrg)) f.toOrg = (dests.find((o) => o.id !== (a && a.org)) || dests[0] || {}).id;
    phStore(L)['tr'] = phStore(L)['tr'] || [];
    const blocked = false;
    const tq = a ? S.assetQty(a) : 1;
    const body = `<div id="nv53-tr-new" class="nv53-form">
      ${f.aopRef ? `<div class="field"><label>Ref. Asset Opname</label><span class="mono">${esc(f.aopRef)}</span></div>` : ''}
      ${sel('nv53-tn-asset', 'tnAsset', 'Asset Code / Asset Name *', null, elig.map((x) => [x.id, `${x.id} · ${x.name} · ${S.orgName(s, x.org)}`]), f.asset)}
      ${a ? `<dl class="kv nv53-kv"><dt>Quantity tercatat</dt><dd>${qtyU(a)}</dd><dt>Source Business Unit</dt><dd>${esc(buName(s, a.org))}</dd><dt>Source Outlet</dt><dd>${outletName(s, a.org)}</dd><dt>Source Location</dt><dd>${esc(a.location)}</dd></dl>` : '<p class="small muted">Tidak ada aset Active di scope.</p>'}
      ${a && tq > 1 ? `<div class="field"><label for="nv53-tn-qty">Quantity ditransfer *</label><input class="inp" type="number" min="1" max="${tq}" id="nv53-tn-qty" value="${esc(f.qty || tq)}"><span class="hint" id="nv53-tn-qhint">Kurang dari ${tq} = transfer sebagian: saat diterima sistem membuat kode aset baru, nilai perolehan dibagi proporsional qty <span class="badge warn">kebijakan DEMO — belum dikonfirmasi Accounting</span></span></div>` : ''}
      ${a ? `<p class="tiny muted" id="nv53-tn-conf">Konfirmasi keluar/terima: Supervisor untuk outlet, Asset PIC untuk lokasi non-outlet (Essence / Office / divisi).</p>` : ''}
      <div class="field"><label>Destination Business Unit</label><input class="inp" value="${a ? esc(buName(s, a.org)) : ''}" disabled><span class="hint">Hanya BU yang sama — transfer lintas BU ${BLOCKED('D15: perpindahan kepemilikan antar entitas perlu review Finance')}</span></div>
      ${sel('nv53-tn-to', '', 'Destination Outlet / Lokasi *', null, dests.map((o) => [o.id, o.name + (S.isOutlet(s, o.id) ? '' : ' (non-outlet)')]), f.toOrg)}
      <div class="field"><label for="nv53-tn-loc">Destination Location *</label><input class="inp" id="nv53-tn-loc" value="${esc(f.toLocation || '')}" placeholder="Contoh: JAENS Spa Shanti › Laundry"></div>
      <div class="field"><label for="nv53-tn-date">Transfer Date</label><input class="inp" type="date" id="nv53-tn-date" value="${esc(f.date)}"></div>
      <div class="field"><label for="nv53-tn-why">Transfer Reason *</label><input class="inp" id="nv53-tn-why" value="${esc(f.reason || '')}"></div>
      <div class="field"><label>Supporting Evidence</label>${picker(L, 'tr')}</div>
      <div class="field"><label>Created By</label><span>${esc(ctx.user.name)}</span></div></div>`;
    ui.openModal('+ Asset Transfer', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="trSave" id="nv53-tn-save" ${a && !blocked ? '' : 'disabled'}>Simpan Draft</button>`);
  }
  const JOURNEY = [['SUBMITTED', 'Transfer Submitted'], ['APPROVED', 'Transfer Approved'], ['TRANSFER_OUT', 'Transfer Out'], ['RECEIVED', 'Transfer Received'], ['LOCATION_UPDATED', 'Location Updated']];
  function journey(s, t) {
    return `<ol class="nv53-journey" id="nv53-journey">${JOURNEY.map(([k, l]) => { const ev = [...t.events].reverse().find((e) => e.a === k); return `<li class="${ev ? 'done' : ''}" data-step="${k}"><b>${esc(l)}</b><div class="tiny muted">${ev ? `${ev.by === 'SYSTEM' ? 'Sistem' : esc(S.userName(s, ev.by))} · ${esc(U.datetime(ev.ts))}${ev.note ? ' — ' + esc(ev.note) : ''}` : 'Belum terjadi'}</div></li>`; }).join('')}</ol>`;
  }
  function trModal(ctx, id) {
    const { s, user } = ctx;
    const t = (s.assetTransfers || []).find((x) => x.id === id);
    if (!t) return ui.toast('Transfer tidak ditemukan', 'bad');
    const a = S.asset(s, t.asset) || {};
    const kv = [['No. Asset Transfer', `<span class="mono">${esc(t.id)}</span>`], ['Transfer Date', dd(t.date)], ['Asset', `${esc(a.name)} <span class="mono tiny">${esc(t.asset)}</span>`], ['Quantity', `${t.qty} ${esc(t.unit)}${t.partial ? ' <span class="badge warn" id="nv53-tr-part">transfer sebagian</span>' : ''}${t.newAsset ? ` → kode baru <span class="mono" id="nv53-tr-newa">${esc(t.newAsset)}</span> <span class="tiny muted">(nilai proporsional — DEMO, konfirmasi Accounting tertunda)</span>` : ''}`], ['Dari', `${esc(buName(s, t.fromOrg))} › ${esc(outletTxt(s, t.fromOrg))} › ${esc(t.fromLocation)}`], ['Ke', `${esc(buName(s, t.toOrg))} › ${esc(outletTxt(s, t.toOrg))} › ${esc(t.toLocation)}`],
      ['Lokasi master saat ini', `${esc(outletTxt(s, a.org))} › ${esc(a.location)}${t.status === 'IN_TRANSIT' ? ' <span class="badge gold">in transit — tujuan belum terkonfirmasi</span>' : ''}`], ['Transfer Reason', esc(t.reason)], ['Evidence', photosHtml(t.photos)], ['Ref. Asset Opname', t.aopRef ? `<span class="mono">${esc(t.aopRef)}</span>` : dash], ['Status', bdg(TRST, t.status, 'nv53-tst')], ['Catatan keputusan', esc(t.decisionNote || '—')], ['Catatan penerimaan', esc(t.receiveNote || '—')]];
    const A = [];
    if (['DRAFT', 'RETURNED'].includes(t.status) && ctx.can('atr.submit')) A.push(`<button class="btn sm" data-a="trSubmit" data-p="${esc(t.id)}" id="nv53-tr-submit">Submit ke Finance</button>`);
    if (['DRAFT', 'PENDING_APPROVAL', 'RETURNED', 'APPROVED'].includes(t.status) && ctx.can('atr.cancel')) A.push(`<input class="inp" id="nv53-tr-cr" placeholder="Alasan pembatalan" style="max-width:200px"><button class="btn sm ghost" data-a="trCancel" data-p="${esc(t.id)}" id="nv53-tr-cancel">Batalkan</button>`);
    if (t.status === 'PENDING_APPROVAL') A.push('<span class="badge warn" id="nv53-tr-wait">Menunggu approval Finance (Asri / Meli)</span>');
    const who = (org) => (S.trConfirmer(s, org) === 'SUPERVISOR' ? 'Supervisor ' : 'Asset PIC · ') + outletTxt(s, org);
    const may = (org) => user.role === S.trConfirmer(s, org) && S.userCovers(s, user, org);
    if (t.status === 'APPROVED') A.push(`<span class="badge info">Menunggu konfirmasi keluar ${esc(who(t.fromOrg))}</span>`);
    if (t.status === 'IN_TRANSIT') A.push(`<span class="badge gold">Menunggu konfirmasi terima ${esc(who(t.toOrg))}</span>`);
    if (t.updateError) A.push(`<div class="alert bad" id="nv53-tr-err">${ui.icon('alert', 16)}<span>${esc(t.updateError)}. Status tetap Received (bukan Completed).</span></div>`);
    if (t.status === 'APPROVED' && may(t.fromOrg)) A.push(`<button class="btn sm ok" data-a="trOut" data-p="${esc(t.id)}" id="nv53-tr-out">Konfirmasi barang keluar</button>`);
    if (t.status === 'IN_TRANSIT' && may(t.toOrg)) A.push(`<input class="inp" id="nv53-tr-rn" placeholder="Catatan penerimaan (opsional)" style="max-width:220px"><button class="btn sm ok" data-a="trIn" data-p="${esc(t.id)}" id="nv53-tr-in">Konfirmasi diterima</button>`);
    const body = `<div id="nv53-trd" data-rec="${esc(t.id)}"><dl class="kv nv46-kv nv53-kv">${kv.map(([x, y]) => `<dt>${x}</dt><dd>${y}</dd>`).join('')}</dl><h4>Transfer Journey</h4>${journey(s, t)}<div class="row nv53-acts" style="margin-top:10px">${A.join('')}</div><p class="tiny muted">Gagal setelah dilepas, kembali ke asal, tujuan salah ${BLOCKED('Workflow exception belum disetujui')}</p></div>`;
    ui.openModal('Asset Transfer · ' + t.id, body, `<button class="btn ghost" data-close-modal id="nv53-tr-back">← Kembali</button>`);
  }

  /* ================= TAB 4 — Asset Adjustment ================= */
  function aadjTab(ctx) {
    const { s, L } = ctx;
    const rows = aadjRows(ctx);
    const base = aadjs(ctx);
    const C = [['PEND', 'Pending Adjustment', base.filter(adjPending).length, 'dokumen belum diterapkan (Draft s.d. Approved)'], ['DONE', 'Completed', base.filter((d) => d.application === 'APPLIED').length, 'dokumen sudah diterapkan ke master (Applied)']];
    const cards = `<div class="nv53-cards2" id="nv53-dcards">${C.map(([k, l, v, u]) => cardBtn(k, l, v, esc(u))).join('')}</div><p class="tiny muted">Approved belum dihitung Completed sampai Asset PIC menerapkannya.</p>`;
    const filt = `<div class="card nv40-filter nv53-filter"><div class="nv40-fgrid nv53-fgrid">${scopeSel(ctx)}${perSel('nv53-d-per', 'd_per', L.d_per, 'Periode (Adjustment Date)')}${sel('nv53-d-type', 'd_type', 'Adjustment Type', 'Semua jenis', Object.entries(ACC.ADJ_TYPES), L.d_type)}${sel('nv53-d-ap', 'd_ap', 'Approval Status', 'Semua', Object.entries(APST).map(([k, v]) => [k, v[0]]), L.d_ap)}${sel('nv53-d-appl', 'd_appl', 'Application Status', 'Semua', Object.entries(APPL).map(([k, v]) => [k, v[0]]), L.d_appl)}</div>${searchBar(L.d_q, 'Cari nomor adjustment, kode / nama aset, serial number...')}${L.d_pend ? chip('Pending Adjustment', 'clrPend') : ''}${L.d_done ? chip('Completed (Applied)', 'clrDone') : ''}</div>`;
    const pg = pager(L, 'AADJ', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const t = ui.table([
      { h: 'No. Asset Adjustment', f: (d) => `<span class="mono small">${esc(d.id)}</span>` }, { h: 'Adjustment Date', f: (d) => dd(d.date) }, { h: 'Ref. Asset Opname', f: (d) => (d.aopRef ? `<span class="mono small">${esc(d.aopRef)}</span>` : dash) },
      { h: 'Asset Code', f: (d) => `<button class="link mono small" data-nav="54" data-q='${q({ id: d.asset, r: 'nv53' })}'>${esc(d.asset)}</button>` }, { h: 'Asset Name', f: (d) => esc((S.asset(s, d.asset) || {}).name || '') }, { h: 'Outlet', f: (d) => esc(outletTxt(s, d.org)) },
      { h: 'Adjustment Type', f: (d) => esc(ACC.ADJ_TYPES[d.type]) }, { h: 'Before', f: (d) => `<span class="small">${esc(valTxt(d.type, d.before))}</span>` }, { h: 'After', f: (d) => `<span class="small"><b>${esc(valTxt(d.type, d.after))}</b></span>` },
      { h: 'Reason &amp; Evidence', f: (d) => `<span class="small">${esc(d.reason)}</span> ${(d.photos || []).length ? `<span class="badge">${d.photos.length} foto</span>` : ''}` },
      { h: 'Created By', f: (d) => who(s, d.createdBy) }, { h: 'Approved By', f: (d) => who(s, d.approvedBy) }, { h: 'Applied By', f: (d) => who(s, d.appliedBy) },
      { h: 'Approval Status', f: (d) => bdg(APST, d.status, 'nv53-apst') }, { h: 'Application Status', f: (d) => bdg(APPL, d.application, 'nv53-appl') },
      { h: 'Aksi', f: (d) => { const k = d.status === 'APPROVED' && d.application === 'NOT_APPLIED' ? 'Apply' : ['DRAFT', 'RETURNED'].includes(d.status) ? 'Ajukan' : 'Detail'; return `<button class="btn sm ${k === 'Detail' ? 'ghost' : ''} nv53-dopen" data-a="adjDet" data-p="${esc(d.id)}">${k}</button>`; } },
    ], page, { empty: 'Belum ada Asset Adjustment sesuai filter.', rowCls: () => 'nv53-drow', rowAttr: (d) => `data-id-adj="${esc(d.id)}" data-st="${d.status}"` });
    const create = ctx.can('aadj.create') ? `<button class="btn" data-a="adjNew" id="nv53-new-adj">+ Asset Adjustment</button>` : '';
    return `${filt}${cards}<div class="row nv53-acts">${create}<span class="tiny muted">Approval: Finance (Asri / Meli), bukan pembuat. Apply: Asset PIC setelah Approved; sistem cek ulang master = Before (konflik → batalkan &amp; buat ulang). Tidak mengubah nilai, penyusutan, umur, status atau jurnal.</span></div><div class="card nv53-tablecard">${t}${pg.html(page.length)}${exportBar(rows.length)}</div>`;
  }
  function afterInput(s, a, type, cur) {
    if (!a) return '';
    if (type === 'IDENTITY') { const v = cur && typeof cur === 'object' ? cur : S.adjValue(a, 'IDENTITY'); return `<div class="grid g2">${ACC.IDENTITY_FIELDS.map((k) => `<div class="field"><label for="nv53-an-${k}">After · ${k}</label><input class="inp" id="nv53-an-${k}" value="${esc(v[k] || '')}"></div>`).join('')}</div>`; }
    if (type === 'CONDITION') return sel('nv53-an-after', '', 'After *', 'Pilih kondisi', ACC.CONDITIONS.map((c) => [c, `${condTxt(c)} — ${c}`]), cur || '');
    if (type === 'QUANTITY') return `<div class="field"><label for="nv53-an-after">After * (${esc(S.assetUnit(a))})</label><input class="inp" type="number" min="1" step="1" id="nv53-an-after" value="${esc(String(cur === undefined ? '' : cur))}"><span class="hint">Aset hilang seluruhnya → disposal di NV-56, bukan adjustment. Efek nilai (bila ada) direview Finance.</span></div>`;
    return `<div class="field"><label for="nv53-an-after">After *</label><input class="inp" id="nv53-an-after" value="${esc(cur || '')}" ${type === 'CATEGORY' ? 'list="nv53-cats2"' : ''}>${type === 'CATEGORY' ? `<datalist id="nv53-cats2">${cats(s).map(([c]) => `<option value="${esc(c)}">`).join('')}</datalist><span class="hint">Kategori finansial direview Finance saat approval.</span>` : '<span class="hint">Koreksi data tercatat yang salah — perpindahan fisik wajib lewat Asset Transfer.</span>'}</div>`;
  }
  function adjNewModal(ctx, pre) {
    const { s, L } = ctx;
    const f = (L.af = L.af || Object.assign({ type: 'CONDITION', date: s.meta.demoDate }, pre || {}));
    const elig = s.assets.filter((a) => ['ACTIVE', 'PENDING_DISPOSAL'].includes(a.status) && ctx.inScope(a.org) && S.userCovers(s, ctx.user, a.org));
    if (!elig.some((a) => a.id === f.asset)) f.asset = (elig[0] || {}).id;
    const a = S.asset(s, f.asset);
    phStore(L)['adj'] = phStore(L)['adj'] || [];
    const body = `<div id="nv53-adj-new" class="nv53-form">
      <div class="field"><label>Adjustment Reference</label><input class="inp" value="Otomatis (AADJ…)" disabled></div>
      <div class="field"><label for="nv53-an-date">Adjustment Date</label><input class="inp" type="date" id="nv53-an-date" value="${esc(f.date)}"></div>
      ${f.aopRef ? `<div class="field"><label>Ref. Asset Opname</label><span class="mono">${esc(f.aopRef)}</span></div>` : ''}
      ${sel('nv53-an-asset', 'anAsset', 'Asset Code / Asset Name *', null, elig.map((x) => [x.id, `${x.id} · ${x.name}`]), f.asset)}
      ${a ? `<dl class="kv nv53-kv"><dt>Outlet</dt><dd>${outletName(s, a.org)}</dd></dl>` : ''}
      ${sel('nv53-an-type', 'anType', 'Adjustment Type *', null, Object.entries(ACC.ADJ_TYPES), f.type)}
      <div class="field"><label>Before (master saat ini)</label><div class="small" id="nv53-an-before">${a ? esc(valTxt(f.type, S.adjValue(a, f.type))) : '—'}</div></div>
      <div id="nv53-an-afterwrap">${afterInput(s, a, f.type, f.after)}</div>
      <div class="field"><label for="nv53-an-why">Reason *</label><input class="inp" id="nv53-an-why" value="${esc(f.reason || '')}"></div>
      <div class="field"><label>Evidence</label>${picker(L, 'adj')}</div>
      <div class="field"><label>Created By</label><span>${esc(ctx.user.name)}</span></div></div>`;
    ui.openModal('+ Asset Adjustment', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="adjSave" id="nv53-an-save" ${a ? '' : 'disabled'}>Simpan Draft</button>`);
  }
  function readAfter(type) {
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    if (type === 'IDENTITY') return Object.fromEntries(ACC.IDENTITY_FIELDS.map((k) => [k, v('nv53-an-' + k)]));
    return v('nv53-an-after');
  }
  function adjModal(ctx, id) {
    const { s } = ctx;
    const d = (s.assetAdjustments || []).find((x) => x.id === id);
    if (!d) return ui.toast('Adjustment tidak ditemukan', 'bad');
    const a = S.asset(s, d.asset) || {};
    const conflict = d.application === 'NOT_APPLIED' && !['CANCELLED', 'REJECTED'].includes(d.status) && JSON.stringify(S.adjValue(a, d.type)) !== JSON.stringify(d.before);
    const kv = [['No. Asset Adjustment', `<span class="mono">${esc(d.id)}</span>`], ['Adjustment Date', dd(d.date)], ['Asset', `${esc(a.name)} <span class="mono tiny">${esc(d.asset)}</span>`], ['Outlet', esc(outletTxt(s, d.org))], ['Ref. Asset Opname', d.aopRef ? `<span class="mono">${esc(d.aopRef)}</span>` : dash], ['Adjustment Type', esc(ACC.ADJ_TYPES[d.type])], ['Before', esc(valTxt(d.type, d.before))], ['After', `<b>${esc(valTxt(d.type, d.after))}</b>`], ['Reason', esc(d.reason)], ['Evidence', photosHtml(d.photos)],
      ['Created By', `${who(s, d.createdBy)} · ${dt(d.createdAt)}`], ['Approval Status', bdg(APST, d.status, 'nv53-apst')], ['Approved By', d.approvedBy ? `${who(s, d.approvedBy)} · ${dt(d.approvedAt)}` : dash], ['Catatan keputusan', esc(d.decisionNote || '—')], ['Application Status', bdg(APPL, d.application, 'nv53-appl')], ['Applied By', d.appliedBy ? `${who(s, d.appliedBy)} · ${dt(d.appliedAt)}` : dash]];
    const A = [];
    if (conflict) A.push(`<div class="alert bad" id="nv53-adj-conflict">${ui.icon('alert', 16)}<span>Data master sudah berubah sejak dokumen dibuat (master saat ini: ${esc(valTxt(d.type, S.adjValue(a, d.type)))}). Adjustment tidak dapat diterapkan — batalkan dan buat ulang.</span></div>`);
    if (['DRAFT', 'RETURNED'].includes(d.status) && ctx.can('aadj.submit')) A.push(`<button class="btn sm" data-a="adjSubmit" data-p="${esc(d.id)}" id="nv53-ad-submit">Submit ke Finance</button>`);
    if (d.status === 'PENDING_APPROVAL') A.push('<span class="badge warn" id="nv53-ad-wait">Menunggu approval Finance (Asri / Meli)</span>');
    if (d.status === 'APPROVED' && d.application === 'NOT_APPLIED' && ctx.can('aadj.apply')) A.push(`<button class="btn ok" data-a="adjApply" data-p="${esc(d.id)}" id="nv53-ad-apply">Apply ke Asset Master</button><span class="tiny muted">Approved / Not Applied — master belum berubah sampai diterapkan.</span>`);
    if (['DRAFT', 'RETURNED', 'APPROVED'].includes(d.status) && d.application === 'NOT_APPLIED' && ctx.can('aadj.cancel')) A.push(`<input class="inp" id="nv53-ad-cr" placeholder="Alasan pembatalan" style="max-width:200px"><button class="btn sm ghost" data-a="adjCancel" data-p="${esc(d.id)}" id="nv53-ad-cancel">Batalkan</button>`);
    if (d.application === 'APPLIED') A.push('<span class="badge ok" id="nv53-ad-locked">Applied / Locked — Before &amp; After tersimpan; koreksi berikutnya lewat dokumen baru</span>');
    const histList = (d.history || []).map((h) => `<li><span class="mono tiny">${esc(U.datetime(h.ts))}</span> · ${esc(h.action)} · ${who(s, h.by)}${h.note ? ` — ${esc(h.note)}` : ''}</li>`).join('');
    const body = `<div id="nv53-adjd" data-rec="${esc(d.id)}"><dl class="kv nv46-kv nv53-kv">${kv.map(([x, y]) => `<dt>${x}</dt><dd>${y}</dd>`).join('')}</dl><div class="row nv53-acts" style="margin-top:10px">${A.join('')}</div><details class="nv46-hist" open><summary class="small">Riwayat approval &amp; penerapan</summary><ul class="tiny">${histList}</ul></details></div>`;
    ui.openModal('Asset Adjustment · ' + d.id, body, `<button class="btn ghost" data-close-modal id="nv53-adj-back">← Kembali</button>`);
  }

  /* ---------- export ---------- */
  function exportXlsx(ctx) {
    const { s, L } = ctx;
    let head, data, name;
    if (L.tab === 'REG') {
      head = ['Asset Code', 'Asset Name', 'Asset Category', 'Business Unit', 'Outlet', 'Location / Room', 'Quantity', 'Unit', 'Acquisition Date', 'Acquisition Value', 'Accumulated Depreciation', 'Net Book Value', 'Useful Life (bln)', 'Asset Condition', 'Next Maintenance', 'Asset Status', 'Acquisition Status', 'Serial Number'];
      data = regRows(ctx).map((a) => { const c = a.cost > 0; const d = S.depreciation(s, a); return [a.id, a.name, a.cat, buName(s, a.org), S.orgName(s, a.org), a.location || 'Rencana: ' + (a.plannedLocation || ''), S.assetQty(a), S.assetUnit(a), a.acquired || '', c ? a.cost : '', c ? d.accumulated : '', c ? (a.status === 'DISPOSED' ? 0 : d.book) : '', a.life || '', condTxt(a.condition), nextMaint(s, a) || '', ASTATUS[a.status][0], ACQ[acqStatus(s, a)][0], a.serial || '']; });
      name = 'AssetRegister';
    } else if (L.tab === 'AOP') {
      head = ['No. Asset Opname', 'Business Unit', 'Outlet', 'Opname Date', 'PIC', 'Total Asset', 'Checked Asset', 'Matched Asset', 'Discrepancy Asset', 'Progress %', 'Status'];
      data = aopRows(ctx).map((o) => [o.id, buName(s, o.org), S.orgName(s, o.org), o.date, S.userName(s, o.pic), req(o).length, checkedN(o), o.status === 'PLANNED' ? '' : matchedN(o), o.status === 'PLANNED' ? '' : discAssetN(o), prog(o), OPST[o.status][0]]);
      name = 'AssetOpname';
    } else if (L.tab === 'ATR') {
      head = ['No. Asset Transfer', 'Transfer Date', 'Asset Code', 'Asset Name', 'Quantity', 'From Business Unit', 'From Outlet', 'From Location', 'To Business Unit', 'To Outlet', 'To Location', 'Transfer Reason', 'Created By', 'Approved By', 'Confirmed Out By', 'Received By', 'Transfer Status'];
      data = atrRows(ctx).map((t) => [t.id, t.date, t.asset, (S.asset(s, t.asset) || {}).name || '', t.qty, buName(s, t.fromOrg), S.orgName(s, t.fromOrg), t.fromLocation, buName(s, t.toOrg), S.orgName(s, t.toOrg), t.toLocation, t.reason, S.userName(s, t.createdBy), t.approvedBy ? S.userName(s, t.approvedBy) : '', t.outBy ? S.userName(s, t.outBy) : '', t.inBy ? S.userName(s, t.inBy) : '', TRST[t.status][0]]);
      name = 'AssetTransfer';
    } else if (L.tab === 'AADJ') {
      head = ['No. Asset Adjustment', 'Adjustment Date', 'Ref. Asset Opname', 'Asset Code', 'Asset Name', 'Outlet', 'Adjustment Type', 'Before', 'After', 'Reason', 'Evidence (foto)', 'Created By', 'Approved By', 'Applied By', 'Approval Status', 'Application Status'];
      data = aadjRows(ctx).map((d) => [d.id, d.date, d.aopRef || '', d.asset, (S.asset(s, d.asset) || {}).name || '', S.orgName(s, d.org), ACC.ADJ_TYPES[d.type], valTxt(d.type, d.before), valTxt(d.type, d.after), d.reason, (d.photos || []).length, S.userName(s, d.createdBy), d.approvedBy ? S.userName(s, d.approvedBy) : '', d.appliedBy ? S.userName(s, d.appliedBy) : '', APST[d.status][0], APPL[d.application][0]]);
      name = 'AssetAdjustment';
    } else return;
    const file = `HAWK_NV53_${name}_${s.meta.demoDate}.xlsx`;
    const bytes = HAWK.P7.xlsx([{ name: name.slice(0, 28), rows: [head, ...data] }]);
    HAWK.lastExport = { name: file, rows: data.length, head, data };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const el = document.createElement('a');
    el.href = URL.createObjectURL(blob);
    el.download = file;
    document.body.appendChild(el);
    el.click();
    setTimeout(() => { URL.revokeObjectURL(el.href); el.remove(); }, 1500);
    ui.toast(`Export ${data.length} baris`, 'ok', file);
  }

  /* ---------- render ASSET ---------- */
  function render(ctx) {
    const { L } = ctx;
    if (ctx.q.r && ctx.q.r !== L._r) { Object.keys(L).forEach((k) => !['ps', 'ph'].includes(k) && delete L[k]); L._r = ctx.q.r; }
    if (ctx.q.tab && TABS[ctx.q.tab] && L._qt !== ctx.q.tab + (ctx.q.r || '') + (ctx.q.id || '') + (ctx.q.new || '')) {
      L._qt = ctx.q.tab + (ctx.q.r || '') + (ctx.q.id || '') + (ctx.q.new || '');
      L.tab = ctx.q.tab;
      if (ctx.q.id && ctx.q.tab === 'AOP') L.o_id = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'ATR') L.t_q = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'AADJ') L.d_q = ctx.q.id;
      if (ctx.q.id && ctx.q.tab === 'REG') L.r_q = ctx.q.id;
      if (ctx.q.new) L._openNew = ctx.q.tab;
    }
    /* ?cond= dari NV-01 dan ?svc= dari NV-03 — klasifikasi sama persis (S.assetCondition / S.serviceState) agar angka rekonsiliasi */
    const qk = (ctx.q.cond || '') + '|' + (ctx.q.svc || '') + '|' + (ctx.q.r || '');
    if ((ctx.q.cond || ctx.q.svc) && L._cq !== qk) { L._cq = qk; L.tab = 'REG'; if (ctx.q.cond === 'CURRENT' || S.ASSET_COND[ctx.q.cond]) L.r_nv1 = ctx.q.cond; if (['OVERDUE', 'UPCOMING'].includes(ctx.q.svc)) L.r_svc = ctx.q.svc; }
    if (!TABS[L.tab]) L.tab = 'REG';
    const tabs = `<div class="tabs nv40-tabs nv53-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === L.tab ? 'on' : ''}" role="tab" aria-selected="${k === L.tab}" data-a="tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    let body;
    try { body = { REG: regTab, AOP: aopTab, ATR: atrTab, AADJ: aadjTab }[L.tab](ctx); } catch (e) { body = `<div class="card"><div class="alert bad" id="nv53-error">${ui.icon('alert', 16)}<span>Data Asset Control Center gagal dimuat: ${esc(e.message || String(e))}. Tidak ada data yang ditampilkan sebagai nol.</span></div></div>`; }
    return `<div class="stack nv53"><div class="nv40-head nv53-head">${HAWK.roleBadge(ctx)} <span class="tiny muted">${ctx.role === 'ASSET' ? 'Working page' : 'Monitoring'}</span></div>${tabs}${body}</div>`;
  }
  function mount(ctx) {
    const L = ctx.L;
    if (L._openNew) { const k = L._openNew; delete L._openNew; const f = { REG: () => { delete L.rf; regModal(ctx); }, AOP: () => { delete L.of; aopNewModal(ctx); }, ATR: () => { delete L.tf; phStore(L).tr = []; trNewModal(ctx); }, AADJ: () => { delete L.af; phStore(L).adj = []; adjNewModal(ctx); } }[k]; if (f && ctx.can({ REG: 'asset.register', AOP: 'aop.create', ATR: 'atr.create', AADJ: 'aadj.create' }[k])) f(); }
  }

  /* ---------- Outlet (SUPERVISOR) panel — D2 ---------- */
  function renderOutlet(ctx) {
    const { s, user } = ctx;
    const mine = (org) => S.userCovers(s, user, org);
    const reqs = [];
    (s.assetOpnames || []).filter((o) => mine(o.org)).forEach((o) => o.lines.forEach((l, li) => l.disc && reqs.push({ o, l, li, key: o.id + '#' + li })));
    const waiting = reqs.filter((r) => r.l.disc.status === 'WAITING_OUTLET');
    const outs = (s.assetTransfers || []).filter((t) => t.status === 'APPROVED' && mine(t.fromOrg));
    const ins = (s.assetTransfers || []).filter((t) => t.status === 'IN_TRANSIT' && mine(t.toOrg));
    const t1 = ui.table([
      { h: 'Asset Opname', f: (r) => `<span class="mono small">${esc(r.o.id)}</span>` }, { h: 'Aset', f: (r) => esc(lineName(s, r.l)) }, { h: 'Finding', f: (r) => S.aopFindings(r.l).map((k) => esc(ACC.FINDINGS[k])).join(', ') },
      { h: 'Baseline → Aktual', f: (r) => `<span class="small">${esc(r.l.regLocation || '—')} → ${esc(r.l.actLocation || '—')} · qty ${r.l.regQty} → ${r.l.physQty} · ${esc(r.l.regCond || '—')} → ${esc(r.l.actCond || '—')}</span>` },
      { h: 'Permintaan Asset PIC', f: (r) => esc((r.l.disc.requests[r.l.disc.requests.length - 1] || {}).note || '') }, { h: 'Aksi', f: (r) => `<button class="btn sm" data-a="oResp" data-p="${esc(r.key)}">Isi Reason &amp; Evidence</button>` },
    ], waiting, { empty: 'Tidak ada permintaan Reason & Evidence.', rowCls: () => 'nv53-oreq' });
    const trCols = (kind) => [
      { h: 'No. Transfer', f: (t) => `<span class="mono small">${esc(t.id)}</span>` }, { h: 'Aset', f: (t) => `${esc((S.asset(s, t.asset) || {}).name || '')} <span class="mono tiny">${esc(t.asset)}</span>` }, { h: 'Qty', num: true, f: (t) => `${t.qty} ${esc(t.unit)}` },
      { h: 'Dari', f: (t) => `<span class="small">${esc(outletTxt(s, t.fromOrg))} › ${esc(t.fromLocation)}</span>` }, { h: 'Ke', f: (t) => `<span class="small">${esc(outletTxt(s, t.toOrg))} › ${esc(t.toLocation)}</span>` }, { h: 'Disetujui', f: (t) => who(s, t.approvedBy) },
      { h: 'Aksi', f: (t) => (kind === 'out' ? `<button class="btn sm ok" data-a="trOut" data-p="${esc(t.id)}">Konfirmasi keluar</button>` : `<button class="btn sm ok" data-a="trDet" data-p="${esc(t.id)}">Konfirmasi diterima…</button>`) + ` <button class="btn sm ghost" data-a="trDet" data-p="${esc(t.id)}">Detail</button>` },
    ];
    const ops = (s.assetOpnames || []).filter((o) => mine(o.org));
    const t3 = ui.table([{ h: 'No. Asset Opname', f: (o) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Outlet', f: (o) => esc(S.orgName(s, o.org)) }, { h: 'Tanggal', f: (o) => dd(o.date) }, { h: 'PIC', f: (o) => who(s, o.pic) }, { h: 'Progress', num: true, f: (o) => prog(o) + '%' }, { h: 'Status', f: (o) => bdg(OPST, o.status) }], ops, { empty: 'Belum ada Asset Opname cabang.' });
    const create = ctx.can('aop.create') ? `<button class="btn" data-a="aopNew" id="nv53-new-aop">+ Asset Opname cabang</button>` : '';
    return `<div class="stack nv53 nv53-outlet"><div class="nv40-head"><span class="badge gold">Supervisor Outlet</span> <span class="tiny muted">Proxy Outlet (D2) — hanya cabang Anda. Portal Outlet hawk-live belum terhubung ${BLOCKED('INT-10 lintas portal')}.</span></div>
      <div class="card" id="nv53-o-req"><div class="card-head"><h3>Permintaan Reason &amp; Evidence</h3><span class="r badge gold">${waiting.length}</span></div>${t1}</div>
      <div class="card" id="nv53-o-out"><div class="card-head"><h3>Transfer keluar — konfirmasi barang dilepas</h3><span class="r badge gold">${outs.length}</span></div>${ui.table(trCols('out'), outs, { empty: 'Tidak ada transfer keluar yang menunggu konfirmasi.', rowCls: () => 'nv53-oout' })}</div>
      <div class="card" id="nv53-o-in"><div class="card-head"><h3>Transfer masuk — konfirmasi penerimaan</h3><span class="r badge gold">${ins.length}</span></div>${ui.table(trCols('in'), ins, { empty: 'Tidak ada transfer masuk yang menunggu konfirmasi.', rowCls: () => 'nv53-oin' })}</div>
      <div class="card" id="nv53-o-aop"><div class="card-head"><h3>Asset Opname cabang</h3>${create}</div>${t3}</div></div>`;
  }
  function outletRespModal(ctx, key) {
    const { s, L } = ctx;
    const [id, li] = key.split('#');
    const o = aopOf(s, id);
    const l = o && o.lines[+li];
    if (!l) return;
    phStore(L).resp = [];
    const body = `<div id="nv53-oresp" class="nv53-form"><p class="small">${esc(o.id)} · ${esc(lineName(s, l))} · ${S.aopFindings(l).map((k) => esc(ACC.FINDINGS[k])).join(', ')}</p><p class="tiny muted">Permintaan: ${esc((l.disc.requests[l.disc.requests.length - 1] || {}).note || '')}</p>
      ${sel('nv53-or-rs', '', 'Reason *', 'Pilih alasan', Object.entries(ACC.REASONS), '')}
      <div class="field"><label for="nv53-or-ex">Explanation *</label><textarea class="inp" id="nv53-or-ex" rows="3" placeholder="Wajib; min. 10 karakter bila Lainnya"></textarea></div>
      <div class="field"><label>Supporting Evidence</label>${picker(L, 'resp')}</div></div>`;
    ui.openModal('Reason & Evidence', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="oSend" data-p="${esc(key)}" id="nv53-or-send">Kirim ke Asset PIC</button>`);
  }

  /* ---------- Finance approval card (Asri / Meli) ---------- */
  function financeCard(ctx) {
    const { s, user } = ctx;
    const trs = (s.assetTransfers || []).filter((t) => t.status === 'PENDING_APPROVAL' && (ctx.inScope(t.fromOrg) || ctx.inScope(t.toOrg)));
    const ads = (s.assetAdjustments || []).filter((d) => d.status === 'PENDING_APPROVAL' && ctx.inScope(d.org));
    const may = (doc) => ACC.APPROVERS.includes(user.id) && doc.createdBy !== user.id && doc.submittedBy !== user.id;
    const btns = (kind, doc) => (may(doc) ? `<span class="row" style="gap:6px;flex-wrap:wrap"><input class="inp sm" id="nv53-fn-${esc(doc.id)}" placeholder="Catatan (wajib utk return/reject)"><button class="btn sm ok" data-a="fDecide" data-k="${kind}" data-v="APPROVE" data-p="${esc(doc.id)}">Approve</button><button class="btn sm ghost" data-a="fDecide" data-k="${kind}" data-v="RETURN" data-p="${esc(doc.id)}">Return</button><button class="btn sm bad" data-a="fDecide" data-k="${kind}" data-v="REJECT" data-p="${esc(doc.id)}">Reject</button></span>` : `<span class="badge">${ACC.APPROVERS.includes(user.id) ? 'Pembuat tidak boleh menyetujui' : 'Hanya Asri / Meli'}</span>`);
    const t1 = ui.table([
      { h: 'No. Transfer', f: (t) => `<span class="mono small">${esc(t.id)}</span>` }, { h: 'Aset', f: (t) => `${esc((S.asset(s, t.asset) || {}).name || '')} <span class="mono tiny">${esc(t.asset)}</span>` }, { h: 'Qty', num: true, f: (t) => `${t.qty} ${esc(t.unit)}` },
      { h: 'Dari → Ke', f: (t) => `<span class="small">${esc(outletTxt(s, t.fromOrg))} › ${esc(t.fromLocation)} → ${esc(outletTxt(s, t.toOrg))} › ${esc(t.toLocation)}</span>` }, { h: 'Alasan', f: (t) => esc(t.reason) }, { h: 'Evidence', f: (t) => photosHtml(t.photos) }, { h: 'Dibuat', f: (t) => who(s, t.createdBy) }, { h: 'Aksi', f: (t) => btns('TR', t) },
    ], trs, { empty: 'Tidak ada Asset Transfer menunggu approval.', rowCls: () => 'nv53-ftr' });
    const t2 = ui.table([
      { h: 'No. Adjustment', f: (d) => `<span class="mono small">${esc(d.id)}</span>` }, { h: 'Aset', f: (d) => `${esc((S.asset(s, d.asset) || {}).name || '')} <span class="mono tiny">${esc(d.asset)}</span>` }, { h: 'Jenis', f: (d) => esc(ACC.ADJ_TYPES[d.type]) },
      { h: 'Before → After', f: (d) => `<span class="small">${esc(valTxt(d.type, d.before))} → <b>${esc(valTxt(d.type, d.after))}</b></span>` }, { h: 'Alasan', f: (d) => esc(d.reason) }, { h: 'Evidence', f: (d) => photosHtml(d.photos) }, { h: 'Dibuat', f: (d) => who(s, d.createdBy) }, { h: 'Aksi', f: (d) => btns('ADJ', d) },
    ], ads, { empty: 'Tidak ada Asset Adjustment menunggu approval.', rowCls: () => 'nv53-fadj' });
    return `<div class="card" id="nv53-fin"><div class="card-head"><h3>Asset Control Center — menunggu approval</h3><span class="r badge gold">${trs.length + ads.length}</span></div><h4>Asset Transfer</h4>${t1}<h4 style="margin-top:12px">Asset Adjustment</h4>${t2}<p class="tiny muted">Approval tidak memindahkan aset atau mengubah master. Transfer: lokasi diperbarui setelah outlet tujuan menerima. Adjustment: diterapkan Asset PIC. Tidak ada jurnal dari dokumen ini.</p></div>`;
  }

  /* ---------- wiring ---------- */
  const V53 = HAWK.views[53];
  const prevRender = V53.render;
  V53.render = (ctx) => {
    if (ctx.role === 'SUPERVISOR') return renderOutlet(ctx);
    const html = render(ctx); // S4: satu implementasi untuk ASSET, OWNER, BU_MANAGER, FINANCE
    return ctx.role === 'FINANCE' ? `<div class="stack">${financeCard(ctx)}${html}</div>` : html;
  };
  V53.mount = (ctx) => { if (ctx.role !== 'SUPERVISOR') mount(ctx); };
  const prevActs = V53.actions || {};
  const only = (name, fn) => fn; // izin tulis ditegakkan ctx.can (UI) + engine (contract roles)
  const FKEYS = { REG: ['r_cat', 'r_cond', 'r_st', 'r_per', 'r_q', 'r_nv1', 'r_svc', 'r_bc'], AOP: ['o_cat', 'o_per', 'o_st', 'o_fd', 'o_q', 'o_card'], ATR: ['t_per', 't_to', 't_st', 't_ap', 't_q'], AADJ: ['d_per', 'd_type', 'd_ap', 'd_appl', 'd_q', 'd_pend', 'd_done'] };
  const QKEY = { REG: 'r_q', AOP: 'o_q', ATR: 't_q', AADJ: 'd_q' };
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const fresh = (ctx) => Object.assign({}, ctx, { s: HAWK.store.state });
  const setF = (k) => only(k, (el, ctx) => { ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); });
  const reopen = (fn, ctx, id) => () => setTimeout(() => fn(fresh(ctx), id), 0);
  V53.actions = Object.assign({}, prevActs, {
    tab: only('tab', (el, ctx) => { ctx.L.tab = el.dataset.v; delete ctx.L.o_id; ctx.rerender(); }),
    r_cat: setF('r_cat'), r_cond: setF('r_cond'), r_st: setF('r_st'), r_per: setF('r_per'),
    o_cat: setF('o_cat'), o_per: setF('o_per'), o_st: setF('o_st'), o_fd: setF('o_fd'),
    t_per: setF('t_per'), t_to: setF('t_to'), t_st: setF('t_st'), t_ap: setF('t_ap'),
    d_per: setF('d_per'), d_type: setF('d_type'), d_ap: setF('d_ap'), d_appl: setF('d_appl'),
    q: only('q', (el, ctx) => { ctx.L[QKEY[ctx.L.tab]] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    ps: only('ps', (el, ctx) => { ctx.L.ps = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); }),
    pg: only('pg', (el, ctx) => { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v || 1; ctx.rerender(); }),
    reset: only('reset', (el, ctx) => { (FKEYS[ctx.L.tab] || []).forEach((k) => delete ctx.L[k]); ctx.L['pg_' + ctx.L.tab] = 1; HAWK.setScope('ALL', 'ALL'); }), // draft & foto tidak dihapus
    bu: only('bu', (el) => HAWK.setScope(el.value, 'ALL')),
    br: only('br', (el, ctx) => HAWK.setScope(el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu, el.value)),
    clrNv1: only('clrNv1', (el, ctx) => { delete ctx.L.r_nv1; ctx.rerender(); }),
    clrSvc: only('clrSvc', (el, ctx) => { delete ctx.L.r_svc; ctx.rerender(); }),
    clrRegSt: only('clrRegSt', (el, ctx) => { delete ctx.L.r_st; ctx.rerender(); }),
    clrTrSt: only('clrTrSt', (el, ctx) => { delete ctx.L.t_st; ctx.rerender(); }),
    clrPend: only('clrPend', (el, ctx) => { delete ctx.L.d_pend; ctx.rerender(); }),
    clrDone: only('clrDone', (el, ctx) => { delete ctx.L.d_done; ctx.rerender(); }),
    clrCard: only('clrCard', (el, ctx) => { delete ctx.L.o_card; delete ctx.L.o_st; delete ctx.L.o_fd; ctx.rerender(); }),
    card: only('card', (el, ctx) => {
      const L = ctx.L;
      const k = el.dataset.v;
      if (L.tab === 'REG') { L.r_st = k; delete L.r_cond; }
      else if (L.tab === 'AOP') { L.o_card = el.querySelector('span').textContent; delete L.o_st; delete L.o_fd; if (k === 'SUBMITTED') L.o_st = 'SUBMITTED'; if (k === 'DISC') L.o_fd = ''; if (k === 'MATCH') L.o_fd = 'MATCH'; }
      else if (L.tab === 'ATR') L.t_st = k;
      else if (L.tab === 'AADJ') { delete L.d_pend; delete L.d_done; L[k === 'PEND' ? 'd_pend' : 'd_done'] = '1'; }
      L['pg_' + L.tab] = 1;
      ctx.rerender();
    }),
    export: only('export', (el, ctx) => exportXlsx(ctx)),
    /* foto */
    phFile: only('phFile', (el, ctx) => { const f = el.files && el.files[0]; const key = el.dataset.k; if (!f) return; if (!/^image\//.test(f.type)) return ui.toast('Hanya file gambar yang diterima', 'bad'); readPhoto(f, (d) => { if (!d) return ui.toast('Gambar tidak dapat dibaca', 'bad'); const arr = (phStore(ctx.L)[key] = phStore(ctx.L)[key] || []); if (arr.length < 3) arr.push(d); phRefresh(ctx.L, key); }); }),
    phSample: only('phSample', (el, ctx) => { const key = el.dataset.k; const arr = (phStore(ctx.L)[key] = phStore(ctx.L)[key] || []); if (arr.length < 3) arr.push(SAMPLE); phRefresh(ctx.L, key); }),
    phDel: only('phDel', (el, ctx) => { const arr = phStore(ctx.L)[el.dataset.k] || []; arr.splice(+el.dataset.i, 1); phRefresh(ctx.L, el.dataset.k); }),
    /* register */
    regNew: only('regNew', (el, ctx) => { delete ctx.L.rf; regModal(ctx); }),
    rgBu: only('rgBu', (el, ctx) => { Object.assign(ctx.L.rf, { name: val('nv53-rg-name'), cat: val('nv53-rg-cat'), plannedLocation: val('nv53-rg-loc'), qty: val('nv53-rg-qty'), spec: val('nv53-rg-spec'), bu: el.value, org: null }); regModal(ctx); }),
    rgOrg: only('rgOrg', (el, ctx) => { Object.assign(ctx.L.rf, { name: val('nv53-rg-name'), cat: val('nv53-rg-cat'), plannedLocation: val('nv53-rg-loc'), qty: val('nv53-rg-qty'), spec: val('nv53-rg-spec'), org: el.value }); regModal(ctx); }),
    regSave: only('regSave', (el, ctx) => { const f = ctx.L.rf || {}; ctx.act('asset.register', { name: val('nv53-rg-name'), cat: val('nv53-rg-cat'), org: val('nv53-rg-org'), plannedLocation: val('nv53-rg-loc'), qty: +val('nv53-rg-qty'), unit: val('nv53-rg-unit'), spec: val('nv53-rg-spec'), regDate: val('nv53-rg-date'), aopRef: f.aopRef || undefined }, (a) => `${a.id} diregistrasi (Registered) — belum dikapitalisasi`, () => { ui.closeModal(); delete ctx.L.rf; }); }),
    regFrom: only('regFrom', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); const o = aopOf(ctx.s, id); const l = o.lines[+li]; ui.closeModal(); delete ctx.L.rf; setTimeout(() => regModal(fresh(ctx), { name: l.name, org: o.org, plannedLocation: l.actLocation, qty: l.physQty, aopRef: el.dataset.p }), 0); }),
    cmp: only('cmp', (el, ctx) => { delete phStore(ctx.L).cmp; cmpModal(ctx, el.dataset.p); }),
    cmpSave: only('cmpSave', (el, ctx) => ctx.act('asset.complete', { id: el.dataset.p, brand: val('nv53-c-brand'), model: val('nv53-c-model'), serial: val('nv53-c-serial'), location: val('nv53-c-loc'), condition: val('nv53-c-cond'), warranty: val('nv53-c-war'), photos: phStore(ctx.L).cmp || [] }, (a) => `${a.id}: informasi aktual tersimpan — siap dikapitalisasi di NV-56`, () => { ui.closeModal(); delete phStore(ctx.L).cmp; })),
    /* NV53-ASSET-IDENTIFICATION-001 */
    bcF: only('bcF', (el, ctx) => { ctx.L.r_bc = ctx.L.r_bc === el.dataset.v ? '' : el.dataset.v; ctx.L.pg_REG = 1; ctx.rerender(); }),
    clrBc: only('clrBc', (el, ctx) => { delete ctx.L.r_bc; ctx.rerender(); }),
    scanLook: only('scanLook', (el, ctx) => { const v = el.value.trim(); if (!v) return; delete ctx.L.scanOrg; delete ctx.L.scanRoom; el.value = ''; scanModal(ctx, v); }),
    scanBtn: only('scanBtn', (el, ctx) => { const v = val('nv53-scan').trim() || val('nv53-scan-t').trim(); if (!v) return ui.toast('Scan / ketik barcode dulu', 'bad'); delete ctx.L.scanOrg; delete ctx.L.scanRoom; scanModal(ctx, v); }),
    scanCtx: only('scanCtx', (el, ctx) => { ctx.L.scanOrg = val('nv53-sc-org'); ctx.L.scanRoom = val('nv53-sc-room'); scanModal(fresh(ctx), ctx.L.scanCode); }),
    bcGen: only('bcGen', (el, ctx) => ctx.act('asset.genBarcode', { id: el.dataset.p }, (r) => `Barcode ${r.generated[0].barcode} diterbitkan untuk ${r.generated[0].id}`)),
    bcGenAll: only('bcGenAll', (el, ctx) => genAllModal(ctx)),
    bcGenAllOk: only('bcGenAllOk', (el, ctx) => ctx.act('asset.genBarcode', { ids: ctx.L.genIds || [] }, (r) => `${r.generated.length} barcode diterbitkan${r.skipped.length ? `, ${r.skipped.length} dilewati` : ''}`, () => ui.closeModal())),
    bcPrint: only('bcPrint', (el, ctx) => (canPrint(ctx) ? printModal(fresh(ctx), [el.dataset.p]) : ui.toast('Cetak label hanya oleh Asset PIC', 'bad'))),
    bcPrintAll: only('bcPrintAll', (el, ctx) => (canPrint(ctx) ? printModal(ctx, regRows(ctx).filter((a) => a.barcode).map((a) => a.id)) : ui.toast('Cetak label hanya oleh Asset PIC', 'bad'))),
    bcDoPrint: only('bcDoPrint', (el, ctx) => doPrint(ctx)),
    bcCodes: only('bcCodes', (el, ctx) => codesModal(ctx)),
    bcSet: only('bcSet', (el, ctx) => ctx.act('bc.setCode', { kind: el.dataset.k, key: el.dataset.key, code: val(`nv53-bcc-${el.dataset.k}-${el.dataset.i}`) }, (r) => `Kode ${r.kind === 'BU' ? 'BU' : 'kategori'} ${r.after} tersimpan — barcode yang sudah terbit tidak berubah`, () => setTimeout(() => codesModal(fresh(ctx)), 0))),
    aopScan: only('aopScan', (el, ctx) => { const v = el.value.trim(); if (!v) return; ctx.L.aopRoom = val('nv53-aop-room'); const r = ctx.act('aop.scan', { id: el.dataset.p, code: v, room: ctx.L.aopRoom }, null); if (r.ok) { ctx.L.aopScan = r.data; ctx.rerender(); setTimeout(() => { const i = document.getElementById('nv53-aop-scan'); if (i) i.focus(); }, 0); } }),
    aopScanBtn: only('aopScanBtn', (el, ctx) => { const v = val('nv53-aop-scan').trim(); if (!v) return ui.toast('Scan / ketik barcode dulu', 'bad'); ctx.L.aopRoom = val('nv53-aop-room'); const r = ctx.act('aop.scan', { id: el.dataset.p, code: v, room: ctx.L.aopRoom }, null); if (r.ok) { ctx.L.aopScan = r.data; ctx.rerender(); } }),
    scanRes: only('scanRes', (el, ctx) => { phStore(ctx.L).scr = []; scanResModal(ctx, el.dataset.p, el.dataset.i); }),
    scanResOk: only('scanResOk', (el, ctx) => ctx.act('aop.resolveScan', { id: el.dataset.p, idx: +el.dataset.i, decision: val('nv53-scr-dec'), reason: val('nv53-scr-reason'), ref: val('nv53-scr-ref').trim() || undefined, photos: phStore(ctx.L).scr || [] }, 'Temuan scan diputuskan — tercatat di riwayat opname', () => ui.closeModal())),
    edit: only('edit', (el, ctx) => editModal(ctx, el.dataset.p)),
    editSave: only('editSave', (el, ctx) => {
      const a = S.asset(ctx.s, el.dataset.p);
      const nv = { name: val('nv53-e-name'), spec: val('nv53-e-spec'), brand: val('nv53-e-brand'), model: val('nv53-e-model'), serial: val('nv53-e-serial'), warranty: val('nv53-e-war'), photos: phStore(ctx.L).edit || [], vendor: val('nv53-e-vsel') || val('nv53-e-vtxt').trim(), warrantyStart: val('nv53-e-wstart'), warrantyProvider: val('nv53-e-wprov'), warrantyNotes: val('nv53-e-wnote') };
      if (a.status === 'REGISTERED') nv.plannedLocation = val('nv53-e-plan');
      const changes = Object.fromEntries(Object.entries(nv).filter(([k, v]) => JSON.stringify(k === 'photos' ? v : String(v).trim()) !== JSON.stringify(k === 'photos' ? a.photos || [] : String(a[k] || '').trim())));
      ctx.act('asset.updateMaster', { id: a.id, changes }, (x) => `${x.id}: master diperbarui (tercatat di riwayat)`, () => ui.closeModal());
    }),
    acq: only('acq', (el, ctx) => acqModal(ctx, el.dataset.p)),
    acqLink: only('acqLink', (el, ctx) => { const ln = val('nv53-ak-line').trim(); ctx.act('asset.linkAcquisition', { id: el.dataset.p, po: val('nv53-ak-po') || undefined, line: ln ? +ln - 1 : undefined, pr: val('nv53-ak-pr').trim() || undefined, grn: val('nv53-ak-grn') || undefined, bill: val('nv53-ak-bill') || undefined, project: val('nv53-ak-prj') || undefined }, (a) => `${a.id}: tautan pengadaan tersimpan`, (a) => { ui.closeModal(); setTimeout(() => acqModal(fresh(ctx), a.id), 0); }); }),
    acqUnlink: only('acqUnlink', (el, ctx) => ctx.act('asset.linkAcquisition', { id: el.dataset.p, unlink: true }, (a) => `${a.id}: tautan dilepas`, (a) => { ui.closeModal(); setTimeout(() => acqModal(fresh(ctx), a.id), 0); })),
    docFile: only('docFile', (el, ctx) => { const f = el.files && el.files[0]; if (!f) return; if (!/^image\/|^application\/pdf$/.test(f.type)) return ui.toast('Pilih gambar atau PDF', 'bad'); const r = new FileReader(); r.onload = () => ctx.act('asset.attachDoc', { id: el.dataset.p, type: el.dataset.t, file: { name: f.name, data: r.result } }, (x) => `${x.name} tersimpan (${S.ACQL.DOC_TYPES[x.type]})`, () => { const b = document.getElementById('nv53-docs-' + el.dataset.p); if (b) b.outerHTML = docBlock(fresh(ctx), S.asset(ctx.s, el.dataset.p), true); }); r.readAsDataURL(f); }),
    docDel: only('docDel', (el, ctx) => ctx.act('asset.attachDoc', { id: el.dataset.p, type: el.dataset.t, remove: +el.dataset.i }, 'Dokumen dihapus', () => { const b = document.getElementById('nv53-docs-' + el.dataset.p); if (b) b.outerHTML = docBlock(fresh(ctx), S.asset(ctx.s, el.dataset.p), true); })),
    /* opname */
    aopNew: only('aopNew', (el, ctx) => { delete ctx.L.of; aopNewModal(ctx); }),
    onBu: only('onBu', (el, ctx) => { Object.assign(ctx.L.of, { bu: el.value, org: null, cat: '', pic: val('nv53-on-pic'), note: val('nv53-on-note'), date: val('nv53-on-date') }); aopNewModal(ctx); }),
    onOrg: only('onOrg', (el, ctx) => { Object.assign(ctx.L.of, { org: el.value, cat: '', pic: val('nv53-on-pic'), note: val('nv53-on-note'), date: val('nv53-on-date') }); aopNewModal(ctx); }),
    onCat: only('onCat', (el, ctx) => { Object.assign(ctx.L.of, { cat: el.value, pic: val('nv53-on-pic'), note: val('nv53-on-note'), date: val('nv53-on-date') }); aopNewModal(ctx); }),
    aopSave: only('aopSave', (el, ctx) => { const f = ctx.L.of || {}; ctx.act('aop.create', { org: f.org, date: val('nv53-on-date'), dueDate: val('nv53-on-due') || undefined, cat: f.cat || undefined, pic: val('nv53-on-pic'), note: val('nv53-on-note') }, (o) => `${o.id} dibuat — Not Started (${o.lines.length} aset)`, (o) => { ui.closeModal(); delete ctx.L.of; if (ctx.role === 'ASSET') { ctx.L.tab = 'AOP'; ctx.L.o_id = o.id; } }); }),
    openAop: only('openAop', (el, ctx) => { ctx.L.tab = 'AOP'; ctx.L.o_id = el.dataset.p; ctx.rerender(); }),
    aopBack: only('aopBack', (el, ctx) => { delete ctx.L.o_id; ctx.rerender(); }),
    aopStart: only('aopStart', (el, ctx) => ctx.act('aop.start', { id: el.dataset.p }, (o) => `${o.id}: baseline register diambil — mulai pemeriksaan`)),
    aopSaveL: only('aopSaveL', (el, ctx) => { const o = aopOf(ctx.s, el.dataset.p); ctx.act('aop.save', { id: o.id, lines: readLines(o) }, 'Draft pemeriksaan tersimpan'); }),
    aopSubmit: only('aopSubmit', (el, ctx) => { const o = aopOf(ctx.s, el.dataset.p); ctx.act('aop.submit', { id: o.id, lines: readLines(o) }, (x) => `${x.id} dikirim untuk review`); }),
    aopCancel: only('aopCancel', (el, ctx) => ctx.act('aop.cancel', { id: el.dataset.p, reason: val('nv53-cancel-r') }, 'Asset Opname dibatalkan')),
    aopReview: only('aopReview', (el, ctx) => ctx.act('aop.review', { id: el.dataset.p }, (o) => (o.status === 'NO_ADJUSTMENT' ? 'Semua Match — No Need Adjustment' : 'Temuan masuk investigasi'))),
    aopFinal: only('aopFinal', (el, ctx) => ctx.act('aop.finalize', { id: el.dataset.p }, (o) => `${o.id} difinalisasi (${OPST[o.status][0]})`)),
    unreg: only('unreg', (el, ctx) => { const o = aopOf(ctx.s, el.dataset.p); const r = ctx.act('aop.save', { id: o.id, lines: readLines(o) }); if (r.ok) setTimeout(() => unregModal(fresh(ctx), o.id), 0); }),
    unregSave: only('unregSave', (el, ctx) => ctx.act('aop.addUnregistered', { id: el.dataset.p, name: val('nv53-u-name'), location: val('nv53-u-loc'), qty: +val('nv53-u-qty'), cond: val('nv53-u-cond') }, 'Temuan Unregistered Asset dicatat', () => ui.closeModal())),
    inv: only('inv', (el, ctx) => invModal(ctx, el.dataset.p)),
    rqReason: only('rqReason', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); ctx.act('aop.requestReason', { id, li: +li, note: val('nv53-rq-note') }, 'Permintaan Reason & Evidence dikirim ke Outlet', reopen(invModal, ctx, el.dataset.p)); }),
    recount: only('recount', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); ctx.act('aop.recount', { id, li: +li, physQty: val('nv53-rc-qty'), actLocation: val('nv53-rc-loc'), actCond: val('nv53-rc-cond'), reason: val('nv53-rc-why') }, 'Recount dicatat — hasil awal tetap tersimpan', reopen(invModal, ctx, el.dataset.p)); }),
    resolve: only('resolve', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); ctx.act('aop.resolve', { id, li: +li, action: val('nv53-res-a'), note: val('nv53-res-note'), ref: val('nv53-res-ref') || undefined }, 'Keputusan review tersimpan', reopen(invModal, ctx, el.dataset.p)); }),
    /* transfer */
    trNew: only('trNew', (el, ctx) => { delete ctx.L.tf; phStore(ctx.L).tr = []; trNewModal(ctx); }),
    trFrom: only('trFrom', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); const o = aopOf(ctx.s, id); const l = o.lines[+li]; ui.closeModal(); delete ctx.L.tf; phStore(ctx.L).tr = []; setTimeout(() => trNewModal(fresh(ctx), { asset: l.asset, aopRef: el.dataset.p, reason: 'Tindak lanjut ' + el.dataset.p }), 0); }),
    tnAsset: only('tnAsset', (el, ctx) => { Object.assign(ctx.L.tf, { asset: el.value, toOrg: null, toLocation: val('nv53-tn-loc'), reason: val('nv53-tn-why'), date: val('nv53-tn-date') }); trNewModal(ctx); }),
    trSave: only('trSave', (el, ctx) => { const f = ctx.L.tf || {}; ctx.act('atr.create', { asset: val('nv53-tn-asset'), toOrg: val('nv53-tn-to'), toLocation: val('nv53-tn-loc'), date: val('nv53-tn-date'), reason: val('nv53-tn-why'), photos: phStore(ctx.L).tr || [], aopRef: f.aopRef || undefined, qty: document.getElementById('nv53-tn-qty') ? val('nv53-tn-qty') : undefined }, (t) => `${t.id} dibuat (Draft)`, (t) => { ui.closeModal(); delete ctx.L.tf; phStore(ctx.L).tr = []; ctx.L.tab = 'ATR'; setTimeout(() => trModal(fresh(ctx), t.id), 0); }); }),
    trDet: only('trDet', (el, ctx) => trModal(ctx, el.dataset.p)),
    trSubmit: only('trSubmit', (el, ctx) => ctx.act('atr.submit', { id: el.dataset.p }, 'Diajukan ke Finance (Asri / Meli)', reopen(trModal, ctx, el.dataset.p))),
    trCancel: only('trCancel', (el, ctx) => ctx.act('atr.cancel', { id: el.dataset.p, reason: val('nv53-tr-cr') }, 'Transfer dibatalkan', reopen(trModal, ctx, el.dataset.p))),
    trOut: only('trOut', (el, ctx) => ctx.act('atr.confirmOut', { id: el.dataset.p }, (t) => `${t.id}: barang keluar dikonfirmasi — In Transit`, () => ui.closeModal())),
    trIn: only('trIn', (el, ctx) => ctx.act('atr.confirmIn', { id: el.dataset.p, note: val('nv53-tr-rn') }, (t) => (t.status === 'COMPLETED' ? `${t.id}: diterima — lokasi aset diperbarui sistem` : `${t.id}: diterima, lokasi belum diperbarui (perlu review Asset PIC)`), () => ui.closeModal())),
    /* adjustment */
    adjNew: only('adjNew', (el, ctx) => { delete ctx.L.af; phStore(ctx.L).adj = []; adjNewModal(ctx); }),
    adjFrom: only('adjFrom', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); const o = aopOf(ctx.s, id); const l = o.lines[+li]; const f = S.aopFindings(l); const type = f.includes('DIFF_LOCATION') ? 'LOCATION' : f.includes('CONDITION') ? 'CONDITION' : f.includes('QTY') ? 'QUANTITY' : 'IDENTITY'; const after = type === 'LOCATION' ? l.actLocation : type === 'CONDITION' ? l.actCond : type === 'QUANTITY' ? l.physQty : undefined; ui.closeModal(); delete ctx.L.af; phStore(ctx.L).adj = []; setTimeout(() => adjNewModal(fresh(ctx), { asset: l.asset, aopRef: el.dataset.p, type, after, reason: 'Hasil Asset Opname ' + o.id }), 0); }),
    anAsset: only('anAsset', (el, ctx) => { Object.assign(ctx.L.af, { asset: el.value, after: undefined, reason: val('nv53-an-why'), date: val('nv53-an-date') }); adjNewModal(ctx); }),
    anType: only('anType', (el, ctx) => { Object.assign(ctx.L.af, { type: el.value, after: undefined, reason: val('nv53-an-why'), date: val('nv53-an-date') }); adjNewModal(ctx); }),
    adjSave: only('adjSave', (el, ctx) => { const f = ctx.L.af || {}; const type = val('nv53-an-type'); ctx.act('aadj.create', { asset: val('nv53-an-asset'), type, after: readAfter(type), reason: val('nv53-an-why'), date: val('nv53-an-date'), photos: phStore(ctx.L).adj || [], aopRef: f.aopRef || undefined }, (d) => `${d.id} dibuat (Draft)`, (d) => { ui.closeModal(); delete ctx.L.af; phStore(ctx.L).adj = []; ctx.L.tab = 'AADJ'; setTimeout(() => adjModal(fresh(ctx), d.id), 0); }); }),
    adjDet: only('adjDet', (el, ctx) => adjModal(ctx, el.dataset.p)),
    adjSubmit: only('adjSubmit', (el, ctx) => ctx.act('aadj.submit', { id: el.dataset.p }, 'Diajukan ke Finance (Asri / Meli)', reopen(adjModal, ctx, el.dataset.p))),
    adjCancel: only('adjCancel', (el, ctx) => ctx.act('aadj.cancel', { id: el.dataset.p, reason: val('nv53-ad-cr') }, 'Adjustment dibatalkan', reopen(adjModal, ctx, el.dataset.p))),
    adjApply: only('adjApply', (el, ctx) => { el.disabled = true; const r = ctx.act('aadj.apply', { id: el.dataset.p }, (d) => `${d.id} diterapkan ke Asset Master`, reopen(adjModal, ctx, el.dataset.p)); if (!r.ok) setTimeout(() => adjModal(fresh(ctx), el.dataset.p), 0); }),
    /* outlet */
    oResp: only('oResp', (el, ctx) => outletRespModal(ctx, el.dataset.p)),
    oSend: only('oSend', (el, ctx) => { const [id, li] = el.dataset.p.split('#'); ctx.act('aop.outletResponse', { id, li: +li, reason: val('nv53-or-rs'), expl: val('nv53-or-ex'), photos: phStore(ctx.L).resp || [] }, 'Reason & Evidence terkirim ke Asset PIC', () => { ui.closeModal(); phStore(ctx.L).resp = []; }); }),
    /* finance */
    fDecide: only('fDecide', (el, ctx) => ctx.act(el.dataset.k === 'TR' ? 'atr.decide' : 'aadj.decide', { id: el.dataset.p, decision: el.dataset.v, note: val('nv53-fn-' + el.dataset.p) }, (d) => `${d.id}: ${(APST[d.status] || [d.status])[0]}`)),
  });
  function readLines(o) {
    return o.lines.map((l, i) => (l.unreg ? { physQty: l.physQty, actLocation: l.actLocation, actCond: l.actCond } : { physQty: val('nv53-pq-' + i), actLocation: val('nv53-al-' + i), actCond: val('nv53-ac-' + i) }));
  }
  HAWK.nv53Asset = { printModal, doPrint, scanNotice, bcCell, render, renderOutlet, financeCard, acqStatus, acqModal, docBlock, capJournal, ASTATUS, ACQ, OPST, DST, TRST, APST, APPL, regRows, aopRows, atrRows, aadjRows, valTxt, condTxt };
})();

/* ======================================================================
   NV-54 Asset Detail & Lifecycle — NP-HAWK-FINANCE-NV54-001 (Aji "setuju semua" 2026-12-12 11:40 WITA, D1–D20)
   View-only untuk semua role NV-54 (AST FIN OWN BUM): 3 filter pemilihan, pencarian, header aset terpilih,
   5 tab (Asset Information, Location History, Opname & Adjustment, Maintenance History, Financial Information)
   + Asset Lifecycle Timeline (panel modal, bukan tab ke-6). Tidak ada form transaksi; semua aksi = navigasi ke
   sumbernya (NV-53 / NV-55 / NV-56). Sumber data: Asset Master, NV-53 (transfer/opname/adjustment), NV-55 (MR/WO),
   S.depreciation (rumus NV-56), jurnal. Data yang tidak ada di model → BLOCKED / Not available, tidak pernah 0.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const ACC = S.ACC;
  const N53 = HAWK.nv53Asset;
  const q = (o) => esc(JSON.stringify(o));
  const TABS = { INFO: 'Asset Information', LOC: 'Location History', OA: 'Opname & Adjustment', MT: 'Maintenance History', FIN: 'Financial Information' };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir', YTD: 'Tahun berjalan' };
  const WARRANTY_SOON_DAYS = 30; // D6 (disetujui Owner 2026-12-12)
  /* status & jenis = NV-55 Asset Maintenance Center (NV55-001 D20: satu sumber label) */
  const MTST = { SUBMITTED: ['Pending Review', 'warn'], ASSESSMENT: ['Pending Cost Assessment', 'warn'], RETURNED: ['Returned', 'warn'], REJECTED: ['Rejected', 'bad'], PENDING_APPROVAL: ['Pending Approval', 'gold'], APPROVED: ['Approved', 'info'], NO_APPROVAL: ['No Approval Required', 'info'], IN_PROGRESS: ['WO Created', 'gold'], COMPLETED: ['Completed', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const MTKIND = { DAMAGE: 'Corrective Maintenance (kerusakan)', ROUTINE: 'Preventive Maintenance', FACILITY: 'Corrective Maintenance (fasilitas)', INSPECTION: 'Inspection' };
  /* biaya per WO (D12): suku cadang = jurnal pemakaian MRF; jasa = biaya terverifikasi Finance; total hanya bila terverifikasi */
  const mCost = (s, w) => {
    if (!w) return null;
    const pc = S.woPartCost(s, w);
    const ok = ['VERIFIED', 'NO_COST'].includes(w.costStatus);
    return { part: (w.parts || []).length ? (pc.known ? pc.value : null) : 0, svc: ok ? w.serviceCost || 0 : null, est: S.woEstimate(s, w), total: ok ? (w.serviceCost || 0) + pc.value : null, ok };
  };
  const SCH = { SCHEDULED: ['Scheduled', 'ok'], UPCOMING: ['Upcoming Maintenance', 'warn'], DUE: ['Due Today', 'gold'], OVERDUE: ['Overdue Maintenance', 'bad'], NONE: ['Not Scheduled', ''] };
  const WAR = { ACTIVE: ['Active', 'ok'], SOON: ['Expiring Soon', 'warn'], EXPIRED: ['Expired', 'bad'], NA: ['Not Available', ''] };
  const CAT = { REG: 'Registration', ACQ: 'Acquisition', AOP: 'Opname', ATR: 'Transfer', AADJ: 'Adjustment', MT: 'Maintenance', FIN: 'Financial' };
  const dash = '<span class="muted nv54-na">—</span>';
  const NA = (t) => `<span class="muted nv54-na" ${t ? `title="${esc(t)}"` : ''}>Not available</span>`;
  const BLK = (t) => `<span class="badge nv54-blk" title="${esc(t)}">BLOCKED</span>`;
  const bdg = (m, k, cls) => { const x = m[k] || [k, '']; return `<span class="badge ${x[1]} ${cls || ''}" data-st="${esc(k)}">${esc(x[0])}</span>`; };
  const dd = (v) => (v ? U.date(v) : dash);
  const dt = (v) => (v ? U.datetime(v) : dash);
  const who = (s, id) => (id ? esc(id === 'SYSTEM' ? 'Sistem' : S.userName(s, id)) : dash);
  const rp = (v) => U.rp(v);
  const days = (a, b) => Math.round((Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 864e5);
  const buName = (s, org) => { const b = S.buOf(s, org); return b ? S.orgName(s, b) : '—'; };
  const outName = (s, org) => (S.isOutlet(s, org) ? S.orgName(s, org) : `${S.orgName(s, org)} (non-outlet)`);
  const condC = (c) => { const k = S.condCat(c); return `<span class="badge ${{ GOOD: 'ok', FAIR: 'warn', DAMAGED: 'bad', NI: '' }[k] || ''}" title="${esc(c || 'Belum diperiksa')}">${esc(k ? ACC.COND[k] : c)}</span>`; };
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    if (!d) return false;
    const t = String(s.meta.demoDate).slice(0, 7);
    const [y, m] = t.split('-').map(Number);
    const ym = (k) => new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7);
    const x = String(d).slice(0, 7);
    if (per === 'MTD') return x === t;
    if (per === 'PREV') return x === ym(1);
    if (per === 'L3M') return x >= ym(2) && x <= t;
    if (per === 'YTD') return x.slice(0, 4) === t.slice(0, 4) && x <= t;
    return true;
  };
  const sel = (id, ch, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="${ch}">${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const perSel = (id, ch, cur, label) => sel(id, ch, label || 'Periode', null, Object.entries(PERIODS), cur);
  const kv = (rows, id) => `<dl class="kv nv54-kv" ${id ? `id="${id}"` : ''}>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const canNav = (ctx, nv) => HAWK.canSee(ctx.role, nv);
  const navBtn = (ctx, nv, label, qq, id) => (canNav(ctx, nv) ? `<button class="btn sm ghost" ${id ? `id="${id}"` : ''} data-nav="${nv}" data-q='${q(qq)}'>${esc(label)}</button>` : `<button class="btn sm ghost" ${id ? `id="${id}"` : ''} disabled title="Role ini tidak memiliki akses NV-${nv}">${esc(label)}</button>`);
  /* NV-53 working pages hanya untuk ASSET (Supervisor = proxy outlet); role lain membuka detail read-only di NV-54 */
  const n53 = (ctx) => ctx.role === 'ASSET';

  /* ---------- model (read-only derivations) ---------- */
  const assetsIn = (ctx) => ctx.s.assets.filter((a) => ctx.inScope(a.org));
  const capJ = (s, a) => N53.capJournal(s, a);
  /* ASSET-AUDIT-001: aset migrasi tidak punya jurnal kapitalisasi per aset — tautkan ke baris saldo awal NV-56 (bukan 'Not available') */
  const migRef = (ctx, a) => {
    if (!(a.fin && a.fin.model === 'MIGRATION')) return NA('Tidak tercatat');
    const ref = 'OPEN-' + a.id;
    const link = canNav(ctx, 56) ? `<button class="link mono small" data-nav="56" data-q='${q({ tab: 'HIS', asset: a.id })}' id="nv54-migref">${esc(ref)}</button>` : `<span class="mono small">${esc(ref)}</span>`;
    return `<span class="badge info nv54-mig">Saldo awal migrasi</span> ${link} <span class="tiny muted">per ${dd(a.fin.cutoff || S.AFC.CUTOFF)} — tanpa jurnal kapitalisasi per aset${a.source ? `; sumber perolehan tercatat ${esc(a.source)} (tanpa jurnal)` : ''}</span>`;
  };
  const capitalized = (a) => a.status !== 'REGISTERED' && a.cost > 0 && a.life > 0 && a.acquired;
  const warranty = (s, a) => {
    if (!a.warranty) return { k: 'NA' };
    const left = days(a.warranty, s.meta.demoDate);
    return { k: left < 0 ? 'EXPIRED' : left <= WARRANTY_SOON_DAYS ? 'SOON' : 'ACTIVE', left };
  };
  const trs = (s, a) => (s.assetTransfers || []).filter((t) => t.asset === a.id);
  const adjs = (s, a) => (s.assetAdjustments || []).filter((d) => d.asset === a.id);
  const aopLines = (s, a) => (s.assetOpnames || []).flatMap((o) => o.lines.map((l, i) => ({ o, l, i })).filter((x) => !x.l.unreg && x.l.asset === a.id));
  const mts = (s, a) => (s.maintenance || []).filter((m) => m.asset === a.id);
  const woOf = (s, m) => (m.wo ? (s.workOrders || []).find((w) => w.id === m.wo) : null);
  const wos = (s, a) => (s.workOrders || []).filter((w) => w.asset === a.id);
  const openWo = (s, a) => wos(s, a).find((w) => S.MNT.WO_ACTIVE.includes(w.status));
  const lastWo = (s, a) => wos(s, a).filter((w) => w.status === 'COMPLETED' && w.completedAt).sort((x, y) => (x.completedAt < y.completedAt ? 1 : -1))[0];
  const woStart = (w) => (w && w.history && w.history[0] ? w.history[0].ts : null);
  function schedule(s, a) {
    const next = a.status === 'ACTIVE' ? S.nextService(a, s) : null;
    if (!next) return { k: 'NONE', next: null, rem: null };
    const rem = days(next, s.meta.demoDate);
    const k = rem < 0 ? 'OVERDUE' : rem === 0 ? 'DUE' : S.serviceState(s, a) === 'UPCOMING' ? 'UPCOMING' : 'SCHEDULED';
    return { k, next, rem };
  }
  /* depresiasi — NV-56 (NV56-001 D11): saldo awal migrasi + baris batch (POSTED = terposting + jurnal; batch belum diposting = Scheduled)
     + periode berikutnya yang belum di-generate (Scheduled). Akumulasi terposting dan jadwal ditampilkan terpisah. */
  const POSTLBL = { POSTED: 'Posted', SCHEDULED: 'Scheduled (not posted)', OPENING: 'Opening balance (migrasi, dihitung — belum diverifikasi Accounting)' };
  function depRows(s, a) {
    if (!capitalized(a)) return [];
    const b = S.afcBasis(s, a);
    if (!b) return [];
    const out = [];
    if (b.model === 'MIGRATION' && b.opening > 0) out.push({ period: S.ym(S.AFC.CUTOFF), at: S.AFC.CUTOFF, open: a.cost, exp: b.opening, acc: b.opening, close: a.cost - b.opening, post: 'OPENING', journal: null, batch: null, note: 'Saldo awal per ' + S.AFC.CUTOFF });
    S.afcLines(s, a.id).filter((l) => !['RETURNED', 'CANCELLED'].includes(l.batch.status)).forEach((l) =>
      out.push({ period: l.batch.period, at: S.ymEnd(l.batch.period), open: l.opening, exp: l.amount, acc: l.accAfter, close: l.closing, post: l.batch.status === 'POSTED' ? 'POSTED' : 'SCHEDULED', journal: l.batch.status === 'POSTED' ? l.batch.journal : null, batch: l.batch.id, ref: l.ref, note: l.batch.status === 'POSTED' ? '' : 'Batch ' + l.batch.status }));
    if (a.status !== 'DISPOSED') {
      const cur = S.ym(s.meta.demoDate);
      const last = out.filter((r) => r.post !== 'OPENING').map((r) => r.period).sort().pop();
      const next = last ? S.ymAdd(last, 1) : b.depStart;
      if (next <= cur) { const d = S.afcDepFor(s, a, next); if (!d.ex) out.push({ period: next, at: S.ymEnd(next), open: d.opening, exp: d.amount, acc: d.accBefore + d.amount, close: d.closing, post: 'SCHEDULED', journal: null, batch: null, note: 'Belum di-generate' }); }
    }
    return out.sort((x, y) => (x.period < y.period ? 1 : x.period > y.period ? -1 : 0));
  }
  const depStatus = (s, a) => (a.status === 'DISPOSED' ? 'Disposed' : !capitalized(a) ? 'Not capitalized' : S.afcFully(s, a) ? 'Fully depreciated' : S.afcLastPosted(s, a) ? `Active (diposting s/d ${S.afcLastPosted(s, a)})` : 'Active (belum ada batch terposting)');
  /* ---------- lifecycle events (D17) ---------- */
  function events(s, a) {
    const ev = [];
    const add = (o) => ev.push(Object.assign({ status: 'Done' }, o));
    const docIds = new Set([...trs(s, a).map((t) => t.id), ...adjs(s, a).map((d) => d.id), ...wos(s, a).map((w) => w.id)]);
    (a.history || []).forEach((h, i) => {
      if (h.ref && docIds.has(h.ref)) return; // sudah diwakili event dokumen sumbernya (dedupe D17)
      const e = h.event || h.action || '';
      const cat = /Registrasi/.test(e) ? 'REG' : /Edit master/.test(e) ? 'REG' : /Kapitalisasi|dilengkapi|Stage 2/.test(e) ? 'ACQ' : /disposal/i.test(e) ? 'FIN' : /Perbaikan|servis/i.test(e) ? 'MT' : 'REG';
      const name = /Registrasi/.test(e) ? 'Asset Registered' : /Edit master/.test(e) ? 'Asset Master Updated' : /Kapitalisasi/.test(e) ? 'Asset Capitalized' : /dilengkapi/.test(e) ? 'Asset Received (informasi aktual dilengkapi)' : /Usulan disposal/.test(e) ? 'Disposal Proposed' : /Disposal disetujui/.test(e) ? 'Asset Disposed' : 'Asset Event';
      add({ key: 'H:' + i + ':' + h.ts, ts: h.ts, cat, name, ref: h.ref || '', desc: e, by: h.by });
    });
    trs(s, a).forEach((t) => (t.events || []).forEach((x, i) => {
      const nm = { CREATED: 'Asset Transfer Created', SUBMITTED: 'Asset Transfer Submitted', APPROVED: 'Asset Transfer Approved', RETURNED: 'Asset Transfer Returned', REJECTED: 'Asset Transfer Rejected', CANCELLED: 'Asset Transfer Cancelled', TRANSFER_OUT: 'Transfer Out Confirmed', RECEIVED: 'Transfer Received', LOCATION_UPDATED: 'Asset Transfer Completed — Location Updated' }[x.a] || x.a;
      add({ key: t.id + ':' + x.a + ':' + i, ts: x.ts, cat: 'ATR', name: nm, ref: t.id, desc: `${S.orgName(s, t.fromOrg)} › ${t.fromLocation} → ${S.orgName(s, t.toOrg)} › ${t.toLocation}${x.note ? ' · ' + x.note : ''}`, by: x.by });
    }));
    aopLines(s, a).forEach(({ o, l }) => (o.history || []).filter((h) => ['START', 'SUBMIT', 'REVIEW', 'FINALIZE'].includes(h.action)).forEach((h, i) => {
      const f = S.aopFindings(l).map((k) => ACC.FINDINGS[k]).join(', ');
      add({ key: o.id + ':' + h.action + ':' + i, ts: h.ts, cat: 'AOP', name: { START: 'Asset Opname Started (baseline)', SUBMIT: 'Asset Opname Submitted', REVIEW: 'Asset Opname Reviewed', FINALIZE: 'Asset Opname Completed' }[h.action], ref: o.id, desc: h.action === 'START' ? 'Baseline register diambil' : f ? 'Temuan: ' + f : 'Belum diperiksa', by: h.by });
    }));
    adjs(s, a).forEach((d) => {
      if (d.approvedAt) add({ key: d.id + ':APPROVED', ts: d.approvedAt, cat: 'AADJ', name: 'Asset Adjustment Approved', ref: d.id, desc: ACC.ADJ_TYPES[d.type], by: d.approvedBy });
      if (d.appliedAt) add({ key: d.id + ':APPLIED', ts: d.appliedAt, cat: 'AADJ', name: d.type === 'LOCATION' ? 'Location Correction Applied' : 'Asset Adjustment Applied', ref: d.id, desc: `${ACC.ADJ_TYPES[d.type]}: ${N53.valTxt(d.type, d.before)} → ${N53.valTxt(d.type, d.after)}`, by: d.appliedBy });
    });
    mts(s, a).forEach((m) => {
      add({ key: m.id + ':CREATE', ts: m.date, cat: 'MT', name: 'Maintenance Request Created', ref: m.id, desc: m.issue, by: m.reporter });
      const w = woOf(s, m);
      if (w && w.status === 'COMPLETED' && w.completedAt) add({ key: w.id + ':DONE', ts: w.completedAt, cat: 'MT', name: 'Maintenance Completed', ref: w.id, desc: w.notes || '', by: (w.history || []).filter((h) => h.action === 'COMPLETE').map((h) => h.by)[0] || null });
    });
    (s.journals || []).filter((j) => j.source === a.id || (j.kind === 'MAINTENANCE_EXPENSE' && wos(s, a).some((w) => w.id === j.source))).forEach((j) => {
      add({ key: j.id, ts: j.ts, cat: 'FIN', name: { CAPITALIZATION: 'Capitalization Journal Posted', DISPOSAL: 'Disposal Journal Posted', MAINTENANCE_EXPENSE: 'Maintenance Expense Posted' }[j.kind] || j.kind, ref: j.id, desc: j.memo || j.kind, by: j.by || null, status: j.status || 'POSTED' });
    });
    const seen = new Set();
    return ev.filter((e) => (seen.has(e.key) ? false : seen.add(e.key))).sort((x, y) => (x.ts === y.ts ? (x.key < y.key ? 1 : -1) : x.ts < y.ts ? 1 : -1));
  }

  /* ---------- selection ---------- */
  function pickList(ctx) {
    const { s, L } = ctx;
    const qq = String(L.qs || '').trim().toLowerCase();
    return assetsIn(ctx).filter((a) => (!L.bu || S.buOf(s, a.org) === L.bu) && (!L.br || a.org === L.br) && (!L.cat || a.cat === L.cat) && (!qq || [a.id, a.name, a.serial, a.barcode].some((v) => String(v || '').toLowerCase().includes(qq))));
  }
  function resetAssetState(L) { ['l_per', 'l_st', 'o_per', 'o_st', 'd_per', 'd_st', 'm_per', 'm_st', 'f_per', 'f_post', 'ev_cat', 'f_all'].forEach((k) => delete L[k]); }

  /* ---------- header & filters ---------- */
  function selector(ctx, list, a) {
    const { s, L } = ctx;
    const all = assetsIn(ctx);
    const bus = U.uniq(all.map((x) => S.buOf(s, x.org)).filter(Boolean)).map((b) => [b, S.orgName(s, b)]);
    const outs = U.uniq(all.filter((x) => !L.bu || S.buOf(s, x.org) === L.bu).map((x) => x.org)).map((o) => [o, outName(s, o)]);
    const cats = U.uniq(all.map((x) => x.cat)).sort().map((c) => [c, c]);
    return `<div class="card nv40-filter nv54-filter"><div class="nv40-fgrid nv54-fgrid">${sel('nv54-bu', 'fBu', 'Business Unit', 'Semua Business Unit', bus, L.bu)}${sel('nv54-br', 'fBr', 'Outlet', 'Semua outlet', outs, L.br)}${sel('nv54-cat', 'fCat', 'Asset Category', 'Semua kategori', cats, L.cat)}</div>
      <div class="nv54-pick"><input class="inp" id="nv54-q" type="search" value="${esc(L.qs || '')}" placeholder="Cari nama aset, kode, barcode atau serial number..." aria-label="Cari aset" data-ch="fQ">
      <select class="inp" id="nv54-asset" data-ch="pick" aria-label="Pilih aset">${list.length ? '' : '<option value="">Tidak ada aset yang cocok</option>'}${list.map((x) => `<option value="${esc(x.id)}" ${a && x.id === a.id ? 'selected' : ''}>${esc(x.id)} · ${esc(x.name)}</option>`).join('')}</select>
      <button class="btn sm ghost" data-a="fReset" id="nv54-reset">↺ Reset Filter</button></div>
      <p class="tiny muted">Pencarian: nama, kode, serial number, barcode — ${list.length} aset cocok.</p></div>`;
  }
  function header(ctx, a) {
    const { s } = ctx;
    const ph = (a.photos || [])[0];
    const cap = capitalized(a);
    const d = S.depreciation(s, a);
    return `<div class="card nv54-head" id="nv54-head" data-rec="${esc(a.id)}"><div class="nv54-hph">${ph ? `<img src="${ph}" alt="Foto ${esc(a.name)}">` : `<span class="nv54-noph">${ui.icon('asset', 28)}<span class="tiny muted">Tidak ada foto</span></span>`}</div>
      <div class="nv54-hmain"><div class="row"><b class="mono">${esc(a.id)}</b>${N53 ? bdg(N53.ASTATUS, a.status) : ''}${condC(a.condition)}${bdg(N53.ACQ, N53.acqStatus(s, a))}</div><h3>${esc(a.name)}</h3>
        <div class="tiny muted">${esc(buName(s, a.org))} · ${esc(outName(s, a.org))} · ${esc(a.location || (a.plannedLocation ? 'Rencana: ' + a.plannedLocation : '—'))}</div></div>
      <div class="nv54-hval"><div><span class="tiny muted">Acquisition Value</span><b id="nv54-h-cost">${cap ? rp(a.cost) : NA('Belum dikapitalisasi')}</b></div><div><span class="tiny muted">Net Book Value</span><b id="nv54-h-nbv">${cap ? rp(a.status === 'DISPOSED' ? 0 : d.book) : NA('Belum dikapitalisasi')}</b></div>
        <button class="btn sm" data-a="life" id="nv54-life">${ui.icon('clock', 15)} View Lifecycle</button></div></div>`;
  }

  /* ---------- TAB 1 — Asset Information ---------- */
  function infoTab(ctx, a) {
    const { s } = ctx;
    const w = warranty(s, a);
    const cj = capJ(s, a);
    const reg = a.status === 'REGISTERED';
    const regEv = (a.history || []).slice().reverse().find((h) => /Registrasi/.test(h.event || ''));
    // NV54-INTEGRATION-001: status + alasan tampil (bukan hanya tooltip). NOT AVAILABLE = data belum ada / belum diisi; NOT APPLICABLE = tidak berlaku untuk jalur akuisisi ini.
    const why = (t) => (t ? ` <span class="tiny muted nv54-why">${esc(t)}</span>` : '');
    const NI = (t) => NA(t) + why(t);
    const NAP = (t) => `<span class="muted nv54-nap" ${t ? `title="${esc(t)}"` : ''}>Not applicable</span>` + why(t);
    const MST = 'Belum diisi — isi lewat NV-53 Edit master';
    const id = kv([['Asset Code', `<span class="mono">${esc(a.id)}</span>`], ['Barcode', a.barcode ? `<span class="mono" id="nv54-bc">${esc(a.barcode)}</span> <button class="btn sm ghost" data-a="bcPrint" data-p="${esc(a.id)}" id="nv54-bc-print">View / Print Barcode</button>` : `<span class="muted nv54-na" id="nv54-bc">Not Generated</span>${why(S.bcWhyNot(s, a) + ' — generate di NV-53 Asset Register')}`], ['Asset Name', esc(a.name)], ['Asset Category', esc(a.cat || '—')], ['Brand', a.brand ? esc(a.brand) : NI(MST)], ['Model', a.model ? esc(a.model) : NI(MST)], ['Serial Number', a.serial ? `<span class="mono">${esc(a.serial)}</span>` : NI(reg ? 'Diisi setelah barang diterima' : MST)], ['Specification', a.spec ? esc(a.spec) : NI(MST)], ['Quantity', String(S.assetQty(a))], ['Unit', esc(S.assetUnit(a))]], 'nv54-id');
    const loc = kv([['Business Unit', esc(buName(s, a.org))], ['Outlet', esc(outName(s, a.org))], ['Location / Room', reg ? `${NI('Belum ditempatkan')} <span class="tiny muted">Planned: ${esc(a.plannedLocation || '—')} (rencana, bukan penempatan fisik)</span>` : esc(a.location || '—')], ['Location status', reg ? '<span class="badge info">Planned</span>' : '<span class="badge ok">Confirmed (Asset Master)</span>'], ['Asset Condition', condC(a.condition)], ['Asset Status', bdg(N53.ASTATUS, a.status)], ['Transfer Status', (() => { const t = S.accOpenTransfer(s, a.id); return t ? `${bdg(N53.TRST, t.status)} <button class="link mono small" data-nav="53" data-q='${q({ tab: 'ATR', id: t.id, r: String(Date.now()) })}' id="nv54-tr-ref">${esc(t.id)}</button> <span class="tiny muted">${esc(S.orgName(s, t.fromOrg))} → ${esc(S.orgName(s, t.toOrg))}${t.status === 'IN_TRANSIT' ? ' · menunggu konfirmasi penerimaan' : ''}</span>` : '<span class="muted small">Tidak ada transfer aktif</span>'; })()]], 'nv54-loc');
    const acq = kv([['Registration Date', a.regDate ? dd(a.regDate) : regEv ? dd(regEv.ts) : NI('Aset existing / migrasi — tanggal registrasi tidak tercatat')], ['Acquisition Date', cap(a) ? dd(a.acquired) : NI('Belum dikapitalisasi')], ['Acquisition Status', bdg(N53.ACQ, N53.acqStatus(s, a))], ['Vendor', (() => { const v = S.assetVendor(s, a); return v ? esc(v.name) + (v.master ? '' : ' <span class="tiny muted">(di luar Supplier Master)</span>') : NI('Vendor belum diisi'); })()], ...(() => { const k = S.assetAcq(s, a) || {}; const why0 = reg ? 'Belum ditautkan (NV-53 Acquisition Tracking)' : a.registeredAt ? 'Tidak ditautkan sebelum kapitalisasi' : 'Data akuisisi sebelum sistem (aset existing / migrasi)'; if (k.project && !k.po) { const np = NAP('Akuisisi proyek tanpa PO — PR/PO/GRN/Bill tidak berlaku (lihat sumber proyek)'); return [['PR Reference', np], ['PO Reference', np], ['Receiving Reference', np], ['Bill Reference', np]]; } return [['PR Reference', k.pr ? ui.id(k.pr) : NI(k.po ? 'PO tanpa PR tertaut' : why0)], ['PO Reference', k.po ? `${ui.id(k.po)} <span class="tiny muted">baris ${k.line + 1}</span>` : NI(why0)], ['Receiving Reference', k.grn ? ui.id(k.grn) : NI(k.po ? 'GRN belum ditautkan' : why0)], ['Bill Reference', k.bill ? ui.id(k.bill) : NI(k.po ? 'Bill belum ditautkan' : why0)]]; })(), ['Other acquisition source', a.source ? ui.id(a.source) : a.acq && a.acq.project ? `${ui.id(a.acq.project)} <span class="tiny muted">(tautan proyek NV-53)</span>` : dash], ['Capitalization Reference', cj ? ui.id(cj) : reg ? NI('Belum dikapitalisasi') : migRef(ctx, a)]], 'nv54-acq');
    const war = kv([['Warranty Start Date', a.warrantyStart ? dd(a.warrantyStart) : NI('Tidak tercatat — isi lewat NV-53 Edit master')], ['Warranty Expiry Date', a.warranty ? dd(a.warranty) : NI('Tidak tercatat — isi lewat NV-53 Edit master')], ['Warranty Provider', a.warrantyProvider ? esc(a.warrantyProvider) : NI('Tidak tercatat — isi lewat NV-53 Edit master')], ['Warranty Status', `${bdg(WAR, w.k, 'nv54-war')}${w.k !== 'NA' ? ` <span class="tiny muted">${w.left < 0 ? Math.abs(w.left) + ' hari lalu' : w.left + ' hari lagi'}</span>` : ' <span class="tiny muted">informasi garansi tidak tersedia — bukan berarti tanpa garansi</span>'}`], ['Warranty Notes', a.warrantyNotes ? esc(a.warrantyNotes) : NI('Tidak tercatat — isi lewat NV-53 Edit master')]], 'nv54-war-kv');
    const docs = `<div class="nv54-docs" id="nv54-docs"><div><b class="small">Asset Photo</b><div>${(a.photos || []).length ? `<span class="nv53-thumbs">${a.photos.map((p, i) => `<img src="${p}" alt="Foto ${i + 1}" class="nv53-thumb">`).join('')}</span>` : NI('Belum ada foto')}</div></div></div>${N53 && N53.docBlock ? N53.docBlock(ctx, a, false) : ''}<p class="tiny muted">Lihat saja — upload / hapus dokumen lewat NV-53 (Acquisition Detail).</p>`;
    const acts = `<div class="row nv54-acts">${n53(ctx) ? `<button class="btn sm ghost" data-a="acq" data-p="${esc(a.id)}" id="nv54-acqd">Acquisition Detail</button>` : `<button class="btn sm ghost" data-a="acq" data-p="${esc(a.id)}" id="nv54-acqd">Acquisition Detail</button>`}${n53(ctx) && a.status !== 'DISPOSED' ? `<button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'REG', id: a.id, r: String(Date.now()) })}' id="nv54-edit">Edit Asset Master (NV-53)</button>` : ''}</div>`;
    return `<div class="grid g2 nv54-grid"><div class="card"><h3>Asset Identity</h3>${id}</div><div class="card"><h3>Location Information</h3>${loc}</div><div class="card"><h3>Acquisition Information</h3>${acq}${acts}</div><div class="card"><h3>Warranty Information</h3>${war}<h3 style="margin-top:12px">Supporting Documents</h3>${docs}</div></div>${expBar(1)}`; // NV54-INTEGRATION-001: tombol export tab Asset Information (kode export sudah ada, tombol belum tampil)
  }
  const cap = capitalized;

  /* ---------- TAB 2 — Location History ---------- */
  function locTab(ctx, a) {
    const { s, L } = ctx;
    const TR = N53.TRST;
    const all = trs(s, a);
    const rows = all.filter((t) => inPeriod(s, L.l_per, t.date) && (!L.l_st || t.status === L.l_st));
    const last = all.filter((t) => t.status === 'COMPLETED').sort((x, y) => ((x.inAt || '') < (y.inAt || '') ? 1 : -1))[0];
    const cur = all.find((t) => ['PENDING_APPROVAL', 'APPROVED', 'IN_TRANSIT', 'RECEIVED'].includes(t.status));
    const top = kv([['Current Business Unit', esc(buName(s, a.org))], ['Current Outlet', esc(outName(s, a.org))], ['Current Location / Room', a.status === 'REGISTERED' ? NA('Belum ditempatkan — Planned: ' + (a.plannedLocation || '—')) : esc(a.location || '—')], ['Latest Confirmed Movement', last ? `${ui.id(last.id)} · ${dt(last.inAt)}` : NA('Belum ada transfer selesai')], ['Current Transfer Status', cur ? `${ui.id(cur.id)} ${bdg(TR, cur.status)}${cur.status === 'IN_TRANSIT' ? ' <span class="tiny muted">tujuan belum terkonfirmasi — lokasi master tetap asal</span>' : ''}` : dash]], 'nv54-curloc');
    const t = ui.table([
      { h: 'Transfer Reference', f: (x) => `<span class="mono small">${esc(x.id)}</span>` }, { h: 'Transfer Date', f: (x) => dd(x.date) },
      { h: 'From Business Unit', f: (x) => esc(buName(s, x.fromOrg)) }, { h: 'From Outlet', f: (x) => esc(outName(s, x.fromOrg)) }, { h: 'From Location', f: (x) => esc(x.fromLocation) },
      { h: 'To Business Unit', f: (x) => esc(buName(s, x.toOrg)) }, { h: 'To Outlet', f: (x) => esc(outName(s, x.toOrg)) }, { h: 'To Location', f: (x) => `${esc(x.toLocation)}${['RECEIVED', 'COMPLETED'].includes(x.status) ? '' : ' <span class="tiny muted">(belum dikonfirmasi)</span>'}` },
      { h: 'Quantity', f: (x) => `${x.qty} ${esc(x.unit || '')}` }, { h: 'Transfer Reason', f: (x) => esc(x.reason) }, { h: 'Transfer Status', f: (x) => bdg(TR, x.status) },
      { h: 'Aksi', f: (x) => `<button class="btn sm ghost nv54-trd" data-a="trView" data-p="${esc(x.id)}">View Transfer Detail</button>` },
    ], rows, { empty: all.length ? 'Tidak ada transfer pada filter ini.' : 'Belum ada Asset Transfer untuk aset ini (dibuat di NV-53).' });
    /* event lokasi: penempatan awal, transfer selesai, koreksi lokasi — dibedakan (D8) */
    const init = (a.history || []).slice().reverse().find((h) => /Registrasi|Kapitalisasi/.test(h.event || ''));
    const lev = [];
    if (init) lev.push({ ts: init.ts, type: 'Initial Asset Placement', ref: init.ref || '', desc: /Registrasi/.test(init.event) ? 'Registrasi — lokasi rencana: ' + (a.plannedLocation || a.location || '—') : 'Kapitalisasi — lokasi awal tercatat', by: init.by });
    all.filter((x) => x.status === 'COMPLETED').forEach((x) => lev.push({ ts: x.inAt, type: 'Asset Transfer', ref: x.id, desc: `${S.orgName(s, x.fromOrg)} › ${x.fromLocation} → ${S.orgName(s, x.toOrg)} › ${x.toLocation}`, by: x.inBy }));
    adjs(s, a).filter((d) => d.type === 'LOCATION' && d.application === 'APPLIED').forEach((d) => lev.push({ ts: d.appliedAt, type: 'Location Correction', ref: d.id, desc: `${N53.valTxt(d.type, d.before)} → ${N53.valTxt(d.type, d.after)} (koreksi data, bukan perpindahan fisik)`, by: d.appliedBy }));
    lev.sort((x, y) => (x.ts < y.ts ? 1 : -1));
    const tl = `<div class="card"><h3>Location Timeline</h3>${lev.length ? `<ul class="tl nv54-ltl" id="nv54-ltl">${lev.map((e) => `<li data-type="${esc(e.type)}"><b>${esc(e.type)}</b>${e.ref ? ' ' + ui.id(e.ref) : ''}<div>${esc(e.desc)}</div><div class="t">${dt(e.ts)} · ${who(s, e.by)}</div></li>`).join('')}</ul>` : `<p class="small muted" id="nv54-ltl-empty">Tidak ada catatan penempatan awal / perpindahan (aset existing tanpa riwayat lokasi).</p>`}</div>`;
    const filt = `<div class="card nv40-filter nv54-hfilter"><div class="nv40-fgrid nv54-fgrid">${perSel('nv54-l-per', 'lPer', L.l_per, 'Periode (Transfer Date)')}${sel('nv54-l-st', 'lSt', 'Transfer Status', 'Semua status', Object.entries(TR).map(([k, v]) => [k, v[0]]), L.l_st)}</div></div>`;
    return `<div class="card">${top}</div>${filt}<div class="card nv54-tablecard" id="nv54-loc-t">${t}${expBar(rows.length)}</div>${tl}`;
  }

  /* ---------- TAB 3 — Opname & Adjustment ---------- */
  function oaTab(ctx, a) {
    const { s, L } = ctx;
    const OP = N53.OPST;
    const all = aopLines(s, a);
    const rows = all.filter(({ o }) => inPeriod(s, L.o_per, o.date) && (!L.o_st || o.status === L.o_st));
    const fnd = (l) => { const f = S.aopFindings(l); return f.length ? f.map((k) => `<span class="badge ${k === 'MATCH' ? 'ok' : 'warn'} nv54-fd" data-f="${k}">${esc(ACC.FINDINGS[k])}</span>`).join(' ') : '<span class="badge nv54-fd" data-f="NC">Not checked</span>'; };
    const base = (o, v, fmt) => (o.status === 'PLANNED' ? '<span class="tiny muted">baseline belum diambil</span>' : fmt(v));
    const ot = ui.table([
      { h: 'Opname Reference', f: ({ o }) => `<span class="mono small">${esc(o.id)}</span>` }, { h: 'Opname Date', f: ({ o }) => dd(o.date) }, { h: 'Outlet', f: ({ o }) => esc(outName(s, o.org)) },
      { h: 'Registered Location', f: ({ o, l }) => base(o, l.regLocation, esc) }, { h: 'Actual Location', f: ({ l }) => (S.aopChecked(l) ? esc(l.actLocation || (l.physQty === 0 ? '—' : '')) : dash) },
      { h: 'Registered Qty', f: ({ o, l }) => base(o, l.regQty, String) }, { h: 'Physical Qty', f: ({ l }) => (l.physQty === null || l.physQty === undefined ? '<span class="tiny muted">belum dihitung</span>' : String(l.physQty)) + (l.recounts && l.recounts.length ? ` <span class="badge info" title="Hitung ulang">recount ×${l.recounts.length}</span>` : '') },
      { h: 'Registered Condition', f: ({ o, l }) => base(o, l.regCond, (v) => (v ? condC(v) : condC(''))) }, { h: 'Actual Condition', f: ({ l }) => (l.actCond ? condC(l.actCond) : dash) },
      { h: 'Finding', f: ({ l }) => fnd(l) }, { h: 'Status', f: ({ o, l }) => `${bdg(OP, o.status)}${l.disc ? ' ' + bdg(N53.DST, l.disc.status) : ''}` },
      { h: 'Aksi', f: ({ o, i }) => `<button class="btn sm ghost nv54-aopd" data-a="aopView" data-p="${esc(o.id)}#${i}">View Detail</button>` },
    ], rows, { empty: all.length ? 'Tidak ada Asset Opname pada filter ini.' : 'Belum ada Asset Opname yang mencakup aset ini (dibuat di NV-53).' });
    const allD = adjs(s, a);
    const drows = allD.filter((d) => inPeriod(s, L.d_per, d.date) && (!L.d_st || d.type === L.d_st || d.application === L.d_st || d.status === L.d_st));
    const dtb = ui.table([
      { h: 'Adjustment Reference', f: (d) => `<span class="mono small">${esc(d.id)}</span>` }, { h: 'Adjustment Date', f: (d) => dd(d.date) }, { h: 'Ref. Asset Opname', f: (d) => (d.aopRef ? `<span class="mono small">${esc(d.aopRef)}</span>` : dash) },
      { h: 'Adjustment Type', f: (d) => esc(ACC.ADJ_TYPES[d.type]) }, { h: 'Before', f: (d) => esc(N53.valTxt(d.type, d.before)) }, { h: 'After', f: (d) => esc(N53.valTxt(d.type, d.after)) },
      { h: 'Reason', f: (d) => esc(d.reason) }, { h: 'Approved By', f: (d) => who(s, d.approvedBy) }, { h: 'Applied By', f: (d) => who(s, d.appliedBy) },
      { h: 'Application Status', f: (d) => `${bdg(N53.APPL, d.application, 'nv54-appl')} <span class="tiny muted">${esc((N53.APST[d.status] || [d.status])[0])}</span>` },
      { h: 'Aksi', f: (d) => `<button class="btn sm ghost nv54-adjd" data-a="adjView" data-p="${esc(d.id)}">View Detail</button>` },
    ], drows, { empty: allD.length ? 'Tidak ada Asset Adjustment pada filter ini.' : 'Belum ada Asset Adjustment untuk aset ini (dibuat di NV-53).' });
    const of = `<div class="nv40-fgrid nv54-fgrid">${perSel('nv54-o-per', 'oPer', L.o_per, 'Periode (Opname Date)')}${sel('nv54-o-st', 'oSt', 'Opname Status', 'Semua status', Object.entries(OP).map(([k, v]) => [k, v[0]]), L.o_st)}</div>`;
    const df = `<div class="nv40-fgrid nv54-fgrid">${perSel('nv54-d-per', 'dPer', L.d_per, 'Periode (Adjustment Date)')}${sel('nv54-d-st', 'dSt', 'Status / Type', 'Semua', [...Object.entries(ACC.ADJ_TYPES), ['APPLIED', 'Applied'], ['NOT_APPLIED', 'Not Applied'], ['PENDING_APPROVAL', 'Pending Approval'], ['APPROVED', 'Approved']], L.d_st)}</div>`;
    return `<div class="card nv54-tablecard" id="nv54-aop-t"><h3>Asset Opname History</h3><div class="nv40-filter nv54-hfilter">${of}</div>${ot}<p class="tiny muted">Registered Location / Qty / Condition = baseline yang diambil saat opname dimulai (tidak diganti data master terkini). Aset yang belum diperiksa tampil "Not checked", bukan Not Found.</p></div>
      <div class="card nv54-tablecard" id="nv54-adj-t"><h3>Asset Adjustment History</h3><div class="nv40-filter nv54-hfilter">${df}</div>${dtb}<p class="tiny muted">Approval (Finance) dan penerapan (Asset PIC) dibedakan; Applied hanya setelah penerapan berhasil.</p>${expBar(rows.length + drows.length)}</div>`;
  }

  /* ---------- TAB 4 — Maintenance History ---------- */
  function mtTab(ctx, a) {
    const { s, L } = ctx;
    const all = mts(s, a);
    const rows = all.filter((m) => inPeriod(s, L.m_per, m.date) && (!L.m_st || m.status === L.m_st || m.kind === L.m_st));
    const done = rows.map((m) => woOf(s, m)).filter((w) => w && w.status === 'COMPLETED');
    const cost = U.sum(done, (w) => (mCost(s, w).total || 0));
    const pend = done.filter((w) => !mCost(s, w).ok).length;
    const cards = `<div class="nv40-cards nv54-cards" id="nv54-mcards">${[['Total Maintenance Requests', rows.length, 'dokumen request (MR)'], ['Completed Work Orders', done.length, 'WO selesai'], ['Total Maintenance Cost', rp(cost), `biaya aktual terverifikasi Finance (jasa + suku cadang)${pend ? ` · ${pend} WO menunggu verifikasi` : ''}`]].map(([l, v, u]) => `<div class="card nv40-card nv54-card"><span class="tiny muted">${esc(l)}</span><b class="nv40-cnum">${v}</b><span class="tiny muted">${esc(u)}</span></div>`).join('')}</div>`;
    const sc = schedule(s, a);
    const lw = lastWo(s, a);
    const ow = openWo(s, a);
    const w = warranty(s, a);
    /* NV55-001 D20: jadwal & reminder dibaca dari Maintenance Schedule NV-55 (bukan interval tunggal aset) */
    const msl = S.msOf(s, a.id);
    const msA = msl.filter((x) => x.status === 'ACTIVE');
    const lastDone = [...msl.map((x) => x.lastDone), lw ? String(lw.completedAt).slice(0, 10) : null].filter(Boolean).sort().pop() || (a.status !== 'REGISTERED' ? a.lastService : null);
    const N5 = HAWK.nv55 || {};
    const remSt = msA.length ? S.msRemStatus(s, msA.slice().sort((x, y) => (x.next < y.next ? -1 : 1))[0]) : msl.length ? 'INACTIVE' : null;
    const freq = (x) => `Setiap ${x.freq} ${x.unit === 'MONTHS' ? 'bulan' : 'hari'}`;
    const outletRole = ['STAFF', 'SUPERVISOR'].includes(ctx.role);
    const info = `<div class="card nv54-mi" id="nv54-mi"><h3>Maintenance Information</h3><div class="nv54-mgrid">
      <div><span class="tiny muted">Last Maintenance Date</span><b id="nv54-mi-last">${lastDone ? dd(lastDone) : NA('Belum ada')}</b><span class="tiny muted">${lw ? `WO selesai terakhir: ${ui.id(lw.id)} ${dd(lw.completedAt)}` : 'data servis lama (sebelum NV-55)'}</span></div>
      <div><span class="tiny muted">Maintenance Frequency</span><b id="nv54-mi-freq">${msA.length ? esc(msA.map(freq).join(' · ')) : NA('Tidak ada jadwal aktif')}</b><span class="tiny muted">${msl.length} jadwal maintenance (${msA.length} aktif)</span></div>
      <div><span class="tiny muted">Next Maintenance Date</span><b id="nv54-mi-next">${sc.next ? dd(sc.next) : NA('Tidak terjadwal')}</b><span class="tiny muted">jadwal aktif paling awal</span></div>
      <div><span class="tiny muted">Remaining Days</span><b id="nv54-mi-rem">${sc.rem === null ? NA('Tidak terjadwal') : sc.rem < 0 ? `${Math.abs(sc.rem)} hari terlambat` : sc.rem === 0 ? 'Hari ini' : `${sc.rem} hari`}</b><span class="tiny muted">vs tanggal bisnis ${dd(s.meta.demoDate)}</span></div>
      <div><span class="tiny muted">Maintenance Status</span><b>${bdg(SCH, sc.k, 'nv54-sch')}</b><span class="tiny muted">Eksekusi: ${ow ? `${N5.WOST ? `<span class="badge ${N5.WOST[ow.status][1]}">${esc(N5.WOST[ow.status][0])}</span>` : esc(ow.status)} ${ui.id(ow.id)}` : lw ? `Completed terakhir ${dd(lw.completedAt)}` : '—'}</span></div>
      <div><span class="tiny muted">Reminder Status</span><b id="nv54-mi-rem-st">${remSt && N5.REMST ? `<span class="badge ${N5.REMST[remSt][1]}">${esc(N5.REMST[remSt][0])}</span>` : '<span class="badge">Tidak ada jadwal</span>'}</b><span class="tiny muted">pengaturan reminder per jadwal di NV-55</span></div>
      <div><span class="tiny muted">Warranty Status</span><b>${bdg(WAR, w.k)}</b></div></div>
      ${msl.length ? `<div class="nv54-mslist" id="nv54-ms">${ui.table([
        { h: 'Schedule', f: (x) => `<span class="mono small">${esc(x.id)}</span>` }, { h: 'Maintenance Activity', f: (x) => esc(x.activity) }, { h: 'Frequency', f: (x) => esc(freq(x)) },
        { h: 'Next Maintenance Date', f: (x) => (x.status === 'ACTIVE' ? dd(x.next) : NA('Tidak aktif')) }, { h: 'Schedule Status', f: (x) => { const k = S.msState(s, x); return N5.SCHST && N5.SCHST[k] ? `<span class="badge ${N5.SCHST[k][1]}">${esc(N5.SCHST[k][0])}</span>` : esc(k); } },
        { h: 'Reminder', f: (x) => { const k = S.msRemStatus(s, x); return N5.REMST && N5.REMST[k] ? `<span class="badge ${N5.REMST[k][1]}">${esc(N5.REMST[k][0])}</span>` : esc(k); } },
      ], msl)}</div>` : ''}
      <div class="row nv54-acts">${navBtn(ctx, 55, 'View Maintenance Schedule (NV-55)', { tab: 'SCH', asset: a.id, r: String(Date.now()) }, 'nv54-sched')}${a.status === 'ACTIVE' && outletRole ? navBtn(ctx, 55, 'Laporkan kerusakan di NV-55', { asset: a.id, report: '1', r: String(Date.now()) }, 'nv54-report') : `<button class="btn sm ghost" id="nv54-report" disabled title="Laporan kerusakan dibuat oleh Outlet (Staff / Supervisor) di NV-55">Laporkan kerusakan di NV-55</button>`}<span class="tiny muted">Laporan kerusakan (corrective) dibuat oleh Outlet (Staff / Supervisor). Asset PIC membuat request preventive dari jadwal di NV-55.${canNav(ctx, 55) ? '' : ' Role ini tidak memiliki akses NV-55.'}</span></div></div>`;
    const t = ui.table([
      { h: 'Maintenance Request Reference', f: (m) => `<span class="mono small">${esc(m.id)}</span>` }, { h: 'Work Order Reference', f: (m) => (m.wo ? `<span class="mono small">${esc(m.wo)}</span>` : dash) },
      { h: 'Request Date', f: (m) => dd(m.date) }, { h: 'Maintenance Type', f: (m) => (m.kind ? esc(MTKIND[m.kind] || m.kind) : NA('Tidak tercatat')) }, { h: 'Problem Description', f: (m) => esc(m.issue) },
      { h: 'Reported By', f: (m) => who(s, m.reporter) }, { h: 'Technician / Vendor', f: (m) => { const w = woOf(s, m); return w ? esc(w.assignee) : dash; } },
      { h: 'Start Date', f: (m) => { const w = woOf(s, m); return w ? (woStart(w) ? dd(woStart(w)) : NA('Tidak tercatat')) : dash; } }, { h: 'Completed Date', f: (m) => { const w = woOf(s, m); return w && w.completedAt ? dd(w.completedAt) : dash; } },
      { h: 'Spare Part Cost', f: (m) => { const c = mCost(s, woOf(s, m)); return !c ? dash : c.part === null ? NA('Pending') : rp(c.part); } },
      { h: 'Service Cost', f: (m) => { const c = mCost(s, woOf(s, m)); return !c ? dash : c.svc !== null ? rp(c.svc) : `<span class="muted">Pending${c.est ? ` · estimasi ${rp(c.est)}` : ''}</span>`; } },
      { h: 'Total Maintenance Cost', f: (m) => { const c = mCost(s, woOf(s, m)); return !c ? dash : c.total !== null ? `<b>${rp(c.total)}</b>` : NA('Pending verifikasi'); } },
      { h: 'Status', f: (m) => bdg(MTST, m.status) },
      { h: 'Aksi', f: (m) => `<button class="btn sm ghost nv54-mtd" data-a="mtView" data-p="${esc(m.id)}">View</button>` },
    ], rows, { empty: all.length ? 'Tidak ada maintenance pada filter ini.' : 'Belum ada Maintenance Request untuk aset ini.' });
    const filt = `<div class="card nv40-filter nv54-hfilter"><div class="nv40-fgrid nv54-fgrid">${perSel('nv54-m-per', 'mPer', L.m_per, 'Periode (Request Date)')}${sel('nv54-m-st', 'mSt', 'Status / Maintenance Type', 'Semua', [...Object.entries(MTST).map(([k, v]) => [k, v[0]]), ...Object.entries(MTKIND)], L.m_st)}</div><p class="tiny muted">Filter riwayat tidak mengubah informasi jadwal di atas.</p></div>`;
    return `${info}${filt}${cards}<div class="card nv54-tablecard" id="nv54-mt-t">${t}<p class="tiny muted">Spare Part Cost = nilai jurnal pemakaian MRF yang terhubung ke WO (tidak dijurnal ulang). Service Cost = biaya jasa yang diverifikasi Finance di NV-55; sebelum verifikasi tampil Pending (estimasi bukan biaya aktual).</p>${expBar(rows.length)}</div>`;
  }

  /* ---------- TAB 5 — Financial Information ---------- */
  function finTab(ctx, a) {
    const { s, L } = ctx;
    const c = capitalized(a);
    const bs = c ? S.afcBasis(s, a) : null;
    const acc = bs ? S.afcPostedAcc(s, a) : 0;
    const cj = capJ(s, a);
    const fin = a.fin || {};
    const dsp = (s.disposals || []).filter((x) => x.asset === a.id && x.status !== 'CANCELLED').sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')))[0] || null;
    const DSPL = { PENDING_VERIFICATION: 'Pending Verification', PENDING_REVIEW: 'Pending Financial Review', PENDING_APPROVAL: 'Pending Approval', APPROVED: 'Approved', COMPLETED: 'Completed', REJECTED: 'Rejected' };
    const v = (x) => (c ? rp(x) : NA('Belum dikapitalisasi'));
    const fully = bs && S.afcFully(s, a);
    const cards = `<div class="nv40-cards nv54-cards" id="nv54-fcards">${[['Acquisition Value', v(a.cost), 'nilai kapitalisasi'], ['Accumulated Depreciation', v(acc), 'terposting (saldo awal + batch POSTED)'], ['Net Book Value', c ? rp(a.status === 'DISPOSED' ? 0 : a.cost - acc) : NA('Belum dikapitalisasi'), 'cost − akumulasi terposting'], ['Monthly Depreciation', c ? (!fully && a.status !== 'DISPOSED' ? rp(bs.perPeriod) : rp(0) + ' <span class="tiny muted">(habis disusutkan)</span>') : NA('Belum dikapitalisasi'), '(cost − residu) / umur, garis lurus']].map(([l, x, h]) => `<div class="card nv40-card nv54-card"><span class="tiny muted">${esc(l)}</span><b class="nv40-cnum">${x}</b><span class="tiny muted">${esc(h)}</span></div>`).join('')}</div>`;
    const capRef = a.capRef ? `${ui.id(a.capRef)}${cj ? ' <span class="tiny muted">jurnal</span> ' + ui.id(cj) : ''}` : cj ? ui.id(cj) : c ? migRef(ctx, a) : NA('Belum dikapitalisasi');
    const det = kv([['Capitalization Reference', capRef], ['Capitalization Date', c ? dd(a.capitalizedAt || a.acquired) : NA()], ['Ready for Use Date', fin.readyForUse ? dd(fin.readyForUse) : NA(c ? 'Tidak tercatat (aset migrasi)' : 'Belum dikonfirmasi')], ['Depreciation Method', c ? esc(a.method || S.AFC.METHOD) : NA()], ['Useful Life', c ? `${a.life} bulan` : NA()], ['Residual Value', c ? rp(fin.residual || 0) + (fin.model === 'MIGRATION' ? ' <span class="tiny muted">(aset migrasi — residu 0)</span>' : '') : NA()], ['Depreciation Start', bs ? esc(bs.depStart) : NA()], ['Financial Asset Category', esc(a.cat || '—') + ' <span class="tiny muted">(akun ' + esc(S.AFC.ACC.ASSET) + ')</span>'], ['Depreciation Status', `<span id="nv54-dep-st">${esc(depStatus(s, a))}</span>`], ['Disposal Reference', dsp ? ui.id(dsp.id) + (dsp.journal ? ' <span class="tiny muted">jurnal</span> ' + ui.id(dsp.journal) : '') : dash], ['Disposal Status', a.status === 'DISPOSED' ? '<span class="badge bad">Disposed</span>' : dsp && DSPL[dsp.status] ? `<span class="badge warn">Pending Disposal · ${esc(DSPL[dsp.status])}</span>` : a.status === 'PENDING_DISPOSAL' ? '<span class="badge warn">Pending Disposal</span>' : dash]], 'nv54-fin');
    let chart = `<p class="small muted" id="nv54-chart-na">Proyeksi tidak tersedia — aset belum dikapitalisasi.</p>`;
    if (bs) {
      const rest = Math.max(0, Math.ceil((bs.depreciable - acc) / (bs.monthly || 1)));
      const from = S.afcLastPosted(s, a) ? S.ymAdd(S.afcLastPosted(s, a), 1) : bs.depStart;
      const step = Math.max(1, Math.ceil(rest / 6));
      const ks = []; for (let k = 0; k <= rest; k += step) ks.push(k); if (ks[ks.length - 1] !== rest) ks.push(rest);
      chart = `<div id="nv54-chart">${ui.line({ labels: ks.map((k) => S.ymAdd(from, k)), series: [{ name: 'Jadwal NBV (proyeksi dari saldo terposting)', color: '#b08d3c', dash: true, values: ks.map((k) => Math.round((a.cost - Math.min(bs.depreciable, acc + bs.monthly * k)) / 1e5) / 10) }], h: 170, fmt: (x) => U.num(x, 1) + ' jt' })}</div><p class="tiny muted">Proyeksi mulai ${esc(from)} dari akumulasi terposting ${rp(acc)}; sisa ${rest} bulan. Nilai residu ${rp(bs.residual)} tidak disusutkan. Proyeksi ≠ transaksi terposting.</p>`;
    }
    const all = depRows(s, a);
    const rows = all.filter((r) => inPeriod(s, L.f_per, r.at) && (!L.f_post || L.f_post === r.post));
    const shown = L.f_all ? rows : rows.slice(0, 12);
    const t = ui.table([
      { h: 'Period', f: (r) => `<span class="mono small">${esc(r.period)}</span>` }, { h: 'Opening Book Value', f: (r) => rp(r.open), num: true }, { h: 'Depreciation Expense', f: (r) => rp(r.exp), num: true },
      { h: 'Accumulated Depreciation', f: (r) => rp(r.acc), num: true }, { h: 'Other Financial Adjustment', f: () => dash }, { h: 'Closing Book Value', f: (r) => rp(r.close), num: true },
      { h: 'Journal Reference', f: (r) => (r.journal ? ui.id(r.journal) : r.batch ? `<span class="tiny muted">${esc(r.batch)}</span>` : dash) }, { h: 'Posting Status', f: (r) => `<span class="badge nv54-post ${r.post === 'POSTED' ? 'ok' : r.post === 'OPENING' ? '' : 'warn'}">${esc(POSTLBL[r.post])}</span>${r.note ? ` <span class="tiny muted">${esc(r.note)}</span>` : ''}` },
    ], shown, { empty: c ? 'Tidak ada periode pada filter ini.' : 'Belum dikapitalisasi — tidak ada jadwal penyusutan.' });
    const filt = `<div class="nv40-fgrid nv54-fgrid">${perSel('nv54-f-per', 'fPer', L.f_per, 'Periode')}${sel('nv54-f-post', 'fPost', 'Posting Status', 'Semua', [['SCHEDULED', 'Scheduled (not posted)'], ['POSTED', 'Posted'], ['OPENING', 'Opening balance (migrasi)']], L.f_post)}</div>`;
    return `${cards}<div class="grid g2 nv54-grid"><div class="card"><h3>Financial Details</h3>${det}<div class="row nv54-acts">${navBtn(ctx, 56, 'View Capitalization Detail (NV-56)', { sec: 'cap', id: a.id }, 'nv54-f-cap')}${navBtn(ctx, 56, 'View Disposal Detail (NV-56)', { sec: 'disp', id: a.id }, 'nv54-f-disp')}</div></div><div class="card"><h3>Asset Depreciation Projection</h3>${chart}</div></div>
      <div class="card nv54-tablecard" id="nv54-dep-t"><h3>Depreciation History</h3><div class="nv40-filter nv54-hfilter">${filt}</div>${t}${rows.length > 12 ? `<button class="link small" data-a="fAll" id="nv54-f-all">${L.f_all ? 'Tampilkan 12 periode terakhir' : `Tampilkan semua ${rows.length} periode`}</button>` : ''}<p class="tiny muted">Saldo awal migrasi (${esc(S.AFC.CUTOFF)}), batch depresiasi NV-56 (Posted = jurnal terposting; batch belum diposting = Scheduled) dan periode berikutnya yang belum di-generate. Terbaru di atas.</p>${expBar(rows.length)}</div>`;
  }

  const expBar = (n) => `<div class="row nv40-exp nv54-exp"><span class="tiny muted">Export mengikuti aset, tab &amp; filter aktif.</span><button class="btn sm" data-a="export" id="nv54-export" ${n ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;

  /* ---------- modals (read-only) ---------- */
  function lifeModal(ctx, a) {
    const { s, L } = ctx;
    const ev = events(s, a);
    const rows = ev.filter((e) => !L.ev_cat || e.cat === L.ev_cat);
    const sc = schedule(s, a);
    const cats = `<div class="nv54-evcat" role="tablist" id="nv54-evcat">${[['', 'All Events'], ...Object.entries(CAT)].map(([k, l]) => `<button class="chip-btn ${String(L.ev_cat || '') === k ? 'on' : ''}" data-a="evCat" data-v="${k}">${esc(l)} <span class="tiny">(${k ? ev.filter((e) => e.cat === k).length : ev.length})</span></button>`).join('')}</div>`;
    const body = `<div id="nv54-lifed" data-rec="${esc(a.id)}"><p class="small"><b class="mono">${esc(a.id)}</b> · ${esc(a.name)}</p>${cats}
      ${sc.next ? `<p class="small nv54-future"><span class="badge">Scheduled</span> Next maintenance ${dd(sc.next)} — jadwal mendatang, bukan event historis.</p>` : ''}
      ${rows.length ? `<ul class="tl nv54-tl" id="nv54-tl">${rows.map((e) => `<li data-cat="${e.cat}" data-key="${esc(e.key)}"><b>${esc(e.name)}</b> <span class="badge">${esc(CAT[e.cat])}</span>${e.ref ? ' ' + ui.id(e.ref) : ''}<div class="small">${esc(e.desc || '')}</div><div class="t">${dt(e.ts)} · ${who(s, e.by)} · ${esc(e.status)}</div></li>`).join('')}</ul>` : '<p class="small muted" id="nv54-tl-empty">Tidak ada event tercatat untuk kategori ini.</p>'}
      <p class="tiny muted">Hanya event dari catatan sumber (riwayat aset, NV-53, NV-55, jurnal). Event yang muncul di beberapa modul ditampilkan sekali; event berbeda pada dokumen yang sama tetap terpisah. Terbaru di atas.</p></div>`;
    ui.openModal('Asset Lifecycle Timeline · ' + esc(a.id), body);
  }
  function trModalRO(ctx, id) {
    const { s } = ctx;
    const t = (s.assetTransfers || []).find((x) => x.id === id);
    if (!t) return;
    const ev = (k) => (t.events || []).filter((x) => x.a === k).slice(-1)[0];
    const steps = [['Transfer Submitted', ev('SUBMITTED')], ['Transfer Approved', ev('APPROVED')], ['Transfer Out', ev('TRANSFER_OUT')], ['Transfer Received', ev('RECEIVED')], ['Location Updated', ev('LOCATION_UPDATED')]];
    const body = `<div id="nv54-trd" data-rec="${esc(t.id)}">${kv([['No. Asset Transfer', `<span class="mono">${esc(t.id)}</span>`], ['Transfer Date', dd(t.date)], ['Asset', `${esc(t.asset)} · ${t.qty} ${esc(t.unit || '')}`], ['From', `${esc(S.orgName(s, t.fromOrg))} › ${esc(t.fromLocation)}`], ['To', `${esc(S.orgName(s, t.toOrg))} › ${esc(t.toLocation)}`], ['Transfer Reason', esc(t.reason)], ['Created By', who(s, t.createdBy)], ['Approved By', who(s, t.approvedBy)], ['Confirmed Out By', who(s, t.outBy)], ['Received By', who(s, t.inBy)], ['Status', bdg(N53.TRST, t.status)]])}
      <h4>Transfer Journey</h4><ol class="nv54-journey">${steps.map(([l, e]) => `<li class="${e ? 'done' : ''}"><b>${esc(l)}</b><div class="tiny muted">${e ? `${dt(e.ts)} · ${who(s, e.by)}` : 'Belum terjadi'}</div></li>`).join('')}</ol>${t.updateError ? `<p class="small bad">${esc(t.updateError)}</p>` : ''}
      ${n53(ctx) ? `<button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'ATR', id: t.id, r: String(Date.now()) })}'>Buka di NV-53</button>` : ''}</div>`;
    ui.openModal('Asset Transfer · ' + esc(t.id) + ' (read-only)', body);
  }
  function aopModalRO(ctx, key) {
    const { s } = ctx;
    const [id, li] = key.split('#');
    const o = (s.assetOpnames || []).find((x) => x.id === id);
    if (!o) return;
    const l = o.lines[+li];
    const orig = l.recounts && l.recounts.length ? l.recounts[0].prev : null;
    const d = l.disc;
    const body = `<div id="nv54-aopd" data-rec="${esc(o.id)}">${kv([['Opname', `<span class="mono">${esc(o.id)}</span> · ${dd(o.date)} · ${esc(outName(s, o.org))}`], ['Status', bdg(N53.OPST, o.status)], ['Baseline (registered)', o.status === 'PLANNED' ? 'Belum diambil' : `${esc(l.regLocation || '—')} · qty ${l.regQty} · ${esc(l.regCond || 'Not Inspected')}`], ['Hasil pemeriksaan awal', orig ? `${esc(orig.actLocation || '—')} · qty ${orig.physQty} · ${esc(orig.actCond || '—')}` : S.aopChecked(l) ? `${esc(l.actLocation || '—')} · qty ${l.physQty} · ${esc(l.actCond || '—')}` : 'Belum diperiksa'], ['Hasil recount', orig ? `${esc(l.actLocation || '—')} · qty ${l.physQty} · ${esc(l.actCond || '—')} (${l.recounts.length}×)` : dash], ['Finding', S.aopFindings(l).map((k) => esc(ACC.FINDINGS[k])).join(', ') || 'Not checked']])}
      <h4>Outlet Reason &amp; Evidence</h4>${d && d.responses.length ? d.responses.map((r) => `<div class="small nv54-resp"><b>${esc((ACC.REASONS || {})[r.reason] || r.reason)}</b> — ${esc(r.expl)} <span class="tiny muted">${dt(r.ts)} · ${who(s, r.by)}</span></div>`).join('') : '<p class="small muted">Tidak ada respons outlet.</p>'}
      <h4>Catatan investigasi Asset PIC</h4>${d && d.notes.length ? d.notes.map((n) => `<div class="small">${esc(n.action)} — ${esc(n.note)} <span class="tiny muted">${dt(n.ts)} · ${who(s, n.by)}</span></div>`).join('') : '<p class="small muted">—</p>'}
      ${n53(ctx) ? `<button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'AOP', id: o.id, r: String(Date.now()) })}'>Buka di NV-53</button>` : ''}</div>`;
    ui.openModal('Asset Opname · ' + esc(o.id) + ' (read-only)', body);
  }
  function adjModalRO(ctx, id) {
    const { s } = ctx;
    const d = (s.assetAdjustments || []).find((x) => x.id === id);
    if (!d) return;
    const body = `<div id="nv54-adjd" data-rec="${esc(d.id)}">${kv([['No. Asset Adjustment', `<span class="mono">${esc(d.id)}</span>`], ['Adjustment Date', dd(d.date)], ['Ref. Asset Opname', d.aopRef ? `<span class="mono">${esc(d.aopRef)}</span>` : dash], ['Type', esc(ACC.ADJ_TYPES[d.type])], ['Before (asli)', esc(N53.valTxt(d.type, d.before))], ['After', esc(N53.valTxt(d.type, d.after))], ['Reason', esc(d.reason)], ['Created By', who(s, d.createdBy)], ['Approved By', d.approvedBy ? `${who(s, d.approvedBy)} · ${dt(d.approvedAt)}` : dash], ['Applied By', d.appliedBy ? `${who(s, d.appliedBy)} · ${dt(d.appliedAt)}` : dash], ['Approval Status', bdg(N53.APST, d.status)], ['Application Status', bdg(N53.APPL, d.application)]])}
      ${n53(ctx) ? `<button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'AADJ', id: d.id, r: String(Date.now()) })}'>Buka di NV-53</button>` : ''}</div>`;
    ui.openModal('Asset Adjustment · ' + esc(d.id) + ' (read-only)', body);
  }
  function mtModalRO(ctx, id) {
    const { s } = ctx;
    const m = (s.maintenance || []).find((x) => x.id === id);
    if (!m) return;
    const w = woOf(s, m);
    const body = `<div id="nv54-mtd" data-rec="${esc(m.id)}">${kv([['Maintenance Request', `<span class="mono">${esc(m.id)}</span> · ${dt(m.date)}`], ['Problem', esc(m.issue)], ['Reported By', who(s, m.reporter)], ['Priority', esc(m.priority || '—')], ['Status', bdg(MTST, m.status)], ['Work Order', w ? `<span class="mono">${esc(w.id)}</span> ${ui.status(w.status)}` : dash], ['Technician / Vendor', w ? esc(w.assignee) : dash], ['Biaya WO', w ? (mCost(s, w).total !== null ? rp(mCost(s, w).total) + ' (aktual terverifikasi)' : 'Pending verifikasi' + (mCost(s, w).est ? ' · estimasi ' + rp(mCost(s, w).est) : '')) : dash], ['Suku cadang (MRF)', w && w.parts.length ? w.parts.map((p) => `${esc(S.itemName(s, p.item))} × ${p.qty} → ${ui.id(p.mrf)}`).join('<br>') : dash], ['Catatan penyelesaian', w && w.notes ? esc(w.notes) : dash]])}
      ${navBtn(ctx, 55, 'Buka di NV-55', { id: w ? w.id : m.id, r: String(Date.now()) })}</div>`;
    ui.openModal('Maintenance · ' + esc(m.id) + ' (read-only)', body);
  }

  /* ---------- export ---------- */
  function exportXlsx(ctx) {
    const { s, L } = ctx;
    const a = S.asset(s, L.sel);
    if (!a) return;
    const T = L.tab || 'INFO';
    let sheets = [];
    if (T === 'INFO') {
      const w = warranty(s, a);
      sheets = [{ name: 'AssetInformation', rows: [['Field', 'Value'], ['Asset Code', a.id], ['Barcode', a.barcode || ''], ['Asset Name', a.name], ['Asset Category', a.cat], ['Brand', a.brand || ''], ['Model', a.model || ''], ['Serial Number', a.serial || ''], ['Specification', a.spec || ''], ['Quantity', S.assetQty(a)], ['Unit', S.assetUnit(a)], ['Business Unit', buName(s, a.org)], ['Outlet', S.orgName(s, a.org)], ['Location', a.location || ''], ['Planned Location', a.plannedLocation || ''], ['Asset Condition', N53.condTxt(a.condition) || 'Not Inspected'], ['Asset Status', N53.ASTATUS[a.status][0]], ['Acquisition Status', N53.ACQ[N53.acqStatus(s, a)][0]], ['Acquisition Date', capitalized(a) ? a.acquired : ''], ...(() => { const k = S.assetAcq(s, a) || {}; const v = S.assetVendor(s, a); const nap = k.project && !k.po ? 'Not applicable' : ''; return [['Vendor', v ? v.name : ''], ['PR Reference', k.pr || nap], ['PO Reference', k.po || nap], ['Receiving Reference', k.grn || nap], ['Bill Reference', k.bill || nap], ['Other acquisition source', a.source || k.project || '']]; })(), ['Capitalization Reference', capJ(s, a) || ''], ['Warranty Start', a.warrantyStart || ''], ['Warranty Expiry', a.warranty || ''], ['Warranty Provider', a.warrantyProvider || ''], ['Warranty Status', WAR[w.k][0]], ['Warranty Notes', a.warrantyNotes || ''], ...Object.entries(S.ACQL.DOC_TYPES).map(([t, l]) => [l, ((a.docs && a.docs[t]) || []).map((d) => d.name).join('; ')]), ['Asset Photo', String((a.photos || []).length) + ' foto']] }];
    } else if (T === 'LOC') {
      const rows = trs(s, a).filter((t) => inPeriod(s, L.l_per, t.date) && (!L.l_st || t.status === L.l_st));
      sheets = [{ name: 'LocationHistory', rows: [['Transfer Reference', 'Transfer Date', 'From Business Unit', 'From Outlet', 'From Location', 'To Business Unit', 'To Outlet', 'To Location', 'Quantity', 'Transfer Reason', 'Transfer Status'], ...rows.map((t) => [t.id, t.date, buName(s, t.fromOrg), S.orgName(s, t.fromOrg), t.fromLocation, buName(s, t.toOrg), S.orgName(s, t.toOrg), t.toLocation, t.qty, t.reason, N53.TRST[t.status][0]])] }];
    } else if (T === 'OA') {
      const o = aopLines(s, a).filter(({ o: x }) => inPeriod(s, L.o_per, x.date) && (!L.o_st || x.status === L.o_st));
      const d = adjs(s, a).filter((x) => inPeriod(s, L.d_per, x.date) && (!L.d_st || x.type === L.d_st || x.application === L.d_st || x.status === L.d_st));
      sheets = [
        { name: 'AssetOpnameHistory', rows: [['Opname Reference', 'Opname Date', 'Outlet', 'Registered Location', 'Actual Location', 'Registered Qty', 'Physical Qty', 'Registered Condition', 'Actual Condition', 'Finding', 'Status'], ...o.map(({ o: x, l }) => [x.id, x.date, S.orgName(s, x.org), l.regLocation || '', l.actLocation || '', l.regQty === null ? '' : l.regQty, l.physQty === null || l.physQty === undefined ? '' : l.physQty, l.regCond || '', l.actCond || '', S.aopFindings(l).map((k) => ACC.FINDINGS[k]).join(', ') || 'Not checked', N53.OPST[x.status][0]])] },
        { name: 'AssetAdjustmentHistory', rows: [['Adjustment Reference', 'Adjustment Date', 'Ref. Asset Opname', 'Adjustment Type', 'Before', 'After', 'Reason', 'Approved By', 'Applied By', 'Application Status'], ...d.map((x) => [x.id, x.date, x.aopRef || '', ACC.ADJ_TYPES[x.type], N53.valTxt(x.type, x.before), N53.valTxt(x.type, x.after), x.reason, x.approvedBy ? S.userName(s, x.approvedBy) : '', x.appliedBy ? S.userName(s, x.appliedBy) : '', N53.APPL[x.application][0]])] },
      ];
    } else if (T === 'MT') {
      const rows = mts(s, a).filter((m) => inPeriod(s, L.m_per, m.date) && (!L.m_st || m.status === L.m_st || m.kind === L.m_st));
      sheets = [{ name: 'MaintenanceHistory', rows: [['Maintenance Request Reference', 'Work Order Reference', 'Request Date', 'Maintenance Type', 'Problem Description', 'Reported By', 'Technician / Vendor', 'Start Date', 'Completed Date', 'Spare Part Cost', 'Service Cost', 'Total Maintenance Cost', 'Status'], ...rows.map((m) => { const w = woOf(s, m); const c = mCost(s, w); return [m.id, m.wo || '', String(m.date).slice(0, 10), m.kind ? MTKIND[m.kind] || m.kind : '', m.issue, S.userName(s, m.reporter), w ? w.assignee || '' : '', woStart(w) ? woStart(w).slice(0, 10) : '', w && w.completedAt ? w.completedAt.slice(0, 10) : '', c ? (c.part === null ? 'Pending' : c.part) : '', c ? (c.svc === null ? 'Pending' : c.svc) : '', c ? (c.total === null ? 'Pending' : c.total) : '', MTST[m.status] ? MTST[m.status][0] : m.status]; })] }];
    } else if (T === 'FIN') {
      const rows = depRows(s, a).filter((r) => inPeriod(s, L.f_per, r.at) && (!L.f_post || L.f_post === r.post));
      sheets = [{ name: 'DepreciationHistory', rows: [['Period', 'Opening Book Value', 'Depreciation Expense', 'Accumulated Depreciation', 'Other Financial Adjustment', 'Closing Book Value', 'Journal Reference', 'Posting Status'], ...rows.map((r) => [r.period, Math.round(r.open), Math.round(r.exp), Math.round(r.acc), '', Math.round(r.close), r.journal || '', POSTLBL[r.post]])] }];
    }
    const file = `HAWK_NV54_${a.id}_${T}_${s.meta.demoDate}.xlsx`;
    const bytes = HAWK.P7.xlsx(sheets);
    const n = U.sum(sheets, (x) => x.rows.length - 1);
    HAWK.lastExport = { name: file, rows: n, sheets: sheets.map((x) => ({ name: x.name, head: x.rows[0], rows: x.rows.length - 1 })), head: sheets[0].rows[0], data: sheets[0].rows.slice(1) };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const el = document.createElement('a');
    el.href = URL.createObjectURL(blob);
    el.download = file;
    document.body.appendChild(el);
    el.click();
    setTimeout(() => { URL.revokeObjectURL(el.href); el.remove(); }, 1500);
    ui.toast(`Export ${n} baris`, 'ok', file);
  }

  /* ---------- render ---------- */
  function render(ctx) {
    const { s, L } = ctx;
    if (ctx.q.r && ctx.q.r !== L._r) { L._r = ctx.q.r; L._qid = ctx.q.id || ''; if (ctx.q.id) { ['bu', 'br', 'cat', 'qs'].forEach((k) => delete L[k]); L.sel = ctx.q.id; L.tab = ['LOC', 'OA', 'MT', 'FIN'].includes(ctx.q.tab) ? ctx.q.tab : 'INFO'; resetAssetState(L); } }
    else if (ctx.q.id && !L._r && L._qid !== ctx.q.id) { L._qid = ctx.q.id; L.sel = ctx.q.id; L.tab = 'INFO'; resetAssetState(L); }
    const all = assetsIn(ctx);
    const list = pickList(ctx);
    let miss = '';
    let a = L.sel ? list.find((x) => x.id === L.sel) : null;
    if (L.sel && !a) {
      /* D19: referensi tidak ada / di luar scope / di luar filter → tidak pernah diam-diam memilih aset lain */
      const exists = S.asset(s, L.sel);
      const inScope = all.some((x) => x.id === L.sel);
      miss = `<div class="card nv54-miss" id="nv54-miss">${ui.icon('alert', 16)} Aset <b class="mono">${esc(L.sel)}</b> ${!exists ? 'tidak ditemukan' : !inScope ? 'di luar scope BU / outlet Anda' : 'tidak cocok dengan filter pemilihan'}. Pilih aset dari daftar.</div>`;
    }
    if (!L.sel && list.length) a = list[0], (L.sel = a.id);
    const tab = TABS[L.tab] ? L.tab : 'INFO';
    L.tab = tab;
    const head = `<div class="nv54" data-cur="${tab}">`;
    if (!a) return `${head}${selector(ctx, list, null)}${miss || `<div class="card">${ui.empty(all.length ? 'Tidak ada aset yang cocok dengan filter / pencarian.' : 'Tidak ada aset dalam scope Anda.')}</div>`}</div>`;
    const tabs = `<div class="tabs nv40-tabs nv54-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    const body = { INFO: infoTab, LOC: locTab, OA: oaTab, MT: mtTab, FIN: finTab }[tab](ctx, a);
    return `${head}${selector(ctx, list, a)}${miss}${header(ctx, a)}${tabs}<div class="nv54-body stack">${body}</div><p class="tiny muted nv54-ro">View only — NV-54 tidak membuat, mengubah, menyetujui atau memposting transaksi. Aksi membuka halaman sumber (NV-53 / NV-55 / NV-56) dan tunduk pada hak akses di sana.</p></div>`;
  }
  const pickAsset = (ctx, id) => { if (id === ctx.L.sel) return; ctx.L.sel = id; resetAssetState(ctx.L); ui.closeModal && ui.closeModal(); ctx.rerender(); };
  const setF = (k) => (el, ctx) => { ctx.L[k] = el.value; ctx.rerender(); };
  const setSelF = (k, clear) => (el, ctx) => { ctx.L[k] = el.value; (clear || []).forEach((x) => delete ctx.L[x]); const l = pickList(ctx); if (!l.some((x) => x.id === ctx.L.sel)) { ctx.L.sel = l.length ? l[0].id : ''; resetAssetState(ctx.L); } ctx.rerender(); };
  HAWK.views[54] = {
    render,
    actions: {
      bcPrint(el, ctx) { N53.printModal(ctx, [el.dataset.p]); }, // NV53-ASSET-IDENTIFICATION-001: cetak bukan perubahan master
      bcDoPrint(el, ctx) { N53.doPrint(ctx); },
      tab(el, ctx) { ctx.L.tab = el.dataset.v; ctx.rerender(); },
      pick(el, ctx) { if (el.value) pickAsset(ctx, el.value); },
      fBu: setSelF('bu', ['br']),
      fBr: setSelF('br'),
      fCat: setSelF('cat'),
      fQ: setSelF('qs'),
      fReset(el, ctx) { ['bu', 'br', 'cat', 'qs'].forEach((k) => delete ctx.L[k]); resetAssetState(ctx.L); ctx.rerender(); },
      lPer: setF('l_per'), lSt: setF('l_st'), oPer: setF('o_per'), oSt: setF('o_st'), dPer: setF('d_per'), dSt: setF('d_st'), mPer: setF('m_per'), mSt: setF('m_st'), fPer: setF('f_per'), fPost: setF('f_post'),
      fAll(el, ctx) { ctx.L.f_all = !ctx.L.f_all; ctx.rerender(); },
      life(el, ctx) { const a = S.asset(ctx.s, ctx.L.sel); if (a) lifeModal(ctx, a); },
      evCat(el, ctx) { ctx.L.ev_cat = el.dataset.v; const a = S.asset(HAWK.store.state, ctx.L.sel); if (a) lifeModal(Object.assign({}, ctx, { s: HAWK.store.state }), a); },
      acq(el, ctx) { N53.acqModal(ctx, el.dataset.p); },
      trView(el, ctx) { trModalRO(ctx, el.dataset.p); },
      aopView(el, ctx) { aopModalRO(ctx, el.dataset.p); },
      adjView(el, ctx) { adjModalRO(ctx, el.dataset.p); },
      mtView(el, ctx) { mtModalRO(ctx, el.dataset.p); },
      export(el, ctx) { exportXlsx(ctx); },
    },
  };
  HAWK.nv54 = { events, schedule, warranty, depRows, WARRANTY_SOON_DAYS };
})();

/* ======================================================================
   NV-55 Asset Maintenance Center — NP-HAWK-FINANCE-NV55-001 (Aji "setuju semua" 2026-12-12 12:36 WITA, D1–D24).
   5 tab: Maintenance Dashboard (monitoring) · Maintenance Request (16 kolom) · Work Order (26) · Maintenance Schedule (16) · Maintenance History (21, view only) = 79 kolom.
   30 filter (6 per tab). Semua aksi lewat HAWK.api (kontrak mt.* / wo.* / ms.*) — DEMO; otorisasi ditegakkan di engine, bukan hanya tombol.
   Peran: Outlet = Supervisor/Staff (D2); Asset PIC = Diana (review, WO, proxy Maintenance PIC D3, verifikasi, selesai, jadwal);
   Accounting = Asri / Meli (approval biaya bila Cost Required, verifikasi biaya aktual); Purchasing = Etya (assign teknisi/vendor, D4).
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const M = S.MNT;
  const q = (o) => esc(JSON.stringify(o));
  const TABS = { DASH: 'Maintenance Dashboard', REQ: 'Maintenance Request', WO: 'Work Order', SCH: 'Maintenance Schedule', HIS: 'Maintenance History' };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir', YTD: 'Tahun berjalan' };
  const SPERIODS = { '': 'Semua tanggal', PAST: 'Sudah lewat (overdue)', MTD: 'Bulan berjalan', NEXT: 'Bulan depan', N90: '90 hari ke depan' };
  const PAGE_SIZES = [10, 25, 50];
  const MTST = { SUBMITTED: ['Pending Review', 'warn'], ASSESSMENT: ['Pending Cost Assessment', 'warn'], RETURNED: ['Returned', 'warn'], REJECTED: ['Rejected', 'bad'], PENDING_APPROVAL: ['Pending Approval', 'gold'], APPROVED: ['Approved', 'info'], NO_APPROVAL: ['No Approval Required', 'info'], IN_PROGRESS: ['WO Created', 'gold'], COMPLETED: ['Completed', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const WOST = { OPEN: ['Open', ''], ASSIGNED: ['Assigned', 'info'], WAITING_PARTS: ['Waiting Spare Part', 'warn'], IN_PROGRESS: ['In Progress', 'gold'], PENDING_VERIFICATION: ['Pending Verification', 'warn'], PENDING_CONFIRMATION: ['Pending Outlet Confirmation', 'warn'], READY: ['Ready to Complete', 'info'], COMPLETED: ['Completed', 'ok'], CANCELLED: ['Cancelled', 'bad'] };
  const SCHST = { OVERDUE: ['Overdue Maintenance', 'bad'], DUE_TODAY: ['Due Today', 'gold'], UPCOMING: ['Upcoming Maintenance', 'warn'], SCHEDULED: ['Scheduled', 'ok'], NOT_SCHEDULED: ['Not Scheduled', ''], INACTIVE: ['Inactive', ''], CANCELLED: ['Cancelled', 'bad'] };
  const REMST = { TRIGGERED: ['Reminder aktif hari ini', 'gold'], ENABLED: ['Enabled', 'ok'], DISABLED: ['Reminder Disabled', ''], INACTIVE: ['Tidak dikirim (jadwal tidak aktif)', ''] };
  const COSTST = { PENDING: ['Pending', 'warn'], VERIFIED: ['Verified', 'ok'], NO_COST: ['No Cost / Not Applicable', 'info'], RETURNED: ['Returned', 'bad'] };
  const FINAL = { DONE: ['Completed', 'ok'], DONE_PENDING: ['Completed — Pending Cost Verification', 'warn'], CANCELLED: ['Cancelled', 'bad'] };
  const FUNCB = { FULL: 'ok', PARTIAL: 'warn', NOT: 'bad', INSPECTED: 'ok' };
  const WAR = { ACTIVE: ['Active', 'ok'], SOON: ['Expiring Soon', 'warn'], EXPIRED: ['Expired', 'bad'], NA: ['Not Available', ''] };
  const dash = '<span class="muted nv55-na">—</span>';
  const NA = (t) => `<span class="muted nv55-na" ${t ? `title="${esc(t)}"` : ''}>Not available</span>`;
  const BLK = (t) => `<span class="badge nv55-blk" title="${esc(t)}">BLOCKED</span>`;
  const bdg = (m, k, cls) => { const x = m[k] || [k || '—', '']; return `<span class="badge ${x[1]} ${cls || ''}" data-st="${esc(k)}">${esc(x[0])}</span>`; };
  const dd = (v) => (v ? U.date(String(v).slice(0, 10)) : dash);
  const who = (s, id) => (id ? esc(id === 'SYSTEM' ? 'Sistem' : S.userName(s, id)) : dash);
  const buName = (s, org) => { const b = S.buOf(s, org); return b ? S.orgName(s, b) : '—'; };
  const typeOf = (m) => S.mntType(m);
  const mtOrg = (s, m) => (m.asset ? (S.asset(s, m.asset) || {}).org : m.branch) || m.branch;
  const woMt = (s, w) => s.maintenance.find((m) => m.id === w.mt) || {};
  const woOrg = (s, w) => (S.asset(s, w.asset) || {}).org || woMt(s, w).branch;
  const assetName = (s, id, m) => (id ? (S.asset(s, id) || {}).name || id : (m && m.area) || '—');
  const isApprover = (ctx) => M.APPROVERS.includes(ctx.user.id);
  const isOutletRole = (ctx) => ['SUPERVISOR', 'STAFF'].includes(ctx.role);
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    if (!d) return false;
    const t = String(s.meta.demoDate).slice(0, 7);
    const [y, m] = t.split('-').map(Number);
    const ym = (k) => new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7);
    const x = String(d).slice(0, 7);
    if (per === 'MTD') return x === t;
    if (per === 'PREV') return x === ym(1);
    if (per === 'L3M') return x >= ym(2) && x <= t;
    if (per === 'YTD') return x.slice(0, 4) === t.slice(0, 4) && x <= t;
    return true;
  };
  const inSPeriod = (s, per, d) => {
    if (!per) return true;
    if (!d) return false;
    const t = s.meta.demoDate;
    if (per === 'PAST') return d < t;
    if (per === 'MTD') return d.slice(0, 7) === t.slice(0, 7);
    if (per === 'NEXT') return d.slice(0, 7) === S.addMonths(t.slice(0, 8) + '01', 1).slice(0, 7);
    if (per === 'N90') return d >= t && d <= S.addDays(t, 90);
    return true;
  };
  const warranty = (s, a) => (a && HAWK.nv54 ? HAWK.nv54.warranty(s, a) : { k: 'NA' });
  const sel = (id, k, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="f" data-k="${k}">${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const kv = (rows, id) => `<dl class="kv nv55-kv" ${id ? `id="${id}"` : ''}>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === undefined || v === null || v === '' ? dash : v}</dd>`).join('')}</dl>`;
  const matchQ = (qq, ...v) => !qq || v.some((x) => x && String(x).toLowerCase().includes(qq));
  const cats = (s) => U.uniq(s.assets.map((a) => a.cat)).sort().map((c) => [c, c]);
  const bus = (ctx) => S.bus(ctx.s).filter((b) => ctx.inScope(b.id) || (ctx.user.scope || []).some((x) => S.buOf(ctx.s, x) === b.id));
  const outlets = (ctx, bu) => ctx.s.org.filter((o) => o.type === 'BRANCH' && o.status === 'ACTIVE' && o.scope === 'IN' && ctx.inScope(o.id) && (!bu || S.buOf(ctx.s, o.id) === bu));
  const orgOk = (ctx, org, p) => !!org && ctx.inScope(org) && (!ctx.L[p + '_bu'] || S.buOf(ctx.s, org) === ctx.L[p + '_bu']) && (!ctx.L[p + '_br'] || org === ctx.L[p + '_br']);
  const vendorOf = (w) => (w.vendor === 'INTERNAL' ? 'INTERNAL' : w.vendor || (w.assignee ? 'LEGACY' : ''));
  const vendors = (s) => [['INTERNAL', 'Teknisi internal'], ...s.suppliers.filter((x) => x.status === 'ACTIVE').map((x) => [x.id, x.name]), ['LEGACY', 'Pelaksana lama (sebelum NV-55)'], ['NONE', 'Belum ditetapkan']];

  /* ---------- derived ---------- */
  const mtsAll = (ctx) => ctx.s.maintenance.filter((m) => ctx.inScope(mtOrg(ctx.s, m)));
  const wosAll = (ctx) => ctx.s.workOrders.filter((w) => ctx.inScope(woOrg(ctx.s, w)));
  const msAll = (ctx) => (ctx.s.mschedules || []).filter((x) => { const a = S.asset(ctx.s, x.asset); return a && ctx.inScope(a.org); });
  const fa = (ctx) => ctx.L.asset || '';
  const mtOpen = (m) => M.MT_OPEN.includes(m.status); // belum selesai = sama dengan kartu NV-01 Pending Maintenance
  const woOpen = (w) => M.WO_ACTIVE.includes(w.status);
  const actualCost = (s, w) => (['VERIFIED', 'NO_COST'].includes(w.costStatus) ? (w.serviceCost || 0) + S.woPartCost(s, w).value : null);
  const procStatus = (s, w) => {
    const t = S.woPartTrack(s, w);
    if (!t.length) return { k: 'NONE', label: 'Tidak ada suku cadang' };
    const open = t.filter((x) => !['Issued', 'Cancelled'].includes(x.status));
    return { k: open.length ? 'OPEN' : 'DONE', label: open.length ? open.map((x) => x.status).join(', ') : 'Issued' };
  };
  const finalOf = (w) => (w.status === 'CANCELLED' ? 'CANCELLED' : ['PENDING', 'RETURNED'].includes(w.costStatus) ? 'DONE_PENDING' : 'DONE');
  const lastResult = (w) => (w.results || [])[(w.results || []).length - 1] || null;
  const lastConf = (w) => (w.confirmations || [])[(w.confirmations || []).length - 1] || null;
  const histOf = (w) => (w.history || []);
  const lastBy = (w, act) => { const h = histOf(w).filter((x) => x.action === act).pop(); return h ? h.by : null; };

  function reqRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.r_q || '').trim().toLowerCase();
    return mtsAll(ctx).filter((m) => orgOk(ctx, mtOrg(s, m), 'r') && (!fa(ctx) || m.asset === fa(ctx)) && (!L.r_per || mtOpen(m) || inPeriod(s, L.r_per, m.date)) && (!L.r_type || typeOf(m) === L.r_type) && (!L.r_prio || m.priority === L.r_prio) && (!L.r_st || (L.r_st === 'OPEN' ? mtOpen(m) : m.status === L.r_st)) && matchQ(qq, m.id, m.asset, (S.asset(s, m.asset) || {}).barcode, assetName(s, m.asset, m), m.wo, m.schedule));
  }
  function woRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.w_q || '').trim().toLowerCase();
    return wosAll(ctx).filter((w) => orgOk(ctx, woOrg(s, w), 'w') && (!fa(ctx) || w.asset === fa(ctx)) && (!L.w_per || woOpen(w) || (w.status === 'COMPLETED' && w.costStatus === 'PENDING') || inPeriod(s, L.w_per, w.date || (w.history[0] || {}).ts)) && (!L.w_type || typeOf(woMt(s, w)) === L.w_type) && (!L.w_vend || (L.w_vend === 'NONE' ? !w.assignee : vendorOf(w) === L.w_vend)) && (!L.w_st || (L.w_st === 'ACTIVE' ? woOpen(w) : L.w_st === 'COSTPEND' ? w.status === 'COMPLETED' && ['PENDING', 'RETURNED'].includes(w.costStatus) : w.status === L.w_st)) && matchQ(qq, w.id, w.mt, w.asset, (S.asset(s, w.asset) || {}).barcode, assetName(s, w.asset, woMt(s, w)), w.assignee, w.schedule));
  }
  function schRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.s_q || '').trim().toLowerCase();
    return msAll(ctx).filter((x) => { const a = S.asset(s, x.asset); return orgOk(ctx, a.org, 's') && (!fa(ctx) || x.asset === fa(ctx)) && (!L.s_per || inSPeriod(s, L.s_per, x.next)) && (!L.s_cat || a.cat === L.s_cat) && (!L.s_st || (L.s_st === 'DUE' ? ['UPCOMING', 'DUE_TODAY'].includes(S.msState(s, x)) : S.msState(s, x) === L.s_st)) && (!L.s_rem || S.msRemStatus(s, x) === L.s_rem) && matchQ(qq, x.id, a.id, a.barcode, a.name, x.activity); })
      .sort((x, y) => { const rx = S.msRemaining(s, x); const ry = S.msRemaining(s, y); return (rx === null ? 1e9 : rx) - (ry === null ? 1e9 : ry); });
  }
  function hisRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.h_q || '').trim().toLowerCase();
    return wosAll(ctx).filter((w) => ['COMPLETED', 'CANCELLED'].includes(w.status)).filter((w) => orgOk(ctx, woOrg(s, w), 'h') && (!fa(ctx) || w.asset === fa(ctx)) && (!L.h_per || (finalOf(w) === 'DONE_PENDING') || inPeriod(s, L.h_per, w.completedAt || (w.history.slice(-1)[0] || {}).ts)) && (!L.h_type || typeOf(woMt(s, w)) === L.h_type) && (!L.h_vend || vendorOf(w) === L.h_vend) && (!L.h_st || (L.h_st === 'COMPLETED' ? w.status === 'COMPLETED' : finalOf(w) === L.h_st)) && matchQ(qq, w.id, w.mt, w.asset, (S.asset(s, w.asset) || {}).barcode, assetName(s, w.asset, woMt(s, w)), w.assignee))
      .sort((x, y) => String(y.completedAt || '').localeCompare(String(x.completedAt || '')));
  }

  /* ---------- UI helpers ---------- */
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { from: (pg - 1) * ps, ps, html: (shown) => `<div class="row nv2-pager nv40-pager"><span class="tiny muted" id="nv55-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv55-ps">Baris</label><select class="inp sm" id="nv55-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((x) => `<option value="${x}" ${x === ps ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>` };
  }
  const scopeSel = (ctx, p) => { const { L } = ctx; return sel(`nv55-${p}-bu`, p + '_bu', 'Business Unit', 'All Business Units', bus(ctx).map((b) => [b.id, b.name]), L[p + '_bu']) + sel(`nv55-${p}-br`, p + '_br', 'Outlet', 'All Outlets', outlets(ctx, L[p + '_bu']).map((o) => [o.id, o.name]), L[p + '_br']); };
  const typeSel = (ctx, p) => sel(`nv55-${p}-type`, p + '_type', 'Maintenance Type', 'Semua tipe', Object.entries(M.TYPES), ctx.L[p + '_type']);
  const perSel = (ctx, p, label) => sel(`nv55-${p}-per`, p + '_per', label || 'Periode', null, Object.entries(PERIODS), ctx.L[p + '_per']);
  const vendSel = (ctx, p) => sel(`nv55-${p}-vend`, p + '_vend', 'Technician / Vendor', 'Semua pelaksana', vendors(ctx.s), ctx.L[p + '_vend']);
  const filterBox = (ctx, p, fields, ph) => `<div class="card nv40-filter nv55-filter" id="nv55-${p}-filter"><div class="nv40-fgrid nv55-fgrid">${fields}</div><div class="nv2-search nv40-search nv55-search"><input class="inp" id="nv55-${p}-q" type="search" value="${esc(ctx.L[p + '_q'] || '')}" placeholder="${esc(ph)}" aria-label="Cari" data-ch="f" data-k="${p}_q"><button class="btn sm ghost" data-a="reset" data-v="${p}" id="nv55-reset">↺ Reset Filter</button></div></div>`;
  const exportBar = (n) => `<div class="row nv40-exp nv55-exp"><span class="tiny muted">Export mengikuti tab, filter &amp; scope aktif (biaya hanya nilai sumber, tanpa duplikasi).</span><button class="btn sm" data-a="export" id="nv55-export" ${n ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;
  const chip = (ctx) => (fa(ctx) ? `<div class="row nv55-asset" id="nv55-asset"><span class="badge gold">Filter aset: ${esc(fa(ctx))} · ${esc((S.asset(ctx.s, fa(ctx)) || {}).name || '')}</span><button class="link small" data-a="clrAsset">Hapus filter ×</button>${HAWK.canSee(ctx.role, 54) ? `<button class="btn sm ghost" data-nav="54" data-q='${q({ id: fa(ctx), r: 'nv55' })}'>← Kembali ke Asset Detail (NV-54)</button>` : ''}</div>` : '');
  const act = (a, p, label, cls, id) => `<button class="btn sm ${cls || 'ghost'}" data-a="${a}" data-p="${esc(p)}" ${id ? `id="${id}"` : ''}>${esc(label)}</button>`;
  const assetLink = (ctx, id) => (id ? (HAWK.canSee(ctx.role, 54) ? `<button class="link mono small" data-nav="54" data-q='${q({ id, r: 'nv55' })}'>${esc(id)}</button>` : `<span class="mono small">${esc(id)}</span>`) : '<span class="muted small">Area fasilitas</span>');

  /* ================= TAB 1 — Dashboard (monitoring only) ================= */
  function dashData(ctx) {
    const { s, L } = ctx;
    const okOrg = (org) => orgOk(ctx, org, 'd');
    const okCat = (assetId) => !L.d_cat || (S.asset(s, assetId) || {}).cat === L.d_cat;
    const okType = (m) => !L.d_type || typeOf(m) === L.d_type;
    const mts = mtsAll(ctx).filter((m) => okOrg(mtOrg(s, m)) && okCat(m.asset) && okType(m));
    const wos = wosAll(ctx).filter((w) => okOrg(woOrg(s, w)) && okCat(w.asset) && okType(woMt(s, w)));
    const mss = msAll(ctx).filter((x) => x.status === 'ACTIVE' && okOrg((S.asset(s, x.asset) || {}).org) && okCat(x.asset) && (!L.d_type || L.d_type === 'PREVENTIVE') && (!L.d_sst || (L.d_sst === 'DUE' ? ['UPCOMING', 'DUE_TODAY'].includes(S.msState(s, x)) : S.msState(s, x) === L.d_sst)));
    const done = wos.filter((w) => w.status === 'COMPLETED' && inPeriod(s, L.d_per, w.completedAt));
    const verified = done.filter((w) => ['VERIFIED', 'NO_COST'].includes(w.costStatus));
    const pend = done.filter((w) => ['PENDING', 'RETURNED'].includes(w.costStatus));
    const estPend = U.sum(pend, (w) => S.woEstimate(s, w) || 0);
    return { mts, wos, mss, done, verified, pend, estPend,
      cost: U.sum(verified, (w) => actualCost(s, w) || 0),
      due: mss.filter((x) => ['OVERDUE', 'DUE_TODAY', 'UPCOMING'].includes(S.msState(s, x))).sort((x, y) => S.msRemaining(s, x) - S.msRemaining(s, y)) };
  }
  function chart(ctx, d) {
    const { s } = ctx;
    const t = s.meta.demoDate.slice(0, 8) + '01';
    const months = [5, 4, 3, 2, 1, 0].map((k) => S.addMonths(t, -k).slice(0, 7));
    const ids = new Set(d.wos.map((w) => w.id));
    const mrfToWo = {};
    d.wos.forEach((w) => (w.parts || []).forEach((p) => (mrfToWo[p.mrf] = w.id)));
    const part = {}; const svc = {};
    s.journals.filter((j) => j.kind === 'CONSUMPTION' && mrfToWo[j.source]).forEach((j) => { const m = j.ts.slice(0, 7); part[m] = (part[m] || 0) + U.sum(j.lines, (l) => l.dr); });
    s.workOrders.filter((w) => ids.has(w.id) && w.costStatus === 'VERIFIED' && w.serviceCost > 0).forEach((w) => { const m = String(w.costVerifiedAt).slice(0, 7); svc[m] = (svc[m] || 0) + w.serviceCost; });
    const max = Math.max(1, ...months.map((m) => Math.max(part[m] || 0, svc[m] || 0)));
    const bar = (v, cls, label) => `<span class="nv55-bar ${cls}" style="height:${Math.round(((v || 0) / max) * 100)}%" title="${esc(label)}: ${U.rp(v || 0)}"></span>`;
    return `<div class="card nv55-chart-card"><div class="card-head"><h3>Monthly Maintenance Cost</h3><span class="r tiny muted">Biaya aktual: suku cadang per tanggal pemakaian (jurnal stock issue MRF WO), jasa per tanggal verifikasi Accounting</span></div>
      <div class="nv55-chart" id="nv55-chart" role="img" aria-label="Grafik biaya maintenance bulanan">${months.map((m) => `<div class="nv55-col" data-m="${m}"><div class="nv55-bars">${bar(part[m], 'part', 'Spare Part Cost')}${bar(svc[m], 'svc', 'Service Cost')}</div><span class="tiny">${esc(U.date(m + '-01').replace(/^\d+\s/, ''))}</span><span class="tiny muted nv55-cv">${part[m] || svc[m] ? esc(U.rp((part[m] || 0) + (svc[m] || 0))) : '—'}</span></div>`).join('')}</div>
      <div class="row nv55-legend"><span class="nv55-lg part"></span><span class="tiny">Spare Part Cost</span><span class="nv55-lg svc"></span><span class="tiny">Service Cost</span><span class="tiny muted" style="margin-left:auto">Sumbu Y: biaya aktual (Rp). Biaya belum diverifikasi tidak dihitung (${d.pend.length} WO, estimasi ${U.rp(d.estPend)}).</span></div></div>`;
  }
  function dashTab(ctx) {
    const { s, L } = ctx;
    const d = dashData(ctx);
    const C = [
      ['REVIEW', 'New / Pending Review', d.mts.filter((m) => ['SUBMITTED', 'ASSESSMENT'].includes(m.status)).length, 'request · menunggu review / asesmen biaya Asset PIC'],
      ['APPROVAL', 'Pending Approval', d.mts.filter((m) => m.status === 'PENDING_APPROVAL').length, 'request · Cost Required, menunggu Accounting'],
      ['WIP', 'Work in Progress', d.wos.filter(woOpen).length, `work order aktif (Open s/d Ready) · ${d.wos.filter((w) => w.status === 'WAITING_PARTS').length} menunggu suku cadang`],
      ['UPCOMING', 'Upcoming Maintenance', d.mss.filter((x) => ['UPCOMING', 'DUE_TODAY'].includes(S.msState(s, x))).length, `jadwal · jatuh tempo ≤ ${M.UPCOMING_DAYS} hari (${d.mss.filter((x) => S.msState(s, x) === 'DUE_TODAY').length} due today)`],
      ['OVERDUE', 'Overdue Maintenance', d.mss.filter((x) => S.msState(s, x) === 'OVERDUE').length, 'jadwal · melewati tanggal jatuh tempo'],
      ['DONE', 'Completed Maintenance', d.done.length, `work order selesai fisik · ${d.pend.length} masih Pending Cost Verification`],
      ['COST', 'Total Maintenance Cost', U.rp(d.cost), `biaya aktual terverifikasi (jasa + suku cadang dari dokumen sumber) · ${d.verified.length} WO; belum terverifikasi: ${d.pend.length} WO (tidak dihitung 0)`],
    ];
    const cards = `<div class="nv40-cards nv55-cards" id="nv55-cards">${C.map(([k, l, v, u]) => `<button class="card nv40-card nv55-card" data-a="card" data-v="${k}" data-k="${k}"><span class="tiny muted">${esc(l)}</span><b class="nv40-cnum nv55-cnum">${v}</b><span class="tiny muted">${esc(u)}</span></button>`).join('')}</div>`;
    const filt = `<div class="card nv40-filter nv55-filter" id="nv55-d-filter"><div class="nv40-fgrid nv55-fgrid">${scopeSel(ctx, 'd')}${perSel(ctx, 'd', 'Periode (selesai & biaya)')}${sel('nv55-d-cat', 'd_cat', 'Asset Category', 'Semua kategori', cats(s), L.d_cat)}${typeSel(ctx, 'd')}${sel('nv55-d-sst', 'd_sst', 'Schedule Status', 'Semua status jadwal', [['DUE', 'Upcoming + Due Today'], ['OVERDUE', 'Overdue'], ['DUE_TODAY', 'Due Today'], ['SCHEDULED', 'Scheduled']], L.d_sst)}</div><div class="nv2-search nv40-search nv55-search"><button class="btn sm ghost" data-a="reset" data-v="d" id="nv55-reset">↺ Reset Filter</button><span class="tiny muted">Periode hanya untuk kartu Completed &amp; Total Cost; pekerjaan yang belum selesai selalu tampil. Schedule Status hanya untuk kartu jadwal &amp; Due List.</span></div></div>`;
    const due = d.due.length ? ui.table([
      { h: 'Asset Name', f: (x) => `${esc(assetName(s, x.asset))}<div class="tiny muted mono">${esc(x.asset)}</div>` },
      { h: 'Outlet', f: (x) => esc(S.orgName(s, (S.asset(s, x.asset) || {}).org)) },
      { h: 'Maintenance Activity', f: (x) => esc(x.activity) },
      { h: 'Next Maintenance Date', f: (x) => dd(x.next) },
      { h: 'Remaining Days', num: true, f: (x) => { const r = S.msRemaining(s, x); return `<b class="${r < 0 ? 'bad-t' : ''}">${r < 0 ? `${r} (terlambat ${-r} hari)` : r}</b>`; } },
      { h: 'Schedule Status', f: (x) => `<button class="link" data-a="msView" data-p="${esc(x.id)}">${bdg(SCHST, S.msState(s, x))}</button>` },
    ], d.due.slice(0, 10), { rowAttr: (x) => `data-ms="${esc(x.id)}" data-st="${S.msState(s, x)}"` }) : `<p class="small muted nv55-state" id="nv55-due-empty">Tidak ada jadwal Upcoming / Due Today / Overdue untuk filter ini.</p>`;
    return `${filt}${cards}<p class="tiny muted">Satuan hitung berbeda per kartu: <b>request</b>, <b>work order</b>, <b>occurrence jadwal</b>. Satu aset bisa punya beberapa dokumen; kartu tidak dijumlahkan antar satuan. Overdue tetap tampil walaupun WO sudah dibuat, sampai pekerjaan terjadwal selesai.</p>
      <div class="grid g-2-1 nv55-dgrid"><div class="card" id="nv55-due"><div class="card-head"><h3>Maintenance Due List</h3><span class="r tiny muted">${d.due.length} jadwal · klik status untuk detail</span></div>${due}</div>${chart(ctx, d)}</div>
      <p class="tiny muted nv55-ro">Dashboard = monitoring only — tidak ada aksi transaksi / approval di tab ini.</p>${exportBar(d.due.length)}`;
  }

  /* ================= TAB 2 — Maintenance Request (16 kolom) ================= */
  function reqActs(ctx, m) {
    const out = [act('mtView', m.id, 'Detail')];
    if (ctx.role === 'ASSET' && ['SUBMITTED', 'ASSESSMENT'].includes(m.status)) out.push(act('mtRev', m.id, 'Review', 'sm', 'nv55-rev-' + m.id));
    if (ctx.role === 'ASSET' && ['APPROVED', 'NO_APPROVAL'].includes(m.status) && (!m.wo || (ctx.s.workOrders.find((w) => w.id === m.wo) || {}).status === 'CANCELLED')) out.push(act('woNew', m.id, 'Buat WO', 'sm', 'nv55-wonew-' + m.id));
    if (ctx.role === 'FINANCE' && isApprover(ctx) && m.status === 'PENDING_APPROVAL' && m.reporter !== ctx.user.id) out.push(act('mtCost', m.id, 'Approval biaya', 'sm', 'nv55-cost-' + m.id));
    if (m.reporter === ctx.user.id && m.status === 'RETURNED') out.push(act('mtRes', m.id, 'Ajukan ulang', 'sm'));
    if (m.reporter === ctx.user.id && ['SUBMITTED', 'RETURNED', 'ASSESSMENT'].includes(m.status) && !m.wo) out.push(act('mtCancel', m.id, 'Batalkan', 'ghost'));
    return `<div class="row nv55-acts">${out.join('')}</div>`;
  }
  function reqTab(ctx) {
    const { s, L } = ctx;
    const rows = reqRows(ctx);
    const pg = pager(L, 'REQ', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'r', `${scopeSel(ctx, 'r')}${perSel(ctx, 'r', 'Periode (tanggal request)')}${typeSel(ctx, 'r')}${sel('nv55-r-prio', 'r_prio', 'Priority', 'Semua prioritas', Object.entries(M.PRIORITY), L.r_prio)}${sel('nv55-r-st', 'r_st', 'Request Status', 'Semua status', [['OPEN', 'Belum ada WO (terbuka)'], ...Object.entries(MTST).map(([k, v]) => [k, v[0]])], L.r_st)}`, 'Cari nomor request, kode / nama aset, nomor WO, jadwal…');
    const t = ui.table([
      { h: 'Maintenance Request Number', f: (m) => `<button class="link mono small" data-a="mtView" data-p="${esc(m.id)}">${esc(m.id)}</button>${m.origin === 'SCHEDULE' ? `<div class="tiny muted">Jadwal ${esc(m.schedule)}</div>` : ''}` },
      { h: 'Request Date', f: (m) => dd(m.date) },
      { h: 'Business Unit', f: (m) => esc(buName(s, mtOrg(s, m))) },
      { h: 'Outlet', f: (m) => esc(S.orgName(s, mtOrg(s, m))) },
      { h: 'Asset Code', f: (m) => assetLink(ctx, m.asset) },
      { h: 'Asset Name', f: (m) => esc(assetName(s, m.asset, m)) },
      { h: 'Maintenance Type', f: (m) => esc(M.TYPES[typeOf(m)]) },
      { h: 'Problem Description', f: (m) => `<span class="small">${esc(m.issue)}</span>` },
      { h: 'Priority', f: (m) => `<span class="badge ${m.priority === 'HIGH' ? 'bad' : m.priority === 'MEDIUM' ? 'warn' : ''}">${esc(M.PRIORITY[m.priority] || m.priority)}</span>` },
      { h: 'Required Date', f: (m) => (m.requiredDate ? dd(m.requiredDate) : NA('Tidak diisi pengaju')) },
      { h: 'Warranty Status', f: (m) => bdg(WAR, m.asset ? warranty(s, S.asset(s, m.asset)).k : 'NA') },
      { h: 'Requested By', f: (m) => who(s, m.reporter) },
      { h: 'Reviewed By', f: (m) => (m.reviewedBy ? who(s, m.reviewedBy) : dash) },
      { h: 'Approved By', f: (m) => (m.approval === 'NOT_REQUIRED' ? '<span class="badge info" title="No Cost Required — approval Accounting tidak diperlukan">Not required</span>' : m.approvedBy ? who(s, m.approvedBy) : dash) },
      { h: 'Request Status', f: (m) => bdg(MTST, m.status, 'nv55-mtst') },
      { h: 'Aksi', f: (m) => reqActs(ctx, m) },
    ], page, { empty: 'Tidak ada request sesuai filter.', rowCls: (m) => (m.id === ctx.q.id ? 'nv55-hl' : ''), rowAttr: (m) => `data-mt="${esc(m.id)}" data-st="${m.status}"` });
    const prim = ctx.can('mt.create') && isOutletRole(ctx) ? `<button class="btn" data-a="mtNew" id="nv55-new-req">+ Lapor kerusakan / inspeksi</button>` : ctx.role === 'ASSET' ? `<button class="btn" data-a="mtSched" id="nv55-new-sched-req">+ Request rutin dari jadwal</button>` : '';
    return `${filt}<div class="row nv55-head"><span class="tiny muted">Outlet membuat request corrective &amp; inspeksi karena masalah; Asset PIC hanya request rutin terjadwal (POL-01). Approval Accounting hanya untuk Cost Required (POL-02).</span>${prim}</div>
      <div class="card nv55-tcard"><div class="nv55-scroll">${t}</div>${pg.html(page.length)}</div>${exportBar(rows.length)}`;
  }

  /* ================= TAB 3 — Work Order (26 kolom) ================= */
  function woActs(ctx, w) {
    const { s } = ctx;
    const m = woMt(s, w);
    const hold = m.status === 'PENDING_APPROVAL';
    const out = [act('woView', w.id, 'Detail')];
    if (ctx.role === 'PURCHASING' && ['OPEN', 'ASSIGNED'].includes(w.status)) out.push(act('woAssign', w.id, w.status === 'OPEN' ? 'Assign' : 'Ganti pelaksana', 'sm', 'nv55-assign-' + w.id));
    if (ctx.role === 'ASSET') {
      if (hold && woOpen(w)) out.push('<span class="badge gold">Menunggu approval biaya tambahan</span>');
      if (!hold && ['ASSIGNED', 'WAITING_PARTS'].includes(w.status)) out.push(act('woStart', w.id, w.status === 'ASSIGNED' ? 'Mulai' : 'Lanjutkan', 'sm', 'nv55-start-' + w.id));
      if (!hold && ['IN_PROGRESS', 'WAITING_PARTS'].includes(w.status)) out.push(act('woPart', w.id, 'Minta suku cadang'), act('woResult', w.id, 'Input hasil', 'sm', 'nv55-result-' + w.id));
      if (w.status === 'PENDING_VERIFICATION') out.push(act('woVerify', w.id, 'Verifikasi hasil', 'sm', 'nv55-verify-' + w.id));
      if (w.status === 'READY') out.push(act('woDone', w.id, 'Selesaikan WO', 'sm ok', 'nv55-done-' + w.id));
      if (!hold && ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'].includes(w.status)) out.push(act('woReassess', w.id, 'Reassess biaya'));
      if (['OPEN', 'ASSIGNED'].includes(w.status)) out.push(act('woCancel', w.id, 'Batalkan'));
      if (w.status === 'COMPLETED' && ['PENDING', 'RETURNED'].includes(w.costStatus)) out.push(act('woCostInfo', w.id, 'Info biaya'));
    }
    if (ctx.role === 'SUPERVISOR' && w.status === 'PENDING_CONFIRMATION' && (ctx.user.scope || []).includes(woOrg(s, w))) out.push(act('woConfirm', w.id, 'Konfirmasi fungsi', 'sm', 'nv55-confirm-' + w.id));
    if (ctx.role === 'FINANCE' && isApprover(ctx) && w.status === 'COMPLETED' && w.costStatus === 'PENDING') out.push(act('woCost', w.id, 'Verifikasi biaya', 'sm', 'nv55-vcost-' + w.id));
    return `<div class="row nv55-acts">${out.join('')}</div>`;
  }
  function woTab(ctx) {
    const { s, L } = ctx;
    const rows = woRows(ctx);
    const pg = pager(L, 'WO', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'w', `${scopeSel(ctx, 'w')}${perSel(ctx, 'w', 'Periode (tanggal WO)')}${typeSel(ctx, 'w')}${vendSel(ctx, 'w')}${sel('nv55-w-st', 'w_st', 'Work Order Status', 'Semua status', [['ACTIVE', 'Aktif (Open s/d Ready)'], ['COSTPEND', 'Selesai — biaya belum diverifikasi'], ...Object.entries(WOST).map(([k, v]) => [k, v[0]])], L.w_st)}`, 'Cari nomor WO / request, kode / nama aset, teknisi / vendor…');
    const t = ui.table([
      { h: 'Work Order Number', f: (w) => `<button class="link mono small" data-a="woView" data-p="${esc(w.id)}">${esc(w.id)}</button>` },
      { h: 'Ref. Maintenance Request', f: (w) => `<button class="link mono small" data-a="mtView" data-p="${esc(w.mt)}">${esc(w.mt)}</button>` },
      { h: 'Work Order Date', f: (w) => (w.date || (w.history[0] || {}).ts ? dd(w.date || w.history[0].ts) : NA('Data lama — tidak tercatat')) },
      { h: 'Business Unit', f: (w) => esc(buName(s, woOrg(s, w))) },
      { h: 'Outlet', f: (w) => esc(S.orgName(s, woOrg(s, w))) },
      { h: 'Asset Code', f: (w) => assetLink(ctx, w.asset) },
      { h: 'Asset Name', f: (w) => esc(assetName(s, w.asset, woMt(s, w))) },
      { h: 'Maintenance Type', f: (w) => esc(M.TYPES[typeOf(woMt(s, w))]) },
      { h: 'Work Description', f: (w) => `<span class="small">${esc(w.desc || woMt(s, w).issue || '')}</span>` },
      { h: 'Priority', f: (w) => esc(M.PRIORITY[w.priority || woMt(s, w).priority] || '—') },
      { h: 'Technician / Vendor', f: (w) => (w.assignee ? esc(w.assignee) : '<span class="muted small">Belum ditetapkan Purchasing</span>') },
      { h: 'Target Completion Date', f: (w) => (w.target ? dd(w.target) : NA('Tidak ditetapkan')) },
      { h: 'Actual Start Date', f: (w) => (w.actualStart ? dd(w.actualStart) : w.legacy ? NA('Data lama — tidak tercatat') : dash) },
      { h: 'Actual Completion Date', f: (w) => (w.actualFinish ? dd(w.actualFinish) : w.legacy && w.completedAt ? dd(w.completedAt) : dash) },
      { h: 'Estimated Cost', num: true, f: (w) => { const e = S.woEstimate(s, w); return e === null ? NA() : e === 0 ? '<span class="small">Rp 0 · No Cost</span>' : U.rp(e); } },
      { h: 'Actual Cost', num: true, f: (w) => { const a = actualCost(s, w); return a === null ? (w.status === 'COMPLETED' ? '<span class="badge warn" title="Menunggu verifikasi Accounting — bukan nol">Pending</span>' : dash) : U.rp(a); } },
      { h: 'Procurement Status', f: (w) => { const p = procStatus(s, w); return p.k === 'NONE' ? `<span class="small muted">${esc(p.label)}</span>` : `<button class="link small" data-a="woTrack" data-p="${esc(w.id)}">${esc(p.label)}</button>`; } },
      { h: 'Created By', f: (w) => who(s, w.createdBy || lastBy(w, 'CREATE')) },
      { h: 'Assigned By', f: (w) => (w.assignedBy ? who(s, w.assignedBy) : w.legacy && w.assignee ? NA('Data lama: dipilih saat WO dibuat') : dash) },
      { h: 'Result Submitted By', f: (w) => { const r = lastResult(w); return r ? `${who(s, r.by)}<div class="tiny muted">proxy teknisi/vendor</div>` : w.legacy && w.status === 'COMPLETED' ? NA('Data lama — tidak tercatat') : dash; } },
      { h: 'Verified By', f: (w) => (w.verifiedBy ? who(s, w.verifiedBy) : w.legacy && w.status === 'COMPLETED' ? NA('Data lama') : dash) },
      { h: 'Outlet Confirmation', f: (w) => { const c = lastConf(w); return c ? `<span class="badge ${FUNCB[c.result]}">${esc(M.FUNC[c.result])}</span><div class="tiny muted">${who(s, c.by)}</div>` : w.legacy && w.status === 'COMPLETED' ? NA('Data lama') : dash; } },
      { h: 'Cost Verification Status', f: (w) => (w.costStatus ? bdg(COSTST, w.costStatus) : dash) },
      { h: 'Completed By', f: (w) => (w.completedBy ? who(s, w.completedBy) : w.legacy && w.status === 'COMPLETED' ? NA('Data lama') : dash) },
      { h: 'Work Order Status', f: (w) => bdg(WOST, w.status, 'nv55-wost') },
      { h: 'Aksi', f: (w) => woActs(ctx, w) },
    ], page, { empty: 'Tidak ada work order sesuai filter.', rowCls: (w) => (w.id === ctx.q.id ? 'nv55-hl' : ''), rowAttr: (w) => `data-wo="${esc(w.id)}" data-st="${w.status}" data-cost="${esc(w.costStatus || '')}"` });
    return `${filt}<div class="row nv55-head"><span class="tiny muted">WO dibuat Asset PIC dari request yang sudah direview (dan disetujui Accounting bila Cost Required). Teknisi / vendor ditetapkan Purchasing. Hasil dicatat Asset PIC sebagai proxy teknisi/vendor (D3); konfirmasi fungsi oleh Supervisor outlet. WO dapat Completed walau biaya masih Pending (POL-03).</span></div>
      <div class="card nv55-tcard"><div class="nv55-scroll">${t}</div>${pg.html(page.length)}</div>${exportBar(rows.length)}`;
  }

  /* ================= TAB 4 — Maintenance Schedule (16 kolom) ================= */
  function schActs(ctx, x) {
    const { s } = ctx;
    const out = [act('msView', x.id, 'Detail')];
    if (ctx.role === 'ASSET') {
      if (x.status !== 'CANCELLED') out.push(act('msEdit', x.id, 'Edit'));
      const open = s.maintenance.some((m) => m.schedule === x.id && m.occ === x.next && M.MT_OPEN.includes(m.status));
      if (x.status === 'ACTIVE' && !open) out.push(act('mtFromMs', x.id, 'Buat request', 'sm', 'nv55-msreq-' + x.id));
      if (x.status === 'ACTIVE' && open) out.push('<span class="badge info">Request aktif</span>');
      if (x.status !== 'CANCELLED') out.push(act('msStatus', x.id, x.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'));
    }
    return `<div class="row nv55-acts">${out.join('')}</div>`;
  }
  const freqTxt = (x) => `Setiap ${x.freq} ${M.UNITS[x.unit].toLowerCase()}`;
  function schTab(ctx) {
    const { s, L } = ctx;
    const rows = schRows(ctx);
    const pg = pager(L, 'SCH', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 's', `${scopeSel(ctx, 's')}${sel('nv55-s-per', 's_per', 'Periode (next maintenance)', null, Object.entries(SPERIODS), L.s_per)}${sel('nv55-s-cat', 's_cat', 'Asset Category', 'Semua kategori', cats(s), L.s_cat)}${sel('nv55-s-st', 's_st', 'Schedule Status', 'Semua status', [['DUE', 'Upcoming + Due Today'], ...Object.entries(SCHST).map(([k, v]) => [k, v[0]])], L.s_st)}${sel('nv55-s-rem', 's_rem', 'Reminder Status', 'Semua reminder', Object.entries(REMST).map(([k, v]) => [k, v[0]]), L.s_rem)}`, 'Cari nomor jadwal, kode / nama aset, aktivitas…');
    const t = ui.table([
      { h: 'Maintenance Schedule Number', f: (x) => `<button class="link mono small" data-a="msView" data-p="${esc(x.id)}">${esc(x.id)}</button>${x.migrated ? '<div class="tiny muted">migrasi data lama</div>' : ''}` },
      { h: 'Asset Code', f: (x) => assetLink(ctx, x.asset) },
      { h: 'Asset Name', f: (x) => esc(assetName(s, x.asset)) },
      { h: 'Business Unit', f: (x) => esc(buName(s, (S.asset(s, x.asset) || {}).org)) },
      { h: 'Outlet', f: (x) => esc(S.orgName(s, (S.asset(s, x.asset) || {}).org)) },
      { h: 'Location', f: (x) => `<span class="small">${esc((S.asset(s, x.asset) || {}).location || '—')}</span>` },
      { h: 'Maintenance Activity', f: (x) => esc(x.activity) },
      { h: 'Maintenance Frequency', f: (x) => esc(freqTxt(x)) },
      { h: 'Schedule Method', f: (x) => esc(M.METHODS[x.method]) },
      { h: 'Last Maintenance Date', f: (x) => (x.lastDone ? dd(x.lastDone) : NA('Belum pernah — jadwal awal')) },
      { h: 'Next Maintenance Date', f: (x) => (x.status === 'ACTIVE' ? dd(x.next) : NA('Jadwal tidak aktif')) },
      { h: 'Remaining Days', num: true, f: (x) => { const r = S.msRemaining(s, x); return r === null ? NA('Jadwal tidak aktif') : `<b class="${r < 0 ? 'bad-t' : ''}">${r === 0 ? '0 · Due Today' : r}</b>`; } },
      { h: 'Responsible PIC', f: (x) => who(s, x.pic) },
      { h: 'Reminder Status', f: (x) => { const k = S.msRemStatus(s, x); const r = S.msReminder(s, x); return `${bdg(REMST, k, 'nv55-remst')}${r ? `<div class="tiny muted">${esc(r.type)} (${esc(M.REMINDERS[r.ev])})</div>` : ''}`; } },
      { h: 'Schedule Status', f: (x) => bdg(SCHST, S.msState(s, x), 'nv55-msst') },
      { h: 'Aksi', f: (x) => schActs(ctx, x) },
    ], page, { empty: 'Tidak ada jadwal sesuai filter.', rowCls: (x) => (x.id === ctx.q.ms ? 'nv55-hl' : ''), rowAttr: (x) => `data-ms="${esc(x.id)}" data-st="${S.msState(s, x)}"` });
    const prim = ctx.role === 'ASSET' ? `<button class="btn" data-a="msNew" id="nv55-new-ms">+ Jadwal baru</button>` : '';
    return `${filt}<div class="row nv55-head"><span class="tiny muted">Jadwal = sumber tunggal tanggal maintenance untuk NV-01, NV-03, NV-53 &amp; NV-54. Reminder dihitung dari jadwal pada tanggal sistem (${dd(s.meta.demoDate)}) dan tampil di NV-03 untuk Asset PIC — engine pengiriman terjadwal (jam kirim, email/push) ${BLK('Butuh backend scheduler')}. Reminder tidak pernah membuat request otomatis.</span>${prim}</div>
      <div class="card nv55-tcard"><div class="nv55-scroll">${t}</div>${pg.html(page.length)}</div>${exportBar(rows.length)}`;
  }

  /* ================= TAB 5 — Maintenance History (21 kolom, view only) ================= */
  function hisTab(ctx) {
    const { s, L } = ctx;
    const rows = hisRows(ctx);
    const pg = pager(L, 'HIS', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'h', `${scopeSel(ctx, 'h')}${perSel(ctx, 'h', 'Periode (tanggal selesai)')}${typeSel(ctx, 'h')}${vendSel(ctx, 'h')}${sel('nv55-h-st', 'h_st', 'Final Status', 'Semua status', [['COMPLETED', 'Completed (semua)'], ...Object.entries(FINAL).map(([k, v]) => [k, v[0]])], L.h_st)}`, 'Cari nomor WO / request, kode / nama aset, teknisi / vendor…');
    const t = ui.table([
      { h: 'Work Order Reference', f: (w) => `<button class="link mono small" data-a="woView" data-p="${esc(w.id)}">${esc(w.id)}</button>` },
      { h: 'Ref. Maintenance Request', f: (w) => `<span class="mono small">${esc(w.mt)}</span>` },
      { h: 'Asset Code', f: (w) => assetLink(ctx, w.asset) },
      { h: 'Asset Name', f: (w) => esc(assetName(s, w.asset, woMt(s, w))) },
      { h: 'Business Unit', f: (w) => esc(buName(s, woOrg(s, w))) },
      { h: 'Outlet', f: (w) => esc(S.orgName(s, woOrg(s, w))) },
      { h: 'Maintenance Type', f: (w) => esc(M.TYPES[typeOf(woMt(s, w))]) },
      { h: 'Work Description', f: (w) => `<span class="small">${esc(w.desc || woMt(s, w).issue || '')}</span>` },
      { h: 'Technician / Vendor', f: (w) => (w.assignee ? esc(w.assignee) : dash) },
      { h: 'Start Date', f: (w) => (w.actualStart ? dd(w.actualStart) : w.legacy ? NA('Data lama') : dash) },
      { h: 'Completion Date', f: (w) => (w.status === 'CANCELLED' ? dash : dd(w.actualFinish || w.completedAt)) },
      { h: 'Maintenance Result', f: (w) => { const r = lastResult(w); return r ? `<span class="small">${esc(r.result)}</span>` : w.legacy && w.notes ? `<span class="small">${esc(w.notes)}</span><div class="tiny muted">catatan lama</div>` : dash; } },
      { h: 'Spare Part Cost', num: true, f: (w) => { if (!(w.parts || []).length) return w.legacy ? NA('Data lama — suku cadang tidak tercatat per WO') : 'Rp 0'; const p = S.woPartCost(s, w); return p.known ? U.rp(p.value) + (p.pending ? '<div class="tiny muted">sebagian belum di-issue</div>' : '') : '<span class="badge warn">Pending issue</span>'; } },
      { h: 'Service Cost', num: true, f: (w) => (['VERIFIED', 'NO_COST'].includes(w.costStatus) ? U.rp(w.serviceCost || 0) : w.status === 'CANCELLED' ? dash : '<span class="badge warn" title="Belum diverifikasi Accounting">Pending</span>') },
      { h: 'Total Actual Cost', num: true, f: (w) => { const a = actualCost(s, w); return a === null ? (w.status === 'CANCELLED' ? dash : '<span class="badge warn">Pending</span>') : `<b>${U.rp(a)}</b>`; } },
      { h: 'Verified By', f: (w) => (w.verifiedBy ? who(s, w.verifiedBy) : w.legacy ? NA('Data lama') : dash) },
      { h: 'Outlet Confirmation', f: (w) => { const c = lastConf(w); return c ? `<span class="badge ${FUNCB[c.result]}">${esc(M.FUNC[c.result])}</span>` : w.legacy ? NA('Data lama') : dash; } },
      { h: 'Completed By', f: (w) => (w.completedBy ? who(s, w.completedBy) : w.legacy && w.status === 'COMPLETED' ? NA('Data lama') : dash) },
      { h: 'Cost Verification Status', f: (w) => (w.costStatus ? bdg(COSTST, w.costStatus) : dash) },
      { h: 'Final Status', f: (w) => bdg(FINAL, finalOf(w), 'nv55-final') },
      { h: 'Aksi', f: (w) => `<div class="row nv55-acts">${act('woView', w.id, 'Detail')}${ctx.role === 'FINANCE' && isApprover(ctx) && w.costStatus === 'PENDING' ? act('woCost', w.id, 'Verifikasi biaya', 'sm') : ''}</div>` },
    ], page, { empty: 'Belum ada histori maintenance sesuai filter.', rowAttr: (w) => `data-wo="${esc(w.id)}" data-final="${finalOf(w)}"` });
    return `${filt}<p class="tiny muted">View only. WO Completed dengan biaya Pending tetap tampil (dan selalu tampil walau di luar periode) sampai Accounting memverifikasi. Verifikasi biaya kemudian tidak mengubah tanggal selesai fisik.</p>
      <div class="card nv55-tcard"><div class="nv55-scroll">${t}</div>${pg.html(page.length)}</div>${exportBar(rows.length)}`;
  }

  /* ---------- detail modals (read-only) ---------- */
  function mtModal(ctx, id) {
    const s = HAWK.store.state;
    const m = s.maintenance.find((x) => x.id === id);
    if (!m) return ui.toast('Request tidak ditemukan', 'bad');
    const a = S.asset(s, m.asset);
    const w = warranty(s, a);
    const photos = (m.photos || []).map((p, i) => `<img class="nv55-thumb" src="${p}" alt="Bukti ${i + 1}">`).join('') || '<span class="small muted">Tidak ada foto</span>';
    const body = `<div class="stack nv55-modal" id="nv55-mtd">${kv([
      ['Request Number', `<span class="mono">${esc(m.id)}</span>`], ['Request Date', U.datetime(m.date)], ['Business Unit', esc(buName(s, mtOrg(s, m)))], ['Outlet', esc(S.orgName(s, mtOrg(s, m)))],
      ['Asset', a ? `${esc(a.id)} · ${esc(a.name)}` : `Area fasilitas: ${esc(m.area)}`], ['Maintenance Type', esc(M.TYPES[typeOf(m)])], ['Schedule Reference', m.schedule ? `${esc(m.schedule)} · jatuh tempo ${dd(m.occ)}` : 'Tidak ada (bukan request terjadwal)'],
      ['Priority', esc(M.PRIORITY[m.priority] || m.priority)], ['Required Date', m.requiredDate ? dd(m.requiredDate) : NA()], ['Problem / Request Description', esc(m.issue)], ['Reason', m.reason ? esc(m.reason) : dash],
      ['Supporting Evidence', photos], ['Warranty', a ? `${bdg(WAR, w.k)} ${a.warranty ? 'berakhir ' + dd(a.warranty) : ''} <span class="tiny muted">Cakupan garansi & dokumen ${BLK('Tidak ada data cakupan / dokumen garansi')} — garansi aktif ≠ otomatis gratis</span>` : NA()],
      ['Requested By', who(s, m.reporter)], ['Request Status', bdg(MTST, m.status)],
    ])}
      <h4>Review &amp; biaya</h4>${kv([['Reviewed By', m.reviewedBy ? `${who(s, m.reviewedBy)} · ${U.datetime(m.reviewedAt)}` : dash], ['Review Note', m.reviewNote ? esc(m.reviewNote) : dash], ['Cost Requirement', m.costReq ? esc(M.COST_REQ[m.costReq]) : dash], ['Estimated Cost', m.estimate === null || m.estimate === undefined ? NA() : U.rp(m.estimate)], ['Accounting Approval', m.approval === 'NOT_REQUIRED' ? 'Not required (No Cost Required)' : m.approval ? `${esc(m.approval)}${m.approvedBy ? ' · ' + who(s, m.approvedBy) : ''}${m.approvalNote ? ' — ' + esc(m.approvalNote) : ''}` : dash], ['Work Order', m.wo ? `<span class="mono">${esc(m.wo)}</span>` : dash]])}
      ${(m.costHistory || []).length ? `<h4>Riwayat klasifikasi biaya</h4><ul class="nv55-tl" id="nv55-costhist">${m.costHistory.map((h) => `<li><b>${esc(h.from ? M.COST_REQ[h.from] || h.from : '—')} → ${esc(M.COST_REQ[h.to] || h.to)}</b> ${h.estimate !== null && h.estimate !== undefined ? U.rp(h.estimate) : ''}${h.reassess ? ' <span class="badge gold">Reassessment</span>' : ''}<div class="tiny muted">${who(s, h.by)} · ${U.datetime(h.ts)}${h.note ? ' — ' + esc(h.note) : ''}</div></li>`).join('')}</ul>` : ''}
      <h4>Audit trail</h4><ul class="nv55-tl">${(m.history || []).map((h) => `<li><b>${esc(h.action)}</b> <span class="tiny muted">${who(s, h.by)} · ${U.datetime(h.ts)}${h.note ? ' — ' + esc(h.note) : ''}</span></li>`).join('') || '<li class="muted">—</li>'}</ul></div>`;
    ui.openModal('Maintenance Request ' + m.id, body, '<button class="btn ghost" data-close-modal>Tutup</button>');
  }
  function trackTable(s, w) {
    const t = S.woPartTrack(s, w);
    if (!t.length) return '<p class="small muted">Tidak ada permintaan suku cadang / jasa untuk WO ini.</p>';
    return `<div class="nv55-scroll">${ui.table([
      { h: 'Required Item', f: (x) => esc(S.itemName(s, x.item)) }, { h: 'Qty', num: true, f: (x) => x.qty }, { h: 'Unit', f: (x) => esc(x.unit) },
      { h: 'Stock Availability', num: true, f: (x) => U.num(x.avail) }, { h: 'MRF', f: (x) => (x.mrf ? `<span class="mono small">${esc(x.mrf.id)}</span> ${ui.status(x.mrf.status)}` : NA()) },
      { h: 'Stock Issue Ref.', f: (x) => (x.issues.length ? x.issues.map((l) => `<span class="mono small">${esc(l.id)}</span>`).join(', ') : dash) },
      { h: 'PR Ref.', f: (x) => (x.mrf ? `<span class="mono small">${esc(x.mrf.id)}</span>` : dash) },
      { h: 'PO Ref.', f: (x) => (x.pos.length ? x.pos.map((p) => `<span class="mono small">${esc(p.id)}</span>`).join(', ') : dash) },
      { h: 'Ordered', num: true, f: (x) => (x.pos.length ? x.ordered : dash) }, { h: 'Received', num: true, f: (x) => (x.pos.length ? x.received : dash) }, { h: 'Outstanding', num: true, f: (x) => (x.pos.length ? x.outstanding : dash) },
      { h: 'Receiving Ref.', f: (x) => (x.grns.length ? x.grns.map((g) => `<span class="mono small">${esc(g.id)}</span>`).join(', ') : dash) },
      { h: 'Bill Ref.', f: (x) => (x.bills.length ? x.bills.map((b) => `<span class="mono small">${esc(b.id)}</span>`).join(', ') : dash) },
      { h: 'Procurement Status', f: (x) => `<span class="badge">${esc(x.status)}</span>` }, { h: 'ETA', f: (x) => (x.eta ? dd(x.eta) : NA('Tidak ada tanggal janji PO')) },
    ], t)}</div><p class="tiny muted">Relasi lewat nomor dokumen (WO → MRF → transfer / stock issue / PO → GRN → Bill), bukan nama item. Outstanding = max(0, dipesan − diterima) per baris PO untuk MRF ini. Pembelian jasa eksternal lewat PO ${BLK('PO hanya untuk barang')}.</p>`;
  }
  function woModal(ctx, id) {
    const s = HAWK.store.state;
    const w = s.workOrders.find((x) => x.id === id);
    if (!w) return ui.toast('WO tidak ditemukan', 'bad');
    const m = woMt(s, w);
    const pc = S.woPartCost(s, w);
    const res = (w.results || []).map((r, i) => `<li><b>Hasil #${i + 1}: ${esc(r.result)}</b> · kondisi aktual ${esc(r.condition)}<div class="tiny">${dd(r.start)} – ${dd(r.finish)} · ${esc(r.work)}${r.partsUsed ? ' · suku cadang: ' + esc(r.partsUsed) : ''}${r.service ? ' · jasa: ' + esc(r.service) : ''}${r.reportedCost !== null && r.reportedCost !== undefined ? ' · biaya dilaporkan ' + U.rp(r.reportedCost) : ''}</div><div class="tiny muted">Dicatat ${who(s, r.by)} (proxy teknisi/vendor) · ${U.datetime(r.at)}${r.verify ? ` · Verifikasi: <b>${r.verify.decision === 'OK' ? 'OK' : 'Rework'}</b> oleh ${who(s, r.verify.by)}${r.verify.note ? ' — ' + esc(r.verify.note) : ''}` : ''}</div>${(r.photos || []).map((p) => `<img class="nv55-thumb" src="${p}" alt="Bukti">`).join('')}</li>`).join('');
    const conf = (w.confirmations || []).map((c) => `<li><span class="badge ${FUNCB[c.result]}">${esc(M.FUNC[c.result])}</span> <span class="tiny muted">${who(s, c.by)} · ${U.datetime(c.at)}${c.feedback ? ' — ' + esc(c.feedback) : ''}</span></li>`).join('');
    const body = `<div class="stack nv55-modal" id="nv55-wod">${kv([
      ['Work Order', `<span class="mono">${esc(w.id)}</span> ${bdg(WOST, w.status)}`], ['Maintenance Request', `<span class="mono">${esc(w.mt)}</span>${m.schedule ? ` · jadwal ${esc(m.schedule)}` : ''}`], ['Asset', `${esc(w.asset || '')} ${esc(assetName(s, w.asset, m))}`], ['Maintenance Type', esc(M.TYPES[typeOf(m)])],
      ['Work Description', esc(w.desc || m.issue)], ['Required Spare Part / Service', w.needs ? esc(w.needs) : dash], ['Target Completion', w.target ? dd(w.target) : NA()], ['Technician / Vendor', w.assignee ? `${esc(w.assignee)}${w.assignedBy ? ` <span class="tiny muted">oleh ${who(s, w.assignedBy)} · ${U.datetime(w.assignedAt)}${w.planStart ? ' · rencana mulai ' + dd(w.planStart) : ''}${w.assignNote ? ' — ' + esc(w.assignNote) : ''}</span>` : ''}` : 'Belum ditetapkan Purchasing'],
      ['Actual Start / Completion', `${w.actualStart ? dd(w.actualStart) : '—'} / ${w.actualFinish ? dd(w.actualFinish) : '—'}`], ['Completed', w.completedAt ? `${U.datetime(w.completedAt)} · ${who(s, w.completedBy)}` : dash],
    ])}
      <h4>Hasil, verifikasi &amp; konfirmasi outlet</h4>${res || conf ? `<ul class="nv55-tl" id="nv55-results">${res}${conf}</ul>` : `<p class="small muted">${w.legacy ? 'Data lama (sebelum NV-55): hasil / verifikasi / konfirmasi tidak tercatat. Catatan: ' + esc(w.notes || '—') : 'Belum ada hasil.'}</p>`}
      <h4>Suku cadang &amp; jasa</h4>${trackTable(s, w)}
      <h4>Biaya</h4>${kv([['Estimated Cost', S.woEstimate(s, w) === null ? NA() : U.rp(S.woEstimate(s, w))], ['Approved Cost', m.approvedEstimate ? U.rp(m.approvedEstimate) : m.approval === 'NOT_REQUIRED' ? 'Not required' : dash], ['Actual Spare Part Cost', (w.parts || []).length ? (pc.known ? U.rp(pc.value) + (pc.pending ? ' (sebagian belum di-issue)' : '') : 'Pending issue') : 'Rp 0'], ['Actual Service Cost', ['VERIFIED', 'NO_COST'].includes(w.costStatus) ? U.rp(w.serviceCost || 0) : 'Pending verifikasi'], ['Other Maintenance Cost', BLK('Tidak ada sumber biaya lain')], ['Total Actual Cost', actualCost(s, w) === null ? 'Pending' : `<b>${U.rp(actualCost(s, w))}</b>`], ['Source References', [w.costRef, w.costJournal, ...(w.parts || []).map((p) => p.mrf)].filter(Boolean).map((x) => `<span class="mono small">${esc(x)}</span>`).join(', ') || dash], ['Info biaya Asset PIC', w.costInfo ? `${U.rp(w.costInfo.amount)} · ${esc(w.costInfo.ref)}` : dash], ['Cost Verification Status', w.costStatus ? bdg(COSTST, w.costStatus) : dash], ['Verified By', w.costVerifiedBy ? `${who(s, w.costVerifiedBy)} · ${U.datetime(w.costVerifiedAt)}` : dash], ['Verification Notes', w.costNote ? esc(w.costNote) : dash]])}
      <p class="tiny muted">Selesai fisik tidak berarti tagihan diterima, beban diposting, supplier dibayar, atau biaya terverifikasi. Jurnal beban jasa dibuat saat Accounting memverifikasi (posting di NV-51); suku cadang sudah dibukukan lewat jurnal pemakaian MRF dan tidak dijurnal ulang.</p>
      <h4>Audit trail</h4><ul class="nv55-tl">${(w.history || []).map((h) => `<li><b>${esc(h.action)}</b> <span class="tiny muted">${who(s, h.by)} · ${U.datetime(h.ts)}${h.note ? ' — ' + esc(h.note) : ''}</span></li>`).join('') || '<li class="muted">—</li>'}</ul></div>`;
    ui.openModal('Work Order ' + w.id, body, '<button class="btn ghost" data-close-modal>Tutup</button>');
  }
  function msModal(ctx, id) {
    const s = HAWK.store.state;
    const x = (s.mschedules || []).find((v) => v.id === id);
    if (!x) return ui.toast('Jadwal tidak ditemukan', 'bad');
    const rem = S.msReminder(s, x);
    const body = `<div class="stack nv55-modal" id="nv55-msd">${kv([
      ['Schedule', `<span class="mono">${esc(x.id)}</span> ${bdg(SCHST, S.msState(s, x))}`], ['Asset', `${esc(x.asset)} · ${esc(assetName(s, x.asset))}`], ['Maintenance Activity', esc(x.activity)], ['Frequency', esc(freqTxt(x))], ['Schedule Method', esc(M.METHODS[x.method])],
      ['Initial / Anchor Date', dd(x.anchor)], ['Last Completed Maintenance', x.lastDone ? dd(x.lastDone) : NA('Belum pernah')], ['Next Maintenance Date', x.status === 'ACTIVE' ? dd(x.next) : NA('Tidak aktif')], ['Remaining Days', S.msRemaining(s, x) === null ? NA() : String(S.msRemaining(s, x))], ['Responsible PIC', who(s, x.pic)],
      ['Reminder Setting', Object.entries(M.REMINDERS).map(([k, l]) => `<span class="badge ${(x.reminders || {})[k] ? 'ok' : ''}">${esc(l)} ${(x.reminders || {})[k] ? 'ON' : 'OFF'}</span>`).join(' ')], ['Reminder hari ini', rem ? `${esc(rem.type)} (${esc(M.REMINDERS[rem.ev])}) → NV-03 ${who(s, x.pic)}` : 'Tidak ada'], ['Notes', x.note ? esc(x.note) : dash],
    ])}
      <h4>Riwayat occurrence</h4>${x.occ.length ? `<ul class="nv55-tl" id="nv55-occ">${x.occ.map((o) => `<li>Jatuh tempo ${dd(o.due)} → selesai ${dd(o.doneOn)} · <span class="mono small">${esc(o.wo)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada occurrence yang diselesaikan lewat NV-55.</p>'}
      <h4>Audit trail</h4><ul class="nv55-tl">${(x.history || []).map((h) => `<li><b>${esc(h.action)}</b> <span class="tiny muted">${who(s, h.by)} · ${U.datetime(h.ts)}${h.note ? ' — ' + esc(h.note) : ''}</span></li>`).join('')}</ul></div>`;
    ui.openModal('Maintenance Schedule ' + x.id, body, `${ctx.role === 'ASSET' && x.status === 'ACTIVE' ? `<button class="btn ghost" data-a="mtFromMs" data-p="${esc(x.id)}">Buat request rutin</button>` : ''}<button class="btn ghost" data-close-modal>Tutup</button>`);
  }

  /* ---------- form modals (transaksi lewat HAWK.api) ---------- */
  const phStore = (L) => (L.ph = L.ph || {});
  const SAMPLE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#d9d4c7"/><rect x="30" y="20" width="60" height="40" rx="4" fill="#8a7a5c"/><text x="60" y="84" font-size="8" text-anchor="middle" fill="#4a4030">FOTO CONTOH (DEMO)</text></svg>');
  const picker = (L, key) => { const ph = phStore(L)[key] || []; return `<div class="nv55-ph" id="nv55-ph-${key}">${ph.map((p, i) => `<span class="nv55-phi"><img src="${p}" alt="Foto ${i + 1}"><button class="btn sm ghost" data-a="phDel" data-k="${key}" data-i="${i}" aria-label="Hapus foto">✕</button></span>`).join('')}${ph.length < 3 ? `<label class="btn sm ghost">📷 Tambah foto<input type="file" accept="image/*" data-ch="phFile" data-k="${key}" hidden></label><button class="btn sm ghost" data-a="phSample" data-k="${key}" id="nv55-phs-${key}">🖼 Pakai foto contoh</button>` : ''}<span class="tiny muted">Foto DEMO (maks 3). Dokumen PDF ${BLK('Penyimpanan dokumen belum tersedia')}</span></div>`; };
  const phRefresh = (L, key) => { const el = document.getElementById('nv55-ph-' + key); if (el) el.outerHTML = picker(L, key); };
  const fld = (label, inner, hint) => `<div class="field"><label>${label}</label>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  const inp = (id, v, attrs) => `<input class="inp" id="${id}" value="${esc(v === undefined || v === null ? '' : v)}" ${attrs || ''}>`;
  const area = (id, v, ph) => `<textarea class="inp" id="${id}" rows="2" placeholder="${esc(ph || '')}">${esc(v || '')}</textarea>`;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const foot = (a, p, label, cls) => `<button class="btn ghost" data-close-modal>Batal</button><button class="btn ${cls || ''}" data-a="${a}" data-p="${esc(p || '')}" id="nv55-go">${esc(label)}</button>`;
  const run = (ctx, op, payload, msg, after) => { const r = ctx.act(op, payload, msg, after); if (r.ok) ui.closeModal(); return r; };

  function mtNewModal(ctx, assetId) {
    const { s } = ctx;
    phStore(ctx.L).req = [];
    const as = s.assets.filter((a) => a.status === 'ACTIVE' && (ctx.user.scope || []).includes(a.org));
    ui.openModal('Lapor kerusakan / inspeksi (Outlet)', `<div class="stack" id="nv55-mtform">
      ${fld('Aset', `<select class="inp" id="nv55-f-asset"><option value="">— Area fasilitas (tanpa aset terdaftar) —</option>${opts(as.map((a) => [a.id, `${a.id} · ${a.name}`]), assetId)}</select>`)}
      ${fld('Area / fasilitas (bila tanpa aset)', inp('nv55-f-area', ''))}
      <div class="grid g2">${fld('Maintenance Type', `<select class="inp" id="nv55-f-kind">${opts([['DAMAGE', 'Corrective Maintenance (kerusakan aset)'], ['FACILITY', 'Corrective Maintenance (fasilitas)'], ['INSPECTION', 'Inspection (karena masalah)']], 'DAMAGE')}</select>`)}${fld('Priority', `<select class="inp" id="nv55-f-prio">${opts(Object.entries(M.PRIORITY), 'MEDIUM')}</select>`)}</div>
      ${fld('Problem / Request Description *', area('nv55-f-issue', '', 'Contoh: AC menetes & kurang dingin'))}${fld('Reason', area('nv55-f-reason', '', 'Dampak ke layanan / alasan perlu segera'))}
      ${fld('Required Date', inp('nv55-f-req', '', 'type="date"'))}${fld('Supporting Evidence', picker(ctx.L, 'req'))}
      <p class="tiny muted">Request masuk ke review Asset PIC. Tidak ada auto-submit.</p></div>`, foot('mtNewGo', '', 'Kirim request'));
  }
  function mtSchedModal(ctx, msId) {
    const { s } = ctx;
    const list = msAll(ctx).filter((x) => x.status === 'ACTIVE' && !s.maintenance.some((m) => m.schedule === x.id && m.occ === x.next && M.MT_OPEN.includes(m.status)));
    if (!list.length) return ui.toast('Tidak ada jadwal aktif tanpa request terbuka', 'warn');
    const cur = list.find((x) => x.id === msId) || list[0];
    ui.openModal('Request maintenance rutin terjadwal (Asset PIC)', `<div class="stack" id="nv55-msreqform">
      ${fld('Maintenance Schedule *', `<select class="inp" id="nv55-f-ms">${opts(list.map((x) => [x.id, `${x.id} · ${x.asset} ${assetName(s, x.asset)} · ${x.activity} · jatuh tempo ${x.next}`]), cur.id)}</select>`, 'Asset PIC hanya membuat request Preventive / Scheduled Inspection dari jadwal (POL-01).')}
      <div class="grid g2">${fld('Maintenance Type', `<select class="inp" id="nv55-f-kind">${opts([['ROUTINE', 'Preventive Maintenance'], ['INSPECTION', 'Scheduled Inspection']], 'ROUTINE')}</select>`)}${fld('Priority', `<select class="inp" id="nv55-f-prio">${opts(Object.entries(M.PRIORITY), 'LOW')}</select>`)}</div>
      ${fld('Kebutuhan maintenance *', area('nv55-f-issue', cur.activity + ' sesuai jadwal ' + cur.id))}${fld('Required Date', inp('nv55-f-req', cur.next, 'type="date"'))}</div>`, foot('mtSchedGo', '', 'Buat request'));
  }
  function mtRevModal(ctx, id) {
    const s = HAWK.store.state;
    const m = s.maintenance.find((x) => x.id === id);
    const a = S.asset(s, m.asset);
    const prev = s.workOrders.filter((w) => w.asset && w.asset === m.asset && w.status === 'COMPLETED').length;
    ui.openModal('Review request ' + m.id, `<div class="stack" id="nv55-revform">${kv([['Asset', a ? `${esc(a.id)} · ${esc(a.name)}` : esc(m.area)], ['Type', esc(M.TYPES[typeOf(m)])], ['Description', esc(m.issue)], ['Reason', m.reason ? esc(m.reason) : dash], ['Warranty', a ? bdg(WAR, warranty(s, a).k) : NA()], ['Maintenance history', `${prev} WO selesai untuk aset ini`]])}
      ${fld('Keputusan', `<select class="inp" id="nv55-f-dec">${opts([['ACCEPT', 'Terima — tentukan Cost Requirement'], ['RETURN', 'Kembalikan ke pengaju'], ['REJECT', 'Tolak']], 'ACCEPT')}</select>`)}
      <div class="grid g2">${fld('Cost Requirement', `<select class="inp" id="nv55-f-cr">${opts(Object.entries(M.COST_REQ), m.costReq || 'REQUIRED')}</select>`, 'Cost Required: vendor, suku cadang beli / dari stok, biaya lain. No Cost: teknisi internal tanpa suku cadang, atau garansi dengan cakupan terkonfirmasi.')}${fld('Estimated Cost (Rp)', inp('nv55-f-est', m.estimate || '', 'type="number" min="0"'))}</div>
      ${fld('Review notes', area('nv55-f-note', '', 'Wajib untuk No Cost (dasar klasifikasi), Return dan Reject'))}</div>`, foot('mtRevGo', id, 'Simpan review'));
  }
  function mtCostModal(ctx, id) {
    const s = HAWK.store.state;
    const m = s.maintenance.find((x) => x.id === id);
    const last = (m.costHistory || []).slice(-1)[0] || {};
    ui.openModal('Approval biaya ' + m.id, `<div class="stack" id="nv55-costform">${kv([['Asset', esc(assetName(s, m.asset, m))], ['Description', esc(m.issue)], ['Cost Requirement', esc(M.COST_REQ[m.costReq])], ['Estimated Cost', `<b>${U.rp(m.estimate)}</b>${last.reassess ? ` <span class="badge gold">Reassessment — sebelumnya ${U.rp(m.approvedEstimate || 0)}</span>` : ''}`], ['Review Asset PIC', `${who(s, m.reviewedBy)}${m.reviewNote ? ' — ' + esc(m.reviewNote) : ''}`]])}
      ${fld('Keputusan', `<select class="inp" id="nv55-f-dec">${opts([['APPROVE', 'Approve'], ['RETURN', 'Return ke Asset PIC'], ...(m.wo ? [] : [['REJECT', 'Reject']])], 'APPROVE')}</select>`)}${fld('Catatan', area('nv55-f-note', '', 'Wajib untuk Return / Reject'))}
      <p class="tiny muted">Approval biaya maintenance tidak menggantikan approval pengadaan (MRF / PO) yang sudah ada.</p></div>`, foot('mtCostGo', id, 'Simpan keputusan'));
  }
  function woNewModal(ctx, id) {
    const s = HAWK.store.state;
    const m = s.maintenance.find((x) => x.id === id);
    ui.openModal('Buat work order dari ' + m.id, `<div class="stack" id="nv55-woform">${kv([['Asset', esc(assetName(s, m.asset, m))], ['Type', esc(M.TYPES[typeOf(m)])], ['Schedule', m.schedule ? esc(m.schedule) : dash], ['Estimated Cost', m.costReq === 'NO_COST' ? 'Rp 0 · No Cost Required' : U.rp(m.estimate)], ['Approval', m.approval === 'NOT_REQUIRED' ? 'Not required' : `Approved ${who(s, m.approvedBy)}`]])}
      ${fld('Work Description', area('nv55-f-desc', m.issue))}<div class="grid g2">${fld('Target Completion Date', inp('nv55-f-target', m.requiredDate || '', 'type="date"'))}${fld('Required Spare Part / Service', inp('nv55-f-needs', ''))}</div>${fld('Notes', inp('nv55-f-note', ''))}
      <p class="tiny muted">Teknisi / vendor ditetapkan oleh Purchasing setelah WO dibuat (D4).</p></div>`, foot('woNewGo', id, 'Buat WO'));
  }
  function woAssignModal(ctx, id) {
    const s = HAWK.store.state;
    const w = s.workOrders.find((x) => x.id === id);
    ui.openModal('Assign teknisi / vendor ' + w.id, `<div class="stack" id="nv55-assignform">${kv([['Work Order', esc(w.id)], ['Work Description', esc(w.desc || '')], ['Target Completion', w.target ? dd(w.target) : NA()]])}
      ${fld('Technician / Vendor *', `<select class="inp" id="nv55-f-vendor">${opts([['INTERNAL', 'Teknisi internal'], ...s.suppliers.filter((x) => x.status === 'ACTIVE').map((x) => [x.id, `${x.name} · ${x.cat}`])], w.vendor || 'INTERNAL')}</select>`, 'Dari master supplier yang ada — tidak membuat supplier / akun vendor baru.')}
      <div class="grid g2">${fld('Nama teknisi internal', inp('nv55-f-tname', ''))}${fld('Planned start', inp('nv55-f-plan', '', 'type="date"'))}</div>${fld('Assignment notes', inp('nv55-f-note', ''))}</div>`, foot('woAssignGo', id, 'Assign'));
  }
  function woResultModal(ctx, id) {
    const s = HAWK.store.state;
    const w = s.workOrders.find((x) => x.id === id);
    phStore(ctx.L).res = [];
    ui.openModal('Input hasil maintenance ' + w.id, `<div class="stack" id="nv55-resform"><p class="tiny muted">Dicatat Asset PIC atas laporan teknisi / vendor (proxy Maintenance PIC — D3).</p>
      <div class="grid g2">${fld('Actual Start Date *', inp('nv55-f-start', w.actualStart || s.meta.demoDate, 'type="date"'))}${fld('Actual Completion Date *', inp('nv55-f-finish', s.meta.demoDate, 'type="date"'))}</div>
      ${fld('Work Performed *', area('nv55-f-work', ''))}<div class="grid g2">${fld('Spare Part Used', inp('nv55-f-parts', (w.parts || []).map((p) => `${S.itemName(s, p.item)} × ${p.qty}`).join(', ')))}${fld('Service Information', inp('nv55-f-svc', w.assignee || ''))}</div>
      <div class="grid g2">${fld('Maintenance Result *', inp('nv55-f-result', ''))}${fld('Actual Asset Condition *', `<select class="inp" id="nv55-f-cond">${opts(S.ACC.CONDITIONS.map((c) => [c, c]), 'Baik')}</select>`, 'Tidak mengubah master aset; selisih kondisi lewat Asset Adjustment (NV-53).')}</div>
      ${fld('Biaya jasa dilaporkan vendor (Rp, opsional)', inp('nv55-f-rcost', '', 'type="number" min="0"'), 'Informasi untuk Accounting — bukan biaya terverifikasi.')}${fld('Supporting Evidence', picker(ctx.L, 'res'))}${fld('Notes', inp('nv55-f-note', ''))}</div>`, foot('woResultGo', id, 'Kirim hasil'));
  }
  function decisionModal(title, formId, decs, a, id, extra, label) {
    ui.openModal(title, `<div class="stack" id="${formId}">${extra || ''}${fld('Keputusan', `<select class="inp" id="nv55-f-dec">${opts(decs, decs[0][0])}</select>`)}${fld('Catatan', area('nv55-f-note', ''))}</div>`, foot(a, id, label || 'Simpan'));
  }
  function msFormModal(ctx, id) {
    const { s } = ctx;
    const x = id ? (s.mschedules || []).find((v) => v.id === id) : null;
    const as = s.assets.filter((a) => a.status === 'ACTIVE' && ctx.inScope(a.org));
    const r = (x && x.reminders) || M.REM_DEFAULT;
    ui.openModal(x ? 'Edit jadwal ' + x.id : 'Jadwal maintenance baru', `<div class="stack" id="nv55-msform">
      ${x ? kv([['Asset', `${esc(x.asset)} · ${esc(assetName(s, x.asset))}`], ['Last Completed', x.lastDone ? dd(x.lastDone) : NA('Belum pernah')]]) : fld('Asset *', `<select class="inp" id="nv55-f-asset">${opts(as.map((a) => [a.id, `${a.id} · ${a.name}`]), fa(ctx))}</select>`)}
      ${fld('Maintenance Activity *', inp('nv55-f-act', x ? x.activity : '', 'placeholder="Contoh: Cuci AC & cek freon"'))}
      <div class="grid g2">${fld('Maintenance Frequency *', inp('nv55-f-freq', x ? x.freq : 3, 'type="number" min="1"'))}${fld('Frequency Unit', `<select class="inp" id="nv55-f-unit">${opts(Object.entries(M.UNITS), x ? x.unit : 'MONTHS')}</select>`)}</div>
      ${fld('Schedule Method', `<select class="inp" id="nv55-f-method">${opts(Object.entries(M.METHODS), x ? x.method : 'ACTUAL')}</select>`, 'Actual Completion: berikutnya = tanggal selesai aktual + interval. Fixed: mengikuti tanggal anchor kalender (akhir bulan dijepit).')}
      ${fld(x ? 'Next Maintenance Date (reschedule)' : 'Initial Schedule Date *', inp('nv55-f-next', x ? x.next : s.meta.demoDate, 'type="date"'), x ? 'Ubah hanya bila reschedule; alasan wajib.' : 'Tanpa histori palsu: Last Maintenance tetap kosong sampai ada WO selesai.')}
      ${x ? fld('Alasan reschedule', inp('nv55-f-reason', '')) : ''}
      ${fld('Reminder Setting', `<div class="row nv55-rem" id="nv55-f-rem">${Object.entries(M.REMINDERS).map(([k, l]) => `<label class="small"><input type="checkbox" data-rem="${k}" ${r[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>`, 'Default disetujui: H-7, H-1, Due Date, Overdue ON; H-30 OFF. Overdue dikirim sekali per occurrence.')}
      ${fld('Notes', inp('nv55-f-note', x ? x.note : ''))}</div>`, foot('msSave', id || '', x ? 'Simpan perubahan' : 'Buat jadwal'));
  }
  const remVals = () => Object.fromEntries([...document.querySelectorAll('#nv55-f-rem [data-rem]')].map((el) => [el.dataset.rem, el.checked]));

  /* ---------- export ---------- */
  function exportXlsx(ctx) {
    const { s, L } = ctx;
    const T = L.tab || 'DASH';
    let head;
    let data;
    const nm = (id) => (id ? (id === 'SYSTEM' ? 'Sistem' : S.userName(s, id)) : '');
    if (T === 'DASH') {
      const d = dashData(ctx);
      head = ['Asset Code', 'Asset Name', 'Outlet', 'Maintenance Activity', 'Schedule Reference', 'Next Maintenance Date', 'Remaining Days', 'Schedule Status'];
      data = d.due.map((x) => [x.asset, assetName(s, x.asset), S.orgName(s, (S.asset(s, x.asset) || {}).org), x.activity, x.id, x.next, S.msRemaining(s, x), SCHST[S.msState(s, x)][0]]);
    } else if (T === 'REQ') {
      head = ['Maintenance Request Number', 'Request Date', 'Business Unit', 'Outlet', 'Asset Code', 'Asset Name', 'Maintenance Type', 'Problem Description', 'Priority', 'Required Date', 'Warranty Status', 'Requested By', 'Reviewed By', 'Approved By', 'Request Status', 'Cost Requirement', 'Estimated Cost', 'Schedule Reference', 'Work Order'];
      data = reqRows(ctx).map((m) => [m.id, String(m.date).slice(0, 10), buName(s, mtOrg(s, m)), S.orgName(s, mtOrg(s, m)), m.asset || '', assetName(s, m.asset, m), M.TYPES[typeOf(m)], m.issue, M.PRIORITY[m.priority] || m.priority, m.requiredDate || '', WAR[m.asset ? warranty(s, S.asset(s, m.asset)).k : 'NA'][0], nm(m.reporter), nm(m.reviewedBy), m.approval === 'NOT_REQUIRED' ? 'Not required' : nm(m.approvedBy), MTST[m.status][0], m.costReq ? M.COST_REQ[m.costReq] : '', m.estimate === null || m.estimate === undefined ? '' : m.estimate, m.schedule || '', m.wo || '']);
    } else if (T === 'WO') {
      head = ['Work Order Number', 'Ref. Maintenance Request', 'Work Order Date', 'Business Unit', 'Outlet', 'Asset Code', 'Asset Name', 'Maintenance Type', 'Work Description', 'Priority', 'Technician / Vendor', 'Target Completion Date', 'Actual Start Date', 'Actual Completion Date', 'Estimated Cost', 'Actual Cost', 'Procurement Status', 'Created By', 'Assigned By', 'Result Submitted By', 'Verified By', 'Outlet Confirmation', 'Cost Verification Status', 'Completed By', 'Work Order Status'];
      data = woRows(ctx).map((w) => { const m = woMt(s, w); const r = lastResult(w); const c = lastConf(w); const a = actualCost(s, w); return [w.id, w.mt, String(w.date || (w.history[0] || {}).ts || '').slice(0, 10), buName(s, woOrg(s, w)), S.orgName(s, woOrg(s, w)), w.asset || '', assetName(s, w.asset, m), M.TYPES[typeOf(m)], w.desc || m.issue || '', M.PRIORITY[w.priority || m.priority] || '', w.assignee || '', w.target || '', w.actualStart || '', w.actualFinish || (w.legacy && w.completedAt ? w.completedAt.slice(0, 10) : ''), S.woEstimate(s, w) === null ? '' : S.woEstimate(s, w), a === null ? (w.status === 'COMPLETED' ? 'Pending' : '') : a, procStatus(s, w).label, nm(w.createdBy), nm(w.assignedBy), r ? nm(r.by) : '', nm(w.verifiedBy), c ? M.FUNC[c.result] : '', w.costStatus ? COSTST[w.costStatus][0] : '', nm(w.completedBy), WOST[w.status][0]]; });
    } else if (T === 'SCH') {
      head = ['Maintenance Schedule Number', 'Asset Code', 'Asset Name', 'Business Unit', 'Outlet', 'Location', 'Maintenance Activity', 'Maintenance Frequency', 'Schedule Method', 'Last Maintenance Date', 'Next Maintenance Date', 'Remaining Days', 'Responsible PIC', 'Reminder Status', 'Reminder Setting', 'Schedule Status'];
      data = schRows(ctx).map((x) => { const a = S.asset(s, x.asset) || {}; const r = S.msRemaining(s, x); return [x.id, x.asset, a.name || '', buName(s, a.org), S.orgName(s, a.org), a.location || '', x.activity, freqTxt(x), M.METHODS[x.method], x.lastDone || '', x.status === 'ACTIVE' ? x.next : '', r === null ? '' : r, nm(x.pic), REMST[S.msRemStatus(s, x)][0], Object.entries(M.REMINDERS).filter(([k]) => (x.reminders || {})[k]).map(([, l]) => l).join(', '), SCHST[S.msState(s, x)][0]]; });
    } else {
      head = ['Work Order Reference', 'Ref. Maintenance Request', 'Asset Code', 'Asset Name', 'Business Unit', 'Outlet', 'Maintenance Type', 'Work Description', 'Technician / Vendor', 'Start Date', 'Completion Date', 'Maintenance Result', 'Spare Part Cost', 'Service Cost', 'Total Actual Cost', 'Verified By', 'Outlet Confirmation', 'Completed By', 'Cost Verification Status', 'Final Status'];
      data = hisRows(ctx).map((w) => { const m = woMt(s, w); const r = lastResult(w); const c = lastConf(w); const pc = S.woPartCost(s, w); const a = actualCost(s, w); const svc = ['VERIFIED', 'NO_COST'].includes(w.costStatus) ? w.serviceCost || 0 : 'Pending'; return [w.id, w.mt, w.asset || '', assetName(s, w.asset, m), buName(s, woOrg(s, w)), S.orgName(s, woOrg(s, w)), M.TYPES[typeOf(m)], w.desc || m.issue || '', w.assignee || '', w.actualStart || '', w.status === 'CANCELLED' ? '' : String(w.actualFinish || w.completedAt || '').slice(0, 10), r ? r.result : w.notes || '', (w.parts || []).length ? (pc.known ? pc.value : 'Pending') : w.legacy ? '' : 0, w.status === 'CANCELLED' ? '' : svc, a === null ? (w.status === 'CANCELLED' ? '' : 'Pending') : a, nm(w.verifiedBy), c ? M.FUNC[c.result] : '', nm(w.completedBy), w.costStatus ? COSTST[w.costStatus][0] : '', FINAL[finalOf(w)][0]]; });
    }
    const file = `HAWK_NV55_${T}_${s.meta.demoDate}.xlsx`;
    const sheets = [{ name: TABS[T].replace(/[^A-Za-z]/g, '').slice(0, 28), rows: [head, ...data] }];
    const bytes = HAWK.P7.xlsx(sheets);
    HAWK.lastExport = { name: file, rows: data.length, head, data, sheets: sheets.map((x) => ({ name: x.name, head: x.rows[0], rows: x.rows.length - 1 })) };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const el = document.createElement('a');
    el.href = URL.createObjectURL(blob);
    el.download = file;
    document.body.appendChild(el);
    el.click();
    setTimeout(() => { URL.revokeObjectURL(el.href); el.remove(); }, 1500);
    ui.toast(`Export ${data.length} baris`, 'ok', file);
  }

  /* ---------- render ---------- */
  function render(ctx) {
    const { L, q: Q } = ctx;
    const ids = ctx.s.assets.filter((a) => ctx.inScope(a.org)).map((a) => a.id);
    /* query: ?tab=REQ|WO|SCH|HIS · ?asset= (dari NV-54) · ?report=1 (form Outlet) · ?id=MT…/WO… (inbox NV-02) · ?ms= · ?status=open (NV-01) */
    const key = JSON.stringify(Q);
    if (key !== L._key) {
      L._key = key;
      if (Q.tab && TABS[Q.tab]) L.tab = Q.tab;
      if (Q.asset) { L.asset = ids.includes(Q.asset) ? Q.asset : ''; if (!Q.tab) L.tab = 'REQ'; L._rep = Q.report === '1'; }
      if (Q.id && /^MT/.test(Q.id)) { L.tab = 'REQ'; L._hl = Q.id; }
      if (Q.id && /^WO/.test(Q.id)) { L.tab = ctx.s.workOrders.some((w) => w.id === Q.id && ['COMPLETED', 'CANCELLED'].includes(w.status)) && Q.tab === 'HIS' ? 'HIS' : 'WO'; L._hl = Q.id; }
      if (Q.ms) { L.tab = 'SCH'; L._hl = Q.ms; }
      if (Q.status === 'open') { L.tab = 'REQ'; L.r_st = 'OPEN'; }
      if (Q.wst) { L.tab = 'WO'; L.w_st = Q.wst; }
      if (Q.sst) { L.tab = 'SCH'; L.s_st = Q.sst; }
    }
    const tab = TABS[L.tab] ? L.tab : 'DASH';
    L.tab = tab;
    const hl = Q.id || Q.ms;
    const miss = hl && !(/^MT/.test(hl) ? mtsAll(ctx).some((m) => m.id === hl) : /^WO/.test(hl) ? wosAll(ctx).some((w) => w.id === hl) : msAll(ctx).some((x) => x.id === hl)) ? `<div class="card nv55-miss" id="nv55-miss">${ui.icon('alert', 16)} Dokumen <b class="mono">${esc(hl)}</b> tidak ditemukan atau di luar scope BU / outlet Anda.</div>` : '';
    const back = Q.from === '2' ? `<div class="row nv55-back"><button class="btn sm ghost" data-nav="2" id="nv55-back">← Kembali ke Tugas &amp; Approval</button></div>` : '';
    const tabs = `<div class="tabs nv40-tabs nv55-tabs" role="tablist">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    const body = { DASH: dashTab, REQ: reqTab, WO: woTab, SCH: schTab, HIS: hisTab }[tab](ctx);
    return `<div class="nv55" data-cur="${tab}">${back}${miss}${tabs}${chip(ctx)}<div class="nv55-body stack">${body}</div></div>`;
  }
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const note = () => val('nv55-f-note').trim();
  HAWK.views[55] = {
    render,
    mount(ctx) {
      if (ctx.L._rep) { ctx.L._rep = false; if (ctx.can('mt.create') && isOutletRole(ctx)) mtNewModal(ctx, ctx.L.asset); }
      const id = ctx.L._hl;
      if (id && ctx.L._scrolled !== id) { const el = document.querySelector(`#view [data-mt="${id}"], #view [data-wo="${id}"], #view [data-ms="${id}"]`); if (el) { ctx.L._scrolled = id; el.classList.add('nv55-hl'); el.scrollIntoView({ block: 'center' }); } }
    },
    actions: {
      tab(el, ctx) { ctx.L.tab = el.dataset.v; ctx.rerender(); },
      f(el, ctx) { ctx.L[el.dataset.k] = el.value; if (/_bu$/.test(el.dataset.k)) delete ctx.L[el.dataset.k.replace('_bu', '_br')]; delete ctx.L['pg_' + ctx.L.tab]; ctx.rerender(); },
      ps(el, ctx) { ctx.L.ps = +el.value; ctx.rerender(); },
      pg(el, ctx) { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v; ctx.rerender(); },
      reset(el, ctx) { const p = el.dataset.v; Object.keys(ctx.L).filter((k) => k.startsWith(p + '_')).forEach((k) => delete ctx.L[k]); delete ctx.L['pg_' + ctx.L.tab]; ctx.rerender(); },
      clrAsset(el, ctx) { ctx.L.asset = ''; ctx.rerender(); },
      card(el, ctx) {
        const k = el.dataset.v; const L = ctx.L;
        const go = { REVIEW: ['REQ', 'r_st', 'SUBMITTED'], APPROVAL: ['REQ', 'r_st', 'PENDING_APPROVAL'], WIP: ['WO', 'w_st', 'ACTIVE'], UPCOMING: ['SCH', 's_st', 'DUE'], OVERDUE: ['SCH', 's_st', 'OVERDUE'], DONE: ['HIS', 'h_st', 'COMPLETED'], COST: ['HIS', 'h_st', 'DONE'] }[k];
        if (!go) return;
        const p = go[1].slice(0, 1);
        ['bu', 'br'].forEach((x) => { if (L['d_' + x]) L[p + '_' + x] = L['d_' + x]; });
        if (L.d_type && p !== 's') L[p + '_type'] = L.d_type;
        if (L.d_cat && p === 's') L.s_cat = L.d_cat;
        if (L.d_per && ['h'].includes(p)) L.h_per = L.d_per;
        L[go[1]] = go[2];
        L.tab = go[0];
        ctx.rerender();
      },
      mtView(el, ctx) { mtModal(ctx, el.dataset.p); },
      woView(el, ctx) { woModal(ctx, el.dataset.p); },
      woTrack(el, ctx) { woModal(ctx, el.dataset.p); },
      msView(el, ctx) { msModal(ctx, el.dataset.p); },
      export(el, ctx) { exportXlsx(ctx); },
      phFile(el, ctx) { const f = el.files && el.files[0]; const k = el.dataset.k; if (!f || !/^image\//.test(f.type)) return ui.toast('Pilih file gambar', 'bad'); const r = new FileReader(); r.onload = () => { (phStore(ctx.L)[k] = phStore(ctx.L)[k] || []).push(r.result); phRefresh(ctx.L, k); }; r.readAsDataURL(f); },
      phSample(el, ctx) { const k = el.dataset.k; (phStore(ctx.L)[k] = phStore(ctx.L)[k] || []).push(SAMPLE); phRefresh(ctx.L, k); },
      phDel(el, ctx) { const k = el.dataset.k; phStore(ctx.L)[k].splice(+el.dataset.i, 1); phRefresh(ctx.L, k); },
      /* request */
      mtNew(el, ctx) { mtNewModal(ctx, fa(ctx)); },
      mtNewGo(el, ctx) { const asset = val('nv55-f-asset'); run(ctx, 'mt.create', { asset: asset || undefined, area: asset ? undefined : val('nv55-f-area'), kind: val('nv55-f-kind'), priority: val('nv55-f-prio'), issue: val('nv55-f-issue').trim(), reason: val('nv55-f-reason').trim(), requiredDate: val('nv55-f-req') || undefined, photos: phStore(ctx.L).req || [] }, (m) => `${m.id} terkirim — menunggu review Asset PIC`, () => { ctx.L.tab = 'REQ'; }); },
      mtSched(el, ctx) { mtSchedModal(ctx); },
      mtFromMs(el, ctx) { ui.closeModal(); mtSchedModal(ctx, el.dataset.p); },
      mtSchedGo(el, ctx) { const ms = (ctx.s.mschedules || []).find((x) => x.id === val('nv55-f-ms')); run(ctx, 'mt.create', { asset: ms && ms.asset, schedule: ms && ms.id, kind: val('nv55-f-kind'), priority: val('nv55-f-prio'), issue: val('nv55-f-issue').trim(), requiredDate: val('nv55-f-req') || undefined }, (m) => `${m.id} dibuat dari jadwal ${ms.id} — lanjut review & klasifikasi biaya`, () => { ctx.L.tab = 'REQ'; }); },
      mtRev(el, ctx) { mtRevModal(ctx, el.dataset.p); },
      mtRevGo(el, ctx) { run(ctx, 'mt.review', { id: el.dataset.p, decision: val('nv55-f-dec'), costReq: val('nv55-f-cr'), estimate: +val('nv55-f-est') || 0, note: note() }, (m) => `${m.id}: ${MTST[m.status][0]}`); },
      mtCost(el, ctx) { mtCostModal(ctx, el.dataset.p); },
      mtCostGo(el, ctx) { run(ctx, 'mt.approveCost', { id: el.dataset.p, decision: val('nv55-f-dec'), note: note() }, (m) => `${m.id}: approval biaya ${m.approval}`); },
      mtRes(el, ctx) { const m = ctx.s.maintenance.find((x) => x.id === el.dataset.p); ui.openModal('Ajukan ulang ' + m.id, `<div class="stack">${m.reviewNote ? `<p class="small">Catatan Asset PIC: <b>${esc(m.reviewNote)}</b></p>` : ''}${fld('Problem / Request Description', area('nv55-f-issue', m.issue))}${fld('Reason', area('nv55-f-reason', m.reason))}</div>`, foot('mtResGo', m.id, 'Ajukan ulang')); },
      mtResGo(el, ctx) { run(ctx, 'mt.resubmit', { id: el.dataset.p, issue: val('nv55-f-issue').trim(), reason: val('nv55-f-reason').trim() }, 'Request diajukan ulang'); },
      mtCancel(el, ctx) { ui.ask('Batalkan ' + el.dataset.p, 'Alasan pembatalan', (reason) => ctx.act('mt.cancel', { id: el.dataset.p, reason }, 'Request dibatalkan'), { danger: true }); },
      /* work order */
      woNew(el, ctx) { woNewModal(ctx, el.dataset.p); },
      woNewGo(el, ctx) { run(ctx, 'wo.create', { mt: el.dataset.p, desc: val('nv55-f-desc').trim(), target: val('nv55-f-target') || undefined, needs: val('nv55-f-needs').trim(), note: note() }, (w) => `${w.id} dibuat — menunggu Purchasing menetapkan teknisi / vendor`, () => { ctx.L.tab = 'WO'; }); },
      woAssign(el, ctx) { woAssignModal(ctx, el.dataset.p); },
      woAssignGo(el, ctx) { run(ctx, 'wo.assign', { id: el.dataset.p, vendor: val('nv55-f-vendor'), name: val('nv55-f-tname').trim(), plan: val('nv55-f-plan') || undefined, note: note() }, (w) => `${w.id} di-assign ke ${w.assignee}`); },
      woStart(el, ctx) { ctx.act('wo.start', { id: el.dataset.p }, (w) => `${w.id} In Progress`); },
      woPart(el, ctx) {
        const parts = ctx.s.items.filter((i) => i.cat === 'Suku Cadang');
        ui.openModal('Minta suku cadang ' + el.dataset.p, `<div class="stack" id="nv55-partform">${fld('Item suku cadang', `<select class="inp" id="nv55-f-item">${opts(parts.map((i) => [i.id, `${i.name} · stok ${U.num(U.sum(ctx.s.stock.filter((r) => r.item === i.id), (r) => r.onHand - (r.reserved || 0)))} ${i.unit}`]), '')}</select>`, 'Ketersediaan stok dari saldo NV-40 (informasi). Fulfillment mengikuti rantai MRF → stock issue / transfer / PO yang ada.')}${fld('Qty', inp('nv55-f-qty', 1, 'type="number" min="1"'))}</div>`, foot('woPartGo', el.dataset.p, 'Buat MRF suku cadang'));
      },
      woPartGo(el, ctx) { run(ctx, 'wo.requestPart', { id: el.dataset.p, item: val('nv55-f-item'), qty: +val('nv55-f-qty') }, (r) => `${r.mrf.id} (MRF non-rutin) dibuat untuk ${r.wo.id} — approval normal`); },
      woResult(el, ctx) { woResultModal(ctx, el.dataset.p); },
      woResultGo(el, ctx) { run(ctx, 'wo.submitResult', { id: el.dataset.p, start: val('nv55-f-start'), finish: val('nv55-f-finish'), work: val('nv55-f-work').trim(), partsUsed: val('nv55-f-parts').trim(), service: val('nv55-f-svc').trim(), result: val('nv55-f-result').trim(), condition: val('nv55-f-cond'), serviceCost: val('nv55-f-rcost'), photos: phStore(ctx.L).res || [], note: note() }, (w) => `${w.id}: hasil dikirim — menunggu verifikasi`); },
      woVerify(el, ctx) { const w = ctx.s.workOrders.find((x) => x.id === el.dataset.p); const r = lastResult(w) || {}; decisionModal('Verifikasi hasil ' + w.id, 'nv55-verform', [['OK', 'Hasil sesuai — lanjut konfirmasi outlet'], ['REWORK', 'Perlu rework']], 'woVerifyGo', w.id, kv([['Work Performed', esc(r.work || '')], ['Result', esc(r.result || '')], ['Actual Condition', esc(r.condition || '')], ['Evidence', (r.photos || []).length + ' foto']]), 'Simpan verifikasi'); },
      woVerifyGo(el, ctx) { run(ctx, 'wo.verify', { id: el.dataset.p, decision: val('nv55-f-dec'), note: note() }, (w) => `${w.id}: ${WOST[w.status][0]}`); },
      woConfirm(el, ctx) {
        const w = ctx.s.workOrders.find((x) => x.id === el.dataset.p); const m = woMt(ctx.s, w); const r = lastResult(w) || {};
        const decs = m.kind === 'INSPECTION' ? [['INSPECTED', 'Inspection Completed'], ['FULL', 'Fully Functional'], ['PARTIAL', 'Partially Functional'], ['NOT', 'Not Functional']] : [['FULL', 'Fully Functional'], ['PARTIAL', 'Partially Functional'], ['NOT', 'Not Functional']];
        decisionModal('Konfirmasi fungsi aset ' + w.id, 'nv55-confform', decs, 'woConfirmGo', w.id, kv([['Asset', esc(assetName(ctx.s, w.asset, m))], ['Work Description', esc(w.desc || '')], ['Maintenance Result', esc(r.result || '')]]) + '<p class="tiny muted">Partially / Not Functional mengembalikan WO ke In Progress (rework); feedback wajib.</p>', 'Kirim konfirmasi');
      },
      woConfirmGo(el, ctx) { run(ctx, 'wo.confirm', { id: el.dataset.p, result: val('nv55-f-dec'), feedback: note() }, (w) => `${w.id}: ${WOST[w.status][0]}`); },
      woDone(el, ctx) { ui.openModal('Selesaikan ' + el.dataset.p, `<div class="stack"><p class="small">Hasil, verifikasi dan konfirmasi outlet sudah lengkap. WO akan <b>Completed</b>; Cost Verification tetap berjalan terpisah di Accounting (POL-03). Kondisi master aset tidak diubah.</p>${fld('Catatan penyelesaian', inp('nv55-f-note', ''))}</div>`, foot('woDoneGo', el.dataset.p, 'Selesaikan WO', 'ok')); },
      woDoneGo(el, ctx) { run(ctx, 'wo.complete', { id: el.dataset.p, note: note() }, (w) => `${w.id} Completed — biaya: ${COSTST[w.costStatus][0]}`); },
      woCancel(el, ctx) { ui.ask('Batalkan ' + el.dataset.p, 'Alasan pembatalan', (reason) => ctx.act('wo.cancel', { id: el.dataset.p, reason }, 'WO dibatalkan — request kembali siap dibuatkan WO'), { danger: true }); },
      woReassess(el, ctx) { const w = ctx.s.workOrders.find((x) => x.id === el.dataset.p); const m = woMt(ctx.s, w); ui.openModal('Reassess biaya ' + m.id, `<div class="stack" id="nv55-reform">${kv([['Cost Requirement saat ini', esc(M.COST_REQ[m.costReq] || '—')], ['Estimasi disetujui', m.costReq === 'NO_COST' ? 'Rp 0 (No Cost)' : U.rp(m.approvedEstimate || m.estimate || 0)]])}${fld('Estimasi baru (Rp) *', inp('nv55-f-est', '', 'type="number" min="0"'))}${fld('Alasan biaya tambahan *', area('nv55-f-note', ''))}<p class="tiny muted">Pekerjaan berbiaya baru (suku cadang, hasil, selesai) ditahan sampai Accounting menyetujui.</p></div>`, foot('woReassessGo', m.id, 'Ajukan ke Accounting')); },
      woReassessGo(el, ctx) { run(ctx, 'mt.reassessCost', { id: el.dataset.p, estimate: +val('nv55-f-est') || 0, note: note() }, 'Reassessment biaya diajukan ke Accounting'); },
      woCostInfo(el, ctx) { ui.openModal('Info biaya ' + el.dataset.p, `<div class="stack">${fld('Nilai tagihan jasa (Rp) *', inp('nv55-f-amt', '', 'type="number" min="0"'))}${fld('Referensi tagihan / invoice *', inp('nv55-f-ref', ''))}${fld('Catatan', inp('nv55-f-note', ''))}</div>`, foot('woCostInfoGo', el.dataset.p, 'Kirim ke Accounting')); },
      woCostInfoGo(el, ctx) { run(ctx, 'wo.costInfo', { id: el.dataset.p, amount: val('nv55-f-amt'), ref: val('nv55-f-ref').trim(), note: note() }, 'Info biaya dikirim'); },
      woCost(el, ctx) {
        const w = ctx.s.workOrders.find((x) => x.id === el.dataset.p); const pc = S.woPartCost(ctx.s, w); const r = lastResult(w) || {};
        ui.openModal('Verifikasi biaya aktual ' + w.id, `<div class="stack" id="nv55-vcostform">${kv([['Estimated Cost', U.rp(S.woEstimate(ctx.s, w) || 0)], ['Spare Part Cost (jurnal pemakaian MRF)', (w.parts || []).length ? (pc.known ? U.rp(pc.value) : 'Pending issue') + (pc.pending ? ' — belum final' : '') : 'Rp 0'], ['Biaya jasa dilaporkan', r.reportedCost !== null && r.reportedCost !== undefined ? U.rp(r.reportedCost) : dash], ['Info biaya Asset PIC', w.costInfo ? `${U.rp(w.costInfo.amount)} · ${esc(w.costInfo.ref)}` : dash], ['Completed', U.datetime(w.completedAt)]])}
          ${fld('Keputusan', `<select class="inp" id="nv55-f-dec">${opts([['VERIFY', 'Verified — biaya aktual'], ['NO_COST', 'No Cost / Not Applicable'], ['RETURN', 'Return (data biaya kurang)']], 'VERIFY')}</select>`)}
          <div class="grid g2">${fld('Actual Service Cost (Rp)', inp('nv55-f-svc', w.costInfo ? w.costInfo.amount : r.reportedCost !== null && r.reportedCost !== undefined ? r.reportedCost : '', 'type="number" min="0"'))}${fld('Bill / invoice reference', inp('nv55-f-ref', w.costInfo ? w.costInfo.ref : ''))}</div>${fld('Verification notes', area('nv55-f-note', ''))}
          <p class="tiny muted">Jasa > 0 membuat jurnal beban pemeliharaan (PENDING_REVIEW, posting di NV-51). Suku cadang sudah dibukukan lewat jurnal pemakaian — tidak dijurnal ulang. Tanggal selesai fisik tidak berubah.</p></div>`, foot('woCostGo', w.id, 'Simpan verifikasi'));
      },
      woCostGo(el, ctx) { run(ctx, 'wo.verifyCost', { id: el.dataset.p, decision: val('nv55-f-dec'), serviceCost: val('nv55-f-svc'), ref: val('nv55-f-ref').trim(), note: note() }, (w) => `${w.id}: biaya ${COSTST[w.costStatus][0]}`); },
      /* schedule */
      msNew(el, ctx) { msFormModal(ctx); },
      msEdit(el, ctx) { msFormModal(ctx, el.dataset.p); },
      msSave(el, ctx) {
        const id = el.dataset.p;
        if (!id) return run(ctx, 'ms.create', { asset: val('nv55-f-asset'), activity: val('nv55-f-act').trim(), freq: +val('nv55-f-freq'), unit: val('nv55-f-unit'), method: val('nv55-f-method'), anchor: val('nv55-f-next'), reminders: remVals(), note: note() }, (x) => `${x.id} dibuat — jatuh tempo pertama ${x.next}`, () => { ctx.L.tab = 'SCH'; });
        const x = ctx.s.mschedules.find((v) => v.id === id);
        const nx = val('nv55-f-next');
        run(ctx, 'ms.update', { id, activity: val('nv55-f-act').trim(), freq: +val('nv55-f-freq'), unit: val('nv55-f-unit'), method: val('nv55-f-method'), next: nx && nx !== x.next ? nx : undefined, reason: val('nv55-f-reason').trim(), reminders: remVals(), note: note() }, (v) => `${v.id} diperbarui`);
      },
      msStatus(el, ctx) { const x = ctx.s.mschedules.find((v) => v.id === el.dataset.p); const to = x.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'; ui.ask(`${to === 'INACTIVE' ? 'Nonaktifkan' : 'Aktifkan'} ${x.id}`, 'Alasan', (reason) => ctx.act('ms.setStatus', { id: x.id, status: to, reason }, `${x.id}: ${to === 'INACTIVE' ? 'Inactive — reminder berhenti' : 'Active'}`)); },
    },
  };
  HAWK.nv55 = { TABS, MTST, WOST, SCHST, REMST, COSTST, FINAL, reqRows, woRows, schRows, hisRows, dashData, actualCost };
})();

/* ======================================================================
   NV-56 Asset Financial Center — NP-HAWK-FINANCE-NV56-001 (Aji "setuju semua" 2026-12-12 13:31 WITA, D1–D22).
   4 tab: Asset Capitalization (default, 23 kolom) · Asset Depreciation (25) · Asset Disposal (29) · Financial History (17, view only) = 94 kolom.
   14 kartu (4 + 6 + 4), 24 filter (6 per tab), search, export Excel. Semua aksi lewat HAWK.api (kontrak cap.* / dep.* / dsp.*) — DEMO;
   otorisasi & SoD ditegakkan di engine (bukan hanya tombol). Peran: Asset PIC = Diana · Accounting = Finance · SPV Accounting = Meli ·
   Finance Manager = Asri · Outlet = Supervisor outlet aset (hanya tab Disposal, tanpa nilai finansial). Owner = view only.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const A = S.AFC;
  const q = (o) => esc(JSON.stringify(o));
  const TABS = { CAP: 'Asset Capitalization', DEP: 'Asset Depreciation', DSP: 'Asset Disposal', HIS: 'Financial History', ACT: 'Kontrol Accounting (DEMO)' };
  const PERIODS = { '': 'Semua periode', MTD: 'Bulan berjalan', PREV: 'Bulan lalu', L3M: '3 bulan terakhir', YTD: 'Tahun berjalan' };
  const PAGE_SIZES = [10, 25, 50];
  const CAPST = { PENDING_SUBMISSION: ['Pending Submission', ''], PENDING_VERIFICATION: ['Pending Value Verification', 'warn'], RETURNED: ['Returned', 'warn'], PENDING_REVIEW: ['Pending Review', 'warn'], PENDING_APPROVAL: ['Pending Approval', 'gold'], APPROVED: ['Approved', 'info'], REJECTED: ['Rejected', 'bad'], CAPITALIZED: ['Capitalized', 'ok'], CANCELLED: ['Cancelled', 'bad'], REVERSED: ['Reversed', 'bad'] };
  const SUBST = { INCOMPLETE: 'Asset Information Incomplete', NOT_READY: 'Asset Not Ready for Use', READY: 'Ready — siap diajukan' };
  const POSTST = { NOT_POSTED: ['Not Posted', ''], POSTED: ['Posted', 'ok'], FAILED: ['Posting Failed', 'bad'], OPENING: ['Saldo awal migrasi — dihitung, belum diverifikasi Accounting', 'info'], OPENING_V: ['Saldo awal — diverifikasi Accounting (DEMO)', 'ok'], REVERSED: ['Reversed', 'bad'] };
  const DEPST = { GENERATED: ['Generated', 'warn'], REVIEWED: ['Reviewed', 'info'], APPROVED: ['Approved', 'gold'], POSTED: ['Posted', 'ok'], RETURNED: ['Returned', 'bad'], CANCELLED: ['Cancelled', 'bad'] };
  const DSPST = { PENDING_VERIFICATION: ['Pending Physical Verification', 'warn'], PENDING_REVIEW: ['Pending Financial Review', 'warn'], PENDING_APPROVAL: ['Pending Approval', 'gold'], APPROVED: ['Approved', 'info'], COMPLETED: ['Disposed', 'ok'], REJECTED: ['Rejected', 'bad'], CANCELLED: ['Cancelled', 'bad'] };
  const PHYST = { NOT_EXECUTED: ['Not Executed', ''], PENDING_CONFIRMATION: ['Pending Confirmation', 'warn'], CONFIRMED: ['Confirmed', 'ok'] };
  const APPST = { PENDING: ['Pending', ''], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'bad'] };
  const TXT = { OPENING: 'Opening Balance (Migration)', CAPITALIZATION: 'Capitalization', DEPRECIATION: 'Depreciation', SUBSEQUENT: 'Subsequent Capitalization', ADJUSTMENT: 'Authorized Financial Adjustment', DISPOSAL: 'Disposal', REVERSAL: 'Authorized Reversal or Correction' };
  const TXT_BLOCKED = []; // Readiness K5: subsequent, adjustment & reversal tersedia (kebijakan DEMO)
  const DEMO = `<span class="badge warn nv56-demo">${esc(A.DEMO_POLICY)}</span>`;
  const dash = '<span class="muted nv56-na">—</span>';
  const NA = (t) => `<span class="muted nv56-na" ${t ? `title="${esc(t)}"` : ''}>Not available</span>`;
  const BLK = (t) => `<span class="badge nv56-blk" title="${esc(t)}">BLOCKED</span>`;
  const RESTRICT = '<span class="muted nv56-na" title="Nilai finansial hanya untuk Asset PIC & Accounting">Restricted</span>';
  const bdg = (m, k, cls) => { const x = m[k] || [k || '—', '']; return `<span class="badge ${x[1]} ${cls || ''}" data-st="${esc(k)}">${esc(x[0])}</span>`; };
  const dd = (v) => (v ? U.date(String(v).slice(0, 10)) : dash);
  const rp = (v) => (v === null || v === undefined || !isFinite(v) ? NA() : U.rp(Math.round(v)));
  const who = (s, id) => (id ? esc(id === 'SYSTEM' ? 'Sistem (migrasi)' : S.userName(s, id)) : dash);
  const buName = (s, org) => { const b = S.buOf(s, org); return b ? S.orgName(s, b) : '—'; };
  const outName = (s, org) => (S.isOutlet(s, org) ? S.orgName(s, org) : '—');
  const isSpv = (ctx) => A.SPV.includes(ctx.user.id);
  const isFm = (ctx) => A.FM.includes(ctx.user.id);
  const isAcct = (ctx) => ctx.role === 'FINANCE';
  const isAsset = (ctx) => ctx.role === 'ASSET';
  const isOutlet = (ctx) => ctx.role === 'SUPERVISOR';
  const ym = (d) => String(d || '').slice(0, 7);
  const inPeriod = (s, per, d) => {
    if (!per) return true;
    if (!d) return false;
    const t = ym(s.meta.demoDate);
    const k = (n) => S.ymAdd(t, -n);
    const x = ym(d);
    if (per === 'MTD') return x === t;
    if (per === 'PREV') return x === k(1);
    if (per === 'L3M') return x >= k(2) && x <= t;
    if (per === 'YTD') return x.slice(0, 4) === t.slice(0, 4) && x <= t;
    return true;
  };
  const sel = (id, k, label, all, opts, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="f" data-k="${k}">${all !== null ? `<option value="">${esc(all)}</option>` : ''}${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const kv = (rows, id) => `<dl class="kv nv56-kv" ${id ? `id="${id}"` : ''}>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === undefined || v === null || v === '' ? dash : v}</dd>`).join('')}</dl>`;
  const matchQ = (qq, ...v) => !qq || v.some((x) => x && String(x).toLowerCase().includes(qq));
  const cats = (s) => U.uniq(s.assets.map((a) => a.cat).filter(Boolean)).sort().map((c) => [c, c]);
  const bus = (ctx) => S.bus(ctx.s).filter((b) => ctx.inScope(b.id) || (ctx.user.scope || []).some((x) => S.buOf(ctx.s, x) === b.id));
  const outlets = (ctx, bu) => ctx.s.org.filter((o) => o.type === 'BRANCH' && o.status === 'ACTIVE' && o.scope === 'IN' && ctx.inScope(o.id) && (!bu || S.buOf(ctx.s, o.id) === bu));
  const orgOk = (ctx, org, p) => !!org && ctx.inScope(org) && (!ctx.L[p + '_bu'] || S.buOf(ctx.s, org) === ctx.L[p + '_bu']) && (!ctx.L[p + '_br'] || org === ctx.L[p + '_br']);
  const assetOf = (s, id) => S.asset(s, id) || {};
  const fa = (ctx) => ctx.L.asset || '';
  const act = (a, p, label, cls, id) => `<button class="btn sm ${cls || 'ghost'}" data-a="${a}" data-p="${esc(p)}" ${id ? `id="${id}"` : ''}>${esc(label)}</button>`;
  const assetLink = (ctx, id) => (HAWK.canSee(ctx.role, 54) ? `<button class="link mono small" data-nav="54" data-q='${q({ id, r: 'nv56' })}'>${esc(id)}</button>` : `<span class="mono small">${esc(id)}</span>`);
  const jvLink = (ctx, id) => (!id ? dash : HAWK.canSee(ctx.role, 51) ? `<button class="link mono small" data-nav="51" data-q='${q({ t: 'POSTED', id })}' title="Buka jurnal di NV-51">${esc(id)}</button>` : `<span class="mono small">${esc(id)}</span>`);
  const lastBy = (d, action) => { const h = (d.history || []).filter((x) => x.action === action).pop(); return h ? h.by : null; };

  /* ================= data (derived, read-only) ================= */
  /* Capitalization rows = Pending Submission (aset Registered tanpa dokumen terbuka) + dokumen CS… + aset migrasi (saldo awal) */
  function capData(ctx) {
    const s = ctx.s;
    const docs = (s.capitalizations || []).filter((c) => ctx.inScope(c.org));
    const pend = s.assets.filter((a) => a.status === 'REGISTERED' && ctx.inScope(a.org) && !docs.some((c) => c.asset === a.id && (A.CAP_OPEN.includes(c.status) || c.status === 'CAPITALIZED'))).map((a) => ({ kind: 'PEND', id: a.id, asset: a.id, org: a.org, status: 'PENDING_SUBMISSION', sub: !a.completedAt ? 'INCOMPLETE' : !(a.ready && a.ready.readyForUse) ? 'NOT_READY' : 'READY', acquired: a.ready && a.ready.acquired, readyForUse: a.ready && a.ready.readyForUse, at: a.regDate, a }));
    const mig = s.assets.filter((a) => a.fin && a.fin.model === 'MIGRATION' && ctx.inScope(a.org)).map((a) => ({ kind: 'MIG', id: 'MIG-' + a.id, asset: a.id, org: a.org, status: 'CAPITALIZED', acqType: 'MIGRATION', acquired: a.acquired, at: a.acquired, a }));
    return [...pend, ...docs.map((c) => ({ kind: 'DOC', id: c.id, asset: c.asset, org: c.org, status: c.status, acqType: c.acqType, acquired: c.acquired, readyForUse: c.readyForUse, at: c.postDate || c.capDate || String(c.submittedAt || '').slice(0, 10), c, a: assetOf(s, c.asset) })), ...mig];
  }
  const capOutstanding = (r) => ['PENDING_SUBMISSION', ...A.CAP_OPEN].includes(r.status);
  function capRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.c_q || '').trim().toLowerCase();
    return capData(ctx).filter((r) => orgOk(ctx, r.org, 'c') && (!fa(ctx) || r.asset === fa(ctx)) && (!L.c_per || capOutstanding(r) || inPeriod(s, L.c_per, r.at)) && (!L.c_cat || assetOf(s, r.asset).cat === L.c_cat) && (!L.c_acq || r.acqType === L.c_acq) && (!L.c_st || (L.c_st === 'OUTSTANDING' ? capOutstanding(r) : L.c_st === 'REVIEW' ? ['PENDING_VERIFICATION', 'PENDING_REVIEW', 'PENDING_APPROVAL'].includes(r.status) : L.c_st === 'CAP_ACTIVE' ? r.status === 'CAPITALIZED' && assetOf(s, r.asset).status !== 'DISPOSED' : r.status === L.c_st))
      && matchQ(qq, r.asset, assetOf(s, r.asset).barcode, assetOf(s, r.asset).name, r.c && r.c.ref, r.c && r.c.id, r.c && r.c.acqRef, r.c && r.c.journal, assetOf(s, r.asset).capJournal));
  }
  /* Depreciation rows = baris batch (aset × periode) */
  function depData(ctx) {
    const s = ctx.s;
    return (s.depBatches || []).flatMap((b) => b.lines.map((l) => ({ ...l, b }))).filter((r) => ctx.inScope(r.org));
  }
  const postOf = (b) => (b.postStatus === 'FAILED' ? 'FAILED' : b.status === 'POSTED' ? 'POSTED' : 'NOT_POSTED');
  function depRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.d_q || '').trim().toLowerCase();
    const open = (r) => A.DEP_OPEN.includes(r.b.status);
    return depData(ctx).filter((r) => orgOk(ctx, r.org, 'd') && (!fa(ctx) || r.asset === fa(ctx)) && (!L.d_per || open(r) || inPeriod(s, L.d_per, r.b.period + '-01')) && (!L.d_cat || assetOf(s, r.asset).cat === L.d_cat) && (!L.d_meth || (assetOf(s, r.asset).method || A.METHOD) === L.d_meth) && (!L.d_post || (L.d_post === 'PENDING' ? open(r) : postOf(r.b) === L.d_post))
      && matchQ(qq, r.asset, assetOf(s, r.asset).barcode, assetOf(s, r.asset).name, r.ref, r.b.id, r.b.journal))
      .sort((x, y) => (y.b.period + y.b.id).localeCompare(x.b.period + x.b.id));
  }
  /* Disposal rows */
  const dspAll = (ctx) => (ctx.s.disposals || []).filter((d) => ctx.inScope(d.org) && (!isOutlet(ctx) || (S.isOutlet(ctx.s, d.org) && (ctx.user.scope || []).includes(d.org) && d.approval === 'APPROVED' && !d.missing)));
  const dspOpen = (d) => A.DSP_OPEN.includes(d.status);
  function dspRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.x_q || '').trim().toLowerCase();
    return dspAll(ctx).filter((d) => orgOk(ctx, d.org, 'x') && (!fa(ctx) || d.asset === fa(ctx)) && (!L.x_per || dspOpen(d) || inPeriod(s, L.x_per, d.date || d.effectiveDate)) && (!L.x_cat || assetOf(s, d.asset).cat === L.x_cat) && (!L.x_type || d.type === L.x_type) && (!L.x_st || (L.x_st === 'OPEN' ? dspOpen(d) : L.x_st === 'PENDING_DISPOSAL' ? d.status === 'APPROVED' : d.status === L.x_st))
      && matchQ(qq, d.asset, assetOf(s, d.asset).barcode, assetOf(s, d.asset).name, d.id, d.journal, d.refs));
  }
  /* Financial History = transaksi finansial terverifikasi per aset (saldo awal migrasi, kapitalisasi posted, depresiasi posted / gagal, disposal posted / gagal) */
  function hisData(ctx) {
    const s = ctx.s;
    const out = [];
    s.assets.filter((a) => a.fin && ctx.inScope(a.org)).forEach((a) => {
      if (a.fin.model === 'MIGRATION') out.push({ id: 'OPEN-' + a.id, type: 'OPENING', asset: a.id, org: a.org, date: a.fin.cutoff, open: null, amount: a.cost - a.fin.openingAcc, close: a.cost - a.fin.openingAcc, src: 'Migrasi saldo awal ' + a.fin.cutoff + (a.fin.openingCheck ? ` · diverifikasi ${a.fin.openingCheck.srcRef}${a.fin.openingCheck.status === 'VERIFIED' ? '' : ' (selisih NBV ' + U.rp(a.fin.openingCheck.varNbv) + ')'}` : ''), journal: null, by: a.fin.openingCheck ? a.fin.openingCheck.by : null, postDate: a.fin.openingCheck ? String(a.fin.openingCheck.at).slice(0, 10) : null, post: a.fin.openingCheck ? 'OPENING_V' : 'OPENING', entity: S.afcEntity(s, a.org), detail: { cost: a.cost, openingAcc: a.fin.openingAcc } });
    });
    (s.capitalizations || []).filter((c) => ctx.inScope(c.org) && (c.status === 'CAPITALIZED' || c.status === 'REVERSED' || c.postStatus === 'FAILED')).forEach((c) => out.push({ id: c.ref, type: c.acqType === 'SUBSEQUENT' ? 'SUBSEQUENT' : 'CAPITALIZATION', asset: c.asset, org: c.org, date: c.capDate, open: 0, amount: c.value.total, close: c.status === 'CAPITALIZED' ? c.value.total : 0, src: c.id + ' · ' + c.acqRef, journal: c.journal || null, by: c.postedBy || null, postDate: c.postDate || null, post: c.postStatus, entity: c.entity, doc: c }));
    (s.depBatches || []).filter((b) => b.status === 'POSTED' || b.status === 'REVERSED' || b.postStatus === 'FAILED').forEach((b) => b.lines.filter((l) => ctx.inScope(l.org)).forEach((l) => out.push({ id: l.ref, type: 'DEPRECIATION', asset: l.asset, org: l.org, date: S.ymEnd(b.period), open: l.opening, amount: -l.amount, close: l.closing, src: b.id + ' · periode ' + b.period, journal: b.journal || null, by: b.postedBy || null, postDate: b.postedAt ? String(b.postedAt).slice(0, 10) : null, post: postOf(b), entity: b.entity, batch: b })));
    (s.disposals || []).filter((d) => ctx.inScope(d.org) && (d.status === 'COMPLETED' || d.status === 'REVERSED' || d.postStatus === 'FAILED')).forEach((d) => out.push({ id: d.id, type: 'DISPOSAL', asset: d.asset, org: d.org, date: d.effectiveDate, open: d.actual ? d.actual.nbv : null, amount: d.actual ? -d.actual.nbv : null, close: d.actual ? 0 : null, src: d.id + ' · ' + (A.DSP_TYPES[d.type] || '—'), journal: d.journal || null, by: d.postedBy || null, postDate: d.postedAt ? String(d.postedAt).slice(0, 10) : null, post: d.postStatus, entity: d.entity, doc: d }));
    (s.afcRequests || []).filter((r) => r.status === 'APPROVED' && ctx.inScope((S.asset(s, r.asset) || {}).org)).forEach((r) => { const a = assetOf(s, r.asset); const j = r.reversalJournal && s.journals.find((x) => x.id === r.reversalJournal); out.push({ id: r.id, type: r.type === 'REVERSAL' ? 'REVERSAL' : 'ADJUSTMENT', asset: r.asset, org: a.org, date: String(r.decidedAt).slice(0, 10), open: null, amount: r.type === 'REVERSAL' && j ? U.sum(j.lines.filter((l) => /^1510/.test(l.acc)), (l) => l.dr - l.cr) || null : null, close: null, src: r.type === 'REVERSAL' ? `Reversal ${r.journal} (${r.kind}) · ${r.reason}` : `Sisa umur ${r.before.remLife}→${r.after.remLife} bln · residu ${U.rp(r.before.residual)}→${U.rp(r.after.residual)} · prospektif ${r.effectiveFrom}`, journal: r.reversalJournal || null, by: r.decidedBy, postDate: String(r.decidedAt).slice(0, 10), post: 'POSTED', entity: r.entity, req: r }); });
    out.forEach((r) => { if ((r.doc && r.doc.status === 'REVERSED') || (r.batch && r.batch.status === 'REVERSED')) { r.post = 'REVERSED'; r.src += ' · di-reverse ' + ((r.doc || r.batch).reversalJournal || ''); } });
    return out;
  }
  function hisRows(ctx) {
    const { s, L } = ctx;
    const qq = String(L.h_q || '').trim().toLowerCase();
    return hisData(ctx).filter((r) => orgOk(ctx, r.org, 'h') && (!fa(ctx) || r.asset === fa(ctx)) && (!L.h_per || inPeriod(s, L.h_per, r.postDate || r.date)) && (!L.h_cat || assetOf(s, r.asset).cat === L.h_cat) && (!L.h_post || r.post === L.h_post) && (!L.h_type || r.type === L.h_type) && matchQ(qq, r.asset, assetOf(s, r.asset).barcode, assetOf(s, r.asset).name, r.id, r.src, r.journal))
      .sort((x, y) => String(y.postDate || y.date || '').localeCompare(String(x.postDate || x.date || '')) || String(y.id).localeCompare(String(x.id)));
  }

  /* ================= UI helpers ================= */
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { from: (pg - 1) * ps, ps, html: (shown) => `<div class="row nv2-pager nv40-pager"><span class="tiny muted" id="nv56-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv56-ps">Baris</label><select class="inp" id="nv56-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((n) => `<option ${n === ps ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''}>‹</button><span class="tiny">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''}>›</button></span></div>` };
  }
  const scopeSel = (ctx, p) => { const { L } = ctx; return sel(`nv56-${p}-bu`, p + '_bu', 'Business Unit', 'All Business Units', bus(ctx).map((b) => [b.id, b.name]), L[p + '_bu']) + sel(`nv56-${p}-br`, p + '_br', 'Outlet', 'All Outlets', outlets(ctx, L[p + '_bu']).map((o) => [o.id, o.name]), L[p + '_br']); };
  const perSel = (ctx, p, label) => sel(`nv56-${p}-per`, p + '_per', label, null, Object.entries(PERIODS), ctx.L[p + '_per']);
  const catSel = (ctx, p) => sel(`nv56-${p}-cat`, p + '_cat', 'Asset Category', 'Semua kategori', cats(ctx.s), ctx.L[p + '_cat']);
  const filterBox = (ctx, p, fields, ph) => `<div class="card nv40-filter nv56-filter" id="nv56-${p}-filter"><div class="nv40-fgrid nv56-fgrid">${fields}</div><div class="nv2-search nv40-search nv56-search"><input class="inp" id="nv56-${p}-q" type="search" value="${esc(ctx.L[p + '_q'] || '')}" placeholder="${esc(ph)}" aria-label="Cari"><button class="btn sm" data-a="search" data-v="${p}" id="nv56-${p}-go">Cari</button><button class="btn sm ghost" data-a="reset" data-v="${p}" id="nv56-reset">↺ Reset Filter</button></div></div>`;
  const exportBar = (n) => `<div class="row nv40-exp nv56-exp"><span class="tiny muted">Export mengikuti tab, filter, entitas &amp; scope aktif — nilai sumber apa adanya, tanpa duplikasi join.</span><button class="btn sm" data-a="export" id="nv56-export" ${n ? '' : 'disabled'}>${ui.icon('download', 15)} Export Excel</button></div>`;
  const cardsHtml = (id, C) => `<div class="nv40-cards nv56-cards" id="${id}">${C.map(([k, l, v, u]) => `<button class="card nv40-card nv56-card" data-a="card" data-v="${k}" data-k="${k}"><span class="tiny muted">${esc(l)}</span><b class="nv40-cnum nv56-cnum">${v}</b><span class="tiny muted">${esc(u)}</span></button>`).join('')}</div>`;
  const chip = (ctx) => (fa(ctx) ? `<div class="row nv56-asset" id="nv56-asset"><span class="badge gold">Filter aset: ${esc(fa(ctx))} · ${esc(assetOf(ctx.s, fa(ctx)).name || '')}</span><button class="link small" data-a="clrAsset">Hapus filter ×</button></div>` : '');
  const tableCard = (t, pg, n) => `<div class="card nv56-tcard"><div class="nv56-scroll">${t}</div>${pg.html(n)}</div>`;

  /* ================= TAB 1 — Asset Capitalization (23 kolom) ================= */
  function capActs(ctx, r) {
    const out = [];
    const c = r.c;
    if (r.kind === 'PEND') {
      out.push(act('capAsset', r.asset, 'Detail'));
      if (isAsset(ctx) && r.sub !== 'INCOMPLETE') out.push(act('capReady', r.asset, r.sub === 'READY' ? 'Ubah Ready for Use' : 'Konfirmasi Ready for Use', r.sub === 'READY' ? 'ghost' : 'sm', 'nv56-ready-' + r.asset));
      if (isAsset(ctx) && r.sub === 'READY') out.push(act('capSubmit', r.asset, 'Ajukan kapitalisasi', 'sm', 'nv56-submit-' + r.asset));
      if (isAsset(ctx) && r.sub === 'INCOMPLETE') out.push(`<button class="btn sm ghost" data-nav="53" data-q='${q({ tab: 'REG', id: r.asset })}'>Lengkapi di NV-53</button>`);
      return `<div class="row nv56-acts">${out.join('')}</div>`;
    }
    if (r.kind === 'MIG') return `<div class="row nv56-acts">${act('capAsset', r.asset, 'Detail')}</div>`;
    out.push(act('capView', c.id, 'Detail'));
    if (isAsset(ctx) && c.status === 'RETURNED') out.push(act('capReady', c.asset, 'Ubah tanggal'), act('capSubmit', c.asset, 'Ajukan ulang', 'sm', 'nv56-resubmit-' + c.id));
    if (isAcct(ctx) && c.status === 'PENDING_VERIFICATION') out.push(act('capVerify', c.id, 'Verifikasi nilai', 'sm', 'nv56-verify-' + c.id));
    if (isAcct(ctx) && c.status === 'PENDING_REVIEW') out.push(act('capCreate', c.id, 'Buat dokumen', 'sm', 'nv56-create-' + c.id));
    if (isSpv(ctx) && c.status === 'PENDING_APPROVAL') out.push(c.createdBy === ctx.user.id || c.verifiedBy === ctx.user.id ? '<span class="badge" title="SoD: pembuat / verifikator tidak menyetujui">Menunggu SPV lain</span>' : act('capApprove', c.id, 'Approve', 'sm', 'nv56-approve-' + c.id));
    if (isAcct(ctx) && c.status === 'APPROVED') out.push(c.approvedBy === ctx.user.id ? '<span class="badge" title="SoD: approver tidak memposting">Posting oleh Accounting lain</span>' : act('capPost', c.id, c.postStatus === 'FAILED' ? 'Posting ulang' : 'Posting', 'sm', 'nv56-post-' + c.id));
    if (((isAsset(ctx) && c.submittedBy === ctx.user.id) || isAcct(ctx)) && ['PENDING_VERIFICATION', 'RETURNED', 'PENDING_REVIEW'].includes(c.status)) out.push(act('capCancel', c.id, 'Batalkan', 'ghost'));
    return `<div class="row nv56-acts">${out.join('')}</div>`;
  }
  function capTab(ctx) {
    const { s, L } = ctx;
    const all = capData(ctx).filter((r) => orgOk(ctx, r.org, 'c') && (!L.c_cat || assetOf(s, r.asset).cat === L.c_cat));
    const capAct = all.filter((r) => r.status === 'CAPITALIZED' && assetOf(s, r.asset).status !== 'DISPOSED');
    const C = [
      ['OUTSTANDING', 'Pending Capitalization', all.filter(capOutstanding).length, `aset Registered belum dikapitalisasi · ${all.filter((r) => r.status === 'PENDING_SUBMISSION').length} belum diajukan`],
      ['REVIEW', 'Pending Review', all.filter((r) => ['PENDING_VERIFICATION', 'PENDING_REVIEW', 'PENDING_APPROVAL'].includes(r.status)).length, 'dokumen · verifikasi nilai / pembuatan dokumen / approval SPV'],
      ['CAP_ACTIVE', 'Capitalized Assets', capAct.length, `aset terkapitalisasi belum disposed · ${capAct.filter((r) => r.kind === 'MIG').length} migrasi saldo awal`],
      ['CAP_ACTIVE', 'Capitalized Value', U.rp(U.sum(capAct, (r) => assetOf(s, r.asset).cost || 0)), 'saldo biaya perolehan diakui (bukan penambahan periode); tanpa estimasi rencana'],
    ];
    const rows = capRows(ctx);
    const pg = pager(L, 'CAP', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'c', `${scopeSel(ctx, 'c')}${perSel(ctx, 'c', 'Periode (tanggal kapitalisasi / pengajuan)')}${catSel(ctx, 'c')}${sel('nv56-c-acq', 'c_acq', 'Acquisition Type', 'Semua tipe', Object.entries(A.ACQ), L.c_acq)}${sel('nv56-c-st', 'c_st', 'Capitalization Status', 'Semua status', [['OUTSTANDING', 'Belum selesai (outstanding)'], ...Object.entries(CAPST).map(([k, v]) => [k, v[0]])], L.c_st)}`, 'Cari nama / kode aset, nomor CAP / CS, referensi perolehan, jurnal…');
    const t = ui.table([
      { h: 'Capitalization Reference', f: (r) => (r.c && r.c.ref ? `<button class="link mono small" data-a="capView" data-p="${esc(r.c.id)}">${esc(r.c.ref)}</button>` : r.c ? `<button class="link tiny muted" data-a="capView" data-p="${esc(r.c.id)}" title="Nomor CAP dibuat saat Accounting membuat dokumen">${esc(r.c.id)} (belum dibuat)</button>` : r.kind === 'MIG' ? '<span class="tiny muted">Migrasi saldo awal</span>' : dash) },
      { h: 'Asset Code', f: (r) => assetLink(ctx, r.asset) },
      { h: 'Asset Name', f: (r) => esc(assetOf(s, r.asset).name || '') },
      { h: 'Asset Category', f: (r) => esc(assetOf(s, r.asset).cat || '—') },
      { h: 'Business Unit', f: (r) => esc(buName(s, r.org)) },
      { h: 'Outlet', f: (r) => esc(outName(s, r.org)) },
      { h: 'Acquisition Date', f: (r) => (r.acquired ? dd(r.acquired) : NA('Belum dikonfirmasi Asset PIC')) },
      { h: 'Acquisition Reference', f: (r) => (r.c ? `<span class="small">${esc(A.ACQ[r.c.acqType])}</span><div class="mono tiny">${esc(r.c.acqRef)}</div>` : r.kind === 'MIG' ? `<span class="small">${esc(A.ACQ.MIGRATION)}</span>${r.a.source ? `<div class="mono tiny">${esc(r.a.source)}</div>` : ''}` : NA('Belum diajukan')) },
      { h: 'Ready for Use Date', f: (r) => (r.readyForUse ? dd(r.readyForUse) : r.kind === 'MIG' ? NA('Tidak tercatat (aset lama)') : NA('Belum dikonfirmasi')) },
      { h: 'Capitalization Date', f: (r) => (r.c && r.c.capDate ? dd(r.c.capDate) : r.kind === 'MIG' ? NA('Aset lama — termasuk saldo awal') : dash) },
      { h: 'Acquisition Value', num: true, f: (r) => (r.c && r.c.value ? rp(r.c.value.purchase - r.c.value.discount + r.c.value.tax) : r.kind === 'MIG' ? rp(r.a.cost) : NA('Belum diverifikasi')) },
      { h: 'Additional Capitalizable Cost', num: true, f: (r) => (r.c && r.c.value ? rp(r.c.value.addCost) : r.kind === 'MIG' ? NA('Tidak tercatat') : dash) },
      { h: 'Total Capitalized Value', num: true, f: (r) => (r.c && r.c.value ? `<b>${rp(r.c.value.total)}</b>${r.c.belowWarn ? ' <span class="badge warn" title="Di bawah Rp 1.000.000 — kebijakan threshold menunggu Accounting (D6)">&lt; 1 jt</span>' : ''}` : r.kind === 'MIG' ? rp(r.a.cost) : dash) },
      { h: 'Useful Life', f: (r) => (r.c && r.c.life ? r.c.life + ' bln' : r.kind === 'MIG' ? r.a.life + ' bln' : dash) },
      { h: 'Submitted By', f: (r) => (r.c ? who(s, r.c.submittedBy) : dash) },
      { h: 'Verified By', f: (r) => (r.c && r.c.verifiedBy ? who(s, r.c.verifiedBy) : dash) },
      { h: 'Created By', f: (r) => (r.c && r.c.createdBy ? who(s, r.c.createdBy) : dash) },
      { h: 'Approved By', f: (r) => (r.c && r.c.approvedBy ? who(s, r.c.approvedBy) : dash) },
      { h: 'Posted By', f: (r) => (r.c && r.c.postedBy ? who(s, r.c.postedBy) : dash) },
      { h: 'Journal Reference', f: (r) => (r.c ? jvLink(ctx, r.c.journal) : r.kind === 'MIG' ? (r.a.capJournal ? jvLink(ctx, r.a.capJournal) : NA('Saldo awal — tanpa jurnal kapitalisasi')) : dash) },
      { h: 'Capitalization Status', f: (r) => `${bdg(CAPST, r.status, 'nv56-capst')}${r.sub ? `<div class="tiny muted">${esc(SUBST[r.sub])}</div>` : ''}` },
      { h: 'Posting Status', f: (r) => (r.kind === 'MIG' ? bdg(POSTST, 'OPENING') : r.c ? bdg(POSTST, r.c.postStatus) + (r.c.postError ? `<div class="tiny bad-t">${esc(r.c.postError)}</div>` : '') : bdg(POSTST, 'NOT_POSTED')) },
      { h: 'Aksi', f: (r) => capActs(ctx, r) },
    ], page, { empty: 'Tidak ada data kapitalisasi sesuai filter.', rowCls: (r) => (ctx.L._hl && [r.id, r.asset, r.c && r.c.ref].includes(ctx.L._hl) ? 'nv56-hl' : ''), rowAttr: (r) => `data-cap="${esc(r.id)}" data-asset="${esc(r.asset)}" data-st="${r.status}"` });
    return `${cardsHtml('nv56-ccards', C)}${filt}<div class="row nv56-head"><span class="tiny muted">Kapitalisasi tidak otomatis dari registrasi / penerimaan (POL-01): Asset PIC konfirmasi Ready for Use &amp; mengajukan → Accounting verifikasi nilai &amp; membuat dokumen → SPV Accounting approve → Accounting posting. Aset baru wajib dari NV-53 (tidak ada pembuatan aset di sini).</span>${isAsset(ctx) ? `<button class="btn ghost" data-nav="53" data-q='${q({ tab: 'REG' })}'>Asset Register (NV-53)</button><button class="btn" data-a="capSub" id="nv56-sub-new">+ Subsequent Capitalization</button>` : ''}</div>${tableCard(t, pg, page.length)}${exportBar(rows.length)}`;
  }

  /* ================= TAB 2 — Asset Depreciation (25 kolom) ================= */
  function depSummary(ctx) {
    const { s, L } = ctx;
    const as = s.assets.filter((a) => a.fin && a.status !== 'DISPOSED' && orgOk(ctx, a.org, 'd') && (!L.d_cat || a.cat === L.d_cat));
    const cur = ym(s.meta.demoDate);
    const sched = as.map((a) => S.afcDepFor(s, a, S.afcLastPosted(s, a) ? S.ymAdd(S.afcLastPosted(s, a), 1) : S.afcBasis(s, a).depStart)).filter((d) => !d.ex);
    const pend = depData(ctx).filter((r) => orgOk(ctx, r.org, 'd') && A.DEP_OPEN.includes(r.b.status));
    return { as, cur, monthly: U.sum(sched, (d) => d.amount), acc: U.sum(as, (a) => S.afcPostedAcc(s, a)), nbv: U.sum(as, (a) => S.afcNbv(s, a)), pend, fully: as.filter((a) => S.afcFully(s, a)) };
  }
  function batchActs(ctx, b) {
    const out = [act('depView', b.id, 'Detail')];
    if (isSpv(ctx) && b.status === 'GENERATED') out.push(b.generatedBy === ctx.user.id ? '<span class="badge">Generator ≠ reviewer</span>' : act('depReview', b.id, 'Review', 'sm', 'nv56-dreview-' + b.id));
    if (isSpv(ctx) && b.status === 'REVIEWED') out.push(b.generatedBy === ctx.user.id ? '<span class="badge">Generator ≠ approver</span>' : act('depApprove', b.id, 'Approve', 'sm', 'nv56-dapprove-' + b.id));
    if (isAcct(ctx) && b.status === 'APPROVED') out.push(b.approvedBy === ctx.user.id ? '<span class="badge">Posting oleh Accounting lain</span>' : act('depPost', b.id, b.postStatus === 'FAILED' ? 'Posting ulang' : 'Posting', 'sm', 'nv56-dpost-' + b.id));
    if (isAcct(ctx) && (['GENERATED', 'RETURNED'].includes(b.status) || (b.status === 'APPROVED' && b.postStatus === 'FAILED'))) out.push(act('depCancel', b.id, 'Batalkan', 'ghost'));
    return `<div class="row nv56-acts">${out.join('')}</div>`;
  }
  function depTab(ctx) {
    const { s, L } = ctx;
    const d = depSummary(ctx);
    const C = [
      ['TOTAL', 'Total Capitalized Assets', d.as.length, 'aset terkapitalisasi belum disposed (termasuk migrasi)'],
      ['SCHED', 'Monthly Depreciation', U.rp(d.monthly), 'scheduled — periode berikutnya per aset yang belum diposting (bukan beban terposting)'],
      ['ACC', 'Accumulated Depreciation', U.rp(d.acc), 'saldo posted: saldo awal migrasi + batch POSTED'],
      ['NBV', 'Net Book Value', U.rp(d.nbv), 'biaya perolehan − akumulasi posted (per aset, tanpa duplikasi)'],
      ['PENDING', 'Pending Posting', `${d.pend.length} · ${U.rp(U.sum(d.pend, (r) => r.amount))}`, 'baris batch Generated / Reviewed / Approved belum diposting'],
      ['FULLY', 'Fully Depreciated Assets', d.fully.length, 'tetap Active bila masih dipakai (POL-04)'],
    ];
    const rows = depRows(ctx);
    const pg = pager(L, 'DEP', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'd', `${scopeSel(ctx, 'd')}${perSel(ctx, 'd', 'Periode (periode akuntansi batch)')}${catSel(ctx, 'd')}${sel('nv56-d-meth', 'd_meth', 'Depreciation Method', 'Semua metode', [[A.METHOD, A.METHOD + ' (straight-line)']], L.d_meth)}${sel('nv56-d-post', 'd_post', 'Posting Status', 'Semua status', [['PENDING', 'Pending Posting'], ['NOT_POSTED', 'Not Posted'], ['POSTED', 'Posted'], ['FAILED', 'Posting Failed']], L.d_post)}`, 'Cari nama / kode aset, nomor depresiasi / batch, jurnal…');
    const t = ui.table([
      { h: 'Depreciation Reference', f: (r) => `<button class="link mono small" data-a="depView" data-p="${esc(r.b.id)}">${esc(r.ref)}</button>` },
      { h: 'Period', f: (r) => `<span class="mono small">${esc(r.b.period)}</span>` },
      { h: 'Asset Code', f: (r) => assetLink(ctx, r.asset) },
      { h: 'Asset Name', f: (r) => esc(assetOf(s, r.asset).name || '') },
      { h: 'Asset Category', f: (r) => esc(assetOf(s, r.asset).cat || '') },
      { h: 'Business Unit', f: (r) => esc(buName(s, r.org)) },
      { h: 'Outlet', f: (r) => esc(outName(s, r.org)) },
      { h: 'Acquisition Value', num: true, f: (r) => rp(assetOf(s, r.asset).cost) },
      { h: 'Capitalized Value', num: true, f: (r) => rp(assetOf(s, r.asset).cost) },
      { h: 'Ready for Use Date', f: (r) => { const f = assetOf(s, r.asset).fin || {}; return f.readyForUse ? dd(f.readyForUse) : NA('Aset lama — tidak tercatat'); } },
      { h: 'Depreciation Method', f: (r) => esc(assetOf(s, r.asset).method || A.METHOD) },
      { h: 'Useful Life', f: (r) => (assetOf(s, r.asset).life || '—') + ' bln' },
      { h: 'Residual Value', num: true, f: (r) => rp((assetOf(s, r.asset).fin || {}).residual || 0) },
      { h: 'Opening Book Value', num: true, f: (r) => rp(r.opening) },
      { h: 'Monthly Depreciation', num: true, f: (r) => `<b>${rp(r.amount)}</b>` },
      { h: 'Accumulated Depreciation', num: true, f: (r) => rp(r.accAfter) },
      { h: 'Closing Book Value', num: true, f: (r) => rp(r.closing) },
      { h: 'Generated By', f: (r) => who(s, r.b.generatedBy) },
      { h: 'Reviewed By', f: (r) => (r.b.reviewedBy ? who(s, r.b.reviewedBy) : dash) },
      { h: 'Approved By', f: (r) => (r.b.approvedBy ? who(s, r.b.approvedBy) : dash) },
      { h: 'Posted By', f: (r) => (r.b.postedBy ? who(s, r.b.postedBy) : dash) },
      { h: 'Journal Reference', f: (r) => jvLink(ctx, r.b.journal) },
      { h: 'Depreciation Status', f: (r) => `${bdg(DEPST, r.b.status, 'nv56-depst')}${S.afcFully(s, assetOf(s, r.asset)) && r.b.status === 'POSTED' && r.closing <= ((assetOf(s, r.asset).fin || {}).residual || 0) + 0.5 ? '<div><span class="badge info">Fully Depreciated</span></div>' : ''}` },
      { h: 'Posting Status', f: (r) => bdg(POSTST, postOf(r.b)) + (r.b.postError ? `<div class="tiny bad-t">${esc(r.b.postError)}</div>` : '') },
      { h: 'Aksi', f: (r) => batchActs(ctx, r.b) },
    ], page, { empty: (s.depBatches || []).length ? 'Tidak ada baris depresiasi sesuai filter.' : 'Belum ada batch depresiasi. Accounting: Generate Batch Depreciation per entitas & periode.', rowCls: (r) => (ctx.L._hl && [r.b.id, r.ref].includes(ctx.L._hl) ? 'nv56-hl' : ''), rowAttr: (r) => `data-dep="${esc(r.b.id)}" data-asset="${esc(r.asset)}" data-st="${r.b.status}"` });
    const open = (s.depBatches || []).filter((b) => A.DEP_OPEN.includes(b.status) || b.status === 'RETURNED').filter((b) => b.lines.some((l) => ctx.inScope(l.org)));
    const strip = open.length ? `<div class="card nv56-batches" id="nv56-batches"><h3>Batch berjalan</h3>${ui.table([
      { h: 'Batch', f: (b) => `<span class="mono small">${esc(b.id)}</span>` }, { h: 'Entitas (proxy BU)', f: (b) => esc(S.orgName(s, b.entity)) }, { h: 'Outlet', f: (b) => (b.outlet ? esc(S.orgName(s, b.outlet)) : 'Semua') }, { h: 'Periode', f: (b) => `<span class="mono">${esc(b.period)}</span>` },
      { h: 'Aset', num: true, f: (b) => b.lines.length }, { h: 'Total', num: true, f: (b) => U.rp(b.total) }, { h: 'Status', f: (b) => bdg(DEPST, b.status) + (b.postError ? `<div class="tiny bad-t">${esc(b.postError)}</div>` : '') }, { h: 'Aksi', f: (b) => batchActs(ctx, b) },
    ], open, { rowAttr: (b) => `data-batch="${esc(b.id)}"` })}</div>` : '';
    const prim = isAcct(ctx) ? `<button class="btn" data-a="depGen" id="nv56-gen">Generate Batch Depreciation</button>` : '';
    return `${cardsHtml('nv56-dcards', C)}${filt}<div class="row nv56-head"><span class="tiny muted">Batch per entitas akuntansi (proxy BU — legal entity belum ada, D3), outlet &amp; periode. Accounting generate → SPV Accounting review &amp; approve → Accounting posting (jurnal Dr 6220 / Cr 1519). Period lock belum ada di HAWK-Preview (D4): periode tidak boleh di masa depan, berurutan, satu posting per aset per periode. Saldo awal migrasi per ${dd(A.CUTOFF)}.</span>${prim}</div>${strip}${tableCard(t, pg, page.length)}${exportBar(rows.length)}`;
  }

  /* ================= TAB 3 — Asset Disposal (29 kolom) ================= */
  function dspActs(ctx, d) {
    const out = [act('dspView', d.id, 'Detail')];
    if (isAsset(ctx)) {
      if (d.legacy && !d.type && d.status === 'PENDING_VERIFICATION') out.push(act('dspComplete', d.id, 'Lengkapi data', 'sm', 'nv56-xcomplete-' + d.id));
      else if (d.status === 'PENDING_VERIFICATION') out.push(act('dspVerify', d.id, 'Verifikasi fisik', 'sm', 'nv56-xverify-' + d.id));
      if (d.status === 'APPROVED' && d.physical === 'PENDING_CONFIRMATION') out.push(act('dspConfirm', d.id, d.missing ? 'Konfirmasi tidak ditemukan' : 'Konfirmasi disposal fisik', 'sm', 'nv56-xconfirm-' + d.id));
      if (['PENDING_VERIFICATION', 'PENDING_REVIEW'].includes(d.status)) out.push(act('dspCancel', d.id, 'Batalkan', 'ghost'));
    }
    if (isAcct(ctx) && d.status === 'PENDING_REVIEW') out.push(act('dspReview', d.id, 'Review finansial', 'sm', 'nv56-xreview-' + d.id));
    if (isFm(ctx) && d.status === 'PENDING_APPROVAL') out.push(d.reviewedBy === ctx.user.id ? '<span class="badge">Reviewer ≠ approver</span>' : act('dspApprove', d.id, 'Approve', 'sm', 'nv56-xapprove-' + d.id));
    if (isOutlet(ctx) && d.status === 'APPROVED' && d.physical === 'NOT_EXECUTED') out.push(act('dspExec', d.id, 'Catat eksekusi fisik', 'sm', 'nv56-xexec-' + d.id));
    if (isAcct(ctx) && d.status === 'APPROVED' && d.physical === 'CONFIRMED') out.push(d.approvedBy === ctx.user.id ? '<span class="badge">Posting oleh Accounting lain</span>' : act('dspPost', d.id, d.postStatus === 'FAILED' ? 'Posting ulang' : 'Posting', 'sm', 'nv56-xpost-' + d.id));
    if (d.status === 'APPROVED' && d.physical === 'NOT_EXECUTED' && !S.isOutlet(ctx.s, d.org) && !isOutlet(ctx)) out.push(BLK('Aset non-outlet: eksekusi fisik belum punya PIC lokasi (D20)'));
    return `<div class="row nv56-acts">${out.join('')}</div>`;
  }
  const dspVal = (ctx, v) => (isOutlet(ctx) ? RESTRICT : rp(v));
  function dspTab(ctx) {
    const { s, L } = ctx;
    const all = dspAll(ctx).filter((d) => orgOk(ctx, d.org, 'x') && (!L.x_cat || assetOf(s, d.asset).cat === L.x_cat));
    const done = all.filter((d) => d.status === 'COMPLETED' && inPeriod(s, L.x_per, d.effectiveDate));
    const est = all.filter((d) => ['PENDING_APPROVAL', 'APPROVED'].includes(d.status) && d.review);
    const C = [
      ['PENDING_APPROVAL', 'Pending Approval', all.filter((d) => d.status === 'PENDING_APPROVAL').length, 'dokumen · menunggu Finance Manager'],
      ['PENDING_DISPOSAL', 'Pending Disposal', all.filter((d) => d.status === 'APPROVED').length, `dokumen disetujui belum diposting · ${all.filter((d) => d.status === 'APPROVED' && d.physical === 'NOT_EXECUTED').length} belum dieksekusi`],
      ['COMPLETED', 'Disposed Assets', done.length, 'aset · disposal diposting (derecognized) pada periode filter'],
      ['COMPLETED', 'Disposal Gain / Loss', isOutlet(ctx) ? '—' : U.rp(U.sum(done, (d) => d.actual.gain)), isOutlet(ctx) ? 'nilai finansial dibatasi' : `recognized (posted) · estimasi dokumen berjalan ${U.rp(U.sum(est, (d) => d.review.estGain))} (belum diakui)`],
    ];
    const rows = dspRows(ctx);
    const pg = pager(L, 'DSP', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'x', `${scopeSel(ctx, 'x')}${perSel(ctx, 'x', 'Periode (request / tanggal efektif)')}${catSel(ctx, 'x')}${sel('nv56-x-type', 'x_type', 'Disposal Type', 'Semua jenis', Object.entries(A.DSP_TYPES), L.x_type)}${sel('nv56-x-st', 'x_st', 'Disposal Status', 'Semua status', [['OPEN', 'Belum selesai (outstanding)'], ...Object.entries(DSPST).map(([k, v]) => [k, v[0]])], L.x_st)}`, 'Cari nama / kode aset, nomor disposal, jurnal, referensi…');
    const t = ui.table([
      { h: 'Disposal Reference', f: (d) => `<button class="link mono small" data-a="dspView" data-p="${esc(d.id)}">${esc(d.id)}</button>${d.legacy ? '<div class="tiny muted">migrasi data lama</div>' : ''}` },
      { h: 'Request Date', f: (d) => (d.date ? dd(d.date) : NA('Tidak tercatat (data lama)')) },
      { h: 'Asset Code', f: (d) => assetLink(ctx, d.asset) },
      { h: 'Asset Name', f: (d) => esc(assetOf(s, d.asset).name || '') },
      { h: 'Asset Category', f: (d) => esc(assetOf(s, d.asset).cat || '') },
      { h: 'Business Unit', f: (d) => esc(buName(s, d.org)) },
      { h: 'Outlet', f: (d) => esc(outName(s, d.org)) },
      { h: 'Asset Condition', f: (d) => esc((d.verify && d.verify.condition) || d.condition || '—') },
      { h: 'Disposal Type', f: (d) => (d.type ? esc(A.DSP_TYPES[d.type]) + (d.missing ? ' <span class="badge warn">Aset hilang</span>' : '') : NA('Belum dilengkapi')) },
      { h: 'Disposal Reason', f: (d) => `<span class="small">${esc(d.reason)}</span>` },
      { h: 'Capitalized Value', num: true, f: (d) => dspVal(ctx, d.actual ? d.actual.cost0 : assetOf(s, d.asset).cost) },
      { h: 'Accumulated Depreciation', num: true, f: (d) => dspVal(ctx, d.actual ? d.actual.acc : S.afcPostedAcc(s, assetOf(s, d.asset))) },
      { h: 'Net Book Value', num: true, f: (d) => dspVal(ctx, d.actual ? d.actual.nbv : S.afcNbv(s, assetOf(s, d.asset))) },
      { h: 'Disposal Proceeds', num: true, f: (d) => (isOutlet(ctx) ? RESTRICT : d.actual ? rp(d.actual.proceeds) : d.review ? `${rp(d.review.estProceeds)} <span class="tiny muted">est.</span>` : dash) },
      { h: 'Disposal Cost', num: true, f: (d) => (isOutlet(ctx) ? RESTRICT : d.actual ? rp(d.actual.cost) : d.review ? `${rp(d.review.estCost)} <span class="tiny muted">est.</span>` : dash) },
      { h: 'Gain / Loss', num: true, f: (d) => (isOutlet(ctx) ? RESTRICT : d.actual ? `<b class="${d.actual.gain < 0 ? 'bad-t' : ''}">${rp(d.actual.gain)}</b> <span class="tiny muted">recognized</span>` : d.review ? `${rp(d.review.estGain)} <span class="tiny muted">estimasi</span>` : dash) },
      { h: 'Requested By', f: (d) => (d.requestedBy ? who(s, d.requestedBy) : NA('Tidak tercatat (data lama)')) },
      { h: 'Physical Verified By', f: (d) => (d.verifiedBy ? who(s, d.verifiedBy) : dash) },
      { h: 'Financial Reviewed By', f: (d) => (d.reviewedBy ? who(s, d.reviewedBy) : dash) },
      { h: 'Approved By', f: (d) => (d.approvedBy ? who(s, d.approvedBy) : d.rejectedBy ? `${who(s, d.rejectedBy)} <span class="tiny muted">(reject)</span>` : dash) },
      { h: 'Executed By', f: (d) => (d.executedBy ? who(s, d.executedBy) : d.missing && d.approval === 'APPROVED' ? '<span class="tiny muted">Tidak dieksekusi (aset hilang)</span>' : dash) },
      { h: 'Confirmed By', f: (d) => (d.confirmedBy ? who(s, d.confirmedBy) : dash) },
      { h: 'Posted By', f: (d) => (d.postedBy ? who(s, d.postedBy) : dash) },
      { h: 'Disposal Date', f: (d) => (d.effectiveDate ? dd(d.effectiveDate) : d.proposedDate ? `${dd(d.proposedDate)} <span class="tiny muted">usulan</span>` : dash) },
      { h: 'Journal Reference', f: (d) => jvLink(ctx, d.journal) },
      { h: 'Disposal Status', f: (d) => bdg(DSPST, d.status, 'nv56-dspst') },
      { h: 'Physical Disposal Status', f: (d) => bdg(PHYST, d.physical, 'nv56-phy') },
      { h: 'Posting Status', f: (d) => bdg(POSTST, d.postStatus) + (d.postError ? `<div class="tiny bad-t">${esc(d.postError)}</div>` : '') },
      { h: 'Aksi', f: (d) => dspActs(ctx, d) },
    ], page, { empty: 'Tidak ada dokumen disposal sesuai filter.', rowCls: (d) => (ctx.L._hl && [d.id, d.asset].includes(ctx.L._hl) ? 'nv56-hl' : ''), rowAttr: (d) => `data-dsp="${esc(d.id)}" data-asset="${esc(d.asset)}" data-st="${d.status}"` });
    const prim = isAsset(ctx) ? `<button class="btn" data-a="dspNew" id="nv56-new-dsp">+ Ajukan disposal</button>` : '';
    const note = isOutlet(ctx) ? 'Outlet (Supervisor) mencatat eksekusi fisik disposal yang sudah disetujui Finance Manager untuk aset di outlet Anda. Nilai finansial dibatasi.' : 'Asset PIC mengajukan &amp; memverifikasi fisik → Accounting review dampak finansial → Finance Manager approve → Outlet eksekusi fisik → Asset PIC konfirmasi → Accounting posting (POL-03). Approved ≠ dieksekusi ≠ diposting. Aset habis disusutkan / rusak tidak pernah otomatis di-dispose.';
    return `${cardsHtml('nv56-xcards', C)}${filt}<div class="row nv56-head"><span class="tiny muted">${note}</span>${prim}</div>${tableCard(t, pg, page.length)}${exportBar(rows.length)}`;
  }

  /* ================= TAB 4 — Financial History (17 kolom, view only) ================= */
  function hisTab(ctx) {
    const { s, L } = ctx;
    const rows = hisRows(ctx);
    const pg = pager(L, 'HIS', rows.length);
    const page = rows.slice(pg.from, pg.from + pg.ps);
    const filt = filterBox(ctx, 'h', `${scopeSel(ctx, 'h')}${perSel(ctx, 'h', 'Periode (tanggal posting / transaksi)')}${catSel(ctx, 'h')}${sel('nv56-h-post', 'h_post', 'Posting Status', 'Semua status', [['POSTED', 'Posted'], ['FAILED', 'Posting Failed'], ['OPENING', 'Saldo awal migrasi']], L.h_post)}${sel('nv56-h-type', 'h_type', 'Transaction Type', 'Semua jenis', Object.entries(TXT).map(([k, v]) => [k, v + (TXT_BLOCKED.includes(k) ? ' (BLOCKED)' : '')]), L.h_type)}`, 'Cari nama / kode aset, nomor transaksi, sumber, jurnal…');
    const t = ui.table([
      { h: 'Transaction Reference', f: (r) => `<button class="link mono small" data-a="hisView" data-p="${esc(r.id)}">${esc(r.id)}</button>` },
      { h: 'Transaction Date', f: (r) => dd(r.date) },
      { h: 'Transaction Type', f: (r) => esc(TXT[r.type]) },
      { h: 'Asset Code', f: (r) => assetLink(ctx, r.asset) },
      { h: 'Asset Name', f: (r) => esc(assetOf(s, r.asset).name || '') },
      { h: 'Asset Category', f: (r) => esc(assetOf(s, r.asset).cat || '') },
      { h: 'Business Unit', f: (r) => esc(buName(s, r.org)) },
      { h: 'Outlet', f: (r) => esc(outName(s, r.org)) },
      { h: 'Opening Book Value', num: true, f: (r) => (r.open === null ? NA(r.type === 'OPENING' ? 'Sebelum migrasi — tidak tercatat' : '') : rp(r.open)) },
      { h: 'Transaction Amount', num: true, f: (r) => (r.amount === null ? NA() : `<span title="${r.type === 'OPENING' ? 'Nilai buku awal (cost − akumulasi saldo awal), dihitung dengan formula garis lurus dari data aset — belum diverifikasi Accounting' : r.type === 'CAPITALIZATION' ? 'Penambahan biaya perolehan' : 'Pengurang nilai buku'}">${rp(r.amount)}</span>${r.type === 'OPENING' ? '<div class="tiny muted nv56-calc">dihitung · belum diverifikasi</div>' : ''}`) },
      { h: 'Closing Book Value', num: true, f: (r) => (r.close === null ? NA() : rp(r.close)) },
      { h: 'Source Reference', f: (r) => `<span class="small">${esc(r.src)}</span>` },
      { h: 'Journal Reference', f: (r) => (r.type === 'OPENING' ? NA('Saldo awal — tanpa jurnal') : jvLink(ctx, r.journal)) },
      { h: 'Posted By', f: (r) => (r.by ? who(s, r.by) : dash) },
      { h: 'Posting Date', f: (r) => (r.postDate ? dd(r.postDate) : dash) },
      { h: 'Posting Status', f: (r) => bdg(POSTST, r.post) },
      { h: 'Aksi', f: (r) => act('hisView', r.id, 'Detail') },
    ], page, { empty: 'Tidak ada transaksi finansial sesuai filter.', rowAttr: (r) => `data-his="${esc(r.id)}" data-type="${r.type}"` });
    return `${filt}<div class="row nv56-head"><span class="tiny muted" id="nv56-his-note">View only — tidak ada edit, approval atau posting di sini. Transaksi yang sudah diposting tidak diubah; koreksi lewat <b>Authorized Reversal</b> (jurnal balik) dan perubahan estimasi lewat <b>Authorized Financial Adjustment</b> di tab Kontrol Accounting ${DEMO}. Impairment / revaluasi ${BLK('Kebijakan Accounting belum ada')}. Saldo awal migrasi ${dd(A.CUTOFF)} dihitung dari data aset (garis lurus, residu 0) sampai diverifikasi Accounting; Rp 0 = hasil hitung habis disusutkan.</span></div>${tableCard(t, pg, page.length)}${exportBar(rows.length)}`;
  }


  /* ================= TAB 5 — Kontrol Accounting (Readiness K5, kebijakan DEMO) ================= */
  const FARST = { PENDING_APPROVAL: ['Pending Approval FM', 'gold'], APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'bad'] };
  const OVST = { VERIFIED: ['Verified — sesuai sumber', 'ok'], VERIFIED_VARIANCE: ['Verified — ada selisih', 'warn'] };
  function actTab(ctx) {
    const { s } = ctx;
    const canAcct = isAcct(ctx) && !isFm(ctx);
    const mig = s.assets.filter((a) => a.fin && a.fin.model === 'MIGRATION' && orgOk(ctx, a.org, 'a'));
    const t1 = ui.table([
      { h: 'Asset', f: (a) => `${assetLink(ctx, a.id)}<div class="tiny">${esc(a.name)}</div>` },
      { h: 'Cut-off', f: (a) => dd(a.fin.cutoff) },
      { h: 'Perolehan (sistem)', num: true, f: (a) => rp(a.cost) },
      { h: 'Akum. awal (sistem, dihitung)', num: true, f: (a) => rp(a.fin.openingAcc) },
      { h: 'NBV awal (sistem)', num: true, f: (a) => rp(a.cost - a.fin.openingAcc) },
      { h: 'Perolehan (sumber)', num: true, f: (a) => (a.fin.openingCheck ? rp(a.fin.openingCheck.srcCost) : NA('Belum diinput Accounting')) },
      { h: 'Akum. (sumber)', num: true, f: (a) => (a.fin.openingCheck ? rp(a.fin.openingCheck.srcAcc) : NA('Belum diinput Accounting')) },
      { h: 'Selisih NBV', num: true, f: (a) => (a.fin.openingCheck ? `<span class="${a.fin.openingCheck.varNbv ? 'bad-t' : ''}">${rp(a.fin.openingCheck.varNbv)}</span>` : dash) },
      { h: 'Referensi sumber', f: (a) => (a.fin.openingCheck ? `<span class="mono tiny">${esc(a.fin.openingCheck.srcRef)}</span>` : dash) },
      { h: 'Status', f: (a) => (a.fin.openingCheck ? bdg(OVST, a.fin.openingCheck.status, 'nv56-ovst') : '<span class="badge info nv56-ovst" data-st="CALC">Dihitung — belum diverifikasi</span>') },
      { h: 'Aksi', f: (a) => (isSpv(ctx) ? act('ovNew', a.id, a.fin.openingCheck ? 'Verifikasi ulang' : 'Verifikasi', 'sm', 'nv56-ov-' + a.id) : dash) },
    ], mig, { empty: 'Tidak ada aset migrasi di scope.', rowAttr: (a) => `data-ov="${esc(a.id)}"` });
    const reqs = (s.afcRequests || []).filter((r) => ctx.inScope((S.asset(s, r.asset) || {}).org));
    const t2 = ui.table([
      { h: 'No.', f: (r) => `<span class="mono small">${esc(r.id)}</span>` },
      { h: 'Jenis', f: (r) => esc(S.AFR.TYPES[r.type]) },
      { h: 'Asset', f: (r) => assetLink(ctx, r.asset) + ((r.assets || []).length > 1 ? `<div class="tiny muted">+${r.assets.length - 1} aset</div>` : '') },
      { h: 'Detail', f: (r) => (r.type === 'REVERSAL' ? `Jurnal ${jvLink(ctx, r.journal)} · ${esc(TXT[r.kind] || r.kind)}${r.reversalJournal ? ` → ${jvLink(ctx, r.reversalJournal)}` : ''}` : `<span class="small">Sisa umur ${r.before.remLife} → <b>${r.after.remLife}</b> bln · residu ${rp(r.before.residual)} → <b>${rp(r.after.residual)}</b>${r.effectiveFrom ? ` · mulai ${esc(r.effectiveFrom)}` : ''}</span>`) },
      { h: 'Alasan', f: (r) => `<span class="small">${esc(r.reason)}</span>` },
      { h: 'Diajukan', f: (r) => `${who(s, r.submittedBy)}<div class="tiny muted">${esc(String(r.submittedAt).slice(0, 16).replace('T', ' '))}</div>` },
      { h: 'Keputusan', f: (r) => (r.decidedBy ? `${who(s, r.decidedBy)}${r.decisionNote ? `<div class="tiny muted">${esc(r.decisionNote)}</div>` : ''}` : dash) },
      { h: 'Status', f: (r) => bdg(FARST, r.status, 'nv56-farst') },
      { h: 'Aksi', f: (r) => (r.status === 'PENDING_APPROVAL' && isFm(ctx) && r.submittedBy !== ctx.user.id ? act('farDec', r.id, 'Putuskan', 'sm', 'nv56-fd-' + r.id) : dash) },
    ], reqs, { empty: 'Belum ada permintaan reversal / adjustment.', rowAttr: (r) => `data-far="${esc(r.id)}" data-st="${r.status}"` });
    const jvs = (s.journals || []).filter((j) => j.origin === 'NV-56' && S.AFR.REV_KINDS.includes(j.kind) && !j.reversed).map((j) => ({ j, x: S.afcJournalDoc(s, j.id) })).filter((r) => r.x && r.x.assets.some((id) => ctx.inScope((S.asset(s, id) || {}).org)));
    const t3 = ui.table([
      { h: 'Jurnal', f: (r) => jvLink(ctx, r.j.id) },
      { h: 'Jenis', f: (r) => esc(TXT[r.j.kind] || r.j.kind) },
      { h: 'Dokumen sumber', f: (r) => `<span class="mono small">${esc(r.x.doc.ref || r.x.doc.id)}</span>` },
      { h: 'Aset', f: (r) => r.x.assets.map((id) => `<span class="mono tiny">${esc(id)}</span>`).join(' ') },
      { h: 'Tanggal', f: (r) => dd(r.j.postedAt || r.j.ts) },
      { h: 'Nilai', num: true, f: (r) => rp(U.sum(r.j.lines, (l) => l.dr)) },
      { h: 'Syarat reversal', f: (r) => { const b = S.afcRevBlock(s, r.j.id); return b ? `<span class="tiny muted nv56-revblk">${esc(b)}</span>` : '<span class="badge ok">Dapat diajukan</span>'; } },
      { h: 'Aksi', f: (r) => (canAcct && !S.afcRevBlock(s, r.j.id) && !(s.afcRequests || []).some((x) => x.journal === r.j.id && x.status === 'PENDING_APPROVAL') ? act('revNew', r.j.id, 'Ajukan reversal', 'sm', 'nv56-rv-' + r.j.id) : dash) },
    ], jvs, { empty: 'Belum ada jurnal NV-56 yang diposting.', rowAttr: (r) => `data-jv="${esc(r.j.id)}"` });
    const prj = S.afcProjectRecon(s).filter((r) => r.assets.some((id) => ctx.inScope((S.asset(s, id) || {}).org)));
    const t4 = ui.table([
      { h: 'Proyek', f: (r) => `<span class="mono small">${esc(r.project.id)}</span><div class="tiny">${esc(r.project.name)}</div>` },
      { h: 'Capex proyek', num: true, f: (r) => rp(r.project.capex) },
      { h: 'Aset tertaut', f: (r) => r.assets.map((id) => assetLink(ctx, id)).join(' ') },
      { h: 'Nilai perolehan aset', num: true, f: (r) => (r.assetCost === null ? NA() : rp(r.assetCost)) },
      { h: 'Selisih', num: true, f: (r) => (r.assetCost === null ? NA() : rp(r.project.capex - r.assetCost)) },
      { h: 'Status', f: () => '<span class="badge warn nv56-prjrec">Perlu rekonsiliasi Accounting</span>' },
    ], prj, { empty: 'Tidak ada proyek yang tertaut ke aset.', rowAttr: (r) => `data-prj="${esc(r.project.id)}"` });
    return `<div class="card nv56-actnote" id="nv56-act-note">${DEMO}<p class="small" style="margin:6px 0 0">Mekanisme Accounting untuk prototype — disetujui sebagai keputusan teknis (Readiness Addendum 001, F1–F6), <b>belum dikonfirmasi Accounting</b>. Approval reversal &amp; adjustment: Finance Manager (Asri), bukan pengaju. Impairment / revaluasi ${BLK('Kebijakan Accounting belum ada')}.</p></div>
      <div class="card" id="nv56-ov"><h3>1 · Verifikasi saldo awal migrasi (${dd(A.CUTOFF)})</h3><p class="tiny muted">SPV Accounting (Meli) menginput nilai dari dokumen sumber; sistem menampilkan selisih. Tidak membuat jurnal dan tidak mengubah nilai aset.</p><div class="nv56-scroll">${t1}</div></div>
      <div class="card" id="nv56-rev"><h3>2 · Authorized Reversal</h3><p class="tiny muted">Jurnal balik (Dr/Cr ditukar) di periode berjalan; jurnal asal ditandai REVERSED. Depresiasi di-reverse mundur dari periode terakhir; periode tersebut dapat di-generate ulang. Diajukan Accounting → disetujui Finance Manager.</p><div class="nv56-scroll">${t3}</div></div>
      <div class="card" id="nv56-adj"><div class="row"><h3 style="margin:0">3 · Authorized Financial Adjustment</h3>${canAcct ? '<button class="btn sm" data-a="adjNew" id="nv56-adj-new" style="margin-left:auto">+ Financial Adjustment</button>' : ''}</div><p class="tiny muted">Hanya sisa umur manfaat &amp; nilai residu, prospektif mulai periode berikutnya yang belum diposting, tanpa jurnal.</p></div>
      <div class="card" id="nv56-far"><h3>Permintaan reversal &amp; adjustment</h3><div class="nv56-scroll">${t2}</div></div>
      <div class="card" id="nv56-prj"><h3>4 · Proyek ↔ aset (rekonsiliasi)</h3><p class="tiny muted">Angka tidak diubah. Capex proyek dibandingkan dengan nilai perolehan aset yang tertaut; selisih menunggu rekonsiliasi Accounting.</p><div class="nv56-scroll">${t4}</div></div>`;
  }
  function ovModal(ctx, id) {
    const s = HAWK.store.state;
    const a = assetOf(s, id);
    const v = a.fin.openingCheck || {};
    ui.openModal('Verifikasi saldo awal ' + esc(a.id), `<div class="stack" id="nv56-ovform">${DEMO}${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Cut-off', dd(a.fin.cutoff)], ['Perolehan (sistem)', rp(a.cost)], ['Akumulasi awal (sistem, dihitung)', rp(a.fin.openingAcc)], ['NBV awal (sistem)', rp(a.cost - a.fin.openingAcc)]])}
      <div class="grid g2">${fld('Perolehan menurut sumber (Rp) *', inp('nv56-f-scost', v.srcCost === undefined ? '' : v.srcCost, 'type="number" min="0"'))}${fld('Akumulasi penyusutan menurut sumber (Rp) *', inp('nv56-f-sacc', v.srcAcc === undefined ? '' : v.srcAcc, 'type="number" min="0"'))}</div>
      ${fld('Referensi dokumen sumber *', inp('nv56-f-sref', v.srcRef || '', 'placeholder="FA register / GL / laporan audit"'))}${fld('Catatan (wajib bila ada selisih)', area('nv56-f-note', v.note || ''))}
      <p class="tiny muted">Nilai sumber diisi Accounting dari dokumen yang dimiliki — sistem tidak mengisi otomatis.</p></div>`, foot('ovGo', id, 'Simpan verifikasi'));
  }
  function revModal(ctx, jid) {
    const s = HAWK.store.state;
    const x = S.afcJournalDoc(s, jid);
    ui.openModal('Ajukan reversal ' + esc(jid), `<div class="stack" id="nv56-revform">${DEMO}${kv([['Jurnal', esc(jid)], ['Jenis', esc(TXT[x.kind] || x.kind)], ['Dokumen sumber', esc(x.doc.ref || x.doc.id)], ['Aset', x.assets.map(esc).join(', ')], ['Baris jurnal', x.j.lines.map((l) => `<div class="tiny mono">${esc(l.acc)} · Dr ${U.rp(l.dr)} · Cr ${U.rp(l.cr)}</div>`).join('')]])}
      ${fld('Alasan reversal *', area('nv56-f-note', '', 'Min. 10 karakter'))}<p class="tiny muted">Setelah disetujui Finance Manager: jurnal balik di periode berjalan, dokumen sumber berstatus Reversed.</p></div>`, foot('revGo', jid, 'Ajukan ke Finance Manager'));
  }
  function adjModal(ctx) {
    const s = HAWK.store.state;
    const as = s.assets.filter((a) => a.status === 'ACTIVE' && S.afcBasis(s, a) && ctx.inScope(a.org));
    const cur = ctx.L._adjA && as.some((a) => a.id === ctx.L._adjA) ? ctx.L._adjA : (as[0] || {}).id;
    const a = assetOf(s, cur);
    const b = S.afcBasis(s, a) || {};
    ui.openModal('+ Financial Adjustment', `<div class="stack" id="nv56-adjform">${DEMO}
      ${fld('Asset *', `<select class="inp" id="nv56-f-aasset" data-ch="adjAsset">${opts(as.map((x) => [x.id, `${x.id} · ${x.name}`]), cur)}</select>`)}
      ${kv([['Nilai buku saat ini', rp(S.afcNbv(s, a))], ['Residu saat ini', rp(b.residual)], ['Umur manfaat tercatat', a.life ? a.life + ' bln' : dash], ['Periode berikutnya', `<span class="mono">${esc(S.afcNextDep(s, a) || '—')}</span>`]])}
      <div class="grid g2">${fld('Sisa umur manfaat baru (bulan)', inp('nv56-f-alife', '', 'type="number" min="1" step="1"'), 'Kosongkan bila tidak berubah.')}${fld('Nilai residu baru (Rp)', inp('nv56-f-ares', '', 'type="number" min="0"'), 'Kosongkan bila tidak berubah.')}</div>
      ${fld('Jenis', `<select class="inp" id="nv56-f-akind"><option value="LIFE_RESIDUAL">Umur manfaat / residu</option><option value="IMPAIRMENT" disabled>Impairment (BLOCKED)</option><option value="REVALUATION" disabled>Revaluasi (BLOCKED)</option></select>`)}
      ${fld('Dasar perubahan estimasi *', area('nv56-f-note', '', 'Min. 10 karakter'))}</div>`, foot('adjGo', cur, 'Ajukan ke Finance Manager'));
  }
  function farModal(ctx, id) {
    const s = HAWK.store.state;
    const r = (s.afcRequests || []).find((x) => x.id === id);
    const blk = r.type === 'REVERSAL' ? S.afcRevBlock(s, r.journal) : null;
    ui.openModal('Keputusan ' + esc(r.id), `<div class="stack" id="nv56-farform">${DEMO}${kv([['Jenis', esc(S.AFR.TYPES[r.type])], ['Asset', esc(r.asset)], ['Detail', r.type === 'REVERSAL' ? `Jurnal ${esc(r.journal)} (${esc(TXT[r.kind] || r.kind)})` : `Sisa umur ${r.before.remLife} → ${r.after.remLife} bln · residu ${U.rp(r.before.residual)} → ${U.rp(r.after.residual)}`], ['Alasan', esc(r.reason)], ['Diajukan oleh', who(s, r.submittedBy)]])}
      ${blk ? `<p class="small bad-t" id="nv56-far-blk">Syarat tidak lagi terpenuhi: ${esc(blk)}</p>` : ''}
      ${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['APPROVE', 'Setujui'], ['REJECT', 'Tolak']], 'APPROVE')}</select>`)}${fld('Catatan (wajib untuk Tolak)', area('nv56-f-note', ''))}</div>`, foot('farGo', id, 'Simpan keputusan'));
  }
  function subModal(ctx) {
    const s = HAWK.store.state;
    const as = s.assets.filter((a) => a.status === 'ACTIVE' && S.afcBasis(s, a) && ctx.inScope(a.org) && S.userCovers(s, ctx.user, a.org) && !S.afcCapOpen(s, a.id));
    phStore(ctx.L).sub = phStore(ctx.L).sub || [];
    ui.openModal('+ Subsequent Capitalization', `<div class="stack" id="nv56-subform">${DEMO}
      ${fld('Asset Active *', `<select class="inp" id="nv56-f-sasset">${opts(as.map((x) => [x.id, `${x.id} · ${x.name} · ${S.orgName(s, x.org)}`]), '')}</select>`, 'Penambahan / perbaikan yang menambah manfaat aset (bukan biaya pemeliharaan rutin).')}
      <div class="grid g2">${fld('Tanggal penambahan *', inp('nv56-f-sdate', s.meta.demoDate, `type="date" max="${s.meta.demoDate}"`))}${fld('Referensi dokumen *', inp('nv56-f-sref', '', 'placeholder="No. PO / GRN / Bill / dokumen pekerjaan"'))}</div>
      ${fld('Komponen / perbaikan *', area('nv56-f-snotes', ''))}${fld('Supporting Evidence', picker(ctx.L, 'sub'))}
      <p class="tiny muted">Alur sama dengan kapitalisasi: verifikasi nilai Accounting → dokumen (sisa umur, residu) → approval SPV Accounting → posting (Dr 1510 / Cr 1590). Penyusutan prospektif.</p></div>`, foot('subGo', '', 'Ajukan'));
  }
  /* ================= detail modals (read-only) ================= */
  const histList = (s, h) => `<ul class="nv56-tl">${(h || []).map((x) => `<li><span class="mono tiny">${esc(String(x.ts || '—').replace('T', ' ').slice(0, 16))}</span> · <b class="small">${esc(x.action)}</b> · ${who(s, x.by)}${x.note ? ` — <span class="small">${esc(x.note)}</span>` : ''}</li>`).join('') || '<li class="muted small">—</li>'}</ul>`;
  const thumbs = (ph) => (ph && ph.length ? ph.map((p, i) => `<img class="nv56-thumb" src="${p}" alt="Bukti ${i + 1}">`).join('') : dash);
  function capView(ctx, id) {
    const s = HAWK.store.state;
    const c = (s.capitalizations || []).find((x) => x.id === id);
    if (!c) return;
    const a = assetOf(s, c.asset);
    const v = c.value;
    ui.openModal(`Kapitalisasi ${esc(c.ref || c.id)}`, `<div class="stack nv56-modal" id="nv56-capdetail">${kv([['Capitalization Reference', c.ref ? esc(c.ref) : NA('Belum dibuat Accounting')], ['Submission', esc(c.id)], ['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Business Unit / Outlet', `${esc(buName(s, c.org))} / ${esc(outName(s, c.org))}`], ['Actual Location', esc(a.location || '—')], ['Accounting Entity', `${esc(S.orgName(s, c.entity))} <span class="tiny muted">(proxy BU — D3)</span>`], ['Acquisition Type', esc(A.ACQ[c.acqType])], ['Acquisition Reference', `${esc(c.acqRef)} <span class="tiny muted">relasi PR/PO/GRN/Bill ${BLK('Belum ada relasi aset ↔ dokumen pengadaan (NV-53 D18)')}</span>`], ['Receiving Status', esc(c.receiving || '—')], ['Information Completeness', a.completedAt ? 'Lengkap (Stage 2 NV-53)' : 'Belum lengkap'], ['Acquisition Date', dd(c.acquired)], ['Ready for Use Date', dd(c.readyForUse)], ['Confirmed By', who(s, c.confirmedBy)], ['Capitalization Date', dd(c.capDate)], ['Posting Date', dd(c.postDate)], ['Depreciation Start', c.depStart ? `<span class="mono">${esc(c.depStart)}</span>` : dash],
      ['Purchase Value', v ? rp(v.purchase) : dash], ['Discount', v ? rp(v.discount) : dash], ['Non-creditable Tax', v ? rp(v.tax) : dash], ['Additional Capitalizable Cost', v ? `${rp(v.addCost)}${v.addNote ? ` <span class="tiny muted">${esc(v.addNote)}</span>` : ''}` : dash], ['Total Capitalized Value', v ? `<b>${rp(v.total)}</b>` : dash], ['Supporting transaction references', v ? esc(v.docRefs) : dash], ['Financial Asset Category', c.category ? esc(c.category) : dash], ['Depreciation Settings', c.life ? `${esc(c.method)} · ${c.life} bln · residu ${rp(c.residual)}` : dash], ['Accounting Mapping', c.mapping ? `Dr ${esc(c.mapping.dr)} / Cr ${esc(c.mapping.cr)}` : dash], ['Supporting Evidence', thumbs(c.photos)], ['Submission Notes', esc(c.notes || '—')], ['Journal', jvLink(ctx, c.journal)], ['Status', bdg(CAPST, c.status) + ' ' + bdg(POSTST, c.postStatus)], ['Catatan return / reject', c.returnNote ? esc(c.returnNote) : dash]])}<h4>Audit Trail</h4>${histList(s, c.history)}</div>`);
  }
  function assetCapView(ctx, assetId) {
    const s = HAWK.store.state;
    const a = assetOf(s, assetId);
    const f = a.fin || {};
    ui.openModal(`Aset ${esc(a.id)}`, `<div class="stack nv56-modal">${kv([['Asset', esc(a.name)], ['Status', esc(S.ACC.STATUS[a.status] || a.status)], ['Information Completeness', a.status === 'REGISTERED' ? (a.completedAt ? 'Lengkap (Stage 2)' : 'Belum lengkap — lengkapi di NV-53') : 'Lengkap'], ['Acquisition Date', a.ready ? dd(a.ready.acquired) : a.acquired ? dd(a.acquired) : NA()], ['Ready for Use Date', a.ready ? dd(a.ready.readyForUse) : f.readyForUse ? dd(f.readyForUse) : NA('Belum dikonfirmasi')], ['Model finansial', f.model === 'MIGRATION' ? `Existing Asset Migration — saldo awal ${dd(f.cutoff)}: akumulasi ${rp(f.openingAcc)}, NBV ${rp(a.cost - f.openingAcc)}; penyusutan batch mulai ${esc(f.depStart)}` : f.model === 'NV56' ? 'Kapitalisasi NV-56' : 'Belum dikapitalisasi'], ['Biaya perolehan', a.cost ? rp(a.cost) : NA()], ['Akumulasi posted', a.cost ? rp(S.afcPostedAcc(s, a)) : NA()]])}</div>`);
  }
  function depView(ctx, id) {
    const s = HAWK.store.state;
    const b = (s.depBatches || []).find((x) => x.id === id);
    if (!b) return;
    const jprev = journalPreview(s, b.lines);
    ui.openModal(`Batch depresiasi ${esc(b.id)}`, `<div class="stack nv56-modal" id="nv56-depdetail">${kv([['Batch Reference', esc(b.id)], ['Accounting Entity', `${esc(S.orgName(s, b.entity))} <span class="tiny muted">(proxy BU)</span>`], ['Outlet', b.outlet ? esc(S.orgName(s, b.outlet)) : 'Semua outlet entitas'], ['Accounting Period', `<span class="mono">${esc(b.period)}</span>`], ['Eligible Asset Count', b.lines.length], ['Total Depreciation', `<b>${U.rp(b.total)}</b>`], ['Status', bdg(DEPST, b.status) + ' ' + bdg(POSTST, postOf(b))], ['Journal', jvLink(ctx, b.journal)], ['Posting error', b.postError ? `<span class="bad-t">${esc(b.postError)}</span>` : dash], ['Catatan return', b.returnNote ? esc(b.returnNote) : dash]])}
      <h4>Asset-level detail</h4>${ui.table([{ h: 'Ref', f: (l) => `<span class="mono tiny">${esc(l.ref)}</span>` }, { h: 'Aset', f: (l) => `${esc(l.asset)} · ${esc(assetOf(s, l.asset).name || '')}` }, { h: 'Opening', num: true, f: (l) => U.rp(l.opening) }, { h: 'Depresiasi', num: true, f: (l) => U.rp(l.amount) }, { h: 'Closing', num: true, f: (l) => U.rp(l.closing) }], b.lines)}
      <h4>Excluded Assets</h4>${b.excluded.length ? ui.table([{ h: 'Aset', f: (x) => `${esc(x.asset)} · ${esc(assetOf(s, x.asset).name || '')}` }, { h: 'Exclusion Reason', f: (x) => esc(x.reason) }], b.excluded) : '<p class="small muted">Tidak ada.</p>'}
      <h4>Journal Preview</h4>${jprev}<h4>Audit Trail</h4>${histList(s, b.history)}</div>`);
  }
  function journalPreview(s, lines) {
    const byCc = {};
    lines.forEach((l) => (byCc[l.cc] = (byCc[l.cc] || 0) + l.amount));
    const jl = [];
    Object.entries(byCc).forEach(([cc, v]) => { jl.push({ acc: A.ACC.DEP, cc, dr: v, cr: 0 }); jl.push({ acc: A.ACC.ACCUM, cc, dr: 0, cr: v }); });
    return ui.table([{ h: 'Akun', f: (l) => esc(l.acc) }, { h: 'Cost center', f: (l) => `<span class="mono tiny">${esc(l.cc)}</span>` }, { h: 'Debit', num: true, f: (l) => (l.dr ? U.rp(l.dr) : '') }, { h: 'Kredit', num: true, f: (l) => (l.cr ? U.rp(l.cr) : '') }], jl) + '<p class="tiny muted">Preview — bukan beban terposting. Akun 6220 baru (D12).</p>';
  }
  function dspView(ctx, id) {
    const s = HAWK.store.state;
    const d = (s.disposals || []).find((x) => x.id === id);
    if (!d) return;
    const a = assetOf(s, d.asset);
    const fin = !isOutlet(ctx);
    const r = d.review;
    const x = d.actual;
    ui.openModal(`Disposal ${esc(d.id)}`, `<div class="stack nv56-modal" id="nv56-dspdetail">${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Business Unit / Outlet', `${esc(buName(s, d.org))} / ${esc(outName(s, d.org))}`], ['Accounting Entity', `${esc(S.orgName(s, d.entity))} <span class="tiny muted">(proxy BU)</span>`], ['Disposal Type', d.type ? esc(A.DSP_TYPES[d.type]) + (d.missing ? ' · aset hilang (exception)' : '') : NA()], ['Disposal Reason', esc(d.reason)], ['Proposed Disposal Date', dd(d.proposedDate)], ['Supporting References', esc(d.refs || '—')], ['Supporting Evidence', thumbs(d.photos)], ['Notes', esc(d.notes || '—')],
      ['Approval Status', bdg(APPST, d.approval)], ['Physical Disposal Status', bdg(PHYST, d.physical)], ['Posting Status', bdg(POSTST, d.postStatus)], ['Overall Status', bdg(DSPST, d.status)],
      ['Physical verification', d.verify ? `${esc(d.verify.condition)} — ${esc(d.verify.note)} ${thumbs(d.verify.photos)}` : dash],
      ['Financial review', !fin ? RESTRICT : r ? `Carrying per ${dd(r.carryAt)}: cost ${rp(r.cost)} − akumulasi ${rp(r.acc)} = ${rp(r.nbv)} · est. proceeds ${rp(r.estProceeds)} · est. biaya ${rp(r.estCost)} · est. ${r.estGain >= 0 ? 'laba' : 'rugi'} ${rp(Math.abs(r.estGain))}${r.tax ? ` · pajak: ${esc(r.tax)}` : ''}${r.note ? ` · ${esc(r.note)}` : ''}` : dash],
      ['Execution', d.exec ? `${dd(d.exec.date)} · ${esc(d.exec.method)}${d.exec.note ? ' · ' + esc(d.exec.note) : ''} ${thumbs(d.exec.photos)}` : d.missing ? 'Tidak dieksekusi (aset hilang — exception disetujui FM)' : dash],
      ['Confirmation', d.confirmedBy ? `${who(s, d.confirmedBy)} · efektif ${dd(d.effectiveDate)} · ${esc(d.confirmNote || '')}` : dash],
      ['Recognized result', !fin ? RESTRICT : x ? `Proceeds aktual ${rp(x.proceeds)} − biaya ${rp(x.cost)} − carrying ${rp(x.nbv)} = <b>${rp(x.gain)}</b> (proceeds ≠ kas diterima)` : NA('Belum diposting')],
      ['Journal', jvLink(ctx, d.journal)], ['Posting error', d.postError ? `<span class="bad-t">${esc(d.postError)}</span>` : dash], ['Catatan return / reject', d.returnNote ? esc(d.returnNote) : dash]])}<h4>Audit Trail</h4>${histList(s, d.history)}</div>`);
  }
  function hisView(ctx, id) {
    const r = hisData(ctx).find((x) => x.id === id);
    if (!r) return;
    const s = ctx.s;
    const a = assetOf(s, r.asset);
    const doc = r.doc || r.batch;
    ui.openModal(`Transaksi ${esc(r.id)}`, `<div class="stack nv56-modal" id="nv56-hisdetail">${kv([['Transaction', `${esc(r.id)} · ${esc(TXT[r.type])}`], ['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Accounting Entity', esc(S.orgName(s, r.entity))], ['Transaction Date', dd(r.date)], ['Before (book value)', r.open === null ? NA() : rp(r.open)], ['Amount', r.amount === null ? NA() : rp(r.amount)], ['After (book value)', r.close === null ? NA() : rp(r.close)], ['Source Document', esc(r.src)], ['Journal', r.type === 'OPENING' ? NA('Saldo awal — tanpa jurnal') : jvLink(ctx, r.journal)], ['Posting', `${bdg(POSTST, r.post)} ${r.by ? '· ' + who(s, r.by) : ''} ${r.postDate ? '· ' + dd(r.postDate) : ''}`], ['Supporting documents', doc && doc.photos ? thumbs(doc.photos) : dash]])}<h4>Approval &amp; Audit Trail</h4>${doc ? histList(s, doc.history) : '<p class="small muted">Saldo awal migrasi (cut-off ' + esc(A.CUTOFF) + ') — dihitung dari biaya, umur &amp; tanggal perolehan aset lama dengan rumus lama (residu 0).</p>'}<p class="tiny muted">View only — koreksi lewat mekanisme Accounting (belum tersedia).</p></div>`);
  }

  /* ================= form modals (transaksi lewat HAWK.api) ================= */
  const phStore = (L) => (L.ph = L.ph || {});
  const SAMPLE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#d9d4c7"/><rect x="30" y="20" width="60" height="40" rx="4" fill="#8a7a5c"/><text x="60" y="84" font-size="8" text-anchor="middle" fill="#4a4030">FOTO CONTOH (DEMO)</text></svg>');
  const picker = (L, key) => { const ph = phStore(L)[key] || []; return `<div class="nv56-ph" id="nv56-ph-${key}">${ph.map((p, i) => `<span class="nv56-phi"><img src="${p}" alt="Foto ${i + 1}"><button class="btn sm ghost" data-a="phDel" data-k="${key}" data-i="${i}" aria-label="Hapus foto">✕</button></span>`).join('')}${ph.length < 3 ? `<label class="btn sm ghost">📷 Tambah foto<input type="file" accept="image/*" data-ch="phFile" data-k="${key}" hidden></label><button class="btn sm ghost" data-a="phSample" data-k="${key}" id="nv56-phs-${key}">Pakai foto contoh (DEMO)</button>` : ''}</div>`; };
  const phRefresh = (L, key) => { const el = document.getElementById('nv56-ph-' + key); if (el) el.outerHTML = picker(L, key); };
  const fld = (label, inner, hint) => `<div class="field"><label>${label}</label>${inner}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  const inp = (id, v, attrs) => `<input class="inp" id="${id}" value="${esc(v === undefined || v === null ? '' : v)}" ${attrs || ''}>`;
  const area = (id, v, ph) => `<textarea class="inp" id="${id}" rows="2" placeholder="${esc(ph || '')}">${esc(v || '')}</textarea>`;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur || '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const foot = (a, p, label, cls) => `<button class="btn ghost" data-close-modal>Batal</button><button class="btn ${cls || ''}" data-a="${a}" data-p="${esc(p || '')}" id="nv56-go">${esc(label)}</button>`;
  const run = (ctx, op, payload, msg, after) => { const r = ctx.act(op, payload, msg, after); if (r.ok) ui.closeModal(); return r; };
  const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
  const note = () => val('nv56-f-note').trim();
  const postMsg = (label) => (d) => (d.postStatus === 'FAILED' ? `${label}: Posting Failed — ${d.postError}` : `${label} diposting · jurnal ${d.journal}`);

  function capReadyModal(ctx, assetId) {
    const s = HAWK.store.state;
    const a = assetOf(s, assetId);
    const r = a.ready || {};
    ui.openModal('Konfirmasi Ready for Use ' + esc(a.id), `<div class="stack" id="nv56-readyform">${kv([['Asset', esc(a.name)], ['Actual Location', esc(a.location || '—')], ['Kondisi', esc(a.condition || '—')], ['Info aktual (NV-53 Stage 2)', a.completedAt ? dd(a.completedAt) : 'Belum lengkap']])}
      <div class="grid g2">${fld('Acquisition Date *', inp('nv56-f-acq', r.acquired || '', `type="date" max="${s.meta.demoDate}"`), 'Tanggal perolehan / diterima.')}${fld('Ready for Use Date *', inp('nv56-f-rfu', r.readyForUse || '', `type="date" max="${s.meta.demoDate}"`), 'Aset siap dipakai sesuai tujuan. Penyusutan mulai bulan berikutnya (D5).')}</div>
      ${fld('Catatan', inp('nv56-f-note', r.note || ''))}<p class="tiny muted">Konfirmasi tidak membuat nilai, jurnal atau status Active. Kapitalisasi tetap melalui verifikasi Accounting &amp; approval SPV Accounting.</p></div>`, foot('capReadyGo', assetId, 'Konfirmasi'));
  }
  function capSubmitModal(ctx, assetId) {
    const s = HAWK.store.state;
    const a = assetOf(s, assetId);
    const c = S.afcCapOpen(s, assetId);
    phStore(ctx.L).cap = (c && c.photos) || [];
    const projs = s.projects.filter((p) => ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(p.status));
    ui.openModal((c ? 'Ajukan ulang kapitalisasi ' : 'Ajukan kapitalisasi ') + esc(a.id), `<div class="stack" id="nv56-submitform">${c && c.returnNote ? `<p class="small">Catatan Accounting: <b>${esc(c.returnNote)}</b></p>` : ''}${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Asset Category', esc(a.cat)], ['Business Unit / Outlet', `${esc(buName(s, a.org))} / ${esc(outName(s, a.org))}`], ['Actual Location', esc(a.location || '—')], ['Receiving Status', a.completedAt ? 'Diterima — info aktual lengkap (NV-53 Stage 2)' : 'Belum'], ['Information Completeness', a.completedAt ? 'Lengkap' : 'Belum lengkap'], ['Acquisition Date', dd(a.ready && a.ready.acquired)], ['Ready for Use Date', dd(a.ready && a.ready.readyForUse)], ['Confirmed By', who(s, a.ready && a.ready.by)]])}
      ${fld('Acquisition Type *', `<select class="inp" id="nv56-f-acqt">${opts([['DIRECT', A.ACQ.DIRECT], ['PROJECT', A.ACQ.PROJECT]], (c && c.acqType) || (a.source ? 'PROJECT' : 'DIRECT'))}</select>`, 'Existing Asset Migration otomatis untuk aset lama. Subsequent Capitalization (penambahan pada aset Active) lewat tombol + Subsequent Capitalization.')}
      ${fld('Acquisition Reference *', inp('nv56-f-acqref', (c && c.acqRef) || a.source || '', 'placeholder="No. PR / PO / GRN / Bill / dokumen perolehan, atau kode proyek PRJ-…" list="nv56-prj"') + `<datalist id="nv56-prj">${projs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</datalist>`, 'Referensi teks — relasi otomatis ke PR/PO/GRN/Bill belum tersedia (BLOCKED). Tidak dicocokkan berdasarkan nama aset.')}
      ${fld('Supporting Evidence', picker(ctx.L, 'cap'))}${fld('Submission Notes', area('nv56-f-notes', (c && c.notes) || ''))}</div>`, foot('capSubmitGo', assetId, c ? 'Ajukan ulang' : 'Ajukan'));
  }
  function capVerifyModal(ctx, id) {
    const s = HAWK.store.state;
    const c = s.capitalizations.find((x) => x.id === id);
    const a = assetOf(s, c.asset);
    ui.openModal('Verifikasi nilai perolehan ' + esc(c.id), `<div class="stack" id="nv56-verifyform">${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Acquisition', `${esc(A.ACQ[c.acqType])} · ${esc(c.acqRef)}`], ['Acquisition / Ready for Use', `${dd(c.acquired)} / ${dd(c.readyForUse)}`], ['Evidence', thumbs(c.photos)], ['Notes', esc(c.notes || '—')]])}
      ${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['VERIFY', 'Verifikasi nilai'], ['RETURN', 'Kembalikan ke Asset PIC'], ['REJECT', 'Tolak']], 'VERIFY')}</select>`)}
      <div class="grid g2">${fld('Purchase Value (Rp) *', inp('nv56-f-pv', '', 'type="number" min="0"'))}${fld('Discount (Rp)', inp('nv56-f-disc', 0, 'type="number" min="0"'))}</div>
      <div class="grid g2">${fld('Pajak tidak dapat dikreditkan (Rp)', inp('nv56-f-tax', 0, 'type="number" min="0"'), 'PPN masukan yang dapat dikreditkan tidak dikapitalisasi (D6).')}${fld('Additional Capitalizable Cost (Rp)', inp('nv56-f-add', 0, 'type="number" min="0"'), 'Hanya biaya yang memenuhi kebijakan (mis. pengiriman / instalasi); hindari dobel dengan nilai beli.')}</div>
      ${fld('Penjelasan biaya tambahan', inp('nv56-f-addnote', ''))}${fld('Supporting transaction references', inp('nv56-f-docs', c.acqRef))}${fld('Catatan (wajib untuk Return / Reject)', area('nv56-f-note', ''))}
      <p class="tiny muted">Total = Purchase − Discount + Pajak tidak dapat dikreditkan + Additional Cost. Tanpa threshold minimum (nilai &lt; Rp 1.000.000 diberi peringatan — kebijakan menunggu Accounting).</p></div>`, foot('capVerifyGo', id, 'Simpan'));
  }
  function capCreateModal(ctx, id) {
    const s = HAWK.store.state;
    const c = s.capitalizations.find((x) => x.id === id);
    const a = assetOf(s, c.asset);
    if (c.acqType === 'SUBSEQUENT') {
      const b = S.afcBasis(s, a) || {};
      const from = S.afcNextDep(s, a);
      return ui.openModal('Buat dokumen subsequent capitalization ' + esc(c.id), `<div class="stack" id="nv56-createform" data-sub="1">${DEMO}${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Nilai perolehan saat ini', rp(a.cost)], ['Akumulasi penyusutan diposting', rp(S.afcPostedAcc(s, a))], ['Nilai buku saat ini', rp(S.afcNbv(s, a))], ['Penambahan (terverifikasi)', `<b>${rp(c.value.total)}</b>`], ['Penyusutan prospektif mulai', `<span class="mono">${esc(from || '—')}</span>`]])}
      <div class="grid g2">${fld('Sisa umur manfaat (bulan) *', inp('nv56-f-life', c.life || '', 'type="number" min="1" step="1"'), 'Sisa umur setelah penambahan. Penyusutan / bulan = (nilai buku + penambahan − residu) / sisa umur.')}${fld('Residual Value (Rp)', inp('nv56-f-res', c.residual === undefined ? b.residual || 0 : c.residual, 'type="number" min="0"'), 'Default = residu saat ini.')}</div></div>`, foot('capCreateGo', id, 'Buat dokumen'));
    }
    ui.openModal('Buat dokumen kapitalisasi ' + esc(c.id), `<div class="stack" id="nv56-createform">${c.returnNote ? `<p class="small">Catatan SPV: <b>${esc(c.returnNote)}</b></p>` : ''}${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Accounting Entity', `${esc(S.orgName(s, S.afcEntity(s, a.org)))} (proxy BU)`], ['Total Capitalized Value', `<b>${rp(c.value.total)}</b>`], ['Ready for Use', dd(c.readyForUse)], ['Depreciation Start', `<span class="mono">${esc(S.ymAdd(ym(c.readyForUse), 1))}</span> (bulan setelah Ready for Use)`], ['Depreciation Method', esc(A.METHOD) + ' (satu-satunya metode — D9)'], ['Accounting Mapping', `Dr ${esc(A.ACC.ASSET)} / Cr ${esc(A.ACC.AUC)}`], ['Capitalization Date', dd(s.meta.demoDate)]])}
      <div class="grid g2">${fld('Useful Life (bulan) *', inp('nv56-f-life', c.life || 60, 'type="number" min="1" step="1"'))}${fld('Residual Value (Rp)', inp('nv56-f-res', c.residual || 0, 'type="number" min="0"'), 'Default 0. Penyusutan / bulan = (Total − Residu) / Umur (D10).')}</div></div>`, foot('capCreateGo', id, 'Buat dokumen'));
  }
  function capApproveModal(ctx, id) {
    const s = HAWK.store.state;
    const c = s.capitalizations.find((x) => x.id === id);
    const a = assetOf(s, c.asset);
    ui.openModal('Approval kapitalisasi ' + esc(c.ref), `<div class="stack" id="nv56-capapprform">${kv([['Asset readiness', `${esc(a.id)} · ${esc(a.name)} · siap pakai ${dd(c.readyForUse)}`], ['Acquisition documents', `${esc(A.ACQ[c.acqType])} · ${esc(c.value.docRefs)}`], ['Proposed amount', `<b>${rp(c.value.total)}</b> (beli ${rp(c.value.purchase)} − diskon ${rp(c.value.discount)} + pajak ${rp(c.value.tax)} + biaya ${rp(c.value.addCost)})`], ['Financial category', esc(c.category)], ['Depreciation', `${esc(c.method)} · ${c.life} bln · residu ${rp(c.residual)} · mulai ${esc(c.depStart)}`], ['Evidence', thumbs(c.photos)], ['Verified / Created', `${who(s, c.verifiedBy)} / ${who(s, c.createdBy)}`]])}
      ${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['APPROVE', 'Approve'], ['RETURN', 'Return ke Accounting'], ['REJECT', 'Reject']], 'APPROVE')}</select>`)}${fld('Catatan', area('nv56-f-note', ''))}<p class="tiny muted">Approved ≠ Posted — posting oleh Accounting lain.</p></div>`, foot('capApproveGo', id, 'Simpan keputusan'));
  }
  function depGenModal(ctx) {
    const s = HAWK.store.state;
    const L = ctx.L;
    const ents = S.bus(s).filter((b) => ctx.inScope(b.id) || (ctx.user.scope || []).includes(b.id));
    const ent = L.g_ent || (ents[0] || {}).id;
    const per = L.g_per || ym(s.meta.demoDate);
    const outs = s.org.filter((o) => o.type === 'BRANCH' && o.status === 'ACTIVE' && S.buOf(s, o.id) === ent);
    const pv = S.afcEligible(s, ent, L.g_out || null, per);
    const lockMsg = per > ym(s.meta.demoDate) ? '<div class="alert warn" id="nv56-g-lock">Periode masa depan — tidak dapat diproses.</div>' : '';
    const prev = `<div id="nv56-preview">${kv([['Accounting Entity', `${esc(S.orgName(s, ent))} <span class="tiny muted">(proxy BU — D3)</span>`], ['Business Unit / Outlet', L.g_out ? esc(S.orgName(s, L.g_out)) : 'Semua outlet & lokasi entitas'], ['Accounting Period', `<span class="mono">${esc(per)}</span>`], ['Period Lock', '<span class="tiny muted">Belum tersedia di HAWK-Preview (D4)</span>'], ['Eligible Asset Count', `<b id="nv56-g-n">${pv.lines.length}</b>`], ['Total Depreciation', `<b id="nv56-g-total">${U.rp(U.sum(pv.lines, (l) => l.amount))}</b>`], ['Validation Result', pv.lines.length ? '<span class="badge ok">Siap generate</span>' : '<span class="badge warn">No Eligible Assets</span>']])}
      ${pv.lines.length ? ui.table([{ h: 'Aset', f: (l) => `${esc(l.asset)} · ${esc(assetOf(s, l.asset).name || '')}` }, { h: 'Opening', num: true, f: (l) => U.rp(l.opening) }, { h: 'Depresiasi', num: true, f: (l) => U.rp(l.amount) }, { h: 'Closing', num: true, f: (l) => U.rp(l.closing) }], pv.lines) : ''}
      <h4>Excluded Assets</h4>${pv.excluded.length ? ui.table([{ h: 'Aset', f: (x) => `${esc(x.asset)} · ${esc(assetOf(s, x.asset).name || '')}` }, { h: 'Exclusion Reason', f: (x) => esc(x.reason) }], pv.excluded) : '<p class="small muted">Tidak ada.</p>'}
      ${pv.lines.length ? '<h4>Journal Preview</h4>' + journalPreview(s, pv.lines) : ''}</div>`;
    ui.openModal('Generate Batch Depreciation', `<div class="stack" id="nv56-genform"><div class="grid g3">${fld('Accounting Entity *', `<select class="inp" id="nv56-g-ent" data-ch="gen" data-k="g_ent">${opts(ents.map((b) => [b.id, b.name]), ent)}</select>`)}${fld('Outlet', `<select class="inp" id="nv56-g-out" data-ch="gen" data-k="g_out"><option value="">Semua</option>${opts(outs.map((o) => [o.id, o.name]), L.g_out)}</select>`)}${fld('Accounting Period *', `<input class="inp" type="month" id="nv56-g-per" data-ch="gen" data-k="g_per" value="${esc(per)}" max="${ym(s.meta.demoDate)}">`)}</div>${lockMsg}${prev}<p class="tiny muted">Preview tidak memposting beban. Aset rusak tidak dikecualikan; aset habis disusutkan tetap Active (POL-04).</p></div>`, foot('depGenGo', '', 'Generate'));
  }
  function dspNewModal(ctx) {
    const s = HAWK.store.state;
    phStore(ctx.L).dsp = [];
    const as = s.assets.filter((a) => a.status === 'ACTIVE' && a.fin && ctx.inScope(a.org));
    const cur = fa(ctx) && as.some((a) => a.id === fa(ctx)) ? fa(ctx) : '';
    ui.openModal('Ajukan disposal aset', `<div class="stack" id="nv56-dspform">${fld('Asset *', `<select class="inp" id="nv56-f-asset"><option value="">— pilih aset Active —</option>${opts(as.map((a) => [a.id, `${a.id} · ${a.name} · ${a.condition || '—'}${S.isOutlet(s, a.org) ? '' : ' · non-outlet: hanya Write-off aset hilang (D20)'}`]), cur)}</select>`, 'Nilai finansial read-only untuk Asset PIC. Aset Registered / sudah ada disposal terbuka tidak muncul. Aset non-outlet belum punya PIC eksekusi fisik (D20).')}
      <div class="grid g2">${fld('Disposal Type *', `<select class="inp" id="nv56-f-type">${opts(Object.entries(A.DSP_TYPES), 'SCRAP')}</select>`)}${fld('Proposed Disposal Date', inp('nv56-f-pdate', '', 'type="date"'))}</div>
      <label class="small"><input type="checkbox" id="nv56-f-missing"> Aset hilang / tidak ditemukan (hanya Write-off; tanpa eksekusi fisik; butuh exception Finance Manager)</label>
      ${fld('Disposal Reason *', area('nv56-f-reason', '', 'Contoh: motor terbakar, biaya perbaikan > nilai'))}${fld('Supporting References', inp('nv56-f-refs', '', 'placeholder="Asset Opname / Adjustment / WO maintenance / investigasi"'))}${fld('Supporting Evidence', picker(ctx.L, 'dsp'))}${fld('Notes', inp('nv56-f-note', ''))}
      <p class="tiny muted">Aset menjadi Pending Disposal (Inactive) sampai disetujui &amp; diposting; ditolak / dibatalkan → kembali Active. Disposal penuh saja (partial BLOCKED).</p></div>`, foot('dspNewGo', '', 'Ajukan'));
  }
  function dspCompleteModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    ui.openModal('Lengkapi disposal migrasi ' + esc(d.id), `<div class="stack" id="nv56-completeform"><p class="small">Usulan disposal lama (sebelum NV-56) untuk <b>${esc(d.asset)} · ${esc(assetOf(s, d.asset).name)}</b>. Pengusul asli tidak tercatat (D22).</p>
      ${fld('Disposal Type *', `<select class="inp" id="nv56-f-type">${opts(Object.entries(A.DSP_TYPES), 'SCRAP')}</select>`)}<label class="small"><input type="checkbox" id="nv56-f-missing"> Aset hilang (Write-off)</label>${fld('Disposal Reason *', area('nv56-f-reason', ''))}</div>`, foot('dspCompleteGo', id, 'Simpan'));
  }
  function dspVerifyModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    phStore(ctx.L).ver = [];
    const wos = (s.workOrders || []).filter((w) => w.asset === a.id).length;
    ui.openModal('Verifikasi fisik ' + esc(d.id), `<div class="stack" id="nv56-dverform">${kv([['Asset identity', `${esc(a.id)} · ${esc(a.name)} · ${esc(a.serial || a.brand || '')}`], ['Location', esc(a.location || '—')], ['Disposal', `${esc(A.DSP_TYPES[d.type])}${d.missing ? ' · aset hilang' : ''} — ${esc(d.reason)}`], ['Maintenance history', `${wos} WO (NV-55)`], ['Evidence pengajuan', thumbs(d.photos)]])}
      ${d.missing ? '<p class="small">Aset hilang: kondisi fisik tidak dapat diperiksa — wajib referensi Asset Opname / investigasi. Bukti fisik tidak direkayasa.</p>' : fld('Physical condition *', `<select class="inp" id="nv56-f-cond">${opts(S.ACC.CONDITIONS.map((c) => [c, c]), a.condition || 'Rusak')}</select>`)}
      ${fld(d.missing ? 'Referensi opname / investigasi *' : 'Inspection references', inp('nv56-f-refs', d.refs || ''))}${fld('Hasil verifikasi *', area('nv56-f-note', ''))}${d.missing ? '' : fld('Bukti foto kondisi *', picker(ctx.L, 'ver'))}</div>`, foot('dspVerifyGo', id, 'Simpan verifikasi'));
  }
  function dspReviewModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    const c = S.afcDspCarry(s, d);
    ui.openModal('Review dampak finansial ' + esc(d.id), `<div class="stack" id="nv56-dreviewform">${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Disposal', `${esc(A.DSP_TYPES[d.type])}${d.missing ? ' · aset hilang' : ''}`], ['Physical verification', d.verify ? `${esc(d.verify.condition)} — ${esc(d.verify.note)}` : dash], ['Capitalized Value', rp(c.cost)], ['Accumulated Depreciation (posted)', rp(c.acc)], ['Carrying Amount per ' + U.date(s.meta.demoDate), `<b>${rp(c.nbv)}</b>`], ['Penyusutan terakhir diposting', esc(S.afcLastPosted(s, a) || 'saldo awal')]])}
      ${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['REVIEW', 'Review selesai — ajukan ke Finance Manager'], ['RETURN', 'Kembalikan ke Asset PIC']], 'REVIEW')}</select>`)}
      <div class="grid g2">${fld('Estimated Proceeds (Rp)', inp('nv56-f-eproc', d.type === 'SALE' ? '' : 0, `type="number" min="0" ${d.type === 'SALE' ? '' : 'disabled'}`), d.type === 'SALE' ? 'Wajib untuk Sale.' : 'Hanya Sale yang punya proceeds.')}${fld('Estimated Disposal Cost (Rp)', inp('nv56-f-ecost', 0, 'type="number" min="0"'))}</div>
      ${fld('Tax treatment', inp('nv56-f-tax', ''))}${fld('Catatan', area('nv56-f-note', ''))}<p class="tiny muted">Estimasi ≠ realisasi. Gain/Loss = (Proceeds − Biaya) − Carrying Amount.</p></div>`, foot('dspReviewGo', id, 'Simpan review'));
  }
  function dspApproveModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    const r = d.review;
    ui.openModal('Approval disposal ' + esc(d.id), `<div class="stack" id="nv56-dapprform">${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Disposal request', `${esc(A.DSP_TYPES[d.type])} — ${esc(d.reason)} (${who(s, d.requestedBy)})`], ['Physical verification', d.verify ? `${esc(d.verify.condition)} — ${esc(d.verify.note)} ${thumbs(d.verify.photos)}` : dash], ['Evidence', thumbs(d.photos)], ['Financial impact', `Carrying ${rp(r.nbv)} · est. proceeds ${rp(r.estProceeds)} · est. biaya ${rp(r.estCost)} · <b>est. ${r.estGain >= 0 ? 'laba' : 'rugi'} ${rp(Math.abs(r.estGain))}</b>`], ['Reviewed by', who(s, d.reviewedBy)]])}
      ${d.missing ? '<label class="small"><input type="checkbox" id="nv56-f-exc"> Setujui exception aset hilang — tanpa eksekusi fisik; konfirmasi "tidak ditemukan" oleh Asset PIC (D15)</label>' : ''}
      ${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['APPROVE', 'Approve'], ['RETURN', 'Return ke Accounting'], ['REJECT', 'Reject (aset kembali Active)']], 'APPROVE')}</select>`)}${fld('Catatan', area('nv56-f-note', ''))}<p class="tiny muted">Approved ≠ dieksekusi fisik ≠ diposting.</p></div>`, foot('dspApproveGo', id, 'Simpan keputusan'));
  }
  function dspExecModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    phStore(ctx.L).exe = [];
    ui.openModal('Eksekusi fisik disposal ' + esc(d.id), `<div class="stack" id="nv56-execform">${kv([['Disposal Reference', esc(d.id)], ['Asset', `${esc(a.id)} · ${esc(a.name)} · ${esc(a.location || '')}`], ['Disposal Type', esc(A.DSP_TYPES[d.type])], ['Approved', `${who(s, d.approvedBy)} · ${dd(d.approvedAt)}`]])}
      <div class="grid g2">${fld('Actual Execution Date *', inp('nv56-f-edate', s.meta.demoDate, `type="date" max="${s.meta.demoDate}"`))}${fld('Disposal Method *', inp('nv56-f-method', '', 'placeholder="Contoh: diserahkan ke pengepul besi, dijual ke pihak ketiga"'))}</div>
      ${fld('Supporting Evidence *', picker(ctx.L, 'exe'))}${fld('Execution Notes', inp('nv56-f-note', ''))}</div>`, foot('dspExecGo', id, 'Catat eksekusi'));
  }
  function dspConfirmModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    ui.openModal((d.missing ? 'Konfirmasi tidak ditemukan ' : 'Konfirmasi disposal fisik ') + esc(d.id), `<div class="stack" id="nv56-confirmform">${kv([['Asset identity', `${esc(a.id)} · ${esc(a.name)}`], ['Execution', d.exec ? `${dd(d.exec.date)} · ${esc(d.exec.method)} · ${who(s, d.executedBy)} ${thumbs(d.exec.photos)}` : 'Tidak dieksekusi (aset hilang — exception disetujui FM)']])}
      ${d.missing ? fld('Tanggal efektif (konfirmasi tidak ditemukan) *', inp('nv56-f-cdate', s.meta.demoDate, `type="date" max="${s.meta.demoDate}"`)) : `${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['CONFIRM', 'Konfirmasi — disposal fisik sesuai'], ['REJECT', 'Tolak — eksekusi belum sesuai']], 'CONFIRM')}</select>`)}`}
      ${fld('Confirmation Notes *', area('nv56-f-note', ''))}<p class="tiny muted">Tanggal efektif derecognition = tanggal eksekusi${d.missing ? ' / konfirmasi tidak ditemukan' : ''} (D17).</p></div>`, foot('dspConfirmGo', id, 'Simpan'));
  }
  function dspPostModal(ctx, id) {
    const s = HAWK.store.state;
    const d = s.disposals.find((x) => x.id === id);
    const a = assetOf(s, d.asset);
    const c = S.afcDspCarry(s, d);
    ui.openModal('Posting disposal ' + esc(d.id), `<div class="stack" id="nv56-dpostform">${kv([['Asset', `${esc(a.id)} · ${esc(a.name)}`], ['Effective derecognition date', dd(d.effectiveDate)], ['Capitalized Value', rp(c.cost)], ['Accumulated Depreciation (posted)', rp(c.acc)], ['Carrying Amount', `<b>${rp(c.nbv)}</b>`], ['Estimasi (review)', d.review ? `proceeds ${rp(d.review.estProceeds)} · biaya ${rp(d.review.estCost)}` : dash], ['Accounting Mapping', `Dr ${esc(A.ACC.ACCUM)} · Dr ${esc(A.ACC.RECV)} (proceeds) · Cr ${esc(A.ACC.ASSET)} · Cr ${esc(A.ACC.ACCRUED)} (biaya) · Dr ${esc(A.ACC.LOSS)} / Cr ${esc(A.ACC.GAIN)}`]])}
      <div class="grid g2">${fld('Actual Disposal Proceeds (Rp)' + (d.type === 'SALE' ? ' *' : ''), inp('nv56-f-proc', d.type === 'SALE' ? (d.review ? d.review.estProceeds : '') : 0, `type="number" min="0" ${d.type === 'SALE' ? '' : 'disabled'}`), 'Proceeds diakui ≠ kas diterima; tidak ada workflow penagihan.')}${fld('Actual Disposal Cost (Rp)', inp('nv56-f-dcost', d.review ? d.review.estCost : 0, 'type="number" min="0"'))}</div></div>`, foot('dspPostGo', id, 'Posting'));
  }

  /* ================= export ================= */
  function exportXlsx(ctx) {
    const { s, L } = ctx;
    const T = L.tab || 'CAP';
    const nm = (id) => (id ? (id === 'SYSTEM' ? 'Sistem' : S.userName(s, id)) : '');
    const r0 = (v) => (v === null || v === undefined || !isFinite(v) ? '' : Math.round(v));
    let head;
    let data;
    if (T === 'CAP') {
      head = ['Capitalization Reference', 'Asset Code', 'Asset Name', 'Asset Category', 'Business Unit', 'Outlet', 'Acquisition Date', 'Acquisition Type', 'Acquisition Reference', 'Ready for Use Date', 'Capitalization Date', 'Acquisition Value', 'Additional Capitalizable Cost', 'Total Capitalized Value', 'Useful Life (bulan)', 'Submitted By', 'Verified By', 'Created By', 'Approved By', 'Posted By', 'Journal Reference', 'Capitalization Status', 'Posting Status'];
      data = capRows(ctx).map((r) => { const c = r.c; const v = c && c.value; const a = assetOf(s, r.asset); return [c ? c.ref || '' : '', r.asset, a.name, a.cat, buName(s, r.org), S.isOutlet(s, r.org) ? S.orgName(s, r.org) : '', r.acquired || '', r.acqType ? A.ACQ[r.acqType] : '', c ? c.acqRef : r.kind === 'MIG' ? a.source || '' : '', r.readyForUse || '', c ? c.capDate || '' : '', v ? v.purchase - v.discount + v.tax : r.kind === 'MIG' ? a.cost : '', v ? v.addCost : '', v ? v.total : r.kind === 'MIG' ? a.cost : '', c ? c.life || '' : r.kind === 'MIG' ? a.life : '', c ? nm(c.submittedBy) : '', c ? nm(c.verifiedBy) : '', c ? nm(c.createdBy) : '', c ? nm(c.approvedBy) : '', c ? nm(c.postedBy) : '', c ? c.journal || '' : a.capJournal || '', CAPST[r.status][0] + (r.sub ? ' — ' + SUBST[r.sub] : ''), r.kind === 'MIG' ? POSTST.OPENING[0] : POSTST[c ? c.postStatus : 'NOT_POSTED'][0]]; });
    } else if (T === 'DEP') {
      head = ['Depreciation Reference', 'Batch', 'Period', 'Accounting Entity', 'Asset Code', 'Asset Name', 'Asset Category', 'Business Unit', 'Outlet', 'Acquisition Value', 'Capitalized Value', 'Ready for Use Date', 'Depreciation Method', 'Useful Life (bulan)', 'Residual Value', 'Opening Book Value', 'Monthly Depreciation', 'Accumulated Depreciation', 'Closing Book Value', 'Generated By', 'Reviewed By', 'Approved By', 'Posted By', 'Journal Reference', 'Depreciation Status', 'Posting Status'];
      data = depRows(ctx).map((r) => { const a = assetOf(s, r.asset); const f = a.fin || {}; return [r.ref, r.b.id, r.b.period, S.orgName(s, r.b.entity), r.asset, a.name, a.cat, buName(s, r.org), S.isOutlet(s, r.org) ? S.orgName(s, r.org) : '', a.cost, a.cost, f.readyForUse || '', a.method || A.METHOD, a.life, f.residual || 0, r0(r.opening), r.amount, r0(r.accAfter), r0(r.closing), nm(r.b.generatedBy), nm(r.b.reviewedBy), nm(r.b.approvedBy), nm(r.b.postedBy), r.b.journal || '', DEPST[r.b.status][0], POSTST[postOf(r.b)][0]]; });
    } else if (T === 'DSP') {
      const fin = !isOutlet(ctx);
      head = ['Disposal Reference', 'Request Date', 'Asset Code', 'Asset Name', 'Asset Category', 'Business Unit', 'Outlet', 'Asset Condition', 'Disposal Type', 'Disposal Reason', ...(fin ? ['Capitalized Value', 'Accumulated Depreciation', 'Net Book Value', 'Disposal Proceeds', 'Disposal Cost', 'Gain / Loss', 'Basis Nilai'] : []), 'Requested By', 'Physical Verified By', 'Financial Reviewed By', 'Approved By', 'Executed By', 'Confirmed By', 'Posted By', 'Disposal Date', 'Journal Reference', 'Disposal Status', 'Physical Disposal Status', 'Posting Status'];
      data = dspRows(ctx).map((d) => { const a = assetOf(s, d.asset); const x = d.actual; const rv = d.review; const finCols = fin ? [x ? x.cost0 : a.cost, r0(x ? x.acc : S.afcPostedAcc(s, a)), r0(x ? x.nbv : S.afcNbv(s, a)), x ? x.proceeds : rv ? rv.estProceeds : '', x ? x.cost : rv ? rv.estCost : '', x ? r0(x.gain) : rv ? r0(rv.estGain) : '', x ? 'Recognized (posted)' : rv ? 'Estimasi' : '—'] : []; return [d.id, d.date || '', d.asset, a.name, a.cat, buName(s, d.org), S.isOutlet(s, d.org) ? S.orgName(s, d.org) : '', (d.verify && d.verify.condition) || d.condition || '', d.type ? A.DSP_TYPES[d.type] + (d.missing ? ' (aset hilang)' : '') : '', d.reason, ...finCols, nm(d.requestedBy), nm(d.verifiedBy), nm(d.reviewedBy), nm(d.approvedBy), nm(d.executedBy), nm(d.confirmedBy), nm(d.postedBy), d.effectiveDate || '', d.journal || '', DSPST[d.status][0], PHYST[d.physical][0], POSTST[d.postStatus][0]]; });
    } else {
      head = ['Transaction Reference', 'Transaction Date', 'Transaction Type', 'Accounting Entity', 'Asset Code', 'Asset Name', 'Asset Category', 'Business Unit', 'Outlet', 'Opening Book Value', 'Transaction Amount', 'Closing Book Value', 'Source Reference', 'Journal Reference', 'Posted By', 'Posting Date', 'Posting Status'];
      data = hisRows(ctx).map((r) => { const a = assetOf(s, r.asset); return [r.id, r.date || '', TXT[r.type], S.orgName(s, r.entity), r.asset, a.name, a.cat, buName(s, r.org), S.isOutlet(s, r.org) ? S.orgName(s, r.org) : '', r0(r.open), r0(r.amount), r0(r.close), r.src, r.journal || '', nm(r.by), r.postDate || '', POSTST[r.post][0]]; });
    }
    const file = `HAWK_NV56_${T}_${s.meta.demoDate}.xlsx`;
    const sheets = [{ name: TABS[T].replace(/[^A-Za-z]/g, '').slice(0, 28), rows: [head, ...data] }];
    const bytes = HAWK.P7.xlsx(sheets);
    HAWK.lastExport = { name: file, rows: data.length, head, data, sheets: sheets.map((x) => ({ name: x.name, head: x.rows[0], rows: x.rows.length - 1 })) };
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const el = document.createElement('a');
    el.href = URL.createObjectURL(blob);
    el.download = file;
    document.body.appendChild(el);
    el.click();
    setTimeout(() => { URL.revokeObjectURL(el.href); el.remove(); }, 1500);
    ui.toast(`Export ${data.length} baris`, 'ok', file);
  }

  /* ================= render ================= */
  const allowedTabs = (ctx) => (isOutlet(ctx) ? ['DSP'] : Object.keys(TABS));
  function render(ctx) {
    const { L, q: Q, s } = ctx;
    /* query: ?tab=CAP|DEP|DSP|HIS · ?sec=cap|disp (NV-04 / NV-53 / NV-54) · ?id=CS…/CAP…/DEP…/DSP…/AST-… · ?asset= */
    const key = JSON.stringify(Q);
    if (key !== L._key) {
      L._key = key;
      L._hl = null;
      L._scrolled = null;
      if (Q.tab && TABS[Q.tab]) L.tab = Q.tab;
      if (Q.sec) L.tab = Q.sec === 'disp' ? 'DSP' : Q.sec === 'dep' ? 'DEP' : 'CAP';
      if (Q.asset) L.asset = s.assets.some((a) => a.id === Q.asset && ctx.inScope(a.org)) ? Q.asset : '';
      const id = Q.id;
      if (id) {
        L._hl = id;
        if (/^DSP/.test(id)) L.tab = 'DSP';
        else if (/^DEP/.test(id)) L.tab = 'DEP';
        else if (/^(CS|CAP)/.test(id)) { L.tab = 'CAP'; const c = (s.capitalizations || []).find((x) => x.id === id || x.ref === id); if (c) L._hl = c.id; }
        else if (/^AST-/.test(id) && !Q.sec && !Q.tab) L.tab = 'CAP';
        if (/^AST-/.test(id) && L.tab === 'DSP') { const d = (s.disposals || []).filter((x) => x.asset === id).pop(); if (d) L._hl = d.id; }
      }
    }
    const tabsOk = allowedTabs(ctx);
    const tab = tabsOk.includes(L.tab) ? L.tab : tabsOk[0];
    L.tab = tab;
    const hl = L._hl;
    const found = !hl || (tab === 'CAP' ? capData(ctx).some((r) => [r.id, r.asset, r.c && r.c.ref].includes(hl)) : tab === 'DEP' ? depData(ctx).some((r) => [r.b.id, r.ref].includes(hl)) : tab === 'DSP' ? dspAll(ctx).some((d) => [d.id, d.asset].includes(hl)) : true);
    const miss = !found ? `<div class="card nv56-miss" id="nv56-miss">${ui.icon('alert', 16)} Dokumen <b class="mono">${esc(hl)}</b> tidak ditemukan atau di luar scope BU / outlet Anda.</div>` : '';
    const back = Q.from === '2' ? `<div class="row nv56-back"><button class="btn sm ghost" data-nav="2" id="nv56-back">← Kembali ke Tugas &amp; Approval</button></div>` : '';
    const tabs = `<div class="tabs nv40-tabs nv56-tabs" role="tablist">${tabsOk.map((k) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${esc(TABS[k])}</button>`).join('')}</div>`;
    const ro = ctx.role === 'OWNER' || ctx.role === 'BU_MANAGER' ? '<p class="tiny muted nv56-ro" id="nv56-ro">View only — Owner memantau; approval disposal oleh Finance Manager (D1).</p>' : '';
    const outletNote = isOutlet(ctx) ? '<p class="tiny muted" id="nv56-outlet-note">Akses Outlet: hanya tab Asset Disposal untuk eksekusi fisik aset di outlet Anda.</p>' : '';
    const body = { CAP: capTab, DEP: depTab, DSP: dspTab, HIS: hisTab, ACT: actTab }[tab](ctx);
    const secId = { CAP: 'nv56-cap', DEP: 'nv56-dep', DSP: 'nv56-disp', HIS: 'nv56-his', ACT: 'nv56-act' }[tab];
    return `<div class="nv56" data-cur="${tab}">${back}${miss}${tabs}${ro}${outletNote}${chip(ctx)}<div class="nv56-body stack ${Q.sec ? 'nv56-hl' : ''}" id="${secId}">${body}</div></div>`;
  }

  HAWK.nv56 = { capData, depData, hisData, dspAll };
  HAWK.views[56] = {
    render,
    mount(ctx) {
      if (ctx.q.sec && ctx.L._secHl !== ctx.L._key) { ctx.L._secHl = ctx.L._key; const el = document.querySelector('#view .nv56-body'); if (el) el.classList.add('nv56-hl'); }
      const id = ctx.L._hl;
      if (id && ctx.L._scrolled !== id) { const el = document.querySelector(`#view [data-cap="${id}"], #view [data-dep="${id}"], #view [data-dsp="${id}"], #view tr[data-asset="${id}"]`); if (el) { ctx.L._scrolled = id; el.classList.add('nv56-hl'); el.scrollIntoView({ block: 'center' }); } }
    },
    actions: {
      tab(el, ctx) { ctx.L.tab = el.dataset.v; ctx.rerender(); },
      f(el, ctx) { ctx.L[el.dataset.k] = el.value; if (/_bu$/.test(el.dataset.k)) delete ctx.L[el.dataset.k.replace('_bu', '_br')]; delete ctx.L['pg_' + ctx.L.tab]; ctx.rerender(); },
      search(el, ctx) { const p = el.dataset.v; ctx.L[p + '_q'] = val(`nv56-${p}-q`); delete ctx.L['pg_' + ctx.L.tab]; ctx.rerender(); },
      ps(el, ctx) { ctx.L.ps = +el.value; ctx.rerender(); },
      pg(el, ctx) { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v; ctx.rerender(); },
      reset(el, ctx) { const p = el.dataset.v; Object.keys(ctx.L).filter((k) => k.startsWith(p + '_')).forEach((k) => delete ctx.L[k]); delete ctx.L['pg_' + ctx.L.tab]; ctx.rerender(); },
      clrAsset(el, ctx) { ctx.L.asset = ''; ctx.rerender(); },
      card(el, ctx) {
        const L = ctx.L;
        const map = { OUTSTANDING: ['c_st', 'OUTSTANDING'], REVIEW: ['c_st', 'REVIEW'], CAP_ACTIVE: ['c_st', 'CAP_ACTIVE'], TOTAL: ['d_post', ''], SCHED: ['d_post', 'PENDING'], ACC: ['d_post', 'POSTED'], NBV: ['d_post', 'POSTED'], PENDING: ['d_post', 'PENDING'], FULLY: ['d_post', 'POSTED'], PENDING_APPROVAL: ['x_st', 'PENDING_APPROVAL'], PENDING_DISPOSAL: ['x_st', 'PENDING_DISPOSAL'], COMPLETED: ['x_st', 'COMPLETED'] }[el.dataset.v];
        if (!map) return;
        L[map[0]] = map[1];
        delete L['pg_' + L.tab];
        ctx.rerender();
      },
      export(el, ctx) { exportXlsx(ctx); },
      phFile(el, ctx) { const f = el.files && el.files[0]; const k = el.dataset.k; if (!f || !/^image\//.test(f.type)) return ui.toast('Pilih file gambar', 'bad'); const r = new FileReader(); r.onload = () => { (phStore(ctx.L)[k] = phStore(ctx.L)[k] || []).push(r.result); phRefresh(ctx.L, k); }; r.readAsDataURL(f); },
      phSample(el, ctx) { const k = el.dataset.k; (phStore(ctx.L)[k] = phStore(ctx.L)[k] || []).push(SAMPLE); phRefresh(ctx.L, k); },
      phDel(el, ctx) { const k = el.dataset.k; phStore(ctx.L)[k].splice(+el.dataset.i, 1); phRefresh(ctx.L, k); },
      /* detail */
      capView(el, ctx) { capView(ctx, el.dataset.p); },
      capAsset(el, ctx) { assetCapView(ctx, el.dataset.p); },
      depView(el, ctx) { depView(ctx, el.dataset.p); },
      dspView(el, ctx) { dspView(ctx, el.dataset.p); },
      hisView(el, ctx) { hisView(ctx, el.dataset.p); },
      /* capitalization */
      capReady(el, ctx) { capReadyModal(ctx, el.dataset.p); },
      capReadyGo(el, ctx) { run(ctx, 'cap.ready', { asset: el.dataset.p, acquired: val('nv56-f-acq'), readyForUse: val('nv56-f-rfu'), note: note() }, (a) => `${a.id}: Ready for Use ${a.ready.readyForUse} dikonfirmasi`); },
      capSubmit(el, ctx) { capSubmitModal(ctx, el.dataset.p); },
      capSubmitGo(el, ctx) { run(ctx, 'cap.submit', { asset: el.dataset.p, acqType: val('nv56-f-acqt'), acqRef: val('nv56-f-acqref').trim(), notes: val('nv56-f-notes').trim(), photos: phStore(ctx.L).cap || [] }, (c) => `${c.id} diajukan — menunggu verifikasi nilai Accounting`); },
      capVerify(el, ctx) { capVerifyModal(ctx, el.dataset.p); },
      capVerifyGo(el, ctx) { run(ctx, 'cap.verify', { id: el.dataset.p, decision: val('nv56-f-dec'), purchase: val('nv56-f-pv'), discount: val('nv56-f-disc') || 0, tax: val('nv56-f-tax') || 0, addCost: val('nv56-f-add') || 0, addNote: val('nv56-f-addnote').trim(), docRefs: val('nv56-f-docs').trim(), note: note() }, (c) => `${c.id}: ${CAPST[c.status][0]}`); },
      capCreate(el, ctx) { capCreateModal(ctx, el.dataset.p); },
      /* Readiness K5 (kebijakan DEMO) */
      capSub(el, ctx) { subModal(ctx); },
      subGo(el, ctx) { run(ctx, 'cap.submit', { asset: val('nv56-f-sasset'), acqType: 'SUBSEQUENT', date: val('nv56-f-sdate'), acqRef: val('nv56-f-sref').trim(), notes: val('nv56-f-snotes').trim(), photos: phStore(ctx.L).sub || [] }, (c) => `${c.id} diajukan — subsequent capitalization menunggu verifikasi nilai Accounting`, () => { phStore(ctx.L).sub = []; }); },
      ovNew(el, ctx) { ovModal(ctx, el.dataset.p); },
      ovGo(el, ctx) { run(ctx, 'afc.verifyOpening', { asset: el.dataset.p, srcCost: val('nv56-f-scost'), srcAcc: val('nv56-f-sacc'), srcRef: val('nv56-f-sref').trim(), note: note() }, (v) => `Saldo awal diverifikasi — ${v.status === 'VERIFIED' ? 'sesuai sumber' : 'selisih NBV ' + U.rp(v.varNbv)}`); },
      revNew(el, ctx) { revModal(ctx, el.dataset.p); },
      revGo(el, ctx) { run(ctx, 'afc.reverseSubmit', { journal: el.dataset.p, reason: note() }, (r) => `${r.id} diajukan — menunggu approval Finance Manager`); },
      adjNew(el, ctx) { adjModal(ctx); },
      adjAsset(el, ctx) { ctx.L._adjA = el.value; adjModal(ctx); },
      adjGo(el, ctx) { run(ctx, 'afc.adjustSubmit', { asset: val('nv56-f-aasset'), kind: val('nv56-f-akind'), life: val('nv56-f-alife'), residual: val('nv56-f-ares'), reason: note() }, (r) => `${r.id} diajukan — menunggu approval Finance Manager`); },
      farDec(el, ctx) { farModal(ctx, el.dataset.p); },
      farGo(el, ctx) { run(ctx, 'afc.decide', { id: el.dataset.p, decision: val('nv56-f-dec'), note: note() }, (r) => `${r.id}: ${r.status === 'APPROVED' ? 'disetujui' + (r.reversalJournal ? ' · jurnal balik ' + r.reversalJournal : '') : 'ditolak'}`); },
      capCreateGo(el, ctx) { run(ctx, 'cap.create', { id: el.dataset.p, life: +val('nv56-f-life'), residual: val('nv56-f-res') || 0 }, (c) => `${c.ref} dibuat — menunggu approval SPV Accounting`); },
      capApprove(el, ctx) { capApproveModal(ctx, el.dataset.p); },
      capApproveGo(el, ctx) { run(ctx, 'cap.approve', { id: el.dataset.p, decision: val('nv56-f-dec'), note: note() }, (c) => `${c.ref}: ${CAPST[c.status][0]}`); },
      capPost(el, ctx) { const c = ctx.s.capitalizations.find((x) => x.id === el.dataset.p); ui.openModal('Posting kapitalisasi ' + esc(c.ref), `<div class="stack"><p class="small">Jurnal Dr ${esc(A.ACC.ASSET)} / Cr ${esc(A.ACC.AUC)} sebesar <b>${U.rp(c.value.total)}</b> dibuat &amp; diposting atomik; aset menjadi Active. Sukses hanya bila engine berhasil.</p></div>`, foot('capPostGo', c.id, 'Posting')); },
      capPostGo(el, ctx) { run(ctx, 'cap.post', { id: el.dataset.p }, postMsg('Kapitalisasi')); },
      capCancel(el, ctx) { ui.ask('Batalkan ' + el.dataset.p, 'Alasan pembatalan', (reason) => ctx.act('cap.cancel', { id: el.dataset.p, reason }, 'Pengajuan dibatalkan'), { danger: true }); },
      /* depreciation */
      depGen(el, ctx) { depGenModal(ctx); },
      gen(el, ctx) { ctx.L[el.dataset.k] = el.value; if (el.dataset.k === 'g_ent') delete ctx.L.g_out; depGenModal(ctx); },
      depGenGo(el, ctx) { run(ctx, 'dep.generate', { entity: val('nv56-g-ent'), outlet: val('nv56-g-out') || null, period: val('nv56-g-per') }, (b) => `${b.id}: ${b.lines.length} aset · ${U.rp(b.total)} — menunggu review SPV Accounting`, () => { ctx.L.tab = 'DEP'; }); },
      depReview(el, ctx) { ui.openModal('Review batch ' + esc(el.dataset.p), `<div class="stack" id="nv56-dreviewbatch">${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['REVIEW', 'Reviewed — lanjut approval'], ['RETURN', 'Return ke Accounting']], 'REVIEW')}</select>`)}${fld('Catatan', area('nv56-f-note', ''))}<button class="link small" data-a="depView" data-p="${esc(el.dataset.p)}">Lihat detail batch</button></div>`, foot('depReviewGo', el.dataset.p, 'Simpan')); },
      depReviewGo(el, ctx) { run(ctx, 'dep.review', { id: el.dataset.p, decision: val('nv56-f-dec'), note: note() }, (b) => `${b.id}: ${DEPST[b.status][0]}`); },
      depApprove(el, ctx) { const b = ctx.s.depBatches.find((x) => x.id === el.dataset.p); ui.openModal('Approval batch ' + esc(b.id), `<div class="stack" id="nv56-dapprbatch">${kv([['Entitas / Periode', `${esc(S.orgName(ctx.s, b.entity))} · ${esc(b.period)}`], ['Aset', b.lines.length], ['Total', `<b>${U.rp(b.total)}</b>`], ['Reviewed', who(ctx.s, b.reviewedBy)]])}${fld('Keputusan', `<select class="inp" id="nv56-f-dec">${opts([['APPROVE', 'Approve'], ['RETURN', 'Return ke Accounting']], 'APPROVE')}</select>`)}${fld('Catatan', area('nv56-f-note', ''))}<p class="tiny muted">Nilai yang disetujui dikunci; posting ditolak bila nilai berubah.</p></div>`, foot('depApproveGo', b.id, 'Simpan')); },
      depApproveGo(el, ctx) { run(ctx, 'dep.approve', { id: el.dataset.p, decision: val('nv56-f-dec'), note: note() }, (b) => `${b.id}: ${DEPST[b.status][0]}`); },
      depPost(el, ctx) { const b = ctx.s.depBatches.find((x) => x.id === el.dataset.p); ui.openModal('Posting batch ' + esc(b.id), `<div class="stack"><p class="small">Jurnal Dr ${esc(A.ACC.DEP)} / Cr ${esc(A.ACC.ACCUM)} sebesar <b>${U.rp(b.total)}</b> (${b.lines.length} aset, ${esc(b.period)}) — atomik, sekali posting.</p>${journalPreview(ctx.s, b.lines)}</div>`, foot('depPostGo', b.id, 'Posting')); },
      depPostGo(el, ctx) { run(ctx, 'dep.post', { id: el.dataset.p }, postMsg('Batch')); },
      depCancel(el, ctx) { ui.ask('Batalkan batch ' + el.dataset.p, 'Alasan pembatalan', (reason) => ctx.act('dep.cancel', { id: el.dataset.p, reason }, 'Batch dibatalkan'), { danger: true }); },
      /* disposal */
      dspNew(el, ctx) { dspNewModal(ctx); },
      dspNewGo(el, ctx) { run(ctx, 'dsp.create', { asset: val('nv56-f-asset'), type: val('nv56-f-type'), missing: !!(document.getElementById('nv56-f-missing') || {}).checked, reason: val('nv56-f-reason').trim(), proposedDate: val('nv56-f-pdate') || null, refs: val('nv56-f-refs').trim(), photos: phStore(ctx.L).dsp || [], notes: note() }, (d) => `${d.id} diajukan — lanjut verifikasi fisik`, () => { ctx.L.tab = 'DSP'; }); },
      dspComplete(el, ctx) { dspCompleteModal(ctx, el.dataset.p); },
      dspCompleteGo(el, ctx) { run(ctx, 'dsp.complete', { id: el.dataset.p, type: val('nv56-f-type'), missing: !!(document.getElementById('nv56-f-missing') || {}).checked, reason: val('nv56-f-reason').trim() }, (d) => `${d.id} dilengkapi`); },
      dspVerify(el, ctx) { dspVerifyModal(ctx, el.dataset.p); },
      dspVerifyGo(el, ctx) { run(ctx, 'dsp.verify', { id: el.dataset.p, condition: val('nv56-f-cond'), refs: val('nv56-f-refs').trim(), note: note(), photos: phStore(ctx.L).ver || [] }, (d) => `${d.id}: verifikasi fisik tersimpan — menunggu review Accounting`); },
      dspReview(el, ctx) { dspReviewModal(ctx, el.dataset.p); },
      dspReviewGo(el, ctx) { run(ctx, 'dsp.review', { id: el.dataset.p, decision: val('nv56-f-dec'), estProceeds: val('nv56-f-eproc'), estCost: val('nv56-f-ecost') || 0, tax: val('nv56-f-tax').trim(), note: note() }, (d) => `${d.id}: ${DSPST[d.status][0]}`); },
      dspApprove(el, ctx) { dspApproveModal(ctx, el.dataset.p); },
      dspApproveGo(el, ctx) { run(ctx, 'dsp.approve', { id: el.dataset.p, decision: val('nv56-f-dec'), exception: !!(document.getElementById('nv56-f-exc') || {}).checked, note: note() }, (d) => `${d.id}: ${DSPST[d.status][0]}`); },
      dspExec(el, ctx) { dspExecModal(ctx, el.dataset.p); },
      dspExecGo(el, ctx) { run(ctx, 'dsp.execute', { id: el.dataset.p, execDate: val('nv56-f-edate'), method: val('nv56-f-method').trim(), photos: phStore(ctx.L).exe || [], note: note() }, (d) => `${d.id}: eksekusi fisik dicatat — menunggu konfirmasi Asset PIC`); },
      dspConfirm(el, ctx) { dspConfirmModal(ctx, el.dataset.p); },
      dspConfirmGo(el, ctx) { run(ctx, 'dsp.confirm', { id: el.dataset.p, decision: val('nv56-f-dec') || 'CONFIRM', date: val('nv56-f-cdate') || undefined, note: note() }, (d) => `${d.id}: ${PHYST[d.physical][0]}`); },
      dspPost(el, ctx) { dspPostModal(ctx, el.dataset.p); },
      dspPostGo(el, ctx) { run(ctx, 'dsp.post', { id: el.dataset.p, proceeds: val('nv56-f-proc') || 0, cost: val('nv56-f-dcost') || 0 }, postMsg('Disposal')); },
      dspCancel(el, ctx) { ui.ask('Batalkan ' + el.dataset.p, 'Alasan pembatalan', (reason) => ctx.act('dsp.cancel', { id: el.dataset.p, reason }, 'Disposal dibatalkan — aset kembali Active'), { danger: true }); },
    },
  };
})();
