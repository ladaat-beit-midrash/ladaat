-- לדעת · update 112: עוזר AI: קוד אתי around the clock, not too often (13.11.2026, Moshe: "לא כל כך הרבה")
-- The strong model reads every four hours, all day and all night: 02:20, 06:20, 10:20, 14:20, 18:20 and 22:20 Israel time (winter; one
-- hour later in summer), and once more a quarter of an hour later (:35) when messages still wait, so what piled up in four hours is read:
-- up to 3 batches of 15 each time, 90 messages in each slot, 540 a day. It stops by itself when nothing waits or when only its reserve is
-- left (12 calls a day for the other tasks). The light model sorts once an hour (at :15), up to 40 messages each time.
-- Not on Shabbat and Yom Tov (guard_call checks is_quiet). The quota: with three keys from three projects the strong model has about 54
-- calls a day; less the reserve that is 42 calls, about 630 messages a day. The light model has about 1,350, and the sorting takes one
-- call an hour at most (24 a day). Every call still passes the gate (update-110), so the real quota is never passed.
-- Undo: update-112-revert.sql (back to update-111: 08:20-22:20 and 08:15-22:45).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-guard-sweep', '15 * * * *', $c$select public.guard_call('sweep')$c$);
    perform cron.schedule('ladaat-guard-night', '20,35 0,4,8,12,16,20 * * *', $c$select public.guard_call('night') where exists (
      select 1 from public.posts p left join public.guard_seen s on s.post_id = p.id where p.created_at > now() - interval '3 days' and s.reviewed_at is null and p.author is not null)$c$);
  end if;
end $$;
select 'עדכון 112 הותקן' as status;
