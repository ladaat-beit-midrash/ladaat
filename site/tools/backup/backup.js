// A nightly copy of the database on this computer, because the free plan keeps none.
//   node site\tools\backup\backup.js          writes a dated folder, keeps the last 14
//   node site\tools\backup\backup.js --dry    only counts rows, writes nothing
// Reads through a read-only transaction with the key in site\secrets.txt, which is never printed. The folder is outside the project, so it never
// reaches a version copy or the site. It holds members' data: it stays on this computer and is not sent or synced anywhere.
// What it does NOT hold: the secrets in the vault and in Edge Functions. The files in Storage (attachments, photos, recordings) are copied once
// a month, into one mirror folder ("קבצים") next to the Drive copies (or here when Drive is missing): only new or changed files are fetched.
//   node site	oolsackupackup.js --files    only the file copy, now
const fs = require("fs"), path = require("path"), os = require("os");

const REF = "jclvtrmxlqnuxopfcwyv", KEEP = 14, PAGE = 5000;
const ROOT = path.resolve(__dirname, "..", "..", "..");
// the home folder itself, because Documents and Desktop are what cloud sync usually takes
const HOME = process.env.LADAAT_BACKUP_DIR || path.join(os.homedir(), "לדעת-גיבויים");
// no secrets on disk: password hashes and login, recovery and bridge tokens stay out. After a restore members set a new password, and the mail bridge issues new links
const SECRET_COLUMN = /(token|secret|password|api_?key)/i;
const DRY = process.argv.includes("--dry");
// in the cloud (GitHub Actions, .github/workflows/nightly-backup.yml, Moshe 6.12.2026) the key comes from the repo's secrets, and only the
// database copy runs: no Drive, no Storage files, no code push. The workflow encrypts the folder before it leaves the runner.
const CLOUD = !!process.env.GITHUB_ACTIONS;
const key = CLOUD ? String(process.env.SUPABASE_ACCESS_TOKEN || "").trim() : fs.readFileSync(path.join(ROOT, "site", "secrets.txt"), "utf8").split(/\r?\n/).find((l) => /^\s*sbp_\S+\s*$/.test(l)).trim();

async function ask(sql) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ query: `begin read only; ${sql}; ` }), signal: AbortSignal.timeout(120000),
    }).catch((e) => ({ ok: false, status: 0, json: async () => ({ message: e.message }) }));
    if (r.ok) return r.json();
    const why = await r.json().catch(() => ({}));
    if (attempt >= 4 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(`${r.status} ${String(why.message || "").slice(0, 200)}`);
    await new Promise((ok) => setTimeout(ok, attempt * attempt * 5000));
  }
}

// the tables that make up the site; auth is here because without its accounts the members' rows cannot be restored
const DATA = async () => [...(await ask(`select schemaname||'.'||quote_ident(tablename) t from pg_tables where schemaname='public' order by 1`)).map((x) => x.t),
  "auth.users", "auth.identities", "storage.objects", "storage.buckets", "cron.job"];

// enough to build the same database again on an empty project (site/tools/staging/restore.js)
const STRUCTURE = {
  columns: `select table_schema s, table_name t, column_name c, ordinal_position o, data_type d, udt_name u, is_nullable n, column_default v from information_schema.columns where table_schema='public' order by 2,4`,
  tables: `select c.relname t, c.relrowsecurity rls, c.relforcerowsecurity force_rls, obj_description(c.oid) note,
    (select json_agg(json_build_object('c', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'notnull', a.attnotnull, 'def', pg_get_expr(d.adbin, d.adrelid), 'identity', a.attidentity, 'generated', a.attgenerated) order by a.attnum)
       from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) cols
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`,
  sequences: `select c.relname n, format_type(s.seqtypid, null) type, s.seqstart start, s.seqincrement inc, s.seqmin min, s.seqmax max, s.seqcycle cycle from pg_sequence s join pg_class c on c.oid = s.seqrelid where c.relnamespace = 'public'::regnamespace order by 1`,
  types: `select t.typname n, (select json_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid) labels from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype = 'e' order by 1`,
  extensions: `select extname n from pg_extension order by 1`,
  constraintsFull: `select c.conrelid::regclass::text t, c.conname n, c.contype k, pg_get_constraintdef(c.oid) d from pg_constraint c where c.connamespace = 'public'::regnamespace and c.conrelid <> 0 order by case c.contype when 'p' then 1 when 'u' then 2 when 'c' then 3 else 4 end, 1, 2`,
  storagePolicies: `select policyname n, permissive p, roles::text r, cmd c, qual q, with_check w from pg_policies where schemaname = 'storage' and tablename = 'objects' order by 1`,
  constraints: `select conrelid::regclass::text t, conname n, pg_get_constraintdef(oid) d from pg_constraint where connamespace='public'::regnamespace order by 1,2`,
  indexes: `select tablename t, indexname n, indexdef d from pg_indexes where schemaname='public' order by 1,2`,
  policies: `select schemaname s, tablename t, policyname n, permissive p, roles::text r, cmd c, qual q, with_check w from pg_policies where schemaname in ('public','storage') order by 1,2,3`,
  functions: `select p.proname n, pg_get_function_identity_arguments(p.oid) a, pg_get_functiondef(p.oid) d, p.proacl::text acl from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f' and not exists (select 1 from pg_depend x where x.objid=p.oid and x.deptype='e') order by 1,2`,
  triggers: `select c.relname t, tg.tgname n, pg_get_triggerdef(tg.oid) d from pg_trigger tg join pg_class c on c.oid=tg.tgrelid where c.relnamespace='public'::regnamespace and not tg.tgisinternal order by 1,2`,
  views: `select viewname n, definition d from pg_views where schemaname='public'`,
  publication: `select tablename t from pg_publication_tables where pubname='supabase_realtime' order by 1`,
};

// ---------- the files in Storage, once a month ----------
// The service key comes from the management API with the same access key, held only in memory. Each file is fetched by its bucket and
// name; an index (קבצים.index.json) keeps what was fetched and when it last changed, so a month only adds what is new. Files deleted on
// the site stay in the mirror: a deletion is not a reason to lose a copy. On C: it stops while less than 1GB would remain free.
const FILES_EVERY = 28 * 864e5;
async function copyFiles(base, force) {
  const target = path.join(base, "קבצים"), indexFile = path.join(target, ".index.json");
  let index = {};
  try { index = JSON.parse(fs.readFileSync(indexFile, "utf8")); } catch (e) {}
  if (!force && index.__at && Date.now() - index.__at < FILES_EVERY) return console.log("הקבצים הועתקו לפני פחות מחודש, " + new Date(index.__at).toLocaleDateString("he-IL"));
  const keys = await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, { headers: { Authorization: "Bearer " + key } }).then((r) => r.json());
  const service = (Array.isArray(keys) ? keys : []).find((k) => k.name === "service_role");
  if (!service || !service.api_key) throw new Error("no service key for the files");
  const list = await ask(`select bucket_id b, name n, coalesce((metadata->>'size')::bigint, 0) s, extract(epoch from updated_at)::bigint u from storage.objects where name not like '%/.emptyFolderPlaceholder' order by 1, 2`);
  const todo = list.filter((o) => index[o.b + "/" + o.n] !== o.u), need = todo.reduce((a, o) => a + Number(o.s), 0);
  if (/^c:/i.test(target) && fs.statfsSync) { const st = fs.statfsSync(path.parse(target).root); if (st.bavail * st.bsize - need < 1e9) throw new Error("not enough room on C: for " + Math.round(need / 1e6) + "MB of files"); }
  let got = 0, bytes = 0, bad = 0;
  for (const o of todo) {
    const r = await fetch(`https://${REF}.supabase.co/storage/v1/object/authenticated/${encodeURIComponent(o.b)}/${o.n.split("/").map(encodeURIComponent).join("/")}`,
      { headers: { Authorization: "Bearer " + service.api_key, apikey: service.api_key }, signal: AbortSignal.timeout(120000) }).catch(() => null);
    if (!r || !r.ok) { bad++; continue; }
    const buf = Buffer.from(await r.arrayBuffer()), file = path.join(target, o.b, ...o.n.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
    index[o.b + "/" + o.n] = o.u; got++; bytes += buf.length;
  }
  if (!bad) index.__at = Date.now();   // a month with failures tries again the next night
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(indexFile, JSON.stringify(index));
  console.log("קבצים: " + list.length + " בסך הכול, הועתקו עכשיו " + got + " (" + Math.round(bytes / 1e6) + "MB)" + (bad ? ", " + bad + " נכשלו ויעברו שוב" : "") + " · " + target);
}
function filesHome() { const d = process.env.LADAAT_DRIVE_DIR || ["G:\\האחסון שלי", "G:\\My Drive"].map((p) => path.join(p, "לדעת-גיבויים")).find((p) => fs.existsSync(path.dirname(p))); return d || HOME; }

// the network first: a run made up right after the computer came on (it was off for days, 30.11-6.12.2026) began before the connection
// was up, and each call waited its 120 s; the run hung for ten minutes and saved nothing. A short knock every 15 s, up to 15 minutes; any
// answer at all (even 401) means the network is there
async function waitNet() {
  for (let i = 0; i < 60; i++) {
    const up = await fetch("https://api.supabase.com/v1/projects", { signal: AbortSignal.timeout(10000) }).then(() => true, () => false);
    if (up) { if (i) console.log("הרשת חזרה אחרי " + Math.round(i * 15 / 60) + " דקות"); return; }
    await new Promise((ok) => setTimeout(ok, 15000));
  }
  throw new Error("אין חיבור ל-api.supabase.com כבר 15 דקות");
}

(async () => {
  await waitNet();
  if (process.argv.includes("--files")) { await copyFiles(filesHome(), true); return; }
  const stamp = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "_").replace(/:/g, "-");
  const tables = await DATA();
  const dir = path.join(HOME, stamp), tmp = dir + ".partial", counts = {};
  if (!DRY) fs.mkdirSync(path.join(tmp, "data"), { recursive: true });

  for (const t of tables) {
    const [{ n }] = await ask(`select count(*)::int n from ${t}`);
    counts[t] = n;
    if (DRY || !n) continue;
    const [schema, name] = t.split(".");
    const cols = (await ask(`select column_name c from information_schema.columns where table_schema='${schema}' and table_name='${name}' order by ordinal_position`))
      .map((x) => x.c).filter((c) => !SECRET_COLUMN.test(c)).map((c) => `"${c}"`).join(", ");
    // one JSON row per line, so a big table never has to fit in memory and a damaged line loses only itself
    const out = fs.createWriteStream(path.join(tmp, "data", t + ".jsonl"));
    let written = 0;
    for (let from = 0; from < n; from += PAGE) {
      const rows = await ask(`select to_jsonb(x) j from (select ${cols} from ${t} offset ${from} limit ${PAGE}) x`);
      for (const r of rows) { out.write(JSON.stringify(r.j) + "\n"); written++; }
      if (!rows.length) break;
    }
    await new Promise((ok, no) => out.end((e) => (e ? no(e) : ok())));
    if (written < n) throw new Error(`${t}: נכתבו ${written} מתוך ${n}`);
  }

  if (DRY) { Object.entries(counts).forEach(([t, n]) => console.log(String(n).padStart(7), t)); console.log("בדיקה בלבד. לא נכתב דבר."); return; }

  const structure = {};
  for (const name of Object.keys(STRUCTURE)) structure[name] = await ask(STRUCTURE[name]);
  fs.writeFileSync(path.join(tmp, "structure.json"), JSON.stringify(structure, null, 1));
  fs.writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify({ at: new Date().toISOString(), project: REF, counts, notIncluded: ["storage file bytes", "vault secrets", "edge function secrets"] }, null, 1));
  // only a finished copy gets its real name, so a run that died never looks like a backup
  fs.renameSync(tmp, dir);

  const old = fs.readdirSync(HOME).filter((d) => /^\d{4}-\d\d-\d\d_/.test(d)).sort();
  old.filter((d) => d.endsWith(".partial")).forEach((d) => fs.rmSync(path.join(HOME, d), { recursive: true, force: true }));
  const whole = old.filter((d) => !d.endsWith(".partial"));
  whole.slice(0, Math.max(0, whole.length - KEEP)).forEach((d) => fs.rmSync(path.join(HOME, d), { recursive: true, force: true }));
  console.log("נשמר:", dir, "·", Object.values(counts).reduce((a, b) => a + b, 0), "שורות");

  // a second copy in Moshe's Google Drive (Drive for desktop, drive G:), so a broken computer loses nothing. Only this folder goes there,
  // never the project. If Drive isn't running, the local copy stands and the run still succeeds.
  const DRIVE = process.env.LADAAT_DRIVE_DIR || ["G:\\האחסון שלי", "G:\\My Drive"].map((p) => path.join(p, "לדעת-גיבויים")).find((p) => fs.existsSync(path.dirname(p)));
  if (CLOUD) { console.log("ענן: רק המסד, בלי Drive, קבצים וקוד"); return; }
  if (DRIVE) {
    try {
      fs.mkdirSync(DRIVE, { recursive: true });
      fs.cpSync(dir, path.join(DRIVE, stamp), { recursive: true });
      const inDrive = fs.readdirSync(DRIVE).filter((d) => /^\d{4}-\d\d-\d\d_/.test(d)).sort();
      inDrive.slice(0, Math.max(0, inDrive.length - KEEP)).forEach((d) => fs.rmSync(path.join(DRIVE, d), { recursive: true, force: true }));
      console.log("ועותק ב-Google Drive:", path.join(DRIVE, stamp));
    } catch (e) { console.error("העותק ב-Google Drive נכשל, הגיבוי במחשב קיים:", e.message); }
  }
  // once a month, the files too (a failure here never spoils the night's database copy)
  try { await copyFiles(filesHome(), false); } catch (e) { console.error("העתקת הקבצים נכשלה, הגיבוי של מסד הנתונים קיים:", e.message); }
  beat("נשמר, " + Object.values(counts).reduce((a, b) => a + b, 0) + " שורות");
  // then the code and the office to the private GitHub repo (Moshe 6.12.2026); its failure never spoils the database copy
  if (!DRY && !process.argv.includes("--files")) {
    try { require("child_process").execFileSync(process.execPath, [path.join(ROOT, "site", "tools", "code-backup.js")], { cwd: ROOT, stdio: "inherit", timeout: 600000 }); }
    catch (e) { console.error("גיבוי הקוד לגיטהאב נכשל, גיבוי המסד קיים:", e.message); }
  }
})().catch((e) => { console.error("הגיבוי נכשל:", e.message); beat("נכשל: " + e.message); process.exit(1); });
// "רצתי" in משרדסיכומיםדופק-משימות.md (site/tools/pulse.js, 27.11.2026), also on Shabbat: the backup only reads, and sends nothing.
// Only the count and the error go there, never a row of data. pulse.js check says when the last whole backup is older than 26 hours
function beat(note) { if (DRY || process.argv.includes("--files")) return; try { require(path.join(ROOT, "site", "tools", "pulse.js")).beat("Ladaat-Backup", note); } catch (e) { console.error("הדופק לא נכתב:", e.message); } }
