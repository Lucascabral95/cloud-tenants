output "cluster_name" {
  value = aws_ecs_cluster.this.name
}

output "cluster_arn" {
  value = aws_ecs_cluster.this.arn
}

output "service_discovery_namespace" {
  value = aws_service_discovery_private_dns_namespace.this.name
}

output "service_names" {
  value = {
    for name, service in aws_ecs_service.this : name => service.name
  }
}

output "one_off_task_definition_arns" {
  value = {
    for name, task in aws_ecs_task_definition.one_off : name => task.arn
  }
}

output "private_subnet_ids" {
  value = var.private_subnet_ids
}

output "security_group_ids" {
  value = var.security_group_ids
}
