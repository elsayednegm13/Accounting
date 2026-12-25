<#
.SYNOPSIS
    Cleanly stops all local demo processes launched by scripts/start-demo.ps1.

.DESCRIPTION
    Reads scripts/.demo-pids.json, terminates each tracked process along with its
    entire child process tree (`taskkill /T /F`), removes the PID tracking file,
    and optionally stops the local Docker development containers.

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

Write-Host "==> Stopping Accounting local demo services..." -ForegroundColor Cyan

if (Test-Path $PidFile) {
    try {
        $state = Get-Content -Path $PidFile -Raw | ConvertFrom-Json
        if ($null -ne $state.services) {
            foreach ($svc in $state.services) {
                $procId = $svc.pid
                if ($null -eq $procId) {
                    Write-Host "  [SKIP] '$($svc.name)' had no tracked PID (was pre-existing)." -ForegroundColor Yellow
                    continue
                }

                $running = Get-Process -Id ([int]$procId) -ErrorAction SilentlyContinue
                if ($null -ne $running) {
                    & taskkill /PID ([int]$procId) /T /F *> $null
                    if ($LASTEXITCODE -ne 0) {
                        Stop-Process -Id ([int]$procId) -Force -ErrorAction SilentlyContinue
                    }
                    Write-Host "  [STOPPED] '$($svc.name)' (PID $procId and child tree)." -ForegroundColor Green
                } else {
                    Write-Host "  [INFO] '$($svc.name)' (PID $procId) was already stopped." -ForegroundColor DarkGray
                }
            }
        }
    } finally {
        Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
        Write-Host "  [OK] Removed scripts/.demo-pids.json." -ForegroundColor Green
    }
} else {
    Write-Host "  [INFO] No scripts/.demo-pids.json found — no tracked local demo services to stop." -ForegroundColor Yellow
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
