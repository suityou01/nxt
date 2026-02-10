# github-aws-oidc Module

Terraform module for github-aws-oidc

# Basic usage
module "github_oidc_basic" {
  source = "../../../../libs/terraform-modules/github-oidc"

  access_name        = "github-deploy-role"
  github_repository  = "govuk-once/<repo-name>"
  
  managed_policy_arns = [
    "arn:aws:iam::aws:policy/ReadOnlyAccess"
  ]
}

# Advanced usage with multiple repos and custom policies
module "github_oidc_advanced" {
  source = "../../../../libs/terraform-modules/github-oidc"

  access_name         = "github-production-deploy"
  role_description    = "Deploy role for production workloads"
  max_session_duration = 7200
  
  # Allow multiple repositories
  github_repositories = [
    "govuk-once/<repo-name>",
    "govuk-once/<repo-name2>"
  ]
  
  # Restrict to specific branches
  github_branches = ["main", "production"]
  
  # Or restrict to specific environments
  # github_environments = ["production"]
  
  # Attach AWS managed policies
  managed_policy_arns = [
    "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryPowerUser"
  ]
  
  # Add custom inline policies
  inline_policy_statements = [
    {
      sid    = "DeployToS3"
      effect = "Allow"
      actions = [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ]
      resources = [
        "arn:aws:s3:::my-deploy-bucket",
        "arn:aws:s3:::my-deploy-bucket/*"
      ]
    },
    {
      sid    = "ECSDeployment"
      effect = "Allow"
      actions = [
        "ecs:UpdateService",
        "ecs:DescribeServices"
      ]
      resources = ["*"]
      condition = [
        {
          test     = "StringEquals"
          variable = "ecs:cluster"
          values   = ["arn:aws:ecs:eu-west-2:123456789012:cluster/production"]
        }
      ]
    }
  ]
  
  role_tags = {
    Environment = "production"
    ManagedBy   = "nxt"
    Purpose     = "github-actions"
  }
}

# Using an existing OIDC provider
module "github_oidc_existing_provider" {
  source = "../../../../libs/terraform-modules/github-oidc"

  access_name           = "github-secondary-role"
  github_repository     = "govuk-once/<another-repo-name>"
  create_oidc_provider  = false  # Use existing provider
  
  managed_policy_arns = [
    "arn:aws:iam::aws:policy/PowerUserAccess"
  ]
}
