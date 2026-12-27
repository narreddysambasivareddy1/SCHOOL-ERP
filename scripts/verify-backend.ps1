# Builds the backend and runs the unit tests. Uses no real data: the unit tests run on an in-memory database.
# Run from the repository root:  powershell -ExecutionPolicy Bypass -File scripts\verify-backend.ps1
# The log is written to test-results\ (ignored by git).
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path test-results | Out-Null
$log = "test-results\backend-verify-$(Get-Date -Format 'yyyyMMdd-HHmmss').log"

if (Get-Command dotnet -ErrorAction SilentlyContinue) {
    dotnet test backend/tests/SchoolERP.Tests.Unit -c Release 2>&1 | Tee-Object -FilePath $log
} elseif (Get-Command docker -ErrorAction SilentlyContinue) {
    docker run --rm -v "${PWD}:/src" -w /src mcr.microsoft.com/dotnet/sdk:10.0 `
        dotnet test backend/tests/SchoolERP.Tests.Unit -c Release 2>&1 | Tee-Object -FilePath $log
} else {
    Write-Host 'Neither dotnet nor docker was found.'; exit 1
}
Write-Host "Log saved to $log"
