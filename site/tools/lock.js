// לדעת · נעילות של חלקים וקבצים, בכלי אחד (ביקורת מבנה המשרד 27.11.2026, המלצה 3; המנהל). עדיין קבצים: משרד\תפוס-<חלק>.txt,
// בלי שירות חיצוני. ב-24.11 נעילה נדרסה, ו-commit של מחלקה החזיר לאחור קבצים של מחלקה אחרת (4ccc911). לכן:
//
//   node site\tools\lock.js take <חלק או קובץ>... --who "<מחלקה> (<מזהה>)"   לוקח. מסרב כשהחלק תפוס בידי אחר. מזהיר כשיש בקובץ שינויים
//                                                                         שלא נשמרו (אולי של אחר). רושם את המצב שלו ב-HEAD ברגע הלקיחה.
//   node site\tools\lock.js release <חלק או קובץ>... --who "…"              משחרר נעילה שלך. --stale: גם של אחר, רק אם היא ישנה מ-6 שעות.
//   node site\tools\lock.js list                                           כל הנעילות, ומי שישנה מ-6 שעות מסומנת ״ישנה״.
//   node site\tools\lock.js check --who "…" [חלק...]                        לפני commit: אף קובץ שלך לא נשמר ב-commit של אחר מאז שלקחת אותו.
//                                                                         יוצא בקוד 1 אם כן, עם רשימת ה-commits. אז ממזגים, ורק אחר כך שומרים.
//                                                                         אחרי commit שלך וכשממשיכים לעבוד: take שוב (מרענן את המצב השמור).
// במקום --who אפשר את משתנה הסביבה LADAAT_WHO.
//
// חלק: שם קובץ ב-site/src/js או ב-site/src/css בלי הסיומת (05-render-top), או order (site/src/order.txt), או db (site/db.js).
// כל דבר אחר הוא נתיב של קובץ (site/tools/e2e/run.js), והנעילה שלו נקראת לפי הנתיב.
// נעילה ישנה מ-6 שעות לא נלקחת לבד: בודקים קודם שבעליה לא עובד עליה. השער (site/tools/gate.js) מזהיר עליה.
// קובץ נעילה ישן, שנכתב ביד בשורה ״<שם> (<מזהה>)״, נקרא גם הוא. הגיל שלו לפי זמן הקובץ.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const DIR = process.env.LOCK_DIR || path.join(ROOT, "משרד");
const STALE_H = 6, H = 36e5;

const git = (args) => { try { return execFileSync("git", ["-C", ROOT, "-c", "core.quotepath=off", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return null; } };
const rel = (p) => path.relative(ROOT, path.resolve(ROOT, p)).split(path.sep).join("/");

// a part's files, and the name of its lock
function resolve(part) {
  const p = String(part).replace(/\\/g, "/").replace(/\.txt$/, "");
  if (p === "order") return { name: "order", files: ["site/src/order.txt"] };
  if (p === "db") return { name: "db", files: ["site/db.js"] };
  // a plain mutex around a commit (read-tree, add, commit), so two private-index commits never race (30.11)
  if (p === "git") return { name: "git", files: [] };
  if (!p.includes("/")) {
    const files = ["js", "css"].map((d) => "site/src/" + d + "/" + p + "." + d).filter((f) => fs.existsSync(path.join(ROOT, f)));
    if (files.length) return { name: p, files };
    throw new Error("אין חלק בשם " + p + " ב-site/src/js או ב-site/src/css");
  }
  const f = rel(p);
  return { name: f.replace(/\//g, "~"), files: [f] };
}
const lockFile = (name) => path.join(DIR, "תפוס-" + name + ".txt");
function readLock(name) {
  const f = lockFile(name);
  let text; try { text = fs.readFileSync(f, "utf8"); } catch (e) { return null; }
  const lines = text.split(/\r?\n/);
  let meta = null; try { meta = JSON.parse(lines[1] || ""); } catch (e) {}
  const at = (meta && meta.at) || fs.statSync(f).mtimeMs;
  return { name, file: f, who: (meta && meta.who) || lines[0].trim(), at, meta, hours: (Date.now() - at) / H, stale: Date.now() - at > STALE_H * H };
}
function all() {
  let names = []; try { names = fs.readdirSync(DIR).filter((n) => /^תפוס-.+\.txt$/.test(n)).map((n) => n.slice(5, -4)); } catch (e) {}
  return names.map(readLock).filter(Boolean);
}
const same = (a, b) => String(a || "").trim() === String(b || "").trim();

function take(parts, who) {
  if (!who) throw new Error("חסר --who \"<מחלקה> (<מזהה>)\"");
  const out = [], head = git(["rev-parse", "HEAD"]);
  const plan = parts.map(resolve);
  // all or nothing: one part taken by another and none is taken
  for (const r of plan) {
    const l = readLock(r.name);
    if (l && !same(l.who, who)) throw new Error("החלק " + r.name + " תפוס בידי " + l.who + " כבר " + l.hours.toFixed(1) + " שעות" + (l.stale ? " (ישנה: בדוק שבעליה לא עובד, ואז release " + r.name + " --stale)" : ". מחכים, או מבקשים ממנו"));
  }
  for (const r of plan) {
    const files = {};
    for (const f of r.files) {
      const dirty = !!git(["status", "--porcelain", "--", f]);
      files[f] = { head: git(["rev-parse", "HEAD:" + f]), dirty };
      if (dirty) out.push("שים לב: ב-" + f + " יש שינויים שלא נשמרו ב-commit. אם הם לא שלך, אל תכניס אותם ל-commit שלך");
    }
    fs.writeFileSync(lockFile(r.name), who + "\n" + JSON.stringify({ who, at: Date.now(), head, files }) + "\n");
    out.unshift("נלקח: " + r.name + " (" + r.files.join(", ") + ")");
  }
  return out;
}
function release(parts, who, stale) {
  const out = [];
  for (const r of parts.map(resolve)) {
    const l = readLock(r.name);
    if (!l) { out.push("לא היה תפוס: " + r.name); continue; }
    if (!same(l.who, who) && !(stale && l.stale)) throw new Error("החלק " + r.name + " תפוס בידי " + l.who + ", לא בידך" + (l.stale ? " (ישנה: --stale)" : ""));
    fs.rmSync(l.file, { force: true });
    out.push("שוחרר: " + r.name + (same(l.who, who) ? "" : " (נעילה ישנה של " + l.who + ")"));
  }
  return out;
}
// before a commit: did another commit change a file of mine since I took it?
function check(who, parts) {
  if (!who) throw new Error("חסר --who");
  const mine = all().filter((l) => same(l.who, who) && (!parts.length || parts.map((p) => resolve(p).name).includes(l.name)));
  const bad = [], ok = [];
  for (const l of mine) {
    if (!l.meta || !l.meta.files) { ok.push(l.name + ": נעילה שנכתבה ביד, בלי מצב שמור. לא נבדק"); continue; }
    for (const [f, was] of Object.entries(l.meta.files)) {
      const now = git(["rev-parse", "HEAD:" + f]);
      if (now === was.head) continue;
      // the file on disk is just what is in HEAD: a commit of it rolls nothing back (also after a commit of your own)
      if (now && now === git(["hash-object", "--", f])) continue;
      const by = l.meta.head ? git(["log", "--format=%h %s", l.meta.head + "..HEAD", "--", f]) : null;
      bad.push(f + " נשמר ב-commit של אחר מאז שלקחת אותו" + (by ? ":\n    " + by.split("\n").slice(0, 5).map((x) => x.slice(0, 120)).join("\n    ") : ""));
    }
  }
  return { bad, ok, n: mine.length };
}
const staleLocks = () => all().filter((l) => l.stale);

module.exports = { take, release, check, list: all, staleLocks, resolve, STALE_H };

if (require.main === module) {
  const argv = process.argv.slice(2), cmd = argv[0];
  const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const who = flag("--who") || process.env.LADAAT_WHO || "";
  const parts = argv.slice(1).filter((a, i, A) => !a.startsWith("--") && A[i - 1] !== "--who");
  try {
    if (cmd === "take") { if (!parts.length) throw new Error("איזה חלק?"); console.log(take(parts, who).join("\n")); }
    else if (cmd === "release") { if (!parts.length) throw new Error("איזה חלק?"); console.log(release(parts, who, argv.includes("--stale")).join("\n")); }
    else if (cmd === "list") {
      const L = all();
      console.log(L.length ? L.map((l) => (l.stale ? "ישנה  " : "      ") + l.name + " · " + l.who + " · לפני " + l.hours.toFixed(1) + " שעות").join("\n") : "אין נעילות");
    } else if (cmd === "check") {
      const c = check(who, parts);
      c.ok.forEach((x) => console.log("  " + x));
      if (c.bad.length) { console.log("עצור לפני commit:\n- " + c.bad.join("\n- ")); process.exit(1); }
      console.log(c.n ? "אף קובץ שלך לא השתנה בידי אחר (" + c.n + " נעילות)" : "אין לך נעילות");
    } else { console.log("node site\\tools\\lock.js take|release|check <חלק>... --who \"<מחלקה> (<מזהה>)\"  |  list"); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
