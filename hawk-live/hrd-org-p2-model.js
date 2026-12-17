/* JAENS ERP · Portal HRD · F1-NV02 Organization Assignment & Hybrid Reporting Line (NP-HAWK-HRD-F1-NV02-002 · P2)
   DATA DEMO / SIMULASI. Memperluas overlay `hr.org` (P1) TANPA menaikkan versi overlay (v tetap 1) agar kode P1
   tetap membaca master bila P2 di-revert. Tambahan: `asg` (Organization Assignment + Structural Slot), `line`
   (Reporting Line: default per Position, Manual Individual Override, Functional), histori di `hist` yang sama.
   - T1-c: penempatan BARU (placement-change, employee-add termasuk konversi kandidat F4, import-commit) hanya ke
     Assignment jenis Penempatan berklasifikasi Valid Active dan berstatus Active pada tanggal efektif (Q2).
     Posisi tanpa konfigurasi Payroll (thp) ditolak dengan pesan baku (Q3, Demo Mode saja).
   - T1-b: resolver `reportsTo()` → {boss, mode, status OK/Vacant/Need Review, functional}. `supervisorOf()` tetap
     mengembalikan Employee ID / null; fallback legacy hanya bila belum dikonfigurasi. Approval (canDecide) TETAP memakai
     `supervisorOfLegacy` (Q1): Reporting Line, Override dan Functional tidak memberi kewenangan approval.
   - Structural Slot tidak menambah headcount, tidak memberi Role Access, tidak memutasi Employee Placement (N6, Q2).
   Validasi berjalan di model browser (Demo Mode), BUKAN validasi keamanan backend. Deterministik, tanpa jaringan. */
const HRORG2 = (() => {
  const H = (typeof HR !== 'undefined') ? HR : require('./hrd-model.js');
  const O = H.ORG || require('./hrd-org-model.js');
  const TODAY = H.TODAY;
  const SEED_BY = 'Seed P2 (klasifikasi T1-c / konfigurasi legacy T1-b)';
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d + 'T00:00:00Z'));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const CLS = { active: 'Valid Active', legacy: 'Legacy Placement', review: 'Need Review' };
  const KIND = { placement: 'Penempatan', structural: 'Slot Struktur' };
  const LKIND = { default: 'Default Position (Automatic)', override: 'Manual Individual Override', functional: 'Functional' };
  const SHORT = { 'OUT-UBD': 'Center', 'OUT-SHT': 'Shanti', 'OUT-TRL': 'Triloka', 'OUT-BSM': 'Bisma' };
  const HQ = H.HQ.id;

  /* ---------- seed ---------- */
  const buOfLoc = (loc) => loc === HQ ? 'ENT-HQ' : (H.OUTLETS.find(o => o.id === loc) || {}).entity || null;
  function seedAsg(hr) {
    const out = [], seen = new Map();
    /* Q2: klasifikasi 25 kombinasi placement aktif (bukan otomatis Valid Active) */
    for (const p of hr.placements.filter(x => x.from <= TODAY && (!x.to || x.to >= TODAY))) {
      const k = [p.entity, p.location, p.division, p.position].join('|');
      if (!seen.has(k)) seen.set(k, p);
    }
    const cls = (p) => p.position === 'POS-SPV' && p.location === HQ ? ['legacy', 'C1: diakui untuk Spa Supervisor existing; penempatan baru menunggu keputusan PIC HRD. Slot struktur di Outlet.']
      : p.position === 'POS-PDM' ? ['review', 'C2: aturan legacy menjadikan Production Lead atasan dirinya sendiri. Penempatan existing tetap sah.']
      : ['active', ''];
    let n = 0;
    [...seen.values()].sort((a, b) => [a.entity, a.location, a.division, a.position].join('|').localeCompare([b.entity, b.location, b.division, b.position].join('|'))).forEach(p => {
      const [c, note] = cls(p);
      out.push({ id: `ASG-${String(++n).padStart(3, '0')}`, seed: true, createdBy: SEED_BY, createdAt: TODAY, v: [{ eff: '2000-01-01', kind: 'placement', cls: c, bu: p.entity, loc: p.location, dept: p.division, pos: p.position, label: '', slots: null, holder: 'placement', note, status: 'Active', by: SEED_BY, at: TODAY }] });
    });
    /* Structural Slot (N6, Q4, D6, C4, C5): tanpa karyawan fiktif */
    const slot = (id, bu, loc, dept, pos, label, holder, note) => out.push({ id, seed: true, createdBy: SEED_BY, createdAt: TODAY, v: [{ eff: '2000-01-01', kind: 'structural', cls: '', bu, loc, dept, pos, label, slots: 1, holder, note, status: 'Active', by: SEED_BY, at: TODAY }] });
    slot('SLT-DIR', 'ENT-HQ', HQ, 'DIV-OPS', 'POS-DIR', 'Director', 'placement', 'Q4/C4: puncak struktur Jaens Spa. Vacant; bukan Owner Role.');
    for (const o of H.OUTLETS) {
      const s = SHORT[o.id] || o.id;
      slot(`SLT-SPV-${o.id.slice(4)}`, o.entity, o.id, 'DIV-OPS', 'POS-SPV', `Spa Supervisor — ${s}`, 'leads', 'N6: label slot struktur, bukan role. Pemegang dari field leads; penempatan aktual tetap Corporate · Operations.');
      slot(`SLT-ATD-${o.id.slice(4)}`, o.entity, o.id, 'DIV-OPS', 'POS-ATD', `Attendant — ${s}`, 'placement', 'D6/C5: Vacant.');
      slot(`SLT-SEC-${o.id.slice(4)}`, o.entity, o.id, 'DIV-OPS', 'POS-SEC', `Security — ${s}`, 'placement', 'D6/C5: Vacant.');
    }
    return out;
  }
  /* T1-b: konfigurasi default meniru aturan legacy (paritas 158 profil). Tidak semua Manager → Director (C3). */
  function seedLine() {
    const out = []; let n = 0;
    const add = (pos, to, note = '') => out.push({ id: `RPL-${String(++n).padStart(3, '0')}`, seed: true, kind: 'default', createdBy: SEED_BY, createdAt: TODAY, v: [{ eff: '2000-01-01', kind: 'default', pos, emp: '', to, note, status: 'Active', by: SEED_BY, at: TODAY }] });
    ['POS-THR', 'POS-RCP', 'POS-ATD', 'POS-SEC'].forEach(p => add(p, { t: 'pos', ref: 'POS-SPV', match: 'outlet' }, 'Tim outlet → Spa Supervisor outlet (slot struktur).'));
    ['POS-SPV', 'POS-OPS'].forEach(p => add(p, { t: 'pos', ref: 'POS-AOM', match: 'any' }));
    add('POS-AOM', { t: 'pos', ref: 'POS-OM', match: 'any' });
    add('POS-OM', { t: 'slot', ref: 'SLT-DIR' }, 'Q4: Operational Manager → Director (Vacant).');
    ['POS-ACC', 'POS-FIN'].forEach(p => add(p, { t: 'pos', ref: 'POS-FM', match: 'dept' }));
    ['POS-CRT', 'POS-SOC', 'POS-FV'].forEach(p => add(p, { t: 'pos', ref: 'POS-MM', match: 'dept' }));
    ['POS-HRO', 'POS-HGL', 'POS-REC'].forEach(p => add(p, { t: 'pos', ref: 'POS-HRM', match: 'dept' }));
    add('POS-PDS', { t: 'pos', ref: 'POS-PDM', match: 'dept' });
    ['POS-FM', 'POS-MM', 'POS-HRM'].forEach(p => add(p, { t: 'top' }, 'C3: posisi tertinggi department sampai HRD mengonfigurasi garisnya.'));
    add('POS-DIR', { t: 'top' }, 'Director = puncak struktur.');
    /* POS-PDM sengaja tanpa konfigurasi (C2): resolver memakai legacy dan menandai Need Review. */
    return out;
  }
  function ensure(hr) {
    const org = O.ensure(hr);
    if (!Array.isArray(org.asg)) org.asg = seedAsg(hr);
    if (!Array.isArray(org.line)) org.line = seedLine();
    return org;
  }

  /* ---------- versi ---------- */
  const versions = (it) => it.v.slice().sort((a, b) => a.eff.localeCompare(b.eff) || a.at.localeCompare(b.at));
  const cur = (it, date = TODAY) => { const vs = versions(it).filter(x => x.eff <= date); return vs[vs.length - 1] || null; };
  const view = (it, date = TODAY) => { const c = cur(it, date), sch = versions(it).filter(x => x.eff > date).length; return c ? { id: it.id, seed: !!it.seed, ...c, scheduled: sch } : { id: it.id, seed: !!it.seed, ...versions(it)[0], status: 'Terjadwal', notYet: true, scheduled: sch }; };
  const asgList = (hr, date = TODAY) => ensure(hr).asg.map(a => view(a, date));
  const lineList = (hr, date = TODAY) => ensure(hr).line.map(l => view(l, date));
  const getAsg = (hr, id) => ensure(hr).asg.find(a => a.id === id);
  const getLine = (hr, id) => ensure(hr).line.find(l => l.id === id);

  /* ---------- placement & pemegang ---------- */
  const actPl = (hr, date = TODAY) => hr.placements.filter(p => p.from <= date && (!p.to || p.to >= date));
  const plOf = (hr, emp, date = TODAY) => H.placementOn(hr, emp, date) || H.upcomingOf(hr, emp, date);
  const posName = (hr, id) => O.nameOf(hr, id);
  const empName = (hr, id) => (hr.people.find(p => p.id === id) || {}).name || id;
  function holders(hr, a, date = TODAY) {
    const pl = actPl(hr, date);
    if (a.kind === 'structural') return pl.filter(p => p.position === a.pos && (a.holder === 'leads' ? p.leads === a.loc : p.location === a.loc)).map(p => p.emp);
    return pl.filter(p => p.entity === a.bu && p.location === a.loc && p.division === a.dept && p.position === a.pos).map(p => p.emp);
  }

  /* ---------- T1-c: Controlled Assignment ---------- */
  const PAYROLL_MSG = 'Konfigurasi Payroll untuk jabatan ini belum tersedia. Silakan koordinasikan dengan PIC Payroll.';
  function placeCheck(hr, { location, position, date = TODAY }) {
    ensure(hr);
    const ps = H.pos(position), master = O.get(hr, position);
    if (master && master.type === 'pos' && (!ps || !ps.thp)) return PAYROLL_MSG; /* Q3 */
    if (!ps) return null; /* posisi tidak dikenal: pesan existing pemanggil */
    const bu = buOfLoc(location);
    const hits = asgList(hr, date).filter(a => a.kind === 'placement' && a.loc === location && a.pos === position && !a.notYet);
    const ok = hits.find(a => a.status === 'Active' && a.cls === 'active' && a.bu === bu);
    if (ok) return null;
    const where = `${H.locName(location)} · ${posName(hr, position)}`;
    const leg = hits.find(a => a.status === 'Active' && a.cls === 'legacy');
    if (leg) return `Penempatan ditolak: kombinasi ${where} tercatat sebagai Legacy Placement (${leg.id}) dan hanya diakui untuk penempatan existing. Penempatan baru menunggu konfigurasi Manager HRD.`;
    const rev = hits.find(a => a.status === 'Active' && a.cls === 'review');
    if (rev) return `Penempatan ditolak: kombinasi ${where} berstatus Need Review (${rev.id}). Tinjau Organization Assignment terlebih dahulu.`;
    return `Penempatan ditolak: kombinasi ${where} belum menjadi Organization Assignment aktif pada ${date}. Hubungi Manager HRD untuk konfigurasi.`;
  }

  /* ---------- T1-b: Hybrid Reporting Resolver ---------- */
  const lineOn = (org, pred, date) => org.line.map(l => ({ l, c: cur(l, date) })).filter(x => x.c && x.c.status === 'Active' && pred(x.c));
  function target(hr, org, to, pl, emp, date) {
    if (!to || to.t === 'top') return { boss: null, status: 'OK', top: true };
    if (to.t === 'emp') { const p = plOf(hr, to.ref, date); return !p ? { boss: null, status: 'Need Review', why: `Atasan ${to.ref} tidak punya penempatan aktif` } : to.ref === emp ? { boss: null, status: 'Need Review', why: 'Self reporting' } : { boss: to.ref, status: 'OK' }; }
    if (to.t === 'slot') {
      const s = org.asg.find(a => a.id === to.ref), c = s && cur(s, date);
      if (!c || c.status !== 'Active') return { boss: null, status: 'Need Review', why: `Slot ${to.ref} tidak aktif` };
      const hs = holders(hr, c, date).filter(e => e !== emp);
      return hs.length === 1 ? { boss: hs[0], status: 'OK', slot: s.id } : hs.length === 0 ? { boss: null, status: 'Vacant', slot: s.id, why: `${c.label || posName(hr, c.pos)} belum memiliki pemegang` } : { boss: null, status: 'Need Review', slot: s.id, why: `${hs.length} pemegang slot (ambigu)` };
    }
    if (to.t === 'pos') {
      const act = actPl(hr, date).filter(p => p.position === to.ref && p.emp !== emp);
      const m = to.match === 'outlet' ? act.filter(p => p.leads === pl.location || (p.location === pl.location && pl.location !== HQ)) : to.match === 'dept' ? act.filter(p => p.division === pl.division) : act;
      const self = actPl(hr, date).some(p => p.position === to.ref && p.emp === emp) && m.length === 0;
      if (self) return { boss: null, status: 'Need Review', why: 'Self reporting' };
      const slot = to.match === 'outlet' ? org.asg.find(a => { const c = cur(a, date); return c && c.kind === 'structural' && c.pos === to.ref && c.loc === pl.location; }) : null;
      return m.length === 1 ? { boss: m[0].emp, status: 'OK', slot: slot && slot.id } : m.length === 0 ? { boss: null, status: 'Vacant', slot: slot && slot.id, why: `${posName(hr, to.ref)} belum memiliki pemegang` } : { boss: null, status: 'Need Review', why: `${m.length} kandidat atasan ${posName(hr, to.ref)} (ambigu)` };
    }
    return { boss: null, status: 'Need Review', why: 'Konfigurasi tidak dikenal' };
  }
  function resolve(hr, org, emp, date = TODAY) {
    const pl = plOf(hr, emp, date);
    const fn = lineOn(org, c => c.kind === 'functional' && (c.emp === emp || (!c.emp && pl && c.pos === pl.position)), date).map(x => ({ id: x.l.id, ...target(hr, org, x.c.to, pl || {}, emp, date) })).filter(f => f.boss);
    if (!pl) return { emp, boss: null, mode: '—', status: 'Need Review', why: 'Tidak ada penempatan aktif', functional: [] };
    const ov = lineOn(org, c => c.kind === 'override' && c.emp === emp, date)[0];
    if (ov) return { emp, ...target(hr, org, ov.c.to, pl, emp, date), mode: 'Manual', line: ov.l.id, functional: fn };
    const df = lineOn(org, c => c.kind === 'default' && c.pos === pl.position, date)[0];
    if (df) return { emp, ...target(hr, org, df.c.to, pl, emp, date), mode: 'Automatic', line: df.l.id, functional: fn };
    /* F. legacy fallback: hanya bila belum dikonfigurasi; tidak menyembunyikan self/kosong */
    const lg = H.supervisorOfLegacy(hr, emp, date);
    const top = !lg && H.pos(pl.position) && H.pos(pl.position).level === 'manager';
    if (lg === emp) return { emp, boss: null, legacyBoss: lg, mode: 'Legacy', status: 'Need Review', why: 'Self reporting (aturan legacy, belum dikonfigurasi)', functional: fn };
    if (!lg && !top) return { emp, boss: null, legacyBoss: null, mode: 'Legacy', status: 'Need Review', why: 'Atasan tidak dapat ditentukan (belum dikonfigurasi)', functional: fn };
    return { emp, boss: lg, legacyBoss: lg, mode: 'Legacy', status: 'OK', top: !lg, why: 'Belum ada konfigurasi Reporting Line (fallback legacy)', functional: fn };
  }
  const reportsTo = (hr, emp, date = TODAY) => resolve(hr, ensure(hr), emp, date);
  /* kompatibilitas: Employee ID / null. Vacant → null; Need Review/legacy → nilai legacy (tampilan tidak berubah). */
  function supervisorOf(hr, emp, date = TODAY) {
    const r = reportsTo(hr, emp, date);
    if (r.status === 'OK') return r.boss;
    if (r.status === 'Vacant') return null;
    return H.supervisorOfLegacy(hr, emp, date);
  }
  /* rantai Direct sampai puncak; circular → daftar emp */
  function chainCycle(hr, org, emp, date) {
    const seen = [emp]; let e = emp;
    for (let i = 0; i < 60; i++) { const r = resolve(hr, org, e, date); if (r.status !== 'OK' || !r.boss) return null; if (seen.includes(r.boss)) return [...seen, r.boss]; seen.push(r.boss); e = r.boss; }
    return seen;
  }
  function summaryAll(hr, date = TODAY) {
    const org = ensure(hr);
    return hr.people.filter(p => plOf(hr, p.id, date)).map(p => resolve(hr, org, p.id, date));
  }

  /* ---------- referensi untuk P1 (Impact Validation & P03/P05 master) ---------- */
  function extRefs(hr, id, type, date = TODAY) {
    const org = ensure(hr);
    const key = { bu: 'bu', outlet: 'loc', dept: 'dept', pos: 'pos' }[type];
    const asg = org.asg.filter(a => { const c = cur(a, date) || versions(a)[0]; return c && c.status === 'Active' && c[key] === id; }).length;
    const lines = type === 'pos' ? org.line.filter(l => { const c = cur(l, date) || versions(l)[0]; return c && c.status === 'Active' && (c.pos === id || (c.to && c.to.ref === id)); }).length : 0;
    return { asg, lines };
  }
  O.extRefs = extRefs;

  /* ---------- histori & audit ---------- */
  const descA = (hr, v) => v ? `${KIND[v.kind]} · ${v.label ? v.label + ' · ' : ''}${O.nameOf(hr, v.bu)} · ${H.locName(v.loc)} · ${O.nameOf(hr, v.dept)} · ${posName(hr, v.pos)}${v.kind === 'placement' ? ' · ' + CLS[v.cls] : ''} · ${v.status}` : '—';
  const toTxt = (hr, to) => !to ? '—' : to.t === 'top' ? 'Posisi tertinggi (tanpa atasan)' : to.t === 'emp' ? `Karyawan ${empName(hr, to.ref)} (${to.ref})` : to.t === 'slot' ? `Slot ${(cur(getAsg(hr, to.ref) || { v: [{ eff: '2000-01-01', at: '' }] }) || {}).label || to.ref}` : `${posName(hr, to.ref)}${to.match === 'outlet' ? ' · outlet yang sama' : to.match === 'dept' ? ' · department yang sama' : ''}`;
  const descL = (hr, v) => v ? `${LKIND[v.kind]} · ${v.emp ? `${empName(hr, v.emp)} (${v.emp})` : posName(hr, v.pos)} → ${toTxt(hr, v.to)} · ${v.status}` : '—';
  function record(hr, ctx, it, obj, kind, before, after, eff) {
    const org = ensure(hr), d = obj === 'asg' ? descA : descL;
    org.hist.unshift({ id: `OHI-${String(++org.seq).padStart(4, '0')}`, ref: it.id, type: obj, kind, before: before ? d(hr, before) : null, after: after ? d(hr, after) : null, eff, by: ctx.by, at: `${TODAY} ${new Date().toTimeString().slice(0, 5)}` });
    ctx.audit(hr, ctx.by, `${obj === 'asg' ? 'Organization Assignment' : 'Reporting Line'} · ${kind}`, `${it.id}: ${kind}`, { object: 'Master Organisasi', ref: it.id, before: before ? d(hr, before) : '—', after: after ? d(hr, after) : '—', effective: eff });
  }
  const history = (hr, id) => ensure(hr).hist.filter(h => h.ref === id);
  const addVer = (it, ver) => { const i = it.v.findIndex(x => x.eff === ver.eff); if (i >= 0) it.v[i] = ver; else it.v.push(ver); };
  function effCheck(it, eff, isNew) {
    if (!isDate(eff)) throw new Error('Effective Date wajib diisi (YYYY-MM-DD).');
    if (eff < TODAY) throw new Error('Effective Date tidak boleh sebelum hari ini: transaksi & histori existing tidak diubah retroaktif.');
    if (!isNew) {
      const last = versions(it)[it.v.length - 1];
      if (eff < last.eff) throw new Error(`Effective Date sebelum versi terakhir (${last.eff}) tidak diizinkan: histori tidak boleh ditimpa.`);
      if (it.v.some(x => x.eff === eff && eff !== TODAY)) throw new Error(`Sudah ada perubahan terjadwal pada ${eff}. Gunakan tanggal lain.`);
    }
  }
  const activeMaster = (hr, id, type, label) => { const it = O.get(hr, id); if (!it || it.type !== type || (O.cur(it) || {}).status !== 'Active') throw new Error(`${label} wajib memilih master ${label} yang aktif.`); };

  /* ---------- aksi Organization Assignment ---------- */
  function asgSave(hr, input, ctx) {
    const org = ensure(hr), eff = input.eff || TODAY;
    const old = input.id ? getAsg(hr, input.id) : null;
    if (input.id && !old) throw new Error('Assignment tidak ditemukan.');
    const base = old ? clone(cur(old) || versions(old)[0]) : {};
    const kind = old ? base.kind : (input.kind === 'structural' ? 'structural' : 'placement');
    const v = { kind, bu: input.bu || base.bu || '', loc: input.loc || base.loc || '', dept: input.dept || base.dept || '', pos: input.pos || base.pos || '',
      cls: kind === 'placement' ? (CLS[input.cls] ? input.cls : base.cls || 'active') : '', label: kind === 'structural' ? String(input.label || base.label || '').trim() : '',
      slots: kind === 'structural' ? Math.max(1, Math.min(50, Number(input.slots || base.slots || 1) | 0)) : null, holder: base.holder || 'placement', note: String(input.note ?? base.note ?? '').trim(), status: base.status || 'Active' };
    activeMaster(hr, v.bu, 'bu', 'Business Unit');
    if (v.loc !== HQ) { activeMaster(hr, v.loc, 'outlet', 'Outlet'); const ob = (O.cur(O.get(hr, v.loc)).rel || {}).bu; if (ob !== v.bu) throw new Error('Outlet tidak sesuai Business Unit yang dipilih.'); }
    else if (v.bu !== 'ENT-HQ') throw new Error('Lokasi Office hanya untuk Business Unit Corporate.');
    activeMaster(hr, v.dept, 'dept', 'Department'); activeMaster(hr, v.pos, 'pos', 'Position');
    if (kind === 'structural' && v.label.length < 2) throw new Error('Label slot wajib diisi.');
    effCheck(old, eff, !old);
    if (old) { const b0 = view(old), u0 = holders(hr, b0).length; if (['bu', 'loc', 'dept', 'pos'].some(k => b0[k] !== v[k]) && u0) throw new Error(`Ditolak: Assignment dipakai ${u0} karyawan. Kombinasi tidak dapat diganti; buat Assignment baru lalu nonaktifkan yang lama setelah tidak dipakai (P05).`); }
    /* duplikat kombinasi aktif */
    const same = asgList(hr, eff).find(a => a.id !== (old && old.id) && a.status === 'Active' && a.kind === kind && a.bu === v.bu && a.loc === v.loc && a.dept === v.dept && a.pos === v.pos && (kind === 'placement' || a.label.toLowerCase() === v.label.toLowerCase()));
    if (same) throw new Error(`Duplikat ditolak: kombinasi aktif yang sama sudah ada (${same.id}).`);
    if (!old) {
      let n = org.asg.filter(a => !a.seed).length + 1, id; do { id = `ASG-N${String(n++).padStart(3, '0')}`; } while (org.asg.some(a => a.id === id));
      const it = { id, seed: false, demo: true, createdBy: ctx.by, createdAt: TODAY, v: [{ ...v, eff, by: ctx.by, at: TODAY }] };
      org.asg.push(it); record(hr, ctx, it, 'asg', 'Tambah', null, it.v[0], eff); return id;
    }
    const before = view(old);
    if (['bu', 'loc', 'dept', 'pos', 'cls', 'label', 'slots', 'note'].every(k => String(before[k] ?? '') === String(v[k] ?? ''))) throw new Error('Tidak ada perubahan untuk disimpan.');
    const used = holders(hr, before).length;
    if (['bu', 'loc', 'dept', 'pos'].some(k => before[k] !== v[k]) && used) throw new Error(`Ditolak: Assignment dipakai ${used} karyawan. Kombinasi tidak dapat diganti; buat Assignment baru lalu nonaktifkan yang lama setelah tidak dipakai (P05).`);
    if (used && input.confirm !== '1') throw new Error(`Impact Validation wajib dikonfirmasi: ${used} karyawan terkait Assignment ${old.id}. Employee Placement existing tidak berubah.`);
    const ver = { ...v, eff, by: ctx.by, at: TODAY }; addVer(old, ver);
    record(hr, ctx, old, 'asg', 'Edit', before, ver, eff); return old.id;
  }
  function asgStatus(hr, input, ctx) {
    const it = getAsg(hr, input.id); if (!it) throw new Error('Assignment tidak ditemukan.');
    const eff = input.eff || TODAY, before = view(it), to = input.to === 'Active' ? 'Active' : 'Inactive';
    if (before.status === to) throw new Error(`Assignment sudah ${to}.`);
    effCheck(it, eff, false);
    const used = holders(hr, before).length, lines = ensure(hr).line.filter(l => { const c = cur(l); return c && c.status === 'Active' && c.to && c.to.t === 'slot' && c.to.ref === it.id; }).length;
    if (to === 'Inactive' && (used || lines)) throw new Error(`Nonaktifkan ditolak: masih dipakai ${used} karyawan${lines ? ` dan ${lines} Reporting Line` : ''} (P05).`);
    const ver = { ...clone(cur(it) || versions(it)[0]), eff, status: to, by: ctx.by, at: TODAY }; addVer(it, ver);
    record(hr, ctx, it, 'asg', to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali', before, ver, eff); return it.id;
  }
  function asgDelete(hr, input, ctx) {
    const org = ensure(hr), it = getAsg(hr, input.id); if (!it) throw new Error('Assignment tidak ditemukan.');
    if (it.seed) throw new Error('Hapus ditolak: Assignment hasil klasifikasi data existing (P13). Gunakan Nonaktifkan bila tidak lagi dipakai.');
    const a = view(it);
    const ever = hr.placements.some(p => p.entity === a.bu && p.location === a.loc && p.division === a.dept && p.position === a.pos && a.kind === 'placement') || org.line.some(l => l.v.some(c => c.to && c.to.ref === it.id));
    if (holders(hr, a).length || ever) throw new Error('Hapus ditolak: Assignment pernah dipakai penempatan atau Reporting Line (P03).');
    org.asg = org.asg.filter(a => a.id !== it.id); record(hr, ctx, it, 'asg', 'Hapus', view(it), null, TODAY); return it.id;
  }

  /* ---------- aksi Reporting Line ---------- */
  function parseTo(input) {
    const t = input.toT;
    if (t === 'top') return { t: 'top' };
    if (t === 'emp') { if (!input.toEmp) throw new Error('Pilih karyawan atasan.'); return { t: 'emp', ref: input.toEmp }; }
    if (t === 'slot') { if (!input.toSlot) throw new Error('Pilih slot atasan.'); return { t: 'slot', ref: input.toSlot }; }
    if (t === 'pos') { if (!input.toPos) throw new Error('Pilih posisi atasan.'); return { t: 'pos', ref: input.toPos, match: ['outlet', 'dept', 'any'].includes(input.toMatch) ? input.toMatch : 'any' }; }
    throw new Error('Pilih jenis atasan.');
  }
  function lineSave(hr, input, ctx) {
    const org = ensure(hr), eff = input.eff || TODAY;
    const old = input.id ? getLine(hr, input.id) : null;
    if (input.id && !old) throw new Error('Reporting Line tidak ditemukan.');
    const base = old ? clone(cur(old) || versions(old)[0]) : {};
    const kind = old ? base.kind : (LKIND[input.kind] ? input.kind : '');
    if (!kind) throw new Error('Pilih jenis Reporting Line.');
    const v = { kind, pos: kind === 'override' ? '' : (input.pos ?? base.pos ?? ''), emp: kind === 'default' ? '' : (input.emp ?? base.emp ?? ''), to: parseTo(input), note: String(input.note ?? base.note ?? '').trim(), status: base.status || 'Active' };
    if (kind === 'default' && !v.pos) throw new Error('Pilih Position.');
    if (kind === 'override' && !v.emp) throw new Error('Pilih karyawan untuk Manual Individual Override.');
    if (kind === 'functional' && !v.pos && !v.emp) throw new Error('Pilih Position atau karyawan untuk Functional Reporting.');
    if (kind === 'functional' && v.to.t === 'top') throw new Error('Functional Reporting wajib menunjuk atasan fungsional.');
    if (v.pos) activeMaster(hr, v.pos, 'pos', 'Position');
    if (v.emp && !plOf(hr, v.emp, eff)) throw new Error(`Karyawan ${v.emp} tidak punya penempatan aktif pada ${eff}.`);
    if (v.to.t === 'pos') activeMaster(hr, v.to.ref, 'pos', 'Position atasan');
    if (v.to.t === 'slot') { const s = getAsg(hr, v.to.ref), c = s && cur(s, eff); if (!c || c.kind !== 'structural' || c.status !== 'Active') throw new Error('Slot atasan harus Slot Struktur yang aktif.'); }
    if (v.to.t === 'emp' && !plOf(hr, v.to.ref, eff)) throw new Error('Karyawan atasan tidak punya penempatan aktif.');
    /* E. self reporting */
    if (v.emp && v.to.t === 'emp' && v.to.ref === v.emp) throw new Error('Self Reporting ditolak: karyawan tidak boleh melapor ke dirinya sendiri.');
    if (v.pos && v.to.t === 'pos' && v.to.ref === v.pos) throw new Error('Self Reporting ditolak: Position tidak boleh melapor ke Position yang sama.');
    effCheck(old, eff, !old);
    /* satu konfigurasi Direct efektif per Position / karyawan */
    if (kind !== 'functional') {
      const dup = lineList(hr, eff).find(l => l.id !== (old && old.id) && l.status === 'Active' && l.kind === kind && (kind === 'default' ? l.pos === v.pos : l.emp === v.emp));
      if (dup) throw new Error(`Periode bertentangan: sudah ada ${LKIND[kind]} aktif (${dup.id}) untuk ${kind === 'default' ? posName(hr, v.pos) : empName(hr, v.emp)}. Edit konfigurasi tersebut.`);
    }
    /* simulasi: self/circular & dampak */
    const sim = clone(org), simIt = old ? sim.line.find(l => l.id === old.id) : { id: 'RPL-SIM', kind, v: [] };
    if (!old) sim.line.push(simIt);
    addVer(simIt, { ...v, eff, by: ctx.by, at: TODAY });
    const people = hr.people.filter(p => plOf(hr, p.id, eff));
    const affected = people.filter(p => { const a = resolve(hr, org, p.id, eff), b = resolve(hr, sim, p.id, eff); return a.boss !== b.boss || a.status !== b.status || JSON.stringify(a.functional.map(f => f.boss)) !== JSON.stringify(b.functional.map(f => f.boss)); });
    for (const p of affected) {
      const r = resolve(hr, sim, p.id, eff);
      if (r.why === 'Self reporting') throw new Error(`Self Reporting ditolak: ${empName(hr, p.id)} (${p.id}) akan melapor ke dirinya sendiri.`);
      const cyc = chainCycle(hr, sim, p.id, eff);
      if (cyc && new Set(cyc).size !== cyc.length) throw new Error(`Circular Reporting ditolak: ${cyc.map(e => empName(hr, e)).join(' → ')}.`);
    }
    if (kind !== 'functional' && affected.length && input.confirm !== '1') throw new Error(`Impact Validation wajib dikonfirmasi: ${affected.length} karyawan berganti atasan langsung/status (${affected.slice(0, 5).map(p => p.name).join(', ')}${affected.length > 5 ? ', …' : ''}). Kewenangan approval tidak berubah (Q1).`);
    if (!old) {
      let n = org.line.filter(l => !l.seed).length + 1, id; do { id = `RPL-N${String(n++).padStart(3, '0')}`; } while (org.line.some(l => l.id === id));
      const it = { id, seed: false, demo: true, kind, createdBy: ctx.by, createdAt: TODAY, v: [{ ...v, eff, by: ctx.by, at: TODAY }] };
      org.line.push(it); record(hr, ctx, it, 'line', 'Tambah', null, it.v[0], eff); return id;
    }
    const before = view(old);
    if (JSON.stringify([before.pos, before.emp, before.to, before.note]) === JSON.stringify([v.pos, v.emp, v.to, v.note])) throw new Error('Tidak ada perubahan untuk disimpan.');
    const ver = { ...v, eff, by: ctx.by, at: TODAY }; addVer(old, ver);
    record(hr, ctx, old, 'line', 'Edit', before, ver, eff); return old.id;
  }
  function lineStatus(hr, input, ctx) {
    const org = ensure(hr), it = getLine(hr, input.id); if (!it) throw new Error('Reporting Line tidak ditemukan.');
    const eff = input.eff || TODAY, before = view(it), to = input.to === 'Active' ? 'Active' : 'Inactive';
    if (before.status === to) throw new Error(`Reporting Line sudah ${to}.`);
    effCheck(it, eff, false);
    const ver = { ...clone(cur(it) || versions(it)[0]), eff, status: to, by: ctx.by, at: TODAY };
    const sim = clone(org); addVer(sim.line.find(l => l.id === it.id), ver);
    const n = hr.people.filter(p => plOf(hr, p.id, eff)).filter(p => resolve(hr, org, p.id, eff).boss !== resolve(hr, sim, p.id, eff).boss || resolve(hr, org, p.id, eff).status !== resolve(hr, sim, p.id, eff).status).length;
    if (n && before.kind !== 'functional' && input.confirm !== '1') throw new Error(`Impact Validation wajib dikonfirmasi: ${n} karyawan berganti atasan langsung/status.`);
    addVer(it, ver); record(hr, ctx, it, 'line', to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali', before, ver, eff); return it.id;
  }
  function lineDelete(hr, input, ctx) {
    const org = ensure(hr), it = getLine(hr, input.id); if (!it) throw new Error('Reporting Line tidak ditemukan.');
    if (it.seed) throw new Error('Hapus ditolak: konfigurasi default existing (P13). Gunakan Nonaktifkan atau Edit.');
    if (it.v.some(c => c.eff <= TODAY && c.status === 'Active')) throw new Error('Hapus ditolak: Reporting Line sudah pernah berlaku (P03). Gunakan Nonaktifkan agar histori tetap ada.');
    org.line = org.line.filter(l => l.id !== it.id); record(hr, ctx, it, 'line', 'Hapus', view(it), null, TODAY); return it.id;
  }

  /* ---------- EXT chain ---------- */
  const ACTIONS = { 'org-asg-save': asgSave, 'org-asg-status': asgStatus, 'org-asg-delete': asgDelete, 'org-line-save': lineSave, 'org-line-status': lineStatus, 'org-line-delete': lineDelete };
  function update(state, hr, action, input, ctx) {
    const fn = ACTIONS[action]; if (!fn) return undefined;
    ctx.need('org.manage'); /* P01, P12, D8: Owner & Manager HRD */
    return fn(hr, input, ctx);
  }
  function purge(hr) { if (hr.org) { if (hr.org.asg) hr.org.asg = hr.org.asg.filter(a => a.seed || !a.demo); if (hr.org.line) hr.org.line = hr.org.line.filter(l => l.seed || !l.demo); } }
  const prev = { update: H.EXT.update, purge: H.EXT.purge };
  H.EXT.update = (state, hr, action, input, ctx) => { const r = update(state, hr, action, input, ctx); return r !== undefined ? r : prev.update(state, hr, action, input, ctx); };
  H.EXT.purge = (hr) => { prev.purge?.(hr); purge(hr); };
  /* supervisorOf membaca resolver (T1-b); legacy tetap tersedia untuk approval (Q1) */
  H.supervisorOf = supervisorOf;
  const api = { CLS, KIND, LKIND, SHORT, PAYROLL_MSG, ensure, asgList, lineList, getAsg, getLine, view, cur, versions, holders, placeCheck, reportsTo, resolve, supervisorOf, summaryAll, chainCycle, history, toTxt, descA, descL, extRefs };
  Object.assign(O, { asgList, lineList, placeCheck, reportsTo, summaryAll, P2: api });
  return api;
})();
if (typeof module !== 'undefined') module.exports = HRORG2;
