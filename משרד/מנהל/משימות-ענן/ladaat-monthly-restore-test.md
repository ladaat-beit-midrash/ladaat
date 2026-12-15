---
name: ladaat-monthly-restore-test
description: Monthly: restore the latest backup from GitHub into staging and check it matches live (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-monthly-restore-test` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-monthly-restore-test-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

**שים לב:** אותה בדיקה רצה גם בלי מודל ב-GitHub (`.github/workflows/weekly.yml`). אחרי שהיא עוברת שם, המשימה הזו מכובה.

**צריך בסביבה, נוסף על שבעת הקודמים:** `LADAAT_BACKUP_PASSPHRASE`, אותה סיסמה כמו הסוד `BACKUP_PASSPHRASE` במאגר. וגם `GH_TOKEN`, אסימון של GitHub עם הרשאת קריאה ל-Actions של `ladaat-beit-midrash/ladaat` (אם `gh` בסשן לא מחובר כבר). את הסיסמה לא מדפיסים.

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-monthly-restore-test "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
1. **הגיבוי האחרון מגיטהאב** (הגיבוי הלילי, `.github/workflows/nightly-backup.yml`, לא המחשב):
   `id=$(gh run list -R ladaat-beit-midrash/ladaat --workflow nightly-backup.yml --status success -L 1 --json databaseId -q '.[0].databaseId')`
   `gh run download "$id" -R ladaat-beit-midrash/ladaat -p 'backup-*' -D משרד/זמני/restore`
   `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:LADAAT_BACKUP_PASSPHRASE -in משרד/זמני/restore/backup-*/backup.tar.gz.enc | tar -xz -C משרד/זמני/restore`
   אם אחד מאלה נכשל: שורה ב-`office_tasks`, ״בדיקת שחזור:״, ומה חסר (אסימון, סיסמה, או שאין גיבוי מוצלח), ועבור לשלב 5.
2. `LADAAT_BACKUPS=משרד/זמני/restore node site/tools/staging/restore-test.js > משרד/זמני/restore-test.log 2>&1`. **תמיד ברקע** (`run_in_background: true`), ואז מחכים להודעה שהסתיים. לא להריץ בחזית: פקודה בחזית נעצרת אחרי 600 שניות, ואתר הבדיקה נשאר ריק. במחשב השחזור לוקח בערך 400 שניות, ובענן יותר: נותנים לו עד 30 דקות, ולא עוצרים אותו באמצע. חברי הבדיקה חוזרים עם הסיסמאות והמזהים שבקובץ החשבונות (`LADAAT_SECRETS_STAGING_ACCOUNTS_B64`); בלי הקובץ הבדיקה עוצרת לפני הריקון. הוא משחזר לאתר הבדיקה בלבד (לעולם לא לחי), משווה כל טבלה למספרים של החי בזמן הגיבוי, מריץ 6 בדיקות תקינות, ומוסיף שורה ל-`משרד/סיכומים/בדיקות-שחזור.md`.
3. קרא את השורה האחרונה שם. אם עבר: אין שורה ב-`office_tasks`.
4. אם נכשל: שורה ב-`office_tasks`, ״בדיקת שחזור:״, ומה נכשל. לא לשנות קוד, ולא לגעת במסד החי.
5. **מחיקה:** `rm -rf משרד/זמני/restore`. יש שם מידע של חברים, והוא לעולם לא נכנס ל-commit.
בסוף, תמיד: `node site/tools/pulse.js beat ladaat-monthly-restore-test "<שורה>"`, ואז commit ודחיפה לענף (רק `בדיקות-שחזור.md` והדופק).
