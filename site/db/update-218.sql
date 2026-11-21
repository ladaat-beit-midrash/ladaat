-- update-218 (Moshe 22.11.2026): "שאלות פתוחות", with the AI. A discussion that 5 different members wrote in, 2 of them in the last week,
-- is checked by the free Gemini once a day: did it reach a decision, or is the question still open? Only then it is marked "שאלה פתוחה".
-- Only discussions of the open forums: no closed forum, no private talk, no married-only place or tag, no closed tag, no circle.
-- A verdict is kept, and a discussion is checked again only when messages were added. Not on Shabbat and Yom Tov.
--   open_questions        the verdicts; a member reads the verdict of a discussion he can read (the reading rules of threads decide)
--   open_q_candidates()   the discussions due for a check, with their messages (the server only, with the vault key)
--   open_q_save()         the server keeps a verdict
--   open_q_call()         the daily run, from pg_cron, through the function "ai" (kind open_q)

create table if not exists public.open_questions (
  thread_id   uuid primary key references public.threads(id) on delete cascade,
  is_open     boolean not null,
  posts_seen  int not null default 0,        -- how many live messages the discussion had when it was checked
  why         text not null default '',      -- the model's short reason, for the management
  model       text,
  checked_at  timestamptz not null default now()
);
alter table public.open_questions enable row level security;
revoke all on public.open_questions from anon, authenticated;
grant select on public.open_questions to authenticated;
drop policy if exists "members read the verdict of a discussion they read" on public.open_questions;
create policy "members read the verdict of a discussion they read" on public.open_questions for select
  using (exists (select 1 from public.threads t where t.id = open_questions.thread_id));

-- the discussions due: the rule, in an open forum, and not checked since their last message
create or replace function public.open_q_candidates(key text, p_lim int default 12) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.guard_key_ok(key) then raise exception 'bad key' using errcode = '42501'; end if;
  with open_threads as (
    select t.id, t.title from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and sp.is_public and not sp.fixed and not coalesce(sp.married_only, false) and sp.circle is null and sp.deleted_at is null
      and t.deleted_at is null and t.kind = 'thread' and not t.pinned
      and not exists (select 1 from categories c where c.name = any(coalesce(t.tags, '{}')) and (c.restricted or c.married_only))
  ), stats as (
    select o.id, o.title,
      count(*) as n,
      count(distinct p.author) as writers,
      count(distinct p.author) filter (where p.created_at >= now() - interval '7 days') as recent,
      max(p.created_at) as last_at
    from open_threads o join posts p on p.thread_id = o.id
    where not p.deleted and not p.by_ai and p.author is not null
    group by o.id, o.title
  ), due as (
    select s.* from stats s left join open_questions q on q.thread_id = s.id
    where s.writers >= 5 and s.recent >= 2 and (q.thread_id is null or s.n > q.posts_seen)
    order by s.last_at desc limit greatest(1, least(coalesce(p_lim, 12), 40))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'n', d.n,
    'posts', (select jsonb_agg(x order by x->>'at') from (
      select jsonb_build_object('author', p.author, 'text', left(p.text, 700), 'at', p.created_at) x
      from posts p where p.thread_id = d.id and not p.deleted and not p.by_ai and p.author is not null
      order by p.created_at desc limit 40) z)) order by d.last_at desc), '[]') into r
  from due d;
  return r;
end $$;
revoke all on function public.open_q_candidates(text, int) from public, anon, authenticated;
grant execute on function public.open_q_candidates(text, int) to service_role;

create or replace function public.open_q_save(key text, p_thread uuid, p_open boolean, p_posts int, p_why text, p_model text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.guard_key_ok(key) then raise exception 'bad key' using errcode = '42501'; end if;
  insert into open_questions (thread_id, is_open, posts_seen, why, model, checked_at)
  values (p_thread, p_open, greatest(0, coalesce(p_posts, 0)), left(coalesce(p_why, ''), 300), left(p_model, 60), now())
  on conflict (thread_id) do update set is_open = excluded.is_open, posts_seen = excluded.posts_seen, why = excluded.why,
    model = excluded.model, checked_at = excluded.checked_at;
end $$;
revoke all on function public.open_q_save(text, uuid, boolean, int, text, text) from public, anon, authenticated;
grant execute on function public.open_q_save(text, uuid, boolean, int, text, text) to service_role;

-- the daily run; off with settings.ai.features.openq.on = false (or the whole AI off)
create or replace function public.open_q_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;   -- not on Shabbat and Yom Tov
  if coalesce((select value->'features'->'openq'->>'on' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('kind', 'open_q', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 5000);
end $$;
revoke all on function public.open_q_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- once a day at 19:00 Israel time (16:00/17:00 UTC, winter and summer)
    perform cron.schedule('ladaat-open-q', '0 16,17 * * *', $c$select public.open_q_call() where public.israel_hour() = 19$c$);
  end if;
end $$;
