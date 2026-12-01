# P3B.2A API Specification

All routes are proposed and must be project/org scoped. JSON errors use `{error, code, correlationId, details?}`. Mutating routes require an idempotency key and emit an audit event.

| Method/route | Permission | Purpose and key request/response |
|---|---|---|
| GET `/api/projects/:projectId/questionnaire-versions` | rules.view | List versions with status/hash; cursor pagination. |
| POST `/api/projects/:projectId/quality-rules` | rules.manage | Create draft rule; validate question keys/version. Returns rule/version. |
| POST `/api/quality-rules/:id/versions` | rules.manage | Publish a new immutable rule definition; conflict on stale version. |
| POST `/api/projects/:projectId/quality-executions` | quality.execute | `{versionId,ruleVersionIds,filters}`; returns execution id, 202, idempotent retry. |
| GET `/api/quality-executions/:id` | findings.view | Status/counters; cursor findings endpoint separate. |
| GET `/api/quality-executions/:id/findings` | findings.view | Filter/status/severity, cursor pagination, bounded page. |
| POST `/api/projects/:projectId/correction-batches` | proposals.create | Create proposals from finding ids or explicit response/question/value with source hash. |
| POST `/api/correction-batches/:id/submit` | proposals.submit | Freeze batch/proposals; 409 if stale/invalid. |
| POST `/api/correction-proposals/:id/reviews` | proposals.review | `{decision,comment}`; reviewer cannot equal proposer; locks row. |
| POST `/api/correction-batches/:id/bulk-review` | proposals.approve | `{proposalIds,decision,reason}`; bounded per-item result. |
| GET `/api/projects/:id/correction-proposals` | findings.view | Queue with filters and cursor. |
| POST `/api/correction-proposals/:id/reverse` | corrections.reverse | Close overlay with reason; never delete source/history. |
| GET `/api/responses/:id/values?overlayMode=source|approved|comparison` | responses.view | Explicit effective-value resolution and source hash. |
| POST `/api/projects/:id/category-mappings` | rules.manage | Create/submit canonical mapping; version-scoped. |
| GET `/api/projects/:id/quality-audit-events` | audit.view | Filtered, cursor-paginated audit history; sensitive values redacted by policy. |
| GET `/api/projects/:id/corrections/export` | corrections.export | Async CSV/XLSX export with overlay mode, filters and export audit. |
| GET `/api/projects/:id/validated-export` | validated.export | Approved-overlay dataset only; export job and checksum. |

Error semantics: 400 validation, 401 unauthenticated, 403 scope/permission, 404 hidden/not found, 409 stale source/conflict/duplicate active proposal, 413 oversized batch, 429 execution/export limit, 500 correlation id. No endpoint may mutate `survey_responses` for a correction.
