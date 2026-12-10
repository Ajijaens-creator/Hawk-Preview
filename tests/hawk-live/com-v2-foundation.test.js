/* HAWK Commercial V2 · W1a — offline unit & contract tests for the mock data foundation.
   Run: node tests/hawk-live/com-v2-foundation.test.js
   Offline: no server, no browser, no network. Network APIs are replaced by tripwires for the whole run. */
'use strict';
const path = require('path'), fs = require('fs');

/* ---------- network tripwires (any call counts as a failure) ---------- */
let netCalls = 0;
const trip = (name) => function () { netCalls++; throw new Error('Network call blocked in test: ' + name); };
global.fetch = trip('fetch');
global.XMLHttpRequest = function () { trip('XMLHttpRequest')(); };
global.WebSocket = function () { trip('WebSocket')(); };
for (const mod of ['http', 'https']) { const m = require(mod); m.request = trip(mod + '.request'); m.get = trip(mod + '.get'); }
const net = require('net'); net.connect = trip('net.connect'); net.createConnection = trip('net.createConnection');

const dir = path.join(__dirname, '../../hawk-live/commercial-v2');
const H = require(path.join(dir, 'index.js'));
const C = H.CONTRACTS;

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };

/* fake browser storage that records every access */
function fakeStorage(initial = {}, opts = {}) {
  const data = { ...initial }, log = [];
  return {
    data, log,
    getItem(k) { log.push(['get', k]); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { log.push(['set', k]); if (opts.failWrites) throw new Error('QuotaExceededError'); data[k] = String(v); },
    removeItem(k) { log.push(['remove', k]); delete data[k]; }
  };
}
const EXISTING = {
  'hawk-integrated-demo-v1': JSON.stringify({ budget: 25000000, cx: { campaigns: [{ id: 'CMP-001' }] } }),
  'hawk-live-prefs-v1': JSON.stringify({ role: 'commercial-manager', portal: 'Commercial' }),
  'hawk.hrd.nv05.sim.v1': JSON.stringify({ x: 1 })
};
const newWork = (o = {}) => ({ title: 'Uji Sintetis', work_type: 'WT-ROUTINE', team_ref: 'TEAM-SYN-DG', status: 'Backlog', priority: 'Normal', ...o });

(async () => {
  /* 1 Contract & provider description */
  let m = await H.createCommercialMock();
  const desc = m.dal.describe();
  ok('Kontrak berversi 0.1.0', desc.contractVersion === '0.1.0' && C.CONTRACT_VERSION === '0.1.0');
  ok('9 entitas W1 terdefinisi', Object.keys(desc.entities).length === 9, Object.keys(desc.entities).join(', '));
  ok('Provider = mock, tanpa jaringan, memory sebagai default', desc.provider.kind === 'mock' && desc.provider.network === false && desc.provider.persistence === 'memory' && desc.provider.storageKey === null);
  ok('Operasi W1a: create, get, list, update, activity', ['create', 'get', 'list', 'update', 'activity'].every(x => desc.operations.includes(x)) && !desc.operations.includes('delete'));

  /* 2 Deterministic fixtures + stable IDs */
  const m2 = await H.createCommercialMock();
  ok('Seed deterministik: dua kali start menghasilkan snapshot identik', JSON.stringify(m.provider.snapshot()) === JSON.stringify(m2.provider.snapshot()));
  const w = (await m.dal.list('WorkItem')).data.items;
  ok('ID stabil berprefix C2W-000001..000004', w.map(x => x.work_id).join(',') === 'C2W-000001,C2W-000002,C2W-000003,C2W-000004');
  ok('Setiap record punya sumber & versi kontrak', w.every(x => x.source_system === 'mock:commercial-v2' && x.contract_version === '0.1.0' && x.record_version >= 1 && x.created_by));
  ok('Timestamp mock dalam WITA (+08:00), periode Oktober 2026', w.every(x => /^2026-10-01T\d\d:\d\d:\d\d\+08:00$/.test(x.created_at)));

  /* 3 Create, read, update */
  let r = await m.dal.create('WorkItem', newWork(), { actor: 'MBR-SYN-01' });
  ok('Create WorkItem → ok, versi 1, ID C2W-000005', r.ok && r.data.work_id === 'C2W-000005' && r.recordVersion === 1);
  const id = r.data.work_id;
  r = await m.dal.get('WorkItem', id);
  ok('Read WorkItem kembali sama', r.ok && r.data.title === 'Uji Sintetis' && r.data.status === 'Backlog');
  r = await m.dal.update('WorkItem', id, { status: 'To Do', assignee_ref: 'MBR-SYN-02', brief: 'b', expected_output: 'o', due_at: '2026-10-20T17:00:00+08:00' }, { expectedVersion: 1, actor: 'MBR-SYN-08', reason: 'Siap dikerjakan' });
  ok('Update dengan expectedVersion → versi 2', r.ok && r.recordVersion === 2 && r.data.status === 'To Do' && r.data.updated_by === 'MBR-SYN-08');
  const act = (await m.dal.activity(id)).data.items;
  ok('Activity log mencatat create + update (actor, waktu, old/new, alasan)', act.length === 2 && act[1].old_new.status.old === 'Backlog' && act[1].old_new.status.new === 'To Do' && act[1].reason === 'Siap dikerjakan' && act[1].actor_ref === 'MBR-SYN-08');

  /* 4 Two consumers read the same record */
  const shared = H.createMockProvider();
  const clk = H.createMockClock({ start: '2026-10-01T09:00:00+08:00' });
  const consumerA = H.createCommercialDAL({ provider: shared, clock: clk, catalog: H.FIXTURES.CATALOG, actor: 'MBR-SYN-03' });
  const consumerB = H.createCommercialDAL({ provider: shared, clock: clk, catalog: H.FIXTURES.CATALOG, actor: 'MBR-SYN-08' });
  const a1 = await consumerA.create('WorkItem', newWork({ title: 'Record Bersama' }));
  const b1 = await consumerB.get('WorkItem', a1.data.work_id);
  ok('Consumer B membaca record yang dibuat consumer A (ID sama, tanpa salinan)', b1.ok && b1.data.work_id === a1.data.work_id && b1.data.title === 'Record Bersama');
  await consumerB.update('WorkItem', a1.data.work_id, { priority: 'High' }, { expectedVersion: 1 });
  const a2 = await consumerA.list('WorkItem', { filter: { priority: 'High' } });
  ok('Perubahan dari B langsung terlihat di list A', a2.ok && a2.data.total === 1 && a2.data.items[0].record_version === 2);

  /* 5 Validation */
  const v = async (entity, data) => (await m.dal.create(entity, data));
  r = await v('WorkItem', newWork({ title: '' }));
  ok('Judul kosong ditolak', !r.ok && r.code === 'VALIDATION_FAILED' && r.fieldErrors.title);
  r = await v('WorkItem', newWork({ status: 'To Do' }));
  ok('Status To Do tanpa assignee/brief/output/due ditolak', !r.ok && ['assignee_ref', 'brief', 'expected_output', 'due_at'].every(k => r.fieldErrors[k]));
  r = await v('WorkItem', newWork({ status: 'Selesai' }));
  ok('Enum status tidak dikenal ditolak', !r.ok && r.fieldErrors.status);
  r = await v('WorkItem', newWork({ estimate_hours: '5' }));
  ok('Angka berupa teks ditolak (tanpa koersi diam-diam)', !r.ok && r.fieldErrors.estimate_hours);
  r = await v('WorkItem', newWork({ due_at: '2026-10-20 17:00' }));
  ok('Tanggal-waktu tanpa zona waktu ditolak', !r.ok && r.fieldErrors.due_at);
  r = await v('WorkItem', newWork({ hacker_field: 1 }));
  ok('Field di luar kontrak ditolak', !r.ok && r.fieldErrors.hacker_field);
  r = await v('WorkItem', newWork({ work_id: 'C2W-999999' }));
  ok('ID dari klien ditolak (ID dibuat sistem)', !r.ok && r.fieldErrors.work_id);
  r = await v('WorkItem', newWork({ record_version: 7 }));
  ok('Field sistem dari klien ditolak', !r.ok && r.fieldErrors.record_version);
  r = await v('MetricObservation', { metric_ref: 'MET-SYN-REACH', unit: 'count', period_start: '2026-10-31', period_end: '2026-10-01', grain: 'month', scope_ref: 's', source_ref: 'SRC-SYN-MANUAL', cutoff_at: '2026-11-01T08:00:00+08:00', value: 1, validation_state: 'final' });
  ok('Periode terbalik ditolak', !r.ok && r.fieldErrors.period_end);
  r = await v('Approval', { subject_version_ref: 'C2V-000001', work_ref: 'C2W-000001', approver_ref: 'MBR-SYN-08', decision: 'revision_requested' });
  ok('Minta revisi tanpa komentar ditolak', !r.ok && r.fieldErrors.comment);
  r = await v('AssetVersion', { asset_ref: 'C2A-000001', version_label: 'v9', file_reference: 'https://contoh/file.png' });
  ok('File reference non-mock ditolak (tidak ada upload nyata)', !r.ok && r.fieldErrors.file_reference);
  r = await v('Request', { requester_ref: 'MBR-SYN-09', request_detail: 'x', request_state: 'declined' });
  ok('Request declined tanpa alasan ditolak', !r.ok && r.fieldErrors.decision_note);
  r = await v('Nope', {});
  ok('Entitas tidak dikenal → UNKNOWN_ENTITY', !r.ok && r.code === 'UNKNOWN_ENTITY');
  r = await m.dal.get('WorkItem', 'C2W-999999');
  ok('Record tidak ada → NOT_FOUND', !r.ok && r.code === 'NOT_FOUND' && r.retryable === false);

  /* 6 References */
  r = await v('WorkItem', newWork({ team_ref: 'TEAM-TIDAK-ADA' }));
  ok('Referensi katalog tidak ada → REFERENCE_NOT_FOUND', !r.ok && r.code === 'REFERENCE_NOT_FOUND' && r.fieldErrors.team_ref);
  r = await v('ChecklistItem', { work_ref: 'C2W-999999', label: 'x', required_for_done: false });
  ok('Referensi record tidak ada → REFERENCE_NOT_FOUND', !r.ok && r.code === 'REFERENCE_NOT_FOUND' && r.fieldErrors.work_ref);

  /* 7 Duplicate prevention */
  const before = m.provider.count('ChecklistItem');
  r = await v('ChecklistItem', { work_ref: 'C2W-000001', label: 'Draft layout', required_for_done: false });
  ok('Checklist ganda (pekerjaan + label sama) ditolak', !r.ok && r.code === 'DUPLICATE' && r.details.existingId === 'C2K-000001' && m.provider.count('ChecklistItem') === before);
  r = await v('Approval', { subject_version_ref: 'C2V-000002', work_ref: 'C2W-000001', approver_ref: 'MBR-SYN-08', decision: 'approved' });
  ok('Keputusan kedua untuk versi aset yang sama ditolak', !r.ok && r.code === 'DUPLICATE');
  r = await v('WorkItem', newWork({ request_ref: 'C2R-000001', requester_ref: 'MBR-SYN-09' }));
  ok('Request yang sama tidak bisa menjadi dua WorkItem', !r.ok && r.code === 'DUPLICATE' && r.details.existingId === 'C2W-000004');
  const obs = { metric_ref: 'MET-SYN-REACH', unit: 'count', period_start: '2026-10-01', period_end: '2026-10-31', grain: 'month', scope_ref: 'platform:instagram|brand:BRD-SYN-A', source_ref: 'SRC-SYN-MANUAL', cutoff_at: '2026-11-02T08:00:00+08:00', value: 13000, validation_state: 'final' };
  r = await v('MetricObservation', obs);
  ok('Observasi metrik ganda (metric+periode+grain+scope+source) ditolak', !r.ok && r.code === 'DUPLICATE' && r.details.existingId === 'C2M-000001');
  r = await v('MetricObservation', { ...obs, revision_ref: 'C2M-000001' });
  ok('Koreksi lewat revision_ref diterima sebagai record baru (histori tetap)', r.ok && r.data.revision_ref === 'C2M-000001');
  r = await v('MetricObservation', { ...obs, revision_ref: 'C2M-000001' });
  ok('Koreksi ganda untuk observasi yang sama ditolak', !r.ok && r.code === 'DUPLICATE');

  /* 8 Idempotency */
  const nW = m.provider.count('WorkItem'), nAct = m.provider.activity().length;
  const k1 = await m.dal.create('WorkItem', newWork({ title: 'Retry Sintetis' }), { idempotencyKey: 'ui-submit-001' });
  const k2 = await m.dal.create('WorkItem', newWork({ title: 'Retry Sintetis' }), { idempotencyKey: 'ui-submit-001' });
  ok('Retry dengan idempotency key sama → ID sama, tidak ada record ganda', k1.ok && k2.ok && k2.replayed === true && k1.data.work_id === k2.data.work_id && m.provider.count('WorkItem') === nW + 1);
  ok('Retry tidak menambah activity log', m.provider.activity().length === nAct + 1);
  r = await m.dal.create('WorkItem', newWork({ title: 'Data Lain' }), { idempotencyKey: 'ui-submit-001' });
  ok('Key sama dengan data berbeda → IDEMPOTENCY_MISMATCH', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH' && m.provider.count('WorkItem') === nW + 1);
  const u1 = await m.dal.update('WorkItem', k1.data.work_id, { priority: 'Urgent' }, { expectedVersion: 1, idempotencyKey: 'ui-edit-1' });
  const u2 = await m.dal.update('WorkItem', k1.data.work_id, { priority: 'Urgent' }, { expectedVersion: 1, idempotencyKey: 'ui-edit-1' });
  ok('Retry update dengan key sama tidak menaikkan versi dua kali', u1.ok && u2.ok && u2.replayed === true && u2.recordVersion === 2);

  /* 9 Version conflict */
  const base = (await m.dal.get('WorkItem', 'C2W-000002')).data;
  const first = await m.dal.update('WorkItem', base.work_id, { priority: 'High' }, { expectedVersion: base.record_version, actor: 'MBR-SYN-04' });
  const second = await m.dal.update('WorkItem', base.work_id, { priority: 'Low' }, { expectedVersion: base.record_version, actor: 'MBR-SYN-05' });
  const after = (await m.dal.get('WorkItem', base.work_id)).data;
  ok('Edit bersamaan: penyimpan kedua mendapat VERSION_CONFLICT', first.ok && !second.ok && second.code === 'VERSION_CONFLICT' && second.details.currentVersion === base.record_version + 1);
  ok('Edit yang kalah tidak menimpa data', after.priority === 'High' && after.record_version === base.record_version + 1);
  r = await m.dal.update('WorkItem', base.work_id, { priority: 'Low' }, {});
  ok('Update tanpa expectedVersion ditolak', !r.ok && r.fieldErrors.expectedVersion);

  /* 10 Immutable fields */
  r = await m.dal.update('WorkItem', 'C2W-000004', { request_ref: 'C2R-000002' }, { expectedVersion: 1 });
  ok('request_ref tidak bisa diubah', !r.ok && r.code === 'IMMUTABLE_FIELD');
  r = await m.dal.update('Approval', 'C2P-000001', { decision: 'approved' }, { expectedVersion: 1 });
  ok('Keputusan approval tidak bisa diubah (histori tetap)', !r.ok && r.code === 'IMMUTABLE_FIELD');

  /* 11 Missing ≠ zero */
  const mo = (await m.dal.list('MetricObservation', { filter: { revision_ref: null } })).data.items;
  const byId = Object.fromEntries(mo.map(x => [x.observation_id, x]));
  ok('Nilai 0 tersimpan sebagai 0 (final)', byId['C2M-000002'].value === 0 && byId['C2M-000002'].validation_state === 'final');
  ok('Data tidak ada tersimpan sebagai null (missing), bukan 0', byId['C2M-000003'].value === null && byId['C2M-000003'].validation_state === 'missing');
  r = await v('MetricObservation', { ...obs, scope_ref: 'x1', value: null, validation_state: 'final' });
  ok('Nilai kosong dengan status final ditolak', !r.ok && r.fieldErrors.value);
  r = await v('MetricObservation', { ...obs, scope_ref: 'x2', value: 0, validation_state: 'missing' });
  ok('Status missing dengan nilai 0 ditolak', !r.ok && r.fieldErrors.validation_state);
  const sorted = (await m.dal.list('MetricObservation', { filter: { revision_ref: null }, sort: { field: 'value', dir: 'desc' } })).data.items;
  ok('Sort menaruh missing (null) di akhir, tidak dianggap 0', sorted[sorted.length - 1].value === null && sorted[sorted.length - 2].value === 0);
  const wk = (await m.dal.list('WorkItem', { filter: { work_id: ['C2W-000002', 'C2W-000003'] } })).data.items;
  ok('estimate_hours: null (belum diisi) berbeda dari 0', wk[0].estimate_hours === null && wk[1].estimate_hours === 0);

  /* 12 List: filter, sort, pagination */
  r = await m.dal.list('WorkItem', { filter: { status: ['In Review', 'In Progress'] }, sort: { field: 'due_at', dir: 'asc' }, page: 1, pageSize: 1 });
  ok('List filter multi-nilai + sort + pagination', r.ok && r.data.total === 2 && r.data.items.length === 1 && r.data.items[0].work_id === 'C2W-000001');
  r = await m.dal.list('WorkItem', { filter: { tidak_ada: 1 } });
  ok('Filter field tidak dikenal ditolak', !r.ok && r.code === 'VALIDATION_FAILED');

  /* 13 Rejected operations commit nothing */
  const snap = JSON.stringify(m.provider.snapshot());
  await v('WorkItem', newWork({ title: '' }));
  await m.dal.update('WorkItem', 'C2W-000001', { status: 'Tidak Valid' }, { expectedVersion: 1 });
  ok('Operasi yang ditolak tidak mengubah data maupun activity log', JSON.stringify(m.provider.snapshot()) === snap);

  /* 14 Reset */
  const fresh = JSON.stringify(m2.provider.snapshot());
  await m.reset();
  ok('Reset mengembalikan mock ke seed awal yang identik', JSON.stringify(m.provider.snapshot()) === fresh);
  ok('Setelah reset, DAL baru membaca seed (C2W-000005 dari sesi uji hilang)', !(await m.dal.get('WorkItem', 'C2W-000005')).ok && (await m.dal.get('WorkItem', 'C2W-000001')).ok);

  /* 15 Storage isolation */
  const st0 = fakeStorage(EXISTING);
  const mem = await H.createCommercialMock({ storage: st0 });
  ok('Storage diberikan tanpa izin → tidak disentuh sama sekali (memory)', st0.log.length === 0 && mem.provider.persistence === 'memory');
  const st = fakeStorage(EXISTING);
  const pm = await H.createCommercialMock({ storage: st, allowPersistence: true });
  ok('Dengan izin eksplisit: hanya key hawk.commercial.v2.mock yang dibaca/ditulis', st.log.length > 0 && st.log.every(([, k]) => k === 'hawk.commercial.v2.mock'));
  ok('Key existing (demo bersama, prefs, HRD) tidak berubah', Object.keys(EXISTING).every(k => st.data[k] === EXISTING[k]));
  const reloaded = await H.createCommercialMock({ storage: st, allowPersistence: true });
  ok('Mock persisten dapat dibaca ulang dari key terisolasi', (await reloaded.dal.get('WorkItem', 'C2W-000001')).ok && reloaded.provider.count('WorkItem') === 4);
  await pm.reset();
  pm.provider.reset();
  ok('Reset hanya menghapus key Commercial mock', st.data['hawk.commercial.v2.mock'] === undefined && Object.keys(EXISTING).every(k => st.data[k] === EXISTING[k]));
  ok('Log akses storage tidak pernah menyentuh key lain', st.log.every(([, k]) => k === 'hawk.commercial.v2.mock'));

  /* 16 Storage failure */
  const bad = fakeStorage({}, { failWrites: true });
  const pBad = H.createMockProvider({ storage: bad, allowPersistence: true });
  const dBad = H.createCommercialDAL({ provider: pBad, clock: H.createMockClock(), catalog: H.FIXTURES.CATALOG });
  r = await dBad.create('WorkItem', newWork());
  ok('Gagal simpan → STORAGE_UNAVAILABLE retryable, tidak dilaporkan sukses', !r.ok && r.code === 'STORAGE_UNAVAILABLE' && r.retryable === true);
  ok('Gagal simpan tidak meninggalkan record di memory', pBad.count('WorkItem') === 0 && pBad.activity().length === 0);

  /* 17 Synthetic data & isolation of source */
  ok('Semua anggota fixture bernama "Sintetis …"', H.FIXTURES.CATALOG.member.every(p => /^Sintetis /.test(p.name)));
  ok('Semua ID katalog orang/tim/brand/metrik/sumber bertanda SYN', ['team', 'member', 'brand', 'campaign', 'metric', 'source'].every(k => H.FIXTURES.CATALOG[k].every(x => /SYN/.test(x.id))));
  ok('Periode mock Oktober 2026 (WITA)', H.FIXTURES.MOCK_PERIOD.start === '2026-10-01' && H.FIXTURES.MOCK_PERIOD.end === '2026-10-31');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  const banned = /\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|https?:\/\/|navigator\.sendBeacon|importScripts/;
  const offenders = files.filter(f => banned.test(fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
  ok('Source commercial-v2 tanpa API jaringan/storage global/URL eksternal', offenders.length === 0, offenders.join(', '));
  const reqs = files.flatMap(f => (fs.readFileSync(path.join(dir, f), 'utf8').match(/require\(['"][^'"]+['"]\)/g) || []));
  ok('Hanya require file lokal commercial-v2', reqs.every(x => /require\(['"]\.\//.test(x)), reqs.join(' '));
  const pages = fs.readdirSync(path.join(__dirname, '../../hawk-live')).filter(f => f.endsWith('.html'));
  ok('W1a belum dimuat halaman mana pun (UI existing tidak berubah)', pages.every(p => !fs.readFileSync(path.join(__dirname, '../../hawk-live', p), 'utf8').includes('commercial-v2')));

  /* 18 Network tripwire */
  ok('Tidak ada panggilan jaringan selama seluruh uji', netCalls === 0, `${netCalls} panggilan`);

  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); console.log(`\n${pass} lulus, ${fail + 1} gagal`); process.exitCode = 1; });
