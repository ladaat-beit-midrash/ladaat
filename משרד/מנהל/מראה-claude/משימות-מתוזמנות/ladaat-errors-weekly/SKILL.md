---
name: ladaat-errors-weekly
description: Weekly review of live client_errors for the Ladaat site: group, verify, fix, report to the manager
---

סקירה שבועית של השגיאות שהדפדפנים של החברים נתקלו בהן באתר החי ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת` (Windows, בכלי PowerShell לקובצי `.ps1`).

קודם הרץ: `node site\tools\pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): הרץ `node site\tools\pulse.js beat ladaat-errors-weekly "דילגתי: שבת/חג"`, ועצור.

כללים: קודם קרא את `משרד\עובדים\כללי-סריקה-18-11.md` ופעל לפיו. לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`. קבצים זמניים רק ב-`משרד\זמני`.

1. קרא את השגיאות של 7 הימים האחרונים, בקריאה בלבד. כתוב לקובץ `משרד\זמני\errors-week.sql`:
   `select message, place, count(*) n, count(distinct member_id) members, max(created_at) last from public.client_errors where created_at > now() - interval '7 days' group by 1,2 order by n desc limit 60;`
   הרץ אותו עם `& .\site\db\run.ps1 -file "משרד\זמני\errors-week.sql"`. העברית בפלט משובשת: שמור את הפלט עם `Out-File -Encoding utf8`, ופענח עם `node משרד\זמני\dec.js <קובץ json>`.
2. קבץ את השגיאות לפי הסיבה האמיתית. לכל קבוצה:
   - מצא את הקוד ב-`site/src`, ב-`site/db.js` או ב-`site/functions`.
   - החלט אם זה באג אמיתי, שגיאת רשת או סינון צפויה (נטפרי, בלי חיבור), או רעש.
3. תקן את הבאגים האמיתיים שאת הסיבה שלהם אימתת, לפי קובץ הכללים: נעילה עם `node site\tools\lock.js`, `node site/src/assemble.mjs --stage`, השער, ו-commit רק לשינויים שלך, ובאתר הבדיקה כשאפשר. **אל תעלה לאתר החי:** המנהל הראשי מעלה.
4. כתוב דוח קצר בעברית ב-`משרד\סיכומים\תקלות-שבועיות.md` (הוסף פרק עם תאריך): השגיאות העיקריות, מה תוקן (commit), ומה נשאר ולמה.
5. סיים בשורה קצרה אחת בעברית למנהל: כמה שגיאות היו, כמה תוקנו, ואם משהו צריך את משה. שלח אותה גם עם `SendMessage` למנהל הראשי, `local_cd1165d8-fa0b-4a9f-937f-b734bd8c4e40`.

בסוף, תמיד: `node site\tools\pulse.js beat ladaat-errors-weekly "<שורה קצרה: מה קרה>"`.