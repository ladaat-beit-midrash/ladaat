// עוזר AI, ״החלק הנכון בסעיף״: pickCase ו-checkAnswer מתוך ai/index.ts, על שאלות הבדיקה והתשובות של ״הלכה״ (חלק-נכון-בדיקה.js, 13.12.2026).
// הניסוחים נקראים מקובץ הבדיקה של העובד, כדי שתוספת שלו תיכנס לשער מיד. בלי רשת.   node site\tools\tests\ai-hal-cases.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const code = cut("// LIBRARY-START", "// LIBRARY-END") + "\n" + cut("const halP = ", "async function halachaAnswer(");
const { pickCase, checkAnswer } = new Function(strip(code, { mode: "transform" }) + "; return { pickCase, checkAnswer };")();
const DIR = path.join(ROOT, "משרד", "עוזר-AI", "הלכה");
const T = JSON.parse(fs.readFileSync(path.join(DIR, "חלק-נכון.json"), "utf8"));
const refOf = (place) => (T.sifim.find((x) => x.place === place) || {}).ref || place;
const cases = fs.readFileSync(path.join(DIR, "חלק-נכון-בדיקה.js"), "utf8");
const arr = (name) => { const a = cases.indexOf("const " + name + " = ["); const b = cases.indexOf("];", a); return new Function("return " + cases.slice(cases.indexOf("[", a), b + 1))(); };
let bad = 0, n = 0;
for (const [q, pl, want] of arr("Q")) { n++; const k = pickCase(q, refOf(pl)); const got = k ? k.c.id : null; if (got !== want) { bad++; console.log("נכשל  " + q.slice(0, 60) + " → " + got + " (צריך " + want + ")"); } }
for (const [ans, pl, q, want, name] of arr("A")) { n++; const r = checkAnswer(ans, refOf(pl), q); if (r.ok !== want) { bad++; console.log("נכשל  " + name + ": " + JSON.stringify(r)); } }
console.log(bad ? bad + " מתוך " + n + " נכשלו" : n + " מתוך " + n + " עברו");
process.exit(bad ? 1 : 0);
