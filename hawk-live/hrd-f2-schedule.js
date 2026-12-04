/* JAENS ERP · Portal HRD · F2-NV03 Jadwal Kerja Enhancement — DEMO MODE (NP-HAWK-HRD-F2-NV03-001 Revisi v1.1).
   Keputusan PIC Ayu D1–D10 (4 Des 2026) + izin teknis T1 Owner (4 Des 2026), scope v1.1:
   - Tiga metode edit: Individual (Jadwal Harian → klik nama → Detail Jadwal → Ubah Jadwal), Direct Cell (Jadwal Bulanan),
     Bulk (checkbox → Atur Jadwal Kerja → Atur Jadwal Shift). Atur Jadwal Tetap & Penugasan Tambahan memakai aksi model existing.
   - Perubahan per tanggal adalah SIMULASI lapisan UI (D3), disimpan terpisah di localStorage 'hawk.hrd.nv03.sim.v1'.
     Model existing (HR2.scheduleOn, attendance, workdays, hr.queue, Presensi, Cuti, Approval, Payroll, JAENS Mobile) hanya DIBACA.
   - Satu sumber jadwal efektif: eff() = draft (belum disimpan) → override simulasi → jadwal tetap existing.
   - H+1 untuk seluruh edit (D4): tanggal ≤ hari demo (HR.TODAY) read-only; dicek saat pilih, pratinjau dan simpan.
   - Master Shift: 4 shift existing (HR2.SHIFTS); Day Off adalah status, bukan shift (D2).
   - Business Unit: referensi NV01 (6 BU + Unassigned, sama dengan hrd-dashboard.js) (D10). PH per agama: Data Unavailable.
   - Direct save tanpa approval baru (D8). Reason wajib untuk pindah DO & bulk (D9). Bulk menyimpan Valid Records saja (D6). */
(() => {
const H = window.HL;
if (!H || !H.REGISTRY['hrd-schedule'] || typeof HR2 === 'undefined') return;
const { esc, qs } = H;
const ORIG = H.REGISTRY['hrd-schedule'];
const R = 'hrd-schedule';
const hr = () => { const h = HR.ensure(H.state); HR2.ensure(h); return h; };
const role = () => H.prefs.role;
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const KEY = 'hawk.hrd.nv03.sim.v1';
const TODAY = () => HR.TODAY;
const MIN = () => HR2.addDays(HR.TODAY, 1);
const SHIFTS = () => Object.keys(HR2.SHIFTS);
const DO = 'DO';
const PER_DAY = 25, PER_MONTH = 20, MAX_RANGE = 62;
const EDIT_ROLES = ['hrd', 'hrd-ops', 'outlet-spv', 'ops-manager'];
/* Referensi Business Unit NV01 (sama dengan hrd-dashboard.js · Employee by Business Unit). Tanpa master baru. */
const BU = [['Jaens Spa', 'ENT-SPA'], ['Corporate / Office', 'ENT-HQ'], ['Care Estate', null], ['Jaens Academy', null], ['J Fresh Laundry', null], ['Jaens Production', null]];
const buName = (p) => (BU.find(b => b[1] && b[1] === p.placement.entity) || ['Unassigned'])[0];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtDate = (d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const longDate = (d) => `${HR2.DOW[HR2.dow(d)]}, ${fmtDate(d)}`;
const monthLabel = (m) => `${MONTH_LONG[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const monthDays = (m) => { const out = []; let d = m + '-01'; while (d.startsWith(m)) { out.push(d); d = HR2.addDays(d, 1); } return out; };
const addMonth = (m, k) => { const y = +m.slice(0, 4), mo = +m.slice(5) - 1 + k; return `${y + Math.floor(mo / 12)}-${String((mo % 12 + 12) % 12 + 1).padStart(2, '0')}`; };
const MONTHS = () => { const base = HR.TODAY.slice(0, 7); return [-1, 0, 1, 2, 3, 4].map(k => addMonth(base, k)); };
const actor = () => (H.HOOKS.actor ? H.HOOKS.actor() : null) || `${HR.roleDef(role()).label} (demo)`;
const stamp = () => `${HR.TODAY} ${new Date().toTimeString().slice(0, 5)}`;
const key = (emp, date) => `${emp}|${date}`;
const valLabel = (v) => v === DO ? 'Day Off' : v === null || v === undefined ? 'Tanpa jadwal' : `${v} ${HR2.SHIFTS[v].join('–')}`;
const valShort = (v) => v === DO ? 'DO' : v ? v : '—';
const cls = (v) => v === DO ? 'nv03-do' : v ? 'nv03-s-' + v.toLowerCase() : 'nv03-none';

/* ---------- simpanan simulasi (terisolasi dari model) ---------- */
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; return { ov: v.ov || {}, log: v.log || [], seq: v.seq || 1 }; } catch (e) { return { ov: {}, log: [], seq: 1 }; } };
const store = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } };
const DRAFT = new Map();          /* perubahan cell yang belum disimpan: key → nilai baru */
let SEL = new Set(), SELSIG = '';  /* pilihan karyawan untuk Bulk Editing + tanda filter saat dipilih */
let BULK = null;                   /* pratinjau bulk terakhir */

/* ---------- pembaca data existing (read-only) ---------- */
const base = (h, emp, date) => { const sch = HR2.scheduleOn(h, emp, date); return { sch, val: sch ? (HR2.dow(date) === sch.off ? DO : sch.shift) : null }; };
const leaveOf = (h, emp, date) => h.queue.find(q => q.emp === emp && q.payload?.cat && q.status === 'Disetujui' && q.payload.from <= date && q.payload.to >= date && (!q.payload.dates || q.payload.dates.includes(date)));
const phOf = (h, date) => (h.settings?.calendar || []).find(c => c.date === date);
const canEdit = (h, emp) => HR.can(role(), 'people') && EDIT_ROLES.includes(role()) && (!emp || HR.inScope(h, role(), emp));
function info(h, emp, date, sim = load(), draft = true) {
  const b = base(h, emp, date), ov = sim.ov[key(emp, date)], dr = draft && DRAFT.has(key(emp, date)) ? DRAFT.get(key(emp, date)) : undefined;
  const saved = ov ? ov.v : b.val;
  return { emp, date, base: b, ov, saved, draft: dr, val: dr !== undefined ? dr : saved, leave: leaveOf(h, emp, date), ph: phOf(h, date), extras: HR2.extrasOn(h, emp, date), locked: date <= HR.TODAY };
}
const working = (i) => (i.val && i.val !== DO && !i.leave) || i.extras.length > 0;
const overlap = (a, b) => { const m = (t) => { const [x, y] = t.split(':').map(Number); return x * 60 + y; }; const [a1, a2] = HR2.SHIFTS[a].map(m), [b1, b2] = HR2.SHIFTS[b].map(m); return a1 < b2 && b1 < a2; };

/* Validasi satu perubahan. mode: 'single' (individual/cell) atau 'bulk'. */
function check(h, i, nv, mode) {
  if (!canEdit(h, i.emp)) return { st: 'protected', why: 'Di luar kewenangan role / cakupan' };
  if (i.date <= HR.TODAY) return { st: 'protected', why: i.date === HR.TODAY ? 'Jadwal hari ini read-only (H+1)' : 'Jadwal historis read-only (H+1)' };
  if (!i.base.sch) return { st: 'protected', why: 'Tidak ada jadwal tetap pada tanggal ini' };
  if (i.leave) return { st: 'protected', why: `Cuti disetujui (${i.leave.id}) · dikelola di Izin & Cuti` };
  if (mode === 'bulk') {
    if (i.ph) return { st: 'protected', why: `Public Holiday: ${i.ph.name}` };
    if (i.saved === DO) return { st: 'protected', why: i.ov ? 'Day Off terjadwal (hasil pindah DO)' : 'Regular Day Off terjadwal' };
  }
  const clash = i.extras.find(x => nv === DO || overlap(x.shift, nv));
  if (clash) return { st: 'conflict', why: `Bentrok dengan penugasan tambahan ${clash.shift} ${HR2.SHIFTS[clash.shift].join('–')} di ${HR.locName(clash.outlet)}` };
  if (nv === i.val) return { st: 'same', why: 'Tidak berubah' };
  return { st: 'valid', why: '', warn: i.ph ? `Public Holiday ${i.ph.name}: referensi PH tetap; tampil sebagai ${nv === DO ? 'DO (DO pada PH tetap DO)' : 'Shift + PH'}` : '' };
}
/* Menyimpan perubahan ke lapisan simulasi. Validasi ulang saat simpan (H+1, role, konflik). */
function commit(h, changes, reason, kind, mode) {
  const sim = load(), by = actor(), at = stamp(), done = [], skipped = [];
  changes.forEach(({ emp, date, v }) => {
    const i = info(h, emp, date, sim, false), c = check(h, i, v, mode);
    if (c.st !== 'valid') { skipped.push({ emp, date, v, why: c.why }); return; }
    const k = key(emp, date);
    if (v === i.base.val) delete sim.ov[k]; else sim.ov[k] = { v, base: i.base.val, reason: reason || '', by, at, kind };
    sim.log.unshift({ id: 'JDW-SIM-' + String(sim.seq++).padStart(4, '0'), emp, date, before: i.saved, after: v, reason: reason || '', by, at, kind });
    done.push({ emp, date, before: i.saved, v });
  });
  if (done.length && !store(sim)) return { error: 'Gagal menyimpan simulasi di browser. Tidak ada jadwal yang berubah.', done: [], skipped };
  return { done, skipped };
}

/* ---------- daftar karyawan sesuai filter & cakupan ---------- */
function listOf(h, p) {
  const q = (p.q || '').trim().toLowerCase();
  return HR.people(h, role()).filter(x => (!p.outlet || x.placement.location === p.outlet) && (!p.bu || (p.bu === 'unassigned' ? buName(x) === 'Unassigned' : x.placement.entity === p.bu)) && (!q || `${x.id} ${x.name}`.toLowerCase().includes(q)));
}
const sigOf = (p) => JSON.stringify([role(), p.bu || '', p.outlet || '', (p.q || '').trim().toLowerCase()]);

/* ---------- monitoring ---------- */
function doMon(h, emp, days, sim) {
  let target = 0, sched = 0, any = false;
  days.forEach(d => { const i = info(h, emp, d, sim); if (i.base.sch) { any = true; if (i.base.val === DO) target++; } if (i.val === DO) sched++; });
  if (!any) return { unavailable: true };
  const gap = sched - target;
  return { target, sched, gap, status: gap === 0 ? 'Balanced' : gap < 0 ? 'Kurang DO' : 'Lebih DO' };
}
const gapChip = (m) => m.unavailable ? chip('Data Unavailable', 'planned') : chip(`${m.status}${m.gap ? ` (${m.gap > 0 ? '+' : ''}${m.gap})` : ''}`, m.gap === 0 ? 'ready' : m.gap < 0 ? 'bad' : 'sandbox');

/* ---------- tampilan bersama ---------- */
const banner = () => `<div class="nv05-banner nv03-banner" role="note"><span><b>SIMULASI · DEMO MODE</b> · Perubahan jadwal per tanggal (Jadwal Harian, Jadwal Bulanan, Atur Jadwal Shift) hanya berlaku di simulasi Jadwal Kerja (NP-HAWK-HRD-F2-NV03-001 v1.1). Tidak mengubah Presensi, Izin &amp; Cuti, Approval Presensi, Payroll, KPI maupun JAENS Mobile. Batas edit H+1 dari hari demo ${esc(fmtDate(HR.TODAY))}.</span><button type="button" class="btn ghost sm" data-nv03-reset>Reset simulasi jadwal</button></div>`;
const tabsNav = (cur, keep) => `<nav class="tabs nv03-tabs" aria-label="Tampilan jadwal">${[['harian', 'Jadwal Harian'], ['bulanan', 'Jadwal Bulanan'], ['riwayat', 'Riwayat Jadwal']].map(([k, l]) => `<a class="tab${k === cur ? ' on' : ''}" href="#${R}${qs({ ...keep, tab: k })}" ${k === cur ? 'aria-current="page"' : ''} data-nv03-tab="${k}">${l}</a>`).join('')}</nav>`;
function filterForm(h, p, tab) {
  const all = HR.people(h, role());
  const locs = [...HR.OUTLETS, HR.HQ].filter(o => all.some(x => x.placement.location === o.id));
  const buOpts = BU.map(([l, id]) => `<option value="${id || 'na-' + l.replace(/\W+/g, '').toLowerCase()}" ${id && id === p.bu ? 'selected' : ''}${id ? '' : ' disabled'}>${esc(l)}${id ? '' : ' · Data Unavailable'}</option>`).join('') + `<option value="unassigned" ${p.bu === 'unassigned' ? 'selected' : ''}>Unassigned</option>`;
  const when = tab === 'bulanan'
    ? `<label>Periode<select name="month">${MONTHS().map(m => `<option value="${m}" ${m === p.month ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select></label>`
    : `<label>Tanggal<input type="date" name="date" value="${esc(p.date)}"></label>`;
  return `<form id="filters" class="filters nv03-filters" aria-label="Filter jadwal" data-search="1">${when}
    <label>Business Unit<select name="bu"><option value="">Semua Business Unit</option>${buOpts}</select></label>
    <label>Outlet / lokasi<select name="outlet"><option value="">Semua lokasi</option>${locs.map(o => `<option value="${o.id}" ${o.id === p.outlet ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
    <label class="hr-search">Search<input type="search" name="q" value="${esc(p.q || '')}" placeholder="Cari nama / Employee ID" autocomplete="off"></label>
    <input type="hidden" name="tab" value="${tab}"><button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>`;
}
const cellHtml = (i) => {
  const tags = [i.ph ? '<i class="nv03-ph" title="Public Holiday">PH</i>' : '', i.leave ? '<i class="nv03-lv" title="Cuti disetujui">C</i>' : '', i.extras.length ? '<i class="nv03-ex" title="Penugasan tambahan">+</i>' : ''].join('');
  return `<span class="nv03-cell ${cls(i.val)}${i.draft !== undefined ? ' nv03-draft' : ''}${i.ov && i.draft === undefined ? ' nv03-saved' : ''}">${valShort(i.val)}${tags}</span>`;
};
const legend = () => `<div class="nv03-legend" aria-label="Legenda shift">${SHIFTS().map(s => `<span><span class="nv03-cell ${cls(s)}">${s}</span> ${HR2.SHIFTS[s].join('–')}</span>`).join('')}<span><span class="nv03-cell nv03-do">DO</span> Day Off (status)</span><span><i class="nv03-ph">PH</i> Public Holiday</span><span><i class="nv03-lv">C</i> Cuti disetujui</span><span><i class="nv03-ex">+</i> Penugasan tambahan</span><span><span class="nv03-cell nv03-s-pagi nv03-draft">Pagi</span> Belum disimpan</span><span><span class="nv03-cell nv03-s-pagi nv03-saved">Pagi</span> Diubah (simulasi, tersimpan)</span><span class="nv03-lockkey">Abu-abu = hari ini / lampau (read-only)</span></div>`;

/* ---------- Jadwal Harian ---------- */
function harian(h, p) {
  const date = p.date, list = listOf(h, p), sim = load(), sig = sigOf(p);
  if (sig !== SELSIG) { SEL = new Set(); SELSIG = sig; }
  SEL = new Set([...SEL].filter(id => list.some(x => x.id === id)));
  const infos = list.map(x => ({ p: x, i: info(h, x.id, date, sim, false) }));
  const cnt = (f) => infos.filter(f).length;
  const ph = phOf(h, date);
  const summary = H.metrics([['Karyawan (filter)', list.length, 'sesuai cakupan role'], ['Bekerja', `<span data-nv03-sum="work">${cnt(x => working(x.i))}</span>`, 'shift atau penugasan tambahan'], ['Day Off', `<span data-nv03-sum="do">${cnt(x => x.i.val === DO && !x.i.extras.length)}</span>`, 'status DO'], ['Cuti · tanpa jadwal', `${cnt(x => x.i.leave)} · ${cnt(x => !x.i.base.sch)}`, 'cuti disetujui (referensi)']]) + `
    ${ph ? `<p class="nv03-phnote">${chip('Public Holiday', 'info')} ${esc(ph.name)} (${esc(ph.type)}). Pemetaan PH per agama karyawan: <b>Data Unavailable</b>. Karyawan yang dijadwalkan kerja tampil sebagai Shift + PH.</p>` : ''}`;
  const pages = Math.max(1, Math.ceil(list.length / PER_DAY)), pg = Math.min(Math.max(1, +p.page || 1), pages);
  const rows = infos.slice((pg - 1) * PER_DAY, pg * PER_DAY);
  const ed = canEdit(h);
  const keep = { tab: 'harian', date, bu: p.bu, outlet: p.outlet, q: p.q };
  const head = [...(ed ? [`<input type="checkbox" data-nv03-all aria-label="Pilih semua ${list.length} karyawan hasil filter" ${list.length && list.every(x => SEL.has(x.id)) ? 'checked' : ''} ${list.length ? '' : 'disabled'}>`] : []), 'Employee ID', 'Nama', 'Lokasi', 'Jadwal tanggal ini', 'Berlaku sejak', 'Penugasan tambahan', 'Perubahan berikutnya'];
  const body = rows.map(({ p: x, i }) => {
    const next = h.f2.schedules.find(s => s.emp === x.id && s.kind === 'tetap' && s.from > date);
    const v = i.base.sch ? `<span class="nv03-cell ${cls(i.val)}">${valShort(i.val)}</span> ${i.val === DO ? chip('Libur') : HR2.SHIFTS[i.val].join('–')}${i.ph && i.val !== DO ? ' ' + chip('+ PH', 'info') : ''}${i.leave ? ' ' + chip('Cuti ' + i.leave.id, 'planned') : ''}${i.ov ? ' ' + chip('Diubah · simulasi', 'sandbox') : ''}` : '—';
    return [...(ed ? [`<input type="checkbox" data-nv03-pick="${x.id}" aria-label="Pilih ${esc(x.name)}" ${SEL.has(x.id) ? 'checked' : ''}>`] : []), x.id,
      `<button type="button" class="nv03-name" data-nv03-detail="${x.id}" data-date="${date}" aria-haspopup="dialog">${esc(x.name)}</button>`,
      esc(HR.locName(x.placement.location)), v, i.base.sch ? i.base.sch.from : '—',
      i.extras.map(e => `${e.shift} · ${esc(HR.locName(e.outlet))}`).join('<br>') || '—', next ? `${next.shift} mulai ${next.from}` : '—'];
  });
  const selBar = ed ? `<div class="nv03-selbar" data-nv03-selbar><span><b data-nv03-selcount>${SEL.size}</b> karyawan dipilih dari ${list.length} hasil filter · Select All memilih <b>seluruh hasil filter</b> (bukan hanya halaman ini) dalam cakupan role. Pilihan dikosongkan saat filter berubah.</span>
    <span class="nv03-actions"><button type="button" class="btn ghost sm" data-nv03-clear ${SEL.size ? '' : 'disabled'}>Kosongkan</button>${aturMenu()}</span></div>` : `<p class="muted small nv03-ro">Role demo <b>${esc(HR.roleDef(role()).label)}</b> dapat melihat jadwal sesuai cakupan, tanpa akses edit.</p>`;
  const pager = list.length > PER_DAY ? `<div class="nv05-pager nv03-pager"><span>Menampilkan ${(pg - 1) * PER_DAY + 1}–${(pg - 1) * PER_DAY + rows.length} dari ${list.length} karyawan</span><span>Halaman ${pg} dari ${pages} ${pg > 1 ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg - 1 })}" aria-label="Halaman sebelumnya">‹</a>` : ''} ${pg < pages ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg + 1 })}" aria-label="Halaman berikutnya">›</a>` : ''}</span></div>` : '';
  return summary + selBar + `<section class="card nv03-day"><h2>Jadwal ${esc(longDate(date))} · ${list.length} orang${date <= HR.TODAY ? ' · <span class="muted">read-only (H+1)</span>' : ''}</h2>${list.length ? H.table(head, body) + pager : emptyMsg(p)}</section>`;
}
const emptyMsg = (p) => p.bu && p.bu !== 'unassigned' && !HR.ENTITIES.some(e => e.id === p.bu) ? '<p class="muted">Data Unavailable untuk Business Unit ini.</p>' : '<p class="muted">Tidak ada karyawan untuk filter ini.</p>';
const aturMenu = () => `<details class="nv03-atur"><summary class="btn sm">Atur Jadwal Kerja ▾</summary><div class="nv03-menu" role="menu">
  <button type="button" role="menuitem" data-nv03-bulk ${SEL.size ? '' : 'disabled title="Pilih karyawan terlebih dahulu"'}>Atur Jadwal Shift <small>${SEL.size ? `${SEL.size} karyawan terpilih` : 'pilih karyawan dulu'}</small></button>
  <a role="menuitem" href="#${R}${qs({ tab: 'harian', atur: 'tetap', emp: SEL.size === 1 ? [...SEL][0] : undefined })}">Atur Jadwal Tetap <small>perubahan permanen</small></a>
  <a role="menuitem" href="#${R}${qs({ tab: 'harian', atur: 'tambahan', emp: SEL.size === 1 ? [...SEL][0] : undefined })}">Penugasan Tambahan <small>outlet lain</small></a></div></details>`;

/* ---------- Atur Jadwal Tetap & Penugasan Tambahan (aksi model existing) ---------- */
function aturPanel(h, p) {
  if (!canEdit(h)) return '';
  const emps = HR.people(h, role());
  const opts = (cur) => emps.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${x.id} · ${esc(x.name)}</option>`).join('');
  return `<section class="nv03-aturpanel" id="atur" aria-label="Atur Jadwal Kerja"><div class="nv03-aturhead"><h2>Atur Jadwal Kerja</h2><a class="btn ghost sm" href="#${R}${qs({ tab: 'harian', date: p.date !== MIN() ? p.date : undefined })}">Tutup</a></div><div class="grid g2">
    <section class="card${p.atur === 'tetap' ? ' nv03-focus' : ''}" id="atur-tetap"><h2>Atur Jadwal Tetap (perubahan permanen)</h2><form class="workflow-form" data-submit="hr:shift-change" data-nv03-tetap><label>Karyawan<select name="emp">${opts(p.emp)}</select></label><label>Shift baru<select name="shift"><option>Pagi</option><option>Sore</option><option>Kantor</option></select></label><label>Efektif mulai<input type="date" name="from" value="${MIN()}" min="${MIN()}" required></label><button class="btn">Simpan</button></form>
      <div class="nv03-preview" data-nv03-tetap-preview aria-live="polite"></div><p class="muted small">Memakai aksi existing: tanggal efektif minimal H+1, jadwal sebelum tanggal efektif dipertahankan, Regular Day Off tidak berubah. Perubahan satu hari gunakan Jadwal Harian / Bulanan.</p></section>
    <section class="card${p.atur === 'tambahan' ? ' nv03-focus' : ''}" id="atur-tambahan"><h2>Penugasan Tambahan</h2><form class="workflow-form" data-submit="hr:shift-assign" data-nv03-assign><label>Karyawan<select name="emp">${opts(p.emp)}</select></label><label>Tanggal<input type="date" name="date" value="${MIN()}" min="${MIN()}" required></label><label>Shift<select name="shift"><option>Malam</option><option>Pagi</option><option>Sore</option></select></label><label>Outlet<select name="outlet">${HR.OUTLETS.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label><button class="btn">Cek konflik &amp; simpan</button></form>
      <p class="muted small">Memakai aksi existing dengan cek tumpang tindih. Home Outlet tidak berubah. Halaman ini membatasi tanggal minimal H+1 (D4); aturan model existing tidak diubah.</p></section></div></section>`;
}
function tetapPreview(form) {
  const box = form.parentElement.querySelector('[data-nv03-tetap-preview]'); if (!box) return;
  const h = hr(), f = Object.fromEntries(new FormData(form)), p = h.people.find(x => x.id === f.emp);
  const cur = h.f2.schedules.find(s => s.emp === f.emp && s.kind === 'tetap' && !s.to);
  if (!p || !cur) { box.innerHTML = '<p class="muted">Data Unavailable: karyawan belum punya jadwal tetap.</p>'; return; }
  const errs = [];
  if (!f.from || f.from <= HR.TODAY) errs.push('Tanggal efektif minimal H+1.');
  if (cur.shift === f.shift) errs.push(`Shift sudah ${f.shift}.`);
  if (f.from && cur.from >= f.from) errs.push('Sudah ada perubahan jadwal mulai tanggal itu atau sesudahnya.');
  const pola = (s) => `${s} ${HR2.SHIFTS[s].join('–')} · 6 hari kerja · libur ${HR2.DOW[cur.off]}`;
  box.innerHTML = `<h3>Pratinjau</h3>${H.table(['Karyawan', 'Jadwal sebelumnya', 'Jadwal baru', 'Tanggal efektif'], [[`${esc(p.name)}<br><small>${p.id}</small>`, `${pola(cur.shift)}<br><small>sejak ${cur.from}</small>`, pola(f.shift), f.from ? fmtDate(f.from) : '—']])}${errs.length ? `<p class="nv05-err" role="alert">${errs.map(esc).join(' ')}</p>` : '<p class="nv03-ok">Tidak ada konflik. Histori sebelum tanggal efektif dipertahankan.</p>'}`;
}

/* ---------- Jadwal Bulanan ---------- */
function bulanan(h, p) {
  const m = p.month, days = monthDays(m), list = listOf(h, p), sim = load(), ed = canEdit(h);
  const pages = Math.max(1, Math.ceil(list.length / PER_MONTH)), pg = Math.min(Math.max(1, +p.page || 1), pages);
  const rows = list.slice((pg - 1) * PER_MONTH, pg * PER_MONTH);
  const keep = { tab: 'bulanan', month: m, bu: p.bu, outlet: p.outlet, q: p.q };
  const all = list.map(x => days.map(d => info(h, x.id, d, sim)));
  const manpower = days.map((d, k) => all.filter(r => working(r[k])).length);
  const draftHere = [...DRAFT.keys()].filter(k => days.includes(k.split('|')[1]));
  const head = `<tr><th scope="col" class="nv03-stick">Karyawan</th><th scope="col" class="nv03-stick2">Outlet</th>${days.map(d => `<th scope="col" class="${d <= HR.TODAY ? 'nv03-past' : ''}${phOf(h, d) ? ' nv03-phcol' : ''}${HR2.dow(d) === 0 ? ' nv03-sun' : ''}"><span>${+d.slice(8)}</span><small>${HR2.DOW[HR2.dow(d)].slice(0, 3)}</small></th>`).join('')}<th scope="col">DO</th></tr>`;
  const body = rows.map(x => {
    const r = all[list.indexOf(x)], mon = doMon(h, x.id, days, sim);
    return `<tr><th scope="row" class="nv03-stick"><b>${esc(x.name)}</b><small>${x.id}</small></th><td class="nv03-stick2">${esc(HR.locName(x.placement.location))}</td>${r.map(i => {
      const can = ed && !i.locked && canEdit(h, x.id);
      const lbl = `${x.name}, ${longDate(i.date)}: ${valLabel(i.val)}${i.ph ? ', Public Holiday' : ''}${i.leave ? ', cuti' : ''}${i.draft !== undefined ? ', belum disimpan' : ''}`;
      return `<td class="${i.locked ? 'nv03-past' : ''}">${can ? `<button type="button" class="nv03-cbtn" data-nv03-cell="${x.id}|${i.date}" aria-label="${esc(lbl)}">${cellHtml(i)}</button>` : `<span aria-label="${esc(lbl)}">${cellHtml(i)}</span>`}</td>`;
    }).join('')}<td>${mon.unavailable ? 'N/A' : `${mon.sched}/${mon.target}`}</td></tr>`;
  }).join('');
  const foot = `<tr class="nv03-total"><th scope="row" class="nv03-stick">Total Manpower Harian</th><td class="nv03-stick2">${list.length} org</td>${manpower.map((n, k) => `<td data-nv03-mp="${days[k]}">${n}</td>`).join('')}<td></td></tr>`;
  const grid = list.length ? `<div class="nv03-gridwrap" tabindex="0" role="region" aria-label="Kalender jadwal bulanan ${monthLabel(m)}, dapat digulir"><table class="nv03-grid"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>` : emptyMsg(p);
  const pager = list.length > PER_MONTH ? `<div class="nv05-pager nv03-pager"><span>Baris ${(pg - 1) * PER_MONTH + 1}–${(pg - 1) * PER_MONTH + rows.length} dari ${list.length} karyawan · Total Manpower & monitoring menghitung seluruh hasil filter</span><span>Halaman ${pg} dari ${pages} ${pg > 1 ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg - 1 })}" aria-label="Halaman sebelumnya">‹</a>` : ''} ${pg < pages ? `<a class="btn ghost sm" href="#${R}${qs({ ...keep, page: pg + 1 })}" aria-label="Halaman berikutnya">›</a>` : ''}</span></div>` : '';
  const bar = DRAFT.size ? `<div class="nv03-savebar" data-nv03-savebar role="status"><span><b data-nv03-draftcount>${DRAFT.size}</b> perubahan belum disimpan${draftHere.length !== DRAFT.size ? ` (${draftHere.length} di periode ini)` : ''} · pratinjau, belum tersimpan</span><span class="nv03-actions"><button type="button" class="btn ghost sm" data-nv03-cancel>Batal Perubahan</button><button type="button" class="btn sm" data-nv03-save>Simpan Jadwal</button></span></div>` : '';
  return bar + legend() + `<section class="card nv03-month"><h2>Jadwal Bulanan · ${monthLabel(m)} · ${list.length} orang${ed ? '' : ' · lihat saja'}</h2>${grid}${pager}</section>` + monitors(h, list, days, all, sim);
}
function monitors(h, list, days, all, sim) {
  const mons = list.map(x => ({ x, m: doMon(h, x.id, days, sim) }));
  const c = (s) => mons.filter(o => !o.m.unavailable && o.m.status === s).length, na = mons.filter(o => o.m.unavailable).length;
  const off = mons.filter(o => o.m.unavailable || o.m.gap !== 0);
  const doCard = `<section class="card nv03-mon" data-nv03-domon><h2>Day Off Monitoring</h2><div class="nv03-monk"><span>${chip('Balanced', 'ready')} <b data-nv03-do="Balanced">${c('Balanced')}</b></span><span>${chip('Kurang DO', 'bad')} <b data-nv03-do="Kurang DO">${c('Kurang DO')}</b></span><span>${chip('Lebih DO', 'sandbox')} <b data-nv03-do="Lebih DO">${c('Lebih DO')}</b></span><span>${chip('Data Unavailable', 'planned')} <b>${na}</b></span></div>
    <p class="muted small">Target DO = jumlah Regular Day Off karyawan dalam bulan ini (4 atau 5). Gap = Scheduled DO − Target DO. Termasuk perubahan belum disimpan (pratinjau). Monitoring bersifat informatif dan tidak memblokir penyimpanan. Jadwal kosong tidak dihitung DO; DO pada PH tetap DO.</p>
    ${off.length ? H.table(['Karyawan', 'Target DO', 'Scheduled DO', 'Gap', 'Status'], off.slice(0, 12).map(o => [`${esc(o.x.name)}<br><small>${o.x.id}</small>`, o.m.unavailable ? '—' : o.m.target, o.m.unavailable ? '—' : o.m.sched, o.m.unavailable ? '—' : (o.m.gap > 0 ? '+' : '') + o.m.gap, gapChip(o.m)])) + (off.length > 12 ? `<p class="muted small">12 dari ${off.length} karyawan tidak seimbang ditampilkan.</p>` : '') : '<p class="nv03-ok">Semua karyawan Balanced.</p>'}</section>`;
  const phDays = days.map((d, k) => ({ d, k, ph: phOf(h, d) })).filter(o => o.ph);
  const phCard = `<section class="card nv03-mon" data-nv03-phmon><h2>Public Holiday Monitoring</h2>${phDays.length ? H.table(['Tanggal', 'Public Holiday', 'Shift + PH (dijadwalkan kerja)', 'DO pada PH', 'Cuti', 'Pemetaan per agama'], phDays.map(o => {
    const col = all.map(r => r[o.k]);
    return [fmtDate(o.d), `${esc(o.ph.name)}<br><small>${esc(o.ph.type)}</small>`, `<b data-nv03-phwork="${o.d}">${col.filter(i => i.val && i.val !== DO && !i.leave).length}</b>`, col.filter(i => i.val === DO).length, col.filter(i => i.leave).length, chip('Data Unavailable', 'planned')];
  })) : '<p class="muted">Tidak ada Public Holiday pada periode ini di kalender perusahaan.</p>'}
    <p class="muted small">Sumber: kalender perusahaan existing. Referensi PH tidak hilang saat shift diubah. PH Terjadwal Kerja bukan realisasi pembayaran Payroll; formula PH tidak berubah. Pemetaan PH per agama karyawan belum tersedia sehingga tidak diasumsikan berlaku untuk semua karyawan.</p></section>`;
  return `<div class="grid g2 nv03-mons">${doCard}${phCard}</div>`;
}

/* ---------- Riwayat Jadwal (read-only) ---------- */
function riwayat(h, p) {
  const sim = load(), inScope = new Set(listOf(h, p).map(x => x.id));
  const name = (id) => h.people.find(x => x.id === id)?.name || id;
  const simRows = sim.log.filter(l => inScope.has(l.emp)).map(l => ({ at: l.at, emp: l.emp, date: l.date, before: valLabel(l.before), after: valLabel(l.after), eff: l.date, by: l.by, reason: l.reason || '—', src: chip(KIND[l.kind] || 'Simulasi', 'sandbox') }));
  const audRows = (h.audit || []).filter(a => a.object === 'Jadwal' && inScope.has(a.ref)).map(a => ({ at: a.at, emp: a.ref, date: a.effective || '—', before: a.before || '—', after: a.after || '—', eff: a.effective || '—', by: a.by, reason: '—', src: chip(a.action, 'info') }));
  const rows = [...simRows, ...audRows].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return `<section class="card"><h2>Riwayat Jadwal · ${rows.length} catatan</h2>${H.table(['Waktu perubahan', 'Employee ID', 'Nama', 'Tanggal jadwal', 'Jadwal sebelumnya', 'Jadwal baru', 'Tanggal efektif', 'Changed By', 'Reason', 'Sumber'], rows.slice(0, 200).map(r => [esc(r.at), r.emp, esc(name(r.emp)), r.date === '—' ? '—' : fmtDate(r.date), esc(r.before), esc(r.after), r.eff === '—' ? '—' : fmtDate(r.eff), esc(r.by), esc(r.reason), r.src]))}
    <p class="muted small">Read-only. Sumber: log simulasi Jadwal Kerja (browser ini) dan audit log demo existing (Atur Jadwal Tetap, Penugasan Tambahan). Audit log aktual backend belum tersedia (dependency) dan tidak diklaim berjalan.</p></section>`;
}
const KIND = { individual: 'Edit individual', cell: 'Edit cell', 'do-move': 'Pindah DO', bulk: 'Atur Jadwal Shift' };

/* ---------- halaman ---------- */
function page(params) {
  if (!HR.can(role(), 'people')) return ORIG(params);
  const h = hr();
  const tab = ['harian', 'bulanan', 'riwayat'].includes(params.tab) ? params.tab : 'harian';
  const p = { ...params, date: /^\d{4}-\d{2}-\d{2}$/.test(params.date || '') ? params.date : MIN(), month: MONTHS().includes(params.month) ? params.month : MIN().slice(0, 7) };
  const keep = { bu: p.bu, outlet: p.outlet, q: p.q };
  const body = tab === 'bulanan' ? bulanan(h, p) : tab === 'riwayat' ? riwayat(h, p) : harian(h, p);
  return banner() + tabsNav(tab, keep) + filterForm(h, p, tab) + (tab === 'harian' && (p.atur || p.emp) ? aturPanel(h, p) : '') + body;
}
page.title = () => 'Jadwal Kerja';
page.code = () => 'F2-NV03';
page.purpose = () => 'Jadwal Harian, Jadwal Bulanan dan Atur Jadwal Kerja: edit individual, edit cell dan pengaturan massal dengan batas H+1 (simulasi).';
H.REGISTRY[R] = page;

/* ---------- dialog ---------- */
function openDlg(html) {
  document.querySelector('[data-nv03-dlg]')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  const d = document.querySelector('[data-nv03-dlg]');
  d.addEventListener('close', () => d.remove());
  d.showModal(); (d.querySelector('[autofocus]') || d.querySelector('[data-nv03-close]'))?.focus();
  return d;
}
const dlg = (title, body, foot, extra = '') => `<dialog class="pk-dialog nv03-dlg ${extra}" data-nv03-dlg aria-labelledby="nv03-dt"><div class="nv05-dh"><h2 id="nv03-dt">${title}</h2><button type="button" class="btn ghost sm" data-nv03-close aria-label="Tutup">✕</button></div><div class="nv03-db">${body}</div><div class="nv05-df">${foot}</div></dialog>`;
const shiftOpts = (cur, withDo = true) => SHIFTS().map(s => `<option value="${s}" ${s === cur ? 'selected' : ''}>${s} (${HR2.SHIFTS[s].join('–')})</option>`).join('') + (withDo ? `<option value="DO" ${cur === DO ? 'selected' : ''}>Day Off (DO)</option>` : '');
const refLine = (i) => [i.ph ? `${chip('Public Holiday', 'info')} ${esc(i.ph.name)} · pemetaan per agama: Data Unavailable` : '', i.leave ? `${chip('Cuti disetujui', 'planned')} ${esc(i.leave.id)} (${esc(i.leave.payload.from)} s/d ${esc(i.leave.payload.to)}) · tidak dapat diubah lewat Jadwal` : ''].filter(Boolean).join('<br>') || '—';

function detailDlg(emp, date) {
  const h = hr(), x = HR.people(h, role()).find(y => y.id === emp); if (!x) return;
  const i = info(h, emp, date, load(), false), next = h.f2.schedules.find(s => s.emp === emp && s.kind === 'tetap' && s.from > date);
  const sim = load(), hist = [...sim.log.filter(l => l.emp === emp).map(l => `${esc(l.at)} · ${fmtDate(l.date)}: ${esc(valLabel(l.before))} → ${esc(valLabel(l.after))} · ${esc(l.by)}${l.reason ? ' · ' + esc(l.reason) : ''} ${chip('simulasi', 'sandbox')}`), ...(h.audit || []).filter(a => a.object === 'Jadwal' && a.ref === emp).map(a => `${esc(a.at)} · ${esc(a.action)}: ${esc(a.before || '—')} → ${esc(a.after || '—')} · ${esc(a.by)}`)];
  const kv = [['Nama karyawan', esc(x.name)], ['Employee ID', x.id], ['Business Unit', esc(buName(x))], ['Outlet', esc(HR.locName(x.placement.location))], ['Position', esc(HR.pos(x.placement.position).name)],
    ['Jenis Jadwal', i.base.sch ? `Jadwal Tetap${i.ov ? ' + perubahan per tanggal (simulasi)' : ''}` : 'Data Unavailable'], ['Tanggal jadwal', longDate(date)], ['Shift saat ini', `<span class="nv03-cell ${cls(i.val)}">${valShort(i.val)}</span> ${esc(valLabel(i.val))}`],
    ['Jam kerja', i.val && i.val !== DO ? HR2.SHIFTS[i.val].join('–') + ' WITA' : '—'], ['Regular Day Off', i.base.sch ? HR2.DOW[i.base.sch.off] : 'Data Unavailable'], ['Tanggal efektif', i.base.sch ? fmtDate(i.base.sch.from) : '—'],
    ['Penugasan tambahan', i.extras.map(e => `${e.shift} ${HR2.SHIFTS[e.shift].join('–')} · ${esc(HR.locName(e.outlet))}`).join('<br>') || '—'], ['Perubahan jadwal berikutnya', next ? `${next.shift} mulai ${fmtDate(next.from)}` : '—'], ['Referensi PH dan cuti', refLine(i)]];
  const ed = canEdit(h, emp), lockedMsg = i.locked ? '<p class="muted small" data-nv03-locked>Tanggal ini hari ini / lampau: read-only (batas edit H+1).</p>' : '';
  const body = `<dl class="nv03-kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><h3>Riwayat perubahan</h3>${hist.length ? `<ul class="nv03-hist">${hist.slice(0, 8).map(l => `<li>${l}</li>`).join('')}</ul>` : '<p class="muted">Belum ada perubahan.</p>'}${lockedMsg}`;
  const d = openDlg(dlg('Detail Jadwal', body, `<button type="button" class="btn ghost" data-nv03-close>Tutup</button>${ed ? `<button type="button" class="btn" data-nv03-edit ${i.locked || !i.base.sch ? 'disabled' : ''}>Ubah Jadwal</button>` : ''}`, 'nv03-detail'));
  d.dataset.emp = emp; d.dataset.date = date;
}
function editDlg(emp, date) {
  const h = hr(), x = h.people.find(y => y.id === emp), i = info(h, emp, date, load(), false);
  const body = `<form class="nv03-form" data-nv03-editform><label>Nama Karyawan<input value="${esc(x.name)} · ${emp}" readonly></label><label>Tanggal Jadwal<input value="${esc(longDate(date))}" readonly></label><label>Jadwal Saat Ini<input value="${esc(valLabel(i.val))}" readonly></label>
    <label>Shift Baru<select name="v" data-nv03-newv autofocus>${shiftOpts(i.val === DO ? 'Pagi' : i.val)}</select></label><div class="nv03-two"><label>Jam Masuk Baru<input data-nv03-in readonly></label><label>Jam Pulang Baru<input data-nv03-out readonly></label></div>
    <div class="nv03-conflict" data-nv03-conf aria-live="polite"></div><label>Reason <small data-nv03-rq>(opsional)</small><textarea name="reason" rows="2" placeholder="Alasan perubahan"></textarea></label>
    <p class="muted small">Perubahan tanggal ini tidak mengubah Jadwal Tetap atau Regular Day Off permanen. Untuk perubahan permanen gunakan Atur Jadwal Tetap.</p><p class="nv05-err" data-nv03-err role="alert" hidden></p></form>`;
  const d = openDlg(dlg('Ubah Jadwal', body, `<button type="button" class="btn ghost" data-nv03-close>Batal</button><button type="button" class="btn" data-nv03-editsave>Simpan</button>`, 'nv03-edit'));
  d.dataset.emp = emp; d.dataset.date = date; refreshEdit(d);
}
function refreshEdit(d) {
  const h = hr(), i = info(h, d.dataset.emp, d.dataset.date, load(), !!d.dataset.cell), v = d.querySelector('[data-nv03-newv]').value;
  const c = check(h, i, v, 'single'), doMove = (v === DO) !== (i.val === DO);
  d.querySelector('[data-nv03-in]').value = v === DO ? '—' : HR2.SHIFTS[v][0];
  d.querySelector('[data-nv03-out]').value = v === DO ? '—' : HR2.SHIFTS[v][1];
  const rq = d.querySelector('[data-nv03-rq]'); if (rq) rq.textContent = doMove && !d.dataset.cell ? '(wajib · pindah Day Off)' : '(opsional)';
  d.querySelector('[data-nv03-conf]').innerHTML = `<b>Informasi konflik:</b> ${c.st === 'valid' ? `<span class="nv03-ok">Tidak ada konflik</span>${c.warn ? '<br>' + chip('PH', 'info') + ' ' + esc(c.warn) : ''}` : c.st === 'same' ? '<span class="muted">Sama dengan jadwal saat ini</span>' : `<span class="nv05-red">${esc(c.why)}</span>`}${i.extras.length && c.st === 'valid' ? `<br>Penugasan tambahan tetap: ${i.extras.map(e => e.shift + ' ' + esc(HR.locName(e.outlet))).join(', ')}` : ''}`;
  return { i, c, v, doMove };
}
function cellDlg(emp, date) {
  const h = hr(), x = h.people.find(y => y.id === emp), i = info(h, emp, date);
  const body = `<p><b>${esc(x.name)}</b> · ${emp}<br>${esc(longDate(date))}</p><p>Shift saat ini: <span class="nv03-cell ${cls(i.saved)}">${valShort(i.saved)}</span> ${esc(valLabel(i.saved))}${i.draft !== undefined ? `<br>Belum disimpan: <span class="nv03-cell ${cls(i.draft)} nv03-draft">${valShort(i.draft)}</span>` : ''}</p>
    <div class="nv03-picks" role="radiogroup" aria-label="Pilih shift baru">${[...SHIFTS(), DO].map(s => `<label class="nv03-pick"><input type="radio" name="v" value="${s}" ${s === i.val ? 'checked' : ''} data-nv03-newv-r><span class="nv03-cell ${cls(s)}">${valShort(s)}</span><small>${s === DO ? 'Day Off' : HR2.SHIFTS[s].join('–')}</small></label>`).join('')}<select data-nv03-newv hidden>${shiftOpts(i.val)}</select></div>
    <div class="nv03-two"><label>Jam masuk<input data-nv03-in readonly></label><label>Jam pulang<input data-nv03-out readonly></label></div>
    <p>Referensi: ${refLine(i)}</p><div class="nv03-conflict" data-nv03-conf aria-live="polite"></div><p class="nv05-err" data-nv03-err role="alert" hidden></p>`;
  const d = openDlg(dlg('Pilih Shift', body, `<button type="button" class="btn ghost" data-nv03-close>Batal</button>${i.draft !== undefined ? '<button type="button" class="btn ghost" data-nv03-undo>Kembalikan</button>' : ''}<button type="button" class="btn" data-nv03-apply>Terapkan</button>`, 'nv03-celldlg'));
  d.dataset.emp = emp; d.dataset.date = date; d.dataset.cell = '1'; refreshEdit(d);
}
function saveDlg() {
  const h = hr(), sim = load();
  const ch = [...DRAFT.entries()].map(([k, v]) => { const [emp, date] = k.split('|'); const i = info(h, emp, date, sim, false); return { emp, date, v, i, c: check(h, i, v, 'single') }; }).sort((a, b) => a.emp.localeCompare(b.emp) || a.date.localeCompare(b.date));
  const doMove = ch.some(o => (o.v === DO) !== (o.i.saved === DO));
  const ok = ch.filter(o => o.c.st === 'valid'), bad = ch.filter(o => o.c.st !== 'valid' && o.c.st !== 'same');
  const months = [...new Set(ch.map(o => o.date.slice(0, 7)))];
  const warn = [];
  [...new Set(ch.map(o => o.emp))].forEach(emp => months.forEach(m => { const mo = doMon(h, emp, monthDays(m), sim); if (!mo.unavailable && mo.gap !== 0) warn.push(`${h.people.find(y => y.id === emp)?.name || emp} · ${monthLabel(m)}: ${mo.status} (Scheduled ${mo.sched} / Target ${mo.target})`); }));
  const body = `<p>${ch.length} perubahan · <b>${ok.length} siap disimpan</b>${bad.length ? ` · <span class="nv05-red">${bad.length} tidak dapat disimpan</span>` : ''}.</p>${H.table(['Karyawan', 'Tanggal', 'Sebelum', 'Sesudah', 'Validasi'], ch.map(o => [`${esc(h.people.find(y => y.id === o.emp)?.name || o.emp)}<br><small>${o.emp}</small>`, fmtDate(o.date), `<span class="nv03-cell ${cls(o.i.saved)}">${valShort(o.i.saved)}</span>`, `<span class="nv03-cell ${cls(o.v)}">${valShort(o.v)}</span>`, o.c.st === 'valid' ? chip('Valid', 'ready') + (o.c.warn ? '<br><small>' + esc(o.c.warn) + '</small>' : '') : o.c.st === 'same' ? chip('Tidak berubah') : chip(o.c.why, o.c.st === 'conflict' ? 'bad' : 'sandbox')]))}
    ${warn.length ? `<div class="nv03-warnbox" data-nv03-dowarn><b>Peringatan Day Off Monitoring (tidak memblokir):</b><ul>${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    <label>Reason <small>${doMove ? '(wajib · ada pemindahan Day Off)' : '(opsional)'}</small><textarea data-nv03-reason rows="2" placeholder="Alasan perubahan"></textarea></label><p class="nv05-err" data-nv03-err role="alert" hidden></p>`;
  const d = openDlg(dlg('Simpan Jadwal', body, `<button type="button" class="btn ghost" data-nv03-close>Kembali</button><button type="button" class="btn" data-nv03-commit ${ok.length ? '' : 'disabled'}>Simpan ${ok.length} perubahan</button>`, 'nv03-savedlg'));
  d.dataset.domove = doMove ? '1' : '';
}

/* ---------- Bulk: Atur Jadwal Shift ---------- */
function bulkDlg() {
  const h = hr(), emps = [...SEL].map(id => h.people.find(x => x.id === id)).filter(Boolean).map(x => ({ ...x, placement: HR.placementOn(h, x.id) }));
  const bus = [...new Set(emps.map(buName))], outs = [...new Set(emps.map(x => HR.locName(x.placement.location)))];
  const body = `<form class="nv03-form" data-nv03-bulkform><p><b data-nv03-bulkn>${emps.length} karyawan terpilih</b>: ${emps.slice(0, 8).map(x => esc(x.name)).join(', ')}${emps.length > 8 ? ` dan ${emps.length - 8} lainnya` : ''}</p>
    <div class="nv03-two"><label>Business Unit<input value="${esc(bus.join(', '))}" readonly></label><label>Outlet<input value="${esc(outs.join(', '))}" readonly></label></div>
    <div class="nv03-two"><label>Mulai Tanggal<input type="date" name="from" value="${MIN()}" min="${MIN()}" required></label><label>Sampai Tanggal<input type="date" name="to" value="${HR2.addDays(MIN(), 6)}" min="${MIN()}" required></label></div>
    <div class="nv03-two"><label>Shift Baru<select name="v">${shiftOpts('Pagi', false)}</select></label><label>Jam Kerja<input data-nv03-jam readonly value="${HR2.SHIFTS.Pagi.join('–')}"></label></div>
    <label>Reason <small>(wajib)</small><textarea name="reason" rows="2" placeholder="Alasan pengaturan massal"></textarea></label><p class="nv05-err" data-nv03-err role="alert" hidden></p><div data-nv03-bulkprev aria-live="polite"></div></form>`;
  BULK = null;
  openDlg(dlg('Atur Jadwal Shift', body, `<button type="button" class="btn ghost" data-nv03-close>Batal</button><button type="button" class="btn ghost" data-nv03-bulkpreview>Preview</button><button type="button" class="btn" data-nv03-bulksave disabled>Simpan Jadwal</button>`, 'nv03-bulkdlg'));
}
function bulkPreview(d) {
  const h = hr(), f = Object.fromEntries(new FormData(d.querySelector('[data-nv03-bulkform]'))), err = d.querySelector('[data-nv03-err]');
  const fail = (m) => { err.textContent = m; err.hidden = false; d.querySelector('[data-nv03-bulksave]').disabled = true; d.querySelector('[data-nv03-bulkprev]').innerHTML = ''; BULK = null; };
  err.hidden = true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(f.to || '')) return fail('Isi Mulai Tanggal dan Sampai Tanggal.');
  if (f.from <= HR.TODAY) return fail(`Mulai Tanggal minimal H+1 (${fmtDate(MIN())}). Jadwal hari ini dan tanggal lampau read-only.`);
  if (f.to < f.from) return fail('Sampai Tanggal tidak boleh sebelum Mulai Tanggal.');
  const days = []; for (let x = f.from; x <= f.to; x = HR2.addDays(x, 1)) { days.push(x); if (days.length > MAX_RANGE) return fail(`Rentang maksimal ${MAX_RANGE} hari.`); }
  if ((f.reason || '').trim().length < 5) return fail('Reason wajib diisi untuk Bulk Editing (minimal 5 karakter).');
  const sim = load(), recs = [];
  [...SEL].forEach(emp => days.forEach(date => { const i = info(h, emp, date, sim, false); recs.push({ emp, date, i, c: check(h, i, f.v, 'bulk') }); }));
  const by = (s) => recs.filter(r => r.c.st === s);
  const valid = by('valid'), conf = by('conflict'), prot = by('protected'), same = by('same');
  BULK = { v: f.v, reason: f.reason.trim(), valid: valid.map(r => ({ emp: r.emp, date: r.date, v: f.v })), from: f.from, to: f.to };
  const name = (id) => h.people.find(x => x.id === id)?.name || id;
  const sample = [...conf, ...prot, ...valid].slice(0, 40);
  d.querySelector('[data-nv03-bulkprev]').innerHTML = `<h3>Preview perubahan</h3><div class="nv03-monk nv03-bulksum"><span>Karyawan <b>${SEL.size}</b></span><span>Rentang <b>${fmtDate(f.from)} – ${fmtDate(f.to)}</b></span><span>Shift baru <b>${esc(f.v)}</b></span><span>Total record <b data-nv03-total>${recs.length}</b></span><span>${chip('Valid Records', 'ready')} <b data-nv03-valid>${valid.length}</b></span><span>${chip('Conflict Records', 'bad')} <b data-nv03-conflict>${conf.length}</b></span><span>${chip('Protected Records', 'sandbox')} <b data-nv03-protected>${prot.length}</b></span><span>Tidak berubah <b>${same.length}</b></span></div>
    ${H.table(['Karyawan', 'Tanggal', 'Jadwal sebelumnya', 'Jadwal baru', 'Status', 'Alasan'], sample.map(r => [`${esc(name(r.emp))}<br><small>${r.emp}</small>`, fmtDate(r.date), esc(valLabel(r.i.saved)), r.c.st === 'valid' ? esc(valLabel(f.v)) : '<span class="muted">tidak diubah</span>', r.c.st === 'valid' ? chip('Valid', 'ready') : r.c.st === 'conflict' ? chip('Conflict', 'bad') : chip('Protected', 'sandbox'), esc(r.c.why || r.c.warn || '—')]))}
    ${recs.length - same.length > 40 ? `<p class="muted small">40 dari ${recs.length - same.length} record ditampilkan (Conflict & Protected lebih dulu).</p>` : ''}<p class="muted small">Hanya <b>${valid.length} Valid Records</b> yang akan disimpan. Conflict & Protected Records tidak diubah (DO, PH, cuti, histori dan penugasan tambahan tidak ditimpa).</p>`;
  const btn = d.querySelector('[data-nv03-bulksave]'); btn.disabled = !valid.length; btn.textContent = `Simpan ${valid.length} Valid Records`;
}

/* ---------- konfirmasi perubahan belum disimpan ---------- */
let pendingNav = null;
function guardDlg(cont) {
  pendingNav = cont;
  openDlg(dlg('Perubahan belum disimpan', `<p>Ada <b>${DRAFT.size}</b> perubahan jadwal yang belum disimpan. Perubahan tidak akan dihapus tanpa persetujuan Anda.</p>`, `<button type="button" class="btn ghost" data-nv03-close autofocus>Kembali ke jadwal</button><button type="button" class="btn ghost nv05-rej" data-nv03-discard>Buang perubahan &amp; lanjut</button>`, 'nv03-guard'));
}
const onPage = () => H.parseHash().id === R;
document.addEventListener('click', (ev) => {
  if (!DRAFT.size || !onPage()) return;
  const a = ev.target.closest('a[href^="#"]'); if (!a || a.closest('[data-nv03-dlg]')) return;
  const target = a.getAttribute('href'), cur = H.parseHash(), nxt = target.slice(1).split('?')[0];
  const sp = new URLSearchParams(target.split('?')[1] || '');
  if (nxt === R && sp.get('tab') === 'bulanan' && (sp.get('month') || '') === (cur.params.month || '') && (sp.get('bu') || '') === (cur.params.bu || '') && (sp.get('outlet') || '') === (cur.params.outlet || '')) return; /* halaman grid lain, periode sama */
  ev.preventDefault(); ev.stopImmediatePropagation();
  guardDlg(() => { location.hash = target; });
}, true);
document.addEventListener('change', (ev) => {
  if (!DRAFT.size || !onPage()) return;
  const t = ev.target; if (!t.closest('#filters') || !['month', 'bu', 'outlet', 'date'].includes(t.name)) return;
  ev.stopImmediatePropagation();
  const data = Object.fromEntries(new FormData(t.closest('#filters')));
  if (t.tagName === 'SELECT') [...t.options].forEach(o => { o.selected = o.defaultSelected; }); else t.value = t.defaultValue;
  guardDlg(() => H.go(R, data));
}, true);
window.addEventListener('beforeunload', (e) => { if (DRAFT.size) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- H+1 untuk Penugasan Tambahan di halaman ini (model existing tidak diubah) ---------- */
document.addEventListener('submit', (ev) => {
  const f = ev.target; if (!onPage() || !f.matches('[data-nv03-assign]')) return;
  const d = new FormData(f).get('date');
  if (d && d <= HR.TODAY) { ev.preventDefault(); ev.stopImmediatePropagation(); H.render(`Tanggal penugasan minimal H+1 (${fmtDate(MIN())}). Jadwal hari ini dan tanggal lampau read-only.`, true); }
}, true);

/* ---------- interaksi ---------- */
const syncSel = () => { const n = document.querySelector('[data-nv03-selcount]'); if (n) n.textContent = SEL.size; const c = document.querySelector('[data-nv03-clear]'); if (c) c.disabled = !SEL.size; const b = document.querySelector('[data-nv03-bulk]'); if (b) { b.disabled = !SEL.size; b.querySelector('small').textContent = SEL.size ? `${SEL.size} karyawan terpilih` : 'pilih karyawan dulu'; } };
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.matches('[data-nv03-newv]')) { refreshEdit(t.closest('dialog')); return; }
  if (t.matches('[data-nv03-newv-r]')) { const d = t.closest('dialog'); d.querySelector('[data-nv03-newv]').value = t.value; refreshEdit(d); return; }
  if (t.closest('[data-nv03-bulkform]') && t.name === 'v') { t.closest('form').querySelector('[data-nv03-jam]').value = HR2.SHIFTS[t.value].join('–'); }
  if (t.closest('[data-nv03-bulkform]')) { BULK = null; const d = t.closest('dialog'); const b = d.querySelector('[data-nv03-bulksave]'); b.disabled = true; b.textContent = 'Simpan Jadwal'; return; }
  if (t.closest('[data-nv03-tetap]')) { tetapPreview(t.closest('form')); return; }
  if (!onPage()) return;
  if (t.matches('[data-nv03-pick]')) { t.checked ? SEL.add(t.dataset.nv03Pick) : SEL.delete(t.dataset.nv03Pick); const all = document.querySelector('[data-nv03-all]'); if (all && !t.checked) all.checked = false; syncSel(); }
  else if (t.matches('[data-nv03-all]')) { const list = listOf(hr(), { ...H.parseHash().params }); if (t.checked) list.forEach(x => SEL.add(x.id)); else SEL = new Set(); document.querySelectorAll('[data-nv03-pick]').forEach(b => { b.checked = SEL.has(b.dataset.nv03Pick); }); syncSel(); }
});
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-nv03-detail],[data-nv03-close],[data-nv03-edit],[data-nv03-editsave],[data-nv03-cell],[data-nv03-apply],[data-nv03-undo],[data-nv03-save],[data-nv03-cancel],[data-nv03-commit],[data-nv03-bulk],[data-nv03-bulkpreview],[data-nv03-bulksave],[data-nv03-clear],[data-nv03-reset],[data-nv03-discard]');
  if (!t) return;
  const d = t.closest('dialog');
  if (t.matches('[data-nv03-close]')) { pendingNav = null; d.close(); return; }
  if (t.matches('[data-nv03-discard]')) { DRAFT.clear(); const c = pendingNav; pendingNav = null; d.close(); if (c) c(); return; }
  if (t.matches('[data-nv03-edit]')) { const { emp, date } = d.dataset; d.close(); editDlg(emp, date); return; }
  if (t.matches('[data-nv03-editsave]')) {
    const h = hr(), r = refreshEdit(d), err = d.querySelector('[data-nv03-err]'), reason = (d.querySelector('[name=reason]').value || '').trim();
    const fail = (m) => { err.textContent = m; err.hidden = false; };
    if (r.c.st === 'same') return fail('Shift baru sama dengan jadwal saat ini.');
    if (r.c.st !== 'valid') return fail(`Tidak dapat disimpan: ${r.c.why}.`);
    if (r.doMove && reason.length < 5) return fail('Reason wajib untuk pemindahan Day Off (minimal 5 karakter).');
    const res = commit(h, [{ emp: d.dataset.emp, date: d.dataset.date, v: r.v }], reason, r.doMove ? 'do-move' : 'individual', 'single');
    if (res.error) return fail(res.error); if (!res.done.length) return fail(`Tidak dapat disimpan: ${res.skipped[0]?.why || 'validasi gagal'}.`);
    DRAFT.delete(key(d.dataset.emp, d.dataset.date)); d.close();
    H.render(`Jadwal ${d.dataset.emp} ${fmtDate(d.dataset.date)} disimpan: ${valLabel(res.done[0].before)} → ${valLabel(r.v)} (simulasi).`); return;
  }
  if (t.matches('[data-nv03-apply]')) {
    const r = refreshEdit(d), err = d.querySelector('[data-nv03-err]');
    if (r.c.st !== 'valid' && r.c.st !== 'same') { err.textContent = `Tidak dapat diterapkan: ${r.c.why}.`; err.hidden = false; return; }
    const k = key(d.dataset.emp, d.dataset.date);
    if (r.v === r.i.saved) DRAFT.delete(k); else DRAFT.set(k, r.v);
    d.close(); H.render(r.v === r.i.saved ? '' : `Perubahan diterapkan ke pratinjau: ${d.dataset.emp} ${fmtDate(d.dataset.date)} → ${valShort(r.v)}. Belum disimpan.`); return;
  }
  if (t.matches('[data-nv03-undo]')) { DRAFT.delete(key(d.dataset.emp, d.dataset.date)); d.close(); H.render('Perubahan cell dikembalikan.'); return; }
  if (t.matches('[data-nv03-commit]')) {
    const reason = (d.querySelector('[data-nv03-reason]').value || '').trim(), err = d.querySelector('[data-nv03-err]');
    if (d.dataset.domove && reason.length < 5) { err.textContent = 'Reason wajib untuk pemindahan Day Off (minimal 5 karakter).'; err.hidden = false; return; }
    const h = hr(), changes = [...DRAFT.entries()].map(([k, v]) => { const [emp, date] = k.split('|'); return { emp, date, v }; });
    const sim0 = load(); const kinds = changes.map(c => (c.v === DO) !== (info(h, c.emp, c.date, sim0, false).saved === DO) ? 'do-move' : 'cell');
    const res = { done: [], skipped: [] };
    ['do-move', 'cell'].forEach(kd => { const part = changes.filter((c, ix) => kinds[ix] === kd); if (!part.length) return; const r = commit(h, part, reason, kd, 'single'); if (r.error) res.error = r.error; res.done.push(...r.done); res.skipped.push(...r.skipped); });
    if (res.error) { err.textContent = res.error; err.hidden = false; return; }
    res.done.forEach(c => DRAFT.delete(key(c.emp, c.date)));
    d.close(); H.render(`${res.done.length} perubahan jadwal disimpan (simulasi)${res.skipped.length ? ` · ${res.skipped.length} tidak disimpan dan tetap sebagai pratinjau: ${res.skipped[0].why}` : ''}.`); return;
  }
  if (t.matches('[data-nv03-bulkpreview]')) { bulkPreview(d); return; }
  if (t.matches('[data-nv03-bulksave]')) {
    if (!BULK || !BULK.valid.length) return;
    const res = commit(hr(), BULK.valid, BULK.reason, 'bulk', 'bulk'), err = d.querySelector('[data-nv03-err]');
    if (res.error) { err.textContent = res.error; err.hidden = false; return; }
    const total = d.querySelector('[data-nv03-total]')?.textContent;
    d.querySelector('.nv03-db').innerHTML = `<div class="nv03-result" data-nv03-result><h3>Hasil penyimpanan</h3><p>${chip('Tersimpan', 'ready')} <b data-nv03-done>${res.done.length}</b> record · ${chip('Tidak diproses', 'sandbox')} <b>${(+total || 0) - res.done.length}</b> record (Conflict, Protected, tidak berubah${res.skipped.length ? `, ${res.skipped.length} gagal validasi ulang` : ''}).</p><p>${SEL.size} karyawan · ${fmtDate(BULK.from)} – ${fmtDate(BULK.to)} · shift ${esc(BULK.v)} (simulasi).</p></div>`;
    d.querySelector('.nv05-df').innerHTML = '<button type="button" class="btn" data-nv03-close>Selesai</button>';
    BULK = null; d.addEventListener('close', () => H.render('Atur Jadwal Shift selesai (simulasi).'), { once: true }); return;
  }
  if (!onPage()) return;
  if (t.matches('[data-nv03-detail]')) { detailDlg(t.dataset.nv03Detail, t.dataset.date); return; }
  if (t.matches('[data-nv03-cell]')) { const [emp, date] = t.dataset.nv03Cell.split('|'); cellDlg(emp, date); return; }
  if (t.matches('[data-nv03-save]')) { saveDlg(); return; }
  if (t.matches('[data-nv03-cancel]')) { const n = DRAFT.size; DRAFT.clear(); H.render(`${n} perubahan belum disimpan dibatalkan; jadwal kembali seperti sebelumnya.`); return; }
  if (t.matches('[data-nv03-bulk]')) { t.closest('details')?.removeAttribute('open'); if (SEL.size) bulkDlg(); return; }
  if (t.matches('[data-nv03-clear]')) { SEL = new Set(); document.querySelectorAll('[data-nv03-pick],[data-nv03-all]').forEach(b => { b.checked = false; }); syncSel(); return; }
  if (t.matches('[data-nv03-reset]')) { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } DRAFT.clear(); SEL = new Set(); H.render('Simulasi Jadwal Kerja direset. Jadwal kembali ke jadwal tetap existing.'); }
});
/* pratinjau Atur Jadwal Tetap saat panel dibuka */
new MutationObserver(() => { if (!onPage()) return; const f = document.querySelector('[data-nv03-tetap]'); if (f && !f.dataset.pv) { f.dataset.pv = '1'; tetapPreview(f); if (H.parseHash().params.atur) document.getElementById('atur-' + H.parseHash().params.atur)?.scrollIntoView({ block: 'start' }); } }).observe(document.getElementById('view') || document.body, { childList: true });

H.NV03 = { KEY, eff: (emp, date) => info(hr(), emp, date).val, draft: DRAFT, sel: () => SEL, load };
})();
