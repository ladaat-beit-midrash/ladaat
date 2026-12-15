ניתוח יומן הסריקה האינטראקטיבית.
An automated sweep on STAGING (headless Chrome, a test member) visited every page of a Hebrew desktop web app, typed 13 kinds of edge-case input into every visible text box (long Hebrew, bidi, niqqud, emoji ZWJ, RTL override, zero-width, HTML-like, long word, Arabic...) WITHOUT sending, and clicked every visible non-dangerous button, recording console errors, failed requests, horizontal overflow and dead buttons (no DOM change at all).
RESULTS PER PAGE:
בית: opened=true, clicked=3, skipped(dangerous)=1, dead=0, boxes=1, box problems=0, overflow={"pageScrollX":false,"wide":[]}
הפורום: opened=true, clicked=19, skipped(dangerous)=12, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
מפגשים: opened=true, clicked=3, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: לא נקראו: opened=true, clicked=2, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: השראות: opened=true, clicked=3, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: בית המדרש במבט: opened=true, clicked=17, skipped(dangerous)=2, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: קבוצת בדיקה לחיצות: opened=true, clicked=4, skipped(dangerous)=4, dead=0, boxes=2, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: מחשבה: opened=true, clicked=11, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: שירה וסיפור: opened=true, clicked=11, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: כללי: opened=true, clicked=11, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: סוגיות: opened=true, clicked=8, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: הלכה: opened=true, clicked=10, skipped(dangerous)=3, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: מקרא: opened=true, clicked=10, skipped(dangerous)=5, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: מועדים: opened=true, clicked=11, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: אקטואליה: opened=true, clicked=10, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: לנשואים: opened=true, clicked=11, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: חברותא: opened=true, clicked=0, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: חברי בית המדרש: opened=true, clicked=1, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: קרדיטים ל-AI: opened=true, clicked=2, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: מדריך לאתר: opened=true, clicked=17, skipped(dangerous)=13, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: פנייה להנהלה: opened=true, clicked=3, skipped(dangerous)=13, dead=0, boxes=2, box problems=0, overflow={"pageScrollX":false,"wide":[]}
חשבון: הפרופיל שלי: opened=true, clicked=5, skipped(dangerous)=3, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
חשבון: שמורים: opened=true, clicked=1, skipped(dangerous)=1, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
חשבון: טיוטות: opened=true, clicked=2, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צד: מאמרים ודיונים: opened=false, clicked=0, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow=null
צד: מפגשים: opened=false, clicked=0, skipped(dangerous)=0, dead=0, boxes=0, box problems=0, overflow=null
חשבון: הגדרות אישיות: opened=true, clicked=6, skipped(dangerous)=3, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
כתיבה חדשה: opened=true, clicked=18, skipped(dangerous)=7, dead=0, boxes=2, box problems=0, overflow={"pageScrollX":false,"wide":[]}
דיון: opened=true, clicked=9, skipped(dangerous)=7, dead=0, boxes=1, box problems=0, overflow={"pageScrollX":false,"wide":[]}
צאט צף: opened=true, clicked=21, skipped(dangerous)=34, dead=0, boxes=2, box problems=0, overflow={"pageScrollX":false,"wide":[]}
חיפוש: opened=true, clicked=2, skipped(dangerous)=5, dead=0, boxes=1, box problems=0, overflow={"pageScrollX":false,"wide":[]}
פעמון: opened=true, clicked=1, skipped(dangerous)=40, dead=0, boxes=0, box problems=0, overflow={"pageScrollX":false,"wide":[]}
DISTINCT ERRORS:
מפגשים · btn ✦ הכנת דף מקורות | http 404 | OPTIONS https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources
מפגשים · btn ✦ הכנת דף מקורות | console | Access to fetch at 'https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources' from origin 'https://ladaat-staging.ml364412435.workers.d
מפגשים · btn ✦ הכנת דף מקורות | failed | https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources net::ERR_FAILED
מפגשים · btn ✦ הכנת דף מקורות | console | Failed to load resource: net::ERR_FAILED
צד: השראות · btn שבת קלג ע״ב | console | Access to fetch at 'https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources' from origin 'https://ladaat-staging.ml364412435.workers.d
צד: השראות · btn שבת קלג ע״ב | failed | https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources net::ERR_FAILED
צד: השראות · btn שבת קלג ע״ב | console | Failed to load resource: net::ERR_FAILED
צד: השראות · btn שבת קלג ע״ב | http 404 | OPTIONS https://qhyjtqyjidvyjxcjhcnx.supabase.co/functions/v1/sources
NOTE: the sources function 404 was a staging deployment gap (now deployed). Two sidebar items were not opened because they are hidden by design.
TASK: in English, (1) what do these results prove and NOT prove (coverage gaps of this sweep method), (2) the 6 most valuable additional checks to run next time, concrete. Numbered, short.