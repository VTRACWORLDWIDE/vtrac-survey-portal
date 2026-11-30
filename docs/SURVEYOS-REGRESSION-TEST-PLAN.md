# SurveyOS Regression Test Plan

## Test layers

### Unit

- Permission resolution and project scoping.
- Filter and denominator calculations.
- question applicability and required validation.
- offline ID generation and queue serialization.
- category display mapping without raw-data mutation.

### API integration (isolated PostgreSQL)

- Login/token expiry and role matrix.
- Project/client/vendor assignments.
- Public configuration and idempotent submissions.
- Response view/edit audit logs and quality findings.
- Dashboard totals, answered/missing denominators, empty filters.
- CSV/XLSX/GeoJSON/KML reconciliation.
- Backup/restore lifecycle using fixtures only.

### Browser workflows

- Admin and client login/recovery.
- Project create/edit/deploy/preview.
- Public form online and offline submission/sync.
- Responses filter/view/edit/export.
- Analytics filter/search/chart inspection.
- Desktop 1440/1280, tablet 1024/768, mobile 390/360.

### Accessibility

- Keyboard navigation, focus order, dialogs, labels, table semantics.
- WCAG AA contrast, 200% zoom, reduced motion.

### Performance

- Dashboard at 3k, 40k, and projected higher response volumes.
- Aggregate-query plans and indexes.
- Frontend bundle budgets and interaction timing.

## Critical acceptance assertions

- Project IDs/slugs and public links unchanged.
- Question keys/options and deployed forms unchanged.
- Historical response checksums unchanged.
- New submissions succeed during rollout and rollback.
- Idempotent retries do not duplicate responses.
- RBAC and organisation/project isolation enforced server-side.
- Legacy and new analytics reconcile with source fixtures.
- Empty filtered results remain empty.
- Existing exports remain available and reconcile.

## Current baseline

- Backend syntax check: pass.
- Frontend production build: pass with chunk-size warning.
- Automated suite: absent; this is a P1 blocker.
- Production tests: intentionally not run.

