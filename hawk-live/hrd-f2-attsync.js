/* JAENS ERP · Portal HRD · F2 Attendance Integration & Synchronization (NP-HAWK-HRD-F2-NV04-NV05-001 v1.0, PIC Ayu).
   T1 Owner 16 Des 2026 (scope G penuh). Keputusan bisnis: S01–S04, E1 opsi A, E2 opsi A.
   - Resolver bersama H.ATT: waktu asli (bukti aktivitas) + koreksi APR-ATT yang disetujui + edit HRD (Time Picker / Import)
     -> waktu efektif per field = perubahan final terakhir yang sah, diurutkan dengan stempel finalisasi (fts/fseq), bukan nilai jam.
     Data lama tanpa stempel dianggap lebih tua dan mempertahankan perilaku sebelumnya (koreksi lalu edit HRD), ditandai "Urutan tidak tercatat".
   - Waktu asli dan bukti (foto, perangkat, IP, lokasi) tidak pernah ditimpa. Pending/ditolak tidak mengubah waktu efektif.
   - Komponen pop-up bersama (Waktu Asli vs Efektif, Histori) dipakai Approval Presensi, Presensi existing dan Demo Mode v2.2.
   - Guard periode terkunci (E3): tombol Setujui koreksi APR-ATT dinonaktifkan untuk tanggal pada periode Payroll terkunci.
     Tahap, peran dan alur APR-ATT tidak berubah. Payroll F7, OT/ST, saldo cuti dan ROLE_DEFS tidak disentuh. */
(() => {
const H = window.HL;
if (!H || typeof HR === 'undefined' || typeof HR2 === 'undefined') return;
const { esc } = H;
const F = ['in', 'out', 'bs', 'be'];
const FL = { in: 'Jam Masuk', out: 'Jam Keluar', bs: 'Mulai Istirahat', be: 'Selesai Istirahat' };
const FL_KEY = Object.fromEntries(Object.entries(FL).map(([k, v]) => [v, k]));
const TYPE_F = { 'Presensi Masuk': 'in', 'Presensi Keluar': 'out', 'Mulai Istirahat': 'bs', 'Selesai Istirahat': 'be' };
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const dot = (t) => t || '—';
const fstamp = () => (HR2.fstamp ? HR2.fstamp() : { fts: new Date().toISOString(), fseq: Date.now() });
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

/* ---------- inti: rantai perubahan per field ---------- */
/* change = { kind: 'APR-ATT'|'HRD', ref, label, fields: {f: 'HH:MM'}, by, at, fts, fseq, lrank, li, applied, status } */
const ordKey = (a, b) => {
  const la = !a.fts, lb = !b.fts;
  if (la !== lb) return la ? -1 : 1;
  if (la) return (a.lrank || 0) - (b.lrank || 0) || (a.li || 0) - (b.li || 0);
  return a.fts.localeCompare(b.fts) || (a.fseq || 0) - (b.fseq || 0);
};
function resolve(original, changes) {
  const ok = changes.filter(c => c.applied !== false).sort(ordKey);
  const eff = { ...original }, src = {}, hist = [];
  ok.forEach(c => F.forEach(f => {
    const v = c.fields[f]; if (!v) return;
    const before = eff[f] || null; eff[f] = v; src[f] = c;
    hist.push({ c, field: f, orig: original[f] || null, effBefore: before, effAfter: v, applied: true, legacy: !c.fts });
  }));
  changes.filter(c => c.applied === false).forEach(c => F.forEach(f => {
    const v = c.fields[f]; if (!v) return;
    hist.push({ c, field: f, orig: original[f] || null, effBefore: c.before ? c.before[f] || null : null, effAfter: null, proposed: v, applied: false, legacy: false });
  }));
  hist.sort((x, y) => (x.applied === y.applied ? 0 : x.applied ? -1 : 1));
  const kinds = Object.values(src).map(c => c.kind);
  return { original, eff, src, hist, corr: kinds.includes('APR-ATT'), hrd: kinds.includes('HRD'), legacy: ok.some(c => !c.fts) };
}

/* ---------- sumber Existing (EMP-) ---------- */
const rawAttendance = (h, emp, date) => HR2.attendance({ ...h, f2: { ...h.f2, overrides: {} } }, emp, date);
function existingChanges(h, emp, date, sim) {
  const att = HR2.attId(emp, date), ov = h.f2 && h.f2.overrides[att];
  const qs = h.queue.filter(q => q.type === 'Koreksi presensi' && q.payload && q.payload.att === att);
  const chain = ov ? [...(ov.prev || []), ov] : [];
  const used = new Set(chain.map(e => e.req));
  const out = chain.map((e, i) => {
    const q = qs.find(x => x.id === e.req), dec = q && q.stages ? q.stages.filter(s => s.by).pop() : null;
    return { kind: 'APR-ATT', ref: e.req, label: `Koreksi ${e.req} (APR-ATT)`, fields: (q && q.payload.after) || e.after, before: q ? q.payload.before : null, by: e.by || (dec && dec.by) || '—', at: e.at || (dec && dec.at) || '—', fts: e.fts || null, fseq: e.fseq || null, lrank: 0, li: i, status: 'Disetujui' };
  });
  qs.filter(q => !used.has(q.id)).forEach(q => {
    const dec = q.stages ? q.stages.filter(s => s.by).pop() : null;
    out.push({ kind: 'APR-ATT', ref: q.id, label: `Koreksi ${q.id} (APR-ATT)`, fields: q.payload.after || {}, before: q.payload.before || null, by: (dec && dec.by) || q.emp, at: (dec && dec.at) || q.created || '—', applied: false, status: q.status === 'Disetujui' ? 'Disetujui, tidak diterapkan (sebelum aturan E2)' : q.status });
  });
  const s = sim || (H.PRS ? H.PRS.load() : null);
  if (s) {
    const logs = (s.log || []).filter(l => l.att === att && FL_KEY[l.field] && /Edit HRD \(Time Picker\)|Manual Import/.test(l.src || '')).reverse();
    logs.forEach((l, i) => out.push({ kind: 'HRD', ref: l.id, label: l.src, fields: { [FL_KEY[l.field]]: l.after }, by: l.by, at: l.at, fts: l.fts || null, fseq: l.fseq || null, lrank: 1, li: i, status: 'Tersimpan' }));
    const ed = (s.ed || {})[att] || {};
    F.forEach(f => { if (ed[f] && !logs.some(l => FL_KEY[l.field] === f)) out.push({ kind: 'HRD', ref: '—', label: ed[f].src || 'Edit HRD', fields: { [f]: ed[f].v }, by: ed[f].by, at: ed[f].at, fts: ed[f].fts || null, fseq: ed[f].fseq || null, lrank: 1, li: 999, status: 'Tersimpan' }); });
  }
  return out;
}
/* brk = { bs, be } jam istirahat asli dari bukti aktivitas (lapisan NV05) */
function existing(h, emp, date, brk, sim) {
  const raw = rawAttendance(h, emp, date);
  const original = { in: raw.in || null, out: raw.out || null, bs: (brk && brk.bs) || null, be: (brk && brk.be) || null };
  return { ...resolve(original, existingChanges(h, emp, date, sim)), raw, att: HR2.attId(emp, date) };
}

/* ---------- Payroll terkunci (baca F7 tanpa ensure) ---------- */
function lockOf(h, emp, date) {
  const f7 = h.f7; if (!f7) return null;
  const P = (typeof HR7 !== 'undefined' && HR7.PERIODS) || {};
  const legacy = (f7.batches || []).find(b => b.status === 'Dikunci' && (() => { const r = P[b.period] || { from: `20${b.period.slice(0, 2)}-${b.period.slice(2, 4)}-01`, to: `20${b.period.slice(0, 2)}-${b.period.slice(2, 4)}-31` }; return date >= r.from && date <= r.to; })());
  if (legacy) return legacy.id;
  const nb = (f7.nv04 && f7.nv04.batches || []).find(b => b.status === 'Locked' && b.from <= date && b.to >= date && (!b.emps || b.emps.includes(emp)));
  return nb ? nb.id : null;
}

/* ---------- komponen tampilan bersama ---------- */
const srcText = (c) => c ? `${c.kind === 'HRD' ? 'Diedit HRD' : 'Koreksi disetujui'} · ${esc(c.label)} · ${esc(c.by || '—')} · ${esc(c.at || '—')}${c.fts ? '' : ' · urutan tidak tercatat'}` : 'Sama dengan waktu asli';
const flagChips = (res, f) => { const c = res.src[f]; if (!c) return ''; return c.kind === 'HRD' ? chip('Diedit HRD', 'sandbox') : chip(`Koreksi ${c.ref}`, 'ready'); };
/* Sel tabel: waktu efektif + waktu asli bila berbeda */
function cell(res, f, btn, fmt = dot) {
  const o = res.original[f], e = res.eff[f], c = res.src[f];
  const main = btn ? btn(e) : esc(fmt(e));
  return `${main}${c && o !== e ? `<span class="nv05-sub att-orig" data-att-orig="${f}">Asli ${esc(fmt(o))}</span>` : ''}${c ? `<span class="nv05-sub att-flag" data-att-flag="${c.kind}">${c.kind === 'HRD' ? 'Diedit HRD' : 'Koreksi ' + esc(c.ref)}</span>` : ''}`;
}
/* Kotak "Waktu Presensi": waktu asli vs efektif (pop-up bersama). opt = { date, sub, origAttr, effAttr, warn } */
function timeBox(res, f, opt = {}) {
  const fmt = opt.fmt || dot, o = res.original[f], e = res.eff[f], c = res.src[f];
  const changed = !!c && o !== e;
  return `<section class="nv05-box att-time" data-att-time="${f}"><h3>Tanggal &amp; Waktu</h3>
    <div class="att-tgrid"><div class="att-tcol"><span>Waktu Asli</span><div class="nv05-big" ${opt.origAttr || ''} data-att-origv>${esc(fmt(o))}</div><small>Bukti aktivitas (tidak diubah)</small></div>
    <div class="att-tcol${changed ? ' att-chg' : ''}" ${changed ? opt.effAttr || '' : ''}><span>Waktu Efektif</span><div class="nv05-big" data-att-effv>${esc(fmt(e))}</div><small>${srcText(c)}</small></div></div>
    <p class="att-chips">${flagChips(res, f) || chip('Tanpa perubahan')}${res.legacy ? ' ' + chip('Urutan tidak tercatat (data lama)', 'planned') : ''}</p>
    ${opt.sub ? `<span class="nv05-sub">${opt.sub}</span>` : ''}${opt.warn ? `<p class="nv05-warn att-warn" role="alert" data-att-warn>${opt.warn}</p>` : ''}</section>`;
}
/* Tabel histori: koreksi APR-ATT + edit HRD, urut finalisasi */
function histTable(res, onlyF) {
  const rows = res.hist.filter(x => !onlyF || x.field === onlyF);
  if (!rows.length) return '<p class="muted" data-att-histempty>Belum ada koreksi atau edit HRD untuk presensi ini.</p>';
  return `<div class="att-hist" data-att-hist>${H.table(['Data', 'Waktu Asli', 'Efektif Sebelum', 'Efektif Sesudah', 'Sumber', 'Oleh', 'Waktu (WITA)', 'Status'], rows.map(x => [FL[x.field], esc(dot(x.orig)), esc(dot(x.effBefore)), x.applied ? `<b>${esc(x.effAfter)}</b>` : `<span class="muted">${esc(x.proposed)} (diajukan)</span>`, esc(x.c.label), esc(x.c.by || '—'), esc(x.c.at || '—'), x.applied ? chip(x.legacy ? 'Berlaku · urutan tidak tercatat' : 'Berlaku', 'ready') + (res.src[x.field] === x.c ? ' ' + chip('Efektif saat ini', 'info') : '') : chip(x.c.status, /Ditolak/.test(x.c.status) ? 'bad' : 'planned')]))}</div>`;
}
const histBox = (res, onlyF) => `<section class="nv05-box att-histbox" data-att-histbox><h3>Histori Koreksi &amp; Edit HRD</h3>${histTable(res, onlyF)}<p class="muted small">Waktu efektif = perubahan final terakhir yang sah (koreksi APR-ATT disetujui atau edit HRD), diurutkan berdasarkan waktu finalisasi. Pengajuan menunggu atau ditolak tidak mengubah waktu efektif.</p></section>`;
/* E6: Clock Out efektif lebih awal dari Selesai Lembur yang disetujui -> peringatan saja, status lembur tidak diubah */
const otWarn = (effOut, otEnd, otStatus) => effOut && otEnd && otStatus === 'Disetujui' && mins(effOut) < mins(otEnd) ? `Clock Out efektif ${esc(effOut)} lebih awal dari Selesai Lembur yang disetujui (${esc(otEnd)}). Status lembur tidak diubah otomatis; tinjau manual.` : '';

/* ---------- guard periode terkunci untuk keputusan koreksi APR-ATT (E3) ---------- */
const attDate = (att) => { const m = /^ATT-(\d{4})(\d{2})(\d{2})-/.exec(att || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const lockedReq = (h, q) => q && q.type === 'Koreksi presensi' && q.status === 'Menunggu Persetujuan' && q.payload ? lockOf(h, q.emp, attDate(q.payload.att) || q.date) : null;
const hr = () => { const h = HR.ensure(H.state); HR2.ensure(h); return h; };
function wrapDetail(route) {
  const P = H.REGISTRY[route]; if (!P) return;
  const W = (params) => {
    let html = P(params);
    if (!params || !params.id) return html;
    const h = hr(), q = h.queue.find(x => x.id === params.id);
    if (!q || q.type !== 'Koreksi presensi' || !q.payload) return html;
    const lock = lockedReq(h, q);
    if (lock) html = html.replace(`data-action="hr:decide" data-id="${q.id}" data-decision="approve"`, `data-action="hr:decide" data-id="${q.id}" data-decision="approve" disabled aria-disabled="true" data-att-locked="${esc(lock)}" title="Periode Payroll terkunci (${esc(lock)})"`)
      .replace('<p class="muted small"><a', `<p class="nv05-warn" role="note" data-att-lockmsg>Periode Payroll terkunci (${esc(lock)}): koreksi presensi pada tanggal ini tidak dapat disetujui. Tahap dan kewenangan APR-ATT tidak berubah.</p><p class="muted small"><a`);
    const d = attDate(q.payload.att), res = d ? existing(h, q.emp, d) : null;
    if (res) html += `<section class="card att-qinfo" data-att-qinfo><h2>Waktu presensi · ${esc(q.payload.att)}</h2><p class="small">Waktu Asli Masuk ${esc(dot(res.original.in))} / Keluar ${esc(dot(res.original.out))} · Waktu Efektif saat ini Masuk <b>${esc(dot(res.eff.in))}</b> / Keluar <b>${esc(dot(res.eff.out))}</b>. "Sebelum" pada pengajuan diambil dari presensi model saat diajukan; edit HRD ikut ditampilkan di histori di bawah.</p>${histTable(res)}</section>`;
    return html;
  };
  Object.assign(W, { actions: P.actions, title: P.title, code: P.code, purpose: P.purpose });
  H.REGISTRY[route] = W;
}
wrapDetail('hrd-att-approval');
wrapDetail('hrd-approval');
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action="hr:decide"][data-decision="approve"]'); if (!b) return;
  const h = hr(), q = h.queue.find(x => x.id === b.dataset.id), lock = lockedReq(h, q);
  if (!lock) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  H.render(`Periode Payroll terkunci (${lock}): koreksi presensi ${q.id} tidak dapat disetujui.`, true);
}, true);

H.ATT = { F, FL, TYPE_F, fstamp, resolve, existing, existingChanges, rawAttendance, lockOf, cell, timeBox, histTable, histBox, otWarn, srcText, flagChips };
})();
