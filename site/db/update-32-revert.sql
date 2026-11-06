-- undo update 32: the two functions go, and bug_scan is as update 30 made it
drop function if exists public.glance_stats();
drop function if exists public.network_structure();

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

select 'update 32 reverted' as status;
