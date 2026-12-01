# P3B.2A Questionnaire Identity and Versioning

Current identity is project slug/id plus mutable `survey_questions` rows and `(project_id, question_key)` uniqueness. There is no published immutable form snapshot; therefore a response cannot reliably prove which question label/options/rules were active when submitted.

## Proposal

Add `questionnaire_versions(id, project_id, organisation_id, workspace_id, version_no, status, schema_snapshot, content_hash, created_by, published_at, retired_at, created_at)` with unique `(project_id,version_no)` and one published version per project. Add `questionnaire_version_id` to responses only after a deterministic backfill policy is approved. New submissions require a published version; legacy responses remain `version_unknown` unless an owner-approved content hash match exists.

Question identity is the stable `question_key` within a version. Labels/options are snapshots, not joins to mutable current questions. A question deletion creates a new version; it does not erase historical meaning. Rule versions reference a questionnaire version and question keys.

## Open decision

Owner must approve whether to classify all existing responses as `legacy_unknown` or create a one-time hash-matched version. No inference should be silently applied.
