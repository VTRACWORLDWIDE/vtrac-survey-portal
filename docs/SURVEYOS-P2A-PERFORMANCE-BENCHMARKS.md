# SurveyOS P2A Performance Benchmarks

These are local pure-service measurements for `aggregateQuestion` on synthetic records, not production database benchmarks. Host: local development machine; values are informational and not deployment capacity guarantees.

| Rows | Time (ms) | Process RSS (MB) | Distinct values |
|---:|---:|---:|---:|
| 0 | 0.09 | 40.5 | 0 |
| 1 | 0.05 | 42.0 | 1 |
| 500 | 6.41 | 45.3 | 500 |
| 1,999 | 0.85 | 47.5 | 1,000 |
| 2,000 | 0.37 | 48.3 | 1,000 |
| 2,001 | 0.38 | 49.3 | 1,000 |
| 3,080 | 0.53 | 49.9 | 1,000 |
| 10,000 | 1.17 | 55.3 | 1,000 |
| 50,000 | 5.91 | 72.2 | 1,000 |
| 100,000 | 9.61 | 101.2 | 1,000 |

The database/API path still requires a dedicated query-plan and concurrent-load benchmark before production scale claims. No production performance result is inferred from this table.
