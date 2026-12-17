/* NP-HAWK-HRD-F4-NV04-004 Manajemen Rekrutmen · model (platform 6 + historis, pemenuhan Bergabung, req-edit, req-cancel).
   node tests/hawk-live/hrd-f4-nv04-004-model.test.js */
'use strict';
global.HR = require('../../hawk-live/hrd-model.js');
global.HR2 = require('../../hawk-live/hrd-f2-model.js');
global.HR3 = require('../../hawk-live/hrd-f3-model.js');
const HR4 = require('../../hawk-live/hrd-f4-model.js');
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${n}${i ? ' · ' + i : ''}`); };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message) || (console.log('   ↳', e.message), false); } };
const st = {}; HR.ensure(st); HR.EXT.ensure(st.hr); const hr = () => st.hr;
const U = (role, a, i) => HR.update(st, a, { by: role, role, ...i });
const V = (id) => HR4.vacOf(hr(), id), Q = (id) => HR4.reqOf(hr(), id);

/* Platform (T06, P06, P07, P11) */
ok('6 platform aktif sesuai NP', JSON.stringify(Object.keys(HR4.PLATFORMS)) === '["IG","FB","JS","IN","GL","OTH"]' && HR4.PLATFORMS.OTH === 'Lainnya');
ok('Website Karier & WhatsApp jadi kode historis (P07), label tetap terbaca', HR4.LEGACY_PLATFORMS.WEB === 'Website Karier' && HR4.LEGACY_PLATFORMS.WA === 'WhatsApp' && HR4.PLATFORM_LABEL.WEB === 'Website Karier' && HR4.PLATFORM_LABEL.IG === 'Instagram');
ok('Seed contoh NP (P11): VAC-001 IG/FB/JS/IN, VAC-002 Glints + Lainnya (Komunitas Spa Bali)', JSON.stringify(V('VAC-2611-001').platforms) === '["IG","FB","JS","IN"]' && JSON.stringify(V('VAC-2611-002').platforms) === '["GL","OTH"]' && V('VAC-2611-002').platformOther === 'Komunitas Spa Bali');
ok('Lowongan lain tidak diisi otomatis', !(V('VAC-2610-009').platforms || []).length && !(V('VAC-2611-003').platforms || []).length);
ok('channels (sumber lamaran) tidak tersentuh seed platform', Array.isArray(V('VAC-2611-001').channels) && V('VAC-2611-001').channels.length > 0);
ok('Lainnya wajib Nama Platform (P06)', throws(() => U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_OTH: '1', other: '' }), /Nama Platform/));
ok('Nama Platform maks. 40 karakter', throws(() => U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_OTH: '1', other: 'x'.repeat(41) }), /40/));
U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_FB: '1', pf_OTH: '1', other: 'Grup Alumni' });
ok('Simpan via checkbox pf_*: urutan baku + Nama Platform', JSON.stringify(V('VAC-2610-009').platforms) === '["FB","OTH"]' && V('VAC-2610-009').platformOther === 'Grup Alumni');
U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_FB: '1' });
ok('Lainnya dihapus → Nama Platform ikut dihapus', JSON.stringify(V('VAC-2610-009').platforms) === '["FB"]' && !('platformOther' in V('VAC-2610-009')));
V('VAC-2610-009').platforms = ['WEB', 'WA', 'IG'];
U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_JS: '1' });
ok('Kode historis WEB/WA dipertahankan saat checklist diubah (P07)', JSON.stringify(V('VAC-2610-009').platforms) === '["JS","WEB","WA"]');
ok('Kode tidak dikenal ditolak (termasuk menambah WEB baru)', throws(() => U('hrd', 'vac-platforms', { id: 'VAC-2611-003', platforms: 'WEB' }), /tidak dikenal/));
ok('Tanpa perubahan ditolak', throws(() => U('hrd', 'vac-platforms', { id: 'VAC-2610-009', pf_JS: '1' }), /Tidak ada perubahan/));
ok('RBAC: Kelola Platform hanya HRD', throws(() => U('outlet-spv', 'vac-platforms', { id: 'VAC-2611-001', pf_IG: '1' }), /Akses ditolak/));
ok('Revisi & audit platform tercatat', /Platform publikasi/.test(JSON.stringify(V('VAC-2610-009').revisions)) && hr().audit.some(a => a.action === 'Kelola platform lowongan' && a.ref === 'VAC-2610-009'));

/* Pemenuhan Bergabung (P01) */
const r1 = Q('REQ-HR-2611-001');
ok('Seed: belum ada kandidat Bergabung → Terpenuhi 0', HR4.filledOf(hr(), r1) === 0);
const apps1 = hr().f4.apps.filter(a => a.vac === 'VAC-2611-001');
apps1[0].emp = 'EMP-TEST';
ok('Kontrak ditandatangani saja (a.emp) belum dihitung Terpenuhi', HR4.filledOf(hr(), r1) === 0);
apps1[0].stage = 'Penempatan Aktif';
ok('Penempatan Aktif = Bergabung → Terpenuhi 1', HR4.filledOf(hr(), r1) === 1 && HR4.joinedApp(apps1[0]));
apps1.forEach(a => { a.placement = { status: 'Aktif' }; });
ok('Dihitung per Application ID, maks. sebanyak kebutuhan (extra join tidak melebihi)', apps1.length > r1.count && HR4.filledOf(hr(), r1) === r1.count, `${apps1.length} join, kebutuhan ${r1.count}`);
ok('Permintaan tanpa lowongan → 0', HR4.filledOf(hr(), { count: 2 }) === 0);

/* req-cancel (P09) */
ok('Batalkan ditolak bila sudah terpenuhi', throws(() => U('hrd', 'req-cancel', { id: r1.id, reason: 'Tidak jadi buka' }), /terpenuhi/));
apps1.forEach(a => { delete a.placement; a.stage = 'Shortlist'; delete a.emp; });
ok('Batalkan: hanya HRD', throws(() => U('ops-manager', 'req-cancel', { id: 'REQ-HR-2611-003', reason: 'Tidak jadi buka' }), /Akses ditolak/));
ok('Batalkan: alasan minimal 5 karakter', throws(() => U('hrd', 'req-cancel', { id: 'REQ-HR-2611-003', reason: 'ok' }), /Alasan/));
U('hrd', 'req-cancel', { id: 'REQ-HR-2611-003', reason: 'Budget Q4 ditahan' });
const r3 = Q('REQ-HR-2611-003');
ok('Status Dibatalkan, data & approval tetap, histori + audit', r3.status === 'Dibatalkan' && r3.cancel.from === 'Disetujui' && r3.approvals.length > 0 && /Dibatalkan/.test(r3.history.slice(-1)[0].note) && hr().audit.some(a => a.action === 'Batalkan permintaan tenaga' && a.ref === r3.id));
ok('Lowongan tertaut tidak diubah otomatis', V('VAC-2611-003').status === 'Draf');
ok('Dibatalkan tidak bisa dibatalkan lagi', throws(() => U('hrd', 'req-cancel', { id: r3.id, reason: 'Ulang lagi' }), /sudah Dibatalkan/));

/* req-create + req-edit (P08) */
U('hrd', 'req-create', { position: 'POS-RCP', outlet: 'OUT-UBD', count: '2', shift: 'Pagi', skills: 'English', source: 'Uji NV04-004' });
const nr = hr().f4.reqs.slice(-1)[0];
ok('req-create mencatat histori "Permintaan diajukan"', nr.status === 'Menunggu Persetujuan' && /diajukan/.test(nr.history[0].note));
U('outlet-spv', 'req-edit', { id: nr.id, count: '3', skills: 'English, Mandarin' });
ok('Edit selama Menunggu Persetujuan (Supervisor Ubud) → tersimpan + histori + audit', nr.count === 3 && nr.skills === 'English, Mandarin' && /Edit:/.test(nr.history.slice(-1)[0].note) && hr().audit.some(a => a.action === 'Edit permintaan tenaga' && a.ref === nr.id));
ok('Supervisor tidak bisa pindah ke outlet lain', throws(() => U('outlet-spv', 'req-edit', { id: nr.id, outlet: 'OUT-BSM' }), /Akses ditolak/));
ok('Validasi formasi 1–20', throws(() => U('hrd', 'req-edit', { id: nr.id, count: '0' }), /1–20/));
ok('Edit tanpa perubahan ditolak', throws(() => U('hrd', 'req-edit', { id: nr.id, count: '3' }), /Tidak ada perubahan/));
ok('Role lain (HG Lead) ditolak', throws(() => U('hg-lead', 'req-edit', { id: nr.id, count: '4' }), /Akses ditolak/));
ok('Edit Disetujui ditolak (approval tidak di-bypass)', throws(() => U('hrd', 'req-edit', { id: 'REQ-HR-2611-002', count: '2' }), /Menunggu Persetujuan/));
ok('Edit tidak mengubah approval berjalan', nr.approvals.length === 0 && nr.status === 'Menunggu Persetujuan');
U('hrd', 'req-cancel', { id: nr.id, reason: 'Duplikat pengajuan' });
ok('Batalkan dari Menunggu Persetujuan', Q(nr.id).status === 'Dibatalkan' && Q(nr.id).cancel.from === 'Menunggu Persetujuan');

/* Migrasi data demo lama (flag f4.nv044) */
const old = {}; HR.ensure(old); HR.EXT.ensure(old.hr);
old.hr.vacancies.forEach(v => { delete v.platforms; delete v.platformOther; }); delete old.hr.f4.nv044;
old.hr.vacancies.find(v => v.id === 'VAC-2611-002').platforms = ['IN'];
HR.EXT.ensure(old.hr);
ok('Migrasi demo lama (flag f4.nv044): platform contoh terisi bila kosong, data yang sudah ada tidak ditimpa', old.hr.f4.nv044 === true && JSON.stringify(old.hr.vacancies.find(v => v.id === 'VAC-2611-001').platforms) === '["IG","FB","JS","IN"]' && JSON.stringify(old.hr.vacancies.find(v => v.id === 'VAC-2611-002').platforms) === '["IN"]');
old.hr.vacancies.find(v => v.id === 'VAC-2611-001').platforms = []; HR.EXT.ensure(old.hr);
ok('Migrasi hanya sekali (dikosongkan pengguna tetap kosong)', old.hr.vacancies.find(v => v.id === 'VAC-2611-001').platforms.length === 0);

console.log(`${pass} lulus, ${fail} gagal`); process.exit(fail ? 1 : 0);
