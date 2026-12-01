# SurveyOS P3B.1 Export Reconciliation

## Isolated fixture

The reconciliation used six deterministic synthetic responses in the disposable local PostgreSQL fixture. The fixture contained six evaluated responses, four distinct affected responses and six total findings from three rules:

| Rule | Category | Expected findings |
|---|---|---:|
| Gender allowlist | category | 1 |
| Occupation starts uppercase | text | 2 |
| Duplicate occupation | duplicate | 3 |
| **Total** |  | **6** |

Independent expected totals were compared with the API, CSV and XLSX outputs. API results returned 6 evaluated responses, 4 distinct affected responses, 6 finding occurrences, severity counts of warning 2/error 1/info 3, and category counts of text 2/category 1/duplicate 3. Enumerator attribution reconciled to Ann 2 findings, Bob 2 findings and Cara 2 findings.

## Export results

- CSV: HTTP 200; 6 data rows plus header; all required finding columns present; formula-like `=FORMULA` source text was not emitted as an executable CSV formula.
- XLSX: HTTP 200; `Findings` worksheet contained 6 data rows plus header; headers matched the CSV and API finding schema.
- Pagination: page 1 and page 2 with page size 1 both reported total 6 and total pages 6 after the pagination correction.
- Standardisation: zero proposals for this fixture, matching the independently expected result.
- Sensitive fields: quality exports contained finding metadata only; respondent phone, audio payload and other sensitive response fields were absent.
- Export ceiling: the server retains detail up to the documented 250,000-finding ceiling and reports truncation when that ceiling is exceeded; aggregate counters remain separate from retained detail.

The large-export measurements remain in `SURVEYOS-P3B1-PERFORMANCE-BENCHMARKS.md`. This report does not claim full 100,000-row content reconciliation because that fixture was used for performance measurement rather than a row-by-row export audit.
