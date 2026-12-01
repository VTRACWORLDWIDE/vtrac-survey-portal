# P3B.1 Validation Rule Library

Implemented categories: `required`, `numeric`, `text`, `category`, `duplicate`, `gps`, `datetime`, and `crossField`.

Supported parameters include numeric min/max, integer, positive/non-negative, text pattern, GPS accuracy threshold, interview duration bounds, and allowlisted comparison operators (`gt`, `gte`, `lt`, `lte`, `eq`, `neq`). Rule configuration is temporary in-session and may be exported by the caller; persistent rule storage is deferred to P3B.2.

Not implemented in this checkpoint: configurable outlier statistics, station geofences, date-period rules, conditional eligibility metadata reconstruction, and category standardisation persistence.
