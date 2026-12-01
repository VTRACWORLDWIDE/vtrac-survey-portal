# P3B.2A Correction Lifecycle and Concurrency

Rule lifecycle: `draft -> published -> retired`. Execution lifecycle: `queued -> running -> succeeded|partial|failed|cancelled`. Proposal lifecycle: `draft -> submitted -> under_review -> approved|rejected|pending_clarification -> applied|reversed`.

Proposal creation records source hash, source questionnaire version, proposed JSON value, reason and actor. Submission freezes the proposal content. Review locks proposal and response identity; approval is rejected when the source hash no longer matches. A conflict creates a finding/audit event and requires a new proposal or explicit reviewer resolution. Proposers cannot approve their own proposal. Bulk approval is a batch action with per-proposal decisions and bounded transaction chunks; one failure does not silently approve the remainder.

Overlay resolution is explicit (`source`, `approved`, or `comparison`). Reversal closes the active overlay and records the reason. No operation deletes source records or approved proposal history. Idempotency keys protect retries for executions, batches and decisions.
