# Moshe pastes the PayPal Live secret here. It is checked against PayPal and saved in Supabase, and it is never written to any file.
# The Client ID is read from site\config.js (it is public). The Supabase key is read from site\secrets.txt.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Say($text, $icon) {
  $opts = [Windows.Forms.MessageBoxOptions]::RightAlign -bor [Windows.Forms.MessageBoxOptions]::RtlReading
  [void][Windows.Forms.MessageBox]::Show($text, "לדעת · סליקה", [Windows.Forms.MessageBoxButtons]::OK, $icon, [Windows.Forms.MessageBoxDefaultButton]::Button1, $opts)
}

$ref = "jclvtrmxlqnuxopfcwyv"
$cfg = Get-Content (Join-Path $PSScriptRoot "config.js") -Raw -Encoding utf8
$clientId = [regex]::Match($cfg, 'paypalClientId:\s*"([^"]+)"').Groups[1].Value
$token = (Get-Content -Encoding utf8 (Join-Path $PSScriptRoot "secrets.txt") | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1)
if (-not $clientId -or -not $token) { Say "לא נמצאו פרטי האתר במחשב. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error); exit 1 }
$token = $token.Trim()

$form = New-Object Windows.Forms.Form
$form.Text = "לדעת · סליקה"
$form.RightToLeft = "Yes"
$form.RightToLeftLayout = $true
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.TopMost = $true
$form.ClientSize = New-Object Drawing.Size(520, 170)
$form.Font = New-Object Drawing.Font("Segoe UI", 11)

$label = New-Object Windows.Forms.Label
$label.Text = "הדבק כאן את ה-Secret ממצב Live ב-PayPal, ולחץ על שמירה:"
$label.Location = New-Object Drawing.Point(16, 18)
$label.Size = New-Object Drawing.Size(488, 30)
$form.Controls.Add($label)

$box = New-Object Windows.Forms.TextBox
$box.UseSystemPasswordChar = $true
$box.RightToLeft = "No"
$box.Location = New-Object Drawing.Point(16, 56)
$box.Size = New-Object Drawing.Size(488, 30)
$form.Controls.Add($box)

$ok = New-Object Windows.Forms.Button
$ok.Text = "שמירה"
$ok.DialogResult = "OK"
$ok.Location = New-Object Drawing.Point(16, 112)
$ok.Size = New-Object Drawing.Size(110, 38)
$form.Controls.Add($ok)
$form.AcceptButton = $ok

$no = New-Object Windows.Forms.Button
$no.Text = "ביטול"
$no.DialogResult = "Cancel"
$no.Location = New-Object Drawing.Point(136, 112)
$no.Size = New-Object Drawing.Size(110, 38)
$form.Controls.Add($no)
$form.CancelButton = $no

if ($form.ShowDialog() -ne "OK") { exit 0 }
$secret = $box.Text.Trim()
$box.Text = ""
if (-not $secret) { Say "לא הודבק כלום. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Warning); exit 1 }

# first ask PayPal itself whether this pair works, so a wrong secret is never saved
try {
  $basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($clientId + ":" + $secret))
  $null = Invoke-RestMethod -Method Post -Uri "https://api-m.paypal.com/v1/oauth2/token" -Headers @{ Authorization = "Basic $basic" } `
    -ContentType "application/x-www-form-urlencoded" -Body "grant_type=client_credentials" -TimeoutSec 60
} catch {
  $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  if ($code -eq 401) { Say "PayPal לא קיבל את הסוד הזה. ודא שהעתקת אותו ממצב Live, מאותה אפליקציה שהמזהה שלה מתחיל ב-BAAYfU. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error) }
  else { Say "לא הצלחתי להגיע ל-PayPal. בדוק את החיבור לרשת ונסה שוב. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error) }
  exit 1
}

# then save both values on the server
try {
  $body = ConvertTo-Json -Compress @(@{ name = "PAYPAL_CLIENT_ID"; value = $clientId }, @{ name = "PAYPAL_SECRET"; value = $secret })
  $null = Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$ref/secrets" -Headers @{ Authorization = "Bearer $token" } `
    -ContentType "application/json" -Body $body -TimeoutSec 60
} catch {
  $code = 0; if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  if ($code -eq 401 -or $code -eq 403) { Say "הסוד נכון, אבל למפתח של Supabase אין הרשאה לשמור אותו. כתוב זאת למנהל. שום דבר לא השתנה." ([Windows.Forms.MessageBoxIcon]::Error) }
  else { Say "הסוד נכון, אבל השמירה בשרת נכשלה. נסה שוב בעוד כמה דקות." ([Windows.Forms.MessageBoxIcon]::Error) }
  exit 1
}
$secret = $null
Say "נשמר בהצלחה. PayPal אישר את הפרטים. כתוב למנהל ״החלפתי״." ([Windows.Forms.MessageBoxIcon]::Information)
