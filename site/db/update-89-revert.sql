-- לדעת · ביטול update 89: חזרה למצב של update-88 (unread_counts של update-62, member_by_name של update-1, חלון רביעי-חמישי של update-77).
-- את פונקציית ai צריך להחזיר לגרסה הקודמת לפני ההרצה הזו (בלי השער היא חוזרת לבדיקה הישנה, ai_gemini_today).
drop function if exists public.ai_gemini_take(uuid, text, text, boolean, boolean, int, int, jsonb);
drop table if exists public.ai_gemini_calls;

create or replace function public.unread_counts() returns table (k text, n int)
language sql stable security invoker as $$
  select 't:' || p.thread_id, count(*)::int from public.posts p
    left join public.reads r on r.member_id = auth.uid() and r.key = 't:' || p.thread_id
  where p.thread_id is not null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.thread_id
  union all
  select 's:' || p.space_id, count(*)::int from public.posts p
    join public.spaces s on s.id = p.space_id and s.kind = 'chat'
    left join public.reads r on r.member_id = auth.uid() and r.key = 's:' || p.space_id
  where p.thread_id is null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.space_id
  union all
  select 'me', count(*)::int from public.posts p where p.author = auth.uid()
$$;
revoke execute on function public.unread_counts() from public, anon;
grant execute on function public.unread_counts() to authenticated;
drop index if exists public.posts_author_time;

drop function if exists public.member_by_name(text);
create or replace function public.member_by_name(member_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from profiles where name = btrim(regexp_replace(member_name, '\s+', ' ', 'g')) limit 1;
$$;
grant execute on function public.member_by_name(text) to anon, authenticated;
drop table if exists public.name_lookups;

create or replace function public.weekly_personal_window(at timestamptz default now(), out period date, out w_from timestamptz, out w_to timestamptz)
language sql stable set search_path = public as $$
  with d as (select (at at time zone 'Asia/Jerusalem')::date as today)
  select thu, ((thu - 1)::timestamp + time '07:00') at time zone 'Asia/Jerusalem', (thu::timestamp + time '16:00') at time zone 'Asia/Jerusalem'
  from (select today + ((4 - extract(dow from today)::int + 7) % 7) as thu from d) x;
$$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-week-prep', '*/2 * * * 3,4', $c$select public.mail_call('weekprep') where public.weekly_personal_pending()$c$);
  end if;
end $$;

select 'ביטול עדכון 89 הותקן' as status;
