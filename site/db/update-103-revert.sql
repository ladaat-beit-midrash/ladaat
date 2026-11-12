-- לדעת · update 103, revert: unread_counts as update-89 wrote it (security invoker, per-row rules)
create or replace function public.unread_counts() returns table (k text, n int)
language sql stable security invoker as $$
  select 't:' || p.thread_id, count(*)::int from public.posts p
    left join public.reads r on r.member_id = auth.uid() and r.key = 't:' || p.thread_id
  where p.created_at > now() - interval '90 days'
    and p.thread_id is not null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.thread_id
  union all
  select 's:' || p.space_id, count(*)::int from public.posts p
    join public.spaces s on s.id = p.space_id and s.kind = 'chat'
    left join public.reads r on r.member_id = auth.uid() and r.key = 's:' || p.space_id
  where p.created_at > now() - interval '90 days'
    and p.thread_id is null and p.author is distinct from auth.uid() and p.created_at > coalesce(r.read_at, '-infinity')
  group by p.space_id
  union all
  select 'me', count(*)::int from (select 1 from public.posts p where p.author = auth.uid() limit 100) x
$$;
revoke execute on function public.unread_counts() from public, anon;
grant execute on function public.unread_counts() to authenticated;
