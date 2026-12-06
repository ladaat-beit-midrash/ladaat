-- קריאה בלבד (נציג ה-AI, 25.11.2026): כל התוכן לזיקוק הנחיות הרוח, בלי שום מזהה של חבר. לא משנה דבר.
-- כולל: מקומות פתוחים, פורומים פרטיים, קבוצות (צ'אט של 3 ומעלה, או חבורה) ותוכן לנשואים.
-- לא כולל: שיחות אחד על אחד, הצ'אט של חבר עם עוזר AI, הודעות שנמחקו או הוסתרו, והודעות של עוזר AI.
-- לשמור את התוצאה ב-משרד\זמני\רוח\ (המסמך שנכתב ממנה נשאר במשרד בלבד).
with m as (select space_id, count(*) n from space_members group by space_id),
closed as (select name from categories where married_only)
select
  case
    when s.married_only or exists (select 1 from closed c where c.name = any(t.tags)) then 'לנשואים'
    when s.is_public then 'פתוח'
    when s.kind = 'forum' then 'פורום פרטי'
    else 'קבוצה'
  end as place_kind,
  coalesce(t.title, '') as thread_title,
  p.created_at::date as day,
  p.text
from posts p
join spaces s on s.id = p.space_id
left join threads t on t.id = p.thread_id
left join m on m.space_id = s.id
where not coalesce(p.deleted, false) and p.hidden_at is null and not p.by_ai and s.deleted_at is null
  and length(p.text) >= 25
  and not (s.kind = 'chat' and not s.is_public and not s.fixed and s.circle is null and coalesce(m.n, 0) <= 2)
order by place_kind, p.created_at;
