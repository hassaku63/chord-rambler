output "url" {
  description = "The address of the screen."
  value       = "https://${local.domain}/"
}

output "google_redirect_uri" {
  description = "The redirect URI to register on the Google OAuth client."
  value       = "https://${aws_cognito_user_pool_domain.app.domain}.auth.${var.region}.amazoncognito.com/oauth2/idpresponse"
}

output "repository_urls" {
  description = "The ECR repositories, by image."
  value       = { for k, r in aws_ecr_repository.app : k => r.repository_url }
}
