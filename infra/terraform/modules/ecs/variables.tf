variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "security_group_ids" {
  type = list(string)
}

variable "public_target_group_arns" {
  type    = map(string)
  default = {}
}

variable "services" {
  type = map(object({
    image          = string
    cpu            = number
    memory         = number
    desired_count  = number
    min_capacity   = number
    max_capacity   = number
    container_port = number
    health_path    = string
    environment    = map(string)
    secrets        = map(string)
  }))
}

variable "one_off_tasks" {
  type = map(object({
    image       = string
    cpu         = number
    memory      = number
    command     = list(string)
    environment = map(string)
    secrets     = map(string)
  }))
  default = {}
}

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "tags" {
  type    = map(string)
  default = {}
}
