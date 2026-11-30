# SurveyOS P2A Export Reconciliation Report

## Current result

Raw CSV/XLSX/GeoJSON/KML routes remain unchanged and continue to represent authorised raw response data. P2A adds exact analytical results to the dashboard contract but does not redesign or silently change raw export layouts.

## Reconciliation status

- Dashboard total and exact question analytics use the same authorised filter context.
- Top-N text percentages use the full analytical denominator, not the displayed row count.
- Numeric statistics use the full valid numeric set and disclose invalid/missing counts.
- Raw export byte-for-byte reconciliation with the new analytical payload was not automated in this checkpoint and remains required before P2B.
- Aggregated analytical export is not introduced in P2A.
