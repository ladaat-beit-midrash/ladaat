#!/usr/bin/env bash
# מעקב מיידי על כל מה שמשה שולח למשרד. בודק כל 180 שניות, ויוצא (והמנהל מתעורר) כשיש משהו חדש.
# הפעלה: bash משרד/מנהל/מעקב-דגל-משה.sh  (ברקע: run_in_background, timeout 7200000)
# קריאה בלבד: בלי מודל, בלי כתיבה למסד. המנהל מסמן status='doing' / 'seen' אחרי שהתחיל לטפל, אחרת המעקב יוצא שוב על אותו דבר.
#
# מחליף את משרד/מנהל/מעקב-פניות-משה.ps1 (מחשב של משה בלבד: נתיבי Windows, משרד\זמני\dec.js). תשתית יח, 15.12.2026:
#  - שורש המאגר נמצא לפי מיקום הקובץ ולא לפי נתיב קשיח;
#  - הוחזרו ארבעת המקורות שהיו במעקב של המחשב ונשכחו במעבר: שני החשבונות של משה (contacts), משימות מדף ״המשרד״
#    (office_tasks, status new), צ'אט המשרד (office_chat, side moshe, status new) ומיילים חדשים (site_inbox, status new);
#  - שגיאת מסד כבר לא נבלעת בשקט: אם כל המקורות נכשלים 3 פעמים ברצף, המעקב יוצא ומדווח.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT" || exit 2
export SINCE="${SINCE:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"  # בהפעלה מחדש: SINCE=זמן סוף הריצה הקודמת, כדי לא לפספס
START=$(date +%s)
fails=0
while true; do
  if [ $(( $(date +%s) - START )) -gt 6900 ]; then echo "חידוש: עברו 115 דקות, להפעיל שוב עם SINCE=$(date -u +%Y-%m-%dT%H:%M:%SZ)"; exit 0; fi
  out=$(node -e '
const db = require("./site/tools/live-db.js");
const since = process.env.SINCE;
const parts = [
  ["פנייה חדשה ממשה:", "select left(c.id::text,8) || \x27 | \x27 || left(replace(c.text, chr(10), \x27 \x27), 300) as l from public.contacts c where c.status <> \x27done\x27 and c.created_at > \x27" + since + "\x27 and c.created_by in (\x27162a8d58-2614-47a8-a261-f93652c0f8a5\x27, \x2750d832e4-4cbe-47dd-9482-544e40d8c7e4\x27)"],
  ["משימה חדשה למחלקה (דף ״המשרד״ או דיווח אוטומטי):", "select t.dept || \x27 | \x27 || t.id::text || \x27 | \x27 || left(replace(t.body, chr(10), \x27 \x27), 300) as l from public.office_tasks t where t.status = \x27new\x27 order by t.id"],
  ["הודעה חדשה של משה בצ\x27אט המשרד:", "select o.node || \x27 | \x27 || o.id::text || \x27 | \x27 || left(replace(o.body, chr(10), \x27 \x27), 300) as l from public.office_chat o where o.side = \x27moshe\x27 and o.status = \x27new\x27 order by o.id"],
  ["מייל חדש בתיבה של האתר:", "select i.id::text || \x27 | \x27 || coalesce(i.from_addr, \x27\x27) || \x27 | \x27 || left(coalesce(i.subject, \x27\x27), 200) as l from public.site_inbox i where i.status = \x27new\x27 order by i.id"],
];
(async () => {
  let ok = 0, text = "", err = "";
  for (const [head, q] of parts) {
    try { const rows = await db.sql(q); ok++; if (rows.length) text += head + "\n" + rows.map((r) => r.l).join("\n") + "\n"; }
    catch (e) { err = e.message; }
  }
  if (!ok) { console.error("ERR " + err.slice(0, 200)); process.exit(3); }
  process.stdout.write(text);
})();' 2>"${TMPDIR:-/tmp}/flag-watch.err")
  rc=$?
  if [ $rc -ne 0 ]; then
    fails=$((fails+1))
    if [ $fails -ge 3 ]; then echo "המעקב לא מצליח לקרוא את המסד ($fails ניסיונות ברצף): $(head -c 200 "${TMPDIR:-/tmp}/flag-watch.err")"; exit 3; fi
  else
    fails=0
    if [ -n "$out" ]; then echo "$out"; exit 0; fi
  fi
  sleep 180
done
