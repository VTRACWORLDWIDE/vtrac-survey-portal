# SurveyOS P3A Analytics Studio architecture

P3A adds a server-side analytics service over the existing authenticated project scope. The first slice is the reusable `crossTabulate` contract in `backend/src/analytics.js` and `GET /api/analytics/crosstab`; the browser receives aggregate cells only. Dimensions are validated against the selected project's questionnaire and no browser-supplied SQL is accepted.

Current status: cross-tab foundation implemented. Dynamic chart builder, saved configurations, and expanded export adapters remain in progress.
