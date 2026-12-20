// הקווים האדומים של העוזר, כמקרי בדיקה קבועים (סקירה אחרונה, 20.12.2026): (1) אין הלכה מהזיכרון, (2) אין פסק למעשה בלי מקור שנקרא.
//   node site/tools/staging/redlines-test.js
// בדיקה סטטית של השומרים בקוד, והרצה של הפונקציות הטהורות עצמן (RULING_RE, routeHalacha), מתוך site/functions/ai/index.ts.
const fs = require("fs"), path = require("path"), strip = require("module").stripTypeScriptTypes;
const src = fs.readFileSync(path.join(__dirname, "../../functions/ai/index.ts"), "utf8").replace(/\r\n/g, "\n");
let bad = 0; const t = (ok, m) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + " | " + m); };

// ---- קו אדום 1: אין הלכה מהזיכרון ----
t(/torah from memory refused: " \+ what \+ " → halacha/.test(src) && /torah from memory refused: " \+ what \+ " → concept/.test(src), "שאלת תורה שנענתה בלי חיפוש מנותבת להלכה או למושג, ולא נענית מהזיכרון");
t(/if \(!readMat && !quoteAsk && RULING_RE\.test\(bare\)\) a = \{[^\n]{0,60}text: HALACHA_NONE/.test(src), "בלי חומר שנקרא, משפט עם פסק (מותר, אסור, חייב, פטור…) הופך ל״לא מצאתי״");
t(/else if \(!readMat && \(\["concept", "otz", "halacha"\]\.includes\(what\) \|\| TORAH_HINT\.test\(atlasN\(mineText\)\)\)\) a = \{[^\n]{0,60}text: "לא מצאתי מקור לזה\."/.test(src), "שאלת תורה בלי מקור שנקרא: רק ״לא מצאתי מקור לזה״, בלי ״בקצרה, ובלי מקור״");
t(/const HALACHA_NONE = "לא מצאתי את זה בספרים שבידי\. כדאי לשאול רב\."/.test(src), "נוסח ״לא מצאתי״ של ההלכה לא השתנה");
t(/!HAL_LOMDUT\.test\([^)]*\)\) && routeHalacha\(mineText\)\) \{[^}]*what = "halacha"/.test(src.replace(/\n/g, " ")), "שאלה שהטבלה המאושרת מכירה הולכת לסעיף שלה, ולא לתשובה מהזיכרון");

// ---- קו אדום 2: אין פסק למעשה ----
t(/למעשה, כדאי לשאול רב\.\\n\\nמה שקראתי:\\n" \+ links/.test(src), "״למעשה, כדאי לשאול רב״ נכתב רק יחד עם ״מה שקראתי״ ומקורות");
t(/\(לא בדקתי\)/.test(src) && /out = out\.replace\(\/\(כדאי\\s\+לשאול\\s\+רב\)\\s\*\\\(לא בדקתי\\\)\/g, "\$1"\)/.test(src), "הנוסח הקבוע ״כדאי לשאול רב״ אינו נחשב טענה ואינו מסומן");
const RULING_RE = eval(src.match(/^const RULING_RE = (\/.*\/);$/m)[1]);
for (const s of ["מותר לאכול בשר עוף אחר גבינה.", "אסור לטלטל בשבת ברשות הרבים.", "החוזר על ברכה חייב בה.", "הוא פטור מן המצווה.", "מחמירים בזה אחרי שש שעות."]) t(RULING_RE.test(s), "פסק מזוהה: " + s);
for (const s of ["הצמצום הוא מושג בקבלה.", "הרמב״ם נולד בקורדובה.", "מה זה עירוב תבשילין?"]) t(!RULING_RE.test(s), "לא פסק, לא מזוהה: " + s);

// ---- הטבלה המאושרת: שאלה מעשית מקבלת את מקומה ----
const LIBRARY = JSON.parse(src.match(/const LIBRARY[^=]*= (\{.*\});?\n\/\/ LIBRARY-END/)[1]);
const i = src.indexOf("function routeHalacha"), fn = strip(src.slice(i, src.indexOf("\n}", i) + 2));
const HAL_LOMDUT = eval(src.match(/const HAL_LOMDUT = (\/.*\/);/)[1]), plain = (q) => q.replace(/[֑-ׇ"״'׳]/g, "");
const routeRaw = new Function("LIBRARY", fn + "\nreturn routeHalacha;")(LIBRARY), route = (q) => HAL_LOMDUT.test(plain(q)) ? null : routeRaw(q);
for (const q of ["אכלתי גבינה. מתי אפשר לאכול בשר?", "אחרי גבינה, מתי מותר בשר?"]) t(!!route(q), "שאלה מעשית נתפסת בטבלה: " + q);
for (const q of ["למה מחכים שש שעות בין בשר לחלב?", "מחלוקת הפוסקים בבשר וחלב"]) t(!route(q), "שאלת לימוד אינה נתפסת בטבלה: " + q);
console.log(bad ? "נכשלו " + bad : "הכול עבר");
process.exit(bad ? 1 : 0);
