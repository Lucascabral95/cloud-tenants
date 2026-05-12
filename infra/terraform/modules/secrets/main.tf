# locals {
#   secret_prefix = "/${var.project_name}/${var.environment}"

#   database_urls = {
#     "auth-service"         = "postgresql://${var.service_database_users["auth-service"]}:${var.service_database_passwords["auth-service"]}@${var.db_host}:${var.db_port}/auth_db?schema=public&sslmode=require&uselibpqcompat=true"
#     "tenant-service"       = "postgresql://${var.service_database_users["tenant-service"]}:${var.service_database_passwords["tenant-service"]}@${var.db_host}:${var.db_port}/tenant_db?sslmode=require&uselibpqcompat=true"
#     "billing-service"      = "postgresql://${var.service_database_users["billing-service"]}:${var.service_database_passwords["billing-service"]}@${var.db_host}:${var.db_port}/billing_db?schema=public&sslmode=require&uselibpqcompat=true"
#     "usage-service"        = "postgresql://${var.service_database_users["usage-service"]}:${var.service_database_passwords["usage-service"]}@${var.db_host}:${var.db_port}/usage_db?sslmode=require&uselibpqcompat=true"
#     "project-service"      = "postgresql://${var.service_database_users["project-service"]}:${var.service_database_passwords["project-service"]}@${var.db_host}:${var.db_port}/project_db?sslmode=require&uselibpqcompat=true"
#     "audit-service"        = "postgresql://${var.service_database_users["audit-service"]}:${var.service_database_passwords["audit-service"]}@${var.db_host}:${var.db_port}/audit_db?sslmode=require&uselibpqcompat=true"
#     "saga-orchestrator"    = "postgresql://${var.service_database_users["saga-orchestrator"]}:${var.service_database_passwords["saga-orchestrator"]}@${var.db_host}:${var.db_port}/orchestrator_db?schema=public&sslmode=require&uselibpqcompat=true"
#     "notification-service" = "postgresql://${var.service_database_users["notification-service"]}:${var.service_database_passwords["notification-service"]}@${var.db_host}:${var.db_port}/notification_db?schema=public&sslmode=require&uselibpqcompat=true"
#   }

#   payloads = {
#     gateway = {
#       INTERNAL_API_TOKEN = var.internal_api_token
#     }
#     "auth-service" = {
#       AUTH_DATABASE_URL = local.database_urls["auth-service"]
#       AUTH_JWT_SECRET   = var.auth_jwt_secret
#     }
#     "tenant-service" = {
#       TENANT_DATABASE_URL = local.database_urls["tenant-service"]
#     }
#     "billing-service" = {
#       BILLING_DATABASE_URL = local.database_urls["billing-service"]
#     }
#     "usage-service" = {
#       USAGE_DATABASE_URL = local.database_urls["usage-service"]
#     }
#     "project-service" = {
#       PROJECT_DATABASE_URL = local.database_urls["project-service"]
#     }
#     "audit-service" = {
#       AUDIT_DATABASE_URL = local.database_urls["audit-service"]
#       INTERNAL_API_TOKEN = var.internal_api_token
#     }
#     "saga-orchestrator" = {
#       ORCHESTRATOR_DATABASE_URL = local.database_urls["saga-orchestrator"]
#     }
#     "db-migrator" = {
#       PGHOST                   = var.db_host
#       PGPORT                   = tostring(var.db_port)
#       PGSSLMODE                = "require"
#       PGUSER                   = var.db_admin_username
#       PGPASSWORD               = var.db_admin_password
#       AUTH_DB_PASSWORD         = var.service_database_passwords["auth-service"]
#       TENANT_DB_PASSWORD       = var.service_database_passwords["tenant-service"]
#       BILLING_DB_PASSWORD      = var.service_database_passwords["billing-service"]
#       USAGE_DB_PASSWORD        = var.service_database_passwords["usage-service"]
#       PROJECT_DB_PASSWORD      = var.service_database_passwords["project-service"]
#       AUDIT_DB_PASSWORD        = var.service_database_passwords["audit-service"]
#       SAGA_DB_PASSWORD         = var.service_database_passwords["saga-orchestrator"]
#       NOTIFICATION_DB_PASSWORD = var.service_database_passwords["notification-service"]
#     }
#   }

#   payload_keys = {
#     gateway             = ["INTERNAL_API_TOKEN"]
#     "auth-service"      = ["AUTH_DATABASE_URL", "AUTH_JWT_SECRET"]
#     "tenant-service"    = ["TENANT_DATABASE_URL"]
#     "billing-service"   = ["BILLING_DATABASE_URL"]
#     "usage-service"     = ["USAGE_DATABASE_URL"]
#     "project-service"   = ["PROJECT_DATABASE_URL"]
#     "audit-service"     = ["AUDIT_DATABASE_URL", "INTERNAL_API_TOKEN"]
#     "saga-orchestrator" = ["ORCHESTRATOR_DATABASE_URL"]
#     "db-migrator"       = ["PGHOST", "PGPORT", "PGSSLMODE", "PGUSER", "PGPASSWORD", "AUTH_DB_PASSWORD", "TENANT_DB_PASSWORD", "BILLING_DB_PASSWORD", "USAGE_DB_PASSWORD", "PROJECT_DB_PASSWORD", "AUDIT_DB_PASSWORD", "SAGA_DB_PASSWORD", "NOTIFICATION_DB_PASSWORD"]
#   }
# }

# resource "aws_secretsmanager_secret" "service" {
#   for_each = local.payloads

#   name                    = "${local.secret_prefix}/${each.key}"
#   recovery_window_in_days = 7

#   tags = merge(var.tags, {
#     Name    = "${var.project_name}-${var.environment}-${each.key}-secret"
#     Service = each.key
#   })
# }

# resource "aws_secretsmanager_secret_version" "service" {
#   for_each = local.payloads

#   secret_id     = aws_secretsmanager_secret.service[each.key].id
#   secret_string = jsonencode(each.value)
# }
locals {
  secret_prefix = "/${var.project_name}/${var.environment}"

  node_database_urls = {
    "auth-service"      = "postgresql://${var.service_database_users["auth-service"]}:${var.service_database_passwords["auth-service"]}@${var.db_host}:${var.db_port}/auth_db"
    "billing-service"   = "postgresql://${var.service_database_users["billing-service"]}:${var.service_database_passwords["billing-service"]}@${var.db_host}:${var.db_port}/billing_db"
    "saga-orchestrator" = "postgresql://${var.service_database_users["saga-orchestrator"]}:${var.service_database_passwords["saga-orchestrator"]}@${var.db_host}:${var.db_port}/orchestrator_db"
  }

  pgx_database_urls = {
    "tenant-service"  = "postgresql://${var.service_database_users["tenant-service"]}:${var.service_database_passwords["tenant-service"]}@${var.db_host}:${var.db_port}/tenant_db?sslmode=require"
    "usage-service"   = "postgresql://${var.service_database_users["usage-service"]}:${var.service_database_passwords["usage-service"]}@${var.db_host}:${var.db_port}/usage_db?sslmode=require"
    "project-service" = "postgresql://${var.service_database_users["project-service"]}:${var.service_database_passwords["project-service"]}@${var.db_host}:${var.db_port}/project_db?sslmode=require"
    "audit-service"   = "postgresql://${var.service_database_users["audit-service"]}:${var.service_database_passwords["audit-service"]}@${var.db_host}:${var.db_port}/audit_db?sslmode=require"
  }

  payloads = {
    gateway = {
      INTERNAL_API_TOKEN = var.internal_api_token
    }

    "auth-service" = {
      AUTH_DATABASE_URL = local.node_database_urls["auth-service"]
      AUTH_JWT_SECRET   = var.auth_jwt_secret
    }

    "tenant-service" = {
      TENANT_DATABASE_URL = local.pgx_database_urls["tenant-service"]
    }

    "billing-service" = {
      BILLING_DATABASE_URL       = local.node_database_urls["billing-service"]
      STRIPE_SECRET_KEY          = var.stripe_secret_key
      STRIPE_WEBHOOK_SECRET      = var.stripe_webhook_secret
      STRIPE_PRO_PRICE_ID        = var.stripe_pro_price_id
      STRIPE_ENTERPRISE_PRICE_ID = var.stripe_enterprise_price_id
      STRIPE_SUCCESS_URL         = var.stripe_success_url
      STRIPE_CANCEL_URL          = var.stripe_cancel_url
      STRIPE_PORTAL_RETURN_URL   = var.stripe_portal_return_url
    }

    "usage-service" = {
      USAGE_DATABASE_URL = local.pgx_database_urls["usage-service"]
    }

    "project-service" = {
      PROJECT_DATABASE_URL = local.pgx_database_urls["project-service"]
    }

    "audit-service" = {
      AUDIT_DATABASE_URL = local.pgx_database_urls["audit-service"]
      INTERNAL_API_TOKEN = var.internal_api_token
    }

    "saga-orchestrator" = {
      ORCHESTRATOR_DATABASE_URL = local.node_database_urls["saga-orchestrator"]
    }

    "db-migrator" = {
      PGHOST              = var.db_host
      PGPORT              = tostring(var.db_port)
      PGSSLMODE           = "require"
      PGUSER              = var.db_admin_username
      PGPASSWORD          = var.db_admin_password
      AUTH_DB_PASSWORD    = var.service_database_passwords["auth-service"]
      TENANT_DB_PASSWORD  = var.service_database_passwords["tenant-service"]
      BILLING_DB_PASSWORD = var.service_database_passwords["billing-service"]
      USAGE_DB_PASSWORD   = var.service_database_passwords["usage-service"]
      PROJECT_DB_PASSWORD = var.service_database_passwords["project-service"]
      AUDIT_DB_PASSWORD   = var.service_database_passwords["audit-service"]
      SAGA_DB_PASSWORD    = var.service_database_passwords["saga-orchestrator"]
    }
  }

  payload_keys = {
    gateway          = ["INTERNAL_API_TOKEN"]
    "auth-service"   = ["AUTH_DATABASE_URL", "AUTH_JWT_SECRET"]
    "tenant-service" = ["TENANT_DATABASE_URL"]
    "billing-service" = [
      "BILLING_DATABASE_URL",
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
      "STRIPE_PRO_PRICE_ID",
      "STRIPE_ENTERPRISE_PRICE_ID",
      "STRIPE_SUCCESS_URL",
      "STRIPE_CANCEL_URL",
      "STRIPE_PORTAL_RETURN_URL",
    ]
    "usage-service"     = ["USAGE_DATABASE_URL"]
    "project-service"   = ["PROJECT_DATABASE_URL"]
    "audit-service"     = ["AUDIT_DATABASE_URL", "INTERNAL_API_TOKEN"]
    "saga-orchestrator" = ["ORCHESTRATOR_DATABASE_URL"]
    "db-migrator" = [
      "PGHOST",
      "PGPORT",
      "PGSSLMODE",
      "PGUSER",
      "PGPASSWORD",
      "AUTH_DB_PASSWORD",
      "TENANT_DB_PASSWORD",
      "BILLING_DB_PASSWORD",
      "USAGE_DB_PASSWORD",
      "PROJECT_DB_PASSWORD",
      "AUDIT_DB_PASSWORD",
      "SAGA_DB_PASSWORD",
    ]
  }
}

resource "aws_secretsmanager_secret" "service" {
  for_each = local.payloads

  name_prefix             = "${local.secret_prefix}/${each.key}-"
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
