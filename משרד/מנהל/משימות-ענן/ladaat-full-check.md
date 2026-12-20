---
name: ladaat-full-check
description: Weekly: the full check with a model: open contacts and bugs, the week's browser errors (verify and fix in a branch), scheduled tasks, the office map (15.12.2026)
---

הנוסח לענן של הבדיקה המלאה השבועית באתר ״לדעת״. היא מחליפה את ״בדיקת אתר קצרה״, את ״עוזר הבאגים היומי״ ואת ״סקירת יומן התקלות״. הבדיקה השוטפת רצה עכשיו בלי מודל ב-GitHub שלוש פעמים ביום (`site/tools/site-check.js`), וכאן עושים את מה שדורש שיקול דעת. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-full-check-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-full-check "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
קודם קרא את `משרד/תקנון.md` ואת `משרד/עובדים/כללי-סריקה-18-11.md` ופעל לפיהם.
1. `pwsh -NoProfile -File site/db/run.ps1 -file משרד/מנהל/בדיקה.sql > משרד/זמני/mgr-out.json; node משרד/מנהל/פענוח.js משרד/זמני/mgr-out.json`. פניות, רעיונות והצעות שעדיין פתוחים: האם משהו נתקע?
2. `select * from public.bug_report;` ושגיאות השבוע:
   `select message, place, count(*) n, count(distinct member_id) members, max(created_at) last from public.client_errors where created_at > now() - interval '7 days' group by 1,2 order by n desc limit 60;`
   קבץ לפי הסיבה האמיתית, מצא את הקוד, והחלט: באג אמיתי, שגיאת רשת או סינון צפויה, או רעש.
3. מתקנים רק באגים שהסיבה שלהם אומתה, ורק תיקון קטן ומקומי בלי שינוי עיצוב או נוסח: נעילה (`node site/tools/lock.js`), `node site/src/assemble.mjs --stage`, השער (`node site/tools/gate.js`), ו-commit בענף. תשלומים, אבטחה, כניסה ומבנה המסד: רק ״צריך החלטה״.
4. `node site/tools/pulse.js check --db`. משימה שלא רצה בזמן נכנסת לדיווח. וגם: ב-GitHub Actions, האם `site-check`, ‏`nightly-tests`, ‏`weekly` ו-`nightly-backup` רצו השבוע בהצלחה (`gh run list -R ladaat-beit-midrash/ladaat -L 30`, אם `gh` מחובר).
5. `node site/tools/office-map-sync.js`, ואחריו `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/office-map.sql`. לא מדווחים על זה.
6. דוח קצר בעברית, פרק עם תאריך ב-`משרד/סיכומים/תקלות-שבועיות.md`. שורה ב-`office_tasks` שמתחילה ב״בדיקה שבועית מלאה:״, רק אם יש מה לדווח.
6א. **שלושת המספרים (משה, 20.12: ״שלושה מספרים בכל שבוע״).** `node site/tools/weekly-numbers.js` (קריאה בלבד מהמסד החי, השאילתה בתוך הקובץ). מוסיפים לפרק של השבוע ב-`משרד/סיכומים/תקלות-שבועיות.md` טבלה קטנה, בשורה אחת לכל מספר: השבוע, השבוע הקודם, וממוצע 4 השבועות שלפניהם. ואחריה שורת תובנה אחת. ההגדרות:
   - **חברים פעילים:** חברים שונים שכתבו הודעה, קראו דיון (`reads`) או נכנסו (`member_days`) ב-7 הימים האחרונים. בלי חברי בדיקה (כתובת שנגמרת ב-`.invalid`) ובלי החבר המוסתר.
   - **הודעות בבית המדרש הפתוח:** הודעות במרחבים ציבוריים בלבד (`spaces.is_public`), בלי שיחות פרטיות, בלי עוזר AI ובלי הודעות שנמחקו או הוסתרו.
   - **תגובה בתוך 24 שעות:** מבין הדיונים והמאמרים שנפתחו במרחב ציבורי לפני יותר מ-24 שעות, כמה אחוזים קיבלו תגובה של חבר אחר (לא כותב הדיון, לא AI) בתוך 24 שעות מפתיחתם. הכמות קטנה (3 עד 8 בשבוע), ולכן מציינים גם את המונה והמכנה, ולא מסיקים משבוע אחד.
   - הטבלה של 20.12 לדוגמה: חברים פעילים 12 (קודם 11, ממוצע 12.3); הודעות 40 (קודם 58, ממוצע 50); תגובה בתוך 24 שעות 50% (קודם 50%, ממוצע 61%, 11 מתוך 18).
7. לעולם לא למחוק נתונים, לא לשנות הגדרות כניסה או תשלום, ולא לשלוח מיילים. בסוף, תמיד: `node site/tools/pulse.js beat ladaat-full-check "<שורה>"`, ואז commit ודחיפה לענף.
