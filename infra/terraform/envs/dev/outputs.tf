output "alb_dns_name" {
  value = module.alb.dns_name
}

output "web_url" {
  value = local.public_base_url
}

output "gateway_url" {
  value = "${local.public_base_url}/api/v1"
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "vpc_id" {
  value = module.network.vpc_id
}

output "alb_security_group_id" {
  value = module.security.alb_security_group_id
}

output "ecs_private_subnet_ids" {
  value = module.ecs.private_subnet_ids
}

output "ecs_security_group_ids" {
  value = module.ecs.security_group_ids
}

output "rds_security_group_id" {
  value = module.security.rds_security_group_id
}

output "ecr_repository_urls" {
  value = local.repository_urls
}

output "db_migrator_task_definition_arn" {
  value = module.ecs.one_off_task_definition_arns["db-migrator"]
}

output "rds_endpoint" {
  value = module.rds.endpoint
}

output "cache_endpoint" {
  value = module.cache.primary_endpoint_address
}

output "cache_port" {
  value = module.cache.port
}

output "mq_amqp_endpoint" {
  value = module.rabbitmq.amqp_endpoint
}

output "mq_console_url" {
  value = module.rabbitmq.console_url
}

output "secrets_prefix" {
  value = "/${var.project_name}/${var.environment}"
}
