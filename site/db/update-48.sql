-- ============================================================================
-- לדעת · update 48: a member's list of requests
--   1. polls: the poll's writer and the admins are left out of "who voted" and of the count of each answer (poll_counts, from update 47)
--   2. no marking one's own message with any reaction (a like, "בריונות", ...); the one such mark that exists is removed
--   3. chat read marks: a member sees the "read at" time of the other member in a private chat they share, and those rows arrive on the live connection
--   4. the new tag "שירה וסיפור", placed before the closed tag at the end of the list
--   Thread titles: only the writer or an admin may change one. This was already enforced (guard_thread, update-1.sql) and needs no change here.
-- Undo: update-48-revert.sql (the removed own-reaction row is not brought back)
-- Run order: this file first, then deploy the site (the page now listens to "reads" on the live connection).
-- ============================================================================

-- 1. polls ------------------------------------------------------------------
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

-- 2. no reaction on one's own message -----------------------------------------
drop policy if exists "no reaction on own post" on public.reactions;
create policy "no reaction on own post" on public.reactions as restrictive for insert
  with check (not exists (select 1 from public.posts p where p.id = post_id and p.author = member_id));
delete from public.reactions r using public.posts p where p.id = r.post_id and p.author = r.member_id;

-- 3. chat read marks ----------------------------------------------------------
-- the key of a chat is 's:<space id>'; a member sees the rows of the other members of a private chat they are in (nothing else of anyone's)
drop policy if exists "chat partners see reads" on public.reads;
create policy "chat partners see reads" on public.reads for select using (
  key like 's:%' and exists (
    select 1 from public.spaces sp
      join public.space_members mine on mine.space_id = sp.id and mine.member_id = auth.uid()
      join public.space_members theirs on theirs.space_id = sp.id and theirs.member_id = reads.member_id
     where sp.id::text = substr(reads.key, 3) and sp.kind = 'chat' and not sp.is_public and sp.deleted_at is null));
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reads') then
    alter publication supabase_realtime add table public.reads;
  end if;
end $$;

-- 4. the tag "שירה וסיפור" ----------------------------------------------------
do $$ begin
  if not exists (select 1 from public.categories where name = 'שירה וסיפור') then
    update public.categories set sort = sort + 1 where sort >= 8;
    insert into public.categories (name, sort) values ('שירה וסיפור', 8);
  end if;
end $$;

select 'update 48 installed' as status;
