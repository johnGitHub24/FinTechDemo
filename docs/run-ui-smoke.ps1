# run-ui-smoke.ps1 - hover call-chain UI Smoke (TRACE-002 Node spec + TRACE-003 headless browser)
# Not part of gradlew check (real ports required).
# Prereq: order-service :8081 + Vite :5173 running
#   e.g. .\開啟Demo.cmd, or: .\gradlew.bat :order-service:bootRun  +  cd frontend; npm run dev
# Usage:
#   .\docs\run-ui-smoke.ps1                 # headless against http://localhost:5173
#   .\docs\run-ui-smoke.ps1 -Headed         # visible browser
#   .\docs\run-ui-smoke.ps1 -InstallDeps    # npm install in docs/ui-smoke first
#   .\docs\run-ui-smoke.ps1 -Shots docs\ui-smoke\.shots   # save tooltip screenshots
param(
    [string]$BaseUrl = 'http://localhost:5173',
    [string]$OrderHealthUrl = 'http://localhost:8081/actuator/health',
    [string]$Shots = '',
    [switch]$InstallDeps,
    [switch]$Headed
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
Set-Location $projectRoot
$uiSmokeDir = Join-Path $PSScriptRoot 'ui-smoke'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js required (node -v).'
}

# TRACE-002: pure Node spec, no server needed - fail fast before the browser
Write-Host 'TRACE-002 code-trace.json vs .vue (Node)...' -ForegroundColor Cyan
& node (Join-Path $projectRoot 'frontend\src\demo\codeTrace.spec.mjs')
if ($LASTEXITCODE -ne 0) { throw 'TRACE-002 failed' }

function Test-Up([string]$url) {
    try {
        $r = Invoke-WebRequest -Uri $url -TimeoutSec 5 -UseBasicParsing
        return $r.StatusCode -eq 200
    } catch { return $false }
}

if (-not (Test-Up $OrderHealthUrl)) {
    throw "order-service not UP: $OrderHealthUrl  (run .\開啟Demo.cmd or .\gradlew.bat :order-service:bootRun)"
}
$traceUrl = '{0}/code-trace.json' -f $BaseUrl.TrimEnd('/')
if (-not (Test-Up $traceUrl)) {
    throw "frontend not serving $traceUrl  (cd frontend; npm run dev)"
}

$localPuppeteer = Join-Path $uiSmokeDir 'node_modules\puppeteer'
if ($InstallDeps -or -not (Test-Path $localPuppeteer)) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm required for UI Smoke.' }
    Write-Host 'Installing puppeteer in docs/ui-smoke (one-time)...' -ForegroundColor Yellow
    $prevNodeOpts = $env:NODE_OPTIONS
    if (-not $env:NODE_OPTIONS) { $env:NODE_OPTIONS = '--use-system-ca' }
    Push-Location $uiSmokeDir
    try {
        npm install --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
    } finally {
        Pop-Location
        if ($null -eq $prevNodeOpts) { Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue }
        else { $env:NODE_OPTIONS = $prevNodeOpts }
    }
}

$mode = if ($Headed) { 'headed' } else { 'headless' }
Write-Host "TRACE-003 hover UI smoke ($mode) -> $BaseUrl" -ForegroundColor Cyan
$nodeArgs = @((Join-Path $uiSmokeDir 'run-headless.mjs'), "--baseUrl=$BaseUrl")
if ($Headed) { $nodeArgs += '--headed' }
if ($Shots) { $nodeArgs += "--shots=$((New-Item -ItemType Directory -Force -Path $Shots).FullName)" }
Push-Location $uiSmokeDir
try {
    & node @nodeArgs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}

Write-Host ''
Write-Host '[OK] hover UI Smoke passed (TRACE-002 + TRACE-003)' -ForegroundColor Green
