#!/usr/bin/env bash
# Deploys the two images to ECS with deploy/terraform (docs/dev/deploy.md).
# Usage: scripts/deploy.sh apply|plan|destroy
#   apply      build and push the images of HEAD, then apply
#   plan       show what apply would change for HEAD
#   destroy    remove everything Terraform made; the state bucket stays
# The state bucket comes first: scripts/bootstrap.sh (once per account).
# The account is the one the AWS CLI is signed in to: set AWS_PROFILE, or have the
# credentials in the environment. AWS_REGION picks the region.
set -euo pipefail
cd "$(dirname "$0")/.."

export AWS_REGION="${AWS_REGION:-ap-northeast-1}"
TF_DIR=deploy/terraform

account() { aws sts get-caller-identity --query Account --output text; }
# The bucket name holds the account ID, so it is worked out here and never committed.
state_bucket() { echo "chord-rambler-tfstate-$(account)-$AWS_REGION"; }

tf() { terraform -chdir="$TF_DIR" "$@"; }

# A plain stop, instead of a bucket name made from nothing.
need_credentials() {
  if ! account >/dev/null 2>&1; then
    echo "deploy: the AWS CLI has no usable credentials. Sign in and set AWS_PROFILE." >&2
    exit 1
  fi
}

# -lockfile=readonly: a provider that is not in .terraform.lock.hcl, or whose
# hash differs, stops the run instead of being trusted and recorded.
tf_init() {
  tf init -input=false -reconfigure -lockfile=readonly \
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
  apply)
    need_credentials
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
    need_credentials
    tag="$(image_tag)"
    tf_init
    tf plan -input=false -var "image_tag=$tag"
    ;;
  destroy)
    need_credentials
    tf_init
    tf destroy -input=false -auto-approve -var "image_tag=unused"
    ;;
  *)
    sed -n '3,6p' "$0" >&2
    exit 2
    ;;
esac
