FROM postgres:17-alpine

WORKDIR /app

COPY infra/docker/db-migrator/migrate.sh /app/migrate.sh
COPY apps/auth-service/migrations /app/migrations/auth-service
COPY apps/tenant-service/migrations /app/migrations/tenant-service
COPY apps/billing-service/migrations /app/migrations/billing-service
COPY apps/usage-service/migrations /app/migrations/usage-service
COPY apps/project-service/migrations /app/migrations/project-service
COPY apps/audit-service/migrations /app/migrations/audit-service
COPY apps/saga-orchestrator/migrations /app/migrations/saga-orchestrator
COPY apps/notification-service/migrations /app/migrations/notification-service

RUN chmod +x /app/migrate.sh

ENTRYPOINT ["/app/migrate.sh"]
