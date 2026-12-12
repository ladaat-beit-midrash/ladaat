// עוזר AI, שמות הקודש: holyNames מתוך ai/index.ts, על המקרים של ״לשון ורוח״ (שמות-קודש.js, 13.12.2026). בלי רשת.
//   node site\tools\tests\ai-holy-names.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const i = src.indexOf("const HN = (() =>"), j = src.indexOf("})();", i) + 5;
const HN = new Function(strip(src.slice(i, j), { mode: "transform" }) + "; return HN;")();
const file = fs.readFileSync(path.join(ROOT, "משרד", "עוזר-AI", "לשון-ורוח", "שמות-קודש.js"), "utf8");
const a = file.indexOf("const cases = ["), b = file.indexOf("\n  ];", a);
const cases = new Function("return " + file.slice(file.indexOf("[", a), b + 4).trim().replace(/;$/, ""))();
let bad = 0;
for (const [name, input, opt, want] of cases) { const got = HN.holyNames(input, opt); if (got !== want) { bad++; console.log("נכשל  " + name + ": " + JSON.stringify(got) + " במקום " + JSON.stringify(want)); } }
console.log(bad ? bad + " מתוך " + cases.length + " נכשלו" : cases.length + " מתוך " + cases.length + " עברו");
process.exit(bad ? 1 : 0);
