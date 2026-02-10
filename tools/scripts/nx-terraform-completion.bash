#!/usr/bin/env bash
# tools/scripts/nx-terraform-completion.bash
# Nx Terraform Plugin - Bash/Zsh Autocomplete with Multi-Environment Support
# 
# Installation:
#   echo "source $(pwd)/tools/scripts/nx-terraform-completion.bash" >> ~/.bashrc
#   source ~/.bashrc

# ============================================================================
# Cleanup: Remove old aliases if they exist (we're using functions now)
# ============================================================================
unalias nxta 2>/dev/null || true
unalias nxtam 2>/dev/null || true
unalias nxtrm 2>/dev/null || true

# Valid environment names (keep in sync with generator.ts)
VALID_ENVIRONMENTS=(
    "production"
    "test"
    "testing"
    "development"
    "staging"
    "integration"
    "prototype"
    "sandbox"
    "build"
)

# Environment mnemonics (keep in sync with generator.ts)
declare -A ENVIRONMENT_MNEMONICS=(
    ["standard"]="development,build,staging,integration,production"
    ["common"]="development,staging,production"
    ["full"]="development,test,build,staging,integration,production"
    ["dev"]="development"
    ["prod"]="production"
)

# Main completion function
_nx_terraform_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Check if we're completing 'nx g' or 'nx generate'
    if [[ "${COMP_WORDS[1]}" == "g" || "${COMP_WORDS[1]}" == "generate" ]]; then
        if [[ ${COMP_CWORD} -eq 2 ]]; then
            _nx_terraform_complete_generators
            return 0
        elif [[ ${COMP_CWORD} -ge 3 ]]; then
            _nx_terraform_complete_generator_options
            return 0
        fi
    fi
    
    # Check if we're completing executor commands
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        _nx_terraform_complete_executors
        return 0
    elif [[ ${COMP_CWORD} -eq 2 ]]; then
        _nx_terraform_complete_projects
        return 0
    fi
}

# Complete generator names
_nx_terraform_complete_generators() {
    local generators=(
        "@govuk-once/nx-terraform:module|📦 Module (creates generic template)"
        "@govuk-once/nx-terraform:account|🌍 Account (requires modules to exist)"
        "@govuk-once/nx-terraform:add-module|📦+ Add-Module (add module to account(s))"
        "@govuk-once/nx-terraform:remove-module|📦- Remove-Module (remove module from account(s))"
    )
    
    # For fzf users (if available)
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(printf '%s\n' "${generators[@]}" | \
            fzf --height 40% --reverse --prompt="Select generator: " \
                --preview 'echo {}' --preview-window=down:3:wrap | \
            cut -d'|' -f1)
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    # Standard completion
    local generator_names=()
    for gen in "${generators[@]}"; do
        generator_names+=("${gen%%|*}")
    done
    
    COMPREPLY=($(compgen -W "${generator_names[*]}" -- "$cur"))
}

# Complete generator options
_nx_terraform_complete_generator_options() {
    local generator="${COMP_WORDS[2]}"
    local options=""
    
    # Check for positional arguments based on generator type
    case "$generator" in
        *account*)
            # For account generator: nx g account <project> <environment|mnemonic|list> [env=id pairs...]
            if [[ ${COMP_CWORD} -eq 4 ]]; then
                # Second positional arg: environment/mnemonic
                _nx_terraform_complete_environments_or_mnemonics
                return 0
			elif [[ ${COMP_CWORD} -gt 4 ]]; then
                # Additional positional args: env=accountId pairs
                _nx_terraform_complete_account_id_pairs
                return 0
            fi
            
            options="--project= --environment= --environments= --modules= --accountId= --region= --backendBucket="
            
            # Environment completion for --environment or --environments flag
            if [[ "$prev" == "--environment" || "$prev" == "--environment=" || "$prev" == "--environments" || "$prev" == "--environments=" ]]; then
                _nx_terraform_complete_environments_or_mnemonics
                return 0
            fi

			# Account IDs hint (NEW)
            if [[ "$prev" == "--accountIds" || "$prev" == "--accountIds=" ]]; then
                echo ""
                echo "💡 Tip: Space or comma-separated env=id pairs, e.g.:"
                echo "   development=123456789012 staging=987654321098"
                echo "   dev=123456789012,staging=987654321098,prod=111222333444"
                COMPREPLY=()
                return 0
            fi
			
            # Modules hint
            if [[ "$prev" == "--modules" || "$prev" == "--modules=" ]]; then
                echo ""
                echo "💡 Tip: Comma-separated list, e.g.: vpc-main,lambda-api,rds-postgres"
                echo "   Modules MUST exist first! Create with: nx g module <name>"
                echo "   Available modules:"
                _nx_terraform_list_modules | sed 's/^/     /'
                COMPREPLY=()
                return 0
            fi
            ;;
            
        *add-module*|*remove-module*)
            options="--module= --all --accounts="
            
            # Module completion
            if [[ "$prev" == "--module" || "$prev" == "--module=" ]]; then
                _nx_terraform_complete_available_modules
                return 0
            fi
            
            # All flag completion
            if [[ "$prev" == "--all" ]]; then
                COMPREPLY=($(compgen -W "true false" -- "$cur"))
                return 0
            fi
            
            # Accounts hint
            if [[ "$prev" == "--accounts" || "$prev" == "--accounts=" ]]; then
                echo ""
                echo "💡 Tip: Comma-separated list of accounts, e.g.: myapp-dev,myapp-staging"
                echo "   Available accounts:"
                _nx_terraform_list_accounts | sed 's/^/     /'
                COMPREPLY=()
                return 0
            fi
            ;;
            
        *module*)
            # Regular module generator
            options="--name= --description= --directory= --remove"
            ;;
    esac
    
    COMPREPLY=($(compgen -W "$options" -- "$cur"))
}

# Complete account ID pairs (env=accountId) - UPDATED
_nx_terraform_complete_account_id_pairs() {
    local word_before="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Look back to find the environment specification (position 4)
    local env_spec="${COMP_WORDS[4]}"
    
    # If previous word looks like an environment or mnemonic, suggest env= format
    if _is_environment_or_mnemonic "$env_spec"; then
        local environments=()
        
        # Check if it's a mnemonic
        if [[ -n "${ENVIRONMENT_MNEMONICS[$env_spec]}" ]]; then
            IFS=',' read -ra environments <<< "${ENVIRONMENT_MNEMONICS[$env_spec]}"
        else
            # It's a comma-separated list
            IFS=',' read -ra environments <<< "$env_spec"
        fi
        
        # Show hint if nothing typed yet
        if [[ -z "$cur" || "$cur" != *=* ]]; then
            echo ""
            echo "💡 Specify Account IDs (optional - will prompt if not provided):"
            echo "   Format: env=123456789012 [env2=987654321098 ...]"
            echo ""
            for env in "${environments[@]}"; do
                env=$(echo "$env" | xargs)
                [[ -n "$env" ]] && echo "   ${env}=<12-digit-account-id>"
            done
            echo ""
            echo "Press Enter to skip and be prompted interactively."
            
            # Offer environment name completions
            local suggestions=()
            for env in "${environments[@]}"; do
                env=$(echo "$env" | xargs)
                [[ -n "$env" ]] && suggestions+=("${env}=")
            done
            COMPREPLY=($(compgen -W "${suggestions[*]}" -- "$cur"))
            return 0
        fi
    fi
    
    # If current word contains '=', we're completing the account ID part
    if [[ "$cur" == *=* ]]; then
        echo ""
        echo "💡 Enter the 12-digit AWS Account ID"
        COMPREPLY=()
        return 0
    fi
    
    COMPREPLY=()
}

# Helper to check if a word is an environment or mnemonic
_is_environment_or_mnemonic() {
    local word="$1"
    
    # Check if it's a valid environment
    for env in "${VALID_ENVIRONMENTS[@]}"; do
        if [[ "$word" == "$env" ]]; then
            return 0
        fi
    done
    
    # Check if it's a mnemonic
    if [[ -n "${ENVIRONMENT_MNEMONICS[$word]}" ]]; then
        return 0
    fi
    
    # Check if it's a comma-separated list of environments
    if [[ "$word" == *,* ]]; then
        return 0
    fi
    
    return 1
}

# Complete environment names or mnemonics
_nx_terraform_complete_environments_or_mnemonics() {
    local all_options=("${VALID_ENVIRONMENTS[@]}" "${!ENVIRONMENT_MNEMONICS[@]}")
    
    # With fzf (enhanced)
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local preview_cmd='
            if [[ "{}" == "standard" ]]; then
                echo "📋 Standard GDS environments:"
                echo "   development,build,staging,integration,production"
            elif [[ "{}" == "common" ]]; then
                echo "📋 Common environments:"
                echo "   development,staging,production"
            elif [[ "{}" == "full" ]]; then
                echo "📋 Full environment set:"
                echo "   development,test,build,staging,integration,production"
            elif [[ "{}" == "dev" ]]; then
                echo "📋 Development only:"
                echo "   development"
            elif [[ "{}" == "prod" ]]; then
                echo "📋 Production only:"
                echo "   production"
            else
                echo "✓ Single environment: {}"
            fi
        '
        
        local selected=$(printf '%s\n' "${all_options[@]}" | \
            fzf --height 50% --reverse \
                --prompt="Select environment or mnemonic: " \
                --header="🌍 Environments | 📋 Mnemonics (expand to multiple)" \
                --preview="$preview_cmd" \
                --preview-window=down:4:wrap)
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    # Standard completion
    COMPREPLY=($(compgen -W "${all_options[*]}" -- "$cur"))
}

# Complete environment names only
_nx_terraform_complete_environments() {
    # With fzf (enhanced)
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(printf '%s\n' "${VALID_ENVIRONMENTS[@]}" | \
            fzf --height 40% --reverse --prompt="Select environment: " \
                --header="Valid environments:")
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    # Standard completion
    COMPREPLY=($(compgen -W "${VALID_ENVIRONMENTS[*]}" -- "$cur"))
}

# Complete available modules
_nx_terraform_complete_available_modules() {
    local modules=""
    if [[ -d "libs/terraform-modules" ]]; then
        modules=$(find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | \
            xargs -I {} basename {} | \
            grep -v "^terraform-modules$")
    fi
    
    # With fzf
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(echo "$modules" | tr ' ' '\n' | \
            fzf --height 40% --reverse --prompt="Select module: ")
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    COMPREPLY=($(compgen -W "$modules" -- "$cur"))
}

# List modules helper
_nx_terraform_list_modules() {
    if [[ -d "libs/terraform-modules" ]]; then
        find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | \
            xargs -I {} basename {} | \
            grep -v "^terraform-modules$"
    fi
}

# List accounts helper
_nx_terraform_list_accounts() {
    if [[ -d "apps/accounts" ]]; then
        find apps/accounts -maxdepth 2 -type d 2>/dev/null | \
            grep -E "apps/accounts/[^/]+/[^/]+$" | \
            sed 's|apps/accounts/||' | \
            sed 's|/|-|'
    fi
}

# Complete executor commands
_nx_terraform_complete_executors() {
    local executors=(
        "init|Initialize Terraform"
        "plan|Create execution plan"
        "apply|Apply changes"
        "destroy|Destroy infrastructure"
        "validate|Validate configuration"
        "fmt|Format Terraform files"
        "g|Generate (alias)"
        "generate|Generate code"
        "graph|Show dependency graph"
        "affected|Show affected projects"
        "affected:graph|Show affected dependency graph"
        "run-many|Run target for multiple projects"
    )
    
    local executor_names=()
    for exec in "${executors[@]}"; do
        executor_names+=("${exec%%|*}")
    done
    
    COMPREPLY=($(compgen -W "${executor_names[*]}" -- "$cur"))
}

# Complete project names
_nx_terraform_complete_projects() {
    local projects=""
    
    if [[ -f "nx.json" ]]; then
        local account_projects=$(find apps/accounts -maxdepth 2 -type d 2>/dev/null | \
            grep -E "apps/accounts/[^/]+/[^/]+$" | \
            sed 's|apps/accounts/||' | \
            sed 's|/|-|' | \
            sed 's/^/accounts-/')
        
        local module_projects=$(find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | \
            xargs -I {} basename {} | \
            grep -v "^terraform-modules$" | \
            sed 's/^/terraform-modules-/')
        
        projects="$account_projects $module_projects"
    fi
    
    # With fzf
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(echo "$projects" | tr ' ' '\n' | \
            fzf --height 40% --reverse --prompt="Select project: ")
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    COMPREPLY=($(compgen -W "$projects" -- "$cur"))
}

# Register completion
complete -F _nx_terraform_complete nx

# ============================================================================
# Aliases with environment validation
# ============================================================================
alias nxtg='nx g @govuk-once/nx-terraform:'
alias nxtm='nx g @govuk-once/nx-terraform:module'
# alias nxta='nx g @govuk-once/nx-terraform:account'
# alias nxtam='nx g @govuk-once/nx-terraform:add-module'
# alias nxtrm='nx g @govuk-once/nx-terraform:remove-module'
# ============================================================================
# Helper Functions
# ============================================================================
nxta() {
    local project=""
    local env_spec=""
    local account_pairs=()
	local account_id=""
    local other_args=()
    local positional_count=0
    
    # Parse arguments
    for arg in "$@"; do
        if [[ "$arg" == --* ]]; then
            # It's a flag, pass it through
            other_args+=("$arg")
        elif [[ "$arg" == *=* ]] && [[ $positional_count -ge 2 ]]; then
            # It's an env=id pair (after project and env_spec)
            account_pairs+=("$arg")
        else
            # It's a positional argument
            if [[ $positional_count -eq 0 ]]; then
                project="$arg"
            elif [[ $positional_count -eq 1 ]]; then
                env_spec="$arg"
			elif [[ $positional_count -eq 2 ]]; then
				account_id="$arg"
            fi
            ((positional_count++))
        fi
    done
    
    # Build the command
    local cmd="nx g @govuk-once/nx-terraform:account"
    
    # Add project and environment
    if [[ -n "$project" ]]; then
        cmd="$cmd $project"
    fi
    if [[ -n "$env_spec" ]]; then
        cmd="$cmd $env_spec"
    fi
    
    # Add account ID pairs as --accountIds flag if any exist
    if [[ ${#account_pairs[@]} -gt 0 ]]; then
        local pairs_string=$(IFS=','; echo "${account_pairs[*]}")
        cmd="$cmd --accountIds=$pairs_string"
	elif [[ ${account_id} ]]; then
		cmd="$cmd $account_id"
    fi
    
    # Add other flags
    for arg in "${other_args[@]}"; do
        cmd="$cmd $arg"
    done

	echo "$cmd"
	
    # Execute the command
    eval "$cmd"
}

nxtam() {
    local module=""
    local project=""
    local environment=""
    local accounts_list=()
    local use_all=false
    local other_args=()
    local positional_count=0
    
    # Parse arguments
    for arg in "$@"; do
        if [[ "$arg" == "--all" ]]; then
            use_all=true
        elif [[ "$arg" == --* ]]; then
            other_args+=("$arg")
        else
            # Positional arguments
            if [[ $positional_count -eq 0 ]]; then
                module="$arg"
            elif [[ $positional_count -eq 1 ]]; then
                project="$arg"
            elif [[ $positional_count -eq 2 ]]; then
                environment="$arg"
            fi
            ((positional_count++))
        fi
    done
    
    # Build the command
    local cmd="nx g @govuk-once/nx-terraform:add-module"
    
    if [[ -z "$module" ]]; then
        echo "Usage: nxtam <module> <project> <environment>"
        echo "   or: nxtam <module> --all"
        echo "   or: nxtam <module> --accounts=project1/env1,project2/env2"
        return 1
    fi
    
    cmd="$cmd --module=$module"
    
    if [[ "$use_all" == true ]]; then
        cmd="$cmd --all"
    elif [[ -n "$project" ]] && [[ -n "$environment" ]]; then
        # Combine project and environment in the format the generator expects
        cmd="$cmd --accounts=$project/$environment"
    fi
    
    # Add other flags
    for arg in "${other_args[@]}"; do
        cmd="$cmd $arg"
    done
    
    echo "$cmd"
    eval "$cmd"
}

nxtrm() {
    local module=""
    local project=""
    local environment=""
    local accounts_list=()
    local use_all=false
    local other_args=()
    local positional_count=0
    
    # Parse arguments
    for arg in "$@"; do
        if [[ "$arg" == "--all" ]]; then
            use_all=true
        elif [[ "$arg" == --* ]]; then
            other_args+=("$arg")
        else
            # Positional arguments
            if [[ $positional_count -eq 0 ]]; then
                module="$arg"
            elif [[ $positional_count -eq 1 ]]; then
                project="$arg"
            elif [[ $positional_count -eq 2 ]]; then
                environment="$arg"
            fi
            ((positional_count++))
        fi
    done
    
    # Build the command
    local cmd="nx g @govuk-once/nx-terraform:remove-module"
    
    if [[ -z "$module" ]]; then
        echo "Usage: nxtrm <module> <project> <environment>"
        echo "   or: nxtrm <module> --all"
        echo "   or: nxtrm <module> --accounts=project1/env1,project2/env2"
        return 1
    fi
    
    cmd="$cmd --module=$module"
    
    if [[ "$use_all" == true ]]; then
        cmd="$cmd --all"
    elif [[ -n "$project" ]] && [[ -n "$environment" ]]; then
        # Combine project and environment in the format the generator expects
        cmd="$cmd --accounts=$project/$environment"
    fi
    
    # Add other flags
    for arg in "${other_args[@]}"; do
        cmd="$cmd $arg"
    done
    
    echo "$cmd"
    eval "$cmd"
}

nxt-help() {
    echo "🚀 Nx Terraform"
    echo ""
    echo "📦 Generators:"
    echo "  nxtm   <name>                                        Generate module (generic template)"
    echo "  nxta   <project> <env|mnemonic|list>                 Generate account(s)"
    echo "  nxta myapp development 123 --modules=vpc,lambda      # Single environment"
    echo "  nxta myapp standard --modules=vpc,lambda             # GDS standard (prompted for IDs)"
    echo "  nxta myapp standard dev=123 staging=456 prod=789     # With account IDs"
    echo "  nxta myapp common --accountIds='dev=123,staging=456,prod=789'"
    echo "  nxtam  <module> <project> <environment>              Add module to specific account"
    echo "  nxtam  <module> --all                                Add module to all accounts"
    echo "  nxtam  <module> --accounts=proj/env,proj2/env2       Add module to multiple accounts"
    echo "  nxtrm  <module> <project> <environment>              Remove module from specific account"
    echo "  nxtrm  <module> --all                                Remove module from all accounts"
    echo "  nxtrm  <module> --accounts=proj/env,proj2/env2       Remove module from multiple accounts"
    echo ""
    echo "🌍 Valid Environments:"
    for env in "${VALID_ENVIRONMENTS[@]}"; do
        echo "  - $env"
    done
    echo ""
    echo "📋 Environment Mnemonics:"
    echo "  standard → ${ENVIRONMENT_MNEMONICS[standard]}"
    echo "  common   → ${ENVIRONMENT_MNEMONICS[common]}"
    echo "  full     → ${ENVIRONMENT_MNEMONICS[full]}"
    echo "  dev      → ${ENVIRONMENT_MNEMONICS[dev]}"
    echo "  prod     → ${ENVIRONMENT_MNEMONICS[prod]}"
    echo ""
    echo "💡 Examples:"
    echo "  # Modules"
    echo "  nxtm vpc                                             # Create VPC module"
    echo "  nxtm lambda-api                                      # Create Lambda module"
    echo ""
    echo "  # Accounts"
    echo "  nxta myapp development --modules=vpc,lambda          # Single environment"
    echo "  nxta myapp standard --modules=vpc,lambda             # GDS standard (5 envs)"
    echo "  nxta myapp common --modules=vpc                      # Common (3 envs)"
    echo "  nxta myapp dev,staging,prod --modules=vpc            # Custom list"
    echo ""
    echo "  # Add modules to existing accounts"
    echo "  nxtam rds-postgres myapp development                 # Add to single account"
    echo "  nxtam rds-postgres myapp staging                     # Add to staging"
    echo "  nxtam lambda-worker --all                            # Add to ALL accounts"
    echo "  nxtam s3-storage --accounts=myapp/dev,myapp/staging  # Add to specific accounts"
    echo ""
    echo "  # Remove modules from accounts"
    echo "  nxtrm old-module myapp development                   # Remove from single account"
    echo "  nxtrm deprecated-feature --all                       # Remove from ALL accounts"
    echo "  nxtrm temp-resource --accounts=myapp/dev,myapp/test  # Remove from specific accounts"
    echo ""
    echo "🔧 Operations:"
    echo "  nx graph                                Show dependency graph"
    echo "  nx affected:graph                       Show affected projects"
    echo "  nxt-init <project> <env>                Initialize Terraform"
    echo "  nxt-plan <project> <env>                Plan changes"
    echo "  nxt-apply <project> <env>               Apply changes"
    echo "  nx run-many --target=plan --projects=accounts-myapp-*   # Plan all"
    echo ""
}

# ============================================================================
# ENHANCED nxt-list with flag support and autocomplete
# ============================================================================
nxt-list() {
    local show_modules=false
    local show_accounts=false
    local show_environments=false
    local specific_account=""
    local show_all=true
    
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --modules)
                show_modules=true
                show_all=false
                shift
                ;;
            --accounts)
                show_accounts=true
                show_all=false
                shift
                ;;
            --environments)
                show_environments=true
                show_all=false
                shift
                ;;
            --account=*)
                specific_account="${1#*=}"
                show_all=false
                shift
                ;;
            --account)
                if [[ -n "$2" ]] && [[ "$2" != --* ]]; then
                    specific_account="$2"
                    show_all=false
                    shift 2
                else
                    echo "Error: --account requires a value"
                    return 1
                fi
                ;;
            --help|-h)
                echo "Usage: nxt-list [OPTIONS]"
                echo ""
                echo "Options:"
                echo "  --modules              List modules only"
                echo "  --accounts             List accounts only"
                echo "  --environments         List valid environments only"
                echo "  --account=<name>       List environments for specific account"
                echo "  --help, -h             Show this help message"
                echo ""
                echo "Examples:"
                echo "  nxt-list                      # List everything"
                echo "  nxt-list --modules            # List modules only"
                echo "  nxt-list --accounts           # List accounts only"
                echo "  nxt-list --environments       # List valid environments"
                echo "  nxt-list --account=myapp      # List environments for 'myapp'"
                return 0
                ;;
            *)
                echo "Unknown option: $1"
                echo "Use --help for usage information"
                return 1
                ;;
        esac
    done
    
    # Display based on flags
    if [[ "$show_all" == true ]]; then
        echo "📂 Terraform Resources:"
        echo ""
        _nxt_list_modules
        echo ""
        _nxt_list_accounts
        echo ""
        _nxt_list_environments_info
    else
        if [[ "$show_modules" == true ]]; then
            _nxt_list_modules
        fi
        
        if [[ "$show_accounts" == true ]]; then
            _nxt_list_accounts
        fi
        
        if [[ "$show_environments" == true ]]; then
            _nxt_list_environments_info
        fi
        
        if [[ -n "$specific_account" ]]; then
            _nxt_list_account_environments "$specific_account"
        fi
    fi
}

# Helper function to list modules
_nxt_list_modules() {
    echo "Modules:"
    if [[ -d "libs/terraform-modules" ]]; then
        find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
            echo "  📦 $(basename "$dir")"
        done
    else
        echo "  (none found)"
    fi
}

# Helper function to list accounts
_nxt_list_accounts() {
    echo "Accounts:"
    if [[ -d "apps/accounts" ]]; then
        find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
            echo "  🌍 $(basename "$dir")"
        done
    else
        echo "  (none found)"
    fi
}

# Helper function to list valid environments
_nxt_list_environments_info() {
    echo "🌍 Valid Environments: ${VALID_ENVIRONMENTS[*]}"
    echo "📋 Mnemonics: standard, common, full, dev, prod"
}

# Helper function to list environments for a specific account
_nxt_list_account_environments() {
    local account="$1"
    echo "Environments for account '$account':"
    
    if [[ -d "apps/accounts/$account" ]]; then
        find "apps/accounts/$account" -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
            local env=$(basename "$dir")
            echo "  ✓ $env"
        done
    else
        echo "  ❌ Account '$account' not found"
        echo ""
        echo "Available accounts:"
        find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
            echo "    - $(basename "$dir")"
        done
    fi
}

# Autocomplete function for nxt-list
_nxt_list_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Available options for nxt-list
    opts="--modules --accounts --environments --account --help -h"
    
    # If previous word was --account (without =), complete with account names
    if [[ "$prev" == "--account" ]]; then
        _nxt_list_complete_account_names
        return 0
    fi
    
    # If current word starts with --account=, complete the value part
    if [[ "$cur" == --account=* ]]; then
        local prefix="--account="
        local partial="${cur#*=}"
        local accounts=""
        
        if [[ -d "apps/accounts" ]]; then
            accounts=$(find apps/accounts -maxdepth 1 -type d 2>/dev/null | \
                tail -n +2 | \
                xargs -I {} basename {})
        fi
        
        # Generate completions with the --account= prefix
        local suggestions=()
        for account in $accounts; do
            if [[ "$account" == "$partial"* ]]; then
                suggestions+=("${prefix}${account}")
            fi
        done
        
        COMPREPLY=($(compgen -W "${suggestions[*]}" -- "$cur"))
        return 0
    fi
    
    # Default: complete with available options
    COMPREPLY=($(compgen -W "$opts" -- "$cur"))
}

# Helper to complete account names (for --account flag)
_nxt_list_complete_account_names() {
    local accounts=""
    
    if [[ -d "apps/accounts" ]]; then
        accounts=$(find apps/accounts -maxdepth 1 -type d 2>/dev/null | \
            tail -n +2 | \
            xargs -I {} basename {})
    fi
    
    # With fzf if available
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(echo "$accounts" | tr ' ' '\n' | \
            fzf --height 40% --reverse --prompt="Select account: ")
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    COMPREPLY=($(compgen -W "$accounts" -- "$cur"))
}

# Register the completion function for nxt-list
complete -F _nxt_list_complete nxt-list

# Validate environment helper
_nxt_validate_env() {
    local env="$1"
    for valid_env in "${VALID_ENVIRONMENTS[@]}"; do
        if [[ "$env" == "$valid_env" ]]; then
            return 0
        fi
    done
    return 1
}

_nxt_init_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # First argument: project name
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        local projects=""
        if [[ -d "apps/accounts" ]]; then
            projects=$(find apps/accounts -maxdepth 1 -type d 2>/dev/null | \
                tail -n +2 | \
                xargs -I {} basename {})
        fi
        
        if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
            local selected=$(echo "$projects" | tr ' ' '\n' | \
                fzf --height 40% --reverse --prompt="Select project: ")
            if [[ -n "$selected" ]]; then
                COMPREPLY=("$selected")
                return 0
            fi
        fi
        
        COMPREPLY=($(compgen -W "$projects" -- "$cur"))
        return 0
    fi
    
    # Second argument: environment name (based on selected project)
    if [[ ${COMP_CWORD} -eq 2 ]]; then
        local project="${COMP_WORDS[1]}"
        local environments=""
        
        if [[ -d "apps/accounts/$project" ]]; then
            environments=$(find "apps/accounts/$project" -maxdepth 1 -type d 2>/dev/null | \
                tail -n +2 | \
                xargs -I {} basename {})
        fi
        
        if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
            local selected=$(echo "$environments" | tr ' ' '\n' | \
                fzf --height 40% --reverse --prompt="Select environment: ")
            if [[ -n "$selected" ]]; then
                COMPREPLY=("$selected")
                return 0
            fi
        fi
        
        COMPREPLY=($(compgen -W "$environments" -- "$cur"))
        return 0
    fi
}

complete -F _nxt_init_complete nxt-init

# Quick operations with environment validation
nxt-init() {
    if [[ -z "$1" ]] || [[ -z "$2" ]]; then
        echo "Usage: nxt-init <project> <environment>"
        echo ""
        echo "Available projects:"
        if [[ -d "apps/accounts" ]]; then
            find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
                echo "  - $(basename "$dir")"
            done
        fi
        echo ""
        echo "Valid environments: ${VALID_ENVIRONMENTS[*]}"
        return 1
    fi
    
    local project="$1"
    local environment="$2"
    
    # Validate environment
    if ! _nxt_validate_env "$environment"; then
        echo "❌ Invalid environment: $environment"
        echo ""
        echo "Valid environments: ${VALID_ENVIRONMENTS[*]}"
        return 1
    fi
    
    # Check if project-environment exists
    if [[ ! -d "apps/accounts/$project/$environment" ]]; then
        echo "❌ Account not found: $project/$environment"
        echo ""
        echo "Available accounts for $project:"
        if [[ -d "apps/accounts/$project" ]]; then
            find "apps/accounts/$project" -maxdepth 1 -type d 2>/dev/null | tail -n +2 | while read dir; do
                echo "  - $(basename "$dir")"
            done
        else
            echo "  (project not found)"
        fi
        return 1
    fi
    
    nx run "accounts-$project-$environment":init
}

nxt-plan() {
    if [[ -z "$1" ]] || [[ -z "$2" ]]; then
        echo "Usage: nxt-plan <project> <environment>"
        echo ""
        echo "Example: nxt-plan myapp development"
        return 1
    fi
    
    local project="$1"
    local environment="$2"
    
    # Validate environment
    if ! _nxt_validate_env "$environment"; then
        echo "❌ Invalid environment: $environment"
        echo ""
        echo "Valid environments: ${VALID_ENVIRONMENTS[*]}"
        return 1
    fi
    
    # Check if account exists
    if [[ ! -d "apps/accounts/$project/$environment" ]]; then
        echo "❌ Account not found: $project/$environment"
        return 1
    fi
    
    nx run "accounts-$project-$environment":plan
}

nxt-apply() {
    if [[ -z "$1" ]] || [[ -z "$2" ]]; then
        echo "Usage: nxt-apply <project> <environment>"
        echo ""
        echo "Example: nxt-apply myapp development"
        return 1
    fi
    
    local project="$1"
    local environment="$2"
    
    # Validate environment
    if ! _nxt_validate_env "$environment"; then
        echo "❌ Invalid environment: $environment"
        echo ""
        echo "Valid environments: ${VALID_ENVIRONMENTS[*]}"
        return 1
    fi
    
    # Check if account exists
    if [[ ! -d "apps/accounts/$project/$environment" ]]; then
        echo "❌ Account not found: $project/$environment"
        return 1
    fi
    
    echo "⚠️  This will apply changes to accounts-$project-$environment"
    printf "Continue? (y/n) "
    
    # Handle both bash and zsh
    if [[ -n "$ZSH_VERSION" ]]; then
        read -k 1 REPLY
    else
        read -n 1 REPLY
    fi
    echo
    
    if [[ "$REPLY" == "y" ]] || [[ "$REPLY" == "Y" ]]; then
        nx run "accounts-$project-$environment":apply
    else
        echo "Cancelled."
    fi
}

# Add autocomplete for nxt-plan/apply
_nxt_plan_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # First argument: project name
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        local projects=""
        if [[ -d "apps/accounts" ]]; then
            projects=$(find apps/accounts -maxdepth 1 -type d 2>/dev/null | \
                tail -n +2 | \
                xargs -I {} basename {})
        fi
        
        if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
            local selected=$(echo "$projects" | tr ' ' '\n' | \
                fzf --height 40% --reverse --prompt="Select project: ")
            if [[ -n "$selected" ]]; then
                COMPREPLY=("$selected")
                return 0
            fi
        fi
        
        COMPREPLY=($(compgen -W "$projects" -- "$cur"))
        return 0
    fi
    
    # Second argument: environment name
    if [[ ${COMP_CWORD} -eq 2 ]]; then
        local project="${COMP_WORDS[1]}"
        local environments=""
        
        if [[ -d "apps/accounts/$project" ]]; then
            environments=$(find "apps/accounts/$project" -maxdepth 1 -type d 2>/dev/null | \
                tail -n +2 | \
                xargs -I {} basename {})
        fi
        
        if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
            local selected=$(echo "$environments" | tr ' ' '\n' | \
                fzf --height 40% --reverse --prompt="Select environment: ")
            if [[ -n "$selected" ]]; then
                COMPREPLY=("$selected")
                return 0
            fi
        fi
        
        COMPREPLY=($(compgen -W "$environments" -- "$cur"))
        return 0
    fi
}

complete -F _nxt_plan_complete nxt-plan
complete -F _nxt_plan_complete nxt-apply

# Show valid environments and mnemonics
nxt-envs() {
    echo "🌍 Valid Environment Names:"
    echo ""
    for env in "${VALID_ENVIRONMENTS[@]}"; do
        echo "  ✓ $env"
    done
    echo ""
    echo "📋 Environment Mnemonics:"
    echo ""
    for mnemonic in "${!ENVIRONMENT_MNEMONICS[@]}"; do
        echo "  ✓ $mnemonic → ${ENVIRONMENT_MNEMONICS[$mnemonic]}"
    done
    echo ""
    echo "Use these when creating accounts:"
    echo "  nxta myapp <environment|mnemonic|list> --modules=..."
    echo ""
    echo "Examples:"
    echo "  nxta myapp standard --modules=vpc        # Creates 5 GDS environments"
    echo "  nxta myapp common --modules=vpc          # Creates 3 common environments"
    echo "  nxta myapp dev,staging,prod --modules=vpc  # Creates 3 custom environments"
}

# Quick create with standard environments
nxt-standard() {
    if [[ -z "$1" ]] || [[ -z "$2" ]]; then
        echo "Usage: nxt-standard <project> <modules>"
        echo ""
        echo "Creates standard GDS environments: development, build, staging, integration, production"
        echo ""
        echo "Example:"
        echo "  nxt-standard myapp vpc,lambda,rds"
        return 1
    fi
    
    echo "🚀 Creating standard GDS environments for $1..."
    echo "   Modules: $2"
    echo ""
    nx g @govuk-once/nx-terraform:account "$1" standard --modules="$2"
}

# Quick create with common environments
nxt-common() {
    if [[ -z "$1" ]] || [[ -z "$2" ]]; then
        echo "Usage: nxt-common <project> <modules>"
        echo ""
        echo "Creates common environments: development, staging, production"
        echo ""
        echo "Example:"
        echo "  nxt-common myapp vpc,lambda"
        return 1
    fi
    
    echo "🚀 Creating common environments for $1..."
    echo "   Modules: $2"
    echo ""
    nx g @govuk-once/nx-terraform:account "$1" common --modules="$2"
}

# ============================================================================
# Welcome Message
# ============================================================================
echo "✨ Nx Terraform autocomplete loaded! (Multi-environment support enabled)"
echo ""
echo "Quick commands:"
echo "  nxtm <name>                  Create module (generic template)"
echo "  nxta <proj> <env|mnemonic>   Create account(s) - now supports mnemonics!"
echo "  nxt-standard <proj> <mods>   Quick create with GDS standard environments"
echo "  nxt-common <proj> <mods>     Quick create with common environments"
echo "  nxtam <mod> --all            Add module to all accounts"
echo "  nxtrm <mod> --all            Remove module from all accounts"
echo "  nxt-list [--options]         List resources (NEW: supports --account=<TAB>)"
echo "  nxt-help                     Show all commands"
echo "  nxt-workflow                 Show complete workflow"
echo "  nxt-envs                     Show environments and mnemonics"
echo ""
echo "📋 New! Environment mnemonics:"
echo "  standard → development,build,staging,integration,production"
echo "  common   → development,staging,production"
echo "  full     → development,test,build,staging,integration,production"
echo ""
echo "🆕 Enhanced nxt-list:"
echo "  nxt-list --modules           List modules only"
echo "  nxt-list --accounts          List accounts only"
echo "  nxt-list --account=<TAB>     Autocomplete account names!"
echo ""
echo "Press TAB for autocomplete! 🎉"

