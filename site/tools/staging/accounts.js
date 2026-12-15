// Test members on the STAGING project only, with test passwords (never anyone's real one). Moshe approved this on 8.11.2026.
//   node site\tools\staging\accounts.js people     three members to click through the site: an admin, a married member and a single one
//   node site\tools\staging\accounts.js load 200   200 members for the load test (site\tools\staging\load.js)
//   node site\tools\staging\accounts.js remove     removes every test member this tool made (emails ending in @test.ladaat.invalid)
// The passwords are written to site\secrets-staging-accounts.json, which git ignores (secrets*). api.js refuses any project but staging.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, api, sql, ROOT } = require("./api");
const OUT = path.join(ROOT, "site", "secrets-staging-accounts.json");
const DOMAIN = "@test.ladaat.invalid";

async function serviceKey() {
  const r = await api(STAGING, "/api-keys?reveal=true");
  const k = (Array.isArray(r.body) ? r.body : []).find((x) => x.name === "service_role");
  if (!k || !k.api_key) throw new Error("no service key for staging");
  return k.api_key;
}
async function admin(key, p, init = {}) {
  const r = await fetch("https://" + STAGING + ".supabase.co/auth/v1/admin" + p, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("auth " + r.status + ": " + JSON.stringify(body).slice(0, 200));
  return body;
}
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

async function make(list) {
  const key = await serviceKey(), saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : [];
  const made = [];
  // a new account needs an approved application first (on_new_account): one per test address, written without the applications'
  // own triggers (the 20-an-hour cap and the mail to the management); remove takes them away again.
  // An account that is in the file keeps its password, also after a restore test emptied staging (15.12.2026): the same file (and
  // GitHub's copy of it) stays good. So each one is looked up on staging: set to that password if it is there, created if it is not
  const fresh = list;
  for (let i = 0; i < fresh.length; i += 200) await sql(STAGING, `set session_replication_role = replica; insert into public.applications (name, email, bio, background, status, decided_at, prefs)
    select x.name, x.email, 'חבר בדיקה', 'בדיקה', 'approved', now(), '{"ui":{"toured":true,"noTips":true,"aboutSeen":true,"aiToured":true}}'::jsonb from jsonb_to_recordset(${q(JSON.stringify(fresh.slice(i, i + 200).map((m) => ({ name: m.name, email: m.email }))))}::jsonb) x(name text, email text)
    where not exists (select 1 from public.applications a where lower(a.email) = lower(x.email) and a.status = 'approved'); set session_replication_role = origin;`);
  for (const m of list) {
    const was = saved.find((x) => x.email === m.email);
    const [there] = await sql(STAGING, `select id from auth.users where lower(email) = lower(${q(m.email)})`);
    if (was && there && was.id === there.id) { made.push(was); continue; }
    const password = (was && was.password) || "t-" + crypto.randomBytes(12).toString("base64url");
    const u = there ? await admin(key, "/users/" + there.id, { method: "PUT", body: JSON.stringify({ password, email_confirm: true }) })
      : await admin(key, "/users", { method: "POST", body: JSON.stringify({ id: was && was.id, email: m.email, password, email_confirm: true }) });   // the same id too: other copies of the file name it
    made.push({ ...m, id: u.id, password });
  }
  // their profiles, as an approved member has them; the married mark where asked (update-57)
  const rows = made.map((m) => `(${q(m.id)}, ${q(m.name)}, ${q(m.email)}, ${m.role === "admin"}, now(), '{"ui":{"toured":true,"noTips":true,"aboutSeen":true,"aiToured":true}}')`).join(",\n");
  await sql(STAGING, `insert into public.profiles (id, name, email, is_admin, joined_at, prefs) values ${rows}
    on conflict (id) do update set name = excluded.name, is_admin = excluded.is_admin, prefs = public.profiles.prefs || excluded.prefs;`);   // the sign-up trigger already wrote the profile, as a plain member
  const married = made.filter((m) => m.role === "married" || m.role === "admin");
  if (married.length) await sql(STAGING, `insert into public.member_marital (member_id, married, set_by) values ${married.map((m) => `(${q(m.id)}, true, ${q(made[0].id)})`).join(",")} on conflict (member_id) do update set married = true;`).catch((e) => console.log("סימון נשואים:", e.message.slice(0, 120)));
  const all = saved.filter((x) => !made.some((m) => m.email === x.email)).concat(made);
  fs.writeFileSync(OUT, JSON.stringify(all, null, 1));
  console.log("נוצרו " + made.length + " חברי בדיקה; הסיסמאות ב-" + OUT);
}

(async () => {
  const what = process.argv[2], n = +process.argv[3] || 200;
  if (what === "people") await make([
    { email: "admin" + DOMAIN, name: "מנהל בדיקה", role: "admin" },
    { email: "married" + DOMAIN, name: "נשוי בדיקה", role: "married" },
    { email: "single" + DOMAIN, name: "רווק בדיקה", role: "single" },
  ]);
  // a guest shown the site, signed in by the button on staging's entry page (build.js reads it from the same file); a plain single member
  else if (what === "guest") { await make([{ email: "guest" + DOMAIN, name: "אורח · מכון חכמת התורה", role: "guest" }]); await sql(STAGING, fs.readFileSync(path.join(__dirname, "guest.sql"), "utf8")); }
  else if (what === "load") await make(Array.from({ length: n }, (_, i) => ({ email: "load" + i + DOMAIN, name: "עומס " + i, role: "single" })));
  else if (what === "remove") {
    const ids = (await sql(STAGING, `select id from auth.users where email like '%${DOMAIN}'`)).map((x) => x.id);
    if (ids.length) await sql(STAGING, `delete from public.profiles where id in (${ids.map(q).join(",")}); delete from auth.identities where user_id in (${ids.map(q).join(",")}); delete from auth.users where id in (${ids.map(q).join(",")});`);
    await sql(STAGING, `delete from public.applications where email like '%${DOMAIN}'`);
    if (fs.existsSync(OUT)) fs.unlinkSync(OUT);
    console.log("הוסרו " + ids.length);
  }
  else throw new Error("people | load N | remove");
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
