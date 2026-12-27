<#
.SYNOPSIS
    One-click local demo launcher for the Accounting Multi-Tenant SaaS & Dual POS platform on Windows PowerShell.

.DESCRIPTION
    Starts Docker infrastructure (PostgreSQL 16, Redis 7, Gotenberg 8, Mailpit),
    ensures migrations and demo seed data are ready, launches Reverb WebSockets first
    and waits for port 8080, then launches Laravel API directly via `php -S` with
    Laravel's built-in router (preserving full Windows/Herd SystemRoot & Path env for curl),
    Redis Queue Worker, and the 4 frontend apps, waits for /api/v1/health/ready,
    and prints URLs and real credentials from DatabaseSeeder.

.PARAMETER FreshSeed
    Resets the local `accounting` database via `migrate:fresh --database=pgsql_migrator`
    and runs `db:seed --force` cleanly before launching (ideal right before a client demo).

.PARAMETER OpenBrowser
    Automatically opens the 4 main portal URLs in the default browser once ready.

.EXAMPLE
    .\scripts\start-demo.ps1
    .\scripts\start-demo.ps1 -FreshSeed -OpenBrowser
#>
[CmdletBinding()]
param(
    [switch]$FreshSeed,
    [switch]$OpenBrowser
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir '..')).Path
$BackendDir = Join-Path $RepoRoot 'backend'
$BackendPublicDir = Join-Path $BackendDir 'public'
$LaravelRouter = Join-Path $BackendDir 'vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php'
$FrontendDir = Join-Path $RepoRoot 'frontend'
$ComposeFile = Join-Path $RepoRoot 'docker\docker-compose.yml'
$PidFile = Join-Path $ScriptDir '.demo-pids.json'
$LogDir = Join-Path $ScriptDir 'logs'

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "  [OK] $Message" -ForegroundColor Green
}

function Write-WarnLine {
    param([string]$Message)
    Write-Host "  [WARN] $Message" -ForegroundColor Yellow
}

function Assert-CommandAvailable {
    param([string]$CommandName)
    if (-not (Get-Command $CommandName -ErrorAction SilentlyContinue)) {
        throw "Required command '$CommandName' was not found in PATH. Please install it and retry."
    }
}

function Test-PortListening {
    param(
        [string]$HostName = '127.0.0.1',
        [int]$Port
    )
    $client = $null
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect($HostName, $Port, $null, $null)
        $connected = $async.AsyncWaitHandle.WaitOne(250, $false)
        if ($connected -and $client.Connected) {
            $client.EndConnect($async)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        if ($null -ne $client) {
            $client.Dispose()
        }
    }
}

function Wait-PortListening {
    param(
        [string]$Name,
        [int]$Port,
        [int]$TimeoutSeconds = 30,
        [string]$HostName = '127.0.0.1'
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-PortListening -HostName $HostName -Port $Port) {
            Write-Ok "Service '$Name' is listening on ${HostName}:${Port}."
            return $true
        }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

function Get-EnvFileValue {
    param(
        [string]$EnvPath,
        [string]$Key,
        [string]$DefaultValue
    )
    if (-not (Test-Path $EnvPath)) {
        return $DefaultValue
    }
    $lines = Get-Content -Path $EnvPath -ErrorAction SilentlyContinue
    foreach ($line in $lines) {
        $trimmed = $line.Trim()
        if ($trimmed -eq '' -or $trimmed.StartsWith('#')) {
            continue
        }
        $prefix = "$Key="
        if ($trimmed.StartsWith($prefix)) {
            $raw = $trimmed.Substring($prefix.Length).Trim()
            if (($raw.StartsWith('"') -and $raw.EndsWith('"')) -or ($raw.StartsWith("'") -and $raw.EndsWith("'"))) {
                $raw = $raw.Substring(1, $raw.Length - 2)
            }
            if ($raw -ne '') {
                return $raw
            }
        }
    }
    return $DefaultValue
}

function Wait-DockerContainerHealthy {
    param(
        [string]$ContainerName,
        [int]$TimeoutSeconds = 90
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $status = (& docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $ContainerName 2>$null)
        if ($LASTEXITCODE -eq 0 -and $status -eq 'healthy') {
            Write-Ok "Container '$ContainerName' is healthy."
            return
        }
        Start-Sleep -Seconds 2
    }
    throw "Container '$ContainerName' did not become healthy within $TimeoutSeconds seconds."
}

function Start-TrackedProcess {
    param(
        [string]$Name,
        [string]$FilePath,
        [string]$ArgumentList,
        [string]$WorkingDirectory,
        [int]$Port = 0,
        [hashtable]$ExistingByName
    )

    if ($Port -gt 0 -and (Test-PortListening -Port $Port)) {
        Write-WarnLine "Service '$Name' skipped - port $Port is already listening."
        if ($ExistingByName.ContainsKey($Name)) {
            return $ExistingByName[$Name]
        }
        return [ordered]@{
            name       = $Name
            port       = $Port
            pid        = $null
            reused     = $true
            stdout_log = (Join-Path $LogDir "$Name.out.log")
            stderr_log = (Join-Path $LogDir "$Name.err.log")
        }
    }

    if ($Port -eq 0 -and $ExistingByName.ContainsKey($Name)) {
        $prevPid = $ExistingByName[$Name].pid
        if ($null -ne $prevPid -and (Get-Process -Id ([int]$prevPid) -ErrorAction SilentlyContinue)) {
            Write-WarnLine "Worker '$Name' is already running (PID $prevPid) - skipping duplicate launch."
            return $ExistingByName[$Name]
        }
    }

    $stdoutLog = Join-Path $LogDir "$Name.out.log"
    $stderrLog = Join-Path $LogDir "$Name.err.log"

    $proc = Start-Process `
        -FilePath $FilePath `
        -ArgumentList $ArgumentList `
        -WorkingDirectory $WorkingDirectory `
        -WindowStyle Hidden `
        -RedirectStandardOutput $stdoutLog `
        -RedirectStandardError $stderrLog `
        -PassThru

    Write-Ok "Started '$Name' (PID $($proc.Id))$(if ($Port -gt 0) { " on port $Port" } else { '' })."

    return [ordered]@{
        name       = $Name
        port       = $Port
        pid        = $proc.Id
        reused     = $false
        stdout_log = $stdoutLog
        stderr_log = $stderrLog
    }
}

function Save-PidState {
    param([array]$TrackedServices)
    $pidState = [ordered]@{
        started_at = (Get-Date).ToUniversalTime().ToString('o')
        repo_root  = $RepoRoot
        services   = $TrackedServices
    }
    $pidState | ConvertTo-Json -Depth 5 | Set-Content -Path $PidFile -Encoding UTF8
}

# 1. Pre-flight tool & environment checks
Write-Step "Checking prerequisites (Docker, PHP, pnpm)"
Assert-CommandAvailable 'docker'
Assert-CommandAvailable 'php'
Assert-CommandAvailable 'pnpm'

if (-not (Test-Path $LaravelRouter)) {
    throw "Laravel built-in router not found at '$LaravelRouter'. Run 'composer install' inside backend/ first."
}

$phpCmd = (Get-Command 'php').Source
$pnpmCmdObj = Get-Command 'pnpm.cmd' -ErrorAction SilentlyContinue
if ($null -eq $pnpmCmdObj) {
    $pnpmCmdObj = Get-Command 'pnpm'
}
$pnpmCmd = $pnpmCmdObj.Source

$BackendEnvPath = Join-Path $BackendDir '.env'
$BackendEnvExamplePath = Join-Path $BackendDir '.env.example'
if (-not (Test-Path $BackendEnvPath)) {
    Copy-Item -Path $BackendEnvExamplePath -Destination $BackendEnvPath
    Push-Location $BackendDir
    try {
        & $phpCmd artisan key:generate --force
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to generate APP_KEY in backend/.env."
        }
    } finally {
        Pop-Location
    }
    Write-Ok "Created backend/.env from .env.example and generated APP_KEY."
}

if (-not (Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}

# 2. Start Docker dev infrastructure & wait for healthy status
Write-Step "Starting Docker infrastructure (PostgreSQL 16, Redis 7, Gotenberg 8, Mailpit)"
& docker compose -f $ComposeFile up -d
if ($LASTEXITCODE -ne 0) {
    throw "docker compose up -d failed. Ensure Docker Desktop is running."
}

foreach ($container in @('accounting_postgres', 'accounting_redis', 'accounting_gotenberg', 'accounting_mailpit')) {
    Wait-DockerContainerHealthy -ContainerName $container -TimeoutSeconds 90
}

# 3. Migrate & Seed Database (using dedicated pgsql_migrator connection)
Write-Step "Preparing PostgreSQL database (migrations & demo seed)"
Push-Location $BackendDir
try {
    if ($FreshSeed) {
        Write-WarnLine "FreshSeed requested: rebuilding database schema and re-seeding demo data..."
        & $phpCmd artisan migrate:fresh --database=pgsql_migrator --force
        if ($LASTEXITCODE -ne 0) { throw "migrate:fresh failed." }

        & $phpCmd artisan cache:clear
        & $phpCmd artisan db:seed --force
        if ($LASTEXITCODE -ne 0) { throw "db:seed failed." }
        Write-Ok "Fresh migration and demo seed completed."
    } else {
        & $phpCmd artisan migrate --database=pgsql_migrator --force
        if ($LASTEXITCODE -ne 0) { throw "migrate failed." }

        $tenantCountRaw = (& docker exec accounting_postgres psql -U postgres -d accounting -tAc "SELECT COUNT(*) FROM tenants;" 2>$null)
        $tenantCount = 0
        if ($LASTEXITCODE -eq 0 -and [int]::TryParse(($tenantCountRaw | Out-String).Trim(), [ref]$tenantCount)) {
            if ($tenantCount -eq 0) {
                Write-WarnLine "Database has 0 tenants - running DatabaseSeeder automatically..."
                & $phpCmd artisan db:seed --force
                if ($LASTEXITCODE -ne 0) { throw "db:seed failed." }
                Write-Ok "Initial demo data seeded."
            } else {
                Write-Ok "Existing database detected ($tenantCount tenant(s)); preserving data (pass -FreshSeed to reset)."
            }
        } else {
            & $phpCmd artisan db:seed --force
            if ($LASTEXITCODE -ne 0) { throw "db:seed failed." }
            Write-Ok "Demo data seeded."
        }
    }
} finally {
    Pop-Location
}

# Load any existing PIDs so we can keep tracking reused workers cleanly
$existingByName = @{}
if (Test-Path $PidFile) {
    try {
        $prevState = Get-Content -Path $PidFile -Raw | ConvertFrom-Json
        if ($null -ne $prevState.services) {
            foreach ($svc in $prevState.services) {
                $existingByName[$svc.name] = [ordered]@{
                    name       = $svc.name
                    port       = $svc.port
                    pid        = $svc.pid
                    reused     = $true
                    stdout_log = $svc.stdout_log
                    stderr_log = $svc.stderr_log
                }
            }
        }
    } catch {
        # Ignore malformed legacy PID file
    }
}

# 4. Launch Backend & Frontend services in strict dependency order:
#    Reverb (8080, wait ready) -> API (8000 via direct `php -S`, wait ready) -> Queue Worker -> Frontend Apps
Write-Step "Launching Laravel Reverb WebSockets first (waiting for port 8080)"
$tracked = @()

$tracked += Start-TrackedProcess `
    -Name 'reverb' `
    -FilePath $phpCmd `
    -ArgumentList 'artisan reverb:start --host=127.0.0.1 --port=8080' `
    -WorkingDirectory $BackendDir `
    -Port 8080 `
    -ExistingByName $existingByName

Save-PidState -TrackedServices $tracked

if (-not (Wait-PortListening -Name 'reverb' -Port 8080 -TimeoutSeconds 25)) {
    throw "Laravel Reverb did not start listening on 127.0.0.1:8080 within 25s. Inspect scripts/logs/reverb.err.log."
}

Write-Step "Launching Laravel API (direct php -S preserving full Windows/Herd environment), Queue Worker, and Frontend Apps"

# Launch `php -S` directly instead of `php artisan serve` to bypass ServeCommand's case-sensitive
# $passthroughVariables env filtering on Windows (which drops mixed-case `SystemRoot` and `Path`
# and causes Herd's `php_curl.dll` to fail with `Unable to start curl module`).
$apiArgs = "-S 127.0.0.1:8000 `"$LaravelRouter`""
$tracked += Start-TrackedProcess `
    -Name 'api' `
    -FilePath $phpCmd `
    -ArgumentList $apiArgs `
    -WorkingDirectory $BackendPublicDir `
    -Port 8000 `
    -ExistingByName $existingByName

$tracked += Start-TrackedProcess `
    -Name 'queue' `
    -FilePath $phpCmd `
    -ArgumentList 'artisan queue:work redis --queue=mail,default --tries=3 --sleep=2' `
    -WorkingDirectory $BackendDir `
    -Port 0 `
    -ExistingByName $existingByName

# Clear stale Next.js production/dev `.next` cache before starting `dev:web`
# to prevent vendor-chunk mismatch errors (`Cannot find module './vendor-chunks/motion-dom@...'`).
$webNextCacheDir = Join-Path $FrontendDir 'apps\web\.next'
if (-not (Test-PortListening -Port 3000) -and (Test-Path $webNextCacheDir)) {
    Write-WarnLine "Cleaning stale Next.js cache at frontend/apps/web/.next before launching dev:web..."
    Remove-Item -Path $webNextCacheDir -Recurse -Force -ErrorAction SilentlyContinue
}

$tracked += Start-TrackedProcess `
    -Name 'web' `
    -FilePath $pnpmCmd `
    -ArgumentList 'dev:web' `
    -WorkingDirectory $FrontendDir `
    -Port 3000 `
    -ExistingByName $existingByName

$tracked += Start-TrackedProcess `
    -Name 'super-admin' `
    -FilePath $pnpmCmd `
    -ArgumentList 'dev:super-admin' `
    -WorkingDirectory $FrontendDir `
    -Port 5174 `
    -ExistingByName $existingByName

$tracked += Start-TrackedProcess `
    -Name 'tenant' `
    -FilePath $pnpmCmd `
    -ArgumentList 'dev:tenant' `
    -WorkingDirectory $FrontendDir `
    -Port 5175 `
    -ExistingByName $existingByName

$tracked += Start-TrackedProcess `
    -Name 'pos' `
    -FilePath $pnpmCmd `
    -ArgumentList 'dev:pos' `
    -WorkingDirectory $FrontendDir `
    -Port 5176 `
    -ExistingByName $existingByName

Save-PidState -TrackedServices $tracked
Write-Ok "Saved process tracking file to scripts/.demo-pids.json"

# 5. Wait for Backend Readiness Probe (/api/v1/health/ready -> 200 OK)
Write-Step "Waiting for Laravel API readiness (http://127.0.0.1:8000/api/v1/health/ready)"
$healthUrl = 'http://127.0.0.1:8000/api/v1/health/ready'
$healthReady = $false
$deadline = (Get-Date).AddSeconds(45)

while ((Get-Date) -lt $deadline) {
    try {
        $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 4
        if ($resp.StatusCode -eq 200) {
            $healthReady = $true
            break
        }
    } catch {
        # Keep polling until API finishes booting
    }
    Start-Sleep -Seconds 1
}

if (-not $healthReady) {
    throw "Backend readiness probe failed ($healthUrl did not return 200 OK within 45s). Inspect scripts/logs/api.out.log and scripts/logs/api.err.log."
}
Write-Ok "Backend readiness probe returned HTTP 200 OK (PostgreSQL accounting_app + Redis + Gotenberg + Storage healthy)."

# Wait briefly for Frontend Dev Servers so links are immediately clickable
foreach ($fe in @(
    @{ Name = 'web'; Port = 3000 },
    @{ Name = 'super-admin'; Port = 5174 },
    @{ Name = 'tenant'; Port = 5175 },
    @{ Name = 'pos'; Port = 5176 }
)) {
    if (-not (Wait-PortListening -Name $fe.Name -Port $fe.Port -TimeoutSeconds 25)) {
        Write-WarnLine "Frontend '$($fe.Name)' is still compiling on port $($fe.Port) - check scripts/logs/$($fe.Name).out.log if needed."
    }
}

# 6. Print clear URLs & Verified Demo Credentials Table
$saEmail = Get-EnvFileValue -EnvPath $BackendEnvPath -Key 'SEED_SUPER_ADMIN_EMAIL' -DefaultValue 'superadmin@accounting.local'
$saPassword = Get-EnvFileValue -EnvPath $BackendEnvPath -Key 'SEED_SUPER_ADMIN_PASSWORD' -DefaultValue 'ChangeMe123!'

Write-Host ""
Write-Host "================================================================================" -ForegroundColor Green
Write-Host "  ACCOUNTING SaaS & DUAL POS - LOCAL DEMO ENVIRONMENT READY" -ForegroundColor Green
Write-Host "================================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  [Service URLs]" -ForegroundColor Yellow
Write-Host "  1. Public Marketing Website (Next.js) : http://localhost:3000"
Write-Host "  2. Super Admin Portal                 : http://localhost:5174"
Write-Host "  3. Tenant Accounting Portal           : http://localhost:5175"
Write-Host "  4. Dual POS & KDS PWA (Offline-First) : http://localhost:5176"
Write-Host "  5. Central Laravel 12 API             : http://127.0.0.1:8000/api/v1/health/ready"
Write-Host "  6. Laravel Reverb WebSockets          : ws://127.0.0.1:8080"
Write-Host "  7. Redis Queue Worker (mail,default)  : Running (logs: scripts/logs/queue.out.log)"
Write-Host "  8. Mailpit Email Inbox (Local SMTP)   : http://localhost:8025"
Write-Host ""
Write-Host "  [Verified Demo Credentials (from DatabaseSeeder.php)]" -ForegroundColor Yellow
Write-Host "  +-------------------------+---------------+-----------------------------+--------------+-----+"
Write-Host "  | Portal / Role           | Tenant Slug   | Email                       | Password     | PIN |"
Write-Host "  +-------------------------+---------------+-----------------------------+--------------+-----+"
Write-Host ("  | {0,-23} | {1,-13} | {2,-27} | {3,-12} | {4,-3} |" -f 'Super Admin', '(central)', $saEmail, $saPassword, 'N/A')
Write-Host ("  | {0,-23} | {1,-13} | {2,-27} | {3,-12} | {4,-3} |" -f 'Ofoq Trading (Owner)', 'ofoq-trading', 'owner@ofoq.local', 'Password123!', '1234')
Write-Host ("  | {0,-23} | {1,-13} | {2,-27} | {3,-12} | {4,-3} |" -f 'Ofoq Trading (Account.)', 'ofoq-trading', 'accountant@ofoq.local', 'Password123!', 'N/A')
Write-Host ("  | {0,-23} | {1,-13} | {2,-27} | {3,-12} | {4,-3} |" -f 'Najd Cafe F&B (Owner)', 'najd-cafe', 'owner@najdcafe.local', 'Password123!', '1234')
Write-Host "  +-------------------------+---------------+-----------------------------+--------------+-----+"
Write-Host ""
Write-Host "  Logs directory : $LogDir"
Write-Host "  Stop all demo  : .\scripts\stop-demo.ps1"
Write-Host "  Stop + Docker  : .\scripts\stop-demo.ps1 -StopDocker"
Write-Host "================================================================================" -ForegroundColor Green

if ($OpenBrowser) {
    Write-Step "Opening main demo portals in your default browser"
    foreach ($url in @(
        'http://localhost:3000',
        'http://localhost:5174',
        'http://localhost:5175',
        'http://localhost:5176'
    )) {
        Start-Process $url
    }
}
