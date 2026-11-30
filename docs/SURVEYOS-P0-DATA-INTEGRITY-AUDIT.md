# SurveyOS P0 Data Integrity Audit

## Scope and constraints

This is a source-level audit only. No production database queries, data updates, migrations, category normalisation, or deployed-form changes were performed.

## Data model observations

- Projects and questions use stable numeric IDs; question identity is also constrained by `(project_id, question_key)`.
- Responses store core metadata in columns and questionnaire answers in JSONB.
- `client_submission_id` is unique and used for idempotent offline synchronisation.
- Response edits create before/after audit snapshots and quality findings.
- Client access uses a many-to-many project mapping.
- Clear-data backups store response JSON with expiry and restore metadata.
- Organisation/workspace references were added after the initial schema and may be nullable for historical records.

## Schema integrity risks

1. `db/schema.sql` is incomplete and does not match runtime DDL in `ensureDatabase()`.
2. Runtime startup performs schema changes and seed/upsert work, making deployment and migration responsibilities inseparable.
3. Question options are JSONB labels; there is no separate immutable choice-ID table. Label changes can affect longitudinal category semantics.
4. Deployed form-version persistence is not represented by a dedicated immutable version table in the inspected schema.
5. Backups stored inside the primary database are useful for operator recovery but are not a substitute for infrastructure backups.

## Analytics correctness findings

### Confirmed

- A 2,000-row raw report cap existed in `/api/dashboard`, explaining denominators of 2,000 in question summaries.
- Current baseline `f7f0544` adds exact database-side answered counts and select/radio frequencies while retaining capped raw previews.
- Recent rows, map rows, date rows, enumerator rows, and project rows have independent limits. These must be disclosed where used analytically.
- Percentages for select/radio questions now use answered respondents as denominator in current code.

### Unverified observations requiring isolated-data tests

- Vehicle registration denominator near 500.
- Comments denominator near 11.
- GPS reference denominator near 1,271.
- Duplicate visible direction labels.
- `Yelahanka` versus `Yelehanka` spelling categories.
- GPS accuracy around 2,000 metres.
- Survey weekday versus survey/submission date.
- Passenger occupancy validity by vehicle category.

These may arise from question eligibility, historical labels, filters, missing values, or real data. They must not be auto-merged or rewritten.

## Required analytical definitions

- **Total submissions:** authorised records matching project/global filters.
- **Eligible respondents:** records for which conditional logic made the question applicable.
- **Answered respondents:** eligible records with a non-empty stored answer.
- **Valid responses:** answered records passing approved validation rules.
- **Missing required:** eligible records missing a required answer.
- **Optional unanswered:** eligible records with no optional answer.
- **Filtered responses:** records remaining after the shared filter context.

## Corrective implementation proposal

1. Add read-only reconciliation queries in staging.
2. Add API contract tests for denominators and filters.
3. Introduce metadata describing eligibility and denominator on every analytical result.
4. Preserve raw labels; implement a reviewable alias/mapping layer for analysis only.
5. Add GPS accuracy bands without changing coordinates.
6. Add vehicle-specific occupancy rules as configurable findings, not destructive edits.
7. Reconcile every export against the same filter/denominator context.

## Approval gate

No further aggregation correction, category mapping, or historical data action should occur until representative anonymised/staging data and expected totals are approved.

