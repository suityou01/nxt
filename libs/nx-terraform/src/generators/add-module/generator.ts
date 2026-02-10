import {
  Tree,
  formatFiles,
  logger,
  readProjectConfiguration,
  updateProjectConfiguration,
} from "@nx/devkit";
import * as path from "path";

export interface AddModuleGeneratorSchema {
  module: string;
  accounts?: string[];
  all?: boolean;
}

export default async function addModuleGenerator(
  tree: Tree,
  options: AddModuleGeneratorSchema,
) {
  logger.info("");
  logger.info(`📦 Adding module: ${options.module}`);
  logger.info("");

  // Validate module exists
  const modulePath = `libs/terraform-modules/${options.module}`;
  if (!tree.exists(modulePath)) {
    throw new Error(
      `Module '${options.module}' does not exist at ${modulePath}`,
    );
  }

  // Get list of accounts to update
  const accountsToUpdate = options.all
    ? getAllAccounts(tree)
    : options.accounts || [];

  if (accountsToUpdate.length === 0) {
    throw new Error("No accounts specified. Use --accounts=... or --all");
  }

  logger.info(`Updating ${accountsToUpdate.length} account(s):`);
  for (const account of accountsToUpdate) {
    logger.info(`  - ${account}`);
  }
  logger.info("");

  let updated = 0;
  let skipped = 0;

  for (const account of accountsToUpdate) {
    const result = addModuleToAccount(tree, account, options.module);
    if (result.updated) {
      updated++;
      logger.info(`  ✓ Updated: ${account}`);
    } else {
      skipped++;
      logger.info(`  ⊘ Skipped: ${account} (${result.reason})`);
    }
  }

  logger.info("");
  logger.info("Summary:");
  logger.info(`  ✓ Updated: ${updated}`);
  logger.info(`  ⊘ Skipped: ${skipped}`);
  logger.info("");

  await formatFiles(tree);

  return { updated, skipped };
}

function getAllAccounts(tree: Tree): string[] {
  const accountsDir = "apps/accounts";
  if (!tree.exists(accountsDir)) {
    return [];
  }

  const accounts: string[] = [];

  // Get project directories
  tree.children(accountsDir).forEach((project) => {
    const projectPath = `${accountsDir}/${project}`;
    if (tree.isFile(projectPath)) return;

    // Get environment directories within each project
    tree.children(projectPath).forEach((environment) => {
      const envPath = `${projectPath}/${environment}`;
      if (tree.isFile(envPath)) return;
      accounts.push(`${project}/${environment}`);
    });
  });

  return accounts;
}

function addModuleToAccount(
  tree: Tree,
  account: string,
  moduleName: string,
): { updated: boolean; reason?: string } {
  const accountPath = `apps/accounts/${account}`;
  const mainTfPath = `${accountPath}/main.tf`;

  if (!tree.exists(mainTfPath)) {
    return { updated: false, reason: "main.tf not found" };
  }

  const content = tree.read(mainTfPath, "utf-8");
  if (!content) {
    return { updated: false, reason: "could not read main.tf" };
  }

  // Check if module already exists
  const moduleVarName = moduleName.replace(/-/g, "_");
  const moduleRegex = new RegExp(`module\\s+"${moduleVarName}"\\s*\\{`, "g");
  if (moduleRegex.test(content)) {
    return { updated: false, reason: "module already exists" };
  }

  // Find where to insert the module
  // Insert before the last closing brace, or at the end
  const moduleBlock = `
module "${moduleVarName}" {
  source = "../../../../libs/terraform-modules/${moduleName}"
  
  environment = var.environment
  project     = var.project
}
`;

  // Insert after provider block or other modules
  let newContent: string;
  const lastModuleMatch = content.lastIndexOf('module "');

  if (lastModuleMatch !== -1) {
    // Insert after the last module
    const nextClosingBrace = content.indexOf("\n}", lastModuleMatch);
    if (nextClosingBrace !== -1) {
      newContent =
        content.slice(0, nextClosingBrace + 2) +
        moduleBlock +
        content.slice(nextClosingBrace + 2);
    } else {
      newContent = content + moduleBlock;
    }
  } else {
    // No modules yet, insert at end
    newContent = content.trimEnd() + "\n" + moduleBlock;
  }

  tree.write(mainTfPath, newContent);

  // Update outputs.tf
  updateOutputs(tree, accountPath, moduleName, "add");

  // Update project configuration (implicit dependencies)
  updateProjectDependencies(tree, account, moduleName, "add");

  return { updated: true };
}

function updateOutputs(
  tree: Tree,
  accountPath: string,
  moduleName: string,
  action: "add" | "remove",
) {
  const outputsPath = `${accountPath}/outputs.tf`;
  if (!tree.exists(outputsPath)) {
    return;
  }

  const content = tree.read(outputsPath, "utf-8") || "";
  const moduleVarName = moduleName.replace(/-/g, "_");

  if (action === "add") {
    const outputBlock = `
output "${moduleVarName}_outputs" {
  description = "Outputs from ${moduleName}"
  value       = module.${moduleVarName}
}
`;

    // Check if output already exists
    if (!content.includes(`output "${moduleVarName}_outputs"`)) {
      tree.write(outputsPath, content.trimEnd() + "\n" + outputBlock);
    }
  } else {
    // Remove output block
    const outputRegex = new RegExp(
      `\\noutput\\s+"${moduleVarName}_outputs"\\s*\\{[^}]*\\}\\n?`,
      "g",
    );
    const newContent = content.replace(outputRegex, "");
    tree.write(outputsPath, newContent);
  }
}

function updateProjectDependencies(
  tree: Tree,
  account: string,
  moduleName: string,
  action: "add" | "remove",
) {
  try {
    // Convert "project/environment" to "accounts-project-environment"
    const projectName = `accounts-${account.replace("/", "-")}`;
    const config = readProjectConfiguration(tree, projectName);

    const implicitDeps = config.implicitDependencies || [];
    const depName = `terraform-modules-${moduleName}`;

    if (action === "add") {
      if (!implicitDeps.includes(depName)) {
        implicitDeps.push(depName);
      }
    } else {
      const index = implicitDeps.indexOf(depName);
      if (index > -1) {
        implicitDeps.splice(index, 1);
      }
    }

    config.implicitDependencies = implicitDeps;
    updateProjectConfiguration(tree, projectName, config);
  } catch (error) {
    logger.warn(`Could not update project config for ${account}: ${error}`);
  }
}
