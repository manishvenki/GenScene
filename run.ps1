<#
.SYNOPSIS
    GenScene one-click local launcher (Windows PowerShell).
    Reads FRONTEND_PORT / BACKEND_PORT / AI_SERVICE_PORT from .env (defaults: 5175 / 5055 / 8055).
#>
param(
    [switch]$Rebuild,
    [switch]$NoBrowser,
    [switch]$KeepOccupied
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

Write-Host ""
Write-Host "==============================================" -ForegroundColor Magenta
Write-Host "   GenScene - From information to imagination" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Magenta
Write-Host ""

# 1. Refresh PATH from Machine + User so ffmpeg / ffprobe / node / python are always found
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")

# 2. Verify prerequisites
foreach ($cmd in @("node", "npm", "python", "ffmpeg", "ffprobe")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "[ERROR] Missing required command: $cmd" -ForegroundColor Red
        exit 1
    }
}
Write-Host "[OK] Prerequisites found (node, npm, python, ffmpeg, ffprobe)." -ForegroundColor Green

# 3. Verify .env exists & read configured ports
if (-not (Test-Path "$Root\.env")) {
    Write-Host "[ERROR] .env file not found. Copy .env.example to .env and configure your keys." -ForegroundColor Red
    exit 1
}

$EnvMap = @{}
Get-Content "$Root\.env" | ForEach-Object {
    if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') {
        $EnvMap[$Matches[1]] = $Matches[2].Trim()
    }
}

$FrontendPort = if ($EnvMap["FRONTEND_PORT"]) { [int]$EnvMap["FRONTEND_PORT"] } else { 5175 }
$BackendPort  = if ($EnvMap["BACKEND_PORT"])  { [int]$EnvMap["BACKEND_PORT"] }  elseif ($EnvMap["API_PORT"]) { [int]$EnvMap["API_PORT"] } else { 5055 }
$AiPort       = if ($EnvMap["AI_SERVICE_PORT"]) { [int]$EnvMap["AI_SERVICE_PORT"] } else { 8055 }

Write-Host "[INFO] Configured ports -> Frontend: $FrontendPort | Backend: $BackendPort | AI Service: $AiPort" -ForegroundColor Cyan

# 4. Ensure storage folders exist
foreach ($sub in @("uploads", "assets", "audio", "subtitles", "projects", "renders", "exports")) {
    New-Item -ItemType Directory -Force -Path "$Root\storage\$sub" | Out-Null
}

# 5. Check port availability (stop stale listeners or report clearly if -KeepOccupied)
foreach ($port in @($AiPort, $BackendPort, $FrontendPort)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($KeepOccupied) {
            Write-Host "[ERROR] Port $port is already in use by PID $($c.OwningProcess). Update .env or omit -KeepOccupied." -ForegroundColor Red
            exit 1
        }
        try {
            $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
            if ($proc) {
                Write-Host "[INFO] Stopping previous process on port $port ($($proc.ProcessName), PID $($proc.Id))..." -ForegroundColor Yellow
                Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }
}

# 6. Build backend if dist is missing or -Rebuild is passed
if ($Rebuild -or -not (Test-Path "$Root\backend\dist\index.js")) {
    Write-Host "[INFO] Building backend TypeScript..." -ForegroundColor Cyan
    npm --prefix "$Root\backend" run build
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

# 7. Launch all 3 services in dedicated labeled windows
Write-Host "[INFO] Starting FastAPI AI Service on http://127.0.0.1:$AiPort ..." -ForegroundColor Cyan
$aiCmd = "`$env:PYTHONUTF8 = '1'; `$env:PYTHONIOENCODING = 'utf-8'; `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); Set-Location '$Root'; python -m uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port $AiPort --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $aiCmd -WindowStyle Normal

Write-Host "[INFO] Starting Express Backend API on http://localhost:$BackendPort ..." -ForegroundColor Cyan
$apiCmd = "`$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); Set-Location '$Root\backend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $apiCmd -WindowStyle Normal

Write-Host "[INFO] Starting Vite Frontend on http://localhost:$FrontendPort ..." -ForegroundColor Cyan
$webCmd = "`$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); Set-Location '$Root\frontend'; npm run dev -- --port $FrontendPort"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $webCmd -WindowStyle Normal

# 8. Wait for services to respond
Write-Host "[INFO] Waiting for services to come online..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $aiOk = (Invoke-RestMethod -Uri "http://127.0.0.1:$AiPort/health" -TimeoutSec 2).status -eq "ok"
        $apiOk = (Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/api/health" -TimeoutSec 2).status -eq "ok"
        if ($aiOk -and $apiOk) {
            $ready = $true
            break
        }
    } catch {}
}

if ($ready) {
    Write-Host "[OK] GenScene is LIVE!" -ForegroundColor Green
} else {
    Write-Host "[WARN] Services are still starting up. Check the opened terminal windows if needed." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "  Frontend : http://localhost:$FrontendPort" -ForegroundColor White
Write-Host "  API      : http://localhost:$BackendPort/api/health" -ForegroundColor White
Write-Host "  AI Docs  : http://127.0.0.1:$AiPort/docs" -ForegroundColor White
Write-Host ""

if (-not $NoBrowser) {
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:$FrontendPort"
}
