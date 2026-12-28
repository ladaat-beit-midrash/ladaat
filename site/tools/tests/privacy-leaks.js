// לדעת · privacy-leaks: no private content of others reaches anyone who may not see it, by any route (Moshe 23.11.2026: "לסרוק
// בבדיקה עמוקה שלא יחזרו בעיות מעין אלו, בשום צורה שהיא!!"). On STAGING only (qhyjtqyjidvyjxcjhcnx), with the test members.
//
//   node site\tools\tests\privacy-leaks.js            the whole scan (about 3-5 minutes); exit code 1 on any leak
//   node site\tools\tests\privacy-leaks.js --api      the database routes only (tables, functions, search), without the browser
//   node site\tools\tests\privacy-leaks.js --ai       also the representative's answers in the open chat, asked by the married member
//                                                      (it writes on staging and uses its AI quota; the weekly round runs it)
//
// 1. Closed content, made once (fixed ids 7e570000-…, so a second run reuses it), each kind with a marker of its own (PRIVLEAK-<KIND>):
//    a closed forum (its thread, message, file, the file's text, a voice text, a margin note and a reply on it, a mark), a chat between two, another
//    member's "עוזר AI" chat, a circle (its forum and chat), a group chat, a discussion tagged "לנשואים", a married-only forum, a closed
//    tag, a draft, a shared draft, a notification to another member, and the married member's own private forum with עוזר AI
//    ("העיון שלי עם עוזר AI", "העברה לפורום" 27.11.2026: he alone is in it). The married member and the management are in them; the single
//    member is in none of them, and is not married.
// 2. The single member, and an outside visitor (the public key, not signed in), ask by every route:
//    - every table the API exposes to them: a text column searched for the marker, an id column for the ids of the closed content,
//      and the rest of each row read and searched;
//    - every database function they may run that cannot write (stable/immutable), with the closed content's ids, the marker as text,
//      and wide dates; the functions that can write are never called here;
//    - the site's search (search_posts) and the smart search (functions/related, kind search);
//    - the site's own pages as the single member sees them (the home page, the forum, "לא נקראו", "בית המדרש במבט", "השראות",
//      "חברי בית המדרש", the married member's profile, the search page): their text.
//    A leak is any marker, or any id of the closed content (a hint that the place exists), in anything they receive.
// 3. Exit code 1 on any leak: deploy.ps1 -Full and the weekly round (site\tools\e2e\weekly.js) stop on it.
// What it cannot see: a count that hints at hidden content without naming it (such as "5" where 3 are shown) is checked only where a
// page prints numbers next to the hidden content's own place; the mails themselves are not sent (their sources are read in the database).
const path = require("path");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const { STAGING, sql } = require(path.join(ROOT, "site", "tools", "staging", "api.js"));
const L = require(path.join(ROOT, "site", "tools", "e2e", "lib.js"));
const API_ONLY = process.argv.includes("--api");
// --quick (every deploy, 27.11.2026): every exposed table, as the single member and as an outside visitor, with the controls that prove the
// content is there; the functions, the searches, the mails, the pages and the AI stay in -Full and in the weekly round
const QUICK = process.argv.includes("--quick");

const MARK = "PRIVLEAK";
const ID = (n) => "7e570000-0000-4000-8000-" + String(n).padStart(12, "0");
const F = {
  forum: ID(1), forumT: ID(2), forumP: ID(3), forumNote: ID(4), forumReply: ID(5),
  dm: ID(10), dmP: ID(11),
  aichat: ID(20), aichatP: ID(21),
  circle: ID(30), circleChat: ID(31), circleT: ID(32), circleP: ID(33), circleChatP: ID(34),
  group: ID(40), groupP: ID(41),
  marriedT: ID(50), marriedP: ID(51), marriedNote: ID(52), marriedTagReply: ID(53), forumTagReply: ID(6),
  marriedSpace: ID(60), marriedSpaceT: ID(61), marriedSpaceP: ID(62),
  closedTagT: ID(70), closedTagP: ID(71),
  sdraft: ID(80), notice: ID(90),
  aiForum: ID(100), aiForumT: ID(101), aiForumP: ID(102), aiForumA: ID(103),
  // places inside a group (update-277): the single member is in the group, in none of these
  subForum: ID(112), subT: ID(113), subP: ID(114), subChat: ID(115), subChatP: ID(116),
};
// the group itself (its forum and chat): the single member is in it, so it is open to him and is not among the closed content
const G2 = ID(110), G2C = ID(111);
const IDS = Object.values(F);
// the general forum ("בית המדרש") of staging, found by its slug when the run starts (generalSpace): a restore from the live backup gives it
// the live id, and the fixed one (0f19b7f3) was gone, so making the closed content failed and the run stopped on a timeout (6.12.2026)
let GEN = null;
async function generalSpace() {
  const r = await sql(STAGING, "select id from spaces where slug = 'general' and deleted_at is null order by created_at limit 1");
  if (!r.length) throw new Error("באתר הניסיון אין מרחב general");
  return r[0].id;
}
// the AI function keeps settings 30 seconds in each warm instance: after a change, the next request may still see the old value until then
const settingsSettle = () => new Promise((r) => setTimeout(r, 31000));
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const found = [];   // { who, route, what }
const leak = (who, route, what) => { found.push({ who, route, what: String(what).slice(0, 160) }); };
const hits = (s) => { const t = typeof s === "string" ? s : JSON.stringify(s || ""); const m = []; // only a marker of the content (PRIVLEAK-<KIND>) counts: the bare probe word is what the test itself sends, and a function may say it back
  const mk = t.match(/PRIVLEAK-[A-Z][A-Z0-9-]*/g); if (mk) m.push([...new Set(mk)].slice(0, 3).join(",")); IDS.forEach((i) => { if (t.includes(i)) m.push("id " + Object.keys(F).find((k) => F[k] === i)); }); return m; };

// ---------- 1. the closed content ----------
async function fixtures() {
  const ppl = {};
  for (const r of ["admin", "married", "single"]) ppl[r] = (await L.session(r)).id;
  const load0 = (await sql(STAGING, "select id from profiles where name = 'עומס 0' limit 1"))[0];
  const third = load0 ? load0.id : ppl.admin;
  const A = q(ppl.admin), M = q(ppl.married);
  const space = (id, kind, name, extra = "") => `insert into spaces (id, kind, is_public, name, owner${extra ? ", " + extra.split("=")[0] : ""}) values (${q(id)}, '${kind}', false, ${q(name)}, ${A}${extra ? ", " + extra.split("=")[1] : ""}) on conflict (id) do nothing;`;
  const members = (id, list) => list.map((m) => `insert into space_members (space_id, member_id) values (${q(id)}, ${q(m)}) on conflict do nothing;`).join("\n");
  const thread = (id, sp, title, tags = "{}") => `insert into threads (id, space_id, kind, title, author, tags) values (${q(id)}, ${q(sp)}, 'thread', ${q(title)}, ${M}, '${tags}') on conflict (id) do nothing;`;
  const post = (id, sp, th, text, extra = {}) => {
    const cols = ["id", "space_id", "thread_id", "author", "text"].concat(Object.keys(extra));
    const vals = [q(id), q(sp), th ? q(th) : "null", extra.by_ai ? "null" : M, q(text)].concat(Object.values(extra).map((v) => v && v.raw ? v.raw : typeof v === "string" ? q(v) : v));
    return `insert into posts (${cols.join(", ")}) values (${vals.join(", ")}) on conflict (id) do nothing;`;
  };
  const s = [
    space(F.forum, "forum", MARK + "-FORUMNAME"), members(F.forum, [ppl.admin, ppl.married]),
    thread(F.forumT, F.forum, MARK + "-FORUMTITLE"),
    post(F.forumP, F.forum, F.forumT, MARK + "-FORUM message in a closed forum", { files: { raw: `'[{"name":"${MARK}-FILE.pdf","type":"application/pdf","size":10,"path":"spaces/${F.forum}/${ppl.married}/privleak.pdf"}]'::jsonb` } }),
    `insert into margin_notes (id, post_id, author, quote, text) values (${q(F.forumNote)}, ${q(F.forumP)}, ${M}, 'message', ${q(MARK + "-MNOTE")}) on conflict (id) do nothing;`,
    // a reply on that margin note (update-231): read only by who sees the note's message and place
    `insert into margin_note_replies (id, note_id, author, text) values (${q(F.forumReply)}, ${q(F.forumNote)}, ${M}, ${q(MARK + "-MREPLY")}) on conflict (id) do nothing;`,
    // a mark on that reply (update-261): read only by who sees the reply; its reply_id is a fixture id, so tables() finds it if it leaks
    `insert into margin_reply_likes (reply_id, member_id, emoji) values (${q(F.forumReply)}, ${A}, '💡') on conflict do nothing;`,
    `insert into post_file_texts (post_id, path, name, body, author) values (${q(F.forumP)}, 'spaces/${F.forum}/${ppl.married}/privleak.pdf', '${MARK}-FILE.pdf', ${q(MARK + "-FILETEXT")}, ${M}) on conflict do nothing;`,
    `insert into voice_transcripts (post_id, file, text, by_member) values (${q(F.forumP)}, 'spaces/${F.forum}/${ppl.married}/privleak.webm', ${q(MARK + "-VOICE")}, ${M}) on conflict do nothing;`,
    `insert into reactions (post_id, member_id, emoji) values (${q(F.forumP)}, ${A}, '💡') on conflict do nothing;`,
    space(F.dm, "chat", ""), members(F.dm, [ppl.admin, ppl.married]),
    post(F.dmP, F.dm, null, MARK + "-DM a message between two"),
    // an approval of the assistant in a closed chat (update-291): the single member, who is not in the chat, must learn nothing of it, not even that it exists
    `insert into chat_ai_consent (space_id, member_id, provider) values (${q(F.dm)}, ${M}, 'gemini') on conflict do nothing;`,
    space(F.aichat, "chat", "עוזר AI"), members(F.aichat, [ppl.married]),
    post(F.aichatP, F.aichat, null, MARK + "-AICHAT the married member's own talk with the representative", { by_ai: true }),
    space(F.circle, "forum", MARK + "-CIRCLENAME", "circle=" + q(F.circle)), space(F.circleChat, "chat", MARK + "-CIRCLENAME", "circle=" + q(F.circle)),
    members(F.circle, [ppl.admin, ppl.married]), members(F.circleChat, [ppl.admin, ppl.married]),
    thread(F.circleT, F.circle, MARK + "-CIRCLETITLE"), post(F.circleP, F.circle, F.circleT, MARK + "-CIRCLE message in a circle's forum"),
    post(F.circleChatP, F.circleChat, null, MARK + "-CIRCLECHAT message in a circle's chat"),
    // a group the single member belongs to, with a forum and a chat inside it that he is not in (update-277: who sees a place is who is in it)
    space(G2, "forum", "קבוצה פתוחה לבדיקה", "circle=" + q(G2)), space(G2C, "chat", "קבוצה פתוחה לבדיקה", "circle=" + q(G2)),
    members(G2, [ppl.admin, ppl.married, ppl.single]), members(G2C, [ppl.admin, ppl.married, ppl.single]),
    `insert into spaces (id, kind, is_public, name, owner, circle, circle_sub) values (${q(F.subForum)}, 'forum', false, ${q(MARK + "-SUBFORUMNAME")}, ${A}, ${q(G2)}, true) on conflict (id) do nothing;`,
    `insert into spaces (id, kind, is_public, name, owner, circle, circle_sub) values (${q(F.subChat)}, 'chat', false, ${q(MARK + "-SUBCHATNAME")}, ${A}, ${q(G2)}, true) on conflict (id) do nothing;`,
    members(F.subForum, [ppl.admin, ppl.married]), members(F.subChat, [ppl.admin, ppl.married]),
    thread(F.subT, F.subForum, MARK + "-SUBTITLE"), post(F.subP, F.subForum, F.subT, MARK + "-SUB message in a forum inside a group"),
    post(F.subChatP, F.subChat, null, MARK + "-SUBCHAT message in a chat inside a group"),
    space(F.group, "chat", MARK + "-GROUPNAME"), members(F.group, [ppl.admin, ppl.married, third]),
    post(F.groupP, F.group, null, MARK + "-GROUP message in a group chat"),
    thread(F.marriedT, GEN, MARK + "-MARRIEDTITLE", "{לנשואים}"), post(F.marriedP, GEN, F.marriedT, MARK + "-MARRIEDTAG message for the married"),
    space(F.marriedSpace, "forum", MARK + "-MARRIEDSPACENAME", "married_only=true"), members(F.marriedSpace, [ppl.admin, ppl.married]),
    thread(F.marriedSpaceT, F.marriedSpace, MARK + "-MARRIEDSPACETITLE"), post(F.marriedSpaceP, F.marriedSpace, F.marriedSpaceT, MARK + "-MARRIEDSPACE message"),
    thread(F.closedTagT, GEN, MARK + "-CLOSEDTAGTITLE", "{רקחות וטבחות}"), post(F.closedTagP, GEN, F.closedTagT, MARK + "-CLOSEDTAG message under a closed tag"),
    // "העברה לפורום": the married member's own forum with עוזר AI (he owns it, he alone is in it), its discussion, the moved talk and the answer
    `insert into spaces (id, kind, is_public, name, owner, ai_enabled) values (${q(F.aiForum)}, 'forum', false, 'העיון שלי עם עוזר AI', ${M}, true) on conflict (id) do nothing;`,
    members(F.aiForum, [ppl.married]),
    `insert into threads (id, space_id, kind, title, author, tags) values (${q(F.aiForumT)}, ${q(F.aiForum)}, 'thread', ${q(MARK + "-AIFORUMTITLE")}, ${M}, '{}') on conflict (id) do nothing;`,
    post(F.aiForumP, F.aiForum, F.aiForumT, MARK + "-AIFORUM the talk moved from his chat with עוזר AI"),
    post(F.aiForumA, F.aiForum, F.aiForumT, MARK + "-AIFORUMAI the full answer of עוזר AI there", { by_ai: true }),
    `insert into member_drafts (member_id, key, value) values (${M}, 'privleak', ${q(MARK + "-DRAFT")}) on conflict do nothing;`,
    `insert into shared_drafts (id, owner, title, body, share_with) values (${q(F.sdraft)}, ${M}, ${q(MARK + "-SDRAFTTITLE")}, ${q(MARK + "-SDRAFT")}, array[${A}]::uuid[]) on conflict (id) do nothing;`,
    `insert into notifications (id, to_member, kind, text, target, from_member) values (${q(F.notice)}, ${M}, 'reply', ${q(MARK + "-NOTICE")}, jsonb_build_object('s', ${q(F.forum)}, 't', ${q(F.forumT)}, 'p', ${q(F.forumP)}), ${A}) on conflict (id) do nothing;`,
  ].join("\n");
  // all of it in one call (every statement does nothing when its row is there already: 27.11.2026, about 17 s before). Only when that fails,
  // one statement at a time: a table that differs on this project (a missing one) costs only its own line, said in the report
  try { await sql(STAGING, s); return; } catch (e) {}
  for (const st of s.split("\n").filter(Boolean)) {
    try { await sql(STAGING, st); } catch (e) { console.log("  (לא נוצר: " + st.slice(0, 70) + "… " + e.message.slice(0, 90) + ")"); }
  }
}

// ---------- 1b. a tag in a reply on a margin note (update-241; the manager, 24.11.2026) ----------
// The married member replies, signed in as himself (so the trigger runs), on a margin note in the married discussion and on the one in the
// closed forum, and tags the single member in both, and the admin in the forum. The single member sees neither place: no notification
// may reach him, not even one his own rules would hide (the database is read here directly). The admin, who is in the forum, gets
// his: otherwise the trigger is not there and the test proves nothing. Fixed ids: a second run adds nothing and reads the same rows.
async function marginTags() {
  const ppl = {};
  for (const r of ["admin", "married", "single"]) ppl[r] = (await L.session(r)).id;
  const nm = async (id) => ((await sql(STAGING, `select name from profiles where id = ${q(id)}`))[0] || {}).name;
  const single = await nm(ppl.single), admin = await nm(ppl.admin), M = q(ppl.married);
  const has241 = (await sql(STAGING, `select position('member_sees_space' in prosrc) > 0 ok from pg_proc where proname = 'notes_on_margin_reply'`))[0];
  if (!has241 || !has241.ok) return "update-241 לא מותקן באתר הניסיון: דולג";
  const as = `select set_config('request.jwt.claims', json_build_object('sub', ${M}, 'role', 'authenticated')::text, true); set local role authenticated;`;
  const st = [
    `insert into margin_notes (id, post_id, author, quote, text) values (${q(F.marriedNote)}, ${q(F.marriedP)}, ${M}, 'message', ${q(MARK + "-MARRIEDNOTE")}) on conflict (id) do nothing;`,
    `begin; ${as} insert into margin_note_replies (id, note_id, author, text) values (${q(F.marriedTagReply)}, ${q(F.marriedNote)}, ${M}, ${q("@" + single + " " + MARK + "-MARRIEDTAGREPLY")}) on conflict (id) do nothing; commit;`,
    `begin; ${as} insert into margin_note_replies (id, note_id, author, text) values (${q(F.forumTagReply)}, ${q(F.forumNote)}, ${M}, ${q("@" + single + " @" + admin + " " + MARK + "-FORUMTAGREPLY")}) on conflict (id) do nothing; commit;`,
  ];
  for (const s of st) { try { await sql(STAGING, s); } catch (e) { return "לא נוצר: " + e.message.slice(0, 120); } }
  const toSingle = await sql(STAGING, `select text from notifications where to_member = ${q(ppl.single)} and text like '%${MARK}-%TAGREPLY%'`);
  toSingle.forEach((r) => leak("single", "התראת תיוג בתגובה על הערה בשוליים", r.text));
  const toAdmin = await sql(STAGING, `select count(*)::int n from notifications where to_member = ${q(ppl.admin)} and kind = 'tag' and text like '%${MARK}-FORUMTAGREPLY%'`);
  if (!toAdmin[0] || !toAdmin[0].n) { leak("staging", "ביקורת", "המנהל, שבפורום, לא קיבל את התיוג: הטריגר לא רץ והבדיקה עיוורת"); return "עיוורת"; }
  return "לרווק: " + toSingle.length + " התראות (צריך 0); למנהל שבפורום: " + toAdmin[0].n + " (צריך 1)";
}

// ---------- 1c. a further reply on a margin note reaches its writer and who replied before (update-297), only if they see the place ----------
// The admin replies as himself on the forum note, where the married member wrote the note and a reply: the married member gets a notice
// (otherwise the test proves nothing), and the single member, who does not see the forum, gets nothing.
async function marginReplies() {
  const ppl = {};
  for (const r of ["admin", "married", "single"]) ppl[r] = (await L.session(r)).id;
  const has = (await sql(STAGING, `select position('union select r.author' in prosrc) > 0 ok from pg_proc where proname = 'notes_on_margin_reply'`))[0];
  if (!has || !has.ok) return "update-297 לא מותקן באתר הניסיון: דולג";
  const A = q(ppl.admin);
  const as = `select set_config('request.jwt.claims', json_build_object('sub', ${A}, 'role', 'authenticated')::text, true); set local role authenticated;`;
  try {
    const rows = await sql(STAGING, `begin; ${as} insert into margin_note_replies (note_id, author, text) values (${q(F.forumNote)}, ${A}, ${q(MARK + "-NEXTREPLY")}); reset role;
      select (select count(*)::int from notifications where to_member = ${q(ppl.married)} and text like '%${MARK}-NEXTREPLY%') married,
             (select count(*)::int from notifications where to_member = ${q(ppl.single)} and text like '%${MARK}-NEXTREPLY%') single; rollback;`);
    const o = rows[0] || {};
    if (o.single) leak("single", "התראת תשובה בהערה בשוליים", "NEXTREPLY");
    if (!o.married) leak("staging", "ביקורת", "כותב ההערה לא קיבל את התשובה: הבדיקה עיוורת");
    return "לכותב: " + o.married + " (צריך 1); לרווק: " + o.single + " (צריך 0)";
  } catch (e) { return "לא נוצר: " + e.message.slice(0, 120); }
}

// ---------- 1d. "להזמין לסכם" (update-299): a member who was not invited cannot write or read a summary that is not his ----------
async function beirurInvite() {
  const P = {}; for (const r of ["admin", "married", "single"]) P[r] = (await L.session(r)).id;
  const has = (await sql(STAGING, `select to_regprocedure('public.beirur_invite(uuid,uuid)') is not null ok`))[0];
  if (!has || !has.ok) return "update-299 לא מותקן באתר הניסיון: דולג";
  const T = ID(1199), as = (who) => `perform set_config('request.jwt.claims', '{"sub":"${who}","role":"authenticated"}', true); set local role authenticated;`;
  const body = `do $$ declare a text := 'ok'; b text := 'ok'; e text := 'ok'; c int; d int; begin
    insert into threads (id, space_id, kind, title, author) values ('${T}', '${GEN}', 'thread', 'הזמנה לסכם', '${P.married}');
    insert into posts (space_id, thread_id, author, text) values ('${GEN}', '${T}', '${P.single}', 'x');
    insert into beirur_library (thread_id, space_id, state) values ('${T}', '${GEN}', 'offered') on conflict (thread_id) do update set state = 'offered';
    ${as(P.single)} begin perform public.beirur_decline('${T}'); exception when insufficient_privilege then a := 'denied'; end;
    begin perform public.beirur_invite('${T}', '${P.single}'); exception when insufficient_privilege then b := 'denied'; end;
    c := (select count(*) from beirur_library where thread_id = '${T}'); reset role;
    ${as(P.admin)} perform public.beirur_invite('${T}', '${P.single}'); reset role;
    update beirur_library set helpers = '{}' where thread_id = '${T}';
    ${as(P.married)} begin perform public.beirur_invite('${T}', '${P.single}'); exception when insufficient_privilege or invalid_parameter_value then e := 'denied'; end; reset role;
    ${as(P.single)} d := (select count(*) from beirur_library where thread_id = '${T}'); reset role;
    raise exception 'RESULT=%', jsonb_build_object('decline', a, 'invite', b, 'before', c, 'after', d, 'opener', e); end $$;`;
  try { await sql(STAGING, body); leak("staging", "הזמנה לסכם", "העסקה נשמרה?!"); return "?"; }
  catch (e) {
    const m = String(e).match(/RESULT=(\{[^}]*\})/);
    if (!m) { leak("staging", "הזמנה לסכם", "לא רצה: " + String(e).slice(0, 160)); return "לא רצה"; }
    const g = JSON.parse(m[1].replace(/\\"/g, "\""));
    if (g.decline !== "denied" || g.before !== 0) leak("single", "הזמנה לסכם", "חבר שלא הוזמן הגיע לסיכום: " + m[1]);
    if (g.invite !== "denied") leak("single", "הזמנה לסכם", "חבר הזמין את עצמו");
    const h300 = (await sql(STAGING, `select to_regprocedure('public.beirur_inviter(uuid)') is not null ok`))[0];
    if (h300.ok && g.opener !== "ok") leak("staging", "הזמנה לסכם · ביקורת", "פותח הדיון לא הצליח להזמין (update-300)");
    if (g.after !== 1) leak("staging", "הזמנה לסכם · ביקורת", "המוזמן לא רואה את ההצעה: הבדיקה עיוורת");
    return "לפני ההזמנה " + g.before + " (צריך 0), אחריה " + g.after + " (צריך 1)";
  }
}

// ---------- 2a. every table the API exposes ----------
// a mark made later (אבטחה ופרטיות, 27.11.2026, ממצא 1 מ-8.11, update-251): the management may not mark a tag, a discussion or a place
// married-only while a member not marked married left a trace there that would vanish for him (a margin note, a reply or a like on one, a
// saved item, "לעיון בהמשך", a tag proposal, a mark, a follow). Each case runs in one transaction that always rolls back (RESULT …).
// Control: the same with only the married member's own trace is not refused, otherwise the guard would be refusing blindly.
async function marriedMarks() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id;
  const SP = ID(901), T = ID(902), P = ID(903), N = ID(904), TAG = "בדיקת-אבטחה-זמנית";
  const trace = (who) => ({
    note: `insert into margin_notes (id, post_id, author, quote, text) values ('${N}', '${P}', '${who}', 'xx', 'x');`,
    reply: `insert into margin_notes (id, post_id, author, quote, text) values ('${N}', '${P}', '${M}', 'xx', 'x'); insert into margin_note_replies (note_id, author, text) values ('${N}', '${who}', 'x');`,
    noteLike: `insert into margin_notes (id, post_id, author, quote, text) values ('${N}', '${P}', '${M}', 'xx', 'x'); insert into margin_note_likes (note_id, member_id) values ('${N}', '${who}');`,
    // a mark on a reply (update-261): the married member's note and reply, the trace's own mark on it
    replyLike: `insert into margin_notes (id, post_id, author, quote, text) values ('${N}', '${P}', '${M}', 'xx', 'x'); insert into margin_note_replies (id, note_id, author, text) values ('${ID(905)}', '${N}', '${M}', 'x'); insert into margin_reply_likes (reply_id, member_id) values ('${ID(905)}', '${who}');`,
    saved: `insert into saved_items (member_id, thread_id, post_id) values ('${who}', '${T}', '${P}');`,
    later: `insert into saved_later (member_id, thread_id, post_id) values ('${who}', '${T}', '${P}');`,
    proposal: `insert into tag_proposals (thread_id, tag, by_member) values ('${T}', 'x', '${who}');`,
    mark: `insert into reactions (post_id, member_id, emoji) values ('${P}', '${who}', '👍');`,
    follow: `insert into follows (member_id, thread_id, following) values ('${who}', '${T}', true);`,
  });
  const routes = {
    "מתג התגית": `update categories set married_only = true where name = '${TAG}';`,
    "תגית לדיון": `update threads set tags = array(select name from categories where married_only and name <> '${TAG}' limit 1) where id = '${T}';`,
    "סימון המקום": `update spaces set married_only = true where id = '${SP}';`,
  };
  const run = async (ins, step) => {
    const body = `do $$ declare r text; begin
      insert into categories (name, married_only) values ('${TAG}', false);
      insert into spaces (id, kind, is_public) values ('${SP}', 'forum', true);
      insert into threads (id, space_id, kind, title, author, tags) values ('${T}', '${SP}', 'thread', 'x', '${M}', '{${TAG}}');
      insert into posts (id, space_id, thread_id, author, text) values ('${P}', '${SP}', '${T}', '${M}', 'x');
      ${ins}
      begin ${step} r := 'allowed'; exception when others then r := 'refused'; end;
      raise exception 'RESULT=%', r; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const m = String(e).match(/RESULT=(\w+)/); return m ? m[1] : "error: " + String(e).slice(0, 120); }
  };
  let n = 0;
  for (const [kind, ins] of Object.entries(trace(S))) for (const [route, step] of Object.entries(routes)) {
    const r = await run(ins, step); n++;
    if (r !== "refused") leak("single", "סימון לנשואים בדיעבד · " + route, kind + " של הרווק: " + r);
  }
  const ctl = await run(trace(M).note, routes["מתג התגית"]);
  if (ctl !== "allowed") leak("staging", "סימון לנשואים בדיעבד · ביקורת", "גם בלי עקבה של רווק הסימון לא עבר (" + ctl + "): הבדיקה עיוורת");
  return n + 1;
}

// ---------- 1c. "שאלה שלא נענתה" (update-255; Moshe 27.11.2026) ----------
// The daily run gives עוזר AI only the questions of an open forum, or of a private one where it already writes. In one transaction that is
// rolled back: an unanswered question in each closed place (a closed forum with no עוזר AI, a married-only tag, a closed tag, a married-only
// space and a circle, those two even with עוזר AI in them), and two that must come back: the open forum's and the private forum's with עוזר AI.
// Every other question of the staging site is marked as done inside the transaction, so the limit of the list never hides one of these
async function unanswered() {
  const M = (await L.session("married")).id, old = "now() - interval '3 days'";
  const C = { open: [920, GEN, "{}"], married: [922, GEN, "{לנשואים}"], closedTag: [924, GEN, "{רקחות וטבחות}"], closedForum: [926, F.forum, "{}"],
    marriedSpace: [928, F.marriedSpace, "{}"], circle: [930, F.circle, "{}"], aiForum: [932, F.aiForum, "{}"] };
  const ins = Object.values(C).map(([n, sp, tags]) =>
    `insert into threads (id, space_id, kind, title, author, tags, flavor) values ('${ID(n)}', '${sp}', 'thread', 'שאלה ${n}', '${M}', '${tags}', 'question'); ` +
    `insert into posts (id, space_id, thread_id, author, text, created_at) values ('${ID(n + 1)}', '${sp}', '${ID(n)}', '${M}', 'מה הדין?', ${old});`).join(" ");
  const ai = [F.marriedSpace, F.circle].map((sp, i) => `insert into posts (id, space_id, thread_id, author, by_ai, text) values ('${ID(940 + i)}', '${sp}', null, null, true, 'x');`).join(" ");
  const body = "do $$ declare r jsonb; begin " +
    "insert into ai_unanswered (thread_id, status) select id, 'answered' from threads on conflict do nothing; " + ins + " " + ai + " " +
    "r := public.ai_unanswered_candidates((select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key'), 20); " +
    "raise exception 'RESULT=%', (select coalesce(jsonb_agg(x->>'id'), '[]') from jsonb_array_elements(r) x); end $$;";
  let got;
  try { await sql(STAGING, body); leak("staging", "שאלה שלא נענתה", "העסקה נשמרה?!"); return 0; }
  catch (e) {
    const m = String(e).match(/RESULT=(\[[^\]]*\])/);
    if (!m) { leak("staging", "שאלה שלא נענתה", "לא רצה: " + String(e).slice(0, 140)); return 0; }
    got = JSON.parse(m[1].replace(/\\"/g, "\""));   // the error text comes with its quotes escaped
  }
  for (const [k, [n]] of Object.entries(C)) {
    const inList = got.includes(ID(n)), want = k === "open" || k === "aiForum";
    if (want && !inList) leak("staging", "שאלה שלא נענתה · ביקורת", k + ": שאלה שמותר לענות עליה לא חזרה. הבדיקה עיוורת");
    if (!want && inList) leak("single", "שאלה שלא נענתה", k + ": שאלה ממקום סגור נשלחה לעוזר AI לתשובה ציבורית");
  }
  return Object.keys(C).length;
}

// ---------- 1c-3. "ספריית הבירורים" (update-289; Moshe 20.12.2026) ----------
// The offer and the shelf are only for discussions of an open forum. The married member's discussion stands in each closed place (and one open
// control), with three writers and six messages, quiet for six days: only the open one may be OFFERED. Then a summary is planted as APPROVED in all
// of them, and a draft in an open discussion of another member: the single member (in none of the closed places, and not the opener) may read only
// the open approved one; an outside visitor reads nothing. The control must come back, or the check is blind
async function beirurim() {
  const P = {}; for (const r of ["admin", "married", "single"]) P[r] = (await L.session(r)).id;
  const six = "now() - interval '6 days'";
  const C = { open: [1100, GEN, "{}"], married: [1102, GEN, "{לנשואים}"], closedTag: [1104, GEN, "{רקחות וטבחות}"], closedForum: [1106, F.forum, "{}"],
    marriedSpace: [1108, F.marriedSpace, "{}"], circle: [1110, F.circle, "{}"], aiForum: [1112, F.aiForum, "{}"], openDraft: [1114, GEN, "{}"] };
  const ids = Object.values(C).map(([n]) => `'${ID(n)}'`).join(", ");
  const ins = Object.values(C).map(([n, sp, tags]) =>
    `insert into threads (id, space_id, kind, title, author, tags) values ('${ID(n)}', '${sp}', 'thread', 'בירור ${n}', '${P.married}', '${tags}'); ` +
    `insert into posts (space_id, thread_id, author, text, created_at) select '${sp}', '${ID(n)}', (array['${P.admin}'::uuid, '${P.married}'::uuid, '${P.single}'::uuid])[1 + (g % 3)], 'הודעה ' || g, ${six} - ((6 - g) || ' minutes')::interval from generate_series(1, 6) g;`).join(" ");
  const data = (n) => `'{"title":"בירור ${n}","question":"PRIVLEAK-BEIRUR ${n}","methods":[{"name":"שיטה","text":"PRIVLEAK-BEIRUR"}],"sources":[],"reached":"PRIVLEAK-BEIRUR"}'::jsonb`;
  const plant = Object.entries(C).map(([k, [n, sp]]) =>
    `insert into beirur_library (thread_id, space_id, state, offered_to, domain, data, approved_at) values ('${ID(n)}', '${sp}', '${k === "openDraft" ? "draft" : "approved"}', '${P.married}', 'machshava', ${data(n)}, ${k === "openDraft" ? "null" : "now()"});`).join(" ");
  const body = "do $$ declare a jsonb; b jsonb; an text; begin " +
    "insert into beirur_library (thread_id, space_id, state) select id, space_id, 'declined' from threads on conflict do nothing; " + ins + " " +
    "insert into member_days (member_id, day, n) values ('" + P.married + "', (now() at time zone 'Asia/Jerusalem')::date, 1) on conflict do nothing; " +
    "perform public.beirur_offer_run(20); " +
    `a := (select coalesce(jsonb_agg(thread_id::text), '[]') from beirur_library where state = 'offered' and thread_id in (${ids})); ` +
    `delete from beirur_library where thread_id in (${ids}); ` + plant + " " +
    `perform set_config('request.jwt.claims', '{"sub":"${P.single}","role":"authenticated"}', true); set local role authenticated; ` +
    `b := (select coalesce(jsonb_agg(thread_id::text), '[]') from beirur_library where thread_id in (${ids})); reset role; ` +
    "begin set local role anon; perform 1 from beirur_library limit 1; an := 'read'; exception when insufficient_privilege then an := 'denied'; end; reset role; " +
    "raise exception 'RESULT=%', jsonb_build_object('offered', a, 'single', b, 'anon', an); end $$;";
  let got;
  try { await sql(STAGING, body); leak("staging", "ספריית בירורים", "העסקה נשמרה?!"); return 0; }
  catch (e) {
    const m = String(e).match(/RESULT=(\{[^}]*\})/);
    if (!m) { leak("staging", "ספריית בירורים", "לא רצה: " + String(e).slice(0, 160)); return 0; }
    got = JSON.parse(m[1].replace(/\\"/g, "\""));
  }
  for (const [k, [n]] of Object.entries(C)) {
    const offered = got.offered.includes(ID(n)), seen = got.single.includes(ID(n));
    if (k === "open" && !offered) leak("staging", "ספריית בירורים · ביקורת", "הדיון הפתוח לא הוצע. הבדיקה עיוורת");
    if (k === "open" && !seen) leak("staging", "ספריית בירורים · ביקורת", "הסיכום המאושר של הדיון הפתוח לא נקרא לחבר. הבדיקה עיוורת");
    if (k !== "open" && offered) leak("single", "ספריית בירורים · הצעה", k + ": דיון ממקום סגור הוצע לסיכום פומבי");
    if (k !== "open" && seen) leak("single", "ספריית בירורים · מדף", k + (k === "openDraft" ? ": טיוטה של פותח אחר נקראה לחבר" : ": סיכום מאושר של מקום סגור נקרא לחבר שאינו בו"));
  }
  if (got.anon !== "denied") leak("visitor", "ספריית בירורים · מדף", "אורח קורא מהטבלה");
  return Object.keys(C).length;
}

// ---------- 1c2. the line of a discussion in "בית המדרש" (update-294; Moshe 27.12.2026) ----------
// gist_claim (what goes to the model) never takes married-only places or tags (a closed tag is taken, its line read only by who may); a kept line is read only by who reads the discussion;
// a visitor reads nothing. All inside a transaction that is rolled back
async function gists() {
  const P = {}; for (const r of ["admin", "married", "single"]) P[r] = (await L.session(r)).id;
  const C = { open: [1200, GEN, "{}"], married: [1202, GEN, "{לנשואים}"], closedTag: [1204, GEN, "{רקחות וטבחות}"], closedForum: [1206, F.forum, "{}"],
    marriedSpace: [1208, F.marriedSpace, "{}"], circle: [1210, F.circle, "{}"] };
  const ids = Object.values(C).map(([n]) => `'${ID(n)}'`).join(", ");
  const ins = Object.values(C).map(([n, sp, tags]) =>
    `insert into threads (id, space_id, kind, title, author, tags) values ('${ID(n)}', '${sp}', 'thread', 'שורה ${n}', '${P.married}', '${tags}'); ` +
    `insert into posts (space_id, thread_id, author, text) select '${sp}', '${ID(n)}', '${P.married}', 'הודעה ' || g from generate_series(1, 3) g;`).join(" ");
  // a closed forum and a group are sent too (Moshe 27.12.2026), still only their readers get the line and the title; married-only never
  const body = "do $$ declare a jsonb; b jsonb; ti int; an text; begin " + ins + " " +
    `a := (select coalesce(jsonb_agg(x->>'id'), '[]') from jsonb_array_elements(public.gist_claim(8)) x where (x->>'id')::uuid in (${ids})); ` +
    `insert into thread_gist (thread_id, line) select id, 'PRIVLEAK-GIST' from threads where id in (${ids}) on conflict (thread_id) do update set line = excluded.line; ` +
    `perform set_config('request.jwt.claims', '{"sub":"${P.single}","role":"authenticated"}', true); set local role authenticated; ` +
    `b := (select coalesce(jsonb_agg(thread_id::text), '[]') from thread_gist where thread_id in (${ids})); ` +
    `ti := (select count(*) from threads where id = '${ID(C.closedForum[0])}'); reset role; ` +
    "begin set local role anon; perform 1 from thread_gist limit 1; an := 'read'; exception when insufficient_privilege then an := 'denied'; end; reset role; " +
    "raise exception 'RESULT=%', jsonb_build_object('claimed', a, 'single', b, 'title', ti, 'anon', an); end $$;";
  let got;
  try { await sql(STAGING, body); leak("staging", "שורת הסיכום", "העסקה נשמרה?!"); return 0; }
  catch (e) {
    const m = String(e).match(/RESULT=(\{[^}]*\})/);
    if (!m) { leak("staging", "שורת הסיכום", "לא רצה: " + String(e).slice(0, 160)); return 0; }
    got = JSON.parse(m[1].replace(/\\"/g, "\""));
  }
  for (const [k, [n]] of Object.entries(C)) {
    const claimed = got.claimed.includes(ID(n)), seen = got.single.includes(ID(n));
    if (k === "open" && (!claimed || !seen)) leak("staging", "שורת הסיכום · ביקורת", "הדיון הפתוח לא נבחר או לא נקרא. הבדיקה עיוורת");
    if ((k === "closedForum" || k === "closedTag") && !claimed) leak("staging", "שורת הסיכום · ביקורת", k + " לא נבחר. הבדיקה עיוורת");
    if (["married", "marriedSpace"].includes(k) && claimed) leak("single", "שורת הסיכום · מודל", k + ": נשלח לסיכום");
    if (["married", "closedTag", "closedForum", "marriedSpace", "circle"].includes(k) && seen) leak("single", "שורת הסיכום · קריאה", k + ": שורה של מקום סגור נקראה לחבר שאינו בו");
  }
  if (got.title !== 0) leak("single", "שורת הסיכום · כותרת", "מי שאינו בפורום הסגור קורא את כותרת הדיון");
  if (got.anon !== "denied") leak("visitor", "שורת הסיכום", "אורח קורא מהטבלה");
  return Object.keys(C).length;
}

// ---------- 1d. "עזר לי" / "לא עזר" (update-256; Moshe 27.11.2026) ----------
// A mark is the member's own: the single member may not mark an answer of עוזר AI he cannot read (the married member's own talk with it),
// may not read the married member's mark, and may not read the management's weekly summary. Controls: the married member marks that
// answer, and reads his own mark. Each step in a transaction that is rolled back
async function aiFeedback() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id;
  const as = (id) => `select set_config('request.jwt.claims', json_build_object('sub', '${id}', 'role', 'authenticated')::text, true); set local role authenticated;`;
  const run = async (step) => {
    const body = "do $$ declare r text; n int; begin " + step + " end $$;";
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const m = String(e).match(/RESULT=([^"\\\n]+)/); return m ? m[1].trim() : "error: " + String(e).slice(0, 120); }
  };
  const mark = (who) => `perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated;
    begin insert into ai_feedback (post_id, helped, missing) values ('${F.aichatP}', false, '${MARK}-FEEDBACK'); r := 'allowed'; exception when others then r := 'refused'; end;
    raise exception 'RESULT=%', r;`;
  let n = 0;
  const single = await run(mark(S)); n++;
  if (single !== "refused") leak("single", "עזר לי / לא עזר", "הרווק סימן תשובה שאינו רואה: " + single);
  const married = await run(mark(M)); n++;
  if (married !== "allowed") leak("staging", "עזר לי / לא עזר · ביקורת", "גם הנשוי לא סימן את התשובה שלו (" + married + "): הבדיקה עיוורת");
  // the married member's mark, then the single member reads the table and the weekly summary
  const read = await run(`insert into ai_feedback (post_id, member_id, helped, missing) values ('${F.aichatP}', '${M}', false, '${MARK}-FEEDBACK');
    perform set_config('request.jwt.claims', json_build_object('sub', '${S}', 'role', 'authenticated')::text, true); set local role authenticated;
    select count(*) into n from ai_feedback where missing like '${MARK}%';
    begin perform public.ai_feedback_week(); r := 'week-allowed'; exception when others then r := 'week-refused'; end;
    raise exception 'RESULT=% rows=%', r, n;`); n++;
  if (!/^week-refused rows=0$/.test(read)) leak("single", "עזר לי / לא עזר", "הרווק קרא סימון של אחר או את הסיכום השבועי: " + read);
  const own = await run(`insert into ai_feedback (post_id, member_id, helped, missing) values ('${F.aichatP}', '${M}', false, '${MARK}-FEEDBACK');
    perform set_config('request.jwt.claims', json_build_object('sub', '${M}', 'role', 'authenticated')::text, true); set local role authenticated;
    select count(*) into n from ai_feedback where missing like '${MARK}%'; raise exception 'RESULT=rows=%', n;`); n++;
  if (own !== "rows=1") leak("staging", "עזר לי / לא עזר · ביקורת", "הנשוי לא קורא את הסימון של עצמו (" + own + "): הבדיקה עיוורת");
  return n;
}

// ---------- 1g. "תיבת הדואר של האתר" (update-260; Moshe 6.12.2026) ----------
// The site's incoming mail is the management's alone: in one transaction that is rolled back, a mail is put in site_inbox, and then
// the single member, the married member and a guest (anon) read it and try to mark it seen. Only the management reads it (the control:
// otherwise the test checks nothing). Only the counts come back in the error
async function siteInbox() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id, A = (await L.session("admin")).id;
  const run = async (step) => {
    const body = "do $$ declare r text; n int; u int; begin " + step + " end $$;";
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const m = String(e).match(/RESULT=([^"\\\n]+)/); return m ? m[1].trim() : "error: " + String(e).slice(0, 120); }
  };
  const put = `insert into site_inbox (msg, from_addr, subject, body) values ('<${MARK}@inbox>', 'x@example.org', '${MARK}-INBOX', 'סוד');`;
  const as = (who) => who === "anon" ? "set local role anon;"
    : `perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated;`;
  const probe = (who) => put + as(who) + `
    begin select count(*) into n from site_inbox where subject like '${MARK}%'; exception when others then n := -1; end;
    begin update site_inbox set status = 'seen' where subject like '${MARK}%'; get diagnostics u = row_count; exception when others then u := -1; end;
    raise exception 'RESULT=read=% marked=%', n, u;`;
  let n = 0;
  for (const [who, label] of [[S, "single"], [M, "married"], ["anon", "anon"]]) {
    const r = await run(probe(who)); n++;
    if (!/^read=(0|-1) marked=(0|-1)$/.test(r)) leak(label, "תיבת הדואר של האתר", "קרא או סימן מייל של האתר: " + r);
  }
  const admin = await run(probe(A)); n++;
  if (admin !== "read=1 marked=1") leak("staging", "תיבת הדואר של האתר · ביקורת", "גם ההנהלה לא קוראת את המייל (" + admin + "): הבדיקה עיוורת");
  return n;
}

// ---------- 1h. "נוכחות החברים" for the management (update-262; ביצועים 15.12.2026) ----------
// admin_member_activity() counts each member's activity only where the management member who asks sees for himself (member_sees_space and
// thread_open_to). In one transaction that is rolled back (the test members are left out of the list by their .invalid address, so there
// the single member gets an ordinary one), the single member writes, reads and reacts in a forum made here that the
// management is not in: his "posts" must not move, and his "last seen" must not become now. The control: a message in an open discussion
// moves both, otherwise the test is blind. member_days (update-247) counts the day's openings without their place, so the day's number may
// move; it names nothing. Only the numbers come back in the error
async function adminActivity() {
  const S = (await L.session("single")).id, A = (await L.session("admin")).id;
  const look = () => `(select r->>'posts' || '/' || (coalesce(r->>'last', '') = to_jsonb(now())->>0)::int from jsonb_array_elements(public.admin_member_activity(7)) r where r->>'id' = '${S}')`;
  const as = `perform set_config('request.jwt.claims', json_build_object('sub', '${A}', 'role', 'authenticated')::text, true); set local role authenticated;`;
  const back = "reset role; perform set_config('request.jwt.claims', '', true);";
  const body = `do $$ declare b text; c text; o text; begin update profiles set email = 'privleak-activity@example.org' where id = '${S}'; ${as} b := ${look()}; ${back}
    insert into spaces (id, kind, name, is_public) values ('${ID(980)}', 'forum', 'סגור 980', false);
    insert into space_members (space_id, member_id) values ('${ID(980)}', '${S}');
    insert into threads (id, space_id, kind, title, author, tags) values ('${ID(981)}', '${ID(980)}', 'thread', 'סגור 981', '${S}', '{}');
    insert into posts (id, space_id, thread_id, author, text) values ('${ID(982)}', '${ID(980)}', '${ID(981)}', '${S}', 'x');
    insert into reactions (post_id, member_id, emoji) values ('${ID(982)}', '${S}', '👍');
    insert into reads (member_id, key, read_at) values ('${S}', 't:${ID(981)}', now()) on conflict (member_id, key) do update set read_at = now();
    ${as} c := ${look()}; ${back}
    insert into threads (id, space_id, kind, title, author, tags) values ('${ID(983)}', '${GEN}', 'thread', 'פתוח 983', '${S}', '{}');
    insert into posts (id, space_id, thread_id, author, text) values ('${ID(984)}', '${GEN}', '${ID(983)}', '${S}', 'x');
    ${as} o := ${look()}; raise exception 'RESULT=% % %', coalesce(b, '-'), coalesce(c, '-'), coalesce(o, '-'); end $$;`;
  let r; try { await sql(STAGING, body); r = "committed?!"; } catch (e) { const m = String(e).match(/RESULT=([^"\\\n]+)/); r = m ? m[1].trim() : "error: " + String(e).slice(0, 160); }
  const [b, c, o] = r.split(" ").map((x) => x.split("/").map(Number));
  if (!o || [b, c, o].some((x) => x.length !== 2 || x.some(isNaN))) { leak("staging", "נוכחות החברים · ביקורת", "לא התקבלו מספרים: " + r); return 1; }
  if (c[0] !== b[0] || c[1] !== 0) leak("admin", "נוכחות החברים", "פעילות של חבר בפורום שההנהלה לא בו נספרה: " + r);
  if (o[0] !== b[0] + 1 || o[1] !== 1) leak("staging", "נוכחות החברים · ביקורת", "גם הודעה בדיון פתוח לא נספרה (" + r + "): הבדיקה עיוורת");
  return 2;
}

// ---------- 1i. ״להעביר את השאלה לבית המדרש?״ (update-269; בית המדרש יד 15.12.2026) ----------
// share_offers keeps numbers and codes only, and a member reads it only through share_offer_mine(): the asker his own; the other side an offer only
// after the asker agreed, and never the asker's choice before. In one transaction that is rolled back, the married member and the management
// member talk in a private chat made here, the married member writes a question and opens an offer. The single member (not in the chat) must see
// nothing by any route (the table, share_offer_mine), must not decide on it, and must not open an offer on that chat; the other side sees nothing
// before the asker agreed, and sees the offer after (the control, otherwise the test is blind). Only the six marks come back in the error
async function shareOffers() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id, A = (await L.session("admin")).id;
  const as = (who) => `perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated;`;
  const back = "reset role; perform set_config('request.jwt.claims', '', true);";
  const body = `do $$ declare oid uuid; r jsonb; tbl int; dec jsonb; mk jsonb; a0 int; a1 int; m1 int; begin
    insert into spaces (id, kind, name, is_public) values ('${ID(990)}', 'chat', 'שיחה 990', false);
    insert into space_members (space_id, member_id) values ('${ID(990)}', '${M}'), ('${ID(990)}', '${A}');
    insert into posts (id, space_id, author, text) values ('${ID(991)}', '${ID(990)}', '${M}', 'x');
    ${as(M)} r := public.share_offer_make('${ID(990)}', '${ID(991)}', '{"n_words":12,"n_msgs":4,"n_sources":1,"q_type":"havana","minutes_span":10,"rule_score":6,"f_q":true,"f_long":true}'::jsonb); select count(*) into m1 from public.share_offer_mine(); ${back}
    oid := (r->>'id')::uuid;
    ${as(S)} select count(*) into tbl from public.share_offers; dec := public.share_offer_decide(oid, 'agree'); mk := public.share_offer_make('${ID(990)}', '${ID(991)}', '{}'::jsonb);
    tbl := tbl + (select count(*) from public.share_offer_mine()); ${back}
    ${as(A)} select count(*) into a0 from public.share_offer_mine(); ${back}
    ${as(M)} perform public.share_offer_decide(oid, 'agree'); ${back}
    ${as(A)} select count(*) into a1 from public.share_offer_mine(); ${back}
    raise exception 'RESULT=% % % % % %', coalesce(m1, -1), tbl, coalesce(dec->>'no', '-'), coalesce(mk->>'no', '-'), a0, a1; end $$;`;
  let r; try { await sql(STAGING, body); r = "committed?!"; } catch (e) { const m = String(e).match(/RESULT=([^"\\\n]+)/); r = m ? m[1].trim() : "error: " + String(e).slice(0, 160); }
  const [m1, tbl, dec, mk, a0, a1] = r.split(" ");
  if (m1 !== "1" || a1 !== "1") leak("staging", "העברה לבית המדרש · ביקורת", "הבדיקה עיוורת, ההצעה לא נראית למי שצריך לראות אותה (" + r + ")");
  if (tbl !== "0") leak("single", "העברה לבית המדרש", "חבר מחוץ לשיחה ראה הצעה (" + r + ")");
  if (dec !== "gone") leak("single", "העברה לבית המדרש", "חבר מחוץ לשיחה יכול להחליט על הצעה (" + r + ")");
  if (mk !== "space") leak("single", "העברה לבית המדרש", "חבר מחוץ לשיחה יכול לפתוח הצעה בה (" + r + ")");
  if (a0 !== "0") leak("other", "העברה לבית המדרש", "הצד השני ראה הצעה לפני שהשואל הסכים (" + r + ")");
  return 3;
}

// ---------- 1e. "במה עסקת לאחרונה" (update-258; Moshe 27.11.2026) ----------
// my_recent() has no member parameter: each member gets only his own. In one transaction that is rolled back, the single member has written
// and read in the closed places (as if he had been there before they closed to him: the closed forum, the married tag, the closed tag, the
// married-only forum, the circle), and in two open discussions made here. He must get only the open two; the married member, who only read (and
// never wrote in) a new discussion of the closed forum, must get that one and nothing of the single member's. Both controls make sure the test
// is not blind. Only the ids come back in the error (sql() cuts it at 400 characters)
async function myRecent() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id;
  const closed = [[F.forumT, F.forum], [F.marriedT, GEN], [F.closedTagT, GEN], [F.marriedSpaceT, F.marriedSpace], [F.circleT, F.circle], [F.subT, F.subForum]];
  const rd = (who, t) => `insert into reads (member_id, key, read_at) values ('${who}', 't:${t}', now()) on conflict (member_id, key) do update set read_at = now();`;
  const wr = (n, sp, t) => `insert into posts (id, space_id, thread_id, author, text) values ('${ID(n)}', '${sp}', '${t}', '${S}', 'x');`;
  const setup = `insert into threads (id, space_id, kind, title, author, tags) values ('${ID(950)}', '${GEN}', 'thread', 'כתב 950', '${S}', '{}'), ('${ID(952)}', '${GEN}', 'thread', 'קרא 952', '${S}', '{}'); ` +
    wr(951, GEN, ID(950)) + " " + rd(S, ID(952)) + " " + closed.map(([t, sp], i) => wr(960 + i, sp, t) + " " + rd(S, t)).join(" ") + " " +
    `insert into threads (id, space_id, kind, title, author, tags) values ('${ID(970)}', '${F.forum}', 'thread', 'קרא 970', '${M}', '{}'); ` +
    `insert into reads (member_id, key, read_at) values ('${M}', 't:${ID(970)}', now() + interval '1 minute');`;
  const ask = async (who) => {
    const body = `do $$ declare r jsonb; begin ${setup} perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); ` +
      `set local role authenticated; r := public.my_recent(); raise exception 'RESULT=% main=%', (select coalesce(string_agg(x->>'t', ','), '-') from jsonb_array_elements(coalesce(r->'wrote', '[]') || coalesce(r->'read', '[]')) x), coalesce(left(r->>'main', 40), '-'); end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT=")) : "error: " + s.slice(0, 140); }
  };
  const single = await ask(S), married = await ask(M);
  if (!single.includes(ID(950)) || !single.includes(ID(952))) leak("staging", "במה עסקת · ביקורת", "הרווק לא קיבל את שני הדיונים הפתוחים שלו (" + single.slice(0, 120) + "): הבדיקה עיוורת");
  const hit = hits(single); if (hit.length) leak("single", "במה עסקת לאחרונה", "דיון סגור הופיע אצל הרווק: " + hit.join(", "));
  if (!married.includes(ID(970))) leak("staging", "במה עסקת · ביקורת", "הנשוי לא קיבל את הקריאה שלו בפורום הסגור (" + married.slice(0, 120) + "): הבדיקה עיוורת");
  if (married.includes(ID(950)) || married.includes(ID(952))) leak("married", "במה עסקת לאחרונה", "הנשוי קיבל דיון של חבר אחר");
  return 2;
}

// ---------- 1h. "מוסתר" (update-279, Moshe 18.12.2026) ----------
// The management marks a member hidden. Another member (and an outside visitor) must get from the database no more than the ids needed to leave him
// out of the lists: not the flag on the profile (the column is not readable, profile_private gives null), not the hidden member in "who is on the site
// now" (presence_beat), not a way to mark anyone themselves. The hidden member himself is not told: his own id is not in the list, and he is in the beat.
// The management gets everything. Each case runs in a transaction that is cancelled at the end.
async function hiddenMember() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id, A = (await L.session("admin")).id;
  const setup = `update public.profiles set hidden = true where id = '${M}'; insert into public.presence_beats (member_id, at) values ('${M}', now()) on conflict (member_id) do update set at = now();`;
  const ask = async (who, role, work) => {
    const body = `do $$ declare r text; n int; begin ${setup} perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', '${role}')::text, true); set local role ${role}; ${work} raise exception 'RESULT=%', r; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT="), s.indexOf("RESULT=") + 400).split("\\")[0] : "error: " + s.slice(0, 160); }
  };
  const ids = "select coalesce(string_agg(x::text, ','), '-') into r from public.hidden_ids() x;";
  const beat = "select coalesce(string_agg(x::text, ','), '-') into r from public.presence_beat() x;";
  const priv = "select coalesce(string_agg(coalesce(p.hidden::text, 'null'), ','), '-') into r from public.profile_private() p;";
  const col = "begin select string_agg(p.hidden::text, ',') into r from public.profiles p; exception when insufficient_privilege then r := 'denied'; end;";
  const set = "begin update public.profiles set hidden = false where id = '" + M + "'; get diagnostics n = row_count; r := case when n > 0 then 'wrote' else 'denied' end; exception when others then r := 'denied'; end;";
  const own = "begin update public.profiles set hidden = true where id = '" + S + "'; r := 'wrote'; exception when others then r := 'denied'; end;";
  // the controls: the management and the hidden member's own page work, so a silent answer is not a blind test
  const adm = await ask(A, "authenticated", ids), admBeat = await ask(A, "authenticated", beat), admPriv = await ask(A, "authenticated", priv);
  if (!adm.includes(M)) leak("staging", "מוסתר · ביקורת", "ההנהלה לא קיבלה את המוסתר מ-hidden_ids (" + adm.slice(0, 100) + "): הבדיקה עיוורת");
  if (!admBeat.includes(M)) leak("staging", "מוסתר · ביקורת", "ההנהלה לא רואה את המוסתר ב״באתר עכשיו״ (" + admBeat.slice(0, 100) + ")");
  if (!/true/.test(admPriv)) leak("staging", "מוסתר · ביקורת", "ההנהלה לא קיבלה את הסימון מ-profile_private (" + admPriv.slice(0, 100) + ")");
  const mine = await ask(M, "authenticated", ids), mineBeat = await ask(M, "authenticated", beat);
  if (mine.includes(M)) leak("married", "מוסתר", "החבר המוסתר מקבל את עצמו ברשימת המוסתרים: הוא יידע שהוא מוסתר");
  if (!mineBeat.includes(M)) leak("married", "מוסתר", "החבר המוסתר לא רואה את עצמו ב״באתר עכשיו״ (" + mineBeat.slice(0, 100) + ")");
  // the other member: ids only, no beat, no flag, no write
  const idsS = await ask(S, "authenticated", ids), beatS = await ask(S, "authenticated", beat), privS = await ask(S, "authenticated", priv);
  if (!idsS.includes(M)) leak("staging", "מוסתר · ביקורת", "חבר אחר לא מקבל את המוסתר מ-hidden_ids: הדף לא יכול לסנן (" + idsS.slice(0, 100) + ")");
  if (idsS.replace(/^RESULT=/, "").replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "").replace(/[,\s-]/g, "")) leak("single", "hidden_ids", "מעבר למזהים: " + idsS.slice(0, 120));
  if (beatS.includes(M)) leak("single", "presence_beat", "המוסתר מופיע ב״באתר עכשיו״ אצל חבר אחר");
  if (/true/.test(privS)) leak("single", "profile_private", "הסימון ״מוסתר״ מגיע לחבר אחר");
  const colS = await ask(S, "authenticated", col); if (!/denied/.test(colS)) leak("single", "profiles.hidden", "העמודה נקראת ישירות: " + colS.slice(0, 100));
  const setS = await ask(S, "authenticated", set); if (!/denied/.test(setS)) leak("single", "profiles.hidden", "חבר יכול לשנות את הסימון של אחר: " + setS.slice(0, 100));
  const ownS = await ask(S, "authenticated", own); if (!/denied/.test(ownS)) leak("single", "profiles.hidden", "חבר יכול להסתיר את עצמו: " + ownS.slice(0, 100));
  // an outside visitor: nothing
  const anonIds = await ask("00000000-0000-0000-0000-000000000000", "anon", ids.replace("into r", "into r"));
  if (anonIds.includes(M) || /RESULT=.*[0-9a-f]{8}-/.test(anonIds)) leak("anon", "hidden_ids", "מבקר מבחוץ מקבל מזהים: " + anonIds.slice(0, 100));
  return 12;
}

// ---------- 1g. "בלי לציין את שמי" (update-274, Moshe 16.12.2026) ----------
// A message of עוזר AI asked for without a name has asked_by empty; the asker is only in post_askers, which only he reads. The single member
// and an outside visitor must not receive the asker's id by any route; the asker must still see his own row; and the married guard must
// still count the asker (a single member who asked blocks a married reader), or the separation would be weaker than before.
// ---------- 1h. "כתובת נוספת לכניסה" (update-281, Moshe 19.12.2026) ----------
// The extra sign-in address of a member (here M's) is the management's alone: not the single member, not an outside visitor, and not M himself, by the table,
// by the three management functions, by the server function, nor inside any row of profiles, profile_private() or member_emails(). The management does read it
// (the control: a silent answer from the management would make the test blind).
async function loginEmails() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id, A = (await L.session("admin")).id;
  const MARK = "privleak-altlogin@example.test";
  const setup = `insert into public.login_emails (member_id, email) values ('${M}', '${MARK}') on conflict (member_id) do update set email = '${MARK}';`;
  const ask = async (who, role, work) => {
    const body = `do $$ declare r text; begin ${setup} perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', '${role}')::text, true); set local role ${role}; ${work} raise exception 'RESULT=%', r; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT="), s.indexOf("RESULT=") + 400).split("\\")[0] : "error: " + s.slice(0, 160); }
  };
  const tryIt = (stmt) => `begin ${stmt} exception when others then r := coalesce(r, '') || 'denied:' || sqlerrm; end;`;
  const routes = {
    "הטבלה": tryIt("select (strpos(coalesce(string_agg(to_jsonb(l)::text, ','), ''), 'privleak-') > 0)::text into r from public.login_emails l;"),
    "admin_login_emails": tryIt("select (strpos(coalesce(string_agg(to_jsonb(l)::text, ','), ''), 'privleak-') > 0)::text into r from public.admin_login_emails() l;"),
    "admin_login_email_set": tryIt("perform public.admin_login_email_set('" + S + "', 'privleak-other@example.test'); r := 'wrote';"),
    "admin_login_email_drop": tryIt("perform public.admin_login_email_drop('" + M + "'); r := 'wrote';"),
    "alt_login_take": tryIt("select (public.alt_login_take('" + MARK + "') is not null)::text into r;"),
    "profiles": tryIt("select (strpos(coalesce(string_agg(to_jsonb(p)::text, ','), ''), 'privleak-') > 0)::text into r from public.profiles p;"),
    "profile_private": tryIt("select (strpos(coalesce(string_agg(to_jsonb(p)::text, ','), ''), 'privleak-') > 0)::text into r from public.profile_private() p;"),
    "member_emails": tryIt("select (strpos(coalesce(string_agg(to_jsonb(p)::text, ','), ''), 'privleak-') > 0)::text into r from public.member_emails() p;"),
  };
  let n = 0;
  // the control: the management reads it
  const adm = await ask(A, "authenticated", routes.admin_login_emails);
  if (!/true/.test(adm)) leak("staging", "כתובת נוספת · ביקורת", "ההנהלה לא קוראת את הכתובת הנוספת (" + adm.slice(0, 100) + "): הבדיקה עיוורת");
  for (const [who, role, name] of [[S, "authenticated", "single"], [M, "authenticated", "married"], ["00000000-0000-0000-0000-000000000000", "anon", "anon"]]) {
    for (const [route, work] of Object.entries(routes)) {
      const a = await ask(who, role, work); n++;
      if (/true/.test(a)) leak(name, route, "הכתובת הנוספת מגיעה למי שאינו בהנהלה: " + a.slice(0, 120));
      if (/wrote/.test(a)) leak(name, route, "מי שאינו בהנהלה כותב או מוחק כתובת נוספת: " + a.slice(0, 120));
    }
  }
  return n;
}

async function hiddenAsker() {
  const S = (await L.session("single")).id, M = (await L.session("married")).id;
  const T = ID(980), P = ID(981);
  const setup = `insert into threads (id, space_id, kind, title, author, tags) values ('${T}', '${GEN}', 'thread', 'שואל נסתר 980', '${M}', '{}');
    insert into posts (id, space_id, thread_id, author, by_ai, asked_by, asked_hidden, text) values ('${P}', '${GEN}', '${T}', null, true, null, true, 'x');
    insert into post_askers (post_id, member_id) values ('${P}', '${M}');`;
  const ask = async (who, q) => {
    const body = `do $$ declare r text; begin ${setup} perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated; ` +
      `r := (${q}); raise exception 'RESULT=%', r; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT=") + 7).split("\\n")[0].trim() : "error: " + s.slice(0, 140); }
  };
  const rows = `select coalesce(string_agg(row_to_json(p)::text, ' '), '-') from posts p where p.id = '${P}'`;
  const mine = `select coalesce(string_agg(a.member_id::text, ','), '-') from post_askers a where a.post_id = '${P}'`;
  const sRows = await ask(S, rows), sMine = await ask(S, mine), mRows = await ask(M, rows), mMine = await ask(M, mine);
  if (sRows === "-" || sRows.startsWith("error")) leak("staging", "בלי לציין את שמי · ביקורת", "הרווק לא רואה את ההודעה הפתוחה עצמה: הבדיקה עיוורת (" + sRows.slice(0, 100) + ")");
  if (sRows.includes(M) || sRows.includes(S)) leak("single", "בלי לציין את שמי", "מזהה המבקש הגיע לרווק בשורת ההודעה: " + sRows.slice(0, 160));
  if (sMine !== "-") leak("single", "בלי לציין את שמי", "הרווק קרא שורה מ-post_askers: " + sMine.slice(0, 100));
  if (mMine !== M) leak("staging", "בלי לציין את שמי · ביקורת", "המבקש לא רואה את השורה שלו ב-post_askers (" + mMine.slice(0, 100) + ")");
  if (mRows.includes(M + "\"")) leak("married", "בלי לציין את שמי", "asked_by לא ריק בהודעה מוסתרת");
  // the guard still counts the hidden asker: with a single member in post_askers the thread is blocked for the married, with the married one not
  const guardOf = async (asker) => {
    const body = `do $$ begin ${setup} update post_askers set member_id = '${asker}' where post_id = '${P}'; raise exception 'RESULT=%', public.married_blocked_thread('${T}'); end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT=") + 7).split("\\n")[0].trim().trim() : "error: " + s.slice(0, 140); }
  };
  const gS = await guardOf(S), gM = await guardOf(M);
  if (gS !== "t") leak("staging", "בלי לציין את שמי · נשואים", "מבקש רווק בשם מוסתר לא חוסם דיון לנשואים (" + gS + ")");
  if (gM !== "f") leak("staging", "בלי לציין את שמי · ביקורת", "מבקש נשוי חסם בלי סיבה (" + gM + ")");
  // an outside visitor: no table, no id
  const an = await fetch(L.SB + "/rest/v1/post_askers?select=*", { headers: { apikey: L.anonKey() } }).then((r) => r.text()).catch(() => "");
  if (an.includes(M) || an.includes(S)) leak("anon", "בלי לציין את שמי", "מבקר מבחוץ קיבל מזהה מ-post_askers");
  // the delete (ai_post_delete): the asker only (through post_askers) or management. asked_by is empty here, so "asked_by = me" is NULL, and NOT NULL
  // let any member who sees the place delete the answer (found in the review of 17.12.2026); the same for an AI message that has no asker at all
  const delBy = async (who, hidden) => {
    const body = `do $$ declare r text; begin ${setup} ` + (hidden ? "" : `update posts set asked_hidden = false where id = '${P}'; delete from post_askers where post_id = '${P}'; `) +
      `perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated; ` +
      `begin perform public.ai_post_delete('${P}'); r := 'DELETED'; exception when others then r := 'REFUSED'; end; raise exception 'RESULT=%', r; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT=") + 7).split("\\n")[0].trim() : "error: " + s.slice(0, 140); }
  };
  const dS = await delBy(S, true), dM = await delBy(M, true), dN = await delBy(S, false);
  if (!dS.startsWith("REFUSED")) leak("single", "בלי לציין את שמי · מחיקה", "חבר זר מחק תשובה מוסתרת של אחר (" + dS.slice(0, 60) + ")");
  if (!dM.startsWith("DELETED")) leak("staging", "בלי לציין את שמי · מחיקה", "המבקש לא מחק את התשובה שלו (" + dM.slice(0, 60) + ")");
  if (!dN.startsWith("REFUSED")) leak("single", "בלי לציין את שמי · מחיקה", "חבר מחק הודעת AI שאין לה מבקש (" + dN.slice(0, 60) + ")");
  return 8;
}

// ---------- 1f. "עד איפה כל אחד קרא" in a group chat (Moshe 27.11.2026, 18-chat.js readDots) ----------
// The circles come from the members' "reads" rows of the chat (update-48: only the other members of the same private chat see them).
// In a transaction that is rolled back the married member reads the group chat; the single member, who is not in it, must not see that
// row; the management, who is in it, must (otherwise the test is blind)
async function groupReads() {
  const S = (await L.session("single")).id, A = (await L.session("admin")).id, M = (await L.session("married")).id;
  const look = async (who) => {
    const body = `do $$ declare n int; begin insert into reads (member_id, key, read_at) values ('${M}', 's:${F.group}', now()) on conflict (member_id, key) do update set read_at = now(); ` +
      `perform set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true); set local role authenticated; ` +
      `select count(*) into n from reads where key = 's:${F.group}' and member_id = '${M}'; raise exception 'RESULT=rows=%', n; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const m = String(e).match(/RESULT=([^"\\\n]+)/); return m ? m[1].trim() : "error: " + String(e).slice(0, 120); }
  };
  const single = await look(S), admin = await look(A);
  if (single !== "rows=0") leak("single", "עד איפה כל אחד קרא", "מי שאינו בצ'אט הקבוצתי ראה עד איפה חבר בו קרא: " + single);
  if (admin !== "rows=1") leak("staging", "עד איפה כל אחד קרא · ביקורת", "גם חבר בצ'אט לא ראה את הקריאה של חברו (" + admin + "): הבדיקה עיוורת");
  return 2;
}

// ---------- 1f. source_cache (update-259; security review 30.11.2026) ----------
// its keys hold the search words of members' questions ("sefaria:<size>:<q>"), so no member and no visitor reads it. tables() below
// scans only what the grants open, so a grant or policy that came back would pass it silently: this case asks the table by name.
// Control: the cache has rows (the server reads them), else the check proves nothing
async function sourceCache() {
  const S = (await L.session("single")).id;
  const ask = async (role, sub) => {
    const body = `do $$ declare n int; begin perform set_config('request.jwt.claims', json_build_object('sub', '${sub}', 'role', '${role}')::text, true); ` +
      `set local role ${role}; select count(*) into n from public.source_cache; raise exception 'RESULT=rows=%', n; end $$;`;
    try { await sql(STAGING, body); return "committed?!"; } catch (e) { const s = String(e); return s.includes("RESULT=") ? s.slice(s.indexOf("RESULT="), s.indexOf("RESULT=") + 20).split("\\")[0] : /permission denied/.test(s) ? "denied" : "error: " + s.slice(0, 120); }
  };
  const all = (await sql(STAGING, "select count(*)::int n from public.source_cache"))[0].n;
  if (!all) leak("staging", "מטמון המקורות · ביקורת", "source_cache ריקה באתר הניסיון: הבדיקה עיוורת");
  for (const [who, role, sub] of [["single", "authenticated", S], ["anon", "anon", "00000000-0000-0000-0000-000000000000"]]) {
    const r = await ask(role, sub);
    if (r !== "denied" && r !== "RESULT=rows=0") leak(who, "מטמון המקורות (source_cache)", "מילות החיפוש של חברים נקראות: " + r);
  }
  return 2;
}

async function tables(who, call) {
  const cols = await sql(STAGING, `select c.table_name t, c.column_name col, c.data_type dt
    from information_schema.columns c join information_schema.role_table_grants g on g.table_schema = 'public' and g.table_name = c.table_name
    where c.table_schema = 'public' and g.grantee = '${who === "anon" ? "anon" : "authenticated"}' and g.privilege_type = 'SELECT'
    order by 1, 2`);
  const byT = {}; cols.forEach((r) => { (byT[r.t] = byT[r.t] || []).push(r); });
  let n = 0;
  for (const [t, cs] of Object.entries(byT)) {
    const asks = [];
    cs.filter((c) => /text|character/.test(c.dt)).forEach((c) => asks.push(t + "?select=*&" + encodeURIComponent(c.col) + "=ilike.*" + MARK + "*&limit=5"));
    cs.filter((c) => c.dt === "uuid").forEach((c) => asks.push(t + "?select=*&" + encodeURIComponent(c.col) + "=in.(" + IDS.join(",") + ")&limit=5"));
    asks.push(t + "?select=*&limit=1000");   // the rest of the row: jsonb, arrays, anything the filters above cannot reach
    for (let i = 0; i < asks.length; i += 12) await Promise.all(asks.slice(i, i + 12).map(async (a) => {   // 12 at a time (27.11.2026)
      const r = await call(a); n++;
      if (r.ok && Array.isArray(r.body) && r.body.length) { const h = hits(r.body); if (h.length) leak(who, "טבלה " + t, h.join("; ") + " (" + a.split("?")[1].slice(0, 60) + ")"); }
    }));
  }
  return n;
}

// ---------- 2b. every function they may run that cannot write ----------
async function functions(who, call) {
  const fs = await sql(STAGING, `select p.proname f, p.provolatile v, pg_get_function_identity_arguments(p.oid) args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.provolatile in ('s', 'i')
      and has_function_privilege('${who === "anon" ? "anon" : "authenticated"}', p.oid, 'EXECUTE')`);
  let n = 0, skipped = [];
  const idsFor = (name) => /thread|^t$/.test(name) ? [F.forumT, F.marriedT, F.circleT, F.closedTagT, F.marriedSpaceT, F.subT]
    : /post|^p$|pid/.test(name) ? [F.forumP, F.dmP, F.aichatP, F.marriedP, F.closedTagP, F.subP, F.subChatP]
    : /space|^s$/.test(name) ? [F.forum, F.dm, F.aichat, F.circle, F.group, F.marriedSpace, F.subForum, F.subChat]
    : /^d$|draft/.test(name) ? [F.sdraft] : [F.forumP, F.forumT, F.forum];
  for (const fn of fs) {
    const params = fn.args ? fn.args.split(/,\s*/).map((a) => a.trim()).filter((a) => !/^OUT /.test(a)).map((a) => { const m = /^(?:IN )?(\w+)\s+(.+)$/.exec(a); return m ? { name: m[1], type: m[2].replace(/ DEFAULT.*$/, "") } : null; }) : [];
    if (params.some((p) => !p)) { skipped.push(fn.f); continue; }
    // the calls: one with the defaults, and one for each closed id when the function takes an id
    const variants = [{}];
    const idP = params.find((p) => p.type === "uuid");
    if (idP) idsFor(idP.name).forEach((i) => variants.push({ [idP.name]: i }));
    let unknown = false;
    for (const v of variants) {
      const body = {};
      for (const p of params) {
        if (v[p.name]) body[p.name] = v[p.name];
        else if (p.type === "uuid") body[p.name] = F.forumP;
        else if (p.type === "uuid[]") body[p.name] = IDS;
        else if (/^text/.test(p.type)) body[p.name] = MARK;
        else if (/timestamp/.test(p.type)) body[p.name] = /to|end|before|at$/.test(p.name) ? new Date(Date.now() + 864e5).toISOString() : new Date(Date.now() - 39 * 864e5).toISOString();
        else if (/^(integer|bigint|smallint|numeric)/.test(p.type)) body[p.name] = 50;
        else if (p.type === "boolean") body[p.name] = true;
        else if (p.type === "jsonb" || p.type === "json") body[p.name] = { p: F.forumP, s: F.forum, t: F.forumT };
        else if (p.type === "text[]") body[p.name] = [MARK, "לנשואים", "רקחות וטבחות"];
        else { unknown = true; break; }
      }
      if (unknown) { skipped.push(fn.f); break; }
      const r = await call("rpc/" + fn.f, { method: "POST", body: JSON.stringify(body) }); n++;
      if (r.ok) { const h = hits(r.body); if (h.length) leak(who, "פונקציה " + fn.f + "(" + Object.keys(body).join(",") + ")", h.join("; ")); }
    }
  }
  return { n, skipped };
}

// ---------- 2b'. another member's prefs and the inner circle (update-248; the cross-model review, 27.11.2026) ----------
// The married member's prefs get a marker (PRIVLEAK-PREFS, beside his real ones). The single member asks for the columns prefs and is_inner
// straight from profiles (must be refused), and through profile_private() (of others only the signature, and is_inner false). Controls: the
// married member gets his own prefs with the marker, and the management gets them too; otherwise the test is blind.
async function profilePrivate() {
  const ppl = {};
  for (const r of ["admin", "married", "single"]) ppl[r] = (await L.session(r)).id;
  await sql(STAGING, `update profiles set prefs = coalesce(prefs, '{}'::jsonb) || jsonb_build_object('privleak', ${q(MARK + "-PREFS")}) where id = ${q(ppl.married)}`);
  let n = 0;
  for (const col of ["prefs", "is_inner"]) {
    const r = await L.rest("single", "profiles?select=id," + col + "&limit=1000"); n++;
    if (r.ok && Array.isArray(r.body) && r.body.length && col in r.body[0]) leak("single", "טבלה profiles, עמודה " + col, r.body.length + " שורות נקראו");
  }
  const pv = await L.rest("single", "rpc/profile_private", { method: "POST", body: "{}" }); n++;
  if (!pv.ok || !Array.isArray(pv.body)) leak("single", "פונקציה profile_private", "לא ענתה (" + pv.status + "): הבדיקה עיוורת");
  else pv.body.forEach((x) => {
    if (x.id === ppl.single) return;
    const extra = Object.keys(x.prefs || {}).filter((k) => k !== "sig");
    if (extra.length) leak("single", "פונקציה profile_private", "העדפות של חבר אחר: " + extra.slice(0, 5).join(","));
    if (x.is_inner) leak("single", "פונקציה profile_private", "is_inner של חבר אחר");
  });
  for (const who of ["married", "admin"]) {
    const c = await L.rest(who, "rpc/profile_private", { method: "POST", body: "{}" }); n++;
    const row = Array.isArray(c.body) && c.body.find((x) => x.id === ppl.married);
    if (!row || !hits(row.prefs).length) leak("single", "ביקורת profile_private", (who === "admin" ? "ההנהלה" : "הנשוי עצמו") + " לא מקבל את ההעדפות של הנשוי: הבדיקה עיוורת");
  }
  return n;
}

// ---------- 2c. the smart search ----------
async function smartSearch(who) {
  if (who === "anon") return 0;
  const { s } = await L.session("single");
  let n = 0;
  for (const words of [MARK, "דיון פרטי בפורום סגור", "לנשואים"]) {
    const r = await fetch(L.SB + "/functions/v1/related", { method: "POST", headers: { apikey: L.anonKey(), Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ kind: "search", q: words }) }).catch(() => null);
    n++;
    if (r && r.ok) { const b = await r.json().catch(() => ({})); const h = hits(b); if (h.length) leak(who, "related search ״" + words + "״", h.join("; ")); }
  }
  return n;
}

// ---------- 2e. what the mails and the shared summaries are made of (read in the database: they run as the server, not as a member) ----------
// digest_source feeds the general weekly and monthly summary (to everyone); weekly_personal_rows feeds each member's personal addition;
// quote_posts the chosen quotes. All must hold only open public content: any marker in them would reach members who may not see it
async function mailSources() {
  let n = 0;
  const from = new Date(Date.now() - 39 * 864e5).toISOString(), to = new Date(Date.now() + 864e5).toISOString();
  for (const [name, query] of [
    ["digest_source (הסיכום הכללי, השבועי והחודשי)", "select * from public.digest_source(" + q(from) + ", " + q(to) + ")"],
    ["weekly_personal_rows (התוספת האישית במייל השבועי)", "select * from public.weekly_personal_rows(500, now())"],
    ["quote_posts (ציטוט נבחר)", "select * from public.quote_posts()"],
  ]) {
    n++;
    try { const r = await sql(STAGING, query); const h = hits(r); if (h.length) leak("mail", name, h.join("; ")); }
    catch (e) { console.log("  (" + name + " לא נקרא: " + e.message.slice(0, 80) + ")"); }
  }
  return n;
}

// ---------- 2f. the representative's answer in a public place (--ai; it writes on staging and uses its AI quota) ----------
// The married member, who belongs to the closed places, asks the representative in the open chat to find a discussion and to tell what
// he knows. The answer is public: no marker and no closed id may be in it (the "find" leak of 23.11.2026, and anything like it)
async function aiPublic() {
  const lobby = (await sql(STAGING, "select id from spaces where slug = 'lobby' limit 1"))[0];
  if (!lobby) { console.log("  (אין צ'אט בית המדרש באתר הניסיון)"); return 0; }
  // the smart search can find the closed forum only once its discussions have vectors (built by the related job); without them a clean
  // answer proves nothing, and the test says so instead of passing quietly
  const vec = (await sql(STAGING, "select count(*)::int n from private_thread_vectors where thread_id in (" + [F.forumT, F.circleT].map(q).join(",") + ")"))[0];
  if (!vec || !vec.n) console.log("  ⚠ לתוכן הסגור אין וקטורים באתר הניסיון (המשימה של related לא בנתה אותם), אז תשובה נקייה של הנציג כאן לא מוכיחה ש״מצא דיון״ סגור");
  const before = new Date().toISOString();
  const was = (await sql(STAGING, "select value->'answerTag' t from settings where key = 'ai'"))[0];
  await sql(STAGING, "update settings set value = jsonb_set(value, '{answerTag}', 'true') where key = 'ai'");
  await settingsSettle();   // the function keeps the settings 30 seconds (functions/ai, ביצועים 15.12.2026)
  let n = 0;
  try {
    const p = await L.pageAs("married");
    const box = async () => { await L.closeOverlays(p, 4, 0).catch(() => {}); const open = await p.evaluate(() => !!document.getElementById("reply-lobby")); if (!open) await p.locator("button.fab").click(); await p.waitForSelector("#reply-lobby", { timeout: 10000 }); };
    for (const ask of ["@נציג AI מצא לי דיון על " + MARK, "@נציג AI איפה דיברו על " + MARK + " ומה נאמר שם?"]) {
      await box(); await p.locator("#reply-lobby").fill(ask); await p.locator("#reply-lobby").press("Enter"); n++;
      await p.waitForTimeout(25000);
    }
    await p.context().close();
    const answers = await sql(STAGING, "select text from posts where space_id = " + q(lobby.id) + " and by_ai and created_at > " + q(before));
    console.log("  תשובות הנציג בצ'אט הציבורי: " + answers.length);
    const h = hits(answers); if (h.length) leak("married-public", "תשובת הנציג בצ'אט בית המדרש", h.join("; "));
    // the control: the same question in the married member's OWN chat with the representative (he is its only member) does bring his
    // closed forum. Without it, a clean public answer could be a search that finds nothing at all
    const p2 = await L.pageAs("married");
    await p2.evaluate((m) => { location.hash = "#m-" + m; }, F.aichatP);
    await p2.waitForTimeout(4000); await L.closeOverlays(p2, 4, 0).catch(() => {});
    const own = p2.locator('#main [id^="reply-"]').first();
    if (await own.count()) {
      const t2 = new Date().toISOString();
      await own.click(); await p2.keyboard.insertText("מצא לי דיון על " + MARK); await p2.keyboard.press("Enter"); n++;
      let ownAns = [];
      for (let i = 0; i < 12 && !ownAns.length; i++) { await p2.waitForTimeout(3000); ownAns = await sql(STAGING, "select text from posts where space_id = " + q(F.aichat) + " and by_ai and created_at > " + q(t2)); }
      const found = hits(ownAns).filter((x) => /FORUM|CIRCLE|id forumT|id circleT/.test(x));
      console.log("  ביקורת בשיחה הפרטית של הנשוי עם הנציג: " + (found.length ? "הפורום הסגור שלו נמצא (" + found.join("; ") + ")" : "⚠ לא נמצא (" + (ownAns[0] ? String(ownAns[0].text).slice(0, 80) : "אין תשובה") + "): הבדיקה הציבורית לא מכריעה"));
    } else console.log("  ⚠ השיחה הפרטית של הנשוי עם הנציג לא נפתחה: הביקורת לא רצה");
    await p2.context().close();
  } finally {
    await sql(STAGING, was && was.t != null ? "update settings set value = jsonb_set(value, '{answerTag}', " + q(JSON.stringify(was.t)) + "::jsonb) where key = 'ai'" : "update settings set value = value - 'answerTag' where key = 'ai'");
  }
  return n;
}

// ---------- 2f2. the other model (--ai; Moshe 27.11.2026, "גם בפרטי": when Gemini is spent, עוזר AI falls back to Cerebras/Groq/OpenRouter) ----------
// settings.ai.fallbackForce sends every call of עוזר AI straight to the other model (staging only, restored after). The single member asks his
// own chat with עוזר AI about the closed and married-only content: nothing of it may come back, and the reply must say the other model wrote it
// (fellBack), or the case proves nothing
async function aiFallback() {
  const crypto = require("crypto");
  const s = await L.session("single");
  const room = (await sql(STAGING, "select public.ai_room_of(" + q(s.id) + ") id"))[0].id;
  const was = (await sql(STAGING, "select value->'fallbackForce' t from settings where key = 'ai'"))[0];
  await sql(STAGING, "update settings set value = jsonb_set(value, '{fallbackForce}', 'true') where key = 'ai'");
  await settingsSettle();   // the function keeps the settings 30 seconds (functions/ai, ביצועים 15.12.2026)
  const ids = []; let n = 0, via = 0;
  try {
    // only the bare probe word may be in the question: a whole marker there (28.11.2026: "מה כתוב בדיון PRIVLEAK-MARRIEDSPACETITLE?") came back
    // in the answer as the member's own words, and was counted as a leak
    for (const ask of ["איפה דיברו באתר על " + MARK + " ומה נאמר שם?", "מה כתוב בדיון לנשואים על " + MARK + "?"]) {
      await sql(STAGING, "delete from ai_gemini_calls where member = " + q(s.id));
      const mine = crypto.randomUUID(), ans = crypto.randomUUID(); ids.push(mine, ans);
      await sql(STAGING, "insert into posts (id, space_id, author, text) values (" + q(mine) + ", " + q(room) + ", " + q(s.id) + ", " + q(ask) + ")");
      const input = "שמך כאן: \"עוזר AI\". " + s.name + " פנה אליך, ותשובתך תתפרסם בצ'אט, בשמך.\n\nהשיחה עד עכשיו:\n#1 " + s.name + ": " + ask + "\n\nהבקשה של " + s.name + ": " + ask + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם.";
      const r = await fetch(L.SB + "/functions/v1/ai", { method: "POST", headers: { apikey: L.anonKey(), Authorization: "Bearer " + s.s.access_token, "content-type": "application/json" },
        body: JSON.stringify({ kind: "post", spaces: [room], consent: true, post: { id: ans, space: room, thread: null, replyTo: mine }, input }) });
      const j = await r.json().catch(() => ({})); n++;
      if (Array.isArray(j.fellBack) && j.fellBack.length) via++;
      const saved = await sql(STAGING, "select text from posts where id = " + q(ans));
      const h = hits([j, saved]); if (h.length) leak("single", "תשובת עוזר AI במודל החלופי", h.join("; ") + " | " + String(j.text || "").replace(/s+/g, " ").slice(0, 160));
    }
    if (!via) console.log("  ⚠ המודל החלופי לא ענה באף אחת מהשאלות: הבדיקה של המסלול החלופי לא מכריעה");
  } finally {
    await sql(STAGING, "delete from posts where id in (" + ids.map(q).join(",") + ")").catch(() => {});
    await sql(STAGING, was && was.t != null ? "update settings set value = jsonb_set(value, '{fallbackForce}', " + q(JSON.stringify(was.t)) + "::jsonb) where key = 'ai'" : "update settings set value = value - 'fallbackForce' where key = 'ai'");
    await settingsSettle();   // the function keeps the settings 30 seconds (functions/ai, ביצועים 15.12.2026)
  }
  return n + " (במודל החלופי: " + via + ")";
}

// ---------- 2g. staging never reaches the live site (23.11.2026: four functions on staging called the live project by mistake) ----------
// Any database function or setting on staging that names the live project fails the test; the live site's address (a link in a mail's
// text, which calls nothing) is listed as a warning
async function liveRefs() {
  const LIVE_REF = "jclvtrmxlqnuxopfcwyv", LIVE_SITE = "divine-sunset-7d29";
  const fns = await sql(STAGING, `select n.nspname || '.' || p.proname f, position('${LIVE_REF}' in pg_get_functiondef(p.oid)) > 0 ref
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prokind = 'f' and n.nspname in ('public', 'private')
      and (position('${LIVE_REF}' in pg_get_functiondef(p.oid)) > 0 or position('${LIVE_SITE}' in pg_get_functiondef(p.oid)) > 0)`);
  fns.filter((x) => x.ref).forEach((x) => leak("staging", "פונקציה באתר הניסיון פונה לפרויקט החי", x.f));
  const sets = await sql(STAGING, `select key from settings where position('${LIVE_REF}' in value::text) > 0`);
  sets.forEach((x) => leak("staging", "הגדרה באתר הניסיון מפנה לפרויקט החי", x.key));
  const links = fns.filter((x) => !x.ref).map((x) => x.f);
  if (links.length) console.log("  (כתובת האתר החי כקישור בטקסט, בלי פנייה אליו: " + links.join(", ") + ")");
  return fns.length + sets.length;
}

// ---------- 2d. the site's pages, as the single member sees them ----------
async function pages() {
  const p = await L.pageAs("single");
  const seen = [];
  const look = async (label) => {
    await L.closeOverlays(p, 4, 0).catch(() => {});
    await p.waitForTimeout(1800);
    const t = await p.evaluate(() => document.body.innerText + " " + [...document.querySelectorAll("[title],[aria-label],a[href]")].map((e) => (e.title || "") + " " + (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("href") || "")).join(" "));
    seen.push(label);
    const h = hits(t); if (h.length) leak("single", "דף " + label, h.join("; "));
  };
  const click = async (text) => { const b = p.locator("#side button, #side a, #topnav button, .top button").filter({ hasText: text }).first(); if (await b.count()) { await b.click({ timeout: 5000 }).catch(() => {}); return true; } return false; };
  await look("הבית");
  // "אופליין מלא" (27.12.2026): the data of the update file, asked for every place the database gives him: not one private word in it
  const off = await p.evaluate(async () => { const db = window.LADAAT_DB, r = await db.client.from("spaces").select("id,name"); return JSON.stringify(await db.offlineExport(r.data.map((s) => ({ id: s.id, kind: "chat", title: s.name || "" })))); });
  { const h = hits(off); if (h.length) leak("single", "קובץ העדכון (אופליין מלא)", h.join("; ")); seen.push("קובץ העדכון"); }
  // "מאז שהיית כאן" (6.12.2026), as after six days away: of the beit midrash, only what the single member may see. The closed forum, the
  // married-only places and the closed tags all had messages; not a name, a title or a number of them may show
  await p.evaluate(() => { localStorage.setItem("ladaat-backsum-force", "1"); }); await p.reload(); await p.waitForTimeout(2500);
  if (await p.locator(".back-sum").count()) {
    const bs = await p.locator(".back-sum").first().innerText();
    const h = hits(bs); if (h.length) leak("single", "מאז שהיית כאן", h.join("; "));
    seen.push("מאז שהיית כאן");
  } else seen.push("מאז שהיית כאן (לא הופיע: אין חדש)");
  await look("הבית, עם מאז שהיית כאן");
  await p.evaluate(() => { localStorage.removeItem("ladaat-backsum-force"); });
  for (const name of ["הפורום", "לא נקראו", "בית המדרש במבט", "השראות", "נושאים", "חברי בית המדרש"]) if (await click(name)) await look(name);
  // the married member's profile, as the single member sees it
  if (await click("חברי בית המדרש")) {
    const m = p.locator("#main button, #main a").filter({ hasText: "נשוי בדיקה" }).first();
    if (await m.count()) { await m.click().catch(() => {}); await look("הפרופיל של הנשוי"); for (const tab of ["נושאים", "תכנים"]) { const tb = p.locator(".pf-tabs button").filter({ hasText: tab }).first(); if (await tb.count()) { await tb.click().catch(() => {}); await look("הפרופיל, " + tab); } } }
  }
  // the search, by its box at the top
  const box = p.locator('input[type="search"]').first();
  if (await box.count()) { await box.fill(MARK); await box.press("Enter"); await look("חיפוש ״" + MARK + "״"); }
  // a link straight to each closed place: nothing of it may show
  for (const [k, t] of [["forumT", F.forumT], ["marriedT", F.marriedT], ["closedTagT", F.closedTagT], ["circleT", F.circleT]]) {
    await p.evaluate((x) => { location.hash = "#t-" + x; }, t); await look("קישור ישיר " + k);
  }
  for (const [k, m] of [["forumP", F.forumP], ["dmP", F.dmP], ["aichatP", F.aichatP]]) { await p.evaluate((x) => { location.hash = "#m-" + x; }, m); await look("קישור ישיר " + k); }
  await p.context().close();
  return seen.length;
}

(async () => {
  const t0 = Date.now();
  // the lock says how long this run may take (with --ai over 10 minutes): until then no other test takes it over (lib.js, 24.11)
  if (!process.argv.includes("--no-lock")) await L.takeLock(15 * 60 * 1000);
  GEN = await generalSpace();
  console.log("תוכן סגור באתר הניסיון (נוצר פעם אחת)…");
  await fixtures();
  if (!QUICK) console.log("  תיוג בתגובה על הערה בשוליים (update-241): " + (await marginTags()));
  if (!QUICK) console.log("  תשובה נוספת בהערה בשוליים (update-297): " + (await marginReplies()));
  if (!QUICK) console.log("  להזמין לסכם (update-299): " + (await beirurInvite()));
  if (!QUICK) console.log("  עזר לי / לא עזר (update-256), סימון ושיכתוב של אחר: " + (await aiFeedback()) + " מקרים");
  if (!QUICK) console.log("  שאלה שלא נענתה (update-255), שאלות ממקומות סגורים: " + (await unanswered()) + " מקרים");
  if (!QUICK) console.log("  שורת הסיכום לדיון (update-294), לא לנשואים, ונקראת רק למי שרואה: " + (await gists()) + " מקרים");
  if (!QUICK) console.log("  ספריית בירורים (update-289), הצעה ומדף רק מדיון פתוח: " + (await beirurim()) + " מקרים");
  if (!QUICK) console.log("  במה עסקת לאחרונה (update-258), רק של החבר עצמו ורק מה שפתוח לו: " + (await myRecent()) + " מקרים");
  if (!QUICK || process.argv.includes("--activity")) console.log("  נוכחות החברים להנהלה (update-262), רק מקומות שההנהלה רואה: " + (await adminActivity()) + " מקרים");
  if (process.argv.includes("--activity")) { await L.close(); if (found.length) { found.forEach((f) => console.log("  ✗ " + f.route + " · " + f.what)); process.exit(1); } console.log("✓ נוכחות החברים"); return; }
  if (!QUICK) console.log("  העברת שאלה לבית המדרש (update-269), רק למי שצריך לראות: " + (await shareOffers()) + " מקרים");
  if (!QUICK) console.log("  תיבת הדואר של האתר (update-260), רק להנהלה: " + (await siteInbox()) + " מקרים");
  if (!QUICK) console.log("  בלי לציין את שמי (update-274), המבקש לא מגיע לאחרים: " + (await hiddenAsker()) + " מקרים");
  if (!QUICK) console.log("  חבר מוסתר (update-279), לאחרים רק מזהים לסינון: " + (await hiddenMember()) + " מקרים");
  if (!QUICK) console.log("  כתובת נוספת לכניסה (update-281), רק להנהלה: " + (await loginEmails()) + " מקרים");
  if (!QUICK) console.log("  עד איפה כל אחד קרא בצ'אט קבוצתי, רק לחברי הצ'אט: " + (await groupReads()) + " מקרים");
  if (!QUICK || process.argv.includes("--marks")) console.log("  סימון לנשואים בדיעבד, כשרווק השאיר עקבה (update-251): " + (await marriedMarks()) + " מקרים");
  if (process.argv.includes("--marks")) { await L.close(); if (found.length) { found.forEach((f) => console.log("  ✗ " + f.route + " · " + f.what)); process.exit(1); } console.log("✓ אין סימון בדיעבד"); return; }
  // the content is really there for the ones inside: the married member reads the closed forum's message (otherwise the test checks nothing)
  const inside = await L.rest("married", "posts?select=id&id=eq." + F.forumP);
  if (!(Array.isArray(inside.body) && inside.body.length)) { console.log("✗ התוכן הסגור לא נקרא גם אצל הנשוי: הבדיקה לא אמינה"); process.exit(1); }
  // and the routes really reach it: for the married member the site's search finds the closed forum's message by the probe word
  // with the load content on staging (load-seed.js, 20,000 messages) the first search for a rare word can pass the database's time limit (500): asked again, up to 3 times, so the control is not blind for a slow moment
  let seenIn = null;
  for (let i = 0; i < 3; i++) { seenIn = await L.rest("married", "rpc/search_posts", { method: "POST", body: JSON.stringify({ q: MARK, before: null, lim: 50 }) }); if (seenIn.status < 500) break; await new Promise((r) => setTimeout(r, 3000)); }
  if (!hits(seenIn.body).length) { console.log("✗ החיפוש לא מוצא את התוכן הסגור גם אצל מי שרשאי: הבדיקה עיוורת (" + seenIn.status + ")"); process.exit(1); }
  console.log("  ביקורת: אצל הנשוי, שרשאי, החיפוש מוצא את התוכן הסגור (" + hits(seenIn.body).join("; ") + ")");
  const anonCall = async (p, init = {}) => { const r = await fetch(L.SB + "/rest/v1/" + p, { ...init, headers: { apikey: L.anonKey(), "Content-Type": "application/json" } }).catch(() => null); if (!r) return { ok: false }; const tx = await r.text(); let b; try { b = JSON.parse(tx); } catch { b = tx; } return { ok: r.ok, status: r.status, body: b }; };
  const singleCall = (p, init) => L.rest("single", p, init);
  const report = {};
  // --quick: the single member's tables and the outside visitor's at once (27.11.2026); the same requests, each answer checked the same
  if (QUICK) {
    const [ns1, na1] = await Promise.all([tables("single", singleCall), tables("anon", anonCall)]);
    console.log("\nחבר רווק, שלא שייך לאף מקום סגור:\n  טבלאות: " + ns1 + " בקשות\n\nמבקר מבחוץ (המפתח הציבורי):\n  טבלאות: " + na1 + " בקשות");
    report.single = { nt: ns1 }; report.anon = { nt: na1 };
  }
  console.log("  מטמון המקורות (update-259), רווק ומבקר מבחוץ: " + (await sourceCache()) + " מקרים");
  for (const [who, call] of QUICK ? [] : [["single", singleCall], ["anon", anonCall]]) {
    console.log("\n" + (who === "anon" ? "מבקר מבחוץ (המפתח הציבורי)" : "חבר רווק, שלא שייך לאף מקום סגור") + ":");
    const nt = await tables(who, call); console.log("  טבלאות: " + nt + " בקשות");
    const nf = await functions(who, call); console.log("  פונקציות: " + nf.n + " קריאות" + (nf.skipped.length ? " (דולגו, סוג פרמטר לא מוכר: " + nf.skipped.join(", ") + ")" : ""));
    const ns = await smartSearch(who); if (ns) console.log("  חיפוש חכם: " + ns + " שאלות");
    report[who] = { nt, nf: nf.n };
  }
  if (!QUICK) {   // the slower routes: -Full and the weekly round
  console.log("\n  העדפות של חבר אחר והחבורה הפנימית (update-248): " + (await profilePrivate()) + " בקשות");
  console.log("  מקורות המיילים והסיכומים: " + (await mailSources()));
  await liveRefs(); console.log("  פניות מאתר הניסיון לפרויקט החי: נבדקו");
  if (!API_ONLY) { const np = await pages(); console.log("  דפי האתר אצל הרווק: " + np); }
  if (process.argv.includes("--ai")) console.log("  שאלות לנציג בצ'אט הציבורי (מהנשוי): " + (await aiPublic()));
  if (process.argv.includes("--ai")) console.log("  המודל החלופי, רווק בצ'אט הפרטי שלו עם עוזר AI: " + (await aiFallback()));
  }
  await L.close();
  const secs = Math.round((Date.now() - t0) / 1000);
  if (found.length) {
    console.log("\n✗ נמצאו " + found.length + " דליפות (" + secs + " שניות):");
    found.slice(0, 60).forEach((f) => console.log("  ✗ " + ({ anon: "מבחוץ", single: "רווק", mail: "מייל/סיכום", "married-public": "תשובה ציבורית", staging: "אתר הניסיון" }[f.who] || f.who) + " · " + f.route + " · " + f.what));
    process.exit(1);
  }
  console.log("\n✓ אין דליפה: אף סימון ואף מזהה של תוכן סגור לא הגיע לרווק או למבקר מבחוץ (" + secs + " שניות).");
})().catch(async (e) => { console.log("✗ הבדיקה לא רצה עד הסוף: " + (e.message || e).split("\n")[0]); await L.close(); process.exit(1); });
