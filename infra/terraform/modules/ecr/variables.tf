variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "repositories" {
  type = set(string)
}

variable "image_retention_count" {
  type    = number
  default = 30
}

variable "force_delete" {
  type    = bool
  default = false
}

variable "tags" {
  type    = map(string)
  default = {}
}
