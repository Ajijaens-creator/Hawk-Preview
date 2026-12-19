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
/* W1b Navigation & Legacy Route Migration: every existing screen that is still reachable from a V1.9 tab is labelled by
   the function it holds (actions, exports or analysis not yet rebuilt in V1.9 = W1c) and opens inside the V1.9 frame.
   Existing screens without a unique function are no longer listed here; their routes are aliased to V1.9 (ALIAS below). */
const MENUS = [
  ['com-my-workspace', 'My Workspace', [['tasks', 'My Tasks', [T('studio', { view: 'tasks' }, 'Content Production Tasks')]], ['requests', 'My Requests'], ['calendar', 'My Calendar'], ['approvals', 'My Approvals'], ['performance', 'My Performance']]],
  ['com-work-management', 'Work Management', [['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar'], ['requests', 'Requests'], ['review', 'Review & Approval']]],
  ['campaign', 'Campaign Management', [['planner', 'Campaign Planner', [T('campaign', { view: 'overview' }, 'Campaign Overview & Approval'), T('campaign', { view: 'list' }, 'Campaign List · Booking vs Target'), T('campaign-detail', {}, 'Campaign Detail', true)]], ['board', 'Campaign Board', [T('campaign', { view: 'board' }, 'Campaign Lifecycle Board')]], ['calendar', 'Campaign Calendar'], ['performance', 'Campaign Performance'], ['templates', 'Templates', [T('campaign', { view: 'templates' }, 'Create Campaign from Template')]]]],
  ['digital', 'Digital Growth', [['ads', 'Paid Advertising', [T('digital', { view: 'ads' }, 'Ads Analysis · Platform → Campaign → Creative')]], ['seo', 'SEO & SEM', [T('digital', { view: 'seo' }, 'SEO Query → URL & Backlog')]], ['website', 'Website Management'], ['reputation', 'Online Reputation'], ['attribution', 'Audience & Attribution', [T('attribution', {}, 'Attribution & Booking Journey'), T('digital', { view: 'funnel' }, 'Paid Funnel · Daily Spend & Results')]], ['research', 'Research & Experiments', [T('digital', { view: 'experiments' }, 'Experiment Board'), T('mentor', {}, 'AI Marketing Mentor')]]]],
  ['com-social', 'Social Media', [['planning', 'Content Planning', [T('brand', { view: 'calendar' }, 'Communication Calendar')]], ['publishing', 'Publishing Calendar', [T('social', { view: 'calendar' }, 'Publication Calendar & Export')]], ['analytics', 'Social Media Analytics', [T('social', { view: 'analytics' }, 'Social Analytics & Export'), T('social', { view: 'units' }, 'Unit Business Growth')]], ['kol', 'KOL & Endorsement', [T('kol', {}, 'KOL Pipeline, Deliverables & Export')]], ['inquiries', 'Partnership Inquiries'], ['community', 'Community Management', [T('social', { view: 'inbox' }, 'Social Inbox · Tag & Handoff')]]]],
  ['studio', 'Content Creator', [['board', 'Production Board', [T('studio', { view: 'board' }, 'Production Board · Stage Actions')]], ['calendar', 'Production Calendar', [T('studio', { view: 'calendar' }, 'Production Calendar · Stage Actions')]], ['projects', 'Photo & Video Projects', [T('studio', { view: 'list' }, 'Project List · Stage Actions')]], ['review', 'Review & Revision']]],
  ['com-branding', 'Branding', [['design-board', 'Design Board'], ['design-requests', 'Design Requests'], ['identity', 'Brand Identity', [T('brand', { view: 'foundation' }, 'Brand Foundation · Submit & Approval')]], ['placement', 'Brand Placement', [T('brand', { view: 'visibility' }, 'Offline Design Requests & Visibility')]], ['design-performance', 'Design Performance']]],
  ['com-sales-b2b', 'Sales B2B', [['activities', 'Sales Activities'], ['visits', 'Partner Visits & Follow-up'], ['target', 'Target & Realization'], ['performance', 'B2B Performance']]],
  ['commercial-budget', 'Budget Management', [['overview', 'Budget Overview', [T('commercial-budget', { view: 'overview' }, 'Budget Position'), T('commercial-budget', { view: 'campaign' }, 'Campaign Budget')]], ['plan', 'Budget Plan', [T('budget-2027', {}, 'Master Budget 2027 Planner')]], ['finance', 'Finance Status', [T('commercial-budget', { view: 'requests' }, 'MRF Requests · Submit & Approval'), T('commercial-budget', { view: 'timeline' }, 'Approval Timeline')]], ['recon', 'Reconciliation', [T('commercial-budget', { view: 'recon' }, 'Budget ↔ MRF ↔ Posting')]]]],
  ['com-xrace', 'X-Race & KPI', [['ser', 'SER'], ['vegen', 'Race Vegen'], ['beacon', 'Race Beacon'], ['daily', 'Daily Race', [T('commercial-team', {}, 'Ambidex & XRace · Verify Done')]], ['race2re', 'Race 2 Re'], ['kpi', 'KPI Realization'], ['performance', 'Performance']]],
  ['com-reporting', 'Reporting Center', [['sources', 'Report Sources'], ['validation', 'Data Validation', [T('digital', { view: 'quality' }, 'Data Quality · Snapshot Import & UTM Mapping')]], ['finance', 'Finance References'], ['preview', 'Report Preview'], ['export', 'Export']]],
  ['com-asset-library', 'Asset Library', [['all', 'All Assets', [T('studio', { view: 'library' }, 'Content Asset Library · Reuse')]], ['brand', 'Brand Assets'], ['photo', 'Photo Library'], ['video', 'Video Library'], ['design', 'Design Assets'], ['templates', 'Templates & References'], ['messages', 'Message Library', [T('brand', { view: 'messages' }, 'Message Library · Versioning')]]]],
  ['com-settings', 'Settings', [['references', 'Master References'], ['workflow', 'Workflow Configuration'], ['access', 'User & Access Information'], ['states', 'System States']]]
];
/* Legacy routes with an equivalent V1.9 tab and no function of their own: direct URL, refresh, Back/Forward and old links
   open the V1.9 tab instead (history entry replaced, one hop, context kept). [route, view, menu, cvtab, param map] */
const CTX = ['q', 'start', 'end', 'outlet', 'mo', 'platform', 'rec', 'work'];
const ALIAS = [
  ['commercial-kpi', null, 'com-xrace', 'kpi', {}],
  ['commercial-status', null, 'com-xrace', 'performance', {}],
  ['campaign', 'calendar', 'campaign', 'calendar', { period: 'mo' }],
  ['brand', 'assets', 'com-asset-library', 'brand', {}]
];
const aliasOf = (id, params) => ALIAS.find(a => a[0] === id && (a[1] === null || params.view === a[1]));
H.HOOKS.redirect = (id, params) => {
  const a = aliasOf(id, params || {});
  if (!a) return null;
  const p = { cvtab: a[3] };
  Object.entries(params || {}).forEach(([k, v]) => { const to = a[4][k] || (CTX.includes(k) ? k : null); if (to && v !== '' && v != null) p[to] = v; });
  return '#' + a[2] + qs(p);
};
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
const V19 = (menu) => !!(H.cvOps && H.cvOps.PAGES[menu]);
function locate(id, params) {
  if (isMenu(id) && V19(id) && (params.cvtab || (!params.view && !params.id && !params.content))) {
    const m = MENUS.find(x => x[0] === id), t = m[2].find(x => x[0] === params.cvtab) || m[2][0];
    return { menu: m, tab: t, target: null, ud: false, v19: true };
  }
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
/* V1.9 pages link tabs to their V1.9 layout; on an existing screen (e.g. #social?view=calendar) tabs keep the existing
   target and carried filters (Social G2/G3 date range), so existing navigation behaves exactly as before. */
/* W1b navigation migration: the V1.9 tab row always opens the V1.9 tab; from an existing screen the date range / search
   context travels along (social range=custom start/end, q). */
const tabCtx = (loc) => { if (!loc || loc.v19) return {}; const c = H.parseHash().params, o = {}; ['start', 'end', 'q'].forEach(k => { if (c[k]) o[k] = c[k]; }); return o; };
const hrefOf = (menu, tab, loc) => (V19(menu[0]) || menu[0] === 'com-my-workspace' || menu[0] === 'com-work-management') ? '#' + menu[0] + qs({ cvtab: tab[0], ...tabCtx(loc) }) : tab[2] ? linkOf(tab[2][0][0], tab[2][0][1]) : linkOf(menu[0], { cvtab: tab[0] });
function tabBar(loc) {
  const [, name, tabs] = loc.menu;
  const row = `<nav class="tabs cv-tabs${V19(loc.menu[0]) ? ' cvw-tabs' : ''}" aria-label="${esc(name)}">${tabs.map(t => { const on = t === loc.tab; return `<a class="tab${on ? ' on' : ''}" href="${hrefOf(loc.menu, t, loc)}" data-cvtab="${t[0]}" ${on ? 'aria-current="page"' : ''}>${esc(t[1])}</a>`; }).join('')}</nav>`;
  const list = (loc.tab[2] || []).filter(x => !x[3]);
  if (V19(loc.menu[0]) && list.length) {
    /* V1.9 layout first, then the existing screens of this tab (kept reachable with their own actions) */
    const v = `<a class="${loc.v19 ? 'on' : ''}" href="#${loc.menu[0]}${qs({ cvtab: loc.tab[0] })}" ${loc.v19 ? 'aria-current="page"' : ''}>${esc(loc.tab[1])}</a>`;
    return row + `<nav class="cv-subtabs cvo-subtabs" aria-label="${esc(loc.tab[1])}">${v}<span class="cvo-subsep" aria-hidden="true">·</span><span class="cvo-sublabel">Existing workflow</span>${list.map(x => { const on = x === loc.target; return `<a class="${on ? 'on' : ''}" href="${linkOf(x[0], x[1])}" ${on ? 'aria-current="page"' : ''}>${esc(x[2] || 'Existing screen')}</a>`; }).join('')}</nav>`;
  }
  const sub = list.length > 1 ? `<nav class="cv-subtabs" aria-label="${esc(loc.tab[1])}">${list.map(x => { const on = x === loc.target; return `<a class="${on ? 'on' : ''}" href="${linkOf(x[0], x[1])}" ${on ? 'aria-current="page"' : ''}>${esc(x[2])}</a>`; }).join('')}</nav>` : '';
  return row + sub;
}
/* existing screen opened from a V1.9 tab: V1.9 frame (menu › tab, function name, way back) around the unchanged screen */
function embed(loc, route, params, inner) {
  const [menu, tab, x] = [loc.menu, loc.tab, loc.target];
  const det = (route === 'campaign-detail') || (route === 'kol' && params.id);
  const label = det ? (route === 'kol' ? 'KOL Detail' : 'Campaign Detail') : (x && x[2]) || tab[1];
  const back = '#' + menu[0] + qs({ cvtab: tab[0] });
  return `<section class="cv-embed" data-legacy-route="${esc(route)}" aria-labelledby="cv-embed-h"><header class="cv-embed-head"><div class="cv-embed-title"><span class="cv-embed-kicker">${esc(menu[1])} › ${esc(tab[1])} · Existing workflow</span><h2 id="cv-embed-h">${esc(label)}</h2><p class="cv-embed-note">Fungsi, data dan aksi demo layar existing, tanpa perubahan logika. Pembangunan ulang ke komponen V1.9 dijadwalkan di W1c.</p></div><a class="btn ghost sm cv-embed-back" href="${back}">‹ ${esc(tab[1])}</a></header>${inner}</section>`;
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
      if (loc.v19) return tabBar(loc) + H.cvOps.body(route, params);
      if (loc.ud) return tabBar(loc) + underDev(loc.menu, loc.tab);
      const [r, p] = loc.target;
      const fn = r === route ? orig : (H.REGISTRY[r] && H.REGISTRY[r].__cvOrig) || H.REGISTRY[r] || FALLBACK[r];
      const args = loc.dflt ? { ...params, ...p } : params;
      const hide = Object.keys(p).length > 0;
      return tabBar(loc) + embed(loc, route, params, `<div class="cv-tab-content${hide ? ' cv-hide-inner' : ''}">${fn ? fn(args) : ''}</div>`);
    };
    if (orig) Object.keys(orig).forEach(k => { page[k] = orig[k]; });
    page.__cvOrig = orig;
    const detail = (p) => (route === 'campaign-detail') || (route === 'kol' && p.id);
    page.title = (p) => { const l = locate(route, p || {}); return detail(p || {}) && orig && orig.title ? orig.title(p) : l ? l.menu[1] : (orig && orig.title ? orig.title(p) : route); };
    /* V1.9 head (description + tab actions) only on the V1.9 layout; existing screens keep their own */
    const v19 = (p) => { const l = locate(route, p || {}); return l && l.v19 ? l : null; };
    page.purpose = (p) => v19(p) ? H.cvOps.purpose(route, p || {}) : (orig && orig.purpose ? orig.purpose(p) : undefined);
    if (V19(route) || (orig && orig.actions)) page.actions = (p) => v19(p) ? H.cvOps.actions(route, p || {}) : (orig && orig.actions ? orig.actions(p) : '');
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
/* Executive Summary drill-down (F1-03): definitions, outlet reconciliation and POS transactions have no V1.9 equivalent
   yet, so the existing drill screen stays, inside the V1.9 Overview frame. Its links keep the Overview range (ovs/ove) and
   "Back" returns to the same Overview report and range instead of the old month-only Executive Summary. */
function drillFrame() {
  if (!H.drillScreen) return;
  H.REGISTRY['commercial-drill'] = (params) => {
    const ov = params.ovs && params.ove ? { ovs: params.ovs, ove: params.ove } : null;
    let html = H.drillScreen(params);
    const back = '#commercial' + qs(ov ? { start: ov.ovs, end: ov.ove, outlet: params.outlet && params.outlet !== 'all' ? params.outlet : '' } : { period: params.period, outlet: params.outlet });
    html = html.replace(/<a class="back" href="[^"]*">[^<]*<\/a>/, `<a class="back" href="${back}">‹ Kembali ke Overview</a>`);
    if (ov) html = html.replace(/href="#commercial-drill\?([^"]*)"/g, (m, q) => `href="#commercial-drill?${q}&amp;ovs=${esc(ov.ovs)}&amp;ove=${esc(ov.ove)}"`);
    return `<section class="cv-embed cv-embed-drill" data-legacy-route="commercial-drill" aria-labelledby="cv-embed-h"><header class="cv-embed-head"><div class="cv-embed-title"><span class="cv-embed-kicker">Overview › Executive Performance Summary · Rincian</span><h2 id="cv-embed-h">Metric Drill-down</h2><p class="cv-embed-note">Definisi metrik, rekonsiliasi per outlet dan transaksi POS pendukung (layar existing F1-03, logika tidak berubah).</p></div></header>${html}</section>`;
  };
}
H.HOOKS.boot = [...(H.HOOKS.boot || []), wrapAll, portalSwitch, drillFrame];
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

/* [key, V1.9 report name, source screen [route, params] ("Buka di …"), source label] */
const REPORTS = [
  ['exec', 'Executive Performance Summary', null, ''],
  ['funnel', 'Marketing Funnel Overview', ['digital', { view: 'funnel' }], 'Digital Growth · Funnel (F2-05)'],
  ['ads', 'Ads Performance & Profitability', ['digital', { view: 'ads' }], 'Digital Growth · Paid Advertising (F2-05)'],
  ['seo', 'SEO Funnel Performance & Execution', ['digital', { view: 'seo' }], 'Digital Growth · SEO & SEM (F2-05)'],
  ['social', 'Social Media Performance Overview', ['social', { view: 'analytics' }], 'Social Media · Analytics (F2-06)'],
  ['units', 'Unit Business Social Growth', ['social', { view: 'units' }], 'Social Media · Unit Business Growth (F2-06)'],
  ['content', 'Content Production Report', ['studio', { view: 'board' }], 'Content Creator · Production Board (F2-04)'],
  ['design', 'Commercial Design Report', ['com-branding', { cvtab: 'design-performance' }], 'Branding · Design Requests, Brand Foundation & Visibility'],
  ['website', 'Website Project Execution', ['digital', { cvtab: 'website' }], 'Digital Growth · Website Management'],
  ['partnership', 'Sales & Partnership Development', ['com-sales-b2b', { cvtab: 'performance' }], 'Sales B2B · POS Partner & Referral'],
  ['kol', 'Media Partner & KOL Performance', ['kol', { view: 'performance' }], 'Social Media · KOL & Endorsement (F2-07)']
];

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
const ovParams = (R, f, params, extra = {}) => ({ start: R.start, end: R.end, outlet: f.outlet !== 'all' ? f.outlet : '', report: params.report && params.report !== 'exec' ? params.report : '', state: params.state && params.state !== 'normal' ? params.state : '', r_src: params.r_src === 'hawk' ? 'hawk' : '', ...extra });

function reportFilters(R, f, params) {
  return `<form class="cv-filters" id="cv-range" aria-label="Filter laporan" data-cv-range>
    <label>View by Team <select name="team" disabled aria-describedby="cv-scope-note"><option>All Commercial</option></select></label>
    <label>View by Member <select name="member" disabled aria-describedby="cv-scope-note"><option>All Members</option></select></label>
    <label>Start Date <input type="date" name="start" value="${R.start}" max="${addDays(REF, -1)}" required></label>
    <label>End Date <input type="date" name="end" value="${R.end}" max="${addDays(REF, -1)}" required></label>
    ${hiddenInputs({ outlet: f.outlet !== 'all' ? f.outlet : '', report: params.report && params.report !== 'exec' ? params.report : '', state: params.state && params.state !== 'normal' ? params.state : '', r_src: params.r_src === 'hawk' ? 'hawk' : '' })}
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
const more = (attrs) => `<a ${attrs}>Rincian ›</a>`;
function rangeLine(R, f) {
  const out = f.outlet === 'all' ? 'Semua outlet' : SER.OUTLETS.find(o => o.key === f.outlet).name;
  const per = R.period && SER.PERIODS.find(p => p.id === R.period);
  const src = !R.period ? '' : per ? (R.partial ? ` · data SER per bulan: menampilkan ${per.label} (bulan penuh), rincian harian belum tersedia` : ` · ${per.label}`) : '';
  return `<p class="cv-range-line">${R.start} – ${R.end} · WITA · ${esc(out)}${esc(src)} · dibandingkan bulan sebelumnya</p>`;
}

/* ---- chart helpers (Master UI V1.9 presentation; colours: Commercial-scoped --cvx-* (V1.9 values, Owner exception 18 Dec 2026, .cv-overview only) with hawk.css token fallbacks) ---- */
const PALETTE = ['var(--p-people)', 'var(--gold)', 'var(--info)', 'var(--p-profit)', 'var(--p-place)', 'var(--violet)', 'var(--bronze)', 'var(--p-process)', 'var(--warn)', 'var(--p-facility)', 'var(--muted)'].map((v, i) => `var(--cvx-${i}, ${v})`);
const BRANCH_COLORS = ['var(--p-facility)', 'var(--gold)', 'var(--p-people)', 'var(--p-profit)'].map((v, i) => `var(--cvx-b${i}, ${v})`);
const shareTxt = (v, t) => t ? num(v / t * 100, 1) + '%' : '—';
/* Top 10 + Other: when there are 10 or fewer categories all are shown as-is (no artificial grouping) */
function top10(items) {
  if (items.length <= 10) return items;
  const rest = items.slice(10);
  return items.slice(0, 10).concat([{ key: 'other', label: `Other (${rest.length} lainnya)`, value: rest.reduce((s, x) => s + x.value, 0), attrs: rest[0].attrsAll || items[0].attrsAll }]);
}
/* ranked pie / donut + list (V1.9 "ranked-pie"): Category | Share, value as small text; each row drills down */
function rankedPie(items, total, fmtV, label, donutChart) {
  let off = 0;
  const r = donutChart ? 36 : 25, sw = donutChart ? 19 : 50;
  const segs = items.filter(i => i.value > 0).map((it, i) => { const len = total ? it.value / total * 100 : 0; const s = `<circle cx="50" cy="50" r="${r}" fill="none" style="stroke:${PALETTE[i % PALETTE.length]}" stroke-width="${sw}" pathLength="100" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"><title>${esc(it.label)}: ${fmtV(it.value)} (${shareTxt(it.value, total)})</title></circle>`; off += len; return s; }).join('');
  return `<div class="cv-ranked"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(label)}: ${items.map(it => esc(it.label) + ' ' + shareTxt(it.value, total)).join('; ')}">${donutChart ? '<circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--cvx-track, var(--line-2))" stroke-width="19"/>' : ''}${segs}</svg>
  <div class="cv-ranked-list"><div class="cv-ranked-head"><span>Category</span><b>Share</b></div>${items.map((it, i) => `<a ${it.attrs}><i style="background:${it.value > 0 ? PALETTE[items.filter(x => x.value > 0).indexOf(it) % PALETTE.length] : 'var(--line)'}"></i><span>${esc(it.label)} <small>${fmtV(it.value)}</small></span><b>${shareTxt(it.value, total)}</b></a>`).join('')}</div></div>`;
}
/* Annual Revenue Comparison: line + area chart (area under the current year), full-Rupiah axis.
   Months without data are not plotted (no artificial values). */
const YEAR_COLORS = { y2023: 'var(--cvx-y0, var(--line))', y2024: 'var(--cvx-y1, var(--muted))', y2025: 'var(--cvx-y2, var(--p-facility))', y2026: 'var(--cvx-y3, var(--gold))' };
/* W1b Executive Summary link refinement: every Executive Performance Summary link opens a native Commercial V1.9 tab
   with the Overview range (start/end) and, where the tab supports it, the outlet as its search (q). Metrics without a
   native V1.9 destination (legacy F1-03 drill, Reservation/Operational data, Preview shell catalog) are disabled in
   place: same label and position, href="#", aria-disabled, click prevented (no hash change, no scroll). The legacy
   drill route and its code stay untouched for W1c–W5. */
let OVC = {};
const EXEC_DEST = { revenue: 'fin', annual: 'fin', guests: 'fin', rpg: 'fin', romi: 'fin', budget: 'bud', channel: 'attr' };
const outletQ = (o) => { const x = o && o !== 'all' && SER.OUTLETS.find(y => y.key === o); return x ? x.name.replace(/^Jaens Spa /, '') : ''; };
const dh = (m, f, x = {}) => {
  const r = { start: OVC.ovs, end: OVC.ove };
  if (EXEC_DEST[m] === 'fin') return '#com-reporting' + qs({ cvtab: 'finance', ...r, q: x.q || outletQ(f.outlet) });
  if (EXEC_DEST[m] === 'bud') return '#commercial-budget' + qs({ cvtab: 'overview', ...r });
  if (EXEC_DEST[m] === 'attr') return '#digital' + qs({ cvtab: 'attribution', ...r });
  return null;
};
const OFF_TITLE = { screens: 'Tautan lintas portal dinonaktifkan di Executive Summary' };
const offAttrs = (key) => `href="#" aria-disabled="true" tabindex="-1" data-cv-off="${key}" title="${OFF_TITLE[key] || 'Rincian belum tersedia di Commercial V1.9 (dinonaktifkan sementara)'}"`;
/* link attributes for an Executive Summary metric: native V1.9 href, or the disabled state */
const ha = (m, f, x = {}) => { const h = dh(m, f, x); return h ? `href="${h}"` : offAttrs(m); };
/* disabled links: no navigation, no hash change, no scroll jump (capture phase, before any other handler) */
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[data-cv-off]');
  if (a) { e.preventDefault(); e.stopPropagation(); }
}, true);
function annualChart(rows, f) {
  const keys = ['y2023', 'y2024', 'y2025', 'y2026'];
  const vals = rows.flatMap(r => keys.map(k => r[k])).filter(v => v !== null);
  const step = 1e9, max = Math.max(step, Math.ceil(Math.max(1, ...vals) / step) * step);
  const W = 760, Hh = 520, L = 132, R = 20, T = 16, B = 34;
  const x = i => L + i * (W - L - R) / 11, y = v => T + (max - v) * (Hh - T - B) / max;
  const pts = k => rows.map((r, i) => [i, r[k]]).filter(p => p[1] !== null);
  const segs = k => { const out = []; let cur = []; rows.forEach((r, i) => { if (r[k] === null) { if (cur.length) out.push(cur); cur = []; } else cur.push([i, r[k]]); }); if (cur.length) out.push(cur); return out; };
  const cur = pts('y2026');
  const area = cur.length ? `<path d="M${x(cur[0][0])} ${y(0)} ${cur.map(([i, v]) => `L${x(i)} ${y(v)}`).join(' ')} L${x(cur[cur.length - 1][0])} ${y(0)}Z" style="fill:var(--cvx-y3, var(--gold))" opacity=".13"/>` : '';
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const last = cur.length ? rows[cur[cur.length - 1][0]].label : '';
  return `<div class="cv-legend cv-plot-legend">${keys.map(k => `<span><i style="background:${YEAR_COLORS[k]}"></i>${k.slice(1)}</span>`).join('')}</div>
  <a class="chart-link cv-annual-link" ${ha('annual', f)} aria-label="Buka rincian revenue bulanan"><svg class="cv-area" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Revenue bulanan 2023 sampai 2026 dalam Rupiah. Nilai lengkap ada di tabel di bawah grafik.">
  ${ticks.map(v => `<path d="M${L} ${y(v)}H${W - R}" style="stroke:var(--cvx-grid, var(--line))"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" style="fill:var(--cvx-axis, var(--muted))">${rp(v)}</text>`).join('')}
  ${area}
  ${keys.map(k => segs(k).map(s => `<polyline points="${s.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}" fill="none" style="stroke:${YEAR_COLORS[k]}" stroke-width="${k === 'y2026' ? 2.7 : 1.7}"/>`).join('') + pts(k).map(([i, v]) => `<circle cx="${x(i)}" cy="${y(v)}" r="${k === 'y2026' ? 3.3 : 2}" style="fill:${YEAR_COLORS[k]}"><title>${rows[i].label} ${k.slice(1)}: ${rp(v)}</title></circle>`).join('')).join('')}
  ${rows.map((r, i) => `<text x="${x(i)}" y="${Hh - 9}" font-size="12" text-anchor="middle" style="fill:var(--cvx-axis, var(--muted))">${r.label}</text>`).join('')}</svg></a>
  <p class="cv-note">2026 aktual sampai ${esc(last)}; bulan tanpa data tidak diplot. Sumbu dalam Rupiah penuh.</p>
  <details class="cv-details"><summary>Lihat tabel revenue bulanan</summary>${table(['Bulan', '2026', '2025', '2024', '2023', 'Sumber 2026'], rows.map(r => [r.label, ...['y2026', 'y2025', 'y2024', 'y2023'].map(k => r[k] === null ? '—' : rp(r[k])), r.source2026]))}</details>`;
}
/* Budget Realization donut: realization + open commitment on the envelope; remaining = pagu − commitment − realization */
function budgetDonut(c, f, sb) {
  const real = Math.max(0, Math.min(100, (c.realization || 0) * 100)), comm = Math.max(0, Math.min(100 - real, SER.div(c.committed, c.pagu) * 100 || 0));
  return `<div class="cv-budget"><svg viewBox="0 0 100 100" role="img" aria-label="Realisasi ${pct(c.realization)} dari pagu">
    <circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--cvx-track, var(--line-2))" stroke-width="19"/>
    <circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--cvx-real, var(--gold))" stroke-width="19" pathLength="100" stroke-dasharray="${real} 100" transform="rotate(-90 50 50)"><title>Realisasi ${rp(c.actual)}</title></circle>
    ${comm ? `<circle cx="50" cy="50" r="36" fill="none" style="stroke:var(--cvx-commit, var(--champagne))" stroke-width="19" pathLength="100" stroke-dasharray="${comm} 100" stroke-dashoffset="${-real}" transform="rotate(-90 50 50)"><title>Komitmen terbuka ${rp(c.committed)}</title></circle>` : ''}
    <text x="50" y="49" text-anchor="middle" font-size="17" font-weight="650" style="fill:var(--ink)">${num(real, 0)}%</text><text x="50" y="61" text-anchor="middle" font-size="8" style="fill:var(--cvx-axis, var(--muted))">Realisasi</text></svg>
    <dl><div><dt>Total Budget (pagu)</dt><dd>${rp(c.pagu)}</dd></div><div><dt><i style="background:var(--cvx-real, var(--gold))"></i>Realisasi</dt><dd>${rp(c.actual)}</dd></div><div><dt><i style="background:var(--cvx-commit, var(--champagne))"></i>Komitmen terbuka</dt><dd>${rp(c.committed)}</dd></div><div><dt><i style="background:var(--cvx-track, var(--line-2))"></i>Sisa tersedia</dt><dd>${rp(c.remaining)}</dd></div></dl></div>
  <p class="cv-note">Sisa tersedia = pagu − komitmen − realisasi. ${c.ids.includes('OUT-UBD') && f.period === '2026-08' ? `Termasuk CMP-001 dari sandbox: komitmen ${rp(sb.committed)}, realisasi ${rp(sb.actual)}.` : ''} <a ${ha('budget', f)}>Buka Commercial Budget ›</a></p>`;
}
/* ROMI: one definition per chart (ROMI kontribusi), previous vs selected month; other ratios stay contextual */
function romiPanel(c, p, f) {
  const prevLbl = SER.MONTHS[Number(SER.prevPeriod(f.period).slice(5)) - 1], curLbl = SER.MONTHS[Number(f.period.slice(5)) - 1];
  const bars = [[prevLbl, p.hasData ? p.romi : null, 'var(--cvx-y0, var(--line))'], [curLbl, c.romi, 'var(--cvx-y3, var(--gold))']];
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
  const rows = shown.map(x => ({ label: x.r, attrs: ha('cancel', f, { q: x.r }), parts: cancel.map(b => b.reasons[x.r] || 0), total: x.total }))
    .concat(rest.length ? [{ label: `Lainnya (${rest.length} alasan)`, attrs: ha('cancel', f), parts: cancel.map(b => rest.reduce((s, x) => s + (b.reasons[x.r] || 0), 0)), total: rest.reduce((s, x) => s + x.total, 0) }] : []);
  const max = Math.max(1, ...rows.map(r => r.total));
  return `<div class="cv-legend">${cancel.map((b, i) => `<a ${ha('cancel', f, { branch: b.outlet })}><i style="background:${BRANCH_COLORS[i % 4]}"></i>${esc(b.name)}</a>`).join('')}</div>
  <div class="cv-hbars" role="list">${rows.map(r => `<a class="cv-hbar" role="listitem" ${r.attrs} aria-label="${esc(r.label)}: ${r.total} kejadian (${cancel.map((b, i) => esc(b.name) + ' ' + r.parts[i]).join(', ')})"><span class="cv-hbar-l">${esc(r.label)}</span><span class="cv-hbar-t"><span class="cv-hbar-s" style="width:${r.total / max * 100}%">${r.parts.map((v, i) => v ? `<i style="flex:${v};background:${BRANCH_COLORS[i % 4]}" title="${esc(cancel[i].name)}: ${v}">${v >= 6 ? v : ''}</i>` : '').join('')}</span></span><b>${r.total}</b></a>`).join('')}</div>
  <p class="cv-note">Jumlah kejadian per alasan (inquiry lost + booking batal), dipecah per outlet.</p>
  <details class="cv-details"><summary>Rincian per outlet dan semua alasan</summary>${table(['Outlet', 'Inquiry lost', 'Booking batal', 'Total'], cancel.map(x => [`<a ${ha('cancel', f, { branch: x.outlet })}>${esc(x.name)}</a>`, num(x.lost), num(x.cancelled), `<b>${num(x.total)}</b>`]))}${table(['Alasan', ...cancel.map(x => esc(x.name)), 'Total'], reasons.map(x => [x.r, ...cancel.map(b => num(b.reasons[x.r] || 0)), `<b>${num(x.total)}</b>`]))}</details>`;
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
  <details class="cv-details cv-insight-detail"><summary>Temuan, hipotesis &amp; tindakan${n ? ` (${n})` : ''}</summary>${H.insight(S, f).replace(/href="#commercial-team"/g, `href="#com-xrace${qs({ cvtab: 'daily', start: OVC.ovs, end: OVC.ove })}"`)}</details>`;
}

function execSummary(R, f, params) {
  OVC = { ovs: R.start, ove: R.end };
  const state = H.state, S = SER.summary(state, f.period, f.outlet), c = S.cur, p = S.prev;
  const role = H.prefs.role, roleName = (H.ROLES.find(r => r[0] === role) || [, role])[1];
  const roleLine = `<p class="cv-role"><b>Ringkasan ${esc(roleName)}:</b> ${H.ROLE_SUMMARY[role] || ''} <span class="cv-role-links"><a ${ha('revenue', f)}>Rincian revenue</a> · <a ${ha('budget', f)}>Budget Management</a> · <a ${offAttrs('screens')}>Peta layar</a></span></p>`;
  const head = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}<span class="badge demo">DATA DEMO</span></div>`;
  const missing = c.missingTarget && c.missingTarget.length;
  /* three V1.9 KPIs (full Rupiah); existing metrics kept as contextual detail lines, each with its own drill-down */
  const ctx = (metric, label, value) => `<a class="cv-ctx" ${ha(metric, f)}>${label} <b>${value}</b></a>`;
  const k = (metric, title, value, delta, extra, cls) => `<div class="kpi ${cls} cv-kpi"><a class="kpi-btn cv-kpi-main" ${ha(metric, f)}><span class="cv-kpi-top"><span class="lbl">${title}</span><span class="more">Rincian ›</span></span><span class="val">${value}</span><span class="sub">${delta}</span></a><div class="cv-kpi-ctx">${extra}</div></div>`;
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
  const groups = top10(S.groups.slice().sort((a, b) => (a.key === 'Tidak diketahui') - (b.key === 'Tidak diketahui') || b.revenue - a.revenue).map(g => ({ key: g.key, label: g.key, value: g.revenue, attrs: ha('channel', f, { group: g.key }), attrsAll: ha('channel', f) })));
  const tail = (k) => ['Lainnya', 'Tidak diketahui'].indexOf(k) + 1;
  const countries = top10(S.countries.slice().sort((a, b) => tail(a.key) - tail(b.key) || b.customers - a.customers).map(x => ({ key: x.key, label: x.key, value: x.customers, attrs: ha('country', f, { country: x.key }), attrsAll: ha('country', f) })));
  /* Revenue by Branch: the same SER slice per outlet (paid POS revenue, guests) as the outlet filter */
  const outs = (f.outlet === 'all' ? SER.OUTLETS : SER.OUTLETS.filter(o => o.key === f.outlet)).map(o => ({ o, x: SER.slice(S.ds, f.period, o.key) }));
  const maxRev = Math.max(1, ...outs.map(r => r.x.revenue || 0));
  const branch = `<div class="cv-branch-bars">${outs.map(({ o, x }) => H.barLink(dh('revenue', f, { q: outletQ(o.key) }), esc(o.name), x.hasData ? rp(x.revenue) : '—', (x.revenue || 0) / maxRev)).join('')}</div>` +
    table(['Branch', 'Revenue', 'Guests'], outs.map(({ o, x }) => [esc(o.name), x.hasData ? rp(x.revenue) : '—', x.hasData ? num(x.guests) : '—']));
  return head + roleLine + kpis + `
  <div class="cv-grid">
    ${panel('Annual Revenue Comparison', more(ha('annual', f)), annualChart(S.annual, f), 'cv-span7 cv-annual')}
    <div class="cv-side cv-span5">
      ${panel('Budget Realization', more(ha('budget', f)), budgetDonut(c, f, sb), 'cv-budget-panel')}
      ${panel('Return on Marketing Investment', more(ha('romi', f)), romiPanel(c, p, f), 'cv-romi')}
    </div>
    ${panel('Tracking by Channel Group', more(ha('channel', f)), `${rankedPie(groups, c.revenue, rp, 'Revenue per grup channel', false)}<p class="cv-note">Top 10 + Other · share revenue POS dibayar per grup sumber akuisisi (penyebut ${rp(c.revenue)}).</p><p class="cv-panel-foot">${ctx('channel', 'Coverage atribusi', `${pct(c.coverage)} <small class="muted">(revenue bersumber ÷ total revenue)</small>`)}</p>`, 'cv-span6 cv-channel')}
    ${panel('Tracking by Country', more(ha('country', f)), `${rankedPie(countries, c.customers, v => num(v), 'Pelanggan per negara', true)}<p class="cv-note">Top 10 + Other · ${S.countries.length <= 10 ? `semua ${S.countries.length} kategori ditampilkan` : 'sisanya digabung ke Other'} · share pelanggan unik (penyebut ${num(c.customers)}).</p><p class="cv-panel-foot">${ctx('forecast', 'Country Forecast Accuracy', `${pct(c.forecastAccuracy)} <small class="muted">bias ${c.forecastBias === null ? '—' : (c.forecastBias >= 0 ? '+' : '') + pct(c.forecastBias)} · ${num(c.forecastTotal)} forecast vs ${num(c.forecastActual)} aktual</small>`)}</p>`, 'cv-span6 cv-country')}
    ${panel('Cancellation Reason by Branch', more(ha('cancel', f)), cancelBars(S.cancel, f), 'cv-span6 cv-cancel')}
    ${panel('Revenue by Branch', more(ha('revenue', f)), `${branch}<p class="cv-note">Revenue POS dibayar per outlet · definisi sama dengan Total Revenue.</p>`, 'cv-span6 cv-branch')}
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
const DATES = { funnel: 'month', ads: 'month', seo: 'month', social: 'day', units: 'day', content: 'none', design: 'day', website: 'none', partnership: 'day', kol: 'none' };
const INTERNAL = { funnel: 'Platform, Campaign', ads: 'Platform, Campaign', seo: 'tidak ada (snapshot SEO bulanan)', social: 'Platform', units: 'Platform', content: 'tidak ada (kondisi board saat ini)', design: 'tidak ada; tanggal tenggat dan tanggal selesai permintaan desain', website: 'tidak ada', partnership: 'tidak ada; tanggal transaksi POS', kol: 'Type, Stage, PIC' };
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
/* ================= W1b · Overview report presentation = Master UI V1.9 (10 reports, not Executive) =================
   Each report is laid out like its V1.9 counterpart (stat rows, two-column chart panels, tables, Insight Summary,
   report note) and reads ONLY existing HAWK-Preview sources: SER POS dataset (tx, leads), MK platform snapshots
   (ads, SEO, social, KOL), CX (content, assets, publications, brands, offline design requests) and the shared
   Commercial work/operations records (H.cvWork, H.cvOps). Nothing is copied from the V1.9 HTML.
   Where a V1.9 metric or series has no HAWK source (daily series, technical health, time on site, website project
   master…) the slot keeps its V1.9 position and shows "Data Not Available" with the reason — no figure is invented.
   Source screens stay reachable ("Buka di …" + "Rincian ›" per panel); their filters, drill-downs and exports are
   unchanged. Report-level filters that existed inside Overview (Platform, Campaign, KOL Type/Stage/PIC) are kept as
   r_* params. Styling: commercial-v19.css (.cvr-*), hawk.css tokens only. */
/* ---------- V1.9 chart primitives (shared by Data HAWK and Design Demo) ----------
   Geometry and styling follow the Master UI V1.9 source: lineChart viewBox 640×220, margins L55 R12 T10 B32,
   max × 1.08, five gridlines, 2.5px polylines without resting markers, hover/focus columns with a dashed guide,
   point markers and a tooltip; x labels every 5th point (plus the last) when more than 15 points; legend
   centred above the plot with 9px swatches. Colours come from the series classes cvr-k0…k4 (commercial-v19.css). */
function tipAttr(label, rows) {
  return `data-cvr-tip="${esc(JSON.stringify({ t: label, r: rows }))}" tabindex="0" aria-label="${esc(label + ': ' + rows.map(r => r[0] + ' ' + r[1]).join('; '))}"`;
}
function vLegend(names, cls = 'cvr-k') {
  return `<div class="cvr-legend">${names.map((n, i) => `<span><i class="${cls}${i}" aria-hidden="true"></i>${esc(n)}</span>`).join('')}</div>`;
}
function vLine(o) {
  const W = 640, Hh = 220, L = 55, R = 12, T = 10, B = 32, labels = o.labels, series = o.series;
  const all = series.flatMap(s => s.values).filter(v => v !== null && Number.isFinite(v));
  const max = Math.max(1, ...all) * 1.08;
  const x = i => L + i * (W - L - R) / Math.max(1, labels.length - 1), y = v => T + (max - v) * (Hh - T - B) / max;
  const grid = [0, 0.25, 0.5, 0.75, 1].map(q => `<path class="cvr-grid" d="M${L} ${y(q * max).toFixed(1)}H${W - R}"/><text class="cvr-axis" x="${L - 7}" y="${(y(q * max) + 4).toFixed(1)}" text-anchor="end">${esc(o.axis(q * max))}</text>`).join('');
  const xl = labels.map((l, i) => labels.length > 15 && i % 5 !== 0 && i !== labels.length - 1 ? '' : `<text class="cvr-axis" x="${x(i).toFixed(1)}" y="${Hh - 9}" text-anchor="middle">${esc(l)}</text>`).join('');
  const lines = series.map((s, si) => { const pts = s.values.map((v, j) => v === null || !Number.isFinite(v) ? '' : `${x(j).toFixed(1)},${y(v).toFixed(1)}`).filter(Boolean);
    return pts.length === 1 ? `<circle class="cvr-dot cvr-k${si}" cx="${pts[0].split(',')[0]}" cy="${pts[0].split(',')[1]}" r="3.5"/>` : `<polyline class="cvr-line cvr-k${si}" points="${pts.join(' ')}"/>`; }).join('');
  const hits = labels.map((l, j) => {
    const left = j === 0 ? L : (x(j - 1) + x(j)) / 2, right = j === labels.length - 1 ? W - R : (x(j) + x(j + 1)) / 2;
    const rows = series.map((s, si) => [s.name, s.values[j] === null || !Number.isFinite(s.values[j]) ? 'N/A' : o.tip(s.values[j]), si]);
    if (o.total) rows.push([o.total, o.tip(series.reduce((t, s) => t + (s.values[j] || 0), 0)), -1]);
    return `<g class="cvr-hit" ${tipAttr((o.tipLabels || labels)[j], rows)}><g class="cvr-marker" pointer-events="none"><line x1="${x(j).toFixed(1)}" x2="${x(j).toFixed(1)}" y1="${T}" y2="${Hh - B}"/>${series.map((s, si) => s.values[j] === null || !Number.isFinite(s.values[j]) ? '' : `<circle class="cvr-k${si}" cx="${x(j).toFixed(1)}" cy="${y(s.values[j]).toFixed(1)}" r="4"/>`).join('')}</g><rect x="${left.toFixed(1)}" y="${T}" width="${Math.max(1, right - left).toFixed(1)}" height="${Hh - B - T}" fill="transparent" pointer-events="all"/></g>`;
  }).join('');
  return vLegend(series.map(s => s.name)) + `<svg class="cvr-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.aria || series.map(s => s.name).join(', '))}">${grid}${xl}${lines}${hits}</svg>`;
}
/* V1.9 reportempty: plain muted text inside the panel (no figure) */
const vEmpty = (text) => `<div class="cvr-empty" role="status">${text}</div>`;
/* V1.9 chart tooltip (hover / keyboard focus) */
(() => {
  let tip = null, active = null;
  const hide = () => { if (tip) tip.hidden = true; if (active) active.classList.remove('tip-active'); active = null; };
  const show = (el, cx, cy) => {
    let d; try { d = JSON.parse(el.getAttribute('data-cvr-tip')); } catch (e) { return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'cvr-tooltip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
    tip.innerHTML = `<strong>${esc(d.t)}</strong>` + d.r.map(r => `<div class="cvr-tip-row"><i class="${r[2] >= 0 ? 'cvr-k' + r[2] : 'cvr-ktotal'}"></i><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, cx + 14)) + 'px';
    tip.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, cy - h - 12 < 8 ? cy + 16 : cy - h - 12)) + 'px';
    if (active && active !== el) active.classList.remove('tip-active');
    active = el; el.classList.add('tip-active'); shownAt = Date.now();
  };
  document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('[data-cvr-tip]'); if (el) show(el, e.clientX, e.clientY); else if (active) hide(); });
  document.addEventListener('mousemove', (e) => { if (active && tip && !tip.hidden) { const el = e.target.closest && e.target.closest('[data-cvr-tip]'); if (el === active) show(el, e.clientX, e.clientY); } });
  document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('[data-cvr-tip]'); if (el) { const r = el.getBoundingClientRect(); show(el, r.left + r.width / 2, r.top); } else hide(); });
  document.addEventListener('focusout', hide);
  let shownAt = 0;
  window.addEventListener('scroll', () => { if (Date.now() - shownAt > 400) hide(); }, true);
  window.addEventListener('hashchange', hide);
})();
const RX = (() => {
  const V = {};
  const ds = () => SER.dataset(H.state);
  const cx = () => CX.ensure(H.state);
  const mk = () => cx().mk;
  const person = (id) => id ? esc(CX.personName(id)) : '—';
  const NA = 'Data Not Available';
  const short = (v) => { const a = Math.abs(v); return a >= 1e9 ? dec(v / 1e9) + 'M' : a >= 1e6 ? dec(v / 1e6) + 'jt' : a >= 1e3 ? dec(v / 1e3) + 'rb' : dec(v); };
  const niceMax = (v) => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
  const stat = (label, value, sub, na) => `<section class="card cvr-stat${na ? ' cvr-stat-na' : ''}"><span class="cvr-stat-label">${esc(label)}</span><strong class="cvr-stat-val">${na ? '—' : value}</strong><span class="cvr-stat-sub">${na ? `<b>${NA}</b> · ${sub}` : sub}</span></section>`;
  const stats = (items, cls = '') => `<div class="cvr-stats ${cls}">${items.join('')}</div>`;
  const rp_ = (title, href, body, cls = '') => panel(esc(title), href ? more(`href="${href}"`) : '', body, 'cvr-panel ' + cls);
  const naBody = (why) => `<div class="cvr-na" role="status"><b>${NA}</b><p>${why}</p></div>`;
  const two = (a, b) => `<div class="cvr-two">${a}${b}</div>`;
  const insight = (text) => rp_('Insight Summary', '', `<p class="cvr-insight-text">${text}</p>`, 'cvr-insight');
  const note = (text) => `<p class="cvr-note">${text}</p>`;
  const legend = (names) => `<div class="cvr-legend">${names.map((n, i) => `<span><i class="cvr-k${i}" aria-hidden="true"></i>${esc(n)}</span>`).join('')}</div>`;
  /* line chart (V1.9 lineChart geometry/styling, see vLine) over the labelled points that exist in the source */
  function lineChart(labels, series, fmt, aria) {
    return vLine({ labels, series, axis: (v) => short(v), tip: fmt, aria });
  }
  /* horizontal bar rows (V1.9 .barrow) */
  const bars = (rows) => `<div class="cvr-bars">${rows.map((r, i) => `<div class="cvr-barrow"><div class="cvr-bar-label"><span>${r.label}</span><b>${r.display}</b></div><div class="cvr-track"><span class="cvr-k${r.k ?? i}" style="width:${Math.max(0, Math.min(1, r.ratio || 0)) * 100}%"></span></div></div>`).join('')}</div>`;
  const sel = (name, label, options, value) => `<label>${label}<select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value || '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const filters = (items) => items.length ? `<form class="cvr-filters" data-cv-rep aria-label="Filter laporan ini">${items.join('')}</form>` : '';
  const div = (a, b) => b ? a / b : null;
  const monthsUpTo = (period, list) => list.filter(p => p <= period).sort();
  const MONLBL = (p) => SER.MONTHS[Number(p.slice(5)) - 1] + ' ' + p.slice(2, 4);

  /* ---------- Marketing Funnel Overview (monthly) ---------- */
  function adsRows(period, params) {
    const platform = MK.PLATFORMS.includes(params.r_platform) ? params.r_platform : '';
    return { platform, campaign: params.r_campaign || '', rows: MK.adsView(ds(), period).filter(r => !platform || r.platform === platform).filter(r => !params.r_campaign || r.campaign === params.r_campaign) };
  }
  const adsFilters = (a) => filters([sel('r_platform', 'Platform', [['', 'All Platforms'], ...MK.PLATFORMS.map(p => [p, p])], a.platform), sel('r_campaign', 'Campaign', [['', 'All Campaigns'], ...cx().campaigns.map(c => [c.id, c.id + ' · ' + c.name])], a.campaign)]);
  const byPlatform = (rows, key) => MK.PLATFORMS.map(p => [p, rows.filter(r => r.platform === p).reduce((s, r) => s + r[key], 0)]).filter(([, v], i, all) => rows.some(r => r.platform === all[i][0]));
  V.funnel = (ctx) => {
    const a = adsRows(ctx.R.period, ctx.params), src = (v) => `#digital${qs({ view: v, period: ctx.R.period, platform: a.platform, campaign: a.campaign })}`;
    const st = [
      { name: 'Awareness', def: 'Ads impressions (platform snapshot)', rows: byPlatform(a.rows, 'impressions') },
      { name: 'Interest', def: 'Ads clicks (platform snapshot)', rows: byPlatform(a.rows, 'clicks') },
      { name: 'Desire', def: 'Tidak ada indikator Desire di sumber HAWK (engagement/intent belum didefinisikan)', rows: null },
      { name: 'Leads', def: 'Lead tercatat HAWK dari campaign iklan', rows: byPlatform(a.rows, 'leads') },
      { name: 'Deals', def: 'Booking dibayar POS dari campaign iklan', rows: byPlatform(a.rows, 'bookings') }
    ].map(s => ({ ...s, total: s.rows ? s.rows.reduce((t, [, v]) => t + v, 0) : null }));
    const nextText = (i) => { const s = st[i], n = st[i + 1];
      if (!n) return `${pct(div(s.total, st[0].total), 2)} of Awareness`;
      if (s.total === null || n.total === null) return `${n.name}: ${NA}`;
      return `${pct(div(n.total, s.total), 2)} to ${n.name} →`; };
    const scores = `<div class="cvr-funnel">${st.map((s, i) => `<section class="card cvr-fscore cvr-st${i}"><span class="cvr-stat-label">${s.name}</span><strong class="cvr-stat-val">${s.total === null ? '—' : num(s.total)}</strong><span class="cvr-stat-sub">${s.total === null ? `<b>${NA}</b>` : esc(s.def)}</span><div class="cvr-fnext">${nextText(i)}</div></section>`).join('')}</div>`;
    const detail = `<div class="cvr-funnel-detail">${st.map((s, i) => rp_(`${s.name} Breakdown`, s.rows ? src(i === 4 || i === 3 ? 'ads' : 'funnel') : '', s.rows === null ? naBody(esc(s.def) + '.') :
      `<p class="cvr-sub">Contribution to ${s.name} · ${num(s.total)} total</p><div class="cvr-stack" role="img" aria-label="${esc(s.rows.map(([n, v]) => n + ': ' + pct(div(v, s.total), 1)).join('; '))}">${s.rows.map(([n, v], j) => `<span class="cvr-f${j}" style="flex-basis:${(div(v, s.total) || 0) * 100}%" title="${esc(n)}: ${num(v)}"></span>`).join('')}</div>
      <div class="cvr-contrib">${s.rows.map(([n, v], j) => `<div class="cvr-contrib-item"><div class="cvr-contrib-label"><i class="cvr-f${j}" aria-hidden="true"></i>${esc(n)}</div><div class="cvr-contrib-val"><strong>${num(v)}</strong><b>${pct(div(v, s.total), 2)}</b></div><div class="cvr-track"><span class="cvr-f${j}" style="width:${(div(v, s.total) || 0) * 100}%"></span></div></div>`).join('')}</div>`, (i < 2 ? 'cvr-span3' : 'cvr-span2') + ' cvr-fdetail cvr-st' + i)).join('')}</div>`;
    const lead = st[3].total, deal = st[4].total;
    return { filters: adsFilters(a), body: scores + detail + insight(`Klik ke lead ${pct(div(lead, st[1].total), 2)}; lead ke booking dibayar ${pct(div(deal, lead), 2)}. Tahap Desire belum punya indikator di HAWK sehingga ditampilkan Data Not Available, bukan nol. Kontribusi dihitung per platform iklan${a.platform ? ' (filter ' + esc(a.platform) + ')' : ''}. Ini rasio aktivitas agregat, bukan kohort per orang.`) +
      note('Sumber: Digital Growth · Funnel (snapshot platform iklan, lead HAWK, booking dibayar POS). Persentase dibulatkan terpisah dan bisa tidak berjumlah tepat 100%.') };
  };

  /* ---------- Ads Performance & Profitability (monthly) ---------- */
  V.ads = (ctx) => {
    const a = adsRows(ctx.R.period, ctx.params), t = a.rows.reduce((s, r) => ({ i: s.i + r.impressions, c: s.c + r.clicks, sp: s.sp + r.spend, l: s.l + r.leads, wa: s.wa + r.waLeads, rv: s.rv + r.revenue }), { i: 0, c: 0, sp: 0, l: 0, wa: 0, rv: 0 });
    const src = `#digital${qs({ view: 'ads', period: ctx.R.period, platform: a.platform, campaign: a.campaign })}`;
    const pf = MK.PLATFORMS.filter(p => a.rows.some(r => r.platform === p)).map(p => { const rs = a.rows.filter(r => r.platform === p); return { p, i: rs.reduce((s, r) => s + r.impressions, 0), c: rs.reduce((s, r) => s + r.clicks, 0), sp: rs.reduce((s, r) => s + r.spend, 0), rv: rs.reduce((s, r) => s + r.revenue, 0) }; });
    /* WhatsApp leads per outlet per month: SER lead records (contact WhatsApp) of the campaigns in view */
    const camps = a.rows.map(r => r.campaign).filter(Boolean), months = monthsUpTo(ctx.R.period, [...new Set(ds().leads.map(l => l.period))]);
    const waSeries = SER.OUTLETS.map(o => ({ name: o.name.replace('Jaens Spa ', ''), values: months.map(m => ds().leads.filter(l => l.period === m && l.outlet === o.id && l.contact === 'WhatsApp' && camps.includes(l.campaign)).length) }));
    const x = (v) => v === null ? '—' : dec(v) + '×';
    const body = stats([
      stat('ROAS (Verified POS)', x(div(t.rv, t.sp)), 'Revenue POS dibayar ÷ spend snapshot'),
      stat('WhatsApp Leads', num(t.wa), 'Recorded Leads (kontak WhatsApp)'),
      stat('Ads Impressions', num(t.i), 'Recorded Impressions'),
      stat('Ads Clicks', num(t.c), 'Recorded Clicks')]) +
      two(rp_('Return on Ad Spend', src, vEmpty(`Seri ROAS harian: ${NA}. Spend di sumber HAWK hanya snapshot bulanan per platform; ROAS periode ini ada di KPI dan per platform di Ads by Platform.`)),
        rp_('WhatsApp Leads', src, months.length ? lineChart(months.map(MONLBL), waSeries, v => num(v), 'WhatsApp leads per outlet per bulan') + `<p class="cvr-chart-note">Per outlet per bulan (lead tidak bertanggal harian). Seri harian: ${NA}.</p>` : naBody('Belum ada lead untuk periode ini.'))) +
      two(rp_('Digital Ads Impressions', src, vEmpty(`Seri impressions harian per platform: ${NA}. Sumber HAWK menyimpan snapshot bulanan; nilainya ada di Ads by Platform.`)),
        rp_('Digital Ads Clicks', src, vEmpty(`Seri clicks harian per platform: ${NA}. Sumber HAWK menyimpan snapshot bulanan; nilainya ada di Ads by Platform.`))) +
      stats([stat('CTR', pct(div(t.c, t.i), 2), 'Clicks ÷ Impressions'), stat('CPC', rp(div(t.sp, t.c)), 'Cost per Click'), stat('CPL', rp(div(t.sp, t.l)), `Cost per Lead · ${num(t.l)} lead`), stat('CPM', rp(t.i ? t.sp / t.i * 1000 : null), 'Cost per Mille')]) +
      rp_('Ads by Platform', src, table(['Platform', 'Impressions', 'Clicks', 'Spend', 'ROAS'], pf.map(r => [esc(r.p), num(r.i), num(r.c), rp(r.sp), x(div(r.rv, r.sp))]))) +
      insight(`Click-to-lead ${pct(div(t.l, t.c), 2)}. ROAS memakai revenue POS dibayar dari campaign ber-UTM dibagi spend snapshot platform, bukan ROAS laporan platform. Snapshot spend tersedia per bulan, jadi grafik harian V1.9 tidak diisi (tanpa pemecahan angka bulanan); pilih Design Demo untuk meninjau tampilan grafik harian.`);
    return { filters: adsFilters(a), body };
  };

  /* ---------- SEO Funnel Performance & Execution (monthly snapshot) ---------- */
  V.seo = (ctx) => {
    const src = `#digital${qs({ view: 'seo', period: ctx.R.period })}`, per = SER.PERIODS.find(p => p.id === ctx.R.period);
    const eng = MK.SEO.reduce((s, q) => s + q.engaged, 0);
    const body = stats([stat('Engaged Sessions', num(eng), 'Snapshot GA4 demo'), stat('Average Time on Site', '', 'durasi sesi tidak ada di sumber', true), stat('Articles Published or Refreshed', '', 'belum ada catatan artikel website', true), stat('Content Updates', '', 'belum ada log pembaruan konten website', true)]) +
      two(rp_('Technical Health Score', '', naBody('HAWK belum menyimpan audit teknis website (kecepatan, indeks, error crawl).'), 'cvr-tall'),
        rp_('SEO Execution', src, naBody('Status eksekusi SEO belum dicatat sebagai data. Backlog SEO tetap tersedia di layar sumber.'), 'cvr-tall')) +
      rp_('Keyword Ranking & Activity Details', src, table(['Date', 'Website', 'Query', 'Position', 'Clicks'], MK.SEO.map(q => [esc(per ? per.label : '—'), `<code>${esc(q.url)}</code>`, esc(q.query), num(q.rank, 1), num(q.clicks)])) + note('Snapshot GSC demo bulanan (tanpa tanggal harian); kolom Date menunjukkan bulan laporan.')) +
      note('Sumber: Digital Growth · SEO & SEM (snapshot GSC / GA4 demo).');
    return { filters: '', body };
  };

  /* ---------- Social media (day range; platform metrics monthly) ---------- */
  function socialCtx(ctx) {
    const R = { start: ctx.R.start, end: ctx.R.end }, platform = ['Instagram', 'TikTok', 'Facebook'].includes(ctx.params.r_platform) ? ctx.params.r_platform : '';
    const month = MK.singleMonth(R), accOf = (id) => mk().accounts.find(a => a.id === id) || {};
    const rowsOf = (m) => mk().social.filter(s => s.period === m && (!platform || accOf(s.account).platform === platform));
    return { R, platform, month, accOf, rowsOf };
  }
  const socialFilters = (s) => filters([sel('r_platform', 'Platform', [['', 'All Platforms'], ['Instagram', 'Instagram'], ['TikTok', 'TikTok'], ['Facebook', 'Facebook']], s.platform)]);
  V.social = (ctx) => {
    const s = socialCtx(ctx), src = (v) => `#social${qs({ view: v, range: 'custom', start: s.R.start, end: s.R.end, platform: s.platform })}`;
    const rows = s.month ? s.rowsOf(s.month) : [], has = rows.length > 0, sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    const pfs = ['Facebook', 'Instagram', 'TikTok'].filter(p => !s.platform || p === s.platform);
    const pfAgg = (m, k) => pfs.map(p => mk().social.filter(r => r.period === m && s.accOf(r.account).platform === p).reduce((t, r) => t + r[k], 0));
    const top = has ? pfs.map((p, i) => [p, pfAgg(s.month, 'interactions')[i]]).sort((a, b) => b[1] - a[1])[0] : null;
    const pubs = cx().publications.filter(p => !s.platform || p.platform === s.platform).map(p => ({ p, st: MK.pubStatus(p, CX.TODAY) }));
    const published = pubs.filter(x => x.st === 'Published' && MK.inRange(s.R, x.p.publishedAt || x.p.scheduledAt));
    const why = s.month ? `belum ada metrik platform untuk ${SER.PERIODS.find(p => p.id === s.month)?.label || s.month}` : 'metrik platform per bulan; rentang lintas bulan tidak dijumlahkan';
    const months = s.month ? monthsUpTo(s.month, [...new Set(mk().social.map(r => r.period))]) : [];
    const trend = (k, title) => rp_(title, src('analytics'), has ? lineChart(months.map(MONLBL), pfs.map(p => ({ name: p, values: months.map(m => mk().social.filter(r => r.period === m && s.accOf(r.account).platform === p).reduce((t, r) => t + r[k], 0)) })), v => num(v), title + ' per bulan') + `<p class="cvr-chart-note">Titik bulanan dari sumber; seri harian: ${NA}.</p>` : naBody(why + '.'));
    const body = stats([
      stat('Overall Reach', num(sum('reach')), 'Recorded reach, tidak unik lintas platform', !has),
      stat('Overall Interactions', num(sum('interactions')), 'Recorded Interactions', !has),
      stat('Engagement Rate', pct(div(sum('interactions'), sum('reach')), 2), 'Interactions ÷ Reach', !has),
      stat('Total New Followers', num(sum('newFollowers')), 'Recorded New Followers', !has)]) +
      stats([
        stat('Net Follower Growth', num(sum('netFollowers')), 'Snapshot bulanan', !has),
        stat('Content Published', num(published.length), 'Publikasi terbit pada rentang ini'),
        stat('Total Profile Visits', num(sum('visits')), 'Recorded Profile Visits', !has),
        stat('Top Performing Platform', top ? esc(top[0]) : '', 'Interactions tertinggi pada bulan ini', !has)]) +
      two(trend('reach', 'Reach by Platform'), trend('interactions', 'Interactions by Platform')) +
      two(trend('newFollowers', 'New Followers by Platform'),
        rp_('Content Published by Platform', src('calendar'), table(['Platform', 'Published', 'Scheduled / Upcoming'], pfs.map(p => [esc(p), num(published.filter(x => x.p.platform === p).length), num(pubs.filter(x => x.p.platform === p && x.st === 'Scheduled').length)])) + note('Published = terbit pada rentang. Scheduled / Upcoming tidak dihitung sebagai Published.'))) +
      rp_('Top Performing Content by Views', src('analytics'), (() => { const t = cx().content.filter(c => c.results && c.results.views).sort((a, b) => b.results.views - a.results.views).slice(0, 5);
        return t.length ? table(['Content', 'Format', 'Views', 'Clicks', 'Leads', 'Bookings'], t.map(c => [`<a href="#studio${qs({ content: c.id, ctab: 'analytics' })}">${c.id} · ${esc(c.title)}</a>`, esc(c.format), num(c.results.views), num(c.results.clicks), num(c.results.leads), num(c.results.bookings)])) + note('Hasil kumulatif per konten (belum bertanggal), tidak mengikuti rentang tanggal.') : naBody('Belum ada referensi views per konten.'); })()) +
      insight(has ? `Engagement rate ${pct(div(sum('interactions'), sum('reach')), 2)} dari ${num(sum('reach'))} reach. Platform dengan interactions tertinggi: ${esc(top[0])}. Metrik platform adalah angka bulanan; publikasi dihitung dari tanggal terbit pada rentang.` : `Metrik platform ${why}. Publikasi tetap dihitung dari tanggal terbit pada rentang.`);
    return { filters: socialFilters(s), body };
  };
  V.units = (ctx) => {
    const s = socialCtx(ctx), src = `#social${qs({ view: 'units', range: 'custom', start: s.R.start, end: s.R.end, platform: s.platform })}`;
    const rows = s.month ? s.rowsOf(s.month) : [];
    const units = [...new Set(mk().accounts.map(a => a.unit))].map(u => { const rs = rows.filter(r => s.accOf(r.account).unit === u); return [esc(u), num(rs.reduce((t, r) => t + r.newFollowers, 0)), num(rs.reduce((t, r) => t + r.reach, 0)), num(rs.reduce((t, r) => t + r.interactions, 0))]; });
    const body = rp_('Social Growth by Business Unit', src, rows.length ? table(['Business Unit', 'New Followers', 'Reach', 'Interactions'], units) : naBody(s.month ? 'Belum ada metrik platform untuk bulan ini.' : 'Metrik platform tersedia per bulan; rentang lintas bulan tidak dijumlahkan.')) +
      note(`Metrik per unit dijumlah dari akun milik unit (${s.month ? 'bulanan · ' + (SER.PERIODS.find(p => p.id === s.month)?.label || s.month) : 'lintas bulan'}). Reach tidak unik lintas akun. Net follower dan ER tetap di layar sumber.`);
    return { filters: socialFilters(s), body };
  };

  /* ---------- Content Production Report (current workflow state) ---------- */
  V.content = () => {
    const done = ['Scheduled', 'Published', 'Analysed'], C = cx().content.filter(c => !c.archived);
    const completed = C.filter(c => done.includes(c.stage));
    const pubOf = (c) => cx().publications.filter(p => p.content === c.id && p.status === 'published' && p.publishedAt);
    const timed = C.filter(c => c.due && pubOf(c).length), onTime = timed.filter(c => pubOf(c).some(p => p.publishedAt.slice(0, 10) <= c.due));
    const rev = cx().assets.reduce((s, a) => s + Math.max(0, (a.version || 1) - 1), 0);
    const groups = {}; completed.forEach(c => { const k = (c.pics.creator || '') + '|' + c.format; groups[k] = (groups[k] || 0) + 1; });
    const work = H.cvWork ? H.cvWork.records().filter(w => w.team_ref === 'Content Creator') : [];
    const body = stats([
      stat('Approved Assets', num(cx().assets.filter(a => a.status === 'approved').length), `dari ${num(cx().assets.length)} aset`),
      stat('Completed Productions', num(completed.length), 'Konten Scheduled, Published atau Analysed'),
      stat('On-Time Delivery', timed.length ? pct(div(onTime.length, timed.length), 1) : '', timed.length ? `${num(onTime.length)} dari ${num(timed.length)} konten terbit ≤ tenggat` : 'belum ada konten terbit bertenggat', !timed.length),
      stat('Revisions', num(rev), 'Versi aset setelah v1')]) +
      rp_('Production by Format and Member', '#studio?cvtab=board', table(['Member', 'Format', 'Completed'], Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [pic, f] = k.split('|'); return [person(pic), esc(f), num(n)]; }))) +
      rp_('Work Evidence', '#com-work-management?cvtab=list', table(['Work Item', 'Team', 'PIC', 'Due', 'Status'], work.map(w => [esc(w.title), esc(w.team_ref), person(w.assignee_ref), w.due_at || '—', esc(w.status)]))) +
      note('Sumber: Content Creator · Production Board, Content Studio (aset, publikasi) dan work record bersama. Kondisi kerja saat ini; tidak difilter tanggal.');
    return { filters: '', body };
  };

  /* ---------- Commercial Design Report (offline design requests by due/done date) ---------- */
  V.design = (ctx) => {
    const R = ctx.R, off = cx().offline, inR = (d) => !!d && d >= R.start && d <= R.end;
    const target = off.filter(o => inR(o.due)), doneR = off.filter(o => inR(o.done) && ['Terdistribusi', 'Disetujui'].includes(o.status));
    const brands = cx().brands.map(b => ({ b, p: CX.brandProgress(b) }));
    /* weeks: 7-day blocks from Start Date */
    const weeks = []; for (let d = R.start, i = 1; d <= R.end && i <= 9; d = addDays(d, 7), i++) { const e = addDays(d, 6) < R.end ? addDays(d, 6) : R.end; const t = off.filter(o => o.due >= d && o.due <= e).length, c = off.filter(o => o.done && o.done >= d && o.done <= e && ['Terdistribusi', 'Disetujui'].includes(o.status)).length; weeks.push([`W${i} · ${d.slice(5)}–${e.slice(5)}`, num(c), num(t), t ? pct(c / t, 1) : '—']); }
    const placed = off.filter(o => o.status === 'Terdistribusi' && inR(o.done));
    const types = [...new Set(placed.map(o => o.type))].map(t => [t, placed.filter(o => o.type === t).reduce((s, o) => s + o.placements, 0)]).sort((a, b) => b[1] - a[1]);
    const pmax = Math.max(1, ...types.map(t => t[1]));
    const work = H.cvWork ? H.cvWork.records().filter(w => w.team_ref === 'Branding') : [];
    const ach = div(doneR.length, target.length);
    const body = stats([
      stat('Brands Tracked', num(brands.length), 'Brand di Brand Foundation'),
      stat('Offline Design Target', num(target.length), 'Permintaan desain offline bertenggat di rentang'),
      stat('Designs Completed', num(doneR.length), 'Disetujui / terdistribusi di rentang'),
      stat('Achievement', pct(ach, 1), 'Completed ÷ Target', !target.length)]) +
      two(rp_('Completion Status by Brand', '#com-branding?cvtab=identity', bars(brands.map(({ b, p }) => ({ label: esc(b.name), display: `${pct(p.ratio, 0)} · ${p.pending.length} pending`, ratio: p.ratio || 0, k: 1 }))) + note('Bobot elemen brand yang sudah approved ÷ elemen yang berlaku.')),
        rp_('Delivery Progress per Week', '#com-branding?cvtab=design-requests', table(['Week', 'Completed', 'Target', 'Achievement'], weeks))) +
      rp_('Brand Placement', '#com-branding?cvtab=placement', types.length ? bars(types.map(([t, n]) => ({ label: esc(t), display: num(n) + ' titik', ratio: n / pmax, k: 3 }))) : naBody('Tidak ada desain terdistribusi pada rentang ini.')) +
      insight(target.length ? `${num(doneR.length)} dari ${num(target.length)} desain offline bertenggat di rentang sudah disetujui atau terdistribusi (${pct(ach, 1)}). ${num(placed.reduce((s, o) => s + o.placements, 0))} titik penempatan tercatat. Kelengkapan brand foundation dihitung dari elemen yang sudah approved.` : 'Tidak ada permintaan desain offline bertenggat pada rentang ini.') +
      note('Sumber: Branding · permintaan desain offline (REQ-OFF), Brand Foundation dan Brand Visibility. Rentang tanggal memakai tanggal tenggat dan tanggal selesai.') +
      rp_('Design Work & Placements', '#com-branding?cvtab=design-board', table(['Work Item', 'Team', 'PIC', 'Due', 'Status'], work.map(w => [esc(w.title), esc(w.team_ref), person(w.assignee_ref), w.due_at || '—', esc(w.status)])) +
        table(['Placement', 'Date', 'PIC'], placed.slice(-8).reverse().map(o => [`${esc(o.id)} · ${esc(o.type)} (${num(o.placements)})`, o.done, person(o.pic)])));
    return { filters: '', body };
  };

  /* ---------- Website Project Execution ---------- */
  V.website = (ctx) => {
    const recs = H.cvOps && H.cvOps.SRC.site ? H.cvOps.SRC.site() : [];
    const why = 'HAWK belum punya master proyek website';
    const body = stats([stat('Total Projects', '', why, true), stat('Completed', '', why, true), stat('Under Optimization', '', why, true), stat('Overall Progress', '', why, true)]) +
      two(rp_('Project Status', '', naBody(why + ', jadi status per proyek belum bisa ditampilkan.'), 'cvr-tall'), rp_('Website Optimization', '', naBody('Belum ada data optimasi website (kecepatan, konversi halaman) di HAWK.'), 'cvr-tall')) +
      note('KPI proyek website diisi setelah sumber master proyek disetujui.') +
      rp_('Recorded Website Milestones', '#digital?cvtab=website', recs.length ? table(['Website', 'Milestone', 'Date', 'Status'], recs.map(r => [esc(r.site || '—'), esc(r.title), r.date || '—', esc(r.stage)])) + note('Record contoh (demo) dari Digital Growth › Website Management, bukan KPI.') : naBody('Belum ada catatan website.'));
    return { filters: '', body };
  };

  /* ---------- Sales & Partnership Development (POS partner & referral, by date) ---------- */
  V.partnership = (ctx) => {
    const R = ctx.R, all = ds().tx.filter(t => t.status === 'paid' && t.group === 'Partner & Referral' && t.partner);
    const tx = all.filter(t => t.date >= R.start && t.date <= R.end);
    const first = {}; all.forEach(t => { if (!first[t.partner] || t.date < first[t.partner]) first[t.partner] = t.date; });
    const newP = Object.values(first).filter(d => d >= R.start && d <= R.end).length;
    const recs = H.cvOps && H.cvOps.SRC.sales ? H.cvOps.SRC.sales().filter(r => !r.date || (r.date >= R.start && r.date <= R.end)) : [];
    const body = stats([
      stat('New B2B Partners', num(newP), 'Partner dengan transaksi pertama di rentang'),
      stat('B2B Visits', num(tx.length), 'Kunjungan dibayar POS dari partner & referral'),
      stat('B2B Guests', num(tx.reduce((s, t) => s + t.guests, 0)), 'Tamu dari kunjungan tersebut'),
      stat('B2B Revenue', rp(tx.reduce((s, t) => s + t.amount, 0)), 'Revenue POS dibayar')]) +
      rp_('B2B Activities', '#com-sales-b2b?cvtab=activities', recs.length ? table(['Date', 'Partner Reference', 'Activity', 'Status'], recs.map(r => [r.date || '—', esc(r.title), esc(r.kind), esc(r.stage)])) + note('Record contoh (demo) dari Sales B2B › Sales Activities.') : naBody('Tidak ada aktivitas B2B tercatat pada rentang ini.')) +
      note('Sumber: transaksi POS dibayar grup Partner & Referral (partner ber-ID) dan Sales Activities. Master partner dan voucher tetap di HAWK POS.');
    return { filters: '', body };
  };

  /* ---------- Media Partner & KOL Performance (current pipeline) ---------- */
  V.kol = (ctx) => {
    const p = ctx.params, ps = mk().partners.filter(x => (!p.r_type || x.type === p.r_type) && (!p.r_stage || x.stage === p.r_stage) && (!p.r_pic || x.pic === p.r_pic));
    const f = filters([sel('r_type', 'Type', [['', 'All Types'], ...[...new Set(mk().partners.map(x => x.type))].map(t => [t, t])], p.r_type), sel('r_stage', 'Stage', [['', 'All Stages'], ...MK.KOL_STAGES.map(s => [s, s])], p.r_stage), sel('r_pic', 'PIC', [['', 'All PIC'], ...[...new Set(mk().partners.map(x => x.pic))].map(id => [id, CX.personName(id)])], p.r_pic)]);
    const body = stats([
      stat('Collaboration Records', num(ps.length), 'Media partner & KOL tercatat'),
      stat('Published / Review Stage', num(ps.filter(x => ['Publikasi', 'Review'].includes(x.stage)).length), 'Tahap Publikasi atau Review'),
      stat('Recorded Fee', rp(ps.reduce((s, x) => s + (x.fee || 0), 0)), 'Fee tercatat (bukan realisasi Finance)')]) +
      rp_('Media Partner & KOL', `#com-social${qs({ cvtab: 'kol' })}`, table(['Partner', 'Type', 'Stage', 'PIC'], ps.map(x => [`<a href="#com-social${qs({ cvtab: 'kol', rec: x.id })}">${esc(x.name)}</a>`, esc(x.type), esc(x.stage), person(x.pic)]))) +
      note('Sumber: Social Media · KOL & Endorsement. Pipeline saat ini, tidak difilter tanggal. Performa booking per kode dan ekspor Excel/PDF tetap di layar sumber.');
    return { filters: f, body };
  };
  return V;
})();

/* ================= W1b · Design Demo — visual fidelity review against Master UI V1.9 =================
   Owner decision (18 Dec 2026): the 10 non-Executive reports open in "Design Demo"; "Data HAWK" shows the
   existing reports (RX above) with the same V1.9 styling. Design Demo is an ISOLATED, DETERMINISTIC, SYNTHETIC
   dataset made only for visual review of the V1.9 chart types and daily granularity:
     • every value is generated from a hash of (metric, series, date) — the same date always gives the same
       value, any Start–End range works, a previous period of equal length gives the comparison;
     • nothing is read from or written to HAWK state (H.state, SER, MK, CX records) and no figure, name or
       record is copied from the V1.9 HTML; monthly HAWK figures are never split into days;
     • dimension labels reuse neutral names: HAWK outlets (Center/Shanti/Triloka/Bisma) and ad/social platform
       names; brands, units, members, partners, websites and keywords are "Demo …" labels;
     • every report shows the DESIGN DEMO badge and a notice; the source toggle switches to Data HAWK.
   Daily charts follow the V1.9 rule (up to 93 days). */
const DD = (() => {
  const h32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rnd = (key) => { let t = (h32(key) + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const WD = [1.14, 0.9, 0.93, 0.96, 1.0, 1.07, 1.17];
  const wd = (d) => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
  const val = (key, d, base, spread = 0.22) => base * wd(d) * (1 - spread + 2 * spread * rnd(key + '|' + d));
  const days = (R) => { const out = []; for (let d = R.start; d <= R.end && out.length < 732; d = addDays(d, 1)) out.push(d); return out; };
  const prev = (R) => { const n = days(R).length; return { start: addDays(R.start, -n), end: addDays(R.start, -1) }; };
  const sum = (a) => a.reduce((t, v) => t + (v || 0), 0);
  return { rnd, val, days, prev, sum };
})();
const DV = (() => {
  const V = {}, NA = 'Data Not Available', { rnd, val, days, prev, sum } = DD;
  const OUT = ['Center', 'Shanti', 'Triloka', 'Bisma'], ADS = ['Google Ads', 'Meta Ads', 'TikTok Ads'], SOC = ['Facebook', 'Instagram', 'TikTok'];
  const ADB = { 'Google Ads': { imp: 52000, ctr: 0.086, cpc: 128 }, 'Meta Ads': { imp: 96000, ctr: 0.094, cpc: 92 }, 'TikTok Ads': { imp: 21000, ctr: 0.026, cpc: 315 } };
  const LEAD = { Center: 31, Shanti: 8, Triloka: 9, Bisma: 8 };
  const SOB = { Facebook: { reach: 21000, ir: 0.0042, nf: 4, pv: 160, pub: 0.45 }, Instagram: { reach: 26000, ir: 0.0061, nf: 7, pv: 330, pub: 0.45 }, TikTok: { reach: 17500, ir: 0.0049, nf: 5, pv: 120, pub: 0.3 } };
  const UNITS = { 'Demo Unit A': { reach: 6400, ir: 0.0071, nf: 3 }, 'Demo Unit B': { reach: 3900, ir: 0.0083, nf: 2 } };
  /* ---- generators (per day) ---- */
  const imp = (d, p) => Math.round(val('imp|' + p, d, ADB[p].imp, 0.24));
  const clk = (d, p) => Math.round(imp(d, p) * ADB[p].ctr * (0.85 + 0.3 * rnd('ctr|' + p + '|' + d)));
  const spend = (d, p) => Math.round(clk(d, p) * ADB[p].cpc * (0.9 + 0.2 * rnd('cpc|' + p + '|' + d)));
  const lead = (d, o) => Math.round(val('lead|' + o, d, LEAD[o], 0.35));
  const deal = (d, o) => Math.round(lead(d, o) * (0.55 + 0.12 * rnd('deal|' + o + '|' + d)));
  const dealRev = (d) => sum(OUT.map(o => deal(d, o) * (620000 + 200000 * rnd('tkt|' + o + '|' + d))));
  const reach = (d, p, B = SOB) => Math.round(val('reach|' + p, d, B[p].reach, 0.3));
  const inter = (d, p, B = SOB) => Math.round(reach(d, p, B) * B[p].ir * (0.75 + 0.5 * rnd('ir|' + p + '|' + d)));
  const newF = (d, p, B = SOB) => Math.round(val('nf|' + p, d, B[p].nf, 0.6));
  const unf = (d, p) => Math.round(newF(d, p) * (0.6 + 0.5 * rnd('unf|' + p + '|' + d)));
  const visits = (d, p) => Math.round(val('pv|' + p, d, SOB[p].pv, 0.3));
  const pubs = (d, p) => rnd('pub|' + p + '|' + d) < SOB[p].pub ? 1 : 0;
  const sess = (d) => Math.round(val('sess', d, 9800, 0.2));
  const engaged = (d) => Math.round(sess(d) * (0.35 + 0.05 * rnd('eng|' + d)));
  const tot = (R, f) => sum(days(R).map(f));
  /* ---- shared presentation (V1.9) ---- */
  const nm = (v) => num(v), rpv = (v) => rp(v);
  const k = (v) => num(v / 1000, 1) + 'k';
  const rate = (a, b, d = 2) => b ? pct(a / b, d) : '—';
  const delta = (cur, before) => { if (!before) return ''; const c = (cur - before) / before; return `<span class="${c < 0 ? 'cvr-neg' : 'cvr-pos'}">${c < 0 ? '−' : '+'}${num(Math.abs(c) * 100, 1)}% vs periode lalu</span>`; };
  const stat = (label, value, sub) => `<section class="card cvr-stat"><span class="cvr-stat-label">${esc(label)}</span><strong class="cvr-stat-val">${value}</strong><span class="cvr-stat-sub">${sub}</span></section>`;
  const stats = (items) => `<div class="cvr-stats">${items.join('')}</div>`;
  const pnl = (title, body, cls = '') => `<section class="card cv-panel cvr-panel ${cls}"><div class="card-head"><h2>${esc(title)}</h2></div><div class="cv-body">${body}</div></section>`;
  const two = (a, b) => `<div class="cvr-two">${a}${b}</div>`;
  const insight = (t) => pnl('Insight Summary', `<p class="cvr-insight-text">${t}</p>`, 'cvr-insight');
  const note = (t) => `<p class="cvr-note">${t}</p>`;
  const bars = (rows, max) => `<div class="cvr-bars">${rows.map(([l, v, disp]) => `<div class="cvr-barrow" ${tipAttr(l, [['Value', disp, 3]])}><div class="cvr-bar-label"><span>${esc(l)}</span><b>${disp}</b></div><div class="cvr-track"><span class="cvr-k3" style="width:${Math.max(0, Math.min(100, v / (max || 1) * 100))}%"></span></div></div>`).join('')}</div>`;
  const items = (rows) => `<div class="cvr-items">${rows.map(([a, b]) => `<div class="cvr-item"><strong>${a}</strong><span>${b}</span></div>`).join('')}</div>`;
  const fdate = (d) => `${Number(d.slice(8))} ${SER.MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
  /* daily multi-series line (V1.9 dailySeries): ≤ 93 days, otherwise the V1.9 empty text */
  const dailyLine = (R, names, fn, unit = '', opts = {}) => {
    const ds = days(R);
    if (ds.length > 93) return vEmpty('Pilih rentang maksimal 93 hari untuk rincian harian.');
    const scale = unit === 'k' ? 1000 : 1;
    return vLine({ labels: ds.map(d => d.slice(5)), tipLabels: ds.map(fdate), series: names.map(n => ({ name: n, values: ds.map(d => fn(d, n) / scale) })),
      axis: (v) => unit === 'k' ? num(v, 1) + 'k' : unit === '×' ? num(v, 1) + '×' : num(v), tip: (v) => unit === 'k' ? num(Math.round(v * 1000)) : unit === '×' ? num(v, 2) + '×' : num(v),
      total: opts.total, aria: opts.aria });
  };

  /* ---------- Marketing Funnel Overview ---------- */
  V.funnel = ({ R }) => {
    const st = [
      ['Awareness', [['Google Ads Impressions', d => imp(d, 'Google Ads')], ['Meta Ads Impressions', d => imp(d, 'Meta Ads')], ['TikTok Ads Impressions', d => imp(d, 'TikTok Ads')], ['Meta Reach', d => reach(d, 'Facebook') + reach(d, 'Instagram')], ['TikTok Reach', d => reach(d, 'TikTok')], ['Website Sessions', sess]]],
      ['Interest', [['Google Ads Clicks', d => clk(d, 'Google Ads')], ['Meta Ads Clicks', d => clk(d, 'Meta Ads')], ['TikTok Ads Clicks', d => clk(d, 'TikTok Ads')], ['Meta Interactions', d => inter(d, 'Facebook') + inter(d, 'Instagram')], ['TikTok Interactions', d => inter(d, 'TikTok')], ['Engaged Website Sessions', engaged]]],
      ['Desire', [['Booking Page Views', d => Math.round(val('bv', d, 460, 0.25))], ['Linktree Clicks', d => Math.round(val('lt', d, 105, 0.3))], ['Inquiries / DM', d => Math.round(val('dm', d, 2.3, 0.7))]]],
      ['Leads', OUT.map(o => [o, d => lead(d, o)])],
      ['Deals', OUT.map(o => [o, d => deal(d, o)])]
    ].map(([name, defs]) => { const rows = defs.map(([n, f]) => [n, tot(R, f)]); return { name, rows, total: sum(rows.map(r => r[1])), before: sum(defs.map(([, f]) => tot(prev(R), f))) }; });
    const scores = `<div class="cvr-funnel">${st.map((s, i) => `<section class="card cvr-fscore cvr-st${i}"><span class="cvr-stat-label">${s.name}</span><strong class="cvr-stat-val">${nm(s.total)}</strong><span class="cvr-stat-sub">${s.rows.length}/${s.rows.length} indicators available · ${delta(s.total, s.before)}</span><div class="cvr-fnext">${i < 4 ? `${rate(st[i + 1].total, s.total)} to ${st[i + 1].name} →` : `${rate(s.total, st[0].total)} of Awareness`}</div></section>`).join('')}</div>`;
    const detail = `<div class="cvr-funnel-detail">${st.map((s, i) => pnl(`${s.name} Breakdown`, `<p class="cvr-sub">Share of recorded indicators, not unique people.</p><div class="cvr-stack" role="img" aria-label="${esc(s.rows.map(([n, v]) => n + ': ' + rate(v, s.total)).join('; '))}">${s.rows.map(([n, v], j) => `<span class="cvr-f${j}" style="flex-basis:${v / s.total * 100}%" ${tipAttr(n, [[s.name, nm(v), j], ['Contribution', rate(v, s.total), j]]).replace(/cvr-k/g, 'cvr-f')}></span>`).join('')}</div><div class="cvr-contrib">${s.rows.map(([n, v], j) => `<div class="cvr-contrib-item"><div class="cvr-contrib-label"><i class="cvr-f${j}" aria-hidden="true"></i>${esc(n)}</div><div class="cvr-contrib-val"><strong>${nm(v)}</strong><b>${rate(v, s.total)}</b></div><div class="cvr-track"><span class="cvr-f${j}" style="width:${v / s.total * 100}%"></span></div></div>`).join('')}</div>`, (i < 2 ? 'cvr-span3' : 'cvr-span2') + ' cvr-fdetail cvr-st' + i)).join('')}</div>`;
    return scores + detail + insight(`Leads-to-Deals ${rate(st[4].total, st[3].total)}; Interest-to-Leads ${rate(st[3].total, st[1].total)}. Kontribusi memakai jumlah indikator yang tercatat di tiap tahap; ini rasio aktivitas agregat, bukan kohort per orang.`) +
      note('Design Demo · dataset sintetis harian untuk review visual. Persentase dibulatkan terpisah dan bisa tidak berjumlah tepat 100%.');
  };

  /* ---------- Ads Performance & Profitability ---------- */
  V.ads = ({ R }) => {
    const P = prev(R), T = (r, f) => tot(r, d => sum(ADS.map(p => f(d, p))));
    const i = T(R, imp), c = T(R, clk), sp = T(R, spend), l = tot(R, d => sum(OUT.map(o => lead(d, o)))), rev = tot(R, dealRev);
    const iP = T(P, imp), cP = T(P, clk), spP = T(P, spend), lP = tot(P, d => sum(OUT.map(o => lead(d, o)))), revP = tot(P, dealRev);
    return stats([stat('ROAS (Design Demo)', num(rev / sp, 2) + '×', delta(rev / sp, revP / spP) || 'Deal revenue ÷ ad spend'), stat('WhatsApp Leads', nm(l), delta(l, lP)), stat('Ads Impressions', nm(i), delta(i, iP)), stat('Ads Clicks', nm(c), delta(c, cP))]) +
      two(pnl('Return on Ad Spend', dailyLine(R, ['Daily ROAS'], (d) => dealRev(d) / sum(ADS.map(p => spend(d, p))), '×', { aria: 'Daily ROAS' })),
        pnl('WhatsApp Leads', dailyLine(R, OUT, lead, '', { aria: 'Daily WhatsApp leads per outlet' }))) +
      two(pnl('Digital Ads Impressions', dailyLine(R, ADS, imp, 'k', { total: 'Overall', aria: 'Daily impressions per platform' })),
        pnl('Digital Ads Clicks', dailyLine(R, ADS, clk, 'k', { total: 'Overall', aria: 'Daily clicks per platform' }))) +
      stats([stat('CTR', rate(c, i), 'Clicks ÷ Impressions'), stat('CPC', rpv(sp / c), 'Cost per Click'), stat('CPL', rpv(sp / l), 'Cost per Lead'), stat('CPM', rpv(sp / i * 1000), 'Cost per Mille')]) +
      pnl('Ads by Platform', table(['Platform', 'Impressions', 'Clicks', 'Spend'], ADS.map(p => [p, nm(tot(R, d => imp(d, p))), nm(tot(R, d => clk(d, p))), rpv(tot(R, d => spend(d, p)))]))) +
      insight(`Click-to-Lead ratio ${rate(l, c)}. Semua metrik dihitung ulang dari seri harian Design Demo yang sama; ROAS = deal revenue ÷ ad spend (definisi visual review, bukan atribusi terverifikasi).`);
  };

  /* ---------- SEO Funnel Performance & Execution ---------- */
  V.seo = ({ R }) => {
    const ds = days(R), m = R.end.slice(0, 7), eng = tot(R, d => Math.round(engaged(d) * 0.41));
    const tos = Math.round(sum(ds.map(d => val('tos', d, 56, 0.12))) / ds.length);
    const art = ds.filter(d => rnd('art|' + d) < 0.38).length, upd = sum(ds.map(d => Math.round(val('upd', d, 1.3, 0.9))));
    const health = [['Performance', 46 + Math.round(rnd('hp|' + m) * 14)], ['Accessibility', 86 + Math.round(rnd('ha|' + m) * 8)], ['Best Practices', 90 + Math.round(rnd('hb|' + m) * 8)], ['SEO', 94 + Math.round(rnd('hs|' + m) * 6)]];
    const st = (key) => ['Done', 'Ongoing', 'Ongoing', 'Planned'][Math.floor(rnd(key + m) * 4)];
    const kw = ['A', 'B', 'C', 'D', 'E', 'F'].map((x, j) => { const d = ds[Math.floor(rnd('kwd|' + x + m) * ds.length)]; return [d, 'demo-site.example', 'Demo keyword ' + x, num(1 + rnd('kwp|' + x + m) * 14, 1), nm(Math.round(40 + rnd('kwc|' + x + m) * 900))]; }).sort((a, b) => a[0] < b[0] ? -1 : 1);
    return stats([stat('Engaged Sessions', nm(eng), 'SEO report definition (organic)'), stat('Average Time on Site', tos + 's', 'Target 60s'), stat('Articles Published or Refreshed', nm(art), 'Selected period'), stat('Content Updates', nm(upd), 'Activity records')]) +
      two(pnl('Technical Health Score', bars(health.map(([n, v]) => [n, v, v + '/100']), 100)),
        pnl('SEO Execution', table(['Area', 'Status'], [['Target Keywords on Page 1', st('s1')], ['Engaged Sessions', st('s2')], ['Average Time on Site', st('s3')], ['Technical Health Score', st('s4')], ['Articles Published or Refreshed', st('s5')], ['Content Updates', st('s6')]]))) +
      pnl('Keyword Ranking & Activity Details', table(['Date', 'Website', 'Query', 'Position', 'Clicks'], kw)) +
      note('Design Demo · keyword dan aktivitas sintetis; sesi SEO memakai definisi laporan SEO, bukan total funnel.');
  };

  /* ---------- Social Media Performance Overview ---------- */
  V.social = ({ R }) => {
    const P = prev(R), S = (r, f) => tot(r, d => sum(SOC.map(p => f(d, p))));
    const re = S(R, reach), it = S(R, inter), nf = S(R, newF), pv = S(R, visits), pb = S(R, pubs), net = nf - S(R, unf);
    const top = SOC.map(p => [p, tot(R, d => inter(d, p))]).sort((a, b) => b[1] - a[1])[0][0];
    const posts = [1, 2, 3, 4, 5].map(n => { const p = SOC[Math.floor(rnd('tpp' + n + R.start) * 3)]; return [`Demo post ${n}`, p, ['Reels', 'Feed', 'Video', 'Carousel'][Math.floor(rnd('tpf' + n + R.start) * 4)], Math.round(4000 + rnd('tpv' + n + R.end) * 52000)]; }).sort((a, b) => b[3] - a[3]);
    return stats([stat('Overall Reach', nm(re), delta(re, S(P, reach)) || 'Recorded reach, not unique cross-platform'), stat('Overall Interactions', nm(it), delta(it, S(P, inter))), stat('Engagement Rate', rate(it, re), 'Interactions ÷ Reach'), stat('Total New Followers', nm(nf), delta(nf, S(P, newF)))]) +
      stats([stat('Net Follower Growth', nm(net), 'New followers − unfollows'), stat('Content Published', nm(pb), 'Publications, not unique assets'), stat('Total Profile Visits', nm(pv), delta(pv, S(P, visits))), stat('Top Performing Platform', esc(top), 'Highest interactions')]) +
      two(pnl('Reach by Platform', dailyLine(R, SOC, reach, 'k', { aria: 'Daily reach per platform' })), pnl('Interactions by Platform', dailyLine(R, SOC, inter, '', { aria: 'Daily interactions per platform' }))) +
      two(pnl('New Followers by Platform', dailyLine(R, SOC, newF, '', { aria: 'Daily new followers per platform' })),
        pnl('Content Published by Platform', table(['Platform', 'Format', 'Published'], SOC.map(p => [p, p === 'TikTok' ? 'Video' : 'Feed / Reels', nm(tot(R, d => pubs(d, p)))])))) +
      pnl('Top Performing Content by Views', table(['Content', 'Platform', 'Format', 'Views'], posts.map(r => [r[0], r[1], r[2], nm(r[3])]))) +
      insight(`Engagement rate ${rate(it, re)} dari ${nm(re)} reach; platform dengan interactions tertinggi: ${esc(top)}. ${nm(pb)} publikasi lintas platform tidak dihitung sebagai aset unik.`);
  };

  /* ---------- Unit Business Social Growth ---------- */
  V.units = ({ R }) => pnl('Social Growth by Business Unit', table(['Business Unit', 'New Followers', 'Reach', 'Interactions'], Object.keys(UNITS).map(u => [u, nm(tot(R, d => newF(d, u, UNITS))), nm(tot(R, d => reach(d, u, UNITS))), nm(tot(R, d => inter(d, u, UNITS)))]))) +
    note('Design Demo · jumlah baris harian sintetis, bukan reach bulanan yang dideduplikasi.');

  /* ---------- Content Production Report ---------- */
  V.content = ({ R }) => {
    const ds = days(R), MEM = ['Demo Member A', 'Demo Member B', 'Demo Member C'], FMT = ['Portrait Video', 'Landscape Video', 'Photography'];
    const prod = (d, m) => Math.round(val('prod|' + m, d, 0.45, 0.9));
    const done = sum(ds.flatMap(d => MEM.map(m => prod(d, m)))), appr = Math.round(done * (0.86 + 0.08 * rnd('appr' + R.end)));
    const onTime = 0.8 + 0.15 * rnd('ot' + R.start + R.end), revs = Math.round(done * (0.3 + 0.2 * rnd('rev' + R.end)));
    const st = ['Done', 'Done', 'In Review', 'In Progress', 'Revision'];
    const work = [1, 2, 3, 4, 5].map(n => [`Demo production ${n}`, 'Content Creator', MEM[n % 3], ds[Math.min(ds.length - 1, Math.floor(rnd('wd' + n + R.start) * ds.length))], st[n - 1]]);
    return stats([stat('Approved Assets', nm(appr), 'Approved in period'), stat('Completed Productions', nm(done), 'Completed work records'), stat('On-Time Delivery', pct(onTime, 1), 'Delivered ≤ due date'), stat('Revisions', nm(revs), 'Versions after v1')]) +
      pnl('Production by Format and Member', table(['Member', 'Format', 'Completed'], MEM.map((m, i) => [m, FMT[i], nm(sum(ds.map(d => prod(d, m))))]))) +
      pnl('Work Evidence', table(['Work Item', 'Team', 'PIC', 'Due', 'Status'], work));
  };

  /* ---------- Commercial Design Report ---------- */
  V.design = ({ R }) => {
    const ds = days(R), B = ['Demo Brand A', 'Demo Brand B', 'Demo Brand C', 'Demo Brand D'];
    const weeks = []; for (let d = R.start, i = 1; d <= R.end && i <= 9; d = addDays(d, 7), i++) { const e = addDays(d, 6) < R.end ? addDays(d, 6) : R.end; const t = 6 + Math.round(rnd('wt' + d) * 2), c = Math.min(t, Math.round(t * (0.7 + 0.32 * rnd('wc' + d)))); weeks.push([`Week ${i} · ${d.slice(5)}–${e.slice(5)}`, c, t]); }
    const tgt = sum(weeks.map(w => w[2])), cmp = sum(weeks.map(w => w[1]));
    const prog = B.map(b => [b, Math.round(72 + rnd('bp|' + b + R.end.slice(0, 7)) * 26)]);
    const PL = ['Demo voucher artwork', 'Demo promotion poster', 'Demo menu board', 'Demo standing banner'];
    return stats([stat('Brands Tracked', nm(B.length), 'Brand Foundation'), stat('Offline Design Target', nm(tgt), 'Selected period'), stat('Designs Completed', nm(cmp), 'Approved or distributed'), stat('Achievement', rate(cmp, tgt), `${nm(cmp)} of ${nm(tgt)} designs`)]) +
      two(pnl('Completion Status by Brand', bars(prog.map(([b, v]) => [b, v, v + '%']), 100)),
        pnl('Delivery Progress per Week', table(['Week', 'Completed', 'Target', 'Achievement'], weeks.map(w => [w[0], nm(w[1]), nm(w[2]), rate(w[1], w[2], 0)])))) +
      pnl('Brand Placement', items(PL.map((p, i) => [p, rnd('pl' + i + R.end) < 0.5 ? 'Asset reference pending' : (n => `${n} placement${n > 1 ? 's' : ''}`)(1 + Math.floor(rnd('pn' + i + R.end) * 9))]))) +
      insight(`${nm(cmp)} dari ${nm(tgt)} desain offline selesai (${rate(cmp, tgt)}). Rata-rata kelengkapan brand foundation ${num(sum(prog.map(p => p[1])) / prog.length, 1)}% di ${B.length} brand demo.`);
  };

  /* ---------- Website Project Execution ---------- */
  V.website = ({ R }) => {
    const m = R.end.slice(0, 7), P = [1, 2, 3, 4, 5, 6].map(n => [`Demo Website ${n}`, n === 6 || rnd('ws' + n + m) < 0.15 ? 'Optimization' : 'Completed']);
    const done = P.filter(p => p[1] === 'Completed').length;
    const steps = ['Backup website', 'Compress images', 'Minify CSS & JS', 'Review hosting plan', 'Check dead clicks', 'Fix dead-click elements', 'Final QA'];
    return stats([stat('Total Projects', nm(P.length), 'All demo websites'), stat('Completed', nm(done), 'Live and handed over'), stat('Under Optimization', nm(P.length - done), 'Optimization backlog'), stat('Overall Progress', rate(done, P.length, 0), `${done} of ${P.length} projects`)]) +
      two(pnl('Project Status', table(['Project', 'Status'], P)), pnl('Website Optimization', items(steps.map((s, i) => [`${i + 1}. ${s}`, rnd('st' + i + m) < 0.55 ? 'Done' : 'Pending'])))) +
      note('Design Demo · daftar proyek dan langkah optimasi sintetis.');
  };

  /* ---------- Sales & Partnership Development ---------- */
  V.partnership = ({ R }) => {
    const ds = days(R), visits = (d) => Math.round(val('bv2', d, 3, 0.7)), guests = (d) => visits(d) * (2 + Math.round(rnd('bg' + d) * 3));
    const v = sum(ds.map(visits)), g = sum(ds.map(guests)), np = sum(ds.map(d => rnd('np' + d) < 0.9 ? Math.round(val('np', d, 1.1, 0.8)) : 0)), rev = g * 820000;
    const scale = Math.max(1, Math.round(ds.length / 30.4));
    const PT = [1, 2, 3, 4, 5, 6].map(n => { const vv = Math.max(1, Math.round(v * (0.08 + 0.2 * rnd('pv' + n + R.end)))); return [`Demo Partner ${n}`, ['Hotel', 'Travel agent', 'Driver', 'Corporate'][n % 4], nm(vv), nm(vv * 3), rpv(vv * 3 * 820000)]; });
    return stats([stat('New B2B Partners', `${nm(np)} / ${nm(80 * scale)}`, 'Actual / demo target'), stat('B2B Visits', `${nm(v)} / ${nm(100 * scale)}`, 'Actual / demo target'), stat('B2B Guests', `${nm(g)} / ${nm(600 * scale)}`, 'Actual / demo target'), stat('B2B Revenue', rpv(rev), 'Selected period')]) +
      pnl('Sales Activity & Partner Performance', table(['Partner', 'Type', 'Visits', 'Guests', 'Revenue'], PT));
  };

  /* ---------- Media Partner & KOL Performance ---------- */
  V.kol = ({ R }) => {
    const m = R.start + R.end, ST = ['Proposal', 'Shortlist', 'Review', 'Published', 'Published'];
    const K = [1, 2, 3, 4, 5].map(n => { const dl = 1 + Math.floor(rnd('kd' + n + m) * 4), pb = ST[n - 1] === 'Published' ? dl : Math.floor(dl * rnd('kp' + n + m)); return [`Demo KOL ${n}`, n % 3 ? 'KOL' : 'Media partner', ST[n - 1], dl, pb, Math.round(rnd('kb' + n + m) * 18)]; });
    return stats([stat('Active Collaborations', nm(K.filter(k => k[2] !== 'Proposal').length), 'Shortlist to Published'), stat('Deliverables', nm(sum(K.map(k => k[3]))), 'Agreed deliverables'), stat('Published Content', nm(sum(K.map(k => k[4]))), 'Published deliverables'), stat('Performance', nm(sum(K.map(k => k[5]))) + ' bookings', 'Booking via partner code')]) +
      pnl('KOL & Media Partner Performance', table(['Partner', 'Type', 'Stage', 'Deliverables', 'Published', 'Bookings'], K.map(k => [k[0], k[1], k[2], nm(k[3]), nm(k[4]), nm(k[5])])));
  };
  return V;
})();

/* V1.9 report head: title + range line, report filters, source link, demo badge; date scope stays visible */
/* "Buka di …" = the V1.9 tab that owns the report source (W1b navigation migration); the Overview range travels along */
const SRC_LINK = { funnel: ['#digital', { cvtab: 'attribution' }, 'Digital Growth'], ads: ['#digital', { cvtab: 'ads' }, 'Digital Growth'], seo: ['#digital', { cvtab: 'seo' }, 'Digital Growth'], social: ['#com-social', { cvtab: 'analytics' }, 'Social Media'], units: ['#com-social', { cvtab: 'analytics' }, 'Social Media'], content: ['#studio', { cvtab: 'board' }, 'Content Creator'], design: ['#com-branding', { cvtab: 'design-performance' }, 'Branding'], website: ['#digital', { cvtab: 'website' }, 'Digital Growth'], partnership: ['#com-sales-b2b', { cvtab: 'performance' }, 'Sales B2B'], kol: ['#com-social', { cvtab: 'kol' }, 'Social Media'] };
function v19Report(rep, R, f, params) {
  const k = rep[0], [route, p, label] = SRC_LINK[k], design = params.r_src !== 'hawk';
  const toggle = `<div class="cvr-src" role="group" aria-label="Sumber data laporan"><a class="${design ? 'on' : ''}" aria-current="${design}" href="#commercial${qs({ ...params, r_src: '' })}">Design Demo</a><a class="${design ? '' : 'on'}" aria-current="${!design}" href="#commercial${qs({ ...params, r_src: 'hawk' })}">Data HAWK</a></div>`;
  if (design) {
    const head = `<div class="cv-report-head cvr-head"><div><h2>${esc(rep[1])}</h2><p class="cv-range-line">${R.start} – ${R.end} · WITA · Design Demo · dataset sintetis harian</p>${toggle}</div><div class="cvr-head-side"><a class="btn ghost sm" href="${route}${qs({ ...p, start: R.start, end: R.end })}">Buka di ${esc(label)} ›</a><span class="badge cvr-dd-badge">DESIGN DEMO</span></div></div>
  <p class="cv-date-scope cvr-dd-note" role="status" data-date-scope="design">Design Demo: dataset sintetis dan deterministik untuk review visual Master UI V1.9, bukan data HAWK dan tidak dicampur dengan data HAWK. Start–End Date berlaku per hari. Pilih Data HAWK untuk laporan dari sumber existing.</p>`;
    return head + `<div class="cvr-report cvr-design" data-report="${k}" data-src="design" data-dates="day">${DV[k]({ R })}</div>`;
  }
  const sc = dateScope(k, R);
  const out = sc.missing ? { filters: '', body: unavailable(rep[1], R.period ? 'period' : 'range') } : RX[k]({ R, f, params });
  const head = `<div class="cv-report-head cvr-head"><div><h2>${esc(rep[1])}</h2><p class="cv-range-line">${R.start} – ${R.end} · WITA · Sumber: ${esc(rep[3])} · data demo</p>${toggle}</div><div class="cvr-head-side">${out.filters}<a class="btn ghost sm" href="${route}${qs({ ...p, start: R.start, end: R.end })}">Buka di ${esc(label)} ›</a><span class="badge demo">DATA DEMO</span></div></div>
  <p class="cv-date-scope ${sc.applies ? 'on' : 'off'}" role="status" data-date-scope="${sc.mode}">${esc(sc.text)}</p>`;
  return head + `<div class="cvr-report" data-report="${k}" data-src="hawk" data-dates="${sc.mode}">${out.body}</div>`;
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
  if (rep[0] !== 'exec') body = v19Report(rep, R, f, params);
  else if (!R.period) body = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}</div>` + unavailable('Executive Performance Summary', 'range');
  else if (!known) body = `<div class="cv-report-head"><div><h2>Commercial Overview</h2>${rangeLine(R, f)}</div>${contextFilters(R, f, params)}</div>` + unavailable('Executive Performance Summary', 'period');
  else body = execSummary(R, f, params);
  return `<div class="cv-overview">${top}<div class="cv-report-content">${body}</div></div>`;
}
H.REGISTRY.commercial = overview;
/* exposed for regression tests (date rules F02/F03, report date capability F01) */
H.cvDates = { CLOCK, witaToday, refDate, isDate, isMonth, defaultRange, resolveRange, DATES };
/* report list shared with Reporting Center › Report Preview (W1b Batch 2) */
H.cvReports = REPORTS;

/* Apply (V1.9: dates apply on submit, not on change) */
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-cv-range]');
  if (!form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  H.go('commercial', { start: d.start, end: d.end, outlet: d.outlet, report: d.report, state: d.state, r_src: d.r_src });
});
/* Reset / retry keep the selected report and stay on Overview */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="nav:com-reset"], [data-action="nav:com-retry"]');
  if (!b || H.parseHash().id !== 'commercial') return;
  const { params } = H.parseHash();
  if (b.dataset.action === 'nav:com-reset') H.go('commercial', { report: params.report, r_src: params.r_src });
  else H.go('commercial', { start: params.start, end: params.end, period: params.period, outlet: params.outlet, report: params.report });
});
/* Report-level filters (Platform, Campaign, KOL Type/Stage/PIC) apply on change and stay on Overview as r_* params */
document.addEventListener('change', (e) => {
  const form = e.target.closest && e.target.closest('form[data-cv-rep]');
  if (!form) return;
  e.stopImmediatePropagation();
  const { params } = H.parseHash();
  const keep = {}; Object.entries(params).forEach(([k, v]) => { if (!k.startsWith('r_') || k === 'r_src') keep[k] = v; });
  const inner = {}; Object.entries(Object.fromEntries(new FormData(form))).forEach(([k, v]) => { if (v) inner[k] = v; });
  H.go('commercial', { ...keep, ...inner }, true);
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
/* Content Studio production items (CNT-*) are the same work records seen from Work Management (no second task
   system): stage → work status, stage PIC → assignee, reviews → exact-version decisions. Read-only projection. */
const CNT_STATUS = { Reference: 'Backlog', Idea: 'Backlog', 'Approved Idea': 'Backlog', Planned: 'To Do', 'Pre-production': 'In Progress', Production: 'In Progress', Editing: 'In Progress', Review: 'In Review', Approved: 'Done', Scheduled: 'Done', Published: 'Done', Analysed: 'Done' };
const CNT_TYPE = { Reels: 'Video', Video: 'Video', Carousel: 'Content', Static: 'Design', Photo: 'Photo' };
const CNT_PRIO = { Tinggi: 'High', Sedang: 'Normal', Rendah: 'Low' };
function contentWork() {
  const cx = H.state.cx || CX.fresh();
  return (cx.content || []).filter(c => !c.archived).map(c => {
    const asset = (cx.assets || []).find(a => c.assets.includes(a.id));
    const versions = (c.reviews || []).map(r => ({ version_label: 'V' + r.version, file_reference: asset ? asset.id : '', decision: r.decision === 'approve' ? 'Approved' : 'Revision Requested', note: r.note || '' }));
    if (c.stage === 'Review') versions.push({ version_label: 'V' + (asset ? asset.version : versions.length + 1), file_reference: asset ? asset.id : '', decision: 'Pending', note: '' });
    return W({ work_id: c.id, title: c.title, team_ref: 'Content Creator', work_type: CNT_TYPE[c.format] || 'Content', requester_ref: c.pics.planner || '', assignee_ref: CX.stagePic(c) || '', collaborators: [...new Set(Object.values(c.pics || {}))].filter(x => x && x !== CX.stagePic(c)), brief: `${c.pillar} · ${c.format} · ${c.channels.join(', ')}`, expected_output: 'Approved ' + c.format.toLowerCase(), priority: CNT_PRIO[c.priority] || 'Normal', due_at: c.due, campaign_ref: c.campaign || '', checklist: (c.checklist || []).map(([label, done]) => ({ label, done: !!done, assignee_ref: CX.stagePic(c) || '' })), versions, comments: [], log: (c.log || []).map(l => ({ at: l.at, by: member(l.by)?.name || l.by, text: l.text })), source: 'content', stage: c.stage, ext_href: '#studio' + qs({ view: 'board', content: c.id }), status: CNT_STATUS[c.stage] || 'Backlog' });
  });
}
const records = () => [...existing(), ...contentWork(), ...FIXTURE];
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
function board(ts, team) {
  return `<div class="cvw-board" role="region" aria-label="Board" tabindex="0">${STAGES.map(s => { const lane = ts.filter(t => t.status === s); return `<section class="cvw-lane" aria-label="${s}"><div class="cvw-lanehead">${status(s)}<span class="cvw-small">${lane.length}</span></div>${lane.map(t => `<a class="cvw-card" href="${openHref(t)}"><span class="cvw-small">${esc(t.work_id)} · ${esc(t.team_ref)}</span><b>${esc(t.title)}</b>${(t.priority === 'High' || t.priority === 'Urgent' || t.request || t.blocked_reason || overdue(t)) ? `<span class="cvw-card-meta">${t.priority === 'High' || t.priority === 'Urgent' ? tag(t.priority, 'warn') : ''}${t.request ? tag('Request') : ''}${flags(t)}</span>` : ''}<span class="cvw-cardfoot"><span class="cvw-who">${avatar(t.assignee_ref)}<span class="cvw-small">${esc(nameOf(t.assignee_ref))}</span></span><span class="cvw-small">${dateShort(t.due_at)}</span></span></a>`).join('')}${lane.length ? '' : '<p class="cvw-lane-empty">No work items</p>'}${s === 'Backlog' ? `<a class="cvw-lane-add" href="${href({ new: 'task', newteam: team || '', work: '', wtab: '' })}">+ New Task</a>` : ''}</section>`; }).join('')}</div>`;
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
  return `<div class="cvw-formrow">${ro('Requested by', nameOf(t.requester_ref))}${ro('Assigned to', nameOf(t.assignee_ref))}${ro('Due Date', dateLabel(t.due_at))}${ro('Priority', t.priority)}</div><div class="cvw-section"><h3>Brief</h3><p>${esc(t.brief || 'Not Specified')}</p><h3>Expected Output</h3><p>${esc(t.expected_output || 'Not Specified')}</p><h3>Collaborators</h3><p>${esc(t.collaborators.map(nameOf).join(', ') || 'None')}</p><div class="cvw-actions">${off('Edit Work Details')}</div><p class="cvw-small">Campaign: ${esc(campaign)} · KPI: ${esc(t.kpi_ref || 'Not Linked')}</p></div>${t.request ? `<div class="cvw-notice">Request: ${esc(t.request.request_state)}. This is the same shared work record.${t.request.request_state === 'Pending' ? `<div class="cvw-actions">${off('Accept Request')}</div>` : ''}</div>` : ''}<div class="cvw-formrow"><label>Status<select class="cvw-field" disabled>${[t.status, ...(ALLOWED[t.status] || [])].map(s => `<option${s === t.status ? ' selected' : ''}>${s}</option>`).join('')}</select></label><label><span aria-hidden="true">&nbsp;</span>${off('Save Status')}</label></div><label class="cvw-formlabel">Blocker or Reason<textarea class="cvw-field" rows="2" readonly>${esc(t.blocked_reason)}</textarea></label><div class="cvw-actions">${off('Save Blocker')}${t.status === 'Done' ? off('Reopen Work') : ''}</div><p class="cvw-small cvw-rules">Completion requires evidence, a completed checklist, approval of the exact version and delivery when required. Completed work is not automatically KPI achievement.</p>${t.source === 'existing' ? '<p class="cvw-small">Sumber: work item HAWK existing (Insight / Daily Race), dibaca tanpa diubah.</p>' : ''}${t.ext_href ? `<p class="cvw-small">Sumber: record Content Studio (tahap ${esc(t.stage)}), dibaca tanpa diubah. Aksi produksi yang sudah ada tetap di <a class="cvw-link" href="${esc(t.ext_href)}">Content Studio ›</a></p>` : ''}`;
}
function drawer(t, tab) {
  const tb = DTABS.some(x => x[0] === tab) ? tab : 'details';
  const close = href({ work: '', wtab: '' });
  return `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">Work Details</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close details" data-cvw-closebtn>×</a></div><div class="cvw-small cvw-drid">${esc(t.work_id)} · ${esc(t.team_ref)}</div><h2 id="cvw-dr-title">${esc(t.title)}</h2><div class="cvw-tags">${status(t.status)}${flags(t)}</div><nav class="cvw-dtabs" aria-label="Work Details">${DTABS.map(([k, n]) => `<a href="${href({ wtab: k === 'details' ? '' : k })}" class="${k === tb ? 'on' : ''}" ${k === tb ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>${SHELL_NOTE}${drawerBody(t, tb)}</aside></div>`;
}
/* ---------- New Task / New Request (shared form, validate-only) ---------- */
function newForm(kind, preset) {
  const request = kind === 'request', a = actor();
  const team = TEAMS.includes(preset) ? preset : member(a)?.team || 'Digital Growth';
  const opts = (xs, v) => xs.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
  const people = (tm) => ['Unassigned', ...MEMBERS.filter(m => m.team === tm).map(m => m.name)];
  const close = href({ new: '' });
  return `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">${request ? 'New Request' : 'New Task'}</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close" data-cvw-closebtn>×</a></div><h2 id="cvw-dr-title">${request ? 'New Request' : 'New Task'}</h2><p class="cvw-sub">${request ? 'Create a request in the shared work record.' : 'Create a shared work item.'} New work starts in Backlog.</p><form class="cvw-form" data-cvw-form="${kind}" novalidate><label class="cvw-formlabel">Title *<input name="title" class="cvw-field" maxlength="100" required aria-required="true"></label><div class="cvw-formrow"><label>Team *<select name="team" class="cvw-field" data-cvw-team>${opts(TEAMS, team)}</select></label><label>Assigned to<select class="cvw-field" name="person">${opts(people(team), request || !a ? 'Unassigned' : nameOf(a))}</select></label><label>Work Type *<select class="cvw-field" name="type">${opts(WORK_TYPES, 'Routine / Other')}</select></label><label>Priority<select class="cvw-field" name="priority">${opts(PRIORITIES, 'Normal')}</select></label><label>Due Date<input name="due" type="date" class="cvw-field"></label><label>Collaborator<select class="cvw-field" name="collab">${opts(['None', ...MEMBERS.map(m => m.name)], 'None')}</select></label></div><label class="cvw-formlabel">Brief<textarea name="brief" class="cvw-field" rows="3"></textarea></label><label class="cvw-formlabel">Expected Output<input name="output" class="cvw-field"></label><label class="cvw-check"><input type="checkbox" name="delivery" ${request ? 'checked' : ''}> Delivery Required</label><p class="cvw-small">Design, photo, video and content require Manager approval. Campaign and KPI links are optional and will use verified records in later modules.</p><p class="cvw-form-msg" role="status" aria-live="polite"></p><button class="btn" type="submit">${request ? 'Create Request' : 'Create Task'}</button></form></aside></div>`;
}
H.cvWork = { records, TEAMS, STAGES, MEMBERS, ALLOWED, TODAY, people: (tm) => ['Unassigned', ...MEMBERS.filter(m => m.team === tm).map(m => m.name)] };
/* shared components for the other Commercial menus (Operations, Management, Resources): one implementation */
H.cvWork.ui = { panel, stat, tag, status, flags, avatar, href, openHref, workLink, taskTable, requestTable, approvalPanel, board: (ts, team) => board(ts, team), calendar: (ts, m) => calendar(ts, m), overlay: (p, all) => overlay(p, all), nameOf, member, dateLabel, dateShort, overdue, pendingReview, creative, latest, actor, isManager, roleLabel, MONTHS, SHELL_NOTE, off };

/* ---------- pages ---------- */
const WS_TABS = [['tasks', 'My Tasks'], ['requests', 'My Requests'], ['calendar', 'My Calendar'], ['approvals', 'My Approvals'], ['performance', 'My Performance']];
const WM_TABS = [['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar'], ['requests', 'Requests'], ['review', 'Review & Approval']];
function overlay(params, all) {
  if (params.new === 'task' || params.new === 'request') return newForm(params.new, params.newteam);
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

/* ================= Commercial Operations = Master UI V1.9 (W1b Batch 1, Layout First) =================
   Campaign Management · Digital Growth · Social Media · Content Creator · Branding · Sales B2B.
   Every tab follows the final V1.9 render (page head, tabs, toolbar, summary cards, records / board / calendar
   panels, record drawer and form). Data comes from the EXISTING Commercial sources, read-only:
     campaigns, publications, content, brands, offline design requests (CX) · ads, SEO, social metrics,
     experiments, KOL partners, conversations (MK) · shared work records (H.cvWork, incl. Content Studio items).
   Tabs without an existing source use a small synthetic fixture (OPS-DEMO-*) or "Data Not Available".
   Existing screens (Campaign Detail, Content Studio, KOL, Social, Digital, Brand) stay reachable from each tab
   and keep their own authorized demo actions; the V1.9 forms here validate only and write nothing (W1c).
   Metric definitions are not changed: values are the stored observations; ratios are only shown inside one
   observation (CTR = clicks ÷ impressions, CPC = spend ÷ clicks) exactly as the existing Digital screen does. */
(() => {
const H = window.HL;
if (!H || typeof CX === 'undefined' || !H.cvWork || !H.cvWork.ui) return;
const { esc, qs } = H;
const WK = H.cvWork, U = WK.ui, TODAY = WK.TODAY;
const DEFS = {"campaign":{"label":"Campaign","desc":"Campaign planning is distinct from platform setup and Finance approval.","cols":["title","outlet","channel","pic","start","end","budget","status"],"fields":[["title","Title","text",1],["objective","Objective","textarea",1],["start","Start Date","date",1],["end","End Date","date",1],["outlet","Outlet","select",1,["All Outlets","Center","Shanti","Triloka","Bisma"]],["channel","Channel","text",1],["pic","PIC","person",1],["target","Target / KPI","text",1],["budget","Planned Budget (Rp)","number",0],["utm","UTM Code","text",0],["note","Notes","textarea",0]]},"ads":{"label":"Ads Performance","desc":"Use non-overlapping campaign rows or one platform total, never both. Platform conversions are not paid bookings.","cols":["date","period","platform","outlet","campaign","impressions","clicks","spend","pic"],"fields":[["date","Date","date",1],["period","Period","select",1,["Daily","Monthly"]],["outlet","Outlet","select",1,["All Outlets","Center","Shanti","Triloka","Bisma"]],["platform","Platform","select",1,["Meta Ads","Google Ads","TikTok Ads"]],["campaign","Platform Campaign ID / Scope","text",1],["pic","PIC","person",1],["impressions","Impressions","number",0],["clicks","Clicks","number",0],["spend","Ads Spend (Rp)","number",0],["conversions","Platform Conversions","number",0],["source","Data Source","text",1],["cutoff","Data Cutoff","date",1],["evidence","Evidence / Reference","text",0]]},"funnel":{"label":"Funnel Observation","desc":"Use GASS / Analytics / approved source; keep platform conversions, leads and deals separate.","cols":["date","period","outlet","metric","value","source","pic"],"fields":[["date","Date","date",1],["period","Period","select",1,["Daily","Monthly"]],["outlet","Outlet","select",1,["All Outlets","Center","Shanti","Triloka","Bisma"]],["metric","Metric","select",1,["Meta Reach","TikTok Reach","Website Sessions","Meta Interactions","TikTok Interactions","Engaged Website Sessions","Booking Page Views","Linktree Clicks","Inquiries / DM","WhatsApp Leads","WhatsApp Deals"]],["value","Observed Value","number",0],["pic","PIC","person",1],["source","Data Source","text",1],["cutoff","Data Cutoff","date",1],["evidence","Evidence / Reference","text",0]]},"seo":{"label":"SEO Observation","desc":"Record query-level or site-level observations separately. Averages must not be summed.","cols":["date","period","site","query","impressions","clicks","position","sessions","pic"],"fields":[["date","Date","date",1],["period","Period","select",1,["Daily","Monthly"]],["site","Website","text",1],["pic","PIC","person",1],["query","Query / Scope","text",1],["url","Landing Page","text",0],["impressions","Organic Impressions","number",0],["clicks","Organic Clicks","number",0],["position","Average Position","number",0],["sessions","Engaged Sessions","number",0],["seconds","Average Time (Seconds)","number",0],["source","Data Source","text",1],["cutoff","Data Cutoff","date",1],["evidence","Evidence / Reference","text",0]]},"site":{"label":"Website Milestone","desc":"A milestone can reference an existing work item; completion needs evidence.","cols":["title","site","pic","date","stage","work"],"fields":[["title","Title","text",1],["site","Website","text",1],["pic","PIC","person",1],["date","Due Date","date",1],["stage","Milestone Status","select",1,["Planned","In Progress","Completed"]],["work","Related Work","work",0],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"reputation":{"label":"Review / Listing Activity","desc":"Escalation to Operational is recorded, not automatically sent.","cols":["date","outlet","channel","kind","rating","stage","pic"],"fields":[["date","Date","date",1],["outlet","Outlet","select",1,["All Outlets","Center","Shanti","Triloka","Bisma"]],["channel","Channel","select",1,["Google Business Profile","Tripadvisor"]],["kind","Activity","select",1,["Review Response","Offer Update","Asset Update","Escalation"]],["rating","Rating (1–5)","number",0],["pic","PIC","person",1],["stage","Status","select",1,["Pending","Responded","Escalated","Completed"]],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"experiment":{"label":"Experiment","desc":"Keep baseline, variant, result and decision as separate evidence.","cols":["title","pic","metric","baseline","variant","result","decision"],"fields":[["title","Title","text",1],["pic","PIC","person",1],["start","Start Date","date",1],["end","End Date","date",1],["hypothesis","Hypothesis","textarea",1],["metric","Metric","text",1],["baseline","Baseline","text",1],["variant","Variant","text",1],["result","Result","text",0],["decision","Decision","select",1,["Pending","Continue","Revise","Stop"]],["work","Related Work","work",0],["evidence","Evidence / Reference","text",0]]},"publication":{"label":"Publication","desc":"One record per account/platform. Published requires actual date, reference and approved creative version.","cols":["title","unit","platform","account","date","stage","pic","work"],"fields":[["title","Title","text",1],["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["platform","Platform","select",1,["Instagram","Facebook","TikTok"]],["account","Account","text",1],["work","Approved Creative Work","work",1],["pic","PIC","person",1],["date","Scheduled Date","date",1],["stage","Publication Status","select",1,["Planned","Scheduled","Published"]],["actual","Actual Published Date","date",0],["evidence","Post Link / ID","text",0],["note","Notes","textarea",0]]},"social":{"label":"Social Analytics","desc":"Reach may overlap across platforms. Net followers may be negative. Do not sum daily reach as unique monthly reach.","cols":["date","period","unit","platform","account","reach","interactions","newFollowers","pic"],"fields":[["date","Date","date",1],["period","Period","select",1,["Daily","Monthly"]],["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["platform","Platform","select",1,["Instagram","Facebook","TikTok"]],["account","Account","text",1],["pic","PIC","person",1],["reach","Reach","number",0],["interactions","Interactions","number",0],["newFollowers","New Followers","number",0],["netFollowers","Net Followers","number",0],["profileVisits","Profile Visits","number",0],["source","Data Source","text",1],["cutoff","Data Cutoff","date",1],["evidence","Evidence / Reference","text",0]]},"kol":{"label":"KOL / Paid Promotion","desc":"Fee is a proposal, not posted cost. Manager approval and Finance process remain separate.","cols":["title","kind","platform","pic","stage","fee","date"],"fields":[["title","Partner / Collaboration","text",1],["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["platform","Platform","select",1,["Instagram","Facebook","TikTok"]],["pic","PIC","person",1],["kind","Collaboration Type","select",1,["Endorsement","Paid Promote","Media Partner"]],["stage","Stage","select",1,["Shortlist","Brief","Proposal","Awaiting Approval","Production","Publication","Review"]],["fee","Proposed Fee (Rp)","number",0],["terms","Terms & Deliverables","textarea",1],["date","Date","date",1],["work","Related Work","work",0],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"inquiry":{"label":"Partnership Inquiry","desc":"Non-KOL offers are recorded separately from endorsement and B2B.","cols":["date","title","channel","pic","stage","routing"],"fields":[["date","Date","date",1],["title","Title","text",1],["channel","Channel","text",1],["pic","PIC","person",1],["stage","Follow-up Status","select",1,["New","Following Up","Closed"]],["routing","Routing","select",1,["Commercial","Operational","Reservation","Finance","Other"]],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"community":{"label":"Community Activity","desc":"Reservation inquiries are referred to Reservation; no new lead or automatic message is sent.","cols":["date","unit","platform","kind","value","stage","pic"],"fields":[["date","Date","date",1],["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["platform","Platform","select",1,["Instagram","Facebook","TikTok"]],["kind","Activity","select",1,["Direct Message","Comment","Daily Greeting","Engagement","Reservation Inquiry"]],["pic","PIC","person",1],["value","Count","number",0],["stage","Status","select",1,["Open","Responded","Handed Off","Completed"]],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"identity":{"label":"Brand Identity Element","desc":"Approval is derived from the linked creative work, not a free-text status.","cols":["unit","title","version","pic","work","approval"],"fields":[["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["title","Identity Element","text",1],["pic","PIC","person",1],["version","Version","text",1],["work","Related Creative Work","work",1],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"placement":{"label":"Brand Placement","desc":"Count distinct approved designs separately from individual placements.","cols":["date","unit","outlet","title","work","pic"],"fields":[["date","Date","date",1],["unit","Business Unit","select",1,["Jaens Spa","Jaens Essence","Jaens Academy","Care Estate"]],["outlet","Outlet","select",1,["All Outlets","Center","Shanti","Triloka","Bisma"]],["work","Approved Design Work","work",1],["title","Placement / Recipient","text",1],["pic","PIC","person",1],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"sales":{"label":"Sales Activity","desc":"Activity log only. Agent registration, voucher and transactions stay in HAWK POS.","cols":["date","title","kind","pic","stage","pos"],"fields":[["date","Date","date",1],["title","Partner / Prospect Reference","text",1],["pic","PIC","person",1],["kind","Activity","select",1,["Canvassing","Visit","Follow-up","Negotiation","Voucher Distribution","Contract Coordination"]],["pos","HAWK POS Reference","text",0],["stage","Outcome","select",1,["Open","Follow-up Required","Completed"]],["evidence","Evidence / Reference","text",0],["note","Notes","textarea",0]]},"b2b":{"label":"B2B Performance Observation","desc":"Rekap POS / Finance. Do not add visits from this table to activity log counts. Revenue is not final Finance by default.","cols":["date","period","scope","partners","visits","guests","revenue","source"],"fields":[["date","Date","date",1],["period","Period","select",1,["Daily","Monthly"]],["scope","Partner / Outlet / Total Scope","text",1],["pic","PIC","person",1],["partners","New Partners","number",0],["visits","Visits","number",0],["guests","Guests","number",0],["revenue","Reported Revenue (Rp)","number",0],["source","Data Source","text",1],["cutoff","Data Cutoff","date",1],["evidence","Evidence / Reference","text",0]]}};
const HAS_MK = typeof MK !== 'undefined';
/* read-only source: the live sandbox state when it exists, otherwise a fresh seed copy (nothing is written) */
const C = () => (H.state.cx && (!HAS_MK || H.state.cx.mk)) ? H.state.cx : CX.ensure({});
const M = () => (HAS_MK && C().mk) || null;
const who = (id) => { if (!id) return '—'; const n = U.nameOf(id); return n !== 'Unassigned' ? n : (CX.person && CX.person(id)?.name) || id; };
const outlet = (ids) => (ids || []).length >= 4 ? 'All Outlets' : (ids || []).map(x => (H.outletName ? H.outletName(x) : x)).join(', ');
const brandName = (id) => (C().brands.find(b => b.id === id) || {}).name || id || '—';
const nf = (n) => (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const rpf = (n) => (n === null || n === undefined || n === '') ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const ratio = (a, b) => (a !== null && a !== undefined && b > 0) ? (a / b * 100).toFixed(2) + '%' : '—';
const pctOrNum = (v) => typeof v === 'number' && v > 0 && v < 1 ? (v * 100).toFixed(1) + '%' : (v === null || v === undefined || v === '' ? '—' : v);
const addDays = (v, n) => { const d = new Date(v + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthEnd = (v) => addDays(addDays(v.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1);
const METRIC = ['ads', 'funnel', 'seo', 'social', 'b2b'];
const MONEY = ['budget', 'spend', 'fee', 'revenue'];

/* ---------- synthetic layout fixture where no Commercial source exists yet (no real names / records) ---------- */
const F = (o) => ({ _src: 'demo', ...o });
const FIX = {
  site: [F({ id: 'OPS-DEMO-01', title: 'Booking page refresh', site: 'Website (demo)', pic: 'MBR-C02', date: addDays(TODAY, 6), stage: 'In Progress', work: 'WRK-DEMO-04', evidence: '', note: 'Linked to the shared work item.' }),
    F({ id: 'OPS-DEMO-02', title: 'Treatment page copy update', site: 'Website (demo)', pic: 'MBR-C02', date: addDays(TODAY, 20), stage: 'Planned', work: '', evidence: '', note: '' })],
  reputation: [F({ id: 'OPS-DEMO-03', date: addDays(TODAY, -2), outlet: 'Center', channel: 'Google Business Profile', kind: 'Review Response', rating: 4, pic: 'MBR-C05', stage: 'Responded', evidence: 'demo://review-response', note: '' }),
    F({ id: 'OPS-DEMO-04', date: addDays(TODAY, -1), outlet: 'Triloka', channel: 'Tripadvisor', kind: 'Escalation', rating: 2, pic: 'MBR-C05', stage: 'Escalated', evidence: '', note: 'Recorded for Operational follow-up; nothing is sent automatically.' })],
  inquiry: [F({ id: 'OPS-DEMO-05', date: addDays(TODAY, -3), title: 'Venue collaboration offer (demo)', channel: 'Email', pic: 'MBR-C01', stage: 'Following Up', routing: 'Commercial', evidence: '', note: '' }),
    F({ id: 'OPS-DEMO-06', date: addDays(TODAY, -6), title: 'Event sponsorship request (demo)', channel: 'Instagram DM', pic: 'MBR-C05', stage: 'New', routing: 'Finance', evidence: '', note: '' })],
  sales: [F({ id: 'OPS-DEMO-07', date: addDays(TODAY, -4), title: '', kind: 'Visit', pic: 'MBR-S01', pos: 'Managed in HAWK POS', stage: 'Follow-up Required', evidence: 'demo://visit-notes', note: '' }),
    F({ id: 'OPS-DEMO-08', date: addDays(TODAY, -1), title: '', kind: 'Follow-up', pic: 'MBR-S01', pos: 'Managed in HAWK POS', stage: 'Open', evidence: '', note: '' }),
    F({ id: 'OPS-DEMO-09', date: addDays(TODAY, -9), title: 'Partner prospect (demo)', kind: 'Voucher Distribution', pic: 'MBR-S01', pos: 'Managed in HAWK POS', stage: 'Completed', evidence: '', note: 'Voucher master stays in HAWK POS.' })]
};

/* ---------- record sources (existing data first) ---------- */
const SRC = {
  campaign: () => C().campaigns.map(c => ({ id: c.id, title: c.name, objective: c.objective, start: c.start, end: c.end, outlet: outlet(c.outlets), channel: c.channels.join(', '), pic: c.pic, target: c.target ? `Leads ${nf(c.target.leads)} · Bookings ${nf(c.target.bookings)}` : '', budget: c.budgetPlan, utm: c.utm, note: c.retro || '', status: c.status, _src: 'existing', _open: ['#campaign-detail' + qs({ id: c.id }), 'Campaign Detail'] })),
  ads: () => { const m = M(); if (!m) return []; return MK.ADS.map(a => { const imp = m.imports.find(i => i.platform === a.platform && i.period === '2026-08'); const cp = C().campaigns.find(c => c.id === a.campaign); return { id: a.id, date: '2026-08-01', period: 'Monthly', platform: a.platform, outlet: cp ? outlet(cp.outlets) : 'All Outlets', campaign: `${a.campaign || '(no UTM)'} · ${a.name}`, pic: cp ? cp.pic : '', impressions: a.impressions, clicks: a.clicks, spend: a.spend, conversions: a.platformConv, source: imp ? imp.id : 'Not imported', cutoff: imp ? imp.through : '', evidence: '', _src: 'existing', _open: ['#digital' + qs({ view: 'ads', campaign: a.campaign || '' }), 'Digital · Paid Ads'] }; }); },
  funnel: () => { const m = M(); if (!m || typeof SER === 'undefined') return []; const all = MK.adsView(SER.dataset(H.state), '2026-08'); const t = all.reduce((s, r) => ({ i: s.i + r.impressions, c: s.c + r.clicks, l: s.l + r.leads, b: s.b + r.bookings }), { i: 0, c: 0, l: 0, b: 0 });
    return [['Impressions (platform)', t.i, 'Platform snapshot'], ['Clicks (platform)', t.c, 'Platform snapshot'], ['Leads recorded (HAWK)', t.l, 'HAWK lead records'], ['Paid bookings (POS)', t.b, 'HAWK POS (paid)']].map(([metric, value, source], i) => ({ id: 'FNL-2608-' + (i + 1), date: '2026-08-01', period: 'Monthly', outlet: 'All Outlets', metric, value, pic: 'MBR-C02', source, cutoff: '', evidence: '', _src: 'existing', _open: ['#digital' + qs({ view: 'funnel' }), 'Digital · Funnel'] })); },
  seo: () => HAS_MK ? MK.SEO.map((q, i) => ({ id: 'SEO-2608-' + (i + 1), date: '2026-08-01', period: 'Monthly', site: 'Website (demo)', pic: 'MBR-C02', query: q.query, url: q.url, impressions: q.impressions, clicks: q.clicks, position: q.rank, sessions: q.engaged, seconds: null, source: 'GSC / GA4 snapshot (demo)', cutoff: '', evidence: '', _src: 'existing', _open: ['#digital' + qs({ view: 'seo' }), 'Digital · SEO'] })) : [],
  site: () => FIX.site,
  reputation: () => FIX.reputation,
  experiment: () => { const m = M(); if (!m) return []; return m.experiments.map(e => { const [start, end] = String(e.window || '').split(' – '); return { id: e.id, title: e.title, pic: e.pic, start: start || '', end: end || '', hypothesis: e.variant, metric: e.metric, baseline: pctOrNum(e.baseline), variant: e.variant, result: pctOrNum(e.result), decision: e.decision || 'Pending', work: '', evidence: e.note || '', _src: 'existing', _open: ['#digital' + qs({ view: 'experiments' }), 'Digital · Experiment Board'] }; }); },
  publication: () => C().publications.map(p => { const c = C().content.find(x => x.id === p.content) || {}; const st = HAS_MK ? MK.pubStatus(p, TODAY) : (p.status === 'published' ? 'Published' : 'Scheduled'); return { id: p.id, title: c.title || p.content, unit: brandName(c.brand), platform: p.platform, account: p.account, work: p.content, pic: (c.pics || {}).publisher || '', date: String(p.scheduledAt || '').slice(0, 10), stage: st === 'Draft' ? 'Planned' : st, actual: String(p.publishedAt || '').slice(0, 10), evidence: p.postId || '', note: p.utm ? 'utm_campaign=' + p.utm : '', _src: 'existing', _open: ['#social' + qs({ view: 'calendar' }), 'Social · Calendar'] }; }),
  social: () => { const m = M(); if (!m) return []; return m.social.map((r, i) => { const a = m.accounts.find(x => x.id === r.account) || {}; return { id: `SOC-${r.period}-${r.account}`, date: r.period + '-01', period: 'Monthly', unit: a.unit || '—', platform: a.platform || '—', account: a.handle || r.account, pic: 'MBR-C05', reach: r.reach, interactions: r.interactions, newFollowers: r.newFollowers, netFollowers: r.netFollowers, profileVisits: r.visits, source: 'Platform export (demo)', cutoff: monthEnd(r.period + '-01'), evidence: '', _src: 'existing', _open: ['#social' + qs({ view: 'analytics' }), 'Social · Analytics'] }; }); },
  kol: () => { const m = M(); if (!m) return []; const KIND = { KOL: 'Endorsement', 'Media partner': 'Media Partner' }; return m.partners.map(p => ({ id: p.id, title: p.name, unit: p.unit, platform: p.channel, pic: p.pic, kind: KIND[p.type] || p.type, stage: p.stage, fee: p.fee, terms: p.term || '', date: p.codeValid || '', work: '', evidence: p.agreement ? 'Agreement ' + p.agreement : '', note: p.brief || '', _src: 'existing', _open: ['#kol' + qs({ id: p.id }), 'KOL Detail'] })); },
  inquiry: () => FIX.inquiry,
  community: () => { const m = M(); if (!m) return []; const ST = { open: 'Open', hidden: 'Completed', handoff: 'Handed Off', done: 'Completed' }; return m.convs.map(v => { const a = m.accounts.find(x => x.id === v.account) || {}; return { id: v.id, date: String(v.at || '').slice(0, 10), unit: a.unit || '—', platform: v.channel, kind: v.category || 'Uncategorised', pic: 'MBR-C05', value: 1, stage: ST[v.status] || v.status, evidence: v.lead ? 'Lead ' + v.lead : '', note: '', _src: 'existing', _open: ['#social' + qs({ view: 'inbox' }), 'Social · Inbox'] }; }); },
  identity: () => C().brands.flatMap(b => CX.BRAND_ELEMENTS.filter(([k]) => b.els[k] && b.els[k][0] !== 'none').map(([k, l]) => { const [s, v] = b.els[k]; return { id: `${b.id}-${k}`, unit: b.name, title: l, pic: 'MBR-C06', version: 'v' + v, work: '', evidence: '', note: '', approval: s === 'approved' ? 'Approved' : s === 'review' ? 'Awaiting Approval' : 'Draft', _src: 'existing', _open: ['#brand' + qs({ view: 'foundation', open: b.id }), 'Brand Foundation'] }; })),
  placement: () => C().offline.filter(r => r.status === 'Terdistribusi').map(r => ({ id: r.id + '-P', date: r.done, unit: 'Jaens Spa', outlet: '—', work: r.id, title: `${r.type} · ${r.dept}`, pic: r.pic, placements: r.placements, evidence: '', note: '', _src: 'existing', _open: ['#brand' + qs({ view: 'visibility' }), 'Brand Visibility'] })),
  sales: () => { const p = (H.state.b2b && H.state.b2b.name) || 'Partner prospect (demo)'; return FIX.sales.map(r => ({ ...r, title: r.title || p })); },
  b2b: () => []
};

/* ---------- filters ---------- */
const range = (p) => { if (p.all === '1') return { all: true }; const r = HAS_MK ? MK.socialRange(p.start || p.end ? { range: 'custom', start: p.start, end: p.end } : {}, TODAY) : { start: TODAY.slice(0, 8) + '01', end: TODAY, error: '' }; return r; };
function rows(k, p) {
  const q = (p.q || '').toLowerCase().trim();
  let rs = SRC[k]().filter(r => !q || Object.entries(r).filter(([x]) => !x.startsWith('_')).map(([, v]) => v).join(' ').toLowerCase().includes(q));
  if (METRIC.includes(k)) { const r = range(p); if (!r.all) rs = rs.filter(x => x.period === 'Monthly' ? (x.date <= r.end && monthEnd(x.date) >= r.start) : (x.date >= r.start && x.date <= r.end)); }
  else if (/^\d{4}-(0[1-9]|1[0-2])$/.test(p.mo || '')) rs = rs.filter(x => k === 'campaign' ? (x.start <= p.mo + '-31' && x.end >= p.mo + '-01') : String(x.date || x.start || '').startsWith(p.mo));
  return rs;
}

/* ---------- UI atoms ---------- */
const GREEN = ['Approved', 'Published', 'Completed', 'Running', 'Responded', 'Continue', 'Lanjut', 'Selesai'], AMBER = ['Draft', 'Scheduled', 'Pending', 'Awaiting Approval', 'Follow-up Required', 'Following Up', 'Proposal', 'Paused', 'Open', 'Approval'], RED = ['Overdue', 'Escalated', 'Stop', 'Revise'];
const tone = (s) => GREEN.includes(s) ? 'ok' : AMBER.includes(s) ? 'warn' : RED.includes(s) ? 'bad' : '';
const val = (r, k) => {
  if (k === 'pic') return esc(who(r.pic));
  if (k === 'work') { const t = r.work && WK.records().find(x => x.work_id === r.work); return t ? `<a class="cvw-link" href="${U.href({ work: t.work_id, wtab: '', rec: '', add: '' })}">${esc(t.title)}</a>` : r.work ? esc(r.work) : '—'; }
  if (k === 'approval') return U.tag(r.approval || 'Awaiting Approval', tone(r.approval || 'Awaiting Approval'));
  if (k === 'validation') return U.tag(r.validation || 'Not Validated', r.validation === 'Validated' || r.validation === 'Verified Done' ? 'ok' : 'warn');
  const v = r[k];
  if (v === null || v === undefined || v === '') return '—';
  if (MONEY.includes(k)) return esc(rpf(v));
  if (typeof v === 'number') return esc(nf(v));
  if (['status', 'stage', 'decision'].includes(k)) return U.tag(v, tone(v));
  return esc(v);
};
const label = (k, f) => (DEFS[k].fields.find(x => x[0] === f) || [, ['approval', 'status'].includes(f) ? 'Approval / Status' : f === 'id' ? 'ID' : f === 'validation' ? 'Validation' : f])[1];
const stats = (items) => `<div class="cvw-stats cvo-stats">${items.map(x => U.stat(...x)).join('')}</div>`;
const recHref = (r) => U.href({ rec: r.id, work: '', wtab: '', add: '', new: '' });
function table(k, rs) {
  const d = DEFS[k];
  return `<div class="cvw-tablewrap"><table class="cvw-table cvo-table"><thead><tr>${d.cols.map(c => `<th>${esc(label(k, c))}</th>`).join('')}<th>Details</th></tr></thead><tbody>${rs.map(r => `<tr>${d.cols.map(c => `<td>${val(r, c)}</td>`).join('')}<td><a class="cvw-link" href="${recHref(r)}">Open</a></td></tr>`).join('') || `<tr><td colspan="${d.cols.length + 1}"><div class="cvo-empty"><h3>No Records Yet</h3><p class="cvw-sub">No ${esc(d.label.toLowerCase())} records match this view.</p><a class="btn ghost sm" href="${U.href({ add: k, rec: '' })}">+ Add Record</a></div></td></tr>`}</tbody></table></div>`;
}
function kpis(k, rs) {
  const items = [['Records', rs.length, rs.some(r => r._src === 'existing') ? 'Existing HAWK records' : 'Local demo records']];
  if (k === 'campaign') items.push(['Running', rs.filter(r => r.status === 'Running').length, 'Campaign lifecycle'], ['Awaiting Approval', rs.filter(r => r.status === 'Draft').length, 'Manager review']);
  else if (k === 'publication') items.push(['Published', rs.filter(r => r.stage === 'Published').length, 'Actual recorded posts'], ['Scheduled', rs.filter(r => r.stage === 'Scheduled').length, 'Planned publications']);
  else if (k === 'sales') items.push(['Visits', rs.filter(r => r.kind === 'Visit').length, 'Activity log'], ['Follow-up Required', rs.filter(r => r.stage === 'Follow-up Required').length, 'Open follow-up']);
  else if (k === 'placement') items.push(['Unique Designs', new Set(rs.map(r => r.work)).size, 'Distinct work references'], ['Placements', rs.reduce((s, r) => s + (r.placements || 0), 0), 'Recorded placements']);
  else if (METRIC.includes(k)) items.push(['Daily Records', rs.filter(r => r.period === 'Daily').length, 'Separate grain'], ['Monthly Records', rs.filter(r => r.period === 'Monthly').length, 'Separate grain']);
  else items.push(['With Reference', rs.filter(r => r.evidence || r.work).length, 'Evidence or work link']);
  return stats(items);
}
const existingLinks = (rs) => { const s = [...new Map(rs.filter(r => r._open).map(r => [r._open[1], r._open])).values()]; return s.length ? `<p class="cvw-small cvo-source">Sumber data: record HAWK existing (dibaca tanpa diubah). Layar existing: ${s.map(([h, l]) => `<a class="cvw-link cvo-existing" href="${esc(h.replace(/[?&](id|campaign|open)=[^&]*/g, '').replace(/\?$/, ''))}">${esc(l)} ›</a>`).join(' · ')}</p>` : '<p class="cvw-small cvo-source">Sumber data: fixture demo sintetis (belum ada sumber Commercial untuk tab ini); tidak ada data aktual.</p>'; };
const DATAFLOW = U.panel('Reporting Data Flow', '<div class="cvw-panelbody"><p>Recorded observations → source and period validation → Reporting Center → Overview / KPI where eligible.</p><p class="cvw-small">Observations are shown as stored. Platform conversions are not paid bookings; final revenue stays with HAWK POS / Finance.</p></div>');
function snapshot(k, rs) {
  if (!METRIC.includes(k)) return '';
  const DNA = 'Data Not Available';
  let r, vals, meta, n = nf, money = rpf;
  if (k === 'b2b') return U.panel('Latest Recorded Snapshot', `<div class="cvw-panelbody"><p class="cvw-small">No validated B2B observation source is connected. Values are not inferred; N/A is not zero.</p><div class="cvo-grid">${['New Partners', 'Visits', 'Guests', 'Reported Revenue'].map(x => U.stat(x, DNA, 'Source pending')).join('')}</div></div>`);
  if (!rs.length) return '';
  if (k === 'ads') { const m = M(), imp = m.imports.filter(i => rs.some(x => x.source === i.id)).sort((a, b) => b.at.localeCompare(a.at))[0]; if (!imp) return ''; const xs = rs.filter(x => x.source === imp.id); r = xs.reduce((s, x) => ({ impressions: s.impressions + x.impressions, clicks: s.clicks + x.clicks, spend: s.spend + x.spend, conversions: s.conversions + x.conversions }), { impressions: 0, clicks: 0, spend: 0, conversions: 0 }); meta = `${imp.id} · Monthly · ${imp.platform} · through ${imp.through} · One platform snapshot, not a cross-platform total.`; vals = [['Impressions', n(r.impressions)], ['Clicks', n(r.clicks)], ['Ads Spend', money(r.spend)], ['CTR', ratio(r.clicks, r.impressions)], ['CPC', r.clicks > 0 ? money(r.spend / r.clicks) : '—'], ['Platform Conversions', n(r.conversions)]]; }
  else { r = rs.slice().sort((a, b) => b.date.localeCompare(a.date))[0]; meta = [r.date, r.period, r.platform || r.site || r.outlet, r.account || r.query || ''].filter(Boolean).join(' · ') + ' · One observation only, not a period total.';
    if (k === 'social') vals = [['Reach', n(r.reach)], ['Interactions', n(r.interactions)], ['Engagement Rate', ratio(r.interactions, r.reach)], ['New Followers', n(r.newFollowers)], ['Net Followers', n(r.netFollowers)], ['Profile Visits', n(r.profileVisits)]];
    else if (k === 'seo') vals = [['Organic Impressions', n(r.impressions)], ['Organic Clicks', n(r.clicks)], ['Organic CTR', ratio(r.clicks, r.impressions)], ['Average Position', n(r.position)], ['Engaged Sessions', n(r.sessions)], ['Average Time (Seconds)', r.seconds == null ? DNA : n(r.seconds)]];
    else vals = [[r.metric, n(r.value)]]; }
  return U.panel('Latest Recorded Snapshot', `<div class="cvw-panelbody"><p class="cvw-small">${esc(meta)}</p><div class="cvo-grid">${vals.map(([l, v]) => U.stat(esc(l), esc(v), 'Recorded observation')).join('')}</div></div>`, `<a class="btn ghost sm" href="${r.id ? recHref(r) : recHref(rs[0])}">View Source</a>`);
}
function recordView(k, rs, title) {
  const d = DEFS[k];
  return snapshot(k, rs) + kpis(k, rs) + U.panel(title || d.label + ' Records', `<div class="cvw-panelbody"><p class="cvw-small">${esc(d.desc)}</p></div>${table(k, rs)}`, `<a class="btn sm" href="${U.href({ add: k, rec: '' })}">+ Add Record</a>`) + (METRIC.includes(k) ? DATAFLOW : '') + existingLinks(rs);
}
function monthGrid(title, items, m, note) {
  const m0 = /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') ? m : TODAY.slice(0, 7), [y, mo] = m0.split('-').map(Number);
  const offset = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const shift = (n) => { const x = new Date(Date.UTC(y, mo - 1 + n, 1)); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => i - offset + 1);
  return U.panel(title, `<div class="cvw-panelbody"><div class="cvw-calbar"><b>${U.MONTHS[mo - 1]} ${y}</b><div class="cvw-toolbar"><a class="btn ghost sm" href="${U.href({ m: shift(-1) })}" aria-label="Previous Month">‹</a><a class="btn ghost sm" href="${U.href({ m: '' })}" title="Demo reference date ${U.dateLabel(TODAY)}">Today</a><a class="btn ghost sm" href="${U.href({ m: shift(1) })}" aria-label="Next Month">›</a></div></div><div class="cvw-calscroll" tabindex="0" role="region" aria-label="${esc(title)} ${U.MONTHS[mo - 1]} ${y}"><div class="cvw-calgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="cvw-dayhead">${x}</div>`).join('')}${cells.map(n => { if (n < 1 || n > days) return '<div class="cvw-cell cvw-blank"></div>'; const iso = `${y}-${String(mo).padStart(2, '0')}-${String(n).padStart(2, '0')}`; return `<div class="cvw-cell${iso === TODAY ? ' cvw-today' : ''}"${iso === TODAY ? ' aria-current="date"' : ''}><span class="cvw-small">${n}</span>${items(iso).map(([l, h, t]) => `<a class="cvw-caltask" href="${h}"><span class="cvw-caldot ${t || ''}" aria-hidden="true"></span>${esc(l)}</a>`).join('')}</div>`; }).join('')}</div></div>${note ? `<p class="cvw-small cvw-calnote">${note}</p>` : ''}</div>`);
}

/* ---------- tab configuration: [key, V1.9 tab name, mode, source / team] ---------- */
const PAGES = {
  campaign: [['planner', 'Campaign Planner', 'rec', 'campaign'], ['board', 'Campaign Board', 'cboard', 'campaign'], ['calendar', 'Campaign Calendar', 'ccal', 'campaign'], ['performance', 'Campaign Performance', 'cperf', 'campaign'], ['templates', 'Templates', 'templates', 'campaign']],
  digital: [['ads', 'Paid Advertising', 'rec', 'ads'], ['seo', 'SEO & SEM', 'rec', 'seo'], ['website', 'Website Management', 'rec', 'site'], ['reputation', 'Online Reputation', 'rec', 'reputation'], ['attribution', 'Audience & Attribution', 'rec', 'funnel'], ['research', 'Research & Experiments', 'rec', 'experiment']],
  'com-social': [['planning', 'Content Planning', 'work', 'Social Media'], ['publishing', 'Publishing Calendar', 'pubcal', 'publication'], ['analytics', 'Social Media Analytics', 'rec', 'social'], ['kol', 'KOL & Endorsement', 'rec', 'kol'], ['inquiries', 'Partnership Inquiries', 'rec', 'inquiry'], ['community', 'Community Management', 'rec', 'community']],
  studio: [['board', 'Production Board', 'board', 'Content Creator'], ['calendar', 'Production Calendar', 'cal', 'Content Creator'], ['projects', 'Photo & Video Projects', 'work', 'Content Creator'], ['review', 'Review & Revision', 'review', 'Content Creator']],
  'com-branding': [['design-board', 'Design Board', 'board', 'Branding'], ['design-requests', 'Design Requests', 'requests', 'Branding'], ['identity', 'Brand Identity', 'rec', 'identity'], ['placement', 'Brand Placement', 'rec', 'placement'], ['design-performance', 'Design Performance', 'workperf', 'Branding']],
  'com-sales-b2b': [['activities', 'Sales Activities', 'rec', 'sales'], ['visits', 'Partner Visits & Follow-up', 'visits', 'sales'], ['target', 'Target & Realization', 'targets', 'b2b'], ['performance', 'B2B Performance', 'rec', 'b2b']]
};
const WORKMODES = ['board', 'cal', 'work', 'review', 'requests', 'workperf'];
const tabOf = (menu, p) => { const t = PAGES[menu]; return t.find(x => x[0] === p.cvtab) || t[0]; };

function workView(mode, team, p) {
  const q = (p.q || '').toLowerCase().trim();
  const ts = WK.records().filter(t => t.team_ref === team && (!q || (t.work_id + ' ' + t.title).toLowerCase().includes(q)));
  const top = stats([['Open Work', ts.filter(t => t.status !== 'Done').length, 'Shared records'], ['In Review', ts.filter(t => t.status === 'In Review').length, 'Awaiting review'], ['Done', ts.filter(t => t.status === 'Done').length, 'Work completion, not KPI']]);
  const body = mode === 'board' ? U.board(ts, team) : mode === 'cal' ? U.calendar(ts, p.m) : mode === 'review' ? U.approvalPanel(ts.filter(t => t.status === 'In Review' || t.status === 'Revision')) : mode === 'requests' ? U.panel('Design Requests', U.requestTable(ts.filter(t => t.request))) : U.panel(mode === 'workperf' ? 'Design Completion' : 'Shared Work', U.taskTable(ts));
  return top + body + '<p class="cvw-small cvo-note">Uses the same work IDs, versions and Manager approval as Work Management. No duplicate task records.</p>';
}
function campaignView(mode, p) {
  const rs = rows('campaign', p);
  if (mode === 'cboard') return kpis('campaign', rs) + `<div class="cvw-board cvo-board" role="region" aria-label="Campaign Board" tabindex="0">${CX.CAMPAIGN_FLOW.map(s => { const lane = rs.filter(r => r.status === s); return `<section class="cvw-lane" aria-label="${s}"><div class="cvw-lanehead">${U.tag(s, tone(s))}<span class="cvw-small">${lane.length}</span></div>${lane.map(r => `<a class="cvw-card" href="${recHref(r)}"><span class="cvw-small">${esc(r.outlet)}</span><b>${esc(r.title)}</b><span class="cvw-cardfoot"><span class="cvw-who">${U.avatar(r.pic)}<span class="cvw-small">${esc(who(r.pic))}</span></span><span class="cvw-small">${U.dateShort(r.start)}</span></span></a>`).join('') || '<p class="cvw-lane-empty">No campaigns</p>'}</section>`; }).join('')}</div>` + existingLinks(rs);
  if (mode === 'ccal') return monthGrid('Campaign Calendar', (iso) => rs.filter(r => r.start <= iso && r.end >= iso).map(r => [`${r.title} · ${r.status}`, recHref(r), r.status === 'Running' ? 'ok' : '']), p.m, 'Campaign date ranges · separate from task deadlines and publication schedules.') + existingLinks(rs);
  if (mode === 'templates') return `<div class="cvo-grid cvo-templates">${CX.TEMPLATES.map(t => U.panel(esc(t.name), `<div class="cvw-panelbody"><p class="cvw-sub">${esc(t.objective)}</p><p class="cvw-small">${esc(t.channels.join(', '))} · ${t.days} days · attribution window ${t.window} days</p><a class="btn ghost sm" href="${U.href({ add: 'campaign', tpl: t.id, rec: '' })}">Use Template</a></div>`)).join('')}</div><p class="cvw-small cvo-source">Template dari CX.TEMPLATES (existing). Pembuatan campaign tersimpan tetap lewat <a class="cvw-link cvo-existing" href="#campaign?view=templates">Campaign Planner existing · Templates ›</a></p>`;
  return kpis('campaign', rs) + U.panel('Campaign Performance', `<div class="cvw-panelbody"><p class="cvw-small">Targets are planning references; actual campaign results require matching observations and validated attribution. Per-campaign results (leads, paid bookings, POS revenue) stay in Campaign Detail.</p></div>${table('campaign', rs)}`) + existingLinks(rs);
}
function pubCalendar(p) {
  const rs = rows('publication', p);
  return monthGrid('Publishing Calendar', (iso) => rs.filter(r => r.date === iso).map(r => [`${r.title} · ${r.platform} · ${r.stage}`, recHref(r), r.stage === 'Published' ? 'ok' : r.stage === 'Overdue' ? 'bad' : '']), p.m, 'Publication schedule per account/platform (WITA). Published requires an actual post reference; Overdue = scheduled before the demo reference date and not published.') + recordView('publication', rs);
}
function toolbar(k, mode, p) {
  if (RESMODES.includes(mode)) return '';
  const work = WORKMODES.includes(mode);
  const search = `<input class="cvw-field cvw-search" type="search" name="q" placeholder="Search Records…" aria-label="Search Records" value="${esc(p.q || '')}">`;
  const note = '<span class="cvw-small cvo-local">Demo data · No live integration</span>';
  if (work) return `<form class="cvw-toolbar cvw-filters cvo-toolbar" data-cvw-filters role="search" aria-label="Filter records">${search}${note}</form>`;
  if (METRIC.includes(k) || MGMODES.includes(mode)) { const r = range(p); return `<form class="cvw-toolbar cvw-filters cvo-toolbar" data-cvw-filters role="search" aria-label="Filter records">${search}<label class="cvo-date">Start Date<input class="cvw-field" type="date" name="start" value="${esc(r.all ? '' : r.start)}" max="${TODAY}"></label><label class="cvo-date">End Date<input class="cvw-field" type="date" name="end" value="${esc(r.all ? '' : r.end)}" max="${TODAY}"></label><button class="btn ghost sm" type="submit">Apply</button><a class="btn ghost sm" href="${U.href({ start: '', end: '', all: '', rec: '' })}">Reset Demo Period</a><a class="btn ghost sm${r.all ? ' on' : ''}" href="${U.href({ start: '', end: '', all: '1', rec: '' })}">All Dates</a>${note}</form>${r.error ? `<p class="cvw-notice" role="alert">${esc(r.error)} Rentang kembali ke bulan berjalan demo.</p>` : ''}`; }
  return `<form class="cvw-toolbar cvw-filters cvo-toolbar" data-cvw-filters role="search" aria-label="Filter records">${search}<input class="cvw-field" type="month" name="mo" aria-label="Filter Month" value="${esc(p.mo || '')}"><a class="btn ghost sm" href="${U.href({ q: '', mo: '', rec: '' })}">Reset Filters</a>${note}</form>`;
}

/* ---------- record drawer (read-only) and V1.9 record form (validate-only) ---------- */
const DIS = (l) => `<button type="button" class="btn sm" disabled aria-disabled="true" title="Aktif di W1c">${l}</button>`;
function field(f, r, readonly) {
  const [k, l, t, req, o] = f; let v = r[k];
  if (k === 'pic') v = readonly ? who(v) : v;
  const attrs = `name="${k}" class="cvw-field" ${req ? 'required aria-required="true"' : ''} ${readonly ? 'readonly' : ''}`;
  let inner;
  if (readonly) inner = t === 'textarea' ? `<textarea ${attrs} rows="2">${esc(v ?? '')}</textarea>` : `<input ${attrs} value="${esc(v === null || v === undefined || v === '' ? '—' : (MONEY.includes(k) ? rpf(v) : typeof v === 'number' ? nf(v) : v))}">`;
  else if (t === 'select' || t === 'person') { const list = t === 'person' ? WK.MEMBERS.map(m => [m.id, m.name]) : (o || []).map(x => [x, x]); inner = `<select ${attrs}>${t === 'select' ? '' : '<option value="">Select</option>'}${list.map(([a, b]) => `<option value="${esc(a)}"${a === v ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`; }
  else if (t === 'work') inner = `<select ${attrs}><option value="">Select Work</option>${WK.records().map(x => `<option value="${esc(x.work_id)}"${x.work_id === v ? ' selected' : ''}>${esc(x.work_id + ' · ' + x.title)}</option>`).join('')}</select>`;
  else if (t === 'textarea') inner = `<textarea ${attrs} rows="2">${esc(v ?? '')}</textarea>`;
  else inner = `<input ${attrs} type="${t}" ${t === 'number' ? 'min="0" step="any"' : ''} value="${esc(v ?? '')}">`;
  return `<label class="${t === 'textarea' ? 'cvo-wide' : ''}">${esc(l)}${req && !readonly ? ' *' : ''}${inner}</label>`;
}
function overlay(menu, p) {
  if (RESMODES.includes(tabOf(menu, p)[2])) return '';
  const close = U.href({ rec: '', add: '', tpl: '' });
  const wrap = (kicker, title, body) => `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">${esc(kicker)}</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close" data-cvw-closebtn>×</a></div>${body.replace('%T%', `<h2 id="cvw-dr-title">${esc(title)}</h2>`)}</aside></div>`;
  if (p.add && DEFS[p.add]) {
    const k = p.add, d = DEFS[k], tp = k === 'campaign' && p.tpl ? CX.TEMPLATES.find(t => t.id === p.tpl) : null;
    const preset = tp ? { title: tp.name, objective: tp.objective, channel: tp.channels.join(', ') } : {};
    return wrap('Add ' + d.label, 'Add ' + d.label, `%T%<p class="cvw-sub">${esc(d.desc)}</p><form class="cvw-form" data-cvo-form="${k}" novalidate><div class="cvw-formrow cvo-form">${d.fields.map(f => field(f, preset, false)).join('')}</div><p class="cvw-small">Form layout V1.9. Penyimpanan record belum terhubung (W1c): validasi berjalan, tetapi tidak ada record yang dibuat.${k === 'campaign' ? ' Campaign tersimpan tetap dibuat lewat <a class="cvw-link" href="#campaign?view=templates">form existing ›</a>' : ''}</p><p class="cvw-form-msg" role="status" aria-live="polite"></p><div class="cvw-actions"><button class="btn" type="submit">Save Demo Record</button><a class="btn ghost" href="${close}">Cancel</a></div></form>`);
  }
  if (p.rec) {
    const t0 = tabOf(menu, p), k = t0[0] === 'validation' && SKEYS.includes(p.src) ? p.src : t0[3], list = DEFS[k] ? SRC[k]() : [], r = list.find(x => x.id === p.rec);
    if (!r) return wrap('Record Details', 'Record Not Found', '%T%<p class="cvw-empty">Record tidak ditemukan atau sudah tidak tersedia.</p>');
    const d = DEFS[k];
    return wrap(d.label + ' Details', r.title || r.query || r.metric || r.account || r.id, `<div class="cvw-small cvw-drid">${esc(r.id)} · ${r._src === 'existing' ? 'Existing HAWK record' : 'Synthetic demo record'}</div>%T%${r.status || r.stage ? `<div class="cvw-tags">${U.tag(r.status || r.stage, tone(r.status || r.stage))}</div>` : ''}${U.SHELL_NOTE}<div class="cvw-formrow cvo-form">${d.fields.map(f => field(f, r, true)).join('')}</div>${r.work ? `<p class="cvw-small">Related work: ${val(r, 'work')}</p>` : ''}${r._open ? `<p class="cvw-small">Aksi yang sudah ada untuk record ini tetap di <a class="cvw-link" href="${esc(r._open[0])}">${esc(r._open[1])} ›</a></p>` : ''}<div class="cvw-actions">${DIS('Save Demo Record')}${k === 'campaign' ? DIS('Change Status') : ''}</div><p class="cvw-small">${esc(d.desc)}</p>`);
  }
  return '';
}

/* ---------- Management & Performance = Master UI V1.9 (W1b Batch 2, Layout First) ----------
   Budget Management, X-Race & KPI and Reporting Center. Budget reads the existing SER budget lines (monthly plan
   envelope per outlet, never prorated) and the existing MRF requests (Finance status references; no ledger).
   X-Race has no Commercial source yet: illustrative XR-DEMO records only, Official Achievement / Score stay N/A
   (no XScore, RSF, weighting or cap). Reporting Center lists the shared source records, previews the existing
   Overview reports and exports the selected source as a local CSV (not an official released report). */
const CATS = ['Digital Advertising', 'Online Tools', 'Outsourcing', 'Offline Marketing', 'Branding', 'Website', 'Other'];
const RACES = ['Race 1', 'Race 2', 'Race 3', 'Race 4', 'Race 5'];
const XTEAMS = WK.TEAMS || ['Commercial Management', 'Digital Growth', 'Social Media', 'Content Creator', 'Branding', 'Sales B2B'];
const MNAMES = ['Ads Impressions', 'Ads Clicks', 'Ads Spend', 'WhatsApp Leads', 'WhatsApp Deals', 'Social Interactions', 'New Followers', 'Publications', 'Completed Creative Work', 'Brand Placements', 'B2B Visits', 'B2B Guests', 'B2B Revenue', 'Finance Revenue', 'Manual Evidence'];
const OUTLETS = ['All Outlets', 'Center', 'Shanti', 'Triloka', 'Bisma'];
const AGG = ['Period Only', 'Cumulative', 'Snapshot', 'Fixed', 'Pending Definition'];
Object.assign(DEFS, {
  finance: { label: 'Finance Report Reference', desc: 'Record an authorized Finance reference, not a ledger transaction. Final view requires validated Finance-confirmed reference.', cols: ['date', 'period', 'outlet', 'basis', 'revenue', 'guests', 'marketingCost', 'validation'], fields: [['date', 'Date', 'date', 1], ['period', 'Grain', 'select', 1, ['Daily', 'Monthly']], ['outlet', 'Outlet', 'select', 1, OUTLETS], ['pic', 'PIC', 'person', 1], ['basis', 'Revenue Basis', 'select', 1, ['Operational Provisional', 'Finance-confirmed Reference']], ['revenue', 'Revenue (Rp)', 'number', 0], ['guests', 'Guests', 'number', 0], ['marketingCost', 'Marketing Cost (Rp)', 'number', 0], ['source', 'Data Source', 'text', 1], ['cutoff', 'Data Cutoff', 'date', 1], ['evidence', 'Evidence / Reference', 'text', 0]] },
  budgetPlan: { label: 'Budget Plan', desc: 'Plan references only; no Finance authorization or posting.', cols: ['id', 'title', 'start', 'end', 'outlet', 'category', 'budget', 'validation'], fields: [['title', 'Budget Line', 'text', 1], ['start', 'Period Start', 'date', 1], ['end', 'Period End', 'date', 1], ['outlet', 'Outlet', 'select', 1, OUTLETS], ['category', 'Category', 'select', 1, CATS], ['pic', 'PIC', 'person', 1], ['budget', 'Planned Budget (Rp)', 'number', 1], ['source', 'Plan Reference', 'text', 1], ['note', 'Notes', 'textarea', 0]] },
  budgetActual: { label: 'Budget / Finance Status', desc: 'One current status per Finance reference; change status on the same record, not a new posting.', cols: ['id', 'date', 'ref', 'line', 'outlet', 'category', 'stage', 'amount', 'validation'], fields: [['date', 'Status Date', 'date', 1], ['ref', 'MRF / Finance Reference', 'text', 1], ['line', 'Budget Line Reference', 'text', 1], ['outlet', 'Outlet', 'select', 1, OUTLETS], ['category', 'Category', 'select', 1, CATS], ['pic', 'PIC', 'person', 1], ['stage', 'Finance Status', 'select', 1, ['Requested', 'Committed', 'Posted', 'Cancelled']], ['amount', 'Amount (Rp)', 'number', 1], ['source', 'Finance Source', 'text', 1], ['evidence', 'Evidence / Reference', 'text', 1]] },
  ser: { label: 'SER Expectation', desc: 'Stakeholder expectation reference; Manager review in demo does not replace Stakeholder acceptance.', cols: ['id', 'title', 'start', 'end', 'team', 'pic', 'target', 'validation'], fields: [['title', 'Expectation', 'text', 1], ['start', 'Period Start', 'date', 1], ['end', 'Period End', 'date', 1], ['team', 'Team', 'select', 1, XTEAMS], ['pic', 'PIC', 'person', 1], ['target', 'Agreed Target', 'text', 1], ['source', 'Stakeholder Meeting Reference', 'text', 1], ['note', 'Notes', 'textarea', 0]] },
  vegen: { label: 'Race Vegen KPI', desc: 'KPI definition and target; official weight, cap, inclusion and score formula remain pending policy.', cols: ['id', 'title', 'serRef', 'team', 'pic', 'target', 'weight', 'aggregation', 'validation'], fields: [['title', 'KPI Name', 'text', 1], ['serRef', 'SER Reference', 'text', 1], ['start', 'Period Start', 'date', 1], ['end', 'Period End', 'date', 1], ['team', 'Team', 'select', 1, XTEAMS], ['pic', 'PIC', 'person', 1], ['metric', 'Realization Source', 'select', 1, MNAMES], ['unit', 'Unit', 'text', 1], ['target', 'Monthly Target', 'number', 1], ['weight', 'Weight (%)', 'number', 0], ['direction', 'Direction', 'select', 1, ['Higher is Better', 'Lower is Better', 'Pending Definition']], ['aggregation', 'Aggregation', 'select', 1, AGG], ['note', 'Definition / Evidence', 'textarea', 0]] },
  beacon: { label: 'Race Beacon Target', desc: 'Weekly targets reference Vegen; cumulative targets are not summed.', cols: ['id', 'race', 'title', 'vegenRef', 'pic', 'start', 'end', 'target', 'aggregation', 'validation'], fields: [['title', 'KPI Name', 'text', 1], ['vegenRef', 'Race Vegen Reference', 'text', 1], ['start', 'Race Start', 'date', 1], ['end', 'Race End', 'date', 1], ['race', 'Race', 'select', 1, RACES], ['team', 'Team', 'select', 1, XTEAMS], ['pic', 'PIC', 'person', 1], ['metric', 'Realization Source', 'select', 1, MNAMES], ['unit', 'Unit', 'text', 1], ['target', 'Race Target', 'number', 1], ['aggregation', 'Target Basis', 'select', 1, AGG], ['note', 'Definition / Evidence', 'textarea', 0]] },
  daily: { label: 'Daily Race Note', desc: 'Use linked work instead of recording the same output twice. Notes supplement work and evidence.', cols: ['id', 'date', 'team', 'pic', 'title', 'work', 'validation'], fields: [['date', 'Date', 'date', 1], ['team', 'Team', 'select', 1, XTEAMS], ['pic', 'PIC', 'person', 1], ['work', 'Linked Work', 'work', 0], ['title', 'Progress / Activity', 'text', 1], ['note', 'Result / Blocker', 'textarea', 0], ['evidence', 'Evidence / Reference', 'text', 0]] },
  realization: { label: 'KPI Realization Evidence', desc: 'Manual evidence for KPI not directly mapped. Not official scoring.', cols: ['id', 'date', 'kpiRef', 'pic', 'value', 'source', 'validation'], fields: [['date', 'Observation Date', 'date', 1], ['kpiRef', 'KPI / Beacon Reference', 'text', 1], ['pic', 'PIC', 'person', 1], ['value', 'Actual Value', 'number', 1], ['source', 'Source', 'text', 1], ['evidence', 'Evidence / Reference', 'text', 1]] },
  retrospective: { label: 'Race 2 Re', desc: 'Weekly review and stakeholder direction; follow-up references shared work.', cols: ['id', 'race', 'start', 'end', 'team', 'title', 'work', 'validation'], fields: [['start', 'Race Start', 'date', 1], ['end', 'Race End', 'date', 1], ['race', 'Race', 'select', 1, RACES], ['team', 'Team', 'select', 1, XTEAMS], ['pic', 'PIC', 'person', 1], ['title', 'Review Summary', 'text', 1], ['note', 'Blockers & Solutions', 'textarea', 1], ['work', 'Follow-up Work', 'work', 0], ['evidence', 'Meeting Reference', 'text', 0]] }
});
MONEY.push('amount', 'marketingCost');
const MGK = ['finance', 'budgetPlan', 'budgetActual', 'ser', 'vegen', 'beacon', 'daily', 'realization', 'retrospective'];
const NV = 'Not Validated', ILL = 'Illustrative Demo';
const OUT_SHORT = (id) => ({ 'OUT-UBD': 'Center', 'OUT-SHT': 'Shanti', 'OUT-TRL': 'Triloka', 'OUT-BSM': 'Bisma' })[id] || id;
const CAT_OF = { ads: 'Digital Advertising', kol: 'Outsourcing', brand: 'Branding' };
const ds = () => (typeof SER !== 'undefined' ? SER.dataset(H.state) : null);
const lineCat = (id) => { const d = ds(), l = d && d.budgetLines.find(b => b.id === id); return l ? (CAT_OF[l.type] || 'Other') : 'Other'; };
const XF = (o) => ({ _src: 'demo', validation: ILL, ...o });
const M0 = TODAY.slice(0, 8) + '01', M1 = monthEnd(TODAY);
const XFIX = {
  ser: [XF({ id: 'XR-DEMO-SER-1', title: 'Consistent weekly publishing for every business unit (demo)', start: M0, end: M1, team: 'Social Media', pic: 'MBR-C05', target: 'At least 3 published posts per unit per week', source: 'demo://stakeholder-meeting', note: '' }),
    XF({ id: 'XR-DEMO-SER-2', title: 'Creative backlog kept small (demo)', start: M0, end: M1, team: 'Content Creator', pic: 'MBR-C03', target: 'No more than 5 open creative requests', source: 'demo://stakeholder-meeting', note: '' })],
  vegen: [XF({ id: 'XR-DEMO-VG-1', title: 'Published posts (demo)', serRef: 'XR-DEMO-SER-1', start: M0, end: M1, team: 'Social Media', pic: 'MBR-C05', metric: 'Publications', unit: 'posts', target: 12, weight: null, direction: 'Higher is Better', aggregation: 'Period Only', note: '' }),
    XF({ id: 'XR-DEMO-VG-2', title: 'Completed creative work (demo)', serRef: 'XR-DEMO-SER-2', start: M0, end: M1, team: 'Content Creator', pic: 'MBR-C03', metric: 'Completed Creative Work', unit: 'items', target: 10, weight: null, direction: 'Higher is Better', aggregation: 'Period Only', note: '' }),
    XF({ id: 'XR-DEMO-VG-3', title: 'New followers (demo)', serRef: 'XR-DEMO-SER-1', start: M0, end: M1, team: 'Social Media', pic: 'MBR-C05', metric: 'New Followers', unit: 'followers', target: 500, weight: null, direction: 'Higher is Better', aggregation: 'Pending Definition', note: 'Aggregation pending company KPI rules.' })],
  beacon: [XF({ id: 'XR-DEMO-BC-1', race: 'Race 3', title: 'Published posts (demo)', vegenRef: 'XR-DEMO-VG-1', start: addDays(M0, 14), end: addDays(M0, 20), team: 'Social Media', pic: 'MBR-C05', metric: 'Publications', unit: 'posts', target: 3, aggregation: 'Period Only', note: '' }),
    XF({ id: 'XR-DEMO-BC-2', race: 'Race 3', title: 'Completed creative work (demo)', vegenRef: 'XR-DEMO-VG-2', start: addDays(M0, 14), end: addDays(M0, 20), team: 'Content Creator', pic: 'MBR-C03', metric: 'Completed Creative Work', unit: 'items', target: 3, aggregation: 'Period Only', note: '' })],
  retrospective: [XF({ id: 'XR-DEMO-R2R-1', race: 'Race 2', start: addDays(M0, 7), end: addDays(M0, 13), team: 'Content Creator', pic: 'MBR-C03', title: 'Review backlog moved to shared board (demo)', note: 'Blocker: late briefs. Solution: brief template in Work Management.', work: '', evidence: '' })],
  realization: []
};
Object.assign(SRC, {
  budgetPlan: () => { const d = ds(); if (!d) return []; return d.budgetLines.map(b => ({ id: b.id, title: b.name, start: b.period + '-01', end: monthEnd(b.period + '-01'), outlet: OUT_SHORT(b.outlet), category: CAT_OF[b.type] || 'Other', pic: 'MBR-C02', budget: b.pagu, source: 'Budget 7P · Promotion', note: b.campaign ? 'Campaign ' + b.campaign : '', validation: NV, _src: 'existing', _open: ['#commercial-budget' + qs({ view: 'overview' }), 'Commercial Budget (existing)'] })); },
  budgetActual: () => {
    const d = ds(); if (!d) return [];
    /* posted references already recorded on budget lines (actual known) + sandbox MRF requests; the sandbox line has no posted actual of its own, so nothing is counted twice */
    const posted = d.budgetLines.filter(b => b.actual !== null && b.actual > 0).map(b => ({ id: b.mrf, date: monthEnd(b.period + '-01'), ref: b.mrf, line: b.id, outlet: OUT_SHORT(b.outlet), category: CAT_OF[b.type] || 'Other', pic: 'MBR-C02', stage: 'Posted', amount: b.actual, source: 'Budget 7P realisasi', evidence: b.mrf, validation: NV, _src: 'existing', _open: ['#commercial-budget' + qs({ view: 'overview' }), 'Commercial Budget (existing)'] }));
    const ST = { submitted: 'Requested', approved: 'Committed', posted: 'Posted', rejected: 'Cancelled' };
    const req = (H.state.requests || []).map(r => { const last = (r.history || []).slice(-1)[0] || {}; return { id: r.id, date: last.at || TODAY, ref: r.id, line: r.line || '', outlet: 'Center', category: lineCat(r.line), pic: 'MBR-C02', stage: ST[r.status] || r.status, amount: r.amount, source: 'MRF (shared with Finance)', evidence: last.ref || '', validation: NV, _src: 'existing', _open: ['#commercial-budget' + qs({ view: 'requests' }), 'Pengajuan MRF (existing)'] }; });
    return [...req, ...posted];
  },
  finance: () => {
    const d = ds(); if (!d) return [];
    return SER.PERIODS.flatMap(pr => SER.OUTLETS.map(o => { const s = SER.slice(d, pr.id, o.id); if (!s.hasData) return null; const incomplete = s.lines.some(b => b.actual === null);
      return { id: `FIN-${pr.id}-${o.code}`, date: pr.id + '-01', period: 'Monthly', outlet: OUT_SHORT(o.id), pic: 'MBR-C01', basis: 'Operational Provisional', revenue: s.revenue, guests: s.guests, marketingCost: incomplete ? null : s.actual, source: 'HAWK POS demo (paid transactions)', cutoff: monthEnd(pr.id + '-01'), evidence: '', validation: NV, _src: 'existing', _open: ['#commercial' + qs({ period: pr.id }), 'Overview · Executive Summary'] }; }).filter(Boolean));
  },
  ser: () => XFIX.ser, vegen: () => XFIX.vegen, beacon: () => XFIX.beacon, retrospective: () => XFIX.retrospective, realization: () => XFIX.realization,
  daily: () => (H.state.tasks || []).filter(t => t.team === 'Commercial').map(t => ({ id: t.id, date: '', team: 'Commercial Management', pic: t.person, title: t.label, work: '', note: t.group, evidence: '', validation: t.status === 'done' ? 'Verified Done' : NV, _src: 'existing', _open: ['#commercial-team', 'Ambidex & XRace · Daily Race'] }))
});
/* management records follow the selected Start/End range by overlap (plans and targets) or date; undated sources stay visible */
const mgIn = (x, r) => r.all ? true : x.start ? (x.start <= r.end && (x.end || x.start) >= r.start) : !x.date ? true : x.period === 'Monthly' ? (x.date <= r.end && monthEnd(x.date) >= r.start) : (x.date >= r.start && x.date <= r.end);
const mgRows = (k, p) => { const q = (p.q || '').toLowerCase().trim(), r = range(p); return SRC[k]().filter(x => mgIn(x, r) && (!q || Object.entries(x).filter(([y]) => !y.startsWith('_')).map(([, v]) => v).join(' ').toLowerCase().includes(q))); };
const sumKnown = (a) => { const xs = a.filter(v => v !== null && v !== undefined); return xs.length ? xs.reduce((s, v) => s + v, 0) : null; };
const NA = (v) => v === null ? 'N/A' : rpf(v);
const rtable = (heads, body) => `<div class="cvw-tablewrap"><table class="cvw-table cvo-table"><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.length ? body.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${heads.length}"><div class="cvo-empty"><h3>No Records Yet</h3><p class="cvw-sub">No records in the selected period.</p></div></td></tr>`}</tbody></table></div>`;
const notice = (t) => `<p class="cvw-notice cvm-notice">${t}</p>`;
const mgSection = (k, rs, title) => U.panel(title || DEFS[k].label + ' Records', table(k, rs), `<a class="btn sm" href="${U.href({ add: k, rec: '' })}">+ Add ${esc(DEFS[k].label)}</a>`);

function budgetView(tab, p) {
  const plans = mgRows('budgetPlan', p), rr = mgRows('budgetActual', p);
  if (tab === 'plan') return mgSection('budgetPlan', plans) + existingLinks(plans);
  if (tab === 'finance') return mgSection('budgetActual', rr) + existingLinks(rr);
  if (tab === 'recon') {
    const ids = new Set(SRC.budgetPlan().map(x => x.id));
    return U.panel('Budget Line Reconciliation', rtable(['Budget Line', 'Planned Envelope', 'Posted Reference', 'Committed Reference'], plans.map(pl => { const a = rr.filter(x => x.line === pl.id); return [esc(pl.id + ' · ' + pl.title), esc(rpf(pl.budget)), esc(NA(sumKnown(a.filter(x => x.stage === 'Posted').map(x => x.amount)))), esc(NA(sumKnown(a.filter(x => x.stage === 'Committed').map(x => x.amount))))]; })))
      + U.panel('Unmatched Finance References', table('budgetActual', rr.filter(x => !ids.has(x.line))))
      + notice('Only references are reconciled here. Actual posting, MRF approval and ledger ownership remain in Finance.') + existingLinks(rr);
  }
  const cats = [...new Set(plans.map(x => x.category))];
  return stats([['Planned Envelope', NA(sumKnown(plans.map(x => x.budget))), 'Overlapping plan periods, not prorated'], ['Posted Actual', NA(sumKnown(rr.filter(x => x.stage === 'Posted').map(x => x.amount))), 'Finance references in range'], ['Open Commitment', NA(sumKnown(rr.filter(x => x.stage === 'Committed').map(x => x.amount))), 'Recorded commitment status in range']])
    + `<div class="cvm-two">${U.panel('Budget Plan by Category', rtable(['Category', 'Planned Envelope'], cats.map(c => [esc(c), esc(NA(sumKnown(plans.filter(x => x.category === c).map(x => x.budget))))])))}${U.panel('Finance Status', rtable(['Status', 'References', 'Amount'], ['Requested', 'Committed', 'Posted', 'Cancelled'].map(s => { const xs = rr.filter(x => x.stage === s); return [s, nf(xs.length), esc(NA(sumKnown(xs.map(x => x.amount))))]; })))}</div>`
    + mgSection('budgetPlan', plans) + notice('Budget envelope is not prorated for a partial date range. No remaining balance is inferred from incomplete status data. Budget and Finance are separate authorities.') + existingLinks([...plans, ...rr]);
}
const XINFO = { ser: 'Agreed next-month stakeholder expectations. Stakeholder approval remains outside this local simulation.', vegen: 'Monthly KPI targets, reference SER record IDs.', beacon: 'Weekly targets, reference Vegen record IDs.', daily: 'Progress, blockers and shared work references.', retrospective: 'Weekly evaluation and follow-up work.', realization: 'Manual evidence for metrics that cannot be derived.' };
function kpiPreview(x, p) {
  if (x.aggregation !== 'Period Only') return null;
  const within = (v) => v && v >= x.start && v <= x.end;
  if (x.metric === 'Publications') return SRC.publication().filter(z => z.stage === 'Published' && within(z.actual || z.date)).length;
  if (x.metric === 'Completed Creative Work') return WK.records().filter(t => t.team_ref === x.team && t.status === 'Done' && within(String(t.due_at || '').slice(0, 10))).length;
  return null;
}
function raceView(tab, p) {
  if (tab === 'performance') {
    const rr = [...mgRows('vegen', p), ...mgRows('beacon', p)];
    return stats([['SER Expectations', mgRows('ser', p).length, 'Selected period · Illustrative'], ['Monthly KPI Records', mgRows('vegen', p).length, 'Race Vegen'], ['Weekly Targets', mgRows('beacon', p).length, 'Race Beacon'], ['Official Achievement', 'N/A', 'Company KPI rules pending']])
      + U.panel('Target & Realization Preview', rtable(['KPI', 'Period', 'PIC', 'Target', 'Actual Preview', 'Basis', 'Official Score'], rr.map(x => { const a = kpiPreview(x, p); return [esc(x.title), esc(x.start + ' – ' + x.end), esc(who(x.pic)), esc(nf(x.target) + ' ' + x.unit), a === null ? 'Data Not Available' : esc(nf(a)), x.metric === 'Completed Creative Work' || x.metric === 'Publications' ? 'Assigned / linked evidence' : 'Team metric, not personal', U.tag('Pending Policy', 'warn')]; })))
      + notice('Only period-only KPI previews are calculated. Cumulative, snapshot, weighting, cap, XScore and RSF are not inferred; approved company definitions required. A completed task is not a KPI achievement.');
  }
  const k = { ser: 'ser', vegen: 'vegen', beacon: 'beacon', daily: 'daily', race2re: 'retrospective', kpi: 'realization' }[tab];
  const rs = mgRows(k, p);
  let extra = '';
  if (k === 'daily') { const r = range(p), day = (t) => String(t.due_at || '').slice(0, 10), done = WK.records().filter(t => t.status === 'Done' && day(t) && (r.all || (day(t) >= r.start && day(t) <= r.end))); extra = U.panel('Dated Completed Work (Shared Records)', rtable(['Work Item', 'Due', 'Status'], done.map(t => [`<a class="cvw-link" href="${U.href({ work: t.work_id, wtab: '', rec: '', add: '' })}">${esc(t.title)}</a>`, esc(day(t)), U.tag('Done', 'ok')]))); }
  return notice(esc(XINFO[k])) + mgSection(k, rs) + extra + existingLinks(rs);
}
const GROUPS = [['Digital Growth', ['ads', 'funnel', 'seo', 'site', 'reputation', 'experiment']], ['Social Media', ['publication', 'social', 'kol', 'inquiry', 'community']], ['Branding', ['identity', 'placement']], ['Sales B2B', ['sales', 'b2b']], ['Commercial Management', ['campaign', 'budgetPlan', 'budgetActual', 'finance']], ['X-Race & KPI', ['ser', 'vegen', 'beacon', 'daily', 'realization', 'retrospective']]];
const SKEYS = GROUPS.flatMap(g => g[1]);
const anyRows = (k, p) => MGK.includes(k) ? mgRows(k, p) : rows(k, { ...p, mo: '' }).filter(x => { const r = range(p); return METRIC.includes(k) || mgIn(x, r); });
const isValidated = (x) => x.validation === 'Validated';
function srcSelect(name, cur) { return `<label class="cvo-date">Source<select class="cvw-field" name="${name}" data-cvm-src>${SKEYS.map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(DEFS[k].label)}</option>`).join('')}</select></label>`; }
function reportView(tab, p) {
  if (tab === 'finance') { const rs = mgRows('finance', p); return mgSection('finance', rs) + notice('Operational Provisional = paid HAWK POS demo transactions. Marketing Cost is N/A when a budget line has no posted actual yet; it is never inferred.') + existingLinks(rs); }
  const src = SKEYS.includes(p.src) ? p.src : 'ads';
  if (tab === 'validation') return `<form class="cvw-toolbar cvw-filters cvo-toolbar cvm-srcbar" data-cvw-filters aria-label="Validation source">${srcSelect('src', src)}<span class="cvw-small">Validation workflow is not connected yet (W1c): records show their stored status and nothing is validated here.</span></form>` + mgSection(src, anyRows(src, p)) + `<div class="cvw-actions">${DIS('Validate Selected')}${DIS('Reopen Validation')}</div>`;
  if (tab === 'preview') {
    const reps = H.cvReports || [['exec', 'Executive Performance Summary']];
    const rep = reps.find(x => x[0] === p.rep) || reps[0];
    const r = range(p), ov = { report: rep[0] === 'exec' ? '' : rep[0], ...(r.all ? {} : { start: r.start, end: r.end }) };
    const html = H.REGISTRY.commercial ? H.REGISTRY.commercial(ov) : '';
    return `<form class="cvw-toolbar cvw-filters cvo-toolbar cvm-srcbar" data-cvw-filters aria-label="Report preview"><label class="cvo-date">Report<select class="cvw-field" name="rep">${reps.map(x => `<option value="${x[0]}"${x[0] === rep[0] ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label><a class="btn sm" href="#commercial${qs(ov)}">Open in Overview</a><span class="cvw-small">Preview of the existing Overview report for the selected period; not an official released report.</span></form><div class="cvm-preview">${html}</div>`;
  }
  if (tab === 'export') return U.panel('Export Source Records', `<div class="cvw-panelbody"><p>Export the selected source and period as a local CSV. This is not an official released report, and actual export permissions require server enforcement.</p><form class="cvw-toolbar cvo-toolbar" data-cvm-export>${srcSelect('src', src)}<button class="btn sm" type="submit">Export CSV</button></form><p class="cvw-small">${nf(anyRows(src, p).length)} record(s) in the selected period.</p></div>`);
  const counts = GROUPS.flatMap(([team, ks]) => ks.map(k => { const rs = anyRows(k, p); return [team, k, rs.length, rs.filter(isValidated).length]; }));
  const total = counts.reduce((s, x) => s + x[2], 0);
  return stats([['Observation Types', METRIC.length + 1, 'Selected period · Demo'], ['Records in Range', nf(total), 'Shared source records'], ['Pending Validation', nf(total - counts.reduce((s, x) => s + x[3], 0)), 'Validation workflow in W1c']])
    + U.panel('Source & Coverage', rtable(['Team / Area', 'Source', 'Records in Range', 'Validated'], counts.map(([t, k, n, v]) => [esc(t), esc(DEFS[k].label), nf(n), nf(v)])))
    + notice('Operational inputs feed the matching Overview report. Validate records here once the workflow is connected; do not re-enter the same figures. Finance-final reports require Finance-confirmed references.');
}
function exportCsv(k, p) {
  const rs = anyRows(k, p), keys = ['id', ...DEFS[k].fields.map(f => f[0]), 'validation'];
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+@-]/.test(s) && typeof v !== 'number') s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const data = [keys, ...rs.map(r => keys.map(x => r[x]))].map(a => a.map(cell).join(',')).join('\r\n');
  const r = range(p), a = document.createElement('a'), url = URL.createObjectURL(new Blob(['\ufeff' + data], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = `${k}_${r.all ? 'all' : r.start + '_' + r.end}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener('submit', (e) => {
  const f = e.target.closest && e.target.closest('[data-cvm-export]'); if (!f) return;
  e.preventDefault(); exportCsv(f.elements.src.value, H.parseHash().params);
});
const MG_PURPOSE = { 'commercial-budget': 'Planning and authorized Finance references.', 'com-xrace': 'Targets, daily evidence and weekly evaluation.', 'com-reporting': 'Shared source records and report validation.' };

Object.assign(PAGES, {
  'commercial-budget': [['overview', 'Budget Overview', 'bud', 'budgetPlan'], ['plan', 'Budget Plan', 'bud', 'budgetPlan'], ['finance', 'Finance Status', 'bud', 'budgetActual'], ['recon', 'Reconciliation', 'bud', 'budgetActual']],
  'com-xrace': [['ser', 'SER', 'race', 'ser'], ['vegen', 'Race Vegen', 'race', 'vegen'], ['beacon', 'Race Beacon', 'race', 'beacon'], ['daily', 'Daily Race', 'race', 'daily'], ['race2re', 'Race 2 Re', 'race', 'retrospective'], ['kpi', 'KPI Realization', 'race', 'realization'], ['performance', 'Performance', 'race', 'vegen']],
  'com-reporting': [['sources', 'Report Sources', 'rep', 'ads'], ['validation', 'Data Validation', 'rep', 'ads'], ['finance', 'Finance References', 'rep', 'finance'], ['preview', 'Report Preview', 'rep', 'ads'], ['export', 'Export', 'rep', 'ads']]
});
const MGMODES = ['bud', 'race', 'rep'];
/* ---------- Resources = Master UI V1.9 (W1b Batch 3, Layout First) ----------
   Asset Library reads the existing Content Studio assets, brand messages, campaign templates and versioned shared
   work items (no duplicate asset master). Settings shows reference directories, workflow rules, the demo identity
   and the nine system state presentations. Nothing is uploaded, shared, archived, deleted or saved here (W1c). */
const RES_CATS = ['Brand Assets', 'Photo Library', 'Video Library', 'Design Assets', 'Templates & References', 'Message Library'];
const RES_ST = ['All Statuses', 'Approved', 'Pending', 'Revision Requested', 'Raw', 'Reference'];
const CAT_FMT = { Reels: 'Video Library', Video: 'Video Library', Carousel: 'Design Assets', Static: 'Design Assets', Logo: 'Brand Assets', Template: 'Templates & References' };
const CAT_WT = { Photography: 'Photo Library', 'Portrait Video': 'Video Library', 'Landscape Video': 'Video Library', Video: 'Video Library', Design: 'Design Assets', Content: 'Design Assets' };
const ST_OF = { approved: 'Approved', review: 'Pending' };
function resAll() {
  const c = C(), out = [];
  c.assets.forEach(a => {
    const cnt = c.content.find(x => x.id === a.content), last = cnt && cnt.reviews && cnt.reviews.slice(-1)[0];
    const decision = ST_OF[a.status] || (last && last.decision === 'revise' ? 'Revision Requested' : 'Raw');
    const versions = cnt ? (cnt.reviews || []).map(r => ({ n: r.version, decision: r.decision === 'approve' ? 'Approved' : 'Revision Requested', note: r.note, by: who(r.by), at: r.at })) : [];
    out.push({ id: a.id, title: a.title, category: CAT_FMT[a.format] || 'Design Assets', brand: brandName(a.brand), owner: cnt ? who((cnt.pics || {}).creator || (cnt.pics || {}).planner) : '—', kind: decision === 'Raw' ? 'Raw' : 'Final', decision, version: a.version, reference: `Content Studio asset ${a.id} (v${a.version})`, work: cnt ? cnt.id : '', versions, archived: !!(cnt && cnt.archived), _open: ['#studio' + qs({ view: 'library' }), 'Content Studio · Library'] });
  });
  c.messages.forEach(m => out.push({ id: m.id, title: m.title, category: 'Message Library', brand: brandName(m.brand), owner: who(m.owner), kind: ST_OF[m.status] ? 'Final' : 'Raw', decision: ST_OF[m.status] || 'Raw', version: m.version, reference: m.text, work: '', versions: [], archived: false, _open: ['#brand' + qs({ view: 'messages' }), 'Brand · Message Library'] }));
  CX.TEMPLATES.forEach(t => out.push({ id: t.id, title: t.name, category: 'Templates & References', brand: 'Jaens Spa', owner: 'Commercial Management', kind: 'Reference', decision: 'Reference', version: null, reference: t.objective, work: '', versions: [], archived: false, _open: ['#campaign' + qs({ view: 'templates' }), 'Campaign · Templates'] }));
  /* versioned shared work items not already represented by a Content Studio asset */
  WK.records().filter(t => t.source !== 'content' && (t.versions || []).length && CAT_WT[t.work_type]).forEach(t => { const v = t.versions.slice(-1)[0]; const d = v.decision === 'Approved' ? 'Approved' : v.decision === 'Revision Requested' ? 'Revision Requested' : 'Pending';
    out.push({ id: 'AST-' + t.work_id, title: t.title, category: CAT_WT[t.work_type], brand: 'Unspecified', owner: U.nameOf(t.assignee_ref), kind: 'Final', decision: d, version: v.n || t.versions.length, reference: v.evidence || 'Work output', work: t.work_id, versions: t.versions.map((x, i) => ({ n: x.n || i + 1, decision: x.decision || 'Pending', note: x.note || x.evidence || '', by: '', at: x.at || '' })), archived: false, _open: null }); });
  return out;
}
const resBrands = () => ['Unspecified', ...C().brands.map(b => b.name)];
function resRows(tabCat, p) {
  const q = (p.q || '').toLowerCase().trim();
  return resAll().filter(a => (p.arc === '1' || !a.archived) && (!tabCat || a.category === tabCat) && (!p.st || p.st === 'All Statuses' || a.decision === p.st) && (!p.br || p.br === 'All Brands' || a.brand === p.br) && (!q || [a.title, a.id, a.owner, a.reference].join(' ').toLowerCase().includes(q)));
}
const resTag = (a) => U.tag(a.decision, a.decision === 'Approved' ? 'ok' : a.decision === 'Pending' ? 'warn' : a.decision === 'Revision Requested' ? 'bad' : '');
const opt = (list, cur) => list.map(x => `<option${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('');
function assetView(cat, p) {
  const all = resAll().filter(a => !a.archived), rr = resRows(cat, p), mode = p.lv === 'list' ? 'list' : 'grid';
  const st = stats([['Available Assets', all.length, 'Unique asset records'], ['Approved Outputs', all.filter(a => a.decision === 'Approved').length, 'Latest version approved'], ['Awaiting Review', all.filter(a => a.decision === 'Pending').length, 'Latest version pending'], ['Raw & References', all.filter(a => a.kind !== 'Final').length, 'Not publication-ready']]);
  const bar = `<form class="cvw-toolbar cvw-filters cvo-toolbar" data-cvw-filters role="search" aria-label="Filter assets"><input class="cvw-field cvw-search" type="search" name="q" placeholder="Search Assets…" aria-label="Search Assets" value="${esc(p.q || '')}"><select class="cvw-field" name="st" aria-label="Asset Status">${opt(RES_ST, p.st || 'All Statuses')}</select><select class="cvw-field" name="br" aria-label="Asset Brand">${opt(['All Brands', ...resBrands()], p.br || 'All Brands')}</select><label class="cvr-check"><input type="checkbox" name="arc" value="1"${p.arc === '1' ? ' checked' : ''}> Include Archived</label><a class="btn ghost sm" href="${U.href({ q: '', st: '', br: '', arc: '', rec: '' })}">Reset</a><a class="btn ghost sm" href="${U.href({ lv: mode === 'grid' ? 'list' : '', rec: '' })}">${mode === 'grid' ? 'List View' : 'Grid View'}</a></form>`;
  let res;
  if (!rr.length) res = U.panel('No Matching Assets', `<div class="cvo-empty"><h3>No assets found</h3><p class="cvw-sub">${(cat && !resAll().some(a => a.category === cat)) ? 'No asset of this category is recorded in HAWK yet.' : 'Change the filters or add a reference you are authorized to manage.'}</p><a class="btn ghost sm" href="${U.href({ q: '', st: '', br: '', arc: '', rec: '' })}">Clear Filters</a></div>`);
  else if (mode === 'list') res = U.panel('Assets', rtable(['Asset', 'Category', 'Owner', 'Status', 'Version'], rr.map(a => [`<a class="cvw-link" href="${U.href({ rec: a.id })}">${esc(a.title)}</a><div class="cvw-small">${esc(a.id)}</div>`, esc(a.category), esc(a.owner), resTag(a) + (a.archived ? ' ' + U.tag('Archived', '') : ''), a.version ? 'V' + a.version : '—'])));
  else res = `<div class="cvr-grid">${rr.map(a => `<a class="cvw-panel cvr-card" href="${U.href({ rec: a.id })}"><div class="cvr-thumb"><span>${esc(a.category)}</span><small>Reference Preview</small></div><div class="cvr-body"><div class="cvw-small">${esc(a.id)} · ${esc(a.brand)}</div><h3>${esc(a.title)}</h3><div class="cvw-tags">${resTag(a)}${a.archived ? U.tag('Archived', '') : ''}</div><div class="cvw-small">${esc(a.owner)} · ${a.version ? 'Version ' + a.version : esc(a.kind)}</div></div></a>`).join('')}</div>`;
  const src = [...new Map(rr.filter(a => a._open).map(a => [a._open[1], a._open])).values()];
  return st + bar + res + `<p class="cvw-small cvo-note">Reference-only demo. Work output approvals come from the same Work Management version. Raw files and references are not approved publication assets. No file is uploaded, shared or deleted here.</p>` + (src.length ? `<p class="cvw-small cvo-source">Sumber data: record HAWK existing (dibaca tanpa diubah). Layar existing: ${src.map(([h, l]) => `<a class="cvw-link cvo-existing" href="${esc(h)}">${esc(l)} ›</a>`).join(' ')}</p>` : '') + resOverlay(p);
}
function resOverlay(p) {
  const close = U.href({ rec: '', add: '' });
  const wrap = (kicker, body) => `<div class="cvw-overlay" data-cvw-close="${esc(close)}"><aside class="cvw-drawer" role="dialog" aria-modal="true" aria-labelledby="cvw-dr-title"><div class="cvw-drawer-top"><span class="cvw-small">${esc(kicker)}</span><a class="btn ghost sm cvw-x" href="${close}" aria-label="Close" data-cvw-closebtn>×</a></div>${body}</aside></div>`;
  if (p.add === 'ref') return wrap('Add Reference', `<h2 id="cvw-dr-title">Add Reference</h2><p class="cvw-sub">Register an existing file reference, not a new approved creative output.</p><form class="cvw-form" data-cvr-form novalidate><label>Title *<input class="cvw-field" name="title" required aria-required="true" maxlength="120"></label><div class="cvw-formrow cvo-form"><label>Category<select class="cvw-field" name="category">${opt(RES_CATS, 'Templates & References')}</select></label><label>Brand<select class="cvw-field" name="brand">${opt(resBrands().slice(1), 'Jaens Spa')}</select></label><label>Reference Type<select class="cvw-field" name="kind">${opt(['Raw', 'Reference'], 'Reference')}</select></label></div><label>File Reference *<textarea class="cvw-field" name="reference" rows="2" required aria-required="true"></textarea></label><p class="cvw-small">Form layout V1.9. No file is uploaded and no record is created until the asset service is connected (W1c).</p><p class="cvw-form-msg" role="status" aria-live="polite"></p><div class="cvw-actions"><button class="btn" type="submit">Save Reference</button><a class="btn ghost" href="${close}">Cancel</a></div></form>`);
  if (!p.rec) return '';
  const a = resAll().find(x => x.id === p.rec);
  if (!a) return wrap('Asset Details', '<h2 id="cvw-dr-title">Asset Not Found</h2><p class="cvw-empty">Asset tidak ditemukan atau sudah tidak tersedia.</p>');
  const vh = a.versions.length ? U.panel('Version History', `<div class="cvw-panelbody">${a.versions.map(v => `<div class="cvr-version"><b>Version ${esc(v.n)}</b> ${U.tag(v.decision, v.decision === 'Approved' ? 'ok' : 'bad')}<p class="cvw-small">${esc(v.note || '')}${v.by ? ' · ' + esc(v.by) : ''}${v.at ? ' · ' + esc(v.at) : ''}</p></div>`).join('')}</div>`) : '';
  const wk = a.work && WK.records().find(x => x.work_id === a.work);
  return wrap('Asset Details', `<h2 id="cvw-dr-title">${esc(a.title)}</h2><p class="cvw-sub">${esc(a.id)} · ${esc(a.category)} · ${esc(a.brand)}</p><div class="cvw-tags">${resTag(a)}${a.archived ? U.tag('Archived', '') : ''}</div><dl class="cvr-detail"><dt>Owner</dt><dd>${esc(a.owner)}</dd><dt>Source Reference</dt><dd>${esc(a.reference)}</dd><dt>Source Work</dt><dd>${wk ? `<a class="cvw-link" href="${U.href({ work: wk.work_id, rec: '' })}">${esc(wk.work_id)} · Open Work Item</a>` : 'Reference only'}</dd></dl>${vh}<h3>Linked Work</h3><p class="cvw-small">No reuse links recorded.</p><div class="cvw-actions">${DIS('Reuse Approved Version')}${DIS('Edit Metadata')}${DIS('Archive')}</div>${a._open ? `<p class="cvw-small">Aksi existing untuk aset ini tetap di <a class="cvw-link" href="${esc(a._open[0])}">${esc(a._open[1])} ›</a></p>` : ''}`);
}
document.addEventListener('submit', (e) => {
  const f = e.target.closest && e.target.closest('[data-cvr-form]'); if (!f) return;
  e.preventDefault();
  const msg = f.querySelector('.cvw-form-msg'); f.querySelectorAll('.cvw-error').forEach(x => x.remove());
  let first = null;
  [...f.querySelectorAll('[required]')].forEach(el => { el.removeAttribute('aria-invalid'); if (!el.value.trim()) { el.setAttribute('aria-invalid', 'true'); el.insertAdjacentHTML('afterend', '<span class="cvw-error">Required.</span>'); first = first || el; } });
  if (first) { msg.className = 'cvw-form-msg'; msg.textContent = 'Title and reference are required.'; first.focus(); return; }
  const r = f.elements.reference.value.trim().toLowerCase();
  if (resAll().some(a => String(a.reference).trim().toLowerCase() === r)) { msg.className = 'cvw-form-msg'; msg.textContent = 'Reference already exists. Use the existing asset.'; return; }
  msg.className = 'cvw-form-msg on'; msg.textContent = 'Validasi lulus. Layanan aset belum terhubung (W1c): reference tidak disimpan dan tidak ada file yang diunggah.';
});
const STATES = { Empty: ['No Records Yet', 'Add a record when you have data.'], 'No Results': ['No Matching Results', 'Clear filters or try a different search.'], Loading: ['Loading Records…', 'Keep the existing layout while the request is in progress.'], 'Validation Error': ['Check Required Fields', 'Complete the required fields before saving. Preserve entered values.'], 'Permission Denied': ['Access Restricted', 'You do not have permission for this action. Contact an authorized administrator.'], 'Data Unavailable': ['Data Not Available', 'No verified data exists for this period. N/A is not zero.'], Success: ['Record Saved', 'Example of the confirmation shown after a real save. Nothing was saved in this preview.'], 'Connection Error': ['Unable to Load Data', 'Check the connection and retry. Do not create duplicate records.'], 'Unsaved Changes': ['Unsaved Changes', 'Save or discard your changes before leaving.'] };
function settingsView(tab, p) {
  if (tab === 'workflow') return U.panel('Workflow Rules', rtable(['Rule', 'Current Design', 'Change Policy'], [['Shared Work', esc((WK.STAGES || []).join(' → ')), 'Reuse approved transition rules'], ['Creative Approval', 'Manager approval for each final version', 'Mandatory before use / publication'], ['Revision', 'New version requires review again', 'Preserve prior evidence and decision'], ['Reporting', 'Input Once, Report Anywhere', 'Use validated metric mappings'], ['Report Period', `Demo: month start to demo reference date (${esc(U.dateLabel(TODAY))}); Final: month start to H-1 WITA`, 'First day: previous completed month (proposed)'], ['Finance', 'Finance-final separate from provisional', 'No ledger posting in Commercial'], ['Archive', 'Preserve references and history', 'No destructive deletion']].map(r => r.map(x => x)))) + notice('Rules shown for reference; changing workflow, approval gates or permissions needs an authorized decision and is not available here.');
  if (tab === 'access') {
    const roleName = typeof U.roleLabel === 'function' ? U.roleLabel() : 'Demo role', mgr = typeof U.isManager === 'function' ? U.isManager() : false;
    return `<div class="cvm-two">${U.panel('My Profile', `<div class="cvw-panelbody"><dl class="cvr-detail"><dt>Demo Role</dt><dd>${esc(roleName)}</dd><dt>Team</dt><dd>Commercial</dd><dt>Business Role</dt><dd>${mgr ? 'Commercial Manager' : 'Team Member'}</dd></dl><p class="cvw-small">Asset View Preference</p><div class="cvw-toolbar"><a class="btn ghost sm" href="#com-asset-library">Grid View</a><a class="btn ghost sm" href="#com-asset-library?lv=list">List View</a></div><p class="cvw-small">The view is chosen per visit and is not stored as a user setting.</p></div>`)}${U.panel('Access Summary', '<div class="cvw-panelbody"><p>Business permissions follow identity, team, assignment and existing policy.</p><p class="cvw-sub">Manager approves creative versions. PIC/developer access does not automatically grant business approval, Finance posting or user administration.</p><p class="cvw-sub">Demo role selection is a demo control, not login or real role switching.</p></div>')}</div>`
      + U.panel('Commercial Team Directory', rtable(['Team', 'Members'], XTEAMS.map(tm => [esc(tm), esc(WK.MEMBERS.filter(m => m.team === tm).map(m => m.name).join(', ') || '—')])));
  }
  if (tab === 'states') {
    const s = STATES[p.sample] ? p.sample : 'Empty', [h, d] = STATES[s];
    let extra = '';
    if (s === 'Connection Error') extra = `<a class="btn ghost sm" href="${U.href({ sample: 'Loading' })}">Retry Simulation</a>`;
    else if (s === 'Validation Error') extra = `<label class="cvr-invalid">Title *<input class="cvw-field" aria-invalid="true" placeholder="Required"></label><span class="cvw-error">Title is required.</span>`;
    else if (s === 'Unsaved Changes') extra = `<div class="cvw-toolbar"><a class="btn sm" href="${U.href({ sample: 'Success' })}">Save Demo</a><a class="btn ghost sm" href="${U.href({ sample: 'Empty' })}">Discard Demo</a></div>`;
    return U.panel('System State Preview', `<div class="cvw-panelbody"><div class="cvw-toolbar cvr-states" role="tablist" aria-label="System states">${Object.keys(STATES).map(x => `<a class="btn sm${x === s ? '' : ' ghost'}" role="tab" aria-selected="${x === s}" href="${U.href({ sample: x === 'Empty' ? '' : x })}">${esc(x)}</a>`).join('')}</div><div class="cvr-state" data-state="${esc(s)}" ${s === 'Loading' ? 'role="status" aria-busy="true"' : s.includes('Error') || s === 'Permission Denied' ? 'role="alert"' : 'role="status"'}><h2>${esc(h)}</h2><p class="cvw-sub">${esc(d)}</p>${extra}</div><p class="cvw-small">UI state examples only. Loading, connection and permission states are not connected to a server.</p></div>`)
      + U.panel('Local Resource Activity', '<div class="cvw-panelbody cvw-small">No resource changes recorded in this session.</div>');
  }
  const brands = C().brands.map(b => b.name).join(', ');
  return U.panel('Reference Directory', rtable(['Reference', 'Examples / Source', 'Ownership'], [['Teams & Members', esc(XTEAMS.join(', ')), 'Company identity / organization'], ['Brands / Business Units', esc(brands), 'Company master · verify IDs'], ['Outlets', 'Center, Shanti, Triloka, Bisma', 'Company outlet master'], ['Platforms', 'Meta Ads, Google Ads, TikTok Ads, Instagram, Facebook, TikTok', 'Commercial reference · verify IDs'], ['Financial Records', 'Budget, MRF, ledger, final revenue', 'Finance · read authorized references'], ['B2B Agents & Vouchers', 'Existing agent / voucher master', 'HAWK POS · no duplicate master'], ['KPI & X-Race', 'SER, Vegen, Beacon, scoring policy', 'Existing shared engine / company policy']]))
    + notice('Reference preview only. Canonical IDs, ownership and changes must be verified in existing HAWK contracts. No new master is created here.');
}
Object.assign(PAGES, {
  'com-asset-library': [['all', 'All Assets', 'asset', ''], ['brand', 'Brand Assets', 'asset', 'Brand Assets'], ['photo', 'Photo Library', 'asset', 'Photo Library'], ['video', 'Video Library', 'asset', 'Video Library'], ['design', 'Design Assets', 'asset', 'Design Assets'], ['templates', 'Templates & References', 'asset', 'Templates & References'], ['messages', 'Message Library', 'asset', 'Message Library']],
  'com-settings': [['references', 'Master References', 'set', 'references'], ['workflow', 'Workflow Configuration', 'set', 'workflow'], ['access', 'User & Access Information', 'set', 'access'], ['states', 'System States', 'set', 'states']]
});
const RESMODES = ['asset', 'set'];
Object.assign(MG_PURPOSE, { 'com-asset-library': 'Find, review and reuse shared assets and references.', 'com-settings': 'Reference information, preferences and system behavior.' });

/* ---------- page ---------- */
function body(menu, p) {
  const [, , mode, k] = tabOf(menu, p);
  let html;
  const tabKey = tabOf(menu, p)[0];
  if (mode === 'asset') html = assetView(k, p);
  else if (mode === 'set') html = settingsView(k, p);
  else if (mode === 'bud') html = budgetView(tabKey, p);
  else if (mode === 'race') html = raceView(tabKey, p);
  else if (mode === 'rep') html = reportView(tabKey, p);
  else if (WORKMODES.includes(mode)) html = workView(mode, k, p);
  else if (['cboard', 'ccal', 'cperf', 'templates'].includes(mode)) html = campaignView(mode, p);
  else if (mode === 'pubcal') html = pubCalendar(p);
  else if (mode === 'visits') html = recordView('sales', rows('sales', p).filter(r => ['Visit', 'Follow-up', 'Canvassing'].includes(r.kind)), 'Partner Visits & Follow-up');
  else if (mode === 'targets') html = U.panel('Target & Realization', `<div class="cvw-panelbody"><p>Approved targets will come from X-Race & KPI. No target or achievement is inferred from activity records.</p><p class="cvw-small">B2B agents, vouchers, transactions and final revenue stay with the Sales Portal, Reservation and HAWK POS. <a class="cvw-link cvo-existing" href="#b2b">Sales B2B (Sales Portal) ›</a></p></div>${table('b2b', rows('b2b', p))}`);
  else html = recordView(k, rows(k, p));
  const all = WK.records();
  return `<div class="cvw cvo" data-cvo="${esc(menu)}">${toolbar(k, mode, p)}<div class="cvw-body cvo-body">${html}</div>${overlay(menu, p)}${U.overlay(p, all)}</div>`;
}
function actions(menu, p) {
  const [, , mode, k] = tabOf(menu, p);
  if (MGMODES.includes(mode)) return '';
  if (mode === 'asset') return `<a class="btn" href="${U.href({ add: 'ref', rec: '' })}">+ Add Reference</a>`;
  if (mode === 'set') return '';
  if (WORKMODES.includes(mode)) { const req = mode === 'requests'; return `<a class="btn" href="${U.href({ new: req ? 'request' : 'task', newteam: k, work: '', wtab: '', rec: '', add: '' })}">+ ${req ? 'New Request' : 'New Task'}</a>`; }
  const key = mode === 'targets' ? 'b2b' : k;
  const add = `<a class="btn" href="${U.href({ add: key, rec: '', tpl: '', work: '', new: '' })}">+ Add ${esc(DEFS[key].label)}</a>`;
  return menu === 'com-sales-b2b' ? `<a class="btn ghost" href="${U.href({ new: 'request', newteam: 'Branding', rec: '', add: '' })}">+ Voucher Design Request</a>${add}` : add;
}
H.cvOps = { PAGES, body, actions, purpose: () => MG_PURPOSE[H.parseHash().id] || 'Daily operations, shared work and evidence for reporting.', DEFS, SRC, rows };

/* form presentation: required-field validation only; nothing is created */
document.addEventListener('submit', (e) => {
  const form = e.target.closest && e.target.closest('[data-cvo-form]');
  if (!form) return;
  e.preventDefault();
  const msg = form.querySelector('.cvw-form-msg'); form.querySelectorAll('.cvw-error').forEach(x => x.remove());
  let first = null;
  [...form.querySelectorAll('[required]')].forEach(el => { el.removeAttribute('aria-invalid'); if (!String(el.value || '').trim()) { el.setAttribute('aria-invalid', 'true'); el.insertAdjacentHTML('afterend', '<span class="cvw-error">Required.</span>'); first = first || el; } });
  const s = form.elements.start, en = form.elements.end;
  if (!first && s && en && s.value && en.value && s.value > en.value) { en.setAttribute('aria-invalid', 'true'); en.insertAdjacentHTML('afterend', '<span class="cvw-error">End Date must follow Start Date.</span>'); first = en; }
  if (first) { msg.className = 'cvw-form-msg'; msg.textContent = 'Lengkapi field wajib.'; first.focus(); return; }
  msg.className = 'cvw-form-msg on';
  msg.textContent = 'Validasi lulus. Penyimpanan record belum terhubung (W1c): record tidak dibuat dan tidak ada data yang diubah.';
});
})();
