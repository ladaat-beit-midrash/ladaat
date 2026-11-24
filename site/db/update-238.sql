-- update-238 (a member's request, יוסי; Moshe chose option 1, 24.11.2026): "לעיון בהמשך", a mark on a saved message.
-- A member marks a message from its ⋯ menu; it is saved (saved_items, update-44) and marked here. The page "שמורים" shows the marked ones
-- under a filter of their own, and "סיימתי" takes the mark off (the message stays saved). The member's own rows only; nobody else sees them.
create table if not exists public.saved_later (
  member_id  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  thread_id  uuid not null references public.threads(id) on delete cascade,
  post_id    text not null default '',
  marked_at  timestamptz not null default now(),
  primary key (member_id, thread_id, post_id)
);
alter table public.saved_later enable row level security;
revoke all on public.saved_later from anon;
grant select, insert, delete on public.saved_later to authenticated;
drop policy if exists "own marks" on public.saved_later;
create policy "own marks" on public.saved_later for all
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()));
