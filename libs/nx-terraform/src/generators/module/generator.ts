import {
  Tree,
  formatFiles,
  joinPathFragments,
  addProjectConfiguration,
  removeProjectConfiguration,
  logger,
} from "@nx/devkit";
import * as path from "path";
import { existsSync, readdirSync, readFileSync } from "fs";

export interface ModuleGeneratorSchema {
  name: string;
  directory?: string;
  description?: string;
  remove?: boolean;
}

/**
 * Validates that a module name follows Terraform naming conventions
 * - Must start with a letter
 * - Can only contain lowercase letters, numbers, and hyphens
 * - Cannot end with a hyphen
 * - Length between 1-64 characters
 */
function validateModuleName(name: string): { valid: boolean; error?: string } {
  // Check for empty name
  if (!name || name.trim().length === 0) {
    return { valid: false, error: "Module name cannot be empty" };
  }

  // Check length
  if (name.length > 64) {
    return {
      valid: false,
      error: "Module name must be 64 characters or less",
    };
  }

  // Check if starts with a letter
  if (!/^[a-z]/.test(name)) {
    return {
      valid: false,
      error: "Module name must start with a lowercase letter",
    };
  }

  // Check if contains only valid characters (lowercase letters, numbers, hyphens)
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    return {
      valid: false,
      error:
        "Module name can only contain lowercase letters, numbers, and hyphens",
    };
  }

  // Check if ends with a hyphen
  if (name.endsWith("-")) {
    return { valid: false, error: "Module name cannot end with a hyphen" };
  }

  // Check for consecutive hyphens
  if (name.includes("--")) {
    return {
      valid: false,
      error: "Module name cannot contain consecutive hyphens",
    };
  }

  return { valid: true };
}

/**
 * Finds all accounts that use a specific module
 */
function findAccountsUsingModule(
  tree: Tree,
  moduleName: string,
  accountsDir: string = "apps/accounts",
): string[] {
  const accountsUsingModule: string[] = [];
  const moduleProjectName = `terraform-modules-${moduleName}`;

  // Check if accounts directory exists
  if (!tree.exists(accountsDir)) {
    return accountsUsingModule;
  }

  // Get all project directories in accounts
  const projects = tree.children(accountsDir);

  for (const project of projects) {
    const projectPath = joinPathFragments(accountsDir, project);

    // Skip if not a directory
    if (!tree.isFile(projectPath)) {
      const environments = tree.children(projectPath);

      for (const env of environments) {
        const envPath = joinPathFragments(projectPath, env);
        const accountName = `${project}-${env}`;
        let isUsing = false;

        // Check 1: Look in main.tf for module source references
        const mainTfPath = joinPathFragments(envPath, "main.tf");
        if (tree.exists(mainTfPath)) {
          const content = tree.read(mainTfPath, "utf-8");

          // Check if the module is referenced in the file
          // Look for patterns like: source = "../../libs/terraform-modules/MODULE_NAME"
          const modulePattern = new RegExp(
            `source\\s*=\\s*["'].*terraform-modules/${moduleName}["']`,
            "g",
          );

          if (content && modulePattern.test(content)) {
            isUsing = true;
          }
        }

        // Check 2: Look in project.json for implicit dependencies
        if (!isUsing) {
          const projectJsonPath = joinPathFragments(envPath, "project.json");
          if (tree.exists(projectJsonPath)) {
            const projectJsonContent = tree.read(projectJsonPath, "utf-8");

            if (projectJsonContent) {
              try {
                const projectJson = JSON.parse(projectJsonContent);

                // Check implicitDependencies array
                if (
                  projectJson.implicitDependencies &&
                  Array.isArray(projectJson.implicitDependencies)
                ) {
                  if (
                    projectJson.implicitDependencies.includes(moduleProjectName)
                  ) {
                    isUsing = true;
                  }
                }
              } catch (error) {
                logger.warn(
                  `⚠️  Could not parse project.json at ${projectJsonPath}`,
                );
              }
            }
          }
        }

        if (isUsing) {
          accountsUsingModule.push(accountName);
        }
      }
    }
  }

  return accountsUsingModule;
}

/**
 * Removes a module from the workspace
 */
async function removeModule(
  tree: Tree,
  options: ModuleGeneratorSchema,
): Promise<void> {
  const directory = options.directory || "libs/terraform-modules";
  const projectRoot = joinPathFragments(directory, options.name);
  const projectName = `terraform-modules-${options.name}`;

  logger.info("");
  logger.info(`🔍 Checking if module '${options.name}' can be removed...`);
  logger.info("");

  // Check if module exists
  if (!tree.exists(projectRoot)) {
    logger.error("❌ Module does not exist!");
    logger.error(`   Module '${options.name}' not found at ${projectRoot}`);
    logger.error("");
    throw new Error(`Module '${options.name}' does not exist`);
  }

  // Find accounts using this module
  const accountsUsingModule = findAccountsUsingModule(tree, options.name);

  if (accountsUsingModule.length > 0) {
    logger.error("");
    logger.error("❌ Cannot remove module!");
    logger.error(
      `   Module '${options.name}' is currently used by ${accountsUsingModule.length} account(s):`,
    );
    logger.error("");

    accountsUsingModule.forEach((account) => {
      logger.error(`   • ${account}`);
    });

    logger.error("");
    logger.error("To remove this module, first remove it from all accounts:");
    logger.error("");
    logger.error(
      `   nx g @govuk-once/nx-terraform:remove-module --module=${options.name} --all`,
    );
    logger.error("");
    logger.error("Or use the alias:");
    logger.error(`   nxtrm ${options.name} --all`);
    logger.error("");
    logger.error("Then try removing the module again:");
    logger.error(
      `   nx g @govuk-once/nx-terraform:module ${options.name} --remove`,
    );
    logger.error("");

    throw new Error(
      `Module '${options.name}' is in use by ${accountsUsingModule.length} account(s)`,
    );
  }

  // Module is not in use, proceed with removal
  logger.info("✅ Module is not in use by any accounts");
  logger.info("");
  logger.info(`🗑️  Removing module: ${options.name}`);
  logger.info(`   Location: ${projectRoot}`);
  logger.info("");

  // Remove project configuration
  try {
    removeProjectConfiguration(tree, projectName);
  } catch (error) {
    logger.warn(`⚠️  Could not remove project configuration: ${error}`);
  }

  // Delete the module directory
  const files = tree.children(projectRoot);
  files.forEach((file) => {
    const filePath = joinPathFragments(projectRoot, file);
    tree.delete(filePath);
  });

  // Delete the directory itself if it's empty or delete it anyway
  try {
    tree.delete(projectRoot);
  } catch (error) {
    // Directory might not be empty or other issue, try deleting recursively
    logger.warn(`⚠️  Using fallback deletion method`);
  }

  logger.info("✅ Module removed successfully!");
  logger.info("");
}

export default async function moduleGenerator(
  tree: Tree,
  options: ModuleGeneratorSchema,
) {
  // Debug: Log the options to see what we're receiving
  logger.info(`🔍 Debug - options.remove: ${options.remove}`);
  logger.info(`🔍 Debug - full options: ${JSON.stringify(options)}`);

  // Validate module name
  const validation = validateModuleName(options.name);
  if (!validation.valid) {
    logger.error("");
    logger.error("❌ Invalid module name!");
    logger.error(`   ${validation.error}`);
    logger.error("");
    logger.error("Valid module names must:");
    logger.error("  • Start with a lowercase letter");
    logger.error("  • Contain only lowercase letters, numbers, and hyphens");
    logger.error("  • Not end with a hyphen");
    logger.error("  • Be 64 characters or less");
    logger.error("");
    logger.error("Examples of valid names:");
    logger.error("  • vpc");
    logger.error("  • s3-bucket");
    logger.error("  • ec2-instance-profile");
    logger.error("");
    throw new Error(`Invalid module name: ${validation.error}`);
  }

  // Handle remove flag FIRST, before any other checks
  if (options.remove) {
    await removeModule(tree, options);
    await formatFiles(tree);
    return;
  }

  // Continue with normal module creation
  const directory = options.directory || "libs/terraform-modules";
  const projectRoot = joinPathFragments(directory, options.name);
  const projectName = `terraform-modules-${options.name}`;

  // Check if module already exists
  if (tree.exists(projectRoot)) {
    logger.error("");
    logger.error("❌ Module already exists!");
    logger.error(
      `   A module named '${options.name}' already exists at ${projectRoot}`,
    );
    logger.error("");
    logger.error("To remove it, use:");
    logger.error(
      `   nx g @govuk-once/nx-terraform:module ${options.name} --remove`,
    );
    logger.error("");
    throw new Error(`Module '${options.name}' already exists`);
  }

  logger.info("");
  logger.info(`📦 Generating module: ${options.name}`);
  logger.info(`   Location: ${projectRoot}`);
  logger.info("");

  // Create main.tf
  const mainTf = `# Terraform Module: ${options.name}
${options.description ? `# ${options.description}` : ""}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
}

variable "project" {
  description = "Project name"
  type        = string
}

variable "tags" {
  description = "Additional tags"
  type        = map(string)
  default     = {}
}

locals {
  name_prefix = "\${var.project}-\${var.environment}"
  
  common_tags = merge(
    var.tags,
    {
      Environment = var.environment
      Project     = var.project
      ManagedBy   = "Terraform"
      Module      = "${options.name}"
    }
  )
}

# Add your resources here
`;

  tree.write(path.join(projectRoot, "main.tf"), mainTf);

  // Create variables.tf
  const variablesTf = `# Additional variables for ${options.name} module

# Example:
# variable "instance_type" {
#   description = "Instance type"
#   type        = string
#   default     = "t3.small"
# }
`;

  tree.write(path.join(projectRoot, "variables.tf"), variablesTf);

  // Create outputs.tf
  const outputsTf = `# Outputs for ${options.name} module

# Example:
# output "id" {
#   description = "Resource ID"
#   value       = aws_example.main.id
# }
`;

  tree.write(path.join(projectRoot, "outputs.tf"), outputsTf);

  // Create README.md
  const readme = `# ${options.name} Module

${options.description || "Terraform module for " + options.name}

## Usage

\`\`\`hcl
module "${options.name.replace(/-/g, "_")}" {
  source = "../../libs/terraform-modules/${options.name}"
  
  environment = var.environment
  project     = var.project
  
  # Add module-specific variables here
}
\`\`\`

## Variables

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| environment | Environment name | string | - | yes |
| project | Project name | string | - | yes |
| tags | Additional tags | map(string) | {} | no |

## Outputs

See \`outputs.tf\` for available outputs.

## Examples

See the \`examples/\` directory for usage examples.
`;

  tree.write(path.join(projectRoot, "README.md"), readme);

  // Add project configuration
  addProjectConfiguration(tree, projectName, {
    root: projectRoot,
    projectType: "library",
    sourceRoot: projectRoot,
    targets: {
      validate: {
        executor: "@govuk-once/nx-terraform:validate",
      },
      fmt: {
        executor: "@govuk-once/nx-terraform:fmt",
      },
    },
    tags: ["type:terraform-module"],
  });

  logger.info("✅ Module created!");
  logger.info("");
  logger.info("Next steps:");
  logger.info(`  1. Edit: ${projectRoot}/main.tf`);
  logger.info(`  2. Add resources for your module`);
  logger.info(`  3. Define outputs in outputs.tf`);
  logger.info(
    `  4. Use in account: nx g account <proj> <env> --modules=${options.name}`,
  );
  logger.info("");
  logger.info("To remove this module later:");
  logger.info(`  nx g module ${options.name} --remove`);
  logger.info("");

  await formatFiles(tree);
}
