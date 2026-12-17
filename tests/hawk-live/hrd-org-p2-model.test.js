/* HAWK HRD F1-NV02 P2 · Organization Assignment & Hybrid Reporting Line · uji model
   (node tests/hawk-live/hrd-org-p2-model.test.js) — NP-HAWK-HRD-F1-NV02-002, T1-b & T1-c, P2-AC01–AC27. */
'use strict';
global.HR = require('../../hawk-live/hrd-model.js');
global.HR2 = require('../../hawk-live/hrd-f2-model.js');
global.HR4 = require('../../hawk-live/hrd-f4-model.js');
const HR7 = require('../../hawk-live/hrd-f7-model.js');
const O = require('../../hawk-live/hrd-org-model.js');
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${n}${i ? ' · ' + i : ''}`); };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message) || (console.log('   ↳', e.message), false); } };
const st = {}; HR.ensure(st); HR.EXT.ensure(st.hr); const hr = () => st.hr;
const U = (role, a, i) => HR.update(st, a, { by: role, role, ...i });
const snap = (o) => JSON.stringify(o);
const roles = ['owner', 'hrd', 'hrd-ops', 'hg-lead', 'ops-manager', 'outlet-spv', 'therapist'];

/* ---------- baseline SEBELUM P2 dimuat ---------- */
O.ensure(hr());
HR7.batchLines(hr(), '2610'); hr().people.forEach(p => HR7.employerOf(hr(), p.id, '2026-11')); /* cache F7 lazy dibentuk sebelum snapshot */
const base = {
  people: snap(hr().people), placements: snap(hr().placements), schema: hr().schema, n: hr().people.length, pl: hr().placements.length,
  sup: hr().people.map(p => HR.supervisorOf(hr(), p.id)),
  decide: snap(roles.map(r => hr().queue.map(q => HR2.canDecide(hr(), r, q)))),
  f7: snap(hr().f7), emp: snap(hr().people.map(p => HR7.employerOf(hr(), p.id, '2026-11'))), lines: snap(HR7.batchLines(hr(), '2610')),
  audit: snap(hr().audit.slice()), queue: snap(hr().queue), vac: snap(hr().vacancies), items: snap(hr().org.items)
};
const P = require('../../hawk-live/hrd-org-p2-model.js');
P.ensure(hr());

/* ---------- AC01, AC17, AC18: klasifikasi & proteksi data ---------- */
const asg = P.asgList(hr()), pl = asg.filter(a => a.kind === 'placement'), sl = asg.filter(a => a.kind === 'structural');
ok('P2-AC01: 25 kombinasi existing diklasifikasikan (23 Valid Active, 1 Legacy, 1 Need Review)', pl.length === 25 && pl.filter(a => a.cls === 'active').length === 23 && pl.filter(a => a.cls === 'legacy').length === 1 && pl.filter(a => a.cls === 'review').length === 1);
ok('P2-AC01: Legacy = Corporate · Office · Operations · Spa Supervisor; Need Review = Production Lead', pl.find(a => a.cls === 'legacy').pos === 'POS-SPV' && pl.find(a => a.cls === 'legacy').loc === 'LOC-HQ' && pl.find(a => a.cls === 'review').pos === 'POS-PDM');
ok('P2-AC01: setiap placement aktif tercakup tepat satu Assignment', HR.people(hr(), 'hrd').length >= 0 && hr().placements.filter(p => p.from <= HR.TODAY && (!p.to || p.to >= HR.TODAY)).every(p => pl.filter(a => a.bu === p.entity && a.loc === p.location && a.dept === p.division && a.pos === p.position).length === 1));
ok('P2-AC18: 158 profil & 160 baris placement tidak berubah, SCHEMA tetap, overlay v tetap 1', snap(hr().people) === base.people && snap(hr().placements) === base.placements && base.n === 158 && base.pl === 160 && hr().schema === base.schema && hr().org.v === 1);
ok('P2-AC18: reconcile & EXPECTED tetap cocok', HR.reconcile(hr()).every(c => c.ok));
ok('P2-AC18: master P1 tidak berubah oleh seed P2', snap(hr().org.items) === base.items);

/* ---------- AC02, AC03, AC22: Structural Slot ---------- */
const slotOf = (pos) => sl.filter(a => a.pos === pos);
ok('P2-AC02: slot Vacant Director ×1, Attendant ×4, Security ×4 tanpa pemegang', slotOf('POS-DIR').length === 1 && slotOf('POS-ATD').length === 4 && slotOf('POS-SEC').length === 4 && [...slotOf('POS-DIR'), ...slotOf('POS-ATD'), ...slotOf('POS-SEC')].every(a => P.holders(hr(), a).length === 0));
ok('P2-AC02: slot tidak menambah headcount / karyawan fiktif', hr().people.length === 158 && !hr().people.some(p => ['POS-DIR', 'POS-ATD', 'POS-SEC'].includes(p.position)));
const spv = slotOf('POS-SPV');
ok('P2-AC03: empat slot Spa Supervisor — Center/Shanti/Triloka/Bisma', spv.map(a => a.label).join('|') === 'Spa Supervisor — Center|Spa Supervisor — Shanti|Spa Supervisor — Triloka|Spa Supervisor — Bisma');
ok('P2-AC03: pemegang slot dari leads (Mila, Tina, Dewik, Wahyudi), placement tetap Corporate', spv.map(a => P.holders(hr(), a).join()).join('|') === 'EMP-0153|EMP-0154|EMP-0155|EMP-0156' && ['EMP-0153', 'EMP-0154', 'EMP-0155', 'EMP-0156'].every(e => HR.placementOn(hr(), e).location === 'LOC-HQ'));
ok('P2-AC22: Role Label existing tetap satu (outlet-spv = Spa Supervisor — Center), slot label bukan role', Object.entries(HR.ROLE_DEFS).filter(([, r]) => /Spa Supervisor/.test(r.label)).map(([k]) => k).join() === 'outlet-spv' && !Object.values(HR.ROLE_DEFS).some(r => /Shanti|Triloka|Bisma/.test(r.label)));
ok('P2-AC22: scope outlet-spv tetap Center', HR.people(hr(), 'outlet-spv').every(p => { const x = HR.placementOn(hr(), p.id); return x.location === 'OUT-UBD' || p.id === 'EMP-0153'; }));

/* ---------- AC06, AC10, AC20: resolver & paritas ---------- */
ok('P2-AC06: paritas supervisorOf() 158/158 dengan baseline legacy', hr().people.every((p, i) => HR.supervisorOf(hr(), p.id) === base.sup[i]));
const res = P.summaryAll(hr()), by = (e) => res.find(r => r.emp === e);
ok('P2-AC06: Therapist Center → Mila (Automatic, OK)', by('EMP-0001').boss === 'EMP-0153' && by('EMP-0001').mode === 'Automatic' && by('EMP-0001').status === 'OK');
ok('P2-AC10/Q4: Operational Manager → Director Vacant; supervisorOf tetap null', by('EMP-0151').status === 'Vacant' && by('EMP-0151').boss === null && HR.supervisorOf(hr(), 'EMP-0151') === null && by('EMP-0151').slot === 'SLT-DIR');
const pdm = hr().placements.find(p => p.position === 'POS-PDM' && !p.to).emp;
ok('P2-AC20/C2: Production Lead legacy self reporting ditandai Need Review (fallback tidak menyembunyikan)', by(pdm).status === 'Need Review' && by(pdm).mode === 'Legacy' && /Self/.test(by(pdm).why));
ok('P2-AC10/C3: Finance, Marketing, HRD Manager = posisi tertinggi (tidak otomatis ke Director)', ['POS-FM', 'POS-MM', 'POS-HRM'].every(ps => { const e = hr().placements.find(p => p.position === ps && !p.to).emp; return by(e).status === 'OK' && by(e).top && by(e).boss === null; }));
ok('Status ringkas: 156 OK, 1 Vacant, 1 Need Review', res.filter(r => r.status === 'OK').length === 156 && res.filter(r => r.status === 'Vacant').length === 1 && res.filter(r => r.status === 'Need Review').length === 1);

ok('P2-AC14/AC24: P2 (seed + resolver) tidak mengubah Payroll, batch Dikunci, employer map & approval', snap(hr().f7) === base.f7 && snap(HR7.batchLines(hr(), '2610')) === base.lines && snap(hr().people.map(p => HR7.employerOf(hr(), p.id, '2026-11'))) === base.emp && snap(roles.map(r => hr().queue.map(q => HR2.canDecide(hr(), r, q)))) === base.decide);

/* ---------- AC04, AC17, AC19, AC26: Controlled Assignment ---------- */
const ADD = (i) => U('hrd', 'employee-add', { name: i.name, position: i.position, location: i.location, from: '2026-11-20' });
ok('P2-AC04: tambah karyawan ke kombinasi Valid Active diterima', /^EMP-/.test(ADD({ name: 'Uji Therapist Satu', position: 'POS-THR', location: 'OUT-UBD' })));
ok('P2-AC04: kombinasi tanpa Assignment ditolak dengan alasan', throws(() => ADD({ name: 'Uji Therapist Kantor', position: 'POS-THR', location: 'LOC-HQ' }), /belum menjadi Organization Assignment aktif/));
ok('P2-AC17: Legacy Placement (Spa Supervisor · Office) tidak terbuka untuk penempatan baru', throws(() => ADD({ name: 'Uji Supervisor Baru', position: 'POS-SPV', location: 'LOC-HQ' }), /Legacy Placement/));
ok('P2-AC17: Need Review (Production Lead) tidak terbuka untuk penempatan baru', throws(() => ADD({ name: 'Uji Production Lead', position: 'POS-PDM', location: 'LOC-HQ' }), /Need Review/));
ok('P2-AC19/Q3: posisi tanpa konfigurasi Payroll ditolak dengan pesan baku', throws(() => ADD({ name: 'Uji Attendant', position: 'POS-ATD', location: 'OUT-UBD' }), /^Konfigurasi Payroll untuk jabatan ini belum tersedia\. Silakan koordinasikan dengan PIC Payroll\.$/));
ok('P2-AC04: perubahan penempatan ke kombinasi valid diterima', /^PLC-/.test(U('hrd', 'placement-change', { emp: 'EMP-0002', location: 'OUT-SHT', from: '2026-12-01' })));
ok('P2-AC04: perubahan penempatan ke kombinasi tidak aktif ditolak, placement tidak tersentuh', (() => { const b = snap(hr().placements); return throws(() => U('hrd', 'placement-change', { emp: 'EMP-0003', location: 'LOC-HQ', from: '2026-12-01' }), /belum menjadi Organization Assignment aktif/) && snap(hr().placements) === b; })());
const rows = [{ nama: 'Uji Impor Valid', posisi: 'Therapist', outlet: 'Jaens Spa Bisma', shift: 'Pagi', telepon: '0811' }, { nama: 'Uji Impor Kantor', posisi: 'Therapist', outlet: 'Office Ubud', shift: 'Pagi', telepon: '0812' }];
const ib = U('hrd', 'import-commit', { batch: 'IMP-P2-UJI', rows: JSON.stringify(rows) });
const li = hr().f2.lastImport;
ok('P2-AC26: impor tidak melewati validasi; baris valid tetap diproses', li && li.rows[0].result === 'Berhasil' && li.rows[1].result === 'Gagal' && /Organization Assignment/.test(li.rows[1].reason), JSON.stringify(li && li.rows.map(r => r.result)));
/* konversi kandidat F4 memanggil employee-add dengan posisi/lokasi lowongan: semua lowongan existing valid */
ok('P2-AC05: semua lowongan & Permintaan Tenaga existing memakai kombinasi Valid Active', [...(hr().vacancies || []), ...((hr().f4 || {}).reqs || [])].every(v => !HR.ORG.placeCheck(hr(), { location: v.location || v.outlet, position: v.position })));
ok('P2-AC26: konversi kandidat lewat employee-add ke kombinasi tidak aktif ditolak', throws(() => HR.EXT.update(st, hr(), 'employee-add', { name: 'Uji Konversi F4', position: 'POS-CRT', location: 'OUT-UBD', from: '2026-12-01' }, { by: 'Made', role: 'hrd', need: () => {}, audit: (...a) => {} }), /Organization Assignment/));

/* ---------- AC12: Role Access ---------- */
ok('P2-AC12: Staf HRD ditolak mengelola Assignment', throws(() => U('hrd-ops', 'org-asg-save', { kind: 'placement', bu: 'ENT-SPA', loc: 'OUT-UBD', dept: 'DIV-OPS', pos: 'POS-OPS' }), /Akses ditolak/));
ok('P2-AC12: Spa Supervisor & Operational Manager ditolak mengelola Reporting Line', ['outlet-spv', 'ops-manager', 'hg-lead'].every(r => throws(() => U(r, 'org-line-save', { kind: 'override', emp: 'EMP-0001', toT: 'emp', toEmp: 'EMP-0154' }), /Akses ditolak/)));

/* ---------- Assignment rules ---------- */
const nA = U('hrd', 'org-asg-save', { kind: 'placement', bu: 'ENT-SPA', loc: 'OUT-UBD', dept: 'DIV-OPS', pos: 'POS-OPS', cls: 'active', eff: '2026-11-15' });
ok('Assignment baru tersimpan (Owner/Manager HRD) dengan histori & audit', /^ASG-N/.test(nA) && P.history(hr(), nA)[0].kind === 'Tambah' && hr().audit.some(a => a.ref === nA));
ok('Effective Date: Assignment terjadwal belum berlaku sebelum tanggalnya', !!HR.ORG.placeCheck(hr(), { location: 'OUT-UBD', position: 'POS-OPS', date: '2026-11-14' }) && !HR.ORG.placeCheck(hr(), { location: 'OUT-UBD', position: 'POS-OPS', date: '2026-11-15' }));
ok('Duplikat kombinasi aktif ditolak', throws(() => U('hrd', 'org-asg-save', { kind: 'placement', bu: 'ENT-SPA', loc: 'OUT-UBD', dept: 'DIV-OPS', pos: 'POS-THR', cls: 'active' }), /Duplikat/));
ok('Outlet harus sesuai Business Unit', throws(() => U('hrd', 'org-asg-save', { kind: 'placement', bu: 'ENT-HQ', loc: 'OUT-UBD', dept: 'DIV-OPS', pos: 'POS-OPS' }), /tidak sesuai Business Unit/));
ok('Business Unit wajib', throws(() => U('hrd', 'org-asg-save', { kind: 'placement', loc: 'OUT-UBD', dept: 'DIV-OPS', pos: 'POS-OPS' }), /Business Unit wajib/));
ok('Back-date ditolak (tidak retroaktif)', throws(() => U('hrd', 'org-asg-save', { kind: 'placement', bu: 'ENT-SPA', loc: 'OUT-SHT', dept: 'DIV-OPS', pos: 'POS-OPS', eff: '2026-11-01' }), /sebelum hari ini/));
const thr = pl.find(a => a.pos === 'POS-THR' && a.loc === 'OUT-UBD');
ok('P2-AC13: Assignment dipakai tidak dapat dinonaktifkan (P05)', throws(() => U('hrd', 'org-asg-status', { id: thr.id, to: 'Inactive' }), /Nonaktifkan ditolak: masih dipakai 2[56] karyawan/));
ok('P2-AC13: Assignment seed tidak dapat dihapus (P13)', throws(() => U('hrd', 'org-asg-delete', { id: thr.id }), /P13/));
ok('P2-AC13: edit Assignment dipakai wajib Impact Validation', throws(() => U('hrd', 'org-asg-save', { id: thr.id, note: 'uji impact' }), /Impact Validation wajib dikonfirmasi/) && U('hrd', 'org-asg-save', { id: thr.id, note: 'uji impact', confirm: '1' }) === thr.id);
ok('P2-AC13: kombinasi Assignment dipakai tidak dapat diganti', throws(() => U('hrd', 'org-asg-save', { id: thr.id, pos: 'POS-RCP', confirm: '1' }), /tidak dapat diganti/));
ok('Slot Director tidak dapat dinonaktifkan selama dipakai Reporting Line', throws(() => U('hrd', 'org-asg-status', { id: 'SLT-DIR', to: 'Inactive' }), /Reporting Line/));
ok('Klasifikasi C1 dapat diubah Manager HRD (Legacy → Valid Active) dengan konfirmasi', (() => { const leg = pl.find(a => a.cls === 'legacy'); U('hrd', 'org-asg-save', { id: leg.id, cls: 'active', confirm: '1' }); const r = !HR.ORG.placeCheck(hr(), { location: 'LOC-HQ', position: 'POS-SPV' }); U('hrd', 'org-asg-save', { id: leg.id, cls: 'legacy', confirm: '1', eff: '2026-11-13' }); return r && !!HR.ORG.placeCheck(hr(), { location: 'LOC-HQ', position: 'POS-SPV' }); })());
ok('P1 Impact Validation menghitung Assignment & Reporting Line', (() => { const r = O.refs(hr(), 'POS-SPV'); return r.assignments >= 5 && r.reportingLines >= 3; })());
ok('P1 master yang dipakai Assignment tidak dapat dinonaktifkan (Director)', throws(() => U('hrd', 'org-status', { id: 'POS-DIR', to: 'Inactive' }), /referensi aktif/));

/* ---------- AC07, AC08, AC09, AC11, AC21, AC27: Reporting Line ---------- */
const before = snap(roles.map(r => hr().queue.map(q => HR2.canDecide(hr(), r, q))));
ok('P2-AC09: Self Reporting ditolak', throws(() => U('hrd', 'org-line-save', { kind: 'override', emp: 'EMP-0001', toT: 'emp', toEmp: 'EMP-0001' }), /Self Reporting/));
ok('P2-AC09: Position ke Position sama ditolak', throws(() => U('hrd', 'org-line-save', { kind: 'functional', pos: 'POS-AOM', toT: 'pos', toPos: 'POS-AOM' }), /Self Reporting/));
const ovAom = () => U('hrd', 'org-line-save', { kind: 'override', emp: 'EMP-0151', toT: 'emp', toEmp: 'EMP-0152', confirm: '1' });
ok('P2-AC09: Circular Reporting ditolak (OM → AOM sementara AOM → OM)', throws(ovAom, /Circular Reporting/));
ok('P2-AC07: Override wajib Impact Validation', throws(() => U('hrd', 'org-line-save', { kind: 'override', emp: 'EMP-0001', toT: 'emp', toEmp: 'EMP-0154', eff: '2026-11-20' }), /Impact Validation wajib dikonfirmasi: 1 karyawan/));
const ov = U('hrd', 'org-line-save', { kind: 'override', emp: 'EMP-0001', toT: 'emp', toEmp: 'EMP-0154', eff: '2026-11-20', confirm: '1' });
ok('P2-AC07: Override berlaku sesuai Effective Date (sebelum = Mila, sesudah = Tina)', HR.ORG.reportsTo(hr(), 'EMP-0001').boss === 'EMP-0153' && HR.ORG.reportsTo(hr(), 'EMP-0001', '2026-11-20').boss === 'EMP-0154' && HR.ORG.reportsTo(hr(), 'EMP-0001', '2026-11-20').mode === 'Manual');
ok('P2-AC07: Override tidak mengubah default pemegang jabatan lain', HR.ORG.reportsTo(hr(), 'EMP-0004', '2026-11-20').boss === 'EMP-0153' && HR.ORG.reportsTo(hr(), 'EMP-0004', '2026-11-20').mode === 'Automatic');
ok('P2-AC07: Override menyimpan histori & audit', P.history(hr(), ov).length === 1 && hr().audit.some(a => a.ref === ov));
ok('P2-AC07: Override kedua untuk karyawan yang sama ditolak (periode bertentangan)', throws(() => U('hrd', 'org-line-save', { kind: 'override', emp: 'EMP-0001', toT: 'emp', toEmp: 'EMP-0155', confirm: '1', eff: '2026-11-25' }), /Periode bertentangan/));
const fnl = U('hrd', 'org-line-save', { kind: 'functional', emp: 'EMP-0153', toT: 'pos', toPos: 'POS-HGL', toMatch: 'any', eff: '2026-11-13' });
ok('P2-AC08: Functional tampil di resolver tanpa menggantikan Direct', HR.ORG.reportsTo(hr(), 'EMP-0153').functional.some(f => f.id === fnl) && HR.ORG.reportsTo(hr(), 'EMP-0153').boss === 'EMP-0152');
ok('P2-AC27/AC11: setelah Override & Functional sah, otorisasi canDecide() tidak berubah', snap(roles.map(r => hr().queue.map(q => HR2.canDecide(hr(), r, q)))) === before && before === base.decide);
const hgLead = hr().roleEmp['hg-lead'];
ok('P2-AC08: atasan fungsional tidak mendapat kewenangan approval', hr().queue.filter(q => q.emp === 'EMP-0153').every(q => !HR2.canDecide(hr(), 'hg-lead', q)) && !!hgLead);
const dPdm = U('hrd', 'org-line-save', { kind: 'default', pos: 'POS-PDM', toT: 'slot', toSlot: 'SLT-DIR', eff: '2026-11-13', confirm: '1' });
ok('C2: Production Lead dikonfigurasi ke Director → status Vacant, bukan lagi Need Review', HR.ORG.reportsTo(hr(), pdm).status === 'Vacant' && HR.ORG.reportsTo(hr(), pdm).mode === 'Automatic' && /^RPL-N/.test(dPdm));
ok('Default Position kedua untuk posisi sama ditolak', throws(() => U('hrd', 'org-line-save', { kind: 'default', pos: 'POS-PDM', toT: 'top', confirm: '1', eff: '2026-11-30' }), /Periode bertentangan/));
ok('Reporting Line yang sudah berlaku tidak dapat dihapus (P03)', throws(() => U('hrd', 'org-line-delete', { id: dPdm }), /P03/));
ok('Reporting Line seed tidak dapat dihapus (P13)', throws(() => U('hrd', 'org-line-delete', { id: 'RPL-001' }), /P13/));
ok('Nonaktifkan default berdampak wajib Impact Validation; sesudahnya fallback legacy terlihat', throws(() => U('hrd', 'org-line-status', { id: dPdm, to: 'Inactive', eff: '2026-11-28' }), /Impact Validation/) && U('hrd', 'org-line-status', { id: dPdm, to: 'Inactive', eff: '2026-11-28', confirm: '1' }) === dPdm && HR.ORG.reportsTo(hr(), pdm, '2026-11-28').status === 'Need Review');
ok('Ambigu: dua pemegang atasan → Need Review (tidak memilih acak)', (() => { const org = JSON.parse(JSON.stringify(hr().org)); org.line.find(l => l.v[0].pos === 'POS-OPS').v.push({ eff: '2026-11-13', kind: 'default', pos: 'POS-OPS', emp: '', to: { t: 'pos', ref: 'POS-SPV', match: 'any' }, status: 'Active', by: 't', at: 't' }); const e = hr().placements.find(p => p.position === 'POS-OPS' && !p.to).emp; return P.resolve(hr(), org, e).status === 'Need Review' && /ambigu/.test(P.resolve(hr(), org, e).why); })());
ok('Override ke atasan tanpa penempatan menjadi Need Review', (() => { const org = JSON.parse(JSON.stringify(hr().org)); org.line.push({ id: 'X', v: [{ eff: '2026-11-13', kind: 'override', emp: 'EMP-0010', pos: '', to: { t: 'emp', ref: 'EMP-9999' }, status: 'Active', by: 't', at: 't' }] }); return P.resolve(hr(), org, 'EMP-0010').status === 'Need Review'; })());

/* ---------- AC14, AC21, AC24: proteksi lintas modul ---------- */
ok('P2-AC24: batch Payroll Dikunci PAY-2610-01 tetap sama setelah seluruh aksi P2 (snapshot Locked)', snap(HR7.batchLines(hr(), '2610')) === base.lines && snap(hr().f7.batches.find(b => b.id === 'PAY-2610-01')) === snap(JSON.parse(base.f7).batches.find(b => b.id === 'PAY-2610-01')));
ok('P2-AC14/AC24: employer map (Legal Entity) 158 karyawan tidak berubah', snap(base.n && hr().people.slice(0, 158).map(p => HR7.employerOf(hr(), p.id, '2026-11'))) === base.emp);
ok('P2-AC21/AC24: audit lama, lowongan & histori mutasi tidak berubah', snap(hr().audit.slice(-JSON.parse(base.audit).length)) === base.audit && snap(hr().vacancies) === base.vac && hr().placements.filter(p => p.to === '2026-09-30').length === 2);
ok('P2-AC21: antrean approval & histori keputusan tidak berubah', snap(hr().queue) === base.queue);

/* ---------- AC15, AC25: dataset dummy & rollback ---------- */
const keepNon = HR.EXT.keep(hr());
HR.EXT.purge(hr());
ok('P2-AC15: Hapus dataset dummy membuang konfigurasi demo baru, seed tetap', hr().org.asg.every(a => a.seed || !a.demo) && hr().org.asg.filter(a => a.seed).length === 38 && hr().org.line.every(l => l.seed || !l.demo) && hr().org.line.filter(l => l.seed).length === 21);
ok('P2-AC15: keep() menyertakan overlay organisasi', !!(keepNon && keepNon.org && keepNon.org.asg));
const r1 = { org: JSON.parse(JSON.stringify(hr().org)), placements: hr().placements, people: hr().people };
O.ensure(r1);
ok('P2-AC25: kode P1 membaca overlay P2 tanpa reset (v=1, master & array P2 utuh)', r1.org.v === 1 && Array.isArray(r1.org.asg) && snap(r1.org.items) === snap(hr().org.items));
ok('P2-AC25: setelah revert, supervisorOfLegacy tetap = baseline', hr().people.slice(0, 158).every((p, i) => HR.supervisorOfLegacy(hr(), p.id) === base.sup[i] || p.id === 'EMP-0002'));

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
