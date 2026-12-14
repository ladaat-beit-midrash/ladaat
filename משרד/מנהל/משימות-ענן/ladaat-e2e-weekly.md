---
name: ladaat-e2e-weekly
description: Weekly full browser round (tests + scroll jumps) against staging; report failures (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-e2e-weekly` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-e2e-weekly-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-e2e-weekly "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
לא לשנות דבר באתר החי. כל שורה בדוח בעברית בלבד.
1. בודקים ש-`cloud-setup.sh` הדפיס `chromium:` עם נתיב, ולא `none`. אם כתוב `none`: שורה ב-`office_tasks`, ״בדיקה שבועית: אין דפדפן בענן״, ועצור.
2. `node site/tools/e2e/weekly.js`. הוא בונה (`build.ps1` דרך `pwsh`), ומעדכן את אתר הבדיקה מה-commit האחרון. אחר כך הוא מריץ את בדיקות הדפדפן ואת `site/tools/tests/jumps.js`, ורושם ב-`משרד/סיכומים/בדיקות-דפדפן-שבועיות.md`.
3. אם הכול עבר: אין שורה ב-`office_tasks`.
4. אם משהו נכשל: שמות הבדיקות וההודעות שלהן נכנסים ל-`משרד/סיכומים/בדיקות-שבועיות.md`, בפרק עם תאריך. בודקים אם זה באג באתר או בעיה באתר הבדיקה (איטי, לא זמין, מכסת דיסק). אחר כך שורה ב-`office_tasks`, ״בדיקה שבועית:״: מה נכשל, ומאיזה סוג. לא לתקן ולא להעלות.
בסוף, תמיד: `node site/tools/pulse.js beat ladaat-e2e-weekly "<שורה>"`, ואז commit ודחיפה לענף.
