<#
  Builds the API, the ERP web app and the sales site into C:\school-erp, and (re)creates the IIS sales site.
  Normally called by update.ps1. Run in an Administrator PowerShell.
#>
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\shared.ps1"
Assert-Admin
if (-not (Test-Path $EnvFile)) { throw "Missing $EnvFile. Run setup.ps1 first." }
$cfg = Read-EnvFile $EnvFile
$hostName = Get-Cfg $cfg 'SERVER_HOST'
$httpPort = Get-Cfg $cfg 'HTTP_PORT' '8380'
$salesPort = Get-Cfg $cfg 'SALES_SITE_PORT' '8300'

function Invoke-Step([string]$Label, [scriptblock]$Block) {
    Write-Host $Label
    & $Block
    if ($LASTEXITCODE -ne 0) { throw "$Label failed (exit code $LASTEXITCODE)." }
}

Invoke-Step '1/4  Publishing the API...' {
    dotnet publish "$RepoRoot\backend\src\SchoolERP.API\SchoolERP.API.csproj" -c Release -o "$InstallDir\api" --nologo -v minimal
}

Push-Location "$RepoRoot\frontend"
try {
    Invoke-Step '2/4  Installing web packages and building the ERP web app (takes a few minutes)...' {
        npm ci --no-audit --no-fund
        if ($LASTEXITCODE -eq 0) { npm run build:prod }
    }
}
finally { Pop-Location }
robocopy "$RepoRoot\frontend\dist\school-erp\browser" "$InstallDir\web" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'Copying the web app failed.' }
$global:LASTEXITCODE = 0

Write-Host '3/4  Publishing the sales site...'
robocopy "$RepoRoot\sales-site\public" "$InstallDir\sales" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'Copying the sales site failed.' }
$global:LASTEXITCODE = 0
$js = @"
window.SALES_CONFIG = {
  apiBase: "http://${hostName}:${httpPort}",
  appUrl: "http://${hostName}:${httpPort}",
  contactEmail: "$(Get-Cfg $cfg 'CONTACT_EMAIL')",
  contactPhone: "$(Get-Cfg $cfg 'CONTACT_PHONE')",
  contactNote: "Available worldwide, cloud hosted"
};
"@
Set-Content -LiteralPath "$InstallDir\sales\config.js" -Value $js -Encoding UTF8

Write-Host '4/4  Setting up the IIS sales site...'
Import-Module WebAdministration
$siteName = 'SchoolERP-Sales'
if (-not (Get-Website -Name $siteName -ErrorAction SilentlyContinue)) {
    New-Website -Name $siteName -Port ([int]$salesPort) -PhysicalPath "$InstallDir\sales" -Force | Out-Null
} else {
    Set-ItemProperty "IIS:\Sites\$siteName" -Name physicalPath -Value "$InstallDir\sales"
}
if ((Get-Website -Name $siteName).State -ne 'Started') { Start-Website -Name $siteName }

Write-Host 'Build finished.' -ForegroundColor Green
