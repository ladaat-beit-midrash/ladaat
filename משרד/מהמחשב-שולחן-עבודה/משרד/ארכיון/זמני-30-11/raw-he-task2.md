Rewrite the document below for the site owner, who reads ONLY Hebrew and is not a programmer.
Rules:
- Output entirely in Hebrew. Translate every English sentence. Keep model names (Groq, Cerebras...) only in section headings.
- Wherever there is code, a technical term, a table/column/function name, or English jargon, replace it with a plain Hebrew explanation of what it means for a member or the admin (e.g. "RLS" -> "כללי ההרשאות שקובעים מי רואה מה"; "realtime" -> "העדכון החי של הדף"). No code blocks, no backticks.
- Keep EVERY idea and criticism — do not drop, merge or filter anything.
- Number all items with ONE continuous numbering STARTING AT 112 across the whole document, so the owner can answer by numbers.
- Each item: a short bold title, then one or two plain sentences. Keep the tag "(קיים)" where the source marks an item as already existing.
- Keep the grouping headings (round and model) as short Hebrew headings.
- Address the reader in singular. Plain, simple Hebrew.

=== DOCUMENT ===
### אבטחה לעומק במסד · OpenRouter nemotron-3-ultra

1. **profiles – policy "members see members" (SELECT)** – USING clause is empty → `USING true`. Every authenticated member reads *all* profiles (email, marital status, admin flags). At 500 members this is a PII leak.  
   **Fix:** `ALTER POLICY "members see members" ON profiles USING (id = auth.uid() OR is_admin());`

2. **posts – policy "see posts" (SELECT)** – USING empty → `USING true`. All posts in all spaces (private, married-only, hidden threads) become readable by every member.  
   **Fix:** Replace with `USING (can_see_space(space_id) AND NOT deleted AND NOT hidden);` and ensure `can_see_space` enforces married/private gates.

3. **threads – policy "see threads" (SELECT)** – USING empty → `USING true`. Same exposure as posts; thread titles and metadata leak.  
   **Fix:** `USING (can_see_space(space_id) AND NOT deleted AND NOT hidden);`

4. **spaces – policy "see own spaces" (SELECT)** – USING empty → `USING true`. Private/married-only space names, descriptions, member lists visible to all.  
   **Fix:** `USING (member_sees_space(id) OR is_admin());` (use existing `member_sees_space` function).

5. **notifications – policy "own notifications" (SELECT)** – USING empty. Combined with other SELECT policies (OR logic), *all* notifications become readable.  
   **Fix:** `USING (to_member = auth.uid());` and drop the other permissive SELECT policies or make them restrictive.

6. **posts – policy "edit or delete own post" (UPDATE)** – USING empty, no WITH CHECK. Any member can UPDATE *any* post (change author, space_id, is_admin, deleted, hidden).  
   **Fix:** `USING (author = auth.uid()) WITH CHECK (author = auth.uid() AND space_id = (SELECT space_id FROM posts WHERE id = posts.id));`

7. **threads – policy "members update threads they see" (UPDATE)** – USING empty. Any member can UPDATE any thread (change author, space_id, tags, closed, hidden).  
   **Fix:** `USING (author = auth.uid() AND can_see_space(space_id)) WITH CHECK (author = auth.uid() AND can_see_space(space_id));`

8. **spaces – policy "owner renames" (UPDATE)** – USING empty. Any member can rename any space, change `circle`, `fixed`, `is_public`.  
   **Fix:** `USING (owner = auth.uid()) WITH CHECK (owner = auth.uid());`

9. **100+ SECURITY DEFINER functions – all use `search_path=public`** – Not `pg_catalog`. A malicious `public.*` object created by a compromised admin/migration hijacks function logic (e.g., `is_admin`, `can_see_space`).  
   **Fix:** `ALTER FUNCTION ... SET search_path = pg_catalog;` for every function (or `pg_catalog, public` if they reference app tables explicitly qualified).

10. **No policy revokes access for removed/banned members** – `profiles` has no `is_removed`/`is_banned` flag checked in any policy. A removed member keeps reading/writing via existing policies.  
    **Fix:** Add `is_active boolean DEFAULT true` to `profiles`; add `AND is_active` to every member-facing USING/WITH CHECK; set `false` on removal.

11. **can_see_space (427 B) – trusted in 10+ policies but body unseen** – If it omits married-only/private-space checks, all space-gated content leaks.  
    **Fix:** Audit function body; ensure it checks `spaces.is_public`, `spaces.circle`, `member_marital`, `space_members`, `tag_access`. Add regression test.

12. **member_blocks – not enforced in any content visibility policy** – Blocked members still see blocker’s posts, threads, reactions, notifications.  
    **Fix:** Add `AND NOT EXISTS (SELECT 1 FROM member_blocks WHERE blocker_id = <content_owner> AND blocked_id = auth.uid())` to `can_see_space` and post/thread/notification SELECT policies.

13. **applications – policy "management decides" (UPDATE)** – USING empty. Any authenticated member can approve/decline applications, set `decided_by`.  
    **Fix:** `USING (is_admin()) WITH CHECK (is_admin());`

14. **admin_log – policy "management writes the log" (INSERT)** – `WITH CHECK (is_admin() AND by_member = auth.uid())` but no USING; a member who becomes admin can backdate logs as another admin.  
    **Fix:** Add `USING (is_admin());` and keep WITH CHECK.

15. **reactions – policy "react" (INSERT)** – Checks `can_see_space(p.space_id)` but not `member_blocks` or `tag_access` for married-only tags. A blocked member or non-married member can react to married-only content.  
    **Fix:** Extend `can_see_space` or add `AND NOT blocked AND married_ok` to the policy’s WITH CHECK.
