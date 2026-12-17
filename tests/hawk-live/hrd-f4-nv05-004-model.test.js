/* NP-HAWK-HRD-F4-NV05-004 Manajemen Kandidat – Recruitment Process Integration · model. node tests/hawk-live/hrd-f4-nv05-004-model.test.js */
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

/* T07 Platform */
ok('T07 7 platform kandidat (Website Karier, IG, FB, JobStreet, Indeed, Glints, Lainnya)', Object.values(HR4.CAND_PLATFORMS).join('|') === 'Website Karier|Instagram|Facebook|JobStreet|Indeed|Glints|Lainnya');
ok('T07 Pilihan manual tanpa Website Karier', HR4.MANUAL_PLATFORMS.join() === 'IG,FB,JS,IN,GL,OTH');
ok('P08 Kode lama tetap tersimpan; QR/WA tampil sebagai Lainnya', A('APP-2611-0002').channel === 'QR' && HR4.platformOf(A('APP-2611-0002')) === 'OTH' && HR4.platformLabel(A('APP-2611-0002')) === 'Lainnya · QR di outlet' && HR4.platformLabel(A('APP-2611-0006')) === 'Lainnya · WhatsApp');
ok('P08 Instagram/WEB/JobStreet dipetakan langsung', HR4.platformLabel(A('APP-2611-0001')) === 'Instagram' && HR4.platformLabel(A('APP-2611-0003')) === 'Website Karier' && HR4.platformLabel(A('APP-2611-0007')) === 'JobStreet');
const sub = U('kandidat', 'app-submit', { vac: 'VAC-2611-001', name: 'Ayu Lestari', email: 'ayu.l@example.invalid', phone: '0812-1111-2222', consent: '1', docs: 'cv-ayu.pdf', ch: 'IG' });
ok('P08 Formulir karier otomatis Website Karier (tautan IG disimpan sebagai tag)', A(sub).channel === 'WEB' && A(sub).refTag === 'IG' && HR4.platformLabel(A(sub)) === 'Website Karier');
const base = { email: '', phone: '', vac: 'VAC-2611-002', iv1: 'EMP-0143' };
ok('T07 Tambah Kandidat: Website Karier ditolak', throws(() => U('hrd', 'cand-add', { ...base, name: 'Komang Sari', ch: 'WEB', date: '2026-11-25', time: '10:00' }), /Website Karier tercatat otomatis/));
ok('T07 Lainnya wajib nama platform', throws(() => U('hrd', 'cand-add', { ...base, name: 'Komang Sari', ch: 'OTH', date: '2026-11-25', time: '10:00' }), /nama platform/));
const m = U('hrd', 'cand-add', { ...base, name: 'Komang Sari', email: 'komang.s@example.invalid', ch: 'OTH', platformOther: 'Komunitas Spa Bali', date: '2026-11-25', time: '10:00' });
ok('T07/T09 Lainnya + nama tersimpan; tanggal & jam terpisah → slot WITA', A(m).platformOther === 'Komunitas Spa Bali' && HR4.platformLabel(A(m)) === 'Lainnya · Komunitas Spa Bali' && A(m).interview.slot === '2026-11-25 10:00');
U('hrd', 'cand-edit', { id: m, name: 'Komang Sari', email: 'komang.s@example.invalid', phone: '', ch: 'GL' });
ok('Edit platform kandidat manual tercatat di riwayat', A(m).channel === 'GL' && !A(m).platformOther && /Platform: Lainnya · Komunitas Spa Bali → Glints/.test(A(m).history[A(m).history.length - 1].reason));
ok('Platform lamaran formulir karier tidak bisa diubah', throws(() => U('hrd', 'cand-edit', { id: 'APP-2611-0003', ...(({ name, email, phone }) => ({ name, email, phone }))(HR4.candOf(hr(), A('APP-2611-0003').cand)), ch: 'IG' }), /formulir karier tidak bisa diubah/));

/* T09 Reschedule */
const x = 'APP-2611-0003', ev = A(x).interview.eventId, nApps = hr().f4.apps.length, inv0 = S().diundang;
ok('T09 Jadwal baru sama dengan jadwal lama ditolak', throws(() => U('hrd', 'iv-schedule', { id: x, slot: A(x).interview.slot, iv1: 'EMP-0145' }), /harus berbeda/));
ok('T09 Jadwal hari ini/lampau ditolak', throws(() => U('hrd', 'iv-schedule', { id: x, date: '2026-11-13', time: '15:00', iv1: 'EMP-0145' }), /minimal besok/));
U('hrd', 'iv-noshow', { id: x });
ok('T08.2 Tidak Hadir', HR4.candStatus(A(x)) === 'Tidak Hadir');
const old = A(x).interview.slot;
U('hrd', 'iv-schedule', { id: x, date: '2026-11-19', time: '13:30', iv1: 'EMP-0145' });
const last = A(x).history[A(x).history.length - 1];
ok('T09 Reschedule: status kembali Diundang, Event ID sama, tanpa duplikasi', HR4.candStatus(A(x)) === 'Diundang' && A(x).interview.eventId === ev && hr().f4.apps.length === nApps && A(x).interview.slot === '2026-11-19 13:30');
ok('T09 Jumlah Diundang tidak bertambah', S().diundang === inv0);
ok('T12 Riwayat menyimpan jadwal sebelumnya & baru', last.kind === 'reschedule' && last.prevSlot === old && last.newSlot === '2026-11-19 13:30' && A(x).interview.history.some(h => h.from === old && h.to === '2026-11-19 13:30'));
ok('T13 Manajemen Interview membaca objek yang sama (Menunggu Interview)', HR4.ivStatus(A(x)) === 'Menunggu Interview' && A(x).interview.noShows.length === 1);

/* T10 Interview & Penilaian (tanpa bypass) */
U('hrd', 'iv-attend', { id: x });
ok('T10 Tandai Diinterview', HR4.candStatus(A(x)) === 'Diinterview');
ok('T09 Setelah Diinterview tidak bisa reschedule', throws(() => U('hrd', 'iv-schedule', { id: x, date: '2026-11-20', time: '09:00', iv1: 'EMP-0145' }), /sudah diinterview/));
ok('P03 Keputusan tanpa rubric ditolak', throws(() => U('hrd', 'rec-decide', { id: x, value: 'Diterima', reason: 'Bagus sekali' }), /rubric|penilaian/i));
U('hrd', 'iv-score', { id: x, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' });
ok('Keputusan hanya Manager HRD', throws(() => U('hrd-ops', 'rec-decide', { id: x, value: 'Diterima', reason: 'Lolos semua kompetensi' }), /Akses ditolak|Manager/i));
U('hrd', 'rec-decide', { id: x, value: 'Diterima', reason: 'Lolos semua kompetensi' });
ok('T11 Diterima', HR4.candStatus(A(x)) === 'Diterima');
U('hrd', 'offer-send', { id: x, start: '2026-11-13' }); U('hrd', 'offer-respond', { id: x, answer: 'accept' });
ok('T11 Penawaran diterima → Menunggu Bergabung (status internal tetap)', HR4.candStatus(A(x)) === 'Menunggu Bergabung');
ok('P04 Bergabung tanpa kontrak/onboarding ditolak', throws(() => U('hrd', 'place-approve', { id: x }), /profil karyawan|onboarding/i));
U('hrd', 'doc-verify', { id: x, kind: 'KTP' }); U('hrd', 'doc-verify', { id: x, kind: 'Foto' }); U('hrd', 'contract-sign', { id: x }); U('hrd', 'onboard-create', { id: x });
ok('P05 Tanggal bergabung setelah hari ini ditolak', throws(() => U('hrd', 'place-approve', { id: x, joined: '2026-11-20' }), /setelah hari ini/));
ok('P05 Tanggal bergabung sebelum tanggal mulai ditolak', throws(() => U('hrd', 'place-approve', { id: x, joined: '2026-11-10' }), /sebelum tanggal mulai/));
const nEmp = hr().people.length;
U('hrd', 'place-approve', { id: x, joined: '2026-11-13' });
ok('T11 Bergabung + tanggal bergabung aktual tercatat', HR4.candStatus(A(x)) === 'Bergabung' && A(x).placement.joinedAt === '2026-11-13');
ok('T11 Tidak membuat karyawan ganda saat konfirmasi', hr().people.length === nEmp && hr().people.filter(p => p.id === A(x).emp).length === 1);
ok('T14 Fulfilment Manajemen Rekrutmen ikut bertambah (filledOf)', (() => { const v = HR4.vacOf(hr(), A(x).vac); const r = v.req && HR4.reqOf(hr(), v.req); return !r || HR4.filledOf(hr(), r) >= 1; })());
ok('T02 Summary kumulatif: Bergabung tetap terhitung di tahap sebelumnya', S().bergabung === 1 && S().diterima === 1 && S().diinterview >= 1);

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
