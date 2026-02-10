# Nx Terraform Vim Plugin

A Vim plugin for managing Terraform modules and AWS accounts in an Nx monorepo.

## Quick Start

### Installation

**Quick One-Liner (Easiest):**
```bash
# From monorepo root - for Vim
mkdir -p ~/.vim/plugin && ln -sf $(pwd)/tools/vim/nx-terraform.vim ~/.vim/plugin/nx-terraform.vim

# From monorepo root - for NeoVim
mkdir -p ~/.config/nvim/plugin && ln -sf $(pwd)/tools/vim/nx-terraform.vim ~/.config/nvim/plugin/nx-terraform.vim
```

**Interactive Installer:**
```bash
cd tools/vim
chmod +x install.sh
./install.sh
```

**Other Methods:**

1. **Add to .vimrc**:
   ```vim
   source /path/to/terraform-monorepo/tools/vim/nx-terraform.vim
   ```

2. **Vim native packages**:
   ```bash
   mkdir -p ~/.vim/pack/nx-terraform/start
   ln -sf $(pwd)/tools/vim ~/.vim/pack/nx-terraform/start/nx-terraform
   ```

### Usage

After installation, **restart Vim** or reload your config:
```vim
:source ~/.vimrc
```

Then verify it loaded:
```vim
:echo g:loaded_nx_terraform
" Should output: 1
```

## Commands

| Command | Description |
|---------|-------------|
| `:NxTerraform` | Open main interactive menu |
| `:NxModule` | Generate a new Terraform module |
| `:NxAccount` | Generate a new AWS account |
| `:NxGraph` | Show dependency graph |
| `:NxAffected` | Show affected projects |
| `:NxProjects` | Browse all projects |
| `:NxOps` | Account operations menu |
| `:NxWorkflow` | Show complete workflow guide |

## Key Mappings

Default leader key is `\` (backslash)

| Mapping | Action |
|---------|--------|
| `\nm` | Open main menu |
| `\nM` | Generate module |
| `\na` | Generate account |
| `\ng` | Show dependency graph |
| `\nA` | Show affected projects |
| `\np` | Browse projects |
| `\no` | Account operations |
| `\n?` | Show workflow |

## Workflow

### 1. Create Modules (One Time)

```vim
:NxModule
" Enter module name: vpc-standard
" Enter description: Standard VPC with public/private subnets
```

This creates a generic template at `libs/terraform-modules/vpc-standard/`

### 2. Customize Modules

Edit the generated module and add your Terraform resources:
```vim
:edit libs/terraform-modules/vpc-standard/main.tf
```

### 3. Create Accounts (Many Times)

```vim
:NxAccount
" Project: myapp
" Environment: dev
" Modules: vpc-standard,lambda-api,rds-postgres
```

Repeat for staging, prod, etc. Modules are reused!

### 4. Deploy

```vim
:!nxt-init accounts-myapp-dev
:!nxt-plan accounts-myapp-dev
:!nxt-apply accounts-myapp-dev
```

Or use the interactive menu:
```vim
:NxOps
" Select account: myapp-dev
" Select operation: 3. Apply
```

### 5. Update and Track

When you update a module:
```vim
:edit libs/terraform-modules/vpc-standard/main.tf
" Make changes...
:NxAffected
" Shows all accounts using this module
```

## Features

- 🚀 **Quick Generation**: Create modules and accounts with interactive prompts
- 📊 **Visualization**: View dependency graphs
- 🔍 **Impact Analysis**: See affected projects when modules change
- 🔧 **Operations**: Run init, plan, apply, destroy from Vim
- ✅ **Validation**: Batch validate and format all projects
- 📚 **Documentation**: Built-in workflow guides

## Requirements

- Vim 8.0+ or NeoVim
- Nx CLI installed
- `@govuk-once/nx-terraform` plugin in your monorepo

## Troubleshooting

**Commands not working (E492 error):**

First, test if the plugin file itself works:
```bash
vim -c 'source tools/vim/nx-terraform.vim' -c 'NxTerraform'
```

If that works, reinstall with the one-liner:
```bash
mkdir -p ~/.vim/plugin && ln -sf $(pwd)/tools/vim/nx-terraform.vim ~/.vim/plugin/nx-terraform.vim
```

**Plugin not loading:**
```vim
:scriptnames    " Check if plugin is loaded
:echo g:loaded_nx_terraform    " Should return 1
```

**Verify symlink:**
```bash
ls -la ~/.vim/plugin/nx-terraform.vim
# Should show a symlink pointing to your monorepo
```

**Commands not found:**
```vim
:source ~/.vimrc    " Reload configuration
```

**Nx commands failing:**
```bash
# Ensure you're in the monorepo root
cd /path/to/terraform-monorepo
# Verify Nx is installed
nx --version
```

## Customization

### Change Leader Key

Add to your `.vimrc` before sourcing the plugin:
```vim
let mapleader = ","    " Use comma as leader
source /path/to/nx-terraform.vim
```

### Disable Key Mappings

Add to your `.vimrc`:
```vim
let g:nx_terraform_no_mappings = 1
source /path/to/nx-terraform.vim
```

Then create your own mappings:
```vim
nnoremap <Leader>tf :NxTerraform<CR>
```

## NPM Script Integration

Add to your `package.json`:
```json
{
  "scripts": {
    "vim:install": "cd tools/vim && ./install.sh"
  }
}
```

Then run:
```bash
npm run vim:install
```

## License

MIT
