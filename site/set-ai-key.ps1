# Moshe adds a key of another free AI provider (Groq, OpenRouter, Mistral). Typed hidden, checked with the provider, saved as a Supabase
# secret on the live site and on staging (GROQ_API_KEY, OPENROUTER_API_KEY, MISTRAL_API_KEY; a new key replaces the old one).
# Never shown and never written to any file. Not used by the site until the model router is built.
#   double-click site\מפתח-AI-נוסף.cmd
Add-Type -AssemblyName System.Windows.Forms
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Say($text, $icon) {
  $opts = [Windows.Forms.MessageBoxOptions]::RightAlign -bor [Windows.Forms.MessageBoxOptions]::RtlReading
  [void][Windows.Forms.MessageBox]::Show($text, "לדעת · מפתח AI", [Windows.Forms.MessageBoxButtons]::OK, $icon, [Windows.Forms.MessageBoxDefaultButton]::Button1, $opts)
}
function TokenFrom($file) {
  $p = Join-Path $PSScriptRoot $file
  if (-not (Test-Path $p)) { return $null }
  $t = Get-Content -Encoding utf8 $p | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1
  if ($t) { return $t.Trim() } else { return $null }
}

$providers = @{
  "1" = @{ name = "Groq";       secret = "GROQ_API_KEY";       check = "https://api.groq.com/openai/v1/models" }
  "2" = @{ name = "OpenRouter"; secret = "OPENROUTER_API_KEY"; check = "https://openrouter.ai/api/v1/key" }
  "3" = @{ name = "Mistral";    secret = "MISTRAL_API_KEY";    check = "https://api.mistral.ai/v1/models" }
  "4" = @{ name = "Cerebras";   secret = "CEREBRAS_API_KEY";   check = "https://api.cerebras.ai/v1/models" }
}
Write-Host ""
Write-Host "Which key?   1 = Groq    2 = OpenRouter    3 = Mistral    4 = Cerebras"
$pick = (Read-Host "Type 1, 2, 3 or 4, then Enter").Trim()
$p = $providers[$pick]
if (-not $p) { Say "לא נבחר ספק. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Warning); exit 1 }

$targets = @(@{ ref = "jclvtrmxlqnuxopfcwyv"; name = "האתר החי"; token = (TokenFrom "secrets.txt") },
             @{ ref = "qhyjtqyjidvyjxcjhcnx"; name = "סביבת הניסיון"; token = (TokenFrom "secrets-staging.txt") })
foreach ($t in $targets) { if (-not $t.token) { Say ("לא נמצא במחשב מפתח הגישה של " + $t.name + ". שום דבר לא השתנה.") ([Windows.Forms.MessageBoxIcon]::Error); exit 1 } }

Write-Host ""
Write-Host ("Paste the " + $p.name + " API key (right mouse click; it stays hidden), then press Enter:")
$secure = Read-Host -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $key = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if (-not $key -or $key.Length -lt 20) { Say "המפתח לא הודבק במלואו. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Warning); exit 1 }

try {
  $null = Invoke-RestMethod -Method Get -Uri $p.check -Headers @{ Authorization = "Bearer $key" } -TimeoutSec 60
} catch {
  $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  if ($code -eq 400 -or $code -eq 401 -or $code -eq 403) { Say ($p.name + " לא קיבל את המפתח הזה. ודא שהעתקת אותו במלואו. שום דבר לא השתנה.") ([Windows.Forms.MessageBoxIcon]::Error) }
  else { Say ("לא הצלחתי להגיע ל-" + $p.name + " (" + $code + "). בדוק את החיבור לרשת ונסה שוב. שום דבר לא השתנה.") ([Windows.Forms.MessageBoxIcon]::Error) }
  $key = $null; exit 1
}

$saved = @()
foreach ($t in $targets) {
  try {
    $body = ConvertTo-Json -Compress @(@{ name = $p.secret; value = $key })
    $null = Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$($t.ref)/secrets" -Headers @{ Authorization = "Bearer $($t.token)" } `
      -ContentType "application/json" -Body $body -TimeoutSec 60
    $saved += $t.name
  } catch {
    $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    Say ("המפתח תקין, אבל השמירה ב" + $t.name + " נכשלה (" + $code + "). כתוב זאת למנהל.") ([Windows.Forms.MessageBoxIcon]::Error)
  }
}
$key = $null
if (-not $saved.Count) { exit 1 }
Say ("נשמר בהצלחה, ו-" + $p.name + " אישר את המפתח.`n" + ($saved -join ", ") + "`n`nכתוב למנהל ״הוספתי מפתח " + $p.name + "״.") ([Windows.Forms.MessageBoxIcon]::Information)
