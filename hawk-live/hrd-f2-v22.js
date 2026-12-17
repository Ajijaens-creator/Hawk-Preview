/* JAENS ERP · Portal HRD · NP-HAWK-HRD-F2-NV03-NV04-002 v2.2 Terintegrasi — ISOLATED DEMO MODE (PIC Ayu).
   Revisi Jadwal Kerja (F2-NV03) & Penyelarasan Presensi (F2-NV04). Izin teknis T1 Pak Aji 16 Des 2026.
   Keputusan bisnis: PC01–PC06, P01–P19, N1–N12 (PIC Confirmation R1–R4). Guard RBAC hanya-HRD (C4) BELUM diterapkan:
   akses kelola memakai aturan NV03 existing sampai PIC mengonfirmasi cakupan role dan T1 mencakup C4.
   - Dataset simulasi terisolasi Okt–Nov 2026: 200 karyawan fiktif (DMO-0001…0200), dibangkitkan deterministik saat runtime.
     Tidak membaca/menulis HR.people, HR2.attendance, f2.schedules, saldo cuti, Payroll F7, APR-ATT/LEAVE/SHIFT
     atau kalender perusahaan. HR.TODAY (13 Nov 2026) tidak diubah.
   - Perubahan pengguna (Jadwal Tetap, Jadwal Shift, master, import, lock Payroll simulasi) disimpan di localStorage
     'hawk.hrd.v22.sim.v1' dan hanya dibaca halaman ini. Pemilih sumber data 'hawk.hrd.v22.src' (N11).
   - Rumus Ringkasan v2.2 hanya untuk dataset ini (P18). Dataset existing 7–13 Nov tetap memakai halaman existing. */
(() => {
const H = window.HL;
if (!H || typeof HR === 'undefined' || typeof HR2 === 'undefined' || !H.REGISTRY['hrd-schedule'] || !H.REGISTRY['hrd-presence']) return;
const { esc, qs } = H;
const KEY = 'hawk.hrd.v22.sim.v1', SRC_KEY = 'hawk.hrd.v22.src';
const TODAY = HR.TODAY, D0 = '2026-10-01', D1 = '2026-11-30', EFF0 = '2026-10-01';
const TOL = 30, BRK = 60, BASE_TARGET = 26, PER = 25;
/* C4 OPEN: sama dengan akses kelola NV03 existing (hrd-f2-schedule.js EDIT_ROLES). Dipersempit ke HRD setelah C4 disetujui. */
const MANAGE_ROLES = ['hrd', 'hrd-ops', 'outlet-spv', 'ops-manager'];
const PH_SIM = [{ date: '2026-10-21', name: 'PH Simulasi — Demo Mode (weekday)' }, { date: '2026-10-31', name: 'PH Simulasi — Demo Mode (weekend)' }];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYN = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS7 = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const COLORS = [['biru', 'Biru'], ['hijau', 'Hijau'], ['oranye', 'Oranye'], ['ungu', 'Ungu'], ['emas', 'Emas'], ['merah', 'Merah'], ['abu', 'Abu-abu']];
const BUS_ = () => HR.ENTITIES.map(e => [e.id, e.name]); /* T1-d: nama BU dari master (hrd-model.js / Master Organisasi) */

/* ---------- utilitas tanggal & waktu ---------- */
const pad = (n) => String(n).padStart(2, '0');
const addD = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dowOf = (d) => new Date(d + 'T00:00:00Z').getUTCDay();
const monIdx = (d) => (dowOf(d) + 6) % 7;
const diffD = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const mDays = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
const nextM = (m) => { const y = +m.slice(0, 4), mo = +m.slice(5, 7); return mo === 12 ? `${y + 1}-01` : `${y}-${pad(mo + 1)}`; };
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && addD(d, 0) === d;
const isWeekend = (d) => [0, 6].includes(dowOf(d));
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
const hhmm = (m) => { m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const dot = (t) => t ? t.replace(':', '.') : '—';
const fmtDate = (d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const longDate = (d) => `${DAYN[dowOf(d)]}, ${fmtDate(d)}`;
const mondayOf = (d) => addD(d, -monIdx(d));
const range = (a, b) => { const o = []; for (let d = a; d <= b; d = addD(d, 1)) o.push(d); return o; };
const hsh = (a, b) => { let x = Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663); x = Math.imul(x ^ (x >>> 13), 1274126177); return (x ^ (x >>> 16)) >>> 0; };
const fmt2 = (v) => v === null || v === undefined || !isFinite(v) ? 'N/A' : (Math.round(v * 100) / 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pctTxt = (v) => v === null || v === undefined || !isFinite(v) ? 'N/A' : `${fmt2(v)}%`;
const role = () => H.prefs.role;
const chip = (t, tone = '') => `<span class="status-chip ${tone}">${esc(t)}</span>`;
const NA = '<span class="prs-na v22-na" title="Sumber data belum tersedia">Data Unavailable</span>';
const actor = () => (H.HOOKS.actor ? H.HOOKS.actor() : null) || `${HR.roleDef(role()).label} (demo)`;
const stamp = () => `${TODAY} ${new Date().toTimeString().slice(0, 5)}`;

/* ---------- master default (seed simulasi) ---------- */
const MS0 = [
  { id: 'DO', name: 'Day Off', color: 'abu', locked: true, status: 'Aktif', v: [{ eff: '2000-01-01', start: '00:00', end: '23:59' }] },
  { id: 'JKT', name: 'Jam Kantor', color: 'hijau', status: 'Aktif', v: [{ eff: '2000-01-01', start: '09:00', end: '17:00' }] },
  { id: 'PAGI', name: 'Pagi', color: 'biru', status: 'Aktif', src: 'existing', v: [{ eff: '2000-01-01', start: '09:00', end: '17:00' }] },
  { id: 'SORE', name: 'Sore', color: 'oranye', status: 'Aktif', src: 'existing', v: [{ eff: '2000-01-01', start: '13:00', end: '21:00' }] },
  { id: 'MALAM', name: 'Malam', color: 'ungu', status: 'Aktif', src: 'existing', v: [{ eff: '2000-01-01', start: '17:00', end: '22:00' }] },
  { id: 'KANTOR', name: 'Kantor (existing)', color: 'emas', status: 'Aktif', src: 'existing', v: [{ eff: '2000-01-01', start: '08:30', end: '16:30' }] },
  { id: 'MLX', name: 'Malam Lintas Hari', color: 'merah', status: 'Aktif', v: [{ eff: '2000-01-01', start: '22:00', end: '06:00' }] }
];
const JK0 = [{ id: 'JK-KANTOR', name: 'Jadwal Kantor', status: 'Aktif', v: [{ eff: EFF0, days: Array(7).fill('JKT') }] }];
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---------- simpanan simulasi ---------- */
/* dec/corr/elog: Approval Presensi Demo Mode, koreksi APR-ATT simulasi dan edit HRD (NP-HAWK-HRD-F2-NV04-NV05-001) */
const fresh = () => ({ v: 1, shift: {}, assign: {}, ms: clone(MS0), jk: clone(JK0), log: [], imports: [], lock: { '2026-10': true, '2026-11': false }, seq: 1, dec: {}, corr: [], elog: [] });
let MEMO = null, CACHE = new Map(), IDX = null;
const load = () => {
  if (MEMO) return MEMO;
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); MEMO = v && v.v === 1 ? { ...fresh(), ...v } : fresh(); } catch (e) { MEMO = fresh(); }
  return MEMO;
};
const store = (s) => { CACHE = new Map(); IDX = null; MEMO = s; try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } };
const resetSim = () => { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } MEMO = null; CACHE = new Map(); IDX = null; };
const srcPref = () => { try { return localStorage.getItem(SRC_KEY) === 'existing' ? 'existing' : 'v22'; } catch (e) { return 'v22'; } };
const setSrc = (v) => { try { localStorage.setItem(SRC_KEY, v); } catch (e) { /* abaikan */ } };
const logAdd = (s, e) => { s.log.unshift({ id: 'V22-LOG-' + String(s.seq++).padStart(4, '0'), at: stamp(), by: actor(), ...e }); };

/* ---------- dataset simulasi (deterministik) ---------- */
const FIRST = ['Putu', 'Gede', 'Wayan', 'Made', 'Kadek', 'Komang', 'Nyoman', 'Ketut', 'Luh', 'Dewa', 'Ayu', 'Gusti', 'Agung', 'Bagus', 'Dian', 'Rina', 'Indah', 'Wulan', 'Tirta', 'Sekar'];
const LAST = ['Ari', 'Sari', 'Adi', 'Pratama', 'Wijaya', 'Putri', 'Saputra', 'Lestari', 'Dewi', 'Santika', 'Yasa', 'Arta', 'Mahendra', 'Suarni', 'Antara', 'Kusuma', 'Permana', 'Astuti', 'Sanjaya', 'Utami'];
const KPOS = [['POS-HRO', 'DIV-HRD'], ['POS-ACC', 'DIV-FA'], ['POS-FIN', 'DIV-FA'], ['POS-CRT', 'DIV-MKT'], ['POS-SOC', 'DIV-MKT'], ['POS-HRM', 'DIV-HRD']];
const OPOS = ['POS-THR', 'POS-THR', 'POS-THR', 'POS-RCP', 'POS-SPV'];
const OCT_FIX = {
  /* Fixture Ringkasan Oktober 2026 (Final Readiness §5.1): W = hadir weekday, E = hadir weekend, C/S/I = cuti/sakit/izin disetujui,
     P = PH tanpa kerja, M = tanpa presensi (Mangkir), L = hadir terlambat 09.45. Hari 1..31. */
  1: { C: [6, 7], S: [4], M: [11, 18, 24, 25], P: [], L: [1, 2] },
  2: { C: [], S: [], M: [4, 11, 18, 25], P: [31], L: [5] },
  3: { C: [8], S: [], M: [4, 11, 18, 24, 25], P: [21], L: [1, 2, 5] },
  4: { C: [12, 13], S: [14], I: [24], M: [4, 11, 18, 25], P: [21, 31], L: [1, 2] }
};
let DS = null;
function dataset() {
  if (DS) return DS;
  const emps = [];
  for (let i = 1; i <= 200; i++) {
    const kantor = i <= 60, id = 'DMO-' + String(i).padStart(4, '0');
    const name = i === 1 ? 'Putu Ari' : i === 2 ? 'Gede Ari' : i === 3 ? 'Wayan Sari' : i === 4 ? 'Made Adi' : `${FIRST[i % 20]} ${LAST[Math.floor(i / 20) % 20]}`;
    const kp = KPOS[i % KPOS.length], loc = kantor ? HR.HQ.id : HR.OUTLETS[i % HR.OUTLETS.length].id;
    const join = i === 195 ? '2026-11-05' : i === 196 ? '2026-10-20' : `2025-${pad(1 + i % 12)}-${pad(1 + (i * 7) % 27)}`;
    emps.push({ i, id, name, jenis: kantor ? 'Kantor' : 'Operasional', entity: kantor ? 'ENT-HQ' : 'ENT-SPA', loc, division: kantor ? kp[1] : 'DIV-OPS', position: kantor ? kp[0] : OPOS[i % OPOS.length], join, resign: i === 197 ? '2026-11-12' : null, doDow: [1, 2, 5, 6, 0][i % 5] });
  }
  const shift = new Map(), att = new Map(), leave = [];
  const K = (e, d) => e.id + '|' + d;
  /* Jadwal Shift dasar: karyawan operasional punya shift harian + 1 DO terjadwal per minggu (bukan Rabu/Kamis) */
  emps.forEach(e => range(D0, D1).forEach(d => {
    if (e.jenis === 'Operasional') {
      if (e.i === 198 && d >= '2026-11-02' && d <= '2026-11-06') return; /* N12: tanpa referensi shift */
      if (dowOf(d) === e.doDow) { shift.set(K(e, d), 'DO'); return; }
      const wk = Math.floor(diffD('2026-09-28', d) / 7);
      shift.set(K(e, d), ['PAGI', 'SORE', 'PAGI', 'MALAM'][(e.i + wk) % 4]);
    } else if (e.i >= 5 && e.i <= 8 && d >= '2026-11-01' && dowOf(d) === 0) shift.set(K(e, d), 'DO');
  }));
  [181, 182, 183, 184, 185].forEach(i => shift.set(K(emps[i - 1], '2026-11-12'), 'MLX'));
  DS = { emps, byId: new Map(emps.map(e => [e.id, e])), shift, att, leave };
  const refBase = (e, d) => { const c = shift.get(K(e, d)) || 'JKT'; const s = MS0.find(x => x.id === c); return { code: c, start: s.v[0].start, end: s.v[0].end, isDO: c === 'DO' }; };
  const put = (e, d, a) => att.set(K(e, d), a);
  const lv = (e, d, cat, status = 'Disetujui') => leave.push({ id: `LV-V22-${String(leave.length + 1).padStart(4, '0')}`, emp: e.id, cat, date: d, status });
  const present = (e, d, delay, k) => { const r = refBase(e, d), st = r.isDO ? 540 : mins(r.start); const end = r.isDO ? 1020 : mins(r.end); put(e, d, { in: hhmm(st + delay), out: d === TODAY ? null : hhmm(end + (k % 9)) }); };
  emps.forEach(e => range(D0, TODAY).forEach((d, x) => {
    if (d < e.join || (e.resign && d > e.resign)) return;
    if (d === '2026-11-11' || d === '2026-11-12') return;
    if (e.i <= 4 && d <= '2026-10-31') return;
    const k = hsh(e.i, x) % 100, r = refBase(e, d);
    if (d === TODAY && k >= 55) return; /* hari berjalan: sebagian belum presensi */
    if (e.jenis === 'Kantor') {
      if (r.isDO) return;
      if (dowOf(d) === 0 && k < 75) return;
      if (k === 90 && !isWeekend(d) && d < TODAY) return lv(e, d, 'Cuti');
      if (k === 91 && d < TODAY) return lv(e, d, 'Sakit');
      if (k === 92 && d < TODAY) return lv(e, d, 'Izin');
      if (k === 93 || k === 94) return;
      present(e, d, k % 23 === 0 ? 31 + k % 40 : -10 + k % 25, k);
    } else {
      if (r.isDO) { if (k < 4) put(e, d, { in: '09:02', out: d === TODAY ? null : '17:00' }); return; }
      if (k === 95 && d < TODAY) return lv(e, d, 'Cuti');
      if (k === 96 && d < TODAY) return lv(e, d, 'Sakit');
      if (k === 97 && d < TODAY) return lv(e, d, 'Izin');
      if (k >= 98) return;
      present(e, d, k % 19 === 0 ? 35 + k % 20 : -10 + k % 20, k);
    }
  }));
  /* Fixture Oktober 4 karyawan (DMO-0001…0004, Jadwal Kantor) */
  [1, 2, 3, 4].forEach(i => {
    const e = emps[i - 1], f = OCT_FIX[i];
    range(D0, '2026-10-31').forEach(d => {
      const n = +d.slice(8);
      if ((f.C || []).includes(n)) return lv(e, d, 'Cuti');
      if ((f.S || []).includes(n)) return lv(e, d, 'Sakit');
      if ((f.I || []).includes(n)) return lv(e, d, 'Izin');
      if (f.M.includes(n) || f.P.includes(n)) return;
      put(e, d, { in: f.L.includes(n) ? '09:45' : '08:55', out: '17:05' });
    });
  });
  /* Fixture harian H1 · Rabu 11 Nov 2026: 200 / Hadir 145 (12 terlambat) / Cuti 5 / Sakit-Izin 4 / Mangkir 46 / Belum 0 */
  const perm = (salt, list) => [...list].sort((a, b) => hsh(a.i, salt) - hsh(b.i, salt) || a.i - b.i);
  perm(999, emps).forEach((e, x) => {
    const d = '2026-11-11';
    if (x < 145) present(e, d, x < 12 ? 40 : -5, x);
    else if (x < 150) lv(e, d, 'Cuti');
    else if (x < 152) lv(e, d, 'Sakit');
    else if (x < 154) lv(e, d, 'Izin');
  });
  /* Fixture harian H2 · Kamis 12 Nov 2026: 3 shift lintas tengah malam tanpa Clock In = Belum Ada Status (dinilai 14 Nov) */
  [184, 185].forEach(i => put(emps[i - 1], '2026-11-12', { in: '22:00', out: '06:00' }));
  perm(998, emps.filter(e => e.i < 181 || e.i > 185)).forEach((e, x) => {
    const d = '2026-11-12';
    if (x < 148) present(e, d, x < 10 ? 45 : -5, x);
    else if (x < 153) lv(e, d, 'Cuti');
    else if (x < 155) lv(e, d, 'Sakit');
    else if (x < 157) lv(e, d, 'Izin');
  });
  /* Contoh toleransi N7 (Selasa 10 Nov, Jadwal Kantor 09.00) dan presensi ganda (Senin 9 Nov) */
  ['09:15', '09:30', '09:31', '09:45', '10:00'].forEach((t, x) => { const e = emps[10 + x]; leave.splice(0, leave.length, ...leave.filter(l => !(l.emp === e.id && l.date === '2026-11-10'))); put(e, '2026-11-10', { in: t, out: '17:05' }); });
  { const e = emps[9]; leave.splice(0, leave.length, ...leave.filter(l => !(l.emp === e.id && l.date === '2026-11-09'))); put(e, '2026-11-09', { in: '08:58', out: '17:02', dup: ['08:58', '13:01'] }); }
  /* Cuti menunggu persetujuan & ditolak: tidak otomatis menjadi Cuti (T38) */
  [[20, '2026-11-04', 'Menunggu Persetujuan'], [21, '2026-11-05', 'Ditolak']].forEach(([i, d, st]) => { const e = emps[i - 1]; att.delete(K(e, d)); leave.splice(0, leave.length, ...leave.filter(l => !(l.emp === e.id && l.date === d))); lv(e, d, 'Cuti', st); });
  /* Missing Clock Out (tanggal lampau) */
  emps.filter(e => e.i % 37 === 0).forEach(e => { const a = att.get(K(e, '2026-11-06')); if (a) a.out = null; });
  DS.leaveMap = new Map(leave.filter(l => l.status === 'Disetujui').map(l => [l.emp + '|' + l.date, l]));
  return DS;
}

/* ---------- master & referensi jadwal ---------- */
const verAt = (vs, d) => { let r = null; vs.forEach(v => { if (v.eff <= d && (!r || v.eff >= r.eff)) r = v; }); return r; };
const msOf = (id) => load().ms.find(s => s.id === id);
const shiftVer = (id, d) => { const s = msOf(id); if (!s) return null; const v = verAt(s.v, d) || s.v[0]; return { id, name: s.name, color: s.color, start: v.start, end: v.end, cross: id !== 'DO' && mins(v.end) < mins(v.start), isDO: id === 'DO' }; };
const jkOf = (id) => load().jk.find(j => j.id === id);
const assignList = (emp) => [{ jk: 'JK-KANTOR', eff: EFF0, seed: true }, ...(load().assign[emp] || [])];
const assignAt = (emp, d) => verAt(assignList(emp).map(a => ({ ...a })), d);
const shiftEntry = (emp, d) => { const s = load().shift, k = emp + '|' + d; if (Object.prototype.hasOwnProperty.call(s, k)) return s[k]; return dataset().shift.get(k) || null; };
function refOf(emp, d) {
  const sc = shiftEntry(emp, d);
  if (sc) { const s = shiftVer(sc, d); if (s) return { kind: 'shift', code: sc, ...s, label: s.name }; }
  const a = assignAt(emp, d); if (!a) return null;
  const jk = jkOf(a.jk), v = jk ? verAt(jk.v, d) : null; if (!v) return null;
  const s = shiftVer(v.days[monIdx(d)], d); if (!s) return null;
  return { kind: 'tetap', jk: a.jk, jkName: jk.name, code: s.id, ...s, label: `${jk.name}${s.isDO ? ' · Libur' : ''}` };
}
const phOf = (d) => PH_SIM.find(p => p.date === d) || null;
const empOf = (id) => dataset().byId.get(id);
const active = (e, d) => d >= e.join && (!e.resign || d <= e.resign);
/* P05/N1: dinilai H+1 setelah tanggal berakhirnya shift (lintas tengah malam berakhir besok) */
const assessed = (emp, d, ref = refOf(emp, d)) => addD(ref && ref.cross ? addD(d, 1) : d, 1) <= TODAY;
const attOf = (emp, d) => d > TODAY ? null : dataset().att.get(emp + '|' + d) || null;
const leaveOf = (emp, d) => dataset().leaveMap.get(emp + '|' + d) || null;
/* N7/N12: toleransi 30 menit; menit terlambat dihitung dari jam mulai shift yang valid */
const lateMin = (inT, start) => { if (!inT || !start) return null; const m = mins(inT) - mins(start), mm = m < -720 ? m + 1440 : m; return mm > TOL ? mm : 0; };
function statusOf(emp, d) {
  const k = emp + '|' + d; if (CACHE.has(k)) return CACHE.get(k);
  const e = empOf(emp), ref = refOf(emp, d), r = { emp, d, ref, a: null, late: 0, lateNA: false, st: '', ass: false, ph: phOf(d) };
  if (!active(e, d)) r.st = 'Tidak Aktif';
  else {
    const lv = leaveOf(emp, d), a0 = attOf(emp, d);
    const res = a0 && H.ATT ? resOf(emp, d, a0) : null;
    const a = res && (res.src.in || res.src.out) ? { ...a0, in: res.eff.in, out: res.eff.out } : a0;
    r.res = res;
    r.ass = assessed(emp, d, ref);
    if (lv) r.st = lv.cat;
    else if (a && a.in) {
      r.st = 'Hadir'; r.a = a;
      const useRef = ref && !ref.isDO && (ref.kind === 'shift' || e.jenis === 'Kantor');
      if (useRef) r.late = lateMin(a.in, ref.start);
      else if (a.lateFix !== undefined) r.late = a.lateFix;
      else { r.late = 0; r.lateNA = true; }
    } else if (d > TODAY || !r.ass) r.st = 'Belum Ada Status';
    else if (r.ph) r.st = 'PH';
    else if (ref && ref.isDO) r.st = 'DO';
    else r.st = 'Mangkir';
  }
  CACHE.set(k, r); return r;
}
/* P14/P15/N9/N10: Target = 26 × hari kalender terpilih ÷ hari kalender bulan, per bulan lalu dijumlah.
   Karyawan baru dihitung sejak Join Date (tanpa prorate ganda); bulan resign basis 26; bulan sesudahnya 0.
   N13 (Join & Resign di bulan yang sama) belum diputuskan PIC: dikembalikan null, dataset tidak memuat kasus ini. */
function target(from, to, join, resign) {
  if (join && resign && join.slice(0, 7) === resign.slice(0, 7)) return null;
  let t = 0;
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextM(m)) {
    if (resign && m > resign.slice(0, 7)) continue;
    const md = mDays(m), ms = `${m}-01`, me = `${m}-${pad(md)}`;
    const a = [from, ms, join || ms].sort().pop(), b = [to, me].sort()[0];
    if (a <= b) t += BASE_TARGET * (diffD(a, b) + 1) / md;
  }
  return t;
}
/* P16/N10: Hari Kalender Aktif = hari dalam periode, sejak Join s.d. Resign, yang sudah selesai dinilai (PH termasuk) */
const activeDays = (emp, from, to) => range(from, to).filter(d => { const s = statusOf(emp, d); return s.st !== 'Tidak Aktif' && s.ass && d <= TODAY; }).length;
function sumRow(e, from, to) {
  const rs = range(from, to).map(d => statusOf(e.id, d)), n = (f) => rs.filter(f).length;
  const hadir = rs.filter(r => r.st === 'Hadir');
  const hk = hadir.filter(r => !isWeekend(r.d)).length, hbk = hadir.length - hk;
  const tgt = target(from, to, e.join, e.resign), act = activeDays(e.id, from, to), mk = n(r => r.st === 'Mangkir' && r.ass);
  const lateD = hadir.filter(r => r.late > 0).length;
  const worked = hadir.filter(r => r.a.in && r.a.out).reduce((s, r) => { let m = mins(r.a.out) - mins(r.a.in); if (m < 0) m += 1440; return s + m - BRK; }, 0);
  return { e, emp: e.id, name: e.name, bu: buName(e), outlet: HR.locName(e.loc), days: rs.length, target: tgt, hk, hbk, actual: hadir.length, active: act,
    cuti: n(r => r.st === 'Cuti'), sakit: n(r => r.st === 'Sakit'), izin: n(r => r.st === 'Izin'), mangkir: mk, belum: n(r => r.st === 'Belum Ada Status' && r.d <= TODAY),
    otOk: hadir.reduce((s, r) => { const o = otOf(e.id, r.d); return s + (o && o.status === 'Disetujui' ? o.min : 0); }, 0), corrected: hadir.filter(r => r.res && (r.res.corr || r.res.hrd)).length,
    miss: hadir.filter(r => !r.a.out && r.d < TODAY).length, lateD, lateMin: hadir.reduce((s, r) => s + (r.late || 0), 0), lateNA: hadir.filter(r => r.lateNA).length, worked, brk: hadir.length * BRK,
    pctH: tgt ? hadir.length / tgt * 100 : null, pctM: act ? mk / act * 100 : null, pctL: hadir.length ? lateD / hadir.length * 100 : null };
}
const buName = (e) => (BUS_().find(b => b[0] === e.entity) || [, 'Unassigned'])[1];
const posName = (e) => HR.pos(e.position)?.name || e.position;
const divName = (id) => (HR.DIVISIONS.find(x => x.id === id) || { name: id }).name;

/* ---------- akses (memakai cakupan role existing, tanpa mengubah ROLE_DEFS) ---------- */
const canView = () => HR.can(role(), 'people');
const inScope = (e) => { const s = HR.roleDef(role()).scope; if (s === 'all') return true; const [k, id] = String(s).split(':'); if (k === 'division') return e.division === id; if (k === 'outlet') return e.loc === id; return false; };
const canManage = () => canView() && MANAGE_ROLES.includes(role());
const scoped = () => dataset().emps.filter(inScope);
const locked = (d) => !!load().lock[d.slice(0, 7)];
/* P06/N4: perubahan Jadwal Shift diblokir bila ada presensi, cuti disetujui, Payroll terkunci (simulasi) atau sudah dinilai */
function protect(emp, d) {
  if (d < D0 || d > D1) return 'Di luar periode dataset simulasi (1 Okt – 30 Nov 2026)';
  const e = empOf(emp); if (!active(e, d)) return 'Karyawan tidak aktif pada tanggal ini';
  if (attOf(emp, d)) return 'Sudah memiliki presensi';
  if (leaveOf(emp, d)) return `Terdapat ${leaveOf(emp, d).cat.toLowerCase()} yang disetujui`;
  if (locked(d)) return 'Periode Payroll terkunci (simulasi)';
  if (assessed(emp, d)) return 'Tanggal sudah melewati batas penilaian presensi';
  return null;
}

/* ---------- Integrasi Approval × Presensi Demo Mode (NP-HAWK-HRD-F2-NV04-NV05-001, T1 16 Des 2026) ----------
   Waktu efektif DMO = resolver H.ATT atas: waktu asli dataset + koreksi APR-ATT simulasi yang disetujui + edit HRD (Time Picker),
   urut stempel finalisasi. Bukti aktivitas (foto, perangkat, IP, koordinat), lembur dan kunjungan klien adalah sintetis
   berlabel Simulasi (S04); tidak dipakai di dataset Existing. Fixture R4 (Okt, H1, H2) tidak disentuh. */
const EDIT_ROLES = ['hrd', 'hrd-ops'];
function chgIdx() {
  if (IDX) return IDX;
  IDX = new Map(); const s = load();
  const put = (k, c) => { if (!IDX.has(k)) IDX.set(k, []); IDX.get(k).push(c); };
  (s.corr || []).forEach((c, i) => put(c.emp + '|' + c.date, { kind: 'APR-ATT', ref: c.id, label: `Koreksi ${c.id} (APR-ATT simulasi)`, fields: c.after, before: c.before, by: c.dec ? c.dec.by : c.by, at: c.dec ? c.dec.at : c.created, fts: c.dec ? c.dec.fts : null, fseq: c.dec ? c.dec.fseq : null, applied: c.status === 'Disetujui', status: c.status, lrank: 0, li: i }));
  [...(s.elog || [])].reverse().forEach((l, i) => put(l.emp + '|' + l.date, { kind: 'HRD', ref: l.id, label: l.src, fields: { [l.field]: l.after }, by: l.by, at: l.at, fts: l.fts || null, fseq: l.fseq || null, lrank: 1, li: i, status: 'Tersimpan' }));
  return IDX;
}
function resOf(emp, d, a0 = attOf(emp, d)) {
  if (!H.ATT) return null;
  return H.ATT.resolve({ in: a0 ? a0.in : null, out: a0 ? a0.out : null, bs: null, be: null }, chgIdx().get(emp + '|' + d) || []);
}
/* Fixture sintetis lembur (12 menunggu, 6 disetujui, 4 ditolak) dan kunjungan klien (6) — E8, di luar fixture R4 */
let XT = null;
function xtra() {
  if (XT) return XT;
  const ds = dataset(), ot = new Map(), vis = [];
  const dates = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10'];
  const plan = [...Array(12).fill('Menunggu Persetujuan'), ...Array(6).fill('Disetujui'), ...Array(4).fill('Ditolak')];
  for (let i = 61, k = 0; i <= 200 && k < plan.length; i++) {
    const e = ds.emps[i - 1], d = dates[i % dates.length], a = ds.att.get(e.id + '|' + d), sc = ds.shift.get(e.id + '|' + d);
    if (!a || !a.out || !sc || ['DO', 'MLX'].includes(sc) || ds.leaveMap.has(e.id + '|' + d)) continue;
    ot.set(e.id + '|' + d, { min: [60, 90, 120][i % 3], base: plan[k] }); k++;
  }
  for (let i = 41, k = 0; i <= 60 && k < 6; i++) {
    const e = ds.emps[i - 1], d = '2026-11-05', a = ds.att.get(e.id + '|' + d);
    if (!a || !a.out || ds.leaveMap.has(e.id + '|' + d)) continue;
    vis.push({ id: `V22-VIS-${pad(k + 1)}`, emp: e.id, date: d, in: '13:00', out: '14:30', client: `Klien Simulasi ${'ABCDEF'[k]}`, flagged: k === 0 }); k++;
  }
  XT = { ot, vis }; return XT;
}
const DEVICES = ['JAENS Mobile · Android (Samsung Galaxy A14)', 'JAENS Mobile · iOS (iPhone 12)', 'JAENS Mobile · Android (OPPO A57)', 'JAENS Mobile · Android (Xiaomi Redmi 12)'];
const moveP = (lat, lng, m, deg) => [lat + (m * Math.cos(deg * Math.PI / 180)) / 111320, lng + (m * Math.sin(deg * Math.PI / 180)) / (111320 * Math.cos(lat * Math.PI / 180))];
const siteOfE = (e) => { const id = HR2.SITES[e.loc] ? e.loc : 'LOC-HQ'; return { id, ...HR2.SITES[id] }; };
const ABBR = (t) => t.split(' ').map(w => w[0]).join('');
/* Event aktivitas sintetis satu karyawan-tanggal (bentuk sama dengan event Approval Presensi existing) */
function empEvents(e, d) {
  if (d > TODAY || d < D0 || d > D1) return [];
  const r = statusOf(e.id, d); if (!r.a || !r.a.in) return [];
  const raw = attOf(e.id, d), site = siteOfE(e), x = diffD(D0, d), out = [], R0 = HR2.RADIUS;
  const geo = (k) => { const h = hsh(e.i * 7 + k, x), far = h % 29 === 0, m = far ? 180 + h % 220 : 8 + h % 110, [la, ln] = moveP(site.lat, site.lng, m, h % 360); return { lat: la, lng: ln, dist: Math.round(HR2.dist ? HR2.dist(site.lat, site.lng, la, ln) : m), far }; };
  const ip = (k) => { const h = hsh(e.i, x + k); return h % 5 === 4 ? { ip: `114.122.${(e.i * 7) % 200 + 20}.${h % 250 + 2}`, office: false } : { ip: `10.30.${e.i % 8}.${h % 240 + 10}`, office: true }; };
  const add = (type, time, k, extra = {}) => {
    const g = geo(k), valid = g.dist <= R0 ? 'in' : 'out';
    out.push({ id: `SIM-${d.replace(/-/g, '')}-${e.id}-${ABBR(type)}`, emp: e.id, name: e.name, bu: buName(e), buId: e.entity, date: d, time, type, cat: type.includes('Lembur') ? 'Lembur' : type.includes('Kunjungan') ? 'Kunjungan Klien' : type.includes('Istirahat') ? 'Istirahat' : 'Presensi',
      siteName: site.name, siteLat: site.lat, siteLng: site.lng, lat: g.lat, lng: g.lng, dist: g.dist, valid, actual: valid === 'out' ? 'Di luar titik kerja (simulasi)' : 'Sekitar ' + site.name,
      device: DEVICES[e.i % DEVICES.length] + ' (simulasi)', ...ip(k), photo: true, note: valid === 'out' ? 'Di luar radius (simulasi)' : '—', late: 0, base: valid === 'out' ? 'Menunggu Persetujuan' : 'Disetujui', auto: valid !== 'out', dmo: true, ...extra });
  };
  add('Presensi Masuk', raw.in, 1, r.late > 0 ? { late: r.late } : {});
  if (raw.out) add('Presensi Keluar', raw.out, 2);
  const o = xtra().ot.get(e.id + '|' + d);
  if (o && r.ref && !r.ref.isDO) {
    const st = mins(r.ref.end), ex = { sim: true, auto: false, base: o.base, note: o.base === 'Ditolak' ? 'Lembur tidak sesuai permintaan (simulasi)' : `Lembur ${o.min} menit (simulasi)`, otMin: o.min };
    add('Mulai Lembur', hhmm(st), 3, { ...ex, valid: 'in' }); add('Selesai Lembur', hhmm(st + o.min), 4, { ...ex });
    out.slice(-2).forEach(v => { v.valid = 'in'; v.actual = 'Sekitar ' + site.name; v.dist = Math.min(v.dist, R0 - 10); });
  }
  xtra().vis.filter(v => v.emp === e.id && v.date === d).forEach(v => {
    add('Mulai Kunjungan Klien', v.in, 5, { siteName: v.client, note: `Kunjungan ${v.client} · ${v.id} (simulasi)`, visit: v.id, base: v.flagged ? 'Menunggu Persetujuan' : 'Disetujui', auto: !v.flagged });
    add('Selesai Kunjungan Klien', v.out, 6, { siteName: v.client, note: `Kunjungan ${v.client} · ${v.id} (simulasi)`, visit: v.id, base: v.flagged ? 'Menunggu Persetujuan' : 'Disetujui', auto: !v.flagged, photo: false });
    out.slice(-2).forEach(ev => { ev.valid = v.flagged ? 'out' : 'in'; ev.actual = v.client; });
  });
  const otEnd = out.find(v => v.type === 'Selesai Lembur');
  out.forEach(v => {
    const f = H.ATT && H.ATT.TYPE_F[v.type];
    if (f && r.res) { v.field = f; v.res = r.res; v.orig = v.time; v.eff = r.res.eff[f] || v.time; v.att = `ATT-${d.replace(/-/g, '')}-${e.id}`; }
    if (v.type === 'Presensi Keluar' && otEnd) { v.otEnd = otEnd.time; v.otRef = otEnd; }
  });
  return out;
}
function events(from, to) {
  const out = [], list = scoped();
  range(from < D0 ? D0 : from, to > TODAY ? TODAY : to).forEach(d => list.forEach(e => { if (active(e, d)) out.push(...empEvents(e, d)); }));
  return out;
}
const decLoad = () => ({ ...(load().dec || {}) });
const decSave = (v) => { const s = load(); s.dec = v; return store(s); };
/* Kewenangan simulasi meniru aturan existing: APR-ATT tahap Supervisor (Supervisor outlet sesuai cakupan atau Operational Manager),
   lembur APR-OT simulasi = Manager HRD. ROLE_DEFS tidak diubah. */
const supOk = (emp) => role() === 'ops-manager' || (role() === 'outlet-spv' && inScope(empOf(emp)));
const canDecide = (e) => !!e && e.status === 'Menunggu Persetujuan' && (e.cat === 'Lembur' ? role() === 'hrd' : supOk(e.emp));
const otOf = (emp, d) => { const o = xtra().ot.get(emp + '|' + d); if (!o) return null; const dec = load().dec[`SIM-${d.replace(/-/g, '')}-${emp}-SL`]; return { min: o.min, status: dec ? dec.status : o.base }; };
const pendCorr = (emp, d) => (load().corr || []).find(c => c.emp === emp && c.date === d && c.status === 'Menunggu Persetujuan');
/* Proteksi edit/koreksi DMO: mengikuti lock Payroll simulasi (ketentuan 7) */
function editProt(emp, d) {
  if (d < D0 || d > D1) return 'Di luar periode dataset simulasi';
  if (d > TODAY) return 'Tanggal mendatang';
  if (leaveOf(emp, d)) return `${leaveOf(emp, d).cat} disetujui`;
  if (locked(d)) return 'Periode Payroll terkunci (simulasi)';
  if (pendCorr(emp, d)) return `Koreksi ${pendCorr(emp, d).id} menunggu review di Approval Presensi`;
  return '';
}
const canEdit = () => canView() && EDIT_ROLES.includes(role());

H.V22 = { KEY, SRC_KEY, TODAY, D0, D1, addD, target, activeDays, statusOf, refOf, lateMin, sumRow, protect, dataset, load, empOf, assessed, srcPref,
  events, decLoad, decSave, canDecide, resOf, otOf, xtra, useV22: (p) => canView() && srcPref() === 'v22' && !deepExisting(p || {}) && !(p && (p.view || p.id)), srcBar: (p) => srcBar(p || {}), corrCard: () => corrCard() };

/* ---------- komponen umum ---------- */
const ORIG_S = H.REGISTRY['hrd-schedule'], ORIG_P = H.REGISTRY['hrd-presence'], ORIG_A = H.REGISTRY['hrd-attendance'] || ORIG_P;
const deepExisting = (p) => ['emp', 'q', 'correct', 'id'].some(k => /^(EMP-|ATT-)/i.test(String(p[k] || ''))) || !!p.atur || !!p.correct;
const useExisting = (p) => srcPref() === 'existing' || deepExisting(p);
const srcBar = (p) => {
  const ex = useExisting(p), forced = deepExisting(p) && srcPref() !== 'existing';
  return `<div class="v22-src" role="group" aria-label="Sumber data (khusus pengujian Demo Mode)"><span class="muted small">Sumber data</span>
    <button type="button" class="v22-srcbtn${ex ? '' : ' on'}" data-v22-src="v22" aria-pressed="${!ex}">Demo Mode v2.2 · Okt–Nov 2026</button>
    <button type="button" class="v22-srcbtn${ex ? ' on' : ''}" data-v22-src="existing" aria-pressed="${ex}">Existing · 7–13 Nov 2026</button>
    ${forced ? '<span class="muted small" data-v22-forced>Dibuka dari tautan karyawan existing (EMP-), jadi memakai data existing.</span>' : '<span class="muted small">Pemilih ini hanya untuk pengujian, bukan fitur permanen.</span>'}</div>`;
};
const banner = (what) => `<div class="nv05-banner v22-banner" role="note" data-v22-banner><span><b>DEMO MODE v2.2</b> · ${what} Dataset simulasi terisolasi: 200 karyawan fiktif (DMO-), 1 Okt – 30 Nov 2026, hari sistem ${fmtDate(TODAY)}. Model existing, saldo cuti, Payroll, OT/ST, APR-ATT/LEAVE/SHIFT dan kalender perusahaan tidak berubah.</span>
  <span class="v22-locks" role="group" aria-label="Payroll terkunci (simulasi)"><span class="muted small">Payroll terkunci (simulasi):</span>${['2026-10', '2026-11'].map(m => `<label class="v22-lock"><input type="checkbox" data-v22-lock="${m}" ${load().lock[m] ? 'checked' : ''} ${canManage() ? '' : 'disabled'}> ${MON[+m.slice(5) - 1]}</label>`).join('')}</span>
  <button type="button" class="btn ghost sm" data-v22-reset ${canManage() ? '' : 'disabled'}>Reset simulasi</button></div>`;
let DLGSEQ = 0;
function openDlg(title, body, foot, extra = '') {
  document.querySelector('[data-v22-dlg]')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<dialog class="pk-dialog nv05-dlg prs-dlg v22-dlg ${extra}" data-v22-dlg aria-labelledby="v22-dt${++DLGSEQ}"><div class="nv05-dh"><h2 id="v22-dt${DLGSEQ}">${title}</h2><button type="button" class="btn ghost sm" data-v22-close aria-label="Tutup">✕</button></div><div class="prs-db v22-db">${body}</div><div class="nv05-df">${foot}</div></dialog>`);
  const d = document.querySelector('[data-v22-dlg]');
  d.addEventListener('close', () => d.remove());
  d.showModal(); (d.querySelector('[autofocus]') || d.querySelector('[data-v22-close]'))?.focus();
  return d;
}
const dErr = (d, m) => { const e = d.querySelector('[data-v22-err]'); if (e) { e.textContent = m; e.hidden = !m; } return false; };
const errP = '<p class="nv05-err" data-v22-err role="alert" hidden></p>';
const swatch = (s) => `<span class="v22-sw v22-c-${s.color}" aria-hidden="true"></span>`;
const cellChip = (ref) => ref ? `<span class="v22-cell v22-c-${ref.color}">${esc(ref.isDO ? 'DO' : ref.name)}${ref.isDO ? '' : `<small>${dot(ref.start)}–${dot(ref.end)}${ref.cross ? ' (+1)' : ''}</small>`}</span>` : '';
const toCsv = (rows) => '﻿' + rows.map(r => r.map(c => { const s = c === null || c === undefined ? '' : String(c); return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';
const download = (name, data, mime) => { if (window.HLX && HLX.download) return HLX.download(name, data, mime); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0); };
function exportFile(name, sheet, head, rows, info, fmt) {
  const data = [head, ...rows];
  if (fmt === 'csv') download(name + '.csv', toCsv(data), 'text/csv;charset=utf-8');
  else { if (!window.HLX) throw new Error('Export Excel tidak tersedia di halaman ini.'); download(name + '.xlsx', HLX.xlsx([{ name: sheet.slice(0, 31), rows: data, widths: head.map(() => 18) }, { name: 'Info', rows: [['Keterangan', 'Nilai'], ...info], widths: [24, 80] }]), HLX.XLSX_MIME); }
  window.__v22LastExport = { name, fmt, head, rows: rows.length, data };
}
const pager = (n, pg, href) => { const pages = Math.max(1, Math.ceil(n / PER)); return pages > 1 ? `<nav class="prs-pager" aria-label="Halaman"><span>Halaman ${pg} dari ${pages} · ${n} baris</span>${pg > 1 ? `<a class="btn ghost sm" href="${href(pg - 1)}" data-v22-pg="prev">‹ Sebelumnya</a>` : ''}${pg < pages ? `<a class="btn ghost sm" href="${href(pg + 1)}" data-v22-pg="next">Berikutnya ›</a>` : ''}</nav>` : `<p class="muted small">${n} baris</p>`; };
const pgOf = (n, p) => Math.min(Math.max(1, +p || 1), Math.max(1, Math.ceil(n / PER)));
const searchBox = (v, ph) => `<label class="hr-search">Search<span class="hr-search-box"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" name="q" value="${esc(v || '')}" placeholder="${ph}" autocomplete="off" spellcheck="false" data-live-search></span></label>`;
const sel = (name, label, opts, v, all) => `<label>${label}<select name="${name}"><option value="">${all}</option>${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const hit = (e, q) => !q || `${e.id} ${e.name}`.toLowerCase().includes(q);

/* ================= F2-NV03 · JADWAL KERJA v2.2 ================= */
const RS = 'hrd-schedule';
let SELT = new Set(), SELS = new Set(), SIGT = '', SIGS = '';
const sFilters = (p) => ({ view: ['shift', 'jk', 'mshift', 'riwayat'].includes(p.view) ? p.view : 'tetap', bu: p.bu || '', outlet: p.outlet || '', dept: p.dept || '', pos: p.pos || '', status: p.status || '', qRaw: (p.q || '').trim(), q: (p.q || '').trim().toLowerCase(), page: p.page, w: isDate(p.w) ? mondayOf(p.w) : mondayOf(TODAY), id: p.id || '', arch: p.arch === '1' });
const empStatus = (e) => e.resign && e.resign < TODAY ? 'Resign' : e.join > TODAY ? 'Belum bergabung' : 'Aktif';
function sPeople(f) {
  return scoped().filter(e => (!f.bu || e.entity === f.bu) && (!f.outlet || e.loc === f.outlet) && (!f.dept || e.division === f.dept) && (!f.pos || e.position === f.pos) && (!f.status || empStatus(e) === f.status) && hit(e, f.q));
}
const sTabs = (f) => `<nav class="tabs prs-tabs v22-tabs" aria-label="Jadwal Kerja">${[['tetap', 'Jadwal Tetap'], ['shift', 'Jadwal Shift']].map(([k, l]) => `<a class="tab${k === f.view || (k === 'tetap' && ['jk'].includes(f.view)) || (k === 'shift' && f.view === 'mshift') ? ' on' : ''}" href="#${RS}${qs({ view: k === 'tetap' ? undefined : k })}" ${k === f.view ? 'aria-current="page"' : ''} data-v22-tab="${k}">${l}</a>`).join('')}</nav>`;
function sFilterForm(f, kind) {
  const all = scoped(), locs = [...HR.OUTLETS, HR.HQ].filter(o => all.some(e => e.loc === o.id));
  const depts = [...new Set(all.map(e => e.division))].map(id => [id, divName(id)]), poss = [...new Set(all.map(e => e.position))].map(id => [id, HR.pos(id)?.name || id]);
  return `<form id="filters" class="filters prs-filters v22-filters" aria-label="Filter Jadwal Kerja">
    ${sel('bu', 'Business Unit', BUS_().filter(b => all.some(e => e.entity === b[0])), f.bu, 'Semua Business Unit')}
    ${sel('outlet', 'Outlet', locs.map(o => [o.id, o.name]), f.outlet, 'Semua lokasi')}
    ${kind === 'tetap' ? sel('dept', 'Department', depts, f.dept, 'Semua department') + sel('pos', 'Position', poss, f.pos, 'Semua posisi') + sel('status', 'Status Karyawan', [['Aktif', 'Aktif'], ['Resign', 'Resign']], f.status, 'Semua status') : ''}
    ${searchBox(f.qRaw, 'Cari nama / ID karyawan')}
    ${kind === 'shift' ? `<input type="hidden" name="view" value="shift"><input type="hidden" name="w" value="${f.w}">` : ''}<button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>`;
}
const jkName = (id) => jkOf(id)?.name || id;
function curJK(emp) { const a = assignAt(emp, TODAY), next = assignList(emp).filter(x => x.eff > TODAY).sort((x, y) => x.eff.localeCompare(y.eff)).pop(); return { a, next }; }
function tetapView(f) {
  const list = sPeople(f), pg = pgOf(list.length, f.page), rows = list.slice((pg - 1) * PER, pg * PER), man = canManage();
  const sig = JSON.stringify([role(), f.bu, f.outlet, f.dept, f.pos, f.status, f.q]); if (sig !== SIGT) { SELT = new Set(); SIGT = sig; }
  const keep = { bu: f.bu || undefined, outlet: f.outlet || undefined, dept: f.dept || undefined, pos: f.pos || undefined, status: f.status || undefined, q: f.qRaw || undefined };
  const body = rows.map((e, x) => { const { a, next } = curJK(e.id); return `<tr data-emp="${e.id}">${man ? `<td><input type="checkbox" data-v22-pickt="${e.id}" ${SELT.has(e.id) ? 'checked' : ''} aria-label="Pilih ${esc(e.name)}"></td>` : ''}<td>${(pg - 1) * PER + x + 1}</td>
    <td class="prs-name"><b>${esc(e.name)}</b><span class="nv05-sub">${e.id} · ${e.jenis === 'Kantor' ? 'Jenis jadwal Kantor' : 'Operasional'}${empStatus(e) !== 'Aktif' ? ' · ' + empStatus(e) : ''}</span></td><td>${esc(buName(e))}</td><td>${esc(HR.locName(e.loc))}</td><td>${esc(posName(e))}</td>
    <td data-v22-jk="${e.id}">${a ? `${esc(jkName(a.jk))}<span class="nv05-sub">sejak ${fmtDate(a.eff)}</span>` : '—'}${next ? `<span class="nv05-sub v22-next">→ ${esc(jkName(next.jk))} mulai ${fmtDate(next.eff)}</span>` : ''}</td></tr>`; }).join('');
  const selbar = man ? `<div class="prs-selbar v22-selbar" data-v22-selbar="tetap" ${SELT.size ? '' : 'hidden'}><b data-v22-selcount>${SELT.size}</b> karyawan dipilih · <button type="button" class="btn sm" data-v22-bulkupd>Ubah Jadwal Kerja</button> <button type="button" class="btn ghost sm" data-v22-selall="tetap">Pilih semua ${list.length} hasil filter</button> <button type="button" class="btn ghost sm" data-v22-selclear="tetap">Hapus pilihan</button></div>` : '';
  const head = `${man ? '<th scope="col"><input type="checkbox" data-v22-allt aria-label="Pilih semua di halaman ini"></th>' : ''}<th scope="col">No</th><th scope="col">Nama Karyawan</th><th scope="col">Business Unit</th><th scope="col">Outlet</th><th scope="col">Position</th><th scope="col">Jadwal Kerja</th>`;
  const table = list.length ? `<section class="card prs-tablecard"><h2>Jadwal Tetap · ${list.length} karyawan</h2><p class="muted small">Jadwal Kantor (09.00–17.00, 7 hari kerja administratif, 0 hari libur terjadwal) adalah referensi default sejak ${fmtDate(EFF0)}. Jadwal Tetap tidak perlu diperbarui rutin. ${man ? 'Centang karyawan lalu pilih Ubah Jadwal Kerja.' : 'Role ini hanya dapat melihat.'}</p>${selbar}
    <div class="prs-scroll v22-scroll" tabindex="0" role="region" aria-label="Tabel Jadwal Tetap"><table class="tbl prs-tbl v22-tbl"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${pager(list.length, pg, (n) => `#${RS}${qs({ ...keep, page: n })}`)}</section>`
    : `<section class="card hr-empty" data-v22-state="empty"><h2>${f.q ? 'Karyawan tidak ditemukan.' : 'Tidak ada data'}</h2><p>${f.q ? 'Coba gunakan nama atau ID lainnya.' : 'Filter tidak menemukan karyawan dalam cakupan role ini.'}</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  return sFilterForm(f, 'tetap') + table;
}
function weekBar(f) {
  const w = f.w, keep = { view: 'shift', bu: f.bu || undefined, outlet: f.outlet || undefined, q: f.qRaw || undefined };
  const href = (x) => `#${RS}${qs({ ...keep, w: x })}`, wEnd = addD(w, 6);
  const prevOk = addD(w, -1) >= mondayOf(D0), nextOk = addD(w, 7) <= D1;
  return `<div class="prs-strip v22-week" role="group" aria-label="Navigasi minggu"><b class="prs-month" data-v22-period>${fmtDate(w)} – ${fmtDate(wEnd)}</b>
    ${prevOk ? `<a class="prs-nav" href="${href(addD(w, -7))}" aria-label="Minggu sebelumnya" data-v22-prev>‹</a>` : '<span class="prs-nav v22-dis" aria-disabled="true">‹</span>'}
    <a class="btn ghost sm" href="${href(mondayOf(TODAY))}" data-v22-thisweek>Minggu Ini</a>
    ${nextOk ? `<a class="prs-nav" href="${href(addD(w, 7))}" aria-label="Minggu berikutnya" data-v22-next>›</a>` : '<span class="prs-nav v22-dis" aria-disabled="true">›</span>'}
    <label class="v22-jump">Periode tanggal<input type="date" min="${D0}" max="${D1}" value="${w}" data-v22-week></label>
    <span class="muted small">Hari sistem ${fmtDate(TODAY)} · tanggal yang sudah dinilai, berpresensi, bercuti atau Payroll terkunci tidak dapat diubah.</span></div>`;
}
function shiftView(f) {
  const list = sPeople(f), pg = pgOf(list.length, f.page), rows = list.slice((pg - 1) * PER, pg * PER), man = canManage();
  const days = range(f.w, addD(f.w, 6));
  const sig = JSON.stringify([role(), f.bu, f.outlet, f.q, f.w]); if (sig !== SIGS) { SELS = new Set(); SIGS = sig; }
  const keep = { view: 'shift', w: f.w, bu: f.bu || undefined, outlet: f.outlet || undefined, q: f.qRaw || undefined };
  const cell = (e, d) => {
    if (d < D0 || d > D1) return `<td class="v22-out" aria-label="Di luar dataset">·</td>`;
    if (!active(e, d)) return `<td class="v22-out" title="Karyawan tidak aktif">·</td>`;
    const sc = shiftEntry(e.id, d), ref = sc ? shiftVer(sc, d) : null, lv = leaveOf(e.id, d), ph = phOf(d), prot = protect(e.id, d);
    const tags = `${ph ? '<i class="nv03-ph" title="PH Simulasi">PH</i>' : ''}${lv ? `<i class="nv03-lv" title="${esc(lv.cat)} disetujui">${lv.cat[0]}</i>` : ''}`;
    const inner = ref ? cellChip(ref) : `<span class="v22-empty" title="Kosong: mengikuti Jadwal Tetap">&nbsp;</span>`;
    return `<td class="v22-sc${d === TODAY ? ' v22-today' : ''}"><button type="button" class="v22-cellbtn${prot ? ' v22-prot' : ''}" data-v22-cell="${e.id}|${d}" aria-label="${esc(e.name)} ${fmtDate(d)}: ${ref ? esc(ref.name) : 'kosong, ikut Jadwal Tetap'}${prot ? ' · terkunci: ' + esc(prot) : ''}" ${man ? '' : 'disabled'}>${inner}${tags}${prot && man ? '<span class="v22-lk" aria-hidden="true">🔒</span>' : ''}</button></td>`;
  };
  const head = `${man ? '<th scope="col"><input type="checkbox" data-v22-alls aria-label="Pilih semua di halaman ini"></th>' : ''}<th scope="col">Nama Karyawan</th>${days.map(d => `<th scope="col" class="${d === TODAY ? 'v22-today' : ''}">${DAYN[dowOf(d)]}<span class="nv05-sub">${fmtDate(d)}</span></th>`).join('')}`;
  const body = rows.map(e => `<tr data-emp="${e.id}">${man ? `<td><input type="checkbox" data-v22-picks="${e.id}" ${SELS.has(e.id) ? 'checked' : ''} aria-label="Pilih ${esc(e.name)}"></td>` : ''}<td class="prs-name"><b>${esc(e.name)}</b><span class="nv05-sub">${e.id} · ${esc(HR.locName(e.loc))}</span></td>${days.map(d => cell(e, d)).join('')}</tr>`).join('');
  const selbar = man ? `<div class="prs-selbar v22-selbar" data-v22-selbar="shift" ${SELS.size ? '' : 'hidden'}><b data-v22-selcount>${SELS.size}</b> karyawan dipilih · <button type="button" class="btn sm v22-danger" data-v22-bulkdel>Hapus Jadwal Shift</button> <button type="button" class="btn ghost sm" data-v22-selall="shift">Pilih semua ${list.length} hasil filter</button> <button type="button" class="btn ghost sm" data-v22-selclear="shift">Hapus pilihan</button></div>` : '';
  const legend = `<p class="nv03-legend v22-legend">${load().ms.filter(s => s.status === 'Aktif').map(s => `${swatch(s)} ${esc(s.name)}`).join(' · ')} · <i class="nv03-ph">PH</i> PH Simulasi · <i class="nv03-lv">C</i> cuti/sakit/izin disetujui · kolom kosong = mengikuti Jadwal Tetap${man ? ' · 🔒 terlindungi' : ''}</p>`;
  const table = list.length ? `<section class="card prs-tablecard"><h2>Jadwal Shift · ${list.length} karyawan</h2><p class="muted small">Seluruh karyawan sesuai cakupan akses ditampilkan. Jadwal Shift bersifat opsional: kosong = mengikuti Jadwal Tetap, terisi = referensi pada tanggal tersebut. ${man ? 'Klik kolom tanggal untuk memilih shift.' : ''}</p>${legend}${selbar}
    <div class="prs-scroll v22-scroll" tabindex="0" role="region" aria-label="Tabel Jadwal Shift mingguan"><table class="tbl prs-tbl v22-tbl v22-week-tbl"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${pager(list.length, pg, (n) => `#${RS}${qs({ ...keep, page: n })}`)}</section>`
    : `<section class="card hr-empty" data-v22-state="empty"><h2>${f.q ? 'Karyawan tidak ditemukan.' : 'Tidak ada data'}</h2><p>${f.q ? 'Coba gunakan nama atau ID lainnya.' : 'Filter tidak menemukan karyawan dalam cakupan role ini.'}</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  return sFilterForm(f, 'shift') + weekBar(f) + table;
}
const back = (view) => `<a class="btn ghost sm v22-back" href="#${RS}${qs({ view: view === 'shift' ? 'shift' : undefined })}" data-v22-back>‹ Kembali ke ${view === 'shift' ? 'Jadwal Shift' : 'Jadwal Tetap'}</a>`;
const jkUsedBy = (id) => dataset().emps.filter(e => assignAt(e.id, TODAY)?.jk === id || assignList(e.id).some(a => a.eff > TODAY && a.jk === id)).length;
const jkInfo = (j, d = TODAY) => { const v = verAt(j.v, d) || j.v[0]; const work = v.days.filter(c => c !== 'DO').length; return { v, work, off: 7 - work }; };
function jkView(f) {
  const s = load(), man = canManage();
  if (f.id) {
    const j = jkOf(f.id); if (!j) return back('tetap') + `<section class="card hr-empty"><h2>Master tidak ditemukan</h2></section>`;
    const { v, work, off } = jkInfo(j);
    return back('tetap') + `<section class="card" data-v22-jkdetail="${j.id}"><h2>${esc(j.name)} ${j.status !== 'Aktif' ? chip('Diarsipkan', 'planned') : chip('Aktif', 'ready')}</h2>
      <dl class="v22-dl"><dt>Tanggal Efektif</dt><dd>${fmtDate(v.eff)}</dd><dt>Jumlah Hari Kerja</dt><dd data-v22-work>${work}</dd><dt>Jumlah Hari Libur</dt><dd data-v22-off>${off}</dd><dt>Dipakai</dt><dd>${jkUsedBy(j.id)} karyawan simulasi</dd></dl>
      ${H.table(['Hari', 'Shift', 'Jam Mulai', 'Jam Selesai'], v.days.map((c, x) => { const sv = shiftVer(c, v.eff); return [DAYS7[x], sv ? esc(sv.name) : esc(c), sv && !sv.isDO ? dot(sv.start) : '—', sv && !sv.isDO ? dot(sv.end) + (sv.cross ? ' (+1 hari)' : '') : '—']; }))}
      <p class="muted small">Toleransi keterlambatan 30 menit (P03), pulang lebih awal 0 menit, istirahat fleksibel 60 menit (P04). Kesesuaian dengan pengaturan GajiHub aktual belum diverifikasi (Missing Reference). Tujuh hari kerja administratif tidak berarti karyawan wajib bekerja tujuh hari.</p>
      ${j.v.length > 1 ? `<h3>Riwayat versi</h3>${H.table(['Tanggal Efektif', 'Hari Kerja', 'Pola Senin–Minggu'], [...j.v].sort((a, b) => b.eff.localeCompare(a.eff)).map(x => [fmtDate(x.eff), x.days.filter(c => c !== 'DO').length, x.days.map(c => msOf(c)?.name || c).join(' · ')]))}` : ''}
      ${man && j.status === 'Aktif' ? `<p><button type="button" class="btn ghost sm" data-v22-jkedit="${j.id}">Edit</button> <button type="button" class="btn ghost sm" data-v22-jkarch="${j.id}">Arsipkan</button></p>` : ''}</section>`;
  }
  const list = s.jk.filter(j => (f.arch ? j.status !== 'Aktif' : j.status === 'Aktif') && (!f.q || j.name.toLowerCase().includes(f.q)));
  const rows = list.map((j, x) => { const { v, work, off } = jkInfo(j); return `<tr data-jk="${j.id}"><td>${x + 1}</td><td><a href="#${RS}${qs({ view: 'jk', id: j.id })}" data-v22-jklink="${j.id}">${esc(j.name)}</a></td><td>${work}</td><td>${off}</td><td>${fmtDate(v.eff)}</td><td>${man && j.status === 'Aktif' ? `<details class="prs-act"><summary class="btn ghost sm" aria-label="Aksi ${esc(j.name)}">⋮</summary><div class="nv03-menu" role="menu"><button type="button" role="menuitem" data-v22-jkedit="${j.id}">Edit</button><button type="button" role="menuitem" data-v22-jkarch="${j.id}">Arsipkan</button></div></details>` : '—'}</td></tr>`; }).join('');
  return back('tetap') + `<section class="card" data-v22-jklist><h2>Master Jadwal Kerja</h2>
    <form id="filters" class="filters prs-filters v22-filters" aria-label="Filter Master Jadwal Kerja"><input type="hidden" name="view" value="jk"><label>Status<select name="arch"><option value="">Aktif</option><option value="1" ${f.arch ? 'selected' : ''}>Diarsipkan</option></select></label>${searchBox(f.qRaw, 'Cari nama jadwal')}${man ? '<button type="button" class="btn" data-v22-jkadd>+ Tambah</button>' : ''}</form>
    ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${['No', 'Nama Jadwal', 'Hari Kerja', 'Hari Libur', 'Tanggal Efektif', 'Aksi'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hr-empty" data-v22-state="empty">${f.q ? 'Jadwal tidak ditemukan.' : f.arch ? 'Belum ada master yang diarsipkan.' : 'Belum ada master aktif.'}</p>`}
    <p class="muted small">Master yang diarsipkan tidak dapat dipakai untuk penetapan jadwal baru. Tidak ada Hapus Permanen; histori penggunaan tetap tersimpan.</p></section>`;
}
const shiftUsed = (id) => { const s = load(), ds = dataset(); let n = 0; ds.emps.forEach(e => range(TODAY, D1).forEach(d => { if (shiftEntry(e.id, d) === id) n++; })); const inJk = s.jk.filter(j => j.status === 'Aktif' && j.v.some(v => (v.eff >= TODAY || v === verAt(j.v, TODAY)) && v.days.includes(id))).map(j => j.name); return { n, inJk }; };
function mshiftView(f) {
  const s = load(), man = canManage();
  const list = s.ms.filter(m => (f.arch ? m.status !== 'Aktif' : m.status === 'Aktif') && (!f.q || m.name.toLowerCase().includes(f.q)));
  const rows = list.map(m => { const v = verAt(m.v, TODAY) || m.v[0]; const nx = m.v.find(x => x.eff > TODAY); return `<tr data-ms="${m.id}"><td>${esc(m.name)}${m.locked ? ' ' + chip('Terkunci', 'planned') : ''}${m.src ? '<span class="nv05-sub">Master Shift existing</span>' : ''}</td><td>${dot(v.start)}</td><td>${dot(v.end)}${m.id !== 'DO' && mins(v.end) < mins(v.start) ? '<span class="nv05-sub">lintas tengah malam (+1 hari)</span>' : ''}${nx ? `<span class="nv05-sub v22-next">→ ${dot(nx.start)}–${dot(nx.end)} mulai ${fmtDate(nx.eff)}</span>` : ''}</td><td>${swatch(m)} ${esc((COLORS.find(c => c[0] === m.color) || [, m.color])[1])}</td>
    <td>${m.locked ? '<span class="muted small">Tidak dapat diedit, diarsipkan atau dihapus</span>' : man && m.status === 'Aktif' ? `<details class="prs-act"><summary class="btn ghost sm" aria-label="Aksi ${esc(m.name)}">⋮</summary><div class="nv03-menu" role="menu"><button type="button" role="menuitem" data-v22-msedit="${m.id}">Edit</button><button type="button" role="menuitem" data-v22-msarch="${m.id}">Arsipkan</button></div></details>` : '—'}</td></tr>`; }).join('');
  return back('shift') + `<section class="card" data-v22-mslist><h2>Master Shift</h2>
    <nav class="tabs prs-tabs" aria-label="Status Master Shift"><a class="tab${f.arch ? '' : ' on'}" href="#${RS}${qs({ view: 'mshift' })}" data-v22-mstab="aktif">Aktif</a><a class="tab${f.arch ? ' on' : ''}" href="#${RS}${qs({ view: 'mshift', arch: '1' })}" data-v22-mstab="arsip">Diarsipkan</a></nav>
    <form id="filters" class="filters prs-filters v22-filters" aria-label="Cari Master Shift"><input type="hidden" name="view" value="mshift">${f.arch ? '<input type="hidden" name="arch" value="1">' : ''}${searchBox(f.qRaw, 'Cari nama shift')}${man ? '<button type="button" class="btn" data-v22-msadd>+ Tambah</button>' : ''}</form>
    ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th scope="col">Nama Shift</th><th scope="col">Jam Mulai</th><th scope="col">Jam Selesai</th><th scope="col">Warna Shift</th><th scope="col">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="hr-empty" data-v22-state="empty">${f.q ? 'Shift tidak ditemukan.' : 'Belum ada Master Shift yang diarsipkan.'}</p>`}
    <p class="muted small">Perubahan jam berlaku mulai ${fmtDate(addD(TODAY, 1))}; tanggal sebelumnya tetap memakai jam lama (histori tidak berubah). Shift lintas tengah malam dinilai H+1 dari tanggal berakhirnya.</p></section>`;
}
function riwayatView(f) {
  const s = load(), list = s.log.filter(l => !f.q || `${l.emp || ''} ${l.name || ''} ${l.kind}`.toLowerCase().includes(f.q));
  const pg = pgOf(list.length, f.page);
  return back('tetap') + `<section class="card" data-v22-riwayat><h2>Riwayat Perubahan</h2><form id="filters" class="filters prs-filters v22-filters"><input type="hidden" name="view" value="riwayat">${searchBox(f.qRaw, 'Cari karyawan / jenis')}</form>
    ${list.length ? H.table(['Waktu Perubahan', 'PIC', 'Jenis Perubahan', 'Karyawan', 'Jadwal Sebelumnya', 'Jadwal Baru', 'Tanggal Efektif'], list.slice((pg - 1) * PER, pg * PER).map(l => [esc(l.at), esc(l.by), esc(l.kind), l.emp ? `${esc(l.name || '')}<span class="nv05-sub">${l.emp}</span>` : '—', esc(l.before || '—'), esc(l.after || '—'), l.eff ? fmtDate(l.eff) : '—'])) + pager(list.length, pg, (n) => `#${RS}${qs({ view: 'riwayat', page: n })}`) : '<p class="hr-empty" data-v22-state="empty">Belum ada perubahan pada dataset simulasi. Histori tidak dibuat fiktif; hanya perubahan nyata yang tercatat otomatis.</p>'}</section>`;
}
function schedPage(params) {
  if (!canView() || useExisting(params)) return (canView() ? srcBar(params) : '') + ORIG_S(params);
  const f = sFilters(params);
  const views = { tetap: tetapView, shift: shiftView, jk: jkView, mshift: mshiftView, riwayat: riwayatView };
  return srcBar(params) + banner('Jadwal Kerja v2.2: Jadwal Tetap, Jadwal Shift, Master Jadwal Kerja dan Master Shift.') + sTabs(f) + views[f.view](f);
}
schedPage.actions = (p) => {
  if (!canView() || useExisting(p)) return ORIG_S.actions ? ORIG_S.actions(p) : '';
  const f = sFilters(p), man = canManage();
  const atur = `<a class="btn sm" href="#${RS}${qs({ view: 'jk' })}" data-v22-atur>Atur Jadwal Kerja</a>`;
  const riw = `<a class="btn ghost sm" href="#${RS}${qs({ view: 'riwayat' })}" data-v22-riwlink>Riwayat Perubahan</a>`;
  if (f.view === 'shift') return `<a class="btn ghost sm" href="#${RS}${qs({ view: 'mshift' })}" data-v22-showms>Tampilkan Jadwal Shift</a>${atur}${man ? '<button type="button" class="btn ghost sm" data-v22-import>⇪ Import</button>' : ''}<button type="button" class="btn ghost sm" data-v22-sexport>⇩ Ekspor</button>${riw}`;
  return atur + riw;
};
schedPage.title = (p) => useExisting(p || {}) && ORIG_S.title ? ORIG_S.title(p) : 'Jadwal Kerja';
schedPage.code = (p) => ORIG_S.code ? ORIG_S.code(p) : 'F2-NV03';
schedPage.purpose = (p) => useExisting(p || {}) ? (ORIG_S.purpose ? ORIG_S.purpose(p) : '') : 'Jadwal Tetap (default, Jadwal Kantor) dan Jadwal Shift opsional per tanggal · Demo Mode v2.2.';
H.REGISTRY[RS] = schedPage;

/* ---------- dialog Jadwal Kerja ---------- */
const activeShifts = () => load().ms.filter(m => m.status === 'Aktif');
const activeJK = () => load().jk.filter(j => j.status === 'Aktif');
const nameList = (ids) => `<ul class="v22-names" data-v22-names>${ids.slice(0, 12).map(id => `<li>${esc(empOf(id).name)} <small class="muted">${id}</small></li>`).join('')}${ids.length > 12 ? `<li class="muted">dan ${ids.length - 12} karyawan lainnya</li>` : ''}</ul>`;
function bulkUpdDlg() {
  const ids = [...SELT].filter(id => inScope(empOf(id))); if (!ids.length) return;
  openDlg('Ubah Jadwal Kerja', `<form class="nv03-form" data-v22-bulkform><p><b data-v22-bcount>${ids.length}</b> karyawan terpilih:</p>${nameList(ids)}
    <label>Jadwal Kerja Baru<select name="jk" required>${activeJK().map(j => `<option value="${j.id}">${esc(j.name)}</option>`).join('')}</select></label>
    <label>Tanggal Efektif<input type="date" name="eff" value="${addD(TODAY, 1)}" min="${addD(TODAY, 1)}" required></label>
    <p class="muted small">Hanya karyawan terpilih yang berubah. Master Jadwal Kerja tidak ikut berubah. Perubahan berlaku mulai tanggal efektif; jadwal sebelumnya tetap tersimpan (tidak retroaktif). Tanpa Reason dan tanpa approval tambahan (P11); histori dicatat otomatis.</p>${errP}</form>`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-bulksave>Simpan</button>', 'v22-bulkdlg');
}
function bulkUpdSave(d) {
  const fd = new FormData(d.querySelector('form')), jk = fd.get('jk'), eff = fd.get('eff');
  if (!canManage()) return dErr(d, 'Akses ditolak: role ini tidak dapat mengelola Jadwal Kerja.');
  if (!jkOf(jk) || jkOf(jk).status !== 'Aktif') return dErr(d, 'Pilih Master Jadwal Kerja aktif.');
  if (!isDate(eff)) return dErr(d, 'Tanggal efektif wajib diisi dengan format tanggal yang valid.');
  if (eff <= TODAY) return dErr(d, `Tanggal efektif minimal ${fmtDate(addD(TODAY, 1))}. Tanggal yang sudah berjalan atau dinilai tidak diubah (tidak retroaktif).`);
  if (eff > D1) return dErr(d, `Tanggal efektif di luar periode dataset simulasi (s.d. ${fmtDate(D1)}).`);
  const s = load(), ids = [...SELT].filter(id => inScope(empOf(id)));
  ids.forEach(id => { const e = empOf(id), before = assignAt(id, eff); s.assign[id] = [...(s.assign[id] || []), { jk, eff }]; logAdd(s, { kind: 'Bulk Update Jadwal Tetap', emp: id, name: e.name, before: jkName(before?.jk), after: jkName(jk), eff }); });
  if (!store(s)) return dErr(d, 'Gagal menyimpan (penyimpanan browser tidak tersedia). Input dipertahankan.');
  SELT = new Set(); d.close(); H.render(`Jadwal Kerja ${ids.length} karyawan diubah ke ${jkName(jk)} mulai ${fmtDate(eff)} (simulasi).`);
}
function cellDlg(key) {
  const [emp, d] = key.split('|'), e = empOf(emp); if (!e || !inScope(e) || !canManage()) return;
  const prot = protect(emp, d), cur = shiftEntry(emp, d), ref = refOf(emp, d), base = (() => { const a = assignAt(emp, d); const j = a && jkOf(a.jk); const v = j && verAt(j.v, d); const sv = v && shiftVer(v.days[monIdx(d)], d); return sv ? `${j.name} · ${sv.isDO ? 'Libur' : `${sv.name} ${dot(sv.start)}–${dot(sv.end)}`}` : '—'; })();
  const info = `<p><b>${esc(e.name)}</b> <small class="muted">${emp}</small> · ${longDate(d)}</p><p class="muted small">Jadwal Tetap pada tanggal ini: <b>${esc(base)}</b>. Jadwal Shift saat ini: <b>${cur ? esc(shiftVer(cur, d).name) : 'kosong (mengikuti Jadwal Tetap)'}</b>.</p>`;
  if (prot) return openDlg('Pemilihan Shift', info + `<p class="v22-locked" role="status" data-v22-locked>🔒 Tidak dapat diubah: ${esc(prot)}.</p>`, '<button type="button" class="btn" data-v22-close>Tutup</button>', 'v22-celldlg');
  const opts = activeShifts().map(m => { const v = shiftVer(m.id, d); return `<label class="v22-opt" data-v22-optname="${esc(m.name.toLowerCase())}"><input type="radio" name="code" value="${m.id}" ${m.id === cur ? 'checked' : ''}>${swatch(m)}<span><b>${esc(m.name)}</b><small>${m.id === 'DO' ? '00.00–23.59' : `${dot(v.start)}–${dot(v.end)}${v.cross ? ' (+1 hari)' : ''}`}</small></span></label>`; }).join('');
  openDlg('Pemilihan Shift', info + `<form class="nv03-form" data-v22-cellform data-key="${key}"><label class="v22-optsearch">Cari shift<input type="search" data-v22-optq placeholder="Cari nama shift" autocomplete="off"></label><div class="v22-opts" role="radiogroup" aria-label="Master Shift aktif">${opts}</div>${errP}</form>`,
    `<button type="button" class="btn ghost" data-v22-close>Batal</button>${cur ? '<button type="button" class="btn ghost" data-v22-cellclear>Kosongkan (ikut Jadwal Tetap)</button>' : ''}<button type="button" class="btn" data-v22-cellsave>Simpan</button>`, 'v22-celldlg');
}
function cellSave(d, clear) {
  const form = d.querySelector('[data-v22-cellform]'), key = form.dataset.key, [emp, date] = key.split('|'), code = clear ? null : new FormData(form).get('code');
  if (!clear && !code) return dErr(d, 'Pilih salah satu shift.');
  const prot = protect(emp, date); if (prot) return dErr(d, `Tidak dapat diubah: ${prot}.`);
  const s = load(), cur = shiftEntry(emp, date);
  if ((cur || null) === (code || null)) { d.close(); return; }
  s.shift[key] = code; logAdd(s, { kind: clear ? 'Kosongkan Jadwal Shift' : 'Ubah Jadwal Shift', emp, name: empOf(emp).name, before: cur ? shiftVer(cur, date).name : 'Kosong (Jadwal Tetap)', after: code ? shiftVer(code, date).name : 'Kosong (Jadwal Tetap)', eff: date });
  if (!store(s)) return dErr(d, 'Gagal menyimpan. Pilihan dipertahankan.');
  d.close(); H.render(`Jadwal Shift ${empOf(emp).name} ${fmtDate(date)}: ${code ? shiftVer(code, date).name : 'dikosongkan, kembali ke Jadwal Tetap'} (simulasi).`);
}
const weekDays = () => { const f = sFilters(H.parseHash().params); return range(f.w, addD(f.w, 6)).filter(d => d >= D0 && d <= D1); };
function bulkDelDlg() {
  const ids = [...SELS].filter(id => inScope(empOf(id))); if (!ids.length) return;
  const days = weekDays();
  openDlg('Hapus Jadwal Shift', `<p><b data-v22-dcount>${ids.length}</b> karyawan terpilih · periode <b data-v22-dperiod>${fmtDate(days[0])} – ${fmtDate(days[days.length - 1])}</b> (periode yang sedang ditampilkan).</p>${nameList(ids)}
    <ul class="v22-info"><li>Hanya Jadwal Shift karyawan terpilih pada periode ini yang dihapus. Data di luar periode tidak berubah.</li><li>Jadwal Tetap tidak ikut terhapus dan kembali menjadi referensi.</li><li>Presensi, Izin &amp; Cuti dan saldo cuti tidak ikut terhapus atau berubah.</li><li>Tanggal yang sudah memiliki presensi, cuti disetujui, Payroll terkunci (simulasi) atau sudah melewati batas penilaian tidak dihapus.</li></ul>${errP}<div data-v22-delres></div>`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn v22-danger" data-v22-delgo>Hapus</button>', 'v22-deldlg');
}
function bulkDelGo(d) {
  if (!canManage()) return dErr(d, 'Akses ditolak.');
  const ids = [...SELS].filter(id => inScope(empOf(id))), days = weekDays(), s = load(), done = [], blocked = []; let none = 0;
  ids.forEach(id => days.forEach(dt => {
    const cur = shiftEntry(id, dt); if (!cur) { none++; return; }
    const prot = protect(id, dt); if (prot) { blocked.push([id, dt, shiftVer(cur, dt).name, prot]); return; }
    s.shift[id + '|' + dt] = null; done.push([id, dt]);
    logAdd(s, { kind: 'Hapus Jadwal Shift (Bulk Delete)', emp: id, name: empOf(id).name, before: shiftVer(cur, dt).name, after: 'Kosong (Jadwal Tetap)', eff: dt });
  }));
  if (done.length && !store(s)) return dErr(d, 'Gagal menghapus (penyimpanan tidak tersedia). Tidak ada data yang berubah.');
  SELS = new Set();
  d.querySelector('[data-v22-delres]').innerHTML = `<div class="prs-impsum" data-v22-delsum>${[['Dihapus', done.length], ['Diblokir', blocked.length], ['Tanpa Jadwal Shift', none]].map(([k, v]) => `<div><span>${k}</span><b data-v22-del="${k}">${v}</b></div>`).join('')}</div>${blocked.length ? H.table(['Karyawan', 'Tanggal', 'Shift', 'Alasan diblokir'], blocked.slice(0, 50).map(b => [`${esc(empOf(b[0]).name)}<span class="nv05-sub">${b[0]}</span>`, fmtDate(b[1]), esc(b[2]), esc(b[3])])) : ''}`;
  d.querySelector('.v22-info')?.remove(); d.querySelector('[data-v22-names]')?.remove();
  d.querySelector('.nv05-df').innerHTML = '<button type="button" class="btn" data-v22-deldone>Selesai</button>';
  d.dataset.msg = `Hapus Jadwal Shift: ${done.length} tanggal dihapus, ${blocked.length} diblokir (simulasi).`;
}
function jkDlg(id) {
  const j = id ? jkOf(id) : null, v = j ? verAt(j.v, addD(TODAY, 1)) || j.v[0] : { days: Array(7).fill('JKT') }, used = j ? jkUsedBy(j.id) : 0;
  openDlg(j ? `Edit Master Jadwal Kerja · ${esc(j.name)}` : 'Tambah Master Jadwal Kerja', `<form class="nv03-form" data-v22-jkform data-id="${j ? j.id : ''}">
    <label>Nama Jadwal<input name="name" value="${j ? esc(j.name) : ''}" required maxlength="60" autofocus></label>
    <label>Tanggal Efektif<input type="date" name="eff" value="${addD(TODAY, 1)}" min="${addD(TODAY, 1)}" required></label>
    <fieldset class="v22-days"><legend>Pengaturan shift Senin–Minggu</legend>${DAYS7.map((n, x) => `<label>${n}<select name="d${x}">${activeShifts().map(m => `<option value="${m.id}" ${m.id === v.days[x] ? 'selected' : ''}>${esc(m.id === 'DO' ? 'Libur (Day Off)' : m.name)}</option>`).join('')}</select></label>`).join('')}</fieldset>
    <p class="v22-impact" data-v22-impact>${j ? `Dampak: dipakai <b>${used}</b> karyawan simulasi. Perubahan berlaku mulai tanggal efektif; jadwal dan histori sebelum tanggal tersebut tidak berubah.` : 'Master baru belum dipakai karyawan. Tetapkan melalui Ubah Jadwal Kerja di tab Jadwal Tetap.'}</p>${errP}</form>`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-jksave>Simpan</button>', 'v22-jkdlg');
}
function jkSave(d) {
  const form = d.querySelector('[data-v22-jkform]'), fd = new FormData(form), id = form.dataset.id, name = String(fd.get('name') || '').trim(), eff = fd.get('eff');
  const days = DAYS7.map((_, x) => fd.get('d' + x));
  if (!canManage()) return dErr(d, 'Akses ditolak.');
  if (!name) return dErr(d, 'Nama Jadwal wajib diisi.');
  const s = load();
  if (s.jk.some(j => j.id !== id && j.status === 'Aktif' && j.name.trim().toLowerCase() === name.toLowerCase())) return dErr(d, 'Nama Jadwal sudah dipakai master aktif lain.');
  if (!isDate(eff) || eff <= TODAY) return dErr(d, `Tanggal efektif minimal ${fmtDate(addD(TODAY, 1))} (tidak retroaktif).`);
  if (days.some(c => !activeShifts().some(m => m.id === c))) return dErr(d, 'Pilihan shift harus berasal dari Master Shift aktif.');
  let j;
  if (id) { j = s.jk.find(x => x.id === id); const before = (verAt(j.v, eff) || j.v[0]).days.map(c => msOf(c)?.name || c).join('/'); j.name = name; j.v = j.v.filter(x => x.eff !== eff).concat([{ eff, days }]); logAdd(s, { kind: 'Edit Master Jadwal Kerja', name: j.name, before, after: days.map(c => msOf(c)?.name || c).join('/'), eff }); }
  else { j = { id: 'JK-' + String(s.seq).padStart(3, '0'), name, status: 'Aktif', v: [{ eff, days }] }; s.jk.push(j); logAdd(s, { kind: 'Tambah Master Jadwal Kerja', name, before: '—', after: days.map(c => msOf(c)?.name || c).join('/'), eff }); }
  if (!store(s)) return dErr(d, 'Gagal menyimpan. Input dipertahankan.');
  d.close(); H.render(`Master Jadwal Kerja ${name} disimpan, berlaku mulai ${fmtDate(eff)} (simulasi).`);
}
function jkArchDlg(id) {
  const j = jkOf(id), used = jkUsedBy(id);
  if (used) return openDlg('Arsipkan Master Jadwal Kerja', `<p class="v22-locked" role="alert" data-v22-archblock>Master <b>${esc(j.name)}</b> masih digunakan oleh <b>${used}</b> karyawan. Alihkan karyawan ke Master Jadwal Kerja aktif lainnya terlebih dahulu melalui Ubah Jadwal Kerja.</p>`, '<button type="button" class="btn" data-v22-close>Tutup</button>');
  openDlg('Arsipkan Master Jadwal Kerja', `<p>Arsipkan <b>${esc(j.name)}</b>? Master yang diarsipkan tidak dapat dipakai untuk penetapan jadwal baru. Histori penggunaan tetap tersimpan. Tidak ada Hapus Permanen.</p>${errP}`, `<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-jkarchgo="${id}">Arsipkan</button>`);
}
function msDlg(id) {
  const m = id ? msOf(id) : null, v = m ? verAt(m.v, TODAY) || m.v[0] : { start: '', end: '' };
  openDlg(m ? `Edit Master Shift · ${esc(m.name)}` : 'Tambah Master Shift', `<form class="nv03-form" data-v22-msform data-id="${m ? m.id : ''}">
    <label>Nama Shift<input name="name" value="${m ? esc(m.name) : ''}" required maxlength="40" autofocus></label>
    <div class="nv03-two"><label>Jam Mulai<input type="time" name="start" value="${v.start}" required></label><label>Jam Selesai<input type="time" name="end" value="${v.end}" required></label></div>
    <label>Warna Shift<select name="color">${COLORS.map(([k, l]) => `<option value="${k}" ${m && m.color === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="muted small">Jam Selesai lebih awal dari Jam Mulai = shift lintas tengah malam (berakhir hari berikutnya). ${m ? `Perubahan jam berlaku mulai ${fmtDate(addD(TODAY, 1))}; tanggal sebelumnya tetap memakai jam lama.` : ''}</p>${errP}</form>`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-mssave>Simpan</button>', 'v22-msdlg');
}
function msSave(d) {
  const form = d.querySelector('[data-v22-msform]'), fd = new FormData(form), id = form.dataset.id, name = String(fd.get('name') || '').trim(), start = fd.get('start'), end = fd.get('end'), color = fd.get('color');
  if (!canManage()) return dErr(d, 'Akses ditolak.');
  if (!name) return dErr(d, 'Nama Shift wajib diisi.');
  if (!isTime(start) || !isTime(end)) return dErr(d, 'Jam Mulai dan Jam Selesai wajib diisi (format JJ:MM).');
  if (start === end) return dErr(d, 'Jam Mulai dan Jam Selesai tidak boleh sama.');
  if (!COLORS.some(c => c[0] === color)) return dErr(d, 'Pilih Warna Shift.');
  const s = load();
  if (s.ms.some(m => m.id !== id && m.status === 'Aktif' && m.name.trim().toLowerCase() === name.toLowerCase())) return dErr(d, 'Nama Shift sudah dipakai Master Shift aktif lain.');
  if (id) {
    const m = s.ms.find(x => x.id === id); if (m.locked) return dErr(d, 'Day Off terkunci dan tidak dapat diedit.');
    const eff = addD(TODAY, 1), old = verAt(m.v, TODAY) || m.v[0];
    logAdd(s, { kind: 'Edit Master Shift', name, before: `${m.name} ${old.start}–${old.end}`, after: `${name} ${start}–${end}`, eff });
    m.name = name; m.color = color; if (old.start !== start || old.end !== end) m.v = m.v.filter(x => x.eff !== eff).concat([{ eff, start, end }]);
  } else {
    const nid = 'MS-' + String(s.seq).padStart(3, '0');
    s.ms.push({ id: nid, name, color, status: 'Aktif', v: [{ eff: '2000-01-01', start, end }] });
    logAdd(s, { kind: 'Tambah Master Shift', name, before: '—', after: `${name} ${start}–${end}` });
  }
  if (!store(s)) return dErr(d, 'Gagal menyimpan. Input dipertahankan.');
  d.close(); H.render(`Master Shift ${name} disimpan (simulasi).`);
}
function msArchDlg(id) {
  const m = msOf(id); if (!m || m.locked) return;
  const v = verAt(m.v, TODAY) || m.v[0], u = shiftUsed(id), used = u.n > 0 || u.inJk.length > 0;
  const usage = used ? `Masih digunakan: ${u.n} tanggal Jadwal Shift aktif/mendatang${u.inJk.length ? ` · Master Jadwal Kerja: ${u.inJk.map(esc).join(', ')}` : ''}` : 'Tidak digunakan pada jadwal aktif atau mendatang';
  openDlg('Arsipkan Master Shift', `<dl class="v22-dl"><dt>Nama Shift</dt><dd>${esc(m.name)}</dd><dt>Jam Shift</dt><dd>${dot(v.start)}–${dot(v.end)}</dd><dt>Status penggunaan</dt><dd data-v22-usage>${usage}</dd></dl>
    ${used ? '<p class="v22-locked" role="alert" data-v22-archblock>Master Shift tidak dapat diarsipkan karena masih digunakan pada jadwal aktif atau mendatang (P13).</p>' : '<p>Shift yang diarsipkan tidak tersedia untuk pengaturan jadwal baru. Histori tetap tersimpan. Tidak ada Hapus Permanen.</p>'}${errP}`,
  used ? '<button type="button" class="btn" data-v22-close>Tutup</button>' : `<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-msarchgo="${id}">Arsipkan</button>`);
}
function archGo(d, kind, id) {
  if (!canManage()) return dErr(d, 'Akses ditolak.');
  const s = load(), x = (kind === 'jk' ? s.jk : s.ms).find(o => o.id === id);
  if (kind === 'jk' && jkUsedBy(id)) return dErr(d, 'Master masih digunakan.');
  if (kind === 'ms') { const u = shiftUsed(id); if (x.locked || u.n || u.inJk.length) return dErr(d, 'Master Shift masih digunakan atau terkunci.'); }
  x.status = 'Diarsipkan'; logAdd(s, { kind: kind === 'jk' ? 'Arsip Master Jadwal Kerja' : 'Arsip Master Shift', name: x.name, before: 'Aktif', after: 'Diarsipkan' });
  if (!store(s)) return dErr(d, 'Gagal menyimpan.');
  d.close(); H.render(`${x.name} diarsipkan (simulasi). Histori penggunaan tetap tersimpan.`);
}
/* ---------- Import & Ekspor Jadwal Shift (JK-14, P09) ---------- */
const TPL = ['Employee ID', 'Tanggal', 'Kode Shift'];
let IMP = { res: null, name: '' };
function parseCsv(text) {
  text = text.replace(/^﻿/, ''); const delim = (text.split(/\r?\n/)[0].match(/;/g) || []).length > (text.split(/\r?\n/)[0].match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let k = 0; k < text.length; k++) { const ch = text[k]; if (q) { if (ch === '"') { if (text[k + 1] === '"') { cell += '"'; k++; } else q = false; } else cell += ch; } else if (ch === '"') q = true; else if (ch === delim) { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[k + 1] === '\n') k++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}
function validateImport(text) {
  const rows = parseCsv(text); if (!rows.length) return { error: 'File kosong.' };
  const head = rows[0].map(c => String(c).trim().toLowerCase());
  const ix = TPL.map(t => head.indexOf(t.toLowerCase())); if (ix.some(i => i < 0)) return { error: `Header wajib: ${TPL.join(', ')}. Unduh template.` };
  const data = rows.slice(1); if (data.length > 1000) return { error: `Jumlah record ${data.length} melebihi batas 1000.` };
  const seen = new Set(), act = activeShifts();
  return { rows: data.map((r, n) => {
    const emp = String(r[ix[0]] || '').trim().toUpperCase(), d = String(r[ix[1]] || '').trim(), raw = String(r[ix[2]] || '').trim();
    const m = act.find(x => x.id.toLowerCase() === raw.toLowerCase() || x.name.toLowerCase() === raw.toLowerCase());
    const o = { n: n + 2, emp, d, raw, code: m ? m.id : null, st: 'Valid', why: '' }, e = empOf(emp);
    if (!e) return { ...o, st: 'Invalid', why: 'Employee ID tidak dikenal di dataset simulasi' };
    if (!inScope(e)) return { ...o, st: 'Invalid', why: 'Di luar cakupan role' };
    if (!isDate(d)) return { ...o, st: 'Invalid', why: 'Format tanggal harus YYYY-MM-DD' };
    if (!m) return { ...o, st: 'Invalid', why: 'Kode Shift bukan Master Shift aktif' };
    const k = emp + '|' + d; if (seen.has(k)) return { ...o, st: 'Duplikat', why: 'Baris ganda untuk karyawan & tanggal yang sama' }; seen.add(k);
    const prot = protect(emp, d); if (prot) return { ...o, st: 'Invalid', why: prot };
    if (shiftEntry(emp, d) === m.id) return { ...o, st: 'Duplikat', why: 'Sama dengan Jadwal Shift saat ini' };
    return o;
  }) };
}
function importDlg() {
  if (!canManage()) return; IMP = { res: null, name: '' };
  openDlg('Import Jadwal Shift', `<ol class="prs-steps"><li class="on">Upload File</li><li>Validasi &amp; Preview</li><li>Hasil</li></ol>
    <p>Format CSV (koma atau titik koma), maks 1000 record &amp; 1 MB. Kolom: <b>${TPL.join(', ')}</b>. Kode Shift = kode atau nama Master Shift aktif (${activeShifts().map(m => `${m.id} = ${esc(m.name)}`).join(' · ')}).</p>
    <p><button type="button" class="btn ghost sm" data-v22-tpl>Unduh template</button></p>
    <label>File CSV<input type="file" accept=".csv,text/csv" data-v22-file></label><p class="muted small" data-v22-fileinfo hidden></p>${errP}`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-check disabled>Validasi</button>', 'v22-impdlg');
}
function importCheck(d) {
  const res = IMP.res, c = (st) => res.rows.filter(r => r.st === st).length;
  d.querySelector('.v22-db').innerHTML = `<ol class="prs-steps"><li>Upload File</li><li class="on">Validasi &amp; Preview</li><li>Hasil</li></ol>
    <div class="prs-impsum" data-v22-impsum>${[['Valid', c('Valid')], ['Invalid', c('Invalid')], ['Duplikat', c('Duplikat')]].map(([k, v]) => `<div><span>${k}</span><b data-v22-imp="${k}">${v}</b></div>`).join('')}</div>
    ${H.table(['Baris', 'Employee ID', 'Tanggal', 'Kode Shift', 'Status', 'Keterangan'], res.rows.slice(0, 100).map(r => [r.n, esc(r.emp), esc(r.d), esc(r.raw), chip(r.st, r.st === 'Valid' ? 'ready' : r.st === 'Duplikat' ? 'sandbox' : 'bad'), esc(r.why || '—')]))}
    <p class="muted small">Hanya record Valid yang disimpan setelah konfirmasi. Presensi, Izin &amp; Cuti dan Jadwal Tetap tidak berubah.</p>${errP}`;
  d.querySelector('.nv05-df').innerHTML = `<button type="button" class="btn ghost" data-v22-impback>Kembali</button><button type="button" class="btn" data-v22-impgo ${c('Valid') ? '' : 'disabled'}>Konfirmasi Import (${c('Valid')} Valid)</button>`;
}
function importGo(d) {
  const s = load(), id = `IMP-V22-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-${String(s.imports.length + 1).padStart(3, '0')}`;
  let ok = 0;
  IMP.res.rows.filter(r => r.st === 'Valid').forEach(r => { if (protect(r.emp, r.d)) return; const cur = shiftEntry(r.emp, r.d); s.shift[r.emp + '|' + r.d] = r.code; ok++; logAdd(s, { kind: `Import Jadwal Shift ${id}`, emp: r.emp, name: empOf(r.emp).name, before: cur ? shiftVer(cur, r.d).name : 'Kosong (Jadwal Tetap)', after: shiftVer(r.code, r.d).name, eff: r.d }); });
  const skip = IMP.res.rows.filter(r => r.st === 'Duplikat').length, fail = IMP.res.rows.length - ok - skip;
  s.imports.unshift({ id, at: stamp(), by: actor(), file: IMP.name, ok, skip, fail });
  if (!store(s)) return dErr(d, 'Gagal menyimpan Import. Tidak ada data yang tersimpan.');
  d.querySelector('.v22-db').innerHTML = `<ol class="prs-steps"><li>Upload File</li><li>Validasi &amp; Preview</li><li class="on">Hasil</li></ol><div class="prs-impsum" data-v22-impres>${[['Berhasil', ok], ['Dilewati', skip], ['Gagal', fail], ['Batch ID', id]].map(([k, v]) => `<div><span>${k}</span><b data-v22-res="${k}">${v}</b></div>`).join('')}</div><p>${ok} Jadwal Shift tersimpan (simulasi). Histori tercatat otomatis dengan Batch ${id}.</p>`;
  d.querySelector('.nv05-df').innerHTML = '<button type="button" class="btn" data-v22-deldone>Selesai</button>';
  d.dataset.msg = `Import ${id}: ${ok} berhasil, ${skip} dilewati, ${fail} gagal (simulasi).`;
}
function expDlg(kind) {
  const p = H.parseHash().params;
  const def = kind === 'shift' ? (() => { const days = weekDays(); return [days[0], days[days.length - 1]]; })() : kind === 'detail' ? [isDate(p.date) ? p.date : TODAY, isDate(p.date) ? p.date : TODAY] : [pFilters(p).from, pFilters(p).to];
  const label = { shift: 'Jadwal Shift', detail: 'Detail Presensi', summary: 'Ringkasan Presensi' }[kind];
  openDlg(`Ekspor ${label}`, `<form class="nv03-form" data-v22-expform data-kind="${kind}"><p>Laporan: <b>${label}</b> · Demo Mode v2.2. Mengikuti filter aktif dan cakupan role <b>${esc(HR.roleDef(role()).label)}</b>.</p>
    <div class="nv03-two"><label>Dari<input type="date" name="from" value="${def[0]}" min="${D0}" max="${D1}"></label><label>Sampai<input type="date" name="to" value="${def[1]}" min="${D0}" max="${D1}"></label></div>
    <fieldset class="prs-fmt"><legend>Format</legend><label><input type="radio" name="fmt" value="xlsx" checked> Excel (.xlsx)</label><label><input type="radio" name="fmt" value="csv"> CSV (.csv)</label></fieldset>${errP}</form>`,
  '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-expgo>Download</button>', 'v22-expdlg');
}

/* ================= F2-NV04 · PRESENSI v2.2 ================= */
const RP = 'hrd-presence';
let SELP = new Set(), SIGP = '';
function pFilters(p) {
  const qRaw = (p.q || '').trim();
  let from = isDate(p.from) ? p.from : D0, to = isDate(p.to) ? p.to : TODAY; if (from > to) [from, to] = [to, from];
  return { tab: p.tab === 'summary' ? 'summary' : 'daily', date: isDate(p.date) ? p.date : TODAY, from, to, bu: p.bu || '', outlet: p.outlet || '', shift: load().ms.some(m => m.id === p.shift) ? p.shift : '', qRaw, q: qRaw.toLowerCase(), page: p.page };
}
const pPeople = (f) => scoped().filter(e => (!f.bu || e.entity === f.bu) && (!f.outlet || e.loc === f.outlet));
const pTabs = (f) => { const keep = { bu: f.bu || undefined, outlet: f.outlet || undefined, q: f.qRaw || undefined }; return `<nav class="tabs prs-tabs v22-tabs" aria-label="Tampilan presensi">${[['daily', 'Harian'], ['summary', 'Ringkasan']].map(([k, l]) => `<a class="tab${k === f.tab ? ' on' : ''}" href="#${RP}${qs({ ...keep, tab: k === 'daily' ? undefined : k })}" ${k === f.tab ? 'aria-current="page"' : ''} data-v22-ptab="${k}">${l}</a>`).join('')}</nav>`; };
function pFilterForm(f) {
  const all = scoped(), locs = [...HR.OUTLETS, HR.HQ].filter(o => all.some(e => e.loc === o.id));
  const dateF = f.tab === 'daily' ? `<label>Tanggal<input type="date" name="date" value="${f.date}" min="${D0}" max="${D1}"></label>` : `<label>Dari<input type="date" name="from" value="${f.from}" min="${D0}" max="${D1}"></label><label>Sampai<input type="date" name="to" value="${f.to}" min="${D0}" max="${D1}"></label>`;
  return `<form id="filters" class="filters prs-filters v22-filters" aria-label="Filter presensi">${dateF}
    ${sel('bu', 'Business Unit', BUS_().filter(b => all.some(e => e.entity === b[0])), f.bu, 'Semua Business Unit')}
    ${sel('outlet', 'Outlet', locs.map(o => [o.id, o.name]), f.outlet, 'Semua lokasi')}
    ${f.tab === 'daily' ? sel('shift', 'Shift', load().ms.map(m => [m.id, m.name]), f.shift, 'Semua shift') : ''}
    ${searchBox(f.qRaw, 'Cari nama / ID karyawan')}
    ${f.tab === 'summary' ? '<input type="hidden" name="tab" value="summary">' : ''}<button type="button" class="btn ghost" data-action="filter-reset">Reset</button></form>`;
}
function pStrip(f) {
  const d = f.date, keep = { bu: f.bu || undefined, outlet: f.outlet || undefined, shift: f.shift || undefined, q: f.qRaw || undefined };
  const href = (x) => `#${RP}${qs({ ...keep, date: x })}`, days = [-3, -2, -1, 0, 1, 2, 3].map(k => addD(d, k));
  return `<div class="prs-strip v22-strip" role="group" aria-label="Navigasi tanggal"><b class="prs-month" data-v22-month>${MONL[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}</b>
    <a class="prs-nav" href="${href(addD(d, -1))}" aria-label="Tanggal sebelumnya" data-v22-pprev>‹</a>
    <div class="prs-days">${days.map(x => `<a class="prs-day${x === d ? ' on' : ''}${x < D0 || x > D1 ? ' off' : ''}" href="${href(x)}" ${x === d ? 'aria-current="date"' : ''} data-v22-day="${x}"><small>${DAYN[dowOf(x)].slice(0, 3)}</small><b>${+x.slice(8)}</b></a>`).join('')}</div>
    <a class="prs-nav" href="${href(addD(d, 1))}" aria-label="Tanggal berikutnya" data-v22-pnext>›</a>
    <a class="btn ghost sm" href="${href(TODAY)}" data-v22-ptoday>Hari Ini</a>
    <span class="muted small">Hari sistem ${fmtDate(TODAY)} · dataset ${fmtDate(D0)} – ${fmtDate(D1)} · status Mangkir dinilai H+1 setelah shift berakhir.</span></div>`;
}
const ST_TONE = { Hadir: 'ready', Cuti: 'planned', Sakit: 'planned', Izin: 'planned', Mangkir: 'bad', 'Belum Ada Status': 'sandbox', DO: '', PH: 'info', 'Tidak Aktif': '' };
const stChip = (r) => chip(r.st === 'DO' ? 'Day Off' : r.st === 'PH' ? 'Public Holiday (simulasi)' : r.st, ST_TONE[r.st]) + (r.st === 'Hadir' && r.late > 0 ? ' ' + chip('Terlambat', 'sandbox') : '') + (r.st === 'Hadir' && r.ph ? ' ' + chip('Kerja di PH', 'info') : '');
const refTxt = (r) => r.ref ? `${esc(r.ref.isDO ? 'Day Off' : r.ref.name)}${r.ref.isDO ? '' : `<span class="nv05-sub">${dot(r.ref.start)}–${dot(r.ref.end)}${r.ref.cross ? ' (+1)' : ''} · ${r.ref.kind === 'shift' ? 'Jadwal Shift' : esc(r.ref.jkName || 'Jadwal Tetap')}</span>`}` : NA;
const lateTxt = (r) => r.st !== 'Hadir' ? '—' : r.lateNA ? NA : r.late > 0 ? `${r.late} mnt` : '0';
function pDaily(f) {
  const strip = pStrip(f);
  if (f.date < D0 || f.date > D1) return strip + `<section class="card prs-state" data-v22-state="unavailable" role="status"><h2>Data Unavailable</h2><p>Tidak ada data Demo Mode v2.2 untuk ${longDate(f.date)}. Dataset simulasi tersedia ${fmtDate(D0)} – ${fmtDate(D1)}. Ringkasan tidak diisi nol.</p><a class="btn" href="#${RP}${qs({ date: TODAY })}">Ke Hari Ini</a></section>`;
  const recs = pPeople(f).filter(e => active(e, f.date)).map(e => ({ e, r: statusOf(e.id, f.date) })).filter(x => !f.shift || (x.r.ref && x.r.ref.code === f.shift));
  const c = (k) => recs.filter(x => k(x.r)).length, shown = recs.filter(x => hit(x.e, f.q)), cs = (k) => shown.filter(x => k(x.r)).length;
  const fut = f.date > TODAY;
  const card = (k, label, fn, sub, tone) => `<div class="prs-card prs-c-${tone}" data-v22-card="${k}"><span>${label}</span><b>${f.q ? cs(fn) : c(fn)}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const cards = `<div class="prs-cards v22-cards" data-v22-cards>${[
    card('total', 'Total Karyawan', () => true, 'karyawan aktif sesuai filter & role', 'total'),
    card('hadir', 'Hadir', r => r.st === 'Hadir', 'termasuk yang terlambat', 'hadir'),
    card('late', 'Terlambat', r => r.st === 'Hadir' && r.late > 0, `lebih dari ${TOL} menit`, 'late'),
    card('cuti', 'Cuti', r => r.st === 'Cuti', 'pengajuan disetujui', 'cuti'),
    card('sakit', 'Sakit / Izin', r => r.st === 'Sakit' || r.st === 'Izin', 'pengajuan disetujui', 'sakit'),
    card('mangkir', 'Mangkir', r => r.st === 'Mangkir', 'tanpa presensi & cuti, sudah dinilai', 'mangkir'),
    card('belum', 'Belum Ada Status', r => r.st === 'Belum Ada Status', fut ? 'tanggal mendatang' : 'belum melewati batas penilaian', 'belum')].join('')}</div>`;
  const pg = pgOf(shown.length, f.page), rows = shown.slice((pg - 1) * PER, pg * PER);
  const sig = JSON.stringify([role(), f.date, f.bu, f.outlet, f.shift]); if (sig !== SIGP) { SELP = new Set(); SIGP = sig; }
  const head = ['<input type="checkbox" data-v22-allp aria-label="Pilih semua baris di halaman ini">', 'Nama Karyawan', 'Outlet', 'Jadwal / Shift', 'Status', 'Masuk', 'Keluar', 'Mulai Istirahat', 'Selesai Istirahat', 'Durasi Istirahat', 'Lembur', 'Tracking', 'Keterlambatan', 'Keterlambatan Setelah Istirahat', 'Catatan', 'Aksi'];
  const ed = canEdit();
  const body = rows.map(({ e, r }) => {
    const tb = (t, act) => `<button type="button" class="prs-t${r.res && r.res.src[act] ? (r.res.src[act].kind === 'HRD' ? ' prs-edited' : ' att-corrected') : ''}" data-v22-pdetail="${e.id}|${f.date}" data-act="${act}" title="Klik untuk Detail Presensi">${dot(t)}</button>`;
    const prot = ed && r.a ? editProt(e.id, f.date) : '';
    const pen = (act) => !ed || !r.a ? '' : prot ? `<span class="prs-lock" title="${esc(prot)}" aria-label="Protected: ${esc(prot)}" data-v22-plock>🔒</span>` : `<button type="button" class="prs-pen" data-v22-tp="${e.id}|${f.date}|${act}" aria-label="${r.a[act] ? 'Ubah' : 'Isi'} ${act === 'in' ? 'Jam Masuk' : 'Jam Keluar'} ${esc(e.name)}">✎</button>`;
    const tcell = (act) => r.res && H.ATT ? `<span class="prs-tc">${H.ATT.cell(r.res, act, (v) => v ? tb(v, act) : '<span class="prs-empty">—</span>', dot)}${pen(act)}</span>` : (r.a[act] ? tb(r.a[act], act) : '');
    const ot = r.a ? otOf(e.id, f.date) : null;
    return `<tr data-emp="${e.id}" data-st="${esc(r.st)}"><td><input type="checkbox" data-v22-pickp="${e.id}" ${SELP.has(e.id) ? 'checked' : ''} aria-label="Pilih ${esc(e.name)}"></td>
    <td class="prs-name"><b>${esc(e.name)}</b><span class="nv05-sub">${e.id} · ${e.jenis}</span></td><td>${esc(HR.locName(e.loc))}</td><td>${refTxt(r)}</td><td data-v22-status>${stChip(r)}</td>
    <td data-v22-tin>${r.a ? tcell('in') : '—'}</td><td data-v22-tout>${r.a ? (r.a.out ? tcell('out') + (r.ref && r.ref.cross ? '<span class="nv05-sub">+1 hari</span>' : '') : (f.date < TODAY ? chip('Missing Clock Out', 'bad') : '—') + pen('out')) : '—'}</td>
    <td>${r.a ? NA : '—'}</td><td>${r.a ? NA : '—'}</td><td>${r.a ? `Fleksibel ${BRK} mnt` : '—'}</td><td data-v22-ot>${ot ? `${ot.min} mnt<span class="nv05-sub">${esc(ot.status)} (simulasi)</span>` : '—'}</td><td>${r.a ? `<button type="button" class="prs-pin" data-v22-pdetail="${e.id}|${f.date}" data-act="in" aria-label="Lihat lokasi ${esc(e.name)}" title="Lokasi sintetis (simulasi)">📍</button>` : '—'}</td><td data-v22-late>${lateTxt(r)}</td><td>${r.a ? NA : '—'}</td><td>${r.a && r.a.dup ? chip('Presensi ganda: dihitung 1', 'sandbox') : '—'}</td>
    <td><button type="button" class="btn ghost sm" data-v22-pdetail="${e.id}|${f.date}" aria-label="Detail presensi ${esc(e.name)}">Detail</button></td></tr>`; }).join('');
  const keep = { date: f.date, bu: f.bu || undefined, outlet: f.outlet || undefined, shift: f.shift || undefined, q: f.qRaw || undefined };
  const selbar = `<div class="prs-selbar v22-selbar" data-v22-selbar="pres" ${SELP.size ? '' : 'hidden'}><b data-v22-selcount>${SELP.size}</b> baris dipilih · <button type="button" class="btn ghost sm" data-v22-pexport="detail" data-scope="sel">Export data terpilih</button> <button type="button" class="btn ghost sm" data-v22-selclear="pres">Hapus pilihan</button> <span class="muted small">Checkbox hanya untuk Export.</span></div>`;
  const legend = `<p class="prs-legend muted small">Toleransi keterlambatan ${TOL} menit: Clock In ≤ jam mulai + ${TOL} menit = 0; lebih dari itu dihitung dari jam mulai shift. Referensi: Jadwal Shift bila ada, selain itu Jadwal Tetap (karyawan Kantor = Jam Kantor 09.00). Karyawan Operasional tanpa Jadwal Shift = Data Unavailable. Istirahat fleksibel ${BRK} menit tanpa jam mulai/selesai. Klik jam untuk Detail Presensi. Waktu efektif = perubahan final terakhir (koreksi APR-ATT simulasi disetujui atau edit HRD ✎); waktu asli ditampilkan di bawahnya. Foto, perangkat, IP, lokasi, lembur dan kunjungan adalah bukti sintetis berlabel Simulasi; jam istirahat dan catatan tidak tersedia (Data Unavailable).</p>`;
  const table = shown.length ? `<section class="card prs-tablecard"><h2>Harian ${longDate(f.date)} · ${shown.length}${f.q ? ` dari ${recs.length}` : ''} orang</h2>${fut ? '<p class="muted small">Tanggal mendatang: hanya jadwal, belum ada presensi.</p>' : ''}${legend}${selbar}<div class="prs-scroll" tabindex="0" role="region" aria-label="Tabel presensi harian, geser horizontal"><table class="tbl prs-tbl v22-ptbl"><thead><tr>${head.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${pager(shown.length, pg, (n) => `#${RP}${qs({ ...keep, page: n })}`)}</section>`
    : `<section class="card hr-empty" data-v22-state="empty"><h2>${f.q && recs.length ? 'Data presensi tidak ditemukan.' : 'Tidak ada data'}</h2><p>${f.q ? 'Coba gunakan nama atau ID lainnya.' : 'Filter tidak menemukan karyawan dalam cakupan role ini.'}</p><button type="button" class="btn" data-action="filter-reset">Reset filter</button></section>`;
  return strip + cards + table;
}
const pbar = (v, tone, label) => `<div class="prs-bar prs-bar-${tone}" role="img" aria-label="${label} ${pctTxt(v)}"><span style="width:${v === null || !isFinite(v) ? 0 : Math.min(100, v)}%"></span><b>${pctTxt(v)}</b></div>`;
function sumRows(f) {
  return pPeople(f).filter(e => e.join <= f.to && (!e.resign || e.resign >= f.from)).map(e => sumRow(e, f.from, f.to));
}
function totals(rows) {
  const s = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0), tgt = rows.reduce((a, r) => a + (r.target || 0), 0);
  const actual = s('actual'), act = s('active'), mk = s('mangkir'), lateD = s('lateD');
  return { tgt, actual, act, mk, lateD, hk: s('hk'), hbk: s('hbk'), pctH: tgt ? actual / tgt * 100 : null, pctM: act ? mk / act * 100 : null, pctL: actual ? lateD / actual * 100 : null };
}
function pSummary(f) {
  if (f.from < D0 || f.to > D1) return `<section class="card prs-state" data-v22-state="unavailable" role="status"><h2>Data Unavailable</h2><p>Periode ${fmtDate(f.from)} – ${fmtDate(f.to)} berada di luar dataset Demo Mode v2.2 (${fmtDate(D0)} – ${fmtDate(D1)}). Persentase tidak diisi nol.</p></section>`;
  const all = sumRows(f), shown = all.filter(r => hit(r.e, f.q)), T = totals(shown);
  const months = []; for (let m = f.from.slice(0, 7); m <= f.to.slice(0, 7); m = nextM(m)) months.push(m);
  const cards = `<div class="prs-pcards" data-v22-pcards>
    <div class="prs-pcard" data-v22-pct="hadir"><span>Persentase Kehadiran</span>${pbar(T.pctH, 'green', 'Kehadiran')}<small>Total Actual Hadir ${T.actual} ÷ Target ${fmt2(T.tgt)}</small></div>
    <div class="prs-pcard" data-v22-pct="mangkir"><span>Persentase Mangkir</span>${pbar(T.pctM, 'red', 'Mangkir')}<small>Mangkir ${T.mk} ÷ Hari Kalender Aktif ${T.act}</small></div>
    <div class="prs-pcard" data-v22-pct="late"><span>Persentase Keterlambatan</span>${pbar(T.pctL, 'amber', 'Keterlambatan')}<small>Hari terlambat ${T.lateD} ÷ Total Actual Hadir ${T.actual}</small></div></div>
    <p class="muted small v22-period" data-v22-pinfo>Periode ${fmtDate(f.from)} – ${fmtDate(f.to)} (${diffD(f.from, f.to) + 1} hari kalender${months.length > 1 ? `, lintas ${months.length} bulan: target dihitung per bulan lalu dijumlah` : ''}). Target = ${BASE_TARGET} × hari kalender terpilih ÷ hari kalender bulan; karyawan baru sejak Join Date; bulan resign basis ${BASE_TARGET}, bulan sesudahnya 0. Hari Kalender Aktif hanya menghitung hari yang sudah dinilai (H+1), termasuk PH simulasi. Agregasi tertimbang, 2 desimal, pembagi nol = N/A. Rumus ini hanya berlaku untuk dataset Demo Mode v2.2 (P18).</p>`;
  if (!shown.length) return cards + `<section class="card hr-empty" data-v22-state="empty"><h2>${f.q && all.length ? 'Data presensi tidak ditemukan.' : 'Tidak ada data'}</h2><p>${f.q ? 'Coba gunakan nama atau ID lainnya.' : 'Filter tidak menemukan karyawan.'}</p></section>`;
  const pg = pgOf(shown.length, f.page), keep = { tab: 'summary', from: f.from, to: f.to, bu: f.bu || undefined, outlet: f.outlet || undefined, q: f.qRaw || undefined };
  const grp = `<tr class="prs-grp"><th colspan="4" scope="colgroup">Identitas</th><th colspan="3" scope="colgroup">Persentase</th><th colspan="11" scope="colgroup">Rekap Hari</th><th colspan="7" scope="colgroup">Rekap Durasi &amp; Frekuensi</th></tr>`;
  const body = shown.slice((pg - 1) * PER, pg * PER).map(r => `<tr data-emp="${r.emp}"><td>${r.emp}</td><td class="prs-name"><b>${esc(r.name)}</b>${r.e.join >= f.from && r.e.join <= f.to ? `<span class="nv05-sub">Join ${fmtDate(r.e.join)}</span>` : ''}${r.e.resign ? `<span class="nv05-sub">Resign ${fmtDate(r.e.resign)}</span>` : ''}</td><td>${esc(r.bu)}</td><td>${esc(r.outlet)}</td>
    <td data-v22-c="pctH">${pbar(r.pctH, 'green', 'Kehadiran')}</td><td data-v22-c="pctM">${pbar(r.pctM, 'red', 'Mangkir')}</td><td data-v22-c="pctL">${pbar(r.pctL, 'amber', 'Keterlambatan')}</td>
    <td data-v22-c="target">${r.target === null ? 'N/A' : fmt2(r.target)}</td><td data-v22-c="active">${r.active}</td><td data-v22-c="hk">${r.hk}</td><td data-v22-c="hbk">${r.hbk}</td><td data-v22-c="actual">${r.actual}</td><td>${r.cuti}</td><td>${r.sakit}</td><td>${r.izin}</td><td>${NA}</td><td data-v22-c="mangkir">${r.mangkir}</td><td>${r.belum}</td>
    <td>${r.miss}</td><td data-v22-c="lateD">${r.lateD}${r.lateNA ? `<span class="nv05-sub">${r.lateNA} hari tanpa referensi</span>` : ''}</td><td>${r.lateMin} mnt</td><td>${Math.floor(r.worked / 60)} j ${pad(r.worked % 60)} m</td><td>${r.brk} mnt</td><td data-v22-c="ot">${r.otOk} mnt<span class="nv05-sub">disetujui (simulasi)</span></td><td data-v22-c="corr">${r.corrected ? chip(r.corrected + ' hari', 'ready') : '—'}</td></tr>`).join('');
  const hd = ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Kehadiran', 'Mangkir', 'Keterlambatan', 'Target Kehadiran', 'Hari Kalender Aktif', 'HK (Sen–Jum)', 'HBK (Sab–Min)', 'Total Actual Hadir', 'Cuti', 'Sakit', 'Izin', 'Unpaid Leave', 'Mangkir', 'Belum Ada Status', 'Missing Clock Out', 'Jumlah Terlambat', 'Durasi Keterlambatan', 'Total Jam Kerja', 'Total Durasi Istirahat', 'Total Lembur', 'Terkoreksi'];
  return cards + `<section class="card prs-tablecard"><h2>Ringkasan ${fmtDate(f.from)} – ${fmtDate(f.to)} · ${shown.length} karyawan</h2><p class="muted small">Satu baris per karyawan. HK = presensi valid Senin–Jumat, HBK = Sabtu–Minggu; satu karyawan-tanggal dihitung sekali. Unpaid Leave = Data Unavailable (Missing Reference). Total Lembur = menit lembur simulasi yang disetujui (tanpa formula OT/ST, tidak masuk Payroll). Terkoreksi = hari dengan koreksi disetujui atau edit HRD; nilai memakai waktu efektif. Ekspor tidak memuat kolom DO/PH.</p><div class="prs-scroll prs-sum" tabindex="0" role="region" aria-label="Tabel ringkasan presensi, geser horizontal"><table class="tbl prs-tbl v22-stbl"><thead>${grp}<tr>${hd.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${pager(shown.length, pg, (n) => `#${RP}${qs({ ...keep, page: n })}`)}</section>`;
}
function presPage(params) {
  if (!canView() || useExisting(params)) return (canView() ? srcBar(params) : '') + ORIG_P(params);
  const f = pFilters(params);
  return srcBar(params) + banner('Presensi v2.2: status Mangkir H+1, toleransi 30 menit, Target 26 dan rumus tertimbang.') + pTabs(f) + pFilterForm(f) + (f.tab === 'summary' ? pSummary(f) : pDaily(f));
}
presPage.actions = (p) => {
  if (!canView() || useExisting(p)) return ORIG_P.actions ? ORIG_P.actions(p) : '';
  return `${canManage() ? '<button type="button" class="btn ghost sm" data-v22-pimport>⇪ Import</button>' : ''}<details class="nv03-atur prs-exp"><summary class="btn sm" data-v22-expbtn>⇩ Export ▾</summary><div class="nv03-menu" role="menu" aria-label="Jenis laporan Export"><span class="prs-mh">Presensi</span><button type="button" role="menuitem" data-v22-pexport="detail">Detail Presensi</button><button type="button" role="menuitem" data-v22-pexport="summary">Ringkasan Presensi</button></div></details>`;
};
presPage.title = (p) => useExisting(p || {}) && ORIG_P.title ? ORIG_P.title(p) : 'Presensi';
presPage.code = (p) => ORIG_P.code ? ORIG_P.code(p) : 'F2-NV04';
presPage.purpose = (p) => useExisting(p || {}) ? (ORIG_P.purpose ? ORIG_P.purpose(p) : '') : 'Presensi Harian dan Ringkasan · Demo Mode v2.2 (dataset simulasi Okt–Nov 2026).';
H.REGISTRY[RP] = presPage;
const attPage = (p) => (!canView() || useExisting(p)) ? (canView() ? srcBar(p) : '') + ORIG_A(p) : presPage(p);
H.REGISTRY['hrd-attendance'] = Object.assign(attPage, { actions: (p) => (!canView() || useExisting(p)) ? (ORIG_A.actions ? ORIG_A.actions(p) : '') : presPage.actions(p), title: (p) => (!canView() || useExisting(p || {})) && ORIG_A.title ? ORIG_A.title(p) : 'Kehadiran · Presensi', code: presPage.code, purpose: presPage.purpose });

/* Detail Presensi v2.2: tata letak sama dengan Approval Presensi / Presensi existing (read-only, 8 aktivitas, tanpa Setujui/Tolak).
   Dataset DMO tidak memiliki foto, perangkat, IP, GPS maupun catatan presensi: ditampilkan Data Unavailable (keputusan Opsi A, 16 Des 2026). */
const PACTS = [['Presensi Masuk', 'in'], ['Mulai Istirahat'], ['Selesai Istirahat'], ['Presensi Keluar', 'out'], ['Mulai Lembur'], ['Selesai Lembur'], ['Mulai Kunjungan Klien'], ['Selesai Kunjungan Klien']];
const DU = '<b class="v22-du">Data Unavailable</b>';
function pActBody(emp, d, idx) {
  const r = statusOf(emp, d), [type, fk] = PACTS[idx], t = fk && r.a ? r.a[fk] : null;
  const lv = leaveOf(emp, d), raw = dataset().leave.find(l => l.emp === emp && l.date === d && l.status !== 'Disetujui');
  const assessOn = addD(r.ref && r.ref.cross ? addD(d, 1) : d, 1);
  const outD = fk === 'out' && r.ref && r.ref.cross && t ? addD(d, 1) : d;
  const ev = withDecV(empEvents(empOf(emp), d)).find(x => x.type === type) || null;
  const lateInfo = fk !== 'in' || r.st !== 'Hadir' ? '' : r.lateNA ? `<br>Keterlambatan: ${DU} (tidak ada referensi jadwal valid; jenis jadwal tidak ditebak dari lokasi)` : `<br>Keterlambatan: ${r.late > 0 ? `<b>${r.late} menit</b> (lewat toleransi ${TOL} menit, dihitung dari jam mulai ${dot(r.ref.start)})` : `0 (dalam toleransi ${TOL} menit dari ${dot(r.ref.start)})`}`;
  const otE = fk === 'out' ? withDecV(empEvents(empOf(emp), d)).find(x => x.type === 'Selesai Lembur') : null;
  const time = fk && r.res && r.a && H.ATT ? H.ATT.timeBox(r.res, fk, { fmt: dot, effAttr: 'data-v22-deff', sub: `${longDate(outD)} · WITA`, warn: otE ? H.ATT.otWarn(r.a.out, otE.time, otE.status) : '' }).replace('data-att-origv>', 'data-att-origv data-v22-dtime>')
    : ev ? `<section class="nv05-box"><h3>Tanggal &amp; Waktu</h3><div class="nv05-big" data-v22-dtime>${dot(ev.time)}</div><span class="nv05-sub">${longDate(d)} · WITA · jam simulasi</span></section>`
    : `<section class="nv05-box"><h3>Tanggal &amp; Waktu</h3><p data-v22-dtime>${fk && r.a && fk === 'out' && d < TODAY ? 'Missing Clock Out · ' : ''}${DU}</p><span class="nv05-sub">${fk ? 'Aktivitas ini belum/tidak tercatat.' : 'Dataset simulasi v2.2 tidak mencatat aktivitas ini.'}</span></section>`;
  const geo = ev && ev.lat !== null;
  const loc = ev ? `<p>Koordinat GPS: ${geo ? `${ev.lat.toFixed(5)}, ${ev.lng.toFixed(5)} <span class="status-chip sandbox">Simulasi</span>` : DU}<br>Titik kerja: ${esc(ev.siteName)} · radius ${HR2.RADIUS} m (konfigurasi perusahaan)<br>Jarak: ${ev.dist === null ? DU : `<b data-v22-ddist>${ev.dist} m</b> · ${ev.valid === 'out' ? chip('Di Luar Radius', 'bad') : chip('Dalam Radius', 'ready')}`}</p><div class="actions">${geo ? `<a class="btn ghost sm" href="https://www.google.com/maps?q=${ev.lat.toFixed(6)},${ev.lng.toFixed(6)}" target="_blank" rel="noopener noreferrer" data-v22-gmaps>Buka Google Maps</a>` : '<button type="button" class="btn ghost sm" disabled>Lihat Peta</button>'}</div>`
    : `<p>Koordinat GPS: ${DU}<br>Titik kerja: ${esc(HR.locName(empOf(emp).loc))} · radius ${HR2.RADIUS} m (konfigurasi perusahaan)<br>Jarak: ${DU}</p><div class="actions"><button type="button" class="btn ghost sm" disabled title="Koordinat tidak tersedia">Lihat Peta</button></div>`;
  const photo = ev && ev.photo && H.NV05 && H.NV05.SELFIE ? `<img class="nv05-photo" src="${H.NV05.SELFIE(ev)}" alt="Foto simulasi presensi ${esc(empOf(emp).name)} (bukan foto asli)" data-v22-simphoto>` : `<div class="nv05-nophoto">Data Unavailable</div>`;
  const appr = ev ? `<br>Approval: ${chip(ev.status, ev.status === 'Disetujui' ? 'ready' : ev.status === 'Ditolak' ? 'bad' : 'sandbox')} <span class="muted small">(${esc(ev.cat === 'Lembur' ? 'APR-OT simulasi' : 'APR-ATT')}, simulasi)</span>${ev.otMin ? ` · ${ev.otMin} menit` : ''}` : '';
  return `<div class="nv05-grid"><div>
    ${time}
    <section class="nv05-box"><h3>Status</h3><p data-v22-dst>${stChip(r)}${lateInfo}${appr}${r.a && r.a.dup ? '<br><small>Presensi ganda tercatat; dihitung satu kali per karyawan-tanggal.</small>' : ''}</p>
      <p class="muted small">Referensi: ${r.ref ? `${esc(r.ref.isDO ? 'Day Off' : r.ref.name)}${r.ref.isDO ? '' : ` ${dot(r.ref.start)}–${dot(r.ref.end)}${r.ref.cross ? ' (berakhir hari berikutnya)' : ''}`} · ${r.ref.kind === 'shift' ? 'Jadwal Shift' : esc(r.ref.jkName)}` : 'Data Unavailable'} · ${r.ass ? `dinilai ${fmtDate(assessOn)}` : `dinilai ${fmtDate(assessOn)} (H+1)`}${lv ? ` · ${esc(lv.cat)} disetujui (${lv.id})` : raw ? ` · ${esc(raw.cat)} ${esc(raw.status)} (${raw.id}), tidak otomatis menjadi ${esc(raw.cat)}` : ''}</p></section>
    <section class="nv05-box" data-v22-dev><h3>Perangkat &amp; IP Address</h3><p>Perangkat: ${ev ? esc(ev.device) : DU}<br>IP Address: ${ev ? `${esc(ev.ip)} <span class="status-chip sandbox">Simulasi</span>` : DU}</p></section>
    <section class="nv05-box" data-v22-loc><h3>📍 Lokasi</h3>${loc}</section>
  </div><div>
    <section class="nv05-box" data-v22-photo><h3>Foto Selfie</h3>${photo}</section>
    <section class="nv05-box" data-v22-note><h3>Catatan</h3><p>${ev && ev.note !== '—' ? esc(ev.note) : DU}</p></section>
    <section class="nv05-box"><h3>Sumber Presensi</h3><p>Dataset simulasi Demo Mode v2.2 (DMO-).${ev ? ' Bukti aktivitas (foto, perangkat, IP, koordinat) adalah data sintetis berlabel Simulasi, bukan bukti asli.' : ' Aktivitas ini tidak memiliki bukti di dataset simulasi.'}</p></section>
  </div></div>${fk && r.res && H.ATT ? H.ATT.histBox(r.res) : ''}`;
}
const withDecV = (evs) => H.NV05 && H.NV05.withDec ? H.NV05.withDec(HR.ensure(H.state), evs, load().dec || {}) : evs.map(e => ({ ...e, status: e.base }));
function pDetailDlg(key, act) {
  const [emp, d] = key.split('|'), e = empOf(emp); if (!e || !inScope(e)) return;
  const r = statusOf(emp, d), idx0 = Math.max(0, PACTS.findIndex(a => a[1] === act)), evs = empEvents(e, d);
  const nav = PACTS.map(([t, fk], i) => `<button type="button" class="prs-actbtn${i === idx0 ? ' on' : ''}${(fk && r.a && r.a[fk]) || evs.some(x => x.type === t) ? '' : ' none'}" data-v22-act="${i}" ${i === idx0 ? 'aria-current="true"' : ''}>${i + 1}. ${t}</button>`).join('');
  const head = `<div class="nv05-emp"><span class="nv05-av" aria-hidden="true">${esc(e.name.split(' ').map(w => w[0]).slice(0, 2).join(''))}</span><div><b>${esc(e.name)}</b><span class="nv05-sub">Employee ID ${e.id} · ${e.jenis} · ${esc(posName(e))} · ${esc(HR.locName(e.loc))} · ${longDate(d)}${r.ph ? ` · ${esc(r.ph.name)}` : ''}</span><span class="nv05-sub">Jenis aktivitas: <b data-v22-acttype>${PACTS[idx0][0]}</b></span></div>${chip('READ-ONLY · DEMO MODE v2.2 · SIMULASI', 'sandbox')}</div>`;
  const canCorr = r.a && d <= TODAY && !leaveOf(emp, d) && !pendCorr(emp, d);
  const foot = `${canCorr ? `<button type="button" class="btn ghost" data-v22-corr="${key}">Ajukan koreksi</button>` : pendCorr(emp, d) ? `<span class="muted small" data-v22-corrpend>Koreksi ${pendCorr(emp, d).id} menunggu review di Approval Presensi</span>` : ''}<button type="button" class="btn ghost" data-v22-close>Tutup</button>`;
  const dl = openDlg('Detail Presensi', head + `<nav class="prs-actnav" aria-label="Aktivitas">${nav}</nav><div data-v22-actbody>${pActBody(emp, d, idx0)}</div>`, foot, 'prs-detail v22-pdlg');
  dl.dataset.key = key; dl.querySelector('.v22-db').setAttribute('data-v22-pdetailbox', '');
}
/* Koreksi presensi APR-ATT simulasi (DMO): diajukan dari Presensi v2.2, diputuskan di Approval Presensi Demo Mode (E5) */
function corrDlg(key) {
  const [emp, d] = key.split('|'), e = empOf(emp), r = statusOf(emp, d);
  if (!e || !inScope(e) || !r.a) return;
  openDlg('Ajukan Koreksi Presensi', `<p><b>${esc(e.name)}</b> · ${e.id} · ${longDate(d)}</p><p class="muted small">Waktu efektif saat ini: Masuk <b>${dot(r.a.in)}</b> · Keluar <b>${dot(r.a.out)}</b>. Koreksi mengikuti aturan APR-ATT (simulasi): alasan minimal 5 karakter, diputuskan tahap Supervisor di Approval Presensi. Waktu asli dan bukti tidak diubah.</p>
    <form data-v22-corrform data-key="${key}" class="v22-form"><label>Jam Masuk<input type="time" name="in" value="${r.a.in || ''}" required></label><label>Jam Keluar (opsional)<input type="time" name="out" value=""></label><label>Alasan<textarea name="reason" rows="3" maxlength="300" placeholder="Minimal 5 karakter"></textarea></label></form>${errP}`,
    '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-corrsave>Kirim pengajuan</button>');
}
function corrSave(d) {
  const f = d.querySelector('[data-v22-corrform]'), fd = new FormData(f), [emp, dt] = f.dataset.key.split('|'), r = statusOf(emp, dt);
  const tin = String(fd.get('in') || ''), tout = String(fd.get('out') || ''), reason = String(fd.get('reason') || '').trim();
  if (!isTime(tin)) return dErr(d, 'Isi jam masuk yang benar (HH:MM).');
  if (tout && !isTime(tout)) return dErr(d, 'Format jam keluar HH:MM.');
  if (reason.length < 5) return dErr(d, 'Alasan koreksi minimal 5 karakter.');
  if (pendCorr(emp, dt)) return dErr(d, `Koreksi ${pendCorr(emp, dt).id} sudah menunggu review.`);
  if (!r.a) return dErr(d, 'Presensi tanpa Clock In tidak dapat dikoreksi di Demo Mode.');
  const s = load(), id = `V22-KOR-${String((s.corr || []).length + 1).padStart(4, '0')}`;
  s.corr = [...(s.corr || []), { id, emp, date: dt, before: { in: r.a.in, out: r.a.out }, after: { in: tin, ...(tout ? { out: tout } : {}) }, reason, status: 'Menunggu Persetujuan', created: stamp(), by: actor(), dec: null }];
  logAdd(s, { kind: 'Koreksi presensi (simulasi)', emp, eff: dt, before: `${dot(r.a.in)} / ${dot(r.a.out)}`, after: `${tin} / ${tout || '—'}`, ref: id });
  if (!store(s)) return dErr(d, 'Gagal menyimpan di browser (simulasi).');
  d.close(); H.render(`${id} diajukan (simulasi APR-ATT): ${dot(r.a.in)} → ${tin}. Menunggu keputusan di Approval Presensi.`);
}
const canDecideCorr = (c) => c.status === 'Menunggu Persetujuan' && supOk(c.emp);
function corrCard() {
  const list = (load().corr || []).filter(c => inScope(empOf(c.emp))).slice().reverse();
  const pend = list.filter(c => c.status === 'Menunggu Persetujuan').length;
  const body = list.length ? H.table(['Request ID', 'Karyawan', 'Tanggal', 'Efektif saat diajukan', 'Diajukan', 'Alasan', 'Status', 'Aksi'], list.slice(0, 30).map(c => {
    const e = empOf(c.emp), lk = locked(c.date) && c.status === 'Menunggu Persetujuan';
    return [`<code>${c.id}</code>`, `${esc(e.name)}<span class="nv05-sub">${c.emp}</span>`, fmtDate(c.date), `${dot(c.before.in)} / ${dot(c.before.out)}`, `<b>${dot(c.after.in)} / ${dot(c.after.out)}</b>`, esc(c.reason), chip(c.status, c.status === 'Disetujui' ? 'ready' : c.status === 'Ditolak' ? 'bad' : 'sandbox') + (c.dec ? `<span class="nv05-sub">${esc(c.dec.by)} · ${esc(c.dec.at)}${c.dec.reason ? ' · ' + esc(c.dec.reason) : ''}</span>` : ''),
      lk ? `<span class="muted small" data-v22-corrlock>Periode Payroll terkunci (simulasi)</span>` : canDecideCorr(c) ? `<button type="button" class="btn sm" data-v22-cdec="approve" data-id="${c.id}">Setujui</button> <button type="button" class="btn ghost sm" data-v22-cdec="reject" data-id="${c.id}">Tolak</button>` : '—'];
  })) : '<p class="muted" data-v22-corrempty>Belum ada pengajuan koreksi presensi simulasi. Ajukan dari Detail Presensi (Presensi · Demo Mode v2.2).</p>';
  return `<section class="card v22-corrcard" data-v22-corrcard><h2>Koreksi presensi · APR-ATT simulasi · ${pend} menunggu</h2><p class="muted small">Koreksi berikutnya yang disetujui memperbarui waktu efektif (E2); pengajuan menunggu atau ditolak tidak mengubahnya. Tahap: Supervisor (Supervisor outlet sesuai cakupan atau Operational Manager). Periode Payroll terkunci (simulasi) tidak dapat disetujui.</p>${body}</section>`;
}
function corrDecide(id, kind, reason) {
  const s = load(), c = (s.corr || []).find(x => x.id === id);
  if (!c || !canDecideCorr(c)) { H.render('Akses ditolak: bukan wewenang tahap Supervisor atau sudah final.', true); return false; }
  if (kind === 'approve' && locked(c.date)) { H.render(`Periode Payroll terkunci (simulasi): ${c.id} tidak dapat disetujui.`, true); return false; }
  if (kind === 'reject' && String(reason || '').trim().length < 5) return 'Alasan penolakan minimal 5 karakter.';
  const fs = H.ATT ? H.ATT.fstamp() : {}, prev = H.ATT ? resOf(c.emp, c.date) : null;
  c.status = kind === 'approve' ? 'Disetujui' : 'Ditolak';
  c.dec = { by: `${HR.roleDef(role()).label} (demo)`, at: stamp(), reason: reason || null, fts: kind === 'approve' ? fs.fts : null, fseq: kind === 'approve' ? fs.fseq : null, effBefore: prev ? { in: prev.eff.in, out: prev.eff.out } : null };
  logAdd(s, { kind: `Keputusan koreksi (simulasi) ${c.status}`, emp: c.emp, eff: c.date, ref: c.id, before: 'Menunggu Persetujuan', after: c.status });
  store(s); H.render(`${c.id} ${c.status.toLowerCase()} (simulasi APR-ATT).`); return true;
}
/* Edit HRD (Time Picker) DMO: Manager HRD & Staf HRD, tanpa approval tambahan, dengan stempel finalisasi */
function tpDlg(key) {
  const [emp, d, f] = key.split('|'), e = empOf(emp), r = statusOf(emp, d);
  if (!e || !canEdit() || !r.a) return;
  const prot = editProt(emp, d); if (prot) { H.render(`Protected Record: ${prot}.`, true); return; }
  const L = f === 'in' ? 'Jam Masuk' : 'Jam Keluar';
  openDlg(`Ubah ${L}`, `<p><b>${esc(e.name)}</b> · ${e.id} · ${longDate(d)}</p><p class="muted small">Waktu efektif saat ini: <b>${dot(r.a[f])}</b>${r.res && r.res.original[f] !== r.a[f] ? ` · waktu asli ${dot(r.res.original[f])}` : ''}. Disimpan langsung tanpa approval tambahan (simulasi); waktu asli dan histori tetap tersimpan.</p>
    <form data-v22-tpform data-key="${key}" class="v22-form"><label>${L}<input type="time" name="t" value="${r.a[f] || (r.ref && !r.ref.isDO ? r.ref[f === 'in' ? 'start' : 'end'] : '')}" required autofocus></label></form>${errP}`,
    '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-tpsave>Simpan</button>', 'prs-small');
}
function tpSave(d) {
  const f0 = d.querySelector('[data-v22-tpform]'), [emp, dt, f] = f0.dataset.key.split('|'), val = String(new FormData(f0).get('t') || ''), r = statusOf(emp, dt);
  if (!isTime(val)) return dErr(d, 'Format jam HH:MM.');
  const prot = editProt(emp, dt); if (prot) return dErr(d, `Protected Record: ${prot}.`);
  if (!canEdit()) return dErr(d, 'Role ini tidak berwenang mengedit presensi langsung.');
  if (r.a[f] === val) return dErr(d, 'Jam tidak berubah.');
  const v = { ...r.a, [f]: val };
  if (v.in && v.out && !(r.ref && r.ref.cross) && mins(v.out) <= mins(v.in)) return dErr(d, `Jam Keluar (${v.out}) harus setelah Jam Masuk (${v.in}).`);
  const s = load(), fs = H.ATT ? H.ATT.fstamp() : {};
  s.elog = [{ id: `V22-EDT-${String((s.elog || []).length + 1).padStart(4, '0')}`, emp, date: dt, field: f, before: r.a[f] || null, after: val, orig: r.res ? r.res.original[f] : null, by: actor(), at: stamp(), fts: fs.fts, fseq: fs.fseq, src: 'Edit HRD (Time Picker)' }, ...(s.elog || [])];
  logAdd(s, { kind: 'Edit HRD presensi (simulasi)', emp, eff: dt, before: dot(r.a[f]), after: val, ref: f === 'in' ? 'Jam Masuk' : 'Jam Keluar' });
  if (!store(s)) return dErr(d, 'Gagal menyimpan di browser (simulasi).');
  d.close(); H.render(`${f === 'in' ? 'Jam Masuk' : 'Jam Keluar'} ${empOf(emp).name} ${fmtDate(dt)} disimpan: ${dot(r.a[f])} → ${val} (simulasi).`);
}
function pImportInfo() {
  openDlg('Import Presensi', `<p data-v22-pimpinfo>Import presensi belum tersedia untuk dataset Demo Mode v2.2 (sumber data simulasi dibangkitkan dan tidak menerima file presensi). Import presensi existing tetap tersedia dengan memilih sumber <b>Existing · 7–13 Nov 2026</b>.</p><p class="muted small">Import Jadwal Shift (CSV) tersedia di Jadwal Kerja › Jadwal Shift.</p>`, '<button type="button" class="btn" data-v22-close>Tutup</button>');
}

/* ---------- eksekusi ekspor ---------- */
function expGo(d) {
  const form = d.querySelector('[data-v22-expform]'), fd = new FormData(form), kind = form.dataset.kind, from = fd.get('from'), to = fd.get('to'), fmt = fd.get('fmt');
  if (!canView()) return dErr(d, 'Akses ditolak.');
  if (!isDate(from) || !isDate(to)) return dErr(d, 'Tanggal Dari dan Sampai wajib diisi.');
  if (from > to) return dErr(d, 'Tanggal Dari tidak boleh setelah Sampai.');
  if (from < D0 || to > D1) return dErr(d, `Periode harus di dalam dataset simulasi (${fmtDate(D0)} – ${fmtDate(D1)}).`);
  if (diffD(from, to) > 61) return dErr(d, 'Periode maksimal 62 hari.');
  const p = H.parseHash().params, info = [['Dataset', 'Demo Mode v2.2 · simulasi terisolasi (DMO-)'], ['Periode', `${from} s.d. ${to}`], ['Role', HR.roleDef(role()).label], ['Dibuat', `${stamp()} oleh ${actor()}`]];
  let head, rows, name;
  if (kind === 'shift') {
    const f = sFilters(p), list = sPeople(f);
    head = ['Employee ID', 'Tanggal', 'Kode Shift', 'Nama Karyawan', 'Nama Shift', 'Jam Mulai', 'Jam Selesai', 'Sumber Referensi'];
    rows = []; list.forEach(e => range(from, to).forEach(dt => { if (!active(e, dt)) return; const sc = shiftEntry(e.id, dt), r = refOf(e.id, dt); rows.push([e.id, dt, sc || '', e.name, r ? (r.isDO ? 'Day Off' : r.name) : 'Data Unavailable', r && !r.isDO ? r.start : '', r && !r.isDO ? r.end : '', sc ? 'Jadwal Shift' : r ? r.jkName : '']); }));
    name = `jadwal-shift-v22_${from}_${to}`; info.push(['Catatan', 'Kode Shift kosong = mengikuti Jadwal Tetap. Tiga kolom pertama sesuai template Import.']);
  } else if (kind === 'detail') {
    const f = pFilters(p), sel = form.dataset.scope === 'sel' ? new Set(SELP) : null;
    const list = pPeople(f).filter(e => (!sel || sel.has(e.id)) && hit(e, f.q));
    head = ['Tanggal', 'Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Jadwal / Shift', 'Jam Mulai', 'Jam Selesai', 'Status', 'Clock In', 'Clock Out', 'Terlambat (menit)', 'Missing Clock Out', 'Clock In Asli', 'Clock Out Asli', 'Sumber Perubahan', 'Lembur (menit)', 'Status Lembur'];
    rows = []; range(from, to).forEach(dt => list.forEach(e => { if (!active(e, dt)) return; const r = statusOf(e.id, dt); if (f.shift && (!r.ref || r.ref.code !== f.shift)) return; rows.push([dt, e.id, e.name, buName(e), HR.locName(e.loc), r.ref ? (r.ref.isDO ? 'Day Off' : r.ref.name) : 'Data Unavailable', r.ref && !r.ref.isDO ? r.ref.start : '', r.ref && !r.ref.isDO ? r.ref.end : '', r.st, r.a ? r.a.in : '', r.a && r.a.out ? r.a.out : '', r.st !== 'Hadir' ? '' : r.lateNA ? 'Data Unavailable' : r.late, r.a && !r.a.out && dt < TODAY ? 'Ya' : '', r.res ? r.res.original.in || '' : '', r.res ? r.res.original.out || '' : '', r.res ? ['in', 'out'].map(k => r.res.src[k] ? `${k === 'in' ? 'Masuk' : 'Keluar'}: ${r.res.src[k].kind === 'HRD' ? 'Diedit HRD' : 'Koreksi ' + r.res.src[k].ref}` : '').filter(Boolean).join('; ') : '', (otOf(e.id, dt) || {}).min || '', (otOf(e.id, dt) || {}).status || '']); }));
    name = `presensi-detail-v22_${from}_${to}`; if (sel) info.push(['Cakupan', `${sel.size} karyawan terpilih`]);
  } else {
    const f = { ...pFilters(p), from, to }, list = sumRows(f).filter(r => hit(r.e, f.q)), T = totals(list), n2 = (v) => v === null || !isFinite(v) ? 'N/A' : Math.round(v * 100) / 100;
    head = ['Employee ID', 'Nama Karyawan', 'Business Unit', 'Outlet', 'Kehadiran (%)', 'Mangkir (%)', 'Keterlambatan (%)', 'Target Kehadiran', 'Hari Kalender Aktif', 'HK', 'HBK', 'Total Actual Hadir', 'Cuti', 'Sakit', 'Izin', 'Mangkir', 'Belum Ada Status', 'Missing Clock Out', 'Jumlah Terlambat', 'Durasi Keterlambatan (menit)', 'Total Jam Kerja (menit)', 'Total Durasi Istirahat (menit)'];
    rows = list.map(r => [r.emp, r.name, r.bu, r.outlet, n2(r.pctH), n2(r.pctM), n2(r.pctL), n2(r.target), r.active, r.hk, r.hbk, r.actual, r.cuti, r.sakit, r.izin, r.mangkir, r.belum, r.miss, r.lateD, r.lateMin, r.worked, r.brk]);
    name = `presensi-ringkasan-v22_${from}_${to}`; info.push(['Total tertimbang', `Kehadiran ${pctTxt(T.pctH)} · Mangkir ${pctTxt(T.pctM)} · Keterlambatan ${pctTxt(T.pctL)}`], ['Catatan', 'Tanpa kolom DO/PH (P19). Unpaid Leave, Lembur dan Terkoreksi = Data Unavailable.']);
  }
  if (!rows.length) return dErr(d, 'Tidak ada data untuk diekspor pada filter dan periode ini.');
  try { exportFile(name, kind === 'shift' ? 'Jadwal Shift' : kind === 'detail' ? 'Detail Presensi' : 'Ringkasan Presensi', head, rows, info, fmt); } catch (e) { return dErr(d, e.message || 'Ekspor gagal.'); }
  d.close(); H.render(`Ekspor ${rows.length} baris (${fmt === 'csv' ? 'CSV' : 'Excel'}) berhasil (Demo Mode v2.2).`);
}

/* ================= interaksi ================= */
const curId = () => H.parseHash().id;
const onV22 = () => { const { id, params } = H.parseHash(); return [RS, RP, 'hrd-attendance'].includes(id) && canView() && !useExisting(params); };
const SETS = { tetap: () => SELT, shift: () => SELS, pres: () => SELP };
const PICK = { tetap: 'data-v22-pickt', shift: 'data-v22-picks', pres: 'data-v22-pickp' };
const ALL = { tetap: '[data-v22-allt]', shift: '[data-v22-alls]', pres: '[data-v22-allp]' };
function syncSel(kind) {
  const set = SETS[kind](), bar = document.querySelector(`[data-v22-selbar="${kind}"]`);
  if (bar) { bar.hidden = !set.size; bar.querySelector('[data-v22-selcount]').textContent = set.size; }
  const bx = [...document.querySelectorAll(`[${PICK[kind]}]`)], all = document.querySelector(ALL[kind]);
  if (all) all.checked = bx.length > 0 && bx.every(b => b.checked);
}
document.addEventListener('change', (ev) => {
  const t = ev.target;
  for (const kind of Object.keys(PICK)) {
    if (t.matches(`[${PICK[kind]}]`)) { const set = SETS[kind](); t.checked ? set.add(t.getAttribute(PICK[kind])) : set.delete(t.getAttribute(PICK[kind])); syncSel(kind); return; }
    if (t.matches(ALL[kind])) { const set = SETS[kind](); document.querySelectorAll(`[${PICK[kind]}]`).forEach(b => { b.checked = t.checked; t.checked ? set.add(b.getAttribute(PICK[kind])) : set.delete(b.getAttribute(PICK[kind])); }); syncSel(kind); return; }
  }
  if (t.matches('[data-v22-lock]')) { if (!canManage()) return; const s = load(); s.lock[t.dataset.v22Lock] = t.checked; logAdd(s, { kind: 'Lock Payroll (simulasi)', before: t.checked ? 'Terbuka' : 'Terkunci', after: t.checked ? 'Terkunci' : 'Terbuka', eff: t.dataset.v22Lock + '-01' }); store(s); H.render(`Payroll ${MONL[+t.dataset.v22Lock.slice(5) - 1]} 2026 ${t.checked ? 'terkunci' : 'dibuka'} (simulasi).`); return; }
  if (t.matches('[data-v22-week]')) { if (!isDate(t.value)) return; const f = sFilters(H.parseHash().params); H.go(RS, { view: 'shift', w: mondayOf(t.value), bu: f.bu || undefined, outlet: f.outlet || undefined, q: f.qRaw || undefined }); return; }
  if (t.matches('[data-v22-file]')) {
    const d = t.closest('dialog'), info = d.querySelector('[data-v22-fileinfo]'), btn = d.querySelector('[data-v22-check]'), file = t.files && t.files[0];
    dErr(d, ''); btn.disabled = true; IMP.res = null; if (!file) return;
    if (!/\.csv$/i.test(file.name)) return dErr(d, 'Format file harus .csv.');
    if (file.size > 1048576) return dErr(d, 'Ukuran file melebihi 1 MB.');
    info.hidden = false; info.textContent = `Memeriksa ${file.name}…`;
    const rd = new FileReader();
    rd.onload = () => { const res = validateImport(String(rd.result || '')); if (res.error) { info.hidden = true; return dErr(d, res.error); } IMP.res = res; IMP.name = file.name; info.textContent = `${file.name} · ${res.rows.length} record siap divalidasi.`; btn.disabled = false; };
    rd.onerror = () => { info.hidden = true; dErr(d, 'File tidak dapat dibaca.'); };
    rd.readAsText(file);
  }
});
document.addEventListener('input', (ev) => {
  const t = ev.target; if (!t.matches('[data-v22-optq]')) return;
  const q = t.value.trim().toLowerCase(); let n = 0;
  t.closest('form').querySelectorAll('[data-v22-optname]').forEach(o => { const ok = !q || o.dataset.v22Optname.includes(q); o.hidden = !ok; if (ok) n++; });
  let m = t.closest('form').querySelector('[data-v22-optnone]'); if (!m) { t.closest('form').querySelector('.v22-opts').insertAdjacentHTML('afterend', '<p class="muted small" data-v22-optnone hidden>Shift tidak ditemukan.</p>'); m = t.closest('form').querySelector('[data-v22-optnone]'); }
  m.hidden = n > 0;
});
document.addEventListener('click', (ev) => {
  const c = ev.target.closest('[data-v22-src],[data-v22-reset],[data-v22-resetgo],[data-v22-close],[data-v22-deldone],[data-v22-selall],[data-v22-selclear],[data-v22-bulkupd],[data-v22-bulksave],[data-v22-cell],[data-v22-cellsave],[data-v22-cellclear],[data-v22-bulkdel],[data-v22-delgo],[data-v22-jkadd],[data-v22-jkedit],[data-v22-jkarch],[data-v22-jksave],[data-v22-jkarchgo],[data-v22-msadd],[data-v22-msedit],[data-v22-msarch],[data-v22-mssave],[data-v22-msarchgo],[data-v22-import],[data-v22-tpl],[data-v22-check],[data-v22-impback],[data-v22-impgo],[data-v22-sexport],[data-v22-pexport],[data-v22-expgo],[data-v22-pdetail],[data-v22-pimport],[data-v22-act],[data-v22-corr],[data-v22-corrsave],[data-v22-cdec],[data-v22-crejgo],[data-v22-tp],[data-v22-tpsave]');
  if (!c) return;
  const d = c.closest('dialog');
  if (c.matches('[data-v22-close]')) { d.close(); return; }
  if (c.matches('[data-v22-act]')) { const i = +c.dataset.v22Act; d.querySelectorAll('[data-v22-act]').forEach(b => { b.classList.toggle('on', b === c); b.toggleAttribute('aria-current', b === c); }); d.querySelector('[data-v22-acttype]').textContent = PACTS[i][0]; const [emp, dt] = d.dataset.key.split('|'); d.querySelector('[data-v22-actbody]').innerHTML = pActBody(emp, dt, i); return; }
  if (c.matches('[data-v22-deldone]')) { const m = d.dataset.msg; d.close(); H.render(m || ''); return; }
  if (c.matches('[data-v22-bulksave]')) { bulkUpdSave(d); return; }
  if (c.matches('[data-v22-cellsave]')) { cellSave(d, false); return; }
  if (c.matches('[data-v22-cellclear]')) { cellSave(d, true); return; }
  if (c.matches('[data-v22-delgo]')) { bulkDelGo(d); return; }
  if (c.matches('[data-v22-jksave]')) { jkSave(d); return; }
  if (c.matches('[data-v22-jkarchgo]')) { archGo(d, 'jk', c.dataset.v22Jkarchgo); return; }
  if (c.matches('[data-v22-mssave]')) { msSave(d); return; }
  if (c.matches('[data-v22-msarchgo]')) { archGo(d, 'ms', c.dataset.v22Msarchgo); return; }
  if (c.matches('[data-v22-tpl]')) { download('template-import-jadwal-shift-v22.csv', toCsv([TPL, ['DMO-0061', addD(TODAY, 2), 'PAGI']]), 'text/csv;charset=utf-8'); return; }
  if (c.matches('[data-v22-check]')) { if (IMP.res) importCheck(d); return; }
  if (c.matches('[data-v22-impback]')) { importDlg(); return; }
  if (c.matches('[data-v22-impgo]')) { importGo(d); return; }
  if (c.matches('[data-v22-expgo]')) { expGo(d); return; }
  if (c.matches('[data-v22-resetgo]')) { resetSim(); SELT = new Set(); SELS = new Set(); SELP = new Set(); d.close(); H.render('Simulasi Demo Mode v2.2 direset ke dataset awal.'); return; }
  if (c.matches('[data-v22-src]')) {
    const v = c.dataset.v22Src, { id, params } = H.parseHash(); setSrc(v);
    if (v === 'v22' && deepExisting(params)) { H.go(id, {}); return; }
    H.render(v === 'v22' ? 'Sumber data: Demo Mode v2.2 (Okt–Nov 2026).' : 'Sumber data: Existing (7–13 Nov 2026).'); return;
  }
  if (c.matches('[data-v22-corr]')) { corrDlg(c.dataset.v22Corr); return; }
  if (c.matches('[data-v22-corrsave]')) { corrSave(d); return; }
  if (c.matches('[data-v22-tpsave]')) { tpSave(d); return; }
  if (c.matches('[data-v22-crejgo]')) { const r = corrDecide(d.dataset.id, 'reject', d.querySelector('[data-v22-crejreason]').value); if (typeof r === 'string') dErr(d, r); else d.close(); return; }
  if (c.matches('[data-v22-cdec]')) {
    if (c.dataset.v22Cdec === 'approve') { corrDecide(c.dataset.id, 'approve'); return; }
    const dl = openDlg('Tolak Koreksi Presensi', `<p>${esc(c.dataset.id)} · alasan penolakan wajib (minimal 5 karakter, aturan existing).</p><label class="nv05-reason">Alasan<textarea data-v22-crejreason rows="3"></textarea></label>${errP}`, '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn" data-v22-crejgo>Tolak</button>', 'prs-small');
    dl.dataset.id = c.dataset.id; return;
  }
  if (!onV22()) return;
  c.closest('details')?.removeAttribute('open');
  if (c.matches('[data-v22-tp]')) { tpDlg(c.dataset.v22Tp); return; }
  if (c.matches('[data-v22-reset]')) { if (canManage()) openDlg('Reset simulasi', '<p>Kembalikan seluruh perubahan Demo Mode v2.2 (Jadwal Tetap, Jadwal Shift, master, import, lock Payroll simulasi, keputusan Approval, koreksi, edit HRD dan riwayat) ke dataset awal? Data existing tidak terpengaruh.</p>', '<button type="button" class="btn ghost" data-v22-close>Batal</button><button type="button" class="btn v22-danger" data-v22-resetgo>Reset</button>'); return; }
  if (c.matches('[data-v22-selall]')) {
    const kind = c.dataset.v22Selall, p = H.parseHash().params, f = sFilters(p), set = SETS[kind]();
    sPeople(f).forEach(e => set.add(e.id)); document.querySelectorAll(`[${PICK[kind]}]`).forEach(b => { b.checked = true; }); syncSel(kind); return;
  }
  if (c.matches('[data-v22-selclear]')) { const kind = c.dataset.v22Selclear; SETS[kind]().clear(); document.querySelectorAll(`[${PICK[kind]}]`).forEach(b => { b.checked = false; }); syncSel(kind); return; }
  if (c.matches('[data-v22-bulkupd]')) { if (canManage()) bulkUpdDlg(); return; }
  if (c.matches('[data-v22-cell]')) { cellDlg(c.dataset.v22Cell); return; }
  if (c.matches('[data-v22-bulkdel]')) { if (canManage()) bulkDelDlg(); return; }
  if (c.matches('[data-v22-jkadd]')) { if (canManage()) jkDlg(null); return; }
  if (c.matches('[data-v22-jkedit]')) { if (canManage()) jkDlg(c.dataset.v22Jkedit); return; }
  if (c.matches('[data-v22-jkarch]')) { if (canManage()) jkArchDlg(c.dataset.v22Jkarch); return; }
  if (c.matches('[data-v22-msadd]')) { if (canManage()) msDlg(null); return; }
  if (c.matches('[data-v22-msedit]')) { if (canManage()) msDlg(c.dataset.v22Msedit); return; }
  if (c.matches('[data-v22-msarch]')) { if (canManage()) msArchDlg(c.dataset.v22Msarch); return; }
  if (c.matches('[data-v22-import]')) { if (canManage()) importDlg(); return; }
  if (c.matches('[data-v22-sexport]')) { expDlg('shift'); return; }
  if (c.matches('[data-v22-pexport]')) { expDlg(c.dataset.v22Pexport); if (c.dataset.scope === 'sel') { const f = document.querySelector('[data-v22-expform]'); f.dataset.scope = 'sel'; f.insertAdjacentHTML('afterbegin', `<p data-v22-expsel><b>${SELP.size}</b> karyawan terpilih.</p>`); } return; }
  if (c.matches('[data-v22-pdetail]')) { ev.preventDefault(); pDetailDlg(c.dataset.v22Pdetail, c.dataset.act); return; }
  if (c.matches('[data-v22-pimport]')) { pImportInfo(); }
});
window.addEventListener('hashchange', () => { const d = document.querySelector('[data-v22-dlg]'); if (d && d.open) d.close(); });
})();
