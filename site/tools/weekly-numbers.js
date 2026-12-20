// לדעת · שלושת המספרים השבועיים (20.12.2026). קריאה בלבד מהמסד החי.
//   node site/tools/weekly-numbers.js [--json]
// שבוע 0 = 7 הימים האחרונים עד היום (שעון ישראל), שבוע 1 = ה-7 שלפניו, וכן הלאה עד שבוע 7.
// חברי בדיקה והחבר המוסתר לא נספרים. כתובת שנגמרת ב-.invalid היא חבר בדיקה.
const { sql } = require("./live-db.js");

const REAL = "(not p.hidden and coalesce(p.email,'') not ilike '%.invalid' and p.removed_at is null)";
const WEEKS = 8;
const QUERY = `
with real as (select id from public.profiles p where ${REAL}),
today as (select (now() at time zone 'Asia/Jerusalem')::date d),
act as (  -- כתבו או קראו: ימי חבר, קריאות, הודעות
  select member_id m, day d from public.member_days
  union all select member_id, (read_at at time zone 'Asia/Jerusalem')::date from public.reads
  union all select author, (created_at at time zone 'Asia/Jerusalem')::date from public.posts where not deleted and not by_ai
),
a as (select ((select d from today) - act.d) / 7 w, count(distinct m) n from act join real on real.id = act.m
      where act.d > (select d from today) - ${WEEKS * 7} and act.d <= (select d from today) group by 1),
msg as (  -- הודעות במרחבים ציבוריים, בלי AI, בלי מחוק
  select ((select d from today) - (po.created_at at time zone 'Asia/Jerusalem')::date) / 7 w, count(*) n
  from public.posts po join public.spaces s on s.id = po.space_id and s.is_public and s.deleted_at is null
  join real on real.id = po.author
  where not po.deleted and not po.by_ai and po.hidden_at is null
    and (po.created_at at time zone 'Asia/Jerusalem')::date > (select d from today) - ${WEEKS * 7} group by 1),
th as (  -- דיונים ומאמרים פתוחים (מרחב ציבורי) שנפתחו לפני יותר מ-24 שעות
  select t.id, t.author, t.created_at, ((select d from today) - (t.created_at at time zone 'Asia/Jerusalem')::date) / 7 w
  from public.threads t join public.spaces s on s.id = t.space_id and s.is_public
  where t.deleted_at is null and t.kind in ('thread','article') and t.created_at < now() - interval '24 hours'
    and (t.created_at at time zone 'Asia/Jerusalem')::date > (select d from today) - ${WEEKS * 7}),
rp as (select th.w, th.id, exists (select 1 from public.posts po join real on real.id = po.author
        where po.thread_id = th.id and po.author is distinct from th.author and not po.deleted and not po.by_ai
          and po.created_at > th.created_at and po.created_at <= th.created_at + interval '24 hours') got from th)
select g w, coalesce(a.n,0)::int active, coalesce(msg.n,0)::int msgs,
  coalesce((select count(*) from rp where rp.w = g),0)::int threads,
  coalesce((select count(*) filter (where got) from rp where rp.w = g),0)::int answered
from generate_series(0, ${WEEKS - 1}) g left join a on a.w = g left join msg on msg.w = g order by g`;

async function numbers() {
  const rows = await sql(QUERY);
  return rows.map((r) => ({ ...r, pct: r.threads ? Math.round((100 * r.answered) / r.threads) : null }));
}
module.exports = { numbers, QUERY };

if (require.main === module) {
  numbers().then((rows) => {
    if (process.argv.includes("--json")) return console.log(JSON.stringify(rows));
    const fmt = (v) => (v === null ? "-" : v);
    console.log("שבוע | חברים פעילים | הודעות בבית המדרש הפתוח | דיונים (ענו בתוך 24 ש׳)");
    for (const r of rows) console.log((r.w === 0 ? "0 (אחרון)" : r.w) + " | " + r.active + " | " + r.msgs + " | " + fmt(r.pct) + (r.pct === null ? "" : "% (" + r.answered + "/" + r.threads + ")"));
  }).catch((e) => { console.error("שגיאה:", e.message); process.exit(1); });
}
