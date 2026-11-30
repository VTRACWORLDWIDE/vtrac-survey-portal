# SurveyOS P1B Feature Flag and Legacy Compatibility

## Server Entitlement

Both conditions are required:

```env
SURVEYOS_ENTERPRISE_PREVIEW_ENABLED=true
SURVEYOS_ENTERPRISE_PREVIEW_USERS=admin,approved.user@example.com
```

The default is disabled. The server adds a signed `enterprisePreview` claim only for allowlisted usernames or emails. `/api/admin/me` revalidates the claim against current configuration. Browser storage alone cannot grant access.

## User Opt-in

An entitled user selects **Enterprise preview**. The preference is stored as `surveyosEnterprisePreview=enabled`. Unknown values, absent entitlement and expired/invalid sessions fall back to legacy mode. Logout preserves existing authentication semantics.

## Isolation

- `/admin`: preview may be selected by an entitled authenticated user.
- `/p/{slug}` and all public survey routes: never receive the preview root class.
- Existing routes, permissions and API calls: unchanged.
- Preview toggle: no project, questionnaire or response write.

## Rollback

Set `SURVEYOS_ENTERPRISE_PREVIEW_ENABLED=false` or remove the user from the allowlist, then restart the API. The next login/session validation uses legacy mode. No database restoration or schema rollback is needed.
