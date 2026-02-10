import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as path from "path";
import chalk from "chalk";

export default async function validateExecutor(
  options: any,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);

  console.log(chalk.blue(`✓ Validating Terraform for ${projectName}...`));

  try {
    execSync("terraform validate", {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log(chalk.green(`✓ Validation successful`));
    return { success: true };
  } catch (error) {
    console.error(chalk.red(`✗ Validation failed`));
    return { success: false };
  }
}
