/* HAWK Commercial V2 · W1a — MockCommercialProvider (isolated mock storage). DATA DEMO / SIMULASI.
   - Default: memory only. Nothing is written anywhere else.
   - Optional browser persistence ONLY when a storage object is passed in explicitly
     (e.g. the browser's Storage object) AND allowPersistence is true. It then reads/writes exactly one key:
     'hawk.commercial.v2.mock'. It never reads or writes any other key (the shared demo state
     'hawk-integrated-demo-v1' and other portals' keys are untouched).
   - No network: this file makes no HTTP, socket or database call.
   - Writes are applied in a transaction: either everything in one operation is stored, or nothing.
   The provider stores data; business validation lives in dal.js so a real adapter can reuse it.

   W1a hardening (behavior 0.1.1):
   - Shared storage: before every read and every transaction the provider re-reads its key. If another
     provider (or tab) changed it, the fresh state is loaded first, so IDs come from the shared counter and
     no record is silently overwritten. Just before writing, the key is read again; if it changed in
     between, the write is refused with STORAGE_CONFLICT (retryable) and nothing is committed.
     This is a best-effort guard for a demo mock: browser storage has no cross-tab lock, it is NOT a
     database and NOT multi-user persistence. Persistence stays OFF unless explicitly enabled.
   - Corrupt or foreign stored state is never ignored and never overwritten silently: the provider enters
     status 'corrupt' (STORAGE_CORRUPT) and refuses reads and writes until an explicit reset/replace.
   - Blocked storage (read/write throws) → status 'unavailable' (STORAGE_UNAVAILABLE); state is not changed.
   - The mock clock lives inside the state: it only advances inside a committed transaction, is saved with
     the data and continues after a reload (monotonic). A rejected/failed operation does not move it.
   - reset() reports failure (throws STORAGE_UNAVAILABLE) instead of ignoring a failed removeItem.
   - Final fix F3.1: every dynamic key (idempotency key, entity, ID, counter prefix) is stored as an own property,
     so special names such as "__proto__" are ordinary entries and never change an object's prototype. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HCV2_PROVIDER = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STORAGE_KEY = 'hawk.commercial.v2.mock';
  const SCHEMA = 2;
  const DEFAULT_CLOCK_START = '2026-10-01T09:00:00+08:00';
  const ID_RE = /^([A-Z0-9]+)-(\d{6})$/;

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const pad = (n, w) => String(n).padStart(w, '0');
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  /* Own-property write for any key, including JavaScript special names such as "__proto__", "constructor"
     or "toString" (a plain assignment of "__proto__" would change the prototype instead of storing an entry). */
  const put = (o, k, v) => { Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); return v; };
  const coded = (code, message, extra) => Object.assign(new Error(message), { code }, extra || {});

  /* Prints an epoch-ms value as WITA ISO text (+08:00), independent of the device time zone. */
  const fmtWita = (ms) => {
    const d = new Date(ms + 8 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}T${pad(d.getUTCHours(), 2)}:${pad(d.getUTCMinutes(), 2)}:${pad(d.getUTCSeconds(), 2)}+08:00`;
  };
  const parseStart = (s) => { const t = Date.parse(s); if (Number.isNaN(t)) throw new Error('Mock clock start tidak valid.'); return t; };

  /* Stand-alone deterministic WITA clock (kept for compatibility and for adapters without their own clock).
     The mock provider below keeps its own clock inside the stored state. */
  function createMockClock(opts = {}) {
    const step = (opts.stepSeconds || 60) * 1000;
    let t = parseStart(opts.start || DEFAULT_CLOCK_START);
    return { now() { const v = fmtWita(t); t += step; return v; }, peek() { return fmtWita(t); }, timezone: 'Asia/Makassar (WITA, UTC+08:00)' };
  }

  const emptyState = (clockMs) => ({ schema: SCHEMA, seq: {}, tables: {}, activity: [], idem: {}, clock: clockMs });

  /* Structural check of a stored/imported state. Returns '' when valid, otherwise the reason. */
  function checkState(s) {
    if (!isObj(s)) return 'bukan objek';
    if (s.schema !== SCHEMA) return `skema ${JSON.stringify(s.schema)} tidak dikenal (diharapkan ${SCHEMA})`;
    if (!isObj(s.seq) || !isObj(s.tables) || !isObj(s.idem) || !Array.isArray(s.activity)) return 'struktur tidak lengkap';
    if (typeof s.clock !== 'number' || !Number.isFinite(s.clock)) return 'jam mock tidak valid';
    for (const [p, n] of Object.entries(s.seq)) if (!/^[A-Z0-9]+$/.test(p) || !Number.isInteger(n) || n < 0) return `counter ${p} tidak valid`;
    const seen = new Set();
    const checkId = (id) => {
      const m = ID_RE.exec(id);
      if (!m) return `ID ${id} tidak valid`;
      if (!(own(s.seq, m[1]) && Number(m[2]) <= s.seq[m[1]])) return `ID ${id} melewati counter`;
      if (seen.has(id)) return `ID ${id} ganda`;
      seen.add(id); return '';
    };
    for (const [entity, rows] of Object.entries(s.tables)) {
      if (!isObj(rows)) return `tabel ${entity} tidak valid`;
      for (const [id, row] of Object.entries(rows)) {
        const e = checkId(id); if (e) return e;
        if (!isObj(row) || !Number.isInteger(row.record_version) || row.record_version < 1) return `record ${id} tidak valid`;
      }
    }
    let last = -Infinity;
    for (const ev of s.activity) {
      if (!isObj(ev) || typeof ev.event_id !== 'string') return 'activity tidak valid';
      const e = checkId(ev.event_id); if (e) return e;
      const t = Date.parse(ev.occurred_at);
      if (Number.isNaN(t) || t < last || t >= s.clock) return `waktu activity ${ev.event_id} tidak konsisten`;
      last = t;
    }
    return '';
  }

  function createMockProvider(opts = {}) {
    const storage = opts.allowPersistence === true && opts.storage ? opts.storage : null;
    const key = STORAGE_KEY;
    const clockStart = parseStart(opts.clockStart || DEFAULT_CLOCK_START);
    const clockStep = (opts.clockStepSeconds || 60) * 1000;
    let state = emptyState(clockStart);
    let lastRaw = null;                 // the stored text this provider's state corresponds to
    let status = { state: 'ok', message: '' };

    const setStatus = (s, message) => { status = { state: s, message }; };
    const unavailable = (msg) => { setStatus('unavailable', msg); return coded('STORAGE_UNAVAILABLE', msg); };

    /* Bring memory in line with the stored key (no-op in memory mode). Throws a coded error when blocked/corrupt. */
    function sync() {
      if (!storage) return;
      let raw;
      try { raw = storage.getItem(key); } catch (e) { throw unavailable('Mock storage tidak dapat dibaca.'); }
      if (raw === lastRaw && status.state === 'ok') return;
      if (raw === null || raw === undefined) { state = emptyState(clockStart); lastRaw = null; setStatus('ok', ''); return; }
      let parsed, why;
      try { parsed = JSON.parse(raw); why = checkState(parsed); } catch (e) { why = 'bukan JSON'; }
      if (why) {
        setStatus('corrupt', 'Mock storage rusak atau tidak dikenal (' + why + '). Data tidak ditimpa; jalankan reset Commercial mock untuk memulihkan.');
        throw coded('STORAGE_CORRUPT', status.message);
      }
      state = parsed; lastRaw = raw; setStatus('ok', '');
    }
    const syncQuiet = () => { try { sync(); } catch (e) { /* status already records the problem */ } };
    syncQuiet(); // initial load: problems are reported through status(), never ignored

    const table = (s, entity) => (own(s.tables, entity) ? s.tables[entity] : put(s.tables, entity, {}));
    const read = (fn) => { sync(); return fn(); };

    /* Run fn against a draft copy; commit only if fn succeeds and (when persistent) the write succeeds. */
    function transaction(fn) {
      sync();
      const draft = clone(state);
      const tx = {
        nextId(prefix) { const n = (own(draft.seq, prefix) ? draft.seq[prefix] : 0) + 1; put(draft.seq, prefix, n); return `${prefix}-${pad(n, 6)}`; },
        now() { const v = fmtWita(draft.clock); draft.clock += clockStep; return v; },
        get(entity, id) { const t = table(draft, entity); return own(t, id) ? clone(t[id]) : undefined; },
        all(entity) { return Object.values(table(draft, entity)).map(clone); },
        insert(entity, id, row) {
          const t = table(draft, entity);
          if (own(t, id)) throw coded('PROVIDER_ERROR', 'ID sudah dipakai.');
          put(t, id, clone(row));
        },
        replace(entity, id, row, expectedVersion) {
          const t = table(draft, entity), cur = own(t, id) ? t[id] : undefined;
          if (!cur) throw coded('NOT_FOUND', 'Record tidak ditemukan.');
          if (cur.record_version !== expectedVersion) throw coded('VERSION_CONFLICT', 'Versi record berubah.', { currentVersion: cur.record_version });
          put(t, id, clone(row));
        },
        appendActivity(evt) { draft.activity.push(clone(evt)); },
        getIdem(k) { return own(draft.idem, k) ? clone(draft.idem[k]) : undefined; },
        putIdem(k, v) { put(draft.idem, k, clone(v)); }
      };
      const out = fn(tx);
      if (out && out.ok === false) return out; // rejected operation: nothing is committed (data, counters, clock, log)
      if (storage) {
        const raw = JSON.stringify(draft);
        let cur;
        try { cur = storage.getItem(key); } catch (e) { throw unavailable('Mock storage tidak dapat dibaca.'); }
        if (cur !== lastRaw) throw coded('STORAGE_CONFLICT', 'Mock storage diubah oleh sesi lain. Muat ulang lalu ulangi.');
        try { storage.setItem(key, raw); } catch (e) { throw coded('STORAGE_UNAVAILABLE', 'Mock storage tidak dapat ditulis (penuh atau diblokir). Tidak ada perubahan yang disimpan.'); }
        lastRaw = raw;
      }
      state = draft;
      return out;
    }

    /* Replace the whole state in one write (used for atomic fixture seeding and reset). Explicit, so it may
       overwrite a corrupt own key; it never touches other keys. Nothing changes if validation or the write fails. */
    function replaceState(next) {
      const why = checkState(next);
      if (why) throw coded('STORAGE_CORRUPT', 'State pengganti tidak valid (' + why + ').');
      const copy = clone(next);
      if (storage) {
        const raw = JSON.stringify(copy);
        try { storage.setItem(key, raw); } catch (e) { throw coded('STORAGE_UNAVAILABLE', 'Mock storage tidak dapat ditulis. State lama tetap dipakai.'); }
        lastRaw = raw;
      }
      state = copy; setStatus('ok', '');
    }

    return {
      name: 'MockCommercialProvider',
      kind: 'mock',
      network: false,
      storageKey: storage ? key : null,
      persistence: storage ? 'browser-storage (isolated key, best-effort single writer; not a database)' : 'memory',
      get loadWarning() { return status.state === 'ok' ? '' : status.message; },
      status() { return { ...status }; },
      transaction,
      get(entity, id) { return read(() => (own(state.tables, entity) && own(state.tables[entity], id) ? clone(state.tables[entity][id]) : undefined)); },
      all(entity) { return read(() => Object.values(own(state.tables, entity) ? state.tables[entity] : {}).map(clone)); },
      activity() { return read(() => clone(state.activity)); },
      getIdem(k) { return read(() => (own(state.idem, k) ? clone(state.idem[k]) : undefined)); },
      count(entity) { return read(() => Object.keys(own(state.tables, entity) ? state.tables[entity] : {}).length); },
      isEmpty() { return read(() => Object.values(state.tables).every(t => Object.keys(t).length === 0) && state.activity.length === 0); },
      clockPeek() { return read(() => fmtWita(state.clock)); },
      /* Clears this provider's state and removes only its own key. Throws STORAGE_UNAVAILABLE (state unchanged)
         when the key cannot be removed. */
      reset() {
        if (storage) {
          try { storage.removeItem(key); } catch (e) { throw coded('STORAGE_UNAVAILABLE', 'Reset gagal: mock storage tidak dapat dihapus. Data lama tetap ada.'); }
          let left;
          try { left = storage.getItem(key); } catch (e) { throw coded('STORAGE_UNAVAILABLE', 'Reset tidak dapat diverifikasi.'); }
          if (left !== null && left !== undefined) throw coded('STORAGE_UNAVAILABLE', 'Reset gagal: key mock masih ada.');
        }
        state = emptyState(clockStart); lastRaw = null; setStatus('ok', '');
      },
      replaceState,
      exportState() { return read(() => clone(state)); },
      snapshot() { syncQuiet(); return clone(state); }
    };
  }

  return { STORAGE_KEY, SCHEMA, createMockProvider, createMockClock, checkState };
});
