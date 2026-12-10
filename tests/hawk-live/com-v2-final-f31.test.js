/* HAWK Commercial V2 · W1a Final Fix — F3.1 regression tests: idempotency keys with special JavaScript
   property names ("__proto__", "constructor", "toString", ...).
   Run: node tests/hawk-live/com-v2-final-f31.test.js
   Offline: no server, no browser, no network (tripwires). Storage is an in-memory fake.
   COMV2_DIR=<dir> runs the same checks against another copy of hawk-live/commercial-v2 (before evidence). */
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
const SPECIAL = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', 'prototype', '__defineGetter__'];

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? '✓' : '✗'} ${name}${info ? ' · ' + info : ''}`); };
async function sec(title, fn) {
  console.log('\n## ' + title);
  try { await fn(); } catch (e) { fail++; console.log(`✗ ${title}: error tak tertangani · ${e && e.message}`); }
}
function fakeStorage(initial = {}) {
  const data = { ...initial }, log = [];
  return {
    data, log,
    getItem(k) { log.push(['get', k]); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { log.push(['set', k]); data[k] = String(v); },
    removeItem(k) { log.push(['remove', k]); delete data[k]; }
  };
}
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const newWork = (o = {}) => ({ title: 'Uji F3.1 Sintetis', work_type: 'WT-ROUTINE', team_ref: 'TEAM-SYN-DG', status: 'Backlog', priority: 'Normal', ...o });
const counts = (m) => {
  const s = m.provider.snapshot();
  return JSON.stringify({ w: Object.keys((s.tables || {}).WorkItem || {}).length, a: (s.activity || []).length, seq: s.seq, clock: s.clock });
};
const protoClean = (m) => {
  const s = m.provider.snapshot();
  return Object.getPrototypeOf(s.idem) === Object.prototype && ({}).polluted === undefined && Object.getPrototypeOf({}) === Object.prototype;
};

(async () => {
  console.log('Sumber yang diuji: ' + path.relative(process.cwd(), dir));

  await sec('F3.1 — Create retry dengan key khusus', async () => {
    const m = await H.createCommercialMock();
    for (const k of SPECIAL) {
      const a = await m.dal.create('WorkItem', newWork({ title: 'Create ' + k }), { idempotencyKey: k });
      const before = counts(m);
      const b = await m.dal.create('WorkItem', newWork({ title: 'Create ' + k }), { idempotencyKey: k });
      ok(`Key "${k}": retry create → replay ID & versi awal`, a.ok && b.ok && b.replayed === true && b.data.work_id === a.data.work_id && b.recordVersion === 1, b.ok ? `${a.data.work_id} vs ${b.data.work_id}, replayed ${b.replayed}` : b.code);
      ok(`Key "${k}": tidak ada record/activity/counter/jam baru`, counts(m) === before);
      ok(`Key "${k}": tersimpan sebagai own property di store idempotency`, hasOwn(m.provider.snapshot().idem, k));
      const c = await m.dal.create('WorkItem', newWork({ title: 'Payload lain ' + k }), { idempotencyKey: k });
      ok(`Key "${k}": payload berbeda → IDEMPOTENCY_MISMATCH`, !c.ok && c.code === 'IDEMPOTENCY_MISMATCH', c.ok ? 'DITERIMA ' + c.data.work_id : c.code);
    }
    ok('Tidak ada efek samping prototype', protoClean(m));
  });

  await sec('F3.1 — Update / no-op retry dan mismatch target/operasi dengan key khusus', async () => {
    const m = await H.createCommercialMock();
    const w = await m.dal.create('WorkItem', newWork({ title: 'Target update' }));
    const id = w.data.work_id;
    const u1 = await m.dal.update('WorkItem', id, { priority: 'High' }, { expectedVersion: 1, idempotencyKey: '__proto__' });
    await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 2 });
    const before = counts(m);
    const u2 = await m.dal.update('WorkItem', id, { priority: 'High' }, { expectedVersion: 1, idempotencyKey: '__proto__' });
    ok('Retry update "__proto__" setelah perubahan berikutnya → response awal (versi 2, High)', u1.ok && u2.ok && u2.replayed === true && u2.recordVersion === 2 && u2.data.priority === 'High', u2.ok ? `versi ${u2.recordVersion}, replayed ${u2.replayed}` : u2.code);
    ok('Retry update tidak menulis ulang record/activity/jam', counts(m) === before && (await m.dal.get('WorkItem', id)).data.priority === 'Low');

    const n1 = await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 3, idempotencyKey: 'constructor' });
    await m.dal.update('WorkItem', id, { priority: 'Urgent' }, { expectedVersion: 3 });
    const before2 = counts(m);
    const n2 = await m.dal.update('WorkItem', id, { priority: 'Low' }, { expectedVersion: 3, idempotencyKey: 'constructor' });
    ok('No-op retry "constructor" → hasil no-op awal (unchanged, versi 3)', n1.ok && n1.unchanged === true && n2.ok && n2.replayed === true && n2.unchanged === true && n2.recordVersion === 3, n2.ok ? `versi ${n2.recordVersion}` : n2.code);
    ok('No-op retry tidak mengubah apa pun', counts(m) === before2);

    let r = await m.dal.update('WorkItem', 'C2W-000001', { priority: 'High' }, { expectedVersion: 1, idempotencyKey: '__proto__' });
    ok('Key "__proto__" untuk record lain → IDEMPOTENCY_MISMATCH', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH', r.ok ? 'DITERIMA' : r.code);
    r = await m.dal.create('WorkItem', newWork({ title: 'Operasi lain' }), { idempotencyKey: '__proto__' });
    ok('Key update "__proto__" dipakai untuk create → IDEMPOTENCY_MISMATCH', !r.ok && r.code === 'IDEMPOTENCY_MISMATCH', r.ok ? 'DITERIMA ' + r.data.work_id : r.code);
    r = await m.dal.create('Asset', { title: 'Aset Sintetis', asset_type: 'raw' }, { idempotencyKey: 'toString' });
    const r2 = await m.dal.create('WorkItem', newWork({ title: 'Entitas lain' }), { idempotencyKey: 'toString' });
    ok('Key "toString" untuk entitas lain → IDEMPOTENCY_MISMATCH', r.ok && !r2.ok && r2.code === 'IDEMPOTENCY_MISMATCH', r2.ok ? 'DITERIMA' : r2.code);
    const s0 = JSON.stringify(m.provider.snapshot());
    await m.dal.update('WorkItem', id, { priority: 'Normal' }, { expectedVersion: 1, idempotencyKey: '__proto__' });
    ok('Penolakan mismatch tidak mengubah snapshot', JSON.stringify(m.provider.snapshot()) === s0);
    ok('Tidak ada efek samping prototype', protoClean(m));
  });

  await sec('F3.1 — Serialisasi & reload (opt-in mock storage)', async () => {
    const st = fakeStorage();
    const m1 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    const a = await m1.dal.create('WorkItem', newWork({ title: 'Persist proto' }), { idempotencyKey: '__proto__' });
    const raw = JSON.parse(st.data[KEY]);
    ok('Key "__proto__" ada sebagai entri di JSON tersimpan', hasOwn(raw.idem, '__proto__') && raw.idem.__proto__ !== Object.prototype);
    const m2 = await H.createCommercialMock({ storage: st, allowPersistence: true });
    ok('Provider yang dimuat ulang berstatus ok (state valid)', !m2.status || m2.status().state === 'ok', m2.status ? m2.status().state : 'tanpa status');
    const before = counts(m2);
    const b = await m2.dal.create('WorkItem', newWork({ title: 'Persist proto' }), { idempotencyKey: '__proto__' });
    ok('Setelah reload, retry "__proto__" → replay ID & versi awal', a.ok && b.ok && b.replayed === true && b.data.work_id === a.data.work_id && b.recordVersion === 1, b.ok ? `${a.data.work_id} vs ${b.data.work_id}` : b.code);
    ok('Setelah reload, tidak ada record/activity/counter/jam baru', counts(m2) === before);
    const c = await m2.dal.create('WorkItem', newWork({ title: 'Lain' }), { idempotencyKey: '__proto__' });
    ok('Setelah reload, payload berbeda → IDEMPOTENCY_MISMATCH', !c.ok && c.code === 'IDEMPOTENCY_MISMATCH', c.ok ? 'DITERIMA' : c.code);
    ok('Hanya key Commercial mock yang diakses', st.log.every(([, k]) => k === KEY));
    ok('Tidak ada efek samping prototype', protoClean(m2));
  });

  await sec('Jaringan', async () => { ok('Tidak ada panggilan jaringan', netCalls === 0, `${netCalls} panggilan`); });

  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); console.log(`\n${pass} lulus, ${fail + 1} gagal`); process.exitCode = 1; });
