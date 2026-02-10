# @govuk-once/nx-terraform

A comprehensive Nx plugin for managing Terraform infrastructure as code in a monorepo with maximum DRY principles.

## Features

- 🎯 **DRY Infrastructure**: Share Terraform modules across multiple accounts
- 📊 **Dependency Graph**: Visualize module dependencies with `nx graph`
- ⚡ **Smart Caching**: Cache validation and plan results for unchanged code
- 🔄 **Affected Commands**: Only run operations on changed infrastructure
- 🚀 **Parallel Execution**: Deploy independent accounts simultaneously
- 🎨 **Code Generation**: Scaffold modules, accounts, and compositions
- 🔒 **Type Safety**: TypeScript-powered configuration and executors

## Installation

```bash
npm install --save-dev @govuk-once/nx-terraform
```

## Quick Start

### 1. Setup Workspace

```bash
# Initialize Terraform workspace structure
nx g @govuk-once/nx-terraform:workspace --organization=govuk-once --defaultRegion=eu-west-2

# Setup AWS backend infrastructure (S3 + DynamoDB)
./tools/terraform-scripts/setup-backend.sh
```

### 2. Create a Module

```bash
# Generate a VPC module
nx g @govuk-once/nx-terraform:module vpc --description="AWS VPC with public/private subnets"
```

This creates:
```
libs/terraform-modules/vpc/
├── main.tf
├── variables.tf
├── outputs.tf
└── README.md
```

### 3. Create an Account Configuration

```bash
# Generate dev account for project-a
nx g @govuk-once/nx-terraform:account project-a dev \
  --accountId=123456789012 \
  --region=eu-west-2 \
  --backendBucket=govuk-org-terraform-state \
  --modules=vpc,iam
```

This creates:
```
apps/accounts/project-a-dev/
├── main.tf
├── variables.tf
├── outputs.tf
├── terraform.tfvars
└── nx-terraform.yaml
```

### 4. Deploy Infrastructure

```bash
# Initialize Terraform
nxt-init accounts-project-a-dev

# Plan changes
nxt-plan accounts-project-a-dev

# Apply changes
nxt-apply accounts-project-a-dev
```

## Generators

### Module Generator

Create reusable Terraform modules:

```bash
nx g @govuk-once/nx-terraform:module <name> [options]

Options:
  --directory       Directory for module (default: libs/terraform-modules)
  --description     Module description
  --tags           Comma-separated tags
```

**Example:**
```bash
nx g @govuk-once/nx-terraform:module s3-bucket \
  --description="S3 bucket with encryption and versioning" \
  --tags="aws,storage"
```

### Account Generator

Create AWS account configurations:

```bash
nx g @govuk-once/nx-terraform:account <project> <environment> [options]

Options:
  --accountId      AWS Account ID
  --region         AWS Region (default: eu-west-2)
  --backendBucket  S3 bucket for state
  --modules        Comma-separated list of modules to include
```

**Example:**
```bash
nx g @govuk-once/nx-terraform:account myapp prod \
  --accountId=999888777666 \
  --region=eu-west-2 \
  --backendBucket=govuk-once-terraform-state \
  --modules=vpc,rds,s3-bucket
```

### Composition Generator

Create module compositions (pre-configured groups of modules):

```bash
nx g @govuk-once/nx-terraform:composition <name> [options]

Options:
  --modules        Comma-separated list of modules
  --description    Composition description
```

**Example:**
```bash
nx g @govuk-once/nx-terraform:composition networking \
  --modules=vpc,route53,cloudfront \
  --description="Complete networking stack"
```

## Executors

### Init

Initialize Terraform with backend configuration:

```bash
nxt-init <project-name>

Options:
  --reconfigure    Reconfigure backend
```

### Plan

Create an execution plan:

```bash
nxt-plan <project-name>

Options:
  --varFile       Path to variables file
  --vars          JSON object with variables
  --out          Output plan file (default: tfplan)
  --destroy      Create a destroy plan
```

### Apply

Apply Terraform changes:

```bash
nxt-apply <project-name>

Options:
  --planFile      Path to plan file (default: tfplan)
  --autoApprove   Skip interactive approval
  --requirePlan   Require plan file to exist (default: true)
```

### Validate

Validate Terraform configuration:

```bash
nx validate <project-name>
```

### Format

Format Terraform files:

```bash
nx fmt <project-name>

Options:
  --check       Check if files are formatted
  --recursive   Format recursively
```

### Lint

Run tflint on Terraform code:

```bash
nx tflint <project-name>

Options:
  --config    Path to tflint config
  --fix       Automatically fix problems
```

### Destroy

Destroy Terraform-managed infrastructure:

```bash
nx destroy <project-name>
```

## Advanced Usage

### Using Nx Graph

Visualize your infrastructure dependencies:

```bash
# See full dependency graph
nx graph

# See affected projects
nx affected:graph
```

### Affected Commands

Only operate on changed infrastructure:

```bash
# Validate only affected projects
nx affected -t validate

# Plan for affected projects
nx affected -t plan

# Apply to affected projects (use with caution!)
nx affected -t apply --autoApprove
```

### Parallel Execution

Deploy multiple independent accounts simultaneously:

```bash
# Run init for all accounts in parallel
nx run-many -t init --all --parallel=3

# Plan for multiple projects
nx run-many -t plan --projects=accounts-app1-dev,accounts-app2-dev --parallel=2
```

### Custom Configuration

Add `nx-terraform.yaml` to your project:

```yaml
# apps/accounts/myapp-dev/nx-terraform.yaml
project: myapp
environment: dev

backend:
  bucket: myorg-terraform-state
  key: myapp/dev/terraform.tfstate
  region: eu-west-2
  encrypt: true
  dynamodb_table: terraform-locks

vars:
  environment: dev
  project: myapp
  vpc_cidr: 10.0.0.0/16
  enable_nat_gateway: true

varFile: terraform.tfvars
```

### Environment Variables

Control behaviour with environment variables:

```bash
# Use different AWS profile
AWS_PROFILE=production nxt-plan accounts-myapp-prod

# Override region
AWS_REGION=eu-west-1 nxt-apply accounts-myapp-staging
```

## Project Structure

Recommended monorepo structure:

```
monorepo/
├── libs/
│   ├── terraform-modules/          # Reusable modules
│   │   ├── vpc/
│   │   ├── rds/
│   │   ├── s3-bucket/
│   │   └── iam/
│   └── terraform-compositions/     # Module compositions
│       ├── networking/
│       └── data-platform/
├── apps/
│   └── accounts/                   # Account configurations
│       ├── app1-dev/
│       ├── app1-staging/
│       ├── app1-prod/
│       ├── app2-dev/
│       └── app2-prod/
└── tools/
    ├── nx-terraform/               # This plugin
    └── terraform-scripts/          # Helper scripts
```

## Best Practices

### 1. Module Design

- Keep modules focused and single-purpose
- Use variables for all configurable values
- Always include examples in README
- Tag modules appropriately for graph organization

```hcl
# Good: Focused module with clear interface
module "vpc" {
  source = "../../libs/terraform-modules/vpc"
  
  environment        = var.environment
  project           = var.project
  cidr_block        = var.vpc_cidr
  availability_zones = var.azs
}
```

### 2. Account Configuration

- Use separate accounts for environments
- Never commit `terraform.tfvars` with secrets
- Use AWS Secrets Manager or Parameter Store for sensitive values
- Tag all resources consistently

### 3. State Management

- Always use remote state (S3 + DynamoDB)
- Enable versioning on state bucket
- Use encryption at rest
- Implement proper IAM policies

### 4. CI/CD Integration

```yaml
# .github/workflows/terraform.yml
name: Terraform

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      
      - name: Install dependencies
        run: npm ci
      
      - name: Format check
        run: nx affected -t fmt --check
      
      - name: Validate
        run: nx affected -t validate
      
      - name: Lint
        run: nx affected -t tflint
      
      - name: Plan
        if: github.event_name == 'pull_request'
        run: nx affected -t plan
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
```

### 5. Dependency Management

Explicitly declare dependencies in `project.json`:

```json
{
  "name": "accounts-myapp-prod",
  "implicitDependencies": [
    "terraform-modules-vpc",
    "terraform-modules-rds",
    "terraform-compositions-networking"
  ]
}
```

## Troubleshooting

### Module Not Found

If Nx can't find your module:

1. Check `implicitDependencies` in `project.json`
2. Run `nx graph` to verify dependency tree
3. Ensure module path in `source` is correct

### State Locking Issues

If state is locked:

```bash
# Force unlock (use with caution!)
cd apps/accounts/myapp-dev
terraform force-unlock <lock-id>
```

### Backend Initialization Errors

If backend initialization fails:

```bash
# Reconfigure backend
nxt-init accounts-myapp-dev --reconfigure
```

## Contributing

Contributions welcome! Please:

1. Add tests for new executors/generators
2. Update documentation
3. Follow existing code style
4. Test with real Terraform projects

## License

MIT

## Support

- GitHub Issues: https://github.com/govuk-once/cbs-world-domination/issues
- Documentation: https://github.com/govuk-once/cbs-world-domination/tools/nx-terraform
- Slack: #squad-4-actually-private

---

Built with ❤️ by the Infrastructure Team
