1. **posts – policy "write a post" (update-14.sql) – missing `by_ai` insert path**  
   The latest policy allows `insert` only when `author = auth.uid() and not by_ai`. The earlier version (update-1.sql) also permitted `by_ai = true, author is null, asked_by = auth.uid()`. AI-assisted posts can no longer be created.  
   **Fix:** restore the `by_ai` branch:  
   ```sql
   create policy "write a post" on public.posts for insert with check (
     public.can_see_space(space_id) and (
       (author = auth.uid() and not by_ai) or
       (by_ai and author is null and asked_by = auth.uid())
     ));
   ```

2. **posts – policy "edit or delete own post" (update-14.sql) – missing `by_ai` update path**  
   Same regression: AI-assisted posts (`by_ai = true, asked_by = auth.uid()`) can no longer be edited/deleted by the asker.  
   **Fix:**  
   ```sql
   create policy "edit or delete own post" on public.posts for update using (
     public.can_see_space(space_id) and (
       author = auth.uid() or (by_ai and asked_by = auth.uid())
     ));
   ```

3. **threads – policy "members update threads they see" (update-1.sql) – no `with check`**  
   `for update using (public.can_see_space(space_id))` lacks a `with check` clause. A member who can *see* a thread can change its `space_id` to a space they cannot see (or a married-only space), effectively moving the thread out of view.  
   **Fix:** add `with check (public.can_see_space(space_id))`.

4. **spaces – policy "see own spaces" (update-59.sql) – calls `private.marks_ok(married_only)` per row**  
   `private.marks_ok` is a SQL function executed once per row; at 500+ members / 100k posts this becomes a sequential scan bottleneck.  
   **Fix:** wrap the call in a stable subquery or materialise the boolean in the `spaces` table; alternatively rewrite as `(select private.marks_ok(married_only))` so the planner can cache it.

5. **threads – policy "closed tags hide threads" (update-59.sql) – `private.sees_tags(tags)` per row**  
   Same per-row function call on every thread fetch; no index can help.  
   **Fix:** move tag visibility into a materialised column or a partial index; or rewrite as `(select private.sees_tags(tags))`.

6. **posts – policy "closed tags hide posts" (update-59.sql) – `private.sees_thread(thread_id)` per row**  
   Per-row function call on every post fetch.  
   **Fix:** denormalise `thread_visible boolean` on `posts` maintained by trigger, then index `where thread_visible`.

7. **notifications – policy "closed tags hide notes" (update-59.sql) – regex + `private.sees_thread` per row**  
   Expensive JSON extraction + regex + function call on every notification row.  
   **Fix:** store `thread_id uuid` column on `notifications` (populated by trigger), index it, and join to a pre-computed `thread_visible` flag.

8. **reads – policy "reads of unseen chats are hidden" (update-57.sql) – `substr(key,3)::uuid` + `public.can_see_space` per row**  
   String manipulation and function call per row; no index on `key`.  
   **Fix:** add `space_id uuid` generated column (`substr(key,3)::uuid`) with index, then policy uses `space_id` directly.

9. **voice_transcripts – policy "read a transcript of a post I can read" (update-45.sql) – correlated subquery per row**  
   `exists (select 1 from posts p where p.id = post_id)` runs once per transcript row; no index on `voice_transcripts.post_id`.  
   **Fix:** add `create index on voice_transcripts (post_id);` and rewrite policy as `post_id in (select id from posts where ...)`.

10. **thread_links – policy "a pair: only who sees both" (update-101.sql) – two `exists` subqueries per row**  
    Each link row probes `threads` twice.  
    **Fix:** add `create index on threads (id) where deleted_at is null;` and rewrite using a single join or materialised `visible_threads` view.

11. **posts – missing index for “my posts with files” query**  
    Pattern: `.from("posts").select(..).eq("author", me).neq("files", "[]").order("created_at", {ascending:false})`  
    No index on `(author, created_at)` including `files`.  
    **Fix:** `create index posts_author_time_files on public.posts (author, created_at desc) where files <> '[]'::jsonb;`

12. **posts – missing index for “posts in space, no thread” query**  
    Pattern: `.eq("space_id", id).is("thread_id", null).gte("created_at", …)`  
    Existing `posts_space_time (space_id, created_at)` includes threaded posts; partial index avoids scanning them.  
    **Fix:** `create index posts_space_time_root on public.posts (space_id, created_at desc) where thread_id is null;`

13. **reactions – missing index for batched `in ("post_id", …)` lookups**  
    Pattern: `.in("post_id", postIds.slice(i, i+100))` (100-id batches).  
    Only `reactions_updated (updated_at)` exists; no index on `post_id`.  
    **Fix:** `create index reactions_post_id on public.reactions (post_id);`

14. **space_members – missing index for “my memberships” join in reads policy**  
    Policy `chat partners see reads` joins `space_members` on `member_id = auth.uid()`; no index on `member_id`.  
    **Fix:** `create index space_members_member_id on public.space_members (member_id);` (already added in update-161.sql – verify it exists).

15. **categories – policy "members read tags" (update-59.sql) – `private.sees_tags(array[name])` per row**  
    Per-row function call on every category fetch.  
    **Fix:** materialise `visible_to_member` boolean per category per member (or per marital status) and index it.