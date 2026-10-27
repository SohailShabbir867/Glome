# ==============================================================================
# GLOME Local Dev Initializer (Windows PowerShell)
# LEAD-003 / INF-002
# ==============================================================================
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
Set-Location $rootDir

Write-Host "[GLOME] Starting local environment initialization..." -ForegroundColor Cyan

# 1. Run Node.js environment initializer
node scripts/init-env.js

Write-Host "[GLOME] Finished local environment check." -ForegroundColor Green
