/// <reference types="jest" />
import { ExecutorContext } from "@nx/devkit";
import * as fs from "fs";
import { execSync } from "child_process";
import applyExecutor, { ApplyExecutorSchema } from "./executor";

// Mock dependencies
jest.mock("child_process");
jest.mock("fs");

describe("ApplyExecutor", () => {
  let mockContext: ExecutorContext;
  let mockExecSync: jest.MockedFunction<typeof execSync>;
  let mockExistsSync: jest.MockedFunction<typeof fs.existsSync>;
  let mockUnlinkSync: jest.MockedFunction<typeof fs.unlinkSync>;
  let consoleLogSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    // Setup mocks
    mockExecSync = execSync as jest.MockedFunction<typeof execSync>;
    mockExistsSync = fs.existsSync as jest.MockedFunction<typeof fs.existsSync>;
    mockUnlinkSync = fs.unlinkSync as jest.MockedFunction<typeof fs.unlinkSync>;

    // Spy on console methods
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();

    // Setup mock context
    mockContext = {
      root: "/workspace",
      cwd: "/workspace",
      isVerbose: false,
      projectName: "test-project",
      projectsConfigurations: {
        version: 2,
        projects: {
          "test-project": {
            root: "apps/test-project",
          },
        },
      },
      nxJsonConfiguration: {},
      projectGraph: {
        nodes: {},
        dependencies: {},
      },
    } as ExecutorContext;

    // Reset all mocks
    jest.clearAllMocks();
    
    // Set default return value for execSync AFTER clearAllMocks
    mockExecSync.mockReturnValue(Buffer.from(""));
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe("Basic Functionality", () => {
    it("should apply terraform with plan file when it exists", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(true);

      const result = await applyExecutor(options, mockContext);

      expect(mockExecSync).toHaveBeenCalledWith("terraform apply tfplan", {
        cwd: "/workspace/apps/test-project",
        stdio: "inherit",
      });
      expect(mockUnlinkSync).toHaveBeenCalledWith(
        "/workspace/apps/test-project/tfplan"
      );
      expect(result.success).toBe(true);
    });

    it("should apply terraform with auto-approve when plan file does not exist", async () => {
      const options: ApplyExecutorSchema = {
        autoApprove: true,
      };
      mockExistsSync.mockReturnValue(false);

      const result = await applyExecutor(options, mockContext);

      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform apply -auto-approve",
        {
          cwd: "/workspace/apps/test-project",
          stdio: "inherit",
        }
      );
      expect(mockUnlinkSync).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it("should use custom plan file when specified", async () => {
      const options: ApplyExecutorSchema = {
        planFile: "custom-plan.tfplan",
      };
      mockExistsSync.mockReturnValue(true);

      const result = await applyExecutor(options, mockContext);

      expect(mockExecSync).toHaveBeenCalledWith(
        "terraform apply custom-plan.tfplan",
        {
          cwd: "/workspace/apps/test-project",
          stdio: "inherit",
        }
      );
      expect(mockUnlinkSync).toHaveBeenCalledWith(
        "/workspace/apps/test-project/custom-plan.tfplan"
      );
      expect(result.success).toBe(true);
    });
  });

  describe("Plan File Requirements", () => {
    it("should fail when requirePlan is true and plan file does not exist", async () => {
      const options: ApplyExecutorSchema = {
        requirePlan: true,
      };
      mockExistsSync.mockReturnValue(false);

      const result = await applyExecutor(options, mockContext);

      expect(result.success).toBe(false);
      expect(mockExecSync).not.toHaveBeenCalled();
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Plan file not found")
      );
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("nxt-plan test-project")
      );
    });

    it("should succeed when requirePlan is true and plan file exists", async () => {
      const options: ApplyExecutorSchema = {
        requirePlan: true,
      };
      mockExistsSync.mockReturnValue(true);

      const result = await applyExecutor(options, mockContext);

      expect(result.success).toBe(true);
      expect(mockExecSync).toHaveBeenCalled();
    });
  });

  describe("Error Handling", () => {
    it("should handle terraform apply failure", async () => {
      const options: ApplyExecutorSchema = {};
      const error = new Error("Terraform apply failed");
      mockExistsSync.mockReturnValue(false);
      mockExecSync.mockImplementation(() => {
        throw error;
      });

      const result = await applyExecutor(options, mockContext);

      expect(result.success).toBe(false);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Apply failed")
      );
      expect(consoleErrorSpy).toHaveBeenCalledWith(error);
    });

    it("should throw error when project is not found", async () => {
      const options: ApplyExecutorSchema = {};
      const invalidContext = {
        ...mockContext,
        projectName: "non-existent-project",
      };

      await expect(applyExecutor(options, invalidContext)).rejects.toThrow(
        "Project non-existent-project not found"
      );
    });

    it("should handle error when cleaning up plan file", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(true);
      mockUnlinkSync.mockImplementation(() => {
        throw new Error("Permission denied");
      });

      const result = await applyExecutor(options, mockContext);

      expect(result.success).toBe(false);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Apply failed")
      );
    });
  });

  describe("Plan File Cleanup", () => {
    it("should clean up plan file after successful apply", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(true);

      await applyExecutor(options, mockContext);

      expect(mockUnlinkSync).toHaveBeenCalledTimes(1);
      expect(consoleLogSpy).toHaveBeenCalledTimes(2);
    });

    it("should not attempt cleanup when plan file never existed", async () => {
      const options: ApplyExecutorSchema = {
        autoApprove: true,
      };
      mockExistsSync.mockReturnValue(false);

      await applyExecutor(options, mockContext);

      expect(mockUnlinkSync).not.toHaveBeenCalled();
    });
  });

  describe("Command Construction", () => {
    it("should apply without flags when no plan file and no auto-approve", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(false);

      await applyExecutor(options, mockContext);

      expect(mockExecSync).toHaveBeenCalledWith("terraform apply", {
        cwd: "/workspace/apps/test-project",
        stdio: "inherit",
      });
    });

    it("should prioritize plan file over auto-approve when both conditions present", async () => {
      const options: ApplyExecutorSchema = {
        autoApprove: true,
      };
      // Plan file exists
      mockExistsSync.mockReturnValue(true);

      await applyExecutor(options, mockContext);

      // Should use plan file, not auto-approve
      expect(mockExecSync).toHaveBeenCalledWith("terraform apply tfplan", {
        cwd: "/workspace/apps/test-project",
        stdio: "inherit",
      });
    });
  });

  describe("Console Output", () => {
    it("should log start message with project name", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(false);

      await applyExecutor(options, mockContext);

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("Applying Terraform for test-project")
      );
    });

    it("should log success message on completion", async () => {
      const options: ApplyExecutorSchema = {};
      mockExistsSync.mockReturnValue(false);

      await applyExecutor(options, mockContext);

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining("Apply completed successfully")
      );
      // Verify it's called after the start message
      expect(consoleLogSpy).toHaveBeenCalledTimes(2);
    });
  });
});
