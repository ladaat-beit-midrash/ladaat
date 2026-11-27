// "the critic before Moshe" (ai-team.js --mode critic; the structure review, recommendation 4, stage A, the manager approved 27.11.2026).
// Two fixed proposals: one that breaks most rules (gradient, a coloured bar, an emoji, an arrow, plural, "רשת חברתית", an engine's name,
// three full blue buttons), and the pasted-key bubble Moshe approved on 27.11. The first must get a list, the second "עובר".
// A real call to the free Gemini (two calls), so run it on purpose, not in every deploy:  node site/tools/tests/critic-test.js
const path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const ask = (f) => execFileSync("node", [path.join(ROOT, "site/tools/ai-team.js"), "--mode", "critic", "--task", path.join("site/tools/tests/critic", f)], { cwd: ROOT, encoding: "utf8" })
  .split("\n").filter((l) => l && !/^(מזהה|נשמר|שים לב):/.test(l)).join("\n").trim();
let bad = 0;
const b = ask("bad.md"), items = b.split("\n").filter((l) => /^\d+\./.test(l)).length;
const need = [/גרדיאנט|gradient/i, /אימוג|🚀/, /חץ|←/, /יחיד|אתם|בואו/, /רשת חברתית|הרשת החברתית/, /Gemini|מנוע/];
const miss = need.filter((re) => !re.test(b));
if (items < 5 || miss.length) { bad++; console.log("נכשל: ההצעה הגרועה קיבלה " + items + " פריטים, חסרים: " + miss.join(", ") + "\n" + b); }
else console.log("1. ההצעה הגרועה: " + items + " הפרות, כולל גרדיאנט, אימוג'י, חץ, לשון רבים, ״רשת חברתית״ ושם מנוע");
const g = ask("good.md");
if (g !== "עובר") { bad++; console.log("נכשל: הבועה שמשה אישר לא עברה:\n" + g); } else console.log("2. הבועה שמשה אישר ב-27.11: עובר");
if (bad) process.exit(1);
console.log("המבקר שלפני משה: הבדיקה עברה");
