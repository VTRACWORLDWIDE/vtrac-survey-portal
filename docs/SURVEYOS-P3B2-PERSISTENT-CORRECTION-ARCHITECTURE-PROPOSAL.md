# P3B.2 Persistent Correction Architecture Proposal

> Superseded for owner review by `SURVEYOS-P3B2A-OWNER-ARCHITECTURE-APPROVAL-PACKAGE.md` and its companion P3B.2A documents. This short note is retained as the original checkpoint.

Do not implement during P3B.1. Proposed additive entities: versioned validation rules, validation executions, findings, correction proposals, correction batches, review decisions, approved overlays, category mappings and audit events. All entities should carry organisation and project ownership, actor/time audit fields, lifecycle state, and references to the original response and question.

Approved values should be overlays, never destructive replacements. Analytical queries must opt into overlays explicitly. Conflicts require one active proposal per response/question/version and reviewer resolution.
