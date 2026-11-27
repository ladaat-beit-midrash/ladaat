-- update-255 (Moshe 27.11.2026): "שאלה שלא נענתה". A question in a forum that nobody answered for two days gets a first answer from
-- עוזר AI, with sources it read (Sefaria, through the function "sources"), worded as one who opens a discussion, not as one who closes it.
-- Only the open forums; a private forum only when עוזר AI already writes in it. Never: the inner circle's place, a married-only place or tag,
-- a closed tag, a circle, a pinned or deleted discussion. Not on Shabbat and Yom Tov. Once for each question, even when no answer was written.
--   ai_unanswered                 what was done with each question (the server only; no member reads it)
--   ai_unanswered_candidates()    the questions due, with their opening message (the server only, with the vault key)
--   ai_unanswered_mark()          the server claims a question before it writes, and says what came of it
--   ai_unanswered_call()          the daily run, from pg_cron, through the function "ai" (kind unanswered)
-- privacy: no member reads what these functions return (service_role only, with the vault key). A question is chosen only where every reader
--   may see it: an open forum (is_public, not married-only, not a circle, no closed or married tag), or a private forum where עוזר AI already
--   writes; the answer is written in that same discussion. Checked by privacy-leaks.js, unanswered()
-- Off with settings.ai.features.unanswered.on = false (or the whole AI off). Revert: update-255-revert.sql
-- privacy-review: אבטחה ופרטיות, 27.11

create table if not exists public.ai_unanswered (
  thread_id   uuid primary key references public.threads(id) on delete cascade,
  status      text not null check (status in ('claimed', 'answered', 'no_source', 'failed')),
  post_id     uuid references public.posts(id) on delete set null,
  at          timestamptz not null default now()
);
alter table public.ai_unanswered enable row level security;
revoke all on public.ai_unanswered from anon, authenticated;

-- the questions due: opened 2 to 14 days ago, and nobody (no member and no עוזר AI) wrote in them since
create or replace function public.ai_unanswered_candidates(key text, p_lim int default 6) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.guard_key_ok(key) then raise exception 'bad key' using errcode = '42501'; end if;
  with th as (
    select t.id, t.title, t.author, t.space_id, sp.name as space_name, sp.is_public,
      (select p.id from posts p where p.thread_id = t.id and not p.deleted order by p.created_at limit 1) as first_id
    from threads t join spaces sp on sp.id = t.space_id
    where sp.kind = 'forum' and sp.deleted_at is null and not sp.fixed and not coalesce(sp.married_only, false) and sp.circle is null
      and t.deleted_at is null and t.kind = 'thread' and not t.pinned
      and not public.tags_married(t.tags)
      and not exists (select 1 from categories c where c.restricted and c.name = any(coalesce(t.tags, '{}')))
      -- a private forum: only where עוזר AI already writes
      and (sp.is_public or exists (select 1 from posts a where a.space_id = sp.id and a.by_ai and not a.deleted))
      and not exists (select 1 from ai_unanswered u where u.thread_id = t.id)
  ), due as (
    select th.*, p.text, p.created_at
    from th join posts p on p.id = th.first_id
    where p.author = th.author and not p.by_ai and p.hidden_at is null
      and p.created_at between now() - interval '14 days' and now() - interval '48 hours'
      -- a question: marked as one, or asked with a question mark
      and (exists (select 1 from threads t2 where t2.id = th.id and (t2.flavor = 'question' or 'question' = any(coalesce(t2.flavors, '{}'))))
           or position('?' in th.title || ' ' || coalesce(p.text, '')) > 0)
      -- nobody answered: no other message at all in the discussion
      and not exists (select 1 from posts o where o.thread_id = th.id and o.id <> p.id and not o.deleted)
    order by p.created_at
    limit greatest(1, least(coalesce(p_lim, 6), 20))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'author', d.author, 'space', d.space_id,
    'space_name', d.space_name, 'public', d.is_public, 'post', d.first_id, 'text', left(coalesce(d.text, ''), 3000),
    'name', (select pr.name from profiles pr where pr.id = d.author)) order by d.created_at), '[]') into r
  from due d;
  return r;
end $$;
revoke all on function public.ai_unanswered_candidates(text, int) from public, anon, authenticated;
grant execute on function public.ai_unanswered_candidates(text, int) to service_role;

-- 'claimed' is taken once (true only for the first claim); then the server says what came of it
create or replace function public.ai_unanswered_mark(key text, p_thread uuid, p_status text, p_post uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.guard_key_ok(key) then raise exception 'bad key' using errcode = '42501'; end if;
  if p_status = 'claimed' then
    insert into ai_unanswered (thread_id, status) values (p_thread, 'claimed') on conflict (thread_id) do nothing;
    return found;
  end if;
  update ai_unanswered set status = p_status, post_id = p_post, at = now() where thread_id = p_thread and status = 'claimed';
  return found;
end $$;
revoke all on function public.ai_unanswered_mark(text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.ai_unanswered_mark(text, uuid, text, uuid) to service_role;

create or replace function public.ai_unanswered_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;   -- not on Shabbat and Yom Tov
  if coalesce((select value->'features'->'unanswered'->>'on' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('kind', 'unanswered', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 5000);
end $$;
revoke all on function public.ai_unanswered_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- once a day at 13:00 Israel time (10:00/11:00 UTC, winter and summer)
    perform cron.schedule('ladaat-ai-unanswered', '0 10,11 * * *', $c$select public.ai_unanswered_call() where public.israel_hour() = 13$c$);
  end if;
end $$;
