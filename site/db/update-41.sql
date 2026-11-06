-- ============================================================================
-- לדעת · update 41: a summary email to the management, on demand
--   mail_admin_report(key) gives each admin the numbers of the site: members, activity, requests, credits, AI, problems.
--   Numbers only, plus the titles of open discussions. Nothing from private spaces except counts.
--   Send it: select public.mail_call('report');
-- Undo: update-41-revert.sql
-- ============================================================================

create or replace function public.mail_admin_report(key text)
returns table (email text, name text, data jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare d jsonb; n int;
begin
  if key is null or key <> (select decrypted_secret from vault.decrypted_secrets where name = 'mail_hook_key') then
    raise exception 'bad key';
  end if;
  with lp as (
    select p.id, p.author, p.created_at, p.thread_id from posts p join spaces s on s.id = p.space_id and s.deleted_at is null
     left join threads t on t.id = p.thread_id
     where not p.deleted and p.hidden_at is null and not p.by_ai and (p.thread_id is null or t.deleted_at is null)
  )
  select jsonb_build_object(
    'members',     (select count(*) from profiles),
    'new_week',    (select count(*) from profiles where joined_at > now() - interval '7 days'),
    'active_week', (select count(distinct author) from lp where created_at > now() - interval '7 days'),
    'posts_week',  (select count(*) from lp where created_at > now() - interval '7 days'),
    'posts_month', (select count(*) from lp where created_at > now() - interval '30 days'),
    'posts_all',   (select count(*) from lp),
    'threads_week',(select count(*) from threads t join spaces s on s.id = t.space_id and s.deleted_at is null where t.deleted_at is null and t.created_at > now() - interval '7 days'),
    'likes_week',  (select count(*) from reactions r join lp on lp.id = r.post_id where lp.created_at > now() - interval '7 days'),
    'private',     (select count(*) from spaces where not is_public and deleted_at is null),
    'hot',         coalesce((select jsonb_agg(x) from (
                     select t.title, count(*) as n from lp join threads t on t.id = lp.thread_id join spaces s on s.id = t.space_id
                      where s.is_public and lp.created_at > now() - interval '7 days'
                        and not exists (select 1 from categories c where c.restricted and c.name = any(coalesce(t.tags, '{}'::text[])))
                      group by t.title order by n desc limit 3) x), '[]'::jsonb),
    'apps_wait',   (select count(*) from applications where status not in ('approved', 'declined', 'paused')),
    'inv_open',    (select count(*) from invitations where status = 'sent'),
    'inv_used',    (select count(*) from invitations where status = 'used'),
    'pool',        (select credits from credit_pool where id = 1),
    'balances',    (select coalesce(sum(balance), 0) from credit_balances),
    'bought',      (select count(*) from purchases),
    'bought_ils',  (select coalesce(sum(amount_ils), 0) from purchases),
    'ai_claude',   (select count(*) from ai_usage where coalesce(provider, 'claude') = 'claude' and created_at > now() - interval '30 days'),
    'ai_gemini',   (select count(*) from ai_usage where provider = 'gemini' and created_at > now() - interval '30 days'),
    'ai_usd',      (select round(coalesce(sum(cost_usd), 0)::numeric, 2) from ai_usage where created_at > now() - interval '30 days'),
    'bugs_open',   (select count(*) from bug_marks where status <> 'resolved'),
    'errors_week', (select count(*) from client_errors where created_at > now() - interval '7 days'),
    'bridged',     (select count(*) from mail_bridge where enabled),
    'mails_today', coalesce((select c.n from mail_count c where c.day = (now() at time zone 'Asia/Jerusalem')::date), 0)
  ) into d;
  select count(*) into n from profiles where is_admin;
  insert into mail_count (day, n) values ((now() at time zone 'Asia/Jerusalem')::date, n)
    on conflict (day) do update set n = mail_count.n + excluded.n;
  return query select p.email, p.name, d from profiles p where p.is_admin;
end $$;
revoke all on function public.mail_admin_report(text) from public, anon, authenticated;
grant execute on function public.mail_admin_report(text) to service_role;

select 'update 41 installed' as status;
