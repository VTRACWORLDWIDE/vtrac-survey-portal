# P3B.2A Performance and Storage Design

Targets are design inputs, not production guarantees: 100,000-response projects, concurrent projects, high-finding executions, large batches, reviewers, audit histories and exports. Use bounded execution pages, cursor pagination, chunked finding/proposal inserts, async exports, connection-pool limits, project/time/status indexes, and retention partitions if measured growth warrants them.

Planning assumption only: source JSON 1 KB plus lineage/audit 2 KB per response is about 300 MB for 100,000 responses before indexes and media. Audio base64 and exports can dominate storage. Measure real audio mix, WAL, index bloat, query plans, IOPS, concurrent public submissions, export duration, and backup/restore time before capacity approval. Reuse the P3A synthetic benchmark harness for comparative tests; do not transpose synthetic results into a production SLA.

Large exports should be asynchronous, checksum-addressed and capped by permission/scope. Findings and audit records need retention periods and archive policy approved by the owner. New analytical reads must not block public submission transactions.
