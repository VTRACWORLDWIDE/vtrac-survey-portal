# P3B.2A Detailed Proposed Database Schema

This is review-only design text; it is not executable migration SQL.

```text
questionnaire_versions(id uuid pk, organisation_id bigint not null, workspace_id bigint not null,
 project_id bigint not null, version_no int not null, status text check, schema_snapshot jsonb not null,
 content_hash text not null, created_by text not null, created_at timestamptz not null,
 published_at timestamptz, retired_at timestamptz, unique(project_id,version_no))
quality_rules(id uuid pk, organisation_id bigint not null, project_id bigint not null,
 rule_key text not null, created_by text not null, created_at timestamptz not null, unique(project_id,rule_key))
quality_rule_versions(id uuid pk, rule_id uuid fk, questionnaire_version_id uuid fk, version_no int not null,
 definition jsonb not null, severity text not null, enabled boolean not null, created_by text not null,
 valid_from timestamptz not null, valid_to timestamptz, unique(rule_id,version_no))
quality_executions(id uuid pk, organisation_id bigint not null, project_id bigint not null,
 questionnaire_version_id uuid fk, requested_by text not null, status text not null, filter jsonb,
 rule_set_hash text not null, idempotency_key text, started_at timestamptz, finished_at timestamptz,
 responses_evaluated bigint default 0, finding_count bigint default 0, error_text text)
quality_findings_v2(id uuid pk, execution_id uuid fk, response_id bigint fk, question_key text,
 rule_version_id uuid fk, category text not null, severity text not null, observed jsonb,
 expected jsonb, fingerprint text not null, status text not null, created_at timestamptz not null,
 unique(execution_id,fingerprint))
correction_batches(id uuid pk, organisation_id bigint not null, project_id bigint not null,
 created_by text not null, status text not null, idempotency_key text, created_at timestamptz not null,
 submitted_at timestamptz, closed_at timestamptz)
correction_proposals(id uuid pk, batch_id uuid fk, response_id bigint fk, questionnaire_version_id uuid fk,
 question_key text, proposed_value jsonb not null, source_hash text not null, reason text not null,
 status text not null, proposed_by text not null, created_at timestamptz not null, submitted_at timestamptz,
 unique active(response_id,question_key))
correction_reviews(id uuid pk, proposal_id uuid fk, reviewer text not null, decision text not null,
 comment text, reviewed_at timestamptz not null, decision_sequence int not null)
response_value_overlays(id uuid pk, proposal_id uuid fk, response_id bigint fk, question_key text,
 value jsonb not null, activated_by text not null, activated_at timestamptz not null, reversed_at timestamptz)
category_mappings(id uuid pk, project_id bigint not null, questionnaire_version_id uuid fk,
 question_key text not null, source_value text not null, canonical_value text not null, status text not null,
 created_by text not null, approved_by text, effective_at timestamptz, reversed_at timestamptz,
 unique(questionnaire_version_id,question_key,source_value))
quality_audit_events(id bigserial pk, organisation_id bigint not null, project_id bigint,
 actor text not null, event_type text not null, target_type text not null, target_id text not null,
 correlation_id uuid, previous_state jsonb, new_state jsonb, reason text, created_at timestamptz not null)
response_source_evidence(id uuid pk, response_id bigint unique fk, project_id bigint not null,
 questionnaire_version_id uuid nullable fk, evidence_kind text not null, source_payload jsonb not null,
 source_hash text not null, captured_at timestamptz not null, provenance_status text not null,
 retained_until timestamptz, deletion_authorization text)
```

Review-only SQL, not executed:

```sql
CREATE UNIQUE INDEX uq_active_correction_target
ON correction_proposals(response_id, COALESCE(question_key, '__ROW__'))
WHERE status IN ('draft','submitted','under_review','pending_clarification');
CREATE UNIQUE INDEX uq_active_overlay_target
ON response_value_overlays(response_id, COALESCE(question_key, '__ROW__'))
WHERE reversed_at IS NULL;
```

Approved/rejected proposals are excluded from active uniqueness. The expression makes nullable row-level targets explicit. Existing responses are `unknown` unless independent audit evidence supports a recoverable baseline; current values are never labelled verified originals. Add unique owner keys such as `survey_projects(id,organisation_id,workspace_id)` and composite FKs from new project-scoped tables; redundant ownership columns alone do not provide isolation. Use `RESTRICT` for historical FKs and no cascade to source responses.
