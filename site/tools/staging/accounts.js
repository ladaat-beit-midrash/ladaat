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
  for (const m of list) {
    if (saved.some((x) => x.email === m.email)) { made.push(saved.find((x) => x.email === m.email)); continue; }
    const password = "t-" + crypto.randomBytes(12).toString("base64url");
    const u = await admin(key, "/users", { method: "POST", body: JSON.stringify({ email: m.email, password, email_confirm: true }) });
    made.push({ ...m, id: u.id, password });
  }
  // their profiles, as an approved member has them; the married mark where asked (update-57)
  const rows = made.map((m) => `(${q(m.id)}, ${q(m.name)}, ${q(m.email)}, ${m.role === "admin"}, now(), '{"ui":{"toured":true,"noTips":true,"aboutSeen":true,"aiToured":true}}')`).join(",\n");
  await sql(STAGING, `insert into public.profiles (id, name, email, is_admin, joined_at, prefs) values ${rows} on conflict (id) do nothing;`);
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
  else if (what === "load") await make(Array.from({ length: n }, (_, i) => ({ email: "load" + i + DOMAIN, name: "עומס " + i, role: "single" })));
  else if (what === "remove") {
    const ids = (await sql(STAGING, `select id from auth.users where email like '%${DOMAIN}'`)).map((x) => x.id);
    if (ids.length) await sql(STAGING, `delete from public.profiles where id in (${ids.map(q).join(",")}); delete from auth.identities where user_id in (${ids.map(q).join(",")}); delete from auth.users where id in (${ids.map(q).join(",")});`);
    if (fs.existsSync(OUT)) fs.unlinkSync(OUT);
    console.log("הוסרו " + ids.length);
  }
  else throw new Error("people | load N | remove");
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
