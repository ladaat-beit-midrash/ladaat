-- לדעת · undo of update 48
-- the tag
do $$ begin
  if exists (select 1 from public.categories where name = 'שירה וסיפור') then
    delete from public.categories where name = 'שירה וסיפור';
    update public.categories set sort = sort - 1 where sort > 8;
  end if;
end $$;
-- chat read marks
drop policy if exists "chat partners see reads" on public.reads;
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reads') then
    alter publication supabase_realtime drop table public.reads;
  end if;
end $$;
-- reactions on one's own message are allowed again
drop policy if exists "no reaction on own post" on public.reactions;
-- polls as in update 47 (everyone who voted is counted)
create or replace function public.poll_counts(pid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'voters', (select count(*)::int from poll_votes v where v.post_id = p.id),
    'counts', case when exists (select 1 from poll_votes m where m.post_id = p.id and m.member_id = auth.uid())
      then (select jsonb_agg(coalesce(c.n, 0) order by g.i)
              from generate_series(0, greatest(jsonb_array_length((p.poll::jsonb)->'opts') - 1, 0)) g(i)
              left join (select option_no, count(*)::int n from poll_votes where post_id = p.id group by option_no) c on c.option_no = g.i)
      end)
  from posts p
  where p.id = pid and p.poll is not null and not p.deleted and p.hidden_at is null and public.can_see_space(p.space_id)
    and (p.thread_id is null or (not public.thread_hidden(p.thread_id) and public.thread_open_to(p.thread_id, auth.uid())));
$$;
select 'update 48 reverted' as status;
