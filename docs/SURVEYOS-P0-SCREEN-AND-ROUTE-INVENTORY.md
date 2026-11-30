# SurveyOS P0 Screen and Route Inventory

## Browser routes

| Route | Current component | Current purpose | P0 classification | Proposed phase |
|---|---|---|---|---|
| `/` | `ClientApp` | Client entry/login | Visual enhancement | P1/P2 |
| `/client` | `ClientApp`, `ClientDashboard` | Client project metrics | UX restructuring | P2 |
| `/admin` | `AdminApp`, `AdminDashboard` | Staff login and console | UX restructuring | P1/P2 |
| `/reset-access?token=` | `ResetAccessPage` | Invite/recovery password flow | Retain + visual enhancement | P1 |
| `/p/{slug}` | `SurveyForm` | Public/enumerator collection | Retain unchanged initially | Separate approval |

Admin navigation is internal React state rather than URL routes. Existing sections include `overview`, `projects`, `projectWorkspace`, `library`, `organisation`, `users`, `clients`, and `vendors`.

## Administrative screen inventory

| Screen/module | Current implementation | Proposed treatment | Likely files | Permissions/impact |
|---|---|---|---|---|
| Login | `AdminLogin`, `ClientLogin` | Visual enhancement; preserve auth | `App.jsx`, `styles.css` | None to API |
| Executive dashboard | `SurveyOSFoundationDashboard` | UX restructuring; honest unavailable states | Same + dashboard API | `platform.overview.view` |
| Projects directory | Inline in `AdminDashboard` | Search/sort/pagination/columns; compact header | Same | Project scoping retained |
| Project creation/edit | `ProjectEditor` | Visual restructuring only initially | Same | `projects.manage` |
| Project overview | `projectWorkspaceTab=summary` | Compact metadata and contextual actions | Same | Assigned-project rules |
| Survey builder | `ProjectEditor` studio tabs | Visual enhancement first; engine unchanged | Same | `surveys.design` |
| Preview/deploy | Builder actions/public URL | Clarify draft vs deployed | Same | Existing deployment semantics |
| Responses | Data tab, `RecentTable`, `ResponseEditor` | Wider table, saved columns later | Same | `responses.view/edit` |
| Question analytics | `ProjectReport`, `QuestionReportCard` | Search, navigation, expandable cards | Same + API | `analytics.view` |
| Portfolio analytics | `PortfolioDashboard` | BI layout and shared filters | Same + API | Authorised projects only |
| Data quality | Quality scores/findings/editor | Dedicated workspace later | Same + API | `quality.manage` |
| GIS/map | `SurveyCoordinateMap`, Leaflet | Specialised optional workspace | Same | GPS-authorised records |
| Exports | CSV/XLSX/GeoJSON/KML | Consolidated action menu; preserve formats | Same + server | `responses.export` |
| Organisation | `OrganisationContextPanel` | Visual enhancement | Same | `organisation.manage` |
| Users/RBAC | `UserManagementPanel`, matrix | UX restructuring | Same + server | `users.manage` |
| Clients | `ClientAccessManager` | UX restructuring | Same + server | `clients.manage` |
| Vendors | `VendorManagementPanel` | UX restructuring | Same + server | `vendors.manage` |
| Recovery | `AccountRecoveryControls` | Retain and clarify states | Same + server | Existing checks |
| Offline sync | Survey form side/status panels | Retain unchanged initially | `App.jsx`, `sw.js` | Field-critical |

## Additional existing screens/capabilities

- Response audio preview/download.
- Clear-response backup listing and seven-day restore workflow.
- Questionnaire import from text/doc-like inputs in the builder.
- Component policies for GPS, audio, phone, respondent name, and household ID.
- Survey-designer-specific role mode.
- Client-only assigned-project selection and dashboard.

## Navigation target

Global: Executive Overview, Projects, Field Operations, Portfolio Analytics, Reports.  
Management: Organisation, Users & RBAC, Clients, Vendors.  
Configuration: Survey Templates, Platform Settings, integrations.  
Project: Overview, Survey Form, Responses, Analytics, Data Quality, GIS, Field Operations, Reports & Downloads, Settings.

Existing state keys should remain supported during transition. Stable URL routes may be added later as backward-compatible aliases, not replacements.

