variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "db_host" {
  type = string
}

variable "db_port" {
  type = number
}

variable "db_admin_username" {
  type = string
}

variable "db_admin_password" {
  type      = string
  sensitive = true
}

variable "service_database_users" {
  type = map(string)
}

variable "service_database_passwords" {
  type      = map(string)
  sensitive = true
}

variable "rabbitmq_url" {
  type      = string
  sensitive = true
}

variable "internal_api_token" {
  type      = string
  sensitive = true
}

variable "auth_jwt_secret" {
  type      = string
  sensitive = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
