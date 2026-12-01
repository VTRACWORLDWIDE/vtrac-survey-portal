# SurveyOS P3B.2 Analytical Standardisation Plan

Status: implementation-ready scope for owner approval. This document narrows P3B.2 to questionnaire-driven analytical category standardisation. It does not implement application code, create or execute migrations, modify source responses, access production, deploy, merge, or push remotely.

Baseline: `feature/surveyos-p3b-data-quality`, architecture checkpoint `9c510c80c3105fec45b4baaf88a5c98624814bf3`. P3B.1 remains preserved.

## Objective and safety boundary

Enable analysts to inspect distinct values and frequencies by question, identify case/whitespace and likely spelling variants, suggest equivalent categories, confirm mappings, preview original versus standardised distributions, and use the selected analytical view consistently in charts, cross-tabs and CSV/XLSX exports.

Mappings are analytical overlays only. They never update `survey_responses.answers`, source text, numeric values, timestamps, GPS, audio or questionnaire submissions. Numeric/factual correction is explicitly out of scope.

## Reusable P3B.1 components

- Existing project, organisation and workspace scope checks and `rolePermissionsFor` middleware.
- Existing `survey_questions` metadata, question types/options and project-specific settings.
- Existing authorised response loaders, filters, pagination and export pipeline.
- Existing `dataQuality.js` normalisation logic for case/trim equivalence and distinct-value discovery.
- Existing analytics aggregation/chart builder and P3A original-versus-filtered data contracts.
- Existing audit-event conventions, source/approved view terminology, feature flags and rollback approach.
- Existing frontend enterprise shell, project data workspace, charts, tables, filter controls and CSV/XLSX download actions.

Do not reuse the legacy destructive response-edit endpoint for mapping operations.

## Minimum additional data model

Use two new tables and one optional additive response reference. Do not add individual correction proposal/review entities for this scope.

```text
analytical_mapping_sets(
  id UUID PRIMARY KEY,
  organisation_id BIGINT NOT NULL,
  workspace_id BIGINT NOT NULL,
  project_id BIGINT NOT NULL,
  questionnaire_version_id UUID NOT NULL,
  question_key TEXT NOT NULL,
  revision_no INT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft','published','superseded','reversed')),
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  published_at TIMESTAMPTZ,
  reversed_at TIMESTAMPTZ,
  reason TEXT,
  UNIQUE(project_id, questionnaire_version_id, question_key, revision_no)
)

analytical_category_mappings(
  id UUID PRIMARY KEY,
  mapping_set_id UUID NOT NULL REFERENCES analytical_mapping_sets(id) ON DELETE RESTRICT,
  source_value JSONB NOT NULL,
  source_normalized TEXT NOT NULL,
  standard_value JSONB NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('map','remove')),
  confirmation_status TEXT NOT NULL CHECK (confirmation_status IN ('suggested','confirmed','rejected')),
  confirmed_by TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(mapping_set_id, source_normalized)
)
```

`questionnaire_version_id` and `question_key` form the stable target identity. `survey_questions.id` is not used as a durable mapping target. If immutable questionnaire versions are not yet available for a project, mappings remain draft-only until an owner-approved version is selected; no current snapshot is silently assigned to historical responses.

Recommended indexes: mapping sets by `(project_id,questionnaire_version_id,question_key,status,revision_no DESC)`, mappings by `(mapping_set_id,source_normalized)`, and source analytics by `(project_id,submitted_at)` plus the existing answers GIN index. Add composite ownership FKs after owner-key indexes exist. Use additive, concurrently-created indexes where supported.

## Mapping resolution

1. Load only responses authorised for the organisation/workspace/project and selected questionnaire version.
2. For the selected question, preserve the raw JSON value and derive a display candidate only for string values or arrays of strings. Numbers, booleans, objects, dates and coordinates are not auto-standardised.
3. Calculate `source_normalized` using Unicode-aware trim plus case folding. Do not remove punctuation, translate, spell-correct, infer geography or merge semantically different values automatically.
4. Return distinct raw values, frequency, normalised group, candidate standard value and confidence/reason. A suggestion is never active until manually confirmed.
5. For `original` mode, aggregate raw values. For `standardised` mode, apply only the latest published mapping set for the exact project/version/question and only `confirmed` mappings. Unmapped values remain unchanged.
6. Treat missing property, JSON null, SQL NULL, empty string, zero, false and empty arrays as distinct states. `remove` is explicit and is not equivalent to missing or null.
7. Mapping precedence is exact source JSON identity, then exact `source_normalized` for confirmed string values. Conflicting mappings fail closed and return a configuration error.

The same resolved-value service must feed analytical cards, bar/donut/trend/cross-tab data and CSV/XLSX exports. Each result and export records `view_mode`, mapping-set id/revision and questionnaire version so figures are reproducible.

## Backend changes

Add read-only endpoints for distinct values/frequencies and mapping preview; add mutation endpoints for draft creation, manual confirmation, publish, supersede and reversal. Every route must enforce organisation/project scope and existing permission middleware.

Suggested routes:

| Route | Permission | Purpose |
|---|---|---|
| `GET /api/projects/:id/standardisation/questions/:questionKey/values` | analytics view | Distinct raw values, counts, normalised groups and suggestions; cursor pagination. |
| `POST /api/projects/:id/standardisation/mapping-sets` | standardisation manage | Create draft for exact questionnaire version/question; idempotency key. |
| `PUT /api/standardisation/mapping-sets/:id/mappings` | standardisation manage | Replace draft mapping manifest; validate types and conflicts. |
| `POST /api/standardisation/mapping-sets/:id/publish` | standardisation publish | Publish manually confirmed mappings; immutable revision. |
| `POST /api/standardisation/mapping-sets/:id/reverse` | standardisation reverse | Create auditable reversal/supersession; never delete history. |
| `GET /api/projects/:id/standardisation/preview` | analytics view | Original and standardised distributions with reconciliation totals. |

Invalid state transitions, stale revisions and duplicate active mapping sets return `409`. Payloads are bounded, cursor-paginated and idempotent. Mapping actions emit audit events containing actor, project, version, question, mapping-set revision, previous/new status and reason. No endpoint writes `survey_responses`.

## Frontend screens

Add a project-scoped **Standardisation** workspace using the existing enterprise shell:

1. **Question selector:** dynamic questionnaire fields, excluding numeric/factual/system fields unless explicitly marked categorical by the immutable question definition.
2. **Distinct values table:** raw value, frequency, percentage, normalised group, suggestion, confidence and confirmation status; search and frequency sort.
3. **Mapping review:** side-by-side source values and proposed standard value, editable standard label, confirm/reject, unmapped count and conflict warnings.
4. **Preview:** Original / Standardised segmented control, distribution totals, cross-tab preview and clear mapping-set/version badge.
5. **History:** published revisions, author, date, reason, supersede/reverse action and affected question. No individual-response correction queue is shown.

Responsive behaviour must support desktop, tablet and mobile layouts. Empty, permission, stale-revision, invalid-mapping, oversized-result and export-error states are explicit.

## Permissions and security

Use a new narrow permission family through the existing role mechanism: `standardisation.view`, `standardisation.manage`, `standardisation.publish`, `standardisation.reverse`, and `standardisation.export`.

Initial recommendation: QA may inspect/create/manage drafts; manager/supervisor may review and confirm; admin/platform superadmin may publish, reverse and export; designer may view questionnaire metadata but not publish mappings; vendor, client and auditor receive no new persistent standardisation access until question-level masking and raw-response restrictions are available. Existing unrelated permissions remain unchanged. Enterprise Preview entitlement remains independent of data permission.

The current model lacks question-level masking. Therefore the initial feature must be allowlisted to projects and non-sensitive questions, and distinct-values responses must not expose newly accessible raw fields to clients or vendors.

## Migration, rollout and rollback

Migration is additive only: create the two mapping tables, ownership FKs, checks, unique constraints and indexes; do not backfill historical mappings automatically. Establish the versioned migration history/advisory lock described in the P3B.2A plan before production migration. Existing runtime DDL remains compatibility-only during transition and is retired after baseline verification.

Roll out behind a disabled feature flag, then enable read-only distinct-value discovery, then draft/preview, then publish/reverse for one allowlisted project. Rollback disables standardised reads and mutation routes; original analytics, exports, public surveys, offline sync and newly submitted responses continue. Mapping records remain for audit and later re-enable. Never restore an old database backup over newer survey responses.

## Milestones and acceptance criteria

### B2-AN1: discovery and service contract

Implement the dynamic distinct-value API and independently verify counts against raw SQL on deterministic datasets containing case, whitespace, missing, null, empty, zero, false, arrays, numeric and invalid values. No source rows change.

### B2-AN2: mapping drafts and confirmation

Implement mapping-set draft editing, suggestions, manual confirm/reject, conflict prevention and audit events. Test two users editing the same revision, duplicate sources, cross-project references and unauthorised fields.

### B2-AN3: publish, revision and reversal

Publish immutable revisions, supersede/reverse them, and verify original/standardised totals reconcile. Test stale publish/reversal and repeated idempotency keys.

### B2-AN4: analytical integration and exports

Route charts, cross-tabs, CSV and XLSX through the same resolver. Verify raw totals, standardised totals, unmapped counts and export values against independent calculations for multiple survey types and questionnaire schemas.

### B2-AN5: acceptance

Run organisation/project isolation, sensitive-field, public survey, offline sync, legacy admin, browser responsive and rollback regression tests. Acceptance requires zero source-response mutations, reproducible mapping revision metadata, no cross-tenant results, and no mismatch between chart/table/API/export figures.

## Deferred architecture

Defer individual correction proposals, response overlays for arbitrary fields, multi-level approval workflows, persistent reviewer queues, correction batches/manifests, extensive governance, comprehensive historical questionnaire reconstruction, automatic factual/numeric correction, prospective automatic mappings and broad client/vendor correction access. Retain the broader P3B.2A architecture as future direction; do not add its unnecessary entities to this minimum implementation.

## Owner decisions required

1. Approve the two-table analytical mapping model and explicit original/standardised view modes.
2. Approve the initial internal role assignments and non-sensitive question allowlist.
3. Approve questionnaire-version handling for projects without immutable historical versions.
4. Approve configurable retention for mapping revisions and audit events.
5. Approve migration-runner cutover before any production schema change.
