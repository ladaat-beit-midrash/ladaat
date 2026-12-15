ביקורת צולבת. מודל אחר בדק את הקבצים המצורפים ומצא את הממצאים שלמטה. בדוק כל ממצא מול הקוד המצורף עצמו, וסמן אותו באחד משלושה: ״נכון״, ״חלקי״ או ״שגוי״, עם נימוק קצר וקונקרטי מהקוד (שם פונקציה או מחרוזת מדויקת).
- ״נכון״: הבעיה קיימת בקוד כפי שתוארה, והיא משמעותית.
- ״חלקי״: יש משהו, אבל התיאור מוגזם, החומרה נמוכה, או שהמיקום או ההסבר לא מדויקים.
- ״שגוי״: הקוד לא עושה את מה שנטען, או שהבעיה מטופלת במקום אחר בקוד המצורף.
הקבצים הם חלקים של סקריפט אחד; פונקציה או משתנה שלא מוגדרים בקובץ שלפניך כנראה מוגדרים בקובץ אחר, ולכן ״לא מוגדר״ אינו באג אלא אם ברור שלא.
פורמט: שורה לכל ממצא: `מספר | נכון/חלקי/שגוי | נימוק`. בלי הקדמה. בעברית.

הממצאים:
1. [אבטחה] site/src/js/11-home-glance.js: `renderHome` (שורה עם `style: FEATURES.photos ? "--hero-img:url('" + bookPhoto + "')" : null`) | `bookPhoto` מוזרק ישירות לרשומת inline style ללא escape. אם `bookPhoto` מכיל `')` או `;` (למשל מ־`state` או משדה ניהול), ניתן להזריק CSS/JS (XSS). | יש להשתמש ב־`encodeURIComponent` על `bookPhoto` לפני ההצמדה, או להגדיר את המשתנה דרך `el.style.setProperty('--hero-img', ...)` (ה־`h` לא תומך ב־`style` כ־object, ולכן יש לתקן גם את המנגנון).

2. [ביצועים] site/src/js/11-home-glance.js: `netMap` (פונקציית ה־force layout) | לולאת `for (var it = 0; it < 260; it++)` עם `list.forEach` מקונן (O(N²) בכל איטרציה) רצה סנכרונית ב־main thread בכל רינדור של עמוד ה־glance. עבור 50 חברים: 260 * 2500 = 650,000 פעולות, גורם ל־jank של 100–300ms. | יש להעביר את החישוב ל־Web Worker, או להגביל את מספר האיטרציות (למשל 50) עם `requestAnimationFrame` מפורק, או לחשב את המיקום פעם אחת ולשמור אותו ב־`ui`/`state`.

3. [ביצועים] site/src/js/11-home-glance.js: `netMap` (סוף הפונקציה, `requestAnimationFrame` loop) | לולאת `requestAnimationFrame` רצה עד שה־SVG מוסר מה־DOM (`svg.isConnected` false). אם `renderMain()` נקרא שוב (למשל עקב `glStatsEnsure` → `renderMain()`), ה־SVG הישן מוסר אבל ה־rAF loop הישן ממשיך לרוץ עד ש־`t > 2000` (2 שניות), ובזמן הזה הוא מנסה לעדכן אלמנטים שנוסרו. בנוסף, אין `cancelAnimationFrame` – כל רינדור חדש יוצר loop חדש. | יש לשמור את ה־rAF id (`var rafId`) ולבטל אותו ב־`MutationObserver` או ב־`beforeunload`, או לבדוק `svg.isConnected` לפני כל `draw` ולשבור את הלולאה מיידית (לא רק אחרי 2 שניות).

4. [אבטחה/פרטיות] site/src/js/20-ai-privacy.js: `aiText` | הפונקציה מחליפה שמות מלאים בטקסט לפני שליחה ל־AI, אבל לא מטפלת בשמות שמופיעים בתוך מחרוזות מורכבות (למשל "ר׳ יוסף" כששם המשתמש הוא "יוסף"). בנוסף, `aiMask` נבנית פעם אחת ב־`aiBegin` ולא מתעדכנת אם `state.users` משתנה במהלך ה־session. | יש לבדוק גם תבניות של "ר׳ [שם]" ו"הרב [שם]", ולבנות את ה־mask מחדש בכל `aiBegin` (לא רק אם `aiMask` null).

5. [ממשק] site/src/js/11-home-glance.js: `glCard` (פונקציית `build`) | כשהמשתמש לוחץ על כפתור תקופה (`glPeriodSeg`), נקרא `el.replaceWith(build())` – כלומר כל ה־card נבנה מחדש, כולל כל ה־DOM בתוכו. אם יש טקסט שנכתב או מצב UI (למשל focus על כפתור), הוא אובד. | יש לשמור את ה־period ב־`ui.glancePer[key]` ולעדכן רק את ה־body של ה־card, לא את כל ה־section.

6. [תוכן] site/src/js/11-home-glance.js: `welcomeModal` (step 1) | הטקסט "מה אתה לומד, או מה מעניין אותך. החברים יראו אותו מתחת לשמך. לא חובה." פונה ביחיד, אבל "החברים יראו אותו" – "החברים" ברבים. לפי הכלל, יש לפנות לחבר ביחיד, אבל כאן מדובר על קבוצה (החברים), אז זה תקין. **אין בעיה.** (מוחק)

7. [עיצוב] site/src/css/03-reading-home-cards.css: `.mo-card::before` (שורה עם `background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent) 85%, transparent) 30%, var(--accent) 50%, ...)`) | גרדיאנט כחול עם `clip-path: ellipse` – זה נראה כמו "תבנית AI" (גרדיאנטים, אפקטים ויזואליים מורכבים) בניגוד לעיצוב הרצוי (כחול מלא `#23405e`, נגיעות זהב עדין `#a3814c`). | יש להחליף את הגרדיאנט בקו ישר בצבע `var(--accent)` או `var(--gilt)`, ללא `clip-path`.

8. [ביצועים] site/src/js/11-home-glance.js: `renderUnread` | הפונקציה קוראת ל־`allItems()` פעמיים (פעם אחת ב־`forEach` הראשון, פעם שנייה ב־`places.forEach` דרך `countNew`/`threadNew`). `allItems()` כנראה בונה מחדש את הרשימה בכל קריאה. | יש לשמור את התוצאה של `allItems()` במשתנה מקומי (`var items = allItems()`) ולהשתמש בו פעמיים.

9. [אבטחה] site/src/js/11-home-glance.js: `quickShare` (פונקציית `send`) | `ta.value` (טקסט של המשתמש) מוזרק ל־`state.threads` ללא sanitization. אם `ta` הוא `contenteditable` (עקב `rich: true` ב־`draftInput`), הטקסט יכול להכיל HTML. | יש לוודא ש־`ta.value` הוא טקסט מוסר (למשל `ta.textContent` אם `contenteditable`, או `cleanPaste` אם יש כזו).

10. [ממשק] site/src/js/11-home-glance.js: `renderGlance` | העמוד מכיל 9+ כרטיסים (week, chiddush, quotes, likes, given, posts, tagged, newest, sim, map) בבת אחת. זה עומס ויזואלי גדול, והמשתמש לא יודע איפה להתחיל. | יש לחלק את העמוד ל־tabs או ל־accordion, או להציג רק 3–4 כרטיסים בולטים עם "עוד" לשאר.
