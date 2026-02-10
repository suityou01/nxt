#!/usr/bin/env bash
set -e

echo "🔧 Setting up local Nx Terraform plugin..."

# Build the plugin
echo "Building plugin..."
nx build nx-terraform

# Link the plugin for development
echo "Linking plugin..."
cd dist/libs/nx-terraform
npm link
cd ../../..
npm link @myorg/nx-terraform

echo "✅ Plugin setup complete!"
echo ""
echo "You can now use the plugin:"
echo "  nx g @myorg/nx-terraform:module vpc"
echo "  nx g @myorg/nx-terraform:account myapp dev"
