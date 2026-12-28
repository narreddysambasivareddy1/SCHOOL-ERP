<#
  One-time setup of a Windows server (no Docker): checks the tools, creates the database, turns on IIS,
  opens the firewall ports. It never edits an existing database, never prints a secret and never pushes code.
  Run in an Administrator PowerShell:   .\scripts\windows\setup.ps1
#>
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\shared.ps1"
Assert-Admin

Write-Host '1/5  Checking the tools you must install first...'
$missing = @()
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { $missing += 'Git for Windows:  https://git-scm.com/download/win' }
$dn = Get-ToolMajor 'dotnet'
if ($null -eq $dn -or $dn -lt 10) { $missing += '.NET 10 SDK:  https://dotnet.microsoft.com/download/dotnet/10.0  (choose SDK, x64)' }
$nd = Get-ToolMajor 'node'
if ($null -eq $nd -or $nd -lt 22) { $missing += 'Node.js 22 LTS:  https://nodejs.org/en/download' }
$psql = Find-Psql
if (-not $psql) { $missing += 'PostgreSQL 16:  https://www.enterprisedb.com/downloads/postgres-postgresql-downloads  (remember the postgres password you choose)' }
if ($missing.Count -gt 0) {
    Write-Host ''
    Write-Host 'Install these, then open a NEW Administrator PowerShell and run this script again:' -ForegroundColor Yellow
    $missing | ForEach-Object { Write-Host "  - $_" }
    exit 1
}
Write-Host '     Git, .NET, Node and PostgreSQL found.'

Write-Host '2/5  Checking your settings file...'
if (-not (Test-Path $EnvFile)) {
    New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null
    Copy-Item (Join-Path $PSScriptRoot 'server.env.example') $EnvFile
    Write-Host "     Created $EnvFile from the template." -ForegroundColor Yellow
    Write-Host '     Open it in Notepad, fill SERVER_HOST, POSTGRES_PASSWORD and JWT_SECRET yourself, save, then run this script again.' -ForegroundColor Yellow
    exit 1
}
$cfg = Read-EnvFile $EnvFile
$problems = @()
if ((Get-Cfg $cfg 'SERVER_HOST') -eq '') { $problems += 'SERVER_HOST is empty' }
if ((Get-Cfg $cfg 'POSTGRES_PASSWORD') -eq '') { $problems += 'POSTGRES_PASSWORD is empty' }
if ((Get-Cfg $cfg 'POSTGRES_PASSWORD') -match "[;']") { $problems += "POSTGRES_PASSWORD must not contain ; or '" }
if ((Get-Cfg $cfg 'JWT_SECRET').Length -lt 32) { $problems += 'JWT_SECRET must be at least 32 characters' }
if ($problems.Count -gt 0) { $problems | ForEach-Object { Write-Host "     - $_" -ForegroundColor Red }; exit 1 }
# Only administrators and the system may read the settings file.
icacls $ConfigDir /inheritance:r /grant:r 'Administrators:(OI)(CI)F' 'SYSTEM:(OI)(CI)F' | Out-Null
Write-Host '     Settings look complete (values not shown).'

Write-Host '3/5  Creating the database if it does not exist...'
$db = Get-Cfg $cfg 'POSTGRES_DB' 'schoolerp'
$user = Get-Cfg $cfg 'POSTGRES_USER' 'schoolerp'
$port = Get-Cfg $cfg 'POSTGRES_PORT' '5432'
$secure = Read-Host 'Password of the PostgreSQL "postgres" administrator (typed here, never saved)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
$sql = Join-Path $env:TEMP ('schoolerp-setup-' + [guid]::NewGuid().ToString('N') + '.sql')
try {
    $roleExists = (& $psql -h localhost -p $port -U postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='$user'") -join ''
    $dbExists = (& $psql -h localhost -p $port -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'") -join ''
    if ($LASTEXITCODE -ne 0) { throw 'Could not connect to PostgreSQL. Check that it is running and that the postgres password is right.' }
    $lines = @()
    if ($roleExists.Trim() -ne '1') { $lines += "CREATE ROLE $user LOGIN PASSWORD '$(Get-Cfg $cfg 'POSTGRES_PASSWORD')';" } else { Write-Host "     Role $user already exists. Its password is left unchanged." }
    if ($dbExists.Trim() -ne '1') { $lines += "CREATE DATABASE $db OWNER $user;" } else { Write-Host "     Database $db already exists. It is left untouched." }
    if ($lines.Count -gt 0) {
        Set-Content -LiteralPath $sql -Value $lines -Encoding ASCII
        & $psql -h localhost -p $port -U postgres -v ON_ERROR_STOP=1 -q -f $sql
        if ($LASTEXITCODE -ne 0) { throw 'Creating the database failed.' }
        Write-Host '     Database ready.'
    }
}
finally {
    Remove-Item -LiteralPath $sql -ErrorAction SilentlyContinue
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

Write-Host '4/5  Turning on IIS (for the sales site)...'
if (Get-Command Install-WindowsFeature -ErrorAction SilentlyContinue) {
    Install-WindowsFeature Web-Server, Web-Static-Content, Web-Default-Doc, Web-Mgmt-Console, Web-Scripting-Tools | Out-Null
} else {
    Enable-WindowsOptionalFeature -Online -All -NoRestart -FeatureName IIS-WebServerRole, IIS-WebServer, IIS-StaticContent, IIS-DefaultDocument, IIS-ManagementConsole, IIS-ManagementScriptingTools | Out-Null
}

Write-Host '5/5  Opening Windows Firewall ports...'
foreach ($p in @((Get-Cfg $cfg 'HTTP_PORT' '8380'), (Get-Cfg $cfg 'SALES_SITE_PORT' '8300'))) {
    $name = "School ERP $p"
    if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName $name -Direction Inbound -Protocol TCP -LocalPort $p -Action Allow | Out-Null
    }
}
New-Item -ItemType Directory -Force -Path $InstallDir, "$InstallDir\private-uploads", "$InstallDir\backups", "$InstallDir\logs" | Out-Null

Write-Host ''
Write-Host 'Setup finished. Next:  .\scripts\windows\update.ps1 -First' -ForegroundColor Green
Write-Host 'Remember to open ports 8300 and 8380 in the AWS security group too (keep 5432 closed).'
