terraform {
  # Both ends are set on purpose. Raising either is a decision, made by hand with
  # the steps in docs/dev/deploy.md ("Terraform とプロバイダを上げる").
  required_version = ">= 1.11, < 1.18"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75.0" # 6.75.x only; .terraform.lock.hcl pins the exact version and hashes
    }
  }

  # There is no backend block here on purpose. The state of this configuration
  # lives in the bucket it creates, so scripts/bootstrap.sh applies it once with
  # a local state, then adds backend_override.tf (not committed) and moves the
  # state into the bucket. The account ID in the bucket name stays out of this
  # public repository.
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project = "chord-rambler-bootstrap"
    }
  }
}
