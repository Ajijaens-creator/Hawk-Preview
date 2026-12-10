/* HAWK Commercial V2 · W1a — deterministic SYNTHETIC fixtures. DATA DEMO / SIMULASI.
   Everything here is invented for testing the data foundation:
   - people are role placeholders ("Sintetis …"), not real staff
   - brands, campaigns, metrics and sources are generic placeholders
   - numbers are made up and do not come from any company report
   Mock period: October 2026 (WITA). The seed always produces the same IDs and values.
   Fixtures are written through the DAL itself, so they pass the same validation as user input. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HCV2_FIXTURES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MOCK_PERIOD = { start: '2026-10-01', end: '2026-10-31', label: 'Oktober 2026 (mock sintetis, WITA)' };
  const CLOCK_START = '2026-10-01T09:00:00+08:00';

  const CATALOG = Object.freeze({
    team: [
      { id: 'TEAM-SYN-DG', name: 'Digital Growth' }, { id: 'TEAM-SYN-SM', name: 'Social Media' },
      { id: 'TEAM-SYN-CC', name: 'Content Creator' }, { id: 'TEAM-SYN-BR', name: 'Branding' },
      { id: 'TEAM-SYN-B2B', name: 'Sales B2B' }, { id: 'TEAM-SYN-MGR', name: 'Commercial Management' }
    ],
    member: [
      { id: 'MBR-SYN-01', name: 'Sintetis Digital Growth 1', team: 'TEAM-SYN-DG' },
      { id: 'MBR-SYN-02', name: 'Sintetis Digital Growth 2', team: 'TEAM-SYN-DG' },
      { id: 'MBR-SYN-03', name: 'Sintetis Social Media 1', team: 'TEAM-SYN-SM' },
      { id: 'MBR-SYN-04', name: 'Sintetis Content Creator 1', team: 'TEAM-SYN-CC' },
      { id: 'MBR-SYN-05', name: 'Sintetis Content Creator 2', team: 'TEAM-SYN-CC' },
      { id: 'MBR-SYN-06', name: 'Sintetis Branding 1', team: 'TEAM-SYN-BR' },
      { id: 'MBR-SYN-07', name: 'Sintetis Sales B2B 1', team: 'TEAM-SYN-B2B' },
      { id: 'MBR-SYN-08', name: 'Sintetis Manager', team: 'TEAM-SYN-MGR' },
      { id: 'MBR-SYN-09', name: 'Sintetis Peminta Divisi Lain', team: null }
    ],
    brand: [{ id: 'BRD-SYN-A', name: 'Brand Sintetis A' }, { id: 'BRD-SYN-B', name: 'Brand Sintetis B' }],
    campaign: [{ id: 'CMP-SYN-01', name: 'Campaign Sintetis Oktober' }],
    workType: [
      { id: 'WT-ROUTINE', name: 'Routine Task' }, { id: 'WT-DESIGN', name: 'Design Output' },
      { id: 'WT-VIDEO', name: 'Video Output' }, { id: 'WT-PHOTO', name: 'Photo Output' }, { id: 'WT-REPORT', name: 'Report' }
    ],
    metric: [
      { id: 'MET-SYN-REACH', name: 'Reach (sintetis)', unit: 'count' },
      { id: 'MET-SYN-ENG', name: 'Engagement (sintetis)', unit: 'count' },
      { id: 'MET-SYN-SPEND', name: 'Ads Spend (sintetis)', unit: 'idr' }
    ],
    source: [{ id: 'SRC-SYN-MANUAL', name: 'Input manual (mock)' }, { id: 'SRC-SYN-IMPORT', name: 'Import snapshot (mock)' }]
  });

  /* Writes the seed through the DAL; stops at the first rejection so a broken fixture is visible. */
  async function seed(dal) {
    const ids = {};
    const mk = async (key, entity, data, actor = 'MBR-SYN-08') => {
      const r = await dal.create(entity, data, { idempotencyKey: 'seed:' + key, actor });
      if (!r.ok) throw new Error(`Fixture ${key} ditolak: ${r.code} ${JSON.stringify(r.fieldErrors)}`);
      ids[key] = r.data[Object.keys(r.data)[0]];
      return r.data;
    };
    const up = async (key, entity, patch, actor = 'MBR-SYN-08') => {
      const cur = await dal.get(entity, ids[key]);
      const r = await dal.update(entity, ids[key], patch, { expectedVersion: cur.data.record_version, idempotencyKey: 'seed-up:' + key, actor });
      if (!r.ok) throw new Error(`Fixture update ${key} ditolak: ${r.code} ${JSON.stringify(r.fieldErrors)}`);
    };
    const due = (d) => `2026-10-${d}T17:00:00+08:00`;

    await mk('w1', 'WorkItem', { title: 'Desain Poster Promo Sintetis', work_type: 'WT-DESIGN', team_ref: 'TEAM-SYN-BR', assignee_ref: 'MBR-SYN-06', brief: 'Poster A3 untuk promo sintetis.', expected_output: 'File desain final', status: 'In Review', priority: 'High', due_at: due('10'), brand_outlet_ref: 'BRD-SYN-A', campaign_ref: 'CMP-SYN-01', estimate_hours: 6 });
    await mk('w2', 'WorkItem', { title: 'Video Pendek Treatment Sintetis', work_type: 'WT-VIDEO', team_ref: 'TEAM-SYN-CC', assignee_ref: 'MBR-SYN-04', brief: 'Video portrait 30 detik.', expected_output: 'Video final portrait', status: 'In Progress', priority: 'Normal', due_at: due('15'), brand_outlet_ref: 'BRD-SYN-B', estimate_hours: null });
    await mk('w3', 'WorkItem', { title: 'Rekap Mingguan Sintetis', work_type: 'WT-REPORT', team_ref: 'TEAM-SYN-DG', status: 'Backlog', priority: 'Low', estimate_hours: 0 });
    await mk('r1', 'Request', { requester_ref: 'MBR-SYN-09', request_detail: 'Permintaan foto produk sintetis untuk katalog.', requested_due_at: due('20'), request_state: 'pending' });
    await mk('w4', 'WorkItem', { title: 'Foto Produk Sintetis', work_type: 'WT-PHOTO', team_ref: 'TEAM-SYN-CC', request_ref: ids.r1, requester_ref: 'MBR-SYN-09', assignee_ref: 'MBR-SYN-05', brief: 'Foto 10 produk, latar putih.', expected_output: '10 foto final', status: 'To Do', priority: 'Normal', due_at: due('20') });
    await up('r1', 'Request', { request_state: 'accepted', work_ref: ids.w4 });
    await mk('r2', 'Request', { requester_ref: 'MBR-SYN-09', request_detail: 'Permintaan banner sintetis di luar scope.', request_state: 'declined', decision_note: 'Di luar scope bulan ini (contoh sintetis).' });
    await mk('k1', 'ChecklistItem', { work_ref: ids.w1, label: 'Draft layout', required_for_done: true, assignee_ref: 'MBR-SYN-06', completed_at: '2026-10-05T11:00:00+08:00' });
    await mk('k2', 'ChecklistItem', { work_ref: ids.w1, label: 'Review Manager', required_for_done: true });
    await mk('c1', 'Contribution', { work_ref: ids.w2, member_ref: 'MBR-SYN-05', role_in_work: 'Editor' });
    await mk('a1', 'Asset', { title: 'Poster Promo Sintetis', asset_type: 'design', brand_ref: 'BRD-SYN-A', origin_work_ref: ids.w1 });
    await mk('v1', 'AssetVersion', { asset_ref: ids.a1, version_label: 'v1', file_reference: 'mock://asset/poster-sintetis/v1', submitted_by: 'MBR-SYN-06' });
    await mk('p1', 'Approval', { subject_version_ref: ids.v1, work_ref: ids.w1, approver_ref: 'MBR-SYN-08', decision: 'revision_requested', comment: 'Perbesar judul (contoh sintetis).' });
    await mk('v2', 'AssetVersion', { asset_ref: ids.a1, version_label: 'v2', file_reference: 'mock://asset/poster-sintetis/v2', submitted_by: 'MBR-SYN-06' });
    await mk('p2', 'Approval', { subject_version_ref: ids.v2, work_ref: ids.w1, approver_ref: 'MBR-SYN-08', decision: 'approved' });
    await mk('d1', 'Delivery', { work_ref: ids.w1, asset_version_ref: ids.v2, recipient_or_location: 'Outlet Sintetis A · papan informasi', delivered_at: '2026-10-12T10:00:00+08:00', evidence_ref: 'mock://evidence/d1' });
    const obs = { unit: 'count', period_start: '2026-10-01', period_end: '2026-10-31', grain: 'month', source_ref: 'SRC-SYN-MANUAL', cutoff_at: '2026-11-01T08:00:00+08:00' };
    await mk('m1', 'MetricObservation', { ...obs, metric_ref: 'MET-SYN-REACH', scope_ref: 'platform:instagram|brand:BRD-SYN-A', value: 12500, validation_state: 'provisional' });
    await mk('m2', 'MetricObservation', { ...obs, metric_ref: 'MET-SYN-ENG', scope_ref: 'platform:instagram|brand:BRD-SYN-A', value: 0, validation_state: 'final' });
    await mk('m3', 'MetricObservation', { ...obs, metric_ref: 'MET-SYN-REACH', scope_ref: 'platform:tiktok|brand:BRD-SYN-A', value: null, validation_state: 'missing' });
    return ids;
  }

  return { MOCK_PERIOD, CLOCK_START, CATALOG, seed };
});
