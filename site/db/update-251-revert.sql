-- ביטול update-251: שתי הפונקציות חוזרות לנוסח של update-59, כפי שהן היו באתר הבדיקה ב-27.11.2026.

create or replace function public.married_blocked_thread(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select m from (
      select p.author as m from posts p where p.thread_id = t and p.author is not null
      union select p.asked_by from posts p where p.thread_id = t and p.asked_by is not null
      union select r.member_id from reactions r join posts p on p.id = r.post_id where p.thread_id = t
      union select v.member_id from poll_votes v join posts p on p.id = v.post_id where p.thread_id = t
      union select f.member_id from follows f where f.thread_id = t and f.following
    ) x where not public.married_ok(x.m));
$$;

create or replace function public.married_blocked_space(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_members m where m.space_id = s and not public.married_ok(m.member_id))
      or exists (select 1 from posts p where p.space_id = s and p.author is not null and not public.married_ok(p.author));
$$;
revoke all on function public.married_blocked_thread(uuid), public.married_blocked_space(uuid) from public, anon, authenticated;
