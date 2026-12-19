# What GitHub Actions may do in this account, and nothing else. There are no
# access keys: a job asks GitHub for a token that says which repository, branch,
# workflow and environment it runs in, and AWS trades it for credentials that
# last an hour. Two roles, in two jobs: one reads (the plan, which runs on main),
# and only a deployment that a reviewer approved can write. No pull request gets
# either: deploy/terraform reads the Google client secret from Parameter Store, so
# a role that can plan can read it.

locals {
  oidc_host = "token.actions.githubusercontent.com"
  repo_slug = "${var.github_owner}/${var.github_repository}"

  # The sub claim of the token. This repository sends the immutable form, which has
  # the IDs in it (GitHub: Settings of the repository > Actions > OIDC, or
  # `gh api repos/<owner>/<repo>/actions/oidc/customization/sub`). A name in the
  # old form, repo:<owner>/<repo>:..., never matches it, and a repository that
  # takes the name of a deleted one does not match either.
  sub_prefix = "repo:${var.github_owner}@${var.github_owner_id}/${var.github_repository}@${var.github_repository_id}"

  oidc_provider_arn = coalesce(var.existing_oidc_provider_arn, one(aws_iam_openid_connect_provider.github[*].arn))

  arn_prefix = "arn:aws"
  in_region  = "${var.region}:${local.account_id}"

  # The one role deploy/terraform makes (its aws_iam_role.execution). Not a
  # pattern: "<app>-*" would also match the two roles below, and the deploy role
  # could rewrite its own trust policy.
  execution_role_arn = "${local.arn_prefix}:iam::${local.account_id}:role/${var.app_name}-exec"

  # The role of the pre sign-up Lambda (auth.tf), by name for the same reason.
  pre_sign_up_role_arn = "${local.arn_prefix}:iam::${local.account_id}:role/${var.app_name}-pre-sign-up"

  # The hosted zone of the screen's address; its ID is in Parameter Store (domain.tf).
  hosted_zone_arn = "${local.arn_prefix}:route53:::hostedzone/${data.aws_ssm_parameter.hosted_zone_id.insecure_value}"

  ecs_cluster_arn = "${local.arn_prefix}:ecs:${local.in_region}:cluster/${var.app_name}"
  ecs_service_arn = "${local.arn_prefix}:ecs:${local.in_region}:service/${var.app_name}/${var.app_name}"

  # Where deploy/terraform keeps its state and lock file.
  app_state_prefix = "${dirname(var.app_state_key)}/"
}

# Put there by hand before the first deploy (docs/dev/deploy.md), and not a secret.
data "aws_ssm_parameter" "hosted_zone_id" {
  name = "/${var.app_name}/hosted-zone-id"
}

# An account has one provider per issuer. AWS checks GitHub's certificate itself,
# so there is no thumbprint to keep up to date.
resource "aws_iam_openid_connect_provider" "github" {
  count = var.existing_oidc_provider_arn == null ? 1 : 0

  url            = "https://${local.oidc_host}"
  client_id_list = ["sts.amazonaws.com"]
}

# --- who may assume the roles ---------------------------------------------------

# The plan role: a run on the default branch of this repository, of this workflow
# file. Not a pull request: it could change the workflow and read what the role reads.
data "aws_iam_policy_document" "plan_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [local.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:repository_owner_id"
      values   = [var.github_owner_id]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:repository_id"
      values   = [var.github_repository_id]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:sub"
      values   = ["${local.sub_prefix}:ref:refs/heads/${var.deploy_branch}"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:job_workflow_ref"
      values   = ["${local.repo_slug}/${var.deploy_workflow}@refs/heads/${var.deploy_branch}"]
    }
  }
}

# The deploy role: only a job that runs in the environment, which waits for its
# reviewers, from this workflow file as it is on the default branch.
data "aws_iam_policy_document" "deploy_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [local.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:repository_owner_id"
      values   = [var.github_owner_id]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:repository_id"
      values   = [var.github_repository_id]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:sub"
      values   = ["${local.sub_prefix}:environment:${var.github_environment}"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:ref"
      values   = ["refs/heads/${var.deploy_branch}"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.oidc_host}:job_workflow_ref"
      values   = ["${local.repo_slug}/${var.deploy_workflow}@refs/heads/${var.deploy_branch}"]
    }
  }
}

# --- what the plan role may do: read ----------------------------------------------

# A plan refreshes every resource of deploy/terraform, so it needs to read them
# all, and the state. Reads are allowed by service (Describe, Get, List), limited
# by resource where AWS lets them be. It cannot write the state, so a plan runs
# with -lock=false. What it can reach that is secret is the Google client secret
# (Parameter Store, and the state): why only the default branch may assume it.
data "aws_iam_policy_document" "read" {
  statement {
    sid       = "ReadState"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.state.arn}/${var.app_state_key}"]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceAccount"
      values   = [local.account_id]
    }
  }

  statement {
    sid       = "ListStateBucket"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceAccount"
      values   = [local.account_id]
    }
  }

  # None of these can be limited by resource.
  statement {
    sid = "ReadServices"
    actions = [
      "ec2:Describe*",
      "elasticloadbalancing:Describe*",
      "ecs:Describe*",
      "ecs:List*",
      "cognito-idp:Describe*",
      "cognito-idp:Get*",
      "cognito-idp:List*",
      "logs:DescribeLogGroups",
    ]
    resources = ["*"]
  }

  statement {
    sid       = "ReadRepositories"
    actions   = ["ecr:Describe*", "ecr:List*", "ecr:GetRepositoryPolicy", "ecr:GetLifecyclePolicy"]
    resources = ["${local.arn_prefix}:ecr:${local.in_region}:repository/${var.app_name}-*"]
  }

  statement {
    sid       = "ReadLogGroupTags"
    actions   = ["logs:ListTagsForResource"]
    resources = ["${local.arn_prefix}:logs:${local.in_region}:log-group:/ecs/${var.app_name}", "${local.arn_prefix}:logs:${local.in_region}:log-group:/aws/lambda/${var.app_name}-*"]
  }

  statement {
    sid       = "ReadCertificates"
    actions   = ["acm:Describe*", "acm:List*", "acm:Get*"]
    resources = ["${local.arn_prefix}:acm:${local.in_region}:certificate/*"]
  }

  statement {
    sid       = "ReadFunctions"
    actions   = ["lambda:Get*", "lambda:List*"]
    resources = ["${local.arn_prefix}:lambda:${local.in_region}:function:${var.app_name}-*"]
  }

  statement {
    sid       = "ReadZone"
    actions   = ["route53:GetHostedZone", "route53:ListResourceRecordSets", "route53:ListTagsForResource"]
    resources = [local.hosted_zone_arn]
  }

  statement {
    sid       = "ReadChange"
    actions   = ["route53:GetChange"]
    resources = ["${local.arn_prefix}:route53:::change/*"]
  }

  # The values deploy/terraform reads (domain.tf, auth.tf). SecureString is
  # encrypted with the AWS managed key, whose policy allows SSM to decrypt for
  # a caller that may read the parameter.
  statement {
    sid       = "ReadParameters"
    actions   = ["ssm:GetParameter", "ssm:GetParameters"]
    resources = ["${local.arn_prefix}:ssm:${local.in_region}:parameter/${var.app_name}/*"]
  }

  statement {
    sid       = "ReadRoles"
    actions   = ["iam:GetRole", "iam:ListAttachedRolePolicies", "iam:ListRolePolicies", "iam:ListInstanceProfilesForRole"]
    resources = [local.execution_role_arn, local.pre_sign_up_role_arn]
  }
}

# --- what the deploy role may do: write what deploy/terraform makes ------------------

data "aws_iam_policy_document" "deploy" {
  source_policy_documents = [data.aws_iam_policy_document.read.json]

  statement {
    sid       = "WriteState"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.state.arn}/${local.app_state_prefix}*"]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceAccount"
      values   = [local.account_id]
    }
  }

  # --- images ---
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid = "EcrRepositories"
    actions = [
      "ecr:CreateRepository",
      "ecr:DeleteRepository",
      "ecr:TagResource",
      "ecr:UntagResource",
      "ecr:PutImageScanningConfiguration",
      "ecr:PutImageTagMutability",
      "ecr:BatchDeleteImage",
      "ecr:BatchCheckLayerAvailability",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload",
      "ecr:PutImage",
    ]
    resources = ["${local.arn_prefix}:ecr:${local.in_region}:repository/${var.app_name}-*"]
  }

  # --- logs: the task's and the Lambda's ---
  statement {
    sid = "LogGroups"
    actions = [
      "logs:CreateLogGroup",
      "logs:DeleteLogGroup",
      "logs:PutRetentionPolicy",
      "logs:DeleteRetentionPolicy",
      "logs:TagResource",
      "logs:UntagResource",
    ]
    resources = [
      "${local.arn_prefix}:logs:${local.in_region}:log-group:/ecs/${var.app_name}",
      "${local.arn_prefix}:logs:${local.in_region}:log-group:/ecs/${var.app_name}:*",
      "${local.arn_prefix}:logs:${local.in_region}:log-group:/aws/lambda/${var.app_name}-*",
    ]
  }

  # --- network: only security groups that carry the Project tag ---
  statement {
    sid       = "SecurityGroupCreate"
    actions   = ["ec2:CreateSecurityGroup"]
    resources = ["${local.arn_prefix}:ec2:${local.in_region}:security-group/*"]

    condition {
      test     = "StringEquals"
      variable = "aws:RequestTag/Project"
      values   = [var.app_name]
    }
  }

  statement {
    sid       = "SecurityGroupCreateInVpc"
    actions   = ["ec2:CreateSecurityGroup"]
    resources = ["${local.arn_prefix}:ec2:${local.in_region}:vpc/*"]
  }

  statement {
    sid       = "SecurityGroupTagOnCreate"
    actions   = ["ec2:CreateTags"]
    resources = ["${local.arn_prefix}:ec2:${local.in_region}:security-group/*", "${local.arn_prefix}:ec2:${local.in_region}:security-group-rule/*"]

    condition {
      test     = "StringEquals"
      variable = "ec2:CreateAction"
      values   = ["CreateSecurityGroup", "AuthorizeSecurityGroupIngress", "AuthorizeSecurityGroupEgress"]
    }
  }

  statement {
    sid = "SecurityGroupChange"
    actions = [
      "ec2:DeleteSecurityGroup",
      "ec2:AuthorizeSecurityGroupIngress",
      "ec2:AuthorizeSecurityGroupEgress",
      "ec2:RevokeSecurityGroupIngress",
      "ec2:RevokeSecurityGroupEgress",
      "ec2:ModifySecurityGroupRules",
      "ec2:UpdateSecurityGroupRuleDescriptionsIngress",
      "ec2:UpdateSecurityGroupRuleDescriptionsEgress",
      "ec2:CreateTags",
      "ec2:DeleteTags",
    ]
    resources = ["${local.arn_prefix}:ec2:${local.in_region}:security-group/*", "${local.arn_prefix}:ec2:${local.in_region}:security-group-rule/*"]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceTag/Project"
      values   = [var.app_name]
    }
  }

  # --- load balancer: the services' own, by name ---
  statement {
    sid     = "LoadBalancer"
    actions = ["elasticloadbalancing:*"]
    resources = [
      "${local.arn_prefix}:elasticloadbalancing:${local.in_region}:loadbalancer/app/${var.app_name}/*",
      "${local.arn_prefix}:elasticloadbalancing:${local.in_region}:targetgroup/${var.app_name}/*",
      "${local.arn_prefix}:elasticloadbalancing:${local.in_region}:listener/app/${var.app_name}/*",
      "${local.arn_prefix}:elasticloadbalancing:${local.in_region}:listener-rule/app/${var.app_name}/*",
    ]
  }

  # --- ECS ---
  statement {
    sid = "EcsClusterAndService"
    actions = [
      "ecs:CreateCluster",
      "ecs:UpdateCluster",
      "ecs:DeleteCluster",
      "ecs:CreateService",
      "ecs:UpdateService",
      "ecs:DeleteService",
      "ecs:TagResource",
      "ecs:UntagResource",
    ]
    resources = [
      local.ecs_cluster_arn,
      local.ecs_service_arn,
      "${local.arn_prefix}:ecs:${local.in_region}:task-definition/${var.app_name}:*",
    ]
  }

  # Task definition actions take no resource: a statement that names a family
  # does not match them (tried with the IAM policy simulator). What a registered
  # task can be given is limited by PassRole below, which names one role.
  statement {
    sid       = "EcsTaskDefinition"
    actions   = ["ecs:RegisterTaskDefinition", "ecs:DeregisterTaskDefinition", "ecs:DeleteTaskDefinitions"]
    resources = ["*"]
  }

  # --- sign-in: Cognito, the Lambda, the certificate, the address ---
  # Not cognito-idp:*: that includes AdminCreateUser and the other actions on users.
  statement {
    sid       = "CognitoCreatePool"
    actions   = ["cognito-idp:CreateUserPool"]
    resources = ["*"]
  }

  statement {
    sid = "CognitoManage"
    actions = [
      "cognito-idp:UpdateUserPool",
      "cognito-idp:DeleteUserPool",
      "cognito-idp:CreateUserPoolClient",
      "cognito-idp:UpdateUserPoolClient",
      "cognito-idp:DeleteUserPoolClient",
      "cognito-idp:CreateIdentityProvider",
      "cognito-idp:UpdateIdentityProvider",
      "cognito-idp:DeleteIdentityProvider",
      "cognito-idp:CreateUserPoolDomain",
      "cognito-idp:UpdateUserPoolDomain",
      "cognito-idp:DeleteUserPoolDomain",
      "cognito-idp:SetUserPoolMfaConfig",
      "cognito-idp:TagResource",
      "cognito-idp:UntagResource",
    ]
    resources = ["${local.arn_prefix}:cognito-idp:${local.in_region}:userpool/*"]
  }

  statement {
    sid = "LambdaManage"
    actions = [
      "lambda:CreateFunction",
      "lambda:UpdateFunctionCode",
      "lambda:UpdateFunctionConfiguration",
      "lambda:DeleteFunction",
      "lambda:AddPermission",
      "lambda:RemovePermission",
      "lambda:TagResource",
      "lambda:UntagResource",
    ]
    resources = ["${local.arn_prefix}:lambda:${local.in_region}:function:${var.app_name}-*"]
  }

  statement {
    sid       = "CertificateRequest"
    actions   = ["acm:RequestCertificate"]
    resources = ["*"]
  }

  statement {
    sid       = "CertificateManage"
    actions   = ["acm:DeleteCertificate", "acm:AddTagsToCertificate", "acm:RemoveTagsFromCertificate"]
    resources = ["${local.arn_prefix}:acm:${local.in_region}:certificate/*"]
  }

  statement {
    sid       = "ZoneRecords"
    actions   = ["route53:ChangeResourceRecordSets"]
    resources = [local.hosted_zone_arn]
  }

  # --- IAM: the two roles deploy/terraform makes, and only those ---
  # The deploy role cannot create, delete or change who may assume them. They
  # are made once by `make deploy` from a person's session; if they could be
  # remade here, a stolen deploy session could give one any trust, and use what
  # it reaches from outside. Tags are the one thing it may change.
  statement {
    sid       = "TaskRolesTags"
    actions   = ["iam:TagRole", "iam:UntagRole"]
    resources = [local.execution_role_arn, local.pre_sign_up_role_arn]
  }

  # Without iam:PutRolePolicy, and with one managed policy per role as the only
  # one that can be attached, a role cannot be given more than it needs.
  statement {
    sid       = "ExecutionRolePolicy"
    actions   = ["iam:AttachRolePolicy", "iam:DetachRolePolicy"]
    resources = [local.execution_role_arn]

    condition {
      test     = "ArnEquals"
      variable = "iam:PolicyARN"
      values   = ["${local.arn_prefix}:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"]
    }
  }

  statement {
    sid       = "PreSignUpRolePolicy"
    actions   = ["iam:AttachRolePolicy", "iam:DetachRolePolicy"]
    resources = [local.pre_sign_up_role_arn]

    condition {
      test     = "ArnEquals"
      variable = "iam:PolicyARN"
      values   = ["${local.arn_prefix}:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"]
    }
  }

  statement {
    sid       = "PassExecutionRoleToEcs"
    actions   = ["iam:PassRole"]
    resources = [local.execution_role_arn]

    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["ecs-tasks.amazonaws.com"]
    }
  }

  statement {
    sid       = "PassPreSignUpRoleToLambda"
    actions   = ["iam:PassRole"]
    resources = [local.pre_sign_up_role_arn]

    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["lambda.amazonaws.com"]
    }
  }

  # ECS and the load balancer make their own roles the first time they are used in an account.
  statement {
    sid       = "ServiceLinkedRoles"
    actions   = ["iam:CreateServiceLinkedRole"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "iam:AWSServiceName"
      values   = ["ecs.amazonaws.com", "elasticloadbalancing.amazonaws.com"]
    }
  }
}

# --- the roles ----------------------------------------------------------------------

resource "aws_iam_role" "plan" {
  name               = "${var.app_name}-gha-plan"
  description        = "GitHub Actions: terraform plan of ${local.repo_slug}. Read only."
  assume_role_policy = data.aws_iam_policy_document.plan_trust.json

  max_session_duration = 3600
}

resource "aws_iam_role_policy" "plan" {
  name   = "plan"
  role   = aws_iam_role.plan.id
  policy = data.aws_iam_policy_document.read.json
}

resource "aws_iam_role" "deploy" {
  name               = "${var.app_name}-gha-deploy"
  description        = "GitHub Actions: deploy of ${local.repo_slug}, from the ${var.github_environment} environment."
  assume_role_policy = data.aws_iam_policy_document.deploy_trust.json

  max_session_duration = 3600
}

resource "aws_iam_role_policy" "deploy" {
  name   = "deploy"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}
