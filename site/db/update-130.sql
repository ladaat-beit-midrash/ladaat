-- לדעת · update 130: polls show who chose what, to whoever has voted (Moshe 15.11.2026: "בכל סקר, אחרי שהצבעת רואים מי בחר מה").
-- Before a member votes the site still shows only how many voted; once the member has voted, poll_counts adds 'who': per answer, the ids of
-- the members who chose it. Nothing about who may see a poll changes (the same can_see_space / thread checks as update 49).
-- Replaces poll_counts() of update 49; poll_tally and poll_vote call it, so both carry 'who'. Undo: update-130-revert.sql

create or replace function public.poll_counts(pid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'voters', (select count(*)::int from poll_votes v where v.post_id = p.id),
    'counts', case when exists (select 1 from poll_votes m where m.post_id = p.id and m.member_id = auth.uid())
      then (select jsonb_agg(coalesce(c.n, 0) order by g.i)
              from generate_series(0, greatest(jsonb_array_length((p.poll::jsonb)->'opts') - 1, 0)) g(i)
              left join (select option_no, count(*)::int n from poll_votes where post_id = p.id group by option_no) c on c.option_no = g.i)
      end,
    'who', case when exists (select 1 from poll_votes m where m.post_id = p.id and m.member_id = auth.uid())
      then (select jsonb_agg(coalesce(w.ids, '[]'::jsonb) order by g.i)
              from generate_series(0, greatest(jsonb_array_length((p.poll::jsonb)->'opts') - 1, 0)) g(i)
              left join (select option_no, jsonb_agg(member_id order by member_id) ids from poll_votes where post_id = p.id group by option_no) w on w.option_no = g.i)
      end)
  from posts p
  where p.id = pid and p.poll is not null and not p.deleted and p.hidden_at is null and public.can_see_space(p.space_id)
    and (p.thread_id is null or (not public.thread_hidden(p.thread_id) and public.thread_open_to(p.thread_id, auth.uid())));
$$;

select 'update 130 installed' as status;
