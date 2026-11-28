[CmdletBinding(DefaultParameterSetName = 'Start')]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('A', 'B', 'C')]
    [string] $Vai,

    [Parameter(ParameterSetName = 'Login')]
    [switch] $DangNhap,

    [Parameter(ParameterSetName = 'Check')]
    [switch] $KiemTra
)

$ErrorActionPreference = 'Stop'
$roleName = $Vai.ToUpperInvariant()
$mainRoot = Get-Item -LiteralPath $PSScriptRoot
$roles = @{
    A = @{ Directory = $mainRoot.FullName; Branch = 'main' }
    B = @{ Directory = (Join-Path $mainRoot.Parent.FullName ($mainRoot.Name + '-ai')); Branch = 'role/ai' }
    C = @{ Directory = (Join-Path $mainRoot.Parent.FullName ($mainRoot.Name + '-web')); Branch = 'role/web' }
}
$role = $roles[$roleName]
$cliPath = (Get-Command codex.cmd -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$rolePrompt = "vai/$roleName.md"

if (-not $DangNhap) {
    if (-not (Test-Path -LiteralPath (Join-Path $role.Directory $rolePrompt) -PathType Leaf)) {
        throw "Missing $rolePrompt in $($role.Directory). Complete the Git setup in CHAY-3-CLI.md first."
    }
    $gitPath = (Get-Command git.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $gitRoot = & $gitPath -C $role.Directory rev-parse --show-toplevel
    if ($LASTEXITCODE -ne 0 -or -not $gitRoot) {
        throw "No Git worktree at $($role.Directory). See CHAY-3-CLI.md."
    }
    $actualRoot = (Get-Item -LiteralPath $gitRoot).FullName
    $actualBranch = & $gitPath -C $role.Directory branch --show-current
    if ($LASTEXITCODE -ne 0 -or $actualRoot -ne $role.Directory -or $actualBranch -ne $role.Branch) {
        throw "Role $roleName requires $($role.Directory) on branch $($role.Branch)."
    }
}

if ($KiemTra) {
    Write-Output "OK | $roleName | $($role.Branch) | $($role.Directory) | $rolePrompt"
    return
}

$localData = [Environment]::GetFolderPath('LocalApplicationData')
$roleProfile = Join-Path $localData "MoMoContest-Codex\$roleName"
[IO.Directory]::CreateDirectory($roleProfile) | Out-Null
$roleConfig = Join-Path $roleProfile 'config.toml'
if (-not (Test-Path -LiteralPath $roleConfig)) {
    [IO.File]::WriteAllText($roleConfig, 'cli_auth_credentials_store = "file"')
}

# Give only the child CLI this role's Codex home. Restore the calling shell.
$previousCodexHome = [Environment]::GetEnvironmentVariable('CODEX_HOME', 'Process')
try {
    [Environment]::SetEnvironmentVariable('CODEX_HOME', $roleProfile, 'Process')
    if ($DangNhap) {
        & $cliPath login
        if ($LASTEXITCODE -ne 0) { throw "Login failed for role $roleName." }
        return
    }

    & $cliPath login status
    if ($LASTEXITCODE -ne 0) {
        throw "Sign in once with .\bat-dau.ps1 -Vai $roleName -DangNhap."
    }
    $task = "Read KE-HOACH.md, CHAY-3-CLI.md and $rolePrompt. Start the first ticket for role $roleName. Report in Vietnamese."
    & $cliPath -C $role.Directory $task
    if ($LASTEXITCODE -ne 0) { throw "Codex exited with status $LASTEXITCODE." }
} finally {
    [Environment]::SetEnvironmentVariable('CODEX_HOME', $previousCodexHome, 'Process')
}
