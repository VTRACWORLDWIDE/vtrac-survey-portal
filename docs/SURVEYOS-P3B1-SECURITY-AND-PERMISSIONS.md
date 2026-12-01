# P3B.1 Security and Permissions

Quality endpoints require staff authentication, `quality.manage` or the explicitly allowed read permission for questionnaire metadata, and project assignment checks. Question IDs are validated against the selected questionnaire. The engine accepts no arbitrary SQL or executable expression. Findings expose observed values only through the existing quality-management permission boundary.

No production endpoint, database, configuration, migration or deployment was accessed.

## Executed matrix

| Scenario | Result | Evidence |
|---|---|---|
| Unauthenticated metadata/validation | Passed: 401 | `backend/test/p3b1-security.test.js` |
| Invalid project/question reference | Passed: 404/400 | Same test file |
| Executable expression / excessive rules | Passed: 400/403 and 400 | Same test file |
| Stable questionnaire-key mapping | Passed | Isolated export reconciliation |
| Invalid numeric/cross-field parameters | Covered by server rule validation | `backend/src/dataQuality.js` |
| Formula-like export content | Passed | `SURVEYOS-P3B1-EXPORT-RECONCILIATION.md` |
| Sensitive-field omission from quality export | Passed | Same reconciliation report |
| Resource ceiling and concurrency guard | Passed | `SURVEYOS-P3B1-PERFORMANCE-REMEDIATION-REPORT.md` |

The following scenarios remain open and are not represented as passed: a dedicated cross-organisation account fixture, a separate cross-project assigned-account fixture, question-level permission fixtures, and a full concurrency bypass suite. They require additional isolated account fixtures and are the reason the P3B.1 final status remains open.
