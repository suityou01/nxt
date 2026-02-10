// Enhanced Account Generator - Supports multiple environments

import {
  Tree,
  formatFiles,
  generateFiles,
  joinPathFragments,
  addProjectConfiguration,
  logger,
} from "@nx/devkit";
import * as path from "path";
import { getAwsAccountId } from "../../utils/aws-utils";

export interface AccountGeneratorSchema {
  project: string;
  environment?: string;
  environments?: string;
  accountId?: string | number;
	accountIds?: string;
  region?: string;
  backendBucket?: string;
	backendBucketKey?: string;
  modules?: string[];
  kms_key_id?: string;
}

// Valid environment names
const VALID_ENVIRONMENTS = [
  "production",
  "test",
  "testing",
  "development",
  "staging",
  "integration",
  "prototype",
  "sandbox",
  "build",
] as const;

// Environment mnemonics
const ENVIRONMENT_MNEMONICS: Record<string, string[]> = {
  standard: ["development", "build", "staging", "integration", "production"],
  common: ["development", "staging", "production"],
  full: [
    "development",
    "test",
    "build",
    "staging",
    "integration",
    "production",
  ],
  dev: ["development"],
  prod: ["production"],
};

// Parse account ID mappings from command line (e.g., "dev=123,staging=456")
function parseAccountIdMappings(accountIdsInput?: string): Record<string, string> {
  if (!accountIdsInput) return {};
  
  const mappings: Record<string, string> = {};
  const pairs = accountIdsInput.split(/[\s,]+/).filter(p => p);
  
  for (const pair of pairs) {
    const [env, id] = pair.split('=').map(s => s.trim());
    if (env && id) {
      mappings[env] = id;
    }
  }
  
  return mappings;
}

// Prompt user for account ID interactively
async function promptForAccountId(project: string, environment: string): Promise<string> {
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(
      `🔑 Enter AWS Account ID for ${project}-${environment} (12 digits): `,
      (answer: string) => {
        rl.close();
        const trimmed = answer.trim();
        if (!/^\d{12}$/.test(trimmed)) {
          logger.warn(`⚠️  Warning: "${trimmed}" doesn't look like a valid 12-digit account ID`);
        }
        resolve(trimmed);
      }
    );
  });
}

export default async function accountGenerator(
  tree: Tree,
  options: AccountGeneratorSchema,
) {
  logger.info("");
  logger.info("🏗️  Generating AWS Account Configuration(s)");
  logger.info(`    Project: ${options.project}`);

  // Parse environments
  const environments = parseEnvironments(options);

  logger.info(`    Environment(s): ${environments.join(", ")}`);
  logger.info("");

  // Validate all environments
  for (const env of environments) {
    validateEnvironment(env);
  }

	// Parse account ID mappings from command line
  const accountIdMappings = parseAccountIdMappings(options.accountIds);
	
  // Parse modules
  let modules = options.modules || [];
  if (typeof modules === "string") {
    modules = (modules as string)
      .split(",")
      .map((m) => m.trim())
      .filter((m) => m);
  }

  // Validate modules exist
  if (modules.length > 0) {
    validateModulesExist(tree, modules);
  }

  // Generate account for each environment
  for (const environment of environments) {
    logger.info(`📦 Generating ${options.project}-${environment}...`);

		// Get account ID: from mapping, from single accountId option, prompt, or fall back to getAwsAccountId()
    let accountId: string | number = "";

		if (accountIdMappings[environment]) {
      accountId = accountIdMappings[environment];
      logger.info(`   Using provided Account ID: ${accountId}`);
    } else if (environments.length === 1 && options.accountId) {
      // Single environment with --accountId flag
      accountId = options.accountId;
    } else if (environments.length > 1) {
      // Multiple environments - prompt interactively
      accountId = await promptForAccountId(options.project, environment);
    }
		
    const normalizedOptions = normalizeOptions({
      ...options,
      environment,
      modules,
			accountId,
    });
		
    // Generate files from templates
    generateFilesFromTemplates(tree, normalizedOptions);

    // Generate the account configuration
    generateAccountConfig(tree, normalizedOptions);

    logger.info(`   ✅ ${normalizedOptions.projectName} created`);
  }

  logger.info("");
  logger.info("✅ All account configurations generated!");
  logger.info("");
  logger.info("Next steps:");
  logger.info(`  1. Review: apps/accounts/${options.project}/`);

  if (environments.length === 1) {
    const projectName = `accounts-${options.project}-${environments[0]}`;
    logger.info(`  2. Initialize: nxt-init ${options.project} ${environments[0]}`);
    logger.info(`  3. Plan: nxt-plan ${options.project} ${environments[0]}`);
    logger.info(`  4. Apply: nxt-apply ${options.project} ${environments[0]}`);
  } else {
    logger.info(
      `  2. Initialize all: nx run-many --target=init --projects=accounts-${options.project}-*`,
    );
    logger.info(
      `  3. Plan all: nx run-many --target=plan --projects=accounts-${options.project}-*`,
    );
    logger.info(
      `  4. Apply individually: nxt-apply accounts-${options.project}-<env>`,
    );
  }
  logger.info("");

  await formatFiles(tree);
}

function parseEnvironments(options: AccountGeneratorSchema): string[] {
  // Use environments if provided, otherwise use environment
  const envInput = options.environments || options.environment;

  if (!envInput) {
    throw new Error("Either 'environment' or 'environments' must be provided");
  }

  // Check if it's a mnemonic
  if (ENVIRONMENT_MNEMONICS[envInput.toLowerCase()]) {
    return ENVIRONMENT_MNEMONICS[envInput.toLowerCase()];
  }

  // Parse comma-delimited list
  return envInput
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e);
}

function normalizeOptions(
  options: AccountGeneratorSchema & { environment: string },
) {
  const projectPath = `${options.project}/${options.environment}`;
  const projectRoot = joinPathFragments("apps/accounts", projectPath);
	const awsAccountNumber = options.accountId ?? getAwsAccountId() ?? "<Need to change this>";
	
  return {
    ...options,
    projectName: `accounts-${options.project}-${options.environment}`,
    projectRoot,
    region: options.region || "eu-west-2",
    backendBucket: options.backendBucket ?? `${options.project}-${options.environment}-${awsAccountNumber}-tfstate`,
		backendBucketKey: options.backendBucketKey ?? `${options.project}/${options.environment}/${options.environment}.tfstate`,
  };
}

function validateEnvironment(environment: string) {
  if (!VALID_ENVIRONMENTS.includes(environment as any)) {
    logger.error("");
    logger.error(`❌ Invalid environment: "${environment}"`);
    logger.error("");
    logger.error("Valid environments are:");
    for (const env of VALID_ENVIRONMENTS) {
      logger.error(`   - ${env}`);
    }
    logger.error("");
    logger.error("Valid mnemonics are:");
    for (const [key, envs] of Object.entries(ENVIRONMENT_MNEMONICS)) {
      logger.error(`   - ${key}: ${envs.join(", ")}`);
    }
    logger.error("");

    throw new Error(
      `Environment must be one of: ${VALID_ENVIRONMENTS.join(", ")} or a valid mnemonic`,
    );
  }
}

function validateModulesExist(tree: Tree, modules: string[]) {
  const missingModules: string[] = [];

  for (const moduleName of modules) {
    const modulePath = joinPathFragments("libs/terraform-modules", moduleName);

    if (tree.exists(modulePath)) {
      logger.info(`  ✓ Module exists: ${moduleName}`);
    } else {
      missingModules.push(moduleName);
    }
  }

  if (missingModules.length > 0) {
    logger.error("");
    logger.error("❌ Missing modules:");
    for (const module of missingModules) {
      logger.error(`   - ${module}`);
    }
    logger.error("");
    logger.error("Create them first with:");
    for (const module of missingModules) {
      logger.error(`   nx g @govuk-once/nx-terraform:module ${module}`);
    }
    logger.error("");

    throw new Error(
      `Missing ${missingModules.length} module(s). Create them first.`,
    );
  }
}

function generateFilesFromTemplates(tree: Tree, options: any) {
  const templatePath = path.join(__dirname, "files");
  const substitutions = {
    accountId: options.accountId ?? "<Need to change this>",
    region: options.region,
    bucket: options.backendBucket,
    project: options.project,
    environment: options.environment,
    projectName: options.projectName,
    tmpl: "",
    modules: options.modules,
    key: `${options.project}/${options.environment}/${options.environment}.tfstate`,
    kms_key_id: options.kms_key_id ?? "<Need to change this>",
  };

  generateFiles(tree, templatePath, options.projectRoot, substitutions);
}

function generateAccountConfig(tree: Tree, options: any) {
  const { projectRoot, projectName, project, environment, modules } = options;

  // Add project configuration
  const implicitDependencies = [
    ...modules.map((m: string) => `terraform-modules-${m}`),
  ];

  addProjectConfiguration(tree, projectName, {
    root: projectRoot,
    projectType: "application",
    sourceRoot: projectRoot,
    targets: {
      init: {
        executor: "@govuk-once/nx-terraform:init",
        options: {
          // Default to automatic backend creation
          createBackendBucket: true,
        },
      },
      plan: {
        executor: "@govuk-once/nx-terraform:plan",
        dependsOn: ["init"],
      },
      apply: {
        executor: "@govuk-once/nx-terraform:apply",
        dependsOn: ["plan"],
      },
      validate: {
        executor: "@govuk-once/nx-terraform:validate",
        dependsOn: ["init"],
      },
      fmt: {
        executor: "@govuk-once/nx-terraform:fmt",
      },
    },
    tags: [
      "type:terraform-account",
      `env:${environment}`,
      `project:${project}`,
    ],
    implicitDependencies,
  });
}

// Export for testing
export {
  validateModulesExist,
  validateEnvironment,
  parseEnvironments,
  VALID_ENVIRONMENTS,
  ENVIRONMENT_MNEMONICS,
};
