# P3B.1 Validation Engine Architecture

`backend/src/dataQuality.js` evaluates validated rule objects against an authorised response snapshot. The engine supports required, numeric, text, category, duplicate, GPS, date/time and structured cross-field rules. It returns deterministic finding references, issue counts, response counts, rule versions, explanations and non-persistent correction placeholders.

Rules are allowlisted and bounded. No SQL, JavaScript or executable expressions are accepted. The API loads questionnaire structure from the selected project, applies project/date/location/enumerator filters, and never updates survey tables.
