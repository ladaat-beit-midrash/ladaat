-- לדעת · ביטול update 111: the timings of update-99 (the light model every two hours; the strong model 10:00-12:50 every 10 minutes)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-guard-sweep', '15 6-20/2 * * *', $c$select public.guard_call('sweep')$c$);
    perform cron.schedule('ladaat-guard-night', '*/10 8-10 * * *', $c$select public.guard_call('night') where exists (
      select 1 from public.posts p left join public.guard_seen s on s.post_id = p.id where p.created_at > now() - interval '3 days' and s.reviewed_at is null and p.author is not null)$c$);
  end if;
end $$;
select 'עדכון 111 בוטל' as status;
