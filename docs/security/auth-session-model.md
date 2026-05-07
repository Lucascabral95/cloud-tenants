# Auth Session Model

CloudTenants uses short-lived access tokens and rotatable refresh sessions.

## Login

1. Browser submits credentials to the Next.js BFF.
2. BFF calls the Gateway.
3. Gateway delegates credential and membership validation to Auth.
4. Auth returns an access token and an opaque refresh token.
5. BFF stores both tokens as httpOnly cookies.

## Access Token

- Short-lived.
- Carries identity and tenant context needed by the Gateway.
- Must not be stored in localStorage.
- Expiration should trigger one refresh attempt from the BFF.

## Refresh Token

- Opaque random value.
- Stored hashed in `auth_db`.
- Rotated on refresh.
- Revoked on logout.
- Reuse of revoked or rotated tokens should fail.

## Logout

Logout clears cookies and revokes the current refresh session. A cleared browser cookie alone is not enough; server-side revocation is required.

## Failure Cases

- Invalid credentials: `401`.
- Unknown tenant slug: `404`.
- Valid user without tenant membership: `401` or `403`, depending on Gateway/Auth semantics.
- Expired access token with valid refresh token: rotate and continue.
- Expired or revoked refresh token: clear session and require login.
