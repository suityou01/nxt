resource "aws_iam_openid_connect_provider" "github_oidc" {
  count = var.create_oidc_provider ? 1 : 0

  client_id_list = local.all_audiences
  thumbprint_list = length(var.oidc_thumbprint_list) > 0 ? var.oidc_thumbprint_list : [
    data.tls_certificate.github[0].certificates[0].sha1_fingerprint
  ]
  url = "https://token.actions.githubusercontent.com"

  tags = merge(
    var.role_tags,
    {
      Name        = "github-actions-oidc"
      Environment = var.environment
      Project     = var.project
      ManagedBy   = "nxt"
      Module      = "github-aws-oidc"
    }
  )
}
