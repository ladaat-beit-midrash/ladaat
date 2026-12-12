// עוזר AI, הוראות החבר: ASKR ו-askNote מתוך ai/index.ts. השאלות שאסור לתפוס כהוראה (MUST_NOT של ״לשון ורוח״, הוראות-חבר-בדיקה.js) לא מוסיפות
// הוראה, והדוגמאות של כל הוראה (הוראות-חבר.json) נתפסות (לשון ורוח, 13.12.2026; בחי, ״בקיצור שולחן ערוך״ נתפס כ״בקצרה״). בלי רשת.
//   node site\tools\tests\ai-ask-forms.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const longLine = src.split("\n").find((l) => l.startsWith("const LONG_ASK = "));
const code = longLine + "\n" + cut("const ASKR: Record<string, RegExp> = {", "function systemFor(");
const { ASKR, askNote } = new Function(strip(code, { mode: "transform" }) + "; return { ASKR, askNote };")();
const MAP = path.join(ROOT, "משרד", "עוזר-AI", "מפת-הספרייה");
const t = fs.readFileSync(path.join(MAP, "הוראות-חבר-בדיקה.js"), "utf8");
const a = t.indexOf("const MUST_NOT = ["), b = t.indexOf("];", a);
const MUST_NOT = new Function("return " + t.slice(t.indexOf("[", a), b + 1))();
const data = JSON.parse(fs.readFileSync(path.join(MAP, "הוראות-חבר.json"), "utf8"));
let bad = 0, n = 0;
for (const q of MUST_NOT) { n++; const note = askNote(q); if (note) { bad++; console.log("נכשל  נתפס בטעות: " + q + " → " + note.split("\n")[1]); } }
for (const p of data.patterns || []) {
  const id = String(p.id || "");
  if (!ASKR[id]) continue;
  for (const ex of p.examples || []) { n++; if (!ASKR[id].test(ex)) { bad++; console.log("נכשל  " + id + " לא תפס: " + ex); } }
}
console.log(bad ? bad + " מתוך " + n + " נכשלו" : n + " מתוך " + n + " עברו");
process.exit(bad ? 1 : 0);
