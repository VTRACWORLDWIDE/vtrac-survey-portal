# SurveyOS P2A Analytics Root Cause Report

## Confirmed findings

1. `backend/src/server.js` returned `reportRows` with `LIMIT 2000`. This was a compatibility/detail-row limit, not the exact total-count query.
2. Existing select/radio frequency aggregation was database-side and had no 2,000-row limit.
3. The frontend used the capped detail rows as a fallback for question summaries, which could make text and numeric summaries depend on the visible sample rather than the full filtered response set.
4. Numeric summaries were calculated in the browser from the available detail rows and therefore could be incomplete.

## P2A correction

A read-only server analytics contract now aggregates the full authorised filtered response set and returns explicit eligible, answered, missing, invalid, denominator, frequency, numeric-statistics, and GPS metadata. The legacy `reportRows` response remains capped for compatibility, while the question report consumes the new exact analytics payload.

## Historical screenshot observations

The historical 3,080-response examples are not production-verified in this phase. The synthetic suite reproduces the denominator pattern safely without accessing production. The reported vehicle-registration, comments, and GPS discrepancies remain historical observations unless reproduced against an approved data snapshot.

## Classification

- Confirmed defect: browser question summaries could fall back to incomplete detail rows.
- Confirmed limitation: legacy `reportRows` is capped at 2,000 for response-table compatibility.
- Corrected in P2A: complete server-side question aggregation for supported metadata and numeric/text coverage.
- Unverified: the exact historical production screenshot values.
- Deferred: data normalisation, spelling correction, geocoding, GIS and AI classification.
