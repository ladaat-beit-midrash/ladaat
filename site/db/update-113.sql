-- לדעת · update 113: עוזר AI: קוד אתי goes on at once until the backlog is read (13.11.2026, Moshe)
-- When a run of the strong model ends and messages still wait, the next run comes a few minutes later, not at the next four-hour slot,
-- and so on until nothing waits; then the four-hour rhythm of update-112 goes on. The run itself writes a mark (guard_state 'more') when it
-- leaves messages behind, and clears it when it read them all, or when the quota or the reserve stopped it (the quota is never passed:
-- a run stopped by it does not chain). A short job every 5 minutes starts the next run only while the mark is on.
-- Not on Shabbat and Yom Tov (guard_call). Undo: update-113-revert.sql.

create table if not exists public.guard_state (
  k  text primary key,
  at timestamptz not null default now()
);
alter table public.guard_state enable row level security;
revoke all on public.guard_state from public, anon, authenticated;

-- set or clear the mark; only with the key, so only the ai function
create or replace function public.guard_more(key text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.guard_key_ok(key) then raise exception 'bad key'; end if;
  if p_on then insert into guard_state (k, at) values ('more', now()) on conflict (k) do update set at = now();
  else delete from guard_state where k = 'more'; end if;
end $$;
revoke all on function public.guard_more(text, boolean) from public, anon, authenticated;
grant execute on function public.guard_more(text, boolean) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- the mark must be fresh (written in the last 6 hours), so a run that broke halfway can never leave the job calling forever
    perform cron.schedule('ladaat-guard-more', '*/5 * * * *', $c$select public.guard_call('night')
      where exists (select 1 from public.guard_state where k = 'more' and at > now() - interval '6 hours')$c$);
  end if;
end $$;

select 'עדכון 113 הותקן' as status;
