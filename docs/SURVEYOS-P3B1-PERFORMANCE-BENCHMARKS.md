# P3B.1 Performance Benchmarks

The dedicated harness is `backend/test/p3b1-benchmark.js` and uses only the disposable PostgreSQL database. It covers the requested rule mix, standardisation scan, enumerator summary, filtered findings, CSV/XLSX export and five concurrent synthetic submissions. During the first full-size run, the validator exposed and received a fix for quadratic response-to-enumerator attribution.

Post-optimisation observations (8 rules, exact full-dataset evaluation, bounded detail retention):

| Dataset | Concurrency | Median ms | P95 ms | Max ms | Throughput/s | RSS MB | Errors |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 3,080 | 1 | 34.03 | 34.03 | 34.03 | 29.30 | 126.3 | 0% |
| 10,000 | 1 | 73.81 | 73.81 | 73.81 | 13.54 | 318.9 | 0% |
| 10,000 | 5 | 281.79 | 282.09 | 282.38 | 17.70 | 329.1 | 0% |
| 10,000 | 10 | 583.04 | 586.63 | 586.74 | 17.04 | 317.2 | 0% |
| 10,000 | 20 | 1,156.12 | 1,157.47 | 1,157.57 | 17.28 | 385.4 | 0% |
| 50,000 | 1 | 316.72 | 316.72 | 316.72 | 3.16 | 540.4 | 0% |
| 50,000 | 5 | 1,406.66 | 1,406.76 | 1,406.87 | 3.55 | 629.4 | 0% |
| 50,000 | 10 | 2,765.28 | 2,765.89 | 2,766.07 | 3.62 | 646.0 | 0% |
| 50,000 | 20 | 3,140.39 | 5,682.39 | 5,682.52 | 3.52 | 942.6 | 0% |
| 100,000 | 1 | 706.79 | 706.79 | 706.79 | 1.41 | 313.8 | 0% |
| 100,000 | 5 | 3,110.93 | 3,111.21 | 3,111.42 | 1.61 | 609.7 | 0% |
| 100,000 | 10 | 6,138.91 | 6,139.75 | 6,140.05 | 1.63 | 934.5 | 0% |
| 100,000 | 20, guarded | 19.59 | 899.28 | 1,386.93 | 14.42 accepted requests/s | 345.8 | 90% explicit 429 overload |

The guarded 20-request result is intentionally not a successful 20-request validation result: 18 requests were rejected with an explicit retryable `429` capacity response, while the accepted executions remained bounded. All 5 concurrent synthetic submissions succeeded at each completed dataset run. CSV/XLSX exports returned HTTP 200; the 100,000-row export payloads were approximately 37.2 MB CSV and 19.8 MB XLSX.

The original full-finding materialisation blocker is resolved for ordinary summaries/pages: exact counters and affected-response sets are accumulated incrementally, while detail retention is bounded by page size. Exports intentionally request a larger bounded detail ceiling and remain subject to documented workbook limits. The local 100,000-response concurrency-20 target is handled by explicit overload protection rather than incomplete successful responses. No benchmark result is presented as guaranteed production capacity.
