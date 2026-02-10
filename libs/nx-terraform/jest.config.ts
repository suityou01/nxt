import type { Config } from "@jest/types";

const config: Config.InitialOptions = {
  preset: "ts-jest",
  testEnvironment: "node",
  moduleNameMapper: {
    "^chalk$": "<rootDir>/src/executors/init/__mocks__/chalk.ts",
  },
};
export default config;
