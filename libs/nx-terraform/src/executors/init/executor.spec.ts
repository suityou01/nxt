/// <reference types="jest" />
import { ExecutorContext } from "@nx/devkit";
import { execSync } from "child_process";
import initExecutor, {
  checkBucketExists,
  createBackendBucket,
  ensureBackendInfrastructure,
  extractBackendConfig,
  checkForDeprecatedDynamoDB,
  InitExecutorSchema,
} from "./executor";

jest.mock("child_process");
jest.mock("fs");
jest.mock("../../utils/terraform-utils");

const mockExecSync = execSync as jest.MockedFunction<typeof execSync>;

function createMockContext(projectName: string): ExecutorContext {
  return {
    root: "/workspace",
    projectName,
    projectsConfigurations: {
      version: 2,
      projects: {
        [projectName]: {
          root: "apps/accounts/test/dev",
          projectType: "application",
          sourceRoot: "apps/accounts/test/dev",
        },
      },
    },
    cwd: "/workspace",
    isVerbose: false,
    projectGraph: { nodes: {}, dependencies: {} },
    nxJsonConfiguration: {},
  } as ExecutorContext;
}

describe("InitExecutor", () => {
  let context: ExecutorContext;
  let consoleLogSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();
    context = createMockContext("accounts-test-dev");

    const { generateBackendConfig, getProjectConfig } = require("../../utils/terraform-utils");
    generateBackendConfig.mockReturnValue(undefined);
    getProjectConfig.mockReturnValue({
      backend: { bucket: "test-terraform-state", region: "eu-west-2" },
    });
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe("checkBucketExists", () => {
    it("returns true when bucket exists", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const result = await checkBucketExists("my-bucket", "eu-west-2");
      expect(result).toBe(true);
      expect(mockExecSync).toHaveBeenCalledWith(
        "aws s3 ls s3://my-bucket --region eu-west-2",
        { stdio: "ignore" }
      );
    });

    it("returns false when bucket does not exist", async () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("Bucket not found");
      });
      const result = await checkBucketExists("my-bucket", "eu-west-2");
      expect(result).toBe(false);
    });

    it("returns false on access denied error", async () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("Access Denied");
      });
      const result = await checkBucketExists("my-bucket", "eu-west-2");
      expect(result).toBe(false);
    });
  });

  describe("createBackendBucket", () => {
    beforeEach(() => {
      mockExecSync.mockReturnValue(Buffer.from(""));
    });

    it("creates bucket in us-east-1 without location constraint", async () => {
      await createBackendBucket("my-bucket", "us-east-1");
      expect(mockExecSync).toHaveBeenCalledWith(
        "aws s3 mb s3://my-bucket --region us-east-1",
        { stdio: "inherit" }
      );
    });
	
    it("creates bucket in eu-west-2 with location constraint", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        "aws s3 mb s3://my-bucket --region eu-west-2 --create-bucket-configuration LocationConstraint=eu-west-2",
        { stdio: "inherit" }
      );
    });

    it("enables versioning on the bucket", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("put-bucket-versioning"),
        expect.objectContaining({ stdio: "pipe" })
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("Status=Enabled"),
        expect.any(Object)
      );
    });

    it("enables AES256 encryption on the bucket", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("put-bucket-encryption"),
        expect.objectContaining({ stdio: "pipe" })
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("AES256"),
        expect.any(Object)
      );
    });

    it("enables BucketKeyEnabled for encryption", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("BucketKeyEnabled"),
        expect.any(Object)
      );
    });

    it("blocks all public access", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("put-public-access-block"),
        expect.objectContaining({ stdio: "pipe" })
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("BlockPublicAcls=true"),
        expect.any(Object)
      );
    });

    it("configures lifecycle policy with 90-day retention", async () => {
      await createBackendBucket("my-bucket", "eu-west-2");
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("put-bucket-lifecycle-configuration"),
        expect.objectContaining({ stdio: "pipe" })
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("NoncurrentDays"),
        expect.any(Object)
      );
    });

    it("throws error if bucket creation fails", async () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("BucketAlreadyExists");
      });
      await expect(createBackendBucket("my-bucket", "eu-west-2")).rejects.toThrow();
    });

    it("throws error if versioning setup fails", async () => {
      mockExecSync
        .mockReturnValueOnce(Buffer.from(""))
        .mockImplementationOnce(() => {
          throw new Error("AccessDenied");
        });
      await expect(createBackendBucket("my-bucket", "eu-west-2")).rejects.toThrow();
    });
  });

  describe("extractBackendConfig", () => {
    it("extracts config with all fields", () => {
      const config = { bucket: "my-bucket", region: "eu-west-2" };
      const result = extractBackendConfig(config);
      expect(result).toEqual({ bucket: "my-bucket", region: "eu-west-2" });
    });

    it("uses default region eu-west-2 if not provided", () => {
      const config = { bucket: "my-bucket" };
      const result = extractBackendConfig(config);
      expect(result).toEqual({ bucket: "my-bucket", region: "eu-west-2" });
    });

    it("uses custom default region when specified", () => {
      const config = { bucket: "my-bucket" };
      const result = extractBackendConfig(config, "ap-southeast-1");
      expect(result?.region).toBe("ap-southeast-1");
    });

    it("returns null if no bucket specified", () => {
      expect(extractBackendConfig({})).toBeNull();
    });

    it("returns null if config is undefined", () => {
      expect(extractBackendConfig(undefined)).toBeNull();
    });

    it("returns null if bucket is empty string", () => {
      expect(extractBackendConfig({ bucket: "" })).toBeNull();
    });

    it("ignores deprecated dynamodb_table field", () => {
      const config = { bucket: "my-bucket", region: "eu-west-2", dynamodb_table: "locks" };
      const result = extractBackendConfig(config);
      expect(result).toEqual({ bucket: "my-bucket", region: "eu-west-2" });
      expect(result).not.toHaveProperty("dynamodb_table");
    });
  });

  describe("checkForDeprecatedDynamoDB", () => {
    it("warns when dynamodb_table is present", () => {
      const config = { bucket: "my-bucket", dynamodb_table: "terraform-locks" };
      checkForDeprecatedDynamoDB(config);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("DynamoDB state locking is deprecated")
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('dynamodb_table = "terraform-locks"')
      );
    });

    it("warns when dynamodb_endpoint is present", () => {
      const config = { bucket: "my-bucket", dynamodb_endpoint: "http://localhost:8000" };
      checkForDeprecatedDynamoDB(config);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("DynamoDB state locking is deprecated")
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("dynamodb_endpoint")
      );
    });

    it("warns about both when both are present", () => {
      const config = {
        bucket: "my-bucket",
        dynamodb_table: "locks",
        dynamodb_endpoint: "http://localhost:8000",
      };
      checkForDeprecatedDynamoDB(config);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("dynamodb_table")
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("dynamodb_endpoint")
      );
    });

    it("suggests use_lockfile migration", () => {
      const config = { bucket: "my-bucket", dynamodb_table: "terraform-locks" };
      checkForDeprecatedDynamoDB(config);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("use_lockfile = true")
      );
    });

    it("provides documentation link", () => {
      const config = { bucket: "my-bucket", dynamodb_table: "terraform-locks" };
      checkForDeprecatedDynamoDB(config);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("developer.hashicorp.com/terraform")
      );
    });

    it("does not warn when no DynamoDB config present", () => {
      const config = { bucket: "my-bucket", region: "eu-west-2" };
      checkForDeprecatedDynamoDB(config);
      const calls = consoleLogSpy.mock.calls.flat().join(" ");
      expect(calls).not.toContain("deprecated");
    });

    it("does not throw when config is undefined", () => {
      expect(() => checkForDeprecatedDynamoDB(undefined)).not.toThrow();
    });

    it("does not throw when config is empty object", () => {
      expect(() => checkForDeprecatedDynamoDB({})).not.toThrow();
    });
  });

  describe("ensureBackendInfrastructure", () => {
    it("creates bucket when it does not exist", async () => {
      mockExecSync
        .mockImplementationOnce(() => { throw new Error("Not found"); })
        .mockReturnValue(Buffer.from(""));
      const result = await ensureBackendInfrastructure({
        bucket: "my-bucket",
        region: "eu-west-2",
      });
      expect(result).toEqual({ bucketCreated: true });
    });

    it("skips creation when bucket exists", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const result = await ensureBackendInfrastructure({
        bucket: "my-bucket",
        region: "eu-west-2",
      });
      expect(result).toEqual({ bucketCreated: false });
      expect(mockExecSync).toHaveBeenCalledTimes(1);
    });

    it("logs existence message when bucket exists", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await ensureBackendInfrastructure({ bucket: "my-bucket", region: "eu-west-2" });
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("Backend bucket exists: my-bucket")
      );
    });

    it("respects createBucket=false option", async () => {
      const result = await ensureBackendInfrastructure(
        { bucket: "my-bucket", region: "eu-west-2" },
        { createBucket: false }
      );
      expect(result.bucketCreated).toBe(false);
      expect(mockExecSync).not.toHaveBeenCalled();
    });

    it("handles force option when bucket exists", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await ensureBackendInfrastructure(
        { bucket: "my-bucket", region: "eu-west-2" },
        { force: true }
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("already exists, skipping")
      );
    });

    it("propagates errors from bucket creation", async () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("AWS CLI not found");
      });
      await expect(
        ensureBackendInfrastructure({ bucket: "my-bucket", region: "eu-west-2" })
      ).rejects.toThrow("AWS CLI not found");
    });
  });

  describe("initExecutor", () => {
    it("successfully initializes terraform with backend bootstrap", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const options: InitExecutorSchema = {
        backendConfig: { bucket: "test-bucket", region: "eu-west-2" },
      };
      const result = await initExecutor(options, context);
      expect(result.success).toBe(true);
      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform init",
        expect.objectContaining({
          cwd: expect.stringContaining("apps/accounts/test/dev"),
        })
      );
    });

    it("returns success true on successful init", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const result = await initExecutor({ skipBackendBucketCheck: true }, context);
      expect(result).toEqual({ success: true });
    });

    it("skips backend check when skipBackendBucketCheck is true", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({
        skipBackendBucketCheck: true,
        backendConfig: { bucket: "test-bucket", region: "eu-west-2" },
      }, context);
      const awsCalls = mockExecSync.mock.calls.filter((c: any) =>
        c[0].toString().includes("aws s3")
      );
      expect(awsCalls.length).toBe(0);
    });

    it("skips backend creation when createBackendBucket is false", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({
        createBackendBucket: false,
        backendConfig: { bucket: "test-bucket", region: "eu-west-2" },
      }, context);
      const terraformCalls = mockExecSync.mock.calls.filter((c: any) =>
        c[0].toString().includes("terraform init")
      );
      expect(terraformCalls.length).toBe(1);
    });

    it("warns about deprecated DynamoDB configuration", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({
        backendConfig: {
          bucket: "test-bucket",
          region: "eu-west-2",
          dynamodb_table: "terraform-locks",
        },
      }, context);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("DynamoDB state locking is deprecated")
      );
    });

    it("passes reconfigure flag to terraform init", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({ reconfigure: true, skipBackendBucketCheck: true }, context);
      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform init -reconfigure",
        expect.any(Object)
      );
    });

    it("returns failure when terraform init fails", async () => {
      mockExecSync.mockImplementation((cmd: any) => {
        if (cmd.toString().includes("terraform init")) {
          throw new Error("Init failed");
        }
        return Buffer.from("");
      });
      const result = await initExecutor({ skipBackendBucketCheck: true }, context);
      expect(result.success).toBe(false);
    });

    it("logs error message on failure", async () => {
      mockExecSync.mockImplementation(() => {
        throw new Error("Init failed");
      });
      await initExecutor({ skipBackendBucketCheck: true }, context);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Failed to initialize Terraform")
      );
    });

    it("throws error when project is not found", async () => {
      // Create a context where the project doesn't exist in projectsConfigurations
      const badContext = {
        root: "/workspace",
        projectName: "non-existent-project",
        projectsConfigurations: {
          version: 2,
          projects: {
            // Project list is empty - "non-existent-project" doesn't exist
          },
        },
        cwd: "/workspace",
        isVerbose: false,
        projectGraph: { nodes: {}, dependencies: {} },
        nxJsonConfiguration: {},
      } as ExecutorContext;
      
      await expect(initExecutor({}, badContext)).rejects.toThrow(
        "Project non-existent-project not found"
      );
    });

    it("uses config from getProjectConfig when backendConfig not provided", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({}, context);
      const { getProjectConfig } = require("../../utils/terraform-utils");
      expect(getProjectConfig).toHaveBeenCalledWith(
        expect.stringContaining("apps/accounts/test/dev")
      );
    });

    it("prefers options backendConfig over project config", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({
        backendConfig: { bucket: "override-bucket", region: "us-west-2" },
      }, context);
      const s3Calls = mockExecSync.mock.calls.filter((c: any) =>
        c[0].toString().includes("aws s3 ls")
      );
      if (s3Calls.length > 0) {
        expect(s3Calls[0][0]).toContain("override-bucket");
        expect(s3Calls[0][0]).toContain("us-west-2");
      }
    });

    it("does not warn when using modern S3 locking config", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const { getProjectConfig } = require("../../utils/terraform-utils");
      getProjectConfig.mockReturnValue({
        backend: { bucket: "test-state", region: "eu-west-2", use_lockfile: true },
      });
      await initExecutor({}, context);
      const calls = consoleLogSpy.mock.calls.flat().join(" ");
      expect(calls).not.toContain("deprecated");
    });

    it("calls generateBackendConfig when backend config exists", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const { generateBackendConfig } = require("../../utils/terraform-utils");
      generateBackendConfig.mockClear();
      
      await initExecutor({
        backendConfig: { bucket: "test-bucket", region: "eu-west-2" },
      }, context);
      
      expect(generateBackendConfig).toHaveBeenCalledWith(
        expect.stringContaining("apps/accounts/test/dev"),
        { bucket: "test-bucket", region: "eu-west-2" }
      );
    });

    it("does not call generateBackendConfig when no backend config", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      const { getProjectConfig, generateBackendConfig } = require("../../utils/terraform-utils");
      getProjectConfig.mockReturnValue({});
      generateBackendConfig.mockClear();
      await initExecutor({}, context);
      expect(generateBackendConfig).not.toHaveBeenCalled();
    });

    it("handles forceBootstrap option", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({
        forceBootstrap: true,
        backendConfig: { bucket: "test-bucket", region: "eu-west-2" },
      }, context);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("already exists, skipping")
      );
    });

    it("runs in correct working directory", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({ skipBackendBucketCheck: true }, context);
      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform init",
        expect.objectContaining({
          cwd: "/workspace/apps/accounts/test/dev",
        })
      );
    });

    it("passes stdio inherit to terraform init", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));
      await initExecutor({ skipBackendBucketCheck: true }, context);
      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform init",
        expect.objectContaining({ stdio: "inherit" })
      );
    });
  });

  describe("integration scenarios", () => {
    it("full bootstrap flow for new project", async () => {
      mockExecSync
        .mockImplementationOnce(() => { throw new Error("NoSuchBucket"); })
        .mockReturnValue(Buffer.from(""));

      const result = await initExecutor({
        backendConfig: { bucket: "new-project-state", region: "eu-west-2" },
      }, context);

      expect(result.success).toBe(true);
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("aws s3 mb"),
        expect.any(Object)
      );
      expect(mockExecSync).toHaveBeenCalledWith(
        expect.stringContaining("terraform init"),
        expect.any(Object)
      );
    });

    it("existing bucket flow skips creation", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));

      const result = await initExecutor({
        backendConfig: { bucket: "existing-bucket", region: "eu-west-2" },
      }, context);

      expect(result.success).toBe(true);
      const mbCalls = mockExecSync.mock.calls.filter((c: any) =>
        c[0].toString().includes("s3 mb")
      );
      expect(mbCalls.length).toBe(0);
    });

    it("migration scenario with deprecated DynamoDB warns but continues", async () => {
      mockExecSync.mockReturnValue(Buffer.from(""));

      const result = await initExecutor({
        backendConfig: {
          bucket: "legacy-bucket",
          region: "eu-west-2",
          dynamodb_table: "legacy-locks",
        },
      }, context);

      expect(result.success).toBe(true);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("deprecated")
      );
    });
  });
});
