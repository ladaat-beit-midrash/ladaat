---
name: ladaat-site-check
description: Three times a day: a cheap check of member contacts, AI ideas, approved advice, fresh bugs and alerts (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-site-check` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-site-check-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

השלבים:
1. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): `node site/tools/pulse.js beat ladaat-site-check "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
2. `pwsh -NoProfile -File site/db/run.ps1 -file משרד/מנהל/בדיקה.sql > משרד/זמני/mgr-out.json; node משרד/מנהל/פענוח.js משרד/זמני/mgr-out.json`
3. `node site/tools/pulse.js check`. שים לב: משימות שרצו בענן רושמות את הדופק בענף שלהן, ולכן כאן הן עלולות להיראות כמאחרות. משימה כזו מדווחים רק אם גם בענף `cloud/<המשימה>-*` האחרון שלה אין דופק מהזמן הנדרש (`git fetch` ו-`git log`).
3א. `node site/tools/health-line.js`, ואחריו `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/office-health.sql`. לא מדווחים על זה.
3ב. `node site/tools/office-map-sync.js`, ואחריו `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/office-map.sql`. לא מדווחים על זה.
4. אם אין חדש ואין משימה מאחרת: `node site/tools/pulse.js beat ladaat-site-check "אין חדש"`, ‏commit לענף, ועצור.
5. אחרת, עד 8 שורות בעברית פשוטה. לכל שורה כתוב מה היא: פנייה של חבר (סוג וטקסט), רעיון של AI, עצה מאושרת של AI, באג חדש, התראה (מסד, קבצים, cron, מייל, שגיאות), אי-התאמה בקישורי אוצריא, או משימה שלא רצה בזמן. **אוצריא:** ‏`otzaria/auto-update.mjs` נשאר במחשב, ולכן לא מריצים אותו כאן. רק כותבים את השורה, והמנהל מריץ. לא לתקן שום דבר אחר.
6. הכלל הקבוע של משה: כל פנייה של חבר מסוג bug או other, וכל שורת ״bug״, היא שורה ב-`office_tasks` שמתחילה ב״דיווח חברים לטיפול:״ (סוג, שעה, שם פרטי, הטקסט). שורה של `pulse.js check` שאינה ״הכול רץ בזמן״ היא שורה נפרדת, שמתחילה ב״משימה שלא רצה:״. לא לשנות את הסטטוס של הפנייה עצמה.
7. בסוף, תמיד: `node site/tools/pulse.js beat ladaat-site-check "<שורה קצרה>"`, ואז commit ודחיפה לענף.
