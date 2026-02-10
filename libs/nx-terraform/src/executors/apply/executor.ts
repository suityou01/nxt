import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import chalk from "chalk";

export interface ApplyExecutorSchema {
  planFile?: string;
  autoApprove?: boolean;
  requirePlan?: boolean;
}

export default async function applyExecutor(
  options: ApplyExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);
  const planFile = options.planFile || "tfplan";
  const planPath = path.join(fullPath, planFile);

  console.log(chalk.blue(`🚀 Applying Terraform for ${projectName}...`));

  try {
    // Check if plan file exists when required
    if (options.requirePlan && !fs.existsSync(planPath)) {
      console.error(chalk.red(`✗ Plan file not found: ${planFile}`));
      console.error(chalk.yellow(`Run 'nxt-plan ${projectName}' first`));
      return { success: false };
    }

    let cmd = "terraform apply";

    if (fs.existsSync(planPath)) {
      cmd += ` ${planFile}`;
    } else if (options.autoApprove) {
      cmd += " -auto-approve";
    }

    execSync(cmd, {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log(chalk.green(`✓ Apply completed successfully`));

    // Clean up plan file
    if (fs.existsSync(planPath)) {
      fs.unlinkSync(planPath);
      console.log(chalk.gray(`🧹 Cleaned up plan file`));
    }

    return { success: true };
  } catch (error) {
    console.error(chalk.red(`✗ Apply failed`));
    console.error(error);
    return { success: false };
  }
}
