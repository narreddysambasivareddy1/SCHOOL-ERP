<#
  Controls the API:   .\scripts\windows\api-ctl.ps1 install | start | stop | restart | status
  The API runs as the scheduled task SchoolERP-Api (starts with the server, restarts if it stops).
#>
param([Parameter(Mandatory = $true)][ValidateSet('install', 'start', 'stop', 'restart', 'status')][string]$Action)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\lib.ps1"
Assert-Admin
$cfg = Read-EnvFile $EnvFile
$port = Get-Cfg $cfg 'HTTP_PORT' '8380'

function Stop-Api {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -Filter "Name='dotnet.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*SchoolERP.API.dll*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

function Wait-Healthy {
    Write-Host 'Waiting for the API to answer (up to 90 seconds)...'
    for ($i = 0; $i -lt 45; $i++) {
        try {
            $r = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$port/health" -TimeoutSec 3
            if ($r.StatusCode -eq 200) { Write-Host "API is healthy: http://localhost:$port" -ForegroundColor Green; return }
        } catch { }
        Start-Sleep -Seconds 2
    }
    Write-Host "The API did not answer. Look at the end of $InstallDir\logs\api.log" -ForegroundColor Red
}

switch ($Action) {
    'install' {
        $arg = "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\run-api.ps1`""
        $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg
        $trg = New-ScheduledTaskTrigger -AtStartup
        $prn = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
        $set = New-ScheduledTaskSettingsSet -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -StartWhenAvailable
        Register-ScheduledTask -TaskName $TaskName -Action $act -Trigger $trg -Principal $prn -Settings $set -Force | Out-Null
        Write-Host "Task $TaskName installed."
    }
    'start' { Start-ScheduledTask -TaskName $TaskName; Wait-Healthy }
    'stop' { Stop-Api; Write-Host 'API stopped.' }
    'restart' { Stop-Api; Start-Sleep -Seconds 2; Start-ScheduledTask -TaskName $TaskName; Wait-Healthy }
    'status' {
        $t = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        if (-not $t) { Write-Host 'Not installed. Run: api-ctl.ps1 install'; return }
        Write-Host "Task state: $($t.State)"
        try { $r = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$port/health" -TimeoutSec 5; Write-Host "Health: HTTP $($r.StatusCode)" } catch { Write-Host 'Health: no answer' }
    }
}
