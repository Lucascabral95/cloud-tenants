#!/bin/sh
set -eu

required_env() {
  local name="$1"
  local value
  value="$(printenv "$name" || true)"
  if [ -z "$value" ]; then
    echo "Missing required environment variable: $name" >&2
    exit 1
  fi
}

required_env "PGHOST"
required_env "PGPORT"
required_env "PGUSER"
required_env "PGPASSWORD"
required_env "AUTH_DB_PASSWORD"
required_env "TENANT_DB_PASSWORD"
required_env "BILLING_DB_PASSWORD"
required_env "USAGE_DB_PASSWORD"
required_env "PROJECT_DB_PASSWORD"
required_env "AUDIT_DB_PASSWORD"
required_env "SAGA_DB_PASSWORD"

psql_base() {
  local database="$1"
  shift
  psql -v ON_ERROR_STOP=1 -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$database" "$@"
}

assert_target_database() {
  local service="$1"
  local database="$2"
  local actual_database

  if [ -z "$database" ] || [ "$database" = "postgres" ]; then
    echo "Refusing to migrate $service into database '$database'." >&2
    exit 1
  fi

  actual_database="$(psql_base "$database" -tAc "SELECT current_database();" | tr -d '[:space:]')"
  if [ "$actual_database" != "$database" ]; then
    echo "Refusing to migrate $service: expected database '$database' but psql connected to '$actual_database'." >&2
    exit 1
  fi
}

create_database_if_missing() {
  local database="$1"
  local exists
  exists="$(psql_base postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$database';" | tr -d '[:space:]')"
  if [ "$exists" != "1" ]; then
    echo "Creating database $database"
    psql_base postgres -c "CREATE DATABASE $database;"
  fi
}

ensure_migrations_table() {
  local database="$1"
  psql_base "$database" -c "
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);"
}

ensure_application_role() {
  local database="$1"
  local username="$2"
  local password="$3"
  local exists

  exists="$(psql_base postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname = '$username';" | tr -d '[:space:]')"
  if [ "$exists" != "1" ]; then
    echo "Creating database role $username"
    psql_base postgres -c "CREATE ROLE $username LOGIN PASSWORD '$password';"
  else
    psql_base postgres -c "ALTER ROLE $username WITH PASSWORD '$password';"
  fi

  psql_base "$database" -c "GRANT CONNECT ON DATABASE $database TO $username;"
}

grant_application_role() {
  local database="$1"
  local username="$2"

  psql_base "$database" -c "GRANT USAGE ON SCHEMA public TO $username;"
  psql_base "$database" -c "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $username;"
  psql_base "$database" -c "GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $username;"
  psql_base "$database" -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO $username;"
  psql_base "$database" -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO $username;"
}

migrate_service() {
  local service="$1"
  local database="$2"
  local path="$3"
  local username="$4"
  local password="$5"

  if [ ! -d "$path" ]; then
    echo "Skipping $service: migrations path not found"
    return
  fi

  create_database_if_missing "$database"
  assert_target_database "$service" "$database"
  ensure_application_role "$database" "$username" "$password"
  ensure_migrations_table "$database"

  echo "Migrating $service -> $database"
  find "$path" -maxdepth 1 -type f -name "*.sql" | sort | while read -r migration; do
    local version
    local checksum
    local current_checksum

    version="$(basename "$migration")"
    checksum="$(sha256sum "$migration" | awk '{print $1}')"
    current_checksum="$(psql_base "$database" -tAc "SELECT checksum FROM schema_migrations WHERE version = '$version';" | tr -d '[:space:]')"

    if [ -n "$current_checksum" ]; then
      if [ "$current_checksum" != "$checksum" ]; then
        echo "Migration $version was already applied with a different checksum in $database" >&2
        exit 1
      fi
      echo "  - $version already applied"
      continue
    fi

    echo "  - applying $version"
    psql_base "$database" -f "$migration"
    psql_base "$database" -c "INSERT INTO schema_migrations (version, checksum) VALUES ('$version', '$checksum');"
  done

  grant_application_role "$database" "$username"
}

migrate_service "auth" "auth_db" "/app/migrations/auth-service" "auth_app" "$AUTH_DB_PASSWORD"
migrate_service "tenant" "tenant_db" "/app/migrations/tenant-service" "tenant_app" "$TENANT_DB_PASSWORD"
migrate_service "billing" "billing_db" "/app/migrations/billing-service" "billing_app" "$BILLING_DB_PASSWORD"
migrate_service "usage" "usage_db" "/app/migrations/usage-service" "usage_app" "$USAGE_DB_PASSWORD"
migrate_service "project" "project_db" "/app/migrations/project-service" "project_app" "$PROJECT_DB_PASSWORD"
migrate_service "audit" "audit_db" "/app/migrations/audit-service" "audit_app" "$AUDIT_DB_PASSWORD"
migrate_service "saga" "orchestrator_db" "/app/migrations/saga-orchestrator" "saga_app" "$SAGA_DB_PASSWORD"

echo "Database migrations completed."
