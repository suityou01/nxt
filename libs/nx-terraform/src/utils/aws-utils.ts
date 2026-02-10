import { execSync } from "child_process";

export interface AWSCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region?: string;
}

/**
 * Check AWS CLI is installed and configured
 */
export function checkAwsCliAvailable(): { available: boolean; error?: string } {
  try {
    execSync("aws --version", { stdio: "pipe" });
    return { available: true };
  } catch {
    return {
      available: false,
      error: "AWS CLI not found. Install from: https://aws.amazon.com/cli/"
    };
  }
}

/**
 * Get current AWS account ID
 */
export function getAwsAccountId(): string | null {
  try {
    const result = execSync(
      "aws sts get-caller-identity --query Account --output text",
      {
        encoding: "utf8",
      },
    );
    return result.trim();
  } catch (error) {
    console.warn("Failed to get AWS account ID");
    return null;
  }
}

/**
 * Get AWS region from config/environment
 */
export function getAwsRegion(): string {
  // Check environment variable first
  if (process.env["AWS_REGION"]) {
    return process.env["AWS_REGION"];
  }

  if (process.env["AWS_DEFAULT_REGION"]) {
    return process.env["AWS_DEFAULT_REGION"];
  }

  try {
    const result = execSync("aws configure get region", {
      encoding: "utf8",
    });
    return result.trim() || "us-east-1";
  } catch (error) {
    return "us-east-1";
  }
}

/**
 * Verify AWS credentials are configured
 */
export function verifyAwsCredentials(): boolean {
  try {
    execSync("aws sts get-caller-identity", {
      stdio: "pipe",
    });
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Check if connected to correct AWS account
 */
export function verifyAwsAccount(
  expectedAccountId: string,
): { valid: boolean; currentAccountId?: string; error?: string } {
  const currentAccountId = getAwsAccountId();

  if (!currentAccountId) {
    return {
      valid: false,
      error: "Not authenticated to AWS. Run: aws configure",
    };
  }

  if (currentAccountId !== expectedAccountId) {
    return {
      valid: false,
      currentAccountId,
      error: `Account mismatch! Expected: ${expectedAccountId}, Current: ${currentAccountId}`,
    };
  }

  return { valid: true, currentAccountId };
}

/**
 * Assume AWS role
 */
export function assumeAwsRole(
  roleArn: string,
  sessionName: string = "terraform-session",
): AWSCredentials | null {
  try {
    const result = execSync(
      `aws sts assume-role --role-arn ${roleArn} --role-session-name ${sessionName} --output json`,
      {
        encoding: "utf8",
      },
    );

    const data = JSON.parse(result);

    return {
      accessKeyId: data.Credentials.AccessKeyId,
      secretAccessKey: data.Credentials.SecretAccessKey,
      sessionToken: data.Credentials.SessionToken,
    };
  } catch (error) {
    console.error("Failed to assume role:", error);
    return null;
  }
}

/**
 * Check if S3 bucket exists
 */
export function checkS3BucketExists(bucketName: string, region?: string): boolean {
  try {
    const regionFlag = region ? `--region ${region}` : "";
    execSync(`aws s3api head-bucket --bucket ${bucketName} ${regionFlag}`, {
      stdio: "pipe",
    });
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Create S3 bucket for Terraform state
 */
export function createTerraformStateBucket(
  bucketName: string,
  region: string = "eu-west-2",
): boolean {
  try {
    // Create bucket
    const createCmd =
      region === "us-east-1"
        ? `aws s3api create-bucket --bucket ${bucketName} --region ${region}`
        : `aws s3api create-bucket --bucket ${bucketName} --region ${region} --create-bucket-configuration LocationConstraint=${region}`;

    execSync(createCmd, { stdio: "pipe" });

    // Enable versioning
    execSync(
      `aws s3api put-bucket-versioning --bucket ${bucketName} --versioning-configuration Status=Enabled`,
      { stdio: "pipe" },
    );

    // Enable encryption
    execSync(
      `aws s3api put-bucket-encryption --bucket ${bucketName} --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'`,
      { stdio: "pipe" },
    );

    console.log(`Created Terraform state bucket: ${bucketName}`);
    return true;
  } catch (error) {
    console.error("Failed to create S3 bucket:", error);
    return false;
  }
}

/**
 * Create DynamoDB table for state locking
 */
export function createTerraformLockTable(
  tableName: string = "terraform-locks",
  region: string = "us-east-1",
): boolean {
  try {
    execSync(
      `aws dynamodb create-table \
        --table-name ${tableName} \
        --attribute-definitions AttributeName=LockID,AttributeType=S \
        --key-schema AttributeName=LockID,KeyType=HASH \
        --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5 \
        --region ${region}`,
      { stdio: "pipe" },
    );

    console.log(`Created DynamoDB lock table: ${tableName}`);
    return true;
  } catch (error) {
    console.error("Failed to create DynamoDB table:", error);
    return false;
  }
}
