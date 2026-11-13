-- לדעת · update 111: עוזר AI: קוד אתי runs more often, now that the site holds three Gemini keys from three projects (13.11.2026, Moshe)
-- (checked: a file uploaded with each key is seen only by that key, so each key is its own project and its own free quota)
-- 1. The strong model reads every hour from 08:20 to 22:20 (Israel time, winter), up to three batches each time, and stops by itself when
--    nothing waits. It leaves its reserve of the strong model's day to the other tasks (now 12 calls, in the ai function).
-- 2. The light model sorts every half hour, at :15 and :45, from 08:15 to 22:45.
-- The weekly look and the site's own voice stay as they were. Nothing here can pass the quota: every call still takes its place in the
-- gate (update-110), on all keys together. Undo: update-111-revert.sql (back to the timings of update-99).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-guard-sweep', '15,45 6-20 * * *', $c$select public.guard_call('sweep')$c$);
    perform cron.schedule('ladaat-guard-night', '20 6-20 * * *', $c$select public.guard_call('night') where exists (
      select 1 from public.posts p left join public.guard_seen s on s.post_id = p.id where p.created_at > now() - interval '3 days' and s.reviewed_at is null and p.author is not null)$c$);
  end if;
end $$;
select 'עדכון 111 הותקן' as status;
