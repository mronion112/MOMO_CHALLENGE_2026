[CmdletBinding(DefaultParameterSetName = 'Start')]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('A', 'B', 'C')]
    [string] $Vai,

    [Parameter(ParameterSetName = 'Login')]
    [switch] $DangNhap,

    [Parameter(ParameterSetName = 'Check')]
    [switch] $KiemTra,

    [Parameter(ParameterSetName = 'Probe')]
    [switch] $ThuKetNoi
)

$ErrorActionPreference = 'Stop'
$roleName = $Vai.ToUpperInvariant()
$gitPath = (Get-Command git.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$commonDir = & $gitPath -C $PSScriptRoot rev-parse --path-format=absolute --git-common-dir
if ($LASTEXITCODE -ne 0 -or -not $commonDir) {
    throw 'Run this script from the contest repository. See CHAY-3-CLI.md.'
}
$mainRoot = (Get-Item -Force -LiteralPath $commonDir).Parent
$roles = @{
    A = @{ Lane = 'business-01'; Directory = $mainRoot.FullName; Branch = 'main' }
    B = @{ Lane = 'business-02'; Directory = (Join-Path $mainRoot.Parent.FullName ($mainRoot.Name + '-ai')); Branch = 'role/ai' }
    C = @{ Lane = 'business-03'; Directory = (Join-Path $mainRoot.Parent.FullName ($mainRoot.Name + '-web')); Branch = 'role/web' }
}
$role = $roles[$roleName]
$cliPath = (Get-Command codex.cmd -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$rolePrompt = "vai/$roleName.md"

if (-not $DangNhap) {
    if (-not (Test-Path -LiteralPath (Join-Path $role.Directory $rolePrompt) -PathType Leaf)) {
        throw "Missing $rolePrompt in $($role.Directory). Complete the Git setup in CHAY-3-CLI.md first."
    }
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

$accountRoot = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.codex-accounts'
$roleProfile = Join-Path $accountRoot $role.Lane
if (-not (Test-Path -LiteralPath $roleProfile -PathType Container)) {
    throw "Missing configured lane: $roleProfile. See CHAY-3-CLI.md."
}
$modelArgs = @('-m', 'gpt-6-astra', '-c', 'service_tier=fast')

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
        throw "Login unavailable for $($role.Lane). Use -DangNhap to renew this lane if needed."
    }
    if ($KiemTra) {
        Write-Output "OK | $($role.Lane) | $roleName | $($role.Branch) | $($role.Directory) | $rolePrompt"
        return
    }
    if ($ThuKetNoi) {
        & $cliPath exec @modelArgs -C $role.Directory --ephemeral -s read-only 'Connection check. Reply only LANE_OK. Use no tools.'
        if ($LASTEXITCODE -ne 0) { throw "Inference check failed for $($role.Lane)." }
        return
    }
    $task = "Read KE-HOACH.md, KHAO-SAT-QUOC-TE.md, CHAY-3-CLI.md and $rolePrompt. Start the first ticket for role $roleName. Report in Vietnamese."
    & $cliPath @modelArgs -C $role.Directory $task
    if ($LASTEXITCODE -ne 0) { throw "Codex exited with status $LASTEXITCODE." }
} finally {
    if ($null -eq $previousCodexHome) {
        Remove-Item -LiteralPath Env:\CODEX_HOME
    } else {
        [Environment]::SetEnvironmentVariable('CODEX_HOME', $previousCodexHome, 'Process')
    }
}
