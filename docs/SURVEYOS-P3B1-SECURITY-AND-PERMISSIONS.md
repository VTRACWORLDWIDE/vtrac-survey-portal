# P3B.1 Security and Permissions

Quality endpoints require staff authentication, `quality.manage` or the explicitly allowed read permission for questionnaire metadata, and project assignment checks. Question IDs are validated against the selected questionnaire. The engine accepts no arbitrary SQL or executable expression. Findings expose observed values only through the existing quality-management permission boundary.

No production endpoint, database, configuration, migration or deployment was accessed.
