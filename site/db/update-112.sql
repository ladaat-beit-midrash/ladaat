-- לדעת · update 112: עוזר AI: קוד אתי around the clock (13.11.2026, Moshe)
-- The strong model reads every hour, all day and all night (at :20), up to three batches each time, and stops by itself when nothing
-- waits or when only its reserve is left (12 calls a day for the other tasks). The light model sorts every half hour (at :15 and :45).
-- Not on Shabbat and Yom Tov (guard_call checks is_quiet). The quota: with three keys from three projects the strong model has about 54
-- calls a day; less the reserve that is 42 calls, about 630 messages a day. The light model has about 1,350, and the sorting takes one
-- call per run at most (48 a day). Every call still passes the gate (update-110), so the real quota is never passed.
-- Undo: update-112-revert.sql (back to update-111: 08:20-22:20 and 08:15-22:45).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-guard-sweep', '15,45 * * * *', $c$select public.guard_call('sweep')$c$);
    perform cron.schedule('ladaat-guard-night', '20 * * * *', $c$select public.guard_call('night') where exists (
      select 1 from public.posts p left join public.guard_seen s on s.post_id = p.id where p.created_at > now() - interval '3 days' and s.reviewed_at is null and p.author is not null)$c$);
  end if;
end $$;
select 'עדכון 112 הותקן' as status;
