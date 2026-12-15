// Builds a backup into the STAGING project: the database's structure, then (with --data) its rows. It cannot reach the real site:
// every call goes through api.js, which refuses any project but staging and reads only staging's own key.
//   node site\tools\staging\restore.js <backup folder> --print     writes the structure as SQL to look at, touches nothing
//   node site\tools\staging\restore.js <backup folder>             builds the structure on staging (an empty project)
//   node site\tools\staging\restore.js <backup folder> --data      also loads the rows and compares the counts with the backup
//   node site\tools\staging\restore.js --wipe                      removes every row and account from staging, for the demo data
//   node site\tools\staging\restore.js --files <files mirror>       puts the monthly copy of the Storage files (backup.js --files, folder "קבצים") back into staging
// What a backup does not hold and so is not restored: passwords (members set a new one), file contents, secrets, scheduled jobs.
const fs = require("fs"), path = require("path"), readline = require("readline");
const { STAGING, PRODUCTION, sql, api } = require("./api");

const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith("--")), PRINT = args.includes("--print"), DATA = args.includes("--data"), WIPE = args.includes("--wipe");
const q = (n) => '"' + String(n).replace(/"/g, '""') + '"';
const roles = (r) => String(r).replace(/[{}]/g, "").split(",").map((x) => (x === "public" ? "public" : q(x))).join(", ");

function structureSql(s) {
  const out = [];
  out.push("-- built by site/tools/staging/restore.js for project " + STAGING, "set check_function_bodies = off;");
  // pg_cron is left out on purpose: staging must not send mail or run the site's jobs
  for (const e of ["pgcrypto", "uuid-ossp", "pg_net"]) out.push(`create extension if not exists ${q(e)} with schema extensions;`);
  for (const x of s.sequences) out.push(`create sequence if not exists public.${q(x.n)} as ${x.type} start ${x.start} increment ${x.inc} minvalue ${x.min} maxvalue ${x.max}${x.cycle ? " cycle" : ""};`);
  for (const t of s.types) out.push(`do $$ begin create type public.${q(t.n)} as enum (${t.labels.map((l) => "'" + l.replace(/'/g, "''") + "'").join(", ")}); exception when duplicate_object then null; end $$;`);
  // tables first with plain columns; defaults come after the functions they may call
  for (const t of s.tables) out.push(`create table if not exists public.${q(t.t)} (${t.cols.map((c) => `${q(c.c)} ${c.type}${c.notnull ? " not null" : ""}`).join(", ")});`);
  for (const f of s.functions) out.push(f.d.trim().replace(/;?\s*$/, ";"));
  for (const t of s.tables) for (const c of t.cols) if (c.def && !c.identity && !c.generated) out.push(`alter table public.${q(t.t)} alter column ${q(c.c)} set default ${c.def};`);
  // an identity column numbers its own rows (admin_log.id): without it, every new row would be refused for an empty id
  for (const t of s.tables) for (const c of t.cols) if (c.identity) out.push(`alter table public.${q(t.t)} alter column ${q(c.c)} add generated ${c.identity === "a" ? "always" : "by default"} as identity;`);
  for (const c of s.constraintsFull) out.push(`alter table public.${q(c.t.replace(/^public\./, ""))} add constraint ${q(c.n)} ${c.d};`);
  const owned = new Set(s.constraintsFull.map((c) => c.n));
  for (const i of s.indexes) if (!owned.has(i.n)) out.push(i.d.replace(/^CREATE (UNIQUE )?INDEX /, (m) => m + "IF NOT EXISTS ") + ";");
  for (const v of s.views) out.push(`create or replace view public.${q(v.n)} with (security_invoker = true) as ${v.d.trim().replace(/;?$/, ";")}`);
  for (const t of s.tables) { if (t.rls) out.push(`alter table public.${q(t.t)} enable row level security;`); if (t.force_rls) out.push(`alter table public.${q(t.t)} force row level security;`); }
  const policy = (schema, table, p) => `create policy ${q(p.n || p.p)} on ${schema}.${q(table)} as ${String(p.p || p.permissive).toLowerCase()} for ${String(p.c || p.cmd).toLowerCase()} to ${roles(p.r)}${p.q ? ` using (${p.q})` : ""}${p.w ? ` with check (${p.w})` : ""};`;
  for (const p of s.policies.filter((x) => x.s === "public")) out.push(policy("public", p.t, { n: p.n, p: p.p, c: p.c, r: p.r, q: p.q, w: p.w }));
  for (const p of s.storagePolicies) out.push(`drop policy if exists ${q(p.n)} on storage.objects;`, policy("storage", "objects", p));
  for (const t of s.triggers) out.push(t.d + ";");
  // who may run each function, as on the real site (a new function is open to everyone until this)
  for (const f of s.functions) {
    const sig = `public.${q(f.n)}(${f.a})`;
    out.push(`revoke all on function ${sig} from public, anon, authenticated;`);
    const acl = String(f.acl || "").replace(/[{}"]/g, "");
    if (!f.acl) { out.push(`grant execute on function ${sig} to public;`); continue; }
    for (const entry of acl.split(",")) { const [who, rights] = entry.split("=")[0] !== undefined ? [entry.split("=")[0], (entry.split("=")[1] || "").split("/")[0]] : []; if (rights && rights.includes("X")) out.push(`grant execute on function ${sig} to ${who ? q(who) : "public"};`); }
  }
  for (const p of s.publication) out.push(`do $$ begin alter publication supabase_realtime add table public.${q(p.t)}; exception when duplicate_object then null; end $$;`);
  // functions that call the server (mail, the mail bridge) name the real project in their address: on staging they must call staging, never the real site
  const ddl = out.join("\n").split(PRODUCTION).join(STAGING);
  if (ddl.includes(PRODUCTION)) throw new Error("נשארה הפניה לאתר החי");
  return ddl;
}

// rows go in with triggers and foreign keys held back (replica), in chunks small enough for one request
// the management API refuses a quick run of requests (429): wait and send the same batch again
async function patient(text) {
  for (let wait = 5000; ; wait *= 2) {
    try { return await sql(STAGING, text); }
    catch (e) { if (!/^SQL 429/.test(e.message) || wait > 120000) throw e; await new Promise((r) => setTimeout(r, wait)); }
  }
}
// a rule added later as NOT VALID (update-88's size caps, applications_about_me) leaves the old rows on the live site alone, but it refuses
// them on any new insert, a restore too: the backup of 18.11.2026 stopped at an old application. So these rules are lifted while the
// rows go in and put back afterwards, NOT VALID again, exactly as the live site has them (found in the restore drill, 18.11.2026)
async function loadRows(folder) {
  const notValid = await patient(`select conrelid::regclass::text t, conname n, pg_get_constraintdef(oid) d from pg_constraint where not convalidated and contype in ('c', 'f') and connamespace = 'public'::regnamespace`);
  for (const c of notValid) await patient(`alter table ${c.t} drop constraint ${q(c.n)};`);
  try { await loadRowsNow(folder); }
  finally { for (const c of notValid) await patient(`alter table ${c.t} add constraint ${q(c.n)} ${c.d}${/NOT VALID/.test(c.d) ? "" : " NOT VALID"};`); }
  if (notValid.length) console.log("כללים שהורמו בזמן הטעינה והוחזרו: " + notValid.length);
}
// tables not loaded back, on purpose: a member's AI key lives in the vault, which no backup holds (backup.js keeps no secret), and its row
// without secret_id cannot even be written (6.12.2026: the restore stopped on it, "null value in column secret_id"). The member enters the key again
const NOT_RESTORED = new Set(["public.member_ai_keys"]);
async function loadRowsNow(folder) {
  const files = fs.readdirSync(path.join(folder, "data")).filter((f) => f.endsWith(".jsonl"));
  const order = ["auth.users.jsonl", "auth.identities.jsonl", "storage.buckets.jsonl"];
  const list = order.filter((f) => files.includes(f)).concat(files.filter((f) => f.startsWith("public."))).filter((f) => !NOT_RESTORED.has(f.replace(/.jsonl$/, "")));
  for (const f of list) {
    const table = f.replace(/\.jsonl$/, "").split(".").map(q).join(".");
    let batch = [], size = 0, n = 0, generated = null, blank = null, always = null;
    const send = async () => {
      if (!batch.length) return;
      // only the columns the backup holds: a column staging has and the live site does not yet keeps its own default
      // (a generated column, such as auth.users.confirmed_at, is computed by the database and cannot be written)
      // an id the database numbers by itself (generated always) takes the backup's own number only when told to (overriding system value)
      if (always === null) always = (await patient(`select count(*)::int n from information_schema.columns where table_schema || '.' || table_name = '${f.replace(/.jsonl$/, "")}' and identity_generation = 'ALWAYS'`))[0].n > 0;
      if (!generated) generated = new Set((await patient(`select column_name c from information_schema.columns where table_schema || '.' || table_name = '${f.replace(/\.jsonl$/, "")}' and is_generated = 'ALWAYS'`)).map((x) => x.c));
      // a required text column the backup leaves out on purpose (a token: bridge_tokens.token) gets a random stand-in that opens nothing
      if (!blank) blank = new Set((await patient(`select column_name c from information_schema.columns where table_schema || '.' || table_name = '${f.replace(/\.jsonl$/, "")}' and is_nullable = 'NO' and column_default is null and data_type = 'text'`)).map((x) => x.c));
      const names = Object.keys(batch[0]).filter((c) => !generated.has(c)).concat([...blank].filter((c) => !(c in batch[0])));
      const cols = names.map(q).join(", ");
      const vals = names.map((c) => (blank.has(c) ? `coalesce(${q(c)}, 'staging-' || md5(random()::text || clock_timestamp()::text))` : q(c))).join(", ");
      const json = JSON.stringify(batch).replace(/\$tag\$/g, "");
      await patient(`set session_replication_role = replica; insert into ${table} (${cols}) ${always ? "overriding system value " : ""}select ${vals} from jsonb_populate_recordset(null::${table}, $tag$${json}$tag$::jsonb) on conflict do nothing; set session_replication_role = origin;`);
      n += batch.length; batch = []; size = 0;
    };
    for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(folder, "data", f)) })) {
      if (!line.trim()) continue;
      batch.push(JSON.parse(line)); size += line.length;
      if (size > 300000) await send();
    }
    await send();
    console.log(String(n).padStart(6), table);
  }
  // an identity column's own counter goes past the highest number restored, so the next new row does not collide
  await patient(`do $$ declare r record; begin for r in select table_name t, column_name c from information_schema.columns where table_schema = 'public' and is_identity = 'YES' loop execute format('select setval(pg_get_serial_sequence(%L, %L), greatest(1, coalesce((select max(%I) from public.%I), 1)))', 'public.' || r.t, r.c, r.c, r.t); end loop; end $$;`).catch(() => {});
  for (const x of JSON.parse(fs.readFileSync(path.join(folder, "structure.json"), "utf8")).sequences) await patient(`select setval('public.${q(x.n)}', greatest(1, coalesce((select max(id) from public.${q(x.n.replace(/_id_seq$/, ""))}), 1)));`).catch(() => {});
}

async function compare(folder) {
  const want = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8")).counts, bad = [], drift = [];
  for (const [t, n] of Object.entries(want)) {
    if (t === "cron.job" || t === "storage.objects" || NOT_RESTORED.has(t)) continue;   // not restored, on purpose
    // a table the live site has and staging does not (an update run only on live): with rows it is a real loss, empty it is only a difference in structure
    const [{ e }] = await patient(`select to_regclass('${t.split(".").map(q).join(".").replace(/'/g, "''")}') is not null e`);
    if (!e) { (n ? bad : drift).push(`${t}: אין טבלה כזו בניסיון (${n} שורות בגיבוי)`); continue; }
    const [{ c }] = await patient(`select count(*)::int c from ${t.split(".").map(q).join(".")}`);
    // fewer rows is a loss; more is not (the load itself notes access changes, and staging may have a newer bucket than the backup)
    if (c < n) bad.push(`${t}: ${c} מתוך ${n}`); else if (c > n) drift.push(`${t}: ${c} שורות, ${n} בגיבוי (עודף, לא חסר)`);
  }
  if (drift.length) console.log("הבדל במבנה (טבלאות ריקות שקיימות רק באתר החי):\n  " + drift.join("\n  "));
  console.log(bad.length ? "חסרות שורות:\n  " + bad.join("\n  ") : "כל הטבלאות זהות בספירה לגיבוי");
  return !bad.length;
}

async function wipe() {
  const tables = await sql(STAGING, `select string_agg('public.' || quote_ident(tablename), ', ') t from pg_tables where schemaname = 'public'`);
  if (tables[0].t) await sql(STAGING, `truncate ${tables[0].t} restart identity cascade;`);
  await sql(STAGING, `delete from auth.identities; delete from auth.users;`);
  console.log("הפרויקט ריק מנתונים");
}

// the files: every file of the mirror (<bucket>/<path>) is uploaded to the same bucket and path on staging, over what is there
// (staging's service key, from the management API, held only in memory); then the count is compared with the mirror's index
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", webm: "audio/webm", wav: "audio/wav", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
async function restoreFiles(mirror) {
  const k = await api(STAGING, "/api-keys?reveal=true"), svc = (Array.isArray(k.body) ? k.body : []).find((x) => x.name === "service_role");
  if (!svc || !svc.api_key) throw new Error("אין מפתח שירות לפרויקט הבדיקה");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.startsWith(".") ? [] : [path.join(d, e.name)]));
  const files = walk(mirror), t0 = Date.now();
  // each file's type as the live site stored it (storage.objects in the newest backup); else from its first bytes; else from its name.
  // A recording kept as .bin (audio/x-m4a on the site) was refused as application/octet-stream in the drill of 18.11.2026.
  const meta = {};
  try {
    const home = process.env.LADAAT_BACKUPS || path.join(process.env.USERPROFILE || require("os").homedir(), "לדעת-גיבויים"), last = fs.readdirSync(home).filter((d) => fs.existsSync(path.join(home, d, "data", "storage.objects.jsonl"))).sort().pop();
    if (last) for (const line of fs.readFileSync(path.join(home, last, "data", "storage.objects.jsonl"), "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue; const o = JSON.parse(line); if (o.metadata && o.metadata.mimetype) meta[o.bucket_id + "/" + o.name] = o.metadata.mimetype;
    }
  } catch (e) {}
  const sniff = (b) => b.slice(4, 8).toString("latin1") === "ftyp" ? "audio/mp4" : b.slice(0, 4).toString("latin1") === "%PDF" ? "application/pdf"
    : b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b.slice(0, 4).toString("latin1") === "OggS" ? "audio/ogg"
    : b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? "audio/webm" : b.slice(0, 3).toString("latin1") === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) ? "audio/mpeg"
    : b.slice(0, 4).toString("latin1") === "RIFF" ? (b.slice(8, 12).toString("latin1") === "WEBP" ? "image/webp" : "audio/wav") : null;
  const typeOf = (key, name, buf) => meta[key] || MIME[(name.split(".").pop() || "").toLowerCase()] || sniff(buf) || "application/octet-stream";
  let ok = 0, bytes = 0; const bad = [];
  for (const file of files) {
    const [bucket, ...rest] = path.relative(mirror, file).split(path.sep), name = rest.join("/"), buf = fs.readFileSync(file);
    const r = await fetch("https://" + STAGING + ".supabase.co/storage/v1/object/" + encodeURIComponent(bucket) + "/" + rest.map(encodeURIComponent).join("/"), {
      method: "POST", headers: { apikey: svc.api_key, Authorization: "Bearer " + svc.api_key, "x-upsert": "true", "Content-Type": typeOf(bucket + "/" + name, name, buf) }, body: buf });
    if (r.ok) { ok++; bytes += buf.length; } else bad.push(bucket + "/" + name + " " + r.status + " " + (await r.text()).slice(0, 80));
  }
  let index = {}; try { index = JSON.parse(fs.readFileSync(path.join(mirror, ".index.json"), "utf8")); } catch (e) {}
  const want = Object.keys(index).filter((x) => x !== "__at").length;
  console.log("קבצים: הועלו " + ok + " מתוך " + files.length + " (" + Math.round(bytes / 1e5) / 10 + "MB, " + Math.round((Date.now() - t0) / 1000) + " שניות)" + (want ? ", ברשימת המראה " + want : "") + (bad.length ? "\nנכשלו:\n  " + bad.join("\n  ") : ""));
  return !bad.length;
}

(async () => {
  if (WIPE) return wipe();
  if (args.includes("--files")) { if (!dir) throw new Error("צריך לתת את תיקיית הקבצים (קבצים)"); if (!(await restoreFiles(dir))) process.exit(1); return; }
  if (!dir) throw new Error("צריך לתת תיקיית גיבוי");
  // the rows only, into the structure already there (after --wipe): for a staging that already runs updates the live site does not have yet
  if (args.includes("--data-only")) { await loadRows(dir); if (!(await compare(dir))) process.exit(1); return; }
  const s = JSON.parse(fs.readFileSync(path.join(dir, "structure.json"), "utf8"));
  if (!s.tables || !s.constraintsFull) throw new Error("הגיבוי הזה ישן מדי: אין בו את המבנה המלא. הריצו גיבוי חדש");
  const ddl = structureSql(s);
  if (PRINT) { const out = path.join(__dirname, "..", "..", "..", "משרד", "זמני", "staging-structure.sql"); fs.writeFileSync(out, ddl); return console.log("נכתב:", out); }
  const [{ n }] = await sql(STAGING, `select count(*)::int n from pg_tables where schemaname = 'public'`);
  if (n > 0) throw new Error("בפרויקט הבדיקה כבר יש " + n + " טבלאות. הוא צריך להיות ריק לבנייה");
  await sql(STAGING, ddl);
  console.log("המבנה נבנה");
  if (DATA) { await loadRows(dir); await compare(dir); }
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
