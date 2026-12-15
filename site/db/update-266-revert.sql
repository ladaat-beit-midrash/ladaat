-- ביטול update-266: הביטויים של כללי הגישה כפי שהיו בחי ב-15.12.2026
begin;
alter policy "management reads the log" on public."admin_log" using (is_admin());
alter policy "management writes the log" on public."admin_log" with check ((is_admin() AND (by_member = ( SELECT auth.uid() AS uid))));
alter policy "management" on public."ai_advice" using (is_admin()) with check (is_admin());
alter policy "a member marks an answer he reads" on public."ai_feedback" with check (((member_id = ( SELECT auth.uid() AS uid)) AND is_member() AND ((post_id IS NULL) OR (EXISTS ( SELECT 1
   FROM posts p
  WHERE ((p.id = ai_feedback.post_id) AND p.by_ai AND (NOT p.deleted)))))));
alter policy "management only" on public."ai_guides" using (is_admin()) with check (is_admin());
alter policy "management only" on public."ai_ideas" using (is_admin()) with check (is_admin());
alter policy "management only" on public."ai_proposals" using (is_admin()) with check (is_admin());
alter policy "own usage" on public."ai_usage" using (((member_id = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "applicant names recommenders" on public."app_recommenders" with check (((status = 'pending'::text) AND (is_admin() OR ((( SELECT auth.uid() AS uid) IS NULL) AND app_is_fresh(app_id)))));
alter policy "recommender and management read" on public."app_recommenders" using (((member_id = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management reads" on public."application_marital" using (is_admin());
alter policy "management decides" on public."applications" using (is_admin());
alter policy "management reads applications" on public."applications" using ((is_admin() OR (EXISTS ( SELECT 1
   FROM app_recommenders r
  WHERE ((r.app_id = applications.id) AND (r.member_id = ( SELECT auth.uid() AS uid)))))));
alter policy "management marks bugs" on public."bug_marks" using (is_admin()) with check (is_admin());
alter policy "management reads bugs" on public."bug_marks" using (is_admin());
alter policy "management edits tags" on public."categories" using (is_admin()) with check (is_admin());
alter policy "members read tags" on public."categories" using ((is_member() AND private.sees_tags(ARRAY[name])));
alter policy "members see the board" on public."chavruta" using (is_member());
alter policy "management reads" on public."client_errors" using (is_admin());
alter policy "write own" on public."client_errors" with check (((member_id = ( SELECT auth.uid() AS uid)) AND is_member()));
alter policy "management handles" on public."contacts" using (is_admin());
alter policy "own contacts and management" on public."contacts" using (((created_by = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "own balance" on public."credit_balances" using (((member_id = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management reads the pool" on public."credit_pool" using (is_admin());
alter policy "members see meetings" on public."events" using ((is_member() AND ((invited IS NULL) OR (created_by = ( SELECT auth.uid() AS uid)) OR (( SELECT auth.uid() AS uid) = ANY (invited)))));
alter policy "opener or management deletes" on public."events" using (((created_by = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management reads the silences" on public."inactive_notes" using (is_admin());
alter policy "management decides" on public."inspire_lines" using (is_admin()) with check (is_admin());
alter policy "management removes" on public."inspire_lines" using ((is_admin() OR (created_by = ( SELECT auth.uid() AS uid))));
alter policy "see lines" on public."inspire_lines" using ((is_member() AND ((status = 'approved'::text) OR (created_by = ( SELECT auth.uid() AS uid)) OR is_admin())));
alter policy "suggest a line" on public."inspire_lines" with check ((is_member() AND (created_by = ( SELECT auth.uid() AS uid)) AND (status = 'approved'::text) AND (decided_by IS NULL)));
alter policy "management invites" on public."invitations" using (is_admin()) with check (is_admin());
alter policy "margin likes: mine, on another's note" on public."margin_note_likes" with check (((member_id = ( SELECT auth.uid() AS uid)) AND is_member() AND (EXISTS ( SELECT 1
   FROM margin_notes n
  WHERE ((n.id = margin_note_likes.note_id) AND (n.author <> ( SELECT auth.uid() AS uid)))))));
alter policy "margin likes: who sees the note" on public."margin_note_likes" using ((is_member() AND (EXISTS ( SELECT 1
   FROM margin_notes n
  WHERE (n.id = margin_note_likes.note_id)))));
alter policy "margin replies: in my own name" on public."margin_note_replies" with check (((author = auth.uid()) AND is_member() AND (EXISTS ( SELECT 1
   FROM margin_notes n
  WHERE (n.id = margin_note_replies.note_id)))));
alter policy "margin replies: mine or the management" on public."margin_note_replies" using (((author = auth.uid()) OR is_admin()));
alter policy "margin replies: my own words" on public."margin_note_replies" using (((author = auth.uid()) AND is_member())) with check (((author = auth.uid()) AND is_member()));
alter policy "margin replies: who sees the note" on public."margin_note_replies" using ((is_member() AND (EXISTS ( SELECT 1
   FROM margin_notes n
  WHERE (n.id = margin_note_replies.note_id)))));
alter policy "margin notes: in my own name" on public."margin_notes" with check ((is_member() AND (author = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM posts p
  WHERE ((p.id = margin_notes.post_id) AND (NOT p.deleted) AND (p.thread_id IS NOT NULL))))));
alter policy "margin notes: mine or the management" on public."margin_notes" using (((author = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "margin notes: my own words" on public."margin_notes" using (((author = auth.uid()) AND is_member())) with check (((author = auth.uid()) AND is_member()));
alter policy "margin notes: who sees the post" on public."margin_notes" using ((is_member() AND (EXISTS ( SELECT 1
   FROM posts p
  WHERE ((p.id = margin_notes.post_id) AND (NOT p.deleted))))));
alter policy "reply marks: in my own name" on public."margin_reply_likes" with check (((member_id = auth.uid()) AND is_member() AND (EXISTS ( SELECT 1
   FROM margin_note_replies r
  WHERE ((r.id = margin_reply_likes.reply_id) AND (r.author <> auth.uid()))))));
alter policy "reply marks: who sees the reply" on public."margin_reply_likes" using ((is_member() AND (EXISTS ( SELECT 1
   FROM margin_note_replies r
  WHERE (r.id = margin_reply_likes.reply_id)))));
alter policy "management notifies members" on public."notifications" with check (is_admin());
alter policy "management reads the office chat" on public."office_chat" using (is_admin());
alter policy "management writes to the office" on public."office_chat" with check ((is_admin() AND (side = 'moshe'::text) AND (status = 'new'::text) AND (by_id = ( SELECT auth.uid() AS uid)) AND (task IS NULL) AND ((audio IS NULL) OR (split_part(substr(audio, 8), '/'::text, 1) = (( SELECT auth.uid() AS uid))::text))));
alter policy "management moves office tasks" on public."office_tasks" using (is_admin()) with check (is_admin());
alter policy "management reads office tasks" on public."office_tasks" using (is_admin());
alter policy "management sends office tasks" on public."office_tasks" with check ((is_admin() AND (sent_by = ( SELECT auth.uid() AS uid)) AND (status = 'new'::text)));
alter policy "file text: the author or the management removes" on public."post_file_texts" using (((author = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management removes posts" on public."posts" using ((is_admin() AND can_see_space(space_id)));
alter policy "write only with a full profile" on public."posts" with check (profile_ok(( SELECT auth.uid() AS uid)));
alter policy "management edits members" on public."profiles" using (is_admin());
alter policy "members see members" on public."profiles" using (is_member());
alter policy "own purchases" on public."purchases" using (((member_id = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management closes reports" on public."reports" using (is_admin());
alter policy "management sees reports" on public."reports" using (is_admin());
alter policy "management edits settings" on public."settings" using (is_admin()) with check (is_admin());
alter policy "members read settings" on public."settings" using ((is_member() AND (key <> ALL (ARRAY['office_map'::text, 'office_open'::text, 'office_health'::text]))));
alter policy "see a shared draft" on public."shared_drafts" using ((is_member() AND ((owner = ( SELECT auth.uid() AS uid)) OR (( SELECT auth.uid() AS uid) = ANY (share_with)))));
alter policy "share a draft" on public."shared_drafts" with check ((is_member() AND (owner = ( SELECT auth.uid() AS uid)) AND (NOT (( SELECT auth.uid() AS uid) = ANY (share_with)))));
alter policy "members read wishes" on public."simcha_wishes" using (is_member());
alter policy "wish mazal tov" on public."simcha_wishes" with check ((is_member() AND (member_id = ( SELECT auth.uid() AS uid))));
alter policy "announce a simcha" on public."simchas" with check ((is_member() AND (created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = simchas.member_id)))));
alter policy "members read simchas" on public."simchas" using (is_member());
alter policy "remove a simcha" on public."simchas" using (((created_by = ( SELECT auth.uid() AS uid)) OR is_admin()));
alter policy "management marks the site inbox" on public."site_inbox" using (is_admin()) with check (is_admin());
alter policy "management reads the site inbox" on public."site_inbox" using (is_admin());
alter policy "management edits site texts" on public."site_texts" using (is_admin()) with check (is_admin());
alter policy "open a private space" on public."spaces" with check ((is_member() AND (owner = ( SELECT auth.uid() AS uid)) AND (NOT is_public) AND (NOT fixed)));
alter policy "remove a track" on public."study_tracks" using ((can_see_space(space_id) AND ((created_by = ( SELECT auth.uid() AS uid)) OR is_admin())));
alter policy "management invites to tags" on public."tag_access" with check (is_admin());
alter policy "management removes invitations to tags" on public."tag_access" using (is_admin());
alter policy "see own invitations to tags" on public."tag_access" using ((is_admin() OR (member_id = ( SELECT auth.uid() AS uid))));
alter policy "a pair: only who sees both" on public."thread_links" using ((is_member() AND (EXISTS ( SELECT 1
   FROM threads t
  WHERE ((t.id = thread_links.a) AND (t.deleted_at IS NULL)))) AND (EXISTS ( SELECT 1
   FROM threads t
  WHERE ((t.id = thread_links.b) AND (t.deleted_at IS NULL))))));
alter policy "open only with a full profile" on public."threads" with check (profile_ok(( SELECT auth.uid() AS uid)));
commit;
select 'עדכון 266 בוטל' as status;
