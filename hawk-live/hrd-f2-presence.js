/* JAENS ERP · Portal HRD · F2-NV04 Presensi Enhancement — DEMO MODE (NP-HAWK-HRD-F2-NV04-001 v1.0, PIC Ayu).
   Izin teknis Owner (11 Des 2026): P13 opsi A (Time Picker = simulasi lapisan UI terisolasi) dan mulai implementasi
   memakai usulan audit untuk P01–P17 sambil menunggu jawaban PIC (draft PR, tanpa merge).
   - Model existing (HR2.attendance, hr.queue, APR-ATT, f2.overrides, Jadwal Kerja, Izin & Cuti, Payroll F7, JAENS Mobile)
     hanya DIBACA. Edit jam, catatan dan Import disimpan terpisah di localStorage 'hawk.hrd.nv04.sim.v1' dan hanya dibaca
     halaman ini. Bukti presensi asli tidak pernah diubah.
   - Data presensi demo: 7–13 Nov 2026 (HR2.DAYS, hari demo 13 Nov). Tanggal lampau di luar rentang = Data Unavailable,
     tanggal mendatang = jadwal saja (Belum Ada Status).
   - Jam istirahat, perangkat, IP, foto dan status lembur berasal dari lapisan simulasi Approval Presensi (H.NV05).
   - Edit langsung (P13/P14 usulan): Manager HRD & Staf HRD, tanggal ≤ hari demo di periode data, bukan Cuti/Sakit/Izin,
     bukan koreksi yang menunggu review, bukan periode Payroll terkunci. Role lain tetap memakai "Ajukan koreksi" (APR-ATT).
   - Rumus persentase Ringkasan = usulan NB (P06 PENDING CONFIRMATION), ditandai jelas; Mangkir tidak dihitung otomatis.
   - Integrasi (NP-HAWK-HRD-F2-NV04-NV05-001, T1 16 Des 2026): waktu efektif dari resolver bersama H.ATT = perubahan final terakhir
     (koreksi APR-ATT disetujui atau edit HRD), diurutkan stempel finalisasi fts/fseq. Edit HRD menyimpan stempel + effBefore. */
(() => {
const H = window.HL;
if (!H || !H.REGISTRY['hrd-presence'] || typeof HR2 === 'undefined') return;
const { esc, qs } = H;
const ORIG = H.REGISTRY['hrd-presence'];
const R = 'hrd-presence';
const KEY = 'hawk.hrd.nv04.sim.v1';
const PER = 25, MAX_ROWS = 1000, MAX_BYTES = 1024 * 1024;
const EDIT_ROLES = ['hrd', 'hrd-ops'];
const F = ['in', 'out', 'bs', 'be'];
const FL = { in: 'Jam Masuk', out: 'Jam Keluar', bs: 'Mulai Istirahat', be: 'Selesai Istirahat' };
const hr = () => { const h = HR.ensure(H.state); HR2.ensure(h); return h; };
const role = () => H.prefs.role;
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const NA = '<span class="prs-na" title="Sumber data belum tersedia">Data Unavailable</span>';
const BU_ = () => HR.BU.map(b => [b.name, HR.ENTITIES.some(e => e.id === b.id) ? b.id : null]); /* NP-HAWK-HRD-F1-NV02-001 T1-d: satu sumber BU (hrd-model.js HR.BU / Master Organisasi); BU tanpa data penempatan = Data Unavailable */
const buName = (p) => (BU_().find(b => b[1] && b[1] === p.placement.entity) || ['Unassigned'])[0];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DOWS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const fmtDate = (d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const longDate = (d) => `${HR2.DOW[HR2.dow(d)]}, ${fmtDate(d)}`;
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const dur = (m) => m === null || m === undefined ? '—' : `${m} mnt`;
const hrs = (m) => `${Math.floor(m / 60)} j ${String(m % 60).padStart(2, '0')} m`;
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && HR2.addDays(d, 0) === d;
const inData = (d) => HR2.DAYS.includes(d);
const actor = () => (H.HOOKS.actor ? H.HOOKS.actor() : null) || `${HR.roleDef(role()).label} (demo)`;
const stamp = () => `${HR.TODAY} ${new Date().toTimeString().slice(0, 5)}`;
const canRole = () => HR.can(role(), 'people') && EDIT_ROLES.includes(role());
const canExport = () => HR.can(role(), 'people');

/* ---------- simpanan simulasi (terisolasi dari model) ---------- */
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; return { ed: v.ed || {}, notes: v.notes || {}, log: v.log || [], seq: v.seq || 1, imports: v.imports || [] }; } catch (e) { return { ed: {}, notes: {}, log: [], seq: 1, imports: [] }; } };
const store = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } };
let SEL = new Set(), SELSIG = '';

/* ---------- pembaca data existing (read-only) ---------- */
const leaveOf = (h, emp, date) => h.queue.find(q => q.emp === emp && q.payload?.cat && q.status === 'Disetujui' && q.payload.from <= date && q.payload.to >= date && (!q.payload.dates || q.payload.dates.includes(date)));
const phOf = (h, date) => (h.settings?.calendar || []).find(c => c.date === date);
/* Payroll Lock (P02 usulan): baca status batch F7 tanpa memanggil ensure() (tidak menulis state Payroll). */
function payLock(h, emp, date) {
  const f7 = h.f7; if (!f7) return null;
  const P = (typeof HR7 !== 'undefined' && HR7.PERIODS) || {};
  const legacy = (f7.batches || []).find(b => b.status === 'Dikunci' && (() => { const r = P[b.period] || { from: `20${b.period.slice(0, 2)}-${b.period.slice(2, 4)}-01`, to: `20${b.period.slice(0, 2)}-${b.period.slice(2, 4)}-31` }; return date >= r.from && date <= r.to; })());
  if (legacy) return legacy.id;
  const nb = (f7.nv04?.batches || []).find(b => b.status === 'Locked' && b.from <= date && b.to >= date && (!b.emps || b.emps.includes(emp)));
  return nb ? nb.id : null;
}
/* Event aktivitas (bukti asli + jam simulasi) dari lapisan Approval Presensi NV05, per karyawan */
function events(from, to) {
  const m = new Map();
  if (!H.NV05) return m;
  H.NV05.build(from, to).forEach(e => { const k = e.emp + '|' + e.date; if (!m.has(k)) m.set(k, []); m.get(k).push(e); });
  return m;
}
function rowOf(h, p, date, sim, ev) {
  const a = HR2.attendance(h, p.id, date);
  const evs = ev.get(p.id + '|' + date) || [];
  const evT = (t) => evs.find(e => e.type === t);
  const brk0 = { bs: evT('Mulai Istirahat')?.time || null, be: evT('Selesai Istirahat')?.time || null };
  let orig, v, src = {}, csrc = {}, res = null;
  if (H.ATT) {
    res = H.ATT.existing(h, p.id, date, brk0, sim);
    orig = { ...res.original }; v = { ...res.eff };
    F.forEach(f => { const c = res.src[f]; if (!c) return; if (c.kind === 'HRD') src[f] = { v: res.eff[f], src: c.label, by: c.by, at: c.at }; else csrc[f] = c; });
  } else {
    const ed = sim.ed[a.id] || null; orig = { in: a.in, out: a.out, ...brk0 }; v = { ...orig };
    if (ed) F.forEach(f => { if (ed[f]) { v[f] = ed[f].v; src[f] = ed[f]; } });
  }
  const sch = HR2.scheduleOn(h, p.id, date), sh = sch && HR2.SHIFTS[sch.shift];
  const lv = leaveOf(h, p.id, date), ph = phOf(h, date), work = HR2.isWorkday(h, p.id, date);
  const late = src.in && sh ? Math.max(0, mins(v.in) - mins(sh[0])) : a.late || 0;
  const brk = v.bs && v.be ? mins(v.be) - mins(v.bs) : (v.in ? a.breakMin : null);
  const lvCat = lv ? lv.payload.cat : null;
  let cat;
  if (lv) cat = lvCat === 'LV-SCK' ? 'Sakit' : lvCat === 'LV-PRM' ? 'Izin' : 'Cuti';
  else if (a.status === 'Sakit') cat = 'Sakit';
  else if (v.in) cat = work ? 'Hadir Hari Kerja' : 'Hadir Bukan Hari Kerja';
  else if (ph) cat = 'Public Holiday';
  else if (a.status === 'Libur') cat = 'Day Off';
  else cat = 'Belum Ada Status';
  const otE = evT('Mulai Lembur');
  const lock = payLock(h, p.id, date);
  const prot = !inData(date) || date > HR.TODAY ? 'Tanggal di luar periode data presensi' : lv ? `${cat} disetujui (${lv.id}) · dikelola di Izin & Cuti` : a.status === 'Sakit' ? 'Sakit tercatat · dikelola di Izin & Cuti' : a.provisional ? 'Koreksi menunggu review di Approval Presensi' : lock ? `Periode Payroll terkunci (${lock})` : '';
  const sysNote = [a.late && !src.in ? `Terlambat ${a.late} menit` : '', evs.find(e => e.type === 'Presensi Masuk' && !e.auto && e.note !== '—')?.note || ''].filter(Boolean).join(' · ');
  return { p, emp: p.id, name: p.name, date, att: a.id, a, orig, v, src, csrc, res, sch, sh, lv, ph, work, late, brk, cat, ot: a.otMin || 0, otStatus: otE ? otE.status : null, evs, lock, prot, note: sim.notes[a.id] || null, sysNote, bu: buName(p), outlet: HR.locName(p.placement.location) };
}
function people(h, f) {
  const q = (f.q || '').trim().toLowerCase();
  return HR.people(h, role()).filter(x => (!f.outlet || x.placement.location === f.outlet) && (!f.bu || (f.bu === 'unassigned' ? buName(x) === 'Unassigned' : x.placement.entity === f.bu)));
}
const hit = (r, q) => !q || `${r.att} ${r.emp} ${r.name}`.toLowerCase().includes(q);

/* ---------- komponen tampilan ---------- */
const banner = () => `<div class="nv05-banner prs-banner" role="note"><span><b>SIMULASI · DEMO MODE</b> · Edit jam (Time Picker), catatan dan Import presensi disimpan di lapisan simulasi halaman ini (NP-HAWK-HRD-F2-NV04-001). Bukti presensi asli, Approval Presensi (APR-ATT), Jadwal Kerja, saldo cuti dan Payroll tidak berubah. Jam istirahat, perangkat, IP dan foto adalah data simulasi.</span> <button type="button" class="btn ghost sm" data-prs-reset>Reset simulasi</button></div>`;
const tabsNav = (cur, keep) => `<nav class="tabs prs-tabs" aria-label="Tampilan presensi">${[['daily', 'Harian'], ['summary', 'Ringkasan']].map(([k, l]) => `<a class="tab${k === cur ? ' on' : ''}" href="#${R}${qs({ ...keep, tab: k === 'daily' ? undefined : k })}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
function filterForm(h, f, tab) {
  const all = HR.people(h, role());
  const locs = [...HR.OUTLETS, HR.HQ].filter(o => all.some(x => x.placement.location === o.id));
  const dateF = tab === 'daily' ? `<label>Tanggal<input type="date" name="date" value="${f.date}" data-prs-date></label>` : `<label>Dari<input type="date" name="from" value="${f.from}"></label><label>Sampai<input type="date" name="to" value="${f.to}"></label>`;
  return `<form id="filters" class="filters prs-filters" aria-label="Filter presensi">${dateF}
    <label>Business Unit<select name="bu"><option value="">Semua Business Unit</option>${BU_().filter(b => b[1]).map(([l, id]) => `<option value="${id}" ${id === f.bu ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="unassigned" ${f.bu === 'unassigned' ? 'selected' : ''}>Unassigned</option></select></label>
    <label>Outlet<select name="outlet"><option value="">Semua lokasi</option>${locs.map(o => `<option value="${o.id}" ${o.id === f.outlet ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
    <label>Shift<select name="shift"><option value="">Semua shift</option>${Object.keys(HR2.SHIFTS).map(s => `<option ${s === f.shift ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="hr-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(f.qRaw)}" placeholder="Cari nama / ID / Attendance ID" autocomplete="off" spellcheck="false" data-live-search></span></label>
    ${tab === 'summary' ? '<input type="hidden" name="tab" value="summary">' : ''}<button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>`;
}
function dateStrip(f) {
  const d = f.date, keep = { bu: f.bu, outlet: f.outlet, shift: f.shift, q: f.qRaw || undefined };
  const days = [-3, -2, -1, 0, 1, 2, 3].map(k => HR2.addDays(d, k));
  const href = (x) => `#${R}${qs({ ...keep, date: x })}`;
  return `<div class="prs-strip" role="group" aria-label="Navigasi tanggal">
    <b class="prs-month" data-prs-month>${MONL[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}</b>
    <a class="prs-nav" href="${href(HR2.addDays(d, -1))}" aria-label="Tanggal sebelumnya" data-prs-prev>‹</a>
    <div class="prs-days">${days.map(x => `<a class="prs-day${x === d ? ' on' : ''}${inData(x) ? '' : ' off'}" href="${href(x)}" ${x === d ? 'aria-current="date"' : ''} data-prs-day="${x}"><small>${DOWS[HR2.dow(x)]}</small><b>${+x.slice(8)}</b></a>`).join('')}</div>
    <a class="prs-nav" href="${href(HR2.addDays(d, 1))}" aria-label="Tanggal berikutnya" data-prs-next>›</a>
    <a class="btn ghost sm" href="${href(HR.TODAY)}" data-prs-today>Hari Ini</a>
    <span class="muted small">Hari demo ${fmtDate(HR.TODAY)} · data presensi ${fmtDate(HR2.DAYS[0])} – ${fmtDate(HR2.DAYS[HR2.DAYS.length - 1])}</span></div>`;
}
const CAT_TONE = { 'Hadir Hari Kerja': 'ready', 'Hadir Bukan Hari Kerja': 'info', 'Day Off': '', 'Public Holiday': 'info', Cuti: 'planned', Sakit: 'planned', Izin: 'planned', 'Belum Ada Status': 'bad' };
const statusCell = (r) => chip(r.cat, CAT_TONE[r.cat]) + (r.a.provisional ? ' ' + chip('Koreksi menunggu review', 'sandbox') : '') + (r.a.corrected ? ' ' + chip('Terkoreksi ' + r.a.corrected.req, 'ready') : '') + (r.a.unpaid ? ' ' + chip('Unpaid Leave', 'sandbox') : '');
function timeCell(r, f, edit) {
  const t = r.v[f], s = r.src[f], c = r.csrc && r.csrc[f];
  const val = t ? `<button type="button" class="prs-t${s ? ' prs-edited' : ''}${c ? ' att-corrected' : ''}" data-prs-detail="${r.att}" data-act="${f}" title="${s ? `Diubah ${esc(s.src)} oleh ${esc(s.by)} · ${esc(s.at)} (simulasi). Waktu asli ${esc(r.orig[f] || '—')}. Klik untuk Detail Presensi` : c ? `Koreksi ${esc(c.ref)} disetujui. Waktu asli ${esc(r.orig[f] || '—')}. Klik untuk Detail Presensi` : 'Klik untuk Detail Presensi'}">${t}${s ? '<sup aria-label="diedit">✱</sup>' : c ? '<sup aria-label="dikoreksi">K</sup>' : ''}</button>` : '<span class="prs-empty">—</span>';
  const pen = edit ? (r.prot ? `<span class="prs-lock" title="${esc(r.prot)}" aria-label="Protected: ${esc(r.prot)}">🔒</span>` : `<button type="button" class="prs-pen" data-prs-edit="${r.att}" data-f="${f}" aria-label="${t ? 'Ubah' : 'Isi'} ${FL[f]} ${esc(r.name)}" title="${t ? 'Ubah' : 'Isi'} ${FL[f]}">✎</button>`) : '';
  return `<span class="prs-tc">${val}${pen}</span>`;
}
const otCell = (r) => r.ot ? `${r.ot} mnt${r.otStatus ? `<span class="nv05-sub">${esc(r.otStatus)} (simulasi)</span>` : ''}` : '—';
const trackCell = (r) => r.evs.some(e => e.lat !== null) ? `<button type="button" class="prs-pin" data-prs-detail="${r.att}" data-act="map" aria-label="Lihat Tracking ${esc(r.name)}" title="Lihat Tracking">📍</button>` : '<span class="prs-empty" title="Tidak ada titik lokasi">—</span>';
const noteCell = (r, edit) => r.note || r.sysNote ? `<button type="button" class="prs-note" data-prs-note="${r.att}" aria-label="Lihat catatan ${esc(r.name)}" title="${esc(r.note ? r.note.text : r.sysNote)}">📝</button>` : edit && !r.prot ? `<button type="button" class="prs-note add" data-prs-note="${r.att}" aria-label="Tambah catatan ${esc(r.name)}">＋</button>` : '—';
function actCell(r, f) {
  const canCorr = r.date <= HR.TODAY && inData(r.date) && !r.a.provisional && r.a.status !== 'Libur';
  return `<details class="prs-act"><summary class="btn ghost sm" aria-label="Aksi ${esc(r.name)}">⋮</summary><div class="nv03-menu" role="menu">
    <button type="button" role="menuitem" data-prs-detail="${r.att}" data-act="in">Lihat Detail Presensi</button>
    <button type="button" role="menuitem" data-prs-hist="${r.att}">Riwayat Perubahan</button>
    ${canCorr ? `<a role="menuitem" href="#${R}${qs({ date: r.date, outlet: f.outlet || undefined, correct: r.att })}">Ajukan koreksi <small>alur approval APR-ATT</small></a>` : ''}</div></details>`;
}
const sumCard = (k, label, n, sub, tone) => `<div class="prs-card prs-c-${tone}" data-prs-card="${k}"><span>${label}</span><b>${n}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;

/* ---------- Harian ---------- */
function daily(h, f) {
  const sim = load();
  const state = inData(f.date) ? 'data' : f.date > HR.TODAY ? 'future' : 'na';
  const strip = dateStrip(f);
  if (state === 'na') return strip + `<section class="card prs-state" data-prs-state="unavailable" role="status"><h2>Data Unavailable</h2><p>Tidak ada data presensi demo untuk ${longDate(f.date)}. Data presensi tersedia ${fmtDate(HR2.DAYS[0])} – ${fmtDate(HR2.DAYS[HR2.DAYS.length - 1])}. Ringkasan tidak diisi nol.</p><a class="btn" href="#${R}${qs({ date: HR.TODAY })}">Ke Hari Ini</a></section>`;
  const ev = state === 'data' ? events(f.date, f.date) : new Map();
  const recs = people(h, f).map(p => rowOf(h, p, f.date, sim, ev)).filter(r => !f.shift || (r.sch && r.sch.shift === f.shift));
  const shown = recs.filter(r => hit(r, f.q));
  const c = (k) => recs.filter(k).length;
  const pres = (r) => r.cat.startsWith('Hadir');
  const cards = `<div class="prs-cards" data-prs-cards>${[
    sumCard('total', 'Total Karyawan', recs.length, 'sesuai filter & cakupan role', 'total'),
    sumCard('hadir', 'Hadir', c(r => pres(r) && !r.late), `${c(r => r.cat === 'Hadir Bukan Hari Kerja')} di hari non-kerja`, 'hadir'),
    sumCard('late', 'Terlambat', c(r => pres(r) && r.late > 0), 'hadir dengan keterlambatan', 'late'),
    sumCard('do', 'Day Off', c(r => r.cat === 'Day Off'), 'jadwal kerja', 'do'),
    sumCard('ph', 'Public Holiday', c(r => r.cat === 'Public Holiday'), phOf(h, f.date) ? esc(phOf(h, f.date).name) : 'kalender perusahaan: bukan PH', 'ph'),
    sumCard('cuti', 'Cuti', c(r => r.cat === 'Cuti'), 'pengajuan disetujui', 'cuti'),
    sumCard('sakit', 'Sakit / Izin', c(r => r.cat === 'Sakit' || r.cat === 'Izin'), '', 'sakit'),
    sumCard('belum', 'Belum Ada Status', c(r => r.cat === 'Belum Ada Status'), state === 'future' ? 'tanggal mendatang: jadwal saja' : 'bukan Mangkir otomatis', 'belum')].join('')}</div>`;
  const pages = Math.max(1, Math.ceil(shown.length / PER)), pg = Math.min(Math.max(1, +f.page || 1), pages);
  const rows = shown.slice((pg - 1) * PER, pg * PER), edit = canRole() && state === 'data';
  const sig = JSON.stringify([role(), f.date, f.bu, f.outlet, f.shift]); if (sig !== SELSIG) { SEL = new Set(); SELSIG = sig; }
  const corr = f.correct && recs.find(r => r.att === f.correct);
  const corrForm = corr ? `<section class="card"><h2>Ajukan koreksi · ${corr.att}</h2><form class="workflow-form" data-submit="hr:att-correct" data-after="hrd-att-approval?id={id}"><input type="hidden" name="emp" value="${corr.emp}"><input type="hidden" name="date" value="${corr.date}"><p>${esc(corr.name)} · nilai saat ini masuk <b>${corr.a.in || '—'}</b>, keluar <b>${corr.a.out || '—'}</b></p><label>Jam masuk benar<input name="in" placeholder="09:00" required pattern="\\d{2}:\\d{2}"></label><label>Jam keluar benar (opsional)<input name="out" placeholder="17:00"></label><label>Alasan<input name="reason" required minlength="5"></label><button class="btn">Kirim ke Approval</button><a class="btn ghost" href="#${R}${qs({ date: f.date })}">Batal</a></form><p class="muted small">Alur koreksi existing (APR-ATT, tahap Supervisor) tetap berlaku untuk semua pengguna.</p></section>` : '';
  const notFound = `<section class="card hr-empty" data-prs-state="empty"><h2>Data presensi tidak ditemukan.</h2><p>Coba gunakan nama atau ID lainnya.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  const emptyAll = `<section class="card hr-empty" data-prs-state="empty"><h2>Tidak ada data</h2><p>Filter tidak menemukan karyawan dalam cakupan role ini.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  const head = ['<input type="checkbox" data-prs-all aria-label="Pilih semua baris di halaman ini">', 'Nama Karyawan', 'Outlet', 'Shift', 'Status', 'Masuk', 'Keluar', 'Mulai Istirahat', 'Selesai Istirahat', 'Durasi Istirahat', 'Lembur', 'Tracking', 'Keterlambatan', 'Keterlambatan Setelah Istirahat', 'Catatan', 'Aksi'];
  const body = rows.map(r => `<tr data-att="${r.att}" data-emp="${r.emp}"><td><input type="checkbox" data-prs-pick="${r.att}" ${SEL.has(r.att) ? 'checked' : ''} aria-label="Pilih ${esc(r.name)}"></td>
    <td class="prs-name"><a href="#hrd-roster${qs({ emp: r.emp })}">${esc(r.name)}</a><span class="nv05-sub">${r.emp}</span></td>
    <td>${esc(r.outlet)}</td><td>${r.sch ? `${r.sch.shift}<span class="nv05-sub">${r.sh.join('–')}</span>` : '—'}</td><td>${statusCell(r)}</td>
    ${F.map(k => `<td>${timeCell(r, k, edit)}</td>`).join('')}
    <td>${r.v.in ? dur(r.brk) : '—'}</td><td>${otCell(r)}</td><td>${trackCell(r)}</td><td>${r.late ? r.late + ' mnt' : '—'}</td>
    <td>${r.v.in && r.v.be ? NA : '—'}</td><td>${noteCell(r, edit)}</td><td>${actCell(r, f)}</td></tr>`).join('');
  const keep = { date: f.date, bu: f.bu, outlet: f.outlet, shift: f.shift, q: f.qRaw || undefined };
  const pager = pages > 1 ? `<nav class="prs-pager" aria-label="Halaman"><span>Halaman ${pg} dari ${pages} · ${shown.length} baris</span>${pg > 1 ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg - 1 })}" data-prs-pg="prev">‹ Sebelumnya</a>` : ''}${pg < pages ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg + 1 })}" data-prs-pg="next">Berikutnya ›</a>` : ''}</nav>` : `<p class="muted small">${shown.length} baris</p>`;
  const legend = `<p class="prs-legend muted small">${edit ? '✎ ubah/isi jam langsung (simulasi, tanpa Reason) · 🔒 Protected Record · ' : 'Perubahan jam memakai Ajukan koreksi (APR-ATT) di menu ⋮ · '}✱ jam hasil edit HRD/Import (bukti asli tetap di Detail) · jam istirahat & status lembur = simulasi · Keterlambatan Setelah Istirahat menunggu aturan istirahat (P03).</p>`;
  const selbar = `<div class="prs-selbar" data-prs-selbar ${SEL.size ? '' : 'hidden'}><b data-prs-selcount>${SEL.size}</b> baris dipilih · <button type="button" class="btn ghost sm" data-prs-export="detail" data-scope="sel">Export data terpilih</button> <button type="button" class="btn ghost sm" data-prs-clear>Hapus pilihan</button> <span class="muted small">Checkbox hanya untuk Export, bukan Bulk Editing.</span></div>`;
  const table = shown.length ? `<section class="card prs-tablecard"><h2>Harian ${longDate(f.date)} · ${shown.length}${f.q ? ` dari ${recs.length}` : ''} orang</h2>${state === 'future' ? '<p class="muted small">Tanggal mendatang: hanya jadwal, belum ada presensi.</p>' : ''}${legend}${selbar}<div class="prs-scroll" tabindex="0" role="region" aria-label="Tabel presensi harian, geser horizontal"><table class="tbl prs-tbl"><thead><tr>${head.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${pager}</section>` : f.q && recs.length ? notFound : emptyAll;
  return strip + cards + corrForm + table;
}

/* ---------- Ringkasan ---------- */
function summaryRows(h, f) {
  const days = HR2.DAYS.filter(d => d >= f.from && d <= f.to), sim = load();
  const ev = days.length ? events(days[0], days[days.length - 1]) : new Map();
  const list = people(h, f).filter(p => !f.shift || HR2.scheduleOn(h, p.id, f.to > HR.TODAY ? HR.TODAY : f.to)?.shift === f.shift);
  return { days, rows: list.map(p => {
    const rs = days.map(d => rowOf(h, p, d, sim, ev));
    const n = (k) => rs.filter(k).length;
    const leaveDays = n(r => ['Cuti', 'Sakit', 'Izin'].includes(r.cat));
    const wd = n(r => r.work), hke = wd - rs.filter(r => r.work && ['Cuti', 'Sakit', 'Izin'].includes(r.cat)).length;
    const hk = n(r => r.cat === 'Hadir Hari Kerja'), lateD = n(r => r.cat === 'Hadir Hari Kerja' && r.late > 0);
    const worked = rs.filter(r => r.v.in && r.v.out).reduce((s, r) => s + mins(r.v.out) - mins(r.v.in) - (r.brk || 0), 0);
    const otOk = rs.reduce((s, r) => s + (r.otStatus === 'Disetujui' ? r.ot : 0), 0);
    return { p, emp: p.id, name: p.name, bu: buName(p), outlet: HR.locName(p.placement.location), days: rs.length, hke, hk, hbk: n(r => r.cat === 'Hadir Bukan Hari Kerja'), dOff: n(r => r.cat === 'Day Off'), ph: n(r => r.cat === 'Public Holiday'), cuti: n(r => r.cat === 'Cuti'), sakit: n(r => r.cat === 'Sakit'), izin: n(r => r.cat === 'Izin'), unpaid: n(r => r.a.unpaid), belum: n(r => r.cat === 'Belum Ada Status'), miss: n(r => r.v.in && !r.v.out && r.date < HR.TODAY), lateN: n(r => r.cat.startsWith('Hadir') && r.late > 0), lateMin: rs.reduce((s, r) => s + (r.cat.startsWith('Hadir') ? r.late : 0), 0), worked, brk: rs.reduce((s, r) => s + (r.v.in ? r.brk || 0 : 0), 0), otOk, corrected: rs.filter(r => r.a.corrected).length, leaveDays,
      pctH: hke > 0 ? hk / hke * 100 : null, pctL: hk > 0 ? lateD / hk * 100 : null, lateD };
  }) };
}
const pctTxt = (v) => v === null ? 'N/A' : `${(Math.round(v * 10) / 10).toLocaleString('id-ID')}%`;
const bar = (v, tone, label) => `<div class="prs-bar prs-bar-${tone}" role="img" aria-label="${label} ${pctTxt(v)}"><span style="width:${v === null ? 0 : Math.min(100, v)}%"></span><b>${pctTxt(v)}</b></div>`;
function summary(h, f) {
  const { days, rows } = summaryRows(h, f);
  if (!days.length) return `<section class="card prs-state" data-prs-state="unavailable" role="status"><h2>Data Unavailable</h2><p>Periode ${fmtDate(f.from)} – ${fmtDate(f.to)} berada di luar data presensi demo (${fmtDate(HR2.DAYS[0])} – ${fmtDate(HR2.DAYS[HR2.DAYS.length - 1])}). Persentase tidak diisi nol.</p></section>`;
  const shown = rows.filter(r => !f.q || `${r.emp} ${r.name}`.toLowerCase().includes(f.q));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const H1 = sum('hke'), K1 = sum('hk'), L1 = rows.reduce((s, r) => s + r.lateD, 0);
  const partial = days.length < (HR2.addDays(f.to, 0) >= f.from ? Math.round((Date.parse(f.to) - Date.parse(f.from)) / 864e5) + 1 : 0);
  const cards = `<div class="prs-pcards" data-prs-pcards>
    <div class="prs-pcard"><span>Persentase Kehadiran</span>${bar(H1 ? K1 / H1 * 100 : null, 'green', 'Kehadiran')}<small>${K1} hadir hari kerja ÷ ${H1} hari kerja efektif</small></div>
    <div class="prs-pcard"><span>Persentase Mangkir</span>${bar(null, 'red', 'Mangkir')}<small>Data Unavailable · Mangkir tidak ditetapkan otomatis (P04)</small></div>
    <div class="prs-pcard"><span>Persentase Keterlambatan</span>${bar(K1 ? L1 / K1 * 100 : null, 'amber', 'Keterlambatan')}<small>${L1} hari terlambat ÷ ${K1} hadir hari kerja</small></div></div>
    <p class="prs-pending" role="note">${chip('PENDING CONFIRMATION P05/P06', 'sandbox')} Rumus usulan NB (belum Data Rules final): Kehadiran = Hadir Hari Kerja ÷ Hari Kerja Efektif; Keterlambatan = Hari Terlambat ÷ Hadir Hari Kerja. Hari Kerja Efektif = hari kerja terjadwal (Jadwal Kerja, tanpa DO & PH) dikurangi Cuti/Sakit/Izin disetujui. Pembagi nol = N/A. Rumus KPI & Payroll existing tidak berubah.${partial ? ` Data hanya tersedia ${days.length} hari (${fmtDate(days[0])} – ${fmtDate(days[days.length - 1])}); tanggal lain Data Unavailable.` : ''}</p>`;
  if (!shown.length) return cards + (f.q && rows.length ? `<section class="card hr-empty" data-prs-state="empty"><h2>Data presensi tidak ditemukan.</h2><p>Coba gunakan nama atau ID lainnya.</p></section>` : `<section class="card hr-empty" data-prs-state="empty"><h2>Tidak ada data</h2><p>Filter tidak menemukan karyawan.</p></section>`);
  const pages = Math.max(1, Math.ceil(shown.length / PER)), pg = Math.min(Math.max(1, +f.page || 1), pages);
  const keep = { tab: 'summary', from: f.from, to: f.to, bu: f.bu, outlet: f.outlet, shift: f.shift, q: f.qRaw || undefined };
  const grp = `<tr class="prs-grp"><th colspan="4" scope="colgroup">Identitas</th><th colspan="3" scope="colgroup">Persentase</th><th colspan="13" scope="colgroup">Rekap Hari</th><th colspan="6" scope="colgroup">Rekap Durasi &amp; Frekuensi</th></tr>`;
  const hd = ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Kehadiran', 'Mangkir', 'Keterlambatan', 'Jumlah Hari', 'Hari Kerja Efektif', 'Hadir Hari Kerja', 'Hadir Bukan Hari Kerja', 'Day Off', 'Public Holiday', 'Cuti', 'Sakit', 'Izin', 'Unpaid Leave', 'Mangkir', 'Belum Ada Status', 'Missing Clock Out', 'Jumlah Terlambat', 'Durasi Keterlambatan', 'Total Jam Kerja', 'Total Durasi Istirahat', 'Total Lembur Tervalidasi', 'Terkoreksi'];
  const body = shown.slice((pg - 1) * PER, pg * PER).map(r => `<tr data-emp="${r.emp}"><td>${r.emp}</td><td class="prs-name"><a href="#hrd-roster${qs({ emp: r.emp })}">${esc(r.name)}</a></td><td>${esc(r.bu)}</td><td>${esc(r.outlet)}</td>
    <td>${bar(r.pctH, 'green', 'Kehadiran')}</td><td>${bar(null, 'red', 'Mangkir')}</td><td>${bar(r.pctL, 'amber', 'Keterlambatan')}</td>
    <td>${r.days}</td><td>${r.hke}</td><td>${r.hk}</td><td>${r.hbk}</td><td>${r.dOff}</td><td>${r.ph}</td><td>${r.cuti}</td><td>${r.sakit}</td><td>${r.izin}</td><td>${r.unpaid}</td><td>${NA}</td><td>${r.belum}</td><td>${r.miss}</td>
    <td>${r.lateN}</td><td>${r.lateMin} mnt</td><td>${hrs(r.worked)}</td><td>${r.brk} mnt</td><td>${r.otOk} mnt<span class="nv05-sub">simulasi NV05</span></td><td>${r.corrected ? chip(r.corrected + ' disetujui', 'ready') : '—'}</td></tr>`).join('');
  const pager = pages > 1 ? `<nav class="prs-pager" aria-label="Halaman"><span>Halaman ${pg} dari ${pages} · ${shown.length} karyawan</span>${pg > 1 ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg - 1 })}">‹ Sebelumnya</a>` : ''}${pg < pages ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg + 1 })}" data-prs-pg="next">Berikutnya ›</a>` : ''}</nav>` : '';
  return cards + `<section class="card prs-tablecard"><h2>Ringkasan ${fmtDate(days[0])} – ${fmtDate(days[days.length - 1])} · ${shown.length} orang</h2><p class="muted small">Satu baris per karyawan. Memakai sumber yang sama dengan tab Harian (termasuk koreksi disetujui dan edit simulasi HRD). Koreksi menunggu review belum mengubah nilai.</p><div class="prs-scroll prs-sum" tabindex="0" role="region" aria-label="Tabel ringkasan presensi, geser horizontal"><table class="tbl prs-tbl"><thead>${grp}<tr>${hd.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${pager}</section>`;
}

/* ---------- halaman ---------- */
function filtersOf(params) {
  const qRaw = (params.q || '').trim();
  const d0 = HR2.DAYS[0], d1 = HR2.DAYS[HR2.DAYS.length - 1];
  let from = isDate(params.from) ? params.from : d0, to = isDate(params.to) ? params.to : d1; if (from > to) [from, to] = [to, from];
  return { tab: params.tab === 'summary' ? 'summary' : 'daily', date: isDate(params.date) ? params.date : HR.TODAY, from, to, bu: params.bu || '', outlet: params.outlet || '', shift: Object.keys(HR2.SHIFTS).includes(params.shift) ? params.shift : '', qRaw, q: qRaw.toLowerCase(), page: params.page, correct: params.correct };
}
function page(params) {
  if (!HR.can(role(), 'people')) return ORIG(params);
  const h = hr(), f = filtersOf(params);
  const keep = { bu: f.bu || undefined, outlet: f.outlet || undefined, shift: f.shift || undefined, q: f.qRaw || undefined };
  return banner() + tabsNav(f.tab, keep) + filterForm(h, f, f.tab) + (f.tab === 'summary' ? summary(h, f) : daily(h, f));
}
page.actions = (params) => {
  if (!HR.can(role(), 'people')) return '';
  const f = filtersOf(params);
  return `${canRole() ? '<button type="button" class="btn ghost sm" data-prs-import>⇪ Import</button>' : ''}${canExport() ? `<details class="nv03-atur prs-exp"><summary class="btn sm" data-prs-expbtn>⇩ Export ▾</summary><div class="nv03-menu" role="menu" aria-label="Jenis laporan Export">
    <span class="prs-mh">Presensi</span><button type="button" role="menuitem" data-prs-export="detail">Detail Presensi</button><button type="button" role="menuitem" data-prs-export="summary">Ringkasan Presensi</button>
    <span class="prs-mh">Lembur</span><button type="button" role="menuitem" data-prs-export="otd">Lembur Detail</button><button type="button" role="menuitem" data-prs-export="ots">Lembur Ringkasan</button></div></details>` : ''}${f.tab ? '' : ''}`;
};
page.title = () => 'Presensi';
page.code = () => 'F2-NV04';
page.purpose = () => 'Presensi Harian dan Ringkasan: navigasi tanggal, summary kehadiran, edit jam oleh HRD berwenang (simulasi), Detail, Tracking, Import, Export dan Riwayat Perubahan.';
H.REGISTRY[R] = page;
H.REGISTRY['hrd-attendance'] = Object.assign((p) => page(p), { actions: page.actions, title: () => 'Kehadiran · Presensi', code: page.code, purpose: page.purpose });

/* ---------- dialog umum ---------- */
function openDlg(html) {
  document.querySelector('[data-prs-dlg]')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  const d = document.querySelector('[data-prs-dlg]');
  d.addEventListener('close', () => d.remove());
  d.showModal(); (d.querySelector('[autofocus]') || d.querySelector('[data-prs-close]'))?.focus();
  return d;
}
const dlg = (title, body, foot, extra = '') => `<dialog class="pk-dialog nv05-dlg prs-dlg ${extra}" data-prs-dlg aria-labelledby="prs-dt"><div class="nv05-dh"><h2 id="prs-dt">${title}</h2><button type="button" class="btn ghost sm" data-prs-close aria-label="Tutup">✕</button></div><div class="prs-db">${body}</div><div class="nv05-df">${foot}</div></dialog>`;
const findRow = (att) => {
  const m = /^ATT-(\d{4})(\d{2})(\d{2})-(.+)$/.exec(att || ''); if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`, h = hr(), p = HR.people(h, role()).find(x => x.id === m[4]);
  if (!p || !HR.inScope(h, role(), p.id, date)) return null;
  return rowOf(h, p, date, load(), inData(date) ? events(date, date) : new Map());
};

/* ---------- Detail Presensi (read-only, 8 aktivitas) ---------- */
const ACTS = [['Presensi Masuk', 'in'], ['Mulai Istirahat', 'bs'], ['Selesai Istirahat', 'be'], ['Presensi Keluar', 'out'], ['Mulai Lembur'], ['Selesai Lembur'], ['Mulai Kunjungan Klien'], ['Selesai Kunjungan Klien']];
const SELFIE = (e) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><rect width="300" height="380" fill="#efe9dc"/><circle cx="150" cy="150" r="62" fill="#c9b48a"/><path d="M40 380c8-90 58-130 110-130s102 40 110 130z" fill="#c9b48a"/><rect x="0" y="330" width="300" height="50" fill="#111" opacity=".72"/><text x="150" y="352" font-family="sans-serif" font-size="15" font-weight="700" fill="#f3db9d" text-anchor="middle">FOTO SIMULASI · DATA DEMO</text><text x="150" y="370" font-family="sans-serif" font-size="11" fill="#fff" text-anchor="middle">${e.date} ${e.time} WITA</text></svg>`)}`;
function actBody(r, idx) {
  const [type, fk] = ACTS[idx], e = r.evs.find(x => x.type === type), s = fk ? r.src[fk] : null;
  const R0 = HR2.RADIUS;
  const cs = fk && r.csrc ? r.csrc[fk] : null;
  const corr = s ? `<p class="prs-corr" data-prs-corr>${chip('Waktu hasil koreksi HRD', 'sandbox')} <b>${esc(s.v)}</b> · ${esc(s.src)} oleh ${esc(s.by)} · ${esc(s.at)} (simulasi). Waktu & bukti asli di bawah tidak berubah.</p>` : cs ? `<p class="prs-corr" data-prs-corr>${chip('Waktu hasil koreksi APR-ATT', 'ready')} <b>${esc(r.v[fk])}</b> · ${esc(cs.label)} oleh ${esc(cs.by)} · ${esc(cs.at)}. Waktu & bukti asli di bawah tidak berubah.</p>` : '';
  const hist = r.res && H.ATT ? H.ATT.histBox(r.res) : '';
  if (!e) return corr + `<section class="nv05-box" data-prs-noev><h3>${esc(type)}</h3><p>${s ? 'Tidak ada bukti presensi asli untuk aktivitas ini; jam diisi oleh HRD (simulasi).' : 'Data Unavailable · aktivitas ini tidak tercatat untuk tanggal tersebut.'}</p><p class="muted small">Tidak ada foto, GPS, perangkat atau IP fiktif yang ditampilkan.</p></section>` + (fk ? hist : '');
  const geo = e.lat !== null;
  const st = e.valid === null ? chip('Data Unavailable') : e.valid === 'out' ? chip('Di Luar Radius', 'bad') : chip('Dalam Radius', 'ready');
  const trk = r.p && hr().f2.tracks.find(t => t.emp === r.emp && t.context.type === 'Presensi' && t.at.startsWith(r.date));
  const otEnd = r.evs.find(x => x.type === 'Selesai Lembur');
  const tbox = fk && r.res && H.ATT ? H.ATT.timeBox(r.res, fk, { origAttr: 'data-prs-origtime', sub: `${longDate(e.date)} · WITA${e.sim ? ' · jam simulasi' : ''}`, warn: fk === 'out' && otEnd ? H.ATT.otWarn(r.v.out, otEnd.time, otEnd.status) : '' })
    : `<section class="nv05-box"><h3>Tanggal &amp; Waktu Asli</h3><div class="nv05-big" data-prs-origtime>${e.time}</div><span class="nv05-sub">${longDate(e.date)} · WITA${e.sim ? ' · jam simulasi' : ''}</span></section>`;
  return corr + `<div class="nv05-grid"><div>
    ${tbox}
    <section class="nv05-box"><h3>Status</h3><p>Aktivitas: ${chip(e.cat)} · Approval: ${chip(e.status, e.status === 'Disetujui' ? 'ready' : e.status === 'Ditolak' ? 'bad' : 'sandbox')} <span class="muted small">(${esc(e.policy)}, simulasi)</span></p></section>
    <section class="nv05-box"><h3>Perangkat &amp; IP Address</h3><p>Perangkat: ${esc(e.device || '—')}<br>IP Address: ${e.ip ? esc(e.ip) : 'Data Unavailable'}</p></section>
    <section class="nv05-box" data-prs-loc><h3>📍 Lokasi</h3><p>Koordinat GPS: ${geo ? `${e.lat.toFixed(5)}, ${e.lng.toFixed(5)} (sintetis)` : 'Data Unavailable'}<br>Titik kerja: ${esc(e.siteName || '—')} · radius ${R0} m (konfigurasi perusahaan)<br>Jarak: ${e.dist === null ? 'Data Unavailable' : `${e.dist} m`} · ${st}</p>
      <div class="actions"><button type="button" class="btn ghost sm" data-prs-map ${geo && e.siteLat !== null ? '' : 'disabled'}>Lihat Peta</button>${trk ? `<a class="btn ghost sm" href="#hrd-tracking${qs({ id: trk.id })}">Buka di Pelacakan Lokasi</a>` : ''}</div><div class="nv05-map" data-prs-mapbox hidden></div></section>
  </div><div>
    <section class="nv05-box"><h3>Foto Selfie</h3>${e.photo ? `<img class="nv05-photo" src="${SELFIE(e)}" alt="Foto simulasi presensi ${esc(r.name)} (bukan foto asli)">` : '<div class="nv05-nophoto">Foto Tidak Tersedia</div>'}</section>
    <section class="nv05-box"><h3>Catatan</h3><p>${esc(e.note || '—')}</p></section>
    <section class="nv05-box"><h3>Sumber Presensi</h3><p>${esc(r.a.evidence || 'JAENS Mobile (simulasi)')}${e.visit ? ` · Kunjungan ${esc(e.visit)}` : ''}</p></section>
  </div></div>` + (fk ? hist : '');
}
function detailDlg(att, act) {
  const r = findRow(att); if (!r) { H.render('Data presensi tidak dapat dibuka (di luar cakupan akses).', true); return; }
  const idx0 = act === 'map' ? 0 : Math.max(0, ACTS.findIndex(a => a[1] === act));
  const nav = ACTS.map(([t], i) => { const has = r.evs.some(e => e.type === t) || (ACTS[i][1] && r.src[ACTS[i][1]]); return `<button type="button" class="prs-actbtn${i === idx0 ? ' on' : ''}${has ? '' : ' none'}" data-prs-act="${i}" ${i === idx0 ? 'aria-current="true"' : ''}>${i + 1}. ${t}</button>`; }).join('');
  const head = `<div class="nv05-emp"><span class="nv05-av" aria-hidden="true">${esc(r.name.split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div><b>${esc(r.name)}</b><span class="nv05-sub">Employee ID ${r.emp} · Attendance ID <b data-prs-attid>${r.att}</b> · ${longDate(r.date)}</span><span class="nv05-sub">Jenis aktivitas: <b data-prs-acttype>${ACTS[idx0][0]}</b></span></div>${chip('READ-ONLY · DATA DEMO', 'sandbox')}</div>`;
  const d = openDlg(dlg('Detail Presensi', head + `<nav class="prs-actnav" aria-label="Aktivitas">${nav}</nav><div data-prs-actbody>${actBody(r, idx0)}</div>`, '<button type="button" class="btn ghost" data-prs-close>Tutup</button>', 'prs-detail'));
  d.dataset.att = att; d.dataset.act = idx0;
  if (act === 'map') setTimeout(() => d.querySelector('[data-prs-map]:not([disabled])')?.click(), 0);
}
let leafletP = null;
const leaflet = () => window.L ? Promise.resolve(window.L) : (leafletP = leafletP || new Promise((res, rej) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(css);
  const s = document.createElement('script'); s.src = 'vendor/leaflet/leaflet.js'; s.onload = () => res(window.L); s.onerror = rej; document.head.appendChild(s);
}));
function showMap(d) {
  const r = findRow(d.dataset.att), e = r && r.evs.find(x => x.type === ACTS[+d.dataset.act][0]);
  const box = d.querySelector('[data-prs-mapbox]'); if (!box || !e || e.lat === null) return;
  box.hidden = !box.hidden; if (box.hidden || box.dataset.ready) return;
  box.dataset.ready = '1';
  leaflet().then((L) => {
    const m = L.map(box, { scrollWheelZoom: false }).setView([e.siteLat, e.siteLng], 16);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 20, subdomains: 'abcd', attribution: '© OpenStreetMap contributors © CARTO' }).addTo(m);
    L.circle([e.siteLat, e.siteLng], { radius: HR2.RADIUS, color: '#1f7a45', weight: 1, fillOpacity: 0.12 }).addTo(m);
    L.circleMarker([e.siteLat, e.siteLng], { radius: 7, color: '#111', fillColor: '#c9a24a', fillOpacity: 1 }).addTo(m).bindTooltip('Lokasi kerja: ' + e.siteName);
    L.circleMarker([e.lat, e.lng], { radius: 7, color: '#fff', fillColor: e.valid === 'out' ? '#c0392b' : '#1f7a45', fillOpacity: 1 }).addTo(m).bindTooltip(`${e.type} · ${e.dist} m`);
    m.fitBounds(L.latLngBounds([[e.siteLat, e.siteLng], [e.lat, e.lng]]).pad(0.6));
  }).catch(() => { box.textContent = 'Peta tidak dapat dimuat.'; });
}

/* ---------- Time Picker (popover kecil, tanpa Reason) ---------- */
let TP = null;
const closeTP = () => { TP?.el.remove(); TP = null; };
function openTP(btn) {
  closeTP();
  const r = findRow(btn.dataset.prsEdit), f = btn.dataset.f; if (!r) return;
  const cur = r.v[f] || (f === 'in' && r.sh ? r.sh[0] : f === 'out' && r.sh ? r.sh[1] : '12:00');
  const hh = cur.slice(0, 2), mm = cur.slice(3, 5);
  const el = document.createElement('div');
  el.className = 'prs-tp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${FL[f]} ${r.name}`); el.dataset.prsTp = '';
  el.innerHTML = `<b>${FL[f]}</b><span class="nv05-sub">${esc(r.name)} · ${fmtDate(r.date)}${r.v[f] ? ` · saat ini ${r.v[f]}` : ' · belum ada jam'}</span>
    <div class="prs-tp-row"><label>Jam<select data-prs-hh>${Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(x => `<option ${x === hh ? 'selected' : ''}>${x}</option>`).join('')}</select></label><span>:</span><label>Menit<select data-prs-mm>${Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map(x => `<option ${x === mm ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <p class="nv05-err" data-prs-tperr role="alert" hidden></p>
    <div class="prs-tp-foot"><button type="button" class="btn ghost sm" data-prs-tpcancel>Batal</button><button type="button" class="btn sm" data-prs-tpsave>Simpan</button></div>`;
  document.body.appendChild(el);
  const b = btn.getBoundingClientRect(), w = el.offsetWidth;
  el.style.top = `${window.scrollY + b.bottom + 6}px`; el.style.left = `${Math.max(8, Math.min(window.scrollX + b.left - w / 2, window.scrollX + document.documentElement.clientWidth - w - 8))}px`;
  TP = { el, att: r.att, f, btn };
  el.querySelector('[data-prs-hh]').focus();
}
/* Validasi urutan waktu dalam satu tanggal kerja (P15: lintas tengah malam belum didukung) */
function validate(r, f, val) {
  if (!/^\d{2}:\d{2}$/.test(val)) return 'Format jam HH:MM.';
  if (r.prot) return `Protected Record: ${r.prot}.`;
  if (!canRole() || !HR.inScope(hr(), role(), r.emp, r.date)) return `Role ${HR.roleDef(role()).label} tidak berwenang mengedit presensi langsung. Gunakan Ajukan koreksi.`;
  const v = { ...r.v, [f]: val };
  if (f !== 'in' && !v.in) return 'Isi Jam Masuk terlebih dahulu.';
  if (f === 'be' && !v.bs) return 'Isi Mulai Istirahat terlebih dahulu.';
  const seq = [['in', v.in], ['bs', v.bs], ['be', v.be], ['out', v.out]].filter(x => x[1]);
  for (let k = 1; k < seq.length; k++) if (mins(seq[k][1]) <= mins(seq[k - 1][1])) return `${FL[seq[k][0]]} (${seq[k][1]}) harus setelah ${FL[seq[k - 1][0]]} (${seq[k - 1][1]}). Shift lintas tengah malam belum didukung (P15).`;
  if (r.v[f] === val) return 'Jam tidak berubah.';
  return '';
}
function saveTP() {
  const { el, att, f } = TP, err = el.querySelector('[data-prs-tperr]');
  const val = `${el.querySelector('[data-prs-hh]').value}:${el.querySelector('[data-prs-mm]').value}`;
  const r = findRow(att);
  const fail = (m) => { err.textContent = m; err.hidden = false; };
  if (!r) return fail('Data presensi tidak ditemukan.');
  const msg = validate(r, f, val); if (msg) return fail(msg);
  const sim = load(), by = actor(), at = stamp(), fs = H.ATT ? H.ATT.fstamp() : {};
  sim.ed[att] = { ...(sim.ed[att] || {}), [f]: { v: val, src: 'Edit HRD (Time Picker)', by, at, fts: fs.fts, fseq: fs.fseq, effBefore: r.v[f] || null } };
  sim.log.unshift({ id: 'PRS-SIM-' + String(sim.seq++).padStart(4, '0'), att, emp: r.emp, name: r.name, date: r.date, field: FL[f], before: r.v[f] || '—', after: val, by, at, src: 'Edit HRD (Time Picker)', fts: fs.fts, fseq: fs.fseq, orig: r.orig[f] || null });
  if (!store(sim)) return fail('Gagal menyimpan di browser (simulasi). Jam tidak berubah; input dipertahankan, silakan coba lagi.');
  closeTP();
  H.render(`${FL[f]} ${r.name} ${fmtDate(r.date)} disimpan: ${r.v[f] || '—'} → ${val} (simulasi, tanpa approval tambahan).`);
}

/* ---------- Catatan & Riwayat ---------- */
function noteDlg(att) {
  const r = findRow(att); if (!r) return;
  const edit = canRole() && !r.prot && inData(r.date) && r.date <= HR.TODAY;
  const body = `<p><b>${esc(r.name)}</b> · ${r.emp} · ${longDate(r.date)}</p>${r.sysNote ? `<p class="muted small">Catatan sistem (read-only): ${esc(r.sysNote)}</p>` : ''}
    ${edit ? `<label class="nv05-reason">Catatan HRD (simulasi)<textarea data-prs-notetext rows="3" maxlength="300">${esc(r.note ? r.note.text : '')}</textarea></label><p class="nv05-err" data-prs-noteerr role="alert" hidden></p>` : `<p>${r.note ? esc(r.note.text) + `<span class="nv05-sub">${esc(r.note.by)} · ${esc(r.note.at)}</span>` : 'Belum ada catatan HRD.'}</p>`}`;
  const d = openDlg(dlg('Catatan Presensi', body, `<button type="button" class="btn ghost" data-prs-close>${edit ? 'Batal' : 'Tutup'}</button>${edit ? '<button type="button" class="btn" data-prs-notesave>Simpan</button>' : ''}`, 'prs-small'));
  d.dataset.att = att;
}
function histDlg(att) {
  const r = findRow(att); if (!r) return;
  const h = hr(), sim = load();
  const rows = sim.log.filter(l => l.att === att).map(l => [esc(l.at), esc(l.field), esc(l.before), esc(l.after), esc(l.by), chip(l.src, 'sandbox')]);
  const corr = h.queue.filter(q => q.type === 'Koreksi presensi' && q.payload?.att === att).map(q => [esc(q.created || '—'), 'Jam Masuk/Keluar', esc(`${q.payload.before?.in || '—'} / ${q.payload.before?.out || '—'}`), esc(`${q.payload.after?.in || '—'} / ${q.payload.after?.out || '—'}`), esc(q.stages?.find(s => s.by)?.by || '—'), chip(`Koreksi ${q.id} · ${q.status} (APR-ATT)`, q.status === 'Disetujui' ? 'ready' : q.status === 'Ditolak' ? 'bad' : 'planned')]);
  const all = [...rows, ...corr];
  const body = `<p><b>${esc(r.name)}</b> · Employee ID ${r.emp} · Attendance ID ${r.att} · ${longDate(r.date)}</p>` + (all.length ? H.table(['Waktu (WITA)', 'Data diubah', 'Sebelum', 'Sesudah', 'Oleh', 'Sumber'], all) : '<p class="muted" data-prs-histempty>Belum ada perubahan untuk presensi ini.</p>') + (r.res && H.ATT && r.res.hist.length ? `<h3>Urutan waktu efektif (asli → efektif)</h3>${H.ATT.histTable(r.res)}` : '') + '<p class="muted small">Riwayat bersifat read-only. Edit HRD & Import tercatat otomatis di lapisan simulasi; koreksi melalui approval mengikuti audit existing. Waktu efektif = perubahan final terakhir yang sah.</p>';
  openDlg(dlg('Riwayat Perubahan Presensi', body, '<button type="button" class="btn ghost" data-prs-close>Tutup</button>'));
}

/* ---------- Export ---------- */
const csvCell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
const toCsv = (rows) => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const download = (name, data, mime) => { if (window.HLX && HLX.download) return HLX.download(name, data, mime); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); };
const DU = 'Data Unavailable';
const REPORTS = {
  detail: { label: 'Detail Presensi', group: 'Presensi', cols: ['Attendance ID', 'Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Jabatan', 'Hari dan Tanggal', 'Shift', 'Schedule In', 'Schedule Out', 'Actual In', 'Actual Out', 'Status Kehadiran', 'Mulai Istirahat', 'Selesai Istirahat', 'Durasi Istirahat (menit)', 'Total Jam Kerja (menit)', 'Durasi Keterlambatan (menit)', 'Pulang Lebih Awal', 'Durasi Lembur (menit)', 'Status Lembur', 'Lokasi Presensi', 'Catatan', 'Sumber Presensi'] },
  summary: { label: 'Ringkasan Presensi', group: 'Presensi', cols: ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Persentase Kehadiran', 'Persentase Mangkir', 'Persentase Keterlambatan', 'Jumlah Hari', 'Hari Kerja Efektif', 'Hadir Hari Kerja', 'Hadir Bukan Hari Kerja', 'Day Off', 'Public Holiday', 'Cuti', 'Sakit', 'Izin', 'Unpaid Leave', 'Mangkir', 'Belum Ada Status', 'Missing Clock Out', 'Jumlah Terlambat', 'Durasi Keterlambatan (menit)', 'Total Jam Kerja (menit)', 'Total Durasi Istirahat (menit)', 'Total Lembur Tervalidasi (menit)'] },
  otd: { label: 'Lembur Detail', group: 'Lembur', cols: ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Tanggal', 'Shift', 'Schedule Out', 'Mulai Lembur', 'Selesai Lembur', 'Durasi Lembur (menit)', 'Status Lembur (simulasi NV05)', 'Request Lembur (model)', 'Sumber'] },
  ots: { label: 'Lembur Ringkasan', group: 'Lembur', cols: ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Hari Lembur', 'Total Durasi Tercatat (menit)', 'Disetujui (menit)', 'Menunggu Persetujuan (menit)', 'Ditolak (menit)', 'Request Lembur Disetujui (model, menit)'] }
};
const srcOf = (r) => [r.a.evidence ? 'JAENS Mobile / bukti presensi (sintetis)' : '', Object.values(r.src).some(s => /Import/.test(s.src)) ? 'Manual Import' : '', Object.values(r.src).some(s => /Edit HRD/.test(s.src)) ? 'Edit HRD (simulasi)' : '', r.a.corrected ? `Koreksi ${r.a.corrected.req}` : ''].filter(Boolean).join(' · ') || '—';
function exportData(kind, f, scopeSel) {
  const h = hr(), days = HR2.DAYS.filter(d => d >= f.from && d <= f.to), sim = load();
  const ev = days.length ? events(days[0], days[days.length - 1]) : new Map();
  const ppl = people(h, f).filter(p => !f.q || `${p.id} ${p.name}`.toLowerCase().includes(f.q));
  const rows = [];
  const pick = (r) => !scopeSel || SEL.has(r.att);
  if (kind === 'detail' || kind === 'otd') {
    days.forEach(d => ppl.forEach(p => {
      const r = rowOf(h, p, d, sim, ev);
      if (f.shift && (!r.sch || r.sch.shift !== f.shift)) return;
      if (!pick(r)) return;
      if (kind === 'detail') {
        const e = r.evs.find(x => x.type === 'Presensi Masuk');
        rows.push([r.att, r.emp, r.name, r.bu, r.outlet, HR.pos(p.placement.position)?.name || p.placement.position, longDate(d), r.sch ? r.sch.shift : '', r.sh ? r.sh[0] : '', r.sh ? r.sh[1] : '', r.v.in || '', r.v.out || '', r.cat, r.v.bs || '', r.v.be || '', r.v.in ? r.brk : '', r.v.in && r.v.out ? mins(r.v.out) - mins(r.v.in) - (r.brk || 0) : '', r.late || 0, DU, r.ot || 0, r.ot ? (r.otStatus ? r.otStatus + ' (simulasi)' : 'Belum diajukan') : '', e ? (e.lat === null ? DU : `${e.actual || e.siteName} · ${e.dist} m`) : '', [r.sysNote, r.note ? r.note.text : ''].filter(Boolean).join(' · '), srcOf(r)]);
      } else if (r.ot) {
        const s = r.evs.find(x => x.type === 'Mulai Lembur'), e2 = r.evs.find(x => x.type === 'Selesai Lembur');
        const req = h.queue.filter(q => q.type === 'Lembur' && q.emp === r.emp && (q.payload?.date || q.date) === d).map(q => `${q.id} ${q.status}`).join(', ');
        rows.push([r.emp, r.name, r.bu, r.outlet, d, r.sch ? r.sch.shift : '', r.sh ? r.sh[1] : '', s ? s.time : DU, e2 ? e2.time : DU, r.ot, r.otStatus || 'Belum diajukan', req || '—', 'Presensi (durasi) + Approval Presensi (simulasi)']);
      }
    }));
  } else if (kind === 'summary') {
    summaryRows(h, f).rows.filter(r => !f.q || `${r.emp} ${r.name}`.toLowerCase().includes(f.q)).forEach(r => rows.push([r.emp, r.name, r.bu, r.outlet, pctTxt(r.pctH), 'N/A', pctTxt(r.pctL), r.days, r.hke, r.hk, r.hbk, r.dOff, r.ph, r.cuti, r.sakit, r.izin, r.unpaid, DU, r.belum, r.miss, r.lateN, r.lateMin, r.worked, r.brk, r.otOk]));
  } else {
    ppl.forEach(p => {
      const rs = days.map(d => rowOf(h, p, d, sim, ev)).filter(r => r.ot && (!f.shift || (r.sch && r.sch.shift === f.shift)));
      if (!rs.length) return;
      const s = (st) => rs.filter(r => (r.otStatus || 'Belum diajukan') === st).reduce((a, r) => a + r.ot, 0);
      const model = h.queue.filter(q => q.type === 'Lembur' && q.emp === p.id && q.status === 'Disetujui' && days.includes(q.payload?.date || q.date)).reduce((a, q) => a + (q.payload?.minutes || 0), 0);
      rows.push([p.id, p.name, buName(p), HR.locName(p.placement.location), rs.length, rs.reduce((a, r) => a + r.ot, 0), s('Disetujui'), s('Menunggu Persetujuan'), s('Ditolak'), model]);
    });
  }
  return { rows, days };
}
function exportDlg(kind, scope) {
  const rep = REPORTS[kind], p = H.parseHash().params, f = filtersOf(p);
  const from = f.tab === 'daily' ? f.date : f.from, to = f.tab === 'daily' ? f.date : f.to;
  const fl = [['Business Unit', f.bu ? (BU_().find(b => b[1] === f.bu) || ['Unassigned'])[0] : 'Semua'], ['Outlet', f.outlet ? HR.locName(f.outlet) : 'Semua lokasi'], ['Shift', f.shift || 'Semua shift'], ['Search', f.qRaw || '—'], ['Role', HR.roleDef(role()).label]];
  const body = `<form class="nv03-form prs-expform" data-prs-expform data-kind="${kind}"><p>Jenis laporan: <b data-prs-expkind>${rep.group} · ${rep.label}</b></p>
    <div class="nv03-two"><label>Periode dari<input type="date" name="from" value="${from}"></label><label>Sampai<input type="date" name="to" value="${to}"></label></div>
    <p class="muted small">Filter aktif: ${fl.map(([k, v]) => `${k} <b>${esc(v)}</b>`).join(' · ')}. ${scope === 'sel' ? `<b>Hanya ${SEL.size} baris terpilih.</b>` : ''} Data di luar periode presensi demo (${fmtDate(HR2.DAYS[0])} – ${fmtDate(HR2.DAYS[HR2.DAYS.length - 1])}) tidak diekspor.</p>
    <fieldset class="prs-cols"><legend>Pilih kolom <button type="button" class="btn ghost sm" data-prs-colall>Pilih Semua</button> <button type="button" class="btn ghost sm" data-prs-colnone>Hapus Pilihan</button></legend>${rep.cols.map((c, i) => `<label><input type="checkbox" name="col" value="${i}" checked> ${esc(c)}</label>`).join('')}</fieldset>
    <fieldset class="prs-fmt"><legend>Format</legend><label><input type="radio" name="fmt" value="xlsx" checked> Excel (.xlsx)</label><label><input type="radio" name="fmt" value="csv"> CSV (.csv)</label></fieldset>
    <input type="hidden" name="scope" value="${scope || 'all'}"><p class="nv05-err" data-prs-experr role="alert" hidden></p></form>`;
  openDlg(dlg('Export Presensi', body, '<button type="button" class="btn ghost" data-prs-close>Batal</button><button type="button" class="btn" data-prs-expgo>Download</button>', 'prs-expdlg'));
}
function exportGo(d) {
  const form = d.querySelector('[data-prs-expform]'), kind = form.dataset.kind, rep = REPORTS[kind], err = d.querySelector('[data-prs-experr]');
  const fd = new FormData(form), cols = fd.getAll('col').map(Number);
  const fail = (m) => { err.textContent = m; err.hidden = false; };
  if (!cols.length) return fail('Pilih minimal satu kolom.');
  let from = fd.get('from'), to = fd.get('to'); if (!isDate(from) || !isDate(to)) return fail('Periode tidak valid.'); if (from > to) [from, to] = [to, from];
  const f = { ...filtersOf(H.parseHash().params), from, to };
  const { rows, days } = exportData(kind, f, fd.get('scope') === 'sel');
  if (!days.length) return fail('Data Unavailable: periode di luar data presensi demo. Tidak ada file yang dibuat.');
  const head = cols.map(i => rep.cols[i]), data = [head, ...rows.map(r => cols.map(i => r[i]))];
  const name = `presensi-${kind === 'detail' ? 'detail' : kind === 'summary' ? 'ringkasan' : kind === 'otd' ? 'lembur-detail' : 'lembur-ringkasan'}-${days[0]}_${days[days.length - 1]}`;
  const info = [['Keterangan', 'Nilai'], ['Sumber', 'DATA DEMO / SIMULASI · NP-HAWK-HRD-F2-NV04-001'], ['Laporan', `${rep.group} · ${rep.label}`], ['Periode data', `${days[0]} s/d ${days[days.length - 1]}`], ['Business Unit', f.bu || 'Semua'], ['Outlet', f.outlet ? HR.locName(f.outlet) : 'Semua'], ['Shift', f.shift || 'Semua'], ['Search', f.qRaw || '—'], ['Role / cakupan', HR.roleDef(role()).label], ['Baris', String(rows.length)], ['Catatan', 'Persentase = rumus usulan NB (P06 belum final). Status lembur = simulasi Approval Presensi; potensi lembur tidak sama dengan lembur disetujui/dibayar.']];
  try {
    if (fd.get('fmt') === 'csv') download(name + '.csv', toCsv(data), 'text/csv;charset=utf-8');
    else { if (!window.HLX) return fail('Export Excel tidak tersedia di halaman ini.'); download(name + '.xlsx', HLX.xlsx([{ name: rep.label.slice(0, 31), rows: data, widths: head.map(() => 18) }, { name: 'Info', rows: info, widths: [20, 70] }]), HLX.XLSX_MIME); }
  } catch (e) { return fail('Export gagal dibuat. Tidak ada data yang berubah.'); }
  window.__prsLastExport = { kind, fmt: fd.get('fmt'), head, rows: data.length - 1, name };
  d.close(); H.render(`Export ${rep.label}: ${data.length - 1} baris, ${head.length} kolom (${fd.get('fmt') === 'csv' ? 'CSV' : 'Excel'}, cakupan ${HR.roleDef(role()).label}).`);
}

/* ---------- Import (3 tahap, CSV) ---------- */
const TPL = ['Employee ID', 'Nama Karyawan', 'Tanggal', 'Status Kehadiran', 'Shift', 'Jam Masuk', 'Jam Keluar', 'Mulai Istirahat', 'Selesai Istirahat', 'Catatan'];
function parseCsv(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '', delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let k = 0; k < text.length; k++) {
    const ch = text[k];
    if (q) { if (ch === '"') { if (text[k + 1] === '"') { cell += '"'; k++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[k + 1] === '\n') k++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== '')).map(r => r.map(c => c.trim().replace(/^'/, '')));
}
function validateImport(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { error: 'File kosong.' };
  const head = rows[0].map(x => x.toLowerCase().replace(/[^a-z]/g, ''));
  const ix = Object.fromEntries(TPL.map(c => [c, head.indexOf(c.toLowerCase().replace(/[^a-z]/g, ''))]));
  if (ix['Employee ID'] < 0 || ix.Tanggal < 0 || ix['Jam Masuk'] < 0) return { error: 'Kolom wajib tidak ditemukan. Gunakan File Template (Employee ID, Tanggal, Jam Masuk, ...).' };
  const data = rows.slice(1);
  if (data.length > MAX_ROWS) return { error: `Jumlah record ${data.length} melebihi batas ${MAX_ROWS} (usulan P07).` };
  const h = hr(), sim = load(), seen = new Set();
  const out = data.map((c, k) => {
    const g = (n) => ix[n] >= 0 ? (c[ix[n]] || '').trim() : '';
    const rec = { line: k + 2, emp: g('Employee ID').toUpperCase(), name: g('Nama Karyawan'), date: g('Tanggal'), status: g('Status Kehadiran'), shift: g('Shift'), in: g('Jam Masuk'), out: g('Jam Keluar'), bs: g('Mulai Istirahat'), be: g('Selesai Istirahat'), note: g('Catatan') };
    const set = (st, why) => ({ ...rec, st, why });
    const p = HR.people(h, role()).find(x => x.id === rec.emp);
    if (!p || !HR.inScope(h, role(), p.id, rec.date && isDate(rec.date) ? rec.date : HR.TODAY)) return set('Invalid', 'Employee ID tidak ditemukan / di luar cakupan role');
    if (!isDate(rec.date)) return set('Invalid', 'Format Tanggal harus YYYY-MM-DD');
    if (!inData(rec.date) || rec.date > HR.TODAY) return set('Invalid', 'Tanggal di luar periode data presensi');
    for (const k2 of F) if (rec[k2] && !/^\d{2}:\d{2}$/.test(rec[k2])) return set('Invalid', `${FL[k2]} harus HH:MM`);
    if (!rec.in) return set('Invalid', 'Jam Masuk wajib');
    if (rec.status && !/^hadir$/i.test(rec.status)) return set('Invalid', `Status "${rec.status}" tidak dapat di-import; status Cuti/Sakit/Izin/DO dikelola di submenu asal`);
    const seq = [rec.in, rec.bs, rec.be, rec.out].filter(Boolean); if (rec.be && !rec.bs) return set('Invalid', 'Selesai Istirahat tanpa Mulai Istirahat');
    for (let i = 1; i < seq.length; i++) if (mins(seq[i]) <= mins(seq[i - 1])) return set('Invalid', 'Urutan waktu tidak valid (lintas tengah malam belum didukung)');
    const k3 = rec.emp + '|' + rec.date; if (seen.has(k3)) return set('Duplicate', 'Duplikat di dalam file'); seen.add(k3);
    const r = rowOf(h, p, rec.date, sim, events(rec.date, rec.date));
    if (rec.shift && (!r.sch || r.sch.shift.toLowerCase() !== rec.shift.toLowerCase())) return set('Invalid', `Shift tidak sesuai Jadwal Kerja (${r.sch ? r.sch.shift : 'tanpa jadwal'}); Jadwal tidak diubah`);
    if (r.prot) return set('Protected', r.prot);
    if (r.v.in || r.v.out) return set('Duplicate', 'Presensi sudah ada · tidak di-overwrite');
    return set('Valid', '', r);
  });
  return { rows: out };
}
const IMPORT = { res: null, name: '' };
function importDlg(step = 1) {
  const sim = load();
  if (step === 1) {
    const hist = sim.imports.length ? H.table(['Batch ID', 'Waktu', 'Oleh', 'Berhasil', 'Dilewati', 'Gagal'], sim.imports.slice(0, 5).map(b => [b.id, esc(b.at), esc(b.by), b.ok, b.skip, b.fail])) : '<p class="muted small">Belum ada riwayat Import.</p>';
    const body = `<ol class="prs-steps" aria-label="Tahapan Import"><li class="on">Upload File</li><li>Cek Data</li><li>Hasil Import</li></ol>
      <div class="actions"><button type="button" class="btn ghost sm" data-prs-tpl>Download File Template</button><button type="button" class="btn ghost sm" data-prs-sample>Download File Contoh</button></div>
      <label class="prs-drop">Area Upload File<input type="file" accept=".csv,text/csv" data-prs-file></label>
      <p class="muted small">Format: CSV (.csv, koma atau titik koma), maks ${MAX_ROWS} record & 1 MB (usulan P07). Hanya mengisi presensi yang belum ada (Belum Ada Status); data existing tidak di-overwrite, duplikat dilewati, Cuti/Sakit/Izin & Payroll terkunci = Protected. Shift hanya referensi validasi. Sumber ditandai Manual Import.</p>
      <p class="nv05-err" data-prs-imperr role="alert" hidden></p><p class="muted small" data-prs-impfile hidden></p><h3>Riwayat Import</h3>${hist}`;
    IMPORT.res = null;
    openDlg(dlg('Import Presensi', body, '<button type="button" class="btn ghost" data-prs-close>Batal</button><button type="button" class="btn" data-prs-check disabled>Cek Data</button>', 'prs-impdlg'));
    return;
  }
}
function importCheck(d) {
  const res = IMPORT.res;
  const c = (s) => res.rows.filter(r => r.st === s).length;
  const body = `<ol class="prs-steps"><li>Upload File</li><li class="on">Cek Data</li><li>Hasil Import</li></ol><p>File <b>${esc(IMPORT.name)}</b></p>
    <div class="prs-impsum" data-prs-impsum>${[['Total Records', res.rows.length], ['Valid Records', c('Valid')], ['Duplicate Records', c('Duplicate')], ['Invalid Records', c('Invalid')], ['Protected Records', c('Protected')]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    <div class="prs-scroll prs-prev">${H.table(['Baris', 'Employee ID', 'Tanggal', 'Masuk', 'Keluar', 'Istirahat', 'Status', 'Keterangan'], res.rows.slice(0, 200).map(r => [r.line, esc(r.emp), esc(r.date), esc(r.in || '—'), esc(r.out || '—'), esc(r.bs ? `${r.bs}–${r.be || '?'}` : '—'), chip(r.st, r.st === 'Valid' ? 'ready' : r.st === 'Invalid' ? 'bad' : 'sandbox'), esc(r.why || '—')]))}</div>`;
  d.querySelector('.prs-db').innerHTML = body;
  d.querySelector('.nv05-df').innerHTML = `<button type="button" class="btn ghost" data-prs-impback>Batal / Kembali</button><button type="button" class="btn" data-prs-impgo ${c('Valid') ? '' : 'disabled'}>Import Valid Records (${c('Valid')})</button>`;
}
function importGo(d) {
  const res = IMPORT.res, sim = load(), by = actor(), at = stamp();
  const id = `IMP-PRS-${HR.TODAY.slice(2, 4)}${HR.TODAY.slice(5, 7)}-${String(sim.imports.length + 1).padStart(3, '0')}`;
  let ok = 0; const h = hr();
  res.rows.filter(r => r.st === 'Valid').forEach(r => {
    const p = HR.people(h, role()).find(x => x.id === r.emp), cur = rowOf(h, p, r.date, sim, new Map());
    if (cur.prot || cur.v.in) return;
    const fs = H.ATT ? H.ATT.fstamp() : {};
    const e = {}; F.forEach(k => { if (r[k]) e[k] = { v: r[k], src: `Manual Import ${id}`, by, at, fts: fs.fts, fseq: fs.fseq, effBefore: null }; });
    sim.ed[cur.att] = e;
    if (r.note) sim.notes[cur.att] = { text: r.note, by, at };
    F.forEach(k => { if (r[k]) sim.log.unshift({ id: 'PRS-SIM-' + String(sim.seq++).padStart(4, '0'), att: cur.att, emp: r.emp, name: p.name, date: r.date, field: FL[k], before: '—', after: r[k], by, at, src: `Manual Import ${id}`, fts: fs.fts, fseq: fs.fseq }); });
    ok++;
  });
  const skip = res.rows.filter(r => r.st === 'Duplicate' || r.st === 'Protected').length, fail = res.rows.filter(r => r.st === 'Invalid').length + (res.rows.filter(r => r.st === 'Valid').length - ok);
  sim.imports.unshift({ id, at, by, file: IMPORT.name, ok, skip, fail });
  const err = d.querySelector('[data-prs-imperr]');
  if (!store(sim)) { d.querySelector('.prs-db').insertAdjacentHTML('beforeend', '<p class="nv05-err" role="alert">Gagal menyimpan Import (simulasi). Tidak ada data yang tersimpan.</p>'); return; }
  d.querySelector('.prs-db').innerHTML = `<ol class="prs-steps"><li>Upload File</li><li>Cek Data</li><li class="on">Hasil Import</li></ol>
    <div class="prs-impsum" data-prs-impres>${[['Berhasil', ok], ['Dilewati', skip], ['Gagal', fail], ['Batch ID', id]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    <p>${ok} presensi ditambahkan sebagai <b>Manual Import</b> (simulasi). Data existing, Jadwal Kerja, saldo cuti dan bukti presensi asli tidak berubah. Riwayat tercatat di Riwayat Perubahan dengan Batch ${id}.</p>`;
  d.querySelector('.nv05-df').innerHTML = '<button type="button" class="btn" data-prs-impdone>Selesai</button>';
  d.dataset.msg = `Import ${id}: ${ok} berhasil, ${skip} dilewati, ${fail} gagal (simulasi).`;
  if (err) err.hidden = true;
}
function sampleCsv() {
  const h = hr(), sim = load(), d = HR.TODAY, ppl = HR.people(h, role());
  const rs = ppl.map(p => rowOf(h, p, d, sim, new Map()));
  const empty = rs.filter(r => !r.prot && !r.v.in && r.sch && r.cat === 'Belum Ada Status').slice(0, 3);
  const has = rs.find(r => r.v.in && !r.prot);
  const line = (r, i, o, extra = {}) => [r.emp, r.name, d, 'Hadir', r.sch ? r.sch.shift : '', i, o, extra.bs || '', extra.be || '', extra.note || 'Absen manual (contoh)'];
  const rows = [TPL, ...empty.map((r, k) => line(r, r.sh ? r.sh[0] : '09:00', '', k === 0 ? { bs: '12:00', be: '12:45' } : {}))];
  if (has) rows.push(line(has, '08:00', '', { note: 'Contoh duplikat' }));
  rows.push(['EMP-9999', 'Tidak Dikenal', d, 'Hadir', 'Pagi', '9:00', '', '', '', 'Contoh invalid']);
  return toCsv(rows);
}

/* ---------- interaksi ---------- */
const onPage = () => ['hrd-presence', 'hrd-attendance'].includes(H.parseHash().id) && HR.can(role(), 'people');
const syncSel = () => { const bar = document.querySelector('[data-prs-selbar]'); if (!bar) return; bar.hidden = !SEL.size; bar.querySelector('[data-prs-selcount]').textContent = SEL.size; const all = document.querySelector('[data-prs-all]'); const bx = [...document.querySelectorAll('[data-prs-pick]')]; if (all) all.checked = bx.length > 0 && bx.every(b => b.checked); };
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.matches('[data-prs-pick]')) { t.checked ? SEL.add(t.dataset.prsPick) : SEL.delete(t.dataset.prsPick); syncSel(); return; }
  if (t.matches('[data-prs-all]')) { document.querySelectorAll('[data-prs-pick]').forEach(b => { b.checked = t.checked; t.checked ? SEL.add(b.dataset.prsPick) : SEL.delete(b.dataset.prsPick); }); syncSel(); return; }
  if (t.matches('[data-prs-file]')) {
    const d = t.closest('dialog'), err = d.querySelector('[data-prs-imperr]'), info = d.querySelector('[data-prs-impfile]'), btn = d.querySelector('[data-prs-check]');
    const file = t.files && t.files[0]; err.hidden = true; btn.disabled = true; IMPORT.res = null;
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { err.textContent = 'Format file harus .csv (Excel tidak didukung tanpa library baru; simpan sebagai CSV).'; err.hidden = false; return; }
    if (file.size > MAX_BYTES) { err.textContent = 'Ukuran file melebihi 1 MB.'; err.hidden = false; return; }
    info.hidden = false; info.textContent = `Memeriksa ${file.name}…`;
    const rd = new FileReader();
    rd.onload = () => { const res = validateImport(String(rd.result || '')); if (res.error) { info.hidden = true; err.textContent = res.error; err.hidden = false; return; } IMPORT.res = res; IMPORT.name = file.name; info.textContent = `${file.name} · ${res.rows.length} record siap dicek.`; btn.disabled = false; };
    rd.onerror = () => { info.hidden = true; err.textContent = 'File tidak dapat dibaca.'; err.hidden = false; };
    rd.readAsText(file);
  }
});
document.addEventListener('click', (ev) => {
  const t = ev.target;
  if (TP && !t.closest('[data-prs-tp]') && !t.closest('[data-prs-edit]')) closeTP();
  const c = t.closest('[data-prs-detail],[data-prs-edit],[data-prs-tpcancel],[data-prs-tpsave],[data-prs-close],[data-prs-act],[data-prs-map],[data-prs-note],[data-prs-notesave],[data-prs-hist],[data-prs-export],[data-prs-expgo],[data-prs-colall],[data-prs-colnone],[data-prs-import],[data-prs-tpl],[data-prs-sample],[data-prs-check],[data-prs-impback],[data-prs-impgo],[data-prs-impdone],[data-prs-reset],[data-prs-clear]');
  if (!c) return;
  if (c.matches('[data-prs-close]')) { c.closest('dialog').close(); return; }
  if (c.matches('[data-prs-tpcancel]')) { closeTP(); return; }
  if (c.matches('[data-prs-tpsave]')) { saveTP(); return; }
  if (c.matches('[data-prs-act]')) { const d = c.closest('dialog'), i = +c.dataset.prsAct, r = findRow(d.dataset.att); d.dataset.act = i; d.querySelectorAll('[data-prs-act]').forEach(b => { b.classList.toggle('on', b === c); b.toggleAttribute('aria-current', b === c); }); d.querySelector('[data-prs-acttype]').textContent = ACTS[i][0]; d.querySelector('[data-prs-actbody]').innerHTML = actBody(r, i); return; }
  if (c.matches('[data-prs-map]')) { showMap(c.closest('dialog')); return; }
  if (c.matches('[data-prs-notesave]')) {
    const d = c.closest('dialog'), r = findRow(d.dataset.att), txt = d.querySelector('[data-prs-notetext]').value.trim(), err = d.querySelector('[data-prs-noteerr]');
    if (!r || r.prot || !canRole()) { err.textContent = 'Tidak berwenang / Protected Record.'; err.hidden = false; return; }
    const sim = load(), by = actor(), at = stamp(), before = sim.notes[r.att]?.text || '—';
    if (txt) sim.notes[r.att] = { text: txt, by, at }; else delete sim.notes[r.att];
    sim.log.unshift({ id: 'PRS-SIM-' + String(sim.seq++).padStart(4, '0'), att: r.att, emp: r.emp, name: r.name, date: r.date, field: 'Catatan', before, after: txt || '—', by, at, src: 'Edit HRD (Catatan)' });
    if (!store(sim)) { err.textContent = 'Gagal menyimpan catatan (simulasi). Isian dipertahankan.'; err.hidden = false; return; }
    d.close(); H.render(`Catatan ${r.name} ${fmtDate(r.date)} disimpan (simulasi).`); return;
  }
  if (c.matches('[data-prs-expgo]')) { exportGo(c.closest('dialog')); return; }
  if (c.matches('[data-prs-colall],[data-prs-colnone]')) { c.closest('form').querySelectorAll('[name=col]').forEach(b => { b.checked = c.matches('[data-prs-colall]'); }); return; }
  if (c.matches('[data-prs-tpl]')) { download('template-import-presensi.csv', toCsv([TPL]), 'text/csv;charset=utf-8'); return; }
  if (c.matches('[data-prs-sample]')) { download('contoh-import-presensi.csv', sampleCsv(), 'text/csv;charset=utf-8'); return; }
  if (c.matches('[data-prs-check]')) { if (IMPORT.res) importCheck(c.closest('dialog')); return; }
  if (c.matches('[data-prs-impback]')) { importDlg(1); return; }
  if (c.matches('[data-prs-impgo]')) { importGo(c.closest('dialog')); return; }
  if (c.matches('[data-prs-impdone]')) { const d = c.closest('dialog'), m = d.dataset.msg; d.close(); H.render(m || ''); return; }
  if (!onPage()) return;
  if (c.matches('[data-prs-detail]')) { ev.preventDefault(); closeTP(); detailDlg(c.dataset.prsDetail, c.dataset.act); c.closest('details')?.removeAttribute('open'); return; }
  if (c.matches('[data-prs-edit]')) { ev.preventDefault(); if (TP && TP.btn === c) { closeTP(); return; } openTP(c); return; }
  if (c.matches('[data-prs-note]')) { noteDlg(c.dataset.prsNote); return; }
  if (c.matches('[data-prs-hist]')) { c.closest('details')?.removeAttribute('open'); histDlg(c.dataset.prsHist); return; }
  if (c.matches('[data-prs-export]')) { c.closest('details')?.removeAttribute('open'); exportDlg(c.dataset.prsExport, c.dataset.scope); return; }
  if (c.matches('[data-prs-import]')) { if (canRole()) importDlg(1); return; }
  if (c.matches('[data-prs-clear]')) { SEL = new Set(); document.querySelectorAll('[data-prs-pick]').forEach(b => { b.checked = false; }); syncSel(); return; }
  if (c.matches('[data-prs-reset]')) { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } SEL = new Set(); H.render('Simulasi Presensi direset. Data kembali ke presensi existing.'); }
});
/* Reset filter di tab Ringkasan tetap di Ringkasan */
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action="filter-reset"]'); if (!b || !onPage()) return;
  const { params } = H.parseHash(); if (params.tab !== 'summary') return;
  ev.preventDefault(); ev.stopImmediatePropagation(); H.go(R, { tab: 'summary' });
}, true);
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && TP) { const b = TP.btn; closeTP(); b?.focus(); ev.preventDefault(); }
  if (ev.key === 'Enter' && TP && ev.target.closest('[data-prs-tp]') && ev.target.tagName === 'SELECT') { ev.preventDefault(); saveTP(); }
});
window.addEventListener('hashchange', () => { closeTP(); const d = document.querySelector('[data-prs-dlg]'); if (d && d.open) d.close(); });
H.PRS = { KEY, load, payLock, rowOf: (emp, date) => findRow(`ATT-${date.replace(/-/g, '')}-${emp}`) };
})();
