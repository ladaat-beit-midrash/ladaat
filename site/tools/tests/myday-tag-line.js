// לדעת · ״ממתין לך״ ב״היום שלי״: תיוג עמוק בהודעה ארוכה מוצג במילים שסביבו, ולא בפתיחת ההודעה
// (יוסי, 14.12.2026: ״איפה בדיוק הוא תייג אותי?״, התיוג היה בתו 335 מתוך 389, והשורה הראתה את 90 הראשונים). בלי דפדפן.
//   node site\tools\tests\myday-tag-line.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "src", "js", "36-openbook-wall.js"), "utf8");
const m = src.match(/var lineOf = (function \(x\) \{[\s\S]*?\n    \});/);
if (!m) { console.log("נכשל  אין lineOf ב-36-openbook-wall.js"); process.exit(1); }
const ME = "יוסי כהן";
const lineOf = new Function("plainShow", "snippet", "me", "mentionsMe", "return " + m[1])(
  (x) => x, (t, n) => (t.length > n ? t.slice(0, n) + "…" : t), () => ({ name: ME }), (p) => p.text.indexOf("@" + ME) !== -1);
let bad = 0;
const check = (name, text, want) => { const got = lineOf({ p: { text } }); const pass = want(got); if (!pass) bad++; console.log((pass ? "  ✓ " : "  ✗ ") + name + (pass ? "" : "  (" + got + ")")); };
const long = "@אברהם ברוורמן מצאתי באיזה ספר חסידות עתיק יומין שלרוב עותקו אינו נמצא בכתובים פסקא נפלאה ".repeat(4);
check("תיוג בסוף הודעה ארוכה: השורה מראה אותו", long + "ומה דעתך @" + ME + " על זה?", (g) => g.includes("@" + ME) && g.startsWith("…"));
check("תיוג בפתיחה: השורה כמו קודם", "@" + ME + " שלום, מה נשמע", (g) => g === "@" + ME + " שלום, מה נשמע");
check("תשובה בלי תיוג: הפתיחה", long, (g) => g.startsWith("@אברהם") && !g.startsWith("…"));
console.log(bad ? bad + " נכשלו" : "הכול עבר");
process.exit(bad ? 1 : 0);
