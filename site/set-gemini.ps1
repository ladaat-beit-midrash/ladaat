# Moshe adds one more Gemini key (update-110). The key is typed hidden, checked with Google, and saved as a secret of the Supabase project
# under the next free name (GEMINI_API_KEY, then GEMINI_API_KEY_2, _3 ...). It is never shown and never written to any file.
# IMPORTANT: Google's free quota belongs to the Google Cloud project, not to the key. A key from a project that already has a key here adds
# nothing: make each new key in a new project (AI Studio › Get API key › Create API key › "Create API key in new project"), or in another
# Google account.
#   & .\site\set-gemini.ps1            the live site
#   & .\site\set-gemini.ps1 -Staging   the live site and the staging project too
# At the end the functions that use Gemini (ai, related) are deployed again on the live site, so they take the new key at once.
param([switch]$Staging, [switch]$NoDeploy)
# Windows: message boxes. Elsewhere (the cloud, Linux) the messages are printed, and the key may come from LADAAT_NEW_GEMINI_KEY
$onWin = $env:OS -eq "Windows_NT"
if ($onWin) { Add-Type -AssemblyName System.Windows.Forms }
else { Add-Type -TypeDefinition "namespace Windows.Forms { public enum MessageBoxIcon { Error, Warning, Information } }" }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Say($text, $icon) {
  if (-not $onWin) { Write-Host ("[" + $icon + "] " + $text); return }
  $opts = [Windows.Forms.MessageBoxOptions]::RightAlign -bor [Windows.Forms.MessageBoxOptions]::RtlReading
  [void][Windows.Forms.MessageBox]::Show($text, "לדעת · מפתח Gemini", [Windows.Forms.MessageBoxButtons]::OK, $icon, [Windows.Forms.MessageBoxDefaultButton]::Button1, $opts)
}
function TokenFrom($file) {
  $p = Join-Path $PSScriptRoot $file
  if (-not (Test-Path $p)) { return $null }
  $t = Get-Content -Encoding utf8 $p | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1
  if ($t) { return $t.Trim() } else { return $null }
}
$targets = @(@{ ref = "jclvtrmxlqnuxopfcwyv"; name = "האתר החי"; token = (TokenFrom "secrets.txt") })
if ($Staging) { $targets += @{ ref = "qhyjtqyjidvyjxcjhcnx"; name = "סביבת הניסיון"; token = (TokenFrom "secrets-staging.txt") } }
foreach ($t in $targets) { if (-not $t.token) { Say ("לא נמצא במחשב מפתח הגישה של " + $t.name + ". שום דבר לא השתנה.") ([Windows.Forms.MessageBoxIcon]::Error); exit 1 } }

# the key, typed hidden
if ($env:LADAAT_NEW_GEMINI_KEY) { $key = $env:LADAAT_NEW_GEMINI_KEY.Trim() } else {
Write-Host ""
Write-Host "Paste the Gemini API key (it stays hidden), then press Enter:"
$secure = Read-Host -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $key = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
if (-not $key) { Say "לא הודבק כלום. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Warning); exit 1 }

# Google first: a key that does not work is never saved
try {
  $null = Invoke-RestMethod -Method Get -Uri "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1" -Headers @{ "x-goog-api-key" = $key } -TimeoutSec 60
} catch {
  $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  if ($code -eq 400 -or $code -eq 401 -or $code -eq 403) { Say "Google לא קיבל את המפתח הזה. ודא שהעתקת אותו במלואו מ-AI Studio. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error) }
  else { Say "לא הצלחתי להגיע ל-Google. בדוק את החיבור לרשת ונסה שוב. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error) }
  $key = $null; exit 1
}

# then each project: the next free name, and the secret under it
$saved = @()
foreach ($t in $targets) {
  try {
    $have = (Invoke-RestMethod -Method Get -Uri "https://api.supabase.com/v1/projects/$($t.ref)/secrets" -Headers @{ Authorization = "Bearer $($t.token)" } -TimeoutSec 60) | ForEach-Object { $_.name }
    $name = $null
    foreach ($n in 1..9) { $cand = if ($n -eq 1) { "GEMINI_API_KEY" } else { "GEMINI_API_KEY_$n" }; if ($have -notcontains $cand) { $name = $cand; break } }
    if (-not $name) { Say ("ב" + $t.name + " כבר יש תשעה מפתחות. שום דבר לא נשמר שם.") ([Windows.Forms.MessageBoxIcon]::Warning); continue }
    $body = ConvertTo-Json -Compress @(@{ name = $name; value = $key })
    $null = Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$($t.ref)/secrets" -Headers @{ Authorization = "Bearer $($t.token)" } `
      -ContentType "application/json" -Body $body -TimeoutSec 60
    $saved += ($t.name + ": " + $name)
  } catch {
    $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    Say ("המפתח תקין, אבל השמירה ב" + $t.name + " נכשלה (" + $code + "). כתוב זאת למנהל.") ([Windows.Forms.MessageBoxIcon]::Error)
  }
}
$key = $null
if (-not $saved.Count) { exit 1 }

# the live functions take the new key at once
# -NoDeploy (the chief, 27.11.2026): only the key is saved; nothing untested in the working tree goes live with it
if (-not $NoDeploy) {
  Write-Host "Deploying ai and related ..."
  foreach ($fn in "ai", "related") { & (Join-Path $PSScriptRoot "deploy-functions.ps1") -name $fn | Out-Null }
}
Say ("נשמר בהצלחה, ו-Google אישר את המפתח.`n" + ($saved -join "`n") + "`n`nכתוב למנהל ״הוספתי מפתח״.") ([Windows.Forms.MessageBoxIcon]::Information)
