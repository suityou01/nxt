import { Tree, formatFiles, logger } from "@nx/devkit";

export interface RemoveModuleGeneratorSchema {
  module: string;
  accounts?: string[];
  all?: boolean;
}

export default async function removeModuleGenerator(
  tree: Tree,
  options: RemoveModuleGeneratorSchema,
) {
  logger.info("");
  logger.info(`🗑️  Removing module: ${options.module}`);
  logger.info("");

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

  let removed = 0;
  let skipped = 0;

  for (const account of accountsToUpdate) {
    const result = removeModuleFromAccount(tree, account, options.module);
    if (result.removed) {
      removed++;
      logger.info(`  ✓ Removed: ${account}`);
    } else {
      skipped++;
      logger.info(`  ⊘ Skipped: ${account} (${result.reason})`);
    }
  }

  logger.info("");
  logger.info("Summary:");
  logger.info(`  ✓ Removed: ${removed}`);
  logger.info(`  ⊘ Skipped: ${skipped}`);
  logger.info("");

  await formatFiles(tree);

  return { removed, skipped };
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

function removeModuleFromAccount(
  tree: Tree,
  account: string,
  moduleName: string,
): { removed: boolean; reason?: string } {
  const accountPath = `apps/accounts/${account}`;
  const mainTfPath = `${accountPath}/main.tf`;

  if (!tree.exists(mainTfPath)) {
    return { removed: false, reason: "main.tf not found" };
  }

  const content = tree.read(mainTfPath, "utf-8");
  if (!content) {
    return { removed: false, reason: "could not read main.tf" };
  }

  const moduleVarName = moduleName.replace(/-/g, "_");

  // Find and remove the module block
  const moduleRegex = new RegExp(
    `\\nmodule\\s+"${moduleVarName}"\\s*\\{[^}]*\\}\\n?`,
    "g",
  );

  if (!moduleRegex.test(content)) {
    return { removed: false, reason: "module not found" };
  }

  const newContent = content.replace(moduleRegex, "\n");
  tree.write(mainTfPath, newContent);

  // Update outputs.tf
  updateOutputs(tree, accountPath, moduleName, "remove");

  // Update project configuration
  updateProjectDependencies(tree, account, moduleName, "remove");

  return { removed: true };
}

// Reuse the same helper functions from add-module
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

  if (action === "remove") {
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
    const {
      readProjectConfiguration,
      updateProjectConfiguration,
    } = require("@nx/devkit");

    // Convert "project/environment" to "accounts-project-environment"
    const projectName = `accounts-${account.replace("/", "-")}`;
    const config = readProjectConfiguration(tree, projectName);

    const implicitDeps = config.implicitDependencies || [];
    const depName = `terraform-modules-${moduleName}`;

    if (action === "remove") {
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
