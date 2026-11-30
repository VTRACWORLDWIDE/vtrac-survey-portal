# SurveyOS P1 Release and Rollback Guide

No release or deployment was performed.

## Future Controlled Release

1. Review the evidence gallery and test report.
2. Rebase only after owner approval and rerun all tests.
3. Deploy code with preview disabled.
4. Smoke-test legacy admin and public survey routes.
5. Enable the server flag for named internal reviewers only.
6. Expand allowlisting only after approval.

## Rollback

1. Disable `SURVEYOS_ENTERPRISE_PREVIEW_ENABLED` and restart the API.
2. Confirm `/api/admin/me` returns `enterprisePreview: false`.
3. Confirm legacy admin and public survey routes.
4. If code rollback is required, revert the P1 commit through the normal release process.

No database rollback, migration reversal or data restoration is required because P1 adds no schema or data mutation.
