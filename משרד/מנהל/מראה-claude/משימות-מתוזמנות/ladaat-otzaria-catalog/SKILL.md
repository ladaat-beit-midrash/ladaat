---
name: ladaat-otzaria-catalog
description: Weekly: rebuild the Otzaria link catalog if the installed library changed, and deploy
---

עדכון שבועי של קישורי אוצריא באתר ״לדעת״. תיקיית הפרויקט: `C:\Users\שמח\Desktop\לדעת` (Windows).

0. קודם הרץ: `node site\tools\pulse.js quiet`. אם הוא יוצא בקוד 3 (שבת או חג): הרץ `node site\tools\pulse.js beat ladaat-otzaria-catalog "דילגתי: שבת/חג"`, ועצור.
1. הרץ בדיוק, בכלי PowerShell (כדי ששלב ההעלאה שלו יוכל לרוץ): `node site\tools\otzaria\auto-update.mjs`. הוא בודק אם ספריית אוצריא שמותקנת במחשב השתנתה מאז שנבנה הקטלוג של האתר. אם כן, הוא בונה את הקטלוג מחדש, שומר ב-commit רק את הקטלוג, ומעלה. הוא מדלג על ההעלאה אם בכונן C: פחות מ-500 מגה, או אם יש נעילה.
2. ענה בשורה קצרה אחת בעברית: ״קישורי אוצריא: אין שינוי״, או ״עודכנו והועלו לאתר״, או מה חסם (מקום בדיסק או נעילה). אל תשנה שום דבר אחר. לעולם לא לקרוא את `site\secrets*`.

בסוף, תמיד: `node site\tools\pulse.js beat ladaat-otzaria-catalog "<שורה קצרה: מה קרה>"`.