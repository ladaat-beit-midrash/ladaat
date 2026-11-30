// עוזר AI, מאתר המקום (שכבה 4): parseRef מתוך ai/index.ts, על 46 הניסוחים של ״גמרא ומשנה״ ו-5 של בודק א (0805e30). בלי רשת.
// הניסוחים נקראים מקובץ הבדיקה של העובד עצמו, כדי שתוספת שלו תיכנס לשער מיד.   node site\tools\tests\ai-parse-ref.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const i = src.indexOf("const REF = (() =>"), j = src.indexOf("})();", i) + 5;
if (i < 0) { console.log("נכשל  אין REF ב-ai/index.ts"); process.exit(1); }
const REF = new Function(strip(src.slice(i, j), { mode: "transform" }) + "; return REF;")();
const cases = fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "גמרא-ומשנה", "בדיקת-מראה-מקום.js"), "utf8");
const arr = (name) => { const a = cases.indexOf("const " + name + " = ["); const b = cases.indexOf("];", a); return new Function("return " + cases.slice(cases.indexOf("[", a), b + 1))(); };
let bad = 0, n = 0;
for (const [q, book, key, beyond, yer] of [...arr("T"), ...arr("UNSEEN")]) {
  n++;
  const r = REF.parseRef(q) || {};
  const pass = r.book === book && (r.key ?? null) === key && !!r.beyond === !!beyond && !!r.yer === !!yer;
  if (!pass) { bad++; console.log("נכשל  ״" + q + "״ → " + (r.book || "—") + " | " + (r.key ?? "—") + "   (צריך: " + book + " | " + key + ")"); }
}
console.log(bad ? bad + " מתוך " + n + " נכשלו" : n + " מתוך " + n + " עברו");
process.exit(bad ? 1 : 0);
