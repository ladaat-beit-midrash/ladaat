---
name: ladaat-daily-bugs
description: Daily scan of the site's bug_report and safe fixes (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-daily-bugs` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-daily-bugs-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

אתה ״עוזר הבאגים היומי״. משה אישר מראש שהמשימה מוצאת באגים ומתקנת אותם, בענף בלבד.

1. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-daily-bugs "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
2. קרא את `משרד/תקנון.md` ופעל לפיו: עברית בלבד, בלי מראה של תבנית AI, הכחול קבוע, ונעילה עם `node site/tools/lock.js`.
3. אם פנויים פחות מ-500 מגה: רק הדוח (שלב 7), ועצור.
4. **האתר החי נפתח?** בכל ריצה, גם בלי באגים. מריצים סקריפט node קטן ב-`משרד/זמני`, עם `require("<root>/site/tools/e2e/node_modules/playwright-core").chromium` ועם `executablePath: require("<root>/site/tools/browser-path.js")()`. הסקריפט פותח את https://divine-sunset-7d29.ml364412435.workers.dev/demo.html, מחכה שנייה, ובודק ש-`#main` מלא, שבטקסט הגלוי אין קוד (`var ` או `function`), ושאין `SyntaxError` במסוף. אחר כך בודקים ב-`kikar.html` שהמחרוזות `</body>` ו-`</html>` מופיעות רק בסוף האמיתי של הדף. אם משהו נכשל: ״דחוף: האתר לא נפתח״ בראש הדוח, וגם מיד שורה ב-`office_tasks`.
5. `select * from public.bug_report;` ו-24 השעות האחרונות של `public.client_errors`, דרך `site/db/run.ps1`. אם אין חדש: דוח של שורה אחת, ועבור לשלב 8.
6. לכל קבוצה, מצא את הסיבה ב-`site/src`, ב-`site/db.js` או ב-`site/functions`. מתקנים רק כשבטוחים, והתיקון קטן ומקומי, בלי שינוי עיצוב או נוסח. כל דבר אחר, וכל מה שנוגע בתשלומים, באבטחה, בכניסה או במבנה המסד, נכנס ל״צריך החלטה״. לפני עריכה נועלים. אחרי עריכה: `pwsh -NoProfile -File site/build.ps1`, ואחריו `node site/tools/gate.js`. ה-commit נעשה בענף.
7. דוח בעברית למעלה ב-`משרד/סיכומים/באגים-יומי.md`, עם תאריך: מה נמצא, מה תוקן (קובץ ומשפט), מה צריך החלטה, מה נשאר. אם תוקן משהו: שורה ב-`office_tasks` שמתחילה ב״באגים יומי:״, עם הענף וה-commit.
8. לעולם לא למחוק נתונים, לא לשנות הגדרות כניסה או תשלום, לא לשלוח מיילים, ולא לגעת ב-`גרסאות`. בסוף, תמיד: `node site/tools/pulse.js beat ladaat-daily-bugs "<שורה>"`, ואז commit ודחיפה לענף.
