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

variable "internal_api_token" {
  type      = string
  sensitive = true
}

variable "auth_jwt_secret" {
  type      = string
  sensitive = true
}

variable "stripe_secret_key" {
  type      = string
  sensitive = true
  default   = ""
}

variable "stripe_webhook_secret" {
  type      = string
  sensitive = true
  default   = ""
}

variable "stripe_pro_price_id" {
  type    = string
  default = ""
}

variable "stripe_enterprise_price_id" {
  type    = string
  default = ""
}

variable "stripe_success_url" {
  type    = string
  default = ""
}

variable "stripe_cancel_url" {
  type    = string
  default = ""
}

variable "stripe_portal_return_url" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
