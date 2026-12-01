# SurveyOS P3B.2A Owner Architecture Approval Package

Status: architecture design only. No P3B.2 application code, migration, production access, deployment, merge, or remote push was performed.

Baseline: branch `feature/surveyos-p3b-data-quality`, P3B.1 freeze `a3c8455e7c862f273a783e1dd788f3d58029f5d0`.

## Executive decision

Approve an additive, feature-flagged correction architecture. Original `survey_responses` rows remain the source record. Corrections are proposals and, after maker-checker approval, immutable overlays selected explicitly by analytics/export readers. Never update a source answer as part of correction approval. Existing legacy admin edits remain a separately controlled compatibility path until retired.

## Current facts verified in source

`backend/src/server.js` creates the schema at runtime with `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`; there is no migration directory. The core tables are `survey_organisations`, `survey_workspaces`, `survey_projects`, `survey_questions`, `survey_responses`, `response_audit_logs`, `response_quality_findings`, `response_clear_backups`, `staff_accounts`, `client_accounts`, and `client_project_access`.

`survey_projects`: `id BIGSERIAL PK`, `name`, unique `slug`, `description`, `locations TEXT[]`, `settings JSONB`, `is_active`, timestamps, plus organisation/workspace columns added at runtime. `survey_questions`: `id BIGSERIAL PK`, `project_id FK ... ON DELETE CASCADE`, `question_key`, `label`, `type`, `options JSONB`, `required`, `sort_order`, `created_at`, unique `(project_id, question_key)`. There is no immutable questionnaire version or published snapshot.

`survey_responses`: `id BIGSERIAL PK`, `project_id FK`, required `enumerator_name` and `location`, optional respondent/household fields, `answers JSONB`, GPS/audio fields, survey start/end/duration, quality score/status, unique nullable `client_submission_id`, and `submitted_at`/`created_at`. Indexes cover organisation, project, submitted time, enumerator, location, answers GIN, quality, and client submission uniqueness.

Public `POST /api/responses` validates the current loaded project and inserts one response. Offline sync reuses `clientSubmissionId`; the conflict clause is idempotent and does not replace an existing response. `PUT /api/responses/:id` is admin-only, locks the row, updates the canonical response, recalculates current findings, and writes a before/after JSON snapshot to `response_audit_logs`. It is not an immutable correction workflow. Clear-data creates a JSON backup in `response_clear_backups`, deletes rows, and supports one restore within the seven-day expiry; this is an operational cleanup feature, not a durable response lineage model.

Current validation in `backend/src/dataQuality.js` is in-memory and request-scoped. Rules are supplied/configured as JSON and findings are optionally materialised into the current response finding table by edit flow. No persisted rule versions or validation execution history exists.

## Proposed entity model

All new entities carry `organisation_id`, `workspace_id`, and `project_id` where applicable. Proposed tables are: `questionnaire_versions`, `quality_rules`, `quality_rule_versions`, `quality_executions`, `quality_findings_v2`, `correction_batches`, `correction_proposals`, `correction_reviews`, `response_value_overlays`, `category_mappings`, and `quality_audit_events`. The suffix on findings avoids accidental compatibility ambiguity with the existing table.

Key columns and constraints:

| Entity | Required columns and invariants |
|---|---|
| questionnaire_versions | `id BIGSERIAL PK`; project/org/workspace FKs; `version_no INT`; `status draft/published/retired`; `schema_snapshot JSONB NOT NULL`; `content_hash TEXT`; unique `(project_id,version_no)`; only one published version enforced by partial unique index. |
| quality_rules | `id UUID PK`; project/questionnaire-version FKs; `rule_key`; `created_by`; `created_at`; unique `(project_id,rule_key)`. |
| quality_rule_versions | `id UUID PK`; rule FK; `version_no`; `definition JSONB`; `severity`; `enabled`; `valid_from/to`; unique `(rule_id,version_no)`. |
| quality_executions | `id UUID PK`; project/version FK; requested actor; status; filter JSONB; rule-set hash; started/finished timestamps; counters; error text; unique idempotency key per project. |
| quality_findings_v2 | `id UUID PK`; execution/response/question/rule-version FKs; category/severity; observed/expected JSONB; finding fingerprint; status; unique `(execution_id,fingerprint)`. |
| correction_batches | `id UUID PK`; project; creator; status; proposal count; created/submitted/closed timestamps; idempotency key. |
| correction_proposals | `id UUID PK`; batch; response; questionnaire version; question key nullable for row-level correction; proposed value JSONB; source hash; reason; status; proposer; timestamps; unique active `(response_id,question_id)` where status is open/submitted/approved/pending_clarification. |
| correction_reviews | `id UUID PK`; proposal; reviewer; decision; comment; reviewed_at; unique `(proposal_id,reviewer,decision_sequence)`. |
| response_value_overlays | `id UUID PK`; proposal/review FKs; response/question; value JSONB; effective/reversed timestamps; unique active overlay per response/question. |
| category_mappings | `id UUID PK`; project/question/version; source value; canonical value; status; proposer/reviewer; effective/reversed timestamps; unique source-to-version. |
| quality_audit_events | `id BIGSERIAL PK`; org/workspace/project; actor; event type; target type/id; correlation/execution id; previous/new state JSONB; reason; created_at; immutable application role. |

Use `CHECK` constraints for state enums, JSON shape validation at API boundary, `NOT NULL` for ownership and actor fields, and `ON DELETE RESTRICT` for historical rule/version/proposal references. Do not cascade-delete response lineage.

## Effective value resolution

Default reads return source values. A validated analytical/export request may set `overlay_mode=approved`; the resolver first checks whether an active overlay exists, then applies its explicit `replace` or `remove` operation, otherwise returns the source state. Missing field, JSON null, SQL NULL, empty string, zero, false and empty array are distinct. No truthiness or COALESCE fallback is used. The mode is explicit and logged, and the value is validated against the applicable immutable question definition. Reversal closes the active revision and creates an audit event; it never deletes the proposal or rewrites the source row.

## Lifecycle and concurrency

Rule: draft -> published -> retired. Execution: queued -> running -> succeeded/partial/failed/cancelled. Proposal: draft -> submitted -> under_review -> approved/rejected/pending_clarification -> applied/reversed. A proposer cannot approve their own proposal. `SELECT ... FOR UPDATE` on proposal and response/version identity, an active-proposal partial unique index, source hash comparison, and idempotency keys prevent duplicate or stale approvals. If the source hash changes after proposal creation, mark conflict and require a new proposal or explicit reviewer resolution. Bulk actions create one batch and individual auditable proposal/review decisions.

## Permissions and security decision

Map to existing roles (`platform_superadmin`, `admin`, `manager`, `supervisor`, `designer`, `qa`, `vendor`, `auditor`, `client`) through the current `rolePermissionsFor` mechanism. Recommended minimums: QA/manager may view and execute rules; QA may create/submit; supervisor/manager may review; admin/platform superadmin may approve, bulk approve, reverse, and export; auditor may view audit and approved exports; client has only project-scoped approved analytics/export. Designer manages questionnaire/rule drafts but cannot approve corrections. Vendor is project-scoped and cannot approve. Enterprise Preview entitlement remains separate from data permissions.

This is a proposal, not current capability. The current model does not provide separate question-level permissions or raw-response masking roles; these are unresolved prerequisites for sensitive-field correction and client exports. Owner approval is required before exposing correction APIs to those roles.

## Migration and rollout decision

Use ordered additive migrations: questionnaire snapshots; rules/rule versions; executions/findings; batches/proposals/reviews; overlays/mappings; audit/indexes; then feature flags. Create large indexes concurrently outside a long transaction. Backfill only metadata/snapshots where deterministically available; do not infer historical questionnaire versions or rewrite source responses. Runtime schema initialisation must be stopped as the future migration authority after the migration baseline is established.

Roll out in an isolated database first, then feature-disabled application, restricted project pilot, read-only findings, proposal creation, maker-checker approval, and finally overlay reads. Rollback disables overlay reads and correction routes; it does not delete correction records and never restores an old full database backup over newer survey submissions. Dropping new tables is a separate, approved retention activity.

## Capacity assumptions and prerequisites

Design target: 100,000 responses/project, multiple active projects, large findings and exports. Use response/project/time indexes, bounded executions, cursor pagination, chunked writes, asynchronous exports, and retention policies for findings/audit. An illustrative upper-bound planning assumption of 1 KB source JSON plus 2 KB lineage/audit per response is roughly 300 MB per 100,000 responses before indexes and media; actual audio can dominate and must be measured separately. This is not a production capacity claim. Before deployment, measure real database size, WAL, IOPS, connection pool, export duration, concurrent field submissions, and backup/restore time.

## Owner decisions required

1. Approve immutable overlays as the only P3B.2 correction representation.
2. Approve questionnaire snapshot/version policy for existing projects without historical versions.
3. Approve maker-checker role assignments and sensitive-field masking scope.
4. Approve retention durations for findings, proposals, overlays, and audit events.
5. Approve asynchronous export limits and infrastructure capacity measurements before production rollout.

## Evidence and boundaries

This package is based on source inspection only. No production database/infrastructure was accessed, no migration SQL was executed, and no application functionality was implemented. Full supporting detail is in the companion P3B2A documents in `docs/`.

## Amendment-resolution matrix

| Amendment | Previous issue | Revised decision | Affected surface | Remaining limitation / owner decision |
|---|---|---|---|---|
| Original preservation | PUT/clear-delete could obscure baseline | Add source evidence/hash at intake; legacy rows remain unknown or audit-recoverable | response evidence, intake, clear/restore | Approve legacy edit/delete restrictions |
| Questionnaire identity | Mutable questions lack historical meaning | New responses reference immutable published versions; unknown legacy versions stay unknown | versions and response intake | Block unprovable corrections |
| Proposal uniqueness | Historical approvals could block future work | Active pending proposals and active overlays use separate partial indexes | proposals/overlays | Preflight index locks |
| Effective values | COALESCE conflated null/missing/empty | Explicit presence plus replace/remove operations | overlay readers/exports | Overlay mode must be explicit |
| Reversal | No sequential revision model | Append revisions; reverse to prior approved revision or baseline | proposals/reviews/overlays | Stale reversal returns 409 |
| Ownership | Redundant columns could drift | Composite owner keys/FKs plus server scope checks | all new entities/APIs | Add owner-key indexes |
| Permissions | Broad roles risk raw-data exposure | Internal-only initial workflow; clients/vendors get no correction access | correction routes | Restrict sensitive fields/projects |
| Bulk corrections | New records could be swept into old approval | Frozen affected-record manifest/hash and per-row conflicts | batches/bulk review | Prospective automation deferred |
| Migration authority | Runtime DDL lacks history/locking | Baseline, migration history/advisory lock, retire runtime DDL | migration runner | Production metrics prerequisite |
| Retention/storage | 300 MB example could be mistaken for bound | Class-specific configurable policies and scenario ranges | evidence/findings/audit/exports | Owner approves retention |

P3B.2B remains blocked until the owner approves evidence retention, legacy restrictions, version-unknown policy, internal assignments, sensitive-field eligibility, retention classes, and migration cutover.
