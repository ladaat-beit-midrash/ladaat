---
name: ladaat-errors-weekly
description: Weekly review of live client_errors: group, verify, fix in a branch, report (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-errors-weekly` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-errors-weekly-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-errors-weekly "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
קודם קרא את `משרד/עובדים/כללי-סריקה-18-11.md` ופעל לפיו.
1. בקריאה בלבד: כתוב את `משרד/זמני/errors-week.sql`, ובו:
   `select message, place, count(*) n, count(distinct member_id) members, max(created_at) last from public.client_errors where created_at > now() - interval '7 days' group by 1,2 order by n desc limit 60;`
   הרץ `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/errors-week.sql > משרד/זמני/errors-week.json`. בלינוקס הפלט ב-UTF-8, ואפשר לקרוא אותו ישירות. ‏`dec.js` של המחשב לא נמצא במאגר.
2. קבץ לפי הסיבה האמיתית. לכל קבוצה מצא את הקוד, והחלט: באג אמיתי, שגיאת רשת או סינון צפויה (נטפרי, בלי חיבור), או רעש.
3. מתקנים רק באגים שהסיבה שלהם אומתה, לפי קובץ הכללים: נעילה, `node site/src/assemble.mjs --stage`, השער, ו-commit בענף.
4. דוח בעברית ב-`משרד/סיכומים/תקלות-שבועיות.md`, פרק עם תאריך: השגיאות העיקריות, מה תוקן, מה נשאר ולמה.
5. שורה ב-`office_tasks`, ״שגיאות שבועיות:״: כמה היו, כמה תוקנו, אם משהו צריך את משה, ושם הענף.
בסוף, תמיד: `node site/tools/pulse.js beat ladaat-errors-weekly "<שורה>"`, ואז commit ודחיפה לענף.
