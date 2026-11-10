// The one door to the staging project. Every call names its target, and a call that would reach the real site is refused before it leaves.
const fs = require("fs"), path = require("path");
const STAGING = "qhyjtqyjidvyjxcjhcnx", PRODUCTION = "jclvtrmxlqnuxopfcwyv";
const ROOT = path.resolve(__dirname, "..", "..", "..");
// its own key in its own file: the real site's key is never read here, so even a mistake past the check below cannot reach the real site
const key = () => {
  const file = path.join(ROOT, "site", "secrets-staging.txt");
  if (!fs.existsSync(file)) throw new Error("חסר הקובץ site/secrets-staging.txt עם מפתח הגישה לפרויקט הבדיקה");
  const line = fs.readFileSync(file, "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l));
  if (!line) throw new Error("אין מפתח גישה בקובץ site/secrets-staging.txt");
  return line.trim();
};
function guard(ref) {
  if (ref === PRODUCTION) throw new Error("סירוב: זה האתר החי");
  if (ref !== STAGING) throw new Error("סירוב: פרויקט לא מוכר " + ref);
}
// the key in secrets-staging.txt can reach the real project too, so the check is by address on every call, and once more by the project's own name
let checkedName = false;
async function api(ref, p, init = {}) {
  guard(ref);
  if (!checkedName) {
    const r = await fetch("https://api.supabase.com/v1/projects/" + ref, { headers: { Authorization: "Bearer " + key() }, signal: AbortSignal.timeout(60000) });
    const proj = await r.json().catch(() => ({}));
    if (!r.ok || proj.ref !== STAGING || proj.name === "ladaat") throw new Error("סירוב: הפרויקט לא נראה כמו פרויקט הבדיקה");
    checkedName = true;
  }
  // a header given as undefined is left out (a file upload lets fetch write its own multipart Content-Type)
  const headers = Object.fromEntries(Object.entries({ Authorization: "Bearer " + key(), "Content-Type": "application/json", ...(init.headers || {}) }).filter(([, v]) => v !== undefined));
  const r = await fetch("https://api.supabase.com/v1/projects/" + ref + p, { ...init, headers, signal: AbortSignal.timeout(180000) });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { ok: r.ok, status: r.status, body };
}
async function sql(ref, query) {
  const r = await api(ref, "/database/query", { method: "POST", body: JSON.stringify({ query }) });
  if (!r.ok) throw new Error("SQL " + r.status + ": " + JSON.stringify(r.body).slice(0, 400));
  return r.body;
}
module.exports = { STAGING, PRODUCTION, api, sql, guard, ROOT };
