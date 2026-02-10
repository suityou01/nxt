# Local Nx Terraform Plugin - Setup & Development Guide

## Quick Start

### 1. Create the Plugin Project

```bash
# Generate the plugin (if starting fresh)
nx g @nx/plugin:plugin nx-terraform \
  --directory=libs/nx-terraform \
  --importPath=@govuk-once/nx-terraform \
  --unitTestRunner=jest

# This creates:
# - libs/nx-terraform/
# - Proper TypeScript configuration
# - Build targets
# - Test setup
```

### 2. Add Plugin Files

Copy the executor and generator files from the previous artifacts into:
- `libs/nx-terraform/src/executors/`
- `libs/nx-terraform/src/generators/`
- `libs/nx-terraform/src/utils/`

### 3. Build the Plugin

```bash
# Build once
nx build nx-terraform

# Watch mode for development
nx build nx-terraform --watch
```

### 4. Use the Plugin

The plugin is automatically available in your workspace! No need to publish to npm.

```bash
# Generate a module
nx g @govuk-once/nx-terraform:module vpc

# Generate an account
nx g @govuk-once/nx-terraform:account myapp dev --modules=vpc

# Run executors
nxt-init accounts-myapp-dev
nxt-plan accounts-myapp-dev
```

## Development Workflow

### Option 1: Direct Development (Recommended)

The plugin is part of your monorepo and builds automatically:

```bash
# Terminal 1: Watch mode for plugin
nx build nx-terraform --watch

# Terminal 2: Use the plugin
nx g @govuk-once/nx-terraform:module new-module
```

**Benefits:**
- Changes are immediately available
- No need to link or reinstall
- Nx handles dependencies automatically
- Same codebase, same tooling

### Option 2: Using the Built Plugin

```bash
# Build the plugin
nx build nx-terraform

# The built plugin is in dist/libs/nx-terraform
# Nx automatically uses it from there
```

## Plugin Dependencies

Your plugin automatically depends on affected projects:

```json
// nx.json
{
  "targetDefaults": {
    "validate": {
      "dependsOn": ["^build"]  // Builds plugin before validation
    }
  }
}
```

This means:
1. When you change the plugin, Nx knows which projects are affected
2. Plugin builds before any project uses it
3. `nx affected` works across plugin changes

## Testing the Plugin

### Unit Tests

```bash
# Test the plugin
nx test nx-terraform

# Watch mode
nx test nx-terraform --watch
```

Example test:
```typescript
// libs/nx-terraform/src/executors/init/executor.spec.ts
import executor from './executor';
import { ExecutorContext } from '@nx/devkit';

describe('Init Executor', () => {
  let context: ExecutorContext;

  beforeEach(() => {
    context = {
      root: '/workspace',
      projectName: 'test-project',
      workspace: {
        version: 2,
        projects: {
          'test-project': {
            root: 'apps/test-project',
          },
        },
      },
    } as ExecutorContext;
  });

  it('should initialize terraform', async () => {
    const result = await executor({}, context);
    expect(result.success).toBe(true);
  });
});
```

### E2E Testing

Create a test project to validate generators:

```bash
# Create test directory
mkdir -p tmp/test-workspace

# Generate a module
nx g @govuk-once/nx-terraform:module test-vpc --directory=tmp/test-workspace

# Verify files were created
ls tmp/test-workspace/test-vpc/
```

## Debugging

### Debug Executors

```typescript
// libs/nx-terraform/src/executors/plan/executor.ts
export default async function planExecutor(
  options: PlanExecutorSchema,
  context: ExecutorContext
): Promise<{ success: boolean }> {
  // Add logging
  console.log('Plan Options:', JSON.stringify(options, null, 2));
  console.log('Context:', JSON.stringify(context, null, 2));
  
  // Your executor logic...
}
```

Run with verbose output:
```bash
nxt-plan accounts-myapp-dev --verbose
```

### Debug Generators

```typescript
// libs/nx-terraform/src/generators/module/generator.ts
export default async function moduleGenerator(
  tree: Tree,
  options: ModuleGeneratorSchema
) {
  console.log('Generator Options:', options);
  console.log('Tree:', tree.listChanges());
  
  // Your generator logic...
}
```

Run with dry-run:
```bash
nx g @myorg/nx-terraform:module test --dry-run
```

## Project Structure

```
monorepo/
├── libs/
│   ├── nx-terraform/              # 👈 Your plugin
│   │   ├── src/
│   │   │   ├── executors/
│   │   │   │   ├── init/
│   │   │   │   │   ├── executor.ts
│   │   │   │   │   ├── executor.spec.ts
│   │   │   │   │   └── schema.json
│   │   │   │   ├── plan/
│   │   │   │   └── apply/
│   │   │   ├── generators/
│   │   │   │   ├── module/
│   │   │   │   │   ├── generator.ts
│   │   │   │   │   ├── generator.spec.ts
│   │   │   │   │   ├── schema.json
│   │   │   │   │   └── files/
│   │   │   │   │       ├── main.tf__template__
│   │   │   │   │       └── variables.tf__template__
│   │   │   │   ├── account/
│   │   │   │   └── composition/
│   │   │   ├── utils/
│   │   │   │   ├── terraform-utils.ts
│   │   │   │   └── aws-utils.ts
│   │   │   └── index.ts
│   │   ├── executors.json
│   │   ├── generators.json
│   │   ├── package.json
│   │   ├── project.json
│   │   └── tsconfig.json
│   ├── terraform-modules/         # Your Terraform modules
│   │   ├── vpc/
│   │   └── rds/
│   └── terraform-compositions/
├── apps/
│   └── accounts/                  # Your account configs
│       ├── myapp-dev/
│       └── myapp-prod/
└── nx.json
```

## Common Tasks

### Add a New Executor

```bash
# Generate executor scaffold
nx g @nx/plugin:executor my-executor \
  --project=nx-terraform \
  --directory=src/executors/my-executor

# This creates:
# - src/executors/my-executor/executor.ts
# - src/executors/my-executor/schema.json
# - src/executors/my-executor/executor.spec.ts
```

Then add to `executors.json`:
```json
{
  "executors": {
    "my-executor": {
      "implementation": "./src/executors/my-executor/executor",
      "schema": "./src/executors/my-executor/schema.json",
      "description": "My custom executor"
    }
  }
}
```

### Add a New Generator

```bash
# Generate generator scaffold
nx g @nx/plugin:generator my-generator \
  --project=nx-terraform \
  --directory=src/generators/my-generator

# This creates:
# - src/generators/my-generator/generator.ts
# - src/generators/my-generator/schema.json
# - src/generators/my-generator/generator.spec.ts
# - src/generators/my-generator/files/
```

Then add to `generators.json`:
```json
{
  "generators": {
    "my-generator": {
      "factory": "./src/generators/my-generator/generator",
      "schema": "./src/generators/my-generator/schema.json",
      "description": "My custom generator"
    }
  }
}
```

## CI/CD Integration

### Build Plugin First

```yaml
# .github/workflows/ci.yml
name: CI

on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
      
      - name: Install dependencies
        run: npm ci
      
      # Build plugin first
      - name: Build plugin
        run: nx build nx-terraform
      
      # Then run affected commands
      - name: Validate affected projects
        run: nx affected -t validate
      
      - name: Format check
        run: nx affected -t fmt --check
      
      - name: Lint
        run: nx affected -t tflint
```

### Cache Plugin Build

```yaml
- name: Cache Nx
  uses: actions/cache@v3
  with:
    path: |
      .nx/cache
      dist/libs/nx-terraform
    key: nx-${{ hashFiles('**/package-lock.json') }}-${{ hashFiles('libs/nx-terraform/**/*') }}
```

## Publishing (Optional)

If you want to share the plugin across multiple repos:

### 1. Update package.json

```json
{
  "name": "@myorg/nx-terraform",
  "version": "1.0.0",
  "private": false,
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "https://github.com/myorg/terraform-monorepo"
  }
}
```

### 2. Build and Publish

```bash
# Build
nx build nx-terraform

# Publish to npm
cd dist/libs/nx-terraform
npm publish --access public
```

### 3. Use in Other Repos

```bash
npm install --save-dev @govuk-once/nx-terraform
```

## Best Practices

### 1. Version the Plugin with Your Monorepo

Since the plugin is part of your monorepo:
- It versions with your infrastructure code
- Changes to the plugin affect the same projects
- No version mismatches between plugin and usage

### 2. Use Nx's Affected Commands

```bash
# Only validate what changed
nx affected -t validate

# See what's affected by plugin changes
nx affected:graph
```

### 3. Keep Plugin Simple

- One executor per Terraform command
- Generators follow consistent patterns
- Utilities are pure functions
- Minimal external dependencies

### 4. Document Everything

Add JSDoc comments:
```typescript
/**
 * Initialize Terraform workspace with backend configuration
 * 
 * @param options - Executor options
 * @param context - Nx executor context
 * @returns Promise with success status
 * 
 * @example
 * ```bash
 * nxt-init accounts-myapp-dev
 * nxt-init accounts-myapp-dev --reconfigure
 * ```
 */
export default async function initExecutor(
  options: InitExecutorSchema,
  context: ExecutorContext
): Promise<{ success: boolean }> {
  // ...
}
```

## Troubleshooting

### Plugin Not Found

```bash
# Rebuild the plugin
nx build nx-terraform

# Check it's in dist/
ls dist/libs/nx-terraform
```

### Schema Validation Errors

Ensure schema.json files are valid:
```bash
# Validate schema
npx ajv validate -s libs/nx-terraform/src/executors/plan/schema.json
```

### Changes Not Reflected

```bash
# Clear Nx cache
nx reset

# Rebuild plugin
nx build nx-terraform
```

## Resources

- [Nx Plugin Guide](https://nx.dev/extending-nx/intro/getting-started)
- [Creating Executors](https://nx.dev/extending-nx/recipes/local-executors)
- [Creating Generators](https://nx.dev/extending-nx/recipes/local-generators)
- [Plugin Testing](https://nx.dev/extending-nx/recipes/local-generators#testing)

---

**Pro Tip**: Keep the plugin in watch mode during development:
```bash
nx build nx-terraform --watch
```

Then in another terminal, use the plugin immediately:
```bash
nx g @govuk-once/nx-terraform:module new-feature
```
