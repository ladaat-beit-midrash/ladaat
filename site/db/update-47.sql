-- לדעת · update 47: deleting one's own content under rules, private polls, several types on one discussion
--   • delete_own_post(p): a member deletes their message completely until someone else answers it; after that it stays as ההודעה נמחקה (the discussion keeps its order);
--   • delete_own_thread(t) and delete_own_space(s): a member deletes a discussion, or a private forum, they opened only while nobody else has written in it (the management's removed list still holds them);
--   • polls are private: poll_votes can be read only by the member who voted. poll_tally / poll_vote give the site what it may show: how many voted, and the count
--     of each answer only to a member who voted in that poll. Nobody sees who voted for what, the management included;
--   • threads.flavors: a discussion may carry several types (שאלה, שיח פתוח, ...); threads.flavor stays as the first of them.
-- Safe to run twice. Undo: update-47-revert.sql
-- ============================================================================

-- 1. several types on one discussion ----------------------------------------
alter table public.threads add column if not exists flavors text[] not null default '{}';
alter table public.threads drop constraint if exists threads_flavors_ok;
alter table public.threads add constraint threads_flavors_ok check (flavors <@ array['question', 'idea', 'article', 'open']);
update public.threads set flavors = array[flavor] where flavor is not null and flavors = '{}';

-- 2. deleting one's own message ---------------------------------------------
-- Before anyone else has answered it, the message is deleted completely. After someone else has answered (or, for the opening message of a
-- discussion, after anyone else has written in it) it stays in its place as "ההודעה נמחקה", with nothing of its content, so the discussion keeps its order.
-- Returns 'removed' or 'marked'. A discussion left without any message by this is removed as well.
create or replace function public.delete_own_post(pid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare po posts; owner uuid; answered boolean; lead boolean; n int;
begin
  select * into po from posts where id = pid and not deleted;
  owner := coalesce(po.author, po.asked_by);
  if not found or auth.uid() is null or owner is distinct from auth.uid() then raise exception 'אפשר למחוק רק הודעה שכתבתם'; end if;
  lead := po.thread_id is not null and po.id = (select q.id from posts q where q.thread_id = po.thread_id order by q.created_at, q.id limit 1);
  answered := exists (select 1 from posts q where q.reply_to = po.id and not q.deleted and q.hidden_at is null
                        and q.author is distinct from owner and not (q.by_ai and q.asked_by = owner))
           or (lead and exists (select 1 from posts q where q.thread_id = po.thread_id and q.id <> po.id and not q.deleted
                        and q.author is distinct from owner and not (q.by_ai and q.asked_by = owner)));
  if answered then
    update posts set deleted = true, deleted_by = auth.uid(), text = '', sources = '[]'::jsonb, files = '[]'::jsonb, poll = null, quote = null, mentions = '{}', edited_at = null
      where id = pid;
    return 'marked';
  end if;
  delete from posts where id = pid;
  if po.thread_id is not null then
    select count(*) into n from posts q where q.thread_id = po.thread_id and not q.deleted;
    if n = 0 then update threads set deleted_at = now(), deleted_by = auth.uid() where id = po.thread_id and deleted_at is null; end if;
  end if;
  return 'removed';
end $$;
revoke all on function public.delete_own_post(uuid) from public, anon;
grant execute on function public.delete_own_post(uuid) to authenticated;
-- 3. deleting a discussion one opened ----------------------------------------
create or replace function public.delete_own_thread(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare th threads;
begin
  select * into th from threads where id = t and deleted_at is null;
  if not found or th.author is distinct from auth.uid() then raise exception 'אפשר למחוק רק שרשור שפתחתם'; end if;
  if exists (select 1 from posts p where p.thread_id = t and not p.deleted
               and p.author is distinct from th.author and not (p.by_ai and p.asked_by = th.author)) then
    raise exception 'אי אפשר למחוק שרשור שכבר כתבו בו';
  end if;
  update threads set deleted_at = now(), deleted_by = auth.uid() where id = t;
end $$;
revoke all on function public.delete_own_thread(uuid) from public, anon;
grant execute on function public.delete_own_thread(uuid) to authenticated;

-- 3b. deleting a private forum one opened, while nobody else has written in it
create or replace function public.delete_own_space(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sp spaces;
begin
  select * into sp from spaces where id = s and deleted_at is null;
  if not found or sp.owner is distinct from auth.uid() or sp.is_public or sp.fixed or sp.kind <> 'forum' then raise exception 'אפשר למחוק רק פורום פרטי שפתחתם'; end if;
  if exists (select 1 from posts p where p.space_id = s and not p.deleted and p.author is distinct from auth.uid() and not (p.by_ai and p.asked_by = auth.uid())) then
    raise exception 'אי אפשר למחוק פורום שכבר כתבו בו';
  end if;
  update spaces set deleted_at = now(), deleted_by = auth.uid() where id = s;
end $$;
revoke all on function public.delete_own_space(uuid) from public, anon;
grant execute on function public.delete_own_space(uuid) to authenticated;

-- 4. private polls ------------------------------------------------------------
drop policy if exists "see votes" on public.poll_votes;
drop policy if exists "see only my votes" on public.poll_votes;
create policy "see only my votes" on public.poll_votes for select using (member_id = auth.uid());

-- { voters: how many members voted, counts: per answer (only if the caller voted, else null) }, or null when the caller may not see the poll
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
revoke all on function public.poll_counts(uuid) from public, anon;
grant execute on function public.poll_counts(uuid) to authenticated;

create or replace function public.poll_tally() returns table (post_id uuid, tally jsonb)
language sql stable security definer set search_path = public as $$
  select x.id, x.t from (select p.id, public.poll_counts(p.id) as t from posts p
                          where p.poll is not null and not p.deleted and p.hidden_at is null and public.can_see_space(p.space_id)) x
  where x.t is not null;
$$;
revoke all on function public.poll_tally() from public, anon;
grant execute on function public.poll_tally() to authenticated;

create or replace function public.poll_vote(p uuid, opt int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or public.poll_counts(p) is null then raise exception 'ההצבעה לא זמינה'; end if;
  if opt is null then
    delete from poll_votes where post_id = p and member_id = auth.uid();
  else
    select jsonb_array_length((po.poll::jsonb)->'opts') into n from posts po where po.id = p;
    if opt < 0 or opt >= n then raise exception 'תשובה לא קיימת'; end if;
    insert into poll_votes (post_id, member_id, option_no) values (p, auth.uid(), opt)
      on conflict (post_id, member_id) do update set option_no = excluded.option_no;
  end if;
  return public.poll_counts(p);
end $$;
revoke all on function public.poll_vote(uuid, int) from public, anon;
grant execute on function public.poll_vote(uuid, int) to authenticated;

select 'עדכון 47 הותקן' as status;
