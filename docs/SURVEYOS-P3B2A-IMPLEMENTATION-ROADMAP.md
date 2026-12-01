# P3B.2A Implementation Roadmap

This roadmap is future work; none starts in P3B.2A.

## P3B.2B Foundation

Approve migrations, questionnaire snapshots, rule versions, permissions and audit writer. Test tenancy, legacy compatibility, idempotency and rollback with synthetic PostgreSQL.

## P3B.2C Proposals

Implement findings-to-proposal conversion, explicit source hashes, batch preview and category mappings. Test stale source, multi-select values, bulk limits and maker submission.

## P3B.2D Review

Implement queue, review decisions, clarification, conflict resolution and maker-checker enforcement. Test self-approval, cross-project access, retries and partial bulk outcomes.

## P3B.2E Overlays and audit

Implement approved effective-value reads, reversal, audit history and async correction/validated exports. Test source preservation, checksums, overlay opt-in and rollback.

## P3B.2F acceptance

Run full regression, security isolation, browser interaction, visual responsive checks, load/concurrency tests, export reconciliation and operational rehearsal. Each stage requires its own API, database, Playwright, security and performance evidence; do not defer all validation to the end.

## UI specification

Use the existing P1/P2B enterprise shell. Screens: Quality Rule Library; Validation History; Findings table with the transferred dedicated filters; finding-detail panel; proposal editor; bulk preview; review queue; side-by-side proposal comparison; approve/reject/clarify; conflict resolution; approved history/reversal; audit history. Every screen shows project/version scope, permission state, source-versus-approved mode, pagination, loading, empty, error and 429 guidance. The P3B.1 deferred category-distribution comparison and resource-limit screen remain deferred as previously accepted.
