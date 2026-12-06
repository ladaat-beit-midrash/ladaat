---
name: ladaat-site-check
description: Three times a day: a cheap check of member contacts, AI ideas, approved advice, fresh bugs and alerts on the לדעת site
---

בדיקה קצרה וזולה של האתר ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת` (Windows). עשה רק את זה, בכלי PowerShell:

1. קודם הרץ: `node site\tools\pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): הרץ `node site\tools\pulse.js beat ladaat-site-check "דילגתי: שבת/חג"`, ענה בדיוק ״שבת או חג: לא בודקים״, ועצור.
2. הרץ: `& .\site\db\run.ps1 -file .\משרד\מנהל\בדיקה.sql | Out-File -Encoding utf8 .\משרד\זמני\mgr-out.json; node .\משרד\מנהל\פענוח.js .\משרד\זמני\mgr-out.json`
3. הרץ: `node site\tools\pulse.js check`
3א. שורת הבריאות של ״המשרד״ (משה אישר, 27.11): הרץ `node site\tools\health-line.js`, ואחריו `& .\site\db\run.ps1 -file .\משרד\זמני\office-health.sql`. זה רק מעדכן את השורה, ואין צורך לדווח עליו.
3ב. מפת המשרד (משה, 27.11): הרץ `node site\tools\office-map-sync.js`, ואחריו `& .\site\db\run.ps1 -file .\משרד\זמני\office-map.sql`. זה מוודא שהמפה באתר תואמת את `משרד\מנהל\מבנה-המשרד.json`. גם על זה אין צורך לדווח.
4. אם שניהם אומרים שאין בעיה (״nothing new״ ו״הכול רץ בזמן״): הרץ `node site\tools\pulse.js beat ladaat-site-check "אין חדש"`, ענה בדיוק ״אין חדש באתר״, ועצור.
5. אחרת, ענה בעברית פשוטה וקצרה (עד 8 שורות), ולכל שורה כתוב מה היא: פנייה של חבר (סוג וטקסט), רעיון של AI, עצה מאושרת של AI, באג חדש, התראה (מסד, קבצים, cron, מייל, שגיאות), אי-התאמה בקישורי אוצריא, או משימה שלא רצה בזמן (מ-`pulse.js check`). אם יש שורה של אי-התאמה באוצריא, הרץ גם `node site\tools\otzaria\auto-update.mjs --force`, והוסף שורה על התוצאה. אל תתקן שום דבר אחר, אל תפתח שיחות אחרות, אל תצלם מסך, ולעולם לא לקרוא את `site\secrets*`.
6. הכלל הקבוע של משה (13.11.2026): כל דיווח על באג או בקשה שחבר שולח להנהלה (שורות ״contact״ ושורות ״bug״) חייבים טיפול. לכן, כשיש שורת ״contact״ מסוג bug או other, או שורת ״bug״, שלח את הטקסט שלה (סוג, שעה, שם פרטי של החבר, הטקסט) בהודעה אחת, בכלי `SendMessage`, למנהל הראשי, `local_cd1165d8-fa0b-4a9f-937f-b734bd8c4e40` (המנהל הראשי מ-27.11.2026). ההודעה מתחילה ב״דיווח חברים לטיפול:״. אם `pulse.js check` הדפיס שורה שאינה ״הכול רץ בזמן״, שלח גם אותה, בהודעה נפרדת לאותה שיחה, שמתחילה ב״משימה שלא רצה:״. המנהל מעביר לטיפול. אל תשנה בעצמך את הסטטוס של הפנייה.
7. בסוף, תמיד: `node site\tools\pulse.js beat ladaat-site-check "<שורה קצרה: מה נמצא>"`.
