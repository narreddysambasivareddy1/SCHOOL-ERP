# Takes a PostgreSQL custom-format backup and pushes that file to the current GitHub branch.
# Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File C:\SCHOOL-ERP\scripts\Backup-And-Push-Database.ps1
#
# The dump contains school records. The remote repository must stay private.

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Import-DotEnv {
    param([string]$Path)
    if (-not (Test-Path $Path)) { return }
    foreach ($line in Get-Content $Path) {
        $trimmed = $line.Trim()
        if ($trimmed.Length -eq 0 -or $trimmed.StartsWith('#')) { continue }
        $eq = $trimmed.IndexOf('=')
        if ($eq -lt 1) { continue }
        $name = $trimmed.Substring(0, $eq).Trim()
        $value = $trimmed.Substring($eq + 1).Trim().Trim('"').Trim("'")
        if (-not (Test-Path "Env:$name")) {
            Set-Item -Path "Env:$name" -Value $value
        }
    }
}

Import-DotEnv (Join-Path $repoRoot '.env')

$dbName = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { 'schoolerp' }
$dbUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { 'schoolerp' }
if (-not $env:POSTGRES_PASSWORD) {
    throw 'POSTGRES_PASSWORD is missing. Set it in .env and run this script again.'
}

$backupDir = Join-Path $repoRoot 'backups'
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$backupName = 'schoolerp-backup.dump'
$backupPath = Join-Path $backupDir $backupName
$remotePath = '/tmp/schoolerp-backup.dump'

Write-Host 'Creating database backup from the db service...'
docker compose exec -T db pg_dump -U $dbUser -d $dbName -F c -f $remotePath
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed. Start the database with docker compose up -d db and try again.' }

docker compose cp "db:${remotePath}" $backupPath
if ($LASTEXITCODE -ne 0) { throw 'Could not copy the backup out of the database container.' }
docker compose exec -T db rm -f $remotePath | Out-Null

if (-not (Test-Path $backupPath) -or (Get-Item $backupPath).Length -eq 0) {
    throw 'The backup file is missing or empty. Nothing was committed.'
}

git add -f -- backups/$backupName
$staged = git diff --cached --name-only
if (-not $staged) {
    Write-Host 'Backup matches the copy already on this branch. Nothing to push.'
    exit 0
}

$when = Get-Date -Format 'yyyy-MM-dd HH:mm'
git commit -m "backup: PostgreSQL dump $when"
if ($LASTEXITCODE -ne 0) { throw 'git commit failed.' }

git push -u origin HEAD
if ($LASTEXITCODE -ne 0) { throw 'git push failed. The backup commit is local only.' }

Write-Host "Pushed $backupName on branch $(git branch --show-current)."
