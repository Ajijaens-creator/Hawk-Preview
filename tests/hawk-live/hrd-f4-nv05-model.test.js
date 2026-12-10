/* HAWK HRD F4-NV05 Manajemen Kandidat · uji model (node tests/hawk-live/hrd-f4-nv05-model.test.js)
   NP-HAWK-HRD-F4-NV05-001 · rekap lamaran, tambah/edit kandidat, Tidak Hadir, summary kumulatif tanpa hitung ganda. */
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
const S = (f) => HR4.summary(hr(), 'hrd', f);

const s0 = S();
ok('Seed: 4 baris rekap demo, Lamaran Masuk = rekap + lamaran sistem', hr().f4.intakes.length === 4 && s0.rekap === 74 && s0.sys === 6 && s0.masuk === 80, JSON.stringify(s0));
ok('Summary kumulatif dari bukti: Diundang 2 (APP-0003, APP-0007 seed NV08), lainnya 0', s0.diundang === 2 && s0.diinterview === 0 && s0.diterima === 0 && s0.bergabung === 0);
ok('Status tampilan APP-0003 = Diundang; belum diundang = null', HR4.candStatus(HR4.appOf(hr(), 'APP-2611-0003')) === 'Diundang' && HR4.candStatus(HR4.appOf(hr(), 'APP-2611-0002')) === null);
ok('Ditolak sebelum diundang tidak masuk tabel utama', HR4.candStatus(HR4.appOf(hr(), 'APP-2611-0006')) === null);

/* T03 rekap */
ok('Rekap: hanya HRD', throws(() => U('outlet-spv', 'intake-save', { period: '2026-11', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '5' }), /Akses ditolak/));
ok('Rekap: periode wajib', throws(() => U('hrd', 'intake-save', { vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '5' }), /periode/));
ok('Rekap: jumlah bilangan bulat ≥ 0', throws(() => U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '-1' }), /bilangan bulat/) && throws(() => U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '2.5' }), /bilangan bulat/));
ok('Rekap: Website Karier ditolak (sudah otomatis)', throws(() => U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'WEB', n_0: '3' }), /otomatis/));
ok('Rekap: lowongan Draf ditolak', throws(() => U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-003', ch_0: 'IG', n_0: '3' }), /Draf/));
ok('Rekap: baris dobel dalam satu rekap ditolak', throws(() => U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '3', vac_1: 'VAC-2611-001', ch_1: 'IG', n_1: '4' }), /dobel/));
const n0 = hr().f4.intakes.length;
U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '350', vac_1: 'VAC-2611-002', ch_1: 'FB', n_1: '250', vac_2: 'VAC-2611-001', ch_2: 'GL', n_2: '150' });
ok('Rekap multi lowongan & multi sumber tersimpan', hr().f4.intakes.length === n0 + 3 && S({ period: '2026-12' }).rekap === 750);
U('hrd', 'intake-save', { period: '2026-12', vac_0: 'VAC-2611-001', ch_0: 'IG', n_0: '300' });
const ig = hr().f4.intakes.find(r => r.period === '2026-12' && r.vac === 'VAC-2611-001' && r.channel === 'IG');
ok('Simpan ulang = koreksi (tidak menambah baris), riwayat tersimpan', hr().f4.intakes.length === n0 + 3 && ig.count === 300 && ig.revisions.length === 1 && ig.revisions[0].before === 350);
ok('Summary ikut filter periode & lowongan', S({ period: '2026-12', vac: 'VAC-2611-002' }).masuk === 250 && S({ period: '2026-11', vac: 'VAC-2611-002' }).masuk === 21 + 2);
ok('Summary ikut filter outlet', S({ outlet: 'OUT-BSM' }).rekap === 21 + 250);
ok('Cakupan Supervisor Ubud hanya rekap Spa Ubud', HR4.scopeIntakes(hr(), 'outlet-spv').every(r => HR4.vacOf(hr(), r.vac).location === 'OUT-UBD'));

/* T04 tambah kandidat */
const base = { vac: 'VAC-2611-002', ch: 'JS', name: 'Kadek Wira Adnyana', email: 'wira@example.invalid', phone: '0812-2000-0001', slot: '2026-11-20 10:00' };
ok('Tambah kandidat: hanya HRD', throws(() => U('ops-manager', 'cand-add', base), /Akses ditolak/));
ok('Tambah kandidat: jadwal interview divalidasi existing', throws(() => U('hrd', 'cand-add', { ...base, slot: '2026-11-10 10:00' }), /minimal besok/));
ok('Gagal jadwal tidak meninggalkan data', hr().f4.apps.filter(a => a.manual).length === 1 && !hr().f4.candidates.some(c => c.email === base.email));
const m0 = S().masuk;
const app = U('hrd', 'cand-add', base);
const a = HR4.appOf(hr(), app);
ok('Tambah kandidat: lamaran manual langsung Diundang via iv-schedule (Event ID)', a.manual && a.stage === 'Interview' && /^GCAL-EVT-/.test(a.interview.eventId) && HR4.candStatus(a) === 'Diundang');
ok('Kandidat manual tidak dihitung ulang di Lamaran Masuk, tetapi masuk Diundang', S().masuk === m0 && S().diundang === 3);
ok('Duplikat kandidat × lowongan ditolak', throws(() => U('hrd', 'cand-add', { ...base, slot: '2026-11-21 10:00' }), /sudah tercatat/));
ok('Email/HP wajib salah satu', throws(() => U('hrd', 'cand-add', { ...base, email: '', phone: '', name: 'Tanpa Kontak' }), /email atau nomor HP/));

/* Tidak Hadir */
U('hrd', 'iv-noshow', { id: app });
ok('Tidak Hadir: status tampilan, lamaran tetap tersimpan, tetap terhitung Diundang', HR4.candStatus(HR4.appOf(hr(), app)) === 'Tidak Hadir' && S().diundang === 3);
ok('Tidak Hadir dua kali ditolak', throws(() => U('hrd', 'iv-noshow', { id: app }), /sudah ditandai/));
U('hrd', 'iv-schedule', { id: app, slot: '2026-11-25 10:00' });
ok('Jadwal ulang menghapus Tidak Hadir, riwayat tetap', HR4.candStatus(HR4.appOf(hr(), app)) === 'Diundang' && HR4.appOf(hr(), app).interview.noShows.length === 1);

/* Edit data kandidat */
U('hrd', 'cand-edit', { id: app, name: 'Kadek Wira Adnyana Putra', email: 'wira@example.invalid', phone: '0812-2000-0001' });
ok('Edit data kandidat tercatat di riwayat', HR4.candOf(hr(), a.cand).name === 'Kadek Wira Adnyana Putra' && /Edit data kandidat/.test(a.history[a.history.length - 1].reason));
ok('Edit: email milik kandidat lain ditolak', throws(() => U('hrd', 'cand-edit', { id: app, name: 'X Y Z', email: 'sekar.arum@example.invalid', phone: '' }), /sudah dipakai/));

/* kumulatif sampai Bergabung (alur existing) */
const x = 'APP-2611-0003';
U('hrd', 'iv-score', { id: x, s0: '4', s1: '4', s2: '5', s3: '4', note: 'Teknik baik' });
ok('Rubric terisi → Diinterview', HR4.candStatus(HR4.appOf(hr(), x)) === 'Diinterview' && S().diinterview === 1);
U('hrd', 'rec-decide', { id: x, value: 'Diterima', reason: 'Lolos semua kompetensi' });
ok('Keputusan Diterima → Diterima', HR4.candStatus(HR4.appOf(hr(), x)) === 'Diterima' && S().diterima === 1);
U('hrd', 'offer-send', { id: x, start: '2026-11-13' }); U('hrd', 'offer-respond', { id: x, answer: 'accept' });
ok('Penawaran diterima → Menunggu Bergabung', HR4.candStatus(HR4.appOf(hr(), x)) === 'Menunggu Bergabung');
U('hrd', 'doc-verify', { id: x, kind: 'KTP' }); U('hrd', 'doc-verify', { id: x, kind: 'Foto' }); U('hrd', 'contract-sign', { id: x }); U('hrd', 'onboard-create', { id: x }); U('hrd', 'place-approve', { id: x });
const sF = S();
ok('Penempatan Aktif → Bergabung, tetap terhitung di semua tahap sebelumnya', HR4.candStatus(HR4.appOf(hr(), x)) === 'Bergabung' && sF.bergabung === 1 && sF.diterima === 1 && sF.diinterview === 1 && sF.diundang === 3, JSON.stringify(sF));
ok('Data lamaran & AI Screening lama tetap ada', hr().f4.apps.filter(a => !a.manual).length === 6 && HR4.appOf(hr(), 'APP-2611-0001').screening.status === 'Selesai');

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
