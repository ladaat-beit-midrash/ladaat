// שורת הבריאות של ״המשרד״ (משה 27.11.2026, ״8. כן, מאשר״): פעם ביום, מה שקורה רק במחשב של המנהל, כדי שהדף יראה אותו.
//   node site\tools\health-line.js        כותב את משרד\זמני\office-health.sql ומדפיס אותו; המנהל מריץ אותו בחי (service_role)
// בקובץ: settings ‏office_health = { at, deploys: { stops, last } }, ממוזג עם מה שכבר שם (nightly ו-pulse נכתבים מ-GitHub
// ומ-pulse.js). חברים לא קוראים אותו (update-257).
// השגיאות אצל החברים (client_errors) לא כאן: הדף סופר אותן בעצמו, ב-24 השעות האחרונות.
// מה נקרא, בלי שום קובץ סודות:
//   משרד\זמני\deploy-fail.txt          שורה ״=== yyyy-MM-dd HH:mm:ss · …״ לכל העלאה שנעצרה (deploy.ps1)
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DAY = 24 * 3600000, now = Date.now();

function deploys() {
  const file = path.join(ROOT, "משרד", "זמני", "deploy-fail.txt");
  if (!fs.existsSync(file)) return { stops: 0, last: null };
  // the time in the file is the computer's own (Israel); read it as such
  const stamps = [...fs.readFileSync(file, "utf8").matchAll(/^=== (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) · ([^\n]*)/gm)]
    .map((m) => ({ t: new Date(m[1] + "T" + m[2]).getTime(), what: m[3].replace(/\s+/g, " ").slice(0, 160) }))
    .filter((s) => now - s.t < DAY);
  return { stops: stamps.length, last: stamps.length ? stamps[stamps.length - 1].what : null };
}

// the night's tests run on GitHub and write 'nightly' there themselves (site/tools/ci-run.js); the other keys are kept
const value = { at: new Date(now).toISOString(), deploys: deploys() };
const json = JSON.stringify(value).replace(/'/g, "''");
const sql = "-- שורת הבריאות של ״המשרד״, " + value.at + " (site/tools/health-line.js); בחי, עם service_role\n" +
  "insert into public.settings (key, value) values ('office_health', '" + json + "'::jsonb)\n" +
  "on conflict (key) do update set value = public.settings.value || excluded.value;\n";
const out = path.join(ROOT, "משרד", "זמני", "office-health.sql");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, sql);
console.log(sql.trim());
