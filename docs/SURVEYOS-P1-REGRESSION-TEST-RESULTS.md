# SurveyOS P1 Regression Test Results

## Result

- Backend: 11 passed, 0 failed
- Frontend unit: 1 passed, 0 failed
- Playwright browser: 2 passed, 0 failed
- Total: 14 passed, 0 failed
- Backend syntax checks: passed
- Frontend production build: passed

## Covered

Valid/invalid login, protected access, session claim preservation, preview authorisation, legacy fallback, project listing, deployed public questionnaire resolution, required-field rejection, synthetic submission, retry deduplication, response details, CSV export, reporting beyond 2,000 records, desktop/tablet/mobile shell, and public-route CSS isolation.

## Confirmed Reporting Characterisation

With 2,106 synthetic project responses:

- Dashboard total: 2,106
- Choice-question answer coverage: 2,106
- Choice frequency total: 2,106
- Detailed `reportRows`: 2,000 due to the existing SQL limit

Therefore the current exact database aggregation is available for choice coverage/frequencies, while detailed row-derived rendering remains capped. Text, numeric, GPS and long-text reporting remain dependent on existing row limits or specialised existing outputs; no analytics calculation was changed in P1.

## Gaps and Risks

- No production-like SMTP or attachment binary test; prohibited external services were not contacted.
- Service-worker offline behaviour is covered at API retry/deduplication level, not full device network emulation.
- Dependency audit reports inherited transitive vulnerabilities (backend 7; frontend 13). No automatic audit fix was run because it could introduce unrelated breaking upgrades.
- Organisation/project isolation relies on existing permission helpers; P1 did not replace the RBAC architecture.
