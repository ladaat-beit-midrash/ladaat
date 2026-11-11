// Security item 4 on the REAL site: the auth settings for "Confirm email" (run by the manager only; workers never run it).
//   node site\tools\live-auth-item4.js check    shows the settings that matter (no secrets)
//   node site\tools\live-auth-item4.js apply    Confirm email ON, site address, Hebrew mails whose link opens the site (?th=)
//   node site\tools\live-auth-item4.js revert   Confirm email OFF again (the mails stay; they are harmless)
// Order: update-87.sql, then "apply", then the site deploy (kikar.html + site/db.js). The access key is read from site\secrets.txt and never printed.
const fs = require("fs"), path = require("path");
const REF = "jclvtrmxlqnuxopfcwyv", SITE = "https://divine-sunset-7d29.ml364412435.workers.dev";
const key = fs.readFileSync(path.join(__dirname, "..", "secrets.txt"), "utf8").split(/\r?\n/).map((l) => l.trim()).find((l) => /^sbp_\S+$/.test(l));
if (!key) throw new Error("no sbp_ key in site/secrets.txt");
const call = async (method, body) => {
  const r = await fetch("https://api.supabase.com/v1/projects/" + REF + "/config/auth", { method, headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, j };
};
const frame = (lead, link, label) => `<div dir="rtl" lang="he" style="font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.7;color:#1b2a3a;max-width:560px">
<p>שלום,</p>
<p>${lead}</p>
<p style="margin:22px 0"><a href="${link}" style="color:#1f4e8c;font-weight:bold">${label}</a></p>
<p style="color:#5b6b7b;font-size:14px">הקישור תקף ליממה ולפעם אחת. אם לא ביקשת אותו, אפשר להתעלם מהמייל.</p>
<p style="color:#5b6b7b;font-size:14px">לדעת</p>
</div>`;
const APPLY = {
  mailer_autoconfirm: false,
  site_url: SITE,
  uri_allow_list: SITE + "/**",
  mailer_otp_exp: 86400,
  mailer_subjects_confirmation: "לדעת: אימות הכתובת ובחירת סיסמה",
  mailer_templates_confirmation_content: frame("בקשת ההצטרפות שלך ל״לדעת״ אושרה. כדי לוודא שהכתובת הזו שלך, לחץ על הקישור, ושם תבחר סיסמה:", "{{ .SiteURL }}?th={{ .TokenHash }}&amp;tt=s", "אימות הכתובת ובחירת סיסמה"),
  mailer_subjects_magic_link: "לדעת: קישור לבחירת סיסמה",
  mailer_templates_magic_link_content: frame("ביקשת קישור לכניסה הראשונה ל״לדעת״. לחץ עליו, ושם תבחר סיסמה:", "{{ .SiteURL }}?th={{ .TokenHash }}&amp;tt=m", "בחירת סיסמה"),
};
(async () => {
  const mode = process.argv[2] || "check";
  if (mode === "apply") { const r = await call("PATCH", APPLY); console.log("apply", r.status, r.status === 200 ? "ok" : JSON.stringify(r.j).slice(0, 300)); }
  if (mode === "revert") { const r = await call("PATCH", { mailer_autoconfirm: true }); console.log("revert", r.status, r.status === 200 ? "ok" : JSON.stringify(r.j).slice(0, 300)); }
  const c = (await call("GET")).j;
  for (const k of ["mailer_autoconfirm", "smtp_host", "smtp_port", "smtp_admin_email", "site_url", "uri_allow_list", "mailer_otp_exp", "rate_limit_email_sent",
    "security_update_password_require_reauthentication", "mailer_allow_unverified_email_sign_ins", "mailer_subjects_confirmation"]) console.log(k, "=", JSON.stringify(c[k]));
})();
