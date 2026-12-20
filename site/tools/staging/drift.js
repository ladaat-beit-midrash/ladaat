// לדעת · does staging still hold what the live site holds? (20.12.2026) Read-only on BOTH projects: one select each, nothing is written.
// On 20.12.2026 staging was found at an old structure: 16 functions of updates 268-278, 12 RLS rules and the select grant on
// profiles.removed_at/removed_by were missing, and two uploads to the live site failed (login check, privacy check).
// Compares, live against staging: every function of public/private (by a hash of its definition, with the project address made equal),
// every RLS rule (by a hash of its text), and the column grants of profiles.
//   missing on staging  = the live site has it and staging does not: THAT is the break (it fails the check)
//   differs             = both have it with another text: normally staging is ahead (an update not yet live), so it is only listed
//   only on staging     = unmerged work (greeting_inbox...): only listed
// Use: node site/tools/staging/drift.js [--quiet]      exit 0 = nothing missing, 1 = something is missing, 2 = the check itself could not run
//      require("./drift").check()  returns { missing: [...], differs: [...], extra: [...] }
const crypto = require("crypto");
const { STAGING, PRODUCTION, sql } = require("./api");
const live = require("../live-db.js");

const Q = `select 'fn' k, p.pronamespace::regnamespace::text || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' n, pg_get_functiondef(p.oid) d
    from pg_proc p where p.prokind = 'f' and p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  union all
  select 'rls', schemaname || '.' || tablename || ' · ' || policyname, coalesce(cmd, '') || '|' || coalesce(roles::text, '') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '')
    from pg_policies where schemaname in ('public', 'storage')
  union all
  select 'grant', 'profiles.' || a.attname || ' → ' || r.rolname, 'select'
    from pg_attribute a, pg_roles r where a.attrelid = 'public.profiles'::regclass and a.attnum > 0 and not a.attisdropped and r.rolname in ('anon', 'authenticated')
     and has_column_privilege(r.rolname, 'public.profiles', a.attname, 'select')`;
const norm = (d) => crypto.createHash("md5").update(String(d).split(PRODUCTION).join("<project>").split(STAGING).join("<project>").replace(/\s+/g, " ").trim()).digest("hex");
const map = (rows) => new Map(rows.map((r) => [r.k + " " + r.n, norm(r.d)]));

async function check() {
  const [L, S] = await Promise.all([live.sql(Q), sql(STAGING, Q)]);
  const l = map(L), s = map(S), missing = [], differs = [], extra = [];
  for (const [k, h] of l) { if (!s.has(k)) missing.push(k); else if (s.get(k) !== h) differs.push(k); }
  for (const k of s.keys()) if (!l.has(k)) extra.push(k);
  return { missing, differs, extra, live: l.size, staging: s.size };
}

// for deploy-staging.js and weekly.js: one line, never throws (a check that cannot run must not stop a deploy)
async function warn(label) {
  try {
    const r = await check();
    if (r.missing.length) console.log("⚠ " + (label || "אתר הניסיון") + ": חסרים בו " + r.missing.length + " פריטים שיש בחי (פונקציות, כללי RLS, הרשאות). הרצה מלאה: node site/tools/staging/drift.js\n   " + r.missing.slice(0, 8).join("\n   ") + (r.missing.length > 8 ? "\n   ..." : ""));
    else console.log("✓ אתר הניסיון מכיל את כל מה שיש בחי (" + r.live + " פריטים נבדקו, " + r.differs.length + " שונים בנוסח, אצלו קדימה בדרך כלל)");
    return r;
  } catch (e) { console.log("(בדיקת ההשוואה לחי לא רצה: " + String(e.message).slice(0, 100) + ")"); return null; }
}
module.exports = { check, warn };

if (require.main === module) {
  check().then((r) => {
    const list = (t, a) => a.length && console.log(t + " (" + a.length + "):\n  " + a.join("\n  "));
    list("חסר באתר הניסיון", r.missing);
    if (!process.argv.includes("--quiet")) { list("נוסח שונה", r.differs); list("רק באתר הניסיון", r.extra); }
    console.log(r.missing.length ? "נכשל: חסרים " + r.missing.length + " פריטים" : "עובר: לא חסר דבר (חי " + r.live + ", ניסיון " + r.staging + ")");
    process.exit(r.missing.length ? 1 : 0);
  }).catch((e) => { console.error("הבדיקה לא רצה: " + e.message); process.exit(2); });
}
