# SurveyOS Phased Implementation Roadmap

## P0 – Audit and planning

Deliverables: current-state, routes, data integrity, protection, design system, UX specification, target architecture, roadmap, regression, release/rollback.  
Exit: owner approves scope and staging approach.

## P1 – Shared UI and design system

- Tokens and accessible primitives.
- New admin shell behind feature flag.
- Navigation and project context.
- Buttons, forms, tables, badges, cards, responsive layouts.
- Visual regression baseline.

Acceptance: no public-form/API change; legacy admin remains available; WCAG AA checks; assigned-project visibility unchanged.

## P2 – Executive and project reporting

- Executive dashboard and honest unavailable states.
- Projects directory and compact project header.
- Shared analytical filters and sample-size context.
- Structured question analytics and chart action menu.
- Approved denominator/aggregation corrections with reconciliation tests.

Acceptance: dashboard/export totals reconcile; filters never fall back silently; role fixtures pass.

## P3 – Advanced analytics and data quality

- Cross-tabs, dynamic chart builder, full-screen/inspect data.
- Validation rule configuration, duplicate and anomaly detection.
- Raw/proposed/approved correction workflow and audit history.
- Field operations intelligence based on actual metadata.

### P3B.1 approved deferrals backlog

- Separate finding-detail panel: move to P3B.2 correction review.
- Dedicated findings filter controls: move to P3B.2 review queue.
- Category distribution comparison: move to P3B.3 validated analytics.
- Dedicated resource-limit/error-state screen: move to enterprise UI refinement; retain current error and HTTP 429 guidance.

These items are deferred backlog entries only. They are not part of the P3B.1 implementation and must not be represented as available functionality.

## P4 – Transport and GIS intelligence

- Semantic mapping and module eligibility checks.
- OD matrices, desire lines, heatmaps, station/direction analysis.
- Accuracy-aware GIS and reviewable place/zone mapping.
- No demand expansion without approved factors and methodology.

## P5 – Enterprise reporting

- Report builder, VTRAC templates, saved views, presentation mode.
- PDF/Excel/CSV/GIS and justified PowerPoint outputs.
- Versioning and displayed-data reconciliation.

## Dependencies/blockers

- Isolated staging environment and anonymised representative data.
- Approved visual references for target screens.
- Authoritative schema baseline and migration mechanism.
- Product decisions on immutable form versions and corrections.
- Automated test harness and CI.

