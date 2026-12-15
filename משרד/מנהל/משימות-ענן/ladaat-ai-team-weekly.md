---
name: ladaat-ai-team-weekly
description: Weekly: the free AI models run bug / core+security / creative scans; a Claude driver filters and reports (נוסח לענן, 14.12.2026)
---

הנוסח לענן של המשימה הקבועה `ladaat-ai-team-weekly` באתר ״לדעת״. המשימה רצה בסשן ענן של Claude Code, שהוא לינוקס, בתוך עותק של המאגר.

**הכנה, תמיד ראשונה:** `bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)"`, ואחר כך `cd` לשורש המאגר. קובצי PowerShell רצים עם `pwsh -NoProfile -File <קובץ> ...`, והנתיבים נכתבים עם `/`.

**כללי הענן:**
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. ‏`cloud-setup.sh` יוצר אותם, והכלים קוראים אותם בעצמם.
- **אין `SendMessage` מהענן.** כל דיווח שבמחשב היה הולך למנהל הראשי, נכתב כשורה בטבלה `office_tasks` במסד החי. זה גם מעיר את המנהל, כמו משימה מדף ״המשרד״. כותבים קובץ `משרד/זמני/report.sql` ובו:
  `insert into public.office_tasks (dept, body) values ('chief', $b$<השם של המשימה>: <הדיווח>$b$);`
  ומריצים `pwsh -NoProfile -File site/db/run.ps1 -file משרד/זמני/report.sql`. הגוף עד 4000 תווים, ובעברית בלבד. כשאין מה לדווח, לא כותבים שורה.
- **ענף משלה:** כל קובץ שהמשימה כותבת (דוח ב-`משרד/סיכומים`, `דופק-משימות.md`, ותיקוני קוד אם מותר לה לתקן) נכנס ל-commit בענף `cloud/ladaat-ai-team-weekly-<yyyymmdd>`, ונדחף לשם. לעולם לא ל-`main`, ולעולם לא merge. בסוף הדיווח ב-`office_tasks` כותבים את שם הענף ואת מספר ה-commit, כפי שנקרא מהפלט. סוף כל הודעת commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **אין העלאה לאתר החי.** את זה עושה המנהל הראשי. אם המשימה מכינה העלאה, יש שני כללים: `node site/tools/e2e/predeploy.js` עובר לפני כל העלאה, וכל שינוי שנראה באתר מחכה לאישור של משה.
- קבצים זמניים רק ב-`משרד/זמני`. מקום פנוי בדיסק בודקים עם `df -m /` (במקום כונן C).

0. `node site/tools/pulse.js quiet`. אם הוא יוצא בקוד 3: `node site/tools/pulse.js beat ladaat-ai-team-weekly "דילגתי: שבת/חג"`, ‏commit לענף, ועצור.
0א. רצים רק בשבוע שבו הקוד השתנה: אם `git log --since=7.days --oneline -1 -- site/src` לא מדפיס דבר: `node site/tools/pulse.js beat ladaat-ai-team-weekly "דילגתי: site/src לא השתנה"`, ‏commit לענף, ועצור מיד, בלי לקרוא קבצים ובלי לקרוא למודלים.
עורכים רק ב-`site/src`, עם נעילה לכל חלק. הכלי הוא `node site/tools/ai-team.js` (ראה את הראש שלו ואת `משרד/סיכומים/נתב-מודלים.md`). הוא קורא את `site/secrets-aiteam.txt`, ש-`cloud-setup.sh` יוצר. כל מודל לפי החוזק שלו: Cerebras ו-Groq למעברים קטנים, קובץ אחר קובץ; ‏gpt-oss-120b לתכנון ולביקורת; ‏OpenRouter לדעה שלישית; ‏Gemini לעברית. לעולם לא לשלוח צ'אטים פרטיים או סודות. אם יותר מ-10 קריאות מחכות לציון: קודם `--review-last`.
1. **ציד באגים:** כל מה שהשתנה ב-7 ימים (`git log --since=7.days`), ועוד רבע מתחלף של `site/src`. גם שגיאות כתיב בעברית.
2. **ליבה ואבטחה:** תחום אחד בכל שבוע, בסבב: מסד, RLS ואינדקסים; realtime; פונקציות; ציור של דיונים גדולים. עם 500 חברים ויותר בראש.
3. **יצירתיות:** 10 רעיונות נועזים.
4. `node site/tools/ai-team.js --stats --days 7`, והטבלה לסעיף ט של `משרד/סיכומים/מבנה-AI.md`, עם שורה לכל מודל: להעלות, להשאיר או להוריד.
כל ממצא בודקים בעצמך, ולכל קריאה נותנים ציון ביומן (`משרד/סיכומים/יומן-צוות-מודלים.md`). מתקנים רק באגים ברורים ומאומתים: קודם באתר הבדיקה, אחר כך `pwsh -NoProfile -File site/build.ps1` ו-`node site/tools/gate.js`, ו-commit בענף.
סיכום קצר ב-`משרד/סיכומים/סריקת-צוות-מודלים-<תאריך>.md`, ושורה ב-`office_tasks` שמתחילה ב״סריקה שבועית של צוות המודלים:״, עם עיקר הסיכום ושם הענף.
בסוף, תמיד: `node site/tools/pulse.js beat ladaat-ai-team-weekly "<שורה>"`, ואז commit ודחיפה לענף.
