# SurveyOS Target Architecture

## Goals

Incremental modularisation without framework replacement or API breakage.

## Frontend target

```text
frontend/src/
  app/              routing, providers, feature flags
  design-system/    tokens, primitives, accessibility
  shell/            global and project navigation
  features/
    projects/
    survey-builder/
    responses/
    analytics/
    quality/
    gis/
    field-operations/
    management/
  services/         API client and contracts
  legacy/           current screens during transition
```

Adopt React Router only after route compatibility design; it is optional, not a P1 prerequisite. Use route aliases so existing `/admin`, `/client`, `/reset-access`, and `/p/{slug}` continue to work.

## Backend target

```text
backend/src/
  app.js
  routes/
  middleware/       auth, RBAC, errors
  services/         projects, responses, analytics, exports
  repositories/     SQL ownership
  analytics/        denominators, filters, aggregations
  migrations/       explicit ordered migrations
  server.js          process bootstrap only
```

Keep existing endpoints while introducing versioned/additive responses. Centralise project scoping and filter construction.

## Analytics architecture

- Shared authorised filter context.
- Server-side aggregate queries with explicit `total`, `eligible`, `answered`, `valid`, and `missing` counts.
- Dataset version/freshness metadata.
- Survey-generic semantic mappings; optional OD/GIS adapters enabled by configuration.
- Async export/report jobs only when volume requires them.

## Data architecture

- Convert startup DDL into explicit migrations after schema baseline approval.
- Add immutable form-version tables before changing deployment semantics.
- Add analytical category mappings as separate reviewable records; never overwrite raw answers.
- Add correction proposals and approvals separately from original responses.

## Deployment architecture

- Staging VM/database or equivalent isolated environment.
- Immutable build artifact, health checks, dual-instance/rolling API update.
- Authenticated feature flags with legacy fallback.
- Observability for API latency/errors, DB pool, submissions, sync, and exports.

## Non-goals

No microservice split, frontend framework rewrite, authentication replacement, or database engine change is justified for P1/P2.

