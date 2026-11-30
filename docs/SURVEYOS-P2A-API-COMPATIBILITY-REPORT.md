# SurveyOS P2A API Compatibility Report

## Existing contracts preserved

- Existing `/api/dashboard` route remains available.
- Existing `reportRows`, `reportAnswerCoverage` and `reportFrequencies` properties remain present.
- Existing `reportRows` 2,000-row detail limit remains for compatibility and is explicitly separated from exact analytics.
- Existing public survey, submission, authentication, export and client routes were not changed.

## Additive contract

`GET /api/analytics/questions` is additive and requires the existing admin authentication plus `analytics.view` or `responses.view`. The same filtered project, date, location, enumerator and assignment scope is used. It returns `{ analytics: { questions, gps, responseCount, aggregationLimit, source } }`.

The `/api/dashboard` response now also includes `questionAnalytics` with the same shape. The enterprise feature flag is not required for the corrected calculations; legacy and enterprise report views use the same analytical payload.

## Isolation and error behavior

Assigned project IDs are applied server-side. Unauthenticated or unauthorised requests are rejected by the existing middleware. Zero-response filters return zero counts and empty question results; they do not fall back to unfiltered data.
