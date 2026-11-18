-- update-162 (scan-core, Moshe approved 18.11.2026): "מקליד…" of a private chat stays inside the chat.
-- Until now the note went out on the one shared channel "ladaat", so every open page got who is writing in which private chat.
-- Now each private chat has its own private channel, "typing:<space id>", and only a member who may see that chat can listen or send on it
-- (can_see_space: membership, married-only and removal included). The shared channel's rules (update-80) stay as they are.
drop policy if exists "typing chat members listen" on realtime.messages;
create policy "typing chat members listen" on realtime.messages for select to authenticated
  using (case when realtime.topic() ~ '^typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then public.can_see_space(substr(realtime.topic(), 8)::uuid) else false end);
drop policy if exists "typing chat members send" on realtime.messages;
create policy "typing chat members send" on realtime.messages for insert to authenticated
  with check (case when realtime.topic() ~ '^typing:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   then public.can_see_space(substr(realtime.topic(), 8)::uuid) else false end);
