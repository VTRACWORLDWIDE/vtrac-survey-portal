# SurveyOS UI/UX Redesign Specification

## Principles

- Preserve functionality and routes first.
- One global shell and one project context.
- Dense but readable operational layouts.
- Analytics always state filter context, denominator, and freshness.
- Unavailable data is labelled unavailable, not zero.

## Page mapping

### Admin shell (`/admin`, `AdminDashboard`)

Current: top bar, collapsible sidebar, internal section state, overlapping global/project navigation.  
Proposed: 60 px header, 232 px sidebar, persistent organisation/project context, role-aware navigation, command palette later.  
Impact: visual/UX only in P1; no API/database change. Rollback: feature flag to legacy shell.

### Executive overview (`SurveyOSFoundationDashboard`)

Current: mixed KPI, charts, alerts, and several illustrative/unavailable metrics.  
Proposed: authorised portfolio totals, response trend, project status, quality indicators, recent activity, explicit unavailable states.  
Testing: metric-to-query reconciliation and RBAC fixtures.

### Projects directory (inline `AdminDashboard` section)

Current: searchable status-filtered table.  
Proposed: search, filters, sorting, pagination, configurable columns, optional grid, client/location/type/period, compact actions.  
Dependency: additive project metadata only if approved; otherwise show available fields.

### Project workspace (`projectWorkspace`)

Current: summary/form/data/settings tabs plus project tools in sidebar.  
Proposed: single compact project header; tabs for Overview, Survey Form, Responses, Analytics, Data Quality, GIS, Field Operations, Reports, Settings. Avoid repeating title/description. Preserve current state keys as aliases.

### Survey builder (`ProjectEditor`)

Current: library/canvas/properties studio with builder, logic, quality, languages, variables, versions, settings.  
Proposed: refine hierarchy, question selection, visible save state, draft/deployed banner, desktop/mobile preview, accessible choice controls. Engine and deployed-form semantics unchanged in initial phase.

### Responses (`RecentTable`, `ResponseEditor`)

Current: table, filters, view/edit, quality and audio.  
Proposed: full-width data workspace, column/density controls, persistent filters, side panel details, raw-versus-corrected values, audit history.

### Analytics (`ProjectReport`, `PortfolioDashboard`)

Current: long question-card sequence and mixed chart actions.  
Proposed: Overview, Questions, Cross-tabs, Chart Builder, Spatial, Quality, Field Operations, Exports. Add question navigator, full-screen chart, underlying data, single action menu, shared filters and denominator labels.

### GIS (`SurveyCoordinateMap`)

Current: Leaflet map and capped map rows.  
Proposed: spatial filter context, accuracy bands, station/origin/destination distinction, optional OD layers and GIS exports. No inferred coordinates without review.

### Management panels

Current: organisation, users, clients, vendors embedded in admin state.  
Proposed: consistent directory/detail patterns, assignment visibility, server-authorised actions, audit events.

### Client dashboard (`/client`)

Current: assigned project metrics.  
Proposed: corporate read-only shell, project switcher, approved metrics only; never expose enumerator details unless permission changes are approved.

### Public survey (`/p/{slug}`)

Current: operational mobile form with offline queue, GPS/audio policies, stats.  
Initial action: retain unchanged. Any redesign requires independent field testing and approval.

## Mockup relationship

Design concepts A/B/C in the owner brief define visual direction only. Exact mockup assets are not versioned in the repository; P1 should attach approved screen references to implementation tickets before pixel-level work.

