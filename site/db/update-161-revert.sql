-- undoes update-161
drop index if exists public.threads_space_time;
drop index if exists public.threads_author;
drop index if exists public.posts_reply_to;
drop index if exists public.space_members_member;
drop index if exists public.follows_thread;
drop index if exists public.reactions_member;
drop index if exists public.saved_items_thread;
