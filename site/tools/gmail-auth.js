// לדעת · הנפקת refresh token של Gmail לחשבון האתר, פעם אחת (גשר המייל, מסלול ה-API: אימוג'י שלא מופיע ב-IMAP).
// מריצים במחשב של משה, כשהוא מחובר לדפדפן לחשבון Gmail של האתר:   node site/tools/gmail-auth.js
// מה הסקריפט עושה: שואל את ה-Client ID וה-Client secret של אפליקציית ה-OAuth (משה מקליד אותם בעצמו, בחלון הזה), פותח קישור לאישור
// ״קריאת מייל״ (gmail.readonly, קריאה בלבד) לחשבון האתר, מקבל את הקוד בכתובת מקומית (127.0.0.1) ומחליף אותו ב-refresh token.
// הערכים לא מודפסים בשום מקום: הם נשמרים בקובץ site/secrets-gmail-oauth.txt (שם שמתחיל ב-secrets, ולכן לא נכנס לגיט), בצורת
// KEY=VALUE, מוכן להדבקה בדף ה-Secrets של Supabase (או ל-supabase secrets set --env-file).
// בדיקה עצמית בלי Google: GMAIL_AUTH_TEST=1 node site/tools/gmail-auth.js  (שרת מדומה, בלי דפדפן, בלי הקלדה)
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto"), readline = require("readline");
const { execFile } = require("child_process");

const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const OUT = path.join(__dirname, "..", "secrets-gmail-oauth.txt");
const TEST = process.env.GMAIL_AUTH_TEST === "1";

const ask = (rl, q) => new Promise((res) => rl.question(q, (a) => res(String(a || "").trim())));
function openBrowser(url) {
  const cmd = process.platform === "win32" ? ["cmd", ["/c", "start", "", url.replace(/&/g, "^&")]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try { execFile(cmd[0], cmd[1], () => {}); } catch { /* the link is printed anyway */ }
}
function form(o) { return new URLSearchParams(o).toString(); }
async function exchange(tokenUrl, client, secret, code, redirect) {
  const r = await fetch(tokenUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ code, client_id: client, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }) });
  let j = {}; try { j = await r.json(); } catch { /* not json */ }
  return { status: r.status, json: j };
}

(async () => {
  let client, secret, tokenUrl = "https://oauth2.googleapis.com/token", profileUrl = "https://gmail.googleapis.com/gmail/v1/users/me/profile";
  let fake = null;
  if (TEST) {   // a fake Google, to see that the script reads the code, exchanges it and writes the file without printing the values
    fake = http.createServer((req, res) => {
      let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
        res.setHeader("Content-Type", "application/json");
        if (req.url.startsWith("/token")) res.end(JSON.stringify(/code=goodcode/.test(b) ? { access_token: "AT-test", refresh_token: "RT-test-" + "x".repeat(20), expires_in: 3600 } : { error: "invalid_grant" }));
        else res.end(JSON.stringify({ emailAddress: "test@example.invalid" }));
      });
    });
    await new Promise((r) => fake.listen(0, "127.0.0.1", r));
    const fp = fake.address().port; tokenUrl = `http://127.0.0.1:${fp}/token`; profileUrl = `http://127.0.0.1:${fp}/profile`;
    client = "test-client"; secret = "test-secret";
  } else {
    console.log("\nהנפקת הרשאת קריאה (Gmail, קריאה בלבד) לחשבון האתר. את הערכים מקלידים כאן בעצמכם; הם לא נשלחים לשום מקום חוץ מ-Google ולא מודפסים.\n");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    client = await ask(rl, "Client ID: "); secret = await ask(rl, "Client secret: "); rl.close();
    if (!client || !secret) { console.log("חסר Client ID או Client secret. עוצרים."); process.exit(1); }
  }

  const state = crypto.randomBytes(16).toString("hex");
  const server = http.createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const redirect = `http://127.0.0.1:${server.address().port}/`;
  const url = AUTH_URL + "?" + form({ client_id: client, redirect_uri: redirect, response_type: "code", scope: SCOPE, access_type: "offline", prompt: "consent", state });

  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("עברו 5 דקות בלי אישור")), 5 * 60 * 1000);
    server.on("request", (req, res) => {
      const q = new URL(req.url, redirect).searchParams;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      if (q.get("error")) { res.end("<meta charset=utf-8><p dir=rtl>האישור נדחה. אפשר לסגור את החלון ולחזור לשורת הפקודה."); clearTimeout(timer); return reject(new Error("האישור נדחה: " + q.get("error"))); }
      if (!q.get("code")) { res.statusCode = 404; return res.end(); }
      if (q.get("state") !== state) { res.end("state"); clearTimeout(timer); return reject(new Error("הקוד לא מתאים לבקשה (state). מנסים שוב מההתחלה")); }
      res.end("<meta charset=utf-8><p dir=rtl>האישור התקבל. אפשר לסגור את החלון ולחזור לשורת הפקודה.");
      clearTimeout(timer); resolve(q.get("code"));
    });
    if (TEST) fetch(redirect + "?code=goodcode&state=" + state).catch(() => {});
    else { console.log("נפתח דפדפן. מתחברים לחשבון Gmail של האתר (לא לחשבון האישי) ומאשרים ״קריאת מייל״.\nאם לא נפתח, מעתיקים את הקישור הבא לדפדפן:\n\n" + url + "\n"); openBrowser(url); }
  }).finally(() => server.close());

  const t = await exchange(tokenUrl, client, secret, code, redirect);
  if (t.status !== 200 || !t.json.refresh_token) {
    console.log("ההנפקה נכשלה: " + (t.json.error || t.status) + (t.json.refresh_token === undefined && t.status === 200 ? " (Google לא החזיר refresh token: מסירים את הגישה הקודמת של האפליקציה בדף החשבון של Google ומנסים שוב)" : ""));
    process.exit(1);
  }
  // the proof that the permission works, and that it is the site's mailbox: the profile call (the address is not printed, only compared with GMAIL_USER if it is set)
  const pr = await fetch(profileUrl, { headers: { Authorization: "Bearer " + t.json.access_token } }); let pj = {}; try { pj = await pr.json(); } catch { /* */ }
  const want = String(process.env.GMAIL_USER || "").toLowerCase();
  if (pr.status !== 200) { console.log("ההרשאה התקבלה, אבל קריאת הפרופיל נכשלה (" + pr.status + "). לא נשמר דבר."); process.exit(1); }
  if (want && String(pj.emailAddress || "").toLowerCase() !== want) { console.log("אושר חשבון אחר מהחשבון של האתר. לא נשמר דבר. מנסים שוב ומתחברים לחשבון של האתר."); process.exit(1); }

  fs.writeFileSync(OUT, `GMAIL_OAUTH_CLIENT_ID=${client}\nGMAIL_OAUTH_CLIENT_SECRET=${secret}\nGMAIL_OAUTH_REFRESH_TOKEN=${t.json.refresh_token}\n`, { mode: 0o600 });
  console.log("\nהצליח. שלושת הערכים נשמרו בקובץ:\n  " + OUT + "\nהקובץ לא נכנס לגיט, ולא מדביקים אותו בצ'אט. את הערכים מדביקים ב-Supabase (דף ה-Secrets), ואז מוחקים את הקובץ.\n");
  if (fake) fake.close();
})().catch((e) => { console.log("נכשל: " + e.message); process.exit(1); });
