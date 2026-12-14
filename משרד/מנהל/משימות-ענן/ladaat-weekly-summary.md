---
name: ladaat-weekly-summary
description: Sunday 20:00: a reminder to the chief to prepare Moshe's weekly summary, a line per department (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-weekly-summary` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-weekly-summary-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

עשה רק את זה:
1. כתוב את `משרד/זמני/report.sql`, והרץ אותו עם `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`:
   `insert into public.office_tasks (dept, body) values ('chief', $b$הגיע זמן הסיכום השבועי למשה (משה אישר ב-27.11). שורה אחת לכל מחלקה: מה נעשה השבוע, מה עלה לאתר, ומה תקוע. המקורות: git log --since=7.days, דוחות המסירה ב-משרד/מנהל/העברה/, משרד/סיכומים/דופק-משימות.md, וענפי cloud/* של משימות הענן מהשבוע. קצר, ממוספר, בעברית.$b$);`
2. `node site/tools/pulse.js beat ladaat-weekly-summary "תזכורת נשלחה"`, ואז commit ודחיפה לענף.
אל תעשה שום דבר אחר.
