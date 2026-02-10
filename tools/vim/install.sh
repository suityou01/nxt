#!/usr/bin/env bash
# Nx Terraform Vim Plugin Installer
# Usage: ./tools/vim/install.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_FILE="$SCRIPT_DIR/nx-terraform.vim"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}  Nx Terraform Vim Plugin Installer${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Check if plugin file exists
if [[ ! -f "$PLUGIN_FILE" ]]; then
    echo -e "${RED}✗ Plugin file not found: $PLUGIN_FILE${NC}"
    echo "  Please run this script from the monorepo root or tools/vim directory"
    exit 1
fi

echo -e "${GREEN}✓ Plugin file found: $PLUGIN_FILE${NC}"
echo ""

# Detect Vim/NeoVim
HAS_VIM=false
HAS_NVIM=false

if command -v vim &> /dev/null; then
    HAS_VIM=true
    VIM_VERSION=$(vim --version | head -1)
    echo -e "${GREEN}✓ Vim found: $VIM_VERSION${NC}"
fi

if command -v nvim &> /dev/null; then
    HAS_NVIM=true
    NVIM_VERSION=$(nvim --version | head -1)
    echo -e "${GREEN}✓ NeoVim found: $NVIM_VERSION${NC}"
fi

if [[ "$HAS_VIM" == false ]] && [[ "$HAS_NVIM" == false ]]; then
    echo -e "${RED}✗ Neither Vim nor NeoVim found${NC}"
    exit 1
fi

echo ""

# Installation method selection
echo "Choose installation method:"
echo ""
echo "  1) Symlink to ~/.vim/plugin/ (recommended for Vim)"
echo "  2) Symlink to ~/.config/nvim/plugin/ (recommended for NeoVim)"
echo "  3) Add source command to .vimrc"
echo "  4) Add source command to init.vim (NeoVim)"
echo "  5) Install for BOTH Vim and NeoVim"
echo "  6) Test plugin without installing"
echo ""

read -p "Select option [1-6]: " choice

install_vim() {
    TARGET_DIR="$HOME/.vim/plugin"
    TARGET_FILE="$TARGET_DIR/nx-terraform.vim"
    
    echo "  Creating directory: $TARGET_DIR"
    mkdir -p "$TARGET_DIR" || {
        echo -e "${RED}✗ Failed to create directory${NC}"
        return 1
    }
    
    # Remove existing symlink or file
    if [[ -L "$TARGET_FILE" ]] || [[ -f "$TARGET_FILE" ]]; then
        echo "  Removing existing: $TARGET_FILE"
        rm -f "$TARGET_FILE"
    fi
    
    echo "  Creating symlink: $TARGET_FILE"
    echo "  → Target: $PLUGIN_FILE"
    ln -sf "$PLUGIN_FILE" "$TARGET_FILE" || {
        echo -e "${RED}✗ Failed to create symlink${NC}"
        return 1
    }
    
    # Verify symlink was created
    if [[ -L "$TARGET_FILE" ]]; then
        ACTUAL_TARGET=$(readlink "$TARGET_FILE")
        echo -e "${GREEN}✓ Symlinked to $TARGET_FILE${NC}"
        echo -e "  Target: $ACTUAL_TARGET"
        
        # Verify target exists
        if [[ -f "$ACTUAL_TARGET" ]]; then
            echo -e "${GREEN}✓ Target file exists and is readable${NC}"
        else
            echo -e "${YELLOW}⚠ Warning: Target file not found at $ACTUAL_TARGET${NC}"
        fi
        return 0
    else
        echo -e "${RED}✗ Symlink was not created${NC}"
        return 1
    fi
}

install_nvim() {
    TARGET_DIR="$HOME/.config/nvim/plugin"
    TARGET_FILE="$TARGET_DIR/nx-terraform.vim"
    
    echo "  Creating directory: $TARGET_DIR"
    mkdir -p "$TARGET_DIR" || {
        echo -e "${RED}✗ Failed to create directory${NC}"
        return 1
    }
    
    # Remove existing symlink or file
    if [[ -L "$TARGET_FILE" ]] || [[ -f "$TARGET_FILE" ]]; then
        echo "  Removing existing: $TARGET_FILE"
        rm -f "$TARGET_FILE"
    fi
    
    echo "  Creating symlink: $TARGET_FILE"
    echo "  → Target: $PLUGIN_FILE"
    ln -sf "$PLUGIN_FILE" "$TARGET_FILE" || {
        echo -e "${RED}✗ Failed to create symlink${NC}"
        return 1
    }
    
    # Verify symlink was created
    if [[ -L "$TARGET_FILE" ]]; then
        ACTUAL_TARGET=$(readlink "$TARGET_FILE")
        echo -e "${GREEN}✓ Symlinked to $TARGET_FILE${NC}"
        echo -e "  Target: $ACTUAL_TARGET"
        
        # Verify target exists
        if [[ -f "$ACTUAL_TARGET" ]]; then
            echo -e "${GREEN}✓ Target file exists and is readable${NC}"
        else
            echo -e "${YELLOW}⚠ Warning: Target file not found at $ACTUAL_TARGET${NC}"
        fi
        return 0
    else
        echo -e "${RED}✗ Symlink was not created${NC}"
        return 1
    fi
}

add_to_vimrc() {
    VIMRC="$HOME/.vimrc"
    SOURCE_LINE="source $PLUGIN_FILE"
    
    # Create .vimrc if it doesn't exist
    touch "$VIMRC"
    
    if grep -qF "$SOURCE_LINE" "$VIMRC"; then
        echo -e "${YELLOW}Already in $VIMRC${NC}"
    else
        echo "" >> "$VIMRC"
        echo "\" Nx Terraform Plugin" >> "$VIMRC"
        echo "$SOURCE_LINE" >> "$VIMRC"
        echo -e "${GREEN}✓ Added to $VIMRC${NC}"
    fi
}

add_to_initvim() {
    INITVIM="$HOME/.config/nvim/init.vim"
    SOURCE_LINE="source $PLUGIN_FILE"
    
    mkdir -p "$(dirname "$INITVIM")"
    touch "$INITVIM"
    
    if grep -qF "$SOURCE_LINE" "$INITVIM"; then
        echo -e "${YELLOW}Already in $INITVIM${NC}"
    else
        echo "" >> "$INITVIM"
        echo "\" Nx Terraform Plugin" >> "$INITVIM"
        echo "$SOURCE_LINE" >> "$INITVIM"
        echo -e "${GREEN}✓ Added to $INITVIM${NC}"
    fi
}

test_plugin() {
    echo ""
    echo "Testing plugin..."
    echo ""
    
    if [[ "$HAS_VIM" == true ]]; then
        echo "Testing with Vim:"
        vim -c "source $PLUGIN_FILE" -c 'echo "Plugin loaded: " . g:loaded_nx_terraform' -c 'sleep 2' -c 'q' 2>&1 || true
        echo ""
    fi
    
    if [[ "$HAS_NVIM" == true ]]; then
        echo "Testing with NeoVim:"
        nvim -c "source $PLUGIN_FILE" -c 'echo "Plugin loaded: " . g:loaded_nx_terraform' -c 'sleep 2' -c 'q' 2>&1 || true
    fi
}

case $choice in
    1)
        echo ""
        install_vim
        ;;
    
    2)
        echo ""
        install_nvim
        ;;
    
    3)
        echo ""
        add_to_vimrc
        ;;
    
    4)
        echo ""
        add_to_initvim
        ;;
    
    5)
        echo ""
        if [[ "$HAS_VIM" == true ]]; then
            install_vim
        fi
        echo ""
        if [[ "$HAS_NVIM" == true ]]; then
            install_nvim
        fi
        ;;
    
    6)
        test_plugin
        exit 0
        ;;
    
    *)
        echo -e "${RED}Invalid option${NC}"
        exit 1
        ;;
esac

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}  Installation Complete!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Next steps:"
echo ""
echo "1. Restart Vim/NeoVim OR reload config:"
echo "   :source ~/.vimrc     (in Vim)"
echo "   :source ~/.config/nvim/init.vim   (in NeoVim)"
echo ""
echo "2. Verify plugin loaded:"
echo "   :echo g:loaded_nx_terraform"
echo "   (Should output: 1)"
echo ""
echo "3. Try the plugin:"
echo "   :NxTerraform         - Open main menu"
echo "   \\nm                  - Quick menu (with leader key)"
echo ""
echo "If :NxTerraform still fails, run diagnostics:"
echo "   ./tools/vim/debug-vim-plugin.sh"
echo ""
