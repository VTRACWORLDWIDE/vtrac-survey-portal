# P3B.1 Performance Remediation Report

## Root cause

The original validator created one detailed finding object for every occurrence, then scanned those findings again for severity, category, question and enumerator summaries. High-finding workloads also loaded full response arrays for every concurrent request.

## Remediation

`validateResponses` now accumulates exact counters and per-enumerator affected-response sets while evaluating. Ordinary requests retain only a bounded number of finding details based on the requested page. The API preserves exact evaluated, affected and occurrence totals and returns explicit truncation metadata. Duplicate detection retains exact grouping keys, not all finding objects. A project-scoped validation concurrency limit returns retryable HTTP 429 responses when capacity is full.

## Evidence

The isolated post-remediation matrix completed for 3,080, 10,000, 50,000 and 100,000 synthetic responses. At 100,000 responses and concurrency 20, the guard rejected 18 excess requests explicitly; accepted requests did not return incomplete successful results, RSS was 345.8 MB, and all five concurrent synthetic submissions succeeded. CSV and XLSX exports returned HTTP 200 for the completed runs.

## Limits

Exports request a larger bounded detail ceiling and can become expensive for very high finding counts; workbook size limits remain documented. The local 20-request workload is intentionally capacity-limited rather than queued without bound. No database indexes, migrations, Redis, disk queues or production changes were introduced.
