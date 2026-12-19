# Sign-in in front of the screen: the HTTPS listener sends the visitor to
# Cognito, Cognito to Google, and a pre sign-up Lambda admits only the owner's
# address. The owner puts the inputs in Parameter Store by hand
# (docs/dev/deploy.md); only their names are here, and their values show as
# sensitive in plans.

data "aws_ssm_parameter" "owner_email" {
  name = "/${var.name}/owner-email"
}

data "aws_ssm_parameter" "google_client_id" {
  name = "/${var.name}/google-client-id"
}

data "aws_ssm_parameter" "google_client_secret" {
  name = "/${var.name}/google-client-secret"
}

locals {
  # The Cognito domain prefix: the screen's domain with hyphens for dots. The
  # owner registers the redirect URI built from it in Google (output google_redirect_uri).
  auth_domain_prefix = replace(local.domain, ".", "-")
}

# --- pre sign-up Lambda -------------------------------------------------------

data "archive_file" "pre_sign_up" {
  type        = "zip"
  source_file = "${path.module}/../cognito/pre_sign_up.py"
  # Under .terraform/, which git ignores.
  output_path = "${path.module}/.terraform/build/pre_sign_up.zip"
}

resource "aws_iam_role" "pre_sign_up" {
  name = "${var.name}-pre-sign-up"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "pre_sign_up" {
  role       = aws_iam_role.pre_sign_up.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_cloudwatch_log_group" "pre_sign_up" {
  name              = "/aws/lambda/${var.name}-pre-sign-up"
  retention_in_days = 7
}

resource "aws_lambda_function" "pre_sign_up" {
  function_name    = "${var.name}-pre-sign-up"
  role             = aws_iam_role.pre_sign_up.arn
  runtime          = "python3.13"
  handler          = "pre_sign_up.handler"
  filename         = data.archive_file.pre_sign_up.output_path
  source_code_hash = data.archive_file.pre_sign_up.output_base64sha256

  environment {
    variables = {
      OWNER_EMAIL = data.aws_ssm_parameter.owner_email.value
    }
  }

  depends_on = [aws_cloudwatch_log_group.pre_sign_up, aws_iam_role_policy_attachment.pre_sign_up]
}

resource "aws_lambda_permission" "pre_sign_up" {
  statement_id  = "AllowCognitoInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.pre_sign_up.function_name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = aws_cognito_user_pool.app.arn
}

# --- Cognito ------------------------------------------------------------------

resource "aws_cognito_user_pool" "app" {
  name = var.name
  # make deploy-destroy removes the pool with everything else.
  deletion_protection = "INACTIVE"

  # No sign-up form: users come only through Google, past the pre sign-up Lambda.
  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  lambda_config {
    pre_sign_up = aws_lambda_function.pre_sign_up.arn
  }
}

resource "aws_cognito_identity_provider" "google" {
  user_pool_id  = aws_cognito_user_pool.app.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    client_id        = data.aws_ssm_parameter.google_client_id.value
    client_secret    = data.aws_ssm_parameter.google_client_secret.value
    authorize_scopes = "openid email"

    # AWS fills in these values for Google; they are written out so plans show no change.
    attributes_url                = "https://people.googleapis.com/v1/people/me?personFields="
    attributes_url_add_attributes = "true"
    authorize_url                 = "https://accounts.google.com/o/oauth2/v2/auth"
    oidc_issuer                   = "https://accounts.google.com"
    token_request_method          = "POST"
    token_url                     = "https://www.googleapis.com/oauth2/v4/token"
  }

  # Cognito sets an unmapped email_verified to false, and the pre sign-up Lambda denies that.
  attribute_mapping = {
    email          = "email"
    email_verified = "email_verified"
    username       = "sub"
  }
}

resource "aws_cognito_user_pool_domain" "app" {
  domain       = local.auth_domain_prefix
  user_pool_id = aws_cognito_user_pool.app.id
}

resource "aws_cognito_user_pool_client" "alb" {
  name         = "${var.name}-alb"
  user_pool_id = aws_cognito_user_pool.app.id

  # The load balancer exchanges the code for tokens with this secret.
  generate_secret                      = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_scopes                 = ["openid", "email"]
  callback_urls                        = ["https://${local.domain}/oauth2/idpresponse"]
  supported_identity_providers         = [aws_cognito_identity_provider.google.provider_name]
  explicit_auth_flows                  = ["ALLOW_REFRESH_TOKEN_AUTH"]
}
