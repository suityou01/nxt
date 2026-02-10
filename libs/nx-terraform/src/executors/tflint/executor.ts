import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as path from "path";
import chalk from "chalk";

export interface TflintExecutorSchema {
  config?: string;
  fix?: boolean;
}

export default async function tflintExecutor(
  options: TflintExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);

  console.log(chalk.blue(`🔍 Running tflint for ${projectName}...`));

  try {
    let cmd = "tflint";

    if (options.config) {
      cmd += ` --config=${options.config}`;
    }

    if (options.fix) {
      cmd += " --fix";
    }

    execSync(cmd, {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log(chalk.green(`✓ tflint passed`));
    return { success: true };
  } catch (error) {
    console.error(chalk.red(`✗ tflint failed`));
    return { success: false };
  }
}
