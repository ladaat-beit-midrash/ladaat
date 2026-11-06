# runs one SQL file on the ladaat database, using the access key saved in site\secrets.txt
param([Parameter(Mandatory = $true)][string]$file)
$ref = "jclvtrmxlqnuxopfcwyv"
$secrets = Join-Path (Split-Path -Parent $PSScriptRoot) "secrets.txt"
$token = (Get-Content -Encoding utf8 $secrets | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1)
if (-not $token) { throw "no access key (sbp_...) found in secrets.txt" }
$token = $token.Trim()
$sql = [IO.File]::ReadAllText((Resolve-Path $file))
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$body = @{ query = $sql } | ConvertTo-Json -Depth 3
$bytes = [Text.Encoding]::UTF8.GetBytes($body)
try {
  $r = Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$ref/database/query" `
    -Headers @{ Authorization = "Bearer $token" } -ContentType "application/json; charset=utf-8" -Body $bytes -TimeoutSec 120
  $r | ConvertTo-Json -Depth 6
} catch {
  $msg = $_.ErrorDetails.Message; if (-not $msg) { $msg = $_.Exception.Message }
  "ERROR: " + $msg
}
