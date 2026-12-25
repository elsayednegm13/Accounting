<#
.SYNOPSIS
    Cleanly stops all local demo processes launched by scripts/start-demo.ps1.

.DESCRIPTION
    Reads scripts/.demo-pids.json, terminates each tracked process along with its
    entire child process tree (`taskkill /T /F`), performs a safe repository-scoped
    cleanup of any orphaned demo `php`/`node` processes launched from this repo,
    removes the PID tracking file, and optionally stops the local Docker containers.

.PARAMETER StopDocker
    Also stops and removes the Docker development stack (docker/docker-compose.yml).

.EXAMPLE
    .\scripts\stop-demo.ps1
    .\scripts\stop-demo.ps1 -StopDocker
#>
[CmdletBinding()]
param(
    [switch]$StopDocker
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir '..')).Path
$ComposeFile = Join-Path $RepoRoot 'docker\docker-compose.yml'
$PidFile = Join-Path $ScriptDir '.demo-pids.json'

function Stop-ProcessTreeSafe {
    param(
        [string]$Name,
        [int]$ProcessId
    )
    $running = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
    if ($null -eq $running) {
        Write-Host "  [INFO] '$Name' (PID $ProcessId) was already stopped." -ForegroundColor DarkGray
        return
    }

    $prevEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & taskkill /PID $ProcessId /T /F 2>&1 | Out-Null
    } finally {
        $ErrorActionPreference = $prevEap
    }

    if (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue) {
        Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
    }
    Write-Host "  [STOPPED] '$Name' (PID $ProcessId and child tree)." -ForegroundColor Green
}

Write-Host "==> Stopping Accounting local demo services..." -ForegroundColor Cyan

if (Test-Path $PidFile) {
    try {
        $state = Get-Content -Path $PidFile -Raw | ConvertFrom-Json
        if ($null -ne $state.services) {
            foreach ($svc in $state.services) {
                $procId = $svc.pid
                if ($null -eq $procId) {
                    continue
                }
                Stop-ProcessTreeSafe -Name $svc.name -ProcessId ([int]$procId)
            }
        }
    } finally {
        Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
        Write-Host "  [OK] Removed scripts/.demo-pids.json." -ForegroundColor Green
    }
} else {
    Write-Host "  [INFO] No scripts/.demo-pids.json found — checking for orphaned demo listeners..." -ForegroundColor Yellow
}

# Safe repo-scoped sweep: stop any lingering demo `php`/`node` listener on demo ports
# whose command line clearly belongs to this repository (never touches unrelated apps).
$demoPorts = @(8000, 8080, 3000, 5174, 5175, 5176)
$escapedRoot = [regex]::Escape($RepoRoot)
$repoProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and (
        $_.CommandLine -match $escapedRoot -or
        $_.CommandLine -match 'artisan (reverb:start|queue:work|serve)' -or
        $_.CommandLine -match 'accounting\\(backend|frontend)'
    ) -and ($_.Name -in @('php.exe', 'node.exe', 'cmd.exe'))
}

foreach ($p in $demoPorts) {
    $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
    if ($null -ne $conns) {
        foreach ($c in $conns) {
            $ownerId = [int]$c.OwningProcess
            $match = $repoProcesses | Where-Object { [int]$_.ProcessId -eq $ownerId } | Select-Object -First 1
            if ($null -ne $match) {
                Stop-ProcessTreeSafe -Name "port-$p" -ProcessId $ownerId
            }
        }
    }
}

# Also catch any orphaned `queue:work` worker belonging to this repo
foreach ($procInfo in ($repoProcesses | Where-Object { $_.CommandLine -match 'artisan queue:work' })) {
    Stop-ProcessTreeSafe -Name 'queue-orphan' -ProcessId ([int]$procInfo.ProcessId)
}

if ($StopDocker) {
    Write-Host "==> Stopping Docker development infrastructure (docker/docker-compose.yml)..." -ForegroundColor Cyan
    & docker compose -f $ComposeFile down
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  [OK] Docker development containers stopped." -ForegroundColor Green
    } else {
        Write-Warning "docker compose down exited with code $LASTEXITCODE."
    }
}

Write-Host "==> Demo shutdown complete." -ForegroundColor Cyan
