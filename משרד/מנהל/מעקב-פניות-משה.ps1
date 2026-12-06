# מעקב פניות של משה (24.11, חוזק 27.11): בודק אם נכנסה פנייה חדשה מאחד משני החשבונות של משה. כל חצי דקה, וכל 5 שניות כשדף ״המשרד״ פתוח אצל משה
# (משה 27.11: ״שיהיה רק כשאני פותח את מפת האתר״).
# מ-6.12 גם מייל חדש בתיבה של האתר (site_inbox, update-260). המנהל מסמן אותו status='seen', אחרת המעקב יתעורר עליו שוב.
# מ-27.11 גם משימה חדשה שנשלחה מדף ״המשרד״ בניהול (office_tasks). המנהל מעביר אותה למחלקה, ומסמן אותה status='doing', אחרת המעקב יתעורר עליה שוב.
# כשנמצאת פנייה, הסקריפט נגמר ומדפיס אותה, והמנהל מתעורר ומתחיל לעבוד מיד (משה 27.11: ״שזה יקרה באופן מיידי כשאני שולח לך הנחיות מהאתר״).
# קריאה בלבד, בלי מודל ובלי עלות. שגיאה בבדיקה אחת (רשת, שרת) לא עוצרת את המעקב: הוא מנסה שוב בבדיקה הבאה.
param([int]$maxMinutes = 720)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
$q = Join-Path $root 'משרד\זמני\moshe-watch.sql'
$out = Join-Path $root 'משרד\זמני\moshe-watch.json'
# the contacts already handed over are not handed over again: the time of the last wake is kept in a file, and a new run starts from it
$sf = Join-Path $root 'משרד\זמני\moshe-watch-since.txt'
$since = (Get-Date).ToUniversalTime().AddMinutes(-2).ToString('yyyy-MM-dd HH:mm:ss')
if (Test-Path -LiteralPath $sf) { $kept = (Get-Content -LiteralPath $sf -Raw).Trim(); if ($kept -gt $since) { $since = $kept } }
$oq = Join-Path $root 'משרד\זמני\moshe-watch-open.sql'
$iq = Join-Path $root 'משרד\זמני\moshe-watch-inbox.sql'; $iout = Join-Path $root 'משרד\זמני\moshe-watch-inbox.json'
@"
select 'מייל ' || i.id::text || ' | ' || to_char(coalesce(i.sent_at, i.got_at) at time zone 'Asia/Jerusalem','DD.MM HH24:MI') || ' | ' || i.from_addr || ' | ' || left(i.subject, 200) as line from public.site_inbox i where i.status = 'new' order by i.id;
"@ | Out-File -Encoding utf8 $iq
"select 1 as open from public.settings where key = 'office_open' and (value->>'at')::timestamptz > now() - interval '60 seconds';" | Out-File -Encoding utf8 $oq
$end = (Get-Date).AddMinutes($maxMinutes)
while ((Get-Date) -lt $end) {
  $wait = 30
  try {
    @"
select c.id::text || ' | ' || to_char(c.created_at at time zone 'Asia/Jerusalem','DD.MM HH24:MI') || ' | ' || left(c.text, 400)
from public.contacts c
where c.status <> 'done' and c.created_at > '$since+00'
  and c.created_by in ('162a8d58-2614-47a8-a261-f93652c0f8a5','50d832e4-4cbe-47dd-9482-544e40d8c7e4')
union all
-- a task sent from the admin page "המשרד" (update-252): every one still new, until the chief marks it doing
select 'משימה למחלקה ' || t.dept || ' | ' || t.id::text || ' | ' || to_char(t.sent_at at time zone 'Asia/Jerusalem','DD.MM HH24:MI') || ' | ' || left(t.body, 400)
from public.office_tasks t
where t.status = 'new'
union all
-- a message Moshe wrote in the chat beside a box of the office map (update-253): every one still new, until the chief marks it seen
select 'צ''אט המשרד ' || o.node || ' | ' || o.id::text || ' | ' || to_char(o.at at time zone 'Asia/Jerusalem','DD.MM HH24:MI') || ' | ' || left(o.body, 400)
from public.office_chat o
where o.side = 'moshe' and o.status = 'new';
"@ | Out-File -Encoding utf8 $q
    & (Join-Path $root 'site\db\run.ps1') -file $q 2>$null | Out-File -Encoding utf8 $out
    $raw = Get-Content -LiteralPath $out -Raw -ErrorAction SilentlyContinue
    if ($raw -and $raw.TrimStart([char]0xFEFF).Trim().StartsWith('[') -or ($raw -and $raw.TrimStart([char]0xFEFF).Trim().StartsWith('{'))) {
      $txt = (node (Join-Path $root 'משרד\זמני\dec.js') $out) 2>$null
      if ($txt -and ($txt | Out-String).Trim()) { (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss') | Set-Content -LiteralPath $sf; "פנייה חדשה ממשה:"; $txt; exit 0 }
    }
    # a new mail in the site's own mailbox (update-260, site_inbox), every one still new until the chief marks it seen. A query of its own,
    # so that before update-260 is installed (no table yet) only this part fails and the contacts above are still watched
    & (Join-Path $root 'site\db\run.ps1') -file $iq 2>$null | Out-File -Encoding utf8 $iout
    $iraw = Get-Content -LiteralPath $iout -Raw -ErrorAction SilentlyContinue
    if ($iraw -and $iraw.TrimStart([char]0xFEFF).Trim().StartsWith('[')) {
      $itxt = (node (Join-Path $root 'משרד\זמני\dec.js') $iout) 2>$null
      if ($itxt -and ($itxt | Out-String).Trim()) { "מייל חדש בתיבה של האתר:"; $itxt; exit 0 }
    }
    # every 5 seconds only while Moshe has the admin page "המשרד" open (it writes settings.office_open every 30 seconds); otherwise every 30
    $open = (& (Join-Path $root 'site\db\run.ps1') -file $oq 2>$null | Out-String)
    if ($open -match '"open"') { $wait = 5 }
  } catch { }
  Start-Sleep -Seconds $wait
}
"לא נכנסה פנייה בזמן המעקב."
