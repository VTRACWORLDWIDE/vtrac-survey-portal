# P3B.2A Current Architecture Audit

## Scope

Audited `backend/src/server.js`, `backend/src/dataQuality.js`, and `frontend/src/App.jsx` on branch `feature/surveyos-p3b-data-quality`. No runtime or production access was used.

## Current architecture

Node/Express exposes public survey, admin, client and quality routes. PostgreSQL schema creation is embedded in `ensureDatabase()` using runtime `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... IF NOT EXISTS`; there is no versioned migration runner. React uses public project configuration and IndexedDB (`vtrac-survey-offline`) for offline drafts/submissions. Authentication is staff/client token based and project/org access is enforced in application middleware.

Core ownership is organisation/workspace/project, with project-to-question and project-to-response relationships. `survey_questions` are mutable current rows; `survey_responses.answers` is JSONB. Existing indexes cover project, time, enumerator, location, answer GIN, quality, and tenancy.

## Existing lifecycle and risks

Public submission is insert-only/idempotent by `client_submission_id`. Admin `PUT /api/responses/:id` is a destructive canonical update guarded by row lock and followed by an application audit snapshot. Clear-data stores a JSON backup for seven days then deletes rows; restore is one-time. Quality rules/findings are request/in-memory oriented and do not have persistent execution identity. These facts motivate a separate overlay lineage model.

## Source references

- `backend/src/server.js`: schema initialisation around `1695-1905`; public response insertion around `638-790`; response read/edit around `1140-1310`; backup restore around `441-539`; export shaping around `3258-3335`.
- `backend/src/dataQuality.js`: rule validation and in-memory execution.
- `frontend/src/App.jsx`: offline IndexedDB and sync around `635-660`, `983-1006`, and `1328+`.
