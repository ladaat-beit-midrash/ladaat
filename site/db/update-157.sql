-- update-157 (Moshe 19.11.2026): a welcome from the AI representative to a new member, once.
-- About three days after joining, once he has signed in at least once, the representative writes in the member's private "עוזר AI" chat
-- (made if he has none: a private chat whose only member is he): two warm lines, honest that it is an AI, and one discussion worth a look.
-- The text is written by site/functions/ai (kind "welcome"), which reads the open discussions only (digest_source: never a private place,
-- never married-only content or a closed tag). Not on Shabbat and Yom Tov (is_quiet), never for the test member or a management member,
-- and only for members who joined in the last 30 days, so the members who are here already are not welcomed now.
-- Safe to run again. Revert: update-157-revert.sql.

create table if not exists public.ai_welcome (
  member_id  uuid primary key references public.profiles(id) on delete cascade,
  space_id   uuid,
  post_id    uuid,
  at         timestamptz not null default now()
);
alter table public.ai_welcome enable row level security;   -- no policy: only the server reads and writes it
grant select, insert, update on public.ai_welcome to service_role;

-- who is due: joined 3 to 30 days ago, signed in at least once, not removed, not welcomed yet; with his "עוזר AI" chat when he has one
create or replace function public.welcome_due(key text, n int)
returns table (member_id uuid, name text, title text, bio text, learning_now text, space_id uuid)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if key is null or key is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then raise exception 'bad key'; end if;
  return query
  select p.id, p.name, coalesce(p.title, ''), left(coalesce(p.bio, '') || ' ' || coalesce(p.background, ''), 600), coalesce(p.learning_now, ''),
    (select sp.id from spaces sp
       where sp.kind = 'chat' and not sp.is_public and not sp.fixed and sp.deleted_at is null
         and exists (select 1 from space_members m where m.space_id = sp.id and m.member_id = p.id)
         and (select count(*) from space_members m where m.space_id = sp.id) = 1
       order by sp.created_at limit 1)
  from profiles p
  where p.joined_at <= now() - interval '3 days' and p.joined_at >= now() - interval '30 days'
    and p.removed_at is null and not p.is_admin
    and p.id <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'   -- Moshe's test member, "לדעת את השם"
    and p.email not like '%.invalid'
    and exists (select 1 from auth.users u where u.id = p.id and u.last_sign_in_at is not null)
    and not exists (select 1 from ai_welcome w where w.member_id = p.id)
  order by p.joined_at
  limit greatest(0, least(n, 5));
end $$;
revoke all on function public.welcome_due(text, int) from public, anon, authenticated;
grant execute on function public.welcome_due(text, int) to service_role;

-- the call, from the database: not on Shabbat and Yom Tov, only while the AI is on and someone is due
create or replace function public.welcome_call() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_quiet() then return; end if;
  if coalesce((select value->>'enabled' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if coalesce((select value->'features'->'welcome'->>'on' from settings where key = 'ai'), 'true') = 'false' then return; end if;
  if not exists (select 1 from profiles p where p.joined_at <= now() - interval '3 days' and p.joined_at >= now() - interval '30 days'
      and p.removed_at is null and not p.is_admin and not exists (select 1 from ai_welcome w where w.member_id = p.id)) then return; end if;
  perform net.http_post(
    url := 'https://jclvtrmxlqnuxopfcwyv.supabase.co/functions/v1/ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_8iCXm5PtCUu-TxK0nATbdQ_zjMdx5Jc'),
    body := jsonb_build_object('kind', 'welcome', 'key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key')),
    timeout_milliseconds := 5000);
end $$;
revoke all on function public.welcome_call() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- once an hour, 09:30 to 19:30 Israel time (winter; one hour earlier in summer)
    perform cron.schedule('ladaat-ai-welcome', '30 7-17 * * *', $c$select public.welcome_call()$c$);
  end if;
end $$;

select 'עדכון 157 הותקן' as status;
