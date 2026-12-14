// What must pass before anything goes up. site\deploy.ps1 runs it and stops on exit code 1.
//   - the behaviour tests of saving
//   - the code checker, without the live database. It may report only failures already known and listed in gate-known.txt: a new one stops the deploy
//   - no key in what is about to be committed, and a word if the code is not committed, because then this version could not be returned to
// After a failure listed here is fixed, delete its line from gate-known.txt.
const { spawnSync, spawn } = require("child_process"), fs = require("fs"), path = require("path");
const here = __dirname, root = path.resolve(here, "..", "..");
const run = (cmd, args) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
const problems = [];
// the tests and the checker at once (27.11.2026): each is its own process with nothing shared, so together they take as long as the longest
const runA = (cmd, args) => new Promise((res) => {
  const p = spawn(cmd, args, { cwd: root }); let stdout = "", stderr = "";
  p.stdout.on("data", (d) => (stdout += d)); p.stderr.on("data", (d) => (stderr += d));
  p.on("error", (e) => res({ status: 1, stdout, stderr: stderr + String(e) })); p.on("close", (status) => res({ status, stdout, stderr }));
});
const T = (f) => runA(process.execPath, [path.join(here, "tests", f)]);
(async () => {
const [tests, recent, inPlace, mailLink, rules, smartRefs, aiClean, registry, sqlPrivacy, check] = await Promise.all([
  T("save-queue.js"), T("recent-mode.js"), T("in-place.js"), T("mail-link.js"), T("save-rules.js"), T("smart-refs.js"), T("ai-clean.js"), T("ai-book-place.js"), T("ai-parse-ref.js"), T("ai-fix-sources.js"), T("ai-library.js"), T("library-refs.js"), T("ai-verify-against.js"), T("ai-hal-cases.js"), T("ai-quote-gate.js"), T("ai-guard-gemara.js"), T("ai-holy-names.js"), T("ai-ask-forms.js"), T("ai-hal-route.js"), T("ai-atlas.js"), T("library-schema.js"), T("table-registry.js"), T("sql-privacy.js"),
  runA(process.execPath, [path.join(here, "check", "check.js"), "--static", "--no-report"])]);

if (tests.status !== 0) problems.push("בדיקות השמירה נכשלו:\n" + tests.stdout.split("\n").filter((l) => /^נכשל|^ {7}/.test(l)).join("\n"));
if (recent.status !== 0) problems.push("בדיקות הקריאה החלקית נכשלו:\n" + recent.stdout.split("\n").filter((l) => /^נכשל|^ {7}/.test(l)).join("\n"));
if (inPlace.status !== 0) problems.push("השינוי במקום (שלב 2ב) לא זהה לבנייה מלאה:\n" + inPlace.stdout.split("\n").filter((l) => /^נכשל|^ {7}/.test(l)).join("\n"));
if (mailLink.status !== 0) problems.push("הקישור האישי במיילים לא בטוח:\n" + (mailLink.stdout || "").split("\n").filter((l) => /^נכשל/.test(l)).join("\n"));
if (rules.status !== 0) problems.push("בדיקות כללי השמירה נכשלו:\n" + rules.stdout.split("\n").filter((l) => /^נכשל|^ {7}/.test(l)).join("\n"));
if (smartRefs.status !== 0) problems.push("זיהוי המקורות נכשל:\n" + (smartRefs.stdout || smartRefs.stderr || "").split("\n").filter((l) => /^נכשל/.test(l)).join("\n"));
if (aiClean.status !== 0) problems.push("ניקוי האותיות בתשובות ה-AI נכשל:\n" + (aiClean.stdout || aiClean.stderr || "").split("\n").filter((l) => /^נכשל/.test(l)).join("\n"));
// the privacy gate for new SQL, update-252 on (אבטחה ופרטיות, 27.11.2026): a notification, a search or content returned without the two checks, or without a privacy-leaks.js case
(sqlPrivacy.stdout || "").split("\n").filter((l) => l.startsWith("שימו לב: ")).forEach((l) => console.log(l));
if (sqlPrivacy.status !== 0) problems.push("שער הפרטיות של קובצי ה-SQL:\n" + (sqlPrivacy.stdout || sqlPrivacy.stderr || "").split("\n").filter((l) => /^נכשל/.test(l)).join("\n"));
if (registry.status !== 0) problems.push("רשימת הטבלאות לא תואמת:\n" + (registry.stderr || "").split("\n").slice(0, 8).join("\n"));
// פענוח.js keeps the Hebrew on Windows and in the cloud (14.12.2026: in the cloud it printed '?')
const decode = await T("decode-hebrew.js");
if (decode.status !== 0) problems.push("הפענוח של פלט המסד מאבד את העברית:\n" + (decode.stdout || decode.stderr || "").split("\n").filter((l) => /^נכשל/.test(l)).join("\n"));

const failed = (check.stdout || "").split("\n").filter((l) => l.startsWith("נכשל: ")).map((l) => l.slice(6).trim());
const knownFile = path.join(here, "gate-known.txt");
const known = fs.existsSync(knownFile) ? fs.readFileSync(knownFile, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
const fresh = failed.filter((f) => !known.includes(f));
if (!failed.length && check.status) problems.push("הבודק לא רץ: " + (check.stderr || "").slice(0, 300));
if (fresh.length) problems.push("הבודק מצא כשל חדש:\n  " + fresh.join("\n  "));
if (process.argv.includes("--list")) { console.log(failed.join("\n")); process.exit(0); }

const git = process.platform === "win32" ? "C:\\Program Files\\Git\\cmd\\git.exe" : "git";
if (process.platform !== "win32" || fs.existsSync(git)) {
  const keys = run(git, ["grep", "--cached", "-I", "-l", "-E", "sbp_[a-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}\\.eyJ|sk-ant-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{30,}"]);
  const hit = (keys.stdout || "").split("\n").filter(Boolean);
  if (hit.length) problems.push("נראה שיש מפתח בקבצים שב-git:\n  " + hit.join("\n  "));
  const dirty = (run(git, ["status", "--porcelain"]).stdout || "").split("\n").filter(Boolean).length;
  if (dirty) console.log("שימו לב: " + dirty + " קבצים עוד לא נשמרו ב-git, ואי אפשר יהיה לחזור בדיוק לגרסה הזו.");
}
// a lock older than 6 hours (site/tools/lock.js, 27.11.2026): a warning, not a stop. Its owner may have left, and the part waits for nothing
try {
  const old = require(path.join(__dirname, "lock.js")).staleLocks();
  if (old.length) console.log("שימו לב: נעילה ישנה מ-6 שעות:\n" + old.map((l) => "  " + l.name + " · " + l.who + " · לפני " + Math.round(l.hours) + " שעות").join("\n") + "\n  (node site\\tools\\lock.js list. בודקים שבעליה לא עובד, ורק אז release --stale)");
} catch (e) {}

if (problems.length) { console.error("ההעלאה נעצרה.\n\n" + problems.join("\n\n")); process.exit(1); }
console.log("השער עבר" + (known.length ? " (" + known.length + " כשלים ידועים)" : "") + ".");
})();
