-- update-161 (scan-core, 18.11.2026): indexes for 500 members. Each one serves a lookup that today reads the whole table:
--   threads by forum (every forum page, unread_counts), posts that answer a message (deleting a message checks its answers),
--   a member's own places (space_members by member), who follows a thread (every new post looks), a member's marks and saved threads.
-- The tables are small today, so each index is built in well under a second.
create index if not exists threads_space_time on public.threads (space_id, created_at);
create index if not exists threads_author on public.threads (author);
create index if not exists posts_reply_to on public.posts (reply_to) where reply_to is not null;
create index if not exists space_members_member on public.space_members (member_id);
create index if not exists follows_thread on public.follows (thread_id);
create index if not exists reactions_member on public.reactions (member_id);
create index if not exists saved_items_thread on public.saved_items (thread_id);
