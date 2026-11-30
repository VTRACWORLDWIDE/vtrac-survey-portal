# SurveyOS P2A Readiness Assessment

P2A is not implemented in this checkpoint. The following is a focused proposal for owner approval.

## Scope and Risks

| Area | Current risk | Affected surface | Required change | Required tests |
|---|---|---|---|---|
| Historical 2,000-response limit | Detailed reports can be capped or inconsistent with totals. | Report queries and response summaries | Define exact aggregate query path and remove display-row dependence. | Large synthetic dataset, exact count reconciliation |
| Text questions | Category extraction and free text are not uniformly aggregated. | Report endpoints and report cards | Separate categorical normalization from long-text review. | Mixed case, spelling, blank, and custom values |
| Numeric questions | Numeric distributions and summary statistics need canonical semantics. | Report service and exports | Define valid numeric parsing, ranges, null handling, and statistics. | Decimal, invalid, missing, outlier cases |
| GPS | Coordinates need privacy and precision rules before mapping. | Response aggregation, GIS views, exports | Define precision, missingness, and map aggregation contracts. | Valid, invalid, absent, and rounded coordinates |
| Long text | Long responses should not be treated as categories. | Reports and exports | Provide counts and review-oriented excerpts only. | Long text, HTML-like input, empty values |
| Percentage denominators | Percentages may use different eligible populations. | Charts, tables, exports | Define denominator per question and expose missing/optional counts. | Required vs optional and conditional eligibility |
| Conditional questions | Ineligible questions can be mistaken for missing answers. | Logic evaluation and analytics | Persist/derive eligibility and use it in denominators. | Skip logic and conditional branches |
| Filters | Dashboard and export filters may reconcile differently. | Dashboard, reports, data exports | Centralize filtered response scope and pass it to every metric. | Date, location, enumerator, project, movement filters |
| Large datasets | Query latency and memory pressure may rise with 40k+ responses. | API, PostgreSQL indexes, exports | Add explain plans, indexes, pagination, streaming exports, and load tests. | 10k/40k/100k synthetic response benchmarks |

## Recommended Sequence

1. Write metric definitions and denominator contracts.
2. Implement one shared filtered-response scope for dashboard, reports, and exports.
3. Add exact aggregation tests against synthetic data with known answers.
4. Remove or clearly isolate report row limits.
5. Benchmark and tune PostgreSQL queries before any production rollout.

## Production Impact

Potentially high. P2A touches reporting queries, exports, and possibly indexes. It should be feature-flagged, tested against a sanitized copy or synthetic data, and released separately from the public field survey interface.
