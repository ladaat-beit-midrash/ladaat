# builds the site and uploads it to Cloudflare (needs `wrangler login` once). The build first stitches kikar.html from site\src
# (build.ps1 runs site\src\assemble.mjs), and the gate stops if the committed kikar.html does not match site\src
#   .\site\deploy.ps1            : from the working folder, as it is now
#   .\site\deploy.ps1 -FromHead  : from the last commit only, in a clean temporary copy (משרד\זמני\deploy-<time>), so the
#                                  unfinished changes of other sessions never go up. The copy is removed afterwards, even on failure.
# Every run also tidies up: worktrees git no longer knows, and deploy-* copies older than a day. Before uploading, it checks
# the free space on C: (under 500MB it stops, under 1.5GB it warns). The npm cache is left alone: wrangler needs it.
param([switch]$FromHead)
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$temp = Join-Path $root "משרד\זמני"

function Tidy {
  & git -C $root worktree prune 2>$null | Out-Null
  if (Test-Path -LiteralPath $temp) {
    Get-ChildItem -LiteralPath $temp -Directory -Filter "deploy-*" -ErrorAction SilentlyContinue |
      Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-1) } |
      ForEach-Object {
        & git -C $root worktree remove --force $_.FullName 2>$null | Out-Null
        Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
      }
    & git -C $root worktree prune 2>$null | Out-Null
  }
}

function SpaceCheck {
  $free = (Get-PSDrive -Name C).Free
  $mb = [math]::Round($free / 1MB)
  if ($free -lt 500MB) { throw "אין מספיק מקום פנוי בכונן C: נשארו רק $mb MB. כדי להעלות את האתר צריך לפחות 500 MB. כדאי לרוקן את סל המחזור ולמחוק קבצים גדולים שאינם נחוצים, ואז לנסות שוב." }
  if ($free -lt 1.5GB) { Write-Warning "נשאר מעט מקום בכונן C: $mb MB. ההעלאה ממשיכה, אבל כדאי לפנות מקום בקרוב." }
}

Tidy
SpaceCheck

if ($FromHead) {
  $wt = Join-Path $temp ("deploy-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
  $here = Get-Location
  try {
    & git -C $root worktree add --detach $wt HEAD 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "the clean copy of the last commit could not be made" }
    & (Join-Path $wt "site\deploy.ps1")
  }
  finally {
    Set-Location $here
    & git -C $root worktree remove --force $wt 2>$null | Out-Null
    if (Test-Path -LiteralPath $wt) { Remove-Item -LiteralPath $wt -Recurse -Force -ErrorAction SilentlyContinue }
    & git -C $root worktree prune 2>$null | Out-Null
  }
  return
}

# build first: the checker reads site\public, which a clean copy of the last commit (-FromHead) does not have yet
& (Join-Path $PSScriptRoot "build.ps1") | Out-Null
& node (Join-Path $PSScriptRoot "tools\gate.js")
if ($LASTEXITCODE -ne 0) { throw "the deploy stopped: see the message above" }
Push-Location $PSScriptRoot
try { & "C:\Program Files\nodejs\npx.cmd" --yes wrangler@4 deploy 2>&1 | Select-String -Pattern "Uploaded|Deployed|https://|ERROR|Version ID" | ForEach-Object { $_.Line } }
finally { Pop-Location }
