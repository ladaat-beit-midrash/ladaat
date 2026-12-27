-- update-294 (משה 27.12.2026): עמוד בית המדרש הוא רשימת הדיונים, ולכל דיון שורה אחת שמסכמת במה הוא עוסק.
--   thread_gist    השורה של כל דיון (עוזר AI, Gemini החינמי) ומספר ההודעות שהיו בו אז. קריאה: רק מי שרואה את הדיון (המדיניות בודקת
--                  את threads בהרשאות הקורא). כתיבה: רק השרת (service_role).
--   gist_claim()   השרת בלבד: הדיונים שצריכים שורה, עם ההודעות שלהם. רק פורום פתוח: לא צ'אט, לא פרטי, לא לנשואים, לא תגית סגורה, לא חבורה.
--                  חדש: מ-3 הודעות. קיים: רק כשנוספו 5, או כשירדו. כל דיון נתפס לרבע שעה, כדי ששני חברים יחד לא יפעילו פעמיים.
--   gist_save()    השרת בלבד.
--   הודעה שנמחקה או הוסתרה: השורה של הדיון נמחקת (ונכתבת מחדש בפעם הבאה), כדי שלא יישאר בה מה שהוסר.
--   פורום סגור וקבוצה (משה 27.12): רק אחרי שאחד מחבריו אישר (כמו update-291: ״תוכן ממרחב פרטי נשלח רק באישורך״), ו-ai_enabled של המקום.
--   space_gist_consent   מי אישר. בלי שום גישה ישירה: gist_consent_state / gist_consent_set, רק לחבר המקום. הצטרפות חבר מבטלת את האישורים
--                        (השורות שנכתבו נשארות ולא מתעדכנות). ביטול האישור האחרון מוחק את שורות המקום.
--   מקום לנשואים ותגית סגורה: אף פעם, גם באישור (כמו update-220).
-- בטוח להריץ שוב. ביטול: update-294-revert.sql.
-- privacy: gist_claim רץ רק ב-service_role; פורום סגור רק באישור חבר; לא לנשואים ולא תגית סגורה; השורה נקראת לפי ההרשאות של threads
-- privacy-test: site/tools/tests/privacy-leaks.js, gists()
-- privacy-review: המנהל, 27.12.2026: הקריאה של thread_gist יורשת את RLS של threads (מי שלא רואה את הדיון לא רואה את השורה); gist_claim ו-gist_save רק ב-service_role; פורום סגור רק באישור חבר בו; השמות לא יוצאים למודל. משה אישר: ״להעלות לחי״.
create table if not exists public.thread_gist (
  thread_id  uuid primary key references public.threads(id) on delete cascade,
  line       text,
  n_posts    int not null default 0,
  model      text,
  claimed_at timestamptz,
  at         timestamptz not null default now()
);
alter table public.thread_gist enable row level security;
revoke all on public.thread_gist from public, anon, authenticated;
grant select (thread_id, line, at) on public.thread_gist to authenticated;
grant select, insert, update, delete on public.thread_gist to service_role;
drop policy if exists thread_gist_read on public.thread_gist;
create policy thread_gist_read on public.thread_gist for select to authenticated
  using (exists (select 1 from public.threads t where t.id = thread_gist.thread_id));
drop trigger if exists a_guard_read_only on public.thread_gist;
create trigger a_guard_read_only before insert or update or delete on public.thread_gist for each statement execute function public.guard_read_only();

create table if not exists public.space_gist_consent (
  space_id  uuid not null references public.spaces(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  at        timestamptz not null default now(),
  primary key (space_id, member_id)
);
alter table public.space_gist_consent enable row level security;
revoke all on public.space_gist_consent from public, anon, authenticated;
grant select, insert, update, delete on public.space_gist_consent to service_role;
drop trigger if exists a_guard_read_only on public.space_gist_consent;
create trigger a_guard_read_only before insert or update or delete on public.space_gist_consent for each statement execute function public.guard_read_only();

-- a member of this closed forum (or group forum), signed in and not removed; never a married-only place, nor one with the assistant off
create or replace function private.gist_member(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from spaces s join space_members m on m.space_id = s.id
    where s.id = p_space and s.kind = 'forum' and (not s.is_public or s.circle is not null) and not coalesce(s.married_only, false) and not s.fixed
      and s.ai_enabled and s.deleted_at is null and m.member_id = auth.uid());
$$;
revoke all on function private.gist_member(uuid) from public, anon, authenticated;

-- an approval counts only while the one who gave it is still in the forum, not removed and not open for viewing only
create or replace function private.gist_consented(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_gist_consent c
    join space_members m on m.space_id = c.space_id and m.member_id = c.member_id
    join profiles p on p.id = c.member_id and p.removed_at is null and not p.read_only
    where c.space_id = p_space);
$$;
revoke all on function private.gist_consented(uuid) from public, anon, authenticated;

create or replace function public.gist_consent_state(p_space uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when private.gist_member(p_space) then
    jsonb_build_object('can', true, 'active', private.gist_consented(p_space),
      'mine', exists (select 1 from space_gist_consent c where c.space_id = p_space and c.member_id = auth.uid()))
  else jsonb_build_object('can', false, 'active', false, 'mine', false) end;
$$;

create or replace function public.gist_consent_set(p_space uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not private.gist_member(p_space) then raise exception 'not a member' using errcode = '42501'; end if;
  if p_on then
    insert into space_gist_consent (space_id, member_id) values (p_space, auth.uid()) on conflict do nothing;
  else
    delete from space_gist_consent where space_id = p_space and member_id = auth.uid();
    if not private.gist_consented(p_space) then
      delete from thread_gist g using threads t where t.id = g.thread_id and t.space_id = p_space;
    end if;
  end if;
  return public.gist_consent_state(p_space);
end $$;
revoke all on function public.gist_consent_state(uuid), public.gist_consent_set(uuid, boolean) from public, anon;
grant execute on function public.gist_consent_state(uuid), public.gist_consent_set(uuid, boolean) to authenticated;

create or replace function public.gist_consent_on_join() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from space_gist_consent where space_id = new.space_id;
  return null;
end $$;
revoke all on function public.gist_consent_on_join() from public, anon, authenticated;
drop trigger if exists gist_consent_join on public.space_members;
create trigger gist_consent_join after insert on public.space_members for each row execute function public.gist_consent_on_join();

create or replace function public.gist_claim(p_lim int default 4) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  with open_threads as (
    select t.id, t.title from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and not sp.fixed and not coalesce(sp.married_only, false) and sp.ai_enabled and sp.deleted_at is null
      and ((sp.is_public and sp.circle is null) or private.gist_consented(sp.id))
      and t.deleted_at is null
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and (c.restricted or c.married_only))
  ), stats as (
    select o.id, o.title, count(*) as n, max(p.created_at) as last_at
    from open_threads o join posts p on p.thread_id = o.id
    where not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null
    group by o.id, o.title
  ), due as (
    select s.* from stats s left join thread_gist g on g.thread_id = s.id
    where (g.claimed_at is null or g.claimed_at < now() - interval '15 minutes')
      and ((g.line is null and s.n >= 3) or (g.line is not null and (s.n >= g.n_posts + 5 or s.n < g.n_posts)))
    order by s.last_at desc limit greatest(1, least(coalesce(p_lim, 4), 8))
  ), claimed as (
    insert into thread_gist (thread_id, claimed_at) select id, now() from due
    on conflict (thread_id) do update set claimed_at = now()
    returning thread_id
  )
  -- the opening message and the latest 14
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'n', d.n,
    'posts', (select jsonb_agg(jsonb_build_object('author', z.author, 'text', left(z.text, 700)) order by z.created_at) from (
      select p.author, p.text, p.created_at, row_number() over (order by p.created_at) as first_n, row_number() over (order by p.created_at desc) as last_n
      from posts p where p.thread_id = d.id and not p.deleted and p.hidden_at is null and not p.by_ai and p.author is not null) z
      where z.first_n = 1 or z.last_n <= 14)) order by d.last_at desc), '[]') into r
  from due d join claimed c on c.thread_id = d.id;
  return r;
end $$;
revoke all on function public.gist_claim(int) from public, anon, authenticated;
grant execute on function public.gist_claim(int) to service_role;

create or replace function public.gist_save(p_thread uuid, p_line text, p_posts int, p_model text) returns void
language sql security definer set search_path = public as $$
  update thread_gist set line = left(p_line, 160), n_posts = greatest(0, coalesce(p_posts, 0)), model = left(p_model, 60), claimed_at = null, at = now()
  where thread_id = p_thread;
$$;
revoke all on function public.gist_save(uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.gist_save(uuid, text, int, text) to service_role;

create or replace function public.gist_drop_on_removal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is not null and ((new.deleted and not old.deleted) or (new.hidden_at is not null and old.hidden_at is null)) then
    delete from thread_gist where thread_id = new.thread_id;
  end if;
  return null;
end $$;
revoke all on function public.gist_drop_on_removal() from public, anon, authenticated;
drop trigger if exists gist_drop_on_removal on public.posts;
create trigger gist_drop_on_removal after update on public.posts for each row execute function public.gist_drop_on_removal();

select 'עדכון 294 הותקן: שורת סיכום לדיון' as status;
