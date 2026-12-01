# P3B.2A Entity Relationship Diagram

```mermaid
erDiagram
  survey_organisations ||--o{ survey_projects : owns
  survey_projects ||--o{ questionnaire_versions : publishes
  questionnaire_versions ||--o{ quality_rule_versions : scopes
  quality_rules ||--o{ quality_rule_versions : versions
  questionnaire_versions ||--o{ quality_executions : evaluates
  quality_executions ||--o{ quality_findings_v2 : produces
  survey_responses ||--o{ quality_findings_v2 : flags
  correction_batches ||--o{ correction_proposals : contains
  survey_responses ||--o{ correction_proposals : source
  correction_proposals ||--o{ correction_reviews : receives
  correction_proposals ||--o{ response_value_overlays : activates
  questionnaire_versions ||--o{ category_mappings : scopes
  survey_responses ||--o{ quality_audit_events : references
```

The source response is never a child of an overlay in a way that permits cascade deletion. Overlays point to proposals and responses; audit events point to logical targets and retain state snapshots.
