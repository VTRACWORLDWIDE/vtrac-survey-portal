# P3B.1 Existing Data Quality Audit

The existing cleanup workspace is persistent and mutation-capable: clear-data creates a backup and deletes responses; restore re-inserts them; response editing updates the original row and writes an audit log plus legacy quality findings. P3B.1 does not change that contract. The new validation engine is additive, read-only, request-scoped, and does not write findings or corrections.

Existing permissions are preserved: cleanup requires project-management access, response edits require `responses.edit`, and P3B.1 validation requires `quality.manage` with project assignment checks.
