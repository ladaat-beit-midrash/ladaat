-- לדעת · ביטול update 112: back to the timings of update-111 (the strong model 08:20-22:20 hourly, the light one 08:15-22:45 every half hour)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ladaat-guard-sweep', '15,45 6-20 * * *', $c$select public.guard_call('sweep')$c$);
    perform cron.schedule('ladaat-guard-night', '20 6-20 * * *', $c$select public.guard_call('night') where exists (
      select 1 from public.posts p left join public.guard_seen s on s.post_id = p.id where p.created_at > now() - interval '3 days' and s.reviewed_at is null and p.author is not null)$c$);
  end if;
end $$;
select 'עדכון 112 בוטל' as status;
