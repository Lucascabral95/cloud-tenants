locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

resource "aws_elasticache_subnet_group" "this" {
  name       = "${local.name_prefix}-cache"
  subnet_ids = var.subnet_ids

  tags = merge(var.tags, {
    Name = "${local.name_prefix}-cache-subnets"
  })
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = "${local.name_prefix}-cache"
  description          = "CloudTenants private cache"

  engine                       = "redis"
  engine_version               = var.engine_version
  node_type                    = var.node_type
  num_cache_clusters           = 1
  port                         = 6379
  subnet_group_name            = aws_elasticache_subnet_group.this.name
  security_group_ids           = var.security_group_ids
  at_rest_encryption_enabled   = true
  transit_encryption_enabled   = false
  automatic_failover_enabled   = false
  apply_immediately            = true

  tags = merge(var.tags, {
    Name = "${local.name_prefix}-cache"
  })
}
