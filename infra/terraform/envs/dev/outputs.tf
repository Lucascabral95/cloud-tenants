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

output "ecs_private_subnet_ids" {
  value = module.ecs.private_subnet_ids
}

output "ecs_security_group_ids" {
  value = module.ecs.security_group_ids
}

output "ecr_repository_urls" {
  value = module.ecr.repository_urls
}

output "db_migrator_task_definition_arn" {
  value = module.ecs.one_off_task_definition_arns["db-migrator"]
}

output "rds_endpoint" {
  value = module.rds.endpoint
}

output "secrets_prefix" {
  value = "/${var.project_name}/${var.environment}"
}
