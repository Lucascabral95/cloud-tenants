variable "project_name" {
  type    = string
  default = "cloudtenants"
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "state_bucket_name" {
  type = string
}

variable "lock_table_name" {
  type    = string
  default = "cloudtenants-terraform-locks"
}

variable "github_repository" {
  type        = string
  description = "GitHub repository in owner/name format."
}

variable "github_branch" {
  type    = string
  default = "main"
}
