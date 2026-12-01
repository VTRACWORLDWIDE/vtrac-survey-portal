# P3B.2A Security and Permission Matrix

These are proposed correction permissions, not existing permissions.

| Existing role | View rules/findings | Manage rules | Execute | Create/submit | Review | Approve/reverse | Audit/export |
|---|---:|---:|---:|---:|---:|---:|---:|
| platform_superadmin | yes | yes | yes | yes | yes | yes | yes |
| admin | yes | yes | yes | yes | yes | yes | yes |
| manager | yes | yes | yes | yes | yes | approve by policy | approved export |
| supervisor | yes | no | yes | yes | yes | no | scoped view |
| qa | yes | yes | yes | yes | no | no | findings export |
| designer | yes | draft only | yes | no | no | no | no |
| auditor | yes | no | no | no | no | no | audit/approved export |
| vendor | project-scoped view | no | no | project-scoped proposals only if approved | no | no | no |
| client | project-scoped approved view | no | no | no | no | no | project approved export |

All checks must enforce organisation and project scope. Enterprise Preview entitlement must not grant data permission. Current source has no question-level permissions or raw-response masking roles; this remains a security prerequisite, especially for sensitive fields and client exports. Audit events should be append-only by application policy, with a separate writer role; PostgreSQL tamper resistance is not claimed until database roles/triggers and operational controls are designed.
