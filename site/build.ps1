# builds the real site (site\public) from kikar.html, after stitching kikar.html together from site\src:
# the same page, with the database connection added. Run it again after every change in site\src.
$root = Split-Path -Parent $PSScriptRoot
# kikar.html is a generated file: the parts are edited in site\src and stitched here first (site\src\assemble.mjs)
& node (Join-Path $PSScriptRoot "src/assemble.mjs")
if ($LASTEXITCODE -ne 0) { throw "assembling kikar.html from site\src failed" }
$src = [IO.File]::ReadAllText((Join-Path $root "kikar.html"))
$out = Join-Path $PSScriptRoot "public"
New-Item -ItemType Directory -Force $out | Out-Null

$head = @'
<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
'@
$scripts = @'
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js"></script>
<script src="config.js"></script>
<script src="db.js"></script>
'@
# the database scripts go just before the site's own script, so it finds them when it starts
$marker = "<script>`n(function () {"
$at = $src.IndexOf($marker)
if ($at -lt 0) { $marker = "<script>`r`n(function () {"; $at = $src.IndexOf($marker) }
if ($at -lt 0) { throw "the main script was not found in kikar.html" }
$page = $head + $src.Substring(0, $at) + $scripts + $src.Substring($at)
[IO.File]::WriteAllText((Join-Path $out "index.html"), $page, (New-Object Text.UTF8Encoding $false))
# the demonstration site: the same page with no database scripts at all, only the sample content (kikar.html: DEMO_SITE)
$demo = $head + '<meta name="robots" content="noindex">' + "`n" + $src.Substring(0, $at) + "<script>window.LADAAT_DEMO = true;</script>`n" + $src.Substring($at)
[IO.File]::WriteAllText((Join-Path $out "demo.html"), $demo, (New-Object Text.UTF8Encoding $false))
Copy-Item (Join-Path $PSScriptRoot "config.js"), (Join-Path $PSScriptRoot "db.js") $out -Force
# the photos go into public\media itself: copying the folder onto an existing public\media nested a second copy inside it (media\media)
$mediaOut = Join-Path $out "media"
New-Item -ItemType Directory -Force $mediaOut | Out-Null
if (Test-Path (Join-Path $mediaOut "media")) { Remove-Item (Join-Path $mediaOut "media") -Recurse -Force }
Copy-Item (Join-Path $root "media/*") $mediaOut -Recurse -Force
# the app files: the icon, the manifest that lets the browser install the site as an app, and its minimal service worker (it stores nothing)
if (Test-Path (Join-Path $PSScriptRoot "pwa")) { Copy-Item (Join-Path $PSScriptRoot "pwa/*") $out -Force }
# the service worker keeps the app's shell for use without a connection (site\pwa\sw.js); its version is a fingerprint of the page and
# its scripts, so every upload that changes them is a new version that replaces the kept copy, and a build that changes nothing keeps it
$swPath = Join-Path $out "sw.js"
if (Test-Path $swPath) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $bytes = [Text.Encoding]::UTF8.GetBytes($page + [IO.File]::ReadAllText((Join-Path $out "db.js")) + [IO.File]::ReadAllText((Join-Path $out "config.js")) + [IO.File]::ReadAllText((Join-Path $PSScriptRoot "pwa/sw.js")))
  $ver = (($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString("x2") }) -join "").Substring(0, 12)
  $sw = [IO.File]::ReadAllText($swPath).Replace("__LADAAT_BUILD__", $ver)
  [IO.File]::WriteAllText($swPath, $sw, (New-Object Text.UTF8Encoding $false))
}
# how long browsers keep the photos (Cloudflare reads this file from the assets folder)
if (Test-Path (Join-Path $PSScriptRoot "_headers")) { Copy-Item (Join-Path $PSScriptRoot "_headers") $out -Force }
# a faster opening (18.11.2026): the style and the script move to their own files, public\app\kikar.<fingerprint>.css/.js, without comment
# lines; the pages keep only their HTML, and the service worker is told the two names (site\tools\page-split.js)
& node (Join-Path $PSScriptRoot "tools/page-split.js") $out (Join-Path $root "kikar.html")
if ($LASTEXITCODE -ne 0) { throw "splitting the page into its files failed" }
# the commit this build is made from, into the live page only (site\tools\stamp.js, 16.12.2026): overwrite-guard.js and live-check.js read it
& node (Join-Path $PSScriptRoot "tools/stamp.js") $out $root | Out-Null
if ($LASTEXITCODE -ne 0) { throw "stamping the build with its commit failed" }
"built: " + (Join-Path $out "index.html")
