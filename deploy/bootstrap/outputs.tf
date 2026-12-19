output "state_bucket" {
  description = "The bucket of the Terraform state."
  value       = aws_s3_bucket.state.id
}

output "plan_role_arn" {
  description = "The role of the plan job. The repository variable AWS_PLAN_ROLE_ARN."
  value       = aws_iam_role.plan.arn
}

output "deploy_role_arn" {
  description = "The role of the deploy job. The variable AWS_DEPLOY_ROLE_ARN of the environment."
  value       = aws_iam_role.deploy.arn
}
