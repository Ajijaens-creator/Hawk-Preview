/* Module A — Navigation & Role Workspace (NV-01..04) + shared view helpers */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  const V = HAWK.views;

  /* ---------- shared view helpers ---------- */
  const vh = (HAWK.vh = {});
  vh.thumb = (it) => ({ 'BHP Treatment': '🧴', Linen: '🧺', Kebersihan: '🧼', Promosi: '📰', 'Suku Cadang': '🔧', 'Bahan Baku Essence': '🥥' }[it.cat] || '📦');
  vh.mrfItems = (s, m) => m.lines.map((l) => `${esc(S.itemName(s, l.item))} × ${l.qty}`).join(', ');
  vh.fulfillBar = (s, m) => {
    const f = S.mrfFulfillment(s, m);
    if (!f.allocated) return '<span class="tiny muted">—</span>';
    const w = (x) => (x / f.requested) * 100;
    return `<div title="Lokal ${f.LOCAL.issued}/${f.LOCAL.qty} · Transfer ${f.TRANSFER.issued}/${f.TRANSFER.qty} · Beli ${f.PURCHASE.issued}/${f.PURCHASE.qty}"><div class="segbar"><i style="width:${w(f.LOCAL.issued)}%;background:var(--p-people)"></i><i style="width:${w(f.TRANSFER.issued)}%;background:var(--p-process)"></i><i style="width:${w(f.PURCHASE.issued)}%;background:var(--p-promotion)"></i></div><div class="tiny muted" style="margin-top:3px">${f.issued}/${f.requested} diserahkan</div></div>`;
  };
  vh.chain = (s, chain, approvals, status) =>
    `<div class="row" style="gap:6px">${chain
      .map((r, i) => {
        const done = (approvals || [])[i];
        const cur = !done && i === (approvals || []).length && ['SUBMITTED', 'ESCALATED', 'PENDING_APPROVAL'].includes(status);
        return `${i ? '<span class="muted">→</span>' : ''}<span class="badge ${done ? 'ok' : cur ? 'warn' : ''}">${done ? '✓ ' : cur ? '● ' : ''}${esc(HAWK.ROLE_LABEL[r])}</span>`;
      })
      .join('')}</div>`;
  vh.mrfsForCtx = (ctx) => {
    const s = ctx.s;
    if (ctx.role === 'STAFF') return s.mrfs.filter((m) => m.requester === ctx.user.id);
    return s.mrfs.filter((m) => ctx.inScope(m.branch));
  };
  vh.aiMini = (list, n = 3) =>
    list.length
      ? list
          .slice(0, n)
          .map((i) => `<div class="ai-card" data-ins-open="${i.id}" role="button" tabindex="0" style="margin-bottom:8px"><div class="row" style="gap:6px"><span class="sev ${i.severity}"></span><span class="t">${esc(i.title)}</span></div><div class="tiny muted" style="margin-top:4px">${esc(i.area)} · ${U.date(i.asOf)} · pemilik: ${esc(HAWK.ROLE_LABEL[i.owner])}</div></div>`)
          .join('')
      : '<p class="small muted">Tidak ada insight untuk scope ini.</p>';
  vh.insightsFor = (ctx) => {
    const all = HAWK.AI.insights(ctx.s);
    if (['OWNER', 'BU_MANAGER'].includes(ctx.role)) return all;
    if (ctx.role === 'HEAD_DIV') return all.filter((i) => ['BU_MANAGER', 'SUPERVISOR'].includes(i.owner));
    if (ctx.role === 'ASSET') return all.filter((i) => i.owner === 'ASSET' || i.area === 'Inventory'); // NP-HAWK-FINANCE-NV01-001 D9: Inventory & Asset PIC ikut memantau insight stok
    return all.filter((i) => i.owner === ctx.role);
  };
  /* Tugas dalam scope topbar: tugas yang punya unit organisasi (org) ikut filter BU/outlet; tanpa org selalu tampil. */
  vh.tasksScoped = (ctx) => HAWK.tasks(ctx.s, ctx.user).filter((t) => !t.org || ctx.inScope(t.org));
  vh.months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  /* ---------- NV-01 Role-Based Dashboard ---------- */
  V[1] = {
    render(ctx) {
      if (ctx.role === 'ASSET' && HAWK.nv01Asset) return HAWK.nv01Asset.render(ctx); // NP-HAWK-FINANCE-NV01-001: dashboard khusus Inventory & Asset PIC
      const { s, user, role } = ctx;
      const tasks = HAWK.tasks(s, user);
      const ins = vh.insightsFor(ctx);
      const hour = 'Selamat pagi';
      const hero = `<div class="hero"><h2>${hour}, ${esc(user.name.split(' ')[0])}</h2><p>${esc(HAWK.ROLE_LABEL[role])}${user.title && user.title !== HAWK.ROLE_LABEL[role] ? " · " + esc(user.title) : ""} · ${tasks.length} tugas menunggu · ${ins.length} insight AI</p>
        <div class="row" style="margin-top:14px">${quick(role)}</div>
        <svg class="scene" viewBox="0 0 300 160" preserveAspectRatio="xMaxYMax meet"><g fill="none" stroke="#e5c66a" stroke-width="1.4" opacity=".9"><path d="M210 150V80l20-14 20 14v70M200 80h60M205 66h50M215 55h30M225 44h10M230 30v14"/><path d="M40 150c30-40 70-60 110-55s60 20 90 55"/><circle cx="70" cy="40" r="14"/></g></svg></div>`;
      let kpis = '';
      if (['OWNER', 'BU_MANAGER', 'HEAD_DIV', 'FINANCE'].includes(role)) {
        const spa = S.budgetView(s, 'BGT-2026-SPA');
        const ess = S.budgetView(s, 'BGT-2026-ESS');
        const rev = s.actualRevenue['BU-SPA'] + s.actualRevenue['BU-ESS'];
        const prof = spa.profit.actual + ess.profit.actual;
        const util = (spa.totals.actual + spa.totals.commitment + ess.totals.actual + ess.totals.commitment) / (spa.totals.revised + ess.totals.revised);
        kpis = `<div class="grid g4 keep2">${ui.kpi('Revenue YTD (Spa + Essence)', U.rp(rev, { short: true }), 'vs target ' + U.rp(s.targets[0].revenue + s.targets[1].revenue, { short: true }) + ' · DEMO', 'g-teal', 'finance')}${ui.kpi('Profit YTD', U.rp(prof, { short: true }), 'Profit = hasil, bukan belanja · DEMO', 'g-violet', 'target')}${ui.kpi('Utilisasi budget (aktual+komitmen)', U.pct(util, 1), 'OPEX & CAPEX FY2026', 'g-blue', 'budget')}${ui.kpi('Tugas menunggu Anda', tasks.length, 'Klik ikon kotak masuk', 'g-gold', 'inbox')}</div>`;
      } else {
        const mine = vh.mrfsForCtx(ctx);
        kpis = `<div class="grid g4 keep2">${ui.kpi('Tugas saya', tasks.length, 'NV-02', 'g-gold', 'inbox')}${ui.kpi('MRF menunggu', mine.filter((m) => ['SUBMITTED', 'ESCALATED'].includes(m.status)).length, 'Scope Anda', '', 'mrf')}${ui.kpi('MRF dalam pemenuhan', mine.filter((m) => m.status === 'IN_FULFILLMENT').length, 'Lokal / transfer / beli', '', 'truck')}${ui.kpi('Insight AI', ins.length, 'Sesuai role', '', 'ai')}</div>`;
      }
      const trend = ['OWNER', 'BU_MANAGER', 'HEAD_DIV', 'FINANCE'].includes(role)
        ? (() => {
            const spa = s.actualRevenue['BU-SPA'] / 10;
            const ess = s.actualRevenue['BU-ESS'] / 10;
            const seas = s.season.slice(0, 10).map((x) => x / 0.0825);
            return `<div class="card"><div class="card-head"><h3>Tren revenue 2026 (Spa & Essence) ${ui.demo('DEMO')}</h3></div>${ui.line({ labels: vh.months.slice(0, 10), series: [{ name: 'JAENS Spa', color: '#c99a2e', values: seas.map((x) => spa * x) }, { name: 'JAENS Essence', color: '#8b5cf6', values: seas.map((x) => ess * x * 0.97) }], fmt: (v) => U.num(v / 1e9, 1) + 'M' })}</div>`;
          })()
        : `<div class="card"><h3>Tugas terbaru</h3>${taskList(ctx, tasks.slice(0, 6))}</div>`;
      const p7 = (() => {
        const b = S.budgetView(s, 'BGT-2026-SPA');
        const items = s.sevenP.filter((p) => !p.outcome).map((p) => {
          const ls = b.lines.filter((l) => l.p === p.key && l.cls !== 'OUTCOME');
          return { label: p.name, color: p.color, value: U.sum(ls, (l) => l.actual), r: U.sum(ls, (l) => l.actual + l.commitment) / U.sum(ls, (l) => l.revised) };
        });
        const tot = (b.totals.actual + b.totals.commitment) / b.totals.revised;
        return `<div class="card"><div class="card-head"><h3>Realisasi 7P JAENS Spa</h3><span class="r"><button class="link small" data-nav="23">Detail →</button></span></div>${ui.donut({ items, center: U.pct(tot, 1), sub: 'realisasi' })}</div>`;
      })();
      const aiCard = `<div class="card ai"><div class="card-head"><h3>${ui.icon('ai', 16)} AI Insight <span class="sub">${ins.length} temuan</span></h3><span class="r"><span class="ai-tag">SIMULASI</span></span></div>${vh.aiMini(ins, 4)}<button class="link small" data-nav="${['OWNER', 'BU_MANAGER', 'FINANCE', 'HEAD_DIV'].includes(role) ? 57 : 58}">Lihat semua insight →</button></div>`;
      const units = ['OWNER', 'BU_MANAGER', 'HEAD_DIV'].includes(role)
        ? `<div class="card"><h3>Kinerja unit bisnis ${ui.demo('DEMO')}</h3><div class="grid g5 keep2">${S.branches(s)
            .map((b) => {
              const rev = s.branchRevenue[b.id] || 0;
              const tgt = s.targets[0].revenue * (s.branchShare[b.id] || 0.1) * (10 / 12);
              return `<div class="p7" style="--pc:#c99a2e"><div class="nm">${esc(b.name)}</div><div class="v">${U.rp(rev, { short: true })}</div><div class="tiny ${rev >= tgt ? 'ok-t' : 'warn-t'}">${U.pct(rev / (tgt || 1))} dari target YTD</div></div>`;
            })
            .join('')}<div class="p7" style="--pc:#8b5cf6"><div class="nm">JAENS Essence</div><div class="v">${U.rp(s.actualRevenue['BU-ESS'], { short: true })}</div><div class="tiny warn-t">${U.pct(s.actualRevenue['BU-ESS'] / (s.targets[1].revenue * 10 / 12))} dari target YTD</div></div></div><p class="tiny muted" style="margin:8px 0 0">Cabang dibaca dinamis dari struktur organisasi (NV-05) — cabang baru otomatis tampil.</p></div>`
        : '';
      return `<div class="stack">${hero}${kpis}<div class="grid g-2-1">${trend}${aiCard}</div><div class="grid g2">${p7}<div class="card"><h3>Tugas & approval</h3>${taskList(ctx, tasks.slice(0, 6))}</div></div>${units}</div>`;
    },
  };
  function quick(role) {
    const q = {
      STAFF: [[24, '🛒 Pesan barang'], [48, '📷 Scan Nota'], [27, 'Status permintaan']],
      SUPERVISOR: [[29, 'Antrean approval'], [48, '📷 Scan Nota & approval'], [30, 'Dampak budget'], [26, 'Buat MRF']],
      PURCHASING: [[32, 'Konsolidasi MRF'], [36, 'PO register'], [37, 'Pembelian darurat']],
      WAREHOUSE: [[41, 'Antrean penerimaan'], [43, 'Put-away'], [45, 'Serahkan stok']],
      FINANCE: [[50, '💵 Konfirmasi bayar'], [48, 'Smart Spend & faktur AI'], [49, 'Three-way match']],
      ASSET: [[55, 'Maintenance & WO'], [53, 'Register aset']],
      ADMIN: [[6, 'Kelola unit'], [8, 'Pengguna & role'], [9, 'Matriks approval']],
    }[role] || [[2, 'Tugas & approval'], [23, 'Budget vs Actual'], [57, 'AI Intelligence']];
    return q.map(([nv, l]) => `<button class="btn sm" data-nav="${nv}">${esc(l)}</button>`).join('');
  }
  function taskList(ctx, tasks) {
    if (!tasks.length) return '<p class="small muted">Tidak ada tugas. 🎉</p>';
    return tasks
      .map((t) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line-2);flex-wrap:nowrap"><span class="badge gold">${esc(t.type)}</span><div style="min-width:0;flex:1"><div class="small" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}</div><div class="tiny muted">${t.ref.includes(',') ? esc(t.ref) : ui.id(t.ref)} · ${esc(t.unit)}</div></div><button class="btn sm ghost" data-nav="${t.nv}" ${t.ref && !t.ref.includes(',') ? `data-q='${esc(JSON.stringify({ id: t.ref }))}'` : ''}>Buka</button></div>`)
      .join('');
  }
  HAWK.vh.taskList = taskList;

  /* ---------- NV-02 My Tasks & Approval Inbox ---------- */
  V[2] = {
    render(ctx) {
      if (ctx.role === 'ASSET' && HAWK.nv02Asset) return HAWK.nv02Asset.render(ctx); // NP-HAWK-FINANCE-NV02-001: inbox khusus Inventory & Asset PIC
      const { s, user, L } = ctx;
      if (ctx.q.r && ctx.q.r !== L._r) { L._r = ctx.q.r; L.t = 'ALL'; }
      const kind = ['approval', 'task'].includes(ctx.q.kind) ? ctx.q.kind : ''; // dari kartu NV-01: Tugas Saya / Menunggu Persetujuan
      const all = vh.tasksScoped(ctx).filter((t) => !kind || (kind === 'approval' ? t.kind === 'approval' : t.kind !== 'approval'));
      const types = [...new Set(all.map((t) => t.type))];
      const cur = L.t || 'ALL';
      const list = cur === 'ALL' ? all : all.filter((t) => t.type === cur);
      const rows = list.map((t, i) => ({ ...t, i }));
      const chip = kind ? `<div class="row nv2-kind" style="margin-bottom:10px"><span class="badge gold">Filter: ${kind === 'approval' ? 'Menunggu persetujuan' : 'Tugas saya (non-approval)'} · ${all.length}</span><button class="link small" data-nav="2">Hapus filter</button></div>` : '';
      const slaBtn = ctx.can('sla.set') ? `<div class="row nv2-slarow" style="margin-bottom:10px"><button class="btn sm ghost" data-a="slaCfg" id="nv2-sla">Konfigurasi SLA Inbox Asset PIC</button><span class="tiny muted">Due date tugas Inventory &amp; Asset PIC dihitung dari SLA ini; kosong = No Due Date.</span></div>` : '';
      return `<div class="card">${slaBtn}${chip}${ui.tabs('t', [['ALL', 'Semua', all.length], ...types.map((t) => [t, t, all.filter((x) => x.type === t).length])], cur)}
        ${ui.table(
          [
            { h: 'No', f: (r, i) => i + 1 },
            { h: 'Jenis', f: (r) => `<span class="badge gold">${esc(r.type)}</span>` },
            { h: 'Referensi', f: (r) => (r.ref.includes(',') ? r.ref.split(', ').map(ui.id).join(' ') : ui.id(r.ref)) },
            { h: 'Unit / lokasi', f: (r) => esc(r.unit) },
            { h: 'Permintaan / tugas', f: (r) => esc(r.title) + (r.budget && r.budget !== 'OK' ? ' ' + ui.status(r.budget) : '') },
            { h: 'Nilai', num: true, f: (r) => (r.value ? U.rp(r.value) : '—') },
            { h: 'Status', f: (r) => ui.status(r.status) },
            { h: 'Aksi', f: (r) => taskActions(r) },
          ],
          rows,
          { empty: 'Tidak ada tugas untuk role ini. Ganti role lewat tombol profil di kanan atas.' }
        )}
        <p class="tiny muted" style="margin:10px 0 0">Kotak masuk dihitung dari state bersama — dokumen yang Anda setujui di layar lain langsung hilang dari sini.</p></div>`;
    },
    actions: {
      approveMrf(el, ctx) {
        ctx.act('mrf.decide', { id: el.dataset.ref, decision: 'APPROVE', note: 'Disetujui dari inbox' }, (m) => `${m.id} disetujui → ${ui.statusLabel(m.status)}`);
      },
      rejectMrf(el, ctx) {
        ui.ask('Tolak ' + el.dataset.ref, 'Alasan penolakan (wajib)', (note) => ctx.act('mrf.decide', { id: el.dataset.ref, decision: 'REJECT', note }, 'MRF ditolak'), { danger: true, ok: 'Tolak' });
      },
      approvePo(el, ctx) {
        ctx.act('po.decide', { id: el.dataset.ref, decision: 'APPROVE' }, (p) => `${p.id} → ${ui.statusLabel(p.status)}`);
      },
    },
  };
  function taskActions(t) {
    const go = `<button class="btn sm ghost" data-nav="${t.nv}" ${!t.ref.includes(',') ? `data-q='${esc(JSON.stringify({ id: t.ref }))}'` : ''}>Buka</button>`;
    if (t.type === 'MRF' && t.kind === 'approval') return `<div class="row" style="flex-wrap:nowrap">${go}<button class="btn sm ok" data-a="approveMrf" data-ref="${t.ref}" title="Setujui">✓</button><button class="btn sm bad" data-a="rejectMrf" data-ref="${t.ref}" title="Tolak">✕</button></div>`;
    if (t.type === 'PO' && t.kind === 'approval') return `<div class="row" style="flex-wrap:nowrap">${go}<button class="btn sm ok" data-a="approvePo" data-ref="${t.ref}">✓</button></div>`;
    return go;
  }

  /* ---------- NV-03 Notifications & Activity ---------- */
  V[3] = {
    render(ctx) {
      const { s, user, L } = ctx;
      const ns = HAWK.notifications(s, user);
      const cur = L.c || 'all';
      const f = cur === 'all' ? ns : ns.filter((n) => n.cat === cur);
      const mine = s.audit.filter((a) => a.user === user.id).slice(0, 15);
      return `<div class="grid g-2-1"><div class="card">${ui.tabs('c', [['all', 'Semua', ns.length], ['approval', 'Approval', ns.filter((n) => n.cat === 'approval').length], ['transaksi', 'Transaksi', ns.filter((n) => n.cat === 'transaksi').length], ['sistem', 'Sistem', ns.filter((n) => n.cat === 'sistem').length], ['ai', 'AI Insight', ns.filter((n) => n.cat === 'ai').length]], cur)}
        ${f.length ? f.map((n) => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line-2);flex-wrap:nowrap;cursor:pointer" ${n.ins ? `data-ins-open="${n.ins}"` : n.ref ? `data-id="${esc(n.ref)}"` : ''}><span class="badge ${n.cat === 'ai' ? 'violet' : n.cat === 'approval' ? 'gold' : ''}">${n.cat.toUpperCase()}</span><div style="flex:1;min-width:0"><b class="small">${esc(n.title)}</b><div class="tiny muted">${esc(n.text)}</div></div>${s.notificationsRead[n.id + user.id] ? '' : '<span class="sev HIGH" title="Belum dibaca"></span>'}</div>`).join('') : ui.empty('Tidak ada notifikasi')}
        <div class="row" style="margin-top:10px"><button class="btn sm ghost" data-a="readAll">Tandai semua dibaca</button></div></div>
        <div class="card"><h3>Aktivitas saya</h3>${mine.length ? `<ul class="tl">${mine.map((a) => `<li><b>${esc(a.op)}</b> ${ui.id(a.ref)}<div class="tiny muted">${esc(a.detail || '')}</div><div class="t">${U.datetime(a.ts)}</div></li>`).join('')}</ul>` : '<p class="small muted">Belum ada aktivitas di sesi demo ini.</p>'}</div></div>`;
    },
    actions: {
      readAll(el, ctx) {
        HAWK.notifications(ctx.s, ctx.user).forEach((n) => (ctx.s.notificationsRead[n.id + ctx.user.id] = true));
        HAWK.store.save();
        ctx.rerender();
      },
    },
  };

  /* ---------- NV-04 Global Search & Quick Actions ---------- */
  V[4] = {
    render(ctx) {
      const q = ctx.L.q !== undefined ? ctx.L.q : ctx.q.q || '';
      const hits = HAWK.search(q);
      const types = [...new Set(hits.map((h) => h.type))];
      const cur = ctx.L.t || 'ALL';
      const f = cur === 'ALL' ? hits : hits.filter((h) => h.type === cur);
      const qa = [
        [26, 'Buat MRF', 'mrf'], [32, 'Buat PO', 'cart'], [42, 'Terima barang', 'truck'], [40, 'Cek stok', 'box'], [22, 'Revisi budget', 'budget'], [48, 'Scan nota / faktur', 'camera'], [55, 'Lapor kerusakan', 'wrench'], [60, 'Skenario AI', 'ai'],
      ].filter(([nv]) => HAWK.canSee(ctx.role, nv));
      return `<div class="grid g-2-1"><div class="card"><div class="row" style="flex-wrap:nowrap"><input class="inp" id="q4" value="${esc(q)}" placeholder="Ketik ID (PR2026…), nama item, supplier, aset… lalu Enter" aria-label="Cari"><button class="btn" data-a="go">Cari</button></div>
        <div style="margin-top:12px">${q ? ui.tabs('t', [['ALL', 'Semua', hits.length], ...types.map((t) => [t, t, hits.filter((h) => h.type === t).length])], cur) : ''}</div>
        ${q ? (f.length ? f.map((h) => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line-2);cursor:pointer;flex-wrap:nowrap" data-id="${esc(h.id)}"><span class="badge gold">${esc(h.type)}</span><div style="flex:1;min-width:0"><b class="mono small">${esc(h.id)}</b><div class="tiny muted">${esc(h.title)}</div></div>${ui.status(h.status)}</div>`).join('') : ui.empty('Tidak ditemukan untuk "' + esc(q) + '"')) : '<p class="small muted">Contoh: <button class="link" data-a="ex" data-v="massage">minyak</button> · <button class="link" data-a="ex" data-v="PR2026">PR2026</button> · <button class="link" data-a="ex" data-v="Aroma">Aroma</button> · <button class="link" data-a="ex" data-v="AC">AC</button></p>'}
        <p class="tiny muted" style="margin:10px 0 0">Integrasi: <span class="mono">search.global</span> ${ui.intBadge('TO VERIFY')} — setara tab FIND di HAWK; hasil wajib difilter hak akses di server.</p></div>
        <div class="card"><h3>Aksi cepat</h3><div class="grid g2">${qa.map(([nv, l, ic]) => `<button class="btn ghost" style="flex-direction:column;height:84px" data-nav="${nv}">${ui.icon(ic, 22)}<span class="small">${l}</span></button>`).join('')}</div></div></div>`;
    },
    mount(ctx) {
      const el = document.getElementById('q4');
      el && el.addEventListener('keydown', (e) => e.key === 'Enter' && ((ctx.L.q = el.value), (ctx.L.t = 'ALL'), ctx.rerender()));
    },
    actions: {
      go(el, ctx) {
        ctx.L.q = ctx.val('q4');
        ctx.L.t = 'ALL';
        ctx.rerender();
      },
      ex(el, ctx) {
        ctx.L.q = el.dataset.v === 'massage' ? 'minyak' : el.dataset.v;
        ctx.rerender();
      },
    },
  };
})();

/* NV-01 Role-Based Dashboard — Inventory & Asset PIC (role ASSET). NP-HAWK-FINANCE-NV01-001, keputusan D1–D16 (Aji, 2026-12-10).
   Monitoring only: tidak ada form transaksi, approval langsung, register, atau quick action. Semua angka dihitung dari state DEMO
   bersama (tanpa angka simulasi yang di-hardcode). Klik membuka modul sumber yang sudah ada dengan filter yang sama:
   BU/Outlet = scope topbar (HAWK.setScope), status/kondisi = parameter URL. Role lain tidak memakai file ini. */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  let nonce = '0'; // r = penanda klik dari NV-01: modul tujuan membuang filter lokal lama sehingga hasil = angka dashboard
  const q = (o) => esc(JSON.stringify({ ...o, r: nonce }));
  const short = (v) => U.rp(v, { short: true });
  const PER = { DAILY: 'Daily', MTD: 'MTD', YTD: 'YTD', CUSTOM: 'Custom' };
  const OPEN_OPNAME = ['PLANNED', 'COUNTING', 'SUBMITTED', 'INVESTIGATION', 'ADJUSTMENT']; // + status NV-46 Inventory Accuracy Center
  const OPEN_MT = S.MNT.MT_OPEN; // NV-55: request belum selesai (Pending Review … WO Created)
  const SEV_LABEL = { HIGH: 'Tinggi', MEDIUM: 'Sedang', LOW: 'Rendah' };
  const PSEV = { URGENT: 'HIGH', HIGH: 'MEDIUM', NORMAL: 'LOW' }; // warna titik prioritas (merah / oranye / netral-hijau)

  /* ---------- data (sama persis dengan basis modul tujuan agar angka rekonsiliasi) ---------- */
  const whsFor = (ctx) => ctx.s.warehouses.filter((w) => ctx.inScope(w.org)); // = NV-40 / NV-46
  const stockFor = (ctx) => { const ids = whsFor(ctx).map((w) => w.id); return ctx.s.stock.filter((x) => ids.includes(x.wh)); };
  const assetsFor = (ctx) => ctx.s.assets.filter((a) => ctx.inScope(a.org)); // = NV-53 / NV-55
  function data(ctx) {
    const { s } = ctx;
    const tasks = HAWK.vh.tasksScoped(ctx);
    const approvals = tasks.filter((t) => t.kind === 'approval');
    const ops = (s.opnames || []).filter((o) => ctx.inScope((S.wh(s, o.wh) || {}).org));
    const assets = assetsFor(ctx);
    const ids = assets.map((a) => a.id);
    const mts = s.maintenance.filter((m) => (m.asset ? ids.includes(m.asset) : ctx.inScope(m.branch))); // = NV-55 (NV02-001 D8: laporan area fasilitas ikut)
    const stock = stockFor(ctx);
    const stCount = Object.fromEntries(Object.keys(S.STOCK_STATUS).map((k) => [k, 0]));
    stock.forEach((x) => (stCount[S.stockStatus(x)] += 1));
    const cur = assets.filter((a) => S.assetCondition(s, a));
    const acCount = Object.fromEntries(Object.keys(S.ASSET_COND).map((k) => [k, 0]));
    cur.forEach((a) => (acCount[S.assetCondition(s, a)] += 1));
    const ins = HAWK.nv03Asset.insights(ctx); // NV03-001 D11: sumber insight sama dengan NV-03 AI Insight (kondisi terkini per tipe)
    return {
      task: tasks.length - approvals.length, approval: approvals.length,
      opname: ops.filter((o) => OPEN_OPNAME.includes(o.status)).length,
      mt: mts.filter((m) => OPEN_MT.includes(m.status)).length,
      stockRows: stock.length, stockValue: U.sum(stock, (x) => x.onHand * S.avgCost(s, x.item)), stCount,
      assetCount: cur.length, regCount: assets.filter((a) => a.status === 'REGISTERED').length, nbv: U.sum(cur, (a) => S.depreciation(s, a).book), acCount,
      ins,
    };
  }

  /* ---------- period (D12): label only — saldo & kondisi = posisi saat ini ---------- */
  function period(ctx) {
    const L = ctx.L;
    const today = ctx.s.meta.demoDate || U.DEMO_TODAY;
    const p = PER[L.per] ? L.per : 'DAILY';
    if (p === 'DAILY') return { p, ok: true, text: U.date(today) };
    if (p === 'MTD') return { p, ok: true, text: `${U.date(today.slice(0, 8) + '01')} – ${U.date(today)}` };
    if (p === 'YTD') return { p, ok: true, text: `${U.date(today.slice(0, 5) + '01-01')} – ${U.date(today)}` };
    const f = L.from || '', t = L.to || '';
    const err = !f || !t ? 'Isi tanggal mulai dan tanggal akhir.' : f > t ? 'Tanggal mulai tidak boleh setelah tanggal akhir.' : t > today ? `Tanggal akhir tidak boleh melewati tanggal sistem (${U.date(today)}).` : '';
    return { p, ok: !err, err, text: err ? '—' : `${U.date(f)} – ${U.date(t)}` };
  }

  /* ---------- components ---------- */
  const card = (cls, label, value, icon, nv, qq, hint) =>
    `<button class="nv1-card ${cls}" data-nav="${nv}" ${qq ? `data-q='${q(qq)}'` : ''} aria-label="${esc(label)}: ${value}. ${esc(hint)}"><span class="nv1-card-top"><span>${esc(label)}</span>${ui.icon(icon, 18)}</span><b class="nv1-num">${value}</b><span class="nv1-card-foot"><span class="tiny muted">${esc(hint)}</span><span class="nv1-chev" aria-hidden="true">›</span></span></button>`;
  function donut(items, total, unit, nv, key) {
    const tot = U.sum(items, (i) => i.value);
    const r = 60, C = 2 * Math.PI * r;
    let off = 0;
    const arcs = tot
      ? items.filter((i) => i.value > 0).map((i) => {
          const len = (i.value / tot) * C;
          const a = `<circle class="nv1-seg" data-k="${i.k}" data-nav="${nv}" data-q='${q({ [key]: i.k })}' r="${r}" cx="80" cy="80" fill="none" stroke="${i.color}" stroke-width="24" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${esc(i.label)}: ${i.value}</title></circle>`;
          off += len;
          return a;
        }).join('')
      : `<circle r="${r}" cx="80" cy="80" fill="none" stroke="#e7e2d8" stroke-width="24" stroke-dasharray="4 4"><title>Tidak ada data dalam scope ini</title></circle>`;
    const legend = items.map((i) => `<button class="nv1-leg" data-k="${i.k}" data-nav="${nv}" data-q='${q({ [key]: i.k })}'><i class="p-dot" style="background:${i.color}"></i><span class="nv1-leg-l">${esc(i.label)}</span><b>${i.value}</b><span class="nv1-chev" aria-hidden="true">›</span></button>`).join('');
    return `<div class="nv1-donut"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(unit)}: ${total}">${arcs}<text x="80" y="80" text-anchor="middle" font-size="26" font-weight="800" fill="#17140f">${total}</text><text x="80" y="99" text-anchor="middle" font-size="10" fill="#6b6455">${esc(unit)}</text></svg><div class="nv1-legend">${legend}</div></div>`;
  }
  const stat = (label, value, nv, qq, id) => `<button class="nv1-stat" id="${id}" data-nav="${nv}" ${qq ? `data-q='${q(qq)}'` : ''}><span class="tiny muted">${esc(label)}</span><b>${value}</b><span class="nv1-chev" aria-hidden="true">›</span></button>`;

  function render(ctx) {
    const { s, user, L } = ctx;
    nonce = String(Date.now());
    const per = period(ctx);
    const myBus = S.bus(s).filter((b) => (user.scope || []).includes(b.id));
    const sc = ctx.scope;
    const bu = myBus.some((b) => b.id === sc.bu) ? sc.bu : 'ALL';
    const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
    const br = outlets.some((o) => o.id === sc.branch) ? sc.branch : 'ALL';
    let d;
    try {
      d = data(ctx);
    } catch (e) {
      return `<div class="stack"><div class="card nv1-state" id="nv1-error">${ui.icon('alert', 18)} <b>Data dashboard gagal dimuat.</b><p class="small muted">${esc(e.message)} — coba muat ulang. Angka tidak ditampilkan sebagai 0.</p></div></div>`;
    }
    const hero = `<div class="hero nv1-hero"><h2>Selamat pagi, ${esc(user.name.split(' ')[0])}</h2><p class="nv1-role">Inventory &amp; Asset PIC</p>
      <svg class="scene" viewBox="0 0 300 160" preserveAspectRatio="xMaxYMax meet"><g fill="none" stroke="#e5c66a" stroke-width="1.4" opacity=".9"><path d="M210 150V80l20-14 20 14v70M200 80h60M205 66h50M215 55h30M225 44h10M230 30v14"/><path d="M40 150c30-40 70-60 110-55s60 20 90 55"/><circle cx="70" cy="40" r="14"/></g></svg></div>`;
    const filter = `<div class="card nv1-filter" id="nv1-filter"><div class="nv1-fgrid">
      <div class="field"><label for="nv1-bu">Business Unit</label><select class="inp" id="nv1-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv1-br">Outlet</label><select class="inp" id="nv1-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv1-per">Periode</label><select class="inp" id="nv1-per" data-ch="per">${Object.entries(PER).map(([k, v]) => `<option value="${k}" ${k === per.p ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      ${per.p === 'CUSTOM' ? `<div class="field"><label for="nv1-from">Start Date</label><input class="inp" type="date" id="nv1-from" value="${esc(L.from || '')}" max="${s.meta.demoDate}" data-ch="from"></div><div class="field"><label for="nv1-to">End Date</label><input class="inp" type="date" id="nv1-to" value="${esc(L.to || '')}" max="${s.meta.demoDate}" data-ch="to"></div>` : ''}
      </div><div class="row nv1-frow"><span class="tiny muted" id="nv1-per-text">Periode: <b>${esc(PER[per.p])}</b> · ${esc(per.text)}</span><button class="btn sm ghost" data-a="reset" id="nv1-reset">↺ Reset Filter</button></div>
      ${per.err ? `<p class="tiny bad-t" id="nv1-per-err" role="alert" style="margin:6px 0 0">${esc(per.err)}</p>` : ''}</div>`;
    const cards = `<div><div class="nv1-sec"><span class="small muted">Monitoring Overview</span><span class="tiny muted">Status terkini, termasuk yang belum selesai dari periode sebelumnya</span></div><div class="nv1-cards" id="nv1-cards">
      ${card('c-task', 'Tugas Saya', d.task, 'inbox', 2, { kind: 'task' }, 'Tugas aktif · NV-02')}
      ${card('c-appr', 'Menunggu Persetujuan', d.approval, 'check', 2, { kind: 'approval' }, 'Butuh keputusan Anda · NV-02')}
      ${card('c-op', 'Pending Stock Opname', d.opname, 'box', 46, { status: 'open' }, 'Dokumen belum selesai · NV-46')}
      ${card('c-mt', 'Pending Maintenance', d.mt, 'wrench', 55, { status: 'open' }, 'Request belum selesai · NV-55')}</div></div>`;
    const now = `<p class="tiny muted nv1-asof">Posisi saat ini per ${U.date(s.meta.demoDate)}${per.p !== 'DAILY' ? ` — periode ${esc(PER[per.p])} tidak berlaku: histori saldo belum tersedia` : ''}.</p>`;
    const stItems = ['NORMAL', 'LOW', 'OUT', 'OVER', 'NEG'].map((k) => ({ k, label: S.STOCK_STATUS[k].label, color: S.STOCK_STATUS[k].color, value: d.stCount[k] }));
    const unc = d.stCount.UNCLASSIFIED;
    const inv = `<div class="card nv1-ov" id="nv1-inv"><h3>Inventory Overview</h3>${now}<div class="nv1-stats">${stat('Total Stock Items', U.num(d.stockRows), 40, { st: 'ALL' }, 'nv1-inv-items')}${stat('Total Stock Value', U.rp(d.stockValue), 40, { st: 'ALL' }, 'nv1-inv-value')}</div>
      ${d.stockRows ? donut(stItems, U.num(d.stockRows), 'Stock Items', 40, 'st') : `<div class="nv1-state" id="nv1-inv-empty">${donut(stItems, 0, 'Stock Items', 40, 'st')}<p class="small muted">Belum ada data stok di gudang dalam filter ini.</p></div>`}
      ${unc ? `<p class="tiny warn-t">${unc} record belum diklasifikasi (Min/Max belum valid) — tidak dihitung sebagai Normal. <button class="link tiny" data-nav="40" data-q='${q({ st: 'UNCLASSIFIED' })}'>Lihat</button></p>` : ''}
      <p class="tiny muted">1 item = 1 kombinasi gudang × item (sama dengan baris NV-40). Nilai = on hand × harga rata-rata.</p></div>`;
    const acItems = ['GOOD', 'MAINT', 'DAMAGED', 'INACTIVE'].map((k) => ({ k, label: S.ASSET_COND[k].label, color: S.ASSET_COND[k].color, value: d.acCount[k] }));
    const ast = `<div class="card nv1-ov" id="nv1-ast"><h3>Asset Overview</h3>${now}<div class="nv1-stats">${stat('Total Assets', U.num(d.assetCount), 53, { cond: 'CURRENT' }, 'nv1-ast-count')}${stat('Net Book Value', U.rp(d.nbv), 53, { cond: 'CURRENT' }, 'nv1-ast-nbv')}</div>
      ${d.assetCount ? donut(acItems, U.num(d.assetCount), 'Assets', 53, 'cond') : `<div class="nv1-state" id="nv1-ast-empty">${donut(acItems, 0, 'Assets', 53, 'cond')}<p class="small muted">Belum ada aset dalam filter ini.</p></div>`}
      <p class="tiny muted">Aset disposed dan aset Registered (belum diterima / dikapitalisasi${d.regCount ? `, ${d.regCount} record` : ''}) tidak dihitung — lihat Pending Acquisition di NV-53. Prioritas: Inactive → Under Maintenance (WO berjalan) → Damaged (Rusak / Perlu perbaikan) → Good.</p></div>`;
    const top = d.ins.slice(0, 2);
    const ai = `<div class="card ai nv1-ai" id="nv1-ai"><div class="card-head"><h3>${ui.icon('ai', 16)} AI Insight – Ringkasan Prioritas</h3><span class="r"><span class="ai-tag">SIMULASI</span></span></div>
      ${top.length ? top.map((i) => `<button class="nv1-ins" data-k="${i.key}" data-nav="${i.nv}" data-q='${q(i.q)}'><span class="sev ${PSEV[i.prio]}" aria-hidden="true"></span><div style="min-width:0;text-align:left"><b class="small">${esc(i.label)} · ${U.num(i.count)} ${esc(i.unit)}</b><div class="tiny muted">${esc(i.desc)}</div><div class="tiny"><span class="badge ${i.cat === 'INV' ? 'info' : 'gold'}">${i.cat === 'INV' ? 'Inventory' : 'Asset'}</span> <span class="badge ${i.prio === 'URGENT' ? 'bad' : i.prio === 'HIGH' ? 'warn' : ''}">Priority ${HAWK.nv03Asset.PRIO[i.prio][0]}</span></div></div></button>`).join('') : `<p class="small muted nv1-state" id="nv1-ai-empty">Tidak ada insight prioritas untuk filter ini.</p>`}
      <div class="row" style="justify-content:space-between;margin-top:8px"><span class="tiny muted">${d.ins.length > 2 ? `+${d.ins.length - 2} insight lain · ` : ''}Kondisi terkini. AI hanya memberi informasi & rekomendasi.</span><button class="link small" data-nav="3" data-q='${q({ tab: 'INS' })}' id="nv1-ai-all">Lihat seluruh insight →</button></div></div>`;
    return `<div class="stack nv1">${hero}${filter}${cards}<div class="nv1-ovgrid">${inv}${ast}</div>${ai}</div>`;
  }

  HAWK.nv01Asset = { render, data };
  /* actions are dispatched through V[1].actions; merge without touching other roles */
  const V1 = HAWK.views[1];
  V1.actions = Object.assign(V1.actions || {}, {
    bu(el, ctx) {
      HAWK.setScope(el.value, 'ALL'); // Outlet yang tidak cocok otomatis kembali ke All Outlets
    },
    br(el, ctx) {
      const s = ctx.s;
      const bu = el.value === 'ALL' ? ctx.scope.bu : S.buOf(s, el.value) || ctx.scope.bu;
      HAWK.setScope(bu, el.value);
    },
    per(el, ctx) {
      ctx.L.per = el.value;
      ctx.rerender();
    },
    from(el, ctx) {
      ctx.L.from = el.value;
      ctx.rerender();
    },
    to(el, ctx) {
      ctx.L.to = el.value;
      ctx.rerender();
    },
    reset(el, ctx) {
      ctx.L.per = 'DAILY';
      ctx.L.from = '';
      ctx.L.to = '';
      HAWK.setScope('ALL', 'ALL');
    },
  });
})();

/* ======================================================================
   NP-HAWK-FINANCE-NV02-001 — NV-02 My Tasks & Approval Inbox untuk Inventory & Asset PIC (role ASSET).
   Hanya membaca tugas yang sudah ada (HAWK.tasks via vh.tasksScoped = basis kartu NV-01) — tanpa workflow,
   status, deadline atau prioritas baru. Role lain tetap memakai V[2] lama (kolom Nilai, ✓/✕ MRF/PO).
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;

  const TABS = { ALL: 'Semua', TASK: 'Tugas Saya', APPR: 'Approval' };
  const CAT = { ASET: 'Aset', PRODUK: 'Produk' };
  /* D2: Jenis Pekerjaan = jenis tugas yang benar-benar dihasilkan sistem untuk role ini */
  const JOB = {
    MT_APPROVAL: { cat: 'ASET', label: 'Review Maintenance Request' },
    WO_CREATE: { cat: 'ASET', label: 'Buat Work Order' },
    WO_START: { cat: 'ASET', label: 'Mulai Work Order' },
    WO_RESULT: { cat: 'ASET', label: 'Input Hasil Maintenance' },
    WO_VERIFY: { cat: 'ASET', label: 'Verifikasi Hasil Maintenance' },
    WO_COMPLETE: { cat: 'ASET', label: 'Selesaikan Work Order' },
    WO_COSTINFO: { cat: 'ASET', label: 'Lengkapi Info Biaya Maintenance' },
    MRF_REVISION: { cat: 'PRODUK', label: 'Revisi MRF' },
    OPNAME: { cat: 'PRODUK', label: 'Stock Opname' },
    DISC: { cat: 'PRODUK', label: 'Investigasi Selisih' },
    ADJ_POST: { cat: 'PRODUK', label: 'Posting Stock Adjustment' },
    ADJ_REV: { cat: 'PRODUK', label: 'Revisi Stock Adjustment' },
    AOPNAME: { cat: 'ASET', label: 'Asset Opname' },
    AOP_REVIEW: { cat: 'ASET', label: 'Review Temuan Asset Opname' },
    AADJ_APPLY: { cat: 'ASET', label: 'Apply Asset Adjustment' },
    ASSET_REV: { cat: 'ASET', label: 'Revisi Asset Transfer / Adjustment' },
    CAP_READY: { cat: 'ASET', label: 'Konfirmasi Ready for Use' },
    CAP_SUBMIT: { cat: 'ASET', label: 'Ajukan Kapitalisasi' },
    CAP_REV: { cat: 'ASET', label: 'Revisi Kapitalisasi' },
    DSP_VERIFY: { cat: 'ASET', label: 'Verifikasi Fisik Disposal' },
    DSP_CONFIRM: { cat: 'ASET', label: 'Konfirmasi Disposal Fisik' },
  };
  /* D1: status per tab = status existing (label dari ui.status) */
  const ST = { APPR: ['SUBMITTED', 'ASSESSMENT'], TASK: ['APPROVED', 'NO_APPROVAL', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_VERIFICATION', 'READY', 'COST_RETURNED', 'OPEN', 'WAITING_PARTS', 'REVISION', 'PLANNED', 'COUNTING', 'SUBMITTED', 'INVESTIGATION', 'ADJUSTMENT', 'RETURNED', 'RECEIVED', 'REGISTERED'] };
  ST.ALL = U.uniq([...ST.APPR, ...ST.TASK]);
  /* D3: HIGH → High, MEDIUM/LOW → Normal; Urgent tidak punya sumber; tanpa prioritas = null (bukan Normal) */
  const PRIO = { URGENT: 'Urgent', HIGH: 'High', NORMAL: 'Normal' };
  const mapPrio = (p) => (p === 'HIGH' ? 'HIGH' : p === 'MEDIUM' || p === 'LOW' ? 'NORMAL' : null);
  /* D4 + S1 (Readiness K6): due date = Request Date + SLA (jam kalender) per jenis pekerjaan yang diisi Owner; tanpa SLA → "No Due Date" (tidak ada angka karangan) */
  const DUE = { ONTRACK: 'On Track', TODAY: 'Due Today', OVERDUE: 'Overdue', NONE: 'No Due Date' };
  const dueStatus = (due, today) => { const d = due ? String(due).slice(0, 10) : ''; return !d ? 'NONE' : d < today ? 'OVERDUE' : d === today ? 'TODAY' : 'ONTRACK'; };
  /* D6: Urgent > Overdue > Due Today > High > Normal > tanpa prioritas; dalam level sama Request Date terlama dulu */
  const rank = (r) => (r.prio === 'URGENT' ? 0 : r.dueSt === 'OVERDUE' ? 1 : r.dueSt === 'TODAY' ? 2 : r.prio === 'HIGH' ? 3 : r.prio === 'NORMAL' ? 4 : 5);
  const PAGE_SIZES = [10, 25, 50];

  function rows(ctx) {
    const { s } = ctx;
    const today = s.meta.demoDate;
    return HAWK.vh.tasksScoped(ctx).map((t) => {
      let job = null, date = null, by = null, prio = null, title = t.title, sub = t.unit, q = { id: t.ref };
      if (t.type === 'MAINTENANCE') {
        const m = s.maintenance.find((x) => x.id === t.ref) || {};
        job = t.kind === 'approval' ? 'MT_APPROVAL' : 'WO_CREATE';
        date = m.date; by = m.reporter; prio = mapPrio(m.priority);
        title = t.kind === 'approval' ? m.issue || t.title : `Buat work order — ${m.issue || ''}`;
        sub = (S.asset(s, m.asset) || {}).name || m.area || t.unit;
        q = { tab: 'REQ', id: t.ref, r: String(Date.now()) }; // NV-55 Asset Maintenance Center
      } else if (t.type === 'WO') {
        const w = s.workOrders.find((x) => x.id === t.ref) || {};
        const m = s.maintenance.find((x) => x.id === w.mt) || {};
        const created = (w.history || []).find((h) => h.action === 'CREATE');
        /* NV55-001 D19: jenis pekerjaan mengikuti tahap WO yang menunggu Asset PIC */
        job = t.status === 'COST_RETURNED' ? 'WO_COSTINFO' : w.status === 'ASSIGNED' ? 'WO_START' : ['IN_PROGRESS', 'WAITING_PARTS'].includes(w.status) ? 'WO_RESULT' : w.status === 'PENDING_VERIFICATION' ? 'WO_VERIFY' : 'WO_COMPLETE';
        date = (created && created.ts) || m.date; by = m.reporter; prio = mapPrio(m.priority); // D5
        title = `${t.title} — ${m.issue || w.notes || ''}`;
        sub = t.unit;
        q = { tab: 'WO', id: t.ref, r: String(Date.now()) };
      } else if (t.type === 'OPNAME' && t.nv === 46) { // NV-46 Inventory Accuracy Center
        const o = (s.opnames || []).find((x) => x.id === t.ref) || {};
        job = t.kind === 'investigation' ? 'DISC' : 'OPNAME';
        date = o.createdAt || o.date; by = o.createdBy;
        q = t.kind === 'investigation' ? { tab: 'DISC', id: t.ref, r: String(Date.now()) } : { tab: 'SO', id: t.ref, r: String(Date.now()) };
      } else if (t.type === 'ADJUSTMENT' && t.nv === 46) {
        const a = (s.adjustments || []).find((x) => x.id === t.ref) || {};
        job = t.kind === 'revision' ? 'ADJ_REV' : 'ADJ_POST';
        date = a.createdAt; by = a.createdBy;
        q = { tab: 'ADJ', id: t.ref, r: String(Date.now()) };
      } else if (t.nv === 53) { // NV-53 Asset Control Center
        const doc = (t.type === 'ASSET OPNAME' ? s.assetOpnames : t.type === 'ASSET TRANSFER' ? s.assetTransfers : s.assetAdjustments) || [];
        const d = doc.find((x) => x.id === t.ref) || {};
        job = t.kind === 'aopinv' ? 'AOP_REVIEW' : t.kind === 'aopname' ? 'AOPNAME' : t.kind === 'aapply' ? 'AADJ_APPLY' : 'ASSET_REV';
        date = d.createdAt || d.date; by = d.createdBy;
        q = { tab: t.type === 'ASSET OPNAME' ? 'AOP' : t.type === 'ASSET TRANSFER' ? 'ATR' : 'AADJ', id: t.ref, r: String(Date.now()) };
      } else if (t.nv === 56) { // NV-56 Asset Financial Center
        const d = (t.type === 'DISPOSAL' ? s.disposals : s.capitalizations || []).find((x) => x.id === t.ref) || S.asset(s, t.ref) || {};
        job = { capready: 'CAP_READY', capsubmit: 'CAP_SUBMIT', caprevision: 'CAP_REV', dspverify: 'DSP_VERIFY', dspconfirm: 'DSP_CONFIRM' }[t.kind] || null;
        date = d.submittedAt || d.createdAt || d.completedAt || null; by = d.submittedBy || d.requestedBy || d.createdBy || null;
        q = { ...(t.q || {}), r: String(Date.now()) };
      } else if (t.type === 'MRF' && t.kind === 'revision') {
        const m = s.mrfs.find((x) => x.id === t.ref) || {};
        job = 'MRF_REVISION';
        date = m.date; by = m.requester;
        title = t.title;
        sub = m.memo || t.unit;
      }
      const org = t.org || (t.type === 'MRF' ? (s.mrfs.find((x) => x.id === t.ref) || {}).branch : null);
      const o = S.org(s, org) || {};
      const bu = org ? S.buOf(s, org) : null;
      const due = job ? S.slaDue(s, job, date) : null;
      return {
        t, ref: t.ref, nv: t.nv, q, kind: t.kind, appr: t.kind === 'approval',
        job: job || 'OTHER:' + t.type, jobLabel: job ? JOB[job].label : t.type, cat: job ? JOB[job].cat : 'LAIN',
        date, day: date ? String(date).slice(0, 10) : '', by, prio, due, dueSt: dueStatus(due, today),
        bu, buName: bu ? S.orgName(s, bu) : '—', outlet: o.type === 'BRANCH' ? o.id : null, outletName: o.type === 'BRANCH' ? o.name : '—',
        title, sub, status: t.status,
      };
    });
  }

  function render(ctx) {
    const { s, user, L } = ctx;
    /* dari kartu NV-01 (nonce r baru): buang filter lama, buka tab sesuai kartu (D12) */
    if (ctx.q.r && ctx.q.r !== L._r) {
      Object.keys(L).forEach((k) => delete L[k]);
      L._r = ctx.q.r;
      L.tab = ctx.q.kind === 'approval' ? 'APPR' : ctx.q.kind === 'task' ? 'TASK' : 'ALL';
    }
    if (!TABS[L.tab]) L.tab = ctx.q.kind === 'approval' ? 'APPR' : ctx.q.kind === 'task' ? 'TASK' : 'ALL';
    let all;
    try {
      all = rows(ctx);
    } catch (e) {
      return `<div class="card nv2-state" id="nv2-error">${ui.icon('alert', 18)} <b>Daftar tugas gagal dimuat.</b><p class="small muted">${esc(e.message)} — coba muat ulang.</p></div>`;
    }
    const tabRows = { ALL: all, APPR: all.filter((r) => r.appr), TASK: all.filter((r) => !r.appr) };
    const tab = L.tab;
    if (L._tab !== tab) { L._tab = tab; L.pg = 1; }
    const stOpts = ST[tab];
    if (L.st && !stOpts.includes(L.st)) L.st = '';
    if (L.job && (!L.cat || !(JOB[L.job] && JOB[L.job].cat === L.cat))) L.job = '';
    /* BU / Outlet: pilihan hanya di dalam scope user & topbar (D13) */
    const myBus = S.bus(s).filter((b) => (user.scope || []).includes(b.id) && ctx.inScope(b.id));
    if (L.bu && !myBus.some((b) => b.id === L.bu)) L.bu = '';
    const outlets = s.org.filter((o) => o.type === 'BRANCH' && o.status === 'ACTIVE' && ctx.inScope(o.id) && myBus.some((b) => b.id === S.buOf(s, o.id)) && (!L.bu || S.buOf(s, o.id) === L.bu));
    if (L.br && !outlets.some((o) => o.id === L.br)) L.br = '';
    const dateErr = L.from && L.to && L.from > L.to ? 'Start Date tidak boleh setelah End Date.' : '';
    const qs = String(L.q || '').trim().toLowerCase();
    const list = tabRows[tab]
      .filter((r) => !L.bu || r.bu === L.bu)
      .filter((r) => !L.br || r.outlet === L.br)
      .filter((r) => !L.cat || r.cat === L.cat)
      .filter((r) => !L.job || r.job === L.job)
      .filter((r) => !L.st || r.status === L.st)
      .filter((r) => !L.pr || r.prio === L.pr)
      .filter((r) => dateErr || ((!L.from || (r.day && r.day >= L.from)) && (!L.to || (r.day && r.day <= L.to))))
      .filter((r) => !L.due || r.dueSt === L.due)
      .filter((r) => !qs || [r.ref, r.title, r.sub, r.jobLabel, S.userName(s, r.by), r.outletName, r.buName].join(' ').toLowerCase().includes(qs))
      .sort((a, b) => rank(a) - rank(b) || String(a.date || '9').localeCompare(String(b.date || '9')) || a.ref.localeCompare(b.ref));
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(list.length / ps));
    const pg = Math.min(Math.max(1, +L.pg || 1), pages);
    L.pg = pg;
    const page = list.slice((pg - 1) * ps, pg * ps);
    const active = ['bu', 'br', 'cat', 'job', 'st', 'pr', 'from', 'to', 'due', 'q'].some((k) => L[k]);
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === (cur || '') ? 'selected' : ''}>${esc(l)}</option>`;
    const sel = (id, ch, label, all, items, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="${ch}">${opt('', all, cur)}${items.map(([v, l]) => opt(v, l, cur)).join('')}</select></div>`;
    const slaN = S.SLA_JOBS.filter((k) => S.slaHours(s, k) !== null).length;
    const jobs = Object.entries(JOB).filter(([, j]) => !L.cat || j.cat === L.cat).map(([k, j]) => [k, j.label]);
    const filter = `<div class="card nv2-filter" id="nv2-filter"><div class="nv2-search"><input class="inp" id="nv2-q" type="search" value="${esc(L.q || '')}" placeholder="Cari referensi, permintaan, aset, peminta…" aria-label="Cari tugas" data-ch="q"><button class="btn sm ghost" data-a="reset" id="nv2-reset">↺ Reset Filter</button></div>
      <div class="nv2-fgrid">
      ${sel('nv2-bu', 'bu', 'Business Unit', 'All Business Units', myBus.map((b) => [b.id, b.name]), L.bu)}
      ${sel('nv2-br', 'br', 'Outlet', 'All Outlets', outlets.map((o) => [o.id, o.name]), L.br)}
      ${sel('nv2-cat', 'cat', 'Kategori Produk / Aset', 'Semua Kategori', Object.entries(CAT), L.cat)}
      ${sel('nv2-job', 'job', 'Jenis Pekerjaan', 'Semua Jenis', jobs, L.job)}
      ${sel('nv2-st', 'st', 'Status', 'Semua Status', stOpts.map((k) => [k, ui.statusLabel(k)]), L.st)}
      ${sel('nv2-pr', 'pr', 'Priority', 'Semua Priority', Object.entries(PRIO), L.pr)}
      <div class="field"><label for="nv2-from">Start Date</label><input class="inp" type="date" id="nv2-from" value="${esc(L.from || '')}" data-ch="from" aria-describedby="nv2-date-hint"></div>
      <div class="field"><label for="nv2-to">End Date</label><input class="inp" type="date" id="nv2-to" value="${esc(L.to || '')}" data-ch="to"></div>
      ${sel('nv2-due', 'due', 'Due Date Status', 'Semua Due Date', Object.entries(DUE), L.due)}
      </div><p class="tiny muted" id="nv2-date-hint" style="margin:6px 0 0">Tanggal = Request Date${L.from || L.to ? '' : ' · All Dates'}. ${slaN ? `Due date = Request Date + SLA (jam kalender) untuk ${slaN} jenis pekerjaan yang sudah diisi Owner; jenis lain No Due Date.` : 'SLA belum diisi Owner — semua tugas berstatus No Due Date.'}${ctx.can('sla.set') ? ' <button class="btn sm ghost" data-a="slaCfg" id="nv2-sla">Konfigurasi SLA</button>' : ''}</p>
      ${dateErr ? `<p class="tiny bad-t" id="nv2-date-err" role="alert" style="margin:4px 0 0">${dateErr}</p>` : ''}</div>`;
    const prioB = (p) => (p ? `<span class="badge ${p === 'URGENT' ? 'bad' : p === 'HIGH' ? 'warn' : ''} nv2-prio" data-p="${p}">${PRIO[p]}</span>` : '<span class="muted nv2-prio" data-p="">—</span>');
    const dueB = (r) => (r.due ? `${U.date(r.due)}<div class="tiny"><span class="badge ${r.dueSt === 'OVERDUE' ? 'bad' : r.dueSt === 'TODAY' ? 'warn' : 'ok'}">${DUE[r.dueSt]}</span></div>` : `<span class="tiny muted nv2-due" data-d="${r.dueSt}">${DUE.NONE}</span>`);
    const table = ui.table(
      [
        { h: 'No', f: (r, i) => (pg - 1) * ps + i + 1 },
        { h: 'Request Date', f: (r) => (r.date ? `<span class="nowrap">${U.date(r.date)}</span><div class="tiny muted">${String(r.date).slice(11, 16)}</div>` : '—') },
        { h: 'Kategori', f: (r) => `<span class="badge ${r.cat === 'ASET' ? 'gold' : 'info'}">${esc(CAT[r.cat] || 'Lainnya')}</span>` },
        { h: 'Jenis Pekerjaan', f: (r) => esc(r.jobLabel) },
        { h: 'Referensi', f: (r) => ui.id(r.ref) },
        { h: 'BU', f: (r) => esc(r.buName) },
        { h: 'Outlet', f: (r) => esc(r.outletName) },
        { h: 'Permintaan / Tugas', f: (r) => `<div class="nv2-title" title="${esc(r.title)}"><b class="small">${esc(r.title)}</b>${r.sub ? `<div class="tiny muted">${esc(r.sub)}</div>` : ''}</div>` },
        { h: 'Requested By', f: (r) => esc(r.by ? S.userName(s, r.by) : '—') },
        { h: 'Due Date', f: (r) => dueB(r) },
        { h: 'Priority', f: (r) => prioB(r.prio) },
        { h: 'Status', f: (r) => ui.status(r.status) },
        { h: 'Aksi', f: (r) => `<button class="btn sm ${r.appr ? '' : 'ghost'} nv2-open" data-nav="${r.nv}" data-q='${esc(JSON.stringify({ ...r.q, from: 2 }))}'>${r.appr ? 'Review' : 'Buka'}</button>` },
      ],
      page,
      {
        rowCls: (r) => 'nv2-row' + (r.prio === 'HIGH' || r.prio === 'URGENT' ? ' nv2-hi' : ''),
        rowAttr: (r) => `data-ref="${esc(r.ref)}" data-date="${esc(r.date || '')}"`,
        empty: tabRows[tab].length ? 'Tidak ada tugas yang cocok dengan filter. <button class="link" data-a="reset">Reset filter</button>' : tab === 'APPR' ? 'Tidak ada dokumen yang menunggu persetujuan Anda.' : tab === 'TASK' ? 'Tidak ada tugas aktif untuk Anda.' : 'Inbox kosong — tidak ada tugas atau approval aktif.',
      }
    );
    const pager = `<div class="row nv2-pager" id="nv2-pager"><span class="tiny muted" id="nv2-count">${list.length ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + page.length} dari ${list.length}` : '0 tugas'}${active ? ` · difilter dari ${tabRows[tab].length}` : ''}</span>
      <span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv2-ps">Baris</label><select class="inp sm" id="nv2-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === ps ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny" id="nv2-page">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>`;
    return `<div class="stack nv2">${filter}<div class="card" id="nv2-list">${ui.tabs('tab', Object.entries(TABS).map(([k, l]) => [k, l, tabRows[k].length]), tab)}
      <div style="margin-top:10px">${table}</div>${pager}
      <p class="tiny muted" style="margin:10px 0 0">Hanya tugas aktif. Keputusan approval dilakukan di dokumen sumber (Review). Urutan: Urgent › Overdue › Due Today › High › Normal, lalu Request Date terlama. Riwayat tugas yang sudah selesai ada di <button class="link tiny" data-nav="3" id="nv2-history">Aktivitas Saya (NV-03)</button>.</p></div></div>`;
  }

  /* S1: tabel SLA — diisi Owner (jam kalender per jenis pekerjaan). Kosong = No Due Date. */
  function slaModal(ctx) {
    const { s } = ctx;
    const rowsH = S.SLA_JOBS.map((k) => { const c = (s.slaConfig || {})[k]; return `<tr class="nv2-slar" data-job="${k}"><td><span class="badge ${JOB[k].cat === 'ASET' ? 'gold' : 'info'}">${esc(CAT[JOB[k].cat])}</span></td><td>${esc(JOB[k].label)}</td><td><input class="inp sm nv2-slah" type="number" min="1" max="720" step="1" id="nv2-sla-${k}" value="${c ? c.hours : ''}" placeholder="—" style="width:90px"></td><td class="tiny muted">${c ? `${esc(S.userName(s, c.by))} · ${esc(U.datetime(c.at))}` : 'No Due Date'}</td></tr>`; }).join('');
    const body = `<div id="nv2-slaform"><p class="small">Isi target penyelesaian (jam kalender sejak Request Date) per jenis pekerjaan. Kosongkan untuk <b>No Due Date</b>. Sistem tidak mengisi angka default.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Kategori</th><th>Jenis Pekerjaan</th><th>SLA (jam)</th><th>Terakhir diubah</th></tr></thead><tbody>${rowsH}</tbody></table></div>
      <p class="tiny muted">Jam kalender (belum memperhitungkan hari/jam kerja — kalender kerja belum disetujui). Riwayat perubahan tercatat di audit (SLA_SET).</p></div>`;
    ui.openModal('Konfigurasi SLA — Inbox Inventory & Asset PIC', body, `<button class="btn ghost" data-close-modal>Batal</button><button class="btn" data-a="slaSave" id="nv2-sla-save">Simpan SLA</button>`);
  }
  HAWK.nv02Asset = { render, rows, slaModal, JOB };
  const V2 = HAWK.views[2];
  const set = (k) => (el, ctx) => {
    ctx.L[k] = el.value;
    ctx.L.pg = 1;
    ctx.rerender();
  };
  V2.actions = Object.assign(V2.actions || {}, {
    bu(el, ctx) {
      ctx.L.bu = el.value;
      ctx.L.br = '';
      ctx.L.pg = 1;
      ctx.rerender();
    },
    br: set('br'),
    cat(el, ctx) {
      ctx.L.cat = el.value;
      ctx.L.job = '';
      ctx.L.pg = 1;
      ctx.rerender();
    },
    job: set('job'), st: set('st'), pr: set('pr'), from: set('from'), to: set('to'), due: set('due'), q: set('q'), ps: set('ps'),
    pg(el, ctx) {
      ctx.L.pg = +el.dataset.v || 1;
      ctx.rerender();
    },
    slaCfg(el, ctx) { slaModal(ctx); },
    slaSave(el, ctx) {
      const { s } = ctx;
      const ch = S.SLA_JOBS.map((k) => { const e = document.getElementById('nv2-sla-' + k); const v = e ? String(e.value).trim() : ''; return [k, v === '' ? null : +v]; }).filter(([k, v]) => v !== S.slaHours(s, k));
      if (!ch.length) return ui.toast('Tidak ada perubahan SLA', 'warn');
      let n = 0;
      for (const [job, hours] of ch) {
        const r = HAWK.api.call('sla.set', { job, hours }, ctx.user);
        if (!r.ok) return ui.toast(`${JOB[job].label}: ${r.error.message}`, 'bad');
        n++;
      }
      ui.closeModal();
      ui.toast(`${n} SLA diperbarui`, 'ok');
      ctx.rerender();
    },
    reset(el, ctx) {
      ['bu', 'br', 'cat', 'job', 'st', 'pr', 'from', 'to', 'due', 'q'].forEach((k) => delete ctx.L[k]);
      ctx.L.pg = 1;
      ctx.rerender();
    },
  });
})();

/* ======================================================================
   NP-HAWK-FINANCE-NV03-001 — NV-03 Notifications & Activity Center untuk Inventory & Asset PIC (role ASSET).
   Tiga tab: Notifikasi (read status per user), AI Insight (kondisi terkini per tipe, sumber = selector NV-01/NV-40/NV-53),
   Aktivitas Saya (audit trail milik user, read-only). Tanpa approve/reject, tanpa transaksi, tanpa data simulasi baru.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;
  let nonce = '0';
  const qj = (o) => esc(JSON.stringify(o.r === undefined ? { ...o, r: nonce } : o));

  const TABS = { NOTIF: ['Notifikasi', 'bell'], INS: ['AI Insight', 'ai'], ACT: ['Aktivitas Saya', 'clock'] };
  const CAT = { PRODUK: 'Produk', ASET: 'Aset', SISTEM: 'Sistem' };
  const NTYPE = { PENUGASAN: 'Penugasan', APPROVAL: 'Approval', TRANSAKSI: 'Transaksi', STATUS: 'Perubahan Status', REMINDER: 'Reminder Maintenance' }; // D3: hanya jenis yang punya sumber
  const ICAT = { INV: 'Inventory', AST: 'Asset' };
  const PRIO = { URGENT: ['Urgent', 'bad', '!!'], HIGH: ['High', 'warn', '!'], NORMAL: ['Normal', '', '•'] };
  const PRANK = { URGENT: 0, HIGH: 1, NORMAL: 2 };
  /* D6: 1 insight = 1 tipe kondisi aktif; prioritas per tipe disetujui Owner 2026-12-10 */
  const ITYPE = {
    NEG: { cat: 'INV', label: 'Negative Stock', prio: 'URGENT', unit: 'item-lokasi', desc: 'Saldo stok di bawah nol', rec: 'Telusuri mutasi & dokumen stok terkait di Stock Balance, lalu koreksi lewat prosedur penyesuaian yang berlaku.', nv: 40, q: { st: 'NEG' } },
    OUT: { cat: 'INV', label: 'Out of Stock', prio: 'HIGH', unit: 'item-lokasi', desc: 'Saldo stok = 0', rec: 'Pastikan kebutuhan layanan; ajukan MRF replenishment atau transfer antar gudang sesuai prosedur.', nv: 40, q: { st: 'OUT' } },
    LOW: { cat: 'INV', label: 'Low Stock', prio: 'NORMAL', unit: 'item-lokasi', desc: 'Saldo positif ≤ stok minimum', rec: 'Tinjau kebutuhan pemakaian; rencanakan replenishment sampai stok maksimum melalui MRF / transfer.', nv: 40, q: { st: 'LOW' } },
    OVER: { cat: 'INV', label: 'Overstock', prio: 'NORMAL', unit: 'item-lokasi', desc: 'Saldo di atas stok maksimum', rec: 'Tahan pembelian item ini; pertimbangkan transfer ke gudang yang kekurangan.', nv: 40, q: { st: 'OVER' } },
    OSO: { cat: 'INV', label: 'Overdue Stock Opname', prio: 'HIGH', unit: 'dokumen', desc: 'Stock opname belum final melewati deadline', rec: 'Selesaikan hitung & review opname di NV-46; konfirmasi kendala ke Outlet / Gudang.', nv: 46, q: { status: 'open' } },
    NEX: { cat: 'INV', label: 'Near Expiry', prio: 'NORMAL', unit: 'penerimaan', desc: 'Penerimaan (GRN) dengan tanggal kedaluwarsa ≤ batas hari dan stok item di gudang masih ada — indikatif, tanpa lot', rec: 'Prioritaskan pemakaian (FEFO) atau transfer; cek fisik sisa batch sebelum kedaluwarsa.', nv: 40, q: { tab: 'MOV' } },
    OPV: { cat: 'INV', label: 'Stock Opname Variance', prio: 'NORMAL', unit: 'baris selisih', desc: 'Selisih hitung fisik vs sistem pada opname yang menunggu persetujuan (belum disesuaikan)', rec: 'Periksa penjelasan selisih pada dokumen opname sebelum penyesuaian disetujui Finance / BU Manager.', nv: 46, q: { status: 'open' } },
    SVO: { cat: 'AST', label: 'Overdue Maintenance', prio: 'HIGH', unit: 'aset', desc: 'Servis preventif melewati jadwal (servis terakhir + interval)', rec: 'Jadwalkan perbaikan/servis lewat request maintenance & work order (NV-55).', nv: 53, q: { svc: 'OVERDUE' } },
    SVU: { cat: 'AST', label: 'Upcoming Maintenance', prio: 'NORMAL', unit: 'aset', desc: 'Servis preventif jatuh tempo s/d akhir bulan berjalan', rec: 'Rencanakan jadwal servis dengan outlet agar tidak mengganggu layanan.', nv: 53, q: { svc: 'UPCOMING' } },
    DMG: { cat: 'AST', label: 'Damaged Asset', prio: 'HIGH', unit: 'aset', desc: 'Kondisi aset aktif tercatat Rusak / Perlu perbaikan', rec: 'Pastikan sudah ada request maintenance; bila belum, laporkan lewat NV-55.', nv: 53, q: { cond: 'DAMAGED' } },
    OAO: { cat: 'AST', label: 'Overdue Asset Opname', prio: 'HIGH', unit: 'dokumen', desc: 'Asset Opname belum selesai melewati deadline', rec: 'Selesaikan pemeriksaan & review di NV-53 Asset Opname.', nv: 53, q: { tab: 'AOP' } },
    AOV: { cat: 'AST', label: 'Asset Opname Variance', prio: 'HIGH', unit: 'aset', desc: 'Temuan Asset Opname (lokasi / qty / kondisi / belum terdaftar, termasuk Location Discrepancy dari scan barcode) yang belum diputuskan', rec: 'Review temuan di NV-53 Asset Opname; minta Reason & Evidence ke Outlet bila perlu.', nv: 53, q: { tab: 'AOP' } },
    INA: { cat: 'AST', label: 'Inactive Asset', prio: 'NORMAL', unit: 'aset', desc: 'Aset menunggu proses disposal (review Accounting, approval Finance Manager)', rec: 'Pantau keputusan disposal; aset tidak dipakai untuk layanan sampai diputuskan.', nv: 53, q: { cond: 'INACTIVE' } },
  };
  /* D10: tipe referensi yang belum punya data sumber — tidak ditampilkan sebagai kartu */
  const BLOCKED = []; // Readiness K4: ketiga tipe kini punya sumber (deadline opname, expiry GRN)
  /* D12: aksi riwayat = jenis pekerjaan NV-02 */
  const JOB = { MT_APPROVAL: ['ASET', 'Review Maintenance Request'], WO_CREATE: ['ASET', 'Buat Work Order'], WO_VERIFY: ['ASET', 'Verifikasi Hasil Maintenance'], WO_COMPLETE: ['ASET', 'Selesaikan Work Order'], MRF_REVISION: ['PRODUK', 'Revisi MRF'], AOPNAME: ['ASET', 'Asset Opname'], AADJ_APPLY: ['ASET', 'Apply Asset Adjustment'] };
  const AST = { APPROVED: ['Approved', 'ok'], REJECTED: ['Rejected', 'bad'], RETURNED: ['Returned', 'warn'], COMPLETED: ['Completed', 'ok'] };
  const PAGE_SIZES = [10, 25, 50];
  const TAB_KEYS = { NOTIF: ['n_cat', 'n_type', 'n_read', 'n_from', 'n_to'], INS: ['i_cat', 'i_type', 'i_pr'], ACT: ['a_cat', 'a_job', 'a_st', 'a_from', 'a_to'] };

  /* NP-HAWK-FINANCE-ROLE-VISIBILITY-001 J1: tindak lanjut insight (insight.act) tetap ada di NV-58; menu J disembunyikan untuk ASSET, jadi pintunya di sini */
  function fu58(ctx) {
    if (!HAWK.canSee(ctx.role, 58)) return '';
    const open = HAWK.vh.insightsFor(ctx).filter((i) => ['OPEN', 'ACKNOWLEDGE', 'ASSIGN'].includes(i.state.status)).length;
    return `<div class="card nv3-fu58" id="nv3-fu58" style="margin-top:10px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b class="small">Tindak lanjut insight AI</b><div class="tiny muted">Acknowledge, Assign, Done / Dismiss, bukti & riwayat tindakan · ${open} insight perlu tindakan</div></div><button class="btn sm ghost" data-nav="58" id="nv3-go58">Buka Tindak Lanjut Insight ›</button></div></div>`;
  }

  /* ---------- data ---------- */
  function insights(ctx) {
    const { s } = ctx;
    const whs = s.warehouses.filter((w) => ctx.inScope(w.org)).map((w) => w.id); // = NV-40 / NV-01
    const stock = s.stock.filter((x) => whs.includes(x.wh));
    const assets = s.assets.filter((a) => ctx.inScope(a.org)); // = NV-53 / NV-01
    const cnt = {};
    const add = (k, n) => (cnt[k] = (cnt[k] || 0) + n);
    stock.forEach((x) => { const st = S.stockStatus(x); if (ITYPE[st]) add(st, 1); });
    (s.opnames || []).filter((o) => o.status === 'SUBMITTED' && whs.includes(o.wh)).forEach((o) => add('OPV', o.lines.filter((l) => l.counted !== null && l.counted !== l.system).length));
    assets.forEach((a) => {
      const sv = S.serviceState(s, a);
      if (sv === 'OVERDUE') add('SVO', 1);
      if (sv === 'UPCOMING') add('SVU', 1);
      const c = S.assetCondition(s, a);
      if (c === 'DAMAGED') add('DMG', 1);
      if (a.status === 'PENDING_DISPOSAL') add('INA', 1);
    });
    const today = s.meta.demoDate;
    S.overdueOpnames(s, today).filter((o) => whs.includes(o.wh)).forEach(() => add('OSO', 1));
    S.nearExpiry(s, today).filter((r) => whs.includes(r.wh)).forEach(() => add('NEX', 1));
    S.overdueAssetOpnames(s, today).filter((o) => ctx.inScope(o.org)).forEach(() => add('OAO', 1));
    (s.assetOpnames || []).filter((o) => ['COUNTING', 'SUBMITTED', 'INVESTIGATION'].includes(o.status) && ctx.inScope(o.org)).forEach((o) => add('AOV', (o.status === 'INVESTIGATION' ? o.lines.filter((l) => l.disc && !['RESOLVED', 'FOLLOW_UP'].includes(l.disc.status)).length : 0) + S.scanOpen(o).length)); // NV-53 (+ NV53-ASSET-IDENTIFICATION-001: temuan scan Location Discrepancy / Transfer Exception masuk kategori AOV yang sama)
    const scopeTxt = `${ctx.scope.bu === 'ALL' ? 'All Business Units' : S.orgName(s, ctx.scope.bu)} · ${ctx.scope.branch === 'ALL' ? 'All Outlets' : S.orgName(s, ctx.scope.branch)}`;
    return Object.entries(ITYPE)
      .filter(([k]) => cnt[k] > 0)
      .map(([k, t]) => ({ key: k, ...t, count: cnt[k], scopeTxt }))
      .sort((a, b) => PRANK[a.prio] - PRANK[b.prio] || b.count - a.count);
  }

  function history(ctx) {
    const { s, user } = ctx;
    const out = [];
    s.audit.filter((a) => a.user === user.id).forEach((a) => {
      let job = null, st = null, src = null, mt = null;
      if (a.op === 'mt.review') { job = 'MT_APPROVAL'; st = a.detail === 'REJECTED' ? 'REJECTED' : a.detail === 'RETURNED' ? 'RETURNED' : 'APPROVED'; src = mt = s.maintenance.find((m) => m.id === a.ref); }
      else if (a.op === 'wo.verify') { job = 'WO_VERIFY'; st = a.detail === 'REWORK' ? 'RETURNED' : 'COMPLETED'; src = s.workOrders.find((w) => w.id === a.ref); mt = src && s.maintenance.find((m) => m.id === src.mt); }
      else if (a.op === 'wo.create') { job = 'WO_CREATE'; st = 'COMPLETED'; src = s.workOrders.find((w) => w.id === a.ref); mt = src && s.maintenance.find((m) => m.id === src.mt); }
      else if (a.op === 'wo.complete') { job = 'WO_COMPLETE'; st = 'COMPLETED'; src = s.workOrders.find((w) => w.id === a.ref); mt = src && s.maintenance.find((m) => m.id === src.mt); }
      else if (a.op === 'mrf.submitDraft') {
        src = s.mrfs.find((m) => m.id === a.ref);
        const wasRev = src && (src.history || []).some((h) => h.ts < a.ts && /REVISION/.test(h.action || ''));
        if (!wasRev) return;
        job = 'MRF_REVISION'; st = 'COMPLETED';
      }
      else if (['aop.review', 'aop.finalize'].includes(a.op)) { job = 'AOPNAME'; st = 'COMPLETED'; src = (s.assetOpnames || []).find((o) => o.id === a.ref); } // NV-53
      else if (a.op === 'aadj.apply') { job = 'AADJ_APPLY'; st = 'COMPLETED'; src = (s.assetAdjustments || []).find((o) => o.id === a.ref); }
      if (!job) return;
      if (job === 'AOPNAME' || job === 'AADJ_APPLY') {
        const org = src ? src.org : null; const o = S.org(s, org) || {}; const bu = org ? S.buOf(s, org) : null;
        out.push({ id: a.id, a, job, cat: 'ASET', jobLabel: JOB[job][1], ref: a.ref, st, notes: a.detail || '', reqDate: src && (src.createdAt || src.date), by: src && src.createdBy, title: job === 'AOPNAME' ? `Asset Opname ${a.op === 'aop.finalize' ? 'difinalisasi' : 'direview'}` : 'Asset Adjustment diterapkan', sub: src ? (job === 'AOPNAME' ? S.orgName(s, src.org) : (S.asset(s, src.asset) || {}).name || '') : '', ts: a.ts, actor: a.user, org, bu, buName: bu ? S.orgName(s, bu) : '—', outlet: o.type === 'BRANCH' ? o.id : null, outletName: o.type === 'BRANCH' ? o.name : '—', nav: { nv: 53, q: { tab: job === 'AOPNAME' ? 'AOP' : 'AADJ', id: a.ref, r: String(a.ts) } } });
        return;
      }
      const h = ((src && src.history) || []).concat((mt && mt !== src && mt.history) || []).find((x) => x.ts === a.ts && x.by === a.user && x.note && !/^WO\d/.test(x.note));
      let reqDate = null, by = null, title = '', sub = '';
      if (job === 'MRF_REVISION') { reqDate = src && src.date; by = src && src.requester; title = (src && src.memo) || ''; }
      else {
        reqDate = job === 'WO_COMPLETE' ? (((src && src.history) || []).find((x) => x.action === 'CREATE') || {}).ts || (mt && mt.date) : mt && mt.date;
        by = mt && mt.reporter; title = (mt && mt.issue) || ''; sub = (S.asset(s, (mt || src || {}).asset) || {}).name || (mt && mt.area) || '';
      }
      const org = HAWK.recordOrg(s, a.ref);
      const o = S.org(s, org) || {};
      const bu = org ? S.buOf(s, org) : null;
      out.push({
        id: a.id, a, job, cat: JOB[job][0], jobLabel: JOB[job][1], ref: a.ref, st, notes: h ? h.note : '',
        reqDate, by, title, sub, ts: a.ts, actor: a.user, org, bu, buName: bu ? S.orgName(s, bu) : '—', outlet: o.type === 'BRANCH' ? o.id : null, outletName: o.type === 'BRANCH' ? o.name : '—',
        nav: /^MT|^WO/.test(a.ref) ? { nv: 55, q: { id: a.ref, from: 3 } } : /^PR/.test(a.ref) ? { nv: 27, q: { id: a.ref } } : null,
      });
    });
    return out.sort((x, y) => String(y.ts).localeCompare(String(x.ts)) || y.id.localeCompare(x.id));
  }

  /* ---------- helpers ---------- */
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === (cur || '') ? 'selected' : ''}>${esc(l)}</option>`;
  const sel = (id, ch, label, all, items, cur) => `<div class="field"><label for="${id}">${label}</label><select class="inp" id="${id}" data-ch="${ch}">${opt('', all, cur)}${items.map(([v, l]) => opt(v, l, cur)).join('')}</select></div>`;
  const dateF = (id, ch, label, v) => `<div class="field"><label for="${id}">${label}</label><input class="inp" type="date" id="${id}" value="${esc(v || '')}" data-ch="${ch}"></div>`;
  const inDates = (iso, f, t) => { const d = String(iso || '').slice(0, 10); return (!f || (d && d >= f)) && (!t || (d && d <= t)); };
  const prioB = (p) => `<span class="badge ${PRIO[p][1]} nv3-prio" data-p="${p}"><span aria-hidden="true">${PRIO[p][2]}</span> ${PRIO[p][0]}</span>`;
  function pager(L, key, total) {
    const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
    const pages = Math.max(1, Math.ceil(total / ps));
    const pg = Math.min(Math.max(1, +L['pg_' + key] || 1), pages);
    L['pg_' + key] = pg;
    return { ps, pg, pages, from: (pg - 1) * ps, html: (shown) => `<div class="row nv2-pager nv3-pager" id="nv3-pager"><span class="tiny muted" id="nv3-count">${total ? `Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + shown} dari ${total}` : '0 data'}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv3-ps">Baris</label><select class="inp sm" id="nv3-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === ps ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny" id="nv3-page">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>` };
  }

  /* ---------- render ---------- */
  function render(ctx) {
    const { s, user, L } = ctx;
    nonce = String(Date.now());
    if (ctx.q.r && ctx.q.r !== L._r) { // datang dari NV-01 (Lihat seluruh insight): filter lama dibuang
      Object.keys(L).forEach((k) => delete L[k]);
      L._r = ctx.q.r;
    }
    if (ctx.q.tab && TABS[ctx.q.tab] && L._qt !== ctx.q.tab + ctx.q.r) { L._qt = ctx.q.tab + ctx.q.r; L.tab = ctx.q.tab; }
    if (!TABS[L.tab]) L.tab = 'NOTIF';
    if (L._tab !== L.tab) { // D15: filter khusus tab lain dibersihkan; BU/Outlet (scope) tetap
      if (L._tab) TAB_KEYS[L._tab].concat(['q_' + L._tab]).forEach((k) => delete L[k]);
      L._tab = L.tab;
    }
    const tab = L.tab;
    let ns, ins, hs;
    try {
      ns = HAWK.assetNotifications(s, user).filter((n) => !n.org || ctx.inScope(n.org));
      ins = insights(ctx);
      hs = history(ctx).filter((h) => !h.org || ctx.inScope(h.org));
    } catch (e) {
      return `<div class="card nv3-state" id="nv3-error">${ui.icon('alert', 18)} <b>Data Notifications & Activity Center gagal dimuat.</b><p class="small muted">${esc(e.message)} — coba muat ulang. Angka tidak ditampilkan sebagai 0.</p></div>`;
    }
    const isRead = (n) => !!s.notificationsRead[n.id + user.id];
    const unread = ns.filter((n) => !isRead(n)).length;
    /* BU / Outlet = scope global (sama dengan NV-01 & topbar) agar tujuan Lihat Detail membawa scope yang sama */
    const myBus = S.bus(s).filter((b) => (user.scope || []).includes(b.id));
    const bu = myBus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
    const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
    const br = outlets.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';
    const locF = `<div class="field"><label for="nv3-bu">Business Unit</label><select class="inp" id="nv3-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv3-br">Outlet</label><select class="inp" id="nv3-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
    const qv = String(L['q_' + tab] || '');
    const qs = qv.trim().toLowerCase();
    let fields = '', body = '', dateErr = '';
    if (tab === 'NOTIF') {
      if (L.n_from && L.n_to && L.n_from > L.n_to) dateErr = 'Start Date tidak boleh setelah End Date.';
      fields = `${locF}${sel('nv3-cat', 'n_cat', 'Kategori', 'Semua', Object.entries(CAT), L.n_cat)}${sel('nv3-type', 'n_type', 'Jenis Notifikasi', 'Semua Jenis', Object.entries(NTYPE), L.n_type)}${sel('nv3-read', 'n_read', 'Read Status', 'Semua', [['UNREAD', 'Belum dibaca'], ['READ', 'Sudah dibaca']], L.n_read)}${dateF('nv3-from', 'n_from', 'Start Date', L.n_from)}${dateF('nv3-to', 'n_to', 'End Date', L.n_to)}`;
      const list = ns.filter((n) => (!L.n_cat || n.cat === L.n_cat) && (!L.n_type || n.type === L.n_type) && (!L.n_read || (L.n_read === 'READ') === isRead(n)) && (dateErr || inDates(n.ts, L.n_from, L.n_to)) && (!qs || [n.title, n.text, n.ref].join(' ').toLowerCase().includes(qs)));
      const pgr = pager(L, 'NOTIF', list.length);
      const page = list.slice(pgr.from, pgr.from + pgr.ps);
      const exists = (ref) => !!S.findRecord(s, ref);
      const item = (n) => {
        const read = isRead(n);
        const o = S.org(s, n.org) || {};
        const b = n.org ? S.orgName(s, S.buOf(s, n.org)) : '';
        const ok = exists(n.ref);
        const go = n.src === 'reminder' ? `<button class="btn sm ghost nv3-go" data-a="open" data-id="${esc(n.id)}">Buka Jadwal ›</button>` : n.src === 'task' ? `<button class="btn sm ghost nv3-go" data-a="open" data-id="${esc(n.id)}">${n.type === 'APPROVAL' ? 'Buka Approval' : 'Buka Tugas'} ›</button>` : ok ? `<button class="btn sm ghost nv3-go" data-a="open" data-id="${esc(n.id)}">Lihat dokumen ›</button>` : '<span class="tiny muted nv3-na">Dokumen sumber tidak tersedia</span>';
        return `<div class="nv3-n ${read ? 'is-read' : 'is-unread'}" data-n="${esc(n.id)}" data-read="${read ? 1 : 0}"><span class="nv3-ic ${n.cat === 'ASET' ? 'ic-ast' : 'ic-prd'}" aria-hidden="true">${ui.icon(n.type === 'APPROVAL' ? 'check' : n.cat === 'ASET' ? 'wrench' : 'box', 16)}</span>
          <div class="nv3-nb"><div class="row" style="gap:6px;flex-wrap:wrap">${read ? '' : '<span class="nv3-dot" title="Belum dibaca"></span><span class="sr">Belum dibaca</span>'}<b class="small">${esc(n.title)}</b><span class="badge ${n.cat === 'ASET' ? 'gold' : 'info'}">${CAT[n.cat]}</span><span class="badge">${NTYPE[n.type]}</span>${read ? '<span class="tiny muted">✓ Dibaca</span>' : ''}</div>
          <div class="tiny muted">${esc(n.text)}</div><div class="tiny muted">${b ? esc(b) + (o.type === 'BRANCH' ? ' · ' + esc(o.name) : '') + ' · ' : ''}${n.ref ? `<span class="mono">${esc(n.ref)}</span> · ` : ''}${U.datetime(n.ts)}</div></div>
          <div class="nv3-na-col">${go}${read ? '' : `<button class="link tiny nv3-mark" data-a="read" data-id="${esc(n.id)}">Tandai dibaca</button>`}</div></div>`;
      };
      body = `<div class="row nv3-bulk"><span class="small muted">${unread} belum dibaca dari ${ns.length} notifikasi</span><button class="btn sm ghost" data-a="readAll" id="nv3-readall" ${unread ? '' : 'disabled'} title="Berlaku untuk semua notifikasi Anda yang belum dibaca, bukan hanya hasil filter">Tandai Semua Dibaca (${unread})</button></div>
        <div id="nv3-list">${page.length ? page.map(item).join('') : `<div class="empty nv3-empty">Tidak ada notifikasi yang sesuai.</div>`}</div>${pgr.html(page.length)}
        <p class="tiny muted" style="margin:8px 0 0">Status dibaca hanya untuk akun Anda dan tidak menyelesaikan tugas, approval, atau insight. "Tandai Semua Dibaca" berlaku untuk semua notifikasi Anda yang belum dibaca.</p>`;
    } else if (tab === 'INS') {
      const types = Object.entries(ITYPE).filter(([, t]) => !L.i_cat || t.cat === L.i_cat).map(([k, t]) => [k, t.label]);
      if (L.i_type && !types.some(([k]) => k === L.i_type)) L.i_type = '';
      fields = `${locF}${sel('nv3-icat', 'i_cat', 'Kategori', 'Semua', Object.entries(ICAT), L.i_cat)}${sel('nv3-itype', 'i_type', 'Jenis Insight', 'Semua Jenis', types, L.i_type)}${sel('nv3-ipr', 'i_pr', 'Priority', 'Semua', Object.entries(PRIO).map(([k, v]) => [k, v[0]]), L.i_pr)}`;
      const list = ins.filter((i) => (!L.i_cat || i.cat === L.i_cat) && (!L.i_type || i.key === L.i_type) && (!L.i_pr || i.prio === L.i_pr) && (!qs || [i.label, i.desc, i.rec, i.scopeTxt].join(' ').toLowerCase().includes(qs)));
      body = `<p class="tiny muted nv3-now" id="nv3-now">Kondisi terkini per ${U.date(s.meta.demoDate)} — bukan histori. 1 insight = 1 jenis kondisi aktif; angka di kartu = jumlah record terdampak.</p>
        <div class="nv3-cards" id="nv3-cards">${list.length ? list.map((i) => `<div class="card nv3-ic-card p-${i.prio}" data-k="${i.key}"><div class="row" style="justify-content:space-between;gap:8px"><b>${esc(i.label)}</b>${prioB(i.prio)}</div>
          <div class="row" style="gap:6px;margin:4px 0"><span class="badge ${i.cat === 'INV' ? 'info' : 'gold'}">${ICAT[i.cat]}</span><span class="tiny muted">${esc(i.scopeTxt)}</span></div>
          <div class="nv3-cnt"><b class="nv3-num">${U.num(i.count)}</b> <span class="small muted">${esc(i.unit)} terdampak</span></div>
          <p class="small" style="margin:4px 0">${esc(i.desc)}.</p><p class="small muted" style="margin:0"><span class="kind k-rec">Rekomendasi</span> ${esc(i.rec)}</p>
          <div style="margin-top:8px"><button class="btn sm ghost nv3-detail" data-nav="${i.nv}" data-q='${qj(i.q)}'>Lihat Detail ›</button></div></div>`).join('') : `<div class="card"><div class="empty nv3-empty">Tidak ada insight aktif yang sesuai.</div></div>`}</div>
        <p class="tiny muted" id="nv3-blocked" style="margin:8px 0 0">${BLOCKED.length ? `Belum tersedia (data sumber tidak ada): ${BLOCKED.map(esc).join(' · ')}. ` : `Overdue opname dihitung dari deadline dokumen (opname tanpa deadline tidak dihitung); Near Expiry ≤ ${S.nearExpiryDays(ctx.s)} hari dari tanggal kedaluwarsa per penerimaan, indikatif (tanpa lot). `} AI hanya memberi informasi & rekomendasi — tidak membuat transaksi atau approval.</p>${fu58(ctx)}`;
    } else {
      const slaN = S.SLA_JOBS.filter((k) => S.slaHours(s, k) !== null).length;
    const jobs = Object.entries(JOB).filter(([, j]) => !L.a_cat || j[0] === L.a_cat).map(([k, j]) => [k, j[1]]);
      if (L.a_job && !jobs.some(([k]) => k === L.a_job)) L.a_job = '';
      if (L.a_from && L.a_to && L.a_from > L.a_to) dateErr = 'Start Date tidak boleh setelah End Date.';
      fields = `${locF}${sel('nv3-acat', 'a_cat', 'Kategori', 'Semua', [['PRODUK', 'Produk'], ['ASET', 'Aset']], L.a_cat)}${sel('nv3-ajob', 'a_job', 'Jenis Pekerjaan', 'Semua Jenis', jobs, L.a_job)}${sel('nv3-ast', 'a_st', 'Status Tindakan', 'Semua', Object.entries(AST).map(([k, v]) => [k, v[0]]), L.a_st)}${dateF('nv3-afrom', 'a_from', 'Start Date', L.a_from)}${dateF('nv3-ato', 'a_to', 'End Date', L.a_to)}`;
      const list = hs.filter((h) => (!L.a_cat || h.cat === L.a_cat) && (!L.a_job || h.job === L.a_job) && (!L.a_st || h.st === L.a_st) && (dateErr || inDates(h.ts, L.a_from, L.a_to)) && (!qs || [h.ref, h.jobLabel, h.title, h.sub, h.notes].join(' ').toLowerCase().includes(qs)));
      const pgr = pager(L, 'ACT', list.length);
      const page = list.slice(pgr.from, pgr.from + pgr.ps);
      const refB = (h) => (h.nav ? `<button class="link mono small nv3-ref" data-nav="${h.nav.nv}" data-q='${esc(JSON.stringify(h.nav.q))}'>${esc(h.ref)}</button>` : ui.id(h.ref));
      body = `<div class="nv2 nv3-hist">${ui.table(
        [
          { h: 'No', f: (h, i) => pgr.from + i + 1 },
          { h: 'Request Date', f: (h) => (h.reqDate ? `<span class="nowrap">${U.date(h.reqDate)}</span>${String(h.reqDate).length > 10 ? `<div class="tiny muted">${String(h.reqDate).slice(11, 16)}</div>` : ''}` : '<span class="muted">—</span>') },
          { h: 'Kategori', f: (h) => `<span class="badge ${h.cat === 'ASET' ? 'gold' : 'info'}">${CAT[h.cat]}</span>` },
          { h: 'Jenis', f: (h) => esc(h.jobLabel) },
          { h: 'Referensi', f: refB },
          { h: 'Business Unit', f: (h) => esc(h.buName) },
          { h: 'Outlet', f: (h) => esc(h.outletName) },
          { h: 'Permintaan / Tugas', f: (h) => `<div class="nv2-title"><b class="small">${esc(h.title || '—')}</b>${h.sub ? `<div class="tiny muted">${esc(h.sub)}</div>` : ''}</div>` },
          { h: 'Requested By', f: (h) => esc(h.by ? S.userName(s, h.by) : '—') },
          { h: 'Due Date', f: () => '<span class="muted" title="Due date belum tersedia di sumber data">—</span>' },
          { h: 'Action Date', f: (h) => `<span class="nowrap">${U.date(h.ts)}</span><div class="tiny muted">${String(h.ts).slice(11, 16)}</div>` },
          { h: 'Action By', f: (h) => esc(S.userName(s, h.actor)) },
          { h: 'Status', f: (h) => `<span class="badge ${AST[h.st][1]} nv3-ast" data-st="${h.st}">${AST[h.st][0]}</span>` },
          { h: 'Notes', f: (h) => (h.notes ? `<span class="small">${esc(h.notes)}</span>` : '<span class="muted">—</span>') },
          { h: 'Aksi', f: (h) => `<button class="btn sm ghost nv3-hdetail" data-a="hist" data-id="${h.id}">Lihat Detail</button>` },
        ],
        page,
        { rowCls: () => 'nv3-hrow', rowAttr: (h) => `data-au="${h.id}" data-ref="${esc(h.ref)}"`, empty: 'Tidak ada riwayat tindakan yang sesuai.' }
      )}</div>${pgr.html(page.length)}<p class="tiny muted" style="margin:8px 0 0">Riwayat read-only dari audit trail: tindakan Anda pada jenis pekerjaan NV-02 (Approval Maintenance, Buat/Selesaikan Work Order, Revisi MRF). Status = hasil tindakan saat itu, bukan status dokumen sekarang. Returned/Cancelled tidak tersedia untuk role ini.</p>`;
    }
    const counter = (k) => (k === 'NOTIF' ? `<span class="c" aria-label="${unread} belum dibaca">${unread}</span>` : k === 'INS' ? `<span class="c" aria-label="${ins.length} insight aktif">${ins.length}</span>` : '');
    const tabs = `<div class="tabs nv3-tabs" role="tablist">${Object.entries(TABS).map(([k, [l, ic]]) => `<button class="tab ${k === tab ? 'on' : ''}" role="tab" aria-selected="${k === tab}" data-tab="tab" data-v="${k}">${ui.icon(ic, 15)} ${l}${counter(k)}</button>`).join('')}</div>`;
    const filter = `<div class="card nv3-filter" id="nv3-filter"><div class="nv3-fgrid">${fields}</div>
      <div class="nv2-search" style="margin:10px 0 0"><input class="inp" id="nv3-q" type="search" value="${esc(qv)}" placeholder="Cari informasi, insight atau referensi..." aria-label="Cari di tab ini" data-ch="q"><button class="btn sm ghost" data-a="reset" id="nv3-reset">↺ Reset</button></div>
      ${dateErr ? `<p class="tiny bad-t" id="nv3-date-err" role="alert" style="margin:6px 0 0">${dateErr}</p>` : ''}</div>`;
    return `<div class="stack nv3"><div class="nv3-head"><span class="badge gold">Inventory &amp; Asset PIC</span></div>${tabs}${filter}<div class="card" id="nv3-body">${body}</div></div>`;
  }

  HAWK.nv03Asset = { render, insights, history, ITYPE, PRIO };
  const V3 = HAWK.views[3];
  const prevRender = V3.render;
  V3.render = (ctx) => (ctx.role === 'ASSET' ? render(ctx) : prevRender(ctx));
  const prevReadAll = V3.actions.readAll;
  const set = (k) => (el, ctx) => { ctx.L[k] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); };
  const markRead = (ctx, ids) => {
    const s = ctx.s;
    const prev = {};
    ids.forEach((id) => { prev[id] = s.notificationsRead[id + ctx.user.id]; s.notificationsRead[id + ctx.user.id] = true; });
    try {
      HAWK.store.save();
      return true;
    } catch (e) { // gagal simpan → kembalikan, jangan tampilkan sukses
      ids.forEach((id) => { if (prev[id] === undefined) delete s.notificationsRead[id + ctx.user.id]; });
      ui.toast('Status dibaca gagal disimpan: ' + e.message, 'bad');
      return false;
    }
  };
  V3.actions = Object.assign(V3.actions || {}, {
    readAll(el, ctx) {
      if (ctx.role !== 'ASSET') return prevReadAll(el, ctx);
      const ids = HAWK.assetNotifications(ctx.s, ctx.user).filter((n) => (!n.org || ctx.inScope(n.org)) && !ctx.s.notificationsRead[n.id + ctx.user.id]).map((n) => n.id);
      if (markRead(ctx, ids)) ui.toast(`${ids.length} notifikasi ditandai dibaca`, 'ok');
      ctx.rerender();
    },
    read(el, ctx) {
      if (markRead(ctx, [el.dataset.id])) ctx.rerender();
    },
    open(el, ctx) {
      const n = HAWK.assetNotifications(ctx.s, ctx.user).find((x) => x.id === el.dataset.id);
      if (!n) return ctx.rerender();
      markRead(ctx, [n.id]);
      if (n.src === 'task') return HAWK.go(2, { kind: n.type === 'APPROVAL' ? 'approval' : 'task', r: String(Date.now()) }); // D14
      if (n.src === 'reminder') return HAWK.go(55, { tab: 'SCH', ms: n.ref, from: 3 }); // NV-55 jadwal
      if (/^MT|^WO/.test(n.ref)) return HAWK.go(55, { id: n.ref, from: 3 });
      if (/^AST/.test(n.ref)) return HAWK.go(54, { id: n.ref });
      if (!S.findRecord(ctx.s, n.ref)) return ctx.rerender();
      HAWK.render();
      HAWK.openRecord(n.ref); // detail dokumen (drawer read-only yang sudah ada)
    },
    hist(el, ctx) {
      const h = history(ctx).find((x) => x.id === el.dataset.id);
      if (!h) return;
      const s = ctx.s;
      const kv = [['Referensi', esc(h.ref)], ['Jenis pekerjaan', esc(h.jobLabel)], ['Hasil tindakan', `<span class="badge ${AST[h.st][1]}">${AST[h.st][0]}</span>`], ['Action Date', U.datetime(h.ts)], ['Action By', esc(S.userName(s, h.actor))], ['Request Date', h.reqDate ? U.datetime(h.reqDate) : '—'], ['Requested By', esc(h.by ? S.userName(s, h.by) : '—')], ['Notes', esc(h.notes || '—')], ['ID audit', `<span class="mono">${esc(h.id)}</span>`]];
      ui.openModal('Detail tindakan (read-only)', `<dl class="kv" id="nv3-hmodal">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><p class="tiny muted">Riwayat tidak dapat diubah dari sini. Dokumen sumber mengikuti hak akses modulnya.</p>`, `<button class="btn ghost" data-close-modal>Tutup</button>${h.nav ? `<button class="btn" data-nav="${h.nav.nv}" data-q='${esc(JSON.stringify(h.nav.q))}'>Buka dokumen sumber</button>` : ''}`);
    },
    bu(el, ctx) { HAWK.setScope(el.value, 'ALL'); },
    br(el, ctx) {
      const bu = el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu;
      HAWK.setScope(bu, el.value);
    },
    n_cat: set('n_cat'), n_type: set('n_type'), n_read: set('n_read'), n_from: set('n_from'), n_to: set('n_to'),
    i_cat: set('i_cat'), i_type: set('i_type'), i_pr: set('i_pr'),
    a_cat: set('a_cat'), a_job: set('a_job'), a_st: set('a_st'), a_from: set('a_from'), a_to: set('a_to'),
    q(el, ctx) { ctx.L['q_' + ctx.L.tab] = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); },
    ps(el, ctx) { ctx.L.ps = el.value; ctx.L['pg_' + ctx.L.tab] = 1; ctx.rerender(); },
    pg(el, ctx) { ctx.L['pg_' + ctx.L.tab] = +el.dataset.v || 1; ctx.rerender(); },
    reset(el, ctx) {
      const t = ctx.L.tab;
      TAB_KEYS[t].concat(['q_' + t]).forEach((k) => delete ctx.L[k]);
      ctx.L['pg_' + t] = 1;
      ctx.rerender();
    },
  });
})();

/* ======================================================================
   NV-04 Global Search & Quick Actions — Inventory & Asset PIC (role ASSET). NP-HAWK-FINANCE-NV04-001, keputusan D1–D16
   (Aji, 2026-12-10 11:32 WITA). Centralized Search & Quick Access: cari Produk / Aset / Dokumen Inventory / Dokumen Asset
   dari state DEMO yang sudah ada (logika lokal yang sama dengan HAWK.search — tanpa index/API baru), filter BU/Outlet = scope
   topbar, Recent Search per user (localStorage perangkat), 6 + 7 Quick Action ke modul yang sudah ada. Tidak ada transaksi,
   approval, atau pembuatan data dari layar ini. Role lain tetap memakai NV-04 lama.
   ====================================================================== */
(function () {
  'use strict';
  const HAWK = window.HAWK;
  const U = HAWK.U;
  const S = HAWK.selectors;
  const ui = HAWK.ui;
  const esc = U.esc;

  const CATS = { ALL: ['Semua', 'search'], PRD: ['Produk', 'box'], AST: ['Aset', 'asset'], DINV: ['Dokumen Inventory', 'rack'], DAST: ['Dokumen Asset', 'wrench'] };
  /* D7 / D8: hanya jenis dokumen yang punya sumber data */
  const DTYPES = { DINV: { OPNAME: 'Stock Opname', TRANSFER: 'Stock Transfer' }, DAST: { MT: 'Maintenance Request', WO: 'Work Order', AOP: 'Asset Opname', ATR: 'Asset Transfer', AADJ: 'Asset Adjustment' } };
  const DT_NOTE = {
    DINV: 'Stock Adjustment tercatat di dokumen Stock Opname (tidak ada dokumen terpisah).',
    DAST: 'Asset Opname, Asset Transfer & Asset Adjustment dari NV-53; Disposal = status aset (cari di tab Aset).',
  };
  const PAGE_SIZES = [10, 25, 50];
  const MIN_Q = 2; // validasi registry NV-04: min 2 karakter
  const MAX_RECENT = 5;
  const COND = { DAMAGED: 'bad', MAINT: 'warn', GOOD: 'ok', INACTIVE: '' };

  /* ---------- Quick Actions (D10–D13, D16) ---------- */
  const QA_INV = [
    { k: 'REG_PRD', l: 'Register Produk', ic: 'plus', nv: 40, q: { tab: 'REG', new: '1' }, note: 'Product Register NV-40' },
    { k: 'STOCK', l: 'Stock Balance', ic: 'box', nv: 40, q: {} },
    { k: 'OPNAME', l: 'Stock Opname', ic: 'check', nv: 46, q: { tab: 'SO' } },
    { k: 'TRANSFER', l: 'Stock Transfer', ic: 'truck', nv: 44, q: {}, note: 'Ajukan, kirim & terima transfer stok' }, // Aji 15 Des: akses penuh NV-44 untuk ASSET (ajukan/kirim/terima)
    { k: 'ADJ', l: 'Stock Adjustment', ic: 'reset', nv: 46, q: { tab: 'ADJ' } },
    { k: 'MINMAX', l: 'Min & Max Setting', ic: 'filter', nv: 40, q: { tab: 'MM' }, note: 'NV-40 Addendum 001' },
  ];
  const QA_AST = [
    { k: 'REG_AST', l: 'Register Aset', ic: 'plus', nv: 53, q: { tab: 'REG', new: '1' }, note: 'Form Register Asset (NV-53)' },
    { k: 'REGISTER', l: 'Asset Register', ic: 'asset', nv: 53, q: { tab: 'REG' } },
    { k: 'AOPNAME', l: 'Asset Opname', ic: 'check', nv: 53, q: { tab: 'AOP' } },
    { k: 'ATRANSFER', l: 'Asset Transfer', ic: 'truck', nv: 53, q: { tab: 'ATR' } },
    { k: 'AADJ', l: 'Asset Adjustment', ic: 'reset', nv: 53, q: { tab: 'AADJ' } },
    { k: 'MAINT', l: 'Maintenance & WO', ic: 'wrench', nv: 55, q: {}, note: 'Termasuk Lapor Kerusakan' },
    { k: 'DISPOSAL', l: 'Asset Disposal', ic: 'x', nv: 56, q: { sec: 'disp' } },
  ];

  /* ---------- Recent Search (D14): hanya keyword, per user id, perangkat ini ---------- */
  const recentAll = () => { const p = HAWK.uiPrefs.get(); p.recentSearch = p.recentSearch && typeof p.recentSearch === 'object' ? p.recentSearch : {}; return p.recentSearch; };
  const recent = (uid) => (Array.isArray(recentAll()[uid]) ? recentAll()[uid] : []).slice(0, MAX_RECENT);
  const setRecent = (uid, list) => { const all = recentAll(); if (list.length) all[uid] = list.slice(0, MAX_RECENT); else delete all[uid]; HAWK.uiPrefs.save(); };
  const pushRecent = (uid, kw) => {
    const k = kw.trim().replace(/\s+/g, ' ');
    if (k.length < MIN_Q) return;
    setRecent(uid, [k, ...recent(uid).filter((x) => x.toLowerCase() !== k.toLowerCase())]);
  };

  /* ---------- search (logika lokal sama dengan HAWK.search: includes, case-insensitive) ---------- */
  function search(ctx, raw) {
    const { s } = ctx;
    const q = String(raw || '').trim().toLowerCase();
    if (q.length < MIN_Q) return [];
    const has = (v) => String(v || '').toLowerCase().includes(q);
    const rank = (...ids) => (ids.some((v) => String(v || '').toLowerCase() === q) ? 0 : ids.some((v) => String(v || '').toLowerCase().startsWith(q)) ? 1 : 2);
    const scoped = ctx.scope.bu !== 'ALL' || ctx.scope.branch !== 'ALL';
    const whIn = (wh) => { const w = S.wh(s, wh); return !!w && ctx.inScope(w.org); };
    const hits = [];
    const seen = new Set();
    const add = (h) => { const key = h.cat + ':' + h.id; if (seen.has(key)) return; seen.add(key); hits.push(h); };
    /* Produk — master bersama; dengan BU/Outlet terpilih hanya produk yang punya saldo di gudang lokasi itu (D4) */
    s.items.forEach((i) => {
      if (!(has(i.name) || has(i.barcode) || has(i.id))) return;
      if (scoped && !s.stock.some((x) => x.item === i.id && whIn(x.wh))) return;
      add({ cat: 'PRD', id: i.id, title: i.name, r: rank(i.id, i.barcode, i.name), it: i, nav: { nv: 40, q: { q: i.id, r: String(Date.now()) } } });
    });
    s.assets.forEach((a) => {
      if (!(has(a.name) || has(a.id) || has(a.serial) || has(a.barcode)) || !ctx.inScope(a.org)) return; // NV54-INTEGRATION-001: barcode aset (Readiness K2, NV-53 Edit master) ikut dicari
      add({ cat: 'AST', id: a.id, title: a.name, r: rank(a.id, a.serial, a.barcode, a.name), a, org: a.org, nav: { nv: 54, q: { id: a.id, r: String(Date.now()) } } });
    });
    /* NV-53 dokumen aset: Asset Opname / Transfer / Adjustment → tab NV-53 */
    const aName = (id) => (S.asset(s, id) || {}).name || '';
    (s.assetOpnames || []).forEach((o) => {
      if (!(has(o.id) || o.lines.some((l) => has(l.asset) || has(l.unreg ? l.name : aName(l.asset)))) || !ctx.inScope(o.org)) return;
      add({ cat: 'DAST', dt: 'AOP', id: o.id, title: 'Asset Opname · ' + S.orgName(s, o.org), desc: o.lines.length + ' aset', r: rank(o.id), org: o.org, loc: S.orgName(s, o.org), date: o.date, status: o.status, nav: { nv: 53, q: { tab: 'AOP', id: o.id, r: String(Date.now()) } } });
    });
    (s.assetTransfers || []).forEach((x) => {
      if (!(has(x.id) || has(x.asset) || has(aName(x.asset))) || !(ctx.inScope(x.fromOrg) || ctx.inScope(x.toOrg))) return;
      add({ cat: 'DAST', dt: 'ATR', id: x.id, title: 'Asset Transfer · ' + aName(x.asset), r: rank(x.id), org: x.fromOrg, loc: S.orgName(s, x.fromOrg) + ' → ' + S.orgName(s, x.toOrg), date: x.date, status: x.status, nav: { nv: 53, q: { tab: 'ATR', id: x.id, r: String(Date.now()) } } });
    });
    (s.assetAdjustments || []).forEach((x) => {
      if (!(has(x.id) || has(x.asset) || has(aName(x.asset))) || !ctx.inScope(x.org)) return;
      add({ cat: 'DAST', dt: 'AADJ', id: x.id, title: 'Asset Adjustment · ' + aName(x.asset), desc: S.ACC.ADJ_TYPES[x.type], r: rank(x.id), org: x.org, loc: S.orgName(s, x.org), date: x.date, status: x.status, nav: { nv: 53, q: { tab: 'AADJ', id: x.id, r: String(Date.now()) } } });
    });
    const lineNames = (lines) => (lines || []).map((l) => S.itemName(s, l.item));
    (s.opnames || []).forEach((o) => {
      const names = lineNames(o.lines);
      if (!(has(o.id) || names.some(has)) || !whIn(o.wh)) return;
      const w = S.wh(s, o.wh);
      add({ cat: 'DINV', dt: 'OPNAME', id: o.id, title: 'Stock Opname · ' + S.whName(s, o.wh), desc: names.length + ' item', r: rank(o.id), org: w.org, loc: S.whName(s, o.wh), date: o.date, status: o.status, nav: { nv: 46, q: { tab: o.v2 && ['NO_ADJUSTMENT', 'COMPLETED', 'CANCELLED'].includes(o.status) ? 'HIST' : 'SO', id: o.id, r: String(Date.now()) } } });
    });
    s.transfers.forEach((t) => {
      const names = lineNames(t.lines);
      if (!(has(t.id) || names.some(has)) || !(whIn(t.from) || whIn(t.to))) return; // D5: asal ATAU tujuan dalam scope
      add({ cat: 'DINV', dt: 'TRANSFER', id: t.id, title: 'Stock Transfer · ' + names.join(', '), r: rank(t.id), org: S.wh(s, t.from).org, loc: S.whName(s, t.from) + ' → ' + S.whName(s, t.to), date: t.date, status: t.status, drawer: true });
    });
    s.maintenance.forEach((m) => {
      const an = (S.asset(s, m.asset) || {}).name || m.area || '';
      if (!(has(m.id) || has(an) || has(m.issue)) || !ctx.inScope(m.branch)) return;
      add({ cat: 'DAST', dt: 'MT', id: m.id, title: m.issue, desc: an, r: rank(m.id), org: m.branch, loc: S.orgName(s, m.branch), date: m.date, status: m.status, nav: { nv: 55, q: { id: m.id } } });
    });
    s.workOrders.forEach((w) => {
      const mt = s.maintenance.find((m) => m.id === w.mt) || {};
      const an = (S.asset(s, w.asset) || {}).name || mt.area || '';
      const org = HAWK.recordOrg(s, w.id);
      if (!(has(w.id) || has(an) || has(w.notes) || has(mt.issue)) || (org && !ctx.inScope(org))) return;
      const created = ((w.history || []).find((h) => h.action === 'CREATE') || {}).ts || null;
      add({ cat: 'DAST', dt: 'WO', id: w.id, title: w.notes || mt.issue || '', desc: an, r: rank(w.id), org, loc: org ? S.orgName(s, org) : '', date: created, status: w.status, nav: { nv: 55, q: { id: w.id } } });
    });
    const order = { PRD: 0, AST: 1, DINV: 2, DAST: 3 };
    return hits.map((h, i) => ({ ...h, i })).sort((a, b) => a.r - b.r || order[a.cat] - order[b.cat] || a.i - b.i);
  }

  /* ---------- render ---------- */
  const qj = (o) => esc(JSON.stringify(o));
  const fmtDate = (d) => (d ? U.date(d) : '—');
  const field = (l, v) => `<span class="nv4-f"><span class="muted">${l}:</span> ${v}</span>`;
  const buOf = (s, org) => (org ? S.orgName(s, S.buOf(s, org) || org) : '—');

  function hitRow(ctx, h) {
    const { s } = ctx;
    const ic = CATS[h.cat][1];
    let meta = '';
    if (h.cat === 'PRD') {
      const i = h.it;
      meta = [field('Kode', `<span class="mono">${esc(i.id)}</span>`), field('Barcode', `<span class="mono">${esc(i.barcode || '—')}</span>`), field('Kategori', esc(i.cat || '—')), field('Satuan', esc(i.unit || '—')), '<span class="badge">Master bersama</span>'].join('');
    } else if (h.cat === 'AST') {
      const a = h.a;
      const c = S.assetCondition(s, a);
      meta = [field('Kode', `<span class="mono">${esc(a.id)}</span>`), ...(a.barcode ? [field('Barcode', `<span class="mono">${esc(a.barcode)}</span>`)] : []), field('Lokasi', esc(a.location || S.orgName(s, a.org))), field('Kondisi', `<span class="badge ${COND[c] || ''}">${esc(a.condition || '—')}</span>`), ui.status(a.status)].join('');
    } else {
      meta = [field('Ref', `<span class="mono">${esc(h.id)}</span>`), field('Jenis', esc(DTYPES[h.cat][h.dt])), field('BU', esc(buOf(s, h.org))), field('Lokasi', esc(h.loc || '—')), field('Tanggal', fmtDate(h.date)), ui.status(h.status)].join('');
    }
    return `<div class="nv4-hit" data-hit="${esc(h.cat + ':' + h.id)}" data-cat="${h.cat}"><span class="nv4-ic ic-${h.cat}">${ui.icon(ic, 18)}</span>
      <div class="nv4-hb"><div class="nv4-ht"><span class="badge nv4-cl">${esc(CATS[h.cat][0])}</span> <b>${esc(h.title || h.id)}</b>${h.desc ? ` <span class="small muted">· ${esc(h.desc)}</span>` : ''}</div><div class="nv4-meta tiny">${meta}</div></div>
      <button class="btn sm ghost nv4-open" data-a="open" data-k="${esc(h.cat + ':' + h.id)}">Lihat Detail</button></div>`;
  }

  function qaCard(ctx, a) {
    const ok = !a.blocked && HAWK.canSee(ctx.role, a.nv);
    const reason = a.blocked || (!ok ? (a.deny ? a.deny + ' (NV-' + a.nv + ')' : 'Tidak ada akses untuk role ini (NV-' + a.nv + ')') : '');
    if (!ok) return `<div class="nv4-qa is-off" data-qa="${a.k}" aria-disabled="true" title="${esc(reason)}"><span class="nv4-qic">${ui.icon(a.ic, 20)}</span><span class="nv4-ql">${esc(a.l)}</span><span class="badge nv4-na">Belum tersedia</span><span class="tiny muted nv4-qn">${esc(reason)}</span></div>`;
    return `<button class="nv4-qa" data-qa="${a.k}" data-nav="${a.nv}" data-q='${qj({ ...a.q, r: String(Date.now()) })}'><span class="nv4-qic">${ui.icon(a.ic, 20)}</span><span class="nv4-ql">${esc(a.l)}</span>${a.note ? `<span class="tiny muted nv4-qn">${esc(a.note)}</span>` : ''}<span class="nv4-chev">${ui.icon('chev', 16)}</span></button>`;
  }

  function render(ctx) {
    const { s, user, L } = ctx;
    /* keyword dari topbar (#gsearch → #/nv/4?q=) dipakai sekali per hash; kembali dari modul sumber memakai state L (D: restore) */
    if (ctx.q.q !== undefined && ctx.q.q !== L._tq) { L._tq = ctx.q.q; L.q = String(ctx.q.q).trim(); L.cat = 'ALL'; delete L.dt; L.pg = 1; if (L.q.length >= MIN_Q) pushRecent(user.id, L.q); }
    if (!CATS[L.cat]) L.cat = 'ALL';
    if (L._cat !== L.cat) { if (L._cat) delete L.dt; L._cat = L.cat; } // Jenis Dokumen tidak kompatibel → reset
    const cat = L.cat;
    if (L.dt && !(DTYPES[cat] && DTYPES[cat][L.dt])) delete L.dt;
    const kw = String(L.q || '');
    const head = `<div class="nv4-head"><span class="badge gold">Inventory &amp; Asset PIC</span></div>`;
    const myBus = S.bus(s).filter((b) => (user.scope || []).includes(b.id));
    const bu = myBus.some((b) => b.id === ctx.scope.bu) ? ctx.scope.bu : 'ALL';
    const outlets = s.org.filter((o) => ['BRANCH', 'DIVISION'].includes(o.type) && o.status === 'ACTIVE' && (bu === 'ALL' ? myBus.some((b) => b.id === S.buOf(s, o.id)) : S.buOf(s, o.id) === bu));
    const br = outlets.some((o) => o.id === ctx.scope.branch) ? ctx.scope.branch : 'ALL';

    let all = [], err = '';
    const noAccess = !ctx.can('search.global');
    if (!noAccess && kw.trim().length >= MIN_Q) {
      try { all = search(ctx, kw); } catch (e) { err = e.message || String(e); }
    }
    const cnt = { ALL: all.length };
    Object.keys(CATS).forEach((k) => k !== 'ALL' && (cnt[k] = all.filter((h) => h.cat === k).length));
    const searched = kw.trim().length >= MIN_Q && !noAccess && !err;
    const tabs = `<div class="tabs nv4-tabs" role="tablist" aria-label="Kategori hasil">${Object.entries(CATS).map(([k, [l, ic]]) => `<button class="tab ${k === cat ? 'on' : ''}" role="tab" aria-selected="${k === cat}" data-tab="cat" data-v="${k}">${ui.icon(ic, 15)} ${l}${searched ? `<span class="c">${cnt[k]}</span>` : ''}</button>`).join('')}</div>`;
    const dtF = DTYPES[cat] ? `<div class="field" id="nv4-dt-wrap"><label for="nv4-dt">Jenis Dokumen</label><select class="inp" id="nv4-dt" data-ch="dt"><option value="">Semua Jenis</option>${Object.entries(DTYPES[cat]).map(([v, l]) => `<option value="${v}" ${v === L.dt ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><span class="tiny muted">${esc(DT_NOTE[cat])}</span></div>` : '';
    const filters = `<div class="nv4-fgrid ${dtF ? 'has-dt' : ''}"><div class="field"><label for="nv4-bu">Business Unit</label><select class="inp" id="nv4-bu" data-ch="bu"><option value="ALL">All Business Units</option>${myBus.map((b) => `<option value="${b.id}" ${b.id === bu ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="nv4-br">Outlet</label><select class="inp" id="nv4-br" data-ch="br"><option value="ALL">All Outlets</option>${outlets.map((o) => `<option value="${o.id}" ${o.id === br ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>${dtF}</div>`;
    const panel = `<div class="card nv4-panel" id="nv4-panel"><div class="nv4-sbar">${ui.icon('search', 18)}<input class="inp" id="nv4-q" type="search" value="${esc(kw)}" placeholder="Cari produk, aset, barcode atau nomor dokumen..." aria-label="Pencarian global" autocomplete="off"><button class="btn" data-a="go" id="nv4-go">Cari</button><button class="btn ghost" data-a="reset" id="nv4-reset">↺ Reset Filter</button></div>
      ${kw.trim() && kw.trim().length < MIN_Q ? `<p class="tiny bad-t" id="nv4-min" role="alert" style="margin:6px 0 0">Minimal ${MIN_Q} karakter.</p>` : ''}
      <div style="margin-top:12px">${tabs}</div>${filters}</div>`;

    let body;
    if (noAccess) body = `<div class="nv4-state" id="nv4-noaccess">${ui.icon('shield', 18)} <b>Tidak ada akses pencarian untuk role ini.</b></div>`;
    else if (err) body = `<div class="nv4-state" id="nv4-error">${ui.icon('alert', 18)} <b>Pencarian gagal dimuat.</b><p class="small muted">${esc(err)} — coba lagi. Hasil tidak ditampilkan sebagai 0.</p></div>`;
    else if (!searched) {
      const rec = recent(user.id);
      body = `<div class="nv4-state nv4-init" id="nv4-initial">${ui.icon('search', 18)} <span>Cari produk, aset atau dokumen yang dibutuhkan.</span></div>
        <div class="nv4-recent" id="nv4-recent"><div class="row nv4-rhead"><b>${ui.icon('clock', 16)} Recent Search</b>${rec.length ? `<button class="link small" data-a="clearRecent" id="nv4-clear">Hapus Semua</button>` : ''}</div>
        ${rec.length ? rec.map((k) => `<div class="nv4-rk" data-rk="${esc(k)}"><button class="nv4-rkw" data-a="useRecent" data-v="${esc(k)}">${ui.icon('clock', 15)} <span>${esc(k)}</span></button><button class="icon-btn nv4-rx" data-a="rmRecent" data-v="${esc(k)}" aria-label="Hapus ${esc(k)} dari riwayat" title="Hapus">${ui.icon('x', 14)}</button></div>`).join('') : '<p class="small muted" id="nv4-recent-empty">Belum ada riwayat pencarian.</p>'}
        <p class="tiny muted" style="margin:6px 0 0">Riwayat hanya berisi kata kunci, milik ${esc(user.name)}, tersimpan di perangkat ini (maks. ${MAX_RECENT}).</p></div>`;
    } else {
      const list = all.filter((h) => (cat === 'ALL' || h.cat === cat) && (!L.dt || h.dt === L.dt));
      const ps = PAGE_SIZES.includes(+L.ps) ? +L.ps : 10;
      const pages = Math.max(1, Math.ceil(list.length / ps));
      const pg = Math.min(Math.max(1, +L.pg || 1), pages);
      L.pg = pg;
      const page = list.slice((pg - 1) * ps, pg * ps);
      body = list.length
        ? `<div class="row nv4-rhead"><b id="nv4-total">${list.length} hasil</b><span class="tiny muted">untuk “${esc(kw.trim())}”${cat !== 'ALL' ? ' · ' + esc(CATS[cat][0]) : ''}${L.dt ? ' · ' + esc(DTYPES[cat][L.dt]) : ''} — angka di tab = jumlah per kategori sebelum filter Jenis Dokumen</span></div>
          <div id="nv4-results">${page.map((h) => hitRow(ctx, h)).join('')}</div>
          <div class="row nv2-pager nv4-pager" id="nv4-pager"><span class="tiny muted" id="nv4-count">Menampilkan ${(pg - 1) * ps + 1}–${(pg - 1) * ps + page.length} dari ${list.length}</span><span class="row" style="gap:6px;margin-left:auto"><label class="tiny muted" for="nv4-ps">Baris</label><select class="inp sm" id="nv4-ps" data-ch="ps" style="width:auto">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === ps ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn sm ghost" data-a="pg" data-v="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button><span class="tiny" id="nv4-page">${pg} / ${pages}</span><button class="btn sm ghost" data-a="pg" data-v="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button></span></div>`
        : `<div class="nv4-state" id="nv4-empty">${ui.icon('search', 18)} <span>Data tidak ditemukan. Coba kata kunci atau filter lainnya.</span></div>`;
    }
    const qa = `<div class="grid nv4-qas"><div class="card" id="nv4-qa-inv"><h3>${ui.icon('box', 16)} Inventory Quick Actions</h3><div class="nv4-qgrid">${QA_INV.map((a) => qaCard(ctx, a)).join('')}</div></div>
      <div class="card" id="nv4-qa-ast"><h3>${ui.icon('asset', 16)} Asset Quick Actions</h3><div class="nv4-qgrid">${QA_AST.map((a) => qaCard(ctx, a)).join('')}</div></div></div>
      <p class="tiny muted" style="margin:0">Quick Action hanya membuka halaman modul yang sudah ada; tidak membuat transaksi atau data apa pun. Integrasi: <span class="mono">search.global</span> ${ui.intBadge('TO VERIFY')} — hasil wajib difilter hak akses di server HAWK.</p>`;
    return `<div class="stack nv4">${head}${panel}<div class="card" id="nv4-body">${body}</div>${qa}</div>`;
  }

  function run(ctx, kw) {
    const k = String(kw || '').trim().replace(/\s+/g, ' ');
    ctx.L.q = k;
    ctx.L.pg = 1;
    if (k.length >= MIN_Q && ctx.can('search.global')) pushRecent(ctx.user.id, k);
    ctx.rerender();
  }

  const V4 = HAWK.views[4];
  const prevRender = V4.render;
  const prevMount = V4.mount;
  V4.render = (ctx) => (ctx.role === 'ASSET' ? render(ctx) : prevRender(ctx));
  V4.mount = (ctx) => {
    if (ctx.role !== 'ASSET') return prevMount && prevMount(ctx);
    const el = document.getElementById('nv4-q');
    if (!el) return;
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(ctx, el.value); } });
  };
  const prevActs = V4.actions || {};
  const only = (name, fn) => (el, ctx, e) => (ctx.role === 'ASSET' ? fn(el, ctx, e) : prevActs[name] && prevActs[name](el, ctx, e));
  V4.actions = Object.assign({}, prevActs, {
    go: only('go', (el, ctx) => run(ctx, ctx.val('nv4-q'))),
    reset: only('reset', (el, ctx) => {
      ['q', 'dt', 'pg', '_cat'].forEach((k) => delete ctx.L[k]);
      ctx.L.cat = 'ALL';
      HAWK.setScope('ALL', 'ALL'); // BU & Outlet ke default (scope topbar, D9); Recent Search tidak dihapus
    }),
    open: only('open', (el, ctx) => {
      const h = search(ctx, ctx.L.q).find((x) => x.cat + ':' + x.id === el.dataset.k);
      if (!h) { ui.toast('Data tidak tersedia atau di luar akses Anda', 'bad'); return ctx.rerender(); }
      if (h.drawer) return HAWK.openRecord(h.id); // D6: Stock Transfer → detail read-only
      if (!HAWK.canSee(ctx.role, h.nav.nv)) { ui.toast('Data tidak tersedia untuk role ini', 'bad'); return; }
      HAWK.go(h.nav.nv, h.nav.q);
    }),
    useRecent: only('useRecent', (el, ctx) => run(ctx, el.dataset.v)),
    rmRecent: only('rmRecent', (el, ctx) => { setRecent(ctx.user.id, recent(ctx.user.id).filter((k) => k !== el.dataset.v)); ctx.rerender(); }),
    clearRecent: only('clearRecent', (el, ctx) => { setRecent(ctx.user.id, []); ctx.rerender(); }),
    bu: only('bu', (el) => HAWK.setScope(el.value, 'ALL')),
    br: only('br', (el, ctx) => HAWK.setScope(el.value === 'ALL' ? ctx.scope.bu : S.buOf(ctx.s, el.value) || ctx.scope.bu, el.value)),
    dt: only('dt', (el, ctx) => { ctx.L.dt = el.value; ctx.L.pg = 1; ctx.rerender(); }),
    ps: only('ps', (el, ctx) => { ctx.L.ps = el.value; ctx.L.pg = 1; ctx.rerender(); }),
    pg: only('pg', (el, ctx) => { ctx.L.pg = +el.dataset.v || 1; ctx.rerender(); }),
  });
  HAWK.nv04Asset = { render, search, recent, QA_INV, QA_AST, DTYPES };
})();
