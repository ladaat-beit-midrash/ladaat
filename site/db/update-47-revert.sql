-- לדעת · undo of update 47
-- polls readable by everyone who sees the post again
drop function if exists public.poll_vote(uuid, int);
drop function if exists public.poll_tally();
drop function if exists public.poll_counts(uuid);
drop policy if exists "see only my votes" on public.poll_votes;
drop policy if exists "see votes" on public.poll_votes;
create policy "see votes" on public.poll_votes for select using (exists (select 1 from public.posts p where p.id = post_id and public.can_see_space(p.space_id)));
-- deleting one's own message, discussion and forum
drop function if exists public.delete_own_post(uuid);
drop function if exists public.delete_own_thread(uuid);
drop function if exists public.delete_own_space(uuid);
-- several types on one discussion
alter table public.threads drop constraint if exists threads_flavors_ok;
alter table public.threads drop column if exists flavors;
select 'update 47 reverted' as status;
