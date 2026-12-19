#!/usr/bin/env bash
# Builds with Terraform (deploy/bootstrap) what the remote state and the GitHub
# deploy stand on: the state bucket, the OIDC provider and the two roles
# (docs/dev/deploy.md). Run by a person, not by CI.
# Usage: scripts/bootstrap.sh plan|apply [terraform options]|output
#   plan    show what apply would change
#   apply   create or change it; asks first unless -auto-approve is given
#   output  print the role ARNs and the bucket
# The account is the one the AWS CLI is signed in to: set AWS_PROFILE, or have the
# credentials in the environment. AWS_REGION picks the region.
#
# The state of this configuration lives in the bucket it creates. The first time,
# it is applied with a local state, then moved into the bucket; after that every
# run reads it from the bucket. A bucket the older script made is imported.
set -euo pipefail
cd "$(dirname "$0")/.."

export AWS_REGION="${AWS_REGION:-ap-northeast-1}"
DIR=deploy/bootstrap
STATE_KEY=bootstrap/terraform.tfstate
OVERRIDE="$DIR/backend_override.tf"

if ! account="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)"; then
  echo "bootstrap: the AWS CLI has no usable credentials. Sign in and set AWS_PROFILE." >&2
  exit 1
fi
# The same name as deploy/bootstrap/state.tf and scripts/deploy.sh work out.
bucket="chord-rambler-tfstate-$account-$AWS_REGION"

tf() { terraform -chdir="$DIR" "$@"; }

bucket_exists() { aws s3api head-bucket --bucket "$bucket" 2>/dev/null; }
state_in_bucket() { aws s3api head-object --bucket "$bucket" --key "$STATE_KEY" >/dev/null 2>&1; }

# -lockfile=readonly: a provider that is not in .terraform.lock.hcl, or whose
# hash differs, stops the run instead of being trusted and recorded.
init_local() {
  rm -f "$OVERRIDE"
  tf init -input=false -reconfigure -lockfile=readonly >/dev/null
}

# The backend block is added here, not committed, so the bucket name (it holds
# the account ID) is not in the repository and a fresh clone can still be applied.
init_remote() {
  cat >"$OVERRIDE" <<'EOF'
terraform {
  backend "s3" {
    key          = "bootstrap/terraform.tfstate"
    use_lockfile = true
    encrypt      = true
  }
}
EOF
  tf init -input=false -lockfile=readonly \
    -backend-config="bucket=$bucket" -backend-config="region=$AWS_REGION" "$@" >/dev/null
}

migrate_to_bucket() {
  init_remote -migrate-state -force-copy
  rm -f "$DIR/terraform.tfstate" "$DIR/terraform.tfstate.backup"
  echo "bootstrap: the state moved to s3://$bucket/$STATE_KEY"
}

# Gets the working directory ready, and sets `mode` to remote or local.
prepare() {
  if state_in_bucket; then
    init_remote -reconfigure
    mode=remote
    return
  fi
  init_local
  mode=local
  # A bucket the older `deploy.sh bootstrap` made is taken over, not made again.
  if bucket_exists; then
    managed="$(tf state list 2>/dev/null || true)"
    if ! grep -qx 'aws_s3_bucket.state' <<<"$managed"; then
      tf import -input=false aws_s3_bucket.state "$bucket" >/dev/null
      echo "bootstrap: took over the existing bucket $bucket"
    fi
  fi
}

mode=local
cmd="${1:-}"
[ "$#" -gt 0 ] && shift

case "$cmd" in
  plan)
    prepare
    tf plan -input=false "$@"
    ;;
  apply)
    prepare
    tf apply "$@"
    if [ "$mode" = local ]; then
      migrate_to_bucket
    fi
    echo
    echo "bootstrap: set these in GitHub (docs/dev/deploy.md):"
    echo "  gh variable set AWS_PLAN_ROLE_ARN --body '$(tf output -raw plan_role_arn)'"
    echo "  gh variable set AWS_DEPLOY_ROLE_ARN --env production --body '$(tf output -raw deploy_role_arn)'"
    ;;
  output)
    prepare
    tf output
    ;;
  *)
    sed -n '5,9p' "$0" >&2
    exit 2
    ;;
esac
