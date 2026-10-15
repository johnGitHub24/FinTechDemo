# run-manual.ps1 - auto screenshots + feature tour + operation manual (HTML + Markdown)
# Not part of gradlew check (real ports required). Script: docs/manual/flows.mjs ; runner: docs/manual/build-manual.mjs
# Prereq: order :8081 + risk :8082 + account :8084 + Vite :5173 (e.g. .\開啟Demo.cmd)
#   Restart order-service first for seed data (H2 in-memory) if you want reproducible order IDs.
# Output: docs/manual/操作手冊.html, docs/manual/操作手冊.md, docs/manual/shots/*.png
# Usage:
#   .\docs\run-manual.ps1             # headless
#   .\docs\run-manual.ps1 -Headed     # watch the browser
#   .\docs\run-manual.ps1 -Open       # open the HTML manual afterwards
param(
    [string]$BaseUrl = 'http://localhost:5173',
    [switch]$Headed,
    [switch]$Open,
    [switch]$InstallDeps
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
Set-Location $projectRoot
$uiSmokeDir = Join-Path $PSScriptRoot 'ui-smoke'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js required (node -v).' }

function Test-Up([string]$url) {
    try { return (Invoke-WebRequest -Uri $url -TimeoutSec 5 -UseBasicParsing).StatusCode -eq 200 } catch { return $false }
}

$required = [ordered]@{
    'order-service :8081'   = 'http://localhost:8081/actuator/health'
    'risk-service :8082'    = 'http://localhost:8082/actuator/health'
    'account-service :8084' = 'http://localhost:8084/actuator/health'
    'frontend :5173'        = ('{0}/code-trace.json' -f $BaseUrl.TrimEnd('/'))
}
$down = @($required.Keys | Where-Object { -not (Test-Up $required[$_]) })
if ($down.Count) {
    throw "not UP: $($down -join ', ')  (run .\開啟Demo.cmd or .\demo\doctor-demo.ps1 -Fix)"
}

$localPuppeteer = Join-Path $uiSmokeDir 'node_modules\puppeteer'
if ($InstallDeps -or -not (Test-Path $localPuppeteer)) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm required.' }
    Write-Host 'Installing puppeteer in docs/ui-smoke (one-time)...' -ForegroundColor Yellow
    $prevNodeOpts = $env:NODE_OPTIONS
    if (-not $env:NODE_OPTIONS) { $env:NODE_OPTIONS = '--use-system-ca' }
    Push-Location $uiSmokeDir
    try {
        npm install --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
    } finally {
        Pop-Location
        if ($null -eq $prevNodeOpts) { Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue } else { $env:NODE_OPTIONS = $prevNodeOpts }
    }
}

$mode = if ($Headed) { 'headed' } else { 'headless' }
Write-Host "Operation manual ($mode) -> $BaseUrl" -ForegroundColor Cyan
$nodeArgs = @((Join-Path $PSScriptRoot 'manual\build-manual.mjs'), "--baseUrl=$BaseUrl")
if ($Headed) { $nodeArgs += '--headed' }
& node @nodeArgs
if ($LASTEXITCODE -ne 0) {
    Write-Host 'FAILED - see docs\manual\shots\_fail-*.png' -ForegroundColor Red
    exit $LASTEXITCODE
}

# PowerShell 5 reads BOM-less UTF-8 as ANSI: build the Chinese file name from code points instead of a literal
$manualName = [string]::new([char[]](0x64CD, 0x4F5C, 0x624B, 0x518A)) + '.html'
$html = Join-Path $PSScriptRoot ('manual\' + $manualName)
Write-Host ''
Write-Host "[OK] manual: $html" -ForegroundColor Green
if ($Open) { Start-Process $html }
