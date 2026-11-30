# SurveyOS P2A Metric and Denominator Dictionary

| Metric | Definition | Denominator / treatment |
|---|---|---|
| Total submitted | All responses in the authorised active filter context. | No question denominator. |
| Eligible | Responses applicable to the question; current implementation excludes only records explicitly marked `eligible: false` in the analytical record. | Explicit metadata; unknown historical eligibility is not invented. |
| Answered | Eligible responses with a non-empty answer. | Reported as count. |
| Missing | Eligible minus answered. | Includes optional unanswered values; conditional eligibility remains a metadata limitation where unavailable. |
| Valid numeric | Answered numeric values that parse to finite numbers. | Invalid values are reported separately; zero and negative numbers are valid. |
| Invalid numeric | Answered values that do not parse to finite numbers. | Never silently counted as zero. |
| Single-choice percentage | Frequency divided by eligible respondents. | Rounded to two decimals. |
| Text top-N percentage | Each displayed frequency divided by the complete eligible denominator. | Omitted categories are disclosed with `omittedFrequencyRows`. |
| Multiple-selection respondent percentage | Respondents selecting an option divided by eligible respondents. | Sum can exceed 100%. |
| Multiple-selection share | Option selections divided by total selections. | Separate from respondent percentage. |
| GPS recorded | A response has latitude or longitude populated. | Availability, not validity. |
| GPS valid | Both coordinates parse as finite numbers. | No new accuracy threshold is applied. |
| Numeric standard deviation | Population standard deviation. | Method is returned as metadata. |

Historical questionnaire metadata that cannot establish eligibility is disclosed rather than guessed.
