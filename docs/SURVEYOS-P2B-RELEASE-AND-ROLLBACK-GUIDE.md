# SurveyOS P2B release and rollback guide

This branch is preview-only and is not deployed. A future release should build the frontend, run the backend and browser suites, verify the P2A.1 checkpoint, and enable the preview entitlement only for named reviewers. Rollback is a code rollback to the previous branch/commit; no database rollback is required because P2B introduces no schema or data migration.
