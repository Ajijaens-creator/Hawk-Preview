/* NP-HAWK-HRD-F4-NV05-006 Manajemen Kandidat · Status Update & Validation Simplification · model (menggantikan uji NV05-005)
   node tests/hawk-live/hrd-f4-nv05-006-model.test.js */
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
const A = (id) => HR4.appOf(hr(), id);
const S = () => HR4.summary(hr(), 'hrd');
const on = (id, role = 'hrd') => HR4.statusOptions(A(id), role).filter(o => o.ok).map(o => o.s);
const last = (id) => A(id).history[A(id).history.length - 1];
const x = 'APP-2611-0003';

ok('7 pilihan status', HR4.UPDATE_STATUS.join('|') === 'Diundang|Diinterview|Tidak Hadir|Diterima|Ditolak|Menunggu Bergabung|Bergabung');
ok('T01 Diundang: semua status lain aktif (tanpa syarat administratif)', on(x).join() === 'Diinterview,Tidak Hadir,Diterima,Ditolak,Menunggu Bergabung,Bergabung');
ok('T01 HRD Ops juga bisa (tanpa persetujuan Manager HRD)', on(x, 'hrd-ops').length === 6);
ok('RBAC: non-HRD tidak bisa', on(x, 'kandidat').length === 0 && throws(() => U('kandidat', 'cand-status', { id: x, status: 'Diterima' }), /Akses ditolak/));
ok('Belum diundang: tidak bisa', on('APP-2611-0001').length === 0);
const s0 = S(), people0 = hr().people.length, emp0 = A(x).emp;
U('hrd-ops', 'cand-status', { id: x, status: 'Diterima', note: 'Lolos interview offline' });
ok('T01 Diterima langsung tanpa rubric/keputusan', HR4.candStatus(A(x)) === 'Diterima' && !A(x).rubric && !A(x).decision);
ok('Summary kumulatif: Diinterview & Diterima +1', S().diinterview === s0.diinterview + 1 && S().diterima === s0.diterima + 1);
ok('Riwayat status + catatan', last(x).kind === 'status' && last(x).prevStatus === 'Diundang' && last(x).newStatus === 'Diterima' && last(x).note === 'Lolos interview offline');
ok('Audit trail', hr().audit.some(e => JSON.stringify(e).includes('Update status kandidat')));
U('hrd', 'cand-status', { id: x, status: 'Menunggu Bergabung' });
ok('T01 Menunggu Bergabung tanpa penawaran', HR4.candStatus(A(x)) === 'Menunggu Bergabung' && !A(x).offer);
ok('Bergabung wajib Tanggal Aktual Bergabung', throws(() => U('hrd', 'cand-status', { id: x, status: 'Bergabung' }), /Tanggal Aktual Bergabung/));
ok('Tanggal setelah hari ini ditolak', throws(() => U('hrd', 'cand-status', { id: x, status: 'Bergabung', joined: '2026-11-20' }), /setelah hari ini/));
U('hrd', 'cand-status', { id: x, status: 'Bergabung', joined: '2026-11-12' });
ok('T01 Bergabung tanpa kontrak/onboarding/Manager HRD', HR4.candStatus(A(x)) === 'Bergabung' && A(x).tracked.joinedAt === '2026-11-12' && last(x).joinedAt === '2026-11-12');
ok('Summary Bergabung +1', S().bergabung === s0.bergabung + 1);
ok('Fulfilment Manajemen Rekrutmen ikut (filledOf)', (() => { const v = HR4.vacOf(hr(), A(x).vac); const r = v.req && HR4.reqOf(hr(), v.req); return !r || HR4.filledOf(hr(), r) >= 1; })());
ok('Payroll aman: tidak membuat Employee/akun/penempatan', hr().people.length === people0 && A(x).emp === emp0 && !A(x).placement);
U('hrd', 'cand-status', { id: x, status: 'Ditolak', note: 'Batal bergabung' });
ok('Koreksi status tracking tetap bisa; summary kumulatif tidak turun', HR4.candStatus(A(x)) === 'Ditolak' && S().bergabung === s0.bergabung + 1);
/* Diinterview/Tidak Hadir ikut Manajemen Interview */
const y = 'APP-2611-0007';
U('hrd', 'cand-status', { id: y, status: 'Tidak Hadir', note: 'Tidak datang' });
ok('Tidak Hadir → data interview (Manajemen Interview)', HR4.ivStatus(A(y)) === 'Tidak Hadir' && A(y).interview.noShow);
U('hrd', 'cand-status', { id: y, status: 'Diinterview' });
ok('Diinterview → data interview; catatan tidak hadir tersimpan di noShows', HR4.ivStatus(A(y)) === 'Diinterview' && A(y).interview.noShows.length === 1);
/* Proses administratif existing tetap ada & tidak di-bypass */
ok('Proses existing: rec-decide tetap butuh rubric', throws(() => U('hrd', 'rec-decide', { id: y, value: 'Diterima', reason: 'Bagus sekali' }), /rubric|penilaian/i));
U('hrd', 'iv-score', { id: y, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' }); U('hrd', 'rec-decide', { id: y, value: 'Diterima', reason: 'Lolos semua kompetensi' });
ok('Setelah proses existing, status kembali dihitung dari data proses', !A(y).tracked && HR4.candStatus(A(y)) === 'Diterima');
U('hrd', 'offer-send', { id: y, start: '2026-11-13' }); U('hrd', 'offer-respond', { id: y, answer: 'accept' });
U('hrd', 'doc-verify', { id: y, kind: 'KTP' }); U('hrd', 'doc-verify', { id: y, kind: 'Foto' }); U('hrd', 'contract-sign', { id: y }); U('hrd', 'onboard-create', { id: y }); U('hrd', 'place-approve', { id: y, joined: '2026-11-13' });
ok('Jalur lengkap tetap membuat karyawan (Bergabung aktif)', HR4.candStatus(A(y)) === 'Bergabung' && !!A(y).emp && HR4.realJoined(A(y)));
ok('Karyawan aktif: status terkunci', on(y).length === 0 && throws(() => U('hrd', 'cand-status', { id: y, status: 'Ditolak' }), /aktif sebagai karyawan/));

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
