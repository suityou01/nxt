" tools/vim/nx-terraform.vim
" Nx Terraform Plugin for Vim
" 
" Installation:
"   source /path/to/terraform-monorepo/tools/vim/nx-terraform.vim

if exists('g:loaded_nx_terraform')
  finish
endif
let g:loaded_nx_terraform = 1

" ============================================================================
" Main Menu
" ============================================================================
function! s:NxTerraformMenu()
  let choices = [
        \ '══════════════════════════════════════════════════════════',
        \ '   🚀 Nx Terraform ',
        \ '══════════════════════════════════════════════════════════',
        \ '',
        \ 'GENERATORS:',
        \ '1. 📦 Module             - Create module (generic template)',
        \ '2. 🌍 Account            - Create account (modules must exist)',
        \ '3. 📦+ Add Module        - Add module to account(s)',
        \ '4. 📦- Remove Module     - Remove module from account(s)',
        \ '',
        \ 'BROWSE:',
        \ '5. 📋 List Modules       - Show all available modules',
        \ '6. 📋 List Accounts      - Show all accounts',
        \ '7. 📂 Browse Projects    - Interactive project browser',
        \ '',
        \ 'OPERATIONS:',
        \ '8. 📊 Show Dependency Graph',
        \ '9. 🔍 Show Affected Projects',
        \ '0. 🔧 Account Operations',
        \ '',
        \ 'UTILITIES:',
        \ 'v. ✅ Validate All',
        \ 'f. 🎨 Format All',
        \ 'w. 📚 Show Workflow',
        \ '',
        \ 'q. Quit'
        \ ]

  echo "\n"
  for choice in choices
    echo choice
  endfor
  echo "\n"
  
  let selection = input('Select option: ')
  redraw!
  
  if selection == '1'
    call s:GenerateModule()
  elseif selection == '2'
    call s:GenerateAccount()
  elseif selection == '3'
    call s:AddModuleToAccounts()
  elseif selection == '4'
    call s:RemoveModuleFromAccounts()
  elseif selection == '5'
    call s:ListModules()
  elseif selection == '6'
    call s:ListAccounts()
  elseif selection == '7'
    call s:BrowseProjects()
  elseif selection == '8'
    call s:ShowDependencyGraph()
  elseif selection == '9'
    call s:ShowAffectedGraph()
  elseif selection == '0'
    call s:AccountOperationsMenu()
  elseif selection ==? 'v'
    call s:ValidateAll()
  elseif selection ==? 'f'
    call s:FormatAll()
  elseif selection ==? 'w'
    call s:ShowWorkflow()
  elseif selection ==? 'q'
    echo "Goodbye! 👋"
  else
    echo "Invalid selection"
  endif
endfunction

" ============================================================================
" Module Generator
" ============================================================================
function! s:GenerateModule()
  echo "\n📦 Module Generator\n"
  
  let name = input('Module name: ')
  if empty(name) | return | endif
  
  let description = input('Description (optional): ')
  
  let cmd = 'nx g @govuk-once/nx-terraform:module ' . name
  if !empty(description)
    let cmd .= ' --description="' . description . '"'
  endif
  
  echo "\n"
  echo "Command: " . cmd
  echo "\n"
  
  if s:Confirm('Generate?')
    call s:RunCommand(cmd)
    
    " Open the generated module
    let module_path = 'libs/terraform-modules/' . name . '/main.tf'
    if filereadable(module_path)
      execute 'edit ' . module_path
    endif
  endif
endfunction

" ============================================================================
" Account Generator
" ============================================================================
function! s:GenerateAccount()
  echo "\n🌍 Account Generator\n"
  echo "⚠️  Modules MUST exist first! Create with :NxModule"
  echo "\n"
  
  let project = input('Project name: ')
  if empty(project) | return | endif
  
  let env = s:SelectOption('Environment:', ['dev', 'staging', 'prod', 'uat'])
  
  echo "\n"
  echo "Modules (comma-separated):"
  echo "  Examples: vpc-standard,lambda-api,rds-postgres"
  echo "            vpc-main,ecs-cluster,alb-public"
  echo "\n"
  echo "⚠️  All modules must exist or generation will fail!"
  let modules = input('Modules: ')
  
  let cmd = 'nx g @govuk-once/nx-terraform:account ' . project . ' ' . env
  
  if !empty(modules)
    let cmd .= ' --modules=' . modules
  endif
  
  echo "\n"
  echo "Command: " . cmd
  echo "\n"
  
  if s:Confirm('Generate?')
    call s:RunCommand(cmd)
  endif
endfunction

" ============================================================================
" Add Module to Accounts
" ============================================================================
function! s:AddModuleToAccounts()
  echo "\n📦+ Add Module to Accounts\n"
  
  " List available modules
  let modules = s:GetAvailableModules()
  if empty(modules)
    echo "No modules found! Create one first with :NxModule"
    call input("\nPress ENTER to continue...")
    redraw!
    return
  endif
  
  echo "Available modules:"
  for i in range(len(modules))
    echo printf('  %d. %s', i + 1, modules[i])
  endfor
  echo "\n"
  
  let module_idx = input('Select module (number or name): ')
  
  let module_name = ''
  if module_idx =~ '^\d\+$' && module_idx > 0 && module_idx <= len(modules)
    let module_name = modules[module_idx - 1]
  else
    let module_name = module_idx
  endif
  
  if empty(module_name)
    return
  endif
  
  echo "\n\nAdd to:"
  echo "  1. All accounts"
  echo "  2. Specific accounts"
  echo "\n"
  
  let choice = input('Select option: ')
  
  let cmd = 'nx g @govuk-once/nx-terraform:add-module ' . module_name
  
  if choice == '1'
    let cmd .= ' --all'
  elseif choice == '2'
    let accounts = s:GetAvailableAccounts()
    if empty(accounts)
      echo "\nNo accounts found!"
      call input("\nPress ENTER to continue...")
      redraw!
      return
    endif
    
    echo "\n\nAvailable accounts:"
    for i in range(len(accounts))
      echo printf('  %d. %s', i + 1, accounts[i])
    endfor
    echo "\n"
    echo "Enter account numbers (comma-separated) or names:"
    let account_input = input('Accounts: ')
    
    if empty(account_input)
      return
    endif
    
    " Parse input
    let selected_accounts = []
    for item in split(account_input, ',')
      let item = substitute(item, '^\s*\|\s*$', '', 'g')
      if item =~ '^\d\+$' && item > 0 && item <= len(accounts)
        call add(selected_accounts, accounts[item - 1])
      else
        call add(selected_accounts, item)
      endif
    endfor
    
    let cmd .= ' --accounts=' . join(selected_accounts, ',')
  else
    echo "\nInvalid choice"
    return
  endif
  
  echo "\n"
  echo "Command: " . cmd
  echo "\n"
  
  if s:Confirm('Execute?')
    call s:RunCommand(cmd)
  endif
endfunction

" ============================================================================
" Remove Module from Accounts
" ============================================================================
function! s:RemoveModuleFromAccounts()
  echo "\n📦- Remove Module from Accounts\n"
  
  " List available modules
  let modules = s:GetAvailableModules()
  if empty(modules)
    echo "No modules found!"
    call input("\nPress ENTER to continue...")
    redraw!
    return
  endif
  
  echo "Available modules:"
  for i in range(len(modules))
    echo printf('  %d. %s', i + 1, modules[i])
  endfor
  echo "\n"
  
  let module_idx = input('Select module (number or name): ')
  
  let module_name = ''
  if module_idx =~ '^\d\+$' && module_idx > 0 && module_idx <= len(modules)
    let module_name = modules[module_idx - 1]
  else
    let module_name = module_idx
  endif
  
  if empty(module_name)
    return
  endif
  
  echo "\n\nRemove from:"
  echo "  1. All accounts"
  echo "  2. Specific accounts"
  echo "\n"
  
  let choice = input('Select option: ')
  
  let cmd = 'nx g @govuk-once/nx-terraform:remove-module ' . module_name
  
  if choice == '1'
    echo "\n⚠️  This will remove " . module_name . " from ALL accounts!"
    if !s:Confirm('Are you sure?')
      return
    endif
    let cmd .= ' --all'
  elseif choice == '2'
    let accounts = s:GetAvailableAccounts()
    if empty(accounts)
      echo "\nNo accounts found!"
      call input("\nPress ENTER to continue...")
      redraw!
      return
    endif
    
    echo "\n\nAvailable accounts:"
    for i in range(len(accounts))
      echo printf('  %d. %s', i + 1, accounts[i])
    endfor
    echo "\n"
    echo "Enter account numbers (comma-separated) or names:"
    let account_input = input('Accounts: ')
    
    if empty(account_input)
      return
    endif
    
    " Parse input
    let selected_accounts = []
    for item in split(account_input, ',')
      let item = substitute(item, '^\s*\|\s*$', '', 'g')
      if item =~ '^\d\+$' && item > 0 && item <= len(accounts)
        call add(selected_accounts, accounts[item - 1])
      else
        call add(selected_accounts, item)
      endif
    endfor
    
    let cmd .= ' --accounts=' . join(selected_accounts, ',')
  else
    echo "\nInvalid choice"
    return
  endif
  
  echo "\n"
  echo "Command: " . cmd
  echo "\n"
  
  if s:Confirm('Execute?')
    call s:RunCommand(cmd)
  endif
endfunction

" ============================================================================
" Helper: Get Available Modules
" ============================================================================
function! s:GetAvailableModules()
  let modules = systemlist('find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | tail -n +2 | xargs -n1 basename | sort')
  return modules
endfunction

" ============================================================================
" Helper: Get Available Accounts
" ============================================================================
function! s:GetAvailableAccounts()
  let accounts = systemlist('find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | xargs -n1 basename | sort')
  return accounts
endfunction

" ============================================================================
" List Modules
" ============================================================================
function! s:ListModules()
  echo "\n📦 Available Modules:\n"
  echo "══════════════════════════════════════════════════════════\n"
  
  let modules = systemlist('find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | tail -n +2 | sort')
  
  if empty(modules)
    echo "No modules found in libs/terraform-modules/"
    echo "\n"
    call input("Press ENTER to continue...")
    redraw!
    return
  endif
  
  for module in modules
    let module_name = fnamemodify(module, ':t')
    let main_tf = module . '/main.tf'
    let readme = module . '/README.md'
    
    echo "📦 " . module_name
    
    " Try to extract description from README.md or main.tf
    if filereadable(readme)
      let desc_line = system('head -5 ' . shellescape(readme) . ' | grep -i "description\|purpose" | head -1')
      if !empty(desc_line)
        echo "   " . substitute(desc_line, '^\s*[#*-]*\s*', '', '')
      endif
    elseif filereadable(main_tf)
      " Look for description in comments
      let desc_line = system('head -10 ' . shellescape(main_tf) . ' | grep -i "# description\|# purpose" | head -1')
      if !empty(desc_line)
        echo "   " . substitute(desc_line, '^\s*#\s*', '', '')
      endif
    endif
    
    " Show file count
    let file_count = system('find ' . shellescape(module) . ' -type f | wc -l | tr -d " "')
    echo "   📄 " . file_count . " files"
    echo ""
  endfor
  
  echo "══════════════════════════════════════════════════════════"
  echo "Total: " . len(modules) . " modules\n"
  
  let action = input('Options: [o]pen, [c]reate, [a]dd to accounts, [enter] to return: ')
  
  if action ==? 'o'
    echo "\n"
    let idx = input('Enter module number or name: ')
    if !empty(idx)
      " Try as index first
      if idx =~ '^\d\+$' && idx > 0 && idx <= len(modules)
        let module_path = modules[idx - 1]
      else
        " Try as name
        let module_path = 'libs/terraform-modules/' . idx
      endif
      
      if isdirectory(module_path)
        execute 'edit ' . module_path . '/main.tf'
      else
        echo "\nModule not found: " . idx
        call input("Press ENTER to continue...")
      endif
    endif
  elseif action ==? 'c'
    call s:GenerateModule()
  elseif action ==? 'a'
    call s:AddModuleToAccounts()
  endif
  
  redraw!
endfunction

" ============================================================================
" List Accounts
" ============================================================================
function! s:ListAccounts()
  echo "\n🌍 AWS Accounts:\n"
  echo "══════════════════════════════════════════════════════════\n"
  
  let accounts = systemlist('find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | sort')
  
  if empty(accounts)
    echo "No accounts found in apps/accounts/"
    echo "\n"
    call input("Press ENTER to continue...")
    redraw!
    return
  endif
  
  " Group accounts by project
  let grouped = {}
  for account in accounts
    let account_name = fnamemodify(account, ':t')
    
    " Try to parse project-env pattern
    let parts = split(account_name, '-')
    if len(parts) >= 2
      let env = parts[-1]
      let project = join(parts[0:-2], '-')
    else
      let project = 'other'
      let env = account_name
    endif
    
    if !has_key(grouped, project)
      let grouped[project] = []
    endif
    call add(grouped[project], {'name': account_name, 'env': env, 'path': account})
  endfor
  
  " Display grouped accounts
  let total = 0
  for project in sort(keys(grouped))
    echo "📁 " . project
    for account in grouped[project]
      let total += 1
      echo "   " . total . ". 🌍 " . account.name . " (" . account.env . ")"
      
      " Check for terraform state
      let tfstate = account.path . '/terraform.tfstate'
      if filereadable(tfstate)
        echo "      ✓ State exists"
      endif
      
      " Count resources
      let main_tf = account.path . '/main.tf'
      if filereadable(main_tf)
        let resource_count = system('grep -c "^resource\|^module" ' . shellescape(main_tf) . ' 2>/dev/null || echo 0')
        echo "      📦 " . substitute(resource_count, '\n', '', '') . " resources/modules"
      endif
    endfor
    echo ""
  endfor
  
  echo "══════════════════════════════════════════════════════════"
  echo "Total: " . total . " accounts across " . len(grouped) . " projects\n"
  
  let action = input('Options: [o]pen, [r]un ops, [c]reate, [a]dd module, [enter] to return: ')
  
  if action ==? 'o'
    echo "\n"
    let idx = input('Enter account number or name: ')
    if !empty(idx)
      " Try as index first
      if idx =~ '^\d\+$' && idx > 0 && idx <= total
        let account_path = accounts[idx - 1]
      else
        " Try as name
        let account_path = 'apps/accounts/' . idx
      endif
      
      if isdirectory(account_path)
        execute 'edit ' . account_path . '/main.tf'
      else
        echo "\nAccount not found: " . idx
        call input("Press ENTER to continue...")
      endif
    endif
  elseif action ==? 'r'
    call s:AccountOperationsMenu()
  elseif action ==? 'c'
    call s:GenerateAccount()
  elseif action ==? 'a'
    call s:AddModuleToAccounts()
  endif
  
  redraw!
endfunction

" ============================================================================
" Show Workflow
" ============================================================================
function! s:ShowWorkflow()
  echo "\n"
  echo "╔════════════════════════════════════════════════════════════════╗"
  echo "║           📚 Nx Terraform - Complete Workflow                  ║"
  echo "╚════════════════════════════════════════════════════════════════╝"
  echo "\n"
  echo "1️⃣  Create modules (once):"
  echo "   :NxModule"
  echo "   Enter: vpc"
  echo "   Enter: lambda-handler"
  echo "   Enter: rds-database"
  echo "\n"
  echo "2️⃣  Customize modules:"
  echo "   :edit libs/terraform-modules/vpc/main.tf"
  echo "   (Add your resources)"
  echo "\n"
  echo "3️⃣  Create accounts (many times):"
  echo "   :NxAccount"
  echo "   Project: myapp"
  echo "   Environment: dev"
  echo "   Modules: vpc,lambda-handler,rds-database"
  echo "\n"
  echo "   Repeat for staging, prod, etc."
  echo "   (Modules exist, instant generation!)"
  echo "\n"
  echo "4️⃣  Add new module to existing accounts:"
  echo "   :NxModule"
  echo "   Enter: s3-bucket"
  echo "   :edit libs/terraform-modules/s3-bucket/main.tf"
  echo "   :NxAddModule"
  echo "   Select s3-bucket → Add to all accounts"
  echo "\n"
  echo "5️⃣  Deploy:"
  echo "   :!nxt-init accounts-myapp-dev"
  echo "   :!nxt-plan accounts-myapp-dev"
  echo "   :!nxt-apply accounts-myapp-dev"
  echo "\n"
  echo "6️⃣  Update module and see affected:"
  echo "   :edit libs/terraform-modules/vpc/main.tf"
  echo "   :NxAffected"
  echo "   (Shows all accounts using this module)"
  echo "\n"
  call input("Press ENTER to continue...")
  redraw!
endfunction

" ============================================================================
" Browse Projects
" ============================================================================
function! s:BrowseProjects()
  echo "\n📂 Projects:\n"
  
  echo "Modules:"
  for module in systemlist('find libs/terraform-modules -maxdepth 1 -type d 2>/dev/null | tail -n +2')
    echo "  📦 " . fnamemodify(module, ':t')
  endfor
  
  echo "\nAccounts:"
  for account in systemlist('find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2')
    echo "  🌍 " . fnamemodify(account, ':t')
  endfor
  
  echo "\n"
  let project = input('Open project (path): ')
  if !empty(project)
    if isdirectory(project)
      execute 'edit ' . project . '/main.tf'
    else
      echo "\nProject not found: " . project
    endif
  endif
endfunction

" ============================================================================
" Account Operations Menu
" ============================================================================
function! s:AccountOperationsMenu()
  let accounts = systemlist('find apps/accounts -maxdepth 1 -type d 2>/dev/null | tail -n +2 | xargs -n1 basename')
  
  if empty(accounts)
    echo "No accounts found"
    return
  endif
  
  echo "\n📂 Select Account:\n"
  for i in range(len(accounts))
    echo printf('%d. %s', i + 1, accounts[i])
  endfor
  echo "\n"
  
  let selection = input('Select account: ')
  if empty(selection) || selection < 1 || selection > len(accounts)
    return
  endif
  
  let account = accounts[selection - 1]
  let project = 'accounts-' . account
  
  " Show operations menu
  echo "\n\n🔧 Operations for " . account . ":\n"
  echo "1. Initialize (nxt-init)"
  echo "2. Plan (nxt-plan)"
  echo "3. Apply (nxt-apply)"
  echo "4. Destroy (nx destroy)"
  echo "5. Validate (nx validate)"
  echo "6. Format (nx fmt)"
  echo "7. Open in editor"
  echo "\n"
  
  let op = input('Select operation: ')
  
  if op == '1'
    call s:RunCommand('nxt-init ' . project)
  elseif op == '2'
    call s:RunCommand('nxt-plan ' . project)
  elseif op == '3'
    if s:Confirm('⚠️  This will apply changes to ' . account . '. Continue?')
      call s:RunCommand('nxt-apply ' . project)
    endif
  elseif op == '4'
    if s:Confirm('⚠️  This will DESTROY ' . account . '. Are you SURE?')
      call s:RunCommand('nx destroy ' . project)
    endif
  elseif op == '5'
    call s:RunCommand('nx validate ' . project)
  elseif op == '6'
    call s:RunCommand('nx fmt ' . project)
  elseif op == '7'
    let account_path = 'apps/accounts/' . account
    execute 'edit ' . account_path . '/main.tf'
  endif
endfunction

" ============================================================================
" Graph Operations
" ============================================================================
function! s:ShowDependencyGraph()
  echo "📊 Opening dependency graph..."
  call s:RunCommand('nx graph')
endfunction

function! s:ShowAffectedGraph()
  echo "🔍 Opening affected projects graph..."
  call s:RunCommand('nx graph --affected')
endfunction

" ============================================================================
" Batch Operations
" ============================================================================
function! s:ValidateAll()
  echo "✅ Validating all projects..."
  call s:RunCommand('nx run-many -t validate --all')
endfunction

function! s:FormatAll()
  echo "🎨 Formatting all Terraform files..."
  call s:RunCommand('nx run-many -t fmt --all')
endfunction

" ============================================================================
" Utility Functions
" ============================================================================
function! s:SelectOption(prompt, options)
  echo a:prompt
  for i in range(len(a:options))
    echo printf('  %d. %s', i + 1, a:options[i])
  endfor
  
  let selection = input('Select: ')
  if empty(selection) || selection < 1 || selection > len(a:options)
    return a:options[0]
  endif
  
  return a:options[selection - 1]
endfunction

function! s:Confirm(prompt)
  let response = input(a:prompt . ' (y/n): ')
  return response ==? 'y' || response ==? 'yes'
endfunction

function! s:RunCommand(cmd)
  echo "\n▶️  Running: " . a:cmd . "\n"
  execute '!' . a:cmd
  echo "\n✅ Done!"
  call input("\nPress ENTER to continue...")
  redraw!
endfunction

" ============================================================================
" Commands
" ============================================================================
command! NxTerraform call s:NxTerraformMenu()
command! NxModule call s:GenerateModule()
command! NxAccount call s:GenerateAccount()
command! NxAddModule call s:AddModuleToAccounts()
command! NxRemoveModule call s:RemoveModuleFromAccounts()
command! NxListModules call s:ListModules()
command! NxListAccounts call s:ListAccounts()
command! NxGraph call s:ShowDependencyGraph()
command! NxAffected call s:ShowAffectedGraph()
command! NxProjects call s:BrowseProjects()
command! NxOps call s:AccountOperationsMenu()
command! NxWorkflow call s:ShowWorkflow()

" ============================================================================
" Key Mappings
" ============================================================================
nnoremap <Leader>nm :call <SID>NxTerraformMenu()<CR>
nnoremap <Leader>nM :call <SID>GenerateModule()<CR>
nnoremap <Leader>na :call <SID>GenerateAccount()<CR>
nnoremap <Leader>n+ :call <SID>AddModuleToAccounts()<CR>
nnoremap <Leader>n- :call <SID>RemoveModuleFromAccounts()<CR>
nnoremap <Leader>nlm :call <SID>ListModules()<CR>
nnoremap <Leader>nla :call <SID>ListAccounts()<CR>
nnoremap <Leader>ng :call <SID>ShowDependencyGraph()<CR>
nnoremap <Leader>nA :call <SID>ShowAffectedGraph()<CR>
nnoremap <Leader>np :call <SID>BrowseProjects()<CR>
nnoremap <Leader>no :call <SID>AccountOperationsMenu()<CR>
nnoremap <Leader>n? :call <SID>ShowWorkflow()<CR>

" ============================================================================
" Welcome Message
" ============================================================================
echo "✨ Nx Terraform Vim Plugin loaded!"
echo ""
echo "Commands:"
echo "  :NxTerraform      - Main menu"
echo "  :NxModule         - Generate module (generic template)"
echo "  :NxAccount        - Generate account (modules must exist)"
echo "  :NxAddModule      - Add module to account(s)"
echo "  :NxRemoveModule   - Remove module from account(s)"
echo "  :NxListModules    - List all modules"
echo "  :NxListAccounts   - List all accounts"
echo "  :NxGraph          - Show dependency graph"
echo "  :NxWorkflow       - Show complete workflow"
echo ""
echo "Key mappings (with leader key \\):"
echo "  \\nm  - Main menu"
echo "  \\nM  - Generate module"
echo "  \\na  - Generate account"
echo "  \\n+  - Add module to accounts"
echo "  \\n-  - Remove module from accounts"
echo "  \\nlm - List modules"
echo "  \\nla - List accounts"
echo "  \\ng  - Show graph"
echo "  \\no  - Account operations"
echo "  \\n?  - Show workflow"
echo ""
