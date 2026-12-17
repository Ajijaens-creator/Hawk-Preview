/* HAWK ERP · Commercial workspace screens, Fase 2A (DATA DEMO / SIMULASI)
   F2-09 Commercial Budget · F2-02 Campaign Planner · F2-03 Campaign Detail · F2-04 Content Studio ·
   F2-01 Brand & Communications. Reads SER (POS/lead/budget fixture), HAWK sandbox (MRF) and CX
   (commercial records). Every number comes from those sources; nothing is typed in as a result. */
(() => {
const H = window.HL;
const { esc, num, rp, jt, pct, link, table, card, metrics, qs } = H;
const st = () => H.state;
const cx = () => CX.ensure(H.state);
const who = (id) => esc(CX.personName(id));
const chip = (text, tone = '') => `<span class="status-chip ${tone}">${esc(text)}</span>`;
const sel = (name, label, options, value, extra = '') => `<label>${label} <select name="${name}" ${extra}>${options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select></label>`;
const hidden = (obj) => Object.entries(obj).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
const toolbar = (fields, keep = {}, label = 'Filter') => `<form id="filters" class="filters" aria-label="${label}">${hidden(keep)}${fields.join('')}<button type="button" class="btn ghost" data-action="filter-reset">Reset filter</button></form>`;
const viewTabs = (route, views, current, keep) => `<nav class="tabs" aria-label="Tampilan">${views.map(([k, l, n]) => `<a class="tab${k === current ? ' on' : ''}" href="#${route}${qs({ ...keep, view: k })}" ${k === current ? 'aria-current="page"' : ''}>${l}${n !== undefined ? ` <span class="c">${n}</span>` : ''}</a>`).join('')}</nav>`;
const outlets = () => SER.OUTLETS.map(o => [o.id, o.name]);
const shortOutlet = (id) => esc((SER.OUTLETS.find(o => o.id === id)?.name || id).replace('Jaens Spa ', ''));
const dayDiff = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
const TODAY = CX.TODAY;
const register = (id, fn, title) => { H.REGISTRY[id] = fn; if (title) fn.title = title; };

/* ================= F2-09 Commercial Budget ================= */
register('commercial-budget', (params) => {
  const f = H.filtersOf(params), view = params.view || 'overview';
  const S = SER.summary(st(), f.period, f.outlet), c = S.cur;
  const keep = { period: f.period, outlet: f.outlet };
  const reqs = st().requests;
  const pending = reqs.filter(r => r.status === 'submitted').reduce((s, r) => s + r.amount, 0);
  const lines = c.lines.map(b => ({ ...b, sisa: b.pagu - b.committed - b.actual, cmp: cx().campaigns.find(x => x.id === b.campaign) }));
  const head = `<div class="heading-row">${H.filterBar(f, params, hidden({ view }))}</div>${H.activeFilters(f)}`;
  const tabs = viewTabs('commercial-budget', [['overview', 'Overview'], ['campaign', 'Campaign Budget'], ['requests', 'Pengajuan', reqs.filter(r => r.status === 'submitted').length], ['timeline', 'Approval Timeline'], ['recon', 'Rekonsiliasi']], view, keep);
  const kpis = metrics([['Pagu', jt(c.pagu), `${num(lines.length)} baris budget · Budget 7P Promotion`], ['Komitmen terbuka', jt(c.committed), 'MRF disetujui, belum diposting'], ['Aktual', jt(c.actual), `${pct(c.realization)} dari pagu`], ['Sisa tersedia', jt(c.remaining), `pagu − komitmen − aktual · ${rp(pending)} menunggu approval`]]);
  if (!c.lines.length) return head + tabs + kpis + `<div class="card empty-state" role="status"><h2>Belum ada baris budget</h2><p>${esc(S.periodInfo?.note || 'Finance belum menerbitkan pagu untuk filter ini.')}</p></div>`;
  let body = '';
  if (view === 'overview') {
    const types = [['ads', 'Promotion · Iklan digital'], ['kol', 'Promotion · KOL & media partner'], ['brand', 'Promotion · Brand & materi cetak']];
    body = `<div class="grid g2">${card('Per pos 7P', table(['Pos 7P', 'Pagu', 'Komitmen', 'Aktual', 'Sisa', 'Realisasi'], types.map(([t, l]) => { const r = lines.filter(b => b.type === t); const pg = r.reduce((s, b) => s + b.pagu, 0), cm = r.reduce((s, b) => s + b.committed, 0), ac = r.reduce((s, b) => s + b.actual, 0); return [l, jt(pg), jt(cm), jt(ac), jt(pg - cm - ac), pct(SER.div(ac, pg))]; })))}
    ${card('Sisa per outlet', table(['Outlet', 'Pagu', 'Aktual', 'Sisa tersedia', 'Sisa historis SER'], c.ids.map(id => { const s = SER.slice(S.ds, f.period, id); return [esc(H.outletName(id)), jt(s.pagu), jt(s.actual), jt(s.remaining), jt(s.pagu - s.actual)]; })) + '<p class="muted small">Sisa historis SER = pagu − aktual. HAWK memakai sisa tersedia yang juga mengurangi komitmen terbuka.</p>')}</div>` +
      card('Per campaign', table(['Campaign', 'Baris budget', 'Pagu', 'Komitmen', 'Aktual', 'Sisa', 'Status campaign'], lines.map(b => [b.campaign ? `<a href="#campaign-detail${qs({ id: b.campaign })}">${esc(H.campaignName(b.campaign))}</a>` : '<span class="muted">Tanpa campaign</span>', `${b.id}<br><small>${esc(b.name)}</small>`, rp(b.pagu), rp(b.committed), rp(b.actual), rp(b.sisa), b.cmp ? chip(b.cmp.status) : '—'])));
  } else if (view === 'campaign') {
    body = card('Rencana campaign vs baris budget Finance', table(['Campaign', 'Status', 'Rencana biaya', 'Baris budget', 'Pagu baris', 'Aktual', 'Selisih rencana'], cx().campaigns.map(cp => { const ls = S.ds.budgetLines.filter(b => b.campaign === cp.id && b.period === f.period && (f.outlet === 'all' || c.ids.includes(b.outlet))); const pg = ls.reduce((s, b) => s + b.pagu, 0), ac = ls.reduce((s, b) => s + (b.actual || 0), 0); return [`<a href="#campaign-detail${qs({ id: cp.id })}">${cp.id} · ${esc(cp.name)}</a>`, chip(cp.status), rp(cp.budgetPlan), ls.length ? ls.map(b => b.id).join('<br>') : '<span class="muted">Belum ada baris</span>', ls.length ? rp(pg) : '—', ls.length ? rp(ac) : '—', ls.length ? rp(pg - cp.budgetPlan) : '—']; })) + '<p class="muted small">Baris budget, MRF, dan posting berasal dari Finance. Commercial membaca status tanpa menyalin ledger.</p>');
  } else if (view === 'requests') {
    const t = HAWK.totals(st());
    body = `<div class="grid g2">${card('Buat pengajuan dari campaign', `<form class="workflow-form" data-submit="request">
      ${sel('campaign', 'Campaign', [['CMP-001', 'CMP-001 · Wellness Escape (BGL-UBD-2608-01)']], 'CMP-001')}
      ${sel('pos', 'Pos 7P', [['Promotion', 'Promotion · iklan digital'], ['Promotion · KOL', 'Promotion · KOL'], ['Promotion · Brand', 'Promotion · materi cetak']], 'Promotion')}
      <label>Nominal (Rp)<input name="amount" type="number" min="1" step="1" required value="2000000"></label>
      <label>Bukti / catatan<input name="note" maxlength="120" placeholder="mis. invoice Meta Ads Agustus"></label>
      <button class="btn">Kirim ke Finance</button></form>
      <p class="muted small">Sisa tersedia baris CMP-001: <b>${rp(t.remaining)}</b>. Finance memeriksa pagu saat approval; pengajuan melebihi sisa akan ditolak sistem. Baris campaign lain dikelola Finance (baca saja di demo ini).</p>`)}
      ${card('Status pengajuan', H.table(['MRF', 'Campaign', 'Pos', 'Nominal', 'Status', 'Catatan'], reqs.slice().reverse().map(r => [r.id, r.campaign, esc(r.pos || 'Promotion'), rp(r.amount), chip(({ submitted: 'Menunggu Finance', approved: 'Disetujui · komitmen', posted: 'Diposting', rejected: 'Ditolak' })[r.status], r.status === 'rejected' ? 'bad' : r.status === 'posted' ? 'ready' : 'sandbox'), esc(r.reason || r.note || '—')])) + `<p class="small">${link('mrf', 'Buka antrean approval di Finance ›')}</p>`)}</div>`;
  } else if (view === 'timeline') {
    body = card('Approval timeline', reqs.slice().reverse().map(r => `<div class="timeline"><b>${r.id} · ${rp(r.amount)} · ${esc(r.campaign)}</b><ol>${(r.history || [{ status: r.status, at: '—' }]).map(x => `<li><span class="status-chip ${x.status === 'rejected' ? 'bad' : x.status === 'posted' ? 'ready' : 'sandbox'}">${({ submitted: 'Diajukan', approved: 'Disetujui Finance', posted: 'Diposting', rejected: 'Ditolak' })[x.status] || x.status}</span> ${x.at}${x.ref ? ` · posting ${x.ref}` : ''}${x.reason ? ` · ${esc(x.reason)}` : ''}</li>`).join('')}</ol></div>`).join(''));
  } else {
    body = card('Rekonsiliasi baris budget ↔ MRF ↔ posting', table(['Baris budget', 'Referensi MRF', 'Komitmen', 'Aktual ledger', 'Spend platform (demo)', 'Selisih', 'Status'], lines.map(b => { const plat = b.type === 'ads' ? Math.round((b.actual || 0) * (b.id.endsWith('02') ? 1.012 : 1)) : null; const diff = plat === null ? null : plat - b.actual; return [`${b.id}<br><small>${esc(b.name)}</small>`, esc(b.mrf), rp(b.committed), rp(b.actual), plat === null ? '—' : rp(plat), diff === null ? '—' : rp(diff), diff ? chip('Perlu cek invoice', 'sandbox') : chip('Cocok', 'ready')]; })) + '<p class="muted small">Posting memindahkan komitmen ke aktual dalam satu operasi; MRF yang sama tidak bisa diposting dua kali. Selisih spend platform vs ledger (kurs, pajak, invoice) menjadi tugas Finance.</p>');
  }
  return head + tabs + kpis + body;
}, () => 'Commercial Budget');

/* ================= campaign helpers ================= */
function campaignActuals(id, period = '2026-08') {
  const ds = SER.dataset(st());
  const paid = ds.tx.filter(x => x.campaign === id && x.period === period && x.status === 'paid');
  const leads = ds.leads.filter(l => l.campaign === id && l.period === period);
  const booked = leads.filter(l => l.status === 'booked');
  return { leads: leads.length, booked: booked.length, paid: paid.length, revenue: paid.reduce((s, x) => s + x.amount, 0), refunds: ds.tx.filter(x => x.campaign === id && x.period === period && x.status === 'refunded').length };
}
const CMP_ACTIONS = { Draft: [['cmp-approve', 'Setujui']], Approved: [['cmp-schedule', 'Jadwalkan']], Scheduled: [['cmp-run', 'Jalankan']], Running: [['cmp-pause', 'Pause'], ['cmp-close', 'Tutup']], Paused: [['cmp-resume', 'Lanjutkan'], ['cmp-close', 'Tutup']], Closed: [] };
const cmpTone = (s) => ({ Running: 'ready', Draft: 'sandbox', Paused: 'bad', Closed: 'planned' })[s] || '';
function cmpActions(cp) {
  return CMP_ACTIONS[cp.status].map(([a, l]) => ['cmp-pause', 'cmp-close'].includes(a)
    ? `<form class="inline-form" data-submit="cx:${a}">${hidden({ id: cp.id })}<label class="sr" for="${a}-${cp.id}">${a === 'cmp-pause' ? 'Alasan pause' : 'Retrospektif'}</label><input id="${a}-${cp.id}" name="note" required minlength="5" placeholder="${a === 'cmp-pause' ? 'Alasan pause' : 'Retrospektif singkat'}"><button class="btn ghost sm">${l}</button></form>`
    : `<button type="button" class="btn sm" data-action="cx:${a}" data-id="${cp.id}">${l}</button>`).join(' ');
}
function campaignFilter(params) {
  return cx().campaigns.filter(c => (!params.outlet || c.outlets.includes(params.outlet)) && (!params.channel || c.channels.includes(params.channel)) && (!params.pic || c.pic === params.pic) && (!params.status || c.status === params.status));
}
const contentOf = (id) => cx().content.filter(c => c.campaign === id);

/* ================= F2-02 Campaign Planner ================= */
register('campaign', (params) => {
  const view = params.view || 'overview';
  const list = campaignFilter(params);
  const keep = { outlet: params.outlet, channel: params.channel, pic: params.pic, status: params.status };
  const channels = [...new Set(cx().campaigns.flatMap(c => c.channels))];
  const bar = toolbar([sel('outlet', 'Outlet', [['', 'Semua outlet'], ...outlets()], params.outlet), sel('channel', 'Channel', [['', 'Semua channel'], ...channels], params.channel), sel('pic', 'PIC', [['', 'Semua PIC'], ...CX.PEOPLE.filter(p => p.id.startsWith('MBR-C')).map(p => [p.id, p.name])], params.pic), sel('status', 'Status', [['', 'Semua status'], ...CX.CAMPAIGN_FLOW], params.status)], { view });
  const tabs = viewTabs('campaign', [['overview', 'Overview'], ['board', 'Board'], ['calendar', 'Calendar'], ['list', 'List', list.length], ['templates', 'Templates']], view, keep);
  const k = metrics([['Running', num(list.filter(c => c.status === 'Running').length), 'campaign aktif'], ['Menunggu approval', num(list.filter(c => c.status === 'Draft').length), 'status Draft'], ['Paused', num(list.filter(c => c.status === 'Paused').length), 'dengan alasan tercatat'], ['Rencana biaya', jt(list.reduce((s, c) => s + c.budgetPlan, 0)), 'Σ rencana campaign terfilter']]);
  const cardOf = (cp) => { const a = campaignActuals(cp.id); const cn = contentOf(cp.id); const pub = cn.filter(x => ['Published', 'Analysed'].includes(x.stage)).length; return `<article class="card cmp-card"><div class="card-head"><h3><a href="#campaign-detail${qs({ id: cp.id })}">${cp.id} · ${esc(cp.name)}</a></h3>${chip(cp.status, cmpTone(cp.status))}</div><p class="small">${esc(cp.objective)}</p><dl class="def compact"><dt>Periode</dt><dd>${cp.start} – ${cp.end}</dd><dt>Outlet</dt><dd>${cp.outlets.map(shortOutlet).join(', ')}</dd><dt>Budget</dt><dd>${rp(cp.budgetPlan)}</dd><dt>Booking Agu</dt><dd>${num(a.paid)} / target ${num(cp.target.bookings)}</dd><dt>Konten</dt><dd>${pub}/${cn.length} terbit</dd><dt>PIC</dt><dd>${who(cp.pic)}</dd></dl><div class="meter" aria-hidden="true"><span style="width:${Math.min(100, cp.target.bookings ? a.paid / cp.target.bookings * 100 : 0)}%"></span></div><div class="actions">${cmpActions(cp)}</div></article>`; };
  let body = '';
  if (!list.length) body = `<div class="card empty-state" role="status"><h2>Tidak ada campaign untuk filter ini</h2><p>Ubah filter atau buat campaign dari Templates.</p></div>`;
  else if (view === 'overview') body = `<div class="grid g3 cmp-grid">${list.map(cardOf).join('')}</div>`;
  else if (view === 'board') body = `<div class="board" role="list">${CX.CAMPAIGN_FLOW.map(s => { const col = list.filter(c => c.status === s); return `<section class="board-col" role="listitem" aria-label="${s}, ${col.length} campaign"><h3>${s} <span class="c">${col.length}</span></h3>${col.map(cp => `<article class="board-card"><a href="#campaign-detail${qs({ id: cp.id })}"><b>${cp.id}</b> ${esc(cp.name)}</a><small>${cp.start} – ${cp.end} · ${who(cp.pic)}</small><small>${esc(cp.channels.join(', '))}</small><div class="actions">${cmpActions(cp)}</div></article>`).join('') || '<p class="muted small">Kosong</p>'}</section>`; }).join('')}</div>`;
  else if (view === 'calendar') {
    const start = new Date('2026-07-01'), end = new Date('2026-09-30'), span = (end - start) / 864e5;
    const pos = (d) => Math.max(0, Math.min(100, (new Date(d) - start) / 864e5 / span * 100));
    body = card('Kalender campaign · Jul–Sep 2026', `<div class="gantt"><div class="gantt-head"><span></span><div class="gantt-scale"><span>Juli</span><span>Agustus</span><span>September</span></div></div>${list.map(cp => `<div class="gantt-row"><a href="#campaign-detail${qs({ id: cp.id })}">${cp.id} · ${esc(cp.name)}</a><div class="gantt-track"><span class="gantt-bar ${cmpTone(cp.status)}" style="left:${pos(cp.start)}%;width:${Math.max(1.5, pos(cp.end) - pos(cp.start))}%" title="${cp.start} – ${cp.end}">${esc(cp.status)}</span><i class="gantt-today" style="left:${pos(TODAY)}%" title="Hari ini (demo) ${TODAY}"></i></div></div>`).join('')}</div><p class="muted small">Garis tipis = hari ini (demo ${TODAY}). Campaign always-on dipotong ke rentang kalender.</p>`);
  } else if (view === 'list') body = card('Daftar campaign', table(['ID', 'Campaign', 'Outlet', 'Channel', 'PIC', 'Status', 'Periode', 'Rencana biaya', 'Booking Agu / target', 'UTM'], list.map(cp => { const a = campaignActuals(cp.id); return [`<a href="#campaign-detail${qs({ id: cp.id })}">${cp.id}</a>`, esc(cp.name), cp.outlets.map(shortOutlet).join(', '), esc(cp.channels.join(', ')), who(cp.pic), chip(cp.status, cmpTone(cp.status)), `${cp.start} – ${cp.end}`, rp(cp.budgetPlan), `${num(a.paid)} / ${num(cp.target.bookings)}`, `<code>${esc(cp.utm)}</code>`]; })));
  else body = `<div class="grid g2">${card('Template campaign', table(['Template', 'Tujuan', 'Channel', 'Durasi', 'Window atribusi'], CX.TEMPLATES.map(t => [`<b>${t.id}</b> ${esc(t.name)}`, esc(t.objective), esc(t.channels.join(', ')), `${t.days} hari`, `${t.window} hari`])))}
    ${card('Buat campaign dari brief', `<form class="workflow-form stack-form" data-submit="cx:cmp-create" data-after="campaign-detail?id={id}">
      ${sel('template', 'Template', CX.TEMPLATES.map(t => [t.id, t.name]), 'TPL-01')}
      <label>Nama campaign<input name="name" required minlength="4" placeholder="mis. Shanti Morning Ritual"></label>
      <label>Tujuan<input name="objective" placeholder="Kosongkan untuk memakai tujuan template"></label>
      ${sel('outlet', 'Outlet', outlets(), 'OUT-SHT')}
      <label>Mulai<input name="start" type="date" value="2026-09-01"></label><label>Selesai<input name="end" type="date" value="2026-09-30"></label>
      <label>Kode UTM<input name="utm" required placeholder="cmp_shanti_morning"></label>
      <label>Rencana biaya (Rp)<input name="budget" type="number" min="0" value="10000000"></label>
      <label>Target booking<input name="bookings" type="number" min="0" value="30"></label>
      ${sel('pic', 'PIC', CX.PEOPLE.filter(p => p.id.startsWith('MBR-C')).map(p => [p.id, p.name]), 'MBR-C02')}
      <button class="btn">Buat draft campaign</button></form><p class="muted small">Satu kode UTM tidak boleh dipakai dua campaign aktif di outlet yang sama.</p>`)}</div>`;
  return `<div class="heading-row">${bar}</div>` + tabs + k + body;
}, () => 'Campaign Planner');

/* ================= F2-03 Campaign Detail ================= */
register('campaign-detail', (params) => {
  const cp = cx().campaigns.find(c => c.id === params.id) || cx().campaigns[0];
  const a = campaignActuals(cp.id), cn = contentOf(cp.id);
  const reqs = st().requests.filter(r => r.campaign === cp.id);
  const lines = SER.dataset(st()).budgetLines.filter(b => b.campaign === cp.id && b.period === '2026-08');
  const tasks = cx().tasks.filter(t => t.object === cp.id || cn.some(c => c.id === t.object));
  const conv = (n, d) => d ? pct(n / d) : '—';
  return `<a class="back" href="#campaign">‹ Kembali ke Campaign Planner</a>
  <section class="card cmp-head"><div class="card-head"><h2>${cp.id} · ${esc(cp.name)}</h2>${chip(cp.status, cmpTone(cp.status))}<div class="r">${cmpActions(cp)}</div></div>
    <div class="grid g2"><dl class="def"><dt>Tujuan</dt><dd>${esc(cp.objective)}</dd><dt>Audiens</dt><dd>${esc(cp.audience)}</dd><dt>Penawaran</dt><dd>${esc(cp.offer)}</dd><dt>Outlet</dt><dd>${cp.outlets.map(id => esc(H.outletName(id))).join(', ')}</dd></dl>
    <dl class="def"><dt>Periode</dt><dd>${cp.start} – ${cp.end}</dd><dt>Channel</dt><dd>${esc(cp.channels.join(', '))}</dd><dt>PIC</dt><dd>${who(cp.pic)}</dd><dt>Tracking</dt><dd><code>utm_campaign=${esc(cp.utm)}</code> · window ${cp.window} hari<br><small class="muted">Link demo: https://jaensspa.example/book?utm_source=instagram&amp;utm_medium=social&amp;utm_campaign=${esc(cp.utm)}</small></dd><dt>Baseline</dt><dd>${esc(cp.baseline)}</dd></dl></div></section>
  ${metrics([['Lead (Agu)', num(a.leads), `target ${num(cp.target.leads)}`], ['Booking dibayar', num(a.paid), `target ${num(cp.target.bookings)} · ${num(a.refunds)} refund`], ['Revenue POS', jt(a.revenue), `target ${jt(cp.target.revenue)}`], ['Biaya (rencana)', rp(cp.budgetPlan), lines.length ? `aktual ${rp(lines.reduce((s, b) => s + (b.actual || 0), 0))}` : 'belum ada baris budget']])}
  <div class="grid g2">
    ${card('Funnel campaign (Agustus 2026)', H.bar('Lead masuk', num(a.leads), 1) + H.bar('Lead → booking', `${num(a.booked)} · ${conv(a.booked, a.leads)}`, a.leads ? a.booked / a.leads : 0) + H.bar('Booking → dibayar (POS)', `${num(a.paid)}`, a.leads ? a.paid / a.leads : 0) + `<p class="muted small">Revenue dihitung sekali per transaksi POS. ${link('attribution', 'Buka jejak atribusi ›')}</p>`)}
    ${card('Creative & konten', table(['Konten', 'Format', 'Tahap', 'PIC tahap', 'Tenggat'], cn.map(c => [`<a href="#studio${qs({ view: 'board', content: c.id })}">${c.id} · ${esc(c.title)}</a>`, c.format, chip(c.stage), who(CX.stagePic(c)), c.due])) + `<form class="workflow-form" data-submit="cx:cnt-create" data-after="studio?view=board&content={id}">${hidden({ campaign: cp.id })}<label>Konten baru dari brief<input name="title" required minlength="4" placeholder="mis. Reels testimoni tamu"></label>${sel('format', 'Format', ['Reels', 'Carousel', 'Static', 'Story'], 'Reels')}<button class="btn sm">Buat konten</button></form>`)}
  </div>
  <div class="grid g2">
    ${card('Budget & pengajuan', (lines.length ? table(['Baris budget', 'Pagu', 'Komitmen', 'Aktual', 'Sisa'], lines.map(b => [`${b.id}<br><small>${esc(b.name)}</small>`, rp(b.pagu), rp(b.committed), rp(b.actual), rp(b.pagu - b.committed - b.actual)])) : '<p class="muted">Belum ada baris budget Finance untuk campaign ini.</p>') + (reqs.length ? table(['MRF', 'Nominal', 'Status'], reqs.map(r => [r.id, rp(r.amount), chip(r.status)])) : '') + `<p>${cp.id === 'CMP-001' ? link('commercial-budget?view=requests', 'Ajukan biaya ›') : '<span class="muted small">Pengajuan demo tersedia untuk CMP-001 (baris sandbox).</span>'}</p>`)}
    ${card('Tugas terkait (Daily Race)', tasks.length ? table(['Tugas', 'PIC', 'Tenggat', 'Status'], tasks.map(t => [`${t.id} · ${esc(t.action)}`, who(t.pic), t.due, chip(t.status === 'done' ? 'Selesai' : 'Direncanakan', t.status === 'done' ? 'ready' : '')])) : '<p class="muted">Belum ada tugas.</p>')}
  </div>
  <div class="grid g2">
    ${card('Histori status', `<ol class="history">${cp.history.map(x => `<li><b>${x.status}</b> · ${x.at} · ${esc(CX.person(x.by)?.name || x.by)}${x.note ? ` — ${esc(x.note)}` : ''}</li>`).join('')}</ol>`)}
    ${card('Retrospektif', cp.retro ? `<p>${esc(cp.retro)}</p>` : `<p class="muted">Diisi saat campaign ditutup (wajib). Campaign yang dipause tetap menyimpan histori.</p>`)}
  </div>`;
}, (params) => { const cp = CX.ensure(H.state).campaigns.find(c => c.id === params.id); return cp ? `Campaign Detail · ${cp.id}` : 'Campaign Detail'; });

/* ================= F2-04 Content Studio ================= */
const PRIORITY = ['Tinggi', 'Sedang', 'Rendah'];
function dueBucket(c) {
  if (['Published', 'Analysed'].includes(c.stage)) return 'done';
  const d = dayDiff(c.due, TODAY);
  return d < 0 ? 'overdue' : d === 0 ? 'today' : 'upcoming';
}
function studioFilter(params, includeArchived = false) {
  const q = (params.q || '').toLowerCase();
  return cx().content.filter(c => (includeArchived || params.archived === '1' || !c.archived) && (!q || (c.id + ' ' + c.title).toLowerCase().includes(q)) && (!params.pillar || c.pillar === params.pillar) && (!params.pic || Object.values(c.pics).includes(params.pic)) && (!params.priority || c.priority === params.priority) && (!params.campaign || c.campaign === params.campaign) && (!params.platform || c.channels.includes(params.platform)) && (!params.due || dueBucket(c) === params.due) && (!params.stage || c.stage === params.stage));
}
const contentCard = (c, keep) => { const b = dueBucket(c); return `<article class="board-card${keep.content === c.id ? ' sel' : ''}"><a href="#studio${qs({ ...keep, content: c.id })}"><b>${c.id}</b> ${esc(c.title)}</a><small>${c.campaign ? esc(c.campaign) + ' · ' : ''}${esc(c.pillar)} · ${c.format}</small><small>${esc(c.channels.join(', '))}</small><small>PIC tahap: <b>${CX.stagePic(c) ? who(CX.stagePic(c)) : '<span class="bad-t">belum ada</span>'}</b></small><small>${c.priority} · <span class="${b === 'overdue' ? 'bad-t' : b === 'today' ? 'warn-t' : ''}">tenggat ${c.due}${b === 'overdue' ? ' · overdue' : b === 'today' ? ' · hari ini' : ''}</span></small>${c.reviews.length && c.reviews[c.reviews.length - 1].decision === 'revise' && c.stage === 'Editing' ? '<small class="warn-t">Perlu revisi</small>' : ''}</article>`; };
function stageMover(c) {
  const opts = CX.STAGES.filter(s => s !== c.stage && !['Approved', 'Published'].includes(s));
  return `<form class="inline-form" data-submit="cx:cnt-stage">${hidden({ id: c.id })}<label>Ubah tahap <select name="to">${opts.map(s => `<option>${s}</option>`).join('')}</select></label><button class="btn ghost sm">Pindah</button></form>`;
}
function contentPanel(c, keep) {
  const tab = keep.ctab || 'brief';
  const pubs = cx().publications.filter(p => p.content === c.id);
  const assets = c.assets.map(id => cx().assets.find(a => a.id === id)).filter(Boolean);
  const k = { ...keep, content: c.id };
  const tabs = [['brief', 'Brief'], ['checklist', 'Checklist'], ['assets', 'Aset & Versi'], ['review', 'Review'], ['publish', 'Publikasi'], ['analytics', 'Analytics'], ['log', 'Activity Log']];
  let body = '';
  if (tab === 'brief') body = `<dl class="def"><dt>Campaign</dt><dd>${c.campaign ? `<a href="#campaign-detail${qs({ id: c.campaign })}">${esc(H.campaignName(c.campaign))}</a>` : '—'}</dd><dt>Pilar · format</dt><dd>${esc(c.pillar)} · ${c.format}</dd><dt>Channel</dt><dd>${esc(c.channels.join(', '))}</dd><dt>Prioritas · tenggat</dt><dd>${c.priority} · ${c.due}</dd><dt>PIC per tahap</dt><dd>${['planner', 'creator', 'editor', 'reviewer', 'publisher', 'analyst'].map(r => `${r}: <b>${c.pics[r] ? who(c.pics[r]) : '—'}</b>`).join(' · ')}</dd></dl>
    <form class="inline-form" data-submit="cx:cnt-assign">${hidden({ id: c.id })}${sel('role', 'Peran', ['planner', 'creator', 'editor', 'reviewer', 'publisher', 'analyst'], CX.STAGE_ROLE[c.stage])}${sel('pic', 'PIC', CX.PEOPLE.map(p => [p.id, p.name]), CX.stagePic(c) || 'MBR-C02')}<button class="btn ghost sm">Tetapkan PIC</button></form>`;
  else if (tab === 'checklist') body = c.checklist.length ? `<ul class="checklist">${c.checklist.map(([t, d], i) => `<li><button type="button" class="check${d ? ' on' : ''}" data-action="cx:cnt-check" data-id="${c.id}" data-index="${i}" aria-pressed="${d}">${d ? '✓' : ''}</button>${esc(t)}</li>`).join('')}</ul>` : '<p class="muted">Belum ada checklist tahap.</p>';
  else if (tab === 'assets') body = (assets.length ? table(['Aset', 'Format', 'Versi', 'Status'], assets.map(a => [`${a.id} · ${esc(a.title)}`, a.format, 'v' + a.version, chip(a.status, a.status === 'approved' ? 'ready' : 'sandbox')])) : '<p class="muted">Belum ada aset.</p>') + `<div class="actions"><button type="button" class="btn ghost sm" data-action="cx:cnt-asset" data-id="${c.id}">${assets.length ? 'Unggah versi baru (demo)' : 'Tambah aset v1 (demo)'}</button></div><p class="muted small">Perubahan aset setelah persetujuan mengembalikan konten ke Review dan membatalkan jadwal yang belum terbit.</p>`;
  else if (tab === 'review') body = (c.reviews.length ? `<ol class="history">${c.reviews.map(r => `<li><b>${r.decision === 'approve' ? 'Approve' : 'Minta revisi'}</b> v${r.version} · ${r.at} · ${who(r.by)} — ${esc(r.note)}</li>`).join('')}</ol>` : '<p class="muted">Belum ada review.</p>') +
    (c.stage === 'Review' ? `<form class="workflow-form" data-submit="cx:cnt-approve">${hidden({ id: c.id })}<label>Catatan approve<input name="note" placeholder="opsional"></label><button class="btn sm">Approve</button></form><form class="workflow-form" data-submit="cx:cnt-revise">${hidden({ id: c.id })}<label>Catatan revisi<input name="note" required minlength="5" placeholder="Wajib diisi"></label><button class="btn ghost sm">Minta revisi</button></form>`
      : ['Production', 'Editing'].includes(c.stage) ? `<button type="button" class="btn sm" data-action="cx:cnt-submit" data-id="${c.id}">Ajukan review</button>` : '');
  else if (tab === 'publish') body = (pubs.length ? table(['Publikasi', 'Platform', 'Akun', 'Jadwal', 'Status', 'Post ID / URL', 'Aksi'], pubs.map(p => [p.id, p.platform, esc(p.account), p.scheduledAt, chip(p.status, p.status === 'published' ? 'ready' : p.status === 'draft' ? 'bad' : 'sandbox'), p.postId ? `${p.postId}<br><small>${esc(p.url)}</small>` : '—', p.status === 'scheduled' ? `<button type="button" class="btn sm" data-action="cx:pub-publish" data-id="${p.id}">Tandai terbit (simulasi)</button>` : '—'])) : '<p class="muted">Belum ada publikasi.</p>') +
    (c.approvedAt ? `<form class="workflow-form" data-submit="cx:cnt-schedule">${hidden({ id: c.id })}${sel('platform', 'Platform', c.channels, c.channels.find(ch => !pubs.some(p => p.platform === ch && p.status !== 'draft')) || c.channels[0])}<label>Waktu (WITA)<input name="at" type="datetime-local" required value="2026-08-26T18:00"></label><button class="btn sm">Jadwalkan / ubah jadwal</button></form><p class="muted small">Ubah jadwal publikasi tidak menggeser tenggat produksi. Akun dan jam yang sama ditolak sebagai bentrok.</p>` : `<p class="warn-t small">Konten belum disetujui, belum bisa dijadwalkan.</p>`);
  else if (tab === 'analytics') { const r = c.results; body = r ? metrics([['Views', num(r.views)], ['Klik', num(r.clicks)], ['Lead tertaut', num(r.leads)], ['Booking dibayar', `${num(r.bookings)} · ${jt(r.revenue)}`]]) + `<p class="muted small">Lead dan booking dihitung dari ID yang tertaut ke publikasi (UTM/kode). ${c.id === 'CNT-005' ? `Lead sandbox LEAD-001 (Instagram → WhatsApp) berasal dari publikasi ini: ${link('attribution', 'buka jejak')}.` : ''} ${c.stage === 'Published' ? `<button type="button" class="btn ghost sm" data-action="cx:cnt-analyse" data-id="${c.id}">Tandai Analysed</button>` : ''}</p>` : '<p class="muted">Belum terbit. Data tidak tersedia (bukan nol).</p>'; }
  else body = `<ol class="history">${c.log.slice().reverse().map(l => `<li>${l.at} · ${who(l.by)} — ${esc(l.text)}</li>`).join('')}</ol>`;
  return `<aside class="card panel" aria-label="Detail ${c.id}"><div class="card-head"><h2>${c.id} · ${esc(c.title)}</h2>${chip(c.stage)}<a class="r" href="#studio${qs({ ...keep, content: '', ctab: '' })}" aria-label="Tutup detail">✕</a></div>
    <nav class="tabs" aria-label="Detail konten">${tabs.map(([t, l]) => `<a class="tab${t === tab ? ' on' : ''}" href="#studio${qs({ ...k, ctab: t })}">${l}</a>`).join('')}</nav>${body}<div class="panel-foot">${stageMover(c)}</div></aside>`;
}
register('studio', (params) => {
  const view = params.view || 'board';
  const keep = { view, q: params.q, pillar: params.pillar, pic: params.pic, priority: params.priority, campaign: params.campaign, platform: params.platform, due: params.due, stage: params.stage, archived: params.archived, member: params.member, cal: params.cal, ctab: params.ctab, content: params.content };
  const filterKeep = { view, content: params.content, member: params.member, cal: params.cal };
  const list = studioFilter(params);
  const all = cx().content.filter(c => !c.archived);
  const counts = { overdue: all.filter(c => dueBucket(c) === 'overdue').length, today: all.filter(c => dueBucket(c) === 'today').length, upcoming: all.filter(c => dueBucket(c) === 'upcoming').length };
  const bar = toolbar([`<label>Cari<input name="q" value="${esc(params.q || '')}" placeholder="ID atau judul"></label>`, sel('pillar', 'Pilar', [['', 'Semua'], ...CX.PILLARS], params.pillar), sel('pic', 'PIC', [['', 'Semua'], ...CX.PEOPLE.map(p => [p.id, p.name])], params.pic), sel('priority', 'Prioritas', [['', 'Semua'], ...PRIORITY], params.priority), sel('campaign', 'Campaign', [['', 'Semua'], ...cx().campaigns.map(c => [c.id, c.id + ' · ' + c.name])], params.campaign), sel('platform', 'Platform', [['', 'Semua'], ...CX.PLATFORMS], params.platform), sel('stage', 'Tahap', [['', 'Semua tahap'], ...CX.STAGES], params.stage)], filterKeep);
  const chips = `<div class="chips" role="group" aria-label="Tenggat">${[['overdue', 'Overdue', 'bad'], ['today', 'Due today', 'sandbox'], ['upcoming', 'Upcoming', '']].map(([k, l, t]) => `<a class="status-chip ${t}${params.due === k ? ' on' : ''}" href="#studio${qs({ ...keep, due: params.due === k ? '' : k })}">${l} · ${counts[k]}</a>`).join('')}${params.archived === '1' ? `<a class="status-chip on" href="#studio${qs({ ...keep, archived: '' })}">Termasuk arsip ✕</a>` : `<a class="status-chip" href="#studio${qs({ ...keep, archived: '1' })}">Tampilkan arsip</a>`}</div>`;
  const actions = `<div class="studio-actions"><details class="new-content"><summary class="btn sm">+ New Content</summary><form class="workflow-form" data-submit="cx:cnt-create" data-after="studio?view=${view}&content={id}"><label>Judul<input name="title" required minlength="4"></label>${sel('from', 'Sumber', [['blank', 'Dari nol'], ['reference', 'Dari reference'], ['campaign', 'Dari campaign']], 'campaign')}${sel('campaign', 'Campaign', [['', '—'], ...cx().campaigns.map(c => [c.id, c.id + ' · ' + c.name])], 'CMP-001')}${sel('format', 'Format', ['Reels', 'Carousel', 'Static', 'Story'], 'Reels')}${sel('pillar', 'Pilar', CX.PILLARS, CX.PILLARS[0])}${sel('channel', 'Channel', CX.PLATFORMS, 'Instagram')}${sel('pic', 'PIC planner', [['', 'Belum ditentukan'], ...CX.PEOPLE.map(p => [p.id, p.name])], 'MBR-C02')}<label>Tenggat<input type="date" name="due" value="2026-08-31"></label><button class="btn sm">Simpan</button></form></details><button type="button" class="btn ghost sm" data-action="cx:cnt-archive-done">Archive Done</button></div>`;
  /* analytics strip (NB: produktivitas, ketepatan waktu, revisi) */
  const pubs = cx().publications, published = pubs.filter(p => p.status === 'published');
  const onTime = published.filter(p => p.publishedAt && p.publishedAt.slice(0, 16) <= p.scheduledAt.slice(0, 16).replace(/(\d\d):(\d\d)$/, (m, h, mm) => `${h}:${String(Math.min(59, Number(mm) + 15)).padStart(2, '0')}`));
  const k = metrics([['Aset approved unik', num(cx().assets.filter(a => a.status === 'approved').length), 'satu aset bisa dipakai di banyak publikasi'], ['Publikasi terbit', num(published.length), CX.PLATFORMS.map(p => `${p} ${published.filter(x => x.platform === p).length}`).filter(x => !x.endsWith(' 0')).join(' · ') || 'belum ada'], ['On-time rate', pct(SER.div(onTime.length, published.length)), 'terbit ≤15 menit dari jadwal ÷ terbit berjadwal'], ['Revisi', num(cx().content.reduce((s, c) => s + c.reviews.filter(r => r.decision === 'revise').length, 0)), `${num(counts.overdue)} konten overdue`]]);
  const tabs = viewTabs('studio', [['board', 'Board'], ['calendar', 'Calendar'], ['list', 'List', list.length], ['library', 'Library'], ['tasks', 'My Tasks']], view, { ...keep, content: params.content, ctab: params.ctab });
  const open = params.content ? cx().content.find(c => c.id === params.content) : null;
  let body = '';
  if (view === 'board') body = `<div class="board studio-board" role="list">${CX.STAGES.filter(s => !params.stage || s === params.stage).map(s => { const col = list.filter(c => c.stage === s); return `<section class="board-col" role="listitem" aria-label="${s}, ${col.length} konten"><h3>${s} <span class="c">${col.length}</span></h3>${col.map(c => contentCard(c, keep)).join('') || '<p class="muted small">Kosong</p>'}</section>`; }).join('')}</div><p class="muted small">Pindah tahap lewat menu “Ubah tahap” di panel detail (bisa dengan keyboard). Desktop: board digulir horizontal; mobile: pilih tahap di filter.</p>`;
  else if (view === 'calendar') {
    const mode = params.cal === 'publish' ? 'publish' : 'deadline';
    const days = 31, first = new Date('2026-08-01').getDay();
    const items = (d) => { const date = `2026-08-${String(d).padStart(2, '0')}`; return mode === 'deadline' ? list.filter(c => c.due === date).map(c => `<a href="#studio${qs({ ...keep, content: c.id })}" class="cal-item ${dueBucket(c)}">${c.id} · ${esc(c.title)}<small>${who(CX.stagePic(c))} · ${c.stage}</small></a>`) : pubs.filter(p => p.scheduledAt.startsWith(date) && list.some(c => c.id === p.content)).map(p => `<a href="#studio${qs({ ...keep, content: p.content, ctab: 'publish' })}" class="cal-item ${p.status}">${p.platform} ${p.scheduledAt.slice(11)} · ${p.content}<small>${esc(p.account)} · ${p.status}</small></a>`); };
    body = card(`Kalender Agustus 2026 · ${mode === 'deadline' ? 'tenggat tahap' : 'jadwal publikasi'}`, `<div class="row"><a class="tab${mode === 'deadline' ? ' on' : ''}" href="#studio${qs({ ...keep, cal: 'deadline' })}">Tenggat tahap</a><a class="tab${mode === 'publish' ? ' on' : ''}" href="#studio${qs({ ...keep, cal: 'publish' })}">Jadwal publikasi</a></div>
      <div class="cal" role="grid" aria-label="Kalender Agustus 2026">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map(d => `<div class="cal-h" role="columnheader">${d}</div>`).join('')}${'<div class="cal-d empty"></div>'.repeat(first)}${Array.from({ length: days }, (_, i) => { const it = items(i + 1); return `<div class="cal-d${`2026-08-${String(i + 1).padStart(2, '0')}` === TODAY ? ' today' : ''}" role="gridcell"><span class="cal-n">${i + 1}</span>${it.join('')}</div>`; }).join('')}</div><p class="muted small">Zona waktu WITA. Ubah jadwal di tab Publikasi pada detail konten.</p>`);
  } else if (view === 'list') {
    const sort = params.sort || 'due';
    const sorted = list.slice().sort((a, b) => sort === 'stage' ? CX.STAGES.indexOf(a.stage) - CX.STAGES.indexOf(b.stage) : sort === 'priority' ? PRIORITY.indexOf(a.priority) - PRIORITY.indexOf(b.priority) : a.due.localeCompare(b.due));
    body = card('Daftar konten', `<p class="small">Urutkan: ${[['due', 'Tenggat'], ['stage', 'Tahap'], ['priority', 'Prioritas']].map(([s, l]) => s === sort ? `<b>${l}</b>` : `<a href="#studio${qs({ ...keep, sort: s })}">${l}</a>`).join(' · ')}</p>` + table(['ID', 'Judul', 'Campaign', 'Pilar', 'Format', 'Tahap', 'PIC tahap', 'Tenggat', 'Prioritas', 'Channel'], sorted.map(c => [`<a href="#studio${qs({ ...keep, content: c.id })}">${c.id}</a>`, esc(c.title) + (c.archived ? ' <span class="badge">arsip</span>' : ''), c.campaign || '—', esc(c.pillar), c.format, c.stage, CX.stagePic(c) ? who(CX.stagePic(c)) : '<span class="bad-t">—</span>', `<span class="${dueBucket(c) === 'overdue' ? 'bad-t' : ''}">${c.due}</span>`, c.priority, esc(c.channels.join(', '))])));
  } else if (view === 'library') {
    const assets = cx().assets;
    const targets = cx().content.filter(c => !c.archived && !['Published', 'Analysed'].includes(c.stage));
    body = `<div class="library">${assets.map(a => { const used = cx().content.filter(c => c.assets.includes(a.id)); return `<article class="card asset"><div class="thumb ${a.format.toLowerCase()}" aria-hidden="true"><span>${a.format}</span><small>DEMO</small></div><h3>${a.id}</h3><p class="small">${esc(a.title)}</p><p class="small">${esc(cx().brands.find(b => b.id === a.brand)?.name || a.brand)} · v${a.version} · ${chip(a.status, a.status === 'approved' ? 'ready' : 'sandbox')}</p><p class="muted small">Dipakai di: ${used.map(c => `<a href="#studio${qs({ ...keep, view: 'board', content: c.id })}">${c.id}</a>`).join(', ') || '—'}</p>${a.status === 'approved' ? `<form class="inline-form" data-submit="cx:cnt-reuse">${hidden({ asset: a.id })}<label class="sr" for="reuse-${a.id}">Pakai ${a.id} di konten</label><select id="reuse-${a.id}" name="id">${targets.filter(c => !c.assets.includes(a.id)).map(c => `<option value="${c.id}">${c.id}</option>`).join('')}</select><button class="btn ghost sm">Pakai</button></form>` : ''}</article>`; }).join('')}</div><p class="muted small">Thumbnail adalah placeholder berlabel DEMO. Pakai ulang aset approved lewat referensi ID; jumlah aset unik tidak bertambah.</p>`;
  } else {
    const me = params.member || H.prefs.member || 'MBR-C04';
    const mine = cx().content.filter(c => !c.archived && CX.stagePic(c) === me && !['Published', 'Analysed'].includes(c.stage));
    const unassigned = cx().content.filter(c => !c.archived && !CX.stagePic(c) && !['Published', 'Analysed'].includes(c.stage));
    const tasks = cx().tasks.filter(t => t.pic === me);
    const group = (title, rows) => card(`${title} (${rows.length})`, rows.length ? table(['Konten', 'Tahap', 'Tenggat', 'Campaign'], rows.map(c => [`<a href="#studio${qs({ ...keep, view: 'tasks', member: me, content: c.id })}">${c.id} · ${esc(c.title)}</a>`, c.stage, c.due, c.campaign || '—'])) : '<p class="muted">Tidak ada.</p>');
    body = `<form id="filters" class="filters">${hidden({ view: 'tasks' })}${sel('member', 'Anggota', CX.PEOPLE.map(p => [p.id, `${p.name} · ${p.role}`]), me)}</form>
      <div class="grid g2">${group('Overdue', mine.filter(c => dueBucket(c) === 'overdue'))}${group('Due today', mine.filter(c => dueBucket(c) === 'today'))}${group('Upcoming', mine.filter(c => dueBucket(c) === 'upcoming'))}${group('Review ditugaskan', mine.filter(c => c.stage === 'Review'))}</div>
      ${card('Terblokir: tahap tanpa PIC', unassigned.length ? table(['Konten', 'Tahap', 'Tenggat'], unassigned.map(c => [`<a href="#studio${qs({ ...keep, view: 'tasks', content: c.id })}">${c.id} · ${esc(c.title)}</a>`, c.stage, c.due])) : '<p class="muted">Tidak ada.</p>')}
      ${card('Tugas Daily Race saya', tasks.length ? table(['Tugas', 'Sumber', 'Tenggat', 'Status'], tasks.map(t => [`${t.id} · ${esc(t.action)}`, esc(t.source), t.due, chip(t.status === 'done' ? 'Selesai' : 'Direncanakan', t.status === 'done' ? 'ready' : '')])) + `<p class="small">${link('commercial-team', 'Buka Daily Race ›')}</p>` : '<p class="muted">Tidak ada tugas Daily Race.</p>')}
      <p class="muted small">My Tasks dibaca dari PIC tahap pada record konten yang sama, jadi tidak ada tugas ganda. Perpindahan PIC langsung terlihat di sini.</p>`;
  }
  return `<div class="heading-row">${bar}</div>${chips}${actions}${tabs}${k}<div class="studio-wrap${open ? ' has-panel' : ''}"><div class="studio-main">${list.length || view === 'library' || view === 'tasks' ? body : `<div class="card empty-state" role="status"><h2>Tidak ada konten untuk filter ini</h2><p>Ubah filter atau buat konten baru.</p></div>`}</div>${open ? contentPanel(open, keep) : ''}</div>`;
}, () => 'Content Studio');

/* ================= F2-01 Brand & Communications ================= */
register('brand', (params) => {
  const view = params.view || 'foundation';
  const brands = cx().brands.filter(b => !params.brand || b.id === params.brand);
  const keep = { brand: params.brand };
  const bar = toolbar([sel('brand', 'Brand', [['', 'Semua brand'], ...cx().brands.map(b => [b.id, b.name])], params.brand)], { view });
  const tabs = viewTabs('brand', [['foundation', 'Brand Foundation'], ['visibility', 'Brand Visibility'], ['assets', 'Aset'], ['calendar', 'Kalender komunikasi'], ['messages', 'Message Library']], view, keep);
  let body = '';
  if (view === 'foundation') {
    const prog = brands.map(b => ({ b, p: CX.brandProgress(b) }));
    const avg = prog.length ? prog.reduce((s, x) => s + x.p.ratio, 0) / prog.length : null;
    const sel1 = params.open ? cx().brands.find(b => b.id === params.open) : null;
    body = `<div class="grid g4 keep2">${prog.map(({ b, p }) => `<a class="kpi-btn" href="#brand${qs({ ...keep, view, open: b.id })}"><div class="kpi${sel1 && sel1.id === b.id ? ' g-gold' : ''}"><div class="lbl">${esc(b.name)}</div><div class="val">${pct(p.ratio, 0)}</div><div class="sub">${p.done}/${p.total} bobot approved${p.pending.length ? ' · belum: ' + esc(p.pending.join(', ')) : ''}</div></div></a>`).join('')}</div>
      ${card('Narasi progres', `<p>Rata-rata progres ${prog.length} brand <b>${pct(avg, 0)}</b>, dihitung dari bobot milestone yang sudah approved (${CX.BRAND_ELEMENTS.map(e => `${e[1]} ${e[2]}`).join(', ')}). Kartu dan narasi memakai perhitungan yang sama.</p>`)}
      ${sel1 ? card(`Checklist ${esc(sel1.name)}`, table(['Elemen', 'Bobot', 'Status', 'Versi', 'Aksi'], CX.BRAND_ELEMENTS.map(([k, l, w]) => { const [s, v] = sel1.els[k]; const act = s === 'draft' ? ['brand-submit', 'Ajukan review'] : s === 'review' ? ['brand-approve', 'Approve'] : s === 'approved' ? ['brand-revise', 'Revisi (versi baru)'] : null; return [l, w, s === 'none' ? '<span class="muted">tidak berlaku</span>' : chip(s, s === 'approved' ? 'ready' : 'sandbox'), s === 'none' ? '—' : 'v' + v, act ? `<button type="button" class="btn ${act[0] === 'brand-approve' ? '' : 'ghost '}sm" data-action="cx:${act[0]}" data-id="${sel1.id}" data-el="${k}">${act[1]}</button>` : '—']; })) + '<p class="muted small">Revisi membuat versi baru dan mengembalikan elemen ke draft sehingga progres turun sampai di-approve lagi.</p>') : '<p class="muted small">Pilih kartu brand untuk membuka checklist aset.</p>'}`;
  } else if (view === 'visibility') {
    const reqs = cx().offline;
    const approved = reqs.filter(r => r.status !== 'Produksi'), dist = reqs.filter(r => r.status === 'Terdistribusi'), onTime = approved.filter(r => r.done && r.done <= r.due);
    body = metrics([['Desain offline', `${num(approved.length)} / 30`, 'disetujui ÷ target'], ['Terdistribusi', num(dist.length), `${num(dist.reduce((s, r) => s + r.placements, 0))} penempatan (desain unik tidak digandakan)`], ['Tepat waktu', pct(SER.div(onTime.length, approved.length)), 'selesai ≤ tenggat ÷ selesai'], ['Rework', num(reqs.reduce((s, r) => s + r.rework, 0)), 'revisi setelah review']]) +
      card('Permintaan desain offline', table(['Request', 'Peminta', 'Tipe', 'PIC', 'Tenggat', 'Selesai', 'Status', 'Penempatan'], reqs.map(r => [r.id, r.dept, r.type, who(r.pic), r.due, r.done || '—', chip(r.status, r.status === 'Terdistribusi' ? 'ready' : 'sandbox'), num(r.placements)])));
  } else if (view === 'assets') {
    const as = cx().assets.filter(a => !params.brand || a.brand === params.brand);
    body = card('Aset brand berversi', table(['Aset', 'Brand', 'Format', 'Versi', 'Status', 'Dipakai di'], as.map(a => [`${a.id} · ${esc(a.title)}`, esc(cx().brands.find(b => b.id === a.brand)?.name || a.brand), a.format, 'v' + a.version, chip(a.status, a.status === 'approved' ? 'ready' : 'sandbox'), cx().content.filter(c => c.assets.includes(a.id)).map(c => `<a href="#studio${qs({ view: 'library', content: c.id })}">${c.id}</a>`).join(', ') || '—'])) + `<p class="small">${link('studio?view=library', 'Buka Library di Content Studio ›')}</p>`);
  } else if (view === 'calendar') {
    body = card('Kalender komunikasi', table(['Tanggal', 'Komunikasi', 'Audiens', 'Channel', 'Tipe', 'Campaign', 'Lokasi distribusi', 'Status', 'Aksi'], cx().comms.map(m => [m.date, esc(m.title), esc(m.audience), m.channel, m.type, m.campaign ? `<a href="#campaign-detail${qs({ id: m.campaign })}">${m.campaign}</a>` : '—', esc(m.locations.join(', ') || '—'), chip(m.status, m.status === 'Terdistribusi' ? 'ready' : 'sandbox'), m.status !== 'Terdistribusi' ? `<button type="button" class="btn ghost sm" data-action="cx:com-advance" data-id="${m.id}">${({ Draft: 'Ajukan', 'Menunggu approval': 'Setujui', Disetujui: 'Catat distribusi' })[m.status]}</button>` : '—'])));
  } else {
    const ms = cx().messages.filter(m => !params.brand || m.brand === params.brand);
    body = card('Message Library', table(['Pesan', 'Brand', 'Isi', 'Versi', 'Status', 'Aksi'], ms.map(m => [`${m.id} · ${esc(m.title)}`, esc(cx().brands.find(b => b.id === m.brand)?.name), esc(m.text), 'v' + m.version, chip(m.status, m.status === 'approved' ? 'ready' : 'sandbox'), m.status === 'review' ? `<button type="button" class="btn sm" data-action="cx:msg-version" data-id="${m.id}">Approve</button>` : `<form class="inline-form" data-submit="cx:msg-version">${hidden({ id: m.id })}<label class="sr" for="mv-${m.id}">Versi baru ${m.id}</label><input id="mv-${m.id}" name="text" minlength="10" required placeholder="Teks versi baru"><button class="btn ghost sm">Versi baru</button></form>`])));
  }
  return `<div class="heading-row">${bar}</div>` + tabs + body;
}, () => 'Brand & Communications');
})();

/* ================= Commercial sidebar & navigation = Master UI V1.9 =================
   Scope: sidebar + navigation only. Dashboard/screen content is unchanged; existing screens are reached
   through the V1.9 menu and tab structure. Commercial-only styling lives in commercial-v19.css under
   body[data-active-portal="Commercial"] (colours from hawk.css variables, Design Lock). */
(() => {
const H = window.HL;
if (!H) return;
const { esc, qs, card } = H;
/* shells without a static <link> still get the Commercial stylesheet (it is inert outside Commercial) */
if (!document.querySelector('link[href="commercial-v19.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'commercial-v19.css'; document.head.appendChild(l); }
const T = (route, params = {}, label = '', ctx = false) => [route, params, label, ctx];
const MENUS = [
  ['com-my-workspace', 'My Workspace', [['tasks', 'My Tasks', [T('studio', { view: 'tasks' })]], ['requests', 'My Requests'], ['calendar', 'My Calendar'], ['approvals', 'My Approvals'], ['performance', 'My Performance']]],
  ['com-work-management', 'Work Management', [['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar'], ['requests', 'Requests'], ['review', 'Review & Approval']]],
  ['campaign', 'Campaign Management', [['planner', 'Campaign Planner', [T('campaign', { view: 'overview' }, 'Overview'), T('campaign', { view: 'list' }, 'List'), T('campaign-detail', {}, '', true)]], ['board', 'Campaign Board', [T('campaign', { view: 'board' })]], ['calendar', 'Campaign Calendar', [T('campaign', { view: 'calendar' })]], ['performance', 'Campaign Performance'], ['templates', 'Templates', [T('campaign', { view: 'templates' })]]]],
  ['digital', 'Digital Growth', [['ads', 'Paid Advertising', [T('digital', { view: 'ads' })]], ['seo', 'SEO & SEM', [T('digital', { view: 'seo' })]], ['website', 'Website Management'], ['reputation', 'Online Reputation'], ['attribution', 'Audience & Attribution', [T('attribution', {}, 'Audience & Attribution'), T('digital', { view: 'funnel' }, 'Funnel')]], ['research', 'Research & Experiments', [T('digital', { view: 'experiments' }, 'Experiment Board'), T('mentor', {}, 'AI Marketing Mentor')]]]],
  ['com-social', 'Social Media', [['planning', 'Content Planning', [T('brand', { view: 'calendar' }, 'Kalender komunikasi')]], ['publishing', 'Publishing Calendar', [T('social', { view: 'calendar' })]], ['analytics', 'Social Media Analytics', [T('social', { view: 'analytics' }, 'Analytics'), T('social', { view: 'units' }, 'Unit Business Growth')]], ['kol', 'KOL & Endorsement', [T('kol')]], ['inquiries', 'Partnership Inquiries'], ['community', 'Community Management', [T('social', { view: 'inbox' })]]]],
  ['studio', 'Content Creator', [['board', 'Production Board', [T('studio', { view: 'board' })]], ['calendar', 'Production Calendar', [T('studio', { view: 'calendar' })]], ['projects', 'Photo & Video Projects', [T('studio', { view: 'list' })]], ['review', 'Review & Revision']]],
  ['com-branding', 'Branding', [['design-board', 'Design Board'], ['design-requests', 'Design Requests'], ['identity', 'Brand Identity', [T('brand', { view: 'foundation' })]], ['placement', 'Brand Placement', [T('brand', { view: 'visibility' })]], ['design-performance', 'Design Performance']]],
  ['com-sales-b2b', 'Sales B2B', [['activities', 'Sales Activities'], ['visits', 'Partner Visits & Follow-up'], ['target', 'Target & Realization'], ['performance', 'B2B Performance']]],
  ['commercial-budget', 'Budget Management', [['overview', 'Budget Overview', [T('commercial-budget', { view: 'overview' }, 'Overview'), T('commercial-budget', { view: 'campaign' }, 'Campaign Budget')]], ['plan', 'Budget Plan', [T('budget-2027')]], ['finance', 'Finance Status', [T('commercial-budget', { view: 'requests' }, 'Pengajuan'), T('commercial-budget', { view: 'timeline' }, 'Approval Timeline')]], ['recon', 'Reconciliation', [T('commercial-budget', { view: 'recon' })]]]],
  ['com-xrace', 'X-Race & KPI', [['ser', 'SER'], ['vegen', 'Race Vegen'], ['beacon', 'Race Beacon'], ['daily', 'Daily Race', [T('commercial-team')]], ['race2re', 'Race 2 Re'], ['kpi', 'KPI Realization', [T('commercial-kpi')]], ['performance', 'Performance', [T('commercial-status')]]]],
  ['com-reporting', 'Reporting Center', [['sources', 'Report Sources'], ['validation', 'Data Validation', [T('digital', { view: 'quality' })]], ['finance', 'Finance References'], ['preview', 'Report Preview'], ['export', 'Export']]],
  ['com-asset-library', 'Asset Library', [['all', 'All Assets', [T('studio', { view: 'library' })]], ['brand', 'Brand Assets', [T('brand', { view: 'assets' })]], ['photo', 'Photo Library'], ['video', 'Video Library'], ['design', 'Design Assets'], ['templates', 'Templates & References'], ['messages', 'Message Library', [T('brand', { view: 'messages' })]]]],
  ['com-settings', 'Settings', [['references', 'Master References'], ['workflow', 'Workflow Configuration'], ['access', 'User & Access Information'], ['states', 'System States']]]
];
/* default view of each existing route when ?view is absent (read from the screens themselves) */
const DEFAULT_VIEW = { campaign: 'overview', digital: 'funnel', social: 'calendar', studio: 'board', brand: 'foundation', 'commercial-budget': 'overview' };
const isMenu = (route) => MENUS.some(m => m[0] === route);
const routesOf = new Set(MENUS.flatMap(m => (m[2] || []).flatMap(t => (t[2] || []).map(x => x[0]))).concat(MENUS.map(m => m[0])));
const matches = (target, id, params) => {
  if (target[0] !== id) return 0;
  const keys = Object.keys(target[1]);
  if (!keys.length) return 1;
  const eff = { ...params, view: params.view || DEFAULT_VIEW[id] };
  if (id === 'social' && !['calendar', 'inbox', 'analytics', 'units'].includes(eff.view)) eff.view = 'calendar';
  return keys.every(k => String(eff[k]) === String(target[1][k])) ? 2 : 0;
};
/* where am I? → { menu, tab, target, ud } for the current route + params */
function locate(id, params) {
  if (isMenu(id) && !params.cvtab && !params.view && !params.id && !params.content) {
    const m = MENUS.find(x => x[0] === id), t0 = m[2][0];
    return { menu: m, tab: t0, target: t0[2] ? t0[2][0] : null, ud: !t0[2], dflt: true };
  }
  if (isMenu(id) && params.cvtab) { const m = MENUS.find(x => x[0] === id), t = m[2].find(x => x[0] === params.cvtab); if (t && !t[2]) return { menu: m, tab: t, target: null, ud: true }; }
  let best = null;
  MENUS.forEach(m => (m[2] || []).forEach(t => (t[2] || []).forEach(x => { const sc = matches(x, id, params); if (sc && (!best || sc > best.sc)) best = { sc, menu: m, tab: t, target: x }; })));
  if (best) return { menu: best.menu, tab: best.tab, target: best.target, ud: false };
  if (isMenu(id)) { const m = MENUS.find(x => x[0] === id), t0 = m[2][0]; return { menu: m, tab: t0, target: t0[2] ? t0[2][0] : null, ud: !t0[2], dflt: true }; }
  return null;
}
/* keep filters (range/period/outlet…) when the target tab stays on the current route; drop tab-identity params */
const KEEP_OFF = ['view', 'cvtab', 'id', 'content', 'ctab'];
const carry = (route, p) => { const cur = H.parseHash(); if (cur.id !== route) return p; const kept = {}; Object.entries(cur.params).forEach(([k, v]) => { if (!KEEP_OFF.includes(k)) kept[k] = v; }); return { ...kept, ...p }; };
const linkOf = (route, p) => '#' + route + qs(carry(route, p));
const hrefOf = (menu, tab) => tab[2] ? linkOf(tab[2][0][0], tab[2][0][1]) : linkOf(menu[0], { cvtab: tab[0] });
function tabBar(loc) {
  const [, name, tabs] = loc.menu;
  const row = `<nav class="tabs cv-tabs" aria-label="${esc(name)}">${tabs.map(t => { const on = t === loc.tab; return `<a class="tab${on ? ' on' : ''}" href="${hrefOf(loc.menu, t)}" data-cvtab="${t[0]}" ${on ? 'aria-current="page"' : ''}>${esc(t[1])}</a>`; }).join('')}</nav>`;
  const list = (loc.tab[2] || []).filter(x => !x[3]);
  const sub = list.length > 1 ? `<nav class="cv-subtabs" aria-label="${esc(loc.tab[1])}">${list.map(x => { const on = x === loc.target; return `<a class="${on ? 'on' : ''}" href="${linkOf(x[0], x[1])}" ${on ? 'aria-current="page"' : ''}>${esc(x[2])}</a>`; }).join('')}</nav>` : '';
  return row + sub;
}
const underDev = (menu, tab) => `<section class="card empty-state cv-unavailable cv-underdev" role="status"><h2>Under Development</h2><p>Tab <b>${esc(tab[1])}</b> di menu <b>${esc(menu[1])}</b> sudah tersedia di struktur navigasi Master UI V1.9, tetapi fungsinya belum dikembangkan. Halaman ini tidak menampilkan data atau aksi.</p></section>`;
const plannedCard = (code) => { const s = (H.SCREENS || []).find(x => x[0] === code); return card('Belum dibuat', `<p>Layar ${code} termasuk kontrak Fase ${s ? s[2] : '—'}. Belum ada interaksi di layar ini.</p>`); };
H.HOOKS.navParent = (id) => { if (id === 'commercial-drill') return 'commercial'; const l = locate(id, H.parseHash().params); return l ? l.menu[0] : null; };
/* wrap after every Commercial script has registered its screens (marketing.js, budget2027.js load later) */
const FALLBACK = { 'commercial-team': () => H.teams('Commercial'), 'commercial-kpi': () => plannedCard('F6-04'), 'commercial-status': () => plannedCard('F6-07') };
function wrapAll() {
  routesOf.forEach(route => {
    const orig = H.REGISTRY[route] || FALLBACK[route] || null;
    const page = (params) => {
      const loc = locate(route, params);
      if (!loc) return orig ? orig(params) : '';
      if (loc.ud) return tabBar(loc) + underDev(loc.menu, loc.tab);
      const [r, p] = loc.target;
      const fn = r === route ? orig : (H.REGISTRY[r] && H.REGISTRY[r].__cvOrig) || H.REGISTRY[r] || FALLBACK[r];
      const args = loc.dflt ? { ...params, ...p } : params;
      const hide = Object.keys(p).length > 0;
      return tabBar(loc) + `<div class="cv-tab-content${hide ? ' cv-hide-inner' : ''}">${fn ? fn(args) : ''}</div>`;
    };
    if (orig) Object.keys(orig).forEach(k => { page[k] = orig[k]; });
    page.__cvOrig = orig;
    const detail = (p) => (route === 'campaign-detail') || (route === 'kol' && p.id);
    page.title = (p) => { const l = locate(route, p || {}); return detail(p || {}) && orig && orig.title ? orig.title(p) : l ? l.menu[1] : (orig && orig.title ? orig.title(p) : route); };
    H.REGISTRY[route] = page;
  });
}
/* V1.9 sidebar portal switcher ("Commercial ⌄" under the HAWK ERP brand). Opens the existing portal picker;
   shown only on the Commercial portal (CSS). */
function portalSwitch() {
  const brand = document.querySelector('#sidebar #portal');
  if (!brand || document.querySelector('.cv-portal-switch')) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'cv-portal-switch';
  b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-controls', 'picker'); b.setAttribute('aria-label', 'Portal aktif Commercial, pilih portal');
  b.innerHTML = '<span>Commercial</span><span class="cv-chev" aria-hidden="true">⌄</span>';
  b.addEventListener('click', () => brand.click());
  brand.insertAdjacentElement('afterend', b);
}
H.HOOKS.boot = [...(H.HOOKS.boot || []), wrapAll, portalSwitch];
})();

/* ================= Commercial Overview = Master UI V1.9 =================
   Page header → report filters → report navigation (11 reports) → selected report, all inside Overview.
   Executive Performance Summary is the default report; it reads the same SER summary, metric definitions,
   drill-downs and Executive Insight actions as before (no formula changes). Reports backed by an existing
   Commercial screen render that screen inside Overview (the user stays on Overview); reports without a data
   source show "Data Not Available". Visual identity stays on hawk.css tokens (Design Lock D1); styling lives in
   commercial-v19.css under body[data-active-portal="Commercial"]. */
(() => {
const H = window.HL;
if (!H || typeof SER === 'undefined') return;
const { esc, num, rp, jt, pct, dec, qs, table } = H;

/* [key, V1.9 report name, existing screen rendered inside Overview: [route, params] | null, source label] */
const REPORTS = [
  ['exec', 'Executive Performance Summary', null, ''],
  ['funnel', 'Marketing Funnel Overview', ['digital', { view: 'funnel' }], 'Digital Growth · Funnel (F2-05)'],
  ['ads', 'Ads Performance & Profitability', ['digital', { view: 'ads' }], 'Digital Growth · Paid Advertising (F2-05)'],
  ['seo', 'SEO Funnel Performance & Execution', ['digital', { view: 'seo' }], 'Digital Growth · SEO & SEM (F2-05)'],
  ['social', 'Social Media Performance Overview', ['social', { view: 'analytics' }], 'Social Media · Analytics (F2-06)'],
  ['units', 'Unit Business Social Growth', ['social', { view: 'units' }], 'Social Media · Unit Business Growth (F2-06)'],
  ['content', 'Content Production Report', ['studio', { view: 'board' }], 'Content Creator · Production Board (F2-04)'],
  ['design', 'Commercial Design Report', null, ''],
  ['website', 'Website Project Execution', null, ''],
  ['partnership', 'Sales & Partnership Development', null, ''],
  ['kol', 'Media Partner & KOL Performance', ['kol', { view: 'performance' }], 'Social Media · KOL & Endorsement (F2-07)']
];
const NO_SOURCE = ['design', 'website', 'partnership'];

/* ---- F02 date reference. Two modes, kept separate:
   • demo   (sandbox, today): reference date = CX.TODAY (fallback 2026-08-22) so the SER demo stays deterministic;
   • actual (future real-data source): reference date = today's date in WITA (UTC+8) from the system clock.
   Rule in both modes: start of the reference month … yesterday; on the 1st, the previous full month.
   Only this Overview reads it; the global demo clock (CX.TODAY) and other portals are untouched. ---- */
const CLOCK = { mode: 'demo', demoRef: (typeof CX !== 'undefined' && CX.TODAY) || '2026-08-22' };
const witaToday = (now = Date.now()) => new Date(now + 8 * 3600 * 1000).toISOString().slice(0, 10);
const refDate = (mode = CLOCK.mode, now) => mode === 'actual' ? witaToday(now) : CLOCK.demoRef;
/* F03: shape check, then a real calendar date (no RangeError: getTime() is checked before toISOString()) */
const isDate = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || ''));
const addDays = (v, n) => { const d = new Date(v + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthEnd = (m) => addDays(addDays(m + '-01', 32).slice(0, 8) + '01', -1);
function defaultRange(ref = refDate()) {
  if (ref.slice(8) === '01') { const end = addDays(ref, -1); return { start: end.slice(0, 8) + '01', end }; }
  return { start: ref.slice(0, 8) + '01', end: addDays(ref, -1) };
}
/* → { start, end, period, error, partial, legacy }. SER data is monthly: a range inside one month reads that
   month; a range across months has no data (no artificial split or aggregation). */
function resolveRange(params, ref = refDate()) {
  const yest = addDays(ref, -1);
  if (!params.start && !params.end && params.period) {
    /* legacy/drill links: period=YYYY-MM (kept so every existing link back to Overview still works) — validated too */
    if (!isMonth(params.period)) return { ...defaultRange(ref), ...periodOf(defaultRange(ref)), error: 'Periode pada tautan tidak valid (' + params.period + ').' };
    const start = params.period + '-01';
    /* a month after the reference date is only accepted when the dataset lists it (e.g. SER's open month, shown as "—") */
    if (start > yest && !(typeof SER !== 'undefined' && SER.PERIODS.some(p => p.id === params.period))) return { ...defaultRange(ref), ...periodOf(defaultRange(ref)), error: 'Periode pada tautan belum berjalan (' + params.period + ').' };
    if (start > yest) return { start, end: monthEnd(params.period), period: params.period, error: '', legacy: true, partial: false };
    const end = monthEnd(params.period);
    return { start, end: end > yest ? yest : end, period: params.period, error: '', legacy: true, partial: end > yest };
  }
  let start = params.start, end = params.end, error = '';
  if (start || end) {
    if (!start || !end) error = 'Start Date dan End Date wajib diisi berdua.';
    else if (!isDate(start) || !isDate(end)) error = 'Tanggal tidak valid. Isi Start Date dan End Date dengan tanggal kalender yang benar.';
    else if (start > end) error = 'Start Date tidak boleh setelah End Date.';
    else if (end > yest) error = 'End Date paling lambat kemarin (' + yest + ', WITA).';
  }
  if (!start && !end || error) ({ start, end } = defaultRange(ref));
  return { start, end, ...periodOf({ start, end }), error };
}
function periodOf({ start, end }) {
  const m = start.slice(0, 7) === end.slice(0, 7) ? start.slice(0, 7) : null;
  return { period: m, partial: !!m && (start !== m + '-01' || end !== monthEnd(m)) };
}
const REF = refDate();

const fmtD = (v) => { const [y, m, d] = v.split('-'); return `${Number(d)} ${SER.MONTHS[Number(m) - 1]} ${y}`; };
const hiddenInputs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
const ovParams = (R, f, params, extra = {}) => ({ start: R.start, end: R.end, outlet: f.outlet !== 'all' ? f.outlet : '', report: params.report && params.report !== 'exec' ? params.report : '', state: params.state && params.state !== 'normal' ? params.state : '', ...extra });

function reportFilters(R, f, params) {
  return `<form class="cv-filters" id="cv-range" aria-label="Filter laporan" data-cv-range>
    <label>View by Team <select name="team" disabled aria-describedby="cv-scope-note"><option>All Commercial</option></select></label>
    <label>View by Member <select name="member" disabled aria-describedby="cv-scope-note"><option>All Members</option></select></label>
    <label>Start Date <input type="date" name="start" value="${R.start}" max="${addDays(REF, -1)}" required></label>
    <label>End Date <input type="date" name="end" value="${R.end}" max="${addDays(REF, -1)}" required></label>
    ${hiddenInputs({ outlet: f.outlet !== 'all' ? f.outlet : '', report: params.report && params.report !== 'exec' ? params.report : '', state: params.state && params.state !== 'normal' ? params.state : '' })}
    <div class="cv-filter-actions"><button type="submit" class="btn primary">Apply</button><button type="button" class="btn ghost" data-action="nav:com-reset">Reset</button></div>
  </form>
  ${R.error ? `<p class="field-error" role="alert">${esc(R.error)} Rentang default dipakai.</p>` : ''}
  <p class="cv-scope-note muted small" id="cv-scope-note">View by Team &amp; Member belum aktif: data per tim dan per anggota belum tersedia, jadi angka laporan adalah total Commercial (tidak diatribusikan ke individu). ${CLOCK.mode === 'demo' ? `Tanggal acuan demo ${fmtD(REF)} (WITA); default = awal bulan s.d. kemarin.` : 'Default = awal bulan berjalan s.d. kemarin (WITA).'}</p>`;
}
function reportNav(current, R, f, params) {
  return `<nav class="cv-reports" aria-label="Report navigation">${REPORTS.map(([k, name]) => {
    const on = k === current;
    return `<a class="cv-report-link${on ? ' selected' : ''}" href="#commercial${qs(ovParams(R, f, params, { report: k === 'exec' ? '' : k, state: '' }))}" data-report="${k}" ${on ? 'aria-current="page"' : ''}>${esc(name)}</a>`;
  }).join('')}</nav>`;
}
/* Outlet & data-condition filters (existing functions) sit in the report head, auto-applied by the existing #filters handler */
function contextFilters(R, f, params) {
  return `<form id="filters" class="filters cv-context" aria-label="Filter outlet dan kondisi data">${hiddenInputs({ start: R.legacy ? '' : R.start, end: R.legacy ? '' : R.end, period: R.legacy ? R.period : '', report: params.report && params.report !== 'exec' ? params.report : '' })}
    <label>Outlet <select name="outlet"><option value="all">Semua outlet</option>${SER.OUTLETS.map(o => `<option value="${o.key}" ${o.key === f.outlet ? 'selected' : ''}>${o.name}</option>`).join('')}</select></label>
    ${H.condSelect(params.state || 'normal')}
  </form>`;
}
const panel = (title, more, body, cls = '') => `<section class="card cv-panel ${cls}"><div class="card-head"><h2>${title}</h2>${more || ''}</div><div class="cv-body">${body}</div></section>`;
const more = (href) => `<a href="${href}">Rincian ›</a>`;
function rangeLine(R, f) {
  const out = f.outlet === 'all' ? 'Semua outlet' : SER.OUTLETS.find(o => o.key === f.outlet).name;
  const per = R.period && SER.PERIODS.find(p => p.id === R.period);
  const src = !R.period ? '' : per ? (R.partial ? ` · data SER per bulan: menampilkan ${per.label} (bulan penuh), rincian harian belum tersedia` : ` · ${per.label}`) : '';
  return `<p class="cv-range-line">${R.start} – ${R.end} · WITA · ${esc(out)}${esc(src)} · dibandingkan bulan sebelumnya</p>`;
}

/* ---- chart helpers (Master UI V1.9 presentation; colours from hawk.css tokens — Design Lock D1) ---- */
const PALETTE = ['var(--p-people)', 'var(--gold)', 'var(--info)', 'var(--p-profit)', 'var(--p-place)', 'var(--violet)', 'var(--bronze)', 'var(--p-process)', 'var(--warn)', 'var(--p-facility)', 'var(--muted)'];
const BRANCH_COLORS = ['var(--p-facility)', 'var(--gold)', 'var(--p-people)', 'var(--p-profit)'];
const shareTxt = (v, t) => t ? num(v / t * 100, 1) + '%' : '—';
/* Top 10 + Other: when there are 10 or fewer categories all are shown as-is (no artificial grouping) */
function top10(items) {
  if (items.length <= 10) return items;
  const rest = items.slice(10);
  return items.slice(0, 10).concat([{ key: 'other', label: `Other (${rest.length} lainnya)`, value: rest.reduce((s, x) => s + x.value, 0), href: rest[0].hrefAll || items[0].hrefAll }]);
}
/* ranked pie / donut + list (V1.9 "ranked-pie"): Category | Share, value as small text; each row drills down */
function rankedPie(items, total, fmtV, label, donutChart) {
  let off = 0;
  const r = donutChart ? 36 : 25, sw = donutChart ? 19 : 50;
  const segs = items.filter(i => i.value > 0).map((it, i) => { const len = total ? it.value / total * 100 : 0; const s = `<circle cx="50" cy="50" r="${r}" fill="none" style="stroke:${PALETTE[i % PALETTE.length]}" stroke-width="${sw}" pathLength="100" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"><title>${esc(it.label)}: ${fmtV(it.value)} (${shareTxt(it.value, total)})</title></circle>`; off += len; return s; }).join('');
  return `<div class="cv-ranked"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(label)}: ${items.map(it => esc(it.label) + ' ' + shareTxt(it.value, total)).join('; ')}">${donutChart ? '<circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--line-2)" stroke-width="19"/>' : ''}${segs}</svg>
  <div class="cv-ranked-list"><div class="cv-ranked-head"><span>Category</span><b>Share</b></div>${items.map((it, i) => `<a href="${it.href}"><i style="background:${it.value > 0 ? PALETTE[items.filter(x => x.value > 0).indexOf(it) % PALETTE.length] : 'var(--line)'}"></i><span>${esc(it.label)} <small>${fmtV(it.value)}</small></span><b>${shareTxt(it.value, total)}</b></a>`).join('')}</div></div>`;
}
/* Annual Revenue Comparison: line + area chart (area under the current year), full-Rupiah axis.
   Months without data are not plotted (no artificial values). */
const YEAR_COLORS = { y2023: 'var(--line)', y2024: 'var(--muted)', y2025: 'var(--p-facility)', y2026: 'var(--gold)' };
function annualChart(rows, f) {
  const keys = ['y2023', 'y2024', 'y2025', 'y2026'];
  const vals = rows.flatMap(r => keys.map(k => r[k])).filter(v => v !== null);
  const step = 1e9, max = Math.max(step, Math.ceil(Math.max(1, ...vals) / step) * step);
  const W = 760, Hh = 520, L = 132, R = 20, T = 16, B = 34;
  const x = i => L + i * (W - L - R) / 11, y = v => T + (max - v) * (Hh - T - B) / max;
  const pts = k => rows.map((r, i) => [i, r[k]]).filter(p => p[1] !== null);
  const segs = k => { const out = []; let cur = []; rows.forEach((r, i) => { if (r[k] === null) { if (cur.length) out.push(cur); cur = []; } else cur.push([i, r[k]]); }); if (cur.length) out.push(cur); return out; };
  const cur = pts('y2026');
  const area = cur.length ? `<path d="M${x(cur[0][0])} ${y(0)} ${cur.map(([i, v]) => `L${x(i)} ${y(v)}`).join(' ')} L${x(cur[cur.length - 1][0])} ${y(0)}Z" style="fill:var(--gold)" opacity=".13"/>` : '';
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const last = cur.length ? rows[cur[cur.length - 1][0]].label : '';
  return `<div class="cv-legend cv-plot-legend">${keys.map(k => `<span><i style="background:${YEAR_COLORS[k]}"></i>${k.slice(1)}</span>`).join('')}</div>
  <a class="chart-link cv-annual-link" href="${H.drillHref('annual', f)}" aria-label="Buka rincian revenue bulanan"><svg class="cv-area" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Revenue bulanan 2023 sampai 2026 dalam Rupiah. Nilai lengkap ada di tabel di bawah grafik.">
  ${ticks.map(v => `<path d="M${L} ${y(v)}H${W - R}" style="stroke:var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" style="fill:var(--muted)">${rp(v)}</text>`).join('')}
  ${area}
  ${keys.map(k => segs(k).map(s => `<polyline points="${s.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}" fill="none" style="stroke:${YEAR_COLORS[k]}" stroke-width="${k === 'y2026' ? 2.7 : 1.7}"/>`).join('') + pts(k).map(([i, v]) => `<circle cx="${x(i)}" cy="${y(v)}" r="${k === 'y2026' ? 3.3 : 2}" style="fill:${YEAR_COLORS[k]}"><title>${rows[i].label} ${k.slice(1)}: ${rp(v)}</title></circle>`).join('')).join('')}
  ${rows.map((r, i) => `<text x="${x(i)}" y="${Hh - 9}" font-size="12" text-anchor="middle" style="fill:var(--muted)">${r.label}</text>`).join('')}</svg></a>
  <p class="cv-note">2026 aktual sampai ${esc(last)}; bulan tanpa data tidak diplot. Sumbu dalam Rupiah penuh.</p>
  <details class="cv-details"><summary>Lihat tabel revenue bulanan</summary>${table(['Bulan', '2026', '2025', '2024', '2023', 'Sumber 2026'], rows.map(r => [r.label, ...['y2026', 'y2025', 'y2024', 'y2023'].map(k => r[k] === null ? '—' : rp(r[k])), r.source2026]))}</details>`;
}
/* Budget Realization donut: realization + open commitment on the envelope; remaining = pagu − commitment − realization */
function budgetDonut(c, f, sb) {
  const real = Math.max(0, Math.min(100, (c.realization || 0) * 100)), comm = Math.max(0, Math.min(100 - real, SER.div(c.committed, c.pagu) * 100 || 0));
  return `<div class="cv-budget"><svg viewBox="0 0 100 100" role="img" aria-label="Realisasi ${pct(c.realization)} dari pagu">
    <circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--line-2)" stroke-width="19"/>
    <circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--gold)" stroke-width="19" pathLength="100" stroke-dasharray="${real} 100" transform="rotate(-90 50 50)"><title>Realisasi ${rp(c.actual)}</title></circle>
    ${comm ? `<circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--champagne)" stroke-width="19" pathLength="100" stroke-dasharray="${comm} 100" stroke-dashoffset="${-real}" transform="rotate(-90 50 50)"><title>Komitmen terbuka ${rp(c.committed)}</title></circle>` : ''}
    <text x="50" y="49" text-anchor="middle" font-size="17" font-weight="650" style="fill:var(--ink)">${num(real, 0)}%</text><text x="50" y="61" text-anchor="middle" font-size="8" style="fill:var(--muted)">Realisasi</text></svg>
    <dl><div><dt>Total Budget (pagu)</dt><dd>${rp(c.pagu)}</dd></div><div><dt><i style="background:var(--gold)"></i>Realisasi</dt><dd>${rp(c.actual)}</dd></div><div><dt><i style="background:var(--champagne)"></i>Komitmen terbuka</dt><dd>${rp(c.committed)}</dd></div><div><dt><i style="background:var(--line-2)"></i>Sisa tersedia</dt><dd>${rp(c.remaining)}</dd></div></dl></div>
  <p class="cv-note">Sisa tersedia = pagu − komitmen − realisasi. ${c.ids.includes('OUT-UBD') && f.period === '2026-08' ? `Termasuk CMP-001 dari sandbox: komitmen ${rp(sb.committed)}, realisasi ${rp(sb.actual)}.` : ''} <a href="#commercial-budget${qs({ period: f.period, outlet: f.outlet })}">Buka Commercial Budget ›</a></p>`;
}
/* ROMI: one definition per chart (ROMI kontribusi), previous vs selected month; other ratios stay contextual */
function romiPanel(c, p, f) {
  const prevLbl = SER.MONTHS[Number(SER.prevPeriod(f.period).slice(5)) - 1], curLbl = SER.MONTHS[Number(f.period.slice(5)) - 1];
  const bars = [[prevLbl, p.hasData ? p.romi : null, 'var(--line)'], [curLbl, c.romi, 'var(--gold)']];
  const max = Math.max(...bars.map(b => b[1] || 0), 0.0001);
  return `<span class="cv-kicker">ROMI kontribusi</span><div class="cv-value">${dec(c.romi)}×</div><div class="cv-delta">${H.delta(c.romi, p.hasData ? p.romi : null)}</div>
  <div class="cv-mini" role="img" aria-label="ROMI kontribusi ${bars.map(b => b[0] + ' ' + (b[1] === null ? 'tidak ada data' : dec(b[1]) + '×')).join(', ')}">${bars.map(([l, v, col]) => `<div><b>${v === null ? '—' : dec(v) + '×'}</b><i style="height:${v === null ? 0 : Math.max(4, v / max * 52)}px;background:${col}"></i></div>`).join('')}</div>
  <div class="cv-mini-x" aria-hidden="true">${bars.map(b => `<span>${b[0]}</span>`).join('')}</div>
  <p class="cv-note">(Kontribusi teratribusi − biaya marketing) ÷ biaya marketing · kontribusi ${rp(c.contribution)} · biaya ${rp(c.actual)}.</p>
  <dl class="cv-defs"><div><dt>ROMI warisan SER</dt><dd>${dec(c.romiLegacy)}× <small>(revenue ÷ biaya)</small></dd></div><div><dt>ROAS iklan</dt><dd>${dec(c.roas)}×</dd></div><div><dt>CAC</dt><dd>${rp(c.cac)} · ${num(c.newCustomers)} pelanggan baru</dd></div></dl>`;
}
/* Cancellation Reason by Branch: horizontal stacked bars, one row per reason, one segment per branch (existing counts only) */
function cancelBars(cancel, f) {
  const reasons = SER.LOST_REASONS.map(r => ({ r, total: cancel.reduce((s, x) => s + (x.reasons[r] || 0), 0) })).filter(x => x.total > 0).sort((a, b) => b.total - a.total);
  const shown = reasons.slice(0, 8), rest = reasons.slice(8);
  const rows = shown.map(x => ({ label: x.r, href: H.drillHref('cancel', f, { q: x.r }), parts: cancel.map(b => b.reasons[x.r] || 0), total: x.total }))
    .concat(rest.length ? [{ label: `Lainnya (${rest.length} alasan)`, href: H.drillHref('cancel', f), parts: cancel.map(b => rest.reduce((s, x) => s + (b.reasons[x.r] || 0), 0)), total: rest.reduce((s, x) => s + x.total, 0) }] : []);
  const max = Math.max(1, ...rows.map(r => r.total));
  return `<div class="cv-legend">${cancel.map((b, i) => `<a href="${H.drillHref('cancel', f, { branch: b.outlet })}"><i style="background:${BRANCH_COLORS[i % 4]}"></i>${esc(b.name)}</a>`).join('')}</div>
  <div class="cv-hbars" role="list">${rows.map(r => `<a class="cv-hbar" role="listitem" href="${r.href}" aria-label="${esc(r.label)}: ${r.total} kejadian (${cancel.map((b, i) => esc(b.name) + ' ' + r.parts[i]).join(', ')})"><span class="cv-hbar-l">${esc(r.label)}</span><span class="cv-hbar-t"><span class="cv-hbar-s" style="width:${r.total / max * 100}%">${r.parts.map((v, i) => v ? `<i style="flex:${v};background:${BRANCH_COLORS[i % 4]}" title="${esc(cancel[i].name)}: ${v}">${v >= 6 ? v : ''}</i>` : '').join('')}</span></span><b>${r.total}</b></a>`).join('')}</div>
  <p class="cv-note">Jumlah kejadian per alasan (inquiry lost + booking batal), dipecah per outlet.</p>
  <details class="cv-details"><summary>Rincian per outlet dan semua alasan</summary>${table(['Outlet', 'Inquiry lost', 'Booking batal', 'Total'], cancel.map(x => [`<a href="${H.drillHref('cancel', f, { branch: x.outlet })}">${esc(x.name)}</a>`, num(x.lost), num(x.cancelled), `<b>${num(x.total)}</b>`]))}${table(['Alasan', ...cancel.map(x => esc(x.name)), 'Total'], reasons.map(x => [x.r, ...cancel.map(b => num(b.reasons[x.r] || 0)), `<b>${num(x.total)}</b>`]))}</details>`;
}
/* Executive Insight: four V1.9 groups, each sentence computed from the same summary (no unsupported claims);
   existing findings → hypothesis → action → PIC → review → "Buat tindakan" stay in the contextual detail. */
function insightGroups(S, f) {
  const c = S.cur, p = S.prev;
  const ch = (a, b) => (a === null || b === null || !b) ? null : a / b - 1;
  const dir = (v, up = 'naik', down = 'turun') => v === null ? 'tanpa pembanding' : `${v >= 0 ? up : down} ${num(Math.abs(v) * 100, 1)}%`;
  const out = [];
  out.push(['Revenue & Customer Volume', `Revenue ${dir(ch(c.revenue, p.revenue))} vs bulan lalu menjadi ${rp(c.revenue)}; pelanggan unik ${dir(ch(c.customers, p.customers))}. Revenue per guest ${dir(ch(c.rpg, p.rpg))}.`]);
  out.push(['Marketing Efficiency', `ROMI kontribusi ${dec(c.romi)}× (${dir(ch(c.romi, p.hasData ? p.romi : null))} vs bulan lalu). Realisasi budget ${pct(c.realization)} dari pagu ${rp(c.pagu)}; ROAS iklan ${dec(c.roas)}×.`]);
  const g = S.groups.filter(x => x.key !== 'Tidak diketahui').sort((a, b) => b.revenue - a.revenue)[0];
  const k = S.countries.filter(x => !['Tidak diketahui', 'Lainnya'].includes(x.key)).sort((a, b) => b.customers - a.customers)[0];
  out.push(['Acquisition & Audience', g ? `${g.key} menyumbang revenue terbesar (${shareTxt(g.revenue, c.revenue)}).${k ? ` ${k.key} memimpin jumlah pelanggan (${shareTxt(k.customers, c.customers)}).` : ''} Coverage atribusi ${pct(c.coverage)}.` : 'Data channel belum tersedia untuk filter ini.']);
  const reasons = SER.LOST_REASONS.map(r => ({ r, n: S.cancel.reduce((s, x) => s + (x.reasons[r] || 0), 0) })).sort((a, b) => b.n - a.n);
  const top = reasons[0], br = top && top.n ? S.cancel.slice().sort((a, b) => (b.reasons[top.r] || 0) - (a.reasons[top.r] || 0))[0] : null;
  out.push(['Operational Opportunity', top && top.n ? `${top.r} adalah alasan lost/batal terbanyak (${num(top.n)} kejadian), tertinggi di ${br.name} (${num(br.reasons[top.r])}). Koordinasikan tindak lanjut dengan Operational.` : 'Tidak ada inquiry lost atau booking batal pada filter ini.']);
  return out;
}
function insightPanel(S, f) {
  const c = S.cur, p = S.prev;
  if (!c.hasData || !p.hasData) return `<p>Data tidak cukup untuk membuat insight pada filter ini. Pilih periode atau outlet yang sudah punya transaksi POS.</p>`;
  const n = H.insightCount ? H.insightCount(S, f) : null;
  return `<div class="cv-insights">${insightGroups(S, f).map(([t, s]) => `<div><b>${t}</b><p>${s}</p></div>`).join('')}</div>
  <details class="cv-details cv-insight-detail"><summary>Temuan, hipotesis &amp; tindakan${n ? ` (${n})` : ''}</summary>${H.insight(S, f)}</details>`;
}

function execSummary(R, f, params) {
  const state = H.state, S = SER.summary(state, f.period, f.outlet), c = S.cur, p = S.prev;
  const role = H.prefs.role, roleName = (H.ROLES.find(r => r[0] === role) || [, role])[1];
  const roleLine = `<p class="cv-role"><b>Ringkasan ${esc(roleName)}:</b> ${H.ROLE_SUMMARY[role] || ''} <span class="cv-role-links"><a href="${H.drillHref('revenue', f)}">Rincian revenue</a> · <a href="#commercial-budget${qs({ period: f.period, outlet: f.outlet })}">Commercial Budget</a> · <a href="#screens">Peta layar</a></span></p>`;
  const head = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}<span class="badge demo">DATA DEMO</span></div>`;
  const missing = c.missingTarget && c.missingTarget.length;
  /* three V1.9 KPIs (full Rupiah); existing metrics kept as contextual detail lines, each with its own drill-down */
  const ctx = (metric, label, value) => `<a class="cv-ctx" href="${H.drillHref(metric, f)}">${label} <b>${value}</b></a>`;
  const k = (metric, title, value, delta, extra, cls) => `<div class="kpi ${cls} cv-kpi"><a class="kpi-btn cv-kpi-main" href="${H.drillHref(metric, f)}"><span class="cv-kpi-top"><span class="lbl">${title}</span><span class="more">Rincian ›</span></span><span class="val">${value}</span><span class="sub">${delta}</span></a><div class="cv-kpi-ctx">${extra}</div></div>`;
  const kpis = `<div class="kpis kpi-row cv-kpis">
    ${k('revenue', 'Total Revenue', rp(c.hasData ? c.revenue : null), `${H.delta(c.hasData ? c.revenue : null, p.revenue)}${S.sameMonthLastYear ? ' · ' + H.delta(c.revenue, S.sameMonthLastYear, 'vs ' + SER.MONTHS[Number(f.period.slice(5)) - 1] + ' 2025') : ''}`,
      ctx('etr', 'Revenue Target Attainment', c.hasData && c.target === null ? 'Belum ditetapkan' : `${pct(c.etr)} dari ${rp(c.hasData ? c.target : null)}${missing ? ` · ${missing} outlet tanpa target` : ''}`), 'g-teal')}
    ${k('customers', 'Total Customers', c.hasData ? num(c.customers) : '—', `${H.delta(c.hasData ? c.customers : null, p.customers)}${c.hasData ? ' · ' + num(c.newCustomers) + ' baru' : ''}`,
      ctx('guests', 'Total Guests', `${c.hasData ? num(c.guests) : '—'}${c.hasData ? ' · ' + num(c.orders) + ' order' : ''}`), 'g-violet')}
    ${k('rpg', 'Revenue per Guest', rp(c.rpg), H.delta(c.rpg, p.rpg),
      ctx('aov', 'Average Order Value', rp(c.aov)), 'g-gold')}
  </div>`;
  if (!c.hasData) return head + roleLine + `<div class="card empty-state" role="status"><h2>Belum ada transaksi POS</h2><p>${esc(S.periodInfo?.note || 'Tidak ada data untuk filter ini.')}</p><p>Semua KPI ditampilkan “—”, bukan nol. Pilih rentang lain atau <button type="button" class="btn ghost sm" data-action="nav:com-reset">reset</button>.</p></div>` + kpis;
  const sb = HAWK.totals(state);
  const groups = top10(S.groups.slice().sort((a, b) => (a.key === 'Tidak diketahui') - (b.key === 'Tidak diketahui') || b.revenue - a.revenue).map(g => ({ key: g.key, label: g.key, value: g.revenue, href: H.drillHref('channel', f, { group: g.key }), hrefAll: H.drillHref('channel', f) })));
  const tail = (k) => ['Lainnya', 'Tidak diketahui'].indexOf(k) + 1;
  const countries = top10(S.countries.slice().sort((a, b) => tail(a.key) - tail(b.key) || b.customers - a.customers).map(x => ({ key: x.key, label: x.key, value: x.customers, href: H.drillHref('country', f, { country: x.key }), hrefAll: H.drillHref('country', f) })));
  /* Revenue by Branch: the same SER slice per outlet (paid POS revenue, guests) as the outlet filter */
  const outs = (f.outlet === 'all' ? SER.OUTLETS : SER.OUTLETS.filter(o => o.key === f.outlet)).map(o => ({ o, x: SER.slice(S.ds, f.period, o.key) }));
  const maxRev = Math.max(1, ...outs.map(r => r.x.revenue || 0));
  const branch = `<div class="cv-branch-bars">${outs.map(({ o, x }) => H.barLink(H.drillHref('revenue', { period: f.period, outlet: o.key }), esc(o.name), x.hasData ? rp(x.revenue) : '—', (x.revenue || 0) / maxRev)).join('')}</div>` +
    table(['Branch', 'Revenue', 'Guests'], outs.map(({ o, x }) => [esc(o.name), x.hasData ? rp(x.revenue) : '—', x.hasData ? num(x.guests) : '—']));
  return head + roleLine + kpis + `
  <div class="cv-grid">
    ${panel('Annual Revenue Comparison', more(H.drillHref('annual', f)), annualChart(S.annual, f), 'cv-span7 cv-annual')}
    <div class="cv-side cv-span5">
      ${panel('Budget Realization', more(H.drillHref('budget', f)), budgetDonut(c, f, sb), 'cv-budget-panel')}
      ${panel('Return on Marketing Investment', more(H.drillHref('romi', f)), romiPanel(c, p, f), 'cv-romi')}
    </div>
    ${panel('Tracking by Channel Group', more(H.drillHref('channel', f)), `${rankedPie(groups, c.revenue, rp, 'Revenue per grup channel', false)}<p class="cv-note">Top 10 + Other · share revenue POS dibayar per grup sumber akuisisi (penyebut ${rp(c.revenue)}).</p><p class="cv-panel-foot">${ctx('channel', 'Coverage atribusi', `${pct(c.coverage)} <small class="muted">(revenue bersumber ÷ total revenue)</small>`)}</p>`, 'cv-span6 cv-channel')}
    ${panel('Tracking by Country', more(H.drillHref('country', f)), `${rankedPie(countries, c.customers, v => num(v), 'Pelanggan per negara', true)}<p class="cv-note">Top 10 + Other · ${S.countries.length <= 10 ? `semua ${S.countries.length} kategori ditampilkan` : 'sisanya digabung ke Other'} · share pelanggan unik (penyebut ${num(c.customers)}).</p><p class="cv-panel-foot">${ctx('forecast', 'Country Forecast Accuracy', `${pct(c.forecastAccuracy)} <small class="muted">bias ${c.forecastBias === null ? '—' : (c.forecastBias >= 0 ? '+' : '') + pct(c.forecastBias)} · ${num(c.forecastTotal)} forecast vs ${num(c.forecastActual)} aktual</small>`)}</p>`, 'cv-span6 cv-country')}
    ${panel('Cancellation Reason by Branch', more(H.drillHref('cancel', f)), cancelBars(S.cancel, f), 'cv-span6 cv-cancel')}
    ${panel('Revenue by Branch', more(H.drillHref('revenue', f)), `${branch}<p class="cv-note">Revenue POS dibayar per outlet · definisi sama dengan Total Revenue.</p>`, 'cv-span6 cv-branch')}
    ${panel('Executive Insight <span class="badge demo">SIMULASI</span>', '', insightPanel(S, f), 'cv-span12 insight cv-insight')}
  </div>
  <p class="cv-foot muted small">Data demo / simulasi dari dataset SER HAWK-Preview. Revenue = transaksi POS dibayar (Finance); performa X-Race/Commercial tetap provisional dan tidak dicampur dengan revenue Finance.</p>`;
}
function unavailable(name, why) {
  return `<section class="card empty-state cv-unavailable" role="status"><h2>${esc(name)}</h2><p><b>${why === 'range' ? 'Data Not Available untuk rentang ini.' : 'Data Not Available.'}</b> ${why === 'range' ? 'Data SER tersedia per bulan kalender. Rentang lintas bulan tidak dibagi atau dijumlahkan secara artifisial; pilih rentang di dalam satu bulan.' : why === 'period' ? 'Belum ada data SER untuk bulan pada rentang ini.' : 'Laporan ini belum punya layar dan sumber data di HAWK-Preview, jadi tidak ada angka yang ditampilkan.'}</p><p class="muted small">Struktur laporan mengikuti Master UI V1.9${why ? '' : ' dan diisi setelah sumber datanya disetujui'}.</p></section>`;
}
/* F01 — date capability of each report's data source:
   'day'   : source filters by day range → global Start/End Date is passed through (Social Media range=custom);
   'month' : source is monthly (SER period) → global range applies when it lies inside one available month;
   'none'  : source has no date filter (current workflow state) → global dates do not apply; scope shown. */
const DATES = { funnel: 'month', ads: 'month', seo: 'month', social: 'day', units: 'day', content: 'none', kol: 'none' };
const INTERNAL = { funnel: 'Platform, Campaign', ads: 'Platform, Campaign', seo: 'Platform, Campaign', social: 'Platform', units: 'Platform', content: 'tahap dan filter board', kol: 'Kanal, Status, PIC' };
function dateScope(key, R) {
  const mode = DATES[key];
  if (mode === 'day') return { mode, applies: true, text: `Start–End Date global berlaku: ${R.start} – ${R.end} (WITA). Filter internal: ${INTERNAL[key]}.` };
  if (mode === 'month') {
    const per = R.period && SER.PERIODS.find(p => p.id === R.period);
    if (!per) return { mode, applies: false, missing: true, text: R.period ? 'Sumber laporan ini bulanan dan belum punya data untuk bulan pada rentang ini.' : 'Sumber laporan ini bulanan; rentang lintas bulan tidak dibagi atau dijumlahkan secara artifisial.' };
    return { mode, applies: true, text: `Start–End Date global berlaku per bulan: sumber laporan ini bulanan, jadi menampilkan ${per.label}${R.partial ? ' (bulan penuh, rincian harian belum tersedia)' : ''}. Filter internal: ${INTERNAL[key]}.` };
  }
  return { mode: 'none', applies: false, text: `Start–End Date global tidak berlaku untuk laporan ini: sumbernya menampilkan kondisi kerja saat ini tanpa filter tanggal. Filter yang berlaku: ${INTERNAL[key]} (milik laporan).` };
}
/* existing screen rendered inside Overview (user stays on Overview; its own view row and duplicated date fields are hidden) */
function embedded(rep, R, f, params) {
  const [route, p] = rep[2];
  const fn = (H.REGISTRY[route] && H.REGISTRY[route].__cvOrig) || H.REGISTRY[route];
  if (!fn) return unavailable(rep[1]);
  const sc = dateScope(rep[0], R);
  const inner = {}; Object.entries(params).forEach(([k, v]) => { if (k.startsWith('r_')) inner[k.slice(2)] = v; });
  /* global range wins over the report's own date fields */
  if (sc.mode === 'day') Object.assign(inner, { range: 'custom', start: R.start, end: R.end, period: '' });
  if (sc.mode === 'month') Object.assign(inner, { period: R.period, outlet: f.outlet });
  const head = `<div class="cv-report-head"><div><h2>${esc(rep[1])}</h2><p class="cv-range-line">Sumber: ${esc(rep[3])} · data demo</p></div><a class="btn ghost sm" href="#${route}${qs({ ...p, ...(sc.mode === 'month' && sc.applies ? { period: R.period, outlet: f.outlet !== 'all' ? f.outlet : '' } : {}) })}">Buka di ${esc(rep[3].split(' · ')[0])} ›</a></div>
  <p class="cv-date-scope ${sc.applies ? 'on' : 'off'}" role="status" data-date-scope="${sc.mode}">${esc(sc.text)}</p>`;
  if (sc.missing) return head + unavailable(rep[1], R.period ? 'period' : 'range');
  return head + `<div class="cv-embed" data-report="${rep[0]}" data-dates="${sc.mode}">${fn({ ...inner, ...p })}</div>`;
}
function overview(params) {
  const R = resolveRange(params);
  const known = SER.PERIODS.some(p => p.id === R.period);
  const f = { period: known ? R.period : '2026-08', outlet: H.filtersOf(params).outlet };
  const cond = params.state || 'normal';
  const rep = REPORTS.find(r => r[0] === params.report) || REPORTS[0];
  const top = reportFilters(R, f, params) + reportNav(rep[0], R, f, params);
  if (cond === 'loading') { setTimeout(() => { if (H.parseHash().params.state === 'loading') H.go('commercial', { ...ovParams(R, f, params), state: '' }, true); }, 1200); return `<div class="cv-overview">${top}<div class="loading" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span> Memuat data POS dan budget (simulasi)…</div><div class="skeleton-grid" aria-hidden="true">${'<div class="card skeleton"></div>'.repeat(10)}</div></div>`; }
  if (cond === 'error') return `<div class="cv-overview">${top}<div class="card error-state" role="alert"><h2>Data belum dapat dimuat (simulasi)</h2><p>Sumber POS demo tidak merespons. Tidak ada angka yang ditampilkan agar tidak menyesatkan.</p><button type="button" class="btn" data-action="nav:com-retry">Coba lagi</button></div></div>`;
  let body;
  if (rep[0] !== 'exec') body = rep[2] ? embedded(rep, R, f, params) : unavailable(rep[1]);
  else if (!R.period) body = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}</div>` + unavailable('Executive Performance Summary', 'range');
  else if (!known) body = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}</div>` + unavailable('Executive Performance Summary', 'period');
  else body = execSummary(R, f, params);
  return `<div class="cv-overview">${top}<div class="cv-report-content">${body}</div></div>`;
}
H.REGISTRY.commercial = overview;
/* exposed for regression tests (date rules F02/F03, report date capability F01) */
H.cvDates = { CLOCK, witaToday, refDate, isDate, isMonth, defaultRange, resolveRange, DATES };

/* Apply (V1.9: dates apply on submit, not on change) */
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-cv-range]');
  if (!form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  H.go('commercial', { start: d.start, end: d.end, outlet: d.outlet, report: d.report, state: d.state });
});
/* Reset / retry keep the selected report and stay on Overview */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="nav:com-reset"], [data-action="nav:com-retry"]');
  if (!b || H.parseHash().id !== 'commercial') return;
  const { params } = H.parseHash();
  if (b.dataset.action === 'nav:com-reset') H.go('commercial', { report: params.report });
  else H.go('commercial', { start: params.start, end: params.end, period: params.period, outlet: params.outlet, report: params.report });
});
/* A report rendered inside Overview keeps its own filters: they are stored as r_* params so Overview stays the route */
document.addEventListener('change', (e) => {
  const form = e.target.closest('.cv-embed form#filters');
  if (!form) return;
  e.stopImmediatePropagation();
  const { params } = H.parseHash();
  const keep = {}; Object.entries(params).forEach(([k, v]) => { if (!k.startsWith('r_')) keep[k] = v; });
  const inner = {}; Object.entries(Object.fromEntries(new FormData(form))).forEach(([k, v]) => { if (k !== 'view') inner['r_' + k] = v; });
  H.go('commercial', { ...keep, ...inner }, true);
}, true);
/* Social Media date-range form inside Overview: same validation as the source screen, result kept on Overview */
document.addEventListener('submit', (e) => {
  const form = e.target.closest && e.target.closest('.cv-embed form[data-range="social"]');
  if (!form || typeof MK === 'undefined') return;
  e.preventDefault(); e.stopImmediatePropagation();
  const d = Object.fromEntries(new FormData(form));
  const { params } = H.parseHash();
  const keep = {}; Object.entries(params).forEach(([k, v]) => { if (!k.startsWith('r_')) keep[k] = v; });
  /* dates come from the global Start/End Date (F01); only the report's own Platform filter is stored */
  H.go('commercial', { ...keep, r_platform: d.platform });
}, true);
document.addEventListener('click', (e) => {
  const b = e.target.closest('.cv-embed [data-action="filter-reset"]');
  if (!b) return;
  e.stopImmediatePropagation();
  const { params } = H.parseHash();
  const keep = {}; Object.entries(params).forEach(([k, v]) => { if (!k.startsWith('r_')) keep[k] = v; });
  H.go('commercial', keep);
}, true);
})();

/* ================= Commercial Work: My Workspace + Work Management = Master UI V1.9 (W1b, Layout First) =================
   Two views of ONE set of shared work records (Input Once, Report Anywhere):
     • My Workspace    = personal view (work assigned to / requested by / awaiting review for the active demo role)
     • Work Management = team-level view (Board · List · Calendar · Requests · Review & Approval)
   Shared components (stats, tables, board, calendar, review queue, Work Details drawer, New Task/Request form)
   are used by both pages. Field names follow the W1a WorkItem/Request/Checklist/AssetVersion contract
   (work_id, team_ref, requester_ref, assignee_ref, due_at, blocked_reason, request_state …) so the read
   source can later be swapped for the W1a DAL without changing the UI.
   Data: existing Commercial work items (state.cx.tasks, read-only) + a synthetic layout fixture (WRK-DEMO-*,
   personas from CX.PEOPLE). Nothing here writes state: status, checklist, version, approval, delivery,
   comment and create actions are shown disabled or validate-only until the W1c data provider and
   authorization exist. Business rules (new work starts in Backlog, request = same work record, completion ≠
   KPI achievement, approval per exact version, new version → new review, completion gates) are encoded as
   read-only display rules only. Styling: commercial-v19.css (.cvw-*, hawk.css tokens, Design Lock D1). */
(() => {
const H = window.HL;
if (!H || typeof CX === 'undefined') return;
const { esc, qs } = H;
const TODAY = CX.TODAY || '2026-08-22';
const STAGES = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Revision', 'Done'];
const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];
const WORK_TYPES = ['Routine / Other', 'Design', 'Photo', 'Video', 'Content'];
const TEAMS = ['Commercial Management', 'Digital Growth', 'Social Media', 'Content Creator', 'Branding', 'Sales B2B'];
/* V1.9 workflow: allowed next stages (display only in this phase) */
const ALLOWED = { Backlog: ['To Do'], 'To Do': ['Backlog', 'In Progress'], 'In Progress': ['In Review', 'Done', 'To Do'], 'In Review': ['Revision', 'Done'], Revision: ['In Progress', 'In Review'], Done: [] };
/* members = existing synthetic Commercial personas + the Commercial Manager role (manager persona) */
const TEAM_OF = { 'MBR-C01': 'Content Creator', 'MBR-C02': 'Digital Growth', 'MBR-C03': 'Content Creator', 'MBR-C04': 'Content Creator', 'MBR-C05': 'Social Media', 'MBR-C06': 'Branding', 'MBR-S01': 'Sales B2B' };
const MEMBERS = [{ id: 'ROLE-CM', name: 'Commercial Manager', team: 'Commercial Management' }, ...CX.PEOPLE.map(p => ({ id: p.id, name: p.name, team: TEAM_OF[p.id] || 'Commercial Management' }))];
const member = (id) => MEMBERS.find(m => m.id === id);
const nameOf = (id) => member(id)?.name || 'Unassigned';
/* active user = existing demo role selector (no hard-coded persona) */
const ROLE_ACTOR = { 'commercial-manager': 'ROLE-CM', 'reservation-staff': 'MBR-S01', 'b2b-staff': 'MBR-S01' };
const roleKey = () => H.prefs.role;
const roleLabel = () => (H.ROLES.find(r => r[0] === roleKey()) || [, roleKey()])[1];
const actor = () => ROLE_ACTOR[roleKey()] || null;
const isManager = () => roleKey() === 'commercial-manager';

/* ---------- synthetic layout fixture (WRK-DEMO-*): no real names, briefs or company records ---------- */
const d = (n) => { const x = new Date(TODAY + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const W = (o) => ({ work_type: 'Routine / Other', requester_ref: 'ROLE-CM', assignee_ref: '', collaborators: [], brief: '', expected_output: '', priority: 'Normal', due_at: '', campaign_ref: '', kpi_ref: '', blocked_reason: '', request: null, checklist: [], versions: [], evidence_ref: '', delivery_required: false, delivered: false, comments: [], log: [{ by: 'System', text: 'Work item created (demo layout record).' }], source: 'demo', ...o });
const FIXTURE = [
  W({ work_id: 'WRK-DEMO-01', title: 'Partner voucher artwork', team_ref: 'Branding', work_type: 'Design', requester_ref: 'MBR-S01', assignee_ref: 'MBR-C06', brief: 'Voucher artwork for a B2B partner offer (demo brief).', expected_output: 'Approved voucher design', due_at: d(3), request: { request_state: 'Pending' }, delivery_required: true, log: [{ by: 'Dewa', text: 'Request created.' }] }),
  W({ work_id: 'WRK-DEMO-02', title: 'Q4 content pillar refresh', team_ref: 'Social Media', priority: 'Low', brief: '', expected_output: '' }),
  W({ work_id: 'WRK-DEMO-03', title: 'Monthly commercial review deck', team_ref: 'Commercial Management', assignee_ref: 'ROLE-CM', requester_ref: 'ROLE-CM', brief: 'Summarise the month for the leadership review (demo).', expected_output: 'Review deck', due_at: d(0), checklist: [{ label: 'Collect channel figures', assignee_ref: 'MBR-C02', done: true }, { label: 'Draft insights', assignee_ref: 'ROLE-CM', done: false }] }),
  W({ work_id: 'WRK-DEMO-12', title: 'Next month campaign plan sign-off', team_ref: 'Commercial Management', assignee_ref: 'ROLE-CM', priority: 'High', brief: 'Confirm the campaign plan before budget submission (demo).', expected_output: 'Signed-off plan', due_at: d(2), campaign_ref: 'CMP-005' }),
  W({ work_id: 'WRK-DEMO-04', title: 'Landing page speed check', team_ref: 'Digital Growth', assignee_ref: 'MBR-C02', priority: 'High', brief: 'Check page speed and record the changes (demo).', expected_output: 'Documented work result', due_at: d(-4), campaign_ref: 'CMP-003' }),
  W({ work_id: 'WRK-DEMO-05', title: 'Treatment showcase video', team_ref: 'Content Creator', work_type: 'Video', assignee_ref: 'MBR-C03', request: { request_state: 'Accepted' }, collaborators: ['MBR-C04'], brief: 'Portrait video of a treatment (demo brief).', expected_output: 'Approved portrait video', due_at: d(4), campaign_ref: 'CMP-001', checklist: [{ label: 'Shot list', assignee_ref: 'MBR-C03', done: true }, { label: 'Shooting', assignee_ref: 'MBR-C03', done: false }, { label: 'Rough cut', assignee_ref: 'MBR-C04', done: false }] }),
  W({ work_id: 'WRK-DEMO-06', title: 'Ads placement review', team_ref: 'Digital Growth', assignee_ref: 'MBR-C02', brief: 'Review placements and record decisions (demo).', expected_output: 'Documented work result', due_at: d(-2), blocked_reason: 'Waiting for the platform export (demo).', campaign_ref: 'CMP-007' }),
  W({ work_id: 'WRK-DEMO-07', title: 'Promotion artwork set', team_ref: 'Branding', work_type: 'Design', requester_ref: 'MBR-C05', assignee_ref: 'MBR-C06', collaborators: ['MBR-C05'], priority: 'High', brief: 'Promotional artwork for social and digital (demo brief).', expected_output: 'Approved promotion design', due_at: d(1), campaign_ref: 'CMP-006', request: { request_state: 'Accepted' }, delivery_required: true, checklist: [{ label: 'Check promotion brief', assignee_ref: 'MBR-C06', done: true }, { label: 'Prepare design concept', assignee_ref: 'MBR-C06', done: true }, { label: 'Review layout', assignee_ref: 'MBR-C05', done: true }], versions: [{ version_label: 'V1', file_reference: 'demo://artwork-v1', decision: 'Revision Requested', note: 'Adjust spacing' }, { version_label: 'V2', file_reference: 'demo://artwork-v2', decision: 'Pending' }], evidence_ref: 'demo://artwork-v2', comments: [{ by: 'Wulan', text: 'V2 follows the revision note (demo).' }], log: [{ by: 'Wulan', text: 'Request created.' }, { by: 'Made', text: 'Request accepted (same work record).' }, { by: 'Made', text: 'Version V1 submitted for review.' }, { by: 'Commercial Manager', text: 'V1: revision requested.' }, { by: 'Made', text: 'Version V2 submitted for review.' }] }),
  W({ work_id: 'WRK-DEMO-08', title: 'Carousel wellness tips', team_ref: 'Social Media', work_type: 'Content', assignee_ref: 'MBR-C05', brief: 'Five-slide carousel (demo).', expected_output: 'Approved carousel', due_at: d(-1), versions: [{ version_label: 'V1', file_reference: 'demo://carousel-v1', decision: 'Pending' }], evidence_ref: 'demo://carousel-v1' }),
  W({ work_id: 'WRK-DEMO-09', title: 'Couple retreat reel (revision)', team_ref: 'Content Creator', work_type: 'Video', assignee_ref: 'MBR-C04', brief: 'Re-edit with the requested pacing (demo).', expected_output: 'Approved reel', due_at: d(5), campaign_ref: 'CMP-005', versions: [{ version_label: 'V1', file_reference: 'demo://reel-v1', decision: 'Revision Requested', note: 'Shorter intro' }] }),
  W({ work_id: 'WRK-DEMO-10', title: 'Monthly ads report', team_ref: 'Digital Growth', assignee_ref: 'MBR-C02', brief: 'Summarise last month advertising (demo).', expected_output: 'Documented work result', due_at: d(-17), evidence_ref: 'demo://ads-report' }),
  W({ work_id: 'WRK-DEMO-11', title: 'Brand guideline photo set', team_ref: 'Content Creator', work_type: 'Photo', assignee_ref: 'MBR-C03', brief: 'Photo set for the guideline (demo).', expected_output: 'Approved photo set', due_at: d(-9), versions: [{ version_label: 'V1', file_reference: 'demo://photo-v1', decision: 'Approved' }], evidence_ref: 'demo://photo-v1', delivery_required: true, delivered: true })
].map(t => ({ ...t, status: { 'WRK-DEMO-01': 'Backlog', 'WRK-DEMO-02': 'Backlog', 'WRK-DEMO-03': 'In Progress', 'WRK-DEMO-04': 'To Do', 'WRK-DEMO-05': 'In Progress', 'WRK-DEMO-06': 'In Progress', 'WRK-DEMO-07': 'In Review', 'WRK-DEMO-08': 'In Review', 'WRK-DEMO-09': 'Revision', 'WRK-DEMO-10': 'Done', 'WRK-DEMO-11': 'Done', 'WRK-DEMO-12': 'To Do' }[t.work_id] }));
/* existing Commercial work items (Insight / Daily Race actions) shown as the same shared record type — read-only */
const TYPE_TEAM = { content: 'Content Creator', lead: 'Sales B2B', campaign: 'Digital Growth', insight: 'Commercial Management' };
function existing() {
  const cx = H.state.cx || CX.fresh();
  return (cx.tasks || []).map(t => W({ work_id: t.id, title: t.action, team_ref: TYPE_TEAM[t.type] || 'Commercial Management', assignee_ref: t.pic, brief: `Work item from ${t.source || 'HAWK'} (existing record).`, expected_output: t.output || 'Documented work result', due_at: t.due || '', status: t.status === 'done' ? 'Done' : 'To Do', source: 'existing', log: [{ by: t.source || 'HAWK', text: `Existing work item ${t.id} (${t.status}).` }] }));
}
const records = () => [...existing(), ...FIXTURE];
const creative = (t) => t.work_type !== 'Routine / Other';
const latest = (t) => t.versions[t.versions.length - 1];
const overdue = (t) => !!t.due_at && t.due_at < TODAY && t.status !== 'Done';
const mine = (t, a) => !!a && (t.assignee_ref === a || t.collaborators.includes(a));
const pendingReview = (t) => creative(t) && t.status === 'In Review' && latest(t)?.decision === 'Pending';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateLabel = (s) => { if (!s) return 'No Due Date'; const [y, m, dd] = s.split('-').map(Number); return `${dd} ${MON[m - 1]} ${y}`; };
const dateShort = (s) => s ? dateLabel(s).replace(/ \d{4}$/, '') : '—';

/* ---------- shared UI atoms ---------- */
const TONE = { Done: 'ok', 'In Review': 'warn', 'In Progress': 'info', Revision: 'bad' };
const tag = (s, tone = '') => `<span class="cvw-tag ${tone}"><span class="cvw-dot" aria-hidden="true"></span>${esc(s)}</span>`;
const status = (s) => tag(s, TONE[s] || '');
const flags = (t) => `${t.blocked_reason ? tag('Blocked', 'bad') : ''}${overdue(t) ? tag('Overdue', 'bad') : ''}`;
const panel = (title, body, right = '') => `<section class="cvw-panel"><div class="cvw-panelhead"><h2>${title}</h2>${right}</div>${body}</section>`;
const stat = (label, n, sub, cl = '') => `<section class="cvw-panel cvw-stat"><span class="cvw-stat-label">${label}</span><strong>${n}</strong><span class="cvw-small ${cl}">${sub}</span></section>`;
const avatar = (id) => `<span class="cvw-avatar" aria-hidden="true">${esc((nameOf(id) || '?')[0])}</span>`;
const stats = (ts) => `<div class="cvw-stats">${stat('Open Work', ts.filter(t => t.status !== 'Done').length, 'Not Completed')}${stat('Due Today', ts.filter(t => t.due_at === TODAY && t.status !== 'Done').length, `${dateLabel(TODAY)} · Demo`)}${stat('Awaiting Review', ts.filter(t => t.status === 'In Review').length, 'Review Queue')}${stat('Overdue', ts.filter(overdue).length, 'Not Completed', 'cvw-neg')}</div>`;
/* links keep the current page/filters and only change the given params */
const href = (patch) => { const { id, params } = H.parseHash(); const p = { ...params, ...patch }; Object.keys(p).forEach(k => { if (p[k] === '' || p[k] == null) delete p[k]; }); return '#' + id + qs(p); };
const openHref = (t, tab) => href({ work: t.work_id, wtab: tab || '', new: '' });
const workLink = (t) => `<a class="cvw-link" href="${openHref(t)}">${esc(t.title)}</a>`;

function taskTable(ts) {
  return `<div class="cvw-tablewrap"><table class="cvw-table"><thead><tr><th>Work Item</th><th>Team</th><th>Assignee</th><th>Due Date</th><th>Priority</th><th>Status</th></tr></thead><tbody>${ts.map(t => `<tr><td>${workLink(t)}<div class="cvw-small">${esc(t.work_id)}${t.request ? ' · Request' : ''}</div></td><td>${esc(t.team_ref)}</td><td>${esc(nameOf(t.assignee_ref))}</td><td>${dateLabel(t.due_at)}</td><td>${esc(t.priority)}</td><td><span class="cvw-tags">${status(t.status)}${flags(t)}</span></td></tr>`).join('') || '<tr><td colspan="6" class="cvw-empty-row">No matching work items.</td></tr>'}</tbody></table></div>`;
}
function requestTable(ts) {
  return `<div class="cvw-tablewrap"><table class="cvw-table"><thead><tr><th>Request</th><th>Requested by</th><th>Assigned to</th><th>Request Status</th><th>Work Status</th></tr></thead><tbody>${ts.map(t => `<tr><td>${workLink(t)}<div class="cvw-small">${esc(t.work_id)}</div></td><td>${esc(nameOf(t.requester_ref))}</td><td>${esc(nameOf(t.assignee_ref))}</td><td>${tag(t.request.request_state, t.request.request_state === 'Accepted' ? 'ok' : 'warn')}</td><td>${status(t.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="cvw-empty-row">No matching requests.</td></tr>'}</tbody></table></div>`;
}
function approvalPanel(ts) {
  const note = isManager() ? 'Manager view: work awaiting your decision is listed here. Approve and Request Revision open in Review Details and become active with the W1c approval engine.' : 'Member view: review progress is visible; only the Commercial Manager can approve.';
  return panel('Review & Approval', `<div class="cvw-panelbody"><p class="cvw-small cvw-lead">${note}</p>${ts.map(t => `<div class="cvw-item"><div><strong>${esc(t.title)}</strong><span class="cvw-small">${esc(t.work_id)} · ${esc(nameOf(t.assignee_ref))} · Version ${esc(latest(t)?.version_label || '—')}</span></div><a class="btn ghost sm" href="${openHref(t, 'review')}">Review Details</a></div>`).join('') || '<p class="cvw-empty">No pending approvals in this view.</p>'}</div>`);
}
function board(ts) {
  return `<div class="cvw-board" role="region" aria-label="Board" tabindex="0">${STAGES.map(s => { const lane = ts.filter(t => t.status === s); return `<section class="cvw-lane" aria-label="${s}"><div class="cvw-lanehead">${status(s)}<span class="cvw-small">${lane.length}</span></div>${lane.map(t => `<a class="cvw-card" href="${openHref(t)}"><span class="cvw-small">${esc(t.work_id)} · ${esc(t.team_ref)}</span><b>${esc(t.title)}</b>${(t.priority === 'High' || t.priority === 'Urgent' || t.request || t.blocked_reason || overdue(t)) ? `<span class="cvw-card-meta">${t.priority === 'High' || t.priority === 'Urgent' ? tag(t.priority, 'warn') : ''}${t.request ? tag('Request') : ''}${flags(t)}</span>` : ''}<span class="cvw-cardfoot"><span class="cvw-who">${avatar(t.assignee_ref)}<span class="cvw-small">${esc(nameOf(t.assignee_ref))}</span></span><span class="cvw-small">${dateShort(t.due_at)}</span></span></a>`).join('')}${lane.length ? '' : '<p class="cvw-lane-empty">No work items</p>'}${s === 'Backlog' ? `<a class="cvw-lane-add" href="${href({ new: 'task', work: '', wtab: '' })}">+ New Task</a>` : ''}</section>`; }).join('')}</div>`;
}
function calendar(ts, monthParam) {
  const m0 = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam || '') ? monthParam : TODAY.slice(0, 7);
  const [y, m] = m0.split('-').map(Number);
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => i - offset + 1);
  const shift = (n) => { const x = new Date(Date.UTC(y, m - 1 + n, 1)); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
  const unscheduled = ts.filter(t => !t.due_at);
  return panel('Work Calendar', `<div class="cvw-panelbody"><div class="cvw-calbar"><b>${MONTHS[m - 1]} ${y}</b><div class="cvw-toolbar"><a class="btn ghost sm" href="${href({ m: shift(-1) })}" aria-label="Previous Month">‹</a><a class="btn ghost sm" href="${href({ m: '' })}" title="Demo reference date ${dateLabel(TODAY)}">Today</a><a class="btn ghost sm" href="${href({ m: shift(1) })}" aria-label="Next Month">›</a></div></div><div class="cvw-calscroll" tabindex="0" role="region" aria-label="Work Calendar ${MONTHS[m - 1]} ${y}"><div class="cvw-calgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="cvw-dayhead">${x}</div>`).join('')}${cells.map(n => { if (n < 1 || n > days) return '<div class="cvw-cell cvw-blank"></div>'; const iso = `${y}-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}`; return `<div class="cvw-cell${iso === TODAY ? ' cvw-today' : ''}"${iso === TODAY ? ' aria-current="date"' : ''}><span class="cvw-small">${n}</span>${ts.filter(t => t.due_at === iso).map(t => `<a class="cvw-caltask" href="${openHref(t)}"><span class="cvw-caldot${t.status === 'Done' ? ' ok' : ''}" aria-hidden="true"></span>${esc(t.title)}</a>`).join('')}</div>`; }).join('')}</div></div><p class="cvw-small cvw-calnote">Dates show agreed task deadlines in WITA, not publication schedules. ${unscheduled.length} unscheduled work item(s)${unscheduled.length ? ': ' + unscheduled.map(t => `<a class="cvw-link" href="${openHref(t)}">${esc(t.work_id)}</a>`).join(', ') : ''}.</p></div>`);
}
const tabsNav = (label, list, cur) => `<nav class="tabs cv-tabs cvw-tabs" aria-label="${esc(label)}">${list.map(([k, n]) => `<a class="tab${k === cur ? ' on' : ''}" href="${href({ cvtab: k, work: '', wtab: '', new: '' })}" ${k === cur ? 'aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav>`;
const SHELL_NOTE = '<p class="cvw-shell-note" role="note">Layout V1.9 · data demo. Aksi perubahan (status, checklist, versi, approval, delivery, komentar, simpan) belum aktif sampai data provider dan otorisasi W1c tersedia; tidak ada data yang diubah.</p>';

/* ---------- Work Details drawer (shared) ---------- */
const DTABS = [['details', 'Details'], ['checklist', 'Checklist'], ['output', 'Output & Versions'], ['review', 'Review & Approval'], ['activity', 'Activity']];
const ro = (label, val) => `<label>${label}<input class="cvw-field" readonly value="${esc(val)}"></label>`;
const off = (label, cls = 'ghost') => `<button type="button" class="btn ${cls} sm" disabled aria-disabled="true" title="Aktif di W1c">${label}</button>`;
function drawerBody(t, tab) {
  const campaign = t.campaign_ref ? (H.campaignName ? H.campaignName(t.campaign_ref) : t.campaign_ref) : 'Not Linked';
  if (tab === 'checklist') {
    const done = t.checklist.filter(c => c.done).length, n = t.checklist.length;
    return `<div class="cvw-section"><h3>Checklist · ${done}/${n}</h3><div class="cvw-progress" role="img" aria-label="Checklist ${done} of ${n} complete"><span style="width:${n ? Math.round(done / n * 100) : 0}%"></span></div>${t.checklist.map(c => `<label class="cvw-checkline"><input type="checkbox" ${c.done ? 'checked' : ''} disabled><span>${esc(c.label)}<small>${esc(nameOf(c.assignee_ref))}</small></span></label>`).join('') || '<p class="cvw-empty">No checklist yet.</p>'}<div class="cvw-addform"><label class="cvw-formlabel">Checklist Item<input class="cvw-field" disabled placeholder="Add a checklist item"></label><div class="cvw-formrow"><label>Contributor<select class="cvw-field" disabled>${MEMBERS.map(m => `<option>${esc(m.name)}</option>`).join('')}</select></label><label><span aria-hidden="true">&nbsp;</span>${off('Add Item')}</label></div></div></div>`;
  }
  if (tab === 'output') {
    const v = latest(t);
    return `<div class="cvw-section"><h3>Evidence or Output Reference</h3><textarea class="cvw-field" rows="3" readonly placeholder="Evidence description or approved file reference">${esc(t.evidence_ref)}</textarea><div class="cvw-actions">${off('Save Evidence')}</div>${creative(t) ? `<hr><h3>Version History</h3>${t.versions.map(x => `<div class="cvw-item"><div><strong>Version ${esc(x.version_label)}</strong><span class="cvw-small">${esc(x.file_reference)}${x.note ? ' · ' + esc(x.note) : ''}</span></div>${tag(x.decision, x.decision === 'Approved' ? 'ok' : x.decision === 'Pending' ? 'warn' : 'bad')}</div>`).join('') || '<p class="cvw-empty">No submitted version.</p>'}<label class="cvw-formlabel">New Version Reference<input class="cvw-field" disabled placeholder="File name or evidence reference"></label><div class="cvw-actions">${off('Submit for Review', '')}</div><p class="cvw-small">A new version needs a new review${v && v.decision === 'Approved' ? '; the current approval applies to Version ' + esc(v.version_label) + ' only' : ''}.</p>` : ''}<hr><h3>Delivery</h3><p class="cvw-small">${t.delivery_required ? (t.delivered ? 'Delivered' : 'Delivery Required') : 'Not Required for This Work'}</p>${t.delivery_required ? `<div class="cvw-actions">${off('Mark as Delivered')}</div>` : ''}</div>`;
  }
  if (tab === 'review') {
    const v = latest(t);
    return `<div class="cvw-section"><h3>${creative(t) ? 'Manager Approval' : 'Routine Work'}</h3><p class="cvw-sub">${creative(t) ? 'Approval is attached to the exact submitted version. New versions require a new decision.' : 'Creative approval is not required for this routine task.'}</p>${creative(t) ? `<div class="cvw-item"><div><strong>${v ? 'Version ' + esc(v.version_label) : 'No Version Submitted'}</strong><span class="cvw-small">${esc(v?.file_reference || 'Submit output first')}</span></div>${tag(v?.decision || 'Not Submitted', v?.decision === 'Approved' ? 'ok' : v?.decision === 'Pending' ? 'warn' : v ? 'bad' : '')}</div><label class="cvw-formlabel">Review Note<textarea class="cvw-field" rows="3" disabled placeholder="Required for revision"></textarea></label><div class="cvw-actions">${off('Approve Version', '')}${off('Request Revision', 'ghost cvw-danger')}</div><p class="cvw-small">${isManager() ? 'Commercial Manager role: keputusan approval aktual belum terhubung (W1c). Simulasi approval tidak dipakai sebagai otorisasi.' : 'Hanya Commercial Manager yang dapat menyetujui atau meminta revisi.'}</p>` : ''}</div>`;
  }
  if (tab === 'activity') {
    return `<div class="cvw-section"><h3>Comments</h3>${t.comments.map(c => `<div class="cvw-item"><div><strong>${esc(c.by)}</strong><p>${esc(c.text)}</p></div></div>`).join('') || '<p class="cvw-empty">No comments yet.</p>'}<label class="cvw-formlabel">Comment<textarea class="cvw-field" rows="3" disabled></textarea></label><div class="cvw-actions">${off('Post Comment')}</div><hr><h3>Activity Log</h3>${t.log.slice().reverse().map(l => `<div class="cvw-item"><div><strong>${esc(l.by)}</strong><span class="cvw-small">${esc(l.text)}</span></div></div>`).join('')}</div>`;
  }
  return `<div class="cvw-formrow">${ro('Requested by', nameOf(t.requester_ref))}${ro('Assigned to', nameOf(t.assignee_ref))}${ro('Due Date', dateLabel(t.due_at))}${ro('Priority', t.priority)}</div><div class="cvw-section"><h3>Brief</h3><p>${esc(t.brief || 'Not Specified')}</p><h3>Expected Output</h3><p>${esc(t.expected_output || 'Not Specified')}</p><h3>Collaborators</h3><p>${esc(t.collaborators.map(nameOf).join(', ') || 'None')}</p><div class="cvw-actions">${off('Edit Work Details')}</div><p class="cvw-small">Campaign: ${esc(campaign)} · KPI: ${esc(t.kpi_ref || 'Not Linked')}</p></div>${t.request ? `<div class="cvw-notice">Request: ${esc(t.request.request_state)}. This is the same shared work record.${t.request.request_state === 'Pending' ? `<div class="cvw-actions">${off('Accept Request')}</div>` : ''}</div>` : ''}<div class="cvw-formrow"><label>Status<select class="cvw-field" disabled>${[t.status, ...(ALLOWED[t.status] || [])].map(s => `<option${s === t.status ? ' selected' : ''}>${s}</option>`).join('')}</select></label><label><span aria-hidden="true">&nbsp;</span>${off('Save Status')}</label></div><label class="cvw-formlabel">Blocker or Reason<textarea class="cvw-field" rows="2" readonly>${esc(t.blocked_reason)}</textarea></label><div class="cvw-actions">${off('Save Blocker')}${t.status === 'Done' ? off('Reopen Work') : ''}</div><p class="cvw-small cvw-rules">Completion requires evidence, a completed checklist, approval of the exact version and delivery when required. Completed work is not automatically KPI achievement.</p>${t.source === 'existing' ? '<p class="cvw-small">Sumber: work item HAWK existing (Insight / Daily Race), dibaca tanpa diubah.</p>' : ''}`;
}
function drawer(t, tab) {
  const tb = DTABS.some(x => x[0] === tab) ? tab : 'details';
  const close = href({ work: '', wtab: '' });
  return `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">Work Details</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close details" data-cvw-closebtn>×</a></div><div class="cvw-small cvw-drid">${esc(t.work_id)} · ${esc(t.team_ref)}</div><h2 id="cvw-dr-title">${esc(t.title)}</h2><div class="cvw-tags">${status(t.status)}${flags(t)}</div><nav class="cvw-dtabs" aria-label="Work Details">${DTABS.map(([k, n]) => `<a href="${href({ wtab: k === 'details' ? '' : k })}" class="${k === tb ? 'on' : ''}" ${k === tb ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>${SHELL_NOTE}${drawerBody(t, tb)}</aside></div>`;
}
/* ---------- New Task / New Request (shared form, validate-only) ---------- */
function newForm(kind) {
  const request = kind === 'request', a = actor();
  const team = member(a)?.team || 'Digital Growth';
  const opts = (xs, v) => xs.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
  const people = (tm) => ['Unassigned', ...MEMBERS.filter(m => m.team === tm).map(m => m.name)];
  const close = href({ new: '' });
  return `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">${request ? 'New Request' : 'New Task'}</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close" data-cvw-closebtn>×</a></div><h2 id="cvw-dr-title">${request ? 'New Request' : 'New Task'}</h2><p class="cvw-sub">${request ? 'Create a request in the shared work record.' : 'Create a shared work item.'} New work starts in Backlog.</p><form class="cvw-form" data-cvw-form="${kind}" novalidate><label class="cvw-formlabel">Title *<input name="title" class="cvw-field" maxlength="100" required aria-required="true"></label><div class="cvw-formrow"><label>Team *<select name="team" class="cvw-field" data-cvw-team>${opts(TEAMS, team)}</select></label><label>Assigned to<select class="cvw-field" name="person">${opts(people(team), request || !a ? 'Unassigned' : nameOf(a))}</select></label><label>Work Type *<select class="cvw-field" name="type">${opts(WORK_TYPES, 'Routine / Other')}</select></label><label>Priority<select class="cvw-field" name="priority">${opts(PRIORITIES, 'Normal')}</select></label><label>Due Date<input name="due" type="date" class="cvw-field"></label><label>Collaborator<select class="cvw-field" name="collab">${opts(['None', ...MEMBERS.map(m => m.name)], 'None')}</select></label></div><label class="cvw-formlabel">Brief<textarea name="brief" class="cvw-field" rows="3"></textarea></label><label class="cvw-formlabel">Expected Output<input name="output" class="cvw-field"></label><label class="cvw-check"><input type="checkbox" name="delivery" ${request ? 'checked' : ''}> Delivery Required</label><p class="cvw-small">Design, photo, video and content require Manager approval. Campaign and KPI links are optional and will use verified records in later modules.</p><p class="cvw-form-msg" role="status" aria-live="polite"></p><button class="btn" type="submit">${request ? 'Create Request' : 'Create Task'}</button></form></aside></div>`;
}
H.cvWork = { records, TEAMS, STAGES, MEMBERS, ALLOWED, TODAY, people: (tm) => ['Unassigned', ...MEMBERS.filter(m => m.team === tm).map(m => m.name)] };

/* ---------- pages ---------- */
const WS_TABS = [['tasks', 'My Tasks'], ['requests', 'My Requests'], ['calendar', 'My Calendar'], ['approvals', 'My Approvals'], ['performance', 'My Performance']];
const WM_TABS = [['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar'], ['requests', 'Requests'], ['review', 'Review & Approval']];
function overlay(params, all) {
  if (params.new === 'task' || params.new === 'request') return newForm(params.new);
  const t = params.work && all.find(x => x.work_id === params.work);
  if (params.work && !t) return `<div class="cvw-overlay" data-cvw-close="${esc(href({ work: '', wtab: '' }))}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-label="Work Details"><div class="cvw-drawer-top"><span class="cvw-small">Work Details</span><a class="btn ghost sm cvw-x" href="${href({ work: '', wtab: '' })}" aria-label="Close details" data-cvw-closebtn>×</a></div><section class="card empty-state" role="status"><h2>Work item tidak ditemukan</h2><p>ID <b>${esc(params.work)}</b> tidak ada di work record Commercial.</p></section></aside></div>`;
  return t ? drawer(t, params.wtab) : '';
}
function myWorkspace(params) {
  const all = records(), a = actor();
  const tab = WS_TABS.some(x => x[0] === params.cvtab) ? params.cvtab : 'tasks';
  const mineList = all.filter(t => mine(t, a));
  const req = all.filter(t => t.request && a && t.requester_ref === a);
  const approvals = all.filter(t => pendingReview(t) && (isManager() || mine(t, a) || (a && t.requester_ref === a)));
  const noActor = a ? '' : `<p class="cvw-notice">Role demo <b>${esc(roleLabel())}</b> belum punya work record Commercial, jadi daftar pribadi kosong. Ganti role demo di sidebar untuk melihat contoh.</p>`;
  let body;
  if (tab === 'requests') body = panel('My Requests', requestTable(req));
  else if (tab === 'calendar') body = calendar(mineList, params.m);
  else if (tab === 'approvals') body = approvalPanel(approvals);
  else if (tab === 'performance') body = panel('My Performance', `<div class="cvw-panelbody"><div class="cvw-stats cvw-stats3">${stat('Assigned Work', mineList.length, 'Shared Work Records')}${stat('Completed Work', mineList.filter(t => t.status === 'Done').length, 'Not KPI Achievement')}${stat('KPI Achievement', 'N/A', 'Validated KPI Data Needed')}</div><p class="cvw-sub">Individual KPI realization requires approved definitions and evidence. Completed tasks are not automatically scored.</p><div class="cvw-actions"><a class="btn ghost" href="#commercial">View Reports</a></div></div>`);
  else body = panel('My Tasks', taskTable(mineList), '<a class="cvw-link cvw-existing" href="#studio?view=tasks">Tugas produksi konten (Content Creator) ›</a>');
  return `<div class="cvw cvw-ws">${noActor}${stats(mineList)}${tabsNav('My Workspace', WS_TABS, tab)}<div class="cvw-body">${body}</div>${overlay(params, all)}</div>`;
}
function filtered(all, p) {
  const q = (p.q || '').toLowerCase().trim(), mem = MEMBERS.find(m => m.name === p.member);
  return all.filter(t => (!p.team || t.team_ref === p.team) && (!mem || t.assignee_ref === mem.id || t.collaborators.includes(mem.id)) && (!p.priority || t.priority === p.priority) && (!p.flag || (p.flag === 'Overdue' && overdue(t)) || (p.flag === 'Blocked' && !!t.blocked_reason)) && (!q || [t.title, t.work_id, t.brief, nameOf(t.assignee_ref), nameOf(t.requester_ref)].join(' ').toLowerCase().includes(q)));
}
function workManagement(params) {
  const all = records();
  const tab = WM_TABS.some(x => x[0] === params.cvtab) ? params.cvtab : 'board';
  const ts = filtered(all, params);
  const sel = (name, label, first, list) => `<select class="cvw-field" name="${name}" aria-label="${label}"><option value="">${first}</option>${list.map(x => `<option${params[name] === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  const bar = `<form class="cvw-toolbar cvw-filters" data-cvw-filters role="search" aria-label="Filter work"><input class="cvw-field cvw-search" type="search" name="q" placeholder="Search Work…" aria-label="Search Work" value="${esc(params.q || '')}">${sel('team', 'Team', 'All Teams', TEAMS)}${sel('member', 'Member', 'All Members', MEMBERS.map(m => m.name))}${sel('priority', 'Priority', 'All Priorities', PRIORITIES)}${sel('flag', 'Work Flags', 'All Work', ['Overdue', 'Blocked'])}<button type="button" class="btn ghost" data-cvw-reset>Reset</button></form>`;
  let body;
  if (tab === 'list') body = panel('Work List', taskTable(ts));
  else if (tab === 'calendar') body = calendar(ts, params.m);
  else if (tab === 'requests') body = panel('Requests', requestTable(ts.filter(t => t.request)));
  else if (tab === 'review') body = approvalPanel(ts.filter(pendingReview));
  else body = board(ts);
  return `<div class="cvw cvw-wm">${stats(all)}${tabsNav('Work Management', WM_TABS, tab)}${bar}<div class="cvw-body" id="cvw-area">${body}</div>${overlay(params, all)}</div>`;
}
const headActions = () => `<a class="btn ghost" href="${href({ new: 'request', work: '', wtab: '' })}">+ New Request</a><a class="btn" href="${href({ new: 'task', work: '', wtab: '' })}">+ New Task</a>`;
function register() {
  const pages = { 'com-my-workspace': [myWorkspace, 'My Workspace', () => `Your work, requests and priorities · ${esc(roleLabel())}`], 'com-work-management': [workManagement, 'Work Management', () => 'Manage shared work, requests and handoffs across Commercial.'] };
  Object.entries(pages).forEach(([route, [fn, title, purpose]]) => {
    const page = (params) => fn(params || {});
    page.title = () => title; page.purpose = purpose; page.actions = headActions; page.__cvOrig = H.REGISTRY[route]?.__cvOrig || null;
    H.REGISTRY[route] = page;
  });
}
H.HOOKS.boot = [...(H.HOOKS.boot || []), register];

/* ---------- interaction shell: filters, drawer close (Esc / backdrop), form presentation ---------- */
const onWork = () => !!document.querySelector('#view .cvw');
const goParams = (patch) => { const { id, params } = H.parseHash(); const p = { ...params, ...patch }; Object.keys(p).forEach(k => { if (p[k] === '' || p[k] == null) delete p[k]; }); H.go(id, p, true); };
document.addEventListener('change', (e) => {
  const f = e.target.closest && e.target.closest('[data-cvw-filters]');
  if (f) { const data = Object.fromEntries(new FormData(f)); goParams({ ...data, work: '', wtab: '' }); requestAnimationFrame(() => document.querySelector(`[data-cvw-filters] [name="${e.target.name}"]`)?.focus()); return; }
  const tm = e.target.closest && e.target.closest('[data-cvw-team]');
  if (tm) { const sel = tm.form.elements.person; sel.innerHTML = H.cvWork.people(tm.value).map(n => `<option>${esc(n)}</option>`).join(''); }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest && e.target.closest('[data-cvw-filters]');
  if (f) { e.preventDefault(); goParams({ ...Object.fromEntries(new FormData(f)), work: '', wtab: '' }); requestAnimationFrame(() => document.querySelector('[data-cvw-filters] [name="q"]')?.focus()); return; }
  const form = e.target.closest && e.target.closest('[data-cvw-form]');
  if (!form) return;
  e.preventDefault();
  const ti = form.elements.title, title = ti.value.trim(), msg = form.querySelector('.cvw-form-msg');
  form.querySelectorAll('.cvw-error').forEach(x => x.remove()); ti.removeAttribute('aria-invalid');
  if (!title) { ti.setAttribute('aria-invalid', 'true'); ti.insertAdjacentHTML('afterend', '<span class="cvw-error" id="cvw-title-err">Title is required.</span>'); ti.setAttribute('aria-describedby', 'cvw-title-err'); msg.className = 'cvw-form-msg'; msg.textContent = ''; ti.focus(); return; }
  msg.className = 'cvw-form-msg on';
  msg.textContent = `Validasi lulus. Penyimpanan work item belum terhubung (W1c): ${form.dataset.cvwForm === 'request' ? 'request' : 'task'} "${title}" tidak dibuat dan tidak ada data yang diubah.`;
});
document.addEventListener('click', (e) => {
  const r = e.target.closest && e.target.closest('[data-cvw-reset]');
  if (r) { goParams({ q: '', team: '', member: '', priority: '', flag: '', work: '', wtab: '' }); return; }
  const ov = e.target.classList && e.target.classList.contains('cvw-overlay') ? e.target : null;
  if (ov) { location.hash = ov.dataset.cvwClose; }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !onWork()) return;
  const ov = document.querySelector('#view .cvw-overlay');
  if (ov) { e.preventDefault(); location.hash = ov.dataset.cvwClose; }
});
/* drawer focus: after the shell focuses the page title, move focus into an open drawer */
window.addEventListener('hashchange', () => requestAnimationFrame(() => { const x = document.querySelector('#view .cvw-overlay [data-cvw-closebtn]'); if (x) x.focus(); }));
})();
