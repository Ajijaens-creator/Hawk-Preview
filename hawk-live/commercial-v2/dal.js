/* HAWK Commercial V2 · W1a — Commercial Data Access Layer (DAL). DATA DEMO / SIMULASI.
   UI → application logic → DAL (this file) → provider (mock now; real adapter later by integrators).
   Every module reads and writes Commercial records through this one layer (Input Once, Report Anywhere):
   no page keeps its own copy of dummy data.

   API (all methods return a Promise of a result envelope; nothing throws to the caller):
     success → { ok: true, data, recordVersion, replayed? }
     failure → { ok: false, code, message, fieldErrors, retryable, details? }
   create(entity, data, { idempotencyKey, actor })
   get(entity, id)
   list(entity, { filter, sort: { field, dir }, page, pageSize })
   update(entity, id, patch, { expectedVersion, idempotencyKey, actor, reason })
   activity(objectRef)
   describe()

   Rules enforced here (same for mock and for a future real adapter):
   - validation per versioned contract (contracts.js), no silent type coercion ('' or '0' never become 0)
   - references must exist (records in this contract, or the reference catalog)
   - duplicate prevention via unique field sets
   - idempotency: same key + same payload → same result, no second record; same key + other payload → rejected
   - optimistic concurrency: update requires expectedVersion; a stale version is rejected (VERSION_CONFLICT)
   - immutable fields cannot change; every change writes an ActivityLog event (actor, time, old/new, reason)
   - null means missing; it is stored and returned as null, never as 0 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./contracts.js'));
  else root.HCV2_DAL = factory(root.HCV2_CONTRACTS);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const SOURCE_SYSTEM = 'mock:commercial-v2';
  const SYSTEM_FIELDS = ['record_version', 'created_at', 'updated_at', 'created_by', 'updated_by', 'source_system', 'contract_version'];
  const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
  const D = /^\d{4}-\d{2}-\d{2}$/;
  const MAX_PAGE = 200;

  const fail = (code, message, fieldErrors = {}, details) => {
    const r = { ok: false, code, message, fieldErrors, retryable: !!(C.ERROR_CODES[code] && C.ERROR_CODES[code].retryable) };
    if (details) r.details = details;
    return r;
  };
  const okRes = (data, extra = {}) => ({ ok: true, data, recordVersion: data && data.record_version, ...extra });
  const blank = C.isBlank;
  const norm = (v) => (blank(v) ? null : v);
  const validDate = (s) => { const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; };
  const stable = (v) => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  };

  function createCommercialDAL(opts = {}) {
    const provider = opts.provider;
    if (!provider || typeof provider.transaction !== 'function') throw new Error('DAL membutuhkan provider.');
    const clock = opts.clock || { now: () => new Date().toISOString() };
    const catalog = opts.catalog || {};
    const defaultActor = opts.actor || 'system:mock';

    const def = (entity) => C.ENTITIES[entity];
    const inCatalog = (kind, id) => Array.isArray(catalog[kind]) && catalog[kind].some(x => x.id === id);

    function checkFields(entity, rec) {
      const d = def(entity), errs = {};
      for (const k of Object.keys(rec)) if (!d.fields[k] && !SYSTEM_FIELDS.includes(k)) errs[k] = 'Field tidak dikenal pada kontrak ' + C.CONTRACT_VERSION + '.';
      for (const [k, f] of Object.entries(d.fields)) {
        if (k === d.idField) continue;
        const v = rec[k];
        const req = typeof f.required === 'function' ? f.required(rec) : f.required === true;
        if (blank(v)) { if (req) errs[k] = 'Wajib diisi.'; continue; }
        switch (f.type) {
          case 'text': case 'ref':
            if (typeof v !== 'string') errs[k] = 'Harus berupa teks.';
            else if (f.maxLength && v.length > f.maxLength) errs[k] = `Maksimal ${f.maxLength} karakter.`;
            else if (f.pattern && !f.pattern.test(v)) errs[k] = 'Format harus ' + (f.patternHint || f.pattern) + '.';
            break;
          case 'enum': if (!f.values.includes(v)) errs[k] = 'Nilai harus salah satu dari: ' + f.values.join(', ') + '.'; break;
          case 'datetime': if (typeof v !== 'string' || !DT.test(v) || Number.isNaN(Date.parse(v))) errs[k] = 'Format tanggal-waktu ISO dengan zona waktu (mis. 2026-10-05T10:00:00+08:00).'; break;
          case 'date': if (typeof v !== 'string' || !D.test(v) || !validDate(v)) errs[k] = 'Format tanggal YYYY-MM-DD.'; break;
          case 'decimal':
            if (typeof v !== 'number' || !Number.isFinite(v)) errs[k] = 'Harus angka (bukan teks); kosongkan dengan null bila data tidak ada.';
            else if (f.min !== undefined && v < f.min) errs[k] = `Minimal ${f.min}.`;
            break;
          case 'boolean': if (typeof v !== 'boolean') errs[k] = 'Harus true atau false.'; break;
          default: break;
        }
      }
      if (typeof d.validate === 'function') Object.assign(errs, d.validate(rec));
      return errs;
    }

    function checkRefs(entity, rec, tx) {
      const d = def(entity), errs = {};
      for (const [k, f] of Object.entries(d.fields)) {
        if (!f.ref || blank(rec[k])) continue;
        const [scope, name] = f.ref.split(':');
        if (scope === 'entity') { if (!tx.get(name, rec[k])) errs[k] = `${name} ${rec[k]} tidak ditemukan.`; }
        else if (scope === 'catalog') { if (!inCatalog(name, rec[k])) errs[k] = `Referensi ${name} ${rec[k]} tidak ada di katalog.`; }
      }
      return errs;
    }

    function findDuplicate(entity, rec, tx, selfId) {
      const d = def(entity);
      for (const u of d.unique || []) {
        if (u.sparse && u.fields.some(f => blank(rec[f]))) continue;
        const hit = tx.all(entity).find(r => r[d.idField] !== selfId && u.fields.every(f => norm(r[f]) === norm(rec[f])));
        if (hit) return { fields: u.fields, existingId: hit[d.idField] };
      }
      return null;
    }

    const idemKey = (op, entity, key, id) => `${op}:${entity}:${id || '-'}:${key}`;

    async function run(fn) {
      try { return fn(); }
      catch (e) {
        if (e && e.code && C.ERROR_CODES[e.code]) return fail(e.code, e.message, {}, e.currentVersion !== undefined ? { currentVersion: e.currentVersion } : undefined);
        return fail('PROVIDER_ERROR', 'Provider gagal memproses permintaan.');
      }
    }

    function create(entity, data, o = {}) {
      return run(() => {
        const d = def(entity);
        if (!d) return fail('UNKNOWN_ENTITY', `Entitas ${entity} tidak ada di kontrak ${C.CONTRACT_VERSION}.`);
        if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('VALIDATION_FAILED', 'Data harus berupa objek.');
        const input = { ...data };
        if (input[d.idField] !== undefined) return fail('VALIDATION_FAILED', 'ID dibuat oleh sistem, jangan dikirim.', { [d.idField]: 'Tidak boleh diisi.' });
        for (const s of SYSTEM_FIELDS) if (input[s] !== undefined) return fail('VALIDATION_FAILED', 'Field sistem tidak boleh dikirim.', { [s]: 'Tidak boleh diisi.' });
        const hash = stable(input);
        return provider.transaction((tx) => {
          if (o.idempotencyKey) {
            const prev = tx.getIdem(idemKey('create', entity, o.idempotencyKey));
            if (prev) {
              if (prev.hash !== hash) return fail('IDEMPOTENCY_MISMATCH', 'Idempotency key sudah dipakai untuk data lain.');
              return okRes(tx.get(entity, prev.id), { replayed: true });
            }
          }
          const fe = checkFields(entity, input);
          if (Object.keys(fe).length) return fail('VALIDATION_FAILED', 'Data belum valid.', fe);
          const re = checkRefs(entity, input, tx);
          if (Object.keys(re).length) return fail('REFERENCE_NOT_FOUND', 'Referensi tidak ditemukan.', re);
          const dup = findDuplicate(entity, input, tx);
          if (dup) return fail('DUPLICATE', `Record serupa sudah ada (${dup.existingId}).`, Object.fromEntries(dup.fields.map(f => [f, 'Kombinasi sudah dipakai.'])), { existingId: dup.existingId });
          const id = tx.nextId(d.prefix);
          const at = clock.now(), actor = o.actor || defaultActor;
          const rec = {};
          for (const k of Object.keys(d.fields)) rec[k] = k === d.idField ? id : (input[k] === undefined ? null : input[k]);
          Object.assign(rec, { record_version: 1, created_at: at, updated_at: at, created_by: actor, updated_by: actor, source_system: SOURCE_SYSTEM, contract_version: C.CONTRACT_VERSION });
          tx.insert(entity, id, rec);
          tx.appendActivity({ event_id: tx.nextId(C.ACTIVITY.prefix), object_ref: id, entity, actor_ref: actor, action: 'create', old_new: null, reason: o.reason || null, occurred_at: at, record_version: 1 });
          if (o.idempotencyKey) tx.putIdem(idemKey('create', entity, o.idempotencyKey), { hash, id });
          return okRes(rec);
        });
      });
    }

    function get(entity, id) {
      return run(() => {
        if (!def(entity)) return fail('UNKNOWN_ENTITY', `Entitas ${entity} tidak ada di kontrak.`);
        const r = provider.get(entity, id);
        return r ? okRes(r) : fail('NOT_FOUND', `${entity} ${id} tidak ditemukan.`);
      });
    }

    function list(entity, q = {}) {
      return run(() => {
        const d = def(entity);
        if (!d) return fail('UNKNOWN_ENTITY', `Entitas ${entity} tidak ada di kontrak.`);
        const filter = q.filter || {};
        for (const k of Object.keys(filter)) if (!d.fields[k] && !SYSTEM_FIELDS.includes(k)) return fail('VALIDATION_FAILED', 'Filter tidak dikenal.', { [k]: 'Field tidak dikenal.' });
        let rows = provider.all(entity).filter(r => Object.entries(filter).every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v));
        const sf = q.sort && q.sort.field ? q.sort.field : d.idField, dir = q.sort && q.sort.dir === 'desc' ? -1 : 1;
        if (!d.fields[sf] && !SYSTEM_FIELDS.includes(sf)) return fail('VALIDATION_FAILED', 'Sort tidak dikenal.', { sort: 'Field tidak dikenal.' });
        rows.sort((a, b) => {
          const x = a[sf], y = b[sf];
          if (x === y) return a[d.idField] < b[d.idField] ? -1 : 1;
          if (x === null || x === undefined) return 1; // missing values always last
          if (y === null || y === undefined) return -1;
          return (x < y ? -1 : 1) * dir;
        });
        const pageSize = Math.min(MAX_PAGE, Math.max(1, Number.isInteger(q.pageSize) ? q.pageSize : 50));
        const page = Math.max(1, Number.isInteger(q.page) ? q.page : 1);
        const total = rows.length;
        return { ok: true, data: { items: rows.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize } };
      });
    }

    function update(entity, id, patch, o = {}) {
      return run(() => {
        const d = def(entity);
        if (!d) return fail('UNKNOWN_ENTITY', `Entitas ${entity} tidak ada di kontrak.`);
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return fail('VALIDATION_FAILED', 'Patch harus berupa objek.');
        if (!Number.isInteger(o.expectedVersion)) return fail('VALIDATION_FAILED', 'expectedVersion wajib untuk update.', { expectedVersion: 'Wajib diisi dengan versi record yang dibaca.' });
        if (patch[d.idField] !== undefined) return fail('IMMUTABLE_FIELD', 'ID tidak bisa diubah.', { [d.idField]: 'Tidak bisa diubah.' });
        for (const s of SYSTEM_FIELDS) if (patch[s] !== undefined) return fail('VALIDATION_FAILED', 'Field sistem tidak boleh dikirim.', { [s]: 'Tidak boleh diisi.' });
        const hash = stable({ patch, v: o.expectedVersion });
        return provider.transaction((tx) => {
          if (o.idempotencyKey) {
            const prev = tx.getIdem(idemKey('update', entity, o.idempotencyKey, id));
            if (prev) {
              if (prev.hash !== hash) return fail('IDEMPOTENCY_MISMATCH', 'Idempotency key sudah dipakai untuk perubahan lain.');
              return okRes(tx.get(entity, id), { replayed: true });
            }
          }
          const cur = tx.get(entity, id);
          if (!cur) return fail('NOT_FOUND', `${entity} ${id} tidak ditemukan.`);
          if (cur.record_version !== o.expectedVersion) return fail('VERSION_CONFLICT', 'Record sudah diubah pengguna lain. Muat ulang lalu ulangi perubahan.', {}, { currentVersion: cur.record_version, expectedVersion: o.expectedVersion });
          const imm = Object.keys(patch).filter(k => d.fields[k] && d.fields[k].immutable && stable(patch[k]) !== stable(cur[k]));
          if (imm.length) return fail('IMMUTABLE_FIELD', 'Field ini tidak bisa diubah setelah dibuat.', Object.fromEntries(imm.map(k => [k, 'Tidak bisa diubah.'])));
          const next = { ...cur, ...patch };
          const domain = {}; for (const k of Object.keys(d.fields)) domain[k] = next[k];
          const fe = checkFields(entity, domain);
          if (Object.keys(fe).length) return fail('VALIDATION_FAILED', 'Data belum valid.', fe);
          const re = checkRefs(entity, domain, tx);
          if (Object.keys(re).length) return fail('REFERENCE_NOT_FOUND', 'Referensi tidak ditemukan.', re);
          const dup = findDuplicate(entity, domain, tx, id);
          if (dup) return fail('DUPLICATE', `Record serupa sudah ada (${dup.existingId}).`, Object.fromEntries(dup.fields.map(f => [f, 'Kombinasi sudah dipakai.'])), { existingId: dup.existingId });
          const changed = Object.keys(patch).filter(k => stable(patch[k]) !== stable(cur[k]));
          if (!changed.length) return okRes(cur, { unchanged: true });
          const at = clock.now(), actor = o.actor || defaultActor;
          const rec = { ...next };
          for (const k of changed) if (rec[k] === undefined) rec[k] = null;
          Object.assign(rec, { record_version: cur.record_version + 1, updated_at: at, updated_by: actor });
          tx.replace(entity, id, rec, cur.record_version);
          tx.appendActivity({ event_id: tx.nextId(C.ACTIVITY.prefix), object_ref: id, entity, actor_ref: actor, action: 'update', old_new: Object.fromEntries(changed.map(k => [k, { old: cur[k], new: rec[k] }])), reason: o.reason || null, occurred_at: at, record_version: rec.record_version });
          if (o.idempotencyKey) tx.putIdem(idemKey('update', entity, o.idempotencyKey, id), { hash });
          return okRes(rec);
        });
      });
    }

    function activity(objectRef) {
      return run(() => ({ ok: true, data: { items: provider.activity().filter(e => !objectRef || e.object_ref === objectRef) } }));
    }

    function describe() {
      return {
        contractVersion: C.CONTRACT_VERSION,
        provider: { name: provider.name, kind: provider.kind, network: provider.network, persistence: provider.persistence, storageKey: provider.storageKey },
        entities: Object.fromEntries(Object.entries(C.ENTITIES).map(([k, v]) => [k, { idField: v.idField, prefix: v.prefix, owner: v.owner, fields: Object.keys(v.fields), unique: (v.unique || []).map(u => u.fields) }])),
        operations: ['create', 'get', 'list', 'update', 'activity'],
        errorCodes: Object.keys(C.ERROR_CODES)
      };
    }

    return { contractVersion: C.CONTRACT_VERSION, create, get, list, update, activity, describe };
  }

  return { createCommercialDAL, SOURCE_SYSTEM, SYSTEM_FIELDS };
});
