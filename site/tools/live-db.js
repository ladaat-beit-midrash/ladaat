// לדעת · the live database for the office's own checks, from node (no PowerShell): site-check.js, pulse.js, ci-run.js (15.12.2026).
// The same key as site/db/run.ps1: the env variable SUPABASE_ACCESS_TOKEN (GitHub Actions), or the sbp_ line of site/secrets.txt.
// The key is never printed. Only the office's own rows are written: office_tasks, and settings 'office_health' (members do not read
// either, update-252 and update-257).
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
const REF = "jclvtrmxlqnuxopfcwyv";

function token() {
  const env = String(process.env.SUPABASE_ACCESS_TOKEN || "").trim();
  if (env) return env;
  try { return (fs.readFileSync(path.join(ROOT, "site", "secrets.txt"), "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l)) || "").trim() || null; }
  catch (e) { return null; }
}

async function sql(query, ms = 60000) {
  const key = token();
  if (!key) throw new Error("אין מפתח גישה למסד (SUPABASE_ACCESS_TOKEN או site/secrets.txt)");
  const r = await fetch("https://api.supabase.com/v1/projects/" + REF + "/database/query", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ query }), signal: AbortSignal.timeout(ms),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("המסד ענה " + r.status + ": " + String(body.message || "").slice(0, 200));
  return body;
}

const lit = (s) => "'" + String(s).replace(/\u0000/g, "").replace(/'/g, "''") + "'";
const json = (v) => lit(JSON.stringify(v)) + "::jsonb";

// a line for the chief manager on "המשרד" (it also wakes him)
const officeTask = (body) => sql("insert into public.office_tasks (dept, body) values ('chief', " + lit(String(body).slice(0, 4000)) + ")");

// top-level keys of settings 'office_health' are merged, never replaced as a whole
const health = (patch) => sql("insert into public.settings (key, value) values ('office_health', " + json(patch) + ") " +
  "on conflict (key) do update set value = public.settings.value || excluded.value");

// ״רצתי״ in the database too, so a check from anywhere (GitHub) sees the tasks of the computer and of the cloud (main's pulse file
// does not have them). Kept inside office_health, under 'pulse'
function beat(name, note, at = Date.now()) {
  const row = json({ [name]: { at: new Date(at).toISOString(), note: String(note || "רצתי").slice(0, 200) } });
  return sql("insert into public.settings (key, value) values ('office_health', jsonb_build_object('pulse', " + row + ")) " +
    "on conflict (key) do update set value = public.settings.value || jsonb_build_object('pulse', coalesce(public.settings.value->'pulse', '{}'::jsonb) || " + row + ")", 20000);
}
async function pulseRows() {
  const [r] = await sql("select value->'pulse' p from public.settings where key = 'office_health'").then((x) => (x.length ? x : [{}]));
  const out = {};
  for (const [n, v] of Object.entries((r && r.p) || {})) out[n] = { at: Date.parse(v.at), note: v.note };
  return out;
}
// Shabbat and Yom Tov, where there is no nightly backup to read them from (GitHub)
const quietWindows = () => sql("select starts, ends, kind, title from public.quiet_windows where ends > now() - interval '45 days' order by starts")
  .then((rows) => rows.map((w) => ({ starts: Date.parse(w.starts), ends: Date.parse(w.ends), kind: w.kind, title: w.title })));

module.exports = { sql, lit, token, officeTask, health, beat, pulseRows, quietWindows, ROOT };
