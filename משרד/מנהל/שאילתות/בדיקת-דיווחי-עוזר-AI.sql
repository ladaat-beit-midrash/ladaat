-- בדיקה לקריאה בלבד (נציג ה-AI, 24.11.2026): הדיווחים של משה ויוסי על עוזר AI. לא משנה דבר.
-- 1. הצ'אט של משה עם עוזר AI (22ff0fbf): ההודעות של הלילה, מי כתב ומה
select 'משה' as part, p.id, p.created_at, coalesce(pr.name, 'עוזר AI') as who, p.by_ai, p.reply_to, left(p.text, 700) as text
from posts p left join profiles pr on pr.id = p.author
where p.space_id::text like '22ff0fbf%' and p.created_at > now() - interval '30 hours'
union all
-- 2. הדיון של יוסי (84a1eeb2): ההודעות סביב 714b6864 ו-66f4d8ab, מהשעה 15:30 ועד 16:30
select 'יוסי', p.id, p.created_at, coalesce(pr.name, 'עוזר AI'), p.by_ai, p.reply_to, left(p.text, 1500)
from posts p left join profiles pr on pr.id = p.author
where p.thread_id::text like '84a1eeb2%' and p.created_at > now() - interval '40 hours'
order by 1, 3;
