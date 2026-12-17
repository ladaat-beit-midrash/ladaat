// The monthly proof that a backup really comes back (Moshe, 10.11.2026). On the STAGING project only (api.js refuses the live site):
//   1. the newest backup in C:\Users\שמח\לדעת-גיבויים is loaded into staging (restore.js --wipe, then --data-only)
//   2. every table is counted against the backup's manifest, which holds the live site's counts at the moment of the backup
//   3. a few integrity checks: no message without its discussion or place, no mark without its message, no member without an account
//   4. staging gets its demo members and test accounts back, so the tests that use them keep working
//   5. one line goes to משרד\סיכומים\בדיקות-שחזור.md, which the daily review reads
// Run: node site\tools\staging\restore-test.js      (a scheduled task runs it on the 1st of every month)
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { STAGING, sql, ROOT } = require("./api");
// LADAAT_BACKUPS: another folder of backups (the cloud task, 14.12.2026: the copy from GitHub, opened into משרד/זמני)
const BACKUPS = process.env.LADAAT_BACKUPS || path.join(process.env.USERPROFILE || "C:\\Users\\שמח", "לדעת-גיבויים");
const LOG = path.join(ROOT, "משרד", "סיכומים", "בדיקות-שחזור.md");
const run = (args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
const stamp = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });

function note(line, ok) {
  if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, "# בדיקות שחזור מגיבוי\n\nבכל חודש הגיבוי האחרון נטען לסביבת הניסיון ונבדק. שורה לכל בדיקה, החדשה למטה.\n\n");
  fs.appendFileSync(LOG, "- " + stamp + " · " + (ok ? "עבר" : "**נכשל**") + " · " + line + "\n");
  console.log((ok ? "עבר: " : "נכשל: ") + line);
}

(async () => {
  // away from the computer the accounts file comes from the environment; without it the wipe would end with new passwords that no
  // other copy of the file knows, and every test elsewhere would fail to sign in (15.12.2026)
  if (process.platform !== "win32" && !fs.existsSync(path.join(ROOT, "site", "secrets-staging-accounts.json")))
    return note("אין site/secrets-staging-accounts.json (חסר LADAAT_SECRETS_STAGING_ACCOUNTS_B64): לא ריקנתי את אתר הבדיקה", false), process.exit(1);
  const dirs = fs.readdirSync(BACKUPS).filter((d) => fs.existsSync(path.join(BACKUPS, d, "manifest.json"))).sort();
  if (!dirs.length) return note("לא נמצא גיבוי בתיקייה " + BACKUPS, false), process.exit(1);
  const name = dirs[dirs.length - 1], dir = path.join(BACKUPS, name);
  const age = (Date.now() - fs.statSync(path.join(dir, "manifest.json")).mtimeMs) / 864e5;
  // 1-2. load and count (restore.js compares every table with the manifest and says which differ)
  const wipe = run([path.join(__dirname, "restore.js"), "--wipe"]);
  if (wipe.status) return note("ריקון סביבת הניסיון נכשל: " + (wipe.stderr || wipe.stdout).trim().slice(-160), false), process.exit(1);
  const load = run([path.join(__dirname, "restore.js"), dir, "--data-only"]);
  const out = (load.stdout || "") + (load.stderr || "");
  // the whole output of the load, kept every time: the line in the summary keeps only its end, and an error of the database (a row it
  // refused) lost its beginning there (6.12.2026)
  try { fs.writeFileSync(path.join(ROOT, "משרד", "זמני", "qa", "restore-load.txt"), out); } catch (e) {}
  const counted = /כל הטבלאות זהות בספירה לגיבוי/.test(out);
  const missing = (out.split("חסרות שורות:")[1] || "").trim().split(/\r?\n/).filter(Boolean).slice(0, 4).map((x) => x.trim()).join("; ");
  // 3. integrity, on what was just restored
  let checks = {};
  try {
    [checks] = await sql(STAGING, `select
      (select count(*) from posts p where p.thread_id is not null and not exists (select 1 from threads t where t.id = p.thread_id))::int post_no_thread,
      (select count(*) from posts p where not exists (select 1 from spaces s where s.id = p.space_id))::int post_no_place,
      (select count(*) from threads t where not exists (select 1 from spaces s where s.id = t.space_id))::int thread_no_place,
      (select count(*) from reactions r where not exists (select 1 from posts p where p.id = r.post_id))::int mark_no_post,
      (select count(*) from profiles p where not exists (select 1 from auth.users u where u.id = p.id))::int member_no_account,
      (select count(*) from space_members m where not exists (select 1 from spaces s where s.id = m.space_id))::int member_no_place`);
  } catch (e) { checks = { error: e.message.slice(0, 120) }; }
  const broken = Object.entries(checks).filter(([, v]) => v !== 0).map(([k, v]) => k + "=" + v);
  // 4. staging's own test people come back (the demo writes only its own rows)
  const demo = await sql(STAGING, fs.readFileSync(path.join(__dirname, "demo.sql"), "utf8")).then(() => "", (e) => " · ההדגמה לא נטענה: " + e.message.slice(0, 80));
  const acc = path.join(ROOT, "site", "secrets-staging-accounts.json");
  // the file is kept, so the accounts come back with the same passwords (accounts.js); the guest too, when there was one
  const people = run([path.join(__dirname, "accounts.js"), "people"]);
  let guest = false; try { guest = JSON.parse(fs.readFileSync(acc, "utf8")).some((x) => x.role === "guest"); } catch (e) {}
  if (guest) run([path.join(__dirname, "accounts.js"), "guest"]);
  // 4b. the lasting load content (load-seed.js, 17.12.2026) goes back too: the restore wiped it with everything else. This run already holds the staging lock,
  // so the seeder is told not to take it again (E2E_LOCK_HELD, as predeploy.js does for its children). A failure here is noted, and does not fail the restore
  const seeded = spawnSync(process.execPath, [path.join(__dirname, "load-seed.js")], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, env: Object.assign({}, process.env, { E2E_LOCK_HELD: "1" }) });
  const seed = seeded.status === 0 ? " · תוכן העומס נזרע מחדש" : " · תוכן העומס לא נזרע: " + String(seeded.stderr || seeded.stdout).trim().split("\n").pop().slice(0, 80);
  // 5. the line
  const ok = counted && !broken.length && load.status === 0;
  note("גיבוי " + name + (age > 2 ? " (בן " + Math.round(age) + " ימים!)" : "") + " · " +
    (counted ? "כל הטבלאות זהות בספירה לאתר החי בזמן הגיבוי" : "חסרות שורות: " + (missing || out.trim().slice(-120))) + " · " +
    (broken.length ? "שלמות: " + broken.join(", ") : "שלמות תקינה (6 בדיקות)") + demo + (people.status ? " · חשבונות הבדיקה לא נוצרו" : "") + seed, ok);
  process.exit(ok ? 0 : 1);
})().catch((e) => { note("הבדיקה עצמה נכשלה: " + e.message.slice(0, 160), false); process.exit(1); });
