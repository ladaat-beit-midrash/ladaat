-- update-294 (משה 27.12.2026): עמוד בית המדרש הוא רשימת הדיונים, ולכל דיון שורה אחת שמסכמת במה הוא עוסק.
--   thread_gist    השורה של כל דיון (עוזר AI, Gemini החינמי) ומספר ההודעות שהיו בו אז. קריאה: רק מי שרואה את הדיון (המדיניות בודקת
--                  את threads בהרשאות הקורא). כתיבה: רק השרת (service_role).
--   gist_claim()   השרת בלבד: הדיונים שצריכים שורה, עם ההודעות שלהם. רק פורום פתוח: לא צ'אט, לא פרטי, לא לנשואים, לא תגית סגורה, לא חבורה.
--                  חדש: מ-3 הודעות. קיים: רק כשנוספו 5, או כשירדו. כל דיון נתפס לרבע שעה, כדי ששני חברים יחד לא יפעילו פעמיים.
--   gist_save()    השרת בלבד.
--   הודעה שנמחקה או הוסתרה: השורה של הדיון נמחקת (ונכתבת מחדש בפעם הבאה), כדי שלא יישאר בה מה שהוסר.
--   גם פורום סגור וקבוצה, בלי אישור (משה 27.12: ״אין צורך... תשלח את זה בלי שמות לגימיני״; נוסח ההבטחה באתר עודכן). ai_enabled של המקום נשמר.
--   דיון עם תגית סגורה: נכנס (משה 27.12, דרך המנהל); את השורה קורא רק מי שרואה את הדיון (RLS של threads).
--   מקום ותגית לנשואים: אף פעם.
-- בטוח להריץ שוב. ביטול: update-294-revert.sql.
-- privacy: gist_claim רץ רק ב-service_role; גם פורום סגור (החלטת משה 27.12), בלי שמות; לא לנשואים; תגית סגורה נכנסת (משה 27.12); השורה נקראת לפי ההרשאות של threads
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

create or replace function public.gist_claim(p_lim int default 4) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  with open_threads as (
    select t.id, t.title from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and not sp.fixed and not coalesce(sp.married_only, false) and sp.ai_enabled and sp.deleted_at is null
      and t.deleted_at is null
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and c.married_only)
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

-- cleanup of the first version (27.12.2026, before Moshe cancelled the consent in closed forums): its objects, where they were already run
drop trigger if exists gist_consent_join on public.space_members;
drop function if exists public.gist_consent_on_join();
drop function if exists public.gist_consent_state(uuid);
drop function if exists public.gist_consent_set(uuid, boolean);
drop function if exists private.gist_consented(uuid);
drop function if exists private.gist_member(uuid);
drop table if exists public.space_gist_consent;
