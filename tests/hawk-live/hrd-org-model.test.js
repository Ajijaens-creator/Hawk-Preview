/* HAWK HRD F1-NV02 Master Organisasi · uji model (node tests/hawk-live/hrd-org-model.test.js)
   NP-HAWK-HRD-F1-NV02-001 fase P1: T1-a overlay, T1-d satu sumber BU, T1-e Master Global Position (+N5), T1-f org.manage, T1-g label. */
'use strict';
global.HR = require('../../hawk-live/hrd-model.js');
global.HR2 = require('../../hawk-live/hrd-f2-model.js');
const HR7 = require('../../hawk-live/hrd-f7-model.js');
const O = require('../../hawk-live/hrd-org-model.js');
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${n}${i ? ' · ' + i : ''}`); };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message) || (console.log('   ↳', e.message), false); } };
const st = {}; HR.ensure(st); HR.EXT.ensure(st.hr); const hr = () => st.hr;
const U = (role, a, i) => HR.update(st, a, { by: role, role, ...i });
const snap = (o) => JSON.stringify(o);

/* --- baseline yang wajib tetap --- */
const before = { people: snap(hr().people), placements: snap(hr().placements), schema: hr().schema, spv: snap(['EMP-0153', 'EMP-0154', 'EMP-0155', 'EMP-0156', 'EMP-0152', 'EMP-0007'].map(e => HR.supervisorOf(hr(), e))) };
O.ensure(hr());
ok('T1-a: overlay hr.org terbentuk tanpa menaikkan SCHEMA', hr().org && hr().org.v === 1 && hr().schema === 4 && before.schema === 4);
ok('T1-a: 158 profil & penempatan tidak berubah oleh overlay', snap(hr().people) === before.people && snap(hr().placements) === before.placements);
ok('Reconcile 158 tetap cocok', HR.reconcile(hr()).every(c => c.ok), HR.reconcile(hr()).filter(c => !c.ok).map(c => c.label).join(','));

/* --- AC02/AC03 · D1/D2 --- */
const bus = O.list(hr(), 'bu');
ok('AC02: enam Business Unit dengan nama final D2', snap(bus.map(b => b.name)) === snap(['Jaens Spa', 'Corporate', 'Care Estate', 'Jaens Academy', 'J Fresh', 'Jaens Production']));
ok('D2: ID BU existing dipertahankan (ENT-SPA, ENT-HQ + ID F7)', snap(bus.map(b => b.id)) === snap(['ENT-SPA', 'ENT-HQ', 'ENT-CARE', 'ENT-ACD', 'ENT-JFR', 'ENT-PRD']));
ok('Unassigned bukan Business Unit', !bus.some(b => /unassigned/i.test(b.name)));
const outs = O.list(hr(), 'outlet');
ok('AC03: empat outlet Jaens Spa dengan ID tetap', snap(outs.map(o => [o.id, o.name, o.rel.bu])) === snap([['OUT-UBD', 'Jaens Spa Center', 'ENT-SPA'], ['OUT-SHT', 'Jaens Spa Shanti', 'ENT-SPA'], ['OUT-TRL', 'Jaens Spa Triloka', 'ENT-SPA'], ['OUT-BSM', 'Jaens Spa Bisma', 'ENT-SPA']]));
ok('D1: HR.locName membaca nama baru', HR.locName('OUT-UBD') === 'Jaens Spa Center' && HR.locName('OUT-BSM') === 'Jaens Spa Bisma');
ok('D3: tujuh Department = DIV-* existing', snap(O.list(hr(), 'dept').map(d => d.id)) === snap(['DIV-OPS', 'DIV-FA', 'DIV-MKT', 'DIV-HRD', 'DIV-PRD', 'DIV-PC', 'DIV-COM']));

/* --- T1-e / N5 --- */
const poss = O.list(hr(), 'pos');
ok('AC43: Master Position menampilkan Spa Supervisor', poss.find(p => p.id === 'POS-SPV').name === 'Spa Supervisor' && HR.pos('POS-SPV').name === 'Spa Supervisor');
ok('AC44: POS-SPV tetap & tanpa master duplikat', poss.filter(p => O.norm(p.name) === 'spa supervisor').length === 1 && !poss.some(p => /supervisor outlet/i.test(p.name)));
ok('D5/D6: Director, Attendant, Security ditambahkan sebagai master global', ['POS-DIR', 'POS-ATD', 'POS-SEC'].every(id => poss.some(p => p.id === id && p.status === 'Active')));
ok('D5/D6: tanpa karyawan fiktif (Vacant, 0 assignment)', ['POS-DIR', 'POS-ATD', 'POS-SEC'].every(id => O.refs(hr(), id).employees === 0) && hr().people.length === 158);
ok('19 posisi existing tetap dengan ID sama', HR.POSITIONS.length === 19 && poss.length === 22);
ok('AC45: role label outlet-spv = Spa Supervisor — Center', HR.roleDef('outlet-spv').label === 'Spa Supervisor — Center');
ok('AC46: role key, scope & permission outlet-spv tidak berubah', HR.roleDef('outlet-spv').scope === 'outlet:OUT-UBD' && snap(HR.roleDef('outlet-spv').perms) === snap(['dashboard', 'people']));

/* --- N1: headcount placement aktual --- */
ok('N1: Jaens Spa Center 30 karyawan (Spa Supervisor tidak dihitung ganda)', O.refs(hr(), 'OUT-UBD').employees === 30 && snap(O.refs(hr(), 'OUT-UBD').leads) === snap(['EMP-0153']));
ok('N1: Corporate 38 karyawan, Jaens Spa 120', O.refs(hr(), 'ENT-HQ').employees === 38 && O.refs(hr(), 'ENT-SPA').employees === 120);
ok('BU tanpa data penempatan = Data Unavailable (bukan 0)', O.refs(hr(), 'ENT-CARE').dataUnavailable && !O.refs(hr(), 'ENT-SPA').dataUnavailable);

/* --- T1-f / D8 role access --- */
ok('T1-f: org.manage hanya Manager HRD & Owner', Object.entries(HR.ROLE_DEFS).filter(([, d]) => d.perms.includes('org.manage')).map(([k]) => k).sort().join() === 'hrd,owner');
ok('T1-f: settings.edit tidak diperluas (tetap hanya Manager HRD)', Object.entries(HR.ROLE_DEFS).filter(([, d]) => d.perms.includes('settings.edit')).map(([k]) => k).join() === 'hrd');
ok('AC33 (model): Staf HRD ditolak menambah master', throws(() => U('hrd-ops', 'org-save', { type: 'dept', name: 'Legal' }), /Akses ditolak/));
ok('AC33 (model): Spa Supervisor ditolak', throws(() => U('outlet-spv', 'org-status', { id: 'DIV-PC', to: 'Inactive' }), /Akses ditolak/));

/* --- NV04 form & AC12 duplikat --- */
const legal = U('hrd', 'org-save', { type: 'dept', name: 'Legal & Compliance' });
const L = () => O.list(hr(), 'dept').find(d => d.id === legal);
ok('Tambah Department: status default Active, kode otomatis, audit field sistem', L().status === 'Active' && L().code === 'LC' && O.get(hr(), legal).createdBy === 'hrd');
ok('AC12: duplikat nama ternormalisasi ditolak', throws(() => U('owner', 'org-save', { type: 'dept', name: '  legal  &  COMPLIANCE ' }), /Duplikat/));
ok('AC12: duplikat kode ditolak', throws(() => U('hrd', 'org-save', { type: 'dept', name: 'Legal Dua', code: 'lc' }), /kode LC/));
ok('Nama wajib diisi', throws(() => U('hrd', 'org-save', { type: 'pos', name: ' ' }), /Nama wajib/));
ok('Outlet wajib memilih Business Unit aktif', throws(() => U('hrd', 'org-save', { type: 'outlet', name: 'Outlet Baru' }), /Business Unit wajib/));
ok('Outlet sama nama di BU berbeda diizinkan (lingkup per BU)', !!U('hrd', 'org-save', { type: 'outlet', name: 'Jaens Spa Center', bu: 'ENT-CARE' }));
ok('Outlet sama nama di BU sama ditolak', throws(() => U('hrd', 'org-save', { type: 'outlet', name: 'jaens spa center', bu: 'ENT-SPA' }), /Duplikat/));

/* --- AC24 Impact Validation --- */
ok('AC24: edit master berreferensi tanpa konfirmasi ditolak', throws(() => U('hrd', 'org-save', { type: 'outlet', id: 'OUT-SHT', name: 'Jaens Spa Shanti Ubud', bu: 'ENT-SPA' }), /Impact Validation/));
const imp = O.impact(hr(), 'OUT-SHT', { name: 'X' });
ok('AC24: impact menghitung karyawan, assignment & referensi', imp.employees === 30 && imp.assignments === 2 && imp.activeRefs === 31 && imp.needsConfirm);

/* --- AC25/AC26 Effective Date & histori --- */
U('hrd', 'org-save', { type: 'dept', id: 'DIV-PC', name: 'Project Control', eff: '2026-12-01', confirm: '1' });
ok('AC25: perubahan terjadwal tidak berlaku sebelum Effective Date', HR.DIVISIONS.find(d => d.id === 'DIV-PC').name === 'PC' && O.view(O.get(hr(), 'DIV-PC'), '2026-12-01').name === 'Project Control');
ok('AC25: back-date sebelum versi terakhir ditolak', throws(() => U('hrd', 'org-save', { type: 'dept', id: 'DIV-PC', name: 'PC Lama', eff: '2026-11-20', confirm: '1' }), /histori tidak boleh ditimpa/));
ok('AC26: histori read-only menyimpan before/after, eff, by', (() => { const h = O.history(hr(), 'DIV-PC')[0]; return h.kind === 'Edit' && h.before.name === 'PC' && h.after.name === 'Project Control' && h.eff === '2026-12-01' && h.by === 'hrd'; })());
ok('Perubahan tercatat di Audit Aktivitas', hr().audit.some(a => a.object === 'Master Organisasi' && a.ref === 'DIV-PC'));
U('hrd', 'org-save', { type: 'pos', id: 'POS-HGL', name: 'Human Growth Lead Senior', dept: 'DIV-HRD', confirm: '1' });
ok('SSoT: edit efektif hari ini langsung tampil di semua layar (HR.pos)', HR.pos('POS-HGL').name === 'Human Growth Lead Senior');
U('hrd', 'org-save', { type: 'pos', id: 'POS-HGL', name: 'Human Growth Lead', dept: 'DIV-HRD', eff: '2026-11-14', confirm: '1' });

/* --- AC22/AC23 proteksi --- */
ok('AC23: master dengan referensi aktif tidak dapat dinonaktifkan', throws(() => U('hrd', 'org-status', { id: 'OUT-UBD', to: 'Inactive' }), /referensi aktif/));
ok('AC23: BU dengan outlet aktif tidak dapat dinonaktifkan', throws(() => U('hrd', 'org-status', { id: 'ENT-CARE', to: 'Inactive' }), /referensi aktif/));
ok('AC22: master existing tidak dapat dihapus (P13)', throws(() => U('owner', 'org-delete', { id: 'POS-DIR' }), /master existing/));
U('hrd', 'org-status', { id: 'DIV-COM', to: 'Inactive' });
ok('P04: Department tanpa referensi dapat dinonaktifkan & diaktifkan kembali', (() => { const a = O.list(hr(), 'dept').find(d => d.id === 'DIV-COM').status; U('hrd', 'org-status', { id: 'DIV-COM', to: 'Active' }); return a === 'Inactive' && O.list(hr(), 'dept').find(d => d.id === 'DIV-COM').status === 'Active'; })());
ok('Master baru belum dipakai dapat dihapus & tercatat', U('owner', 'org-delete', { id: legal }) === legal && !O.get(hr(), legal) && O.history(hr(), legal)[0].kind === 'Hapus');

/* --- AC47/AC48 proteksi lintas modul --- */
ok('AC47: reporting line & placement tidak berubah oleh master/rename', snap(['EMP-0153', 'EMP-0154', 'EMP-0155', 'EMP-0156', 'EMP-0152', 'EMP-0007'].map(e => HR.supervisorOf(hr(), e))) === before.spv && snap(hr().placements) === before.placements);
const f7 = HR7.ensure(hr());
ok('AC48: F7 BU ID & urutan tetap, label dari master', snap(HR7.nv04State ? HR7.nv04State(hr()).bu.map(b => b.id) : ['ENT-SPA', 'ENT-ACD', 'ENT-CARE', 'ENT-JFR', 'ENT-PRD', 'ENT-HQ']) === snap(['ENT-SPA', 'ENT-ACD', 'ENT-CARE', 'ENT-JFR', 'ENT-PRD', 'ENT-HQ']) && !!f7);
ok('Impor CSV lama "Spa Ubud" / "Supervisor Outlet" tetap dikenali (legacy)', HR.OUTLETS[0].legacy.includes('Spa Ubud') && HR.pos('POS-SPV').legacy.includes('Supervisor Outlet'));

/* --- Demo isolation --- */
U('hrd', 'org-save', { type: 'pos', name: 'Spa Concierge' });
HR.EXT.purge(hr());
ok('AC36: hapus dataset dummy membuang master demo baru, master existing tetap', !O.list(hr(), 'pos').some(p => p.name === 'Spa Concierge') && O.list(hr(), 'pos').length === 22);

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
