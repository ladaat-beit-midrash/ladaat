-- לדעת · update 101: ״דיונים קרובים״ לפי התוכן, ולא לפי תגית (משה, 12.11.2026)
--  1. thread_vectors: וקטור אחד לכל דיון (Gemini embedding, במכסה החינמית ודרך השער של update-89). רק השרת קורא וכותב.
--     הוא מחושב רק לדיונים במקומות הפתוחים לכל החברים: לא פורומים פרטיים, לא ״לנשואים בלבד״ ולא תגיות סגורות.
--     לכן דיון פרטי לעולם לא מתחבר לדיון אחר, ושום דבר פרטי לא נשלח ל-Gemini.
--  2. thread_links: זוג דיונים קרובים (a < b), הדמיון ביניהם, ומשפט קצר על הרעיון המשותף (4 עד 8 מילים, נכתב בידי AI).
--     חבר רואה זוג רק כשהוא רשאי לראות את שני הדיונים (לפי ההרשאות של threads).
--  3. related_threads(t): עד 3 דיונים קרובים לדיון אחד, רק זוג שיש לו שורה על הרעיון המשותף. זוג שה-AI לא מצא בו רעיון משותף
--     נשמר עם שורה ריקה: לא מוצג, ולא נשאל עליו שוב. רץ בהרשאות החבר עצמו.
--  4. related_call(): מפעיל את החישוב בשרת (פונקציית related), ו-pg_cron מריץ אותו כל שלוש שעות. לא בשבת ובחג,
--     ולא כשה-AI כבוי או כש-settings.ai.features.related.on = false.
-- אפשר להריץ פעמיים. ביטול: update-101-revert.sql

-- 1 --------------------------------------------------------------------------------------------------------
create table if not exists public.thread_vectors (
  thread_id  uuid primary key references public.threads(id) on delete cascade,
  vec        real[] not null,
  n_posts    int not null default 0,
  model      text,
  at         timestamptz not null default now()
);
alter table public.thread_vectors enable row level security;
revoke all on public.thread_vectors from public, anon, authenticated;

-- 2 --------------------------------------------------------------------------------------------------------
create table if not exists public.thread_links (
  a          uuid not null references public.threads(id) on delete cascade,
  b          uuid not null references public.threads(id) on delete cascade,
  score      real not null,
  note       text check (note is null or char_length(note) <= 120),
  note_at    timestamptz,
  at         timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists thread_links_b on public.thread_links (b);
alter table public.thread_links enable row level security;
revoke all on public.thread_links from public, anon, authenticated;
grant select on public.thread_links to authenticated;
drop policy if exists "a pair: only who sees both" on public.thread_links;
create policy "a pair: only who sees both" on public.thread_links for select to authenticated
  using (public.is_member()
    and exists (select 1 from public.threads t where t.id = a and t.deleted_at is null)
    and exists (select 1 from public.threads t where t.id = b and t.deleted_at is null));

-- 3 --------------------------------------------------------------------------------------------------------
create or replace function public.related_threads(t uuid) returns table (
  id uuid, space_id uuid, title text, score real, note text, created_at timestamptz, last_at timestamptz, n int)
language sql stable security invoker set search_path = public as $$
  with l as (
    select case when x.a = t then x.b else x.a end as other, x.score, x.note
      from thread_links x where (x.a = t or x.b = t) and coalesce(x.note, '') <> '')   -- only a pair with a line on its shared idea
  select th.id, th.space_id, th.title, l.score, l.note, th.created_at,
         coalesce((select max(p.created_at) from posts p where p.thread_id = th.id and not p.deleted), th.created_at),
         (select count(*) from posts p where p.thread_id = th.id and not p.deleted and p.hidden_at is null)::int
    from l join threads th on th.id = l.other
   where public.is_member() and th.deleted_at is null
   order by l.score desc
   limit 3;
$$;
revoke all on function public.related_threads(uuid) from public, anon;
grant execute on function public.related_threads(uuid) to authenticated;

-- 4 --------------------------------------------------------------------------------------------------------
create or replace function public.related_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;   -- not on Shabbat and Yom Tov
  if coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if coalesce((select value->'features'->'related'->>'on' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/related',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('kind', 'related_run', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 5000);
end $$;
revoke all on function public.related_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- every three hours, at 40 past (away from the watcher's runs at 15 past)
    perform cron.schedule('ladaat-related', '40 */3 * * *', $c$select public.related_call()$c$);
  end if;
end $$;

select 'עדכון 101 הותקן' as status;
