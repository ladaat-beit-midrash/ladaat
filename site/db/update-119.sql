-- לדעת · update 119: עיון ולב (13.11.2026, משה: "לחבר בין המוח ללב")
--  1. digest_source מחזירה גם את מזהה ההודעה (post_id) בסוף כל שורה. שאר העמודות והכללים לא השתנו: רק פורומים פתוחים,
--     בלי צ'אטים, בלי קבוצות, בלי תוכן לנשואים ובלי תגיות סגורות. מזהה ההודעה משמש את "עיון ולב" בסיכום השבועי והחודשי:
--     המודל מקבל הודעות ממוספרות, והשרת בודק שכל קישור שהוא מחזיר הוא הודעה אמיתית מהרשימה ושהציטוט באמת כתוב בה.
--  2. thread_vectors.side: לכל דיון צד אחד, 'mind' (עיון), 'heart' (לב) או 'both', בשביל "דיונים קרובים".
--     הצד נקבע פעם אחת: לפי סוג הכתיבה כשיש, ואחרת במודל הקל, דרך השער. זוג חוצה (עיון ולב) מקבל עדיפות קטנה, רק מעל סף הדמיון.
-- אפשר להריץ פעמיים. ביטול: update-119-revert.sql (מחזיר את digest_source הקודמת)

-- 1 --------------------------------------------------------------------------------------------------------
drop function if exists public.digest_source(timestamptz, timestamptz);
create function public.digest_source(p_from timestamptz, p_to timestamptz)
returns table (thread_id uuid, title text, forum text, general boolean, author text, by_ai boolean, at timestamptz, body text, post_id uuid)
language sql stable security definer set search_path = public as $$
  select th.id, th.title, coalesce(nullif(sp.name, ''), 'הפורום הכללי'), sp.slug = 'general',
         coalesce(pr.name, ''), po.by_ai, po.created_at, left(po.text, 1500), po.id
  from posts po
  join threads th on th.id = po.thread_id
  join spaces sp on sp.id = po.space_id
  left join profiles pr on pr.id = po.author
  where po.created_at >= p_from and po.created_at < p_to
    and sp.kind = 'forum' and sp.is_public and not sp.fixed and not sp.married_only and sp.circle is null and sp.deleted_at is null
    and th.deleted_at is null
    and not po.deleted and po.hidden_at is null
    and not public.tags_married(th.tags)
    and not exists (select 1 from categories c where c.restricted and c.name = any(th.tags))
    and length(trim(po.text)) > 0
  order by th.id, po.created_at;
$$;
revoke all on function public.digest_source(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.digest_source(timestamptz, timestamptz) to service_role;

-- 2 --------------------------------------------------------------------------------------------------------
alter table public.thread_vectors add column if not exists side text check (side is null or side in ('mind', 'heart', 'both'));
alter table public.thread_vectors add column if not exists side_from text;   -- 'flavor' or 'model'

select 'עדכון 119 הותקן' as status;
