# builds the site and uploads it to Cloudflare (needs `wrangler login` once). The build first stitches kikar.html from site\src
# (build.ps1 runs site\src\assemble.mjs), and the gate stops if the committed kikar.html does not match site\src
#   .\site\deploy.ps1            : from the working folder, as it is now
#   .\site\deploy.ps1 -FromHead  : from the last commit only, in a clean temporary copy (משרד\זמני\deploy-<time>), so the
#                                  unfinished changes of other sessions never go up. The copy is removed afterwards, even on failure.
# Every run also tidies up: worktrees git no longer knows, and deploy-* copies older than a day. Before uploading, it checks
# the free space on C: (under 500MB it stops, under 1.5GB it warns). The npm cache is left alone: wrangler needs it.
# Before the live upload, the browser tests run (site\tools\e2e\run.js, about 2-3 minutes): they put the last commit on STAGING,
# sign in there as the test members, and go through the main flows. Then the guided tour to its end in three windows, on this computer
# with the code of the last commit (site\tools\tests\tour-steps.js, about 2 minutes). A failed test STOPS the deploy.
#   .\site\deploy.ps1 -FromHead -SkipE2E   : emergency only. Deploys without the tests, and says so in a warning.
#   .\site\deploy.ps1 -FromHead -Full      : before a big deploy: after the regular tests, also the jumps test (site\tools\tests\jumps.js)
#                                            and the privacy test (site\tools\tests\privacy-leaks.js), about 8 more minutes. A jump or
#                                            any leak of private content stops the deploy. Weekly, with more: site\tools\e2e\weekly.js
param([switch]$FromHead, [switch]$SkipE2E, [switch]$E2EDone, [switch]$Full)
# a fixed Cloudflare key, if Moshe made one (26.11.2026: the wrangler login ran out and deploys stopped): site\secrets-cloudflare-token.txt,
# which git ignores. Read into this process only, never printed; wrangler (here and in the browser tests' staging upload) uses it.
# With no file, the wrangler login works as before
$cfTok = Join-Path $PSScriptRoot "secrets-cloudflare-token.txt"
if (-not $env:CLOUDFLARE_API_TOKEN -and (Test-Path -LiteralPath $cfTok)) {
  $env:CLOUDFLARE_API_TOKEN = (Get-Content -LiteralPath $cfTok -Raw).Trim()
  # the account the site lives in (not a secret: it is in every dashboard address), so wrangler need not list the token's accounts
  if (-not $env:CLOUDFLARE_ACCOUNT_ID) { $env:CLOUDFLARE_ACCOUNT_ID = "60a15d969dd089122a04f16a4b7ee280" }
}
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

# the browser tests, once per deploy, from the working folder (the test members and the staging key live only there, not in the clean copy)
function E2E {
  if ($E2EDone) { return }
  if ($SkipE2E) {
    Write-Warning "הבדיקות בדפדפן דולגו (-SkipE2E). זה רק לחירום: האתר עולה בלי שנבדק שהזרימות העיקריות עובדות. אחר כך הרץ: node site\tools\e2e\run.js --no-staging"
    return
  }
  $e2e = Join-Path $root "site\tools\e2e"
  if (-not (Test-Path -LiteralPath (Join-Path $e2e "node_modules\playwright-core"))) {
    Push-Location $e2e
    try { & "C:\Program Files\nodejs\npm.cmd" install --no-audit --no-fund 2>&1 | Out-Null } finally { Pop-Location }
  }
  & node (Join-Path $e2e "run.js")
  if ($LASTEXITCODE -ne 0) { throw "ההעלאה נעצרה: הבדיקות בדפדפן לא עברו, או שאתר הבדיקה לא זמין. הסיבה כתובה למעלה. בחירום בלבד: -SkipE2E" }
  # the guided tour to its end in three windows, on this computer with the code of the last commit (about 2 minutes; 25.11.2026)
  & node (Join-Path $e2e "local-head.js") tour-steps.js
  if ($LASTEXITCODE -ne 0) { throw "ההעלאה נעצרה: הסיור נתקע או דילג על צעד (site\tools\tests\tour-steps.js, ראה למעלה). בחירום בלבד: -SkipE2E" }
  # what the tests wrote in the open places of staging goes, so the guest shown the site sees discussions (26.11.2026; never stops a deploy)
  & node (Join-Path $root "site\tools\staging\clean-guest-view.js") --go
  # -Full: the jumps test and the privacy test as well (not in every deploy: together about 8 minutes)
  if ($Full) {
    & node (Join-Path $e2e "weekly.js") --deploy
    if ($LASTEXITCODE -ne 0) { throw "ההעלאה נעצרה: בדיקת הקפיצות או בדיקת הפרטיות לא עברה (ראה למעלה). העלאה רגילה, בלי -Full, לא מריצה אותן." }
  }
}

if ($FromHead) {
  E2E
  $wt = Join-Path $temp ("deploy-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
  $here = Get-Location
  try {
    & git -C $root worktree add --detach $wt HEAD 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "the clean copy of the last commit could not be made" }
    & (Join-Path $wt "site\deploy.ps1") -E2EDone
  }
  finally {
    Set-Location $here
    & git -C $root worktree remove --force $wt 2>$null | Out-Null
    if (Test-Path -LiteralPath $wt) { Remove-Item -LiteralPath $wt -Recurse -Force -ErrorAction SilentlyContinue }
    & git -C $root worktree prune 2>$null | Out-Null
  }
  return
}

E2E
# build first: the checker reads site\public, which a clean copy of the last commit (-FromHead) does not have yet
& (Join-Path $PSScriptRoot "build.ps1") | Out-Null
& node (Join-Path $PSScriptRoot "tools\gate.js")
if ($LASTEXITCODE -ne 0) { throw "the deploy stopped: see the message above" }
Push-Location $PSScriptRoot
try { & "C:\Program Files\nodejs\npx.cmd" --yes wrangler@4 deploy 2>&1 | Select-String -Pattern "Uploaded|Deployed|https://|ERROR|Version ID" | ForEach-Object { $_.Line } }
finally { Pop-Location }
