-- קריאה בלבד. דיונים פתוחים שפתח חבר, שיש בהם הודעה של עוזר AI שנחשבת ״מישהו אחר״ ב-delete_own_thread
-- (כלומר asked_by ריק או של חבר אחר). אם יוצאות שורות, אלה הדיונים שהחבר לא יכול למחוק.
select t.id as thread, t.created_at::date as day, t.title,
       p.id as post, p.created_at, coalesce(p.asked_by::text, 'ריק') as asked_by, (p.asked_by = t.author) as own
from threads t
join posts p on p.thread_id = t.id and not p.deleted and p.by_ai
where t.deleted_at is null and t.author is not null
  and (p.asked_by is null or p.asked_by <> t.author)
order by p.created_at desc
limit 30;
