variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "security_group_ids" {
  type = list(string)
}

variable "username" {
  type = string
}

variable "password" {
  type      = string
  sensitive = true
}

variable "engine_version" {
  type    = string
  default = "3.13"
}

variable "host_instance_type" {
  type    = string
  default = "mq.t3.micro"
}

variable "deployment_mode" {
  type    = string
  default = "SINGLE_INSTANCE"
}

variable "tags" {
  type    = map(string)
  default = {}
}
