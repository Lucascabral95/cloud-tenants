variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "allowed_http_cidr_blocks" {
  type    = list(string)
  default = ["0.0.0.0/0"]
}

variable "public_service_ports" {
  type    = list(number)
  default = [3000, 8080]
}

variable "tags" {
  type    = map(string)
  default = {}
}
