# SurveyOS P2A.1 Analytics Coverage and Limitations

| Question/data type | Coverage | Limitation |
|---|---|---|
| Select/radio | Exact full-filter frequencies and denominators. | Existing raw schema labels remain authoritative. |
| Multiple selection | Respondent and selection bases are separate when array payloads are present. | No new form type or choice migration was introduced. |
| Short text | High-cardinality exact frequencies and top-N disclosure. | No spelling or category normalisation. |
| Long text | Coverage, missing, distinct and repeated exact values. | No AI themes or sentiment. |
| Numeric | Valid/invalid/missing, min/max/mean/median/mode/std-dev/quartiles. | No arbitrary range rules; population standard deviation. |
| GPS | Recorded, valid, invalid, missing and accuracy metadata counts. | No geocoding, new precision threshold or station verification. |
| Date/time | Category aggregation where represented as question values. | Source timestamp timezone semantics remain field-specific. |
| Conditional questions | Explicit eligibility can be respected. | Historical metadata may not reconstruct eligibility exactly. |

No unsupported statistic is presented as complete. Missing eligibility metadata is disclosed rather than invented.
