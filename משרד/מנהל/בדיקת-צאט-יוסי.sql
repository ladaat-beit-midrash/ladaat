-- בדיקה לקריאה בלבד (נציג ה-AI, 24.11.2026): הצ'אט של יוסי עם עוזר AI (5188713f), מ-23.11 14:30 ומ-24.11 01:50. לא משנה דבר.
-- len: אורך הטקסט השמור, כדי לדעת אם החיתוך נשמר כך בשרת. edited: האם ההודעה נערכה אחרי שנכתבה.
select p.id, p.created_at, coalesce(pr.name, 'עוזר AI') as who, p.by_ai, p.asked_by is not null as asked, p.reply_to,
  length(p.text) as len, p.edited_at is not null as edited, left(p.text, 900) as text
from posts p left join profiles pr on pr.id = p.author
where p.space_id::text like '5188713f%'
  and (p.created_at between '2026-11-23 13:00+00' and '2026-11-23 14:30+00' or p.created_at > '2026-11-23 23:30+00')
order by p.created_at;
