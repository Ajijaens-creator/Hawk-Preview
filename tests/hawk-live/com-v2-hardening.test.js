/* HAWK Commercial V2 · W1a Technical Hardening — regression tests for findings F1–F6.
   Run: node tests/hawk-live/com-v2-hardening.test.js
   Offline: no server, no browser, no network (tripwires for the whole run). Storage is an in-memory fake.
   COMV2_DIR=<dir> runs the same checks against another copy of hawk-live/commercial-v2 (used once to record
   the "before" evidence against commit 3588d2b). */
'use strict';
const path = require('path');

let netCalls = 0;
const trip = (name) => function () { netCalls++; throw new Error('Network call blocked in test: ' + name); };
global.fetch = trip('fetch');
global.XMLHttpRequest = function () { trip('XMLHttpRequest')(); };
global.WebSocket = function () { trip('WebSocket')(); };
for (const mod of ['http', 'https']) { const m = require(mod); m.request = trip(mod + '.request'); m.get = trip(mod + '.get'); }
const net = require('net'); net.connect = trip('net.connect'); net.createConnection = trip('net.createConnection');

const dir = process.env.COMV2_DIR ? path.resolve(process.env.COMV2_DIR) : path.join(__dirname, '../../hawk-live/commercial-v2');
const H = require(path.join(dir, 'index.js'));
const KEY = 'hawk.commercial.v2.mock';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
async function sec(title, fn) {
  console.log('\n## ' + title);
  try { await fn(); } catch (e) { fail++; console.log(`✗ ${title}: error tak tertangani · ${e && e.message}`); }
}

function fakeStorage(initial = {}, o = {}) {
  const data = { ...initial }, log = [];
  const s = {
    data, log, failSet: !!o.failSet, failRemove: !!o.failRemove, failGet: !!o.failGet, onGet: null,
    getItem(k) { log.push(['get', k]); if (s.failGet) throw new Error('SecurityError: storage blocked'); if (s.onGet) s.onGet(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { log.push(['set', k]); if (s.failSet) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } data[k] = String(v); },
    removeItem(k) { log.push(['remove', k]); if (s.failRemove) throw new Error('SecurityError: remove blocked'); delete data[k]; }
  };
  return s;
}
const EXISTING = {
  'hawk-integrated-demo-v1': JSON.stringify({ budget: 1, cx: { campaigns: [{ id: 'CMP-X' }] } }),
  'hawk-live-prefs-v1': JSON.stringify({ role: 'commercial-manager' }),
  'hawk.hrd.nv05.sim.v1': JSON.stringify({ x: 1 })
};
const existingIntact = (st) => Object.keys(EXISTING).every(k => st.data[k] === EXISTING[k]);
const onlyOwnKey = (st) => st.log.every(([, k]) => k === KEY);
const newWork = (o = {}) => ({ title: 'Uji Hardening Sintetis', work_type: 'WT-ROUTINE', team_ref: 'TEAM-SYN-DG', status: 'Backlog', priority: 'Normal', ...o });
const snap = (m) => JSON.stringify(m.provider.snapshot());
const SYS = ['record_version', 'created_at', 'updated_at', 'created_by', 'updated_by', 'source_system', 'contract_version'];

(async () => {
  console.log('Sumber yang diuji: ' + path.relative(process.cwd(), dir));

  await sec('F1 — Unknown field & system field validation', async () => {
    const m = await H.createCommercialMock();
    const base = (await m.dal.get('WorkItem', 'C2W-000001')).data;
    const s0 = snap(m), act0 = m.provider.activity().length;
    const rejectsClean = async (label, patch, code = 'VALIDATION_FAILED') => {
      const r = await m.dal.update('WorkItem', 'C2W-000001', patch, { expectedVersion: base.record_version });
      ok(label, r && !r.ok && r.code === code && snap(m) === s0, r && (r.ok ? 'DITERIMA' : r.code));
    };
    await rejectsClean('Update dengan field di luar kontrak ditolak, record/versi/counter/log tidak berubah', { hacker_field: 'x' });
    await rejectsClean('Update field "constructor" (nama properti prototype) ditolak', { constructor: 'x' });
    await rejectsClean('Update field "toString" ditolak', { toString: 'x' });
    await rejectsClean('Update field "__proto__" dari JSON ditolak', JSON.parse('{"__proto__": {"polluted": true}, "priority": "High"}'));
    for (const f of ['created_at', 'created_by', 'updated_by', 'source_system', 'contract_version', 'record_version']) await rejectsClean(`Field sistem ${f} tidak dapat diubah lewat update`, { [f]: 'x' });
    await rejectsClean('ID tidak dapat diubah (IMMUTABLE_FIELD)', { work_id: 'C2W-999999' }, 'IMMUTABLE_FIELD');
    await rejectsClean('Patch berupa array ditolak', ['priority']);
    ok('Activity log tetap sama setelah semua penolakan', m.provider.activity().length === act0);
    ok('Tidak ada polusi prototype', ({}).polluted === undefined);

    const c1 = await m.dal.create('WorkItem', newWork({ toString: 'x' }));
    ok('Create field "toString" ditolak (sebelumnya lolos & dibuang diam-diam)', !c1.ok && c1.fieldErrors && c1.fieldErrors.toString, c1.ok ? 'DITERIMA ' + c1.data.work_id : c1.code);
    const c2 = await m.dal.create('WorkItem', JSON.parse(JSON.stringify(newWork()).replace('{', '{"__proto__":{"polluted":1},')));
    ok('Create dengan "__proto__" dari JSON ditolak', !c2.ok, c2.ok ? 'DITERIMA' : c2.code);
    const c3 = await m.dal.create('WorkItem', Object.assign(new Date(0), newWork()));
    ok('Create dengan objek non-plain (Date) ditolak', !c3.ok, c3.ok ? 'DITERIMA' : c3.code);
    ok('Penolakan create tidak mengubah state', snap(m) === s0);

    const u = await m.dal.update('WorkItem', 'C2W-000001', { priority: 'Urgent' }, { expectedVersion: base.record_version });
    const keys = Object.keys(u.data).sort();
    const expected = [...Object.keys(H.CONTRACTS.ENTITIES.WorkItem.fields), ...SYS].sort();
    ok('Record tersimpan hanya berisi field kontrak + field sistem', u.ok && JSON.stringify(keys) === JSON.stringify(expected));
  });

  await sec('F2 — Missing value & data type validation', async () => {
    const m = await H.createCommercialMock();
    const s0 = snap(m);
    let r = await m.dal.create('WorkItem', newWork({ estimate_hours: '' }));
    ok('Create estimate_hours "" ditolak (tidak disimpan sebagai "")', !r.ok && r.fieldErrors.estimate_hours, r.ok ? 'DITERIMA, tersimpan ' + JSON.stringify(r.data.estimate_hours) : r.code);
    r = await m.dal.create('WorkItem', newWork({ estimate_hours: '   ' }));
    ok('Create estimate_hours spasi ditolak', !r.ok && r.fieldErrors.estimate_hours, r.ok ? 'DITERIMA' : r.code);
    r = await m.dal.create('WorkItem', newWork({ blocked_reason: '' }));
    ok('Teks opsional "" ditolak (pakai null)', !r.ok && r.fieldErrors.blocked_reason, r.ok ? 'DITERIMA' : r.code);
    r = await m.dal.create('WorkItem', newWork({ estimate_hours: undefined }));
    ok('Nilai undefined ditolak (hapus field atau kirim null)', !r.ok && r.fieldErrors.estimate_hours, r.ok ? 'DITERIMA' : r.code);
    for (const bad of [NaN, Infinity, '5', true, [], {}]) {
      r = await m.dal.create('WorkItem', newWork({ estimate_hours: bad }));
      ok(`estimate_hours ${JSON.stringify(bad) === undefined ? String(bad) : String(bad) + ' (' + typeof bad + ')'} ditolak tanpa koersi`, !r.ok && r.fieldErrors.estimate_hours, r.ok ? 'DITERIMA' : r.code);
    }
    ok('Semua penolakan create tidak mengubah state', snap(m) === s0);

    const omitted = await m.dal.create('WorkItem', newWork({ title: 'Omitted' }));
    const asNull = await m.dal.create('WorkItem', newWork({ title: 'Null', estimate_hours: null }));
    const zero = await m.dal.create('WorkItem', newWork({ title: 'Zero', estimate_hours: 0 }));
    ok('Field dihilangkan → null; null → null; 0 → 0 (dapat dibedakan)', omitted.data.estimate_hours === null && asNull.data.estimate_hours === null && zero.data.estimate_hours === 0);
    const fals = await m.dal.create('ChecklistItem', { work_ref: 'C2W-000002', label: 'Cek false', required_for_done: false });
    ok('Boolean false tersimpan sebagai false', fals.ok && fals.data.required_for_done === false);
    r = await m.dal.create('ChecklistItem', { work_ref: 'C2W-000002', label: 'Cek null', required_for_done: null });
    ok('Boolean wajib bernilai null ditolak', !r.ok && r.fieldErrors.required_for_done);

    const id = zero.data.work_id;
    const s1 = snap(m);
    r = await m.dal.update('WorkItem', id, { estimate_hours: '' }, { expectedVersion: 1 });
    ok('Update estimate_hours "" ditolak, record tidak berubah', !r.ok && r.fieldErrors.estimate_hours && snap(m) === s1, r.ok ? 'DITERIMA, tersimpan ' + JSON.stringify(r.data.estimate_hours) : r.code);
    r = await m.dal.update('WorkItem', id, { estimate_hours: undefined }, { expectedVersion: 1 });
    ok('Update estimate_hours undefined ditolak (tidak diam-diam menjadi null)', !r.ok && snap(m) === s1, r.ok ? 'DITERIMA, tersimpan ' + JSON.stringify(r.data.estimate_hours) : r.code);
    r = await m.dal.update('WorkItem', id, { estimate_hours: '3' }, { expectedVersion: 1 });
    ok('Update estimate_hours "3" (teks) ditolak', !r.ok && snap(m) === s1);
    r = await m.dal.update('WorkItem', id, { estimate_hours: null }, { expectedVersion: 1 });
    const ev = m.provider.activity().filter(e => e.object_ref === id).pop();
    ok('Update 0 → null diterima dan tercatat (old 0, new null)', r.ok && r.data.estimate_hours === null && ev.old_new.estimate_hours.old === 0 && ev.old_new.estimate_hours.new === null);

    const obs = { metric_ref: 'MET-SYN-ENG', unit: 'count', period_start: '2026-10-01', period_end: '2026-10-31', grain: 'month', scope_ref: 'platform:tiktok|brand:BRD-SYN-B', source_ref: 'SRC-SYN-MANUAL', cutoff_at: '2026-11-01T08:00:00+08:00' };
    r = await m.dal.create('MetricObservation', { ...obs, value: '', validation_state: 'missing' });
    ok('MetricObservation value "" ditolak (missing harus null)', !r.ok && r.fieldErrors.value, r.ok ? 'DITERIMA, tersimpan ' + JSON.stringify(r.data.value) : r.code);
    r = await m.dal.create('MetricObservation', { ...obs, value: 0, validation_state: 'final' });
    ok('MetricObservation 0 (actual zero) diterima sebagai 0', r.ok && r.data.value === 0);
    const reach = (await m.dal.get('MetricObservation', 'C2M-000001')).data;
    r = await m.dal.update('MetricObservation', 'C2M-000001', { value: null }, { expectedVersion: reach.record_version });
    ok('Update nilai → null tanpa status missing ditolak', !r.ok && r.fieldErrors.value);
    r = await m.dal.update('MetricObservation', 'C2M-000001', { value: null, validation_state: 'missing' }, { expectedVersion: reach.record_version });
    ok('Update nilai → null bersama status missing diterima', r.ok && r.data.value === null && r.data.validation_state === 'missing');
  });

  await sec('F3 — Idempotency consistency', async () => {
    const m = await H.createCommercialMock();
    const c1 = await m.dal.create('WorkItem', newWork({ title: 'Idem Sintetis' }), { idempotencyKey: 'idem-create-1' });
    const original = JSON.stringify(c1);
    c1.data.title = 'DIUBAH CALLER'; // caller mutates its copy
    const up = await m.dal.update('WorkItem', c1.data.work_id, { priority: 'High' }, { expectedVersion: 1 });
    const n = m.provider.count('WorkItem'), a = m.provider.activity().length;
    const c2 = await m.dal.create('WorkItem', newWork({ title: 'Idem Sintetis' }), { idempotencyKey: 'idem-create-1' });
    ok('Retry create setelah record berubah mengembalikan response transaksi awal (versi 1)', up.ok && c2.ok && c2.replayed === true && c2.recordVersion === 1 && c2.data.record_version === 1 && c2.data.priority === 'Normal', c2.ok ? `versi ${c2.recordVersion}, priority ${c2.data.priority}` : c2.code);
    ok('Response replay tidak terpengaruh mutasi caller', c2.ok && c2.data.title === 'Idem Sintetis' && JSON.stringify({ ...c2, replayed: undefined }) === JSON.stringify({ ...JSON.parse(original), replayed: undefined }));
    c2.data.title = 'MUTASI LAGI';
    const c3 = await m.dal.create('WorkItem', newWork({ title: 'Idem Sintetis' }), { idempotencyKey: 'idem-create-1' });
    ok('Replay kedua tetap sama walau response replay pertama dimutasi', c3.ok && c3.data.title === 'Idem Sintetis');
    ok('Tidak ada record atau ActivityLog ganda dari retry', m.provider.count('WorkItem') === n && m.provider.activity().length === a);

    const id = c1.data.work_id;
    const u1 = await m.dal.update('WorkItem', id, { priority: 'Urgent' }, { expectedVersion: 2, idempotencyKey: 'idem-up-1' });
    await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 3 });
    const a2 = m.provider.activity().length;
    const u2 = await m.dal.update('WorkItem', id, { priority: 'Urgent' }, { expectedVersion: 2, idempotencyKey: 'idem-up-1' });
    ok('Retry update setelah perubahan berikutnya mengembalikan response awal (versi 3, Urgent)', u1.ok && u2.ok && u2.replayed === true && u2.recordVersion === 3 && u2.data.priority === 'Urgent', u2.ok ? `versi ${u2.recordVersion}, priority ${u2.data.priority}` : u2.code);
    const cur = (await m.dal.get('WorkItem', id)).data;
    ok('Replay tidak mengubah record (tetap versi 4, Low) dan tidak menambah log', cur.record_version === 4 && cur.priority === 'Low' && m.provider.activity().length === a2);

    const n1 = await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 4, idempotencyKey: 'idem-noop-1' });
    await m.dal.update('WorkItem', id, { priority: 'High' }, { expectedVersion: 4 });
    const a3 = m.provider.activity().length;
    const n2 = await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 4, idempotencyKey: 'idem-noop-1' });
    ok('No-op update: retry mengembalikan hasil no-op awal (unchanged, versi 4)', n1.ok && n1.unchanged === true && n2.ok && n2.replayed === true && n2.unchanged === true && n2.recordVersion === 4, n2.ok ? `versi ${n2.recordVersion}` : n2.code);
    ok('No-op update tidak menulis ActivityLog', m.provider.activity().length === a3);

    let r = await m.dal.update('WorkItem', 'C2W-000002', { priority: 'Urgent' }, { expectedVersion: 1, idempotencyKey: 'idem-up-1' });
    ok('Key update yang sama untuk record lain ditolak (IDEMPOTENCY_MISMATCH)', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH', r.ok ? 'DITERIMA' : r.code);
    r = await m.dal.update('WorkItem', id, { priority: 'Normal' }, { expectedVersion: 5, idempotencyKey: 'idem-create-1' });
    ok('Key create dipakai untuk update ditolak', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH', r.ok ? 'DITERIMA' : r.code);
    r = await m.dal.create('Asset', { title: 'Aset Sintetis', asset_type: 'raw' }, { idempotencyKey: 'idem-create-1' });
    ok('Key create dipakai untuk entitas lain ditolak', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH', r.ok ? 'DITERIMA ' + r.data.asset_id : r.code);
    r = await m.dal.create('WorkItem', newWork({ title: 'Payload Lain' }), { idempotencyKey: 'idem-create-1' });
    ok('Key sama dengan payload berbeda ditolak', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH');
    r = await m.dal.update('WorkItem', id, { priority: 'Urgent' }, { expectedVersion: 3, idempotencyKey: 'idem-up-1' });
    ok('Key update sama dengan expectedVersion berbeda ditolak', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH');
    r = await m.dal.create('WorkItem', newWork(), { idempotencyKey: '' });
    ok('Idempotency key kosong ditolak', !r.ok && r.code === 'VALIDATION_FAILED', r.ok ? 'DITERIMA' : r.code);
    const f1 = await m.dal.create('WorkItem', newWork({ title: '' }), { idempotencyKey: 'idem-fail-1' });
    const f2 = await m.dal.create('WorkItem', newWork({ title: 'Diperbaiki' }), { idempotencyKey: 'idem-fail-1' });
    ok('Operasi yang ditolak tidak mengikat key (perbaikan payload boleh memakai key yang sama)', !f1.ok && f2.ok);
  });

  await sec('F4 — Storage consistency (dua provider, satu storage)', async () => {
    const st = fakeStorage(EXISTING);
    const m1 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    const m2 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    ok('Provider kedua memuat data yang sama tanpa seed ulang', m2.provider.count('WorkItem') === 4);
    const r1 = await m1.dal.create('WorkItem', newWork({ title: 'Dari provider 1' }));
    const r2 = await m2.dal.create('WorkItem', newWork({ title: 'Dari provider 2' }));
    ok('ID berbeda untuk dua provider (tidak ada ID kembar)', r1.ok && r2.ok && r1.data.work_id !== r2.data.work_id, `${r1.data && r1.data.work_id} vs ${r2.data && r2.data.work_id}`);
    const stored = JSON.parse(st.data[KEY]);
    ok('Kedua record ada di storage (tidak saling menimpa)', !!stored.tables.WorkItem[r1.data.work_id] && !!stored.tables.WorkItem[r2.data.work_id] && stored.tables.WorkItem[r1.data.work_id].title === 'Dari provider 1');
    const g = await m1.dal.get('WorkItem', r2.data.work_id);
    ok('Provider 1 membaca record provider 2 (state tidak basi)', g.ok && g.data.title === 'Dari provider 2');

    const v = (await m1.dal.get('WorkItem', 'C2W-000001')).data.record_version;
    const ua = await m1.dal.update('WorkItem', 'C2W-000001', { priority: 'Urgent' }, { expectedVersion: v });
    const ub = await m2.dal.update('WorkItem', 'C2W-000001', { priority: 'Low' }, { expectedVersion: v });
    const fin = (await m1.dal.get('WorkItem', 'C2W-000001')).data;
    ok('Edit basi dari provider lain → VERSION_CONFLICT, tidak menimpa', ua.ok && !ub.ok && ub.code === 'VERSION_CONFLICT' && fin.priority === 'Urgent', ub.ok ? 'DITIMPA → ' + fin.priority : ub.code);

    // Simulate another tab writing between our pre-transaction read and our pre-write check (2nd getItem).
    let fired = false, gets = 0;
    st.onGet = () => { gets++; if (gets === 2 && !fired) { fired = true; const o = JSON.parse(st.data[KEY]); o.tables.WorkItem['C2W-000001'].title = 'Ditulis tab lain'; st.data[KEY] = JSON.stringify(o); } };
    const rc = await m1.dal.create('WorkItem', newWork({ title: 'Kalah balapan' }));
    st.onGet = null;
    const after = JSON.parse(st.data[KEY]);
    ok('Tulisan tab lain di antara baca & tulis → STORAGE_CONFLICT, tidak ada overwrite', !rc.ok && rc.code === 'STORAGE_CONFLICT' && rc.retryable === true && after.tables.WorkItem['C2W-000001'].title === 'Ditulis tab lain' && !Object.values(after.tables.WorkItem).some(w => w.title === 'Kalah balapan'), rc.ok ? 'DITERIMA (menimpa tulisan tab lain)' : rc.code);
    const rr = await m1.dal.create('WorkItem', newWork({ title: 'Ulang setelah konflik' }));
    ok('Ulangi setelah konflik → berhasil di atas state terbaru', rr.ok && JSON.parse(st.data[KEY]).tables.WorkItem['C2W-000001'].title === 'Ditulis tab lain');

    const all = JSON.parse(st.data[KEY]);
    const ids = Object.values(all.tables).flatMap(t => Object.keys(t)).concat(all.activity.map(e => e.event_id));
    ok('Tidak ada identifier ganda di storage', new Set(ids).size === ids.length);
    ok('Key HAWK existing tidak berubah & hanya key Commercial mock yang diakses', existingIntact(st) && onlyOwnKey(st));

    const mem = await H.createCommercialMock();
    ok('Default tetap memory', mem.provider.persistence === 'memory' && mem.provider.storageKey === null);
    const st0 = fakeStorage(EXISTING);
    await H.createCommercialMock({ storage: st0 });
    ok('Storage tanpa allowPersistence tidak disentuh', st0.log.length === 0);

    const raw0 = st.data[KEY], s0 = snap(m1);
    st.failSet = true;
    const qf = await m1.dal.create('WorkItem', newWork({ title: 'Gagal tulis' }));
    st.failSet = false;
    ok('Kegagalan tulis tidak merusak state yang sudah commit (storage & memory sama persis)', !qf.ok && qf.code === 'STORAGE_UNAVAILABLE' && st.data[KEY] === raw0 && snap(m1) === s0);
  });

  await sec('F5 — Mock clock consistency', async () => {
    const st = fakeStorage();
    const m1 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    await m1.dal.create('WorkItem', newWork({ title: 'Sebelum reload' }));
    const lastBefore = m1.provider.activity().pop().occurred_at;
    const m2 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    const r = await m2.dal.create('WorkItem', newWork({ title: 'Setelah reload' }));
    ok('Setelah reload, timestamp baru lebih besar dari activity terakhir (jam tidak mundur)', r.ok && Date.parse(r.data.created_at) > Date.parse(lastBefore), `${lastBefore} → ${r.data && r.data.created_at}`);
    const times = m2.provider.activity().map(e => Date.parse(e.occurred_at));
    ok('Seluruh ActivityLog monoton (tidak ada yang mundur)', times.every((t, i) => i === 0 || t >= times[i - 1]));
    const ids = m2.provider.activity().map(e => e.event_id);
    ok('event_id ActivityLog unik setelah reload', new Set(ids).size === ids.length);

    const mA = await H.createCommercialMock(), mB = await H.createCommercialMock();
    await mA.dal.create('WorkItem', newWork({ title: '' }));                 // rejected (validation)
    await mA.dal.update('WorkItem', 'C2W-000001', { priority: 'High' }, { expectedVersion: 99 }); // rejected (conflict)
    const xa = await mA.dal.create('WorkItem', newWork({ title: 'Jam A' }));
    const xb = await mB.dal.create('WorkItem', newWork({ title: 'Jam A' }));
    ok('Operasi yang ditolak tidak memajukan jam mock', xa.data.created_at === xb.data.created_at, `${xa.data.created_at} vs ${xb.data.created_at}`);

    const sf = fakeStorage();
    const mF = await H.createCommercialMock({ storage: sf, allowPersistence: true });
    const mG = await H.createCommercialMock();
    sf.failSet = true;
    await mF.dal.create('WorkItem', newWork({ title: 'Gagal simpan' }));
    sf.failSet = false;
    const yf = await mF.dal.create('WorkItem', newWork({ title: 'Jam B' }));
    const yg = await mG.dal.create('WorkItem', newWork({ title: 'Jam B' }));
    ok('Kegagalan storage tidak memajukan jam mock', yf.ok && yf.data.created_at === yg.data.created_at, `${yf.data && yf.data.created_at} vs ${yg.data && yg.data.created_at}`);

    const fresh = await H.createCommercialMock();
    const rs = await m2.reset();
    ok('Reset eksplisit menghasilkan fixture deterministik identik (termasuk jam)', JSON.stringify(m2.provider.snapshot()) === JSON.stringify(fresh.provider.snapshot()) && (rs === undefined || rs.ok !== false));
    const w = (await fresh.dal.list('WorkItem')).data.items;
    ok('Fixture tetap periode Oktober 2026, WITA (+08:00), mulai 09:00', w[0].created_at === '2026-10-01T09:00:00+08:00' && w.every(x => /^2026-10-\d\dT\d\d:\d\d:\d\d\+08:00$/.test(x.created_at)) && H.FIXTURES.MOCK_PERIOD.start === '2026-10-01');
  });

  await sec('F6 — Storage reset & error handling', async () => {
    // reset failure
    const st = fakeStorage(EXISTING);
    const m = await H.createCommercialMock({ storage: st, allowPersistence: true });
    await m.dal.create('WorkItem', newWork({ title: 'Harus tetap ada' }));
    const raw = st.data[KEY], s0 = snap(m);
    st.failSet = true; st.failRemove = true;
    let rs;
    try { rs = await m.reset(); } catch (e) { rs = { ok: false, code: 'THROWN', message: e.message }; }
    ok('Reset gagal dilaporkan sebagai gagal (bukan sukses)', !!rs && rs.ok === false, rs === undefined ? 'tidak ada hasil' : (rs && rs.ok === false ? rs.code : 'dilaporkan sukses'));
    ok('Reset gagal tidak mengubah memory maupun storage', st.data[KEY] === raw && snap(m) === s0);
    let threw = null;
    try { m.provider.reset(); } catch (e) { threw = e; }
    ok('provider.reset() dengan removeItem gagal melempar STORAGE_UNAVAILABLE dan data tetap', !!threw && threw.code === 'STORAGE_UNAVAILABLE' && st.data[KEY] === raw && snap(m) === s0, threw ? threw.code : 'kegagalan diabaikan, memory dikosongkan');
    st.failSet = false; st.failRemove = false;
    const ok2 = await m.reset();
    ok('Reset berhasil setelah storage pulih; key lain tidak tersentuh', (ok2 === undefined || ok2.ok !== false) && m.provider.count('WorkItem') === 4 && existingIntact(st) && onlyOwnKey(st));

    // quota failure
    const sq = fakeStorage();
    const mq = await H.createCommercialMock({ storage: sq, allowPersistence: true });
    const rq0 = sq.data[KEY], sq0 = snap(mq);
    sq.failSet = true;
    const q = await mq.dal.update('WorkItem', 'C2W-000003', { priority: 'High' }, { expectedVersion: 1 });
    ok('Quota penuh saat update → STORAGE_UNAVAILABLE, tidak ada state setengah jadi', !q.ok && q.code === 'STORAGE_UNAVAILABLE' && sq.data[KEY] === rq0 && snap(mq) === sq0);
    sq.failSet = false;

    // blocked storage
    const sb = fakeStorage({ ...EXISTING, [KEY]: 'x' });
    sb.failGet = true;
    const mb = await H.createCommercialMock({ storage: sb, allowPersistence: true });
    ok('Storage diblokir dilaporkan saat init (STORAGE_UNAVAILABLE)', !!mb.init && mb.init.ok === false && mb.init.code === 'STORAGE_UNAVAILABLE', mb.init ? mb.init.code : 'tidak dilaporkan');
    const cb = await mb.dal.create('WorkItem', newWork());
    ok('Operasi pada storage diblokir ditolak, tidak ada penulisan', !cb.ok && cb.code === 'STORAGE_UNAVAILABLE' && !sb.log.some(([op]) => op === 'set') && sb.data[KEY] === 'x', cb.ok ? 'DITERIMA' : cb.code);

    // corrupt state
    for (const [label, bad] of [['bukan JSON', '{rusak'], ['skema lama 1', JSON.stringify({ schema: 1, seq: {}, tables: {}, activity: [], idem: {} })], ['ID melewati counter', JSON.stringify({ schema: 2, seq: { C2W: 1 }, tables: { WorkItem: { 'C2W-000005': { record_version: 1 } } }, activity: [], idem: {}, clock: Date.parse('2026-10-01T09:00:00+08:00') })]]) {
      const sc = fakeStorage({ ...EXISTING, [KEY]: bad });
      const mc = await H.createCommercialMock({ storage: sc, allowPersistence: true });
      const g = await mc.dal.list('WorkItem');
      ok(`State rusak (${label}) tidak diabaikan: init & operasi → STORAGE_CORRUPT`, !!mc.init && mc.init.code === 'STORAGE_CORRUPT' && !g.ok && g.code === 'STORAGE_CORRUPT', mc.init ? mc.init.code : (g.ok ? `diabaikan, ${g.data.total} record` : g.code));
      ok(`State rusak (${label}) tidak ditimpa diam-diam`, sc.data[KEY] === bad && !sc.log.some(([op]) => op === 'set'));
      if (label === 'bukan JSON') {
        const rec = await mc.reset();
        ok('Pemulihan eksplisit lewat reset: status ok, fixture kembali, key lain utuh', rec && rec.ok === true && mc.status().state === 'ok' && mc.provider.count('WorkItem') === 4 && existingIntact(sc));
      }
    }

    // fixture initialization failure
    const sx = fakeStorage(EXISTING);
    const seedFail = async (dal) => { await dal.create('WorkItem', newWork({ title: 'Seed sebagian' })); throw new Error('fixture rusak (uji)'); };
    const mx = await H.createCommercialMock({ storage: sx, allowPersistence: true, seed: seedFail });
    ok('Kegagalan fixture dilaporkan (FIXTURE_INIT_FAILED)', !!mx.init && mx.init.ok === false && mx.init.code === 'FIXTURE_INIT_FAILED', mx.init ? mx.init.code : 'tidak dilaporkan');
    ok('Kegagalan fixture tidak meninggalkan seed setengah jadi (memory & storage kosong)', mx.provider.count('WorkItem') === 0 && sx.data[KEY] === undefined);
    const mRe = await H.createCommercialMock({ seed: seedFail });
    const before = snap(mRe);
    const rr = await mRe.reset();
    ok('Reset dengan fixture gagal → gagal dilaporkan, state lama tetap', rr && rr.ok === false && rr.code === 'FIXTURE_INIT_FAILED' && snap(mRe) === before);
  });

  await sec('Jaringan', async () => { ok('Tidak ada panggilan jaringan selama seluruh uji', netCalls === 0, `${netCalls} panggilan`); });

  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); console.log(`\n${pass} lulus, ${fail + 1} gagal`); process.exitCode = 1; });
