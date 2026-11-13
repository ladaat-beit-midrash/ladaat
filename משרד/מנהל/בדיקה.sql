-- manager's periodic site check: member contacts, AI ideas, approved AI advice, bug groups seen in the last 3 hours
select 'contact' k, c.type, to_char(c.created_at at time zone 'Asia/Jerusalem','MM-DD HH24:MI') t, left(c.subject||' | '||c.text,300) txt, p.name
  from public.contacts c left join public.profiles p on p.id=c.created_by
  where c.status='new' and c.created_by <> '50d832e4-4cbe-47dd-9482-544e40d8c7e4'
union all select 'idea', '', to_char(created_at at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), left(text,300), '' from public.ai_ideas where sent_at is null
union all select 'advice', kind, to_char(created_at at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), left(title||' :: '||why,300), '' from public.ai_advice where status='approved'
union all select 'bug', status, last_seen_il, left(sample,200), members::text from public.bug_report
  where status='open' and last_seen_il >= to_char((now() - interval '3 hours') at time zone 'Asia/Jerusalem','YYYY-MM-DD HH24:MI')
-- limits and health (resilience, 11.11): a row only when something is over its line
-- the database: the free plan holds 500MB; a warning from 350MB
union all select 'limit', 'db', to_char(now() at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), 'מסד הנתונים ' || pg_size_pretty(pg_database_size(current_database())) || ' מתוך 500MB', ''
  where pg_database_size(current_database()) > 350 * 1024 * 1024
-- the files: the free plan holds 1GB; a warning from 700MB
union all select 'limit', 'files', to_char(now() at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), 'קבצים ' || pg_size_pretty(sum(coalesce((metadata->>'size')::bigint, 0))) || ' מתוך 1GB', ''
  from storage.objects having sum(coalesce((metadata->>'size')::bigint, 0)) > 700 * 1024 * 1024
-- a scheduled job that failed in the last day
union all select 'cron', 'failed', to_char(max(d.start_time) at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), coalesce(j.jobname, d.jobid::text) || ': ' || left(max(d.return_message), 200), count(*)::text
  from cron.job_run_details d left join cron.job j on j.jobid = d.jobid
  where d.status = 'failed' and d.start_time > now() - interval '1 day' group by j.jobname, d.jobid
-- a job that runs every day or more often, and did not run for two days (pg_cron stopped, or the job broke)
union all select 'cron', 'silent', coalesce(to_char(max(d.start_time) at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), '-'), j.jobname || ' (' || j.schedule || ') לא רץ יומיים', ''
  from cron.job j left join cron.job_run_details d on d.jobid = j.jobid
  where j.active and j.schedule ~ '^S+ S+ * * *$' group by j.jobid, j.jobname, j.schedule
  having coalesce(max(d.start_time), '-infinity') < now() - interval '2 days'
-- mail that failed to go out in the last day (the mail function writes "[mail] ..." rows, update-80)
union all select 'mail', 'failed', to_char(max(created_at) at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), count(*) || ' שליחות שנכשלו: ' || left(max(place), 200), ''
  from public.client_errors where message like '[mail]%' and created_at > now() - interval '1 day' having count(*) > 0
-- many browser errors in the last day: something broke for many
union all select 'errors', 'day', to_char(now() at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), count(*) || ' תקלות בדפדפנים ביממה האחרונה, מ-' || count(distinct member_id) || ' חברים', ''
  from public.client_errors where created_at > now() - interval '1 day'
    and not (message like '[live connection]%' or message like '[sign-in]%' or message like '[info]%') having count(*) > 50
-- a member said an Otzaria link opened the wrong place: rebuild the catalog (node site\tools\otzaria\auto-update.mjs --force)
union all select 'otzaria', 'mismatch', to_char(max(created_at) at time zone 'Asia/Jerusalem','MM-DD HH24:MI'), count(*) || ' דיווחים: ' || left(string_agg(distinct message, ' | '), 200), ''
  from public.client_errors where created_at > now() - interval '3 hours' and message like '[otzaria] mismatch%' having count(*) > 0
-- Gemini's free quota (update-89, update-108; Moshe 13.11: to know in time, and add keys): a row per model when today's calls pass 80% of
-- its day, or when calls were refused today for the quota (not a member's own cap); and one for the site's whole day. Google's day starts
-- at midnight in California; the row says when it renews in Israel time. The model's day is the gate's own number (ai/index.ts MODEL_LIMITS,
-- or settings.ai.modelLimits), less the gate's 10% margin
union all select 'limit', 'gemini', to_char(now() at time zone 'Asia/Jerusalem','MM-DD HH24:MI'),
  'Gemini ' || g.model || ': ' || g.used || ' מתוך ' || g.cap || ' קריאות היום (' || round(100.0 * g.used / g.cap) || '%)'
    || case when g.refused > 0 then ', ' || g.refused || ' קריאות נדחו בגלל המכסה' else '' end
    || '. מתחדש ב-' || to_char((g.d + interval '1 day') at time zone 'Asia/Jerusalem', 'HH24:MI'), ''
  from (select x.model, x.used, x.refused, x.d,
          greatest(1, floor(0.9 * coalesce((select (value->'modelLimits'->x.model->>'rpd')::numeric from public.settings where key = 'ai'),
            case x.model when 'gemini-3.5-flash-lite' then 500 else 20 end)))::int as cap
        from (select z.model, count(*) filter (where z.src = 'c') as used, count(*) filter (where z.src = 'r') as refused, max(z.d) as d
              from (select model, 'c' as src, dd.d from public.ai_gemini_calls, (select date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles' as d) dd where at >= dd.d
                    union all select model, 'r', dd.d from public.ai_gemini_refused, (select date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles' as d) dd where at >= dd.d and why <> 'member') z
              group by z.model) x) g
  where g.used >= 0.8 * g.cap or g.refused > 0
union all select 'limit', 'gemini', to_char(now() at time zone 'Asia/Jerusalem','MM-DD HH24:MI'),
  'Gemini, כל האתר: ' || s.used || ' מתוך ' || s.cap || ' קריאות היום (' || round(100.0 * s.used / s.cap) || '%)', ''
  from (select count(*) as used, coalesce((select (value->'limits'->>'daily')::int from public.settings where key = 'ai'), 450) as cap
        from public.ai_gemini_calls where at >= date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles') s
  where s.used >= 0.8 * s.cap
order by 1,3 desc;
