/* JAENS ERP · Portal HRD · F1-NV02 Master Organisasi (NP-HAWK-HRD-F1-NV02-001 · fase P1) — DATA DEMO / SIMULASI.
   Overlay terisolasi `hr.org` (T1-a): master Business Unit, Outlet, Department dan Position dengan versi Effective Date,
   status Active/Inactive, histori before/after, proteksi P01–P13 dan Impact Validation.
   - SCHEMA hrd-model.js TIDAK dinaikkan; overlay dibuat lazy dan tidak menulis people/placements (158 profil tetap).
   - Seed = master existing di hrd-model.js dengan ID yang sama (BU/OUT/DIV/POS). Nama aktif dari master ini disalin ke
     objek konstanta (HR.BU/ENTITIES/OUTLETS/DIVISIONS/POSITIONS) sehingga semua layar membaca satu sumber (T1-d, T1-g).
   - Position global (T1-e): Director, Attendant, Security ditambahkan TANPA pemegang (Vacant). Relasi Department
     posisi existing dicatat sebagai "Department default (legacy)"; penugasan lintas BU/Outlet dibangun di P2.
   - Kelola = izin `org.manage` (Manager HRD, Owner) (T1-f). Validasi ini berjalan di model browser (Demo Mode),
     BUKAN validasi keamanan backend. Deterministik, tanpa jaringan. */
const HRORG = (() => {
  const H = (typeof HR !== 'undefined') ? HR : require('./hrd-model.js');
  const TODAY = H.TODAY;
  const TYPES = {
    bu: { label: 'Business Unit', prefix: 'ENT-ORG', code: 'BU' },
    outlet: { label: 'Outlet', prefix: 'OUT-ORG', code: 'OUT' },
    dept: { label: 'Department', prefix: 'DIV-ORG', code: 'DEP' },
    pos: { label: 'Position', prefix: 'POS-ORG', code: 'POS' }
  };
  /* posisi global baru (D5, D6, N5): tanpa karyawan fiktif */
  const NEW_POS = [['POS-DIR', 'DIR', 'Director', 'Jabatan organisasi tertinggi. Bukan Owner Role (D5).'], ['POS-ATD', 'ATD', 'Attendant', 'Tim outlet, melapor ke Spa Supervisor (D6).'], ['POS-SEC', 'SEC', 'Security', 'Tim outlet, melapor ke Spa Supervisor (D6).']];
  const SEED_BY = 'Master existing (hrd-model.js)';
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d + 'T00:00:00Z'));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function seed() {
    const items = [];
    const mk = (type, id, code, name, rel = {}, desc = '') => items.push({ id, type, seed: true, createdBy: SEED_BY, createdAt: TODAY, v: [{ eff: '2000-01-01', code, name, desc, status: 'Active', rel, by: SEED_BY, at: TODAY }] });
    H.BU.forEach(b => mk('bu', b.id, b.code, b.name));
    H.OUTLETS.forEach(o => mk('outlet', o.id, o.code, o.name, { bu: o.entity }, `Nama SER: ${o.ser}`));
    H.DIVISIONS.forEach(d => mk('dept', d.id, d.id.slice(4), d.name, {}, d.note || ''));
    H.POSITIONS.forEach(p => mk('pos', p.id, p.id.slice(4), p.name, { dept: p.division }, ''));
    NEW_POS.forEach(([id, code, name, desc]) => mk('pos', id, code, name, {}, desc));
    return { v: 1, items, hist: [], seq: 0 };
  }
  function ensure(hr) { if (!hr.org || hr.org.v !== 1) hr.org = seed(); sync(hr); return hr.org; }

  /* versi yang berlaku pada tanggal (Effective Date) */
  const versions = (it) => it.v.slice().sort((a, b) => a.eff.localeCompare(b.eff) || a.at.localeCompare(b.at));
  function cur(it, date = TODAY) { const vs = versions(it).filter(x => x.eff <= date); return vs[vs.length - 1] || null; }
  const pending = (it, date = TODAY) => versions(it).filter(x => x.eff > date);
  const view = (it, date = TODAY) => { const c = cur(it, date); return c ? { id: it.id, type: it.type, seed: !!it.seed, ...c, scheduled: pending(it, date).length } : { id: it.id, type: it.type, seed: !!it.seed, ...versions(it)[0], status: 'Terjadwal', notYet: true, scheduled: pending(it, date).length }; };
  const list = (hr, type, date = TODAY) => ensure(hr).items.filter(i => i.type === type).map(i => view(i, date));
  const get = (hr, id) => ensure(hr).items.find(i => i.id === id);
  const nameOf = (hr, id, date = TODAY) => { const it = get(hr, id); return it ? (cur(it, date) || versions(it)[0]).name : id; };

  /* satu sumber: nama aktif master → objek konstanta yang dibaca semua modul HRD */
  function sync(hr) {
    const org = hr.org; if (!org) return;
    const set = (arr, id, name) => { const o = arr.find(x => x.id === id); if (o && name) o.name = name; };
    for (const it of org.items) {
      const c = cur(it); if (!c) continue;
      if (it.type === 'bu') { set(H.BU, it.id, c.name); set(H.ENTITIES, it.id, c.name); }
      if (it.type === 'outlet') set(H.OUTLETS, it.id, c.name);
      if (it.type === 'dept') set(H.DIVISIONS, it.id, c.name);
      if (it.type === 'pos') set(H.POSITIONS, it.id, c.name);
    }
  }

  /* ---------- referensi & Impact Validation (P05, P11) ---------- */
  const activePl = (hr, date = TODAY) => hr.placements.filter(p => p.from <= date && (!p.to || p.to >= date));
  function refs(hr, id, date = TODAY) {
    const it = get(hr, id); if (!it) return null;
    const act = activePl(hr, date), all = hr.placements;
    const by = { bu: 'entity', outlet: 'location', dept: 'division', pos: 'position' }[it.type];
    const actPl = act.filter(p => p[by] === id || (it.type === 'outlet' && p.leads === id));
    const histPl = all.filter(p => p[by] === id || (it.type === 'outlet' && p.leads === id));
    const children = it.type === 'bu' ? ensure(hr).items.filter(x => x.type === 'outlet' && cur(x)?.rel?.bu === id && cur(x)?.status === 'Active').map(x => x.id)
      : it.type === 'dept' ? ensure(hr).items.filter(x => x.type === 'pos' && cur(x)?.rel?.dept === id && cur(x)?.status === 'Active').map(x => x.id) : [];
    const combos = new Set(act.filter(p => p[by] === id).map(p => [p.entity, p.location, p.division, p.position].join('|')));
    /* referensi modul lain (lowongan/permintaan F4 memakai position/outlet) */
    const f4 = hr.f4 || {};
    const other = [...(hr.vacancies || []), ...(f4.vacancies || []), ...(f4.requests || []), ...(f4.reqs || [])].filter(x => x && (x.position === id || x.location === id || x.outlet === id)).length;
    /* N1: jumlah karyawan = Employee Placement aktual (Spa Supervisor yang memimpin outlet lewat `leads` tidak dihitung ganda) */
    const emp = new Set(act.filter(p => p[by] === id).map(p => p.emp)).size, leads = act.filter(p => it.type === 'outlet' && p.leads === id).map(p => p.emp);
    /* P2 (bila dimuat): Organization Assignment & Reporting Line ikut dihitung sebagai referensi */
    const ext = api.extRefs ? api.extRefs(hr, id, it.type, date) : { asg: 0, lines: 0 };
    return {
      id, type: it.type, seed: !!it.seed, employees: emp, leads, assignments: api.extRefs ? ext.asg : combos.size, children, reportingLines: ext.lines, other,
      activeRefs: actPl.length + children.length + ext.asg + ext.lines, everUsed: histPl.length + other + ext.asg + ext.lines + (it.seed ? 1 : 0) > 0,
      dataUnavailable: it.type === 'bu' && !H.ENTITIES.some(e => e.id === id)
    };
  }
  function impact(hr, id, change = {}) {
    const r = refs(hr, id); if (!r) return null;
    const v = view(get(hr, id));
    const lines = [];
    if (change.name && change.name !== v.name) lines.push(`Nama tampil berubah "${v.name}" → "${change.name}" di semua layar HRD yang membaca master ini`);
    if (change.code && change.code !== v.code) lines.push(`Kode berubah ${v.code} → ${change.code} (ID ${id} tetap)`);
    if (change.status && change.status !== v.status) lines.push(`Status ${v.status} → ${change.status}`);
    if (change.rel && JSON.stringify(change.rel) !== JSON.stringify(v.rel || {})) lines.push('Relasi master berubah');
    return { ...r, master: `${TYPES[v.type].label} · ${v.name} (${id})`, lines, needsConfirm: r.activeRefs > 0 || r.employees > 0 || r.other > 0 };
  }

  /* ---------- validasi ---------- */
  function dupCheck(hr, type, name, code, rel, selfId) {
    const peers = list(hr, type).filter(x => x.id !== selfId && x.status !== 'Dihapus');
    /* P08: duplikat per jenis & lingkup (Outlet per Business Unit), nama dinormalisasi */
    const scope = (x) => type === 'outlet' ? (x.rel || {}).bu === (rel || {}).bu : true;
    const n = norm(name);
    const hit = peers.find(x => scope(x) && norm(x.name) === n);
    if (hit) throw new Error(`Duplikat ditolak: ${TYPES[type].label} "${hit.name}" (${hit.id}) sudah ada${type === 'outlet' ? ' di Business Unit yang sama' : ''}.`);
    if (code) { const c = peers.find(x => norm(x.code) === norm(code)); if (c) throw new Error(`Duplikat ditolak: kode ${code} sudah dipakai ${TYPES[type].label} "${c.name}".`); }
  }
  function relCheck(hr, type, rel) {
    if (type === 'outlet') {
      const bu = rel && rel.bu ? get(hr, rel.bu) : null;
      if (!bu || bu.type !== 'bu') throw new Error('Business Unit wajib dipilih untuk Outlet.');
      if (cur(bu)?.status !== 'Active') throw new Error('Business Unit tidak aktif. Penempatan baru hanya memakai master aktif.');
    }
    if (type === 'pos' && rel && rel.dept) {
      const d = get(hr, rel.dept);
      if (!d || d.type !== 'dept' || cur(d)?.status !== 'Active') throw new Error('Department default harus master Department yang aktif.');
    }
  }
  const autoCode = (hr, type, name) => {
    const base = (norm(name).split(' ').map(w => w[0]).join('') || TYPES[type].code).toUpperCase().slice(0, 4);
    let c = base, i = 1; const used = new Set(list(hr, type).map(x => norm(x.code)));
    while (used.has(norm(c))) c = base + (++i);
    return c;
  };
  const record = (hr, ctx, it, kind, before, after, eff) => {
    const org = ensure(hr);
    org.hist.unshift({ id: `OHI-${String(++org.seq).padStart(4, '0')}`, ref: it.id, type: it.type, kind, before, after, eff, by: ctx.by, at: `${TODAY} ${new Date().toTimeString().slice(0, 5)}` });
    ctx.audit(hr, ctx.by, `Master Organisasi · ${kind}`, `${TYPES[it.type].label} ${it.id}: ${kind}`, { object: 'Master Organisasi', ref: it.id, before: before ? summary(before) : '—', after: after ? summary(after) : '—', effective: eff });
  };
  const summary = (v) => `${v.code} · ${v.name} · ${v.status}${v.rel && v.rel.bu ? ' · BU ' + v.rel.bu : ''}${v.rel && v.rel.dept ? ' · Dept ' + v.rel.dept : ''}`;

  /* ---------- aksi (via HR.update → EXT.update) ---------- */
  function update(state, hr, action, input, ctx) {
    if (!['org-save', 'org-status', 'org-delete'].includes(action)) return undefined;
    ctx.need('org.manage'); /* P01, P12 */
    const org = ensure(hr);
    const eff = input.eff || TODAY;
    if (!isDate(eff)) throw new Error('Effective Date wajib diisi (YYYY-MM-DD).');
    if (action === 'org-save') {
      const type = input.type; if (!TYPES[type]) throw new Error('Jenis master tidak dikenal.');
      const name = String(input.name || '').trim().replace(/\s+/g, ' ');
      if (name.length < 2) throw new Error('Nama wajib diisi (minimal 2 karakter).');
      const rel = type === 'outlet' ? { bu: input.bu || '' } : type === 'pos' ? (input.dept ? { dept: input.dept } : {}) : {};
      relCheck(hr, type, rel);
      const desc = String(input.desc || '').trim();
      if (!input.id) {
        const code = String(input.code || '').trim().toUpperCase() || autoCode(hr, type, name);
        dupCheck(hr, type, name, code, rel, null);
        if (eff < TODAY) throw new Error('Effective Date master baru tidak boleh sebelum hari ini (histori tidak direkonstruksi).');
        const status = input.status === 'Inactive' ? 'Inactive' : 'Active';
        let n = org.items.filter(i => i.type === type && !i.seed).length + 1, id; do { id = `${TYPES[type].prefix}-${String(n++).padStart(3, '0')}`; } while (org.items.some(i => i.id === id));
        const it = { id, type, seed: false, demo: true, createdBy: ctx.by, createdAt: TODAY, v: [{ eff, code, name, desc, status, rel, by: ctx.by, at: TODAY }] };
        org.items.push(it); record(hr, ctx, it, 'Tambah', null, it.v[0], eff); sync(hr);
        return id;
      }
      const it = get(hr, input.id); if (!it || it.type !== type) throw new Error('Master tidak ditemukan.');
      const before = view(it);
      const code = String(input.code || '').trim().toUpperCase() || before.code;
      dupCheck(hr, type, name, code, rel, it.id);
      const last = versions(it)[it.v.length - 1];
      /* P02, P07, NV08: perubahan = versi baru; tidak menimpa histori, tidak tumpang tindih */
      if (eff < last.eff) throw new Error(`Effective Date sebelum versi terakhir (${last.eff}) tidak diizinkan: histori tidak boleh ditimpa.`);
      if (it.v.some(x => x.eff === eff && eff !== TODAY)) throw new Error(`Sudah ada perubahan terjadwal pada ${eff}. Gunakan tanggal lain.`);
      const after = { ...clone(before.notYet ? versions(it)[0] : cur(it) || last), code, name, desc, rel };
      delete after.id; delete after.type; delete after.seed; delete after.scheduled; delete after.notYet;
      if (JSON.stringify([after.code, after.name, after.desc, after.rel]) === JSON.stringify([before.code, before.name, before.desc || '', before.rel || {}])) throw new Error('Tidak ada perubahan untuk disimpan.');
      const imp = impact(hr, it.id, { name, code, rel });
      if (imp.needsConfirm && input.confirm !== '1') throw new Error(`Impact Validation wajib dikonfirmasi: ${imp.employees} karyawan, ${imp.assignments} assignment, ${imp.children.length} master turunan terkait.`);
      const same = it.v.findIndex(x => x.eff === eff);
      const ver = { ...after, eff, status: after.status || 'Active', by: ctx.by, at: TODAY };
      if (same >= 0) it.v[same] = ver; else it.v.push(ver);
      record(hr, ctx, it, 'Edit', before, ver, eff); sync(hr);
      return it.id;
    }
    const it = get(hr, input.id); if (!it) throw new Error('Master tidak ditemukan.');
    const before = view(it), r = refs(hr, it.id);
    if (action === 'org-status') {
      const to = input.to === 'Active' ? 'Active' : 'Inactive';
      if (before.status === to) throw new Error(`Master sudah ${to}.`);
      /* P05: tidak bisa nonaktif bila masih punya referensi aktif */
      if (to === 'Inactive' && r.activeRefs > 0) throw new Error(`Nonaktifkan ditolak: masih ada ${r.activeRefs} referensi aktif (${r.employees} karyawan${r.children.length ? `, ${r.children.length} master turunan aktif` : ''}).`);
      if (to === 'Active' && it.type === 'outlet') relCheck(hr, 'outlet', before.rel);
      if (eff < versions(it)[it.v.length - 1].eff) throw new Error('Effective Date sebelum versi terakhir tidak diizinkan.');
      const base = clone(cur(it) || versions(it)[0]);
      const ver = { ...base, eff, status: to, by: ctx.by, at: TODAY };
      const same = it.v.findIndex(x => x.eff === eff);
      if (same >= 0) it.v[same] = ver; else it.v.push(ver);
      record(hr, ctx, it, to === 'Inactive' ? 'Nonaktifkan' : 'Aktifkan kembali', before, ver, eff); sync(hr);
      return it.id;
    }
    /* P03, P13: hapus hanya bila belum pernah dipakai dan bukan master existing */
    if (it.seed) throw new Error('Hapus ditolak: master existing dipakai modul HRD (P13). Gunakan Nonaktifkan bila tidak lagi dipakai.');
    if (r.everUsed) throw new Error(`Hapus ditolak: master pernah dipakai (${r.employees} karyawan aktif, referensi lain ${r.other}).`);
    if (r.children.length) throw new Error(`Hapus ditolak: masih ada ${r.children.length} master turunan.`);
    org.items = org.items.filter(x => x.id !== it.id);
    record(hr, ctx, it, 'Hapus', before, null, TODAY);
    return it.id;
  }
  function purge(hr) { if (hr.org) { hr.org.items = hr.org.items.filter(i => i.seed || !i.demo); } }
  function keep(hr) { return hr.org ? { org: hr.org } : null; }
  const history = (hr, id) => ensure(hr).hist.filter(h => !id || h.ref === id);

  const prev = { update: H.EXT.update, purge: H.EXT.purge, keep: H.EXT.keep, ensure: H.EXT.ensure };
  H.EXT.update = (state, hr, action, input, ctx) => { const r = update(state, hr, action, input, ctx); return r !== undefined ? r : prev.update ? prev.update(state, hr, action, input, ctx) : (() => { throw new Error('Aksi HRD tidak dikenal: ' + action); })(); };
  H.EXT.purge = (hr) => { prev.purge?.(hr); purge(hr); };
  H.EXT.keep = (hr) => { const k = prev.keep?.(hr) || {}; const ko = keep(hr); if (ko) k.org = ko.org; return k; };
  H.EXT.ensure = (hr) => { if (hr.f2 && hr.f2.org) { hr.org = hr.f2.org; delete hr.f2.org; } prev.ensure?.(hr); if (hr.org) sync(hr); };
  const api = { TYPES, NEW_POS, norm, ensure, sync, list, get, view, cur, versions, nameOf, refs, impact, history, update };
  H.ORG = api;
  return api;
})();
if (typeof module !== 'undefined') module.exports = HRORG;
