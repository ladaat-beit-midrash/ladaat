---
name: ladaat-security-monthly
description: Monthly read-only security check of the live site and staging; report to the manager (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-security-monthly` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-security-monthly-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-security-monthly "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
כללים: קודם קרא את `משרד/עובדים/כללי-סריקה-18-11.md` ואת `משרד/עובדים/משרד-מחלקות.md`. באתר החי רק קריאה. בדיקה פעילה רק באתר הבדיקה, ובעדינות. לעולם לא לשנות דבר בחי, ולא לתקן בעצמך.
1. **החי מבחוץ, בלי כניסה:** הכותרות (CSP, ‏HSTS, ‏frame, ‏referrer). כל טבלה וכל RPC מסרבות למפתח הציבורי. מאגרי הקבצים files ו-bugshots. הפונקציות ai, ‏mail, ‏mailbridge, ‏paypal, ‏sources, ‏related, ‏aiteam ו-podcast מסרבות בלי כניסה. הדוח הקודם: הפרק האחרון ב-`משרד/סיכומים/אבטחה-חודשית.md`. ‏`security-scan-report.md` שבתיקיית ההערות של המחשב לא נמצא בענן.
2. **מה השתנה החודש** (`git log --since="1 month ago"`): כל `site/db/update-*.sql` חדש, כל מדיניות וכל פונקציה. מחפשים דליפות פרטיות (תוכן לנשואים שמגיע לרווק, צ'אטים פרטיים, תגיות סגורות, טבלאות של מנהלים) ובעיות הרשאה (`security definer` בלי `search_path`, הרשאה ל-anon). מריצים `node site/tools/tests/privacy-leaks.js --api`.
3. **השער:** `node site/tools/check/check.js --static --no-report`.
דוח: פרק עם תאריך ב-`משרד/סיכומים/אבטחה-חודשית.md`: מה נבדק, מה נמצא, והחומרה. אחר כך שורה ב-`office_tasks`: ״בדיקת אבטחה חודשית: נקי״, או הממצאים בקצרה, ושם הענף.
בסוף, תמיד: `node site/tools/pulse.js beat ladaat-security-monthly "<שורה>"`, ואז commit ודחיפה לענף.
