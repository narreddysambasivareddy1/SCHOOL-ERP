# Shared helpers for the Windows server scripts. Dot-source this file; do not run it.
$script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:ConfigDir = 'C:\school-erp-config'
$script:EnvFile = Join-Path $script:ConfigDir 'server.env'
$script:InstallDir = 'C:\school-erp'
$script:TaskName = 'SchoolERP-Api'

function Read-EnvFile([string]$Path) {
    $h = @{}
    foreach ($line in Get-Content -LiteralPath $Path) {
        $l = $line.Trim()
        if ($l -eq '' -or $l.StartsWith('#')) { continue }
        $i = $l.IndexOf('=')
        if ($i -gt 0) { $h[$l.Substring(0, $i).Trim()] = $l.Substring($i + 1).Trim() }
    }
    return $h
}

function Get-Cfg($Map, [string]$Key, [string]$Default = '') {
    if ($Map.ContainsKey($Key) -and $Map[$Key] -ne '') { return $Map[$Key] }
    return $Default
}

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Assert-Admin {
    if (-not (Test-Admin)) { throw 'Run this script in an Administrator PowerShell (right-click PowerShell, Run as administrator).' }
}

function Find-Psql {
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $hit = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'bin\psql.exe' } | Where-Object { Test-Path $_ } | Select-Object -First 1
    return $hit
}

function Get-ToolMajor([string]$Command, [string]$VersionArg = '--version') {
    $c = Get-Command $Command -ErrorAction SilentlyContinue
    if (-not $c) { return $null }
    $text = (& $Command $VersionArg 2>&1 | Select-Object -First 1) -as [string]
    $m = [regex]::Match($text, '(\d+)\.\d+')
    if ($m.Success) { return [int]$m.Groups[1].Value }
    return 0
}
