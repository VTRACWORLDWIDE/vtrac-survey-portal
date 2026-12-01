# P3B.1 Quality Metric Dictionary

- `responsesEvaluated`: authorised responses included after active filters.
- `distinctResponsesWithFindings`: unique response IDs with one or more findings.
- `totalIssueOccurrences`: all finding rows; one response may contribute multiple issues.
- `responsesWithoutFindings`: evaluated responses minus distinct affected responses.
- `findingsTruncated`: true when the bounded response is limited to 5,000 findings.

No overall quality percentage is invented. Optional unanswered values are not failures; requiredness is taken from the current questionnaire structure and unknown historical eligibility is not reconstructed.
