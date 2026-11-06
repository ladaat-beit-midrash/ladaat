# builds the site from kikar.html and uploads it to Cloudflare (needs `wrangler login` once)
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
& (Join-Path $PSScriptRoot "build.ps1") | Out-Null
Push-Location $PSScriptRoot
try { & "C:\Program Files\nodejs\npx.cmd" --yes wrangler@4 deploy 2>&1 | Select-String -Pattern "Uploaded|Deployed|https://|ERROR|Version ID" | ForEach-Object { $_.Line } }
finally { Pop-Location }
