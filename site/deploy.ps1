# builds the site and uploads it to Cloudflare (needs `wrangler login` once). The build first stitches kikar.html from site\src
# (build.ps1 runs site\src\assemble.mjs), and the gate stops if the committed kikar.html does not match site\src
#   .\site\deploy.ps1            : from the working folder, as it is now
#   .\site\deploy.ps1 -FromHead  : from the last commit only, in a clean temporary copy (משרד\זמני\deploy-<time>), so the
#                                  unfinished changes of other sessions never go up. The copy is removed afterwards, even on failure.
# Every run also tidies up: worktrees git no longer knows, and deploy-* copies older than a day. Before uploading, it checks
# the free space on C: (under 500MB it stops, under 1.5GB it warns). The npm cache is left alone: wrangler needs it.
# Before the live upload, everything that must pass runs side by side (site\tools\e2e\predeploy.js, about 2 minutes; 27.11.2026):
# the main flows in a browser on STAGING (run.js, as the test members), the guided tour to its end in three windows (tour-steps.js),
# a quick privacy check of every exposed table of staging (privacy-leaks.js --quick), and the build and the gate of the clean copy.
# A failure STOPS the deploy. After the upload, site\tools\e2e\live-check.js checks the live site serves what went up, and its database answers.
#   .\site\deploy.ps1 -FromHead -SkipE2E   : emergency only. Deploys without the tests (the gate still runs), and says so in a warning.
#   .\site\deploy.ps1 -FromHead -Full      : before a big deploy: then also the jumps test (site\tools\tests\jumps.js) and privacy by every
#                                            route (privacy-leaks.js), about 6 more minutes. Weekly, with more: site\tools\e2e\weekly.js
#   .\site\deploy.ps1 -FromHead -Full -NoUpload : the dress rehearsal (16.12.2026): everything above, in a clean copy, but it stops before the upload and
#                                            the live check. Weekly on GitHub (.github/workflows/rehearsal.yml, site\tools\e2e\rehearsal.js), so what breaks in a
#                                            clean checkout shows before a real deploy. Never uploads.
param([switch]$FromHead, [switch]$SkipE2E, [switch]$E2EDone, [switch]$Full, [switch]$GateDone, [switch]$NoUpload)
if ($NoUpload -and -not $FromHead) { throw "-NoUpload works only with -FromHead (a rehearsal in a clean copy)" }
# a fixed Cloudflare key, if Moshe made one (26.11.2026: the wrangler login ran out and deploys stopped): site\secrets-cloudflare-token.txt,
# which git ignores. Read into this process only, never printed; wrangler (here and in the browser tests' staging upload) uses it.
# With no file, the wrangler login works as before
$cfTok = Join-Path $PSScriptRoot "secrets-cloudflare-token.txt"
if (-not $env:CLOUDFLARE_API_TOKEN -and (Test-Path -LiteralPath $cfTok)) {
  $env:CLOUDFLARE_API_TOKEN = (Get-Content -LiteralPath $cfTok -Raw).Trim()
  # the account the site lives in (not a secret: it is in every dashboard address), so wrangler need not list the token's accounts
  if (-not $env:CLOUDFLARE_ACCOUNT_ID) { $env:CLOUDFLARE_ACCOUNT_ID = "60a15d969dd089122a04f16a4b7ee280" }
}
if ($env:OS -eq "Windows_NT") { $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") }
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$temp = Join-Path $root "משרד/זמני"
# every stop of a deploy is kept in one file (the manager, 27.11.2026: two deploys stopped, the retry passed, and nothing was left to read).
# predeploy.js writes there the whole output of each check that failed; here, a line for any other stop (the gate, the upload, the check
# after it). Set once by the outer run, so the clean copy's inner run (its own folder, removed afterwards) writes to the same file
if (-not $env:LADAAT_DEPLOY_FAIL) { $env:LADAAT_DEPLOY_FAIL = Join-Path $temp "deploy-fail.txt" }
trap {
  try {
    $head = (& git -C $root log -1 --format=%h 2>$null)
    $line = "`n=== " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + " · " + $head + " · deploy.ps1 · " + $_.Exception.Message + "`n"
    [IO.File]::AppendAllText($env:LADAAT_DEPLOY_FAIL, $line, (New-Object Text.UTF8Encoding $false))
  } catch {}
  break
}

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
  $free = (Get-PSDrive -Name $(if ($env:OS -eq "Windows_NT") { "C" } else { "/" })).Free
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
  $e2e = Join-Path $root "site/tools/e2e"
  if (-not (Test-Path -LiteralPath (Join-Path $e2e "node_modules/playwright-core"))) {
    Push-Location $e2e
    try { & $(if ($env:OS -eq "Windows_NT") { "C:\Program Files\nodejs\npm.cmd" } else { "npm" }) install --no-audit --no-fund 2>&1 | Out-Null } finally { Pop-Location }
  }
  # the flows, the tour and quick privacy side by side; with -FromHead also the build and the gate of the clean copy ($wt), in the same run
  $a = @()
  if ($script:wt) { $a += @("--wt", $script:wt) }
  if ($Full) { $a += "--full" }
  & node (Join-Path $e2e "predeploy.js") @a
  if ($LASTEXITCODE -ne 0) { throw "ההעלאה נעצרה: בדיקה לא עברה (השם שלה בשורה האחרונה למעלה, והסיבה בפלט שלה, שנשמר גם ב-משרד\זמני\deploy-fail.txt). בחירום בלבד: -SkipE2E" }
  # what the tests wrote in the open places of staging is cleared by predeploy.js itself, while it still holds the tests' lock (27.11.2026)
}

if ($FromHead) {
  $script:wt = Join-Path $temp ("deploy-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
  $wt = $script:wt
  $here = Get-Location
  try {
    & git -C $root worktree add --detach $wt HEAD 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "the clean copy of the last commit could not be made" }
    if ($SkipE2E) {
      Write-Warning "הבדיקות בדפדפן דולגו (-SkipE2E). זה רק לחירום: האתר עולה בלי שנבדק שהזרימות העיקריות עובדות. השער כן רץ."
      & node (Join-Path $root "site/tools/e2e/predeploy.js") --wt $wt --gate-only
      if ($LASTEXITCODE -ne 0) { throw "the deploy stopped: see the message above" }
    } else { E2E }
    # before the upload: does the live site hold a commit this one is not built on? (overwrite-guard.js, 16.12.2026) A stop here leaves the live site as it is
    & node (Join-Path $root "site/tools/e2e/overwrite-guard.js") $wt
    if ($LASTEXITCODE -ne 0) { throw "ההעלאה נעצרה: באתר החי יש עבודה שההעלאה הזו הייתה דורסת (ראה למעלה). למזג אותה, או: LADAAT_OVERWRITE_OK=1 אחרי שהמנהל קרא את הרשימה" }
    if ($NoUpload) { Write-Host "חזרה גנרלית (-NoUpload): הבדיקות עברו. ההעלאה והבדיקה שאחריה לא רצות."; return }
    & (Join-Path $wt "site/deploy.ps1") -E2EDone -GateDone
    if ($LASTEXITCODE -ne 0) { throw "ההעלאה לאתר החי נכשלה (ראה למעלה)" }
    & node (Join-Path $root "site/tools/e2e/live-check.js") $wt
    if ($LASTEXITCODE -ne 0) { throw "האתר עלה, אבל הבדיקה שאחרי ההעלאה לא עברה (ראה למעלה). כדאי לבדוק את האתר החי עכשיו." }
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
# build first: the checker reads site\public. -GateDone: the clean copy was already built and checked (predeploy.js --wt), only the upload is left
if (-not $GateDone) {
  & (Join-Path $PSScriptRoot "build.ps1") | Out-Null
  & node (Join-Path $PSScriptRoot "tools/gate.js")
  if ($LASTEXITCODE -ne 0) { throw "the deploy stopped: see the message above" }
}
Push-Location $PSScriptRoot
# 15.12.2026: Cloudflare sometimes answers the activation step with an unknown error (10013), and a later try passes.
# Up to 3 tries, 1 and then 3 minutes apart. The files already uploaded are not sent again.
try {
  $npx = $(if ($env:OS -eq "Windows_NT") { "C:\Program Files\nodejs\npx.cmd" } else { "npx" })
  foreach ($try in 1..3) {
    & $npx --yes wrangler@4 deploy 2>&1 | Select-String -Pattern "Uploaded|Deployed|https://|ERROR|Version ID" | ForEach-Object { $_.Line }
    if ($LASTEXITCODE -eq 0 -or $try -eq 3) { break }
    $wait = @(60, 180)[$try - 1]
    Write-Host ("ההעלאה ל-Cloudflare נכשלה בניסיון " + $try + ". ניסיון נוסף בעוד " + $wait + " שניות.")
    Start-Sleep -Seconds $wait
  }
}
finally { Pop-Location }
