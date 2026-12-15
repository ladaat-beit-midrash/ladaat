// checks against the live database and project settings. Read-only: one SELECT and GET requests.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const FAIL = "fail", WARN = "warn", PASS = "pass";

// tables that only the server touches: RLS on with no policy is the correct state
const SERVER_ONLY = ["bridge_events", "bridge_seen", "bridge_tokens", "mail_bridge", "mail_count", "mail_state", "quiet_fetch", "quiet_windows"];
// reached before signing in (the join form), or harmless by construction
const ANON_OK = ["app_is_fresh", "application_status", "apply_to_join", "bug_signature", "can_add_file", "can_read_file", "can_see_event", "can_see_space", "invitation_email", "invitation_target", "is_admin", "is_member", "member_by_name", "note_hidden", "post_hidden", "space_hidden", "thread_hidden", "admin_peek", "admin_spaces"];
const SERVER_FN = /^(mail_|bridge_|notice_|mailbox_|paypal_add_credits$|ai_charge$|ai_gemini_today$|pool_take$|notify_admins$|bug_scan$|quiet_fetch_now$|quiet_parse$|note_visible_to$)/;
const NEVER_LIVE = ["bridge_tokens", "bridge_seen", "bridge_events", "mail_bridge", "mail_state", "mail_count", "admin_log", "ai_guides", "ai_proposals", "ai_ideas", "ai_advice", "client_errors"];
const OPEN_INSERT_OK = ["applications|anyone applies", "app_recommenders|applicant names recommenders"];

const SQL = `select json_build_object(
 'norls',(select json_agg(c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity),
 'nopol',(select json_agg(c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and c.relrowsecurity and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname)),
 'pols',(select json_agg(json_build_object('t',tablename,'n',policyname,'c',cmd,'q',qual,'w',with_check)) from pg_policies where schemaname='public' and cmd<>'SELECT'),
 'views',(select json_agg(c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v' and not coalesce(c.reloptions::text,'') like '%security_invoker=true%'),
 'fns',(select json_agg(json_build_object('n',p.proname,'d',p.prosecdef,'p',coalesce(p.proconfig::text,'') like '%search_path%','tr',t.typname='trigger','anon',has_function_privilege('anon',p.oid,'execute'),'auth',has_function_privilege('authenticated',p.oid,'execute')))
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type t on t.oid=p.prorettype where n.nspname='public' and p.prokind='f' and not exists (select 1 from pg_depend dp where dp.objid=p.oid and dp.deptype='e')),
 'pub',(select json_agg(tablename) from pg_publication_tables where pubname='supabase_realtime'),
 'buckets',(select json_agg(json_build_object('id',id,'pub',public,'mime',allowed_mime_types)) from storage.buckets),
 'guardThreadOpen',(select pg_get_functiondef('public.guard_thread'::regproc) like '%new.author is distinct from auth.uid()%'),
 'guardThreadTags',(select pg_get_functiondef('public.guard_thread'::regproc) like '%new.tags%'),
 'guardPostCols',(select pg_get_functiondef('public.guard_post'::regproc) like '%new.space_id%' and pg_get_functiondef('public.guard_post'::regproc) like '%new.created_at%'),
 'checks',(select json_agg(c.conrelid::regclass::text||':'||pg_get_constraintdef(c.oid)) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='c' and c.conrelid::regclass::text in ('posts','reactions','applications','notifications','threads')),
 'cronFail',(select count(*) from cron.job_run_details where status='failed' and start_time>now()-interval '7 days'),
 'plantedFiles',(select count(*) from posts p, jsonb_array_elements(case when jsonb_typeof(p.files::jsonb)='array' then p.files::jsonb else '[]'::jsonb end) f where f ? 'data'),
 'badFiles',(select count(*) from posts where files is not null and jsonb_typeof(files::jsonb)<>'array'),
 'badPolls',(select count(*) from posts where poll is not null and jsonb_typeof((poll::jsonb)->'opts') is distinct from 'array'),
 'badEmoji',(select count(*) from reactions where emoji in ('constructor','__proto__','toString','valueOf','hasOwnProperty')),
 'svg',(select count(*) from storage.objects where metadata->>'mimetype' like '%svg%'),
 'wrongAuthor',(select count(*) from threads t where exists (select 1 from posts p where p.thread_id=t.id) and t.author is distinct from (select p.author from posts p where p.thread_id=t.id order by p.created_at,p.id limit 1)),
 'mfa',(select count(*) from auth.mfa_factors),
 'dbMB',(select pg_database_size(current_database())/1048576)
) j;`;

function ps(args) {
  const r = spawnSync(process.platform === "win32" ? "powershell" : "pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args], { encoding: "utf8", maxBuffer: 1 << 26, timeout: 180000 });
  return (r.stdout || "").trim();
}

module.exports = function (root) {
  const out = [];
  const add = (id, title, why, state, where = []) => out.push({ id, title, why, state, where });
  const tmp = path.join(root, "משרד", "זמני", `check-live-${process.pid}.sql`);
  let d, cfg = null;
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, SQL);
  try {
    const raw = ps(["-File", path.join(root, "site", "db", "run.ps1"), "-file", tmp]);
    if (!raw.startsWith("{") && !raw.startsWith("[")) throw new Error(raw.slice(0, 300) || "no answer");
    // a raw control character inside a value (PowerShell passes some through) is not valid JSON; as a space it is harmless here
    const j = JSON.parse(raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " "));
    d = (Array.isArray(j) ? j[0] : j).j;
  } finally { fs.rmSync(tmp, { force: true }); }
  try { cfg = JSON.parse(ps(["-File", path.join(__dirname, "live-config.ps1")])); } catch { /* reported below */ }
  const L = (x) => x || [];

  add("rls", "טבלאות בלי כללי גישה (`RLS`)", "טבלה בלי כללים פתוחה לכל מי שמחזיק במפתח הציבורי, וזה כל העולם.", L(d.norls).length ? FAIL : PASS, L(d.norls));
  const stray = L(d.nopol).filter((t) => !SERVER_ONLY.includes(t));
  add("leftovers", "טבלאות שנשארו בלי שימוש", "הן סגורות ולא מסוכנות, אבל מבלבלות כל בדיקה עתידית.", stray.length ? WARN : PASS, stray);
  add("views", "תצוגות שעוקפות את כללי הגישה", "תצוגה בלי `security_invoker` רואה הכול, גם מה שהקורא לא רשאי.", L(d.views).length ? FAIL : PASS, L(d.views));

  const broad = L(d.pols).filter((p) => {
    const txt = (p.q || "") + " " + (p.w || "");
    return !/auth\.uid\(\)|is_admin\(\)|is_member\(\)|can_see_space\(|can_see_event\(|tags_open_to\(|thread_open_to\(|sees_tags\(|sees_thread\(|marks_ok\(|EXISTS/.test(txt) && !OPEN_INSERT_OK.includes(p.t + "|" + p.n);
  }).map((p) => `${p.t}: ${p.n} (${p.c})`);
  add("broad", "כללי כתיבה בלי בדיקה מי כותב", "כלל כתיבה שלא בודק זהות מאפשר לכל אחד לשנות. שני כללי ההצטרפות מותרים במכוון.", broad.length ? FAIL : PASS, broad);
  add("anon-write", "כתיבה בלי כניסה, בלי הגבלת גודל או קצב", "הטפסים של ההצטרפות פתוחים לכל העולם. בלי מגבלה, אפשר למלא את המסד עד שהאתר עובר למצב קריאה בלבד.",
    L(d.checks).some((c) => /^applications:.*char_length/.test(c)) ? PASS : FAIL, ["applications"]);

  const fns = L(d.fns);
  const noPath = fns.filter((f) => f.d && !f.p).map((f) => f.n);
  add("definer-path", "פונקציות בהרשאת בעלים בלי `search_path`", "בלי נתיב קבוע אפשר לבלבל פונקציה שרצה בהרשאות מלאות.", noPath.length ? FAIL : PASS, noPath);
  const anon = fns.filter((f) => f.d && f.anon && !f.tr && !ANON_OK.includes(f.n) && f.n !== "rls_auto_enable").map((f) => f.n);
  add("definer-anon", "פונקציות בהרשאת בעלים שפתוחות למי שלא נכנס", "מי שלא נכנס לא צריך להגיע אליהן. הרשימה המותרת היא מה שטופס ההצטרפות וכללי הגישה צריכים.", anon.length ? WARN : PASS, anon);
  const leak = fns.filter((f) => SERVER_FN.test(f.n) && !f.tr && (f.anon || f.auth)).map((f) => f.n);
  add("server-fn", "פונקציות שרת שחבר יכול לקרוא להן", "אלה מוסיפות קרדיטים, שולחות מיילים וקוראות את מפתח הכספת. רק השרת רשאי.", leak.length ? FAIL : PASS, leak);

  add("guard-thread", "השומר על שרשורים (`guard_thread`)", "השומר מדלג על הבדיקה כשהחבר כותב את עצמו כבעלים, ולכן כל חבר יכול להשתלט על שרשור של אחר. הוכח על עותק מקומי של הפונקציה.", d.guardThreadOpen ? FAIL : PASS, d.guardThreadOpen ? ["guard_thread"] : []);
  add("guard-tags", "מי משנה תגיות של שרשור", "`tags` לא מוגן: מי שהוזמן לתגית סגורה יכול להסיר אותה ולחשוף את השרשור לכולם. הוכח על עותק מקומי.", d.guardThreadTags ? PASS : FAIL, d.guardThreadTags ? [] : ["guard_thread"]);
  add("guard-post", "מה מותר לשנות בהודעה קיימת (`guard_post`)", "השומר מגן רק על המחבר. חבר יכול להזיז הודעה שלו למקום אחר או לשנות את התאריך שלה.", d.guardPostCols ? PASS : WARN, d.guardPostCols ? [] : ["guard_post"]);

  const shape = (rx) => L(d.checks).some((c) => rx.test(c));
  const noShape = [];
  if (!shape(/^posts:.*files/)) noShape.push("posts.files");
  if (!shape(/^posts:.*poll/)) noShape.push("posts.poll");
  if (!shape(/^reactions:.*emoji/)) noShape.push("reactions.emoji");
  if (!shape(/^posts:.*char_length\(text\)|^posts:.*length\(text\)/)) noShape.push("posts.text");
  if (!shape(/^notifications:.*(char_length|length)\(text\)/)) noShape.push("notifications.text");
  add("shape", "עמודות בלי בדיקת צורה במסד", "הדף סומך על צורת הנתונים, אבל חבר יכול לכתוב ישירות למסד. מכאן נובעים שני החורים החמורים ביותר.", noShape.length ? FAIL : PASS, noShape);

  const planted = [];
  if (d.plantedFiles) planted.push(`${d.plantedFiles} קבצים מצורפים עם שדה data`);
  if (d.badFiles) planted.push(`${d.badFiles} הודעות עם files לא תקין`);
  if (d.badPolls) planted.push(`${d.badPolls} סקרים לא תקינים`);
  if (d.badEmoji) planted.push(`${d.badEmoji} תגובות זדוניות`);
  if (d.wrongAuthor) planted.push(`${d.wrongAuthor} שרשורים שהבעלים שלהם שונה מכותב ההודעה הראשונה`);
  add("planted", "סימנים לניצול בפועל בנתונים החיים", "שורות שהאתר לא כותב בעצמו. אם מופיע כאן משהו, בודקים מיד. שרשור מועבר יכול להיות תקין.", planted.length ? FAIL : PASS, planted);

  const pub = L(d.pub);
  const secret = pub.filter((t) => NEVER_LIVE.includes(t));
  add("rt-secret", "טבלאות רגישות בחיבור החי", "טבלה שאין בה צורך בחיבור החי לא צריכה להישלח דרכו.", secret.length ? FAIL : PASS, secret);
  add("rt-size", "מספר הטבלאות בחיבור החי", "כל שינוי עובר בדיקת הרשאה לכל מחובר. ראו את מסמך העמידות.", pub.length > 15 ? WARN : PASS, [`${pub.length} טבלאות`]);
  if (cfg) add("rt-public", "ערוץ חי פתוח למי שלא נכנס", "הערוץ `ladaat` ציבורי: זר יכול לראות מי מחובר ומי מקליד, ולשלוח `hide` שגורם לכל המחוברים לקרוא את הכול מחדש.", cfg.privateOnly ? PASS : FAIL, ["site/db.js:547"]);

  const bk = L(d.buckets);
  const pubB = bk.filter((b) => b.pub).map((b) => b.id);
  add("buckets", "תיקיות קבצים פתוחות לציבור", "קבצים פרטיים בתיקייה ציבורית נגישים בלי כניסה.", pubB.length ? FAIL : PASS, pubB);
  const wild = bk.filter((b) => L(b.mime).some((m) => m === "image/*")).map((b) => b.id);
  add("svg", "העלאת `SVG` מותרת", "`image/*` כולל קובצי `SVG`, ואלה יכולים להכיל קוד.", wild.length ? WARN : PASS, wild.concat(d.svg ? [`${d.svg} קיימים`] : []));
  add("cron", "משימות מתוזמנות שנכשלו בשבוע האחרון", "מיילים, שקט בשבת וגשר המייל תלויים בהן.", d.cronFail ? WARN : PASS, d.cronFail ? [`${d.cronFail} כשלים`] : []);
  add("mfa", "אימות דו-שלבי למנהלים", "חשבון מנהל שנפרץ פותח הכול, כולל מרחבים פרטיים.", d.mfa ? PASS : WARN, d.mfa ? [] : ["אין אף חשבון עם אימות דו-שלבי"]);
  add("db-size", "גודל המסד מול המגבלה", "בחריגה מ-500 מגה במסלול החינמי המסד עובר לקריאה בלבד.", d.dbMB > 400 ? FAIL : d.dbMB > 250 ? WARN : PASS, [`${d.dbMB} MB`]);

  if (!cfg) { add("config", "הגדרות הפרויקט", "המפתח לא הצליח לקרוא את ההגדרות, ולכן הבדיקות האלה לא רצו.", WARN, []); return out; }
  const a = cfg.auth || {};
  const weak = [];
  if (a.mailer_autoconfirm) weak.push("מיילים לא מאומתים בהרשמה");
  if (a.password_min_length < 10) weak.push(`סיסמה מינימלית ${a.password_min_length} תווים`);
  if (!a.password_hibp_enabled) weak.push("אין בדיקת סיסמאות שדלפו");
  if (!a.security_captcha_enabled) weak.push("אין `CAPTCHA`");
  add("auth", "הגדרות הכניסה", "הרשמה בלי אימות מייל מאפשרת למי שמכיר כתובת שאושרה לתפוס את מקומו של החבר.", a.mailer_autoconfirm ? FAIL : weak.length ? WARN : PASS, weak);
  add("backups", "גיבוי אוטומטי של המסד", "בלי גיבוי, טעות אחת או פריצה מוחקות את כל התוכן לתמיד.", cfg.backups > 0 || cfg.pitr ? PASS : FAIL, cfg.backups > 0 || cfg.pitr ? [] : ["אין אף גיבוי"]);
  add("ssl", "חיבור מוצפן בלבד למסד", "ברירת המחדל מאפשרת חיבור ישיר למסד גם בלי הצפנה.", cfg.ssl ? PASS : WARN, cfg.ssl ? [] : ["`ssl-enforcement` כבוי"]);
  add("odd-secrets", "סודות עם שם חריג בשרת", "כנראה הדבקה בטעות. הערכים לא נקראים.", L(cfg.oddSecrets).length ? WARN : PASS, L(cfg.oddSecrets));
  add("advisor", "ממצאים חמורים של היועץ של `Supabase`", "הבודק הרשמי של הספק.", L(cfg.advisorErrors).length ? FAIL : PASS, L(cfg.advisorErrors));
  return out;
};
