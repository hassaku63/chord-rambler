output "state_bucket" {
  description = "The bucket of the Terraform state."
  value       = aws_s3_bucket.state.id
}
