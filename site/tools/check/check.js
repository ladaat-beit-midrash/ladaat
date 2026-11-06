// the code checker: node site\tools\check\check.js        (--static: without the live database)
// prints a short report in Hebrew, saves the full one to משרד\ביקורת\דוח-בודק.md, and exits with 1 when a check failed
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..", "..", "..");
const results = require("./static.js")(root);
let liveError = null;
if (!process.argv.includes("--static")) {
  try { results.push(...require("./live.js")(root)); } catch (e) { liveError = e.message; }
}
const count = (s) => results.filter((r) => r.state === s).length;
const mark = { fail: "נכשל", warn: "אזהרה", pass: "תקין" };
const when = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" }).format(new Date());
const head = `נבדק ${results.length}: ${count("pass")} תקין, ${count("warn")} אזהרה, ${count("fail")} נכשל`;

const console_ = [`בודק הקוד של לדעת · ${when}`, head];
if (liveError) console_.push("הבדיקה מול המסד החי לא רצה: " + liveError);
for (const r of results.filter((x) => x.state === "fail")) {
  console_.push(`נכשל: ${r.title}`);
  for (const w of r.where.slice(0, 3)) console_.push(`   ${w}`);
  if (r.where.length > 3) console_.push(`   ועוד ${r.where.length - 3}`);
}
const md = [`# דוח בודק הקוד`, ``, `הורץ ב-${when}. ${head}.`, ``];
if (liveError) md.push(`**הבדיקה מול המסד החי לא רצה:** ${liveError}`, ``);
md.push(`הדוח נכתב מחדש בכל הרצה. הסבר על הממצאים והתיקונים: \`ביקורת-קוד.md\`.`, ``);
for (const s of ["fail", "warn", "pass"]) {
  const list = results.filter((r) => r.state === s);
  if (!list.length) continue;
  md.push(`## ${mark[s]} (${list.length})`, ``);
  for (const r of list) {
    md.push(`### ${r.title}`, `- **למה זה חשוב:** ${r.why}`);
    if (r.where.length) { md.push(`- **איפה:**`); for (const w of r.where) md.push(`  - ${/[`]/.test(w) || /[א-ת]/.test(w) ? w : "`" + w + "`"}`); }
    md.push(``);
  }
}
const dir = path.join(root, "משרד", "ביקורת");
if (!process.argv.includes("--no-report")) {   // the deploy gate reads only the summary, and must not replace the full report with a shorter one
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "דוח-בודק.md"), md.join("\n"));
  console_.push("הדוח המלא: משרד\\ביקורת\\דוח-בודק.md");
}
console.log(console_.join("\n"));
process.exit(count("fail") ? 1 : 0);
