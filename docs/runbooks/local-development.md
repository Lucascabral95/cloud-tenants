# Local Development Runbook

## Start Dependencies

```powershell
docker compose -f deploy/compose/docker-compose.yml up -d
```

## Stop Dependencies

```powershell
docker compose -f deploy/compose/docker-compose.yml down
```

## Health Checks

- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`
- RabbitMQ management: `http://localhost:15672`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`

## Development Order

1. Update contracts first.
2. Generate clients.
3. Implement service behavior.
4. Add unit tests.
5. Add integration or contract tests for cross-service behavior.
