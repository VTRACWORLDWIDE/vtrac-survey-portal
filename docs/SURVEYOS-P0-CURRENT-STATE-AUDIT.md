# SurveyOS P0 Current-State Audit

Date: 30 November 2026  
Baseline: `main` at `f7f0544ac4f9052d8c7f9e73114778d12835677a`

## Executive summary

SurveyOS is an operational React/Express/PostgreSQL application serving public survey collection, administration, client reporting, offline queueing, exports, RBAC, response review, and project configuration. It is not a greenfield MVP despite the stale README description.

The platform is functional, but maintainability and UX risk are concentrated in three monoliths: `frontend/src/App.jsx` (7,940 lines), `frontend/src/styles.css` (13,640 lines), and `backend/src/server.js` (3,964 lines). The current UI has accumulated several theme layers and repeated responsive overrides. Backend schema bootstrapping, API routes, domain logic, authentication, reporting, email, and exports share one file.

## Repository baseline

- Repository: `/Users/nagendrareddy/Documents/Codex/Projects/vtrac-survey-portal`
- Remote: `https://github.com/VTRACWORLDWIDE/vtrac-survey-portal.git`
- Branch: `main`
- Commit: `f7f0544`
- Pre-existing working-tree changes preserved: deleted `employee_directory_template.xlsx`; untracked root and `docs/` planning files listed by `git status`.
- No source changes, deployment, migration, or production access occurred during this P0 task.

## Technology stack

- Frontend: React 18, Vite 5, plain CSS, Lucide React, Leaflet, html2canvas.
- Backend: Node.js ES modules, Express 4, `pg`, ExcelJS, Nodemailer, Helmet, CORS.
- Database: PostgreSQL 16 in local Docker guidance; production version not inspected in P0.
- Offline: service worker app shell, cached survey configuration, IndexedDB submission queue.
- Hosting design documented in repo: Nginx static frontend and reverse proxy to a systemd Node service on port 8081.

## Existing capability inventory

- Public project URLs at `/p/{project-slug}` with public configuration and submission APIs.
- Staff console at `/admin`; client console at `/client`; account reset at `/reset-access`.
- Project creation, editing, deployment/archive state, question ordering and component policies.
- Draft/deployed survey presentation, preview, public-link copy, CSV/XLSX/GeoJSON/KML exports.
- Offline configuration cache and submission queue with idempotent `client_submission_id`.
- Executive, portfolio, project, question-wise, map, quality, and field metrics.
- Response viewing/editing, quality findings, audit snapshots, clear-data backup and restore.
- Organisation, workspace, users, roles, clients, vendors, assignments, recovery requests.
- Client dashboards constrained through client-project access records.

## Principal findings

1. **Documentation drift:** README and `db/schema.sql` describe an earlier product. Runtime schema creation in `server.js` is authoritative in practice.
2. **Large component boundaries:** route handling, state, API access, and UI are tightly coupled in `App.jsx`.
3. **CSS cascade risk:** multiple generations of theme and breakpoint rules compete in one stylesheet.
4. **No automated tests:** no unit, integration, API contract, accessibility, or browser regression suite was found.
5. **State-based admin navigation:** most admin screens are sections/tabs, not stable browser routes; deep linking is limited.
6. **Duplicated permission definitions:** role/permission knowledge exists in frontend and backend; backend remains enforcement authority.
7. **Dashboard payload limits:** raw report/map/recent datasets are intentionally capped; presentation must disclose limits or use server aggregates.
8. **Startup schema mutation:** `ensureDatabase()` performs additive DDL during application startup. This needs formal migration ownership before scale-up.
9. **Bundle size:** production JS is approximately 740 kB uncompressed; Vite reports a chunk-size warning.
10. **Transport-specific logic in universal surfaces:** airport and OD assumptions exist in shared application code and should be isolated behind project configuration.

## Baseline checks

- `node --check backend/src/server.js`: passed.
- `npm run build` in `frontend`: passed.
- Vite warning: main JavaScript chunk exceeds 500 kB.
- `node --check` is not applicable to `.jsx`; Vite transformation is the syntax baseline.
- Production database/API tests: not performed because P0 prohibits production testing.

## P1 recommendation

Create a shared design-token layer and component primitives first, then extract the application shell, project directory, and project header without changing routes, APIs, public survey screens, or data. Gate the new administrative presentation behind an authenticated feature flag and retain the legacy interface for rollback.

