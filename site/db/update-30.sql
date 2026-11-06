-- ============================================================================
-- לדעת · update 30: invited applicants are approved at once, and the bug helper ("עוזר באגים")
-- Moshe: "מי ששלחתי לו הזמנה לא צריך אישור ממני"; "עוזר לאיתור באגים, שיסרוק... באגים"
--   1. An application sent through a valid invitation is approved right after it is saved, as if the one who
--      invited had approved it: the applicant chooses a password and is in. The management log says so, and
--      the management gets a notification. Applications with recommenders still wait for the management.
--   2. bug_marks: the errors members' browsers met (client_errors) and failed scheduled jobs (cron), grouped
--      by their signature (numbers and ids taken out), with a count, first and last time, the page and a sample.
--      A daily scan (03:15 UTC) marks a group new, or recurring when it comes back after "סומן כטופל".
--      bug_report is a plain view of what is still open, for the daily review that fixes the code.
-- Undo: update-30-revert.sql
-- ============================================================================

-- 1 ------------------------------------------------------------------------
-- after the application is saved: link the invitation, and an invited one is approved at once
-- (not before saving: the rule "anyone applies" accepts only a pending application)
create or replace function public.link_application() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv invitations;
begin
  if new.invite_id is not null then
    update invitations set app_id = new.id where id = new.invite_id returning * into inv;
    if inv.id is not null and new.status = 'pending' then
      update applications set status = 'approved', decided_at = now(), decided_by = inv.invited_by where id = new.id;
      insert into admin_log (by_member, text) values (inv.invited_by, 'אושר אוטומטית (הזמנה): ' || new.name || ' · ' || new.email);
      insert into notifications (to_member, kind, text, target)
        select p.id, 'admin', new.name || ' הצטרף בהזמנה ואושר אוטומטית', '{"s":"__applications"}'::jsonb from profiles p where p.is_admin;
    end if;
  end if;
  return null;
end $$;

-- 2 ------------------------------------------------------------------------
-- the same error with other numbers or ids is the same bug
create or replace function public.bug_signature(m text) returns text
language sql immutable set search_path = public as $$
  select left(lower(regexp_replace(regexp_replace(regexp_replace(coalesce(m, ''),
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>', 'gi'), '[0-9]+', '<n>', 'g'), '\s+', ' ', 'g')), 200);
$$;

create table if not exists public.bug_marks (
  signature   text primary key,
  source      text not null default 'browser',       -- browser | cron
  sample      text not null default '',
  place       text not null default '',
  n           int not null default 0,                -- times seen (browser errors are kept 60 days)
  members     int not null default 0,                -- how many different members met it
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  status      text not null default 'new' check (status in ('new', 'recurring', 'open', 'resolved')),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id),
  checked_at  timestamptz
);
alter table public.bug_marks enable row level security;
revoke all on public.bug_marks from anon;
grant select, update on public.bug_marks to authenticated;
drop policy if exists "management reads bugs" on public.bug_marks;
create policy "management reads bugs" on public.bug_marks for select using (public.is_admin());
drop policy if exists "management marks bugs" on public.bug_marks;
create policy "management marks bugs" on public.bug_marks for update using (public.is_admin()) with check (public.is_admin());

-- the daily scan: brings every group up to date and decides new / recurring / open
create or replace function public.bug_scan() returns int
language plpgsql security definer set search_path = public as $$
declare k int;
begin
  with g as (
    select public.bug_signature(message) as sig, 'browser' as source, count(*)::int as n, count(distinct member_id)::int as members,
      min(created_at) as first_seen, max(created_at) as last_seen,
      (array_agg(message order by created_at desc))[1] as sample, (array_agg(place order by created_at desc))[1] as place
    from client_errors group by 1
    union all
    select public.bug_signature('cron · ' || coalesce(j.jobname, d.jobid::text) || ' · ' || coalesce(d.return_message, '')), 'cron', count(*)::int, 0,
      min(d.start_time), max(d.start_time), (array_agg(d.return_message order by d.start_time desc))[1], coalesce(j.jobname, '')
    from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
    where d.status <> 'succeeded' and d.start_time > now() - interval '7 days'
    group by 1, j.jobname, d.jobid
  )
  insert into bug_marks as b (signature, source, sample, place, n, members, first_seen, last_seen, status, checked_at)
    select sig, source, left(coalesce(sample, ''), 500), left(coalesce(place, ''), 200), n, members, first_seen, last_seen, 'new', now() from g
  on conflict (signature) do update set
    sample = excluded.sample, place = excluded.place, n = excluded.n, members = excluded.members, last_seen = excluded.last_seen, checked_at = now(),
    status = case when b.status = 'resolved' and excluded.last_seen > coalesce(b.resolved_at, b.last_seen) then 'recurring'
                  when b.status = 'new' and b.checked_at is not null then 'open' else b.status end;
  get diagnostics k = row_count;
  return k;
end $$;
revoke all on function public.bug_scan() from public, anon, authenticated;

-- what is still open, newest first: the plain list for the daily review
create or replace view public.bug_report with (security_invoker = true) as
  select status, source, n as times, members, to_char(last_seen at time zone 'Asia/Jerusalem', 'YYYY-MM-DD HH24:MI') as last_seen_il,
    to_char(first_seen at time zone 'Asia/Jerusalem', 'YYYY-MM-DD HH24:MI') as first_seen_il, place, sample, signature
  from public.bug_marks where status <> 'resolved' order by last_seen desc;
grant select on public.bug_report to authenticated;

-- every day at 03:15 UTC, and once now
do $$ begin
  if exists (select 1 from cron.job where jobname = 'ladaat-bug-scan') then perform cron.unschedule('ladaat-bug-scan'); end if;
  perform cron.schedule('ladaat-bug-scan', '15 3 * * *', 'select public.bug_scan()');
end $$;
select public.bug_scan() as groups_scanned;
