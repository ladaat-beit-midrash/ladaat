// לדעת · סקר שימוש בתכונות (20.12.2026). קריאה בלבד מהמסד החי.
//   node site/tools/feature-usage.js [--json]
// לכל תכונה: כמה חברים שונים וכמה פעולות ב-30 וב-90 הימים האחרונים. בלי משה (is_admin), בלי המוסתר, בלי חברי בדיקה (.invalid).
const { sql } = require("./live-db.js");

const ev = (feature, rows) => "select " + JSON.stringify(feature).replace(/"/g, "'") + " f, m, ts from (" + rows + ") x";
const SRC = [
  ["דיונים: כתיבה", "select po.author m, po.created_at ts from posts po join threads t on t.id=po.thread_id where t.kind='thread' and not po.deleted and not po.by_ai"],
  ["דיונים: קריאה", "select r.member_id m, r.read_at ts from reads r join threads t on 't:'||t.id=r.key where t.kind='thread'"],
  ["מאמרים: כתיבה וקריאה", "select po.author, po.created_at from posts po join threads t on t.id=po.thread_id where t.kind='article' and not po.deleted and not po.by_ai union all select r.member_id, r.read_at from reads r join threads t on 't:'||t.id=r.key where t.kind='article'"],
  ["השראות: כתיבה וקריאה", "select po.author, po.created_at from posts po join threads t on t.id=po.thread_id where t.kind='inspiration' and not po.deleted and not po.by_ai union all select r.member_id, r.read_at from reads r join threads t on 't:'||t.id=r.key where t.kind='inspiration' union all select created_by, created_at from inspire_lines"],
  ["צ'אט בית המדרש (ציבורי)", "select po.author, po.created_at from posts po join spaces s on s.id=po.space_id where s.kind='chat' and s.is_public and not po.deleted and not po.by_ai"],
  ["אירועים: יצירה", "select created_by, created_at from events"],
  ["אירועים: תשובה (לפי יצירת האירוע)", "select a.member_id, e.created_at from event_answers a join events e on e.id=a.event_id"],
  ["הערות שוליים", "select author, created_at from margin_notes union all select author, created_at from margin_note_replies union all select member_id, created_at from margin_note_likes"],
  ["שמור לאחר כך", "select member_id, marked_at from saved_later"],
  ["שמורים", "select member_id, saved_at from saved_items"],
  ["מועדפים (חברים)", "select member_id, created_at from member_favorites"],
  ["הצעות תגיות (חבר)", "select by_member, created_at from tag_proposals"],
  ["נדון השבוע", "select member, created_at from week_proposals"],
  ["סקרים: יצירה והצבעה", "select po.author, po.created_at from posts po where po.poll is not null and po.poll::text <> 'null' union all select v.member_id, po.created_at from poll_votes v join posts po on po.id=v.post_id"],
  ["חברותא (לוח)", "select created_by, created_at from chavruta"],
  ["קבצים מצורפים", "select author, created_at from posts where files is not null and files::text not in ('[]','null') and not deleted"],
  ["ציטוט הודעה", "select author, created_at from posts where quote is not null and not deleted and not by_ai"],
  ["תגובות אמוג'י (reactions)", "select member_id, created_at from reactions"],
  ["מקורות מצורפים להודעה (אוצריא)", "select author, created_at from posts where sources is not null and sources::text not in ('[]','null') and not deleted"],
  ["הודעות קוליות", "select by_member, created_at from voice_transcripts"],
  ["מזל טוב (ברכות לשמחות)", "select member_id, created_at from simcha_wishes"],
  ["טיוטות משותפות", "select owner, created_at from shared_drafts"],
  ["מסלולי לימוד", "select created_by, created_at from study_tracks"],
  ["מרחבים פרטיים וחוגים (כתיבה)", "select po.author, po.created_at from posts po join spaces s on s.id=po.space_id where s.kind='forum' and not s.is_public and not po.deleted and not po.by_ai"],
  ["עוזר AI: שיחה פרטית ושאלות", "select member_id, created_at from ai_usage where kind in ('ask','post')"],
  ["שבעים פנים (AI)", "select member_id, created_at from ai_usage where kind='faces'"],
  ["הצעת תגיות AI", "select member_id, created_at from ai_usage where kind='tags'"],
  ["יועץ חכם (AI)", "select member_id, created_at from ai_usage where kind='advise'"],
  ["למידה עצמית (AI)", "select member_id, created_at from ai_usage where kind='learn'"],
  ["סיכום שבועי אישי", "select member_id, made_at from weekly_personal"],
  ["הזמנת חברים", "select invited_by, created_at from invitations"],
  ["פניות ודיווחי תקלה", "select created_by, created_at from contacts"],
  ["קרדיטים: רכישה", "select member_id, created_at from purchases"],
];

const QUERY = `with ok as (select id from profiles p where not p.hidden and not p.is_admin and coalesce(p.email,'') not ilike '%.invalid' and p.removed_at is null),
ev as (${SRC.map(([f, r]) => "select " + "'" + f.replace(/'/g, "''") + "' f, m, ts from (" + r.replace(/^(select [^,]+ ?)(m)?,/i, "$1,") + ") x(m, ts)").join("\n union all ")})
select f, count(distinct m) filter (where ts > now() - interval '30 days') m30, count(*) filter (where ts > now() - interval '30 days') n30,
  count(distinct m) filter (where ts > now() - interval '90 days') m90, count(*) filter (where ts > now() - interval '90 days') n90,
  max(ts)::date last
from ev join ok on ok.id = ev.m group by f`;

async function usage() {
  const rows = await sql(QUERY);
  const by = Object.fromEntries(rows.map((r) => [r.f, r]));
  const out = SRC.map(([f]) => by[f] || { f, m30: 0, n30: 0, m90: 0, n90: 0, last: null });
  const [tot] = await sql("with ok as (select id from profiles p where not p.hidden and not p.is_admin and coalesce(p.email,'') not ilike '%.invalid' and p.removed_at is null), a as (select member_id m, day::timestamptz ts from member_days union all select member_id, read_at from reads union all select author, created_at from posts where not deleted and not by_ai) select (select count(*) from ok) members, count(distinct m) filter (where ts > now() - interval '30 days') act30, count(distinct m) filter (where ts > now() - interval '90 days') act90 from a join ok on ok.id = a.m");
  return { tot, out };
}
module.exports = { usage, SRC };

if (require.main === module) {
  usage().then(({ tot, out }) => {
    if (process.argv.includes("--json")) return console.log(JSON.stringify({ tot, out }));
    console.log("חברים (בלי משה):", tot.members, "· פעילים ב-30 יום:", tot.act30, "· ב-90 יום:", tot.act90);
    for (const r of out) console.log([r.f, r.m30 + " חברים / " + r.n30 + " פעולות (30)", r.m90 + " / " + r.n90 + " (90)", "אחרון " + (r.last || "-")].join(" | "));
  }).catch((e) => { console.error("שגיאה:", e.message); process.exit(1); });
}
