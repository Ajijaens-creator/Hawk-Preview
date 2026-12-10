/* HAWK Commercial V2 · W1a — MockCommercialProvider (isolated mock storage). DATA DEMO / SIMULASI.
   - Default: memory only. Nothing is written anywhere else.
   - Optional browser persistence ONLY when a storage object is passed in explicitly
     (e.g. window.localStorage) AND allowPersistence is true. It then reads/writes exactly one key:
     'hawk.commercial.v2.mock'. It never reads or writes any other key (the shared demo state
     'hawk-integrated-demo-v1' and other portals' keys are untouched).
   - No network: this file makes no HTTP, socket or database call.
   - reset() clears this provider's state and removes only its own key.
   - Writes are applied in a transaction: either everything in one operation is stored, or nothing.
   The provider stores data; business validation lives in dal.js so a real adapter can reuse it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HCV2_PROVIDER = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'hawk.commercial.v2.mock';
  const SCHEMA = 1;

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const pad = (n, w) => String(n).padStart(w, '0');

  /* Deterministic WITA clock for mock data (no dependency on the device clock).
     Each call to now() advances by stepSeconds so activity order is reproducible. */
  function createMockClock(opts = {}) {
    const start = opts.start || '2026-10-01T09:00:00+08:00';
    const step = (opts.stepSeconds || 60) * 1000;
    let t = Date.parse(start);
    if (Number.isNaN(t)) throw new Error('Mock clock start tidak valid.');
    const fmt = (ms) => {
      const d = new Date(ms + 8 * 3600 * 1000); // shift to WITA, then print as UTC fields
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}T${pad(d.getUTCHours(), 2)}:${pad(d.getUTCMinutes(), 2)}:${pad(d.getUTCSeconds(), 2)}+08:00`;
    };
    return { now() { const v = fmt(t); t += step; return v; }, peek() { return fmt(t); }, timezone: 'Asia/Makassar (WITA, UTC+08:00)' };
  }

  const emptyState = () => ({ schema: SCHEMA, seq: {}, tables: {}, activity: [], idem: {} });

  function createMockProvider(opts = {}) {
    const storage = opts.allowPersistence === true && opts.storage ? opts.storage : null;
    const key = STORAGE_KEY;
    let state = emptyState();
    let loadWarning = '';

    if (storage) {
      try {
        const raw = storage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.schema === SCHEMA && parsed.tables) state = parsed;
          else loadWarning = 'Mock storage memakai skema lain; dimulai kosong.';
        }
      } catch (e) { loadWarning = 'Mock storage tidak terbaca; dimulai kosong.'; }
    }

    const persist = (next) => {
      if (!storage) return;
      storage.setItem(key, JSON.stringify(next)); // may throw (quota / blocked) → caller rolls back
    };

    const table = (s, entity) => (s.tables[entity] || (s.tables[entity] = {}));

    /* Run fn against a draft copy; commit only if fn and persistence both succeed. */
    function transaction(fn) {
      const draft = clone(state);
      const tx = {
        nextId(prefix) { const n = (draft.seq[prefix] || 0) + 1; draft.seq[prefix] = n; return `${prefix}-${pad(n, 6)}`; },
        get(entity, id) { return clone(table(draft, entity)[id]); },
        all(entity) { return Object.values(table(draft, entity)).map(clone); },
        insert(entity, id, row) {
          const t = table(draft, entity);
          if (t[id]) throw Object.assign(new Error('ID sudah dipakai.'), { code: 'PROVIDER_ERROR' });
          t[id] = clone(row);
        },
        replace(entity, id, row, expectedVersion) {
          const t = table(draft, entity), cur = t[id];
          if (!cur) throw Object.assign(new Error('Record tidak ditemukan.'), { code: 'NOT_FOUND' });
          if (cur.record_version !== expectedVersion) throw Object.assign(new Error('Versi record berubah.'), { code: 'VERSION_CONFLICT', currentVersion: cur.record_version });
          t[id] = clone(row);
        },
        appendActivity(evt) { draft.activity.push(clone(evt)); },
        getIdem(k) { return clone(draft.idem[k]); },
        putIdem(k, v) { draft.idem[k] = clone(v); }
      };
      const out = fn(tx);
      if (out && out.ok === false) return out; // rejected operation: nothing is committed
      try { persist(draft); } catch (e) { throw Object.assign(new Error('Mock storage tidak dapat ditulis.'), { code: 'STORAGE_UNAVAILABLE' }); }
      state = draft;
      return out;
    }

    return {
      name: 'MockCommercialProvider',
      kind: 'mock',
      network: false,
      storageKey: storage ? key : null,
      persistence: storage ? 'browser-storage (isolated key)' : 'memory',
      loadWarning,
      transaction,
      get(entity, id) { return clone((state.tables[entity] || {})[id]); },
      all(entity) { return Object.values(state.tables[entity] || {}).map(clone); },
      activity() { return clone(state.activity); },
      getIdem(k) { return clone(state.idem[k]); },
      count(entity) { return Object.keys(state.tables[entity] || {}).length; },
      reset() {
        state = emptyState();
        if (storage) { try { storage.removeItem(key); } catch (e) { /* ignore: memory already cleared */ } }
      },
      snapshot() { return clone(state); }
    };
  }

  return { STORAGE_KEY, createMockProvider, createMockClock };
});
