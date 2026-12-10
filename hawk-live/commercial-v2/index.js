/* HAWK Commercial V2 · W1a — bootstrap for the Commercial mock data foundation. DATA DEMO / SIMULASI.
   createCommercialMock() wires: synthetic catalog + MockCommercialProvider (with its own WITA clock) + DAL.
   - Default persistence: memory only.
   - Browser storage only with { allowPersistence: true, storage } (isolated key 'hawk.commercial.v2.mock').
   - Fixtures are built in a separate in-memory provider first and then written in ONE step, so a fixture
     failure never leaves a half-seeded mock, and the same seed always gives the same IDs and timestamps.
   - init   → { ok, code?, message? }: result of loading/seeding (corrupt or blocked storage is reported, not hidden)
   - reset() → Promise<{ ok, code?, message? }>: clears only the Commercial mock and re-seeds it; on failure the
     previous state stays as it was.
   - status() → provider status ('ok' | 'corrupt' | 'unavailable').
   Options: { storage, allowPersistence, actor, seed } where seed is false (no fixtures), or a function(dal)
   that replaces the default synthetic seed (used by tests).
   Not loaded by any page in W1a; UI modules will use it from W1b onward. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./contracts.js'), require('./mock-provider.js'), require('./dal.js'), require('./fixtures.js'));
  else root.HCV2 = factory(root.HCV2_CONTRACTS, root.HCV2_PROVIDER, root.HCV2_DAL, root.HCV2_FIXTURES);
})(typeof self !== 'undefined' ? self : this, function (C, P, DAL, F) {
  'use strict';
  const OK = Object.freeze({ ok: true });
  const err = (code, message) => ({ ok: false, code, message, retryable: !!(C.ERROR_CODES[code] && C.ERROR_CODES[code].retryable) });

  async function createCommercialMock(opts = {}) {
    const provider = P.createMockProvider({ storage: opts.storage, allowPersistence: opts.allowPersistence === true, clockStart: F.CLOCK_START });
    const seedFn = opts.seed === false ? null : (typeof opts.seed === 'function' ? opts.seed : F.seed);
    const build = () => DAL.createCommercialDAL({ provider, catalog: F.CATALOG, actor: opts.actor });
    let dal = build();

    /* Seed into a throw-away memory provider; return its full state, or an error envelope. */
    async function buildSeedState() {
      const tmp = P.createMockProvider({ clockStart: F.CLOCK_START });
      try {
        await seedFn(DAL.createCommercialDAL({ provider: tmp, catalog: F.CATALOG }));
      } catch (e) {
        return err('FIXTURE_INIT_FAILED', 'Fixture sintetis gagal dibuat: ' + (e && e.message ? e.message : String(e)));
      }
      return { ok: true, state: tmp.exportState() };
    }

    async function load() {
      const st = provider.status();
      if (st.state !== 'ok') return err(st.state === 'corrupt' ? 'STORAGE_CORRUPT' : 'STORAGE_UNAVAILABLE', st.message);
      let empty;
      try { empty = provider.isEmpty(); } catch (e) { return err(e.code || 'PROVIDER_ERROR', e.message); }
      if (!seedFn || !empty) return OK;
      const s = await buildSeedState();
      if (!s.ok) return s;
      try {
        if (!provider.isEmpty()) return OK;           // another session seeded meanwhile: keep its data
        provider.replaceState(s.state);
      } catch (e) { return err(e.code || 'PROVIDER_ERROR', e.message); }
      return OK;
    }

    const init = await load();

    return {
      get dal() { return dal; },
      provider,
      catalog: F.CATALOG,
      period: F.MOCK_PERIOD,
      init,
      status() { return provider.status(); },
      async reset() {
        if (seedFn) {
          const s = await buildSeedState();           // nothing has changed yet if this fails
          if (!s.ok) return s;
          try { provider.replaceState(s.state); }     // one write; old state kept if it fails
          catch (e) { return err(e.code || 'PROVIDER_ERROR', e.message); }
        } else {
          try { provider.reset(); }
          catch (e) { return err(e.code || 'PROVIDER_ERROR', e.message); }
        }
        dal = build();
        return OK;
      }
    };
  }

  return { CONTRACT_VERSION: C.CONTRACT_VERSION, BEHAVIOR_VERSION: C.BEHAVIOR_VERSION, CONTRACTS: C, createCommercialMock, createCommercialDAL: DAL.createCommercialDAL, createMockProvider: P.createMockProvider, createMockClock: P.createMockClock, STORAGE_KEY: P.STORAGE_KEY, FIXTURES: F };
});
