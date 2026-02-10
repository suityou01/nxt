import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";
import { checkAwsCliAvailable, getAwsAccountId, verifyAwsAccount, checkS3BucketExists } from "../../utils/aws-utils";

export interface InitExecutorSchema {
  backendConfig?: Record<string, string>;
  reconfigure?: boolean;
  createBackendBucket?: boolean;
  skipBackendBucketCheck?: boolean;
  forceBootstrap?: boolean;
}

export interface BackendBucketConfig {
  bucket: string;
  region: string;
  key?: string;
  kms_key_id?: string;
  use_lockfile?: string | boolean;
  allowed_account_ids?: string[];
}

/**
 * Extract account ID from backend config or main.tf
 */
function extractExpectedAccountId(backendConfig: BackendBucketConfig | null): string | null {
  if (!backendConfig?.bucket) return null;
  
  // Try to extract account ID from bucket name pattern: project-env-ACCOUNTID-tfstate
  const match = backendConfig.bucket.match(/(\d{12})/);
  return match ? match[1] : null;
}

/**
 * Parse backend configuration from terraform.tf
 */
function parseMainTfBackend(filePath: string): {
  hasBackendBlock: boolean;
  isConfigured: boolean;
  config: Record<string, any>;
  usesVariables: boolean;
} {
  if (!fs.existsSync(filePath)) {
    return {
      hasBackendBlock: false,
      isConfigured: false,
      config: {},
      usesVariables: false,
    };
  }

  const content = fs.readFileSync(filePath, "utf-8");

  // Check if backend "s3" block exists
  const backendMatch = content.match(/backend\s+"s3"\s*\{([^}]*)\}/s);

  if (!backendMatch) {
    return {
      hasBackendBlock: false,
      isConfigured: false,
      config: {},
      usesVariables: false,
    };
  }

  const backendBlock = backendMatch[1];
  const config: Record<string, any> = {};
  let usesVariables = false;

  // Check if block is empty or only has comments/whitespace
  const nonCommentContent = backendBlock
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      return trimmed && !trimmed.startsWith("#") && !trimmed.startsWith("//");
    })
    .join("");

  const isConfigured = nonCommentContent.length > 0;

  if (isConfigured) {
    // Parse configuration values
    const simplePattern = /(\w+)\s*=\s*"([^"]+)"/g;
    let match;
    while ((match = simplePattern.exec(backendBlock)) !== null) {
      config[match[1]] = match[2];
    }

    // Parse boolean/literal values
    const literalPattern = /(\w+)\s*=\s*(true|false|\d+)/g;
    while ((match = literalPattern.exec(backendBlock)) !== null) {
      config[match[1]] = match[2] === "true" || match[2] === "false" 
        ? match[2] === "true" 
        : match[2];
    }

    // Check for variable references
    usesVariables = /var\./.test(backendBlock);
  }

  return {
    hasBackendBlock: true,
    isConfigured,
    config,
    usesVariables,
  };
}

/**
 * Generate inline backend configuration in main.tf
 */
function updateMainTfWithBackend(
  mainTfPath: string,
  backendConfig: BackendBucketConfig,
): void {
  const content = fs.readFileSync(mainTfPath, "utf-8");

  // Create the backend configuration block
  const backendBlock = `  backend "s3" {
    bucket         = "${backendConfig.bucket}"
    key            = "${backendConfig.key}"
    region         = "${backendConfig.region}"
    encrypt        = true
    ${backendConfig.kms_key_id && backendConfig.kms_key_id !== "<Need to change this>" 
      ? `kms_key_id     = "${backendConfig.kms_key_id}"\n    ` 
      : ""}
    # S3 Native State Locking (Terraform 1.10+)
    use_lockfile   = true
  }`;

  // Replace existing backend block or add after terraform block opening
  let updatedContent: string;

  if (/backend\s+"s3"\s*\{/.test(content)) {
    // Replace existing backend block
    updatedContent = content.replace(
      /backend\s+"s3"\s*\{[^}]*\}/s,
      backendBlock,
    );
  } else {
    // Add backend block after terraform opening brace
    updatedContent = content.replace(
      /(terraform\s*\{[^\{]*?)(required_version|required_providers)/s,
      `$1${backendBlock}\n  \n  $2`,
    );
  }

  fs.writeFileSync(mainTfPath, updatedContent, "utf-8");
}

/**
 * Verify bucket configuration meets requirements
 */
async function verifyBucketConfiguration(
  bucket: string,
  region: string,
): Promise<{ valid: boolean; issues: string[] }> {
  const issues: string[] = [];

  try {
    // Check versioning
    const versioningResult = execSync(
      `aws s3api get-bucket-versioning --bucket ${bucket} --region ${region}`,
      { stdio: "pipe", encoding: "utf-8" },
    );
    const versioning = JSON.parse(versioningResult);
    if (versioning.Status !== "Enabled") {
      issues.push("Versioning is not enabled");
    }

    // Check encryption
    try {
      execSync(
        `aws s3api get-bucket-encryption --bucket ${bucket} --region ${region}`,
        { stdio: "pipe" },
      );
    } catch {
      issues.push("Server-side encryption is not configured");
    }

    // Check public access block
    const publicAccessResult = execSync(
      `aws s3api get-public-access-block --bucket ${bucket} --region ${region}`,
      { stdio: "pipe", encoding: "utf-8" },
    );
    const publicAccess = JSON.parse(publicAccessResult);
    const config = publicAccess.PublicAccessBlockConfiguration;
    if (
      !config.BlockPublicAcls ||
      !config.IgnorePublicAcls ||
      !config.BlockPublicPolicy ||
      !config.RestrictPublicBuckets
    ) {
      issues.push("Public access is not fully blocked");
    }
  } catch (error) {
    issues.push(`Unable to verify bucket configuration: ${error}`);
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Creates an S3 bucket with versioning and encryption enabled for Terraform state
 */
async function createBackendBucket(
  bucket: string,
  region: string,
): Promise<void> {
  console.log(chalk.blue(`📦 Creating backend bucket: ${bucket}...`));

  try {
		const env = { ...process.env, AWS_PAGER: "" };
		
    // Create bucket
    if (region === "us-east-1") {
      execSync(`aws s3 mb s3://${bucket} --region ${region}`, {
        stdio: "inherit",
				env,
      });
    } else {
      execSync(
        `aws s3api create-bucket --bucket ${bucket} --region ${region} --create-bucket-configuration LocationConstraint=${region}`,
        { stdio: "inherit", env },
      );
    }

    // Enable versioning
    console.log(chalk.gray("  ├─ Enabling versioning..."));
    execSync(
      `aws s3api put-bucket-versioning --bucket ${bucket} --region ${region} --versioning-configuration Status=Enabled`,
      { stdio: "pipe", env },
    );

    // Enable encryption
    console.log(chalk.gray("  ├─ Enabling encryption..."));
    const encryptionConfig = JSON.stringify({
      Rules: [
        {
          ApplyServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" },
          BucketKeyEnabled: true,
        },
      ],
    });
    execSync(
      `aws s3api put-bucket-encryption --bucket ${bucket} --region ${region} --server-side-encryption-configuration '${encryptionConfig}'`,
      { stdio: "pipe", env },
    );

    // Block public access
    console.log(chalk.gray("  ├─ Blocking public access..."));
    execSync(
      `aws s3api put-public-access-block --bucket ${bucket} --region ${region} --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"`,
      { stdio: "pipe", env },
    );

    // Lifecycle policy
    console.log(chalk.gray("  └─ Configuring lifecycle policy..."));
    const lifecycleConfig = JSON.stringify({
      Rules: [
        {
          ID: "delete-old-versions",
          Status: "Enabled",
          NoncurrentVersionExpiration: { NoncurrentDays: 90 },
					Filter: {},
        },
      ],
    });
    execSync(
      `aws s3api put-bucket-lifecycle-configuration --bucket ${bucket} --region ${region} --lifecycle-configuration '${lifecycleConfig}'`,
      { stdio: "pipe", env },
    );

    console.log(chalk.green(`✓ Backend bucket created: ${bucket}`));
  } catch (error) {
    console.error(chalk.red(`✗ Failed to create backend bucket`));
    throw error;
  }
}

/**
 * Creates a KMS key with alias for Terraform state encryption
 */
async function createKmsKey(
  alias: string,
  region: string,
  accountId: string,
): Promise<string> {
  console.log(chalk.blue(`🔐 Creating KMS key with alias: ${alias}...`));

  try {
    const env = { ...process.env, AWS_PAGER: "" };

    // Check if alias already exists
    try {
      const existingKey = execSync(
        `aws kms describe-key --key-id alias/${alias} --region ${region}`,
        { stdio: "pipe", encoding: "utf-8", env }
      );
      const keyData = JSON.parse(existingKey);
      console.log(chalk.green(`✓ KMS key already exists: ${keyData.KeyMetadata.KeyId}`));
      return keyData.KeyMetadata.Arn;
    } catch {
      // Alias doesn't exist, continue to create
    }

    // Create the KMS key
    console.log(chalk.gray("  ├─ Creating KMS key..."));
    const createResult = execSync(
      `aws kms create-key --description "Terraform state encryption key" --region ${region}`,
      { stdio: "pipe", encoding: "utf-8", env }
    );
    const keyData = JSON.parse(createResult);
    const keyId = keyData.KeyMetadata.KeyId;
    const keyArn = keyData.KeyMetadata.Arn;

    // Create the alias
    console.log(chalk.gray(`  ├─ Creating alias: ${alias}...`));
    execSync(
      `aws kms create-alias --alias-name alias/${alias} --target-key-id ${keyId} --region ${region}`,
      { stdio: "pipe", env }
    );

    // Add key policy to allow the account to use it
    console.log(chalk.gray("  └─ Configuring key policy..."));
    const keyPolicy = JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "Enable IAM User Permissions",
          Effect: "Allow",
          Principal: {
            AWS: `arn:aws:iam::${accountId}:root`
          },
          Action: "kms:*",
          Resource: "*"
        },
        {
          Sid: "Allow S3 to use the key",
          Effect: "Allow",
          Principal: {
            Service: "s3.amazonaws.com"
          },
          Action: [
            "kms:Decrypt",
            "kms:GenerateDataKey"
          ],
          Resource: "*"
        }
      ]
    });

    execSync(
      `aws kms put-key-policy --key-id ${keyId} --policy-name default --policy '${keyPolicy}' --region ${region}`,
      { stdio: "pipe", env }
    );

    console.log(chalk.green(`✓ KMS key created: ${keyArn}`));
    return keyArn;
  } catch (error) {
    console.error(chalk.red(`✗ Failed to create KMS key`));
    throw error;
  }
}

/**
 * Resolve complete backend configuration from multiple sources
 */
function resolveBackendConfig(
  projectRoot: string,
  projectName: string,
  optionsConfig?: Record<string, string>,
): BackendBucketConfig | null {
  const terraformTfPath = path.join(projectRoot, "terraform.tf");

  const terraformTfBackend = parseMainTfBackend(terraformTfPath);

  console.log(chalk.gray("📋 Backend configuration sources:"));
  console.log(
    chalk.gray(
      `   terraform.tf: ${terraformTfBackend.hasBackendBlock ? (terraformTfBackend.isConfigured ? "configured" : "empty") : "not found"}`,
    ),
  );
  console.log(
    chalk.gray(`   executor options: ${optionsConfig ? "provided" : "none"}`),
  );
  console.log("");

  // Merge configurations (priority: options > main.tf)
  let mergedConfig: Record<string, any> = {};
  
  // Start with terraform.tf config (if not using variables)
  if (terraformTfBackend.isConfigured && !terraformTfBackend.usesVariables) {
    mergedConfig = { ...terraformTfBackend.config };
  }
  
  // Finally, override with explicit options
  if (optionsConfig) {
    mergedConfig = { ...mergedConfig, ...optionsConfig };
  }

  console.log(chalk.gray("📝 Resolved configuration:"));
  console.log(chalk.gray(`   bucket: ${mergedConfig["bucket"] || "not set"}`));
  console.log(chalk.gray(`   region: ${mergedConfig["region"] || "not set"}`));
  console.log(chalk.gray(`   key: ${mergedConfig["key"] || "not set"}`));
  console.log("");

  if (!mergedConfig["bucket"] || mergedConfig["bucket"] === "<Need to change this>") {
    console.log(
      chalk.yellow("⚠️  No valid bucket configuration found or needs setup"),
    );
    return null;
  }

  // Extract project/environment from path for default key
  const pathParts = projectName.split("-");
  const defaultKey = pathParts.length >= 3
    ? `${pathParts[1]}/${pathParts[2]}/${pathParts[2]}.tfstate`
    : "terraform.tfstate";

  return {
    bucket: mergedConfig["bucket"],
    region: mergedConfig["region"] || "eu-west-2",
    key: mergedConfig["key"] || defaultKey,
    kms_key_id: mergedConfig["kms_key_id"],
    use_lockfile: mergedConfig["use_lockfile"] !== undefined 
      ? mergedConfig["use_lockfile"]
      : true,
    allowed_account_ids: mergedConfig["allowed_account_ids"],
  };
}

export default async function initExecutor(
  options: InitExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  const projectName = context.projectName!;
  const projectConfig = context.projectsConfigurations!.projects[projectName];

  if (!projectConfig) {
    throw new Error(`Project ${projectName} not found`);
  }

  const projectRoot = projectConfig.root;
  const fullPath = path.join(context.root, projectRoot);
  const mainTfPath = path.join(fullPath, "main.tf");

  console.log(chalk.blue(`🔧 Initializing Terraform for ${projectName}...`));
  console.log("");

  try {
    // 1. Check AWS CLI is available
    console.log(chalk.blue("🔍 Checking AWS CLI..."));
    const cliCheck = checkAwsCliAvailable();
    if (!cliCheck.available) {
      console.log(chalk.red(`❌ ${cliCheck.error}`));
      return { success: false };
    }
    console.log(chalk.green("✓ AWS CLI available"));
    console.log("");

    // 2. Check AWS authentication
    console.log(chalk.blue("🔐 Verifying AWS authentication..."));
    const currentAccountId =  getAwsAccountId();
    if (!currentAccountId) {
      console.log(chalk.red("❌ Not authenticated to AWS"));
      console.log(chalk.yellow("   Run: aws configure"));
      console.log(chalk.yellow("   Or: aws sso login --profile <profile-name>"));
      return { success: false };
    }
    console.log(chalk.green(`✓ Authenticated to AWS Account: ${currentAccountId}`));
    console.log("");

    // 3. Resolve backend configuration
    const backendConfig = resolveBackendConfig(
      fullPath,
      projectName,
      options.backendConfig,
    );

    if (!backendConfig) {
      console.log(chalk.yellow("⚠️  No backend configuration - initializing without remote state"));
      console.log("");
    } else {
      // 4. Verify correct AWS account
      const expectedAccountId = extractExpectedAccountId(backendConfig);
      if (expectedAccountId) {
        console.log(chalk.blue("🎯 Verifying AWS account match..."));
        const accountCheck = verifyAwsAccount(expectedAccountId);
        
        if (!accountCheck.valid) {
          console.log(chalk.red(`❌ ${accountCheck.error}`));
          if (accountCheck.currentAccountId) {
            console.log("");
            console.log(chalk.yellow("💡 Solutions:"));
            console.log(chalk.yellow(`   1. Switch to correct AWS account (${expectedAccountId})`));
            console.log(chalk.yellow(`   2. Update backend configuration to match current account (${accountCheck.currentAccountId})`));
          }
          return { success: false };
        }
        console.log(chalk.green(`✓ Connected to correct account: ${expectedAccountId}`));
        console.log("");
      }

      // 5. Check/create backend bucket
      if (!options.skipBackendBucketCheck) {
        console.log(chalk.blue("🚀 Checking backend infrastructure..."));
        console.log("");

        const bucketExists = checkS3BucketExists(
          backendConfig.bucket,
          backendConfig.region,
        );

        if (!bucketExists) {
						await createKmsKey("terraform-key", backendConfig.region, currentAccountId);
          if (options.createBackendBucket !== false) {
            await createBackendBucket(backendConfig.bucket, backendConfig.region);
            console.log("");
          } else {
            console.log(chalk.red(`❌ Backend bucket ${backendConfig.bucket} does not exist`));
            console.log(chalk.yellow("   Run with createBackendBucket=true to create it"));
            return { success: false };
          }
        } else {
          console.log(chalk.green(`✓ Backend bucket exists: ${backendConfig.bucket}`));

          const verification = await verifyBucketConfiguration(
            backendConfig.bucket,
            backendConfig.region,
          );

          if (!verification.valid) {
            console.log("");
            console.log(chalk.yellow("⚠️  Bucket configuration issues found:"));
            verification.issues.forEach((issue) => {
              console.log(chalk.yellow(`   • ${issue}`));
            });
            console.log("");
          } else {
            console.log(chalk.green("✓ Bucket configuration meets requirements"));
          }
        }

				
        // Update main.tf with inline backend config
        console.log(chalk.blue("📝 Updating main.tf with backend configuration..."));
        updateMainTfWithBackend(mainTfPath, backendConfig);
        console.log(chalk.green("✓ main.tf updated with inline backend config"));
        console.log("");
      }
    }

    // 6. Run terraform init
    const initCmd = `terraform init${options.reconfigure ? " -reconfigure" : ""}`;
    console.log(chalk.blue("🔧 Running terraform init..."));
    console.log("");

    execSync(initCmd, {
      cwd: fullPath,
      stdio: "inherit",
    });

    console.log("");
    console.log(chalk.green(`✅ Terraform initialized successfully`));
    return { success: true };
  } catch (error) {
    console.error("");
    console.error(chalk.red(`❌ Failed to initialize Terraform`));
    console.error(error);
    return { success: false };
  }
}

export {
  extractExpectedAccountId,
  createBackendBucket,
  verifyBucketConfiguration,
  resolveBackendConfig,
  parseMainTfBackend,
  updateMainTfWithBackend,
};
