output "role_arn" {
  description = "ARN of the IAM role for GitHub Actions"
  value       = aws_iam_role.github_oidc.arn
}

output "role_name" {
  description = "Name of the IAM role for GitHub Actions"
  value       = aws_iam_role.github_oidc.name
}

output "role_id" {
  description = "ID of the IAM role for GitHub Actions"
  value       = aws_iam_role.github_oidc.id
}

output "oidc_provider_arn" {
  description = "ARN of the OIDC provider"
  value       = var.create_oidc_provider ? aws_iam_openid_connect_provider.github_oidc[0].arn : data.aws_iam_openid_connect_provider.existing[0].arn
}

output "oidc_provider_url" {
  description = "URL of the OIDC provider"
  value       = "https://token.actions.githubusercontent.com"
}

