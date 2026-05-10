variable "project_name" {
  type    = string
  default = "cloudtenants"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "availability_zones" {
  type    = list(string)
  default = ["us-east-1a", "us-east-1b"]
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "allowed_http_cidr_blocks" {
  type    = list(string)
  default = ["0.0.0.0/0"]
}

variable "certificate_arn" {
  type    = string
  default = null
}

variable "rds_instance_class" {
  type    = string
  default = "db.t3.micro"
}

variable "rds_allocated_storage" {
  type    = number
  default = 20
}

variable "rds_max_allocated_storage" {
  type    = number
  default = 100
}

variable "rds_backup_retention_days" {
  type    = number
  default = 1
}

variable "rds_performance_insights_enabled" {
  type    = bool
  default = false
}

variable "rds_multi_az" {
  type    = bool
  default = false
}

variable "rds_deletion_protection" {
  type    = bool
  default = false
}

variable "cache_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

variable "cache_engine_version" {
  type    = string
  default = "7.1"
}

variable "mq_engine_version" {
  type    = string
  default = "3.13"
}

variable "mq_host_instance_type" {
  type    = string
  default = "mq.m5.large"
}

variable "mq_deployment_mode" {
  type    = string
  default = "SINGLE_INSTANCE"
}

variable "image_tags" {
  type = map(string)
  default = {
    web                 = "latest"
    gateway             = "latest"
    "auth-service"      = "latest"
    "tenant-service"    = "latest"
    "billing-service"   = "latest"
    "usage-service"     = "latest"
    "project-service"   = "latest"
    "audit-service"     = "latest"
    "saga-orchestrator" = "latest"
    "db-migrator"       = "latest"
  }
}

variable "desired_count_default" {
  type    = number
  default = 1
}

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "cache_node_type" {
  type    = string
  default = "cache.t3.micro"
}

variable "mq_host_instance_type" {
  type    = string
  default = "mq.m5.large"
}

variable "enable_nat_gateway" {
  type    = bool
  default = true
}

variable "single_nat_gateway" {
  type    = bool
  default = true
}

variable "ecr_force_delete" {
  type    = bool
  default = true
}
