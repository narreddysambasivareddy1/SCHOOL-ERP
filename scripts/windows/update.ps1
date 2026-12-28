<#
  Gets the latest code from GitHub, rebuilds, restarts. Use after every change.
    .\scripts\windows\update.ps1          normal update (git pull, build, restart)
    .\scripts\windows\update.ps1 -First   first deployment (also installs the start-up task)
    .\scripts\windows\update.ps1 -NoPull  rebuild what is on disk without git pull
  It never edits your settings file, never deletes the database and never pushes anything.
#>
param([switch]$First, [switch]$NoPull)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\shared.ps1"
Assert-Admin
Set-Location $RepoRoot
if (-not $NoPull) {
    Write-Host 'Getting the latest code...'
    git pull --ff-only
    if ($LASTEXITCODE -ne 0) { throw 'git pull failed. Fix that first (for example uncommitted changes on the server).' }
}
& "$PSScriptRoot\api-ctl.ps1" stop
& "$PSScriptRoot\build.ps1"
if ($First) { & "$PSScriptRoot\api-ctl.ps1" install }
& "$PSScriptRoot\api-ctl.ps1" start
$cfg = Read-EnvFile $EnvFile
$h = Get-Cfg $cfg 'SERVER_HOST'
Write-Host ''
Write-Host "Sales site:        http://${h}:$(Get-Cfg $cfg 'SALES_SITE_PORT' '8300')"
Write-Host "ERP sign-in:       http://${h}:$(Get-Cfg $cfg 'HTTP_PORT' '8380')/login"
Write-Host "Platform console:  http://${h}:$(Get-Cfg $cfg 'HTTP_PORT' '8380')/platform/login"
