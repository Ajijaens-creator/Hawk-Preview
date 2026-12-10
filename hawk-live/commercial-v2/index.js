/* HAWK Commercial V2 · W1a — bootstrap for the Commercial mock data foundation. DATA DEMO / SIMULASI.
   createCommercialMock() wires: synthetic catalog + deterministic WITA clock + MockCommercialProvider + DAL.
   - Default persistence: memory only.
   - Browser storage only with { allowPersistence: true, storage } (isolated key 'hawk.commercial.v2.mock').
   - reset() clears only the Commercial mock (memory + its own key) and re-seeds the same synthetic fixtures,
     so IDs and timestamps after a reset are identical to a fresh start.
   Not loaded by any page in W1a; UI modules will use it from W1b onward. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./contracts.js'), require('./mock-provider.js'), require('./dal.js'), require('./fixtures.js'));
  else root.HCV2 = factory(root.HCV2_CONTRACTS, root.HCV2_PROVIDER, root.HCV2_DAL, root.HCV2_FIXTURES);
})(typeof self !== 'undefined' ? self : this, function (C, P, DAL, F) {
  'use strict';

  async function createCommercialMock(opts = {}) {
    const provider = P.createMockProvider({ storage: opts.storage, allowPersistence: opts.allowPersistence === true });
    const build = () => DAL.createCommercialDAL({ provider, clock: P.createMockClock({ start: F.CLOCK_START }), catalog: F.CATALOG, actor: opts.actor });
    let dal = build();
    if (opts.seed !== false && provider.count('WorkItem') === 0) await F.seed(dal);
    return {
      get dal() { return dal; },
      provider,
      catalog: F.CATALOG,
      period: F.MOCK_PERIOD,
      async reset() {
        provider.reset();
        dal = build();
        if (opts.seed !== false) await F.seed(dal);
        return dal;
      }
    };
  }

  return { CONTRACT_VERSION: C.CONTRACT_VERSION, CONTRACTS: C, createCommercialMock, createCommercialDAL: DAL.createCommercialDAL, createMockProvider: P.createMockProvider, createMockClock: P.createMockClock, FIXTURES: F };
});
