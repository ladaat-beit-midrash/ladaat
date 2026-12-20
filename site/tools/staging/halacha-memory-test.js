// שאלה שהטבלה המאושרת של ההלכה יודעת את מקומה לא נענית מהזיכרון (צוות המחשב, 20.12.2026). מריץ את routeHalacha עצמה, מתוך index.ts.
//   node site/tools/staging/halacha-memory-test.js
const fs = require("fs"), path = require("path"), strip = require("module").stripTypeScriptTypes;
const ROOT = path.join(__dirname, "../../.."), src = fs.readFileSync(path.join(ROOT, "site/functions/ai/index.ts"), "utf8");
const LIBRARY = JSON.parse(src.match(/const LIBRARY[^=]*= (\{.*\});?\r?\n\/\/ LIBRARY-END/)[1]);
const i = src.indexOf("function routeHalacha"), fn = strip(src.slice(i, src.indexOf("\n}", i) + 2));
const HAL_LOMDUT = eval(src.match(/const HAL_LOMDUT = (\/.*\/);/)[1]), plain = (q) => q.replace(/[֑-ׇ"״'׳]/g, "");
const routeRaw = new Function("LIBRARY", fn + "\nreturn routeHalacha;")(LIBRARY), routeHalacha = (q) => HAL_LOMDUT.test(plain(q)) ? null : routeRaw(q);
let bad = 0; const t = (ok, m) => { if (!ok) bad++; console.log((ok ? "עבר " : "נכשל") + " | " + m); };
for (const [q, want] of [["אכלתי גבינה. מתי אפשר לאכול בשר?", "יוד:89:2"], ["אחרי גבינה, מתי מותר בשר?", "יוד:89:2"], ["כמה שעות מחכים בין בשר לחלב?", "יוד:89:1"]]) t(routeHalacha(q) === want, q + " → " + routeHalacha(q));
// the line that uses it stands before the memory routes answer
t(/\["strong", "answer", "reason", "web"\]\.includes\(what\) && !HAL_LOMDUT\.test\(.*\) && routeHalacha\(mineText\)/.test(src), "הניתוב מחובר");
// no question of עיון or מחשבה in the approved bank is taken by it, and no ordinary message
const B = path.join(ROOT, "משרד/עוזר-AI/מאגר"), files = [...fs.readdirSync(B).filter((f) => /^עיון.*\.jsonl$/.test(f)).map((f) => path.join(B, f)), ...fs.readdirSync(path.join(B, "מחשבה")).filter((f) => /\.jsonl$/.test(f)).map((f) => path.join(B, "מחשבה", f))];
const qs = files.flatMap((f) => fs.readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)["שאלה"])), taken = qs.filter((q) => routeHalacha(q));
t(!taken.length, "שאלות עיון ומחשבה שנחטפו: " + taken.length + " מתוך " + qs.length + (taken.length ? "\n  " + taken.slice(0, 6).join("\n  ") : ""));
for (const q of ["מה שלומך היום?", "תכתוב לי ברכה ליום הולדת", "איך מכינים עוגת גבינה?", "תודה רבה על העזרה"]) t(!routeHalacha(q), q);
// a place of the member's own: a numeral that stands alone, not the end of a sentence
for (const name of ["ownPlace", "PLACE_RE"]) {
  const m = src.match(new RegExp("const " + name + " = (/.*/)(?:\\.test\\(mineText\\))?;")), re = eval(m[1]);
  for (const q of ["אכלתי גבינה. מתי אפשר לאכול בשר?", "שכחתי יעלה ויבוא. מה עושים?", "יש לי שאלה: מתי מדליקים?", "שלום. מה שלומך?"]) t(!re.test(q), name + " לא מקום: " + q);
  for (const q of ["מה כתוב בבבא מציעא כא. על יאוש?", "בבא קמא ג: מבעה", "תוספות שבת קנז: ד״ה", "ברכות ב. מאימתי", "סימן קפח מה הדין", "דף טו: מה הפירוש"]) t(re.test(q), name + " מקום: " + q);
}
console.log(bad ? bad + " נכשלו" : "הכול עבר"); process.exit(bad ? 1 : 0);
