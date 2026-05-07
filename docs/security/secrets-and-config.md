# Secrets And Config

Configuration should be explicit, environment-specific, and safe to inspect.

## Local Development

`.env.example` and Docker Compose include local credentials for convenience. These values are not production secrets.

Examples of local-only values:

- `cloudtenants/cloudtenants` PostgreSQL credentials.
- `cloudtenants-internal-token`.
- RabbitMQ local username and password.
- Grafana local admin password.

## Production Expectations

Production deployments must provide:

- Database credentials from a secret manager.
- RabbitMQ credentials from a secret manager.
- JWT private/public keys from managed secrets or mounted secret files.
- Internal API tokens from managed secrets.
- Provider credentials through CI/CD environment secrets.

## Rotation

Rotate immediately if any of these are exposed:

- JWT private key.
- Refresh token signing or hashing secret, if added later.
- Database passwords.
- RabbitMQ passwords.
- Internal API token.
- Cloud provider credentials.

## CI

GitHub Actions should use repository or environment secrets. Workflows must avoid printing full connection strings, token values, or private keys.
