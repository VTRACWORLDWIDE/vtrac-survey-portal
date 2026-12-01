# P3B.2A Questionnaire Identity and Versioning

Current identity is project slug/id plus mutable `survey_questions` rows and `(project_id, question_key)` uniqueness. There is no published immutable form snapshot; therefore a response cannot reliably prove which question label/options/rules were active when submitted.

## Proposal

Add `questionnaire_versions(id, project_id, organisation_id, workspace_id, version_no, status, schema_snapshot, content_hash, created_by, published_at, retired_at, created_at)` with unique `(project_id,version_no)` and one published version per project. Add `questionnaire_version_id` to responses only after a deterministic backfill policy is approved. New submissions require a published version; legacy responses remain `version_unknown` unless an owner-approved content hash match exists.

Question identity is `(questionnaire_version_id, question_key)`, not mutable `survey_questions.id`. Labels/options are snapshots. Deleted questions remain only in their old snapshot; recreated labels require a new key. Type or option identifier changes create a new version and block correction unless an explicit mapping is approved. Offline submissions retain the cached version id from survey open; they are not silently reassigned after publication. Legacy responses remain `version_unknown` unless an independent hash match exists. Corrections are blocked when version, target key, type, option identity or row-level meaning cannot be proven.

## Open decision

Owner must approve whether to classify all existing responses as `legacy_unknown` or create a one-time hash-matched version. No inference should be silently applied.
