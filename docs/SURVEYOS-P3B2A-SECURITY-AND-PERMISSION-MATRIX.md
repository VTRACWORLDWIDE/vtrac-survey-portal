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

Initial endpoint scope is internal-only: QA may create/submit; manager/supervisor may review; admin/platform superadmin may approve/reject/reverse; designer manages questionnaire/rule drafts; vendor and client receive no new persistent correction access; auditor correction access is deferred. No quality endpoint grants additional raw-response access. Until question-level masking exists, correction-enabled projects and eligible fields must be allowlisted to non-sensitive data.
