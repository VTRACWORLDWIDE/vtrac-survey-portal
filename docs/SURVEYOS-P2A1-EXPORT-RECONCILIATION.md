# SurveyOS P2A.1 Export Reconciliation

The existing raw export contracts were exercised against the synthetic 2,105-seed-plus-one-lifecycle dataset.

- Filter: authorised project scope plus `location=Kadiri`.
- CSV: 2,106 data rows, matching the filtered database scope.
- XLSX `All Responses` sheet: 2,106 data rows, matching CSV and database scope.
- Original identifiers, raw values, location, answers and existing headers remained present.
- Existing authentication and project permissions were used.
- Existing Departures and Arrivals worksheets remain present in XLSX; no new export layout was introduced.
- No aggregated analytical export exists in the current scope, so aggregated export reconciliation is documented as not applicable.
- Dashboard/API analytical results use the same active filter context; top-N text percentages use the full denominator.

No production export was accessed or modified.
