# SurveyOS P2A.1 Concurrency Benchmarks

Environment: disposable PostgreSQL 16 container on localhost, Node/Express API, connection pool max 10, synthetic records only. The benchmark measured `/api/analytics/questions` at concurrency 1, 5, 10 and 20, with five valid synthetic submissions after each dataset. Times are milliseconds; throughput is requests/second.

| Dataset | Concurrency | Median | P95 | Max | Throughput | Errors | Payload |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 3,080 | 1 | 32.08 | 32.08 | 32.08 | 31.13 | 0% | 5,023 B |
| 3,080 | 5 | 45.84 | 46.04 | 46.12 | 108.23 | 0% | 5,023 B |
| 3,080 | 10 | 67.92 | 68.12 | 68.22 | 146.41 | 0% | 5,023 B |
| 3,080 | 20 | 126.07 | 132.37 | 133.89 | 149.21 | 0% | 5,023 B |
| 10,000 | 1 | 32.60 | 32.60 | 32.60 | 30.66 | 0% | 5,049 B |
| 10,000 | 5 | 132.29 | 132.35 | 132.37 | 37.76 | 0% | 5,049 B |
| 10,000 | 10 | 247.68 | 247.84 | 247.95 | 40.33 | 0% | 5,049 B |
| 10,000 | 20 | 380.90 | 501.94 | 501.98 | 39.83 | 0% | 5,049 B |
| 50,000 | 1 | 275.94 | 275.94 | 275.94 | 3.62 | 0% | 5,052 B |
| 50,000 | 5 | 1,325.11 | 1,325.20 | 1,325.31 | 3.77 | 0% | 5,052 B |
| 50,000 | 10 | 2,635.51 | 2,862.31 | 2,865.26 | 3.49 | 0% | 5,052 B |
| 50,000 | 20 | 3,744.68 | 9,562.26 | 9,852.39 | 2.03 | 0% | 5,052 B |
| 100,000 | 1 | 874.49 | 874.49 | 874.49 | 1.14 | 0% | 5,108 B |
| 100,000 | 5 | 15,136.28 | 15,136.55 | 15,136.94 | 0.33 | 0% | 5,108 B |
| 100,000 | 10 | 27,243.42 | 27,243.66 | 27,243.80 | 0.37 | 0% | 5,107 B |
| 100,000 | 20 | 33,913.39 | 41,632.49 | 42,436.28 | 0.47 | 0% | 5,108 B |

Five concurrent valid submissions succeeded after each dataset, including the 100,000-row run. This supports no observed submission interference in the isolated run. The 50k/100k latency increase is a material bottleneck; it is not a production capacity guarantee and should be addressed before high-concurrency production analytics.
