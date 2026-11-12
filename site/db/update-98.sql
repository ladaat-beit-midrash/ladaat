-- לדעת · update 98: הרוח הפוסט-מודרנית, תשעת הרעיונות שמשה אישר (12.11.2026)
--  1. margin_notes: הערה בשוליים, כמו רש״י ותוספות. הערה קצרה (עד 280 תווים) על משפט מסוים במאמר או בהודעה ארוכה.
--     רואה אותה רק מי שרואה את ההודעה עצמה (לפי ההרשאות של posts, כולל מקומות ״לנשואים בלבד״). חבר כותב בשמו בלבד,
--     ומוחק את שלו. ההנהלה יכולה למחוק כל הערה.
--  2. posts.mood: ״מחשבה בתהליך״: 'open' = ״עוד לא גמור אצלי״, 'unsure' = ״אני לא בטוח״.
--  3. posts.heart: ״איך זה נוגע בי״: שורה אישית אחת אחרי דבר תורה (עד 240 תווים).
--  4. threads.faces: ״שבעים פנים״: התשובות בדיון מוצגות זו לצד זו, בלי תשובה נבחרת.
--  5. threads.teiku: ״תיקו״: הדיון נחתם כשאלה פתוחה ({q, by, at}). רק פותח הדיון או ההנהלה.
--  6. thread_corpus(): לכל דיון שהחבר רשאי לראות: כותרת, תגיות, מקורות, קטע מהטקסט, מתי היה פעיל ובכמה הודעות.
--     בשביל ״מה זה מזכיר״ (דמיון לפי מקורות, תגיות ומילים, בדפדפן, בלי AI) ובשביל ״נדודים״ (דיון ישן באקראי).
--     רץ בהרשאות החבר עצמו (security invoker), ולכן מחזיר רק מה שהוא כבר רשאי לקרוא.
-- אפשר להריץ פעמיים. ביטול: update-98-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
create table if not exists public.margin_notes (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts(id) on delete cascade,
  author      uuid not null references public.profiles(id) on delete cascade,
  quote       text not null check (char_length(quote) between 2 and 600),
  text        text not null check (char_length(btrim(text)) between 1 and 280),
  created_at  timestamptz not null default now()
);
create index if not exists margin_notes_post on public.margin_notes (post_id);
alter table public.margin_notes enable row level security;
revoke all on public.margin_notes from anon;
grant select, insert, delete on public.margin_notes to authenticated;

drop policy if exists "margin notes: who sees the post" on public.margin_notes;
create policy "margin notes: who sees the post" on public.margin_notes for select to authenticated
  using (public.is_member() and exists (select 1 from public.posts p where p.id = post_id and not p.deleted));
drop policy if exists "margin notes: in my own name" on public.margin_notes;
create policy "margin notes: in my own name" on public.margin_notes for insert to authenticated
  with check (public.is_member() and author = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_id and not p.deleted and p.thread_id is not null));
drop policy if exists "margin notes: mine or the management" on public.margin_notes;
create policy "margin notes: mine or the management" on public.margin_notes for delete to authenticated
  using (author = auth.uid() or public.is_admin());

create or replace function public.margin_notes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from margin_notes where author = new.author and created_at > now() - interval '1 day') >= 60 then
    raise exception 'too many today' using errcode = '22023';
  end if;
  new.text := btrim(new.text); new.quote := btrim(new.quote);
  if new.created_at > now() + interval '5 minutes' or new.created_at < now() - interval '1 day' then new.created_at := now(); end if;
  return new;
end $$;
revoke all on function public.margin_notes_guard() from public, anon, authenticated;
drop trigger if exists margin_notes_guard on public.margin_notes;
create trigger margin_notes_guard before insert on public.margin_notes for each row execute function public.margin_notes_guard();

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'margin_notes') then
    alter publication supabase_realtime add table public.margin_notes;
  end if;
end $$;
alter table public.margin_notes replica identity full;

-- 2, 3 -----------------------------------------------------------------------------------------------------
alter table public.posts add column if not exists mood text;
alter table public.posts drop constraint if exists posts_mood_ok;
alter table public.posts add constraint posts_mood_ok check (mood is null or mood in ('open', 'unsure'));
alter table public.posts add column if not exists heart text;
alter table public.posts drop constraint if exists posts_heart_ok;
alter table public.posts add constraint posts_heart_ok check (heart is null or char_length(heart) <= 240);

-- 4, 5 -----------------------------------------------------------------------------------------------------
alter table public.threads add column if not exists faces boolean not null default false;
alter table public.threads add column if not exists teiku jsonb;
alter table public.threads drop constraint if exists threads_teiku_ok;
alter table public.threads add constraint threads_teiku_ok
  check (teiku is null or (jsonb_typeof(teiku) = 'object' and length(teiku::text) <= 800));

-- only the opener (or the management) seals or opens a teiku; the one who sealed it and when are the server's
create or replace function public.guard_teiku() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.teiku is distinct from old.teiku and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if not (old.author = auth.uid() or public.is_admin()) then
      new.teiku := old.teiku;
    elsif new.teiku is not null then
      new.teiku := jsonb_build_object('q', left(coalesce(new.teiku->>'q', ''), 400), 'by', auth.uid(), 'at', now());
    end if;
  end if;
  if new.faces is distinct from old.faces and current_user not in ('postgres', 'service_role', 'supabase_admin')
     and not (old.author = auth.uid() or public.is_admin()) then
    new.faces := old.faces;
  end if;
  return new;
end $$;
drop trigger if exists guard_teiku on public.threads;
create trigger guard_teiku before update of teiku, faces on public.threads for each row execute function public.guard_teiku();

-- 6 --------------------------------------------------------------------------------------------------------
create or replace function public.thread_corpus() returns table (
  id uuid, space_id uuid, title text, tags text[], refs text[], body text, created_at timestamptz, last_at timestamptz, n int)
language sql stable security invoker set search_path = public as $$
  select t.id, t.space_id, t.title, t.tags,
         coalesce((select array_agg(distinct s->>'ref') from posts p2, jsonb_array_elements(p2.sources) s
                    where p2.thread_id = t.id and not p2.deleted and p2.hidden_at is null and s->>'ref' is not null), '{}'),
         left(coalesce(t.abstract, '') || ' ' || coalesce((select string_agg(left(p3.text, 1200), ' ' order by p3.created_at)
                    from posts p3 where p3.thread_id = t.id and not p3.deleted and p3.hidden_at is null and not p3.by_ai), ''), 4000),
         t.created_at,
         coalesce((select max(p4.created_at) from posts p4 where p4.thread_id = t.id and not p4.deleted), t.created_at),
         (select count(*) from posts p5 where p5.thread_id = t.id and not p5.deleted and p5.hidden_at is null)::int
    from threads t
   where public.is_member() and t.deleted_at is null and t.kind <> 'inspiration'
   order by t.created_at desc
   limit 3000;
$$;
revoke all on function public.thread_corpus() from public, anon;
grant execute on function public.thread_corpus() to authenticated;

select 'עדכון 98 הותקן' as status;
