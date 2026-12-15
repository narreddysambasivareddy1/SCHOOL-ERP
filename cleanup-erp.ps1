param(
    [string]$RootPath = "C:\SCHOOL-ERP",
    [switch]$Delete
)

$targetNames = @(".angular", "node_modules", "dist", "bin", "obj")

if (-not (Test-Path -Path $RootPath)) {
    Write-Error "Root path not found: $RootPath"
    exit 1
}

$foundDirs = Get-ChildItem -Path $RootPath -Directory -Force -Recurse -ErrorAction SilentlyContinue | Where-Object {
    $targetNames -contains $_.Name -and
    ($_.FullName -notmatch "\\(node_modules|\.angular|dist|bin|obj)\\")
}

if (-not $foundDirs) {
    Write-Host "No target build/cache/dependency folders found under $RootPath." -ForegroundColor Yellow
    exit 0
}

$totalBytes = 0

$report = foreach ($dir in $foundDirs) {
    $bytes = (Get-ChildItem -Path $dir.FullName -File -Recurse -Force -ErrorAction SilentlyContinue |
        Measure-Object -Property Length -Sum).Sum
    if (-not $bytes) { $bytes = 0 }
    $totalBytes += $bytes

    [PSCustomObject]@{
        Folder = $dir.FullName
        Type   = $dir.Name
        SizeMB = [math]::Round($bytes / 1MB, 2)
        SizeGB = [math]::Round($bytes / 1GB, 2)
    }
}

$report | Sort-Object SizeMB -Descending | Format-Table -AutoSize

Write-Host ("Total reclaimable space: {0} MB ({1} GB)" -f `
    [math]::Round($totalBytes / 1MB, 2), `
    [math]::Round($totalBytes / 1GB, 2)) -ForegroundColor Cyan

if ($Delete) {
    Write-Host "`nDeleting identified folders..." -ForegroundColor Yellow
    foreach ($item in $report) {
        try {
            Remove-Item -Path $item.Folder -Recurse -Force -ErrorAction Stop
            Write-Host "Deleted: $($item.Folder)" -ForegroundColor Green
        }
        catch {
            Write-Warning "Failed to delete $($item.Folder) (file may be in use): $($_.Exception.Message)"
        }
    }
}
else {
    Write-Host "`nDry run only. To delete these folders, run:" -ForegroundColor DarkGray
    Write-Host "  .\cleanup-erp.ps1 -Delete" -ForegroundColor DarkGray
}
