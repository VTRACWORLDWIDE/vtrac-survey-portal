# P3A performance benchmarks

The cross-tab service aggregates on the server and does not load raw response datasets into the browser. The existing P2A.1 benchmark remains the baseline: 100,000 responses at concurrency 20 reached a local P95 of 41.6 seconds. P3A has not yet added an index or migration and must be benchmarked at 3,080, 10,000, 50,000, and 100,000 rows before completion.
