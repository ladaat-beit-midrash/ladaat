# read-only: the project's settings from the Supabase management API, as JSON. Prints chosen fields only, never a secret's value.
$ref = "jclvtrmxlqnuxopfcwyv"
$secrets = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "secrets.txt"
$token = (Get-Content -Encoding utf8 $secrets | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1)
if (-not $token) { throw "no access key" }
$h = @{ Authorization = "Bearer " + $token.Trim() }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function get($p) { try { Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$ref/$p" -Headers $h -TimeoutSec 40 } catch { $null } }
$a = get "config/auth"
$fn = get "functions"
$sec = get "secrets"
$ssl = get "ssl-enforcement"
$bak = get "database/backups"
$rt = get "config/realtime"
$adv = get "advisors/security"
$out = @{
  auth = if ($a) { $a | Select-Object mailer_autoconfirm, password_min_length, password_hibp_enabled, security_captcha_enabled, disable_signup, security_update_password_require_reauthentication } else { $null }
  functions = @($fn | ForEach-Object { @{ slug = $_.slug; verify_jwt = $_.verify_jwt } })
  # a secret's name only; a name that is not an UPPER_CASE word is shown cut short
  oddSecrets = @($sec | Where-Object { $_.name -cnotmatch '^[A-Z][A-Z0-9_]*$' } | ForEach-Object { $_.name.Substring(0, [Math]::Min(6, $_.name.Length)) + "..." })
  ssl = if ($ssl) { $ssl.currentConfig.database } else { $null }
  backups = if ($bak) { @($bak.backups).Count } else { $null }
  pitr = if ($bak) { $bak.pitr_enabled } else { $null }
  privateOnly = if ($rt) { [bool]$rt.private_only } else { $null }
  advisorErrors = if ($adv) { @($adv.lints | Where-Object { $_.level -eq "ERROR" } | ForEach-Object { $_.name }) } else { $null }
}
$out | ConvertTo-Json -Depth 4 -Compress
