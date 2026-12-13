// עוזר AI, ניתוב ההלכה לסעיף: routeHalacha מתוך ai/index.ts. 8 שאלות הליבה לסעיף שלהן, ואחריהן כל מאגר ההלכה, בדיוק בבדיקה של ״הלכה״
// (הלכה-ניתוב-בדיקה.js, 13.12.2026), עם הפונקציה שבקוד במקום שלהם. ניתוב שגוי אחד נכשל. בלי רשת.   node site\tools\tests\ai-hal-route.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const { routeHalacha } = new Function(strip(cut("// LIBRARY-START", "// LIBRARY-END") + "\n" + cut("function routeHalacha(", "const HAL_PART"), { mode: "transform" }) + "; return { routeHalacha };")();
const DIR = path.join(ROOT, "משרד", "עוזר-AI", "הלכה");
const Q = JSON.parse(fs.readFileSync(path.join(DIR, "שאלות.json"), "utf8"));
const CORE = { 2: "אוח:188:6", 6: "אוח:117:5", 9: "אוח:184:4", 13: "אוח:206:1", 17: "אוח:58:1", 20: "אוח:167:8", 22: "אוח:294:1", 32: "אוח:118:1" };
let bad = 0;
for (const [n, want] of Object.entries(CORE)) { const q = (Q.find((x) => x.n === +n) || {}).q; const got = q ? routeHalacha(q) : null; if (got !== want) { bad++; console.log("נכשל  ליבה " + n + ": " + got + " (צריך " + want + ")"); } }
console.log(bad ? "ליבה: " + bad + " נכשלו" : "ליבה: 8 מתוך 8");
if (bad) process.exit(1);
// their own check of the whole bank, with our routeHalacha
const file = fs.readFileSync(path.join(DIR, "הלכה-ניתוב-בדיקה.js"), "utf8");
const body = file.slice(file.indexOf("if (require.main !== module) return;") + "if (require.main !== module) return;".length);
new Function("fs", "path", "__dirname", "routeHalacha", body)(fs, path, DIR, routeHalacha);
