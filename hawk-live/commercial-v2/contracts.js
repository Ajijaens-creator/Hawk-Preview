/* HAWK Commercial V2 · W1a Mock Data Foundation — versioned logical data contracts.
   DATA DEMO / SIMULASI. Logical contracts only: NOT a database schema, NOT an existing HAWK API.
   The real adapter (database/API) is the responsibility of the authorized integrators; this file
   only describes what the application layer expects so a provider can be swapped without
   redesigning the application logic.

   Field rules
   - type: 'id' | 'text' | 'enum' | 'ref' | 'datetime' | 'date' | 'decimal' | 'boolean'
   - required: true | false | function(record) -> boolean (conditional)
   - ref: 'entity:<Name>' (record inside this contract) or 'catalog:<kind>' (reference catalog)
   - nullable: value may be null (null = missing, never coerced to 0). Every optional field accepts null
     as "missing"; an omitted field is stored as null on create and left unchanged on update.
     Empty / whitespace-only strings and undefined values are rejected for every type (send null instead).
   - immutable: cannot change after create
   Entity rules
   - prefix: stable identifier prefix (C2x-000001); the provider never reuses an ID
   - unique: [{ fields, sparse }]; a second record with the same values is rejected (DUPLICATE).
     sparse: the rule is skipped while any of its fields is empty (e.g. an optional link).
   - validate(record): extra cross-field checks, returns { field: message } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HCV2_CONTRACTS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CONTRACT_VERSION = '0.1.0';
  /* Behavior revision of the same data contract. 0.1.1 = W1a hardening: no change to entities or fields;
     stricter validation (unknown fields, empty strings, undefined), idempotency replays the original
     response and is scoped to one operation/target, storage/clock consistency. See contracts doc. */
  const BEHAVIOR_VERSION = '0.1.1';

  const WORK_STATUS = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Revision', 'Done'];
  const PRIORITY = ['Low', 'Normal', 'High', 'Urgent'];
  const ARCHIVE_STATE = ['active', 'archived', 'cancelled'];
  const REQUEST_STATE = ['pending', 'accepted', 'declined'];
  const ASSET_TYPE = ['raw', 'footage', 'final', 'design', 'template'];
  const DECISION = ['approved', 'revision_requested'];
  const GRAIN = ['day', 'week', 'month', 'race', 'snapshot'];
  const UNIT = ['count', 'idr', 'percent', 'ratio', 'seconds'];
  const VALIDATION_STATE = ['provisional', 'final', 'estimated', 'missing'];

  const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
  const pastBacklog = (r) => r.status && r.status !== 'Backlog';

  const ENTITIES = {
    WorkItem: {
      prefix: 'C2W', idField: 'work_id', owner: 'Commercial',
      fields: {
        work_id: { type: 'id' },
        title: { type: 'text', required: true, maxLength: 160 },
        work_type: { type: 'ref', required: true, ref: 'catalog:workType' },
        team_ref: { type: 'ref', required: true, ref: 'catalog:team' },
        requester_ref: { type: 'ref', required: (r) => !isBlank(r.request_ref), ref: 'catalog:member' },
        request_ref: { type: 'ref', required: false, ref: 'entity:Request', immutable: true },
        assignee_ref: { type: 'ref', required: pastBacklog, ref: 'catalog:member' },
        brief: { type: 'text', required: pastBacklog },
        expected_output: { type: 'text', required: pastBacklog },
        status: { type: 'enum', required: true, values: WORK_STATUS },
        priority: { type: 'enum', required: true, values: PRIORITY },
        due_at: { type: 'datetime', required: pastBacklog },
        brand_outlet_ref: { type: 'ref', required: false, ref: 'catalog:brand' },
        campaign_ref: { type: 'ref', required: false, ref: 'catalog:campaign' },
        blocked_reason: { type: 'text', required: false },
        completed_at: { type: 'datetime', required: (r) => r.status === 'Done' },
        archive_state: { type: 'enum', required: false, values: ARCHIVE_STATE },
        estimate_hours: { type: 'decimal', required: false, nullable: true, min: 0 }
      },
      unique: [{ fields: ['request_ref'], sparse: true }]
    },
    Request: {
      prefix: 'C2R', idField: 'request_id', owner: 'Commercial',
      fields: {
        request_id: { type: 'id' },
        requester_ref: { type: 'ref', required: true, ref: 'catalog:member', immutable: true },
        request_detail: { type: 'text', required: true },
        requested_due_at: { type: 'datetime', required: false },
        work_ref: { type: 'ref', required: (r) => r.request_state === 'accepted', ref: 'entity:WorkItem' },
        request_state: { type: 'enum', required: true, values: REQUEST_STATE },
        decision_note: { type: 'text', required: (r) => r.request_state === 'declined' }
      },
      unique: [{ fields: ['work_ref'], sparse: true }]
    },
    ChecklistItem: {
      prefix: 'C2K', idField: 'item_id', owner: 'Commercial',
      fields: {
        item_id: { type: 'id' },
        work_ref: { type: 'ref', required: true, ref: 'entity:WorkItem', immutable: true },
        label: { type: 'text', required: true },
        assignee_ref: { type: 'ref', required: false, ref: 'catalog:member' },
        required_for_done: { type: 'boolean', required: true },
        completed_at: { type: 'datetime', required: false }
      },
      unique: [{ fields: ['work_ref', 'label'] }]
    },
    Contribution: {
      prefix: 'C2C', idField: 'contribution_id', owner: 'Commercial',
      fields: {
        contribution_id: { type: 'id' },
        work_ref: { type: 'ref', required: true, ref: 'entity:WorkItem', immutable: true },
        member_ref: { type: 'ref', required: true, ref: 'catalog:member', immutable: true },
        role_in_work: { type: 'text', required: true },
        output_ref: { type: 'text', required: false }
      },
      unique: [{ fields: ['work_ref', 'member_ref', 'role_in_work'] }]
    },
    Asset: {
      prefix: 'C2A', idField: 'asset_id', owner: 'Commercial / approved storage owner',
      fields: {
        asset_id: { type: 'id' },
        title: { type: 'text', required: true },
        asset_type: { type: 'enum', required: true, values: ASSET_TYPE },
        brand_ref: { type: 'ref', required: false, ref: 'catalog:brand' },
        origin_work_ref: { type: 'ref', required: false, ref: 'entity:WorkItem' }
      },
      unique: []
    },
    AssetVersion: {
      prefix: 'C2V', idField: 'version_id', owner: 'Commercial / approved storage owner',
      fields: {
        version_id: { type: 'id' },
        asset_ref: { type: 'ref', required: true, ref: 'entity:Asset', immutable: true },
        version_label: { type: 'text', required: true, immutable: true },
        file_reference: { type: 'text', required: true, pattern: /^mock:\/\//, patternHint: 'mock://… (no real upload in mock)' },
        submitted_by: { type: 'ref', required: false, ref: 'catalog:member' }
      },
      unique: [{ fields: ['asset_ref', 'version_label'] }]
    },
    Approval: {
      prefix: 'C2P', idField: 'approval_id', owner: 'Commercial Manager (simulated)',
      fields: {
        approval_id: { type: 'id' },
        subject_version_ref: { type: 'ref', required: true, ref: 'entity:AssetVersion', immutable: true },
        work_ref: { type: 'ref', required: true, ref: 'entity:WorkItem', immutable: true },
        approver_ref: { type: 'ref', required: true, ref: 'catalog:member', immutable: true },
        decision: { type: 'enum', required: true, values: DECISION, immutable: true },
        comment: { type: 'text', required: (r) => r.decision === 'revision_requested' }
      },
      unique: [{ fields: ['subject_version_ref'] }]
    },
    Delivery: {
      prefix: 'C2D', idField: 'delivery_id', owner: 'Commercial',
      fields: {
        delivery_id: { type: 'id' },
        work_ref: { type: 'ref', required: true, ref: 'entity:WorkItem', immutable: true },
        asset_version_ref: { type: 'ref', required: false, ref: 'entity:AssetVersion' },
        recipient_or_location: { type: 'text', required: true },
        delivered_at: { type: 'datetime', required: false },
        evidence_ref: { type: 'text', required: false }
      },
      unique: [{ fields: ['work_ref', 'asset_version_ref', 'recipient_or_location'] }]
    },
    MetricObservation: {
      prefix: 'C2M', idField: 'observation_id', owner: 'Platform / manual / Finance (per metric)',
      fields: {
        observation_id: { type: 'id' },
        metric_ref: { type: 'ref', required: true, ref: 'catalog:metric', immutable: true },
        value: { type: 'decimal', required: false, nullable: true },
        unit: { type: 'enum', required: true, values: UNIT },
        period_start: { type: 'date', required: true, immutable: true },
        period_end: { type: 'date', required: true, immutable: true },
        grain: { type: 'enum', required: true, values: GRAIN, immutable: true },
        scope_ref: { type: 'text', required: true, immutable: true },
        source_ref: { type: 'ref', required: true, ref: 'catalog:source', immutable: true },
        cutoff_at: { type: 'datetime', required: true },
        validation_state: { type: 'enum', required: true, values: VALIDATION_STATE },
        snapshot_ref: { type: 'text', required: false },
        revision_ref: { type: 'ref', required: false, ref: 'entity:MetricObservation', immutable: true },
        formula_version: { type: 'text', required: false }
      },
      unique: [{ fields: ['metric_ref', 'period_start', 'period_end', 'grain', 'scope_ref', 'source_ref', 'revision_ref'] }],
      validate(r) {
        const e = {};
        if (r.period_start && r.period_end && r.period_start > r.period_end) e.period_end = 'Akhir periode harus sama atau setelah awal periode.';
        const missing = r.value === null || r.value === undefined;
        if (missing && r.validation_state !== 'missing') e.value = 'Nilai kosong hanya boleh dengan validation_state "missing" (missing ≠ 0).';
        if (!missing && r.validation_state === 'missing') e.validation_state = 'validation_state "missing" tidak boleh punya nilai; isi 0 hanya bila memang nol.';
        return e;
      }
    }
  };

  /* Audit trail written by the data layer on every successful create/update (read-only for callers). */
  const ACTIVITY = { prefix: 'C2L', idField: 'event_id', fields: ['event_id', 'object_ref', 'entity', 'actor_ref', 'action', 'old_new', 'reason', 'occurred_at', 'record_version'] };

  const ERROR_CODES = {
    UNKNOWN_ENTITY: { retryable: false },
    VALIDATION_FAILED: { retryable: false },
    REFERENCE_NOT_FOUND: { retryable: false },
    DUPLICATE: { retryable: false },
    NOT_FOUND: { retryable: false },
    VERSION_CONFLICT: { retryable: false },
    IMMUTABLE_FIELD: { retryable: false },
    IDEMPOTENCY_MISMATCH: { retryable: false },
    STORAGE_UNAVAILABLE: { retryable: true },
    STORAGE_CONFLICT: { retryable: true },
    STORAGE_CORRUPT: { retryable: false },
    FIXTURE_INIT_FAILED: { retryable: false },
    PROVIDER_ERROR: { retryable: true }
  };

  return Object.freeze({ CONTRACT_VERSION, BEHAVIOR_VERSION, ENTITIES, ACTIVITY, ERROR_CODES, ENUMS: { WORK_STATUS, PRIORITY, ARCHIVE_STATE, REQUEST_STATE, ASSET_TYPE, DECISION, GRAIN, UNIT, VALIDATION_STATE }, isBlank });
});
