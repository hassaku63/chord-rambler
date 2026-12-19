variable "region" {
  description = "The AWS region of the state bucket."
  type        = string
  default     = "ap-northeast-1"
}

variable "state_bucket_prefix" {
  description = "The state bucket is named <prefix>-<account ID>-<region>. scripts/deploy.sh builds the same name."
  type        = string
  default     = "chord-rambler-tfstate"
}

variable "state_noncurrent_versions_kept" {
  description = "How many old versions of an object in the state bucket are kept."
  type        = number
  default     = 30
}
