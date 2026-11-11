// The weekly run of the database tests on the STAGING project (api.js refuses the live site): every suite of sql-tests.js, in an order
// where each leaves staging as the next one expects, then the newest updates applied again, so staging ends as the live site is.
// One line goes to משרד\סיכומים\בדיקות-שבועיות.md (the daily review reads it); exit 1 when a suite failed.
// Run: node site\tools\staging\weekly.js        (the manager schedules it, once a week)
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { STAGING, sql, ROOT } = require("./api");
const LOG = path.join(ROOT, "משרד", "סיכומים", "בדיקות-שבועיות.md");
// 57 first (it takes 57 and 59 off and on again, and 58's married trigger with them); "order" then rebuilds 57, 58, 59 in their order;
// 62 puts back update-62's search, so the updates after it are applied again at the end
const SUITES = ["54", "55", "57", "58", "order", "61", "62", "66", "81"];
const AFTER = ["update-58.sql", "update-66.sql", "update-78.sql", "update-79.sql", "update-81.sql", "update-89.sql"];   // 89: unread_counts by 90 days, after 62 put back its own
const stamp = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });

(async () => {
  const results = [];
  for (const s of SUITES) {
    const r = spawnSync(process.execPath, [path.join(__dirname, "sql-tests.js"), s], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
    const out = (r.stdout || "") + (r.stderr || "");
    const bad = (out.match(/^נכשל/gm) || []).length + (r.status && !/^נכשל/m.test(out) ? 1 : 0);
    results.push({ s, bad, first: (out.split("\n").find((l) => /^נכשל/.test(l)) || (r.status ? out.trim().split("\n").pop() : "")).slice(0, 120) });
    console.log((bad ? "נכשל  " : "עובר  ") + s + (bad ? " · " + results[results.length - 1].first : ""));
  }
  const again = [];
  for (const f of AFTER) {
    const p = path.join(ROOT, "site", "db", f);
    if (!fs.existsSync(p)) continue;
    try { await sql(STAGING, fs.readFileSync(p, "utf8")); again.push(f.replace(/^update-|\.sql$/g, "")); }
    catch (e) { results.push({ s: f, bad: 1, first: "applying it again failed: " + e.message.slice(0, 100) }); }
  }
  const failed = results.filter((x) => x.bad);
  const line = "- " + stamp + " · " + (failed.length ? "**נכשל** · " + failed.map((x) => x.s + ": " + x.first).join("; ") : "עבר") +
    " · " + SUITES.length + " חבילות (" + SUITES.join(", ") + "), ועדכונים " + again.join(", ") + " הורצו שוב\n";
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# בדיקות שבועיות של מסד הנתונים\n\nבכל שבוע כל חבילות sql-tests.js רצות על סביבת הניסיון. שורה לכל ריצה, החדשה למטה.\n\n");
  fs.appendFileSync(LOG, line);
  console.log(line.trim());
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
