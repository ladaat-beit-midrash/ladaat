// One mail from the site's own account, through the mail function's "direct" mode (Moshe, 19.11: every message from the site goes out
// from the site's mail). For the management only.
//   node site/tools/mail-direct.js --to x@y.z --subject "..." --body-file משרד\זמני\body.txt [--link https://...] [--send] [--staging] [--allow-other]
// Without --send it only checks (dry run: the address, the day's quota, Shabbat and holiday). --staging talks to the staging project.
// The key: the access key in site\secrets.txt (or secrets-staging.txt) reads the vault's mail_hook_key, in memory only. Nothing secret is printed.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
const LIVE = "jclvtrmxlqnuxopfcwyv";

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--send" || a === "--staging" || a === "--allow-other") opt[a.slice(2)] = true;
  else if (/^--(to|subject|body-file|link)$/.test(a)) opt[a.slice(2)] = args[++i];
  else { console.error("לא מוכר: " + a); process.exit(2); }
}
if (!opt.to || !opt.subject || !opt["body-file"]) {
  console.error("שימוש: node site/tools/mail-direct.js --to <כתובת> --subject <נושא> --body-file <קובץ טקסט> [--link https://...] [--send] [--staging]");
  process.exit(2);
}
// 15.12.2026 (תשתית יח): מייל למשה יוצא אך ורק אל הכתובת שלו, ולעולם לא לחשבון Claude (טעות שקרתה ב-15.12).
// שליחה (--send) לכל כתובת אחרת, למשל נוסח לפונה שמשה אישר, דורשת --allow-other במפורש. בדיקה בלי --send לא נחסמת.
const MOSHE = "ml364412435@gmail.com";
if (opt.send && !opt.staging && String(opt.to).trim().toLowerCase() !== MOSHE && !opt["allow-other"]) {
  console.error("לא נשלח: מייל בפרויקט ״לדעת״ נשלח למשה בלבד, אל " + MOSHE + ". לכתובת אחרת (רק באישור של משה) הוסף --allow-other.");
  process.exit(2);
}
const text = fs.readFileSync(path.resolve(opt["body-file"]), "utf8");

async function liveSql(query) {
  const line = require("./live-db.js").token();   // SUPABASE_ACCESS_TOKEN (GitHub Actions) או site/secrets.txt
  if (!line) throw new Error("אין מפתח גישה (SUPABASE_ACCESS_TOKEN או site/secrets.txt)");
  const r = await fetch("https://api.supabase.com/v1/projects/" + LIVE + "/database/query", { method: "POST",
    headers: { Authorization: "Bearer " + line.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error("SQL " + r.status);
  return r.json();
}

(async () => {
  let ref, rows;
  const q = "select decrypted_secret k from vault.decrypted_secrets where name = 'mail_hook_key'";
  if (opt.staging) { const st = require("./staging/api.js"); ref = st.STAGING; rows = await st.sql(ref, q); }
  else { ref = LIVE; rows = await liveSql(q); }
  const key = rows?.[0]?.k;
  if (!key) throw new Error("לא נמצא mail_hook_key");
  const r = await fetch("https://" + ref + ".supabase.co/functions/v1/mail", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "direct", key, to: opt.to, subject: opt.subject, text, link: opt.link || "", send: !!opt.send }), signal: AbortSignal.timeout(60000) });
  const out = await r.json().catch(() => ({ error: "תשובה לא מובנת (" + r.status + ")" }));
  console.log((opt.staging ? "[ניסיון] " : "") + (out.ok ? (out.dry ? "בדיקה בלבד: הכול תקין. לשליחה הוסף --send" : "נשלח") + " · נשארו היום " + out.remaining : "לא נשלח: " + out.error));
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.error("שגיאה: " + e.message); process.exit(1); });
