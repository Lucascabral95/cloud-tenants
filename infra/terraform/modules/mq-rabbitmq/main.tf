locals {
  name_prefix = "${var.project_name}-${var.environment}"
  subnet_ids  = var.deployment_mode == "SINGLE_INSTANCE" ? [var.subnet_ids[0]] : var.subnet_ids
}

resource "aws_mq_broker" "this" {
  broker_name = "${local.name_prefix}-rabbitmq"

  engine_type        = "RabbitMQ"
  engine_version     = var.engine_version
  host_instance_type = var.host_instance_type
  deployment_mode    = var.deployment_mode

  publicly_accessible        = false
  subnet_ids                 = local.subnet_ids
  security_groups            = var.security_group_ids
  auto_minor_version_upgrade = true
  apply_immediately          = true

  user {
    username = var.username
    password = var.password
  }

  logs {
    general = true
  }

  tags = merge(var.tags, {
    Name = "${local.name_prefix}-rabbitmq"
  })
}
