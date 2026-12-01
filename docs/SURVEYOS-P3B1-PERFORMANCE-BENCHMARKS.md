# P3B.1 Performance Benchmarks

The dedicated harness is `backend/test/p3b1-benchmark.js` and uses only the disposable PostgreSQL database. It covers the requested rule mix, standardisation scan, enumerator summary, filtered findings, CSV/XLSX export and five concurrent synthetic submissions. During the first full-size run, the validator exposed and received a fix for quadratic response-to-enumerator attribution.

The acceptance gate remains open: the combined multi-rule benchmark did not complete reliably within the local execution window after the 50,000-response run, and the 100,000-response matrix has not been accepted. This is a real scalability blocker, not a theoretical estimate. The validator currently materialises all findings before applying the bounded response page, so high-finding datasets need a streaming/aggregation redesign before P3B.1 can close. No benchmark result is presented as production capacity.
