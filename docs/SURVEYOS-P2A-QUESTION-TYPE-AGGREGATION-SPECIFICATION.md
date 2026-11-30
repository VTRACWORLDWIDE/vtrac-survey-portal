# SurveyOS P2A Question-Type Aggregation Specification

| Type | P2A behavior | Status |
|---|---|---|
| Select / radio | Full filtered frequency counts, explicit eligible denominator, null/empty handling. | Implemented |
| Multiple / checkbox payloads | Respondent counts and selection counts are separate; duplicate selections are preserved. | Implemented in reusable service; existing schema has no new type added |
| Short text | Full high-cardinality frequencies, top-N display with complete-base percentages. | Implemented |
| Long text | Coverage, missing, distinct and repeated exact-value frequencies; no thematic classification. | Implemented |
| Numeric | Valid/invalid/missing, min, max, mean, median, mode, population standard deviation and quartiles. | Implemented |
| Date / time | Category frequency contract; timezone interpretation remains source-field dependent. | Implemented as category aggregation |
| GPS / location | Separate response-level coverage, recorded, valid, invalid, missing and accuracy counts. | Implemented |
| Rating / matrix | Category aggregation where the existing question metadata uses these types. | Implemented as category aggregation |
| Conditional | Explicit `eligible: false` records are excluded; legacy eligibility metadata is not fabricated. | Supported with limitation |

Raw answer values and choice labels are not merged, corrected, spell-corrected, geocoded or renamed.
