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
// every update from 57 up, in order (16.12.2026): the suites above apply old updates (57, 59, 58...) over a structure that has since moved on,
// and a short list of "the newest" left staging with old policies and grants (members could not log in, 23 privacy leaks). All of them again
// puts back what the later updates made. Updates that cannot run on staging (no pg_cron there; a return type that already moved on) are noted, not failures
const NUM = (f) => +f.match(/update-(\d+)/)[1];
const AFTER = fs.readdirSync(path.join(ROOT, "site", "db")).filter((f) => /^update-\d+\.sql$/.test(f) && NUM(f) >= 57).sort((x, y) => NUM(x) - NUM(y));
const { repointLive, BENIGN } = require("./repoint-live");
const stamp = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });

(async () => {
  const results = [];
  for (const s of SUITES) {
    const r = spawnSync(process.execPath, [path.join(__dirname, "sql-tests.js"), s], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, env: { ...process.env, LADAAT_NO_REAPPLY: "1" } });
    const out = (r.stdout || "") + (r.stderr || "");
    const bad = (out.match(/^נכשל/gm) || []).length + (r.status && !/^נכשל/m.test(out) ? 1 : 0);
    results.push({ s, bad, first: (() => { const ls = out.split("\n"), i = ls.findIndex((l) => /^נכשל/.test(l)); return (i >= 0 ? ls[i] + " " + (ls[i + 1] || "").trim() : (r.status ? out.trim().split("\n").pop() : "")).slice(0, 260); })() });
    console.log((bad ? "נכשל  " : "עובר  ") + s + (bad ? " · " + results[results.length - 1].first : ""));
  }
  const again = [];
  for (const f of AFTER) {
    const p = path.join(ROOT, "site", "db", f);
    if (!fs.existsSync(p)) continue;
    try { await sql(STAGING, fs.readFileSync(p, "utf8")); again.push(f.replace(/^update-|\.sql$/g, "")); }
    catch (e) { if (!BENIGN.test(e.message)) results.push({ s: f, bad: 1, first: "applying it again failed: " + e.message.slice(0, 100) }); }
  }
  // the updates bring back the functions that call the live project (pg_cron's jobs); on staging they point at staging (privacy-leaks.js checks it)
  try {
    await repointLive();
  } catch (e) { results.push({ s: "live-refs", bad: 1, first: "pointing the functions at staging failed: " + e.message.slice(0, 100) }); }
  // update-248 cannot run again on staging (profile_private's return type has moved on, so it stops before its grants), and the updates before it
  // (85, 93...) give prefs and is_inner back to every member: privacy-leaks.js then reports 2 leaks that live does not have (17.12.2026). Its grants alone, again
  try {
    await sql(STAGING, "begin; revoke select on public.profiles from anon, authenticated; grant select (id, name, title, bio, background, photo_url, is_admin, joined_at, learning_now, no_rank, removed_at, removed_by) on public.profiles to anon, authenticated; commit;");
  } catch (e) { results.push({ s: "profiles-grants", bad: 1, first: "restoring the profiles grants failed: " + e.message.slice(0, 100) }); }
  // staging against the live site, read-only (drift.js, 20.12.2026): what the live site has and staging lost is a failure, so it is seen the same night
  try {
    const d = await require("./drift").check();
    if (d.missing.length) results.push({ s: "drift", bad: 1, first: "חסרים באתר הניסיון " + d.missing.length + " פריטים שיש בחי: " + d.missing.slice(0, 4).join(", ") });
  } catch (e) { console.log("(בדיקת ההשוואה לחי לא רצה: " + e.message.slice(0, 80) + ")"); }
  const failed = results.filter((x) => x.bad);
  const line = "- " + stamp + " · " + (failed.length ? "**נכשל** · " + failed.map((x) => x.s + ": " + x.first).join("; ") : "עבר") +
    " · " + SUITES.length + " חבילות (" + SUITES.join(", ") + "), ו-" + again.length + " עדכונים (57 ומעלה) הורצו שוב\n";
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# בדיקות שבועיות של מסד הנתונים\n\nבכל שבוע כל חבילות sql-tests.js רצות על סביבת הניסיון. שורה לכל ריצה, החדשה למטה.\n\n");
  fs.appendFileSync(LOG, line);
  console.log(line.trim());
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
