/* JAENS ERP · Portal HRD · F2-NV05 Approval Presensi — DEMO MODE (NP-HAWK-HRD-F2-NV05-001, NV v1.3, Opsi B).
   Simulasi di LAPISAN UI saja (keputusan Owner 3 Des 2026): model data existing (HR, HR2, hr.queue) hanya DIBACA.
   - 8 tipe aktivitas disusun dari presensi demo existing (HR2.attendance / HR2.geo / f2.visits / f2.tracks).
     Jam istirahat & lembur, perangkat, IP, foto selfie dan status persetujuan adalah SIMULASI berlabel DATA DEMO.
   - Radius dibaca dari HR2.RADIUS (tidak di-hardcode di UI). Status lokasi existing (HR2.OUTSIDE) dipakai apa adanya.
   - Keputusan simulasi disimpan terpisah di localStorage 'hawk.hrd.nv05.sim.v1' (bukan state model, bukan data aktual).
     Kewenangan memakai HR2.canDecide existing (tanpa bypass). Presensi/istirahat/kunjungan: kebijakan APR-ATT existing.
   - Lembur (arahan Owner 3 Des 2026): kebijakan DEMO 'APR-OT (simulasi)' dengan tahap 'Manager HRD' (lintas BU),
     HANYA di lapisan UI ini. Model existing (POLICY_OF Lembur -> APR-ATT, settings.approval, Payroll) TIDAK diubah;
     menjadikannya aturan model perlu izin teknis Owner (T1).
   - Antrean koreksi presensi APR-ATT existing tetap utuh: #hrd-att-approval?view=queue dan ?id=<Request ID>.
   - Integrasi (NP-HAWK-HRD-F2-NV04-NV05-001, T1 16 Des 2026): waktu aktivitas = waktu ASLI dari bukti; waktu EFEKTIF
     (koreksi APR-ATT disetujui / edit HRD Presensi) dari resolver bersama H.ATT, ditampilkan berdampingan. Pemilih dataset
     bersama (hawk.hrd.v22.src): Demo Mode v2.2 (DMO-, keputusan di store v22) atau Existing (EMP-). */
(() => {
const H = window.HL;
if (!H || !H.REGISTRY['hrd-att-approval']) return;
const { esc, qs } = H;
const ORIG = H.REGISTRY['hrd-att-approval'];
const hr = () => { const h = HR.ensure(H.state); HR2.ensure(h); return h; };
const role = () => H.prefs.role;
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const KEY = 'hawk.hrd.nv05.sim.v1';
const PER = 10;
const TABS = [['pend', 'Menunggu Persetujuan'], ['ok', 'Disetujui'], ['rej', 'Ditolak']];
const CATS = ['Presensi', 'Istirahat', 'Lembur', 'Kunjungan Klien'];
const TYPE_CAT = { 'Presensi Masuk': 'Presensi', 'Presensi Keluar': 'Presensi', 'Mulai Istirahat': 'Istirahat', 'Selesai Istirahat': 'Istirahat', 'Mulai Lembur': 'Lembur', 'Selesai Lembur': 'Lembur', 'Mulai Kunjungan Klien': 'Kunjungan Klien', 'Selesai Kunjungan Klien': 'Kunjungan Klien' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtDate = (d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const longDate = (d) => `${HR2.DOW[HR2.dow(d)]}, ${fmtDate(d)}`;
const mins = (t) => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const numOf = (id) => +String(id).replace(/\D/g, '') || 0;
const move = (lat, lng, m, deg) => [lat + (m * Math.cos(deg * Math.PI / 180)) / 111320, lng + (m * Math.sin(deg * Math.PI / 180)) / (111320 * Math.cos(lat * Math.PI / 180))];

/* ---------- simpanan keputusan simulasi (terisolasi dari model) ---------- */
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } };
let SEL = new Set();

/* ---------- penyusun data simulasi ---------- */
const DEVICES = ['JAENS Mobile · Android (Samsung Galaxy A14)', 'JAENS Mobile · iOS (iPhone 12)', 'JAENS Mobile · Android (OPPO A57)', 'JAENS Mobile · Android (Xiaomi Redmi 12)'];
const simDevice = (emp) => DEVICES[numOf(emp) % DEVICES.length];
const simIp = (emp, k) => { const n = numOf(emp); return k % 5 === 4 ? { ip: `114.122.${(n * 7) % 200 + 20}.${(n * 13 + k) % 250 + 2}`, office: false } : { ip: `10.20.${n % 8}.${(n * 11 + k) % 240 + 10}`, office: true }; };
const buOf = (h, emp, date) => { const pl = HR.placementOn(h, emp, date); if (!pl) return null; const o = HR.OUTLETS.find(x => x.id === pl.location); return HR.ENTITIES.find(e => e.id === (o ? o.entity : HR.HQ.entity)) || null; };
const siteOf = (h, emp, date) => { const pl = HR.placementOn(h, emp, date); const id = pl && HR2.SITES[pl.location] ? pl.location : 'LOC-HQ'; return { id, ...HR2.SITES[id] }; };
const policy = (h) => h.settings.approval.find(a => a.id === 'APR-ATT');
/* Kebijakan demo lembur: hanya label tahap untuk HR2.canDecide ('Manager HRD' -> role hrd, cakupan semua BU). */
const OT = { id: 'APR-OT (simulasi)', name: 'Approval lembur oleh HRD (simulasi)', chain: ['Manager HRD'] };
const polOf = (h, e) => e.cat === 'Lembur' ? OT : policy(h);

/* Waktu asli vs efektif + peringatan lembur (E6) untuk satu karyawan-tanggal */
function attach(evs, res) {
  const otEnd = evs.find(e => e.type === 'Selesai Lembur');
  evs.forEach(e => {
    const f = H.ATT.TYPE_F[e.type];
    if (f) { e.field = f; e.res = res; e.orig = e.time; e.eff = res.eff[f] || e.time; }
    if (e.type === 'Presensi Keluar' && otEnd) { e.otEnd = otEnd.time; e.otRef = otEnd; }
  });
}
function build(h, from, to) {
  const out = [], R = HR2.RADIUS, sim = H.PRS ? H.PRS.load() : null;
  const people = HR.people(h, role());
  const days = HR2.DAYS.filter(d => d >= from && d <= to);
  days.forEach(date => {
    const geo = new Map(HR2.geo(h, date).map(g => [g.emp, g]));
    people.forEach(p => {
      if (!HR.inScope(h, role(), p.id, date)) return;
      const a = H.ATT ? H.ATT.rawAttendance(h, p.id, date) : HR2.attendance(h, p.id, date); if (!a.in) return;
      const n0 = out.length;
      const g = geo.get(p.id), site = siteOf(h, p.id, date), bu = buOf(h, p.id, date), n = numOf(p.id);
      const trk = h.f2.tracks.find(t => t.emp === p.id && t.context.type === 'Presensi' && t.at.startsWith(date));
      const sch = HR2.scheduleOn(h, p.id, date), sh = sch && HR2.SHIFTS[sch.shift];
      const add = (type, time, loc, extra = {}) => out.push({
        id: `SIM-${date.replace(/-/g, '')}-${p.id.slice(4)}-${type.split(' ').map(w => w[0]).join('')}`,
        emp: p.id, name: p.name, bu: bu ? bu.name : 'Data Tidak Tersedia', buId: bu ? bu.id : '', date, time, type, cat: TYPE_CAT[type],
        siteName: site.name, siteLat: site.lat, siteLng: site.lng, ...loc,
        device: simDevice(p.id), ...simIp(p.id, +date.slice(8) + type.length), photo: true, note: '—', late: 0, base: 'Disetujui', auto: true, ...extra });
      /* Presensi Masuk / Keluar: jam & jarak dari presensi demo existing */
      const inOutside = g && g.outside && g.outside.ev === 'Check-in', outOutside = g && g.outside && g.outside.ev === 'Check-out';
      const follow = (o) => /^Disetujui/.test(o.follow) ? 'Disetujui' : /^Ditolak/.test(o.follow) ? 'Ditolak' : 'Menunggu Persetujuan';
      if (trk && trk.lat === null) add('Presensi Masuk', a.in, { lat: null, lng: null, dist: null, valid: null, actual: null }, { note: 'GPS tidak tersedia saat check-in', base: 'Menunggu Persetujuan', auto: false, late: a.late, ip: null, office: null });
      else add('Presensi Masuk', a.in, g ? { lat: g.lat, lng: g.lng, dist: g.dIn, valid: inOutside ? 'out' : (g.dIn <= R ? 'in' : 'out'), actual: inOutside ? g.outside.place : 'Sekitar ' + site.name } : { lat: null, lng: null, dist: null, valid: null, actual: null },
        inOutside ? { note: `${g.outside.reason} · ${g.outside.follow}`, base: follow(g.outside), auto: false, late: a.late } : { late: a.late, note: a.late ? `Terlambat ${a.late} menit` : '—' });
      if (a.out) add('Presensi Keluar', a.out, g ? { lat: g.outLat, lng: g.outLng, dist: g.dOut, valid: outOutside ? 'out' : (g.dOut <= R ? 'in' : 'out'), actual: outOutside ? g.outside.place : 'Sekitar ' + site.name } : { lat: null, lng: null, dist: null, valid: null, actual: null },
        outOutside ? { note: `${g.outside.reason} · ${g.outside.follow}`, base: follow(g.outside), auto: false } : {});
      /* Istirahat: jam SIMULASI (durasi existing a.breakMin), lokasi di sekitar titik kerja */
      if (a.breakMin && sh) {
        const s = Math.max(mins(a.in) + 180, mins(sh[0]) + 210), sm = Math.round(s / 5) * 5;
        const near = (k) => { const m = 15 + (n * 17 + k) % 70, [la, ln] = move(site.lat, site.lng, m, (n * 41 + k * 90) % 360); return { lat: la, lng: ln, dist: HR2.dist(site.lat, site.lng, la, ln), valid: 'in', actual: 'Area ' + site.name }; };
        add('Mulai Istirahat', hhmm(sm), near(1), { sim: true });
        add('Selesai Istirahat', hhmm(sm + a.breakMin), near(2), { sim: true });
      }
      /* Lembur: jam SIMULASI mulai = akhir shift, selesai = + a.otMin; status simulasi menunggu approval lembur (C02 belum ditetapkan) */
      if (a.otMin && sh) {
        const s = mins(sh[1]);
        const st = date >= '2026-11-11' ? 'Menunggu Persetujuan' : (n % 7 === 3 ? 'Ditolak' : 'Disetujui');
        const near = (k) => { const m = 10 + (n * 23 + k) % 60, [la, ln] = move(site.lat, site.lng, m, (n * 29 + k * 70) % 360); return { lat: la, lng: ln, dist: HR2.dist(site.lat, site.lng, la, ln), valid: 'in', actual: 'Area ' + site.name }; };
        const ex = { sim: true, auto: false, base: st, note: st === 'Ditolak' ? 'Lembur tidak sesuai permintaan (simulasi)' : `Lembur ${a.otMin} menit (simulasi)` };
        add('Mulai Lembur', hhmm(s), near(3), ex);
        add('Selesai Lembur', hhmm(s + a.otMin), near(4), ex);
      }
      if (H.ATT) {
        const mine = out.slice(n0), tOf = (t) => (mine.find(e => e.type === t) || {}).time || null;
        const res = H.ATT.existing(h, p.id, date, { bs: tOf('Mulai Istirahat'), be: tOf('Selesai Istirahat') }, sim);
        attach(mine, res);
      }
    });
    /* Kunjungan Klien: dari f2.visits existing; titik dari f2.tracks; referensi = lokasi klien */
    h.f2.visits.filter(v => v.date === date && HR.inScope(h, role(), v.emp, date)).forEach(v => {
      const t = h.f2.tracks.find(x => x.id === v.track), c = h.f2.clients.find(x => x.id === v.client), p = h.people.find(x => x.id === v.emp);
      if (!p) return;
      const bu = buOf(h, v.emp, date), refLat = t && t.lat !== null ? t.lat : null, refLng = t && t.lat !== null ? t.lng : null;
      const flagged = t && t.validation !== 'Valid';
      const base = { emp: v.emp, name: p.name, bu: bu ? bu.name : 'Data Tidak Tersedia', buId: bu ? bu.id : '', date, siteName: c ? c.name : 'Klien', siteLat: refLat, siteLng: refLng, device: simDevice(v.emp), auto: !flagged };
      const st = flagged ? 'Menunggu Persetujuan' : 'Disetujui';
      out.push({ ...base, id: `SIM-${v.id}-M`, time: v.in, type: 'Mulai Kunjungan Klien', cat: 'Kunjungan Klien', lat: refLat, lng: refLng, dist: refLat === null ? null : 0, valid: t ? (flagged ? 'out' : 'in') : null, actual: c ? c.name : null, ...simIp(v.emp, 3), photo: true, note: `${v.note} · ${v.id}`, late: 0, base: st, visit: v.id });
      const [la, ln] = refLat === null ? [null, null] : move(refLat, refLng, 24, 135);
      out.push({ ...base, id: `SIM-${v.id}-S`, time: v.out, type: 'Selesai Kunjungan Klien', cat: 'Kunjungan Klien', lat: la, lng: ln, dist: la === null ? null : HR2.dist(refLat, refLng, la, ln), valid: la === null ? null : (flagged ? 'out' : 'in'), actual: c ? c.name : null, ...simIp(v.emp, 4), photo: false, note: `${v.note} · ${v.id}`, late: 0, base: st, visit: v.id });
    });
  });
  return withDec(h, out, load());
}
function withDec(h, out, dec) {
  const pol = policy(h);
  const res = out.map(e => {
    const d = dec[e.id];
    const status = d ? d.status : e.base;
    const p = e.cat === 'Lembur' ? OT : pol;
    return { ...e, status, decision: d || null, policy: p.id, stages: p.chain, auto: e.auto && !d };
  });
  res.forEach(e => { if (e.otRef) { const o = res.find(x => x.id === e.otRef.id); e.otStatus = o ? o.status : null; delete e.otRef; } });
  return res.sort((a, b) => (b.date + (b.eff || b.time)).localeCompare(a.date + (a.eff || a.time)) || a.name.localeCompare(b.name));
}
/* ---------- sumber data: Existing (EMP-) atau Demo Mode v2.2 (DMO-) ---------- */
const isDmo = (params) => !!(H.V22 && H.V22.useV22 && H.V22.useV22(params || H.parseHash().params));
const LAST = () => HR2.DAYS[HR2.DAYS.length - 1];
const SRC = {
  existing: { kind: 'existing', min: () => HR2.DAYS[0], max: LAST, defFrom: () => HR2.DAYS[0], defTo: LAST, span: 0,
    build: (h, from, to) => build(h, from, to), canAct: (h, e) => e.status === 'Menunggu Persetujuan' && HR2.canDecide(h, role(), pseudoReq(e)), load, save },
  v22: { kind: 'v22', min: () => H.V22.D0, max: () => H.V22.D1, defFrom: () => H.V22.addD(H.V22.TODAY, -6), defTo: () => H.V22.TODAY, span: 31,
    build: (h, from, to) => withDec(h, H.V22.events(from, to), H.V22.decLoad()), canAct: (h, e) => e.status === 'Menunggu Persetujuan' && H.V22.canDecide(e), load: () => H.V22.decLoad(), save: (v) => H.V22.decSave(v) }
};
const srcOf = (params) => isDmo(params) ? SRC.v22 : SRC.existing;
const pseudoReq = (e) => ({ id: e.id, emp: e.emp, status: e.status, stage: 0, stages: e.stages.map(label => ({ label })) });
const canAct = (h, e) => srcOf().canAct(h, e);
const consistent = (e) => e.dist === null || e.valid === null || (e.valid === 'in') === (e.dist <= HR2.RADIUS);

/* ---------- filter ---------- */
function filtered(h, params) {
  const S = srcOf(params), ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= S.min() && d <= S.max();
  let from = ok(params.from) ? params.from : S.defFrom(), to = ok(params.to) ? params.to : S.defTo(), clamped = false;
  if (from > to) [from, to] = [to, from];
  if (S.span && HR2.addDays(from, S.span - 1) < to) { to = HR2.addDays(from, S.span - 1); clamped = true; }
  const tab = TABS.some(t => t[0] === params.tab) ? params.tab : 'pend';
  const cat = CATS.includes(params.cat) ? params.cat : '', bu = params.bu || '', q = (params.q || '').trim().toLowerCase();
  const all = S.build(h, from, to).filter(e => (!bu || e.buId === bu) && (!cat || e.cat === cat) && (!q || `${e.name} ${e.emp}`.toLowerCase().includes(q)));
  const label = TABS.find(t => t[0] === tab)[1];
  const counts = Object.fromEntries(TABS.map(([k, l]) => [k, all.filter(e => e.status === l).length]));
  return { S, from, to, clamped, tab, cat, bu, q, all, list: all.filter(e => e.status === label), counts };
}

/* ---------- tampilan ---------- */
const locCell = (e) => e.lat === null ? '<span class="muted">Data Tidak Tersedia</span>' : `${esc(e.actual || e.siteName)}<span class="nv05-sub">${e.dist === null ? '—' : `<b class="${e.valid === 'out' ? 'nv05-red' : 'nv05-green'}">${e.dist} m</b>`} · ${e.valid === null ? 'Data Tidak Tersedia' : e.valid === 'out' ? 'Di Luar Radius' : 'Dalam Radius'}</span>`;
const devCell = (e) => `${esc((e.device || '—').replace(/^JAENS Mobile · /, ''))}<span class="nv05-sub">IP: ${esc(e.ip || '—')}</span>`;
const noteCell = (e) => esc(e.note) + (e.sim ? `<span class="nv05-sub">Jam simulasi</span>` : '') + (e.auto ? `<span class="nv05-sub">Tercatat otomatis · tanpa approval manual</span>` : '') + (e.decision ? `<span class="nv05-sub">${esc(e.decision.status)} oleh ${esc(e.decision.by)} · ${esc(e.decision.at)}</span>` : '');

function page(params) {
  if (params.id || !HR.can(role(), 'people')) return ORIG(params);
  if (params.view === 'queue') return `<p class="small"><a href="#hrd-att-approval">‹ Kembali ke Approval Presensi (Demo Mode)</a></p>` + ORIG(params).replace('aria-label="Filter approval">', 'aria-label="Filter approval"><input type="hidden" name="view" value="queue">');
  const h = hr(), f = filtered(h, params), dmo = f.S.kind === 'v22';
  const pages = Math.max(1, Math.ceil(f.list.length / PER)), pg = Math.min(Math.max(1, +params.page || 1), pages);
  const rows = f.list.slice((pg - 1) * PER, pg * PER);
  const keep = { from: params.from, to: params.to, bu: params.bu, cat: params.cat, q: params.q };
  const eligible = rows.filter(e => canAct(h, e)).map(e => e.id);
  SEL = new Set([...SEL].filter(id => f.list.some(e => e.id === id && canAct(h, e))));
  const queue = h.queue.filter(q => q.type === 'Koreksi presensi' && HR.inScope(h, role(), q.emp));
  const srcBar = H.V22 && H.V22.srcBar ? H.V22.srcBar(params) : '';
  const banner = dmo ? `<div class="nv05-banner v22-banner" role="note" data-att-dmo><span><b>DEMO MODE v2.2 · SIMULASI</b> · Dataset DMO- (200 karyawan fiktif, ${fmtDate(H.V22.D0)} – ${fmtDate(H.V22.D1)}). Foto, perangkat, IP, koordinat, lembur dan kunjungan adalah bukti sintetis berlabel Simulasi. Keputusan, koreksi dan edit HRD disimpan di simulasi v2.2 (direset dari Presensi/Jadwal Kerja v2.2). Model, Payroll dan data existing tidak berubah.</span></div>`
    : `<div class="nv05-banner" role="note"><span><b>DATA DEMO / SIMULASI</b> · Jam istirahat & lembur, perangkat, IP, foto dan keputusan di halaman ini adalah simulasi lapisan UI (NP-HAWK-HRD-F2-NV05-001). Waktu efektif mengikuti koreksi APR-ATT disetujui dan edit HRD Presensi (perubahan final terakhir); waktu asli tetap ditampilkan.</span> <button type="button" class="btn ghost sm" data-nv05-reset>Reset simulasi</button></div>`;
  const filters = `<form id="filters" class="filters nv05-filters" aria-label="Filter approval presensi">
    <label>Tanggal mulai<input type="date" name="from" value="${esc(f.from)}" min="${f.S.min()}" max="${f.S.max()}"></label>
    <label>Tanggal akhir<input type="date" name="to" value="${esc(f.to)}" min="${f.S.min()}" max="${f.S.max()}"></label>
    <label>Business Unit<select name="bu"><option value="">Business Unit</option>${(dmo ? HR.ENTITIES.filter(e => ['ENT-SPA', 'ENT-HQ'].includes(e.id)) : HR.ENTITIES).map(e => `<option value="${e.id}" ${e.id === f.bu ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
    <input type="hidden" name="tab" value="${f.tab}"><input type="hidden" name="cat" value="${esc(f.cat)}">${f.q ? `<input type="hidden" name="q" value="${esc(params.q)}">` : ''}</form>`;
  const tabs = `<nav class="tabs nv05-tabs" aria-label="Status persetujuan">${TABS.map(([k, l]) => `<a class="tab${k === f.tab ? ' on' : ''}" href="#hrd-att-approval${qs({ ...keep, tab: k })}" ${k === f.tab ? 'aria-current="page"' : ''} data-nv05-tab="${k}">${l}${k === 'pend' ? ` <span class="nv05-count">${f.counts.pend}</span>` : ''}</a>`).join('')}</nav>`;
  const tools = `<div class="nv05-tools"><label class="nv05-cat">Kategori<select data-nv05-cat>${['', ...CATS].map(c => `<option value="${c}" ${c === f.cat ? 'selected' : ''}>${c || 'Semua'}</option>`).join('')}</select></label>
    <div class="nv05-right"><form class="nv05-search" data-search="1" role="search"><label class="sr" for="nv05-q">Cari karyawan</label><input id="nv05-q" type="search" name="q" value="${esc(params.q || '')}" placeholder="Cari karyawan..."></form><button type="button" class="btn ghost" data-nv05-export ${f.list.length ? '' : 'disabled'}>Ekspor Excel</button></div></div>`;
  const selBar = `<div class="nv05-selbar" data-nv05-selbar ${SEL.size ? '' : 'hidden'}><span><b data-nv05-selcount>${SEL.size}</b> data dipilih · hanya baris yang dapat Anda putuskan pada tahap aktif kebijakannya</span><button type="button" class="btn" data-nv05-process>Proses Approval</button></div>`;
  const head = ['<input type="checkbox" data-nv05-all aria-label="Pilih semua data yang dapat diputuskan di halaman ini"' + (eligible.length ? '' : ' disabled') + (eligible.length && eligible.every(id => SEL.has(id)) ? ' checked' : '') + '>', 'No.', 'Nama', 'Tipe', 'Waktu', 'Lokasi', 'Perangkat & IP', 'Keterangan', 'Aksi'];
  const body = rows.map((e, i) => {
    const ok = canAct(h, e);
    return [`<input type="checkbox" data-nv05-pick="${e.id}" aria-label="Pilih ${esc(e.name)} ${esc(e.type)}" ${ok ? '' : 'disabled title="Bukan wewenang tahap aktif atau sudah final"'} ${SEL.has(e.id) ? 'checked' : ''}>`,
      (pg - 1) * PER + i + 1, `<b>${esc(e.name)}</b><span class="nv05-sub">${esc(e.bu)} · ${e.emp}</span>`, esc(e.type),
      `<button type="button" class="nv05-time" data-nv05-detail="${e.id}" aria-haspopup="dialog">${fmtDate(e.date)}<br>${e.eff || e.time} WITA</button>${e.res && e.res.src[e.field] && e.eff !== e.orig ? `<span class="nv05-sub att-orig" data-att-orig="${e.field}">Asli ${e.orig}</span>` : ''}${e.res && e.res.src[e.field] ? `<span class="nv05-sub att-flag" data-att-flag="${e.res.src[e.field].kind}">${e.res.src[e.field].kind === 'HRD' ? 'Diedit HRD' : 'Koreksi ' + esc(e.res.src[e.field].ref)}</span>` : ''}`,
      locCell(e), devCell(e), noteCell(e),
      `<button type="button" class="btn ghost sm" data-nv05-detail="${e.id}">Detail</button>${ok ? ` <button type="button" class="btn sm" data-nv05-one="${e.id}">Putuskan</button>` : ''}`];
  });
  const table = rows.length ? `<div class="nv05-tablewrap">${H.table(head, body)}</div>
    <div class="nv05-pager"><span>Menampilkan ${(pg - 1) * PER + 1}–${(pg - 1) * PER + rows.length} dari ${f.list.length} data</span><span>Halaman ${pg} dari ${pages} ${pg > 1 ? `<a class="btn ghost sm" href="#hrd-att-approval${qs({ ...keep, tab: f.tab, page: pg - 1 })}" aria-label="Halaman sebelumnya">‹</a>` : '<span class="btn ghost sm" aria-disabled="true">‹</span>'} ${pg < pages ? `<a class="btn ghost sm" href="#hrd-att-approval${qs({ ...keep, tab: f.tab, page: pg + 1 })}" aria-label="Halaman berikutnya">›</a>` : '<span class="btn ghost sm" aria-disabled="true">›</span>'}</span></div>`
    : `<section class="card hr-empty nv05-empty" role="status"><h2>Tidak Ada Data</h2><p>Tidak terdapat data presensi sesuai filter yang dipilih.</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  const qline = `<p class="muted small nv05-queue">Approval lembur di halaman ini memakai kebijakan demo APR-OT (simulasi): diputuskan Manager HRD lintas Business Unit; presensi di luar radius tetap APR-ATT. Antrean koreksi presensi APR-ATT (Request ID, tahap, PIC, histori) tetap tersedia: <a href="#hrd-att-approval?view=queue">${queue.filter(q => q.status === 'Menunggu Persetujuan').length} menunggu · buka antrean koreksi</a>. Urutan: terbaru dulu (C01 menunggu konfirmasi PIC). Radius dari konfigurasi presensi demo: ${HR2.RADIUS} m.</p>`;
  const anyPend = f.list.some(e => e.status === 'Menunggu Persetujuan');
  const mineAll = f.list.filter(e => canAct(h, e)).length;
  const pendRows = f.list.filter(e => e.status === 'Menunggu Persetujuan');
  const pendOT = pendRows.some(e => e.policy === OT.id), pendATT = pendRows.some(e => e.policy !== OT.id);
  const tryRoles = [...(pendOT ? [['hrd', 'Coba sebagai Manager HRD (lembur)']] : []), ...(pendATT ? [['ops-manager', 'Coba sebagai Operational Manager (APR-ATT)'], ['outlet-spv', 'Coba sebagai Spa Supervisor — Center (APR-ATT)']] : [])].filter(([r]) => r !== role());
  const polText = [pendOT ? `lembur pada tahap "${OT.chain.join(' → ')}" (APR-OT simulasi)` : '', pendATT ? `presensi/istirahat/kunjungan pada tahap "${policy(h).chain.join(' → ')}" (APR-ATT)` : ''].filter(Boolean).join('; ');
  const roleHint = f.tab === 'pend' && anyPend && !eligible.length
    ? `<div class="nv05-rolehint" role="note" data-nv05-rolehint><span><b>Checkbox nonaktif karena Role Access, bukan keterbatasan Demo Mode.</b> Data di halaman ini diputuskan: ${esc(polText)}. Role demo <b>${esc(HR.roleDef(role()).label)}</b> bukan PIC tahap tersebut untuk data di halaman ini${mineAll ? ` (${mineAll} data lain dalam filter ini dapat Anda putuskan)` : ''}.${tryRoles.length ? ' Untuk mencoba centang & approval, gunakan role demo penyetuju (pemilih role yang sama di sidebar):' : ''}</span>${tryRoles.length ? `<span class="nv05-rolebtns">${tryRoles.map(([r, l], i) => `<button type="button" class="btn ${i ? 'ghost ' : ''}sm" data-nv05-role="${r}">${esc(l)}</button>`).join('')}</span>` : ''}</div>`
    : f.tab === 'pend' && eligible.length ? `<p class="muted small nv05-rolenote">Role demo <b>${esc(HR.roleDef(role()).label)}</b> dapat memutuskan ${mineAll} data pada tahap aktif${role() === 'hrd' ? ' (termasuk seluruh lembur lintas Business Unit melalui APR-OT simulasi)' : ''}. Checkbox nonaktif = di luar cakupan role atau sudah final.</p>` : '';
  const clampNote = f.clamped ? `<p class="nv05-warn" role="note" data-att-clamp>Rentang Demo Mode maksimal ${f.S.span} hari; ditampilkan ${fmtDate(f.from)} – ${fmtDate(f.to)}.</p>` : '';
  const corr = dmo && H.V22.corrCard ? H.V22.corrCard() : '';
  const ql = dmo ? `<p class="muted small nv05-queue">Demo Mode v2.2: presensi/kunjungan memakai aturan APR-ATT (tahap Supervisor: Supervisor outlet sesuai cakupan atau Operational Manager), lembur memakai APR-OT simulasi (Manager HRD). Rentang default 7 hari, maksimal ${f.S.span} hari. Radius: ${HR2.RADIUS} m.</p>` : qline;
  return srcBar + banner + filters + clampNote + tabs + tools + roleHint + selBar + table + corr + ql;
}
page.title = () => 'Approval Presensi';
page.purpose = () => 'Kehadiran / Approval Presensi';
page.code = () => 'F2-NV05';
H.REGISTRY['hrd-att-approval'] = page;

/* ---------- radius & detail ---------- */
function radiusBar(e) {
  const R = HR2.RADIUS;
  if (e.dist === null || e.valid === null) return `<div class="nv05-rbar off" aria-label="Data jarak tidak tersedia"><div class="in" style="width:50%"></div><div class="out"></div></div><div class="nv05-scale"><span>0 m</span><span>Data Tidak Tersedia</span><span></span></div>`;
  const max = Math.max(R * 2, Math.ceil(e.dist * 1.15 / 50) * 50), pr = R / max * 100, pd = Math.min(Math.max(e.dist / max * 100, 1), 99);
  const ok = consistent(e);
  return `<div class="nv05-rbar" role="img" aria-label="Jarak ${e.dist} meter, radius ${R} meter"><div class="in" style="width:${pr}%"></div><div class="out"></div><div class="lim" style="left:${pr}%"><span>${R} m</span></div>${ok ? `<div class="dot ${e.valid === 'out' ? 'red' : 'green'}" style="left:${pd}%" data-nv05-dot></div>` : ''}</div>
    <div class="nv05-scale"><span>0 m</span><span>Area Dalam Radius</span><span>Batas Radius</span><span>Area Luar Radius</span><span>${max} m</span></div>${ok ? '' : `<p class="nv05-warn" role="alert">Data jarak dan status validasi tidak konsisten (${e.dist} m vs "${e.valid === 'out' ? 'Di Luar Radius' : 'Dalam Radius'}"). Indikator tidak ditampilkan; dilaporkan untuk audit.</p>`}`;
}
const SELFIE = (e) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><rect width="300" height="380" fill="#efe9dc"/><circle cx="150" cy="150" r="62" fill="#c9b48a"/><path d="M40 380c8-90 58-130 110-130s102 40 110 130z" fill="#c9b48a"/><rect x="0" y="330" width="300" height="50" fill="#111" opacity=".72"/><text x="150" y="352" font-family="sans-serif" font-size="15" font-weight="700" fill="#f3db9d" text-anchor="middle">FOTO SIMULASI · DATA DEMO</text><text x="150" y="370" font-family="sans-serif" font-size="11" fill="#fff" text-anchor="middle">${e.date} ${e.time} WITA</text></svg>`)}`;
function detail(e) {
  const R = HR2.RADIUS, hasGeo = e.lat !== null;
  const ini = e.name.split(' ').map(w => w[0]).slice(0, 2).join('');
  const st = e.valid === null ? chip('Data Tidak Tersedia') : e.valid === 'out' ? chip('Di Luar Radius', 'bad') : chip('Dalam Radius', 'ready');
  const gm = hasGeo ? `https://www.google.com/maps?q=${e.lat.toFixed(6)},${e.lng.toFixed(6)}` : '';
  const hist = e.decision ? `${esc(e.decision.status)} oleh ${esc(e.decision.by)} · ${esc(e.decision.at)} WITA${e.decision.reason ? ' · ' + esc(e.decision.reason) : ''}` : e.auto ? 'Tercatat otomatis (tanpa approval manual)' : '—';
  return `<dialog class="pk-dialog nv05-dlg" data-nv05-dlg aria-labelledby="nv05-dlg-t">
    <div class="nv05-dh"><h2 id="nv05-dlg-t"><span aria-hidden="true">🕘</span> Detail Presensi</h2><button type="button" class="btn ghost sm" data-nv05-close aria-label="Tutup">✕</button></div>
    <div class="nv05-emp"><span class="nv05-av" aria-hidden="true">${esc(ini)}</span><div><b>${esc(e.name)}</b><span class="nv05-sub">${esc(e.bu)} · ${esc(e.type)} · Employee ID ${esc(e.emp)}${e.field ? ` · Attendance ID ${esc(e.att || HR2.attId(e.emp, e.date))}` : ''}</span></div>${chip(e.emp.startsWith('DMO-') ? 'DEMO MODE v2.2 · SIMULASI' : 'DATA DEMO / SIMULASI', 'sandbox')}</div>
    <div class="nv05-grid">
      <div>
        ${e.res && H.ATT ? H.ATT.timeBox(e.res, e.field, { sub: `${longDate(e.date)} · WITA (UTC+08:00)${e.sim ? ' · jam simulasi' : ''}`, warn: e.type === 'Presensi Keluar' ? H.ATT.otWarn(e.eff, e.otEnd, e.otStatus) : '' }) : `<section class="nv05-box"><h3>Waktu Presensi</h3><div class="nv05-big">${e.time}</div><span class="nv05-sub">${longDate(e.date)} · WITA (UTC+08:00)${e.sim ? ' · jam simulasi' : ''}</span></section>`}
        <section class="nv05-box"><h3>Perangkat &amp; IP Address</h3><p>Perangkat: ${esc(e.device || '—')}<br>IP Address: ${esc(e.ip || '—')} ${e.office === null || e.office === undefined ? '' : e.office ? chip('IP kantor (simulasi)', 'ready') : chip('Bukan IP kantor (simulasi)', 'sandbox')}</p></section>
        <section class="nv05-box"><h3><span aria-hidden="true">📍</span> Lokasi Presensi</h3><b>${esc(e.siteName)}</b><span class="nv05-sub">Lokasi aktual: ${hasGeo ? esc(e.actual || '—') + ` (${e.lat.toFixed(5)}, ${e.lng.toFixed(5)} · sintetis)` : 'Data Tidak Tersedia'}</span>
          <div class="nv05-kv"><span>Jarak: ${e.dist === null ? '—' : `<b class="${e.valid === 'out' ? 'nv05-red' : 'nv05-green'}" data-nv05-dist>${e.dist} m</b>`}</span><span>Radius: <b>${R} m</b></span><span>${st}</span></div>
          ${radiusBar(e)}
          <div class="actions"><a class="btn ghost sm${hasGeo ? '' : ' disabled'}" ${hasGeo ? `href="${gm}" target="_blank" rel="noopener noreferrer"` : 'aria-disabled="true"'} data-nv05-gmaps>Buka Google Maps</a><button type="button" class="btn ghost sm" data-nv05-map ${hasGeo && e.siteLat !== null ? '' : 'disabled'}>Lihat Map</button></div>
          <div class="nv05-map" data-nv05-mapbox hidden></div></section>
        <section class="nv05-box"><h3>Persetujuan</h3><p>Status: ${chip(e.status, e.status === 'Disetujui' ? 'ready' : e.status === 'Ditolak' ? 'bad' : 'sandbox')}<br>ID simulasi: <code>${esc(e.id)}</code> · Kebijakan ${esc(e.policy)}${e.policy === OT.id ? ' (Data Demo, belum ada di model)' : ''} · Tahap: ${esc(e.stages.join(' → '))}<br>Histori: ${hist}</p></section>
      </div>
      <div>
        <section class="nv05-box"><h3>Foto Presensi</h3>${e.photo ? `<img class="nv05-photo" src="${SELFIE(e)}" alt="Foto simulasi presensi ${esc(e.name)} (bukan foto asli)">` : '<div class="nv05-nophoto" data-nv05-nophoto>Foto Tidak Tersedia</div>'}</section>
        <section class="nv05-box"><h3>Catatan</h3><p>${esc(e.note)}${e.late ? `<br>Terlambat ${e.late} menit · lampiran keterlambatan: —` : ''}</p></section>
      </div>
    </div>${e.res && H.ATT ? H.ATT.histBox(e.res) : ''}
    <div class="nv05-df"><button type="button" class="btn ghost" data-nv05-close>Tutup</button></div></dialog>`;
}
function confirmDlg(list) {
  return `<dialog class="pk-dialog nv05-dlg nv05-confirm" data-nv05-dlg aria-labelledby="nv05-cf-t">
    <div class="nv05-dh"><h2 id="nv05-cf-t">Konfirmasi Approval</h2><button type="button" class="btn ghost sm" data-nv05-close aria-label="Tutup">✕</button></div>
    <div class="nv05-cfbody"><p><b data-nv05-cfcount>${list.length} data dipilih</b> · diputuskan satu per satu pada tahap aktif kebijakannya (${esc([...new Set(list.map(e => e.policy))].join(' · '))}, simulasi).</p>
    ${H.table(['Nama', 'Tipe', 'Tanggal & waktu'], list.map(e => [esc(e.name), esc(e.type), `${fmtDate(e.date)} ${e.time} WITA`]))}
    <label class="nv05-reason">Catatan / alasan<textarea data-nv05-reason rows="3" placeholder="Wajib untuk Tolak (aturan existing: minimal 5 karakter)"></textarea></label>
    <p class="nv05-err" data-nv05-err role="alert" hidden></p></div>
    <div class="nv05-df"><button type="button" class="btn ghost" data-nv05-close>Batal</button><button type="button" class="btn ghost nv05-rej" data-nv05-decide="reject">Tolak</button><button type="button" class="btn" data-nv05-decide="approve">Setujui</button></div></dialog>`;
}
const current = () => { const { params } = H.parseHash(); return filtered(hr(), params); };
const findEv = (id) => { const { params } = H.parseHash(); const f = filtered(hr(), { ...params, tab: '', cat: '', bu: '', q: '' }); return f.all.find(e => e.id === id); };
function openDlg(html) {
  document.querySelector('[data-nv05-dlg]')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  const d = document.querySelector('[data-nv05-dlg]');
  d.addEventListener('close', () => d.remove());
  d.showModal(); d.querySelector('[data-nv05-close]')?.focus();
  return d;
}
let pending = [];
function decide(kind) {
  const d = document.querySelector('[data-nv05-dlg]'), err = d.querySelector('[data-nv05-err]');
  const reason = (d.querySelector('[data-nv05-reason]').value || '').trim();
  const fail = (m) => { err.textContent = m; err.hidden = false; };
  if (kind === 'reject' && reason.length < 5) return fail('Alasan penolakan wajib diisi minimal 5 karakter (aturan existing).');
  const h = hr(), evs = pending.map(findEv);
  const bad = evs.filter(e => !e || !canAct(h, e));
  if (bad.length) return fail(`Gagal: ${bad.length} data bukan wewenang tahap aktif atau sudah final. Tidak ada status yang diubah.`);
  const S = srcOf(), dec = S.load(), by = `${HR.roleDef(role()).label} (demo)`, at = `${HR.TODAY} ${new Date().toTimeString().slice(0, 5)}`;
  const status = kind === 'approve' ? 'Disetujui' : 'Ditolak';
  evs.forEach(e => { dec[e.id] = { status, by, at, reason }; });
  if (!S.save(dec)) return fail('Gagal menyimpan keputusan simulasi di browser. Status tidak berubah.');
  SEL = new Set(); pending = [];
  d.close();
  H.render(`${evs.length} data ${status.toLowerCase()} (simulasi). Data berpindah ke tab ${status}.`);
}
function exportXlsx() {
  if (!window.HLX) return;
  const f = current();
  const head = ['No.', 'Nama Karyawan', 'Business Unit', 'Status Persetujuan', 'Tipe Presensi', 'Waktu (Zona Waktu Website)', 'Waktu (Zona Waktu JAENS Mobile)', 'Waktu Asli', 'Waktu Efektif', 'Sumber Perubahan', 'Lokasi', 'IP Address', 'Keterangan', 'Lampiran Keterlambatan'];
  const chg = (e) => { const c = e.res && e.res.src[e.field]; return c ? `${c.kind === 'HRD' ? 'Diedit HRD' : 'Koreksi APR-ATT'} · ${c.label} · ${c.by} · ${c.at}` : '—'; };
  const rows = f.list.map((e, i) => [i + 1, e.name, e.bu, e.status, e.type, `${e.date} ${e.eff || e.time} WITA`, `${e.date} ${e.eff || e.time} WITA`, e.orig || e.time, e.eff || e.time, chg(e), e.lat === null ? 'Data Tidak Tersedia' : `${e.actual || e.siteName} · ${e.dist} m`, e.ip || '—', e.note, e.late ? `Terlambat ${e.late} menit · —` : '—']);
  const info = [['Keterangan', 'Nilai'], ['Sumber', f.S.kind === 'v22' ? 'DEMO MODE v2.2 · dataset simulasi DMO- · bukti sintetis berlabel Simulasi' : 'DATA DEMO / SIMULASI · NP-HAWK-HRD-F2-NV05-001'], ['Periode', `${f.from} s/d ${f.to}`], ['Business Unit', f.bu ? (HR.ENTITIES.find(x => x.id === f.bu) || {}).name : 'Semua yang dapat diakses'], ['Status', TABS.find(t => t[0] === f.tab)[1]], ['Kategori', f.cat || 'Semua'], ['Search', f.q || '—'], ['Role', HR.roleDef(role()).label], ['Struktur kolom', 'Menunggu konfirmasi PIC (C05)']];
  HLX.download(`attendance-approval-${f.from}-${f.to}.xlsx`, HLX.xlsx([{ name: 'Approval Presensi', rows: [head, ...rows], widths: [6, 26, 16, 22, 22, 24, 24, 12, 12, 40, 34, 16, 40, 24] }, { name: 'Info', rows: info, widths: [18, 60] }]), HLX.XLSX_MIME);
}
const onPage = () => H.parseHash().id === 'hrd-att-approval';
const syncSel = () => { const bar = document.querySelector('[data-nv05-selbar]'); if (!bar) return; bar.hidden = !SEL.size; bar.querySelector('[data-nv05-selcount]').textContent = SEL.size; const all = document.querySelector('[data-nv05-all]'); const boxes = [...document.querySelectorAll('[data-nv05-pick]:not(:disabled)')]; if (all) all.checked = boxes.length > 0 && boxes.every(b => b.checked); };
document.addEventListener('change', (ev) => {
  if (!onPage()) return;
  const t = ev.target;
  if (t.matches('[data-nv05-pick]')) { t.checked ? SEL.add(t.dataset.nv05Pick) : SEL.delete(t.dataset.nv05Pick); syncSel(); }
  else if (t.matches('[data-nv05-all]')) { document.querySelectorAll('[data-nv05-pick]:not(:disabled)').forEach(b => { b.checked = t.checked; t.checked ? SEL.add(b.dataset.nv05Pick) : SEL.delete(b.dataset.nv05Pick); }); syncSel(); }
  else if (t.matches('[data-nv05-cat]')) { const { params } = H.parseHash(); H.go('hrd-att-approval', { ...params, cat: t.value, page: '' }); }
});
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-nv05-detail],[data-nv05-close],[data-nv05-process],[data-nv05-one],[data-nv05-decide],[data-nv05-export],[data-nv05-reset],[data-nv05-map],[data-nv05-role]');
  if (!t) return;
  if (t.matches('[data-nv05-close]')) { t.closest('dialog').close(); return; }
  if (t.matches('[data-nv05-decide]')) { decide(t.dataset.nv05Decide); return; }
  if (t.matches('[data-nv05-map]')) { showMap(t.closest('dialog')); return; }
  if (!onPage()) return;
  if (t.matches('[data-nv05-detail]')) { const e = findEv(t.dataset.nv05Detail); if (e) { const d = openDlg(detail(e)); d.dataset.ev = e.id; } return; }
  if (t.matches('[data-nv05-one]')) { pending = [t.dataset.nv05One]; openDlg(confirmDlg([findEv(pending[0])])); return; }
  if (t.matches('[data-nv05-process]')) { pending = [...SEL]; if (pending.length) openDlg(confirmDlg(pending.map(findEv).filter(Boolean))); return; }
  if (t.matches('[data-nv05-export]')) { exportXlsx(); return; }
  if (t.matches('[data-nv05-role]')) { const sel = document.getElementById('role'); if (sel && [...sel.options].some(o => o.value === t.dataset.nv05Role)) { SEL = new Set(); sel.value = t.dataset.nv05Role; sel.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  if (t.matches('[data-nv05-reset]')) { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } SEL = new Set(); H.render('Keputusan simulasi Approval Presensi direset.'); }
});
/* Lihat Map: Leaflet lokal yang sama dengan Pelacakan Lokasi (vendor/leaflet, ubin CARTO) */
let leafletP = null;
const leaflet = () => window.L ? Promise.resolve(window.L) : (leafletP = leafletP || new Promise((res, rej) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(css);
  const s = document.createElement('script'); s.src = 'vendor/leaflet/leaflet.js'; s.onload = () => res(window.L); s.onerror = rej; document.head.appendChild(s);
}));
function showMap(d) {
  const box = d.querySelector('[data-nv05-mapbox]'), e = findEv(d.dataset.ev);
  if (!box || !e || e.lat === null) return;
  box.hidden = !box.hidden; if (box.hidden || box.dataset.ready) return;
  box.dataset.ready = '1';
  leaflet().then((L) => {
    const m = L.map(box, { scrollWheelZoom: false }).setView([e.siteLat, e.siteLng], 16);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 20, subdomains: 'abcd', attribution: '© OpenStreetMap contributors © CARTO' }).addTo(m);
    L.circle([e.siteLat, e.siteLng], { radius: HR2.RADIUS, color: '#1f7a45', weight: 1, fillOpacity: 0.12 }).addTo(m);
    L.circleMarker([e.siteLat, e.siteLng], { radius: 7, color: '#111', fillColor: '#c9a24a', fillOpacity: 1 }).addTo(m).bindTooltip('Lokasi kerja: ' + e.siteName);
    L.circleMarker([e.lat, e.lng], { radius: 7, color: '#fff', fillColor: e.valid === 'out' ? '#c0392b' : '#1f7a45', fillOpacity: 1 }).addTo(m).bindTooltip(`Titik presensi · ${e.dist} m`);
    L.polyline([[e.siteLat, e.siteLng], [e.lat, e.lng]], { color: '#555', dashArray: '4 4', weight: 1 }).addTo(m);
    m.fitBounds(L.latLngBounds([[e.siteLat, e.siteLng], [e.lat, e.lng]]).pad(0.6));
  }).catch(() => { box.textContent = 'Peta tidak dapat dimuat.'; });
}
H.NV05 = { build: (from, to) => build(hr(), from || HR2.DAYS[0], to || HR2.DAYS[HR2.DAYS.length - 1]), KEY, SELFIE, radiusBar, OT, withDec };
})();
