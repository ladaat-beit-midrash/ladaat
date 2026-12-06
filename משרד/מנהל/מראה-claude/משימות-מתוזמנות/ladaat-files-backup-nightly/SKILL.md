---
name: ladaat-files-backup-nightly
description: Nightly mirror of the live site's uploaded files to Moshe's backup drive
---

גיבוי הקבצים הלילי של האתר ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת` (Windows, בכלי PowerShell). הגיבוי רץ גם בשבת ובחג, כי הוא רק קורא ולא שולח כלום.

1. הרץ בדיוק את הפקודה: `node site\tools\backup\backup.js --files`. היא מעתיקה לתיקיית הגיבוי בכונן של משה את הקבצים שהועלו לאתר החי מאז הריצה הקודמת. היא לא מוחקת כלום ולא משנה את האתר החי.
2. לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`.
3. סיים בשורה אחת קצרה בעברית: כמה קבצים יש בסך הכול, וכמה הועתקו עכשיו.
4. אם נכשל, כתוב בשורה אחת למה. סיבות רגילות: הכונן G: לא זמין, או שאין רשת. אל תנסה לתקן שום דבר אחר.

בסוף, תמיד: `node site\tools\pulse.js beat ladaat-files-backup-nightly "<שורה קצרה: מה קרה>"`.