---
name: ladaat-monthly-restore-test
description: Monthly: restore the latest ladaat backup into staging and check it matches live
---

בדיקה חודשית של שחזור הגיבוי של האתר ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת`.

0. קודם הרץ: `node site\tools\pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): הרץ `node site\tools\pulse.js beat ladaat-monthly-restore-test "דילגתי: שבת/חג"`, ועצור.
1. מהתיקייה הזו הרץ: `node site\tools\staging\restore-test.js`. אפשר לחכות עד 10 דקות, ולהריץ ברקע אם צריך. הוא משחזר את הגיבוי האחרון לאתר הבדיקה בלבד (לעולם לא לאתר החי), משווה את מספר השורות של כל טבלה למספרים של האתר החי בזמן הגיבוי, מריץ 6 בדיקות תקינות, ומוסיף שורה אחת ל-`משרד\סיכומים\בדיקות-שחזור.md`.
2. קרא את השורה האחרונה ב-`משרד\סיכומים\בדיקות-שחזור.md`.
3. אם כתוב שעבר: סיים בשורה קצרה אחת בעברית, ״בדיקת השחזור החודשית עברה״, ושם הגיבוי.
4. אם נכשל, או שהסקריפט נכשל: סיים בסיכום קצר בעברית של מה נכשל, כדי שהמנהל יוכל לתקן. שלח אותו גם עם `SendMessage` למנהל הראשי, `local_cd1165d8-fa0b-4a9f-937f-b734bd8c4e40`. אל תשנה קוד, ואל תיגע במסד החי.
לעולם לא לקרוא או להדפיס את `site\secrets*`.

בסוף, תמיד: `node site\tools\pulse.js beat ladaat-monthly-restore-test "<שורה קצרה: מה קרה>"`.