# Writes the monthly summaries of all closed forums that are due (update-82), on the live site, through the ai function's server-only path.
# Run: & ".\משרד\מנהל\סיכומי-פורומים.ps1"      (optional: -max 30). Prints only the result: period, made, failed, left.
# The key is read from site\secrets.txt and never printed.
param([int]$max = 20)
$ref = "jclvtrmxlqnuxopfcwyv"
$secrets = Join-Path $PSScriptRoot "..\..\site\secrets.txt"
$token = (Get-Content -Encoding utf8 $secrets | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1).Trim()
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$keys = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$ref/api-keys?reveal=true" -Headers @{ Authorization = "Bearer $token" }
$key = ($keys | Where-Object { $_.type -eq "secret" } | Select-Object -First 1).api_key
$body = [Text.Encoding]::UTF8.GetBytes((@{ kind = "forums"; max = $max } | ConvertTo-Json))
Invoke-RestMethod -Method Post -Uri "https://$ref.supabase.co/functions/v1/ai" -Headers @{ Authorization = "Bearer $key" } `
  -ContentType "application/json; charset=utf-8" -Body $body -TimeoutSec 300 | ConvertTo-Json -Depth 4
