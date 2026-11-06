-- לדעת · undo update 14: the posts rules go back to those of update-1, and the cache and the quota count are removed
drop function if exists public.ai_gemini_today(uuid);
drop index if exists public.ai_usage_provider_time;
drop table if exists public.ai_cache;

drop policy if exists "write a post" on public.posts;
create policy "write a post" on public.posts for insert with check (
  public.can_see_space(space_id) and (
    (author = auth.uid() and not by_ai) or (by_ai and author is null and asked_by = auth.uid())));
drop policy if exists "edit or delete own post" on public.posts;
create policy "edit or delete own post" on public.posts for update using (
  public.can_see_space(space_id) and (author = auth.uid() or (by_ai and asked_by = auth.uid())));
