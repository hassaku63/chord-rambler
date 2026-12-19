variable "region" {
  description = "The AWS region of the state bucket and the roles' resources."
  type        = string
  default     = "ap-northeast-1"
}

variable "app_name" {
  description = "The name of every resource of deploy/terraform (its `name` variable). The deploy role may touch only resources that start with it."
  type        = string
  default     = "chord-rambler-trial"
}

variable "state_bucket_prefix" {
  description = "The state bucket is named <prefix>-<account ID>-<region>. scripts/deploy.sh builds the same name."
  type        = string
  default     = "chord-rambler-tfstate"
}

variable "app_state_key" {
  description = "The key of the state of deploy/terraform (its backend `key`)."
  type        = string
  default     = "chord-rambler/terraform.tfstate"
}

variable "github_owner" {
  description = "The GitHub account that owns the repository."
  type        = string
  default     = "hassaku63"
}

variable "github_repository" {
  description = "The GitHub repository that may assume the roles."
  type        = string
  default     = "chord-rambler"
}

# IDs do not change when an account or repository is renamed, or deleted and
# created again under the old name, so the trust policies check them as well as
# the names. Both are public: `gh api repos/<owner>/<repository>`.
variable "github_owner_id" {
  description = "The numeric ID of the GitHub account (repository_owner_id)."
  type        = string
  default     = "11898511"
}

variable "github_repository_id" {
  description = "The numeric ID of the GitHub repository (repository_id)."
  type        = string
  default     = "1458624887"
}

variable "github_environment" {
  description = "The GitHub environment the deploy job runs in. Its required reviewers are the approval of a deployment."
  type        = string
  default     = "production"
}

variable "deploy_workflow" {
  description = "The workflow file that plans and deploys. Only this file, on the default branch, may assume the deploy role."
  type        = string
  default     = ".github/workflows/deploy.yml"
}

variable "deploy_branch" {
  description = "The branch the deploy role trusts."
  type        = string
  default     = "main"
}

variable "existing_oidc_provider_arn" {
  description = "An account has one OIDC provider per issuer. Set this to the ARN of the GitHub one that is already there, and none is created."
  type        = string
  default     = null
}

variable "state_noncurrent_versions_kept" {
  description = "How many old versions of an object in the state bucket are kept."
  type        = number
  default     = 30
}
