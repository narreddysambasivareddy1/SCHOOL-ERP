<#
  Starts the API with the settings from C:\school-erp-config\server.env. The scheduled task SchoolERP-Api runs this
  at start-up. You can also run it by hand to watch the log on screen. It never prints a secret.
#>
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\shared.ps1"
$cfg = Read-EnvFile $EnvFile
function V([string]$k, [string]$d = '') { Get-Cfg $cfg $k $d }
$hostName = V 'SERVER_HOST'
$httpPort = V 'HTTP_PORT' '8380'
$salesPort = V 'SALES_SITE_PORT' '8300'

$map = [ordered]@{
    'ASPNETCORE_ENVIRONMENT'                   = 'Production'
    'ASPNETCORE_URLS'                          = "http://0.0.0.0:$httpPort"
    'ConnectionStrings__Default'               = "Host=localhost;Port=$(V 'POSTGRES_PORT' '5432');Database=$(V 'POSTGRES_DB' 'schoolerp');Username=$(V 'POSTGRES_USER' 'schoolerp');Password=$(V 'POSTGRES_PASSWORD')"
    'Jwt__Secret'                              = V 'JWT_SECRET'
    'Jwt__Issuer'                              = V 'JWT_ISSUER' 'schoolerp'
    'Jwt__Audience'                            = V 'JWT_AUDIENCE' 'schoolerp-clients'
    'Jwt__ExpiryMinutes'                       = V 'JWT_EXPIRY_MINUTES' '60'
    'Integrations__Mode'                       = V 'INTEGRATIONS_MODE' 'Sandbox'
    'Storage__Root'                            = "$InstallDir\private-uploads"
    'Maintenance__AllowReset'                  = V 'ALLOW_DATA_RESET' 'false'
    'Maintenance__BackupDir'                   = "$InstallDir\backups"
    'Hosting__WebRoot'                         = "$InstallDir\web"
    'SEED_SAMPLE_SCHOOL'                       = V 'SEED_SAMPLE_SCHOOL' 'false'
    'AllowedOrigins__0'                        = "http://${hostName}:$salesPort"
    'AllowedOrigins__1'                        = "http://${hostName}:$httpPort"
    'Notifications__DemoMode'                  = V 'NOTIFICATIONS_DEMO_MODE' 'false'
    'Notifications__RealSend'                  = V 'NOTIFICATIONS_REAL_SEND' 'false'
    'Notifications__OwnerPhone'                = V 'NOTIFICATIONS_OWNER_PHONE'
    'Notifications__OwnerEmail'                = V 'NOTIFICATIONS_OWNER_EMAIL'
    'Notifications__Email__Host'               = V 'NOTIFICATIONS_EMAIL_HOST'
    'Notifications__Email__Port'               = V 'NOTIFICATIONS_EMAIL_PORT' '587'
    'Notifications__Email__Security'           = V 'NOTIFICATIONS_EMAIL_SECURITY' 'StartTls'
    'Notifications__Email__Username'           = V 'NOTIFICATIONS_EMAIL_USERNAME'
    'Notifications__Email__Password'           = V 'NOTIFICATIONS_EMAIL_PASSWORD'
    'Notifications__Email__FromAddress'        = V 'NOTIFICATIONS_EMAIL_FROM'
    'Notifications__Email__FromName'           = V 'NOTIFICATIONS_EMAIL_FROM_NAME' 'School ERP'
    'Notifications__WhatsApp__AccessToken'     = V 'WHATSAPP_ACCESS_TOKEN'
    'Notifications__WhatsApp__PhoneNumberId'   = V 'WHATSAPP_PHONE_NUMBER_ID'
}
foreach ($k in $map.Keys) { [Environment]::SetEnvironmentVariable($k, [string]$map[$k], 'Process') }

New-Item -ItemType Directory -Force -Path "$InstallDir\logs" | Out-Null
$log = Join-Path "$InstallDir\logs" 'api.log'
if ((Test-Path $log) -and ((Get-Item $log).Length -gt 20MB)) { Move-Item $log "$log.old" -Force }
Set-Location "$InstallDir\api"
"[$(Get-Date -Format s)] Starting School ERP API on port $httpPort" | Out-File -FilePath $log -Append -Encoding utf8
& dotnet .\SchoolERP.API.dll *>> $log
