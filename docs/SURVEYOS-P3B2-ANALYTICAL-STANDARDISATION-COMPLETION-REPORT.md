# SurveyOS P3B.2 Analytical Standardisation Completion Report

Status: verification checkpoint. API reconciliation and isolated performance evidence are complete; browser workflow and visual-package acceptance remain blocked by the current checked-in Playwright navigation contract.

## Implementation summary

Implemented the minimum analytical standardisation foundation:

- Dynamic eligible-question discovery for text/select/radio/textarea fields.
- Question-definition fingerprinting to detect stale or changed questionnaire fields.
- Distinct-value, frequency, percentage, missing and invalid-value analysis.
- Case/whitespace variant suggestions without automatic application.
- Bounded configurable edit-distance, punctuation and minor-spelling suggestions with reasons; suggestions remain advisory.
- Exact-value mapping drafts with manual confirmation.
- Versioned mapping sets with draft, published, superseded and reversed states.
- Transactional publication and reversal with row locking.
- Project access checks and narrow standardisation permissions.
- Original versus standardised preview endpoint and workspace.
- Standardised cross-tab API mode with mapping revision metadata.
- Shared `original`/`standardised` mode in question analytics and Analytics Studio, with original as the default.
- Standardised cross-tab CSV/XLSX metadata includes analytical mode while raw-response exports remain unchanged.
- Multi-select de-duplication after exact mapping.
- Review-only additive migration with migration history table and advisory lock.

No route updates or deletes `survey_responses`. Numeric, factual, GPS, timestamp and respondent fields are not standardised.

## Isolated migration verification

The migration was executed twice against a fresh local PostgreSQL test container. Fresh creation succeeded, repeat execution succeeded with no duplicate migration-history row, and `schema_migrations`, `analytical_mapping_sets`, and `analytical_category_mappings` were verified. The temporary database contained only synthetic test schema/data and was stopped afterward. No production migration was run.

## Database changes

Runtime schema support and the reviewable migration are in:

- `/Users/nagendrareddy/Documents/Codex/Projects/vtrac-survey-portal-enterprise/backend/src/server.js`
- `/Users/nagendrareddy/Documents/Codex/Projects/vtrac-survey-portal-enterprise/db/migrations/0001_analytical_standardisation.sql`

Tables: `schema_migrations`, `analytical_mapping_sets`, and `analytical_category_mappings`. Exact `source_value` is the uniqueness identity; normalised text is discovery metadata only.

## Verification

- Backend syntax: passed.
- Frontend production build: passed; existing Vite chunk-size advisory remains.
- Backend regression suite: **31/31 tests passed across 6 files** using the isolated PostgreSQL container at `127.0.0.1:55433`; container stopped after testing.
- Existing raw-response regression and Excel metadata compatibility: passed.
- Source-response modification check: implementation performs no response update/delete.
- Migration fresh/repeat verification: passed.
- Question analytics and Analytics Studio integration: compile-verified; shared resolver wired for categorical question analytics and cross-tabs.

### Deterministic analytical reconciliation

Against five isolated synthetic responses (`Hebal` x2, `Hebbal`, `Yelehanka`, `Yelahanka`; one multi-select vehicle response):

- Original Origin frequencies: Hebal 2, Hebbal 1, Yelahanka 1, Yelehanka 1.
- Published mappings (`Hebal -> Hebbal`, `Yelehanka -> Yelahanka`) produced standardised frequencies: Hebbal 3 and Yelahanka 2.
- The standardised cross-tab reconciled row totals, column totals and multi-select de-duplication; multi-select membership totals correctly exceeded distinct respondents where applicable.
- CSV content was inspected (`Hebbal,1,3,0,3` and `Yelahanka,1,0,1,2`); XLSX was opened with ExcelJS and metadata/data cells were inspected. The analytical mode and multi-select treatment metadata were present.
- Mapping reversal returned analytical mode to original and an independent SHA-256 checksum of the distinct-value response result was unchanged before/after reversal.
- Similarity suggestions were independently observed for Hebal/Hebbal (83%) and Yelehanka/Yelahanka (89%).

### Isolated performance measurements

The 100,000-row synthetic run used the supported categorical dimensions `gender` and `occupation`; all requests below completed with HTTP 200 and zero request errors. These are local measurements on the test container, not production capacity claims.

| Operation | Concurrency | Median ms | P95 ms | Max ms | Throughput | Payload |
|---|---:|---:|---:|---:|---:|---:|
| Categorical cross-tab | 1 | 55.1 | 55.1 | 55.1 | 18.14 req/s | 1,148 B |
| Categorical cross-tab | 5 | 202.1 | 230.7 | 230.7 | 21.63 req/s | 1,148 B |
| Categorical cross-tab | 10 | 341.5 | 480.1 | 480.1 | 20.77 req/s | 1,148 B |
| Categorical cross-tab | 20 | 627.1 | 930.8 | 947.3 | 21.09 req/s | 1,148 B |
| Question analytics | 1 | 99.0 | 114.0 | 114.0 | n/a | 4,191 B |
| Standardised question analytics | 1 | 121.0 | 121.8 | 121.8 | n/a | 4,005 B |
| CSV cross-tab export | 1 | 49.0 | 49.7 | 49.7 | n/a | 132 B |
| XLSX cross-tab export | 1 | 54.8 | 58.2 | 58.2 | n/a | 7,495 B |

The 3,080 and 10,000-row benchmark sizes, concurrent submission exercise, grouped numeric measurements, and memory/resource-limit measurements were not completed in this run. The 100,000-row cross-tab path was completed; an initial invalid-dimension attempt was rejected with the expected 400 response and was excluded from the timing table.

## Security verification

Project assignment is checked on every standardisation endpoint. New permissions are `standardisation.view`, `standardisation.manage`, `standardisation.publish`, `standardisation.reverse`, and `standardisation.export`; clients, vendors and auditors receive no new standardisation permissions. Enterprise Preview does not expand API permissions.

Question-level masking is not available in the current platform, so the implementation must be allowlisted to non-sensitive fields before deployment.

## Remaining acceptance gaps

The following are not yet evidenced and must be completed before declaring P3B.2 accepted:

1. Dedicated Playwright coverage for the standardisation workspace on desktop, tablet and mobile. The existing checked-in P3A workflow currently times out looking for `Enterprise preview`; the current application presents the public landing page with a `Login` modal and then the admin workspace. This is the exact failing operation, not a fabricated pass.
2. Automated API tests for draft editing, concurrent publication, reversal, cross-tenant rejection, mapping conflicts, multi-select consolidation and idempotent retries.
3. Full standardised-mode integration for all existing charts, P3A Analytics Studio and analytical CSV/XLSX exports. Cross-tab API support is implemented and reconciled; raw-response exports remain intentionally unchanged. Other chart families and grouped numeric export reconciliation were not independently verified in this run.
4. Independent export reconciliation and spreadsheet formula-injection tests for the new standardised outputs.
5. Actual visual-review screenshots and consolidated visual-review package. No visual package is claimed because the browser workflow did not reach the required workspace through the current checked-in test contract.
6. Representative 3,080 and 10,000-response measurements, concurrent synthetic submissions, grouped numeric benchmarks, and memory/resource-limit evidence.

No visual screenshots, PDF, gallery ZIP or screenshot manifest are claimed in this checkpoint because an actual browser capture run has not been completed.

These gaps are evidence/acceptance work, not permission to expand into individual response correction governance.

## Rollback

Disable the feature flag and standardised routes/reads. Mapping history remains intact; original analytics, exports, public surveys, offline sync and new submissions continue. No response backup restore or destructive rollback is required.

## Local checkpoint

This report and implementation are committed on `feature/surveyos-p3b-data-quality`. No production database, production deployment, remote push or merge was performed.
