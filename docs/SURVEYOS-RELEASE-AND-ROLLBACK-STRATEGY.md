# SurveyOS Release and Rollback Strategy

## Release model

Maintain two administrative experiences during modernisation:

1. Legacy reporting/admin interface.
2. Enterprise preview available to authorised reviewers.
3. Enterprise default only after acceptance.

Feature flags must be evaluated after authentication and must not weaken RBAC or project scoping.

## Release stages

1. Merge approved code after CI and review.
2. Deploy to isolated staging with anonymised data.
3. Run regression, accessibility, performance, and reconciliation suites.
4. Build immutable versioned artifacts.
5. Deploy API using dual-instance/rolling strategy and health checks.
6. Deploy static frontend atomically.
7. Enable preview for owner/admin reviewers.
8. Expand by role/organisation after sign-off.
9. Monitor submissions and analytical reconciliation.

## Database changes

- Additive only, explicit migration ID, reviewed forward and compensating scripts.
- Backup before migration, but never use an old backup as routine UI rollback.
- Separate raw submissions from mappings, corrections, and derived analytics.
- Record migration state and application compatibility window.

## Rollback

- Disable enterprise feature flag.
- Restore previous frontend/API artifact while leaving the current database in place.
- Keep backward compatibility for at least one release window.
- Verify submission count, latest response ID/time, public URLs, and queue sync.
- If an additive migration cannot be reversed safely, leave it dormant and roll back code.

## Go/no-go checks

- Staging pass and owner approval.
- Production backup and capacity confirmation.
- No unresolved P1 severity defects.
- Submission/API synthetic health check.
- Legacy UI available.
- Named rollback owner and communication path.

## P0 statement

This document is a plan only. No production release or rollback action was performed during P0.

