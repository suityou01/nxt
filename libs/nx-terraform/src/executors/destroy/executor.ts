import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as path from "path";
import chalk from "chalk";

export interface DestroyExecutorSchema {
  check?: boolean;
  recursive?: boolean;
}

export default async function fmtExecutor(
  options: DestroyExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);

  console.log(chalk.blue(`🎨 Formatting Terraform for ${projectName}...`));

  try {
    let cmd = "terraform fmt";
    if (options.check) cmd += " -check";
    if (options.recursive) cmd += " -recursive";

    execSync(cmd, {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log(
      chalk.green(`✓ Formatting ${options.check ? "check " : ""}successful`),
    );
    return { success: true };
  } catch (error) {
    console.error(
      chalk.red(`✗ Formatting ${options.check ? "check " : ""}failed`),
    );
    return { success: false };
  }
}
