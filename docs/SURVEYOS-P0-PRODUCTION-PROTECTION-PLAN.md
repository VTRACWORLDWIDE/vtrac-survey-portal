# SurveyOS P0 Production Protection Plan

## Protected assets

Projects, IDs, slugs, public URLs, questions, options, logic, responses, offline IDs, users, roles, client/vendor mappings, exports, attachments/audio, environment values, and infrastructure configuration are protected.

## Mandatory controls

1. Develop in an isolated branch and non-production environment.
2. Use anonymised production-like fixtures; never use production DB for automated tests.
3. Keep public survey and submission API unchanged during initial admin modernisation.
4. Add new API fields; do not rename/remove existing fields.
5. Introduce feature flags scoped after authentication and RBAC.
6. Retain legacy administrative UI until owner acceptance.
7. Require explicit approval for every migration and production deployment.
8. Capture row counts, max response ID, latest submission time, project/question checksums, and public-URL checks before and after release.
9. Use additive migrations with forward and compensating scripts.
10. Never roll back the database by restoring an old snapshot while collection is active.

## Safe release sequence

- Build immutable frontend/backend artifacts.
- Run unit, API, migration, browser, accessibility, and reconciliation tests in staging.
- Deploy new API alongside old API; health-check and warm it.
- Route authenticated preview traffic only.
- Enable administrative feature flag for named reviewers.
- Compare legacy/new analytics against source records.
- Gradually enable by role/organisation.
- Leave public survey traffic on unchanged endpoints.

## Monitoring

- Submission success/error rate and latency.
- Duplicate/idempotency conflicts.
- DB connection, CPU, memory, storage, and query latency.
- Dashboard query duration and payload size.
- Authentication/403 anomalies.
- Export reconciliation failures.
- Offline queue sync failures.

## Emergency response

- Disable the new UI flag first.
- Route users to the legacy UI without database restoration.
- Roll back stateless frontend/API artifacts only.
- Preserve all responses collected during the release window.
- Investigate using logs and read-only reconciliation queries.

## P0 status

No production action was authorised or performed during this audit.

