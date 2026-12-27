<#
  One command: rebuild, wait until the API answers, run the browser tests.
  Screenshots land in e2e\screens so they can be reviewed afterwards.

  Usage (PowerShell, from the repository root):
    .\scripts\verify-ui.ps1               # rebuild api + frontend, then test
    .\scripts\verify-ui.ps1 -SkipBuild    # test only
  The demo password is asked for at the prompt and is never written to a file.
#>
param(
  [switch]$SkipBuild,
  [string]$BaseUrl = 'http://localhost:8380',
  [string]$SchoolCode = 'bright-future'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $SkipBuild) {
  Write-Host '== Rebuilding api and frontend ==' -ForegroundColor Cyan
  docker compose up -d --build api frontend
  if ($LASTEXITCODE -ne 0) { throw 'docker compose build failed' }
}

Write-Host '== Waiting for the API ==' -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/api/tenants/resolve/$SchoolCode" -TimeoutSec 5
    if ($r.StatusCode -eq 200) { $ready = $true; break }
  } catch { }
  Start-Sleep -Seconds 3
}
if (-not $ready) { throw "The API did not answer at $BaseUrl within two minutes. Check: docker compose logs api --tail 60" }
Write-Host 'API is up.' -ForegroundColor Green

$secure = Read-Host 'Demo password for the test accounts' -AsSecureString
$env:E2E_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
$env:E2E_BASE_URL = $BaseUrl
$env:E2E_SCHOOL_CODE = $SchoolCode

Set-Location (Join-Path $root 'e2e')
if (-not (Test-Path 'node_modules')) { npm install; npx playwright install chromium }

Write-Host '== Running tests ==' -ForegroundColor Cyan
npx playwright test
$code = $LASTEXITCODE
Remove-Item Env:\E2E_PASSWORD -ErrorAction SilentlyContinue

Write-Host ''
if ($code -eq 0) { Write-Host 'All tests passed. Screenshots are in e2e\screens.' -ForegroundColor Green }
else { Write-Host 'Some tests failed. Details: npx playwright show-report (inside e2e).' -ForegroundColor Yellow }
exit $code
