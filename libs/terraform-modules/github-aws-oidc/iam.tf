locals {
  # Determine which repositories to allow
  allowed_repos = length(var.github_repositories) > 0 ? var.github_repositories : [var.github_repository]

  # Build the subject claim patterns
  repo_patterns = flatten([
    for repo in local.allowed_repos : [
      # If specific branches are defined, create patterns for each
      length(var.github_branches) > 0 ? [
        for branch in var.github_branches :
        "repo:${repo}:ref:refs/heads/${branch}"
        ] : (
        # If specific environments are defined, create patterns for each
        length(var.github_environments) > 0 ? [
          for env in var.github_environments :
          "repo:${repo}:environment:${env}"
          ] : (
          # If pull_request access is enabled, add PR pattern
          var.allow_pull_requests ? [
            "repo:${repo}:pull_request"
            ] : [
            # Otherwise, allow all from this repo
            "repo:${repo}:*"
          ]
        )
      )
    ]
  ])

  # Combine audiences
  all_audiences = concat(["sts.amazonaws.com"], var.additional_audiences)
}

resource "aws_iam_role" "github_oidc" {
  name                  = var.access_name
  description           = var.role_description
  path                  = var.role_path
  max_session_duration  = var.max_session_duration
  assume_role_policy    = data.aws_iam_policy_document.github_oidc_assume_role.json
  permissions_boundary  = var.role_permissions_boundary
  force_detach_policies = var.force_detach_policies

  tags = merge(
    var.role_tags,
    {
      Environment = var.environment
      Project     = var.project
      ManagedBy   = "nxt"
      Module      = "github-aws-oidc"
    }
  )

  depends_on = [aws_iam_openid_connect_provider.github_oidc]
}

# Attach managed policies
resource "aws_iam_role_policy_attachment" "managed" {
  count = length(var.managed_policy_arns)

  role       = aws_iam_role.github_oidc.name
  policy_arn = var.managed_policy_arns[count.index]
}

# Create inline policy if statements are provided
resource "aws_iam_role_policy" "inline" {
  count = length(var.inline_policy_statements) > 0 ? 1 : 0

  name   = "${var.access_name}-inline-policy"
  role   = aws_iam_role.github_oidc.id
  policy = data.aws_iam_policy_document.inline[0].json
}
