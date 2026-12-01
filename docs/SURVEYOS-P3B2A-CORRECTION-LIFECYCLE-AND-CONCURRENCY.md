# P3B.2A Correction Lifecycle and Concurrency

Rule lifecycle: `draft -> published -> retired`. Execution lifecycle: `queued -> running -> succeeded|partial|failed|cancelled`. Proposal lifecycle: `draft -> submitted -> under_review -> approved|rejected|pending_clarification -> applied|reversed`.

Proposal creation records source hash, source questionnaire version, proposed JSON value, reason and actor. Submission freezes the proposal content. Review locks proposal and response identity; approval is rejected when the source hash no longer matches. A conflict creates a finding/audit event and requires a new proposal or explicit reviewer resolution. Proposers cannot approve their own proposal. Bulk approval is a batch action with per-proposal decisions and bounded transaction chunks; one failure does not silently approve the remainder.

Overlay resolution is explicit (`source`, `approved`, or `comparison`). Reversal closes the active overlay and records the reason. No operation deletes source records or approved proposal history. Idempotency keys protect retries for executions, batches and decisions.

Amendment detail: use `draft -> submitted -> under_review -> approved|rejected|pending_clarification -> applied|superseded`; only an applied revision may become `reversed`. Invalid transitions include rejected-to-approved, reversed-to-applied and submitted-to-draft. Overlay operations are `replace` and explicit `remove`; missing field, JSON null, SQL NULL, empty string, zero, false and empty array remain distinct, so resolution checks presence and operation rather than truthiness or COALESCE. Values are validated against the immutable question definition before approval.

Sequential corrections preserve baseline B0 and approved revisions R1/R2. Reversing R2 creates an audited revision and reactivates valid R1, otherwise B0; it never deletes R2. Stale simultaneous approval/reversal returns 409. Bulk batches freeze response id, target identity, source hash, expected overlay revision, value and manifest hash. Only manifest rows are processed, with per-row conflicts and idempotent retries; new responses are excluded and prospective auto-mapping is deferred.
