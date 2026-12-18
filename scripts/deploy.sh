#!/usr/bin/env bash
# Deploys the two images to ECS with deploy/terraform (docs/dev/deploy.md).
# Usage: scripts/deploy.sh bootstrap|apply|plan|destroy
#   bootstrap  create the S3 bucket for the Terraform state (once per account)
#   apply      build and push the images of HEAD, then apply
#   plan       show what apply would change for HEAD
#   destroy    remove everything Terraform made; the state bucket stays
# AWS_PROFILE picks the account (default isucon2026); AWS_REGION the region.
set -euo pipefail
cd "$(dirname "$0")/.."

export AWS_PROFILE="${AWS_PROFILE:-isucon2026}"
export AWS_REGION="${AWS_REGION:-ap-northeast-1}"
TF_DIR=deploy/terraform

account() { aws sts get-caller-identity --query Account --output text; }
# The bucket name holds the account ID, so it is worked out here and never committed.
state_bucket() { echo "chord-rambler-tfstate-$(account)-$AWS_REGION"; }

tf() { terraform -chdir="$TF_DIR" "$@"; }

tf_init() {
  tf init -input=false -reconfigure \
    -backend-config="bucket=$(state_bucket)" \
    -backend-config="region=$AWS_REGION" >/dev/null
}

# The image tag is the commit; a dirty tree would push something no commit holds.
image_tag() {
  if [ -n "$(git status --porcelain)" ]; then
    echo "deploy: the working tree has changes; commit them first" >&2
    exit 1
  fi
  git rev-parse --short HEAD
}

bootstrap() {
  local bucket
  bucket="$(state_bucket)"
  if aws s3api head-bucket --bucket "$bucket" 2>/dev/null; then
    echo "deploy: state bucket $bucket exists"
    return
  fi
  aws s3api create-bucket --bucket "$bucket" \
    --create-bucket-configuration "LocationConstraint=$AWS_REGION" >/dev/null
  aws s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-versioning --bucket "$bucket" --versioning-configuration Status=Enabled
  aws s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  echo "deploy: created state bucket $bucket"
}

push_images() {
  local tag="$1" api web
  api="$(tf output -json repository_urls | jq -r .api):$tag"
  web="$(tf output -json repository_urls | jq -r .web):$tag"
  aws ecr get-login-password | docker login --username AWS --password-stdin "${api%%/*}" >/dev/null
  docker build --platform linux/arm64 --target api \
    --build-arg GO_VERSION="$(awk '$1 == "golang" { print $2 }' .tool-versions)" \
    --build-arg VERSION="$tag" -t "$api" .
  docker build --platform linux/arm64 --target web \
    --build-arg NODE_VERSION="$(awk '$1 == "nodejs" { print $2 }' .tool-versions)" \
    -t "$web" .
  docker push "$api"
  docker push "$web"
}

case "${1:-}" in
  bootstrap)
    bootstrap
    ;;
  apply)
    tag="$(image_tag)"
    tf_init
    # The repositories must exist before the images can be pushed, and the
    # service needs the images, so they are applied on their own first.
    tf apply -input=false -auto-approve -var "image_tag=$tag" -target=aws_ecr_repository.app
    push_images "$tag"
    tf apply -input=false -auto-approve -var "image_tag=$tag"
    echo "deploy: $(tf output -raw url) runs $tag"
    ;;
  plan)
    tag="$(image_tag)"
    tf_init
    tf plan -input=false -var "image_tag=$tag"
    ;;
  destroy)
    tf_init
    tf destroy -input=false -auto-approve -var "image_tag=unused"
    ;;
  *)
    sed -n '3,8p' "$0" >&2
    exit 2
    ;;
esac
