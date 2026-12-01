# P3B.2A Original Response Preservation Audit

## Current pathways

1. Public online submit inserts `survey_responses`.
2. Offline submit stores the payload in IndexedDB and later retries the same API with `clientSubmissionId`; the current conflict clause is idempotent and does not duplicate or replace the existing row.
3. Admin edit updates the canonical row under `FOR UPDATE`, then stores before/after JSON in `response_audit_logs`.
4. Clear-data deletes canonical rows after writing `response_clear_backups`; restoration is bounded by expiry and one-time restore state.
5. Current quality validation reads responses and returns findings; it does not create an immutable source snapshot.

## Preservation classification

The original submitted row is preserved by normal submission and offline idempotency, but not guaranteed by admin edit or clear/restore because those are mutable/delete-and-restore operations. Audit snapshots are application-level evidence, not database-enforced append-only history. Audio is stored as base64 text in the response row.

## Required P3B.2 control

Before any proposal is created, capture a canonical source hash and reference the response plus questionnaire version. Approval writes only `response_value_overlays`; source rows remain unchanged. Every source read, proposal, decision, overlay activation/reversal and export is correlated in `quality_audit_events`. Existing legacy edits must be permission-gated, visibly labelled as legacy, and scheduled for retirement.
