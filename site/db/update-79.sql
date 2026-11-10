-- update-79: the bug helper no longer counts the notes the site keeps for the record as faults. Undo with update-79-revert.sql.
-- The live connection's outages ("[live connection] CHANNEL_ERROR", "reading every 30s instead") are handled by the page itself (it reads
-- by the beat, and once a minute in any case), and "[sign-in] by password" tells why a password was asked for. bug_scan made them
-- 'recurring' again and again and lit the badge in ניהול. They stay in client_errors, to be read when needed.
CREATE OR REPLACE FUNCTION public.bug_scan()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k int;
begin
  with g as (
    select public.bug_signature(message) as sig, 'browser' as source, count(*)::int as n, count(distinct member_id)::int as members,
      min(created_at) as first_seen, max(created_at) as last_seen,
      (array_agg(message order by created_at desc))[1] as sample, (array_agg(place order by created_at desc))[1] as place
    -- what the site writes down for the record, not as a fault (update-79): the live connection's outages and its fallback, which the page
    -- already handles, and why a password was asked for. They stay in client_errors to be read; they no longer light up the badge
    from client_errors
    where not (message like '[live connection]%' or message like '[sign-in]%' or message like '[info]%')
    group by 1
    union all
    select public.bug_signature('cron · ' || coalesce(j.jobname, d.jobid::text) || ' · ' || coalesce(d.return_message, '')), 'cron', count(*)::int, 0,
      min(d.start_time), max(d.start_time), (array_agg(d.return_message order by d.start_time desc))[1], coalesce(j.jobname, '')
    from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
    -- only a run that really failed: the scan itself is "running" while it looks, and was counted as a failure every morning
    where d.status = 'failed' and d.start_time > now() - interval '7 days'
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
end $function$;

-- the marks they already made leave the list waiting for the management (kept, marked as handled)
update public.bug_marks set status = 'resolved', resolved_at = now()
where source = 'browser' and status <> 'resolved' and (sample like '[live connection]%' or sample like '[sign-in]%' or sample like '[info]%');
