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

The supported organisation and project isolation scenarios are now covered by dedicated fixtures below. Separate question-level permission roles and a dedicated raw-response masking role are not present in the current architecture; those stronger restrictions remain unsupported and are not waived or represented as passed. Concurrency-limit bypass coverage remains bounded by the documented capacity guard and benchmark evidence.

## Dedicated isolation fixture closure

The dedicated fixture suite in `backend/test/p3b1-isolation.test.js` now creates and tears down Organisation A, Organisation B, two A projects, one B project, separate questionnaires, a sensitive synthetic response, organisation-scoped users and a project-restricted user. It executed 3 scenarios and passed all 3:

| Identity / scope | Requested resource | Expected | Actual | Protected data returned |
|---|---|---|---|---|
| Organisation A user | A1/A2 project list | Allow A projects only | Passed | No B project or B value |
| Organisation A user | B quality metadata/validation | Reject | 403 | No |
| Project A user | A1 quality metadata | Allow | 200 | A questionnaire only |
| Project A user | A2/B quality metadata | Reject | 403 | No |
| Project A user | B response detail | Reject | 403 | No |
| Project A user | B CSV export | No protected rows | 200 empty export | No phone/value |
| Project A user | B question key in A rule | Reject | 400 | No |
| Enterprise-entitled project user | B quality metadata | Same as API scope | 403 | No |

Question-level restrictions beyond selected-project question membership are not a separate role capability in the current architecture; cross-project question references are rejected. The test database uses `postgres://surveyos_test@127.0.0.1:55433/vtrac_survey_test` only and fixture teardown is deterministic.
