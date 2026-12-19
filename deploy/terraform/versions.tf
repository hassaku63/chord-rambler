terraform {
  # Both ends are set on purpose. Raising either is a decision, made by hand with
  # the steps in docs/dev/deploy.md ("Terraform とプロバイダを上げる").
  required_version = ">= 1.11, < 1.18"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75.0" # 6.75.x only; .terraform.lock.hcl pins the exact version and hashes
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.8.1" # 2.8.x only; see the aws provider above
    }
  }

  # The bucket and region come from `terraform init -backend-config` (scripts/deploy.sh),
  # so the account ID stays out of this public repository.
  backend "s3" {
    key          = "chord-rambler/terraform.tfstate"
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project = var.name
    }
  }
}
