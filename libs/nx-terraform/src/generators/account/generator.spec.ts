import { Tree, logger } from "@nx/devkit";
import * as devkit from "@nx/devkit";
import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import accountGenerator from "./generator";
import { AccountGeneratorSchema } from "./generator";
import { afterEach, describe, beforeEach, it, expect, jest } from "@jest/globals";

jest.mock('chalk', () => ({
  __esModule: true,
  default: {
    cyan: jest.fn((text) => text),
    green: jest.fn((text) => text),
    red: jest.fn((text) => text),
    yellow: jest.fn((text) => text),
    blue: jest.fn((text) => text),
    magenta: jest.fn((text) => text),
    white: jest.fn((text) => text),
    gray: jest.fn((text) => text),
    bold: jest.fn((text) => text),
    dim: jest.fn((text) => text),
		inverse: jest.fn((text) => text),
  },
  cyan: jest.fn((text) => text),
  green: jest.fn((text) => text),
  red: jest.fn((text) => text),
  yellow: jest.fn((text) => text),
  blue: jest.fn((text) => text),
  magenta: jest.fn((text) => text),
  white: jest.fn((text) => text),
  gray: jest.fn((text) => text),
  bold: jest.fn((text) => text),
  dim: jest.fn((text) => text),
	inverse: jest.fn((text) => text),
}));

describe("account generator", () => {
  let tree: Tree;
  const options: AccountGeneratorSchema = {
    project: "test-project",
    environment: "testing",
    region: "eu-west-2",
    accountId: "123456789",
		backendBucket: "my-backend-bucket",
		backendBucketKey: "my-backend-bucket-key",
  };

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    // At the top of your describe block or in beforeEach
    jest
      .spyOn(devkit, "formatFiles")
      .mockImplementation(() => Promise.resolve());
    jest.spyOn(logger, "info").mockImplementation(() => {});
    jest.spyOn(logger, "error").mockImplementation(() => {});
    jest.spyOn(logger, "warn").mockImplementation(() => {});
  });

	afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("basic generation", () => {
    it("should create project and environment directory", async () => {
      await accountGenerator(tree, options);
      expect(tree.exists("apps/accounts/test-project/testing")).toBeTruthy();
    });
    it("should create all required files", async () => {
      const options: AccountGeneratorSchema = {
        project: "test-project",
        environment: "testing",
        region: "eu-west-2",
        accountId: "123456789",
      };

      await accountGenerator(tree, options);

      const basePath = "apps/accounts/test-project/testing";
      expect(tree.exists(`${basePath}/main.tf`)).toBeTruthy();
			expect(tree.exists(`${basePath}/providers.tf`)).toBeTruthy();
			expect(tree.exists(`${basePath}/terraform.tf`)).toBeTruthy();
			expect(tree.exists(`${basePath}/.terraform-version`)).toBeTruthy();
      expect(tree.exists(`${basePath}/variables.tf`)).toBeTruthy();
      expect(tree.exists(`${basePath}/outputs.tf`)).toBeTruthy();
      expect(tree.exists(`${basePath}/README.md`)).toBeTruthy();
    });
  });
  describe("main.tf generation", () => {
	it("should generate module blocks for each provided module", async () => {
      // Create the module directories so validation passes
      tree.write("libs/terraform-modules/vpc/main.tf", "");
      tree.write("libs/terraform-modules/s3/main.tf", "");

      const optionsWithModules: AccountGeneratorSchema = {
        ...options,
        modules: ["vpc", "s3"],
      };

      await accountGenerator(tree, optionsWithModules);

      const basePath = "apps/accounts/test-project/testing";
      const mainTf = tree.read(`${basePath}/main.tf`, "utf-8");

      // Assert each module block exists with correct structure
      expect(mainTf).toMatch(
        /module\s+"vpc"\s+\{[^}]*source\s*=\s*"\.\.\/\.\.\/\.\.\/\.\.\/libs\/terraform-modules\/vpc"/s,
      );
      expect(mainTf).toMatch(
        /module\s+"s3"\s+\{[^}]*source\s*=\s*"\.\.\/\.\.\/\.\.\/\.\.\/libs\/terraform-modules\/s3"/s,
      );

      // Assert environment and project variables are passed
      expect(mainTf).toMatch(
        /module\s+"vpc"\s+\{[^}]*environment\s*=\s*var\.environment/s,
      );
      expect(mainTf).toMatch(
        /module\s+"vpc"\s+\{[^}]*project\s*=\s*var\.project/s,
      );
    });
    it("should generate no module blocks when modules array is empty", async () => {
      const optionsWithoutModules: AccountGeneratorSchema = {
        ...options,
        modules: [],
      };

      await accountGenerator(tree, optionsWithoutModules);

      const basePath = "apps/accounts/test-project/testing";
      const mainTf = tree.read(`${basePath}/main.tf`, "utf-8");

      expect(mainTf).not.toMatch(/module\s+"\w+"\s+\{/);
    });
  });
  describe("providers.tf generation", () => {
	it("should generate backend.tfvars with correct account ID", async () => {
      const optionsWithAccountId: AccountGeneratorSchema = {
        ...options,
        accountId: "0123456789012",
      };

      await accountGenerator(tree, optionsWithAccountId);

      const basePath = "apps/accounts/test-project/testing";
      const backendTfvars = tree.read(`${basePath}/providers.tf`, "utf-8");

      // Assert account ID appears within the allowed_account_ids array
      expect(backendTfvars).toMatch(
        /allowed_account_ids\s*=\s*\[[^\]]*"0123456789012"[^\]]*\]/s,
      );
    });
  });
  describe("terraform.tf generation", () => {
	it("should generate terraform.tf with correct terraform version constraint 1.13.5", async () => {
	  await accountGenerator(tree, options);
	  const basePath = "apps/accounts/test-project/testing";
	  const mainTf = tree.read(`${basePath}/terraform.tf`, "utf-8");

	  // Assert version is within a terraform block
	  expect(mainTf).toMatch(
		/terraform\s+\{[^}]*required_version\s*=\s*"1\.13\.5"/s,
	  );
	});
    it("should generate terraform.tf with correct AWS provider version 6.21.0", async () => {
	  await accountGenerator(tree, options);
	  const basePath = "apps/accounts/test-project/testing";
	  const mainTf = tree.read(`${basePath}/terraform.tf`, "utf-8");

	  // Assert version is within the AWS provider block
	  expect(mainTf).toMatch(/aws\s*=\s*\{[^}]*version\s*=\s*"6\.21\.0"/s);
	});
    it("should generate terraform.tf with S3 backend block configured correctly", async () => {
	  await accountGenerator(tree, options);
	  const basePath = "apps/accounts/test-project/testing";
	  const mainTf = tree.read(`${basePath}/terraform.tf`, "utf-8");

	  // Assert encryption is within the S3 backend block
	  expect(mainTf).toMatch(/backend\s+"s3"\s+\{[^}]*encrypt\s*=\s*true/s);

	  // Assert locking is within the S3 backend block
	  expect(mainTf).toMatch(
		/backend\s+"s3"\s+\{[^}]*use_lockfile\s*=\s*true/s,
	  );
    });
  });
  describe.skip("outputs.tf generation", () => {
    it("should generate output blocks for each provided module", async () => {
      tree.write("libs/terraform-modules/vpc/main.tf", "");
      tree.write("libs/terraform-modules/s3/main.tf", "");

      const optionsWithModules: AccountGeneratorSchema = {
        ...options,
        modules: ["vpc", "s3"],
      };

      await accountGenerator(tree, optionsWithModules);

      const basePath = "apps/accounts/test-project/testing";
      const outputsTf = tree.read(`${basePath}/outputs.tf`, "utf-8");

      // Assert each output block exists with correct structure
      expect(outputsTf).toMatch(
        /output\s+"vpc"\s+\{[^}]*description\s*=\s*"Outputs from vpc"/s,
      );
      expect(outputsTf).toMatch(
        /output\s+"vpc"\s+\{[^}]*value\s*=\s*module\.vpc/s,
      );

      expect(outputsTf).toMatch(
        /output\s+"s3"\s+\{[^}]*description\s*=\s*"Outputs from s3"/s,
      );
      expect(outputsTf).toMatch(
        /output\s+"s3"\s+\{[^}]*value\s*=\s*module\.s3/s,
      );
    });

    it("should generate no output blocks when modules array is empty", async () => {
      const optionsWithoutModules: AccountGeneratorSchema = {
        ...options,
        modules: [],
      };

      await accountGenerator(tree, optionsWithoutModules);

      const basePath = "apps/accounts/test-project/testing";
      const outputsTf = tree.read(`${basePath}/outputs.tf`, "utf-8");

      expect(outputsTf).not.toMatch(/output\s+"\w+"\s+\{/);
    });
  });
  describe("variables.tf generation", () => {
    it("should generate environment variable with correct default", async () => {
      await accountGenerator(tree, options);

      const basePath = "apps/accounts/test-project/testing";
      const variablesTf = tree.read(`${basePath}/variables.tf`, "utf-8");

      expect(variablesTf).toMatch(
        /variable\s+"environment"\s+\{[^}]*default\s*=\s*"testing"/s,
      );
    });

    it("should generate project variable with correct default", async () => {
      await accountGenerator(tree, options);

      const basePath = "apps/accounts/test-project/testing";
      const variablesTf = tree.read(`${basePath}/variables.tf`, "utf-8");

      expect(variablesTf).toMatch(
        /variable\s+"project"\s+\{[^}]*default\s*=\s*"test-project"/s,
      );
    });

    it("should generate aws_region variable with correct default", async () => {
      await accountGenerator(tree, options);

      const basePath = "apps/accounts/test-project/testing";
      const variablesTf = tree.read(`${basePath}/variables.tf`, "utf-8");

      expect(variablesTf).toMatch(
        /variable\s+"aws_region"\s+\{[^}]*default\s*=\s*"eu-west-2"/s,
      );
    });

    it("should include type and description for all variables", async () => {
      await accountGenerator(tree, options);

      const basePath = "apps/accounts/test-project/testing";
      const variablesTf = tree.read(`${basePath}/variables.tf`, "utf-8");

      // Environment variable
      expect(variablesTf).toMatch(
        /variable\s+"environment"\s+\{[^}]*type\s*=\s*string/s,
      );
      expect(variablesTf).toMatch(
        /variable\s+"environment"\s+\{[^}]*description\s*=\s*"Environment name"/s,
      );

      // Project variable
      expect(variablesTf).toMatch(
        /variable\s+"project"\s+\{[^}]*type\s*=\s*string/s,
      );
      expect(variablesTf).toMatch(
        /variable\s+"project"\s+\{[^}]*description\s*=\s*"Project name"/s,
      );

      // AWS region variable
      expect(variablesTf).toMatch(
        /variable\s+"aws_region"\s+\{[^}]*type\s*=\s*string/s,
      );
      expect(variablesTf).toMatch(
        /variable\s+"aws_region"\s+\{[^}]*description\s*=\s*"AWS Region"/s,
      );
    });

    it("should use provided region as default", async () => {
      const optionsWithRegion: AccountGeneratorSchema = {
        ...options,
        region: "us-west-2",
      };

      await accountGenerator(tree, optionsWithRegion);

      const basePath = "apps/accounts/test-project/testing";
      const variablesTf = tree.read(`${basePath}/variables.tf`, "utf-8");

      expect(variablesTf).toMatch(
        /variable\s+"aws_region"\s+\{[^}]*default\s*=\s*"us-west-2"/s,
      );
    });
  });
});
