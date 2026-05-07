# Security Policy

CloudTenants is a portfolio and engineering-quality reference project. Treat the repository as production-style code: do not commit real credentials, tokens, private keys, customer data, database dumps, or provider secrets.

## Supported Scope

Security expectations apply to:

- Web app and Next.js BFF route handlers.
- API Gateway public REST routes.
- Internal gRPC services.
- PostgreSQL schemas and migrations.
- RabbitMQ event contracts and consumers.
- CI/CD workflows and repository configuration.
- Docker Compose local runtime.

## Reporting Vulnerabilities

Do not open a public issue for sensitive reports. Use one of these channels:

- GitHub private security advisory for the repository, when available.
- A private maintainer contact configured by the repository owner.

Include:

- Affected service or endpoint.
- Reproduction steps.
- Expected and actual behavior.
- Impact assessment.
- Any relevant logs with secrets redacted.

## Secrets Policy

- `.env` is local-only and must not contain production secrets.
- `.env.example` and Docker Compose defaults are development placeholders only.
- Production values must come from a secret manager or GitHub Actions secrets.
- JWT private keys, refresh tokens, database passwords, RabbitMQ credentials, and internal API tokens must be rotated if exposed.
- CI logs must not print secrets or full connection strings with credentials.

## Authentication And Session Model

- Browser sessions use httpOnly cookies set by the Next.js BFF.
- Access tokens are short-lived.
- Refresh tokens are opaque, rotated, stored hashed server-side, and revocable.
- Logout revokes the active refresh session and clears browser cookies.
- Gateway and BFF must treat expired access tokens as refreshable only when a valid refresh cookie exists.

## Tenant Isolation

Every tenant-scoped operation must enforce tenant isolation at the backend layer, not only in the UI.

Required rules:

- Derive `tenant_id` from validated identity, not from arbitrary client input.
- Filter all tenant-owned SQL queries by `tenant_id`.
- Do not join across service-owned databases.
- Do not expose IDs from one tenant to another tenant through errors, facets, search results, or audit logs.
- Add integration tests for cross-tenant access when adding new tenant-scoped endpoints.

## Internal Service Protection

- Internal-only endpoints must require an internal token or remain unexposed to the host network.
- Gateway is the public backend entry point.
- Audit ingestion and service-to-service mutation routes must not be directly callable by browsers.
- Correlation IDs are safe to log; credentials and token payloads are not.

## Dependency And Container Security

Expected checks:

- Dependabot for npm, Go modules, Docker images, and GitHub Actions.
- CodeQL for Go and JavaScript/TypeScript.
- Secret scanning with GitHub native scanning and a repository scanner such as Gitleaks.
- Container scanning for release images.

Security scanners can be noisy. New blocking checks should first run in non-blocking or scheduled mode until the signal is stable.

## Local Development Warning

The Docker Compose stack intentionally uses predictable local credentials such as `cloudtenants/cloudtenants` and local service tokens. These are not production-safe and must never be copied to deployed environments.
