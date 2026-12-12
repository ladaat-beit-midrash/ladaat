// עוזר AI, אימות ציטוטים: verifyAgainst בתוך protectConv, ואחריו quoteGate, כולם מתוך ai/index.ts, על 22 המקרים של ״כנות ואימות״
// (בדיקות-ציטוטים.js, 13.12.2026). המקרים והשופט נלקחים מקובץ העובד. בלי רשת.   node site\tools\tests\ai-quote-gate.js
const fs = require("fs"), path = require("path");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const i = src.indexOf("const RULING_RE"), j = src.indexOf("const AI_FALLBACK_FAIL");
const { verifyAgainst, quoteGate, protectConv } = new Function(strip(src.slice(i, j), { mode: "transform" }) + "; return { verifyAgainst, quoteGate, protectConv };")();
const log = console.log; console.log = () => {};
const { CASES, judge } = require(path.join(ROOT, "משרד", "עוזר-AI", "כנות-ואימות", "בדיקות-ציטוטים.js"));
console.log = log; process.exitCode = 0;
let bad = 0;
for (const c of CASES) {
  const conv = (c.mine || "") + "\n" + (c.talk || "");
  const t = c.mat ? protectConv(c.text, conv, (x) => verifyAgainst(x, c.mat) || x) : c.text;
  const out = quoteGate(t, { mat: c.mat, mine: c.mine, talk: c.talk });
  const why = judge(c, out);
  if (why.length) { bad++; console.log("נכשל  " + c.id + " " + c.name + ": " + why.join("; ")); }
}
console.log(bad ? bad + " מתוך " + CASES.length + " נכשלו" : CASES.length + " מתוך " + CASES.length + " עברו");
process.exit(bad ? 1 : 0);
