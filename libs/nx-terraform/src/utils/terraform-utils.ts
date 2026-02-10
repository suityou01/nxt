import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

export interface TerraformConfig {
  project?: string;
  environment?: string;
  backend?: BackendConfig;
  vars?: Record<string, string>;
  varFile?: string;
}

export interface BackendConfig {
  bucket?: string;
  key?: string;
  region?: string;
  encrypt?: boolean;
  dynamodb_table?: string;
  [key: string]: any;
}

/**
 * Load Nx Terraform configuration from nx-terraform.yaml
 */
export function getProjectConfig(projectPath: string): TerraformConfig {
  const configPath = path.join(projectPath, 'nx-terraform.yaml');
  
  if (!fs.existsSync(configPath)) {
    return {};
  }

  try {
    const content = fs.readFileSync(configPath, 'utf8');
    return yaml.parse(content) as TerraformConfig;
  } catch (error) {
    console.warn(`Failed to parse nx-terraform.yaml: ${error}`);
    return {};
  }
}

/**
 * Generate backend configuration file
 */
export function generateBackendConfig(
  projectPath: string,
  backendConfig: BackendConfig
): void {
  const backendHcl = Object.entries(backendConfig)
    .map(([key, value]) => {
      if (typeof value === 'boolean') {
        return `${key} = ${value}`;
      } else if (typeof value === 'number') {
        return `${key} = ${value}`;
      } else {
        return `${key} = "${value}"`;
      }
    })
    .join('\n  ');

  const content = `# Auto-generated backend configuration
# Do not edit manually - managed by Nx Terraform plugin

terraform {
  backend "s3" {
    ${backendHcl}
  }
}
`;

  const backendPath = path.join(projectPath, 'backend.tf');
  fs.writeFileSync(backendPath, content);
}

/**
 * Build Terraform command with variables
 */
export function buildTerraformCommand(
  baseCommand: string,
  vars?: Record<string, string>,
  varFile?: string
): string {
  let cmd = baseCommand;

  if (varFile) {
    cmd += ` -var-file=${varFile}`;
  }

  if (vars) {
    for (const [key, value] of Object.entries(vars)) {
      cmd += ` -var="${key}=${value}"`;
    }
  }

  return cmd;
}

/**
 * Parse Terraform output as JSON
 */
export function parseTerraformOutput(output: string): Record<string, any> {
  try {
    return JSON.parse(output);
  } catch (error) {
    console.warn('Failed to parse Terraform output as JSON');
    return {};
  }
}

/**
 * Check if Terraform is initialized
 */
export function isTerraformInitialized(projectPath: string): boolean {
  const tfDir = path.join(projectPath, '.terraform');
  return fs.existsSync(tfDir);
}

/**
 * Get list of Terraform modules from project
 */
export function getTerraformModules(projectPath: string): string[] {
  const mainTf = path.join(projectPath, 'main.tf');
  
  if (!fs.existsSync(mainTf)) {
    return [];
  }

  const content = fs.readFileSync(mainTf, 'utf8');
  const moduleRegex = /module\s+"([^"]+)"/g;
  const modules: string[] = [];
  
  let match;
  while ((match = moduleRegex.exec(content)) !== null) {
    modules.push(match[1]);
  }

  return modules;
}

/**
 * Extract module source paths
 */
export function getModuleSources(projectPath: string): Record<string, string> {
  const mainTf = path.join(projectPath, 'main.tf');
  
  if (!fs.existsSync(mainTf)) {
    return {};
  }

  const content = fs.readFileSync(mainTf, 'utf8');
  const moduleBlockRegex = /module\s+"([^"]+)"\s*\{[^}]*source\s*=\s*"([^"]+)"/gs;
  const modules: Record<string, string> = {};
  
  let match;
  while ((match = moduleBlockRegex.exec(content)) !== null) {
    modules[match[1]] = match[2];
  }

  return modules;
}

/**
 * Validate Terraform version
 */
export function validateTerraformVersion(
  projectPath: string,
  requiredVersion: string
): boolean {
  const { execSync } = require('child_process');
  
  try {
    const version = execSync('terraform version -json', {
      cwd: projectPath,
      encoding: 'utf8',
    });
    
    const versionData = JSON.parse(version);
    const currentVersion = versionData.terraform_version;
    
    // Simple version comparison (can be enhanced with semver library)
    return currentVersion >= requiredVersion;
  } catch (error) {
    console.warn('Failed to validate Terraform version');
    return false;
  }
}

