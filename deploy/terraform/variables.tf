variable "region" {
  description = "The AWS region to deploy to."
  type        = string
  default     = "ap-northeast-1"
}

variable "name" {
  description = "The name of every resource, and the value of their Project tag."
  type        = string
  default     = "chord-rambler-trial"
}

variable "image_tag" {
  description = "The tag of the web and api images in ECR: the commit's short SHA (scripts/deploy.sh sets it)."
  type        = string
}

variable "allowed_cidr" {
  description = "The addresses that may reach the load balancer (HTTPS, and HTTP to redirect)."
  type        = string
  default     = "0.0.0.0/0"
}
