# הצעה ל״המשלב ב״: מפתח המטמון עם hash, לא מילות החיפוש (אבטחה, 30.11)

**למה:** `update-259` סגר את `source_cache` לחברים. ובכל זאת, מילות השאלה של חבר עדיין שמורות בטבלה כטקסט גלוי, בתוך המפתח. כל מי שיקרא את המסד בעתיד יראה אותן: גיבוי, כלי של המשרד, או הרשאה שתחזור בטעות.

**מה לשנות.** יש שלושה מקומות, וכולם בונים מפתח מהמילים:
- `site/functions/ai/index.ts`, ‏`sefariaSearch`: ‏`"sefaria:" + size + ":" + (path ? path + ":" : "") + q`
- `site/functions/sources/index.ts`, הפעולה `search`: ‏`"sefaria:" + size + (phrase ? ":p11" : "") + ":" + q`
- כל מקום אחר שבונה מפתח `sefaria:` מתוך מילים. מפתח של מראה מקום (`sefaria-text:`, ‏`sefaria-central:`, ‏`sefname`, אוצריא) נשאר כמו שהוא, כי אין בו מילים של חבר.

**איך:**
1. פונקציה משותפת לשתי הפונקציות:
   `const qk = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ladaat-q:" + s)))].map((x) => x.toString(16).padStart(2, "0")).join("");`
2. המפתח החדש: `"sefaria:h:" + size + (phrase ? ":p11" : "") + (path ? ":" + path : "") + ":" + await qk(q)`. הגודל, `p11` והנתיב נשארים גלויים, כי אין בהם מילים של חבר.
3. אותו `q` אחרי אותו ניקוי נותן אותו hash, ולכן שתי הפונקציות ממשיכות לחלוק את המטמון.
4. **המפתחות הישנים:** פג תוקפם אחרי שבוע ממילא. בהעלאה מוחקים אותם פעם אחת: `delete from source_cache where key like 'sefaria:%' and key not like 'sefaria:h:%' and key not like 'sefaria-%';`. רק המנהל מריץ את זה, בחי.
5. **בדיקה:** אחרי חיפוש בספריא, `select key from source_cache where key like 'sefaria:%'` לא מחזיר אף מילה בעברית מהשאלה. אפשר להוסיף את זה כמקרה ב-`sourceCache()` שב-`privacy-leaks.js`.

**מה זה לא פותר:** הערך, כלומר תוצאות ספריא, נשאר גלוי. זה תקין: מדובר בטקסט ציבורי מספריא, לא בתוכן של חבר.
