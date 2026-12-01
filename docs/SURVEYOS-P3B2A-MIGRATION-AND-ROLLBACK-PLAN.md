# P3B.2A Migration and Rollback Plan

## Change inventory

Additive tables: `questionnaire_versions`, `quality_rules`, `quality_rule_versions`, `quality_executions`, `quality_findings_v2`, `correction_batches`, `correction_proposals`, `correction_reviews`, `response_value_overlays`, `category_mappings`, `quality_audit_events`. Additive response column: nullable `questionnaire_version_id` only after owner-approved legacy policy. Additive indexes listed in the schema document. No destructive changes are approved.

## Ordering

First establish `schema_migrations(version primary key, checksum, applied_at, execution_ms, success)` and a PostgreSQL advisory lock. Baseline the current runtime-created schema in an isolated database; startup must fail closed when the required version is absent. During transition, runtime DDL is compatibility-only behind a flag and is retired after all environments report the baseline. Additive migrations are checksum-verified and idempotent where safe.

1. Establish a versioned migration runner and baseline existing runtime schema in a non-production environment.
2. Add questionnaire/version tables and constraints.
3. Add rules/executions/findings.
4. Add correction/batch/review tables.
5. Add overlays/mappings/audit and indexes.
6. Deploy feature-disabled code; validate legacy submission, offline sync and exports.
7. Pilot read-only validation, then proposals, then maker-checker overlays.

Create large indexes concurrently where supported; avoid a long transaction. Preflight actual table sizes, lock waits, WAL, connection pool and backup duration before production. Existing runtime initialisation is a compatibility risk and must not race a future migration runner.

Existing-table modifications are limited to nullable `survey_responses.questionnaire_version_id` and prerequisite owner-key uniqueness/indexes. They are additive but may lock while validating existing rows; use staged validation where appropriate and create indexes concurrently. No response values are transformed. Migration failure releases the advisory lock, records failure, and is retried only after checksum correction.

## Rollback

Disable overlay reads and correction routes first. Existing survey submissions continue to use `survey_responses`; no old database backup is restored over newer operational data. Keep correction tables and audit records during rollback. Dropping them requires separate approval, retention review and verified backup. No migration was created or executed for this task.
