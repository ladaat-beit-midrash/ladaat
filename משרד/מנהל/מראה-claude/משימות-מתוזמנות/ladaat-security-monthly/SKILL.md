---
name: ladaat-security-monthly
description: Monthly read-only security check of the live site and staging: RLS, storage, functions, headers; report to the manager
---

בדיקת אבטחה חודשית של האתר ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת` (Windows, בכלי PowerShell לקובצי `.ps1`).

קודם הרץ: `node site\tools\pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): הרץ `node site\tools\pulse.js beat ladaat-security-monthly "דילגתי: שבת/חג"`, ועצור.

כללים:
- קודם קרא את `משרד\עובדים\כללי-סריקה-18-11.md` ואת `משרד\עובדים\משרד-מחלקות.md`.
- לעולם לא לפתוח, להדפיס או להעתיק קובץ `secrets*`.
- באתר החי: בדיקות בקריאה בלבד. בדיקה פעילה (כתיבה, הצפה) רק באתר הבדיקה, ובעדינות, בגלל מכסת הדיסק הקטנה שלו.
- לעולם לא לשנות שום דבר בחי.

מה לבדוק:
1. **האתר החי מבחוץ, בלי כניסה:**
   - הכותרות: CSP, HSTS, frame, referrer.
   - כל טבלה וכל RPC חייבות לסרב למפתח הציבורי.
   - מאגרי הקבצים: files ו-bugshots.
   - הפונקציות: ai, mail, mailbridge, paypal, sources, related, aiteam, podcast. כל אחת חייבת לסרב לקריאה בלי כניסה.
   - הדוח המלא הקודם: `security-scan-report.md` ו-`load-sec.md` בתיקיית ההערות של השיחות.
2. **מה השתנה מאז החודש שעבר,** עם `git log --since="1 month ago"`:
   - קרא כל קובץ SQL חדש (`site/db/update-*.sql`), וכל מדיניות או פונקציה חדשה.
   - חפש דליפות פרטיות: תוכן לנשואים שמגיע לרווק, צ'אטים פרטיים, תגיות סגורות, טבלאות של מנהלים בלבד.
   - חפש בעיות הרשאה: `security definer` בלי `search_path`, הרשאה ל-anon.
   - הרץ `node site\tools\tests\privacy-leaks.js --api`.
3. **השער:** `site/tools/check/static.js`, שמחפש מקומות לא בטוחים שמכניסים טקסט של חבר כ-HTML.

דוח:
- כתוב דוח קצר בעברית ב-`משרד\סיכומים\אבטחה-חודשית.md` (הוסף פרק עם תאריך): מה נבדק, מה נמצא, ומה החומרה של כל ממצא.
- סיים בשורה אחת בעברית למנהל: ״בדיקת אבטחה חודשית: נקי״, או הממצאים בקצרה. שלח אותה גם עם `SendMessage` למנהל הראשי, `local_cd1165d8-fa0b-4a9f-937f-b734bd8c4e40`. אל תתקן שום דבר בעצמך.

בסוף, תמיד: `node site\tools\pulse.js beat ladaat-security-monthly "<שורה קצרה: מה קרה>"`.