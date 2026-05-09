locals {
  secret_prefix = "/${var.project_name}/${var.environment}"

  database_urls = {
    "auth-service"         = "postgresql://${var.service_database_users["auth-service"]}:${var.service_database_passwords["auth-service"]}@${var.db_host}:${var.db_port}/auth_db?schema=public&sslmode=require"
    "tenant-service"       = "postgresql://${var.service_database_users["tenant-service"]}:${var.service_database_passwords["tenant-service"]}@${var.db_host}:${var.db_port}/tenant_db?sslmode=require"
    "billing-service"      = "postgresql://${var.service_database_users["billing-service"]}:${var.service_database_passwords["billing-service"]}@${var.db_host}:${var.db_port}/billing_db?schema=public&sslmode=require"
    "usage-service"        = "postgresql://${var.service_database_users["usage-service"]}:${var.service_database_passwords["usage-service"]}@${var.db_host}:${var.db_port}/usage_db?sslmode=require"
    "project-service"      = "postgresql://${var.service_database_users["project-service"]}:${var.service_database_passwords["project-service"]}@${var.db_host}:${var.db_port}/project_db?sslmode=require"
    "audit-service"        = "postgresql://${var.service_database_users["audit-service"]}:${var.service_database_passwords["audit-service"]}@${var.db_host}:${var.db_port}/audit_db?sslmode=require"
    "saga-orchestrator"    = "postgresql://${var.service_database_users["saga-orchestrator"]}:${var.service_database_passwords["saga-orchestrator"]}@${var.db_host}:${var.db_port}/orchestrator_db?schema=public&sslmode=require"
    "notification-service" = "postgresql://${var.service_database_users["notification-service"]}:${var.service_database_passwords["notification-service"]}@${var.db_host}:${var.db_port}/notification_db?schema=public&sslmode=require"
  }

  payloads = {
    gateway = {
      INTERNAL_API_TOKEN = var.internal_api_token
    }
    "auth-service" = {
      AUTH_DATABASE_URL = local.database_urls["auth-service"]
      AUTH_JWT_SECRET   = var.auth_jwt_secret
      RABBITMQ_URL      = var.rabbitmq_url
    }
    "tenant-service" = {
      TENANT_DATABASE_URL = local.database_urls["tenant-service"]
    }
    "billing-service" = {
      BILLING_DATABASE_URL = local.database_urls["billing-service"]
      RABBITMQ_URL         = var.rabbitmq_url
    }
    "usage-service" = {
      USAGE_DATABASE_URL = local.database_urls["usage-service"]
      RABBITMQ_URL       = var.rabbitmq_url
    }
    "project-service" = {
      PROJECT_DATABASE_URL = local.database_urls["project-service"]
      RABBITMQ_URL         = var.rabbitmq_url
    }
    "audit-service" = {
      AUDIT_DATABASE_URL = local.database_urls["audit-service"]
      INTERNAL_API_TOKEN = var.internal_api_token
      RABBITMQ_URL       = var.rabbitmq_url
    }
    "saga-orchestrator" = {
      ORCHESTRATOR_DATABASE_URL = local.database_urls["saga-orchestrator"]
      RABBITMQ_URL              = var.rabbitmq_url
    }
    "db-migrator" = {
      PGHOST                   = var.db_host
      PGPORT                   = tostring(var.db_port)
      PGUSER                   = var.db_admin_username
      PGPASSWORD               = var.db_admin_password
      AUTH_DB_PASSWORD         = var.service_database_passwords["auth-service"]
      TENANT_DB_PASSWORD       = var.service_database_passwords["tenant-service"]
      BILLING_DB_PASSWORD      = var.service_database_passwords["billing-service"]
      USAGE_DB_PASSWORD        = var.service_database_passwords["usage-service"]
      PROJECT_DB_PASSWORD      = var.service_database_passwords["project-service"]
      AUDIT_DB_PASSWORD        = var.service_database_passwords["audit-service"]
      SAGA_DB_PASSWORD         = var.service_database_passwords["saga-orchestrator"]
      NOTIFICATION_DB_PASSWORD = var.service_database_passwords["notification-service"]
    }
  }

  payload_keys = {
    gateway             = ["INTERNAL_API_TOKEN"]
    "auth-service"      = ["AUTH_DATABASE_URL", "AUTH_JWT_SECRET", "RABBITMQ_URL"]
    "tenant-service"    = ["TENANT_DATABASE_URL"]
    "billing-service"   = ["BILLING_DATABASE_URL", "RABBITMQ_URL"]
    "usage-service"     = ["USAGE_DATABASE_URL", "RABBITMQ_URL"]
    "project-service"   = ["PROJECT_DATABASE_URL", "RABBITMQ_URL"]
    "audit-service"     = ["AUDIT_DATABASE_URL", "INTERNAL_API_TOKEN", "RABBITMQ_URL"]
    "saga-orchestrator" = ["ORCHESTRATOR_DATABASE_URL", "RABBITMQ_URL"]
    "db-migrator"       = ["PGHOST", "PGPORT", "PGUSER", "PGPASSWORD", "AUTH_DB_PASSWORD", "TENANT_DB_PASSWORD", "BILLING_DB_PASSWORD", "USAGE_DB_PASSWORD", "PROJECT_DB_PASSWORD", "AUDIT_DB_PASSWORD", "SAGA_DB_PASSWORD", "NOTIFICATION_DB_PASSWORD"]
  }
}

resource "aws_secretsmanager_secret" "service" {
  for_each = local.payloads

  name                    = "${local.secret_prefix}/${each.key}"
  recovery_window_in_days = 7

  tags = merge(var.tags, {
    Name    = "${var.project_name}-${var.environment}-${each.key}-secret"
    Service = each.key
  })
}

resource "aws_secretsmanager_secret_version" "service" {
  for_each = local.payloads

  secret_id     = aws_secretsmanager_secret.service[each.key].id
  secret_string = jsonencode(each.value)
}
