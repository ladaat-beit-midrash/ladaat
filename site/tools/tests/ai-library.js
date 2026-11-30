// עוזר AI, מפת הספרייה בקוד: הבלוק LIBRARY תואם לטבלאות המאושרות, ו-libIndexHit מוצא את המקום המרכזי (שכבה 3) ולא ממציא. בלי רשת.
//   node site\tools\tests\ai-library.js
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { stripTypeScriptTypes: strip } = require("module");
const ROOT = path.join(__dirname, "..", "..", "..");
try { execFileSync(process.execPath, [path.join(ROOT, "site", "tools", "library-build.js"), "--check"], { stdio: "pipe" }); }
catch (e) { console.log(String(e.stdout || e.message).trim()); process.exit(1); }
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "ai", "index.ts"), "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); return src.slice(i, j); };
const code = cut("// LIBRARY-START", "// ---------- מאתר המקום, שכבה 4") + "\n" + cut("const REF = (() =>", "// (גמרא 3ב 2,");
const { libIndexHit, REF } = new Function(strip(code, { mode: "transform" }) + "; return { libIndexHit, REF };")();
let bad = 0;
const T = [
  ["במסכת בבה קמא, מה זה מבעה?", "bavli-bava-kamma", "3b"],   // live 177, 8: a responsum came instead of the Gemara
  ["מה זה מבעה בבבא קמא?", "bavli-bava-kamma", "3b"],
  ["מה זה צמצום?", null], ["שכחתי יעלה ויבוא בשחרית, מה עושים?", null], ["מי היה הרב קוק?", null],
];
for (const [q, book, place] of T) {
  const pr = REF.parseRef(q);
  const h = libIndexHit(q, pr?.book && !/^משנה /.test(pr.book) ? pr.book : "");
  const ok = book ? !!h && h.book === book && h.place === place : !h;
  if (!ok) bad++;
  console.log((ok ? "עבר " : "נכשל") + "  ״" + q + "״ → " + (h ? h.book + " " + h.place : "אין"));
}
console.log(bad ? bad + " נכשלו" : "כל הבדיקות עברו");
process.exit(bad ? 1 : 0);
