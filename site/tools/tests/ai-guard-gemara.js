// עוזר AI, עצירת המצאות בגמרא: guardGemara מתוך ai/index.ts, על 17 המקרים של ״גמרא ומשנה״ (בדיקת-המצאות.js, 13.12.2026), ובהם שלוש
// ההמצאות של 180 בחי. המקרים נלקחים מקובץ העובד, והעובדות המלאות (כולל ראשי הדיבורים) מגמרא-עובדות.json. בלי רשת.
//   node site\tools\tests\ai-guard-gemara.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error("missing " + a); return src.slice(i, j); };
const GG = new Function(strip(cut("// LIBRARY-START", "// LIBRARY-END") + "\n" + cut("const GG = (() =>", "// ---------- מאתר המקום, שכבה 4"), { mode: "transform" }) + "; return GG;")();
const FACTS = JSON.parse(fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "מפת-הספרייה", "גמרא-עובדות.json"), "utf8"));
const cases = fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "גמרא-ומשנה", "בדיקת-המצאות.js"), "utf8");
const a = cases.indexOf("// ---------- המקור"), b = cases.indexOf("\n];", cases.indexOf("const T = [", a)) + 3;
const T = new Function(cases.slice(a, b) + "; return T;")();
let bad = 0;
for (const [name, ans, read, mustKeep, mustDrop, mine] of T) {
  const r = GG.guardGemara(ans, read, mine || "", FACTS);
  const miss = mustKeep.filter((x) => !r.text.includes(x)), left = mustDrop.filter((x) => r.text.includes(x));
  if (miss.length || left.length) { bad++; console.log("נכשל  " + name + " · חסר: " + JSON.stringify(miss) + " · נשאר: " + JSON.stringify(left)); }
}
console.log(bad ? bad + " מתוך " + T.length + " נכשלו" : T.length + " מתוך " + T.length + " עברו");
process.exit(bad ? 1 : 0);
