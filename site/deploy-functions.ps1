# uploads the server functions (site\functions\<name>\index.ts) to Supabase, using the access key in site\secrets.txt.
# Run it again after every change to a function. The PayPal keys are NOT here: they are set in Supabase › Edge Functions › Secrets.
param([string]$name = "paypal", [switch]$FromHead)
$ref = "jclvtrmxlqnuxopfcwyv"
$secrets = Join-Path $PSScriptRoot "secrets.txt"
$token = (Get-Content -Encoding utf8 $secrets | Where-Object { $_ -match '^\s*sbp_\S+\s*$' } | Select-Object -First 1)
if (-not $token) { throw "no access key (sbp_...) found in secrets.txt" }
$token = $token.Trim()
$src = Join-Path $PSScriptRoot "functions\$name\index.ts"
# curl does not like the Hebrew folder name, so the file goes through a plain temporary path
$tmp = Join-Path $env:PUBLIC "ladaat-fn-$name.ts"
# -FromHead (the chief, 29.11.2026): the function as saved in the last commit, so another department's work in progress never goes live with it
if ($FromHead) {
  # through cmd, so the bytes (Hebrew included) are written exactly as git keeps them
  Push-Location (Split-Path $PSScriptRoot)
  cmd /c "git show HEAD:site/functions/$name/index.ts > `"$tmp`""
  $ok = $LASTEXITCODE; Pop-Location
  if ($ok -ne 0) { throw "git show failed for $name" }
} else { Copy-Item -LiteralPath $src $tmp -Force }
$meta = '{"entrypoint_path":"index.ts","name":"' + $name + '","verify_jwt":false}'
$metaFile = Join-Path $env:PUBLIC "ladaat-fn-meta.json"
[IO.File]::WriteAllText($metaFile, $meta)
# --ssl-no-revoke: Windows' curl otherwise fails (error 35) when it cannot reach the certificate revocation server
curl.exe -s --ssl-no-revoke -X POST "https://api.supabase.com/v1/projects/$ref/functions/deploy?slug=$name" `
  -H "Authorization: Bearer $token" `
  -F "metadata=<$metaFile;type=application/json" `
  -F "file=@$tmp;filename=index.ts;type=application/typescript"
Remove-Item -LiteralPath $tmp, $metaFile -ErrorAction SilentlyContinue
