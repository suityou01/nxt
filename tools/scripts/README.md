# Bash Autocomplete Guide: A Complete Reference

This guide explains how to write bash autocomplete scripts using the `nx-terraform-completion.bash` script as a practical example.

## Table of Contents

1. [Autocomplete Basics](#autocomplete-basics)
2. [Core Concepts](#core-concepts)
3. [Writing Your First Completion Function](#writing-your-first-completion-function)
4. [Advanced Patterns](#advanced-patterns)
5. [Real Examples from nx-terraform](#real-examples)
6. [Testing and Debugging](#testing-and-debugging)
7. [Best Practices](#best-practices)

---

## Autocomplete Basics

### What is Bash Autocomplete?

When you press `TAB` in bash, the shell attempts to complete what you're typing. Bash autocomplete lets you define custom completion logic for your commands.

### The `complete` Built-in

The `complete` command registers a completion function for a command:

```bash
complete -F _my_completion_function my_command
```

This tells bash: "When the user presses TAB while typing `my_command`, call `_my_completion_function` to generate suggestions."

---

## Core Concepts

### 1. The COMPREPLY Array

This is the most important variable in bash completion. Your completion function must populate this array with possible completions:

```bash
COMPREPLY=(suggestion1 suggestion2 suggestion3)
```

### 2. The COMP_WORDS Array

Contains all words in the current command line:

```bash
# User types: nx generate module vpc
# COMP_WORDS = ("nx" "generate" "module" "vpc")
# Index:         0      1          2       3
```

### 3. COMP_CWORD - Current Word Index

The index of the word being completed:

```bash
# User types: nx generate mod<TAB>
# COMP_CWORD = 2  (the index of "mod")
```

### 4. Current Variables Convention

```bash
cur="${COMP_WORDS[COMP_CWORD]}"      # What the user is currently typing
prev="${COMP_WORDS[COMP_CWORD-1]}"   # The previous word
```

---

## Writing Your First Completion Function

### Simple Example: Completing File Types

```bash
# Define what we want to complete
_my_app_complete() {
    local cur prev
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Simple: just offer these options
    local options="start stop restart status"
    
    # Use compgen to filter options that match what user typed
    COMPREPLY=($(compgen -W "$options" -- "$cur"))
}

# Register the completion
complete -F _my_app_complete myapp
```

**Test it:**
```bash
$ myapp st<TAB>
# Completes to: myapp start  OR  myapp status
```

### Understanding `compgen`

`compgen` is a bash built-in that generates completions:

```bash
compgen -W "word1 word2 word3" -- "wo"
# Output: word1 word2 word3

compgen -W "word1 word2 word3" -- "word1"
# Output: word1
```

Common `compgen` options:
- `-W "words"`: Generate from word list
- `-f`: Complete filenames
- `-d`: Complete directory names
- `-c`: Complete command names
- `-v`: Complete variable names

---

## Advanced Patterns

### Pattern 1: Position-Based Completion

Complete different things based on the position in the command:

```bash
_nx_terraform_complete() {
    local cur="${COMP_WORDS[COMP_CWORD]}"
    
    # First argument: show generators
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        COMPREPLY=($(compgen -W "module account add-module" -- "$cur"))
        return 0
    fi
    
    # Second argument: depends on first
    if [[ ${COMP_CWORD} -eq 2 ]]; then
        case "${COMP_WORDS[1]}" in
            module)
                # Complete module names
                COMPREPLY=($(compgen -W "vpc lambda rds" -- "$cur"))
                ;;
            account)
                # Complete account names
                COMPREPLY=($(compgen -W "dev prod staging" -- "$cur"))
                ;;
        esac
        return 0
    fi
}
```

### Pattern 2: Flag-Based Completion

Complete based on the previous flag:

```bash
_my_command_complete() {
    local cur prev
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Check what the previous word was
    case "$prev" in
        --environment|--env)
            # Complete environment names
            COMPREPLY=($(compgen -W "dev staging prod" -- "$cur"))
            return 0
            ;;
        --region)
            # Complete AWS regions
            COMPREPLY=($(compgen -W "us-east-1 eu-west-1 ap-south-1" -- "$cur"))
            return 0
            ;;
        *)
            # Default: offer flags
            COMPREPLY=($(compgen -W "--environment --region --help" -- "$cur"))
            ;;
    esac
}
```

### Pattern 3: Completing `--flag=value` Format

This is tricky! You need to handle the `=` specially:

```bash
_complete_equals_format() {
    local cur="${COMP_WORDS[COMP_CWORD]}"
    
    # Check if current word contains --account=
    if [[ "$cur" == --account=* ]]; then
        local prefix="--account="
        local partial="${cur#*=}"  # Remove everything before =
        
        # Get account names
        local accounts="dev staging prod"
        
        # Build completions with prefix
        local suggestions=()
        for account in $accounts; do
            if [[ "$account" == "$partial"* ]]; then
                suggestions+=("${prefix}${account}")
            fi
        done
        
        COMPREPLY=($(compgen -W "${suggestions[*]}" -- "$cur"))
        return 0
    fi
    
    # Default: show available flags
    COMPREPLY=($(compgen -W "--account= --region= --help" -- "$cur"))
}
```

### Pattern 4: Dynamic Completion from Filesystem

Read from the actual filesystem to generate completions:

```bash
_complete_modules() {
    local modules=""
    
    # Find all module directories
    if [[ -d "libs/terraform-modules" ]]; then
        modules=$(find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | \
            tail -n +2 | \
            xargs -I {} basename {})
    fi
    
    COMPREPLY=($(compgen -W "$modules" -- "$cur"))
}
```

### Pattern 5: Multi-Level Command Completion

Handle commands like `git commit` or `nx generate`:

```bash
_complex_command_complete() {
    local cur="${COMP_WORDS[COMP_CWORD]}"
    
    # Level 1: main command
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        COMPREPLY=($(compgen -W "init plan apply" -- "$cur"))
        return 0
    fi
    
    # Level 2: subcommand
    if [[ ${COMP_CWORD} -eq 2 ]]; then
        case "${COMP_WORDS[1]}" in
            init)
                _complete_projects
                ;;
            plan|apply)
                _complete_projects
                ;;
        esac
        return 0
    fi
    
    # Level 3+: flags for the subcommand
    if [[ ${COMP_CWORD} -ge 3 ]]; then
        case "${COMP_WORDS[1]}" in
            plan)
                COMPREPLY=($(compgen -W "--out --var-file" -- "$cur"))
                ;;
            apply)
                COMPREPLY=($(compgen -W "--auto-approve --var-file" -- "$cur"))
                ;;
        esac
    fi
}
```

---

## Real Examples from nx-terraform

### Example 1: The `_nx_terraform_complete_environments_or_mnemonics` Function

```bash
_nx_terraform_complete_environments_or_mnemonics() {
    # Combine regular environments and mnemonics
    local all_options=("${VALID_ENVIRONMENTS[@]}" "${!ENVIRONMENT_MNEMONICS[@]}")
    
    # Optional: Use fzf for interactive selection
    if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
        local selected=$(printf '%s\n' "${all_options[@]}" | \
            fzf --height 50% --reverse \
                --prompt="Select environment or mnemonic: ")
        if [[ -n "$selected" ]]; then
            COMPREPLY=("$selected")
            return 0
        fi
    fi
    
    # Fallback: standard completion
    COMPREPLY=($(compgen -W "${all_options[*]}" -- "$cur"))
}
```

**Key Techniques:**
1. **Array expansion**: `"${VALID_ENVIRONMENTS[@]}"` expands all array elements
2. **Associative array keys**: `"${!ENVIRONMENT_MNEMONICS[@]}"` gets keys
3. **Optional fzf integration**: Provides better UX when available
4. **Fallback mechanism**: Always provide standard completion

### Example 2: The Enhanced `nxt-list` Completion

```bash
_nxt_list_complete() {
    local cur prev
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    local opts="--modules --accounts --environments --account --help"
    
    # Complete value after --account flag
    if [[ "$prev" == "--account" ]]; then
        _nxt_list_complete_account_names
        return 0
    fi
    
    # Complete --account=<value> format
    if [[ "$cur" == --account=* ]]; then
        local prefix="--account="
        local partial="${cur#*=}"
        local accounts=$(find apps/accounts -maxdepth 1 -type d 2>/dev/null | \
            tail -n +2 | xargs -I {} basename {})
        
        local suggestions=()
        for account in $accounts; do
            if [[ "$account" == "$partial"* ]]; then
                suggestions+=("${prefix}${account}")
            fi
        done
        
        COMPREPLY=($(compgen -W "${suggestions[*]}" -- "$cur"))
        return 0
    fi
    
    # Default: complete flags
    COMPREPLY=($(compgen -W "$opts" -- "$cur"))
}
```

**Key Techniques:**
1. **Previous word checking**: `if [[ "$prev" == "--account" ]]`
2. **Pattern matching**: `if [[ "$cur" == --account=* ]]`
3. **String manipulation**: `"${cur#*=}"` removes prefix
4. **Dynamic suggestions**: Build array and join with spaces

---

## Testing and Debugging

### Enable Debugging

```bash
# Add this to your completion function
set -x  # Enable debug mode
trap 'set +x' RETURN  # Disable when function returns

_my_completion_function() {
    set -x
    # Your completion code here
    trap 'set +x' RETURN
}
```

### Test Variables

Add debug output to see what's happening:

```bash
_debug_complete() {
    local cur="${COMP_WORDS[COMP_CWORD]}"
    local prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    echo "" >&2
    echo "DEBUG: COMP_WORDS = ${COMP_WORDS[@]}" >&2
    echo "DEBUG: COMP_CWORD = $COMP_CWORD" >&2
    echo "DEBUG: cur = '$cur'" >&2
    echo "DEBUG: prev = '$prev'" >&2
    echo "" >&2
    
    COMPREPLY=($(compgen -W "option1 option2" -- "$cur"))
}
```

### Reload Your Script

After making changes:

```bash
source ~/path/to/your-completion.bash
```

### Test Completion Manually

You can test `compgen` directly:

```bash
$ compgen -W "development staging production" -- "dev"
development

$ compgen -W "development staging production" -- "st"
staging
```

---

## Best Practices

### 1. Always Initialize Variables

```bash
_my_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
}
```

### 2. Use `local` Variables

Prevents polluting the global namespace:

```bash
_my_complete() {
    local cur prev  # Good
    # cur="..."    # Bad - global variable
}
```

### 3. Return Early

Make your code more readable:

```bash
_my_complete() {
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        COMPREPLY=($(compgen -W "options" -- "$cur"))
        return 0  # Exit early
    fi
    
    # More logic here
}
```

### 4. Provide Help Options

Always include `--help`:

```bash
local opts="--option1 --option2 --help -h"
```

### 5. Handle Both `--flag value` and `--flag=value`

```bash
# Handle: --account value
if [[ "$prev" == "--account" ]]; then
    # Complete account names
fi

# Handle: --account=value
if [[ "$cur" == --account=* ]]; then
    # Complete with prefix
fi
```

### 6. Fail Gracefully

Check if directories exist before using `find`:

```bash
if [[ -d "apps/accounts" ]]; then
    accounts=$(find apps/accounts ...)
else
    accounts=""  # Empty, not error
fi
```

### 7. Quote Variables

Always quote variable expansions:

```bash
COMPREPLY=($(compgen -W "$options" -- "$cur"))  # Good
COMPREPLY=($(compgen -W $options -- $cur))      # Bad
```

### 8. Use Arrays Properly

```bash
# Good - preserves spaces in elements
local options=("option one" "option two")
COMPREPLY=($(compgen -W "${options[*]}" -- "$cur"))

# Bad - breaks on spaces
local options="option one option two"
```

---

## Common Patterns Cheat Sheet

### Simple Word List
```bash
COMPREPLY=($(compgen -W "word1 word2 word3" -- "$cur"))
```

### From Array
```bash
local options=("opt1" "opt2" "opt3")
COMPREPLY=($(compgen -W "${options[*]}" -- "$cur"))
```

### From Command Output
```bash
local files=$(ls *.txt)
COMPREPLY=($(compgen -W "$files" -- "$cur"))
```

### File Completion
```bash
COMPREPLY=($(compgen -f -- "$cur"))
```

### Directory Completion
```bash
COMPREPLY=($(compgen -d -- "$cur"))
```

### Check Previous Word
```bash
if [[ "$prev" == "--flag" ]]; then
    # Complete value for --flag
fi
```

### Check Current Word Pattern
```bash
if [[ "$cur" == --flag=* ]]; then
    # Complete --flag=<value> format
fi
```

### Position-Based
```bash
case ${COMP_CWORD} in
    1) # First argument
        ;;
    2) # Second argument
        ;;
esac
```

---

## Integration with Tools

### fzf Integration

Provide better UX with fuzzy finding:

```bash
if command -v fzf &> /dev/null && [[ -z "$cur" ]]; then
    local selected=$(printf '%s\n' "${options[@]}" | \
        fzf --height 40% --reverse --prompt="Select option: ")
    if [[ -n "$selected" ]]; then
        COMPREPLY=("$selected")
        return 0
    fi
fi

# Fallback to standard completion
COMPREPLY=($(compgen -W "${options[*]}" -- "$cur"))
```

---

## Complete Example: Building a Git-like Tool

Here's a complete example showing all concepts together:

```bash
#!/usr/bin/env bash

# mytool completion script
# Usage: mytool <command> [options]

_mytool_complete() {
    local cur prev opts
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    
    # Level 1: Commands
    if [[ ${COMP_CWORD} -eq 1 ]]; then
        local commands="init commit push pull status"
        COMPREPLY=($(compgen -W "$commands" -- "$cur"))
        return 0
    fi
    
    # Level 2+: Command-specific completion
    local command="${COMP_WORDS[1]}"
    
    case "$command" in
        commit)
            # Handle flags
            if [[ "$prev" == "-m" || "$prev" == "--message" ]]; then
                # No completion for message text
                return 0
            fi
            
            # Offer commit flags
            opts="-m --message -a --all --amend"
            COMPREPLY=($(compgen -W "$opts" -- "$cur"))
            ;;
            
        push|pull)
            # Complete remote names
            if [[ ${COMP_CWORD} -eq 2 ]]; then
                local remotes="origin upstream"
                COMPREPLY=($(compgen -W "$remotes" -- "$cur"))
            elif [[ ${COMP_CWORD} -eq 3 ]]; then
                local branches="main develop feature/*"
                COMPREPLY=($(compgen -W "$branches" -- "$cur"))
            fi
            ;;
            
        status)
            opts="--short --branch --verbose"
            COMPREPLY=($(compgen -W "$opts" -- "$cur"))
            ;;
    esac
}

complete -F _mytool_complete mytool
```

---

## Troubleshooting

### Completion Not Working?

1. **Check if registered:**
   ```bash
   complete -p mytool
   ```

2. **Reload script:**
   ```bash
   source ~/.bashrc
   # or
   source /path/to/completion.bash
   ```

3. **Check for errors:**
   ```bash
   bash -x ~/.bashrc
   ```

### No Suggestions Appearing?

1. **Check COMPREPLY:**
   ```bash
   # Add debug output
   echo "COMPREPLY: ${COMPREPLY[@]}" >&2
   ```

2. **Verify compgen:**
   ```bash
   compgen -W "your options" -- "partial"
   ```

### Wrong Suggestions?

1. **Check COMP_CWORD:**
   ```bash
   echo "COMP_CWORD: $COMP_CWORD" >&2
   echo "Current word: '${COMP_WORDS[COMP_CWORD]}'" >&2
   ```

---

## Further Reading

- [Bash Programmable Completion](https://www.gnu.org/software/bash/manual/html_node/Programmable-Completion.html)
- [Bash Complete Builtin](https://www.gnu.org/software/bash/manual/html_node/Programmable-Completion-Builtins.html)
- [Advanced Bash Scripting Guide](https://tldp.org/LDP/abs/html/)

---

## Quick Reference Card

```bash
# Essential variables
cur="${COMP_WORDS[COMP_CWORD]}"      # Current word
prev="${COMP_WORDS[COMP_CWORD-1]}"   # Previous word
COMPREPLY=()                         # Clear suggestions

# Basic completion
COMPREPLY=($(compgen -W "options" -- "$cur"))

# File/directory completion
COMPREPLY=($(compgen -f -- "$cur"))  # Files
COMPREPLY=($(compgen -d -- "$cur"))  # Directories

# Position checking
if [[ ${COMP_CWORD} -eq 1 ]]; then   # First arg
if [[ ${COMP_CWORD} -eq 2 ]]; then   # Second arg

# Previous word checking
if [[ "$prev" == "--flag" ]]; then

# Pattern matching
if [[ "$cur" == --flag=* ]]; then
    local value="${cur#*=}"           # Remove prefix

# Registration
complete -F _function_name command_name
```

