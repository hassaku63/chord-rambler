output "url" {
  description = "The address of the screen."
  value       = "http://${aws_lb.app.dns_name}/"
}

output "repository_urls" {
  description = "The ECR repositories, by image."
  value       = { for k, r in aws_ecr_repository.app : k => r.repository_url }
}
