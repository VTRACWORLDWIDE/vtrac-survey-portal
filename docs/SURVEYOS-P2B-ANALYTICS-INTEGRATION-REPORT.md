# SurveyOS P2B analytics integration report

P2B consumes the verified P2A/P2A.1 dashboard and question analytics contracts. Values are loaded from the authorised filtered response set through the backend; the UI does not fabricate totals or replace missing values with mock figures. The project workspace reuses the existing trend, donut, ranked, report, and response-table components.

The analytics denominator remains the response set returned for the active project and filters. Question-level counts, percentages, missingness, text summaries, numeric statistics, and GPS coverage retain the P2A.1 definitions.
