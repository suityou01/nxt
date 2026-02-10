import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as path from "path";
import chalk from "chalk";
import {
  getProjectConfig,
  buildTerraformCommand,
} from "../../utils/terraform-utils";

export interface PlanExecutorSchema {
  varFile?: string;
  vars?: Record<string, string>;
  out?: string;
  destroy?: boolean;
}

export default async function planExecutor(
  options: PlanExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);

  console.log(chalk.blue(`📋 Running Terraform plan for ${projectName}...`));

  try {
    // Load project configuration
    const config = getProjectConfig(fullPath);

    // Build command with vars
    const varFile = options.varFile || config.varFile || "terraform.tfvars";
    const vars = { ...config.vars, ...options.vars };

    let cmd = `terraform plan -out=${options.out || "tfplan"}`;

    if (options.destroy) {
      cmd += " -destroy";
    }

    if (varFile && require("fs").existsSync(path.join(fullPath, varFile))) {
      cmd += ` -var-file=${varFile}`;
    }

    // Add individual vars
    for (const [key, value] of Object.entries(vars)) {
      cmd += ` -var="${key}=${value}"`;
    }

    execSync(cmd, {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log(chalk.green(`✓ Plan completed successfully`));
    console.log(chalk.yellow(`💾 Plan saved to: ${options.out || "tfplan"}`));

    return { success: true };
  } catch (error) {
    console.error(chalk.red(`✗ Plan failed`));
    console.error(error);
    return { success: false };
  }
}
