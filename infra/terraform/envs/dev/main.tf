# data "aws_caller_identity" "current" {}

# locals {
#   name_prefix       = "${var.project_name}-${var.environment}"
#   rabbitmq_username = "cloudtenants"

#   common_tags = {
#     Project     = var.project_name
#     Environment = var.environment
#     ManagedBy   = "terraform"
#   }

#   runtime_repositories = toset([
#     "web",
#     "gateway",
#     "auth-service",
#     "tenant-service",
#     "billing-service",
#     "usage-service",
#     "project-service",
#     "audit-service",
#     "saga-orchestrator",
#     "db-migrator"
#   ])

#   service_database_users = {
#     "auth-service"         = "auth_app"
#     "tenant-service"       = "tenant_app"
#     "billing-service"      = "billing_app"
#     "usage-service"        = "usage_app"
#     "project-service"      = "project_app"
#     "audit-service"        = "audit_app"
#     "saga-orchestrator"    = "saga_app"
#     "notification-service" = "notification_app"
#   }

#   service_discovery_domain = "${var.environment}.${var.project_name}.local"
#   public_base_url          = var.certificate_arn == null ? "http://${module.alb.dns_name}" : "https://${module.alb.dns_name}"
#   repository_urls = {
#     for service in local.runtime_repositories :
#     service => "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.aws_region}.amazonaws.com/${local.name_prefix}/${service}"
#   }

#   images = {
#     for service, repository_url in local.repository_urls :
#     service => "${repository_url}:${lookup(var.image_tags, service, "latest")}"
#   }
# }

# resource "random_password" "db_master" {
#   length           = 32
#   special          = true
#   override_special = "_-."
# }

# resource "random_password" "internal_api_token" {
#   length  = 48
#   special = false
# }

# resource "random_password" "auth_jwt_secret" {
#   length  = 64
#   special = false
# }

# resource "random_password" "rabbitmq_password" {
#   length           = 32
#   special          = true
#   override_special = "_-."
# }

# resource "random_password" "service_db" {
#   for_each = local.service_database_users

#   length           = 32
#   special          = true
#   override_special = "_-."
# }

# module "network" {
#   source = "../../modules/network"

#   project_name       = var.project_name
#   environment        = var.environment
#   vpc_cidr           = var.vpc_cidr
#   availability_zones = var.availability_zones
#   enable_nat_gateway = var.enable_nat_gateway
#   single_nat_gateway = var.single_nat_gateway
#   tags               = local.common_tags
# }

# module "security" {
#   source = "../../modules/security"

#   project_name             = var.project_name
#   environment              = var.environment
#   vpc_id                   = module.network.vpc_id
#   allowed_http_cidr_blocks = var.allowed_http_cidr_blocks
#   public_service_ports     = [3000, 8080]
#   tags                     = local.common_tags
# }

# module "rds" {
#   source = "../../modules/rds-postgres"

#   project_name                 = var.project_name
#   environment                  = var.environment
#   subnet_ids                   = module.network.data_subnet_ids
#   security_group_ids           = [module.security.rds_security_group_id]
#   instance_class               = var.rds_instance_class
#   allocated_storage            = var.rds_allocated_storage
#   max_allocated_storage        = var.rds_max_allocated_storage
#   master_username              = "cloudtenants_admin"
#   master_password              = random_password.db_master.result
#   backup_retention_days        = var.rds_backup_retention_days
#   performance_insights_enabled = var.rds_performance_insights_enabled
#   multi_az                     = var.rds_multi_az
#   deletion_protection          = var.rds_deletion_protection
#   skip_final_snapshot          = !var.rds_deletion_protection
#   tags                         = local.common_tags
# }

# module "secrets" {
#   source = "../../modules/secrets"

#   project_name           = var.project_name
#   environment            = var.environment
#   db_host                = module.rds.address
#   db_port                = module.rds.port
#   db_admin_username      = "cloudtenants_admin"
#   db_admin_password      = random_password.db_master.result
#   service_database_users = local.service_database_users
#   service_database_passwords = {
#     for service, password in random_password.service_db : service => password.result
#   }
#   internal_api_token = random_password.internal_api_token.result
#   auth_jwt_secret    = random_password.auth_jwt_secret.result
#   tags               = local.common_tags
# }

# module "cache" {
#   source = "../../modules/cache"

#   project_name       = var.project_name
#   environment        = var.environment
#   subnet_ids         = module.network.data_subnet_ids
#   security_group_ids = [module.security.cache_security_group_id]
#   node_type          = var.cache_node_type
#   engine_version     = var.cache_engine_version
#   tags               = local.common_tags
# }

# module "rabbitmq" {
#   source = "../../modules/mq-rabbitmq"

#   project_name       = var.project_name
#   environment        = var.environment
#   subnet_ids         = module.network.data_subnet_ids
#   security_group_ids = [module.security.mq_security_group_id]
#   username           = local.rabbitmq_username
#   password           = random_password.rabbitmq_password.result
#   engine_version     = var.mq_engine_version
#   host_instance_type = var.mq_host_instance_type
#   deployment_mode    = var.mq_deployment_mode
#   tags               = local.common_tags
# }

# module "alb" {
#   source = "../../modules/alb"

#   project_name       = var.project_name
#   environment        = var.environment
#   vpc_id             = module.network.vpc_id
#   subnet_ids         = module.network.public_subnet_ids
#   security_group_ids = [module.security.alb_security_group_id]
#   certificate_arn    = var.certificate_arn
#   tags               = local.common_tags
# }

# module "ecs" {
#   source = "../../modules/ecs"

#   project_name             = var.project_name
#   environment              = var.environment
#   aws_region               = var.aws_region
#   vpc_id                   = module.network.vpc_id
#   private_subnet_ids       = module.network.private_subnet_ids
#   security_group_ids       = [module.security.ecs_security_group_id]
#   public_target_group_arns = module.alb.target_group_arns
#   log_retention_days       = var.log_retention_days
#   tags                     = local.common_tags

#   services = {
#     web = {
#       image          = local.images["web"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 3000
#       health_path    = "/health"
#       environment = {
#         NODE_ENV                  = "production"
#         HOSTNAME                  = "0.0.0.0"
#         PORT                      = "3000"
#         NEXT_PUBLIC_DEMO_FALLBACK = "false"
#         NEXT_PUBLIC_GATEWAY_URL   = "${local.public_base_url}/api/v1"
#         GATEWAY_INTERNAL_URL      = "http://gateway.${local.service_discovery_domain}:8080/api/v1"
#       }
#       secrets = {}
#     }
#     gateway = {
#       image          = local.images["gateway"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 4
#       container_port = 8080
#       health_path    = "/health"
#       environment = {
#         SERVICE_NAME      = "gateway"
#         GATEWAY_HTTP_ADDR = ":8080"
#         AUTH_HTTP_URL     = "http://auth-service.${local.service_discovery_domain}:3002"
#         BILLING_HTTP_URL  = "http://billing-service.${local.service_discovery_domain}:3003"
#         PROJECT_HTTP_URL  = "http://project-service.${local.service_discovery_domain}:8084"
#         USAGE_HTTP_URL    = "http://usage-service.${local.service_discovery_domain}:8083"
#         AUDIT_HTTP_URL    = "http://audit-service.${local.service_discovery_domain}:8085"
#       }
#       secrets = module.secrets.secret_value_from["gateway"]
#     }
#     "auth-service" = {
#       image          = local.images["auth-service"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 3002
#       health_path    = "/health"
#       environment = {
#         AUTH_HTTP_PORT                 = "3002"
#         AUTH_ACCESS_TOKEN_TTL_SECONDS  = "900"
#         AUTH_REFRESH_TOKEN_TTL_SECONDS = "604800"
#       }
#       secrets = module.secrets.secret_value_from["auth-service"]
#     }
#     "tenant-service" = {
#       image          = local.images["tenant-service"]
#       cpu            = 256
#       memory         = 512
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 8082
#       health_path    = "/health"
#       environment = {
#         TENANT_HTTP_ADDR = ":8082"
#       }
#       secrets = module.secrets.secret_value_from["tenant-service"]
#     }
#     "billing-service" = {
#       image          = local.images["billing-service"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 3003
#       health_path    = "/health"
#       environment = {
#         BILLING_HTTP_PORT = "3003"
#       }
#       secrets = module.secrets.secret_value_from["billing-service"]
#     }
#     "usage-service" = {
#       image          = local.images["usage-service"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 8083
#       health_path    = "/health"
#       environment = {
#         USAGE_HTTP_ADDR = ":8083"
#       }
#       secrets = module.secrets.secret_value_from["usage-service"]
#     }
#     "project-service" = {
#       image          = local.images["project-service"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 8084
#       health_path    = "/health"
#       environment = {
#         PROJECT_HTTP_ADDR = ":8084"
#       }
#       secrets = module.secrets.secret_value_from["project-service"]
#     }
#     "audit-service" = {
#       image          = local.images["audit-service"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 3
#       container_port = 8085
#       health_path    = "/health"
#       environment = {
#         AUDIT_HTTP_ADDR = ":8085"
#       }
#       secrets = module.secrets.secret_value_from["audit-service"]
#     }
#     "saga-orchestrator" = {
#       image          = local.images["saga-orchestrator"]
#       cpu            = 512
#       memory         = 1024
#       desired_count  = var.desired_count_default
#       min_capacity   = 1
#       max_capacity   = 2
#       container_port = 3004
#       health_path    = "/health"
#       environment = {
#         SAGA_HTTP_PORT = "3004"
#       }
#       secrets = module.secrets.secret_value_from["saga-orchestrator"]
#     }
#   }

#   one_off_tasks = {
#     "db-migrator" = {
#       image       = local.images["db-migrator"]
#       cpu         = 512
#       memory      = 1024
#       command     = []
#       environment = {}
#       secrets     = module.secrets.secret_value_from["db-migrator"]
#     }
#   }
# }

data "aws_caller_identity" "current" {}

locals {
  name_prefix       = "${var.project_name}-${var.environment}"
  rabbitmq_username = "cloudtenants"

  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "terraform"
  }

  runtime_repositories = toset([
    "web",
    "gateway",
    "auth-service",
    "tenant-service",
    "billing-service",
    "usage-service",
    "project-service",
    "audit-service",
    "saga-orchestrator",
    "db-migrator"
  ])

  service_database_users = {
    "auth-service"      = "auth_app"
    "tenant-service"    = "tenant_app"
    "billing-service"   = "billing_app"
    "usage-service"     = "usage_app"
    "project-service"   = "project_app"
    "audit-service"     = "audit_app"
    "saga-orchestrator" = "saga_app"
  }

  service_discovery_domain = "${var.environment}.${var.project_name}.local"
  public_base_url          = var.certificate_arn == null ? "http://${module.alb.dns_name}" : "https://${module.alb.dns_name}"

  repository_urls = {
    for service in local.runtime_repositories :
    service => "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.aws_region}.amazonaws.com/${local.name_prefix}/${service}"
  }

  images = {
    for service, repository_url in local.repository_urls :
    service => "${repository_url}:${lookup(var.image_tags, service, "latest")}"
  }
}

resource "random_password" "db_master" {
  length           = 32
  special          = true
  override_special = "_-."
}

resource "random_password" "internal_api_token" {
  length  = 48
  special = false
}

resource "random_password" "auth_jwt_secret" {
  length  = 64
  special = false
}

resource "random_password" "rabbitmq_password" {
  length           = 32
  special          = true
  override_special = "_-."
}

resource "random_password" "service_db" {
  for_each = local.service_database_users

  length           = 32
  special          = true
  override_special = "_-."
}

module "network" {
  source = "../../modules/network"

  project_name       = var.project_name
  environment        = var.environment
  vpc_cidr           = var.vpc_cidr
  availability_zones = var.availability_zones
  enable_nat_gateway = var.enable_nat_gateway
  single_nat_gateway = var.single_nat_gateway
  tags               = local.common_tags
}

module "security" {
  source = "../../modules/security"

  project_name             = var.project_name
  environment              = var.environment
  vpc_id                   = module.network.vpc_id
  allowed_http_cidr_blocks = var.allowed_http_cidr_blocks
  public_service_ports     = [3000, 8080]
  tags                     = local.common_tags
}

module "ecr" {
  source = "../../modules/ecr"

  project_name = var.project_name
  environment  = var.environment
  repositories = local.runtime_repositories
  force_delete = var.ecr_force_delete
  tags         = local.common_tags
}

module "rds" {
  source = "../../modules/rds-postgres"

  project_name                 = var.project_name
  environment                  = var.environment
  subnet_ids                   = module.network.data_subnet_ids
  security_group_ids           = [module.security.rds_security_group_id]
  instance_class               = var.rds_instance_class
  allocated_storage            = var.rds_allocated_storage
  max_allocated_storage        = var.rds_max_allocated_storage
  master_username              = "cloudtenants_admin"
  master_password              = random_password.db_master.result
  backup_retention_days        = var.rds_backup_retention_days
  performance_insights_enabled = var.rds_performance_insights_enabled
  multi_az                     = var.rds_multi_az
  deletion_protection          = var.rds_deletion_protection
  skip_final_snapshot          = !var.rds_deletion_protection
  tags                         = local.common_tags
}

module "secrets" {
  source = "../../modules/secrets"

  project_name      = var.project_name
  environment       = var.environment
  db_host           = module.rds.address
  db_port           = module.rds.port
  db_admin_username = "cloudtenants_admin"
  db_admin_password = random_password.db_master.result

  service_database_users = local.service_database_users

  service_database_passwords = {
    for service, password in random_password.service_db :
    service => password.result
  }

  internal_api_token         = random_password.internal_api_token.result
  auth_jwt_secret            = random_password.auth_jwt_secret.result
  stripe_secret_key          = var.stripe_secret_key
  stripe_webhook_secret      = var.stripe_webhook_secret
  stripe_pro_price_id        = var.stripe_pro_price_id
  stripe_enterprise_price_id = var.stripe_enterprise_price_id
  stripe_success_url         = var.stripe_success_url != "" ? var.stripe_success_url : "${local.public_base_url}/billing?checkout=success"
  stripe_cancel_url          = var.stripe_cancel_url != "" ? var.stripe_cancel_url : "${local.public_base_url}/billing?checkout=cancel"
  stripe_portal_return_url   = var.stripe_portal_return_url != "" ? var.stripe_portal_return_url : "${local.public_base_url}/billing"
  tags                       = local.common_tags
}

module "cache" {
  source = "../../modules/cache"

  project_name       = var.project_name
  environment        = var.environment
  subnet_ids         = module.network.data_subnet_ids
  security_group_ids = [module.security.cache_security_group_id]
  node_type          = var.cache_node_type
  engine_version     = var.cache_engine_version
  tags               = local.common_tags
}

module "rabbitmq" {
  source = "../../modules/mq-rabbitmq"

  project_name       = var.project_name
  environment        = var.environment
  subnet_ids         = module.network.data_subnet_ids
  security_group_ids = [module.security.mq_security_group_id]
  username           = local.rabbitmq_username
  password           = random_password.rabbitmq_password.result
  engine_version     = var.mq_engine_version
  host_instance_type = var.mq_host_instance_type
  deployment_mode    = var.mq_deployment_mode
  tags               = local.common_tags
}

module "alb" {
  source = "../../modules/alb"

  project_name       = var.project_name
  environment        = var.environment
  vpc_id             = module.network.vpc_id
  subnet_ids         = module.network.public_subnet_ids
  security_group_ids = [module.security.alb_security_group_id]
  certificate_arn    = var.certificate_arn
  tags               = local.common_tags
}

module "ecs" {
  source = "../../modules/ecs"

  project_name             = var.project_name
  environment              = var.environment
  aws_region               = var.aws_region
  vpc_id                   = module.network.vpc_id
  private_subnet_ids       = module.network.private_subnet_ids
  security_group_ids       = [module.security.ecs_security_group_id]
  public_target_group_arns = module.alb.target_group_arns
  log_retention_days       = var.log_retention_days
  tags                     = local.common_tags

  services = {
    web = {
      image          = local.images["web"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 3000
      health_path    = "/health"

      environment = {
        NODE_ENV                  = "production"
        HOSTNAME                  = "0.0.0.0"
        PORT                      = "3000"
        AUTH_COOKIE_SECURE        = var.certificate_arn == null ? "false" : "true"
        NEXT_PUBLIC_DEMO_FALLBACK = "false"
        NEXT_PUBLIC_GATEWAY_URL   = "${local.public_base_url}/api/v1"
        GATEWAY_INTERNAL_URL      = "http://gateway.${local.service_discovery_domain}:8080/api/v1"
      }

      secrets = {}
    }

    gateway = {
      image          = local.images["gateway"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 4
      container_port = 8080
      health_path    = "/health"

      environment = {
        SERVICE_NAME      = "gateway"
        GATEWAY_HTTP_ADDR = ":8080"
        AUTH_HTTP_URL     = "http://auth-service.${local.service_discovery_domain}:3002"
        BILLING_HTTP_URL  = "http://billing-service.${local.service_discovery_domain}:3003"
        PROJECT_HTTP_URL  = "http://project-service.${local.service_discovery_domain}:8084"
        USAGE_HTTP_URL    = "http://usage-service.${local.service_discovery_domain}:8083"
        AUDIT_HTTP_URL    = "http://audit-service.${local.service_discovery_domain}:8085"
      }

      secrets = lookup(module.secrets.secret_value_from, "gateway", {})
    }

    "auth-service" = {
      image          = local.images["auth-service"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 3002
      health_path    = "/health"

      environment = {
        AUTH_HTTP_PORT                 = "3002"
        AUTH_ACCESS_TOKEN_TTL_SECONDS  = "900"
        AUTH_REFRESH_TOKEN_TTL_SECONDS = "604800"
      }

      secrets = lookup(module.secrets.secret_value_from, "auth-service", {})
    }

    "tenant-service" = {
      image          = local.images["tenant-service"]
      cpu            = 256
      memory         = 512
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 8082
      health_path    = "/health"

      environment = {
        TENANT_HTTP_ADDR = ":8082"
      }

      secrets = lookup(module.secrets.secret_value_from, "tenant-service", {})
    }

    "billing-service" = {
      image          = local.images["billing-service"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 3003
      health_path    = "/health"

      environment = {
        BILLING_HTTP_PORT = "3003"
      }

      secrets = lookup(module.secrets.secret_value_from, "billing-service", {})
    }

    "usage-service" = {
      image          = local.images["usage-service"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 8083
      health_path    = "/health"

      environment = {
        USAGE_HTTP_ADDR = ":8083"
      }

      secrets = lookup(module.secrets.secret_value_from, "usage-service", {})
    }

    "project-service" = {
      image          = local.images["project-service"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 8084
      health_path    = "/health"

      environment = {
        PROJECT_HTTP_ADDR = ":8084"
      }

      secrets = lookup(module.secrets.secret_value_from, "project-service", {})
    }

    "audit-service" = {
      image          = local.images["audit-service"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 3
      container_port = 8085
      health_path    = "/health"

      environment = {
        AUDIT_HTTP_ADDR = ":8085"
      }

      secrets = lookup(module.secrets.secret_value_from, "audit-service", {})
    }

    "saga-orchestrator" = {
      image          = local.images["saga-orchestrator"]
      cpu            = 512
      memory         = 1024
      desired_count  = var.desired_count_default
      min_capacity   = 1
      max_capacity   = 2
      container_port = 3004
      health_path    = "/health"

      environment = {
        SAGA_HTTP_PORT = "3004"
      }

      secrets = lookup(module.secrets.secret_value_from, "saga-orchestrator", {})
    }
  }

  one_off_tasks = {
    "db-migrator" = {
      image       = local.images["db-migrator"]
      cpu         = 512
      memory      = 1024
      command     = []
      environment = {}

      secrets = lookup(module.secrets.secret_value_from, "db-migrator", {})
    }
  }
}
