# P3B.2 Proposed Schema and Migration Plan

No migration is executed. A future migration should add `quality_rules`, `quality_executions`, `quality_findings`, `correction_proposals`, `correction_reviews`, `response_overlays`, `category_mappings`, and `quality_audit_events`, with foreign keys to organisation/project/question/response identifiers and indexes on project, response, status and created time.

Migration should be additive, deployed behind a feature flag, backfilled only from immutable snapshots where available, validated with counts and checksums, and reversible by disabling overlay reads and dropping only newly created entities after retention review. Existing response-edit behaviour and the absence of immutable form versions must be addressed before approval.
