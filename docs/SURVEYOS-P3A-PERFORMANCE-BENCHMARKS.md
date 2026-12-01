# P3A performance benchmarks

The cross-tab and grouped-numeric services aggregate on the server and do not load raw response datasets into the browser. Actual isolated PostgreSQL benchmark results (pool max 10, payload bytes shown; median/P95/max in ms) were:

| Rows | Endpoint | C1 P95 | C5 P95 | C10 P95 | C20 P95 | C20 throughput/s | Errors |
|---:|---|---:|---:|---:|---:|---:|---:|
| 3,080 | Cross-tab | 6.78 | 18.58 | 22.30 | 33.45 | 524.93 | 0% |
| 3,080 | Numeric | 12.45 | 13.90 | 25.88 | 45.88 | 406.20 | 0% |
| 10,000 | Cross-tab | 12.49 | 30.73 | 49.41 | 99.44 | 187.00 | 0% |
| 10,000 | Numeric | 11.85 | 37.22 | 68.49 | 132.01 | 142.53 | 0% |
| 50,000 | Cross-tab | 25.58 | 115.87 | 242.14 | 467.87 | 40.19 | 0% |
| 50,000 | Numeric | 37.65 | 160.71 | 313.04 | 617.60 | 30.45 | 0% |
| 100,000 | Cross-tab | 75.67 | 225.10 | 445.74 | 906.46 | 20.91 | 0% |
| 100,000 | Numeric | 96.64 | 303.85 | 613.20 | 1,237.23 | 15.30 | 0% |

Payloads were 1,057–1,092 bytes for cross-tabs and 911–926 bytes for grouped numeric results. Five concurrent synthetic survey submissions succeeded at every dataset size (`5/5`, 3.59–4.45 ms). No duplicate synthetic submission IDs were observed. These are local synthetic results, not production guarantees.
