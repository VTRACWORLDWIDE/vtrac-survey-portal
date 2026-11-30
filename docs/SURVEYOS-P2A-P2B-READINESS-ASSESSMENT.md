# SurveyOS P2A to P2B Readiness Assessment

P2A establishes a reusable calculation contract but is not a green light for an unchecked P2B redesign.

## Ready foundations

- Server-side question analytics are separated from visual presentation.
- Counts, denominators, missing and invalid values are explicit.
- Existing P1 shell and feature flag are preserved.
- Legacy dashboard/report routes remain compatible.

## Gates before P2B

- Add database query-plan and concurrent-load benchmarks at 10k, 40k, 50k and 100k responses.
- Add exact raw-export versus analytical-scope reconciliation tests.
- Expand conditional eligibility fixtures and organisation/project isolation tests.
- Verify offline and enumerator browser flows after analytics changes.
- Obtain owner approval for any index/schema or production configuration change.

## P2B scope recommendation

Only after the gates above: dashboard visual redesign, cross-tabulation, OD matrices, desire lines, GIS enhancements, advanced charting and AI-derived insights. These remain excluded from P2A.
