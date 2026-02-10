# Additional variables for github-aws-oidc module
variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
}

variable "project" {
  description = "Project name"
  type        = string
}

variable "access_name" {
  description = "Name of IAM Role and policy for Github OIDC"
  type        = string
  default     = "github-actions-access"
}

variable "role_description" {
  description = "Description for Github OIDC IAM Role"
  type        = string
  default     = "Allows Github Actions to deploy resources in this account."
}

variable "max_session_duration" {
  description = "Maximum session duration in seconds"
  type        = number
  default     = 3600

  validation {
    condition     = var.max_session_duration >= 3600 && var.max_session_duration <= 43200
    error_message = "Maximum session duration must be between 3600 and 43200 seconds (1-12 hours)."
  }
}

variable "github_repository" {
  description = "Github Organisation and Repository (e.g., 'govuk-once/<repo-name>')"
  type        = string
  default     = ""
}

variable "github_repositories" {
  description = "List of Github repositories allowed to assume this role (e.g., ['govuk-once/<repo-name-1>', 'govuk-once/<repo-name-2>']). Takes precedence over github_repository if set."
  type        = list(string)
  default     = []
  validation {
    condition     = length(var.github_repositories) > 0 || var.github_repository != ""
    error_message = "Either github_repository or github_repositories must be specified."
  }
}

variable "github_branches" {
  description = "List of specific branches allowed to assume this role (e.g., ['main', 'production']). If empty, all branches are allowed."
  type        = list(string)
  default     = []
}

variable "allow_pull_requests" {
  description = "Allow GitHub Actions to assume role from pull requests"
  type        = bool
  default     = false
}

variable "github_environments" {
  description = "List of specific GitHub environments allowed to assume this role (e.g., ['production', 'staging']). If empty, all environments are allowed."
  type        = list(string)
  default     = []
}

variable "oidc_thumbprint_list" {
  description = "List of thumbprints for the OIDC provider. Leave empty to auto-fetch from GitHub."
  type        = list(string)
  default     = []
}

variable "managed_policy_arns" {
  description = "List of IAM managed policy ARNs to attach to the role"
  type        = list(string)
  default     = []
}

variable "inline_policy_statements" {
  description = "List of IAM policy statements to include in an inline policy"
  type = list(object({
    sid       = optional(string)
    effect    = string
    actions   = list(string)
    resources = list(string)
    condition = optional(list(object({
      test     = string
      variable = string
      values   = list(string)
    })))
  }))
  default = []
}

variable "role_path" {
  description = "Path for the IAM role"
  type        = string
  default     = "/"
}

variable "role_permissions_boundary" {
  description = "ARN of the permissions boundary to attach to the role"
  type        = string
  default     = null
}

variable "role_tags" {
  description = "Tags to apply to the IAM role"
  type        = map(string)
  default     = {}
}

variable "force_detach_policies" {
  description = "Whether to force detaching any policies the role has before destroying it"
  type        = bool
  default     = false
}

variable "additional_audiences" {
  description = "Additional audiences to allow for OIDC (beyond sts.amazonaws.com)"
  type        = list(string)
  default     = []
}

variable "create_oidc_provider" {
  description = "Whether to create the OIDC provider. Set to false if it already exists."
  type        = bool
  default     = true
}

