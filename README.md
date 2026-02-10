# @suityou01/nx-terraform

An Nx plugin for managing AWS account bootstrapping and Terraform infrastructure with a multi-environment, modular approach.

## Overview

This plugin provides generators and executors to streamline Terraform workflows within an Nx monorepo. It's designed for managing AWS accounts across multiple environments (development, staging, production, etc.) with reusable Terraform modules and standardized configurations.

## Features

- **Account Generation**: Bootstrap AWS accounts with environment-specific configurations
- **Module Management**: Create, add, and remove reusable Terraform modules
- **Terraform Executors**: Run Terraform commands (init, plan, apply, validate, fmt, destroy) through Nx
- **Multi-Environment Support**: Built-in support for standard environment patterns
- **S3 Backend Configuration**: Automatic S3 backend setup for state management
- **Dependency Tracking**: Nx dependency graph integration for modules and accounts
- **Safety Checks**: Built-in validations and confirmation prompts for destructive operations

## Installation

```bash
npm install @suityou01/nx-terraform --save-dev
```

## Quick Start

### 1. Create a Terraform Module

```bash
# Using the generator
nx g @suityou01/nx-terraform:module vpc --description="VPC module for AWS"

# Using the alias
nxtm vpc --description="VPC module for AWS"
```

This creates a module at `libs/terraform-modules/vpc/` with:
- `main.tf` - Main Terraform configuration
- `variables.tf` - Input variables
- `outputs.tf` - Output values
- `README.md` - Module documentation

### 2. Generate an AWS Account Configuration

```bash
# Single environment
nx g @govuk-once/nx-terraform:account my-project --environment=development --modules=vpc

# Multiple environments using a mnemonic
nx g @govuk-once/nx-terraform:account my-project --environments=common --modules=vpc

# Multiple environments with specific account IDs
nx g @suityou01/nx-terraform:account my-project \
  --environments=development,staging,production \
  --accountIds="development=123456789012,staging=234567890123,production=345678901234"
```

### 3. Run Terraform Commands

```bash
# Initialize Terraform
nx run accounts-my-project-development:init

# Or using the custom command
nxt-init my-project development

# Plan changes
nx run accounts-my-project-development:plan

# Apply changes
nx run accounts-my-project-development:apply

# Validate configuration
nx run accounts-my-project-development:validate

# Format code
nx run accounts-my-project-development:fmt
```

## Generators

### `module` (alias: `m`)

Generate a new Terraform module.

```bash
nx g @suityou01/nx-terraform:module <name> [options]
```

**Options:**
- `--name` (required): Module name (lowercase, hyphens allowed)
- `--description`: Module description
- `--directory`: Custom directory (default: `libs/terraform-modules`)
- `--remove`: Remove an existing module

**Examples:**
```bash
# Create a new module
nx g module s3-bucket

# Remove a module (must not be in use)
nx g module s3-bucket --remove
```

### `account` (alias: `a`)

Generate AWS account configuration(s).

```bash
nx g @suityou01/nx-terraform:account <project> [options]
```

**Options:**
- `--project` (required): Project name
- `--environment`: Single environment name
- `--environments`: Comma-separated list or mnemonic (standard, common, full)
- `--accountId`: AWS account ID (for single environment)
- `--accountIds`: Account ID mappings (e.g., "dev=123,staging=456")
- `--region`: AWS region (default: eu-west-2)
- `--modules`: Comma-separated list of modules to include
- `--backendBucket`: S3 bucket for state (auto-generated if not provided)
- `--backendBucketKey`: S3 key for state file
- `--kms_key_id`: KMS key ID for encryption

**Environment Mnemonics:**
- `standard`: development, build, staging, integration, production
- `common`: development, staging, production
- `full`: development, test, build, staging, integration, production
- `dev`: development
- `prod`: production

**Examples:**
```bash
# Single environment
nx g account web-app --environment=production --accountId=123456789012

# Multiple environments with mnemonic
nx g account web-app --environments=common --modules=vpc,s3-bucket

# Interactive account ID entry
nx g account web-app --environments=development,staging,production
```

### `add-module` (alias: `am`)

Add a module to existing account(s).

```bash
nx g @suityou01/nx-terraform:add-module <module> [options]
```

**Options:**
- `--module` (required): Module name to add
- `--accounts`: Comma-separated list of accounts (project/environment format)
- `--all`: Add to all existing accounts

**Examples:**
```bash
# Add to specific accounts
nx g add-module vpc --accounts=web-app/development,web-app/staging

# Add to all accounts
nx g add-module monitoring --all
```

### `remove-module` (alias: `rm`)

Remove a module from existing account(s).

```bash
nx g @suityou01/nx-terraform:remove-module <module> [options]
```

**Options:**
- `--module` (required): Module name to remove
- `--accounts`: Comma-separated list of accounts
- `--all`: Remove from all accounts

**Examples:**
```bash
# Remove from specific accounts
nx g remove-module old-module --accounts=web-app/development

# Remove from all accounts (required before deleting the module)
nx g remove-module old-module --all
```

## Executors

### `init`

Initialize Terraform workspace with backend configuration.

```bash
nx run <project>:init [options]
```

**Options:**
- `--createBackendBucket`: Create S3 backend bucket if it doesn't exist (default: true)

### `plan`

Run Terraform plan with environment-specific variables.

```bash
nx run <project>:plan [options]
```

**Options:**
- `--varFile`: Path to tfvars file (default: terraform.tfvars)
- `--vars`: Key-value pairs of variables
- `--out`: Output plan file name (default: tfplan)
- `--destroy`: Create a destroy plan

### `apply`

Run Terraform apply with safety checks.

```bash
nx run <project>:apply [options]
```

**Options:**
- `--planFile`: Plan file to apply (default: tfplan)
- `--autoApprove`: Skip interactive approval
- `--requirePlan`: Require a plan file to exist

### `validate`

Validate Terraform configuration.

```bash
nx run <project>:validate
```

### `fmt`

Format Terraform files.

```bash
nx run <project>:fmt [options]
```

**Options:**
- `--check`: Check if files are formatted without modifying
- `--recursive`: Format files in subdirectories

### `destroy`

Run Terraform destroy with confirmation.

```bash
nx run <project>:destroy [options]
```

### `tflint`

Run tflint on Terraform code.

```bash
nx run <project>:tflint [options]
```

**Options:**
- `--config`: Path to tflint config file
- `--fix`: Automatically fix issues

## Project Structure

```
.
├── apps/
│   └── accounts/
│       └── <project>/
│           └── <environment>/
│               ├── main.tf
│               ├── variables.tf
│               ├── outputs.tf
│               ├── backend.tf
│               └── terraform.tfvars
├── libs/
│   └── terraform-modules/
│       └── <module-name>/
│           ├── main.tf
│           ├── variables.tf
│           ├── outputs.tf
│           └── README.md
└── nx.json
```

## Custom Commands

The plugin provides bash completion support. Add this to your shell:

```bash
source nx-terraform-completion.bash
```

Custom commands:
- `nxt-init <project> <environment>`: Initialize Terraform
- `nxt-plan <project> <environment>`: Run Terraform plan
- `nxt-apply <project> <environment>`: Run Terraform apply
- `nxtm <name>`: Generate a module
- `nxta <project>`: Generate account configuration
- `nxtam <module>`: Add module to accounts
- `nxtrm <module>`: Remove module from accounts

## Workflow Example

```bash
# 1. Create reusable modules
nx g module vpc
nx g module s3-bucket
nx g module cloudfront

# 2. Generate account configurations for all environments
nx g account my-app --environments=common --modules=vpc,s3-bucket

# 3. Initialize all environments
nx run-many --target=init --projects=accounts-my-app-*

# 4. Plan changes for a specific environment
nxt-plan my-app development

# 5. Apply changes
nxt-apply my-app development

# 6. Add a new module to existing accounts
nx g add-module cloudfront --accounts=my-app/production

# 7. Validate all accounts
nx run-many --target=validate --projects=accounts-my-app-*
```

## Environment Variables

The plugin respects standard AWS environment variables:
- `AWS_PROFILE`: AWS CLI profile to use
- `AWS_REGION`: Default AWS region
- `AWS_ACCESS_KEY_ID`: AWS access key
- `AWS_SECRET_ACCESS_KEY`: AWS secret key

## Best Practices

1. **Module Naming**: Use lowercase letters, numbers, and hyphens. Start with a letter.
2. **Environment Consistency**: Use standard environment names (development, staging, production).
3. **State Management**: Always use S3 backend for team collaboration.
4. **Module Reusability**: Design modules to be environment-agnostic using variables.
5. **Plan Before Apply**: Always run `plan` before `apply` in production.
6. **Version Control**: Commit generated configurations to version control.
7. **Dependency Tracking**: Let Nx manage module dependencies for proper build order.

## Valid Environment Names

- production
- test / testing
- development
- staging
- integration
- prototype
- sandbox
- build

## Troubleshooting

### Module Already Exists

If you get an error that a module already exists, you can remove it:

```bash
nx g module <name> --remove
```

### Module In Use

If you try to remove a module that's being used by accounts:

```bash
# First remove from all accounts
nx g remove-module <name> --all

# Then remove the module itself
nx g module <name> --remove
```

### Backend Configuration Issues

Ensure your AWS credentials have permissions to:
- Create and manage S3 buckets
- Create and manage DynamoDB tables (for state locking)
- Create and manage KMS keys (for encryption)

## Contributing

This plugin is part of the `@suityou01/infra` monorepo. For contributions, please follow the standard Nx plugin development practices.

## License

MIT
