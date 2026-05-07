# Auth Debugging Runbook

Use this when login, refresh, logout, or route protection behaves incorrectly.

## Symptoms

- Login returns `401`.
- Login returns `404` for workspace.
- Browser enters private route and then shows expired access token.
- Logout clears UI but session remains valid.
- Register succeeds but login cannot find membership.

## Checks

1. Confirm `auth-service` and `gateway` containers are running.
2. Confirm auth migrations are applied.
3. Confirm browser cookies include `ct_access_token` or `ct_refresh_token` after login.
4. Confirm `/api/auth/session` can refresh once if access expired.
5. Confirm the user has active membership in the requested workspace.

## Useful Commands

```powershell
docker compose -f deploy/compose/docker-compose.yml logs gateway
docker compose -f deploy/compose/docker-compose.yml logs auth-service
make db-migrate-auth
```

## Expected Behavior

- Random credentials must fail.
- Expired access token with valid refresh token should refresh automatically.
- Revoked or expired refresh token should clear session and require login.
- Logged-in users should not access `/auth/login` or `/auth/register`.
- Logged-out users should not access private routes.
