-- לדעת · undo of update 49: the poll's writer and the admins are left out of the count again (as in update 48)

create or replace function public.poll_counts(pid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'voters', (select count(*)::int from poll_votes v join profiles pr on pr.id = v.member_id
                where v.post_id = p.id and v.member_id is distinct from p.author and not pr.is_admin),
    'counts', case when exists (select 1 from poll_votes m where m.post_id = p.id and m.member_id = auth.uid())
      then (select jsonb_agg(coalesce(c.n, 0) order by g.i)
              from generate_series(0, greatest(jsonb_array_length((p.poll::jsonb)->'opts') - 1, 0)) g(i)
              left join (select v2.option_no, count(*)::int n from poll_votes v2 join profiles pr2 on pr2.id = v2.member_id
                          where v2.post_id = p.id and v2.member_id is distinct from p.author and not pr2.is_admin
                          group by v2.option_no) c on c.option_no = g.i)
      end)
  from posts p
  where p.id = pid and p.poll is not null and not p.deleted and p.hidden_at is null and public.can_see_space(p.space_id)
    and (p.thread_id is null or (not public.thread_hidden(p.thread_id) and public.thread_open_to(p.thread_id, auth.uid())));
$$;

select 'update 49 reverted' as status;
