סריקת אבטחה לעומק: מסד הנתונים.
The site "לדעת": a Hebrew desktop community (forum threads, chat, private groups, married-only spaces, notifications, AI helper) on Supabase (Postgres + RLS + Realtime + Edge Functions) and a Cloudflare Worker. Today ~20 members; the goal is 500+ members, each active daily, with years of posts. The picture below is the STAGING copy of the live schema (row counts are small; seq-scan counts come from load tests).
TASK: security in depth: policies that let a member read or write more than they should (e.g. USING true on member content, INSERT without WITH CHECK on owner, UPDATE that lets a member change owner/space/is_admin), married-only or private-space content readable by others, SECURITY DEFINER functions without a fixed search_path or that trust arguments, tables with RLS enabled but no policy for an action the app needs, anything a removed member could still do.
Output: a numbered list, most important first, at most 15 items. Each item: the exact table/policy/function/index name, the concrete risk at 500 members (what gets slow or breaks, why), and the concrete fix (SQL or code). Only items you are confident about; no generic advice.
--- DATABASE ---
### tables: name | rows (estimate) | total size | seq scans | index scans
source_cache | 1792 | 4072 kB | 3988
posts | 666 | 1208 kB | 450068
notifications | 331 | 272 kB | 1875
profiles | 15 | 184 kB | 2226561
threads | 58 | 112 kB | 1428631
deleted_rows | 207 | 104 kB | 524
settings | 7 | 88 kB | 789
reactions | 130 | 80 kB | 25828
reads | 131 | 80 kB | 2869
client_errors | 46 | 80 kB | 312
ai_usage | 121 | 80 kB | 1135
applications | 9 | 80 kB | 744
invitations | 16 | 72 kB | 277
admin_log | 120 | 72 kB | 364
moderation_queue | -1 | 64 kB | 827
spaces | 19 | 56 kB | 1455627
presence_beats | 3 | 56 kB | 696
bridge_tokens | -1 | 48 kB | 88
thread_links | -1 | 48 kB | 386
ai_gemini_calls | -1 | 48 kB | 97
ai_gemini_refused | -1 | 48 kB | 44
credit_gifts | -1 | 48 kB | 748
study_tracks | -1 | 48 kB | 7
shared_draft_notes | -1 | 48 kB | 4
margin_notes | -1 | 48 kB | 899
inspire_lines | -1 | 48 kB | 4
access_changes | -1 | 40 kB | 131
purchases | -1 | 40 kB | 1235
tag_access | -1 | 32 kB | 2766
saved_items | -1 | 32 kB | 1170
monthly_digests | -1 | 32 kB | 1856
events | -1 | 32 kB | 4683
contacts | -1 | 32 kB | 903
aiteam_spend | -1 | 32 kB | 88
shared_drafts | -1 | 32 kB | 21
voice_transcripts | -1 | 32 kB | 497
chavruta | -1 | 32 kB | 912
name_lookups | -1 | 32 kB | 6
ai_ideas | -1 | 32 kB | 115
site_texts | -1 | 32 kB | 931
ai_advice | -1 | 32 kB | 34
bridge_events | -1 | 32 kB | 8
bug_marks | -1 | 32 kB | 109
quiet_windows | -1 | 32 kB | 952
categories | 10 | 32 kB | 445374
ai_guides | -1 | 32 kB | 107
event_answers | -1 | 32 kB | 967
bridge_seen | -1 | 32 kB | 5
guard_committee | -1 | 24 kB | 1405
follows | 38 | 24 kB | 316
member_favorites | -1 | 24 kB | 996
member_marital | -1 | 24 kB | 2216
mail_count | -1 | 24 kB | 35
mail_state | -1 | 24 kB | 68
credit_balances | 10 | 24 kB | 2135
poll_votes | -1 | 24 kB | 5877
mail_bridge | -1 | 24 kB | 20
credit_pool | -1 | 24 kB | 21
margin_note_likes | -1 | 24 kB | 290
space_members | 27 | 24 kB | 126711
application_marital | -1 | 24 kB | 99
simchas | -1 | 24 kB | 894
inactive_notes | -1 | 24 kB | 26
quiet_fetch | -1 | 24 kB | 3
categories_before9 | -1 | 16 kB | 0
purchases_sandbox_backup | -1 | 16 kB | 0
thread_vectors | -1 | 16 kB | 6
member_blocks | -1 | 16 kB | 1338
guard_watch | -1 | 16 kB | 0
weekly_personal | -1 | 16 kB | 47
app_recommenders | -1 | 16 kB | 7877
guard_dry | -1 | 16 kB | 0
guard_seen | -1 | 16 kB | 134
weekly_digests | -1 | 16 kB | 3
ai_proposals | -1 | 16 kB | 93
ai_cache | -1 | 16 kB | 0
guard_voice | -1 | 16 kB | 0
forum_digests | -1 | 16 kB | 6
reports | -1 | 8192 bytes | 594
simcha_wishes | -1 | 8192 bytes | 909
### indexes: table | index definition
access_changes | CREATE INDEX access_changes_at ON public.access_changes USING btree (at, id)
access_changes | CREATE UNIQUE INDEX access_changes_pkey ON public.access_changes USING btree (id)
admin_log | CREATE UNIQUE INDEX admin_log_pkey ON public.admin_log USING btree (id)
ai_advice | CREATE UNIQUE INDEX ai_advice_pkey ON public.ai_advice USING btree (id)
ai_cache | CREATE UNIQUE INDEX ai_cache_pkey ON public.ai_cache USING btree (key)
ai_gemini_calls | CREATE INDEX ai_gemini_calls_at ON public.ai_gemini_calls USING btree (at)
ai_gemini_calls | CREATE UNIQUE INDEX ai_gemini_calls_pkey ON public.ai_gemini_calls USING btree (id)
ai_gemini_refused | CREATE UNIQUE INDEX ai_gemini_refused_pkey ON public.ai_gemini_refused USING btree (id)
ai_gemini_refused | CREATE INDEX ai_gemini_refused_at ON public.ai_gemini_refused USING btree (at)
ai_guides | CREATE UNIQUE INDEX ai_guides_pkey ON public.ai_guides USING btree (id)
ai_ideas | CREATE UNIQUE INDEX ai_ideas_pkey ON public.ai_ideas USING btree (id)
ai_proposals | CREATE UNIQUE INDEX ai_proposals_pkey ON public.ai_proposals USING btree (id)
ai_usage | CREATE UNIQUE INDEX ai_usage_pkey ON public.ai_usage USING btree (id)
ai_usage | CREATE INDEX ai_usage_provider_time ON public.ai_usage USING btree (provider, created_at)
aiteam_spend | CREATE UNIQUE INDEX aiteam_spend_pkey ON public.aiteam_spend USING btree (bucket)
app_recommenders | CREATE UNIQUE INDEX app_recommenders_pkey ON public.app_recommenders USING btree (app_id, member_id)
application_marital | CREATE UNIQUE INDEX application_marital_pkey ON public.application_marital USING btree (app_id)
applications | CREATE UNIQUE INDEX applications_pkey ON public.applications USING btree (id)
applications | CREATE UNIQUE INDEX applications_open_email ON public.applications USING btree (lower(email)) WHERE (status <> 'declined'::text)
bridge_events | CREATE UNIQUE INDEX bridge_events_pkey ON public.bridge_events USING btree (id)
bridge_seen | CREATE UNIQUE INDEX bridge_seen_pkey ON public.bridge_seen USING btree (msg)
bridge_tokens | CREATE UNIQUE INDEX bridge_tokens_member_id_space_id_tkey_key ON public.bridge_tokens USING btree (member_id, space_id, tkey)
bridge_tokens | CREATE UNIQUE INDEX bridge_tokens_pkey ON public.bridge_tokens USING btree (token)
bug_marks | CREATE UNIQUE INDEX bug_marks_pkey ON public.bug_marks USING btree (signature)
categories | CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (name)
chavruta | CREATE UNIQUE INDEX chavruta_pkey ON public.chavruta USING btree (id)
client_errors | CREATE UNIQUE INDEX client_errors_pkey ON public.client_errors USING btree (id)
client_errors | CREATE INDEX client_errors_time ON public.client_errors USING btree (created_at)
contacts | CREATE UNIQUE INDEX contacts_pkey ON public.contacts USING btree (id)
credit_balances | CREATE UNIQUE INDEX credit_balances_pkey ON public.credit_balances USING btree (member_id)
credit_gifts | CREATE INDEX credit_gifts_unseen ON public.credit_gifts USING btree (member_id) WHERE (seen_at IS NULL)
credit_gifts | CREATE UNIQUE INDEX credit_gifts_pkey ON public.credit_gifts USING btree (id)
credit_pool | CREATE UNIQUE INDEX credit_pool_pkey ON public.credit_pool USING btree (id)
deleted_rows | CREATE INDEX deleted_rows_at ON public.deleted_rows USING btree (at, id)
deleted_rows | CREATE UNIQUE INDEX deleted_rows_pkey ON public.deleted_rows USING btree (id)
event_answers | CREATE UNIQUE INDEX event_answers_pkey ON public.event_answers USING btree (event_id, member_id)
events | CREATE UNIQUE INDEX events_pkey ON public.events USING btree (id)
follows | CREATE UNIQUE INDEX follows_pkey ON public.follows USING btree (member_id, thread_id)
forum_digests | CREATE UNIQUE INDEX forum_digests_pkey ON public.forum_digests USING btree (space_id, period)
guard_committee | CREATE UNIQUE INDEX guard_committee_pkey ON public.guard_committee USING btree (member_id)
guard_dry | CREATE UNIQUE INDEX guard_dry_pkey ON public.guard_dry USING btree (id)
guard_seen | CREATE UNIQUE INDEX guard_seen_pkey ON public.guard_seen USING btree (post_id)
guard_voice | CREATE UNIQUE INDEX guard_voice_pkey ON public.guard_voice USING btree (id)
guard_watch | CREATE UNIQUE INDEX guard_watch_pkey ON public.guard_watch USING btree (member_id)
inactive_notes | CREATE UNIQUE INDEX inactive_notes_pkey ON public.inactive_notes USING btree (id)
inactive_notes | CREATE INDEX inactive_notes_member ON public.inactive_notes USING btree (member_id, at)
inspire_lines | CREATE UNIQUE INDEX inspire_lines_pkey ON public.inspire_lines USING btree (id)
inspire_lines | CREATE INDEX inspire_lines_status ON public.inspire_lines USING btree (status)
invitations | CREATE UNIQUE INDEX invitations_pkey ON public.invitations USING btree (id)
mail_bridge | CREATE UNIQUE INDEX mail_bridge_pkey ON public.mail_bridge USING btree (member_id)
mail_count | CREATE UNIQUE INDEX mail_count_pkey ON public.mail_count USING btree (day)
mail_state | CREATE UNIQUE INDEX mail_state_pkey ON public.mail_state USING btree (member_id)
margin_note_likes | CREATE UNIQUE INDEX margin_note_likes_pkey ON public.margin_note_likes USING btree (note_id, member_id)
margin_notes | CREATE INDEX margin_notes_post ON public.margin_notes USING btree (post_id)
margin_notes | CREATE UNIQUE INDEX margin_notes_pkey ON public.margin_notes USING btree (id)
member_blocks | CREATE UNIQUE INDEX member_blocks_pkey ON public.member_blocks USING btree (blocker_id, blocked_id)
member_favorites | CREATE UNIQUE INDEX member_favorites_pkey ON public.member_favorites USING btree (member_id, favorite_id)
member_marital | CREATE UNIQUE INDEX member_marital_pkey ON public.member_marital USING btree (member_id)
moderation_queue | CREATE INDEX moderation_queue_open ON public.moderation_queue USING btree (status, created_at DESC)
moderation_queue | CREATE UNIQUE INDEX moderation_queue_pkey ON public.moderation_queue USING btree (id)
moderation_queue | CREATE UNIQUE INDEX moderation_queue_one ON public.moderation_queue USING btree (post_id, kind) WHERE (kind = ANY (ARRAY['flag'::text, 'gem'::text]))
monthly_digests | CREATE UNIQUE INDEX monthly_digests_pkey ON public.monthly_digests USING btree (period)
name_lookups | CREATE INDEX name_lookups_at ON public.name_lookups USING btree (at)
notifications | CREATE INDEX notifications_member ON public.notifications USING btree (to_member, created_at DESC)
notifications | CREATE INDEX notifications_updated ON public.notifications USING btree (updated_at)
notifications | CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)
poll_votes | CREATE UNIQUE INDEX poll_votes_pkey ON public.poll_votes USING btree (post_id, member_id)
posts | CREATE INDEX posts_updated ON public.posts USING btree (updated_at)
posts | CREATE UNIQUE INDEX posts_pkey ON public.posts USING btree (id)
posts | CREATE INDEX posts_space_time ON public.posts USING btree (space_id, created_at)
posts | CREATE INDEX posts_thread_time ON public.posts USING btree (thread_id, created_at)
posts | CREATE INDEX posts_text_trgm ON public.posts USING gin (text gin_trgm_ops)
posts | CREATE INDEX posts_time_id ON public.posts USING btree (created_at, id)
posts | CREATE INDEX posts_author_time ON public.posts USING btree (author, created_at)
posts | CREATE INDEX posts_files_paths ON public.posts USING gin (files jsonb_path_ops)
presence_beats | CREATE UNIQUE INDEX presence_beats_pkey ON public.presence_beats USING btree (member_id)
profiles | CREATE UNIQUE INDEX profiles_email_key ON public.profiles USING btree (email)
profiles | CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)
purchases | CREATE UNIQUE INDEX purchases_provider_ref ON public.purchases USING btree (provider_ref) WHERE (provider_ref ~~ 'paypal-%'::text)
purchases | CREATE UNIQUE INDEX purchases_pkey ON public.purchases USING btree (id)
quiet_fetch | CREATE UNIQUE INDEX quiet_fetch_pkey ON public.quiet_fetch USING btree (id)
quiet_windows | CREATE UNIQUE INDEX quiet_windows_pkey ON public.quiet_windows USING btree (starts)
reactions | CREATE INDEX reactions_updated ON public.reactions USING btree (updated_at)
reactions | CREATE UNIQUE INDEX reactions_pkey ON public.reactions USING btree (post_id, member_id, emoji)
reads | CREATE UNIQUE INDEX reads_pkey ON public.reads USING btree (member_id, key)
reports | CREATE UNIQUE INDEX reports_pkey ON public.reports USING btree (post_id, member_id)
saved_items | CREATE UNIQUE INDEX saved_items_pkey ON public.saved_items USING btree (member_id, thread_id, post_id)
settings | CREATE UNIQUE INDEX settings_pkey ON public.settings USING btree (key)
shared_draft_notes | CREATE INDEX shared_draft_notes_draft ON public.shared_draft_notes USING btree (draft_id, created_at)
shared_draft_notes | CREATE UNIQUE INDEX shared_draft_notes_pkey ON public.shared_draft_notes USING btree (id)
shared_drafts | CREATE UNIQUE INDEX shared_drafts_pkey ON public.shared_drafts USING btree (id)
simcha_wishes | CREATE UNIQUE INDEX simcha_wishes_pkey ON public.simcha_wishes USING btree (simcha_id, member_id)
simchas | CREATE INDEX simchas_time ON public.simchas USING btree (created_at DESC)
simchas | CREATE UNIQUE INDEX simchas_pkey ON public.simchas USING btree (id)
site_texts | CREATE UNIQUE INDEX site_texts_pkey ON public.site_texts USING btree (key)
source_cache | CREATE UNIQUE INDEX source_cache_pkey ON public.source_cache USING btree (key)
space_members | CREATE UNIQUE INDEX space_members_pkey ON public.space_members USING btree (space_id, member_id)
spaces | CREATE INDEX spaces_circle ON public.spaces USING btree (circle) WHERE (circle IS NOT NULL)
spaces | CREATE UNIQUE INDEX spaces_pkey ON public.spaces USING btree (id)
spaces | CREATE UNIQUE INDEX spaces_slug_key ON public.spaces USING btree (slug)
study_tracks | CREATE UNIQUE INDEX study_tracks_pkey ON public.study_tracks USING btree (id)
study_tracks | CREATE INDEX study_tracks_space ON public.study_tracks USING btree (space_id)
tag_access | CREATE UNIQUE INDEX tag_access_pkey ON public.tag_access USING btree (tag, member_id)
thread_links | CREATE UNIQUE INDEX thread_links_pkey ON public.thread_links USING btree (a, b)
thread_links | CREATE INDEX thread_links_b ON public.thread_links USING btree (b)
thread_vectors | CREATE UNIQUE INDEX thread_vectors_pkey ON public.thread_vectors USING btree (thread_id)
threads | CREATE INDEX threads_updated ON public.threads USING btree (updated_at)
threads | CREATE INDEX threads_weekq ON public.threads USING btree (weekq_at) WHERE (weekq_at IS NOT NULL)
threads | CREATE UNIQUE INDEX threads_pkey ON public.threads USING btree (id)
voice_transcripts | CREATE UNIQUE INDEX voice_transcripts_pkey ON public.voice_transcripts USING btree (post_id, file)
weekly_digests | CREATE UNIQUE INDEX weekly_digests_pkey ON public.weekly_digests USING btree (period)
weekly_personal | CREATE UNIQUE INDEX weekly_personal_pkey ON public.weekly_personal USING btree (member_id, period)
### foreign keys with no index starting with their column: table | column | references
member_marital | set_by | profiles
event_answers | member_id | profiles
events | created_by | profiles
admin_log | by_member | profiles
ai_advice | decided_by | profiles
ai_guides | author | profiles
ai_usage | member_id | profiles
app_recommenders | member_id | profiles
applications | decided_by | profiles
bridge_events | member_id | profiles
bridge_events | space_id | spaces
bridge_tokens | space_id | spaces
bridge_tokens | thread_id | threads
bug_marks | resolved_by | profiles
chavruta | created_by | profiles
client_errors | member_id | profiles
contacts | created_by | profiles
contacts | handled_by | profiles
follows | thread_id | threads
invitations | app_id | applications
invitations | invited_by | profiles
invitations | merged_into | invitations
mail_bridge | enabled_by | profiles
notifications | from_member | profiles
poll_votes | member_id | profiles
posts | asked_by | profiles
posts | deleted_by | profiles
posts | hidden_by | profiles
posts | reply_to | posts
purchases | member_id | profiles
reactions | member_id | profiles
reports | member_id | profiles
saved_items | thread_id | threads
simcha_wishes | member_id | profiles
simchas | created_by | profiles
simchas | member_id | profiles
space_members | member_id | profiles
spaces | deleted_by | profiles
spaces | owner | profiles
tag_access | member_id | profiles
threads | author | profiles
threads | deleted_by | profiles
threads | space_id | spaces
voice_transcripts | by_member | profiles
member_blocks | blocked_id | profiles
guard_committee | added_by | profiles
member_favorites | favorite_id | profiles
monthly_digests | edited_by | profiles
study_tracks | last_by | profiles
study_tracks | created_by | profiles
study_tracks | updated_by | profiles
inspire_lines | created_by | profiles
inspire_lines | decided_by | profiles
shared_drafts | owner | profiles
shared_draft_notes | author | profiles
moderation_queue | thread_id | threads
moderation_queue | reported_by | profiles
moderation_queue | decided_by | profiles
margin_notes | author | profiles
margin_note_likes | member_id | profiles
### RLS policies: table | name | command | roles | using | with check
access_changes | members read their own changes | SELECT | {authenticated} | 
admin_log | management writes the log | INSERT | {public} | (is_admin() AND (by_member = auth.uid()))
admin_log | management reads the log | SELECT | {public} | 
ai_advice | management | ALL | {public} | is_admin()
ai_cache | members read | SELECT | {public} | 
ai_guides | management only | ALL | {public} | is_admin()
ai_ideas | management only | ALL | {public} | is_admin()
ai_proposals | management only | ALL | {public} | is_admin()
ai_usage | own usage | SELECT | {public} | 
app_recommenders | recommender answers | UPDATE | {public} | (member_id = auth.uid())
app_recommenders | recommender and management read | SELECT | {public} | 
app_recommenders | applicant names recommenders | INSERT | {public} | ((status = 'pending'::text) AND (is_admin() OR ((auth.uid() IS NULL) AND app_is_fresh(app_id))))
application_marital | management reads | SELECT | {authenticated} | 
application_marital | applicant states | INSERT | {anon,authenticated} | app_marital_open(app_id)
applications | anyone applies | INSERT | {public} | (status = 'pending'::text)
applications | management reads applications | SELECT | {public} | 
applications | management decides | UPDATE | {public} | 
bug_marks | management marks bugs | UPDATE | {public} | is_admin()
bug_marks | management reads bugs | SELECT | {public} | 
categories | members read tags | SELECT | {public} | 
categories | management edits tags | ALL | {public} | is_admin()
chavruta | own requests | ALL | {public} | (created_by = auth.uid())
chavruta | members see the board | SELECT | {public} | 
client_errors | write own | INSERT | {public} | ((member_id = auth.uid()) AND is_member())
client_errors | management reads | SELECT | {public} | 
contacts | own contacts and management | SELECT | {public} | 
contacts | write to the management | INSERT | {public} | (created_by = auth.uid())
contacts | management handles | UPDATE | {public} | 
credit_balances | own balance | SELECT | {public} | 
credit_gifts | own gifts seen | UPDATE | {authenticated} | (member_id = auth.uid())
credit_gifts | own gifts | SELECT | {authenticated} | 
credit_pool | management reads the pool | SELECT | {public} | 
deleted_rows | members read what they could see | SELECT | {authenticated} | 
event_answers | own answer | ALL | {public} | ((member_id = auth.uid()) AND can_see_event(event_id))
event_answers | members see answers | SELECT | {public} | 
events | opener or management deletes | DELETE | {public} | 
events | members see meetings | SELECT | {public} | 
events | members open meetings | INSERT | {public} | (created_by = auth.uid())
follows | own follows | ALL | {public} | (member_id = auth.uid())
forum_digests | forum_digests_read | SELECT | {authenticated} | 
inactive_notes | management reads the silences | SELECT | {authenticated} | 
inspire_lines | see lines | SELECT | {authenticated} | 
inspire_lines | management decides | UPDATE | {authenticated} | is_admin()
inspire_lines | suggest a line | INSERT | {authenticated} | (is_member() AND (created_by = auth.uid()) AND (status = 'approved'::text) AND (decided_by IS NULL))
inspire_lines | management removes | DELETE | {authenticated} | 
invitations | management invites | ALL | {public} | is_admin()
margin_note_likes | margin likes: who sees the note | SELECT | {authenticated} | 
margin_note_likes | margin likes: mine, on another's note | INSERT | {authenticated} | ((member_id = auth.uid()) AND is_member() AND (EXISTS ( SELECT 1 FROM margin_notes n WHERE ((n.id = margin_note_likes.note_id) AND (n.author <> auth.uid())))))
margin_note_likes | margin likes: only my own | DELETE | {authenticated} | 
margin_notes | margin notes: mine or the management | DELETE | {authenticated} | 
margin_notes | margin notes: in my own name | INSERT | {authenticated} | (is_member() AND (author = auth.uid()) AND (EXISTS ( SELECT 1 FROM posts p WHERE ((p.id = margin_notes.post_id) AND (NOT p.deleted) AND (p.thread_id IS NOT NULL)))))
margin_notes | margin notes: who sees the post | SELECT | {authenticated} | 
member_blocks | own blocks | ALL | {authenticated} | (blocker_id = auth.uid())
member_favorites | own favorites | ALL | {authenticated} | (member_id = auth.uid())
moderation_queue | guards read the queue | SELECT | {authenticated} | 
monthly_digests | digests_read | SELECT | {authenticated} | 
notifications | closed tags hide notes | SELECT | {public} | 
notifications | mark own notifications | UPDATE | {public} | 
notifications | management notifies members | INSERT | {public} | is_admin()
notifications | own notifications | SELECT | {public} | 
notifications | notes of unseen spaces are hidden | SELECT | {public} | 
notifications | notes of removed items are hidden | SELECT | {public} | 
poll_votes | see only my votes | SELECT | {public} | 
poll_votes | vote | ALL | {public} | (member_id = auth.uid())
posts | closed tags hide posts | SELECT | {public} | 
posts | write only with a full profile | INSERT | {authenticated} | profile_ok(auth.uid())
posts | write a post | INSERT | {public} | (can_see_space(space_id) AND (author = auth.uid()) AND (NOT by_ai))
posts | see posts | SELECT | {public} | 
posts | removed posts are hidden | SELECT | {public} | 
posts | posts of removed threads are hidden | SELECT | {public} | 
posts | management removes posts | UPDATE | {public} | 
posts | edit or delete own post | UPDATE | {public} | 
posts | closed tags guard posts | INSERT | {public} | ((thread_id IS NULL) OR private.sees_thread(thread_id))
profiles | edit own profile | UPDATE | {public} | (id = auth.uid())
profiles | members see members | SELECT | {public} | 
profiles | management edits members | UPDATE | {public} | 
purchases | own purchases | SELECT | {public} | 
reactions | no reaction on own post | INSERT | {public} | (NOT (EXISTS ( SELECT 1 FROM posts p WHERE ((p.id = reactions.post_id) AND (p.author = reactions.member_id)))))
reactions | react | INSERT | {public} | ((member_id = auth.uid()) AND (EXISTS ( SELECT 1 FROM posts p WHERE ((p.id = reactions.post_id) AND can_see_space(p.space_id)))))
reactions | see reactions | SELECT | {public} | 
reactions | take back a reaction | DELETE | {public} | 
reads | chat partners see reads | SELECT | {public} | 
reads | own reads | ALL | {public} | (member_id = auth.uid())
reads | reads of unseen chats are hidden | SELECT | {public} | 
reports | management closes reports | DELETE | {public} | 
reports | report a post | INSERT | {public} | (member_id = auth.uid())
reports | management sees reports | SELECT | {public} | 
saved_items | own saved items | ALL | {authenticated} | (member_id = auth.uid())
settings | management edits settings | ALL | {public} | is_admin()
settings | members read settings | SELECT | {public} | 
shared_draft_notes | see draft notes | SELECT | {authenticated} | 
shared_draft_notes | remove own draft note | DELETE | {authenticated} | 
shared_draft_notes | write a draft note | INSERT | {authenticated} | ((author = auth.uid()) AND draft_member(draft_id))
shared_drafts | remove own shared draft | DELETE | {authenticated} | 
shared_drafts | share a draft | INSERT | {authenticated} | (is_member() AND (owner = auth.uid()) AND (NOT (auth.uid() = ANY (share_with))))
shared_drafts | change own shared draft | UPDATE | {authenticated} | ((owner = auth.uid()) AND (NOT (auth.uid() = ANY (share_with))))
shared_drafts | see a shared draft | SELECT | {authenticated} | 
simcha_wishes | wish mazal tov | INSERT | {public} | (is_member() AND (member_id = auth.uid()))
simcha_wishes | members read wishes | SELECT | {public} | 
simcha_wishes | take back own wish | DELETE | {public} | 
simchas | members read simchas | SELECT | {public} | 
simchas | remove a simcha | DELETE | {public} | 
simchas | announce a simcha | INSERT | {public} | (is_member() AND (created_by = auth.uid()) AND (EXISTS ( SELECT 1 FROM profiles p WHERE (p.id = simchas.member_id))))
site_texts | management edits site texts | ALL | {public} | is_admin()
site_texts | everyone reads site texts | SELECT | {public} | 
source_cache | members read | SELECT | {public} | 
space_members | circle owner removes members | DELETE | {public} | 
space_members | see who is in my spaces | SELECT | {public} | 
space_members | owner invites | INSERT | {public} | (EXISTS ( SELECT 1 FROM spaces s WHERE ((s.id = space_members.space_id) AND (s.owner = auth.uid()))))
spaces | owner renames | UPDATE | {public} | 
spaces | see own spaces | SELECT | {public} | 
spaces | open a private space | INSERT | {public} | (is_member() AND (owner = auth.uid()) AND (NOT is_public) AND (NOT fixed))
study_tracks | see tracks | SELECT | {authenticated} | 
study_tracks | remove a track | DELETE | {authenticated} | 
study_tracks | move a track | UPDATE | {authenticated} | can_see_space(space_id)
study_tracks | open a track | INSERT | {authenticated} | ((created_by = auth.uid()) AND can_see_space(space_id))
tag_access | management invites to tags | INSERT | {public} | is_admin()
tag_access | management removes invitations to tags | DELETE | {public} | 
tag_access | see own invitations to tags | SELECT | {public} | 
thread_links | a pair: only who sees both | SELECT | {authenticated} | 
threads | removed threads are hidden | SELECT | {public} | 
threads | open only with a full profile | INSERT | {authenticated} | profile_ok(auth.uid())
threads | see threads | SELECT | {public} | 
threads | closed tags guard thread writes | INSERT | {public} | private.sees_tags(tags)
threads | closed tags guard thread edits | UPDATE | {public} | private.sees_tags(tags)
threads | open a thread | INSERT | {public} | ((author = auth.uid()) AND can_see_space(space_id))
threads | members update threads they see | UPDATE | {public} | 
threads | closed tags hide threads | SELECT | {public} | 
voice_transcripts | read a transcript of a post I can read | SELECT | {authenticated} | 
weekly_digests | weekly_read | SELECT | {authenticated} | 
### tables in the realtime publication
ai_usage
app_recommenders
applications
chavruta
contacts
credit_balances
event_answers
events
invitations
notifications
poll_votes
posts
profiles
purchases
reactions
reads
settings
simcha_wishes
simchas
site_texts
spaces
tag_access
threads
deleted_rows
margin_notes
margin_note_likes
### security definer functions: name | volatility | has search_path set
admin_add_credits | v | search_path=public
admin_bridge_events | s | search_path=public
admin_bridge_list | s | search_path=public
admin_bridge_set | v | search_path=public
admin_hidden | s | search_path=public
admin_hide | v | search_path=public
admin_marital_list | s | search_path=public
admin_marital_set | v | search_path=public
admin_peek | v | search_path=public
admin_pool_add | v | search_path=public
admin_spaces | s | search_path=public
ai_charge | v | search_path=public
ai_claude_month_usd | s | search_path=public
ai_gemini_take | v | search_path=public
ai_gemini_take | v | search_path=public
ai_gemini_today | s | search_path=public
aiteam_settle | v | search_path=public
aiteam_stop | v | search_path=public
aiteam_take | v | search_path=public
app_is_fresh | s | search_path=public
app_marital_open | s | search_path=public
application_marital_list | s | search_path=public
application_status | s | search_path=public
application_status_by_id | s | search_path=public
bridge_claim | v | search_path=public
bridge_count_more | v | search_path=public
bridge_in_call | v | search_path=public
bridge_key_ok | s | search_path=public
bridge_log | v | search_path=public
bridge_post | v | search_path=public
bridge_sees | s | search_path=public
bridge_status | s | search_path=public
bridge_unclaim | v | search_path=public
bug_scan | v | search_path=public
can_add_file | s | search_path=public
can_read_file | s | search_path=public
can_see_event | s | search_path=public
can_see_space | s | search_path=public
chat_opened | v | search_path=public
circle_sync_members | v | search_path=public
circle_sync_space | v | search_path=public
contact_done_note | v | search_path=public
credit_pool_left | s | search_path=public
delete_own_post | v | search_path=public
delete_own_space | v | search_path=public
delete_own_thread | v | search_path=public
digest_admin_redo | v | search_path=public
digest_admin_set | v | search_path=public
digest_source | s | search_path=public
draft_member | s | search_path=public
forum_digest_due | s | search_path=public
forum_digest_source | s | search_path=public
glance_stats | s | search_path=public
grant_credit_gift | v | search_path=public
guard_call | v | search_path=public
guard_client_error | v | search_path=public
guard_committee_list | s | search_path=public
guard_committee_set | v | search_path=public
guard_decide | v | search_path=public
guard_dry_call | v | search_path=public
guard_dry_put | v | search_path=public
guard_examples | s | search_path=public
guard_history | s | search_path=public
guard_key_ok | s | search_path=public
guard_married | s | search_path=public
guard_married_copy | v | search_path=public
guard_model_used | s | search_path=public
guard_newcomer | s | search_path=public
guard_newcomers_review | v | search_path=public
guard_open_count | s | search_path=public
guard_pending | s | search_path=public
guard_put | v | search_path=public
guard_queue | s | search_path=public
guard_report | v | search_path=public
guard_sees | s | search_path=public
guard_source | s | search_path=public
guard_space_marks | v | search_path=public
guard_tag_marks | v | search_path=public
guard_thread | v | search_path=public
guard_thread_marks | v | search_path=public
guard_threads | s | search_path=public
guard_voice_refresh | v | search_path=public
home_quote | s | search_path=public
inactive_check | v | search_path=public
inspire_lines_guard | v | search_path=public
invitation_email | s | search_path=public
invitation_target | s | search_path=public
is_admin | s | search_path=public
is_guard | s | search_path=public
is_member | s | search_path=public
is_quiet | s | search_path=public
link_application | v | search_path=public
log_visitor_error | v | search_path=public
mail_admin_report | v | search_path=public
mail_call | v | search_path=public
mail_claim | v | search_path=public
mail_invites | v | search_path=public
mail_on_invite | v | search_path=public
mail_on_note | v | search_path=public
mail_unclaim | v | search_path=public
mail_uninvite | v | search_path=public
mailbox_call | v | search_path=public
mailbox_result | v | search_path=public
make_founder | v | search_path=public
margin_notes_guard | v | search_path=public
married_blocked_space | s | search_path=public
married_blocked_thread | s | search_path=public
married_ok | s | search_path=public
married_place | s | search_path=public
member_by_name | v | search_path=public
member_decision | v | search_path=public
member_emails | s | search_path=public
member_sees_space | s | search_path=public
members_skip_blocked | v | search_path=public
month_voices | s | search_path=public
my_profile_needed | s | search_path=public
network_structure | s | search_path=public
no_password_before_proof | v | search_path=public
note_access_change | v | search_path=public
note_deleted | v | search_path=public
note_hidden | s | search_path=public
note_send | v | search_path=public
note_visible_to | s | search_path=public
notes_on_event | v | search_path=public
notes_on_favorite | v | search_path=public
notes_on_new_thread | v | search_path=public
notes_on_post | v | search_path=public
notes_on_reaction | v | search_path=public
notes_on_space_member | v | search_path=public
notes_skip_blocked | v | search_path=public
notice_call | v | search_path=public
notice_refund | v | search_path=public
notice_reserve | v | search_path=public
notify_admins | v | search_path=public
on_application | v | search_path=public
on_new_account | v | search_path=public
paypal_add_credits | v | search_path=public
poll_counts | s | search_path=public
poll_tally | s | search_path=public
poll_vote | v | search_path=public
pool_take | v | search_path=public
post_hidden | s | search_path=public
post_in_its_space | v | search_path=public
presence_beat | v | search_path=public
profile_ok | s | search_path=public
quiet_fetch_now | v | search_path=public
quiet_parse | v | search_path=public
quiet_status | s | search_path=public
quote_posts | s | search_path=public
quote_thread_ids | s | search_path=public
related_call | v | search_path=public
rls_auto_enable | v | search_path=pg_catalog
set_event_sheet | v | search_path=public
shared_draft_notes_guard | v | search_path=public
shared_drafts_guard | v | search_path=public
simcha_wedding_marks | v | search_path=public
space_hidden | s | search_path=public
space_member_gate | v | search_path=public
space_peers | s | search_path=public
study_tracks_guard | v | search_path=public
tags_married | s | search_path=public
tags_open_to | s | search_path=public
thread_has_quote | s | search_path=public
thread_hidden | s | search_path=public
thread_open_to | s | search_path=public
thread_viewed | v | search_path=public
unread_counts | s | search_path=public
voice_text_follows_file | v | search_path=public
week_chiddush | s | search_path=public
week_quote | s | search_path=public
weekly_personal_due | v | search_path=public
weekly_personal_pending | s | search_path=public
weekly_personal_rows | s | search_path=public
write_rate | v | search_path=public
### functions used inside policies, with their body size
can_see_space | 427 | s
is_admin | 84 | s
is_member | 88 | s
profile_ok | 300 | s
### triggers: table | trigger | function
applications | on_application | EXECUTE FUNCTION on_application()
applications | link_application | EXECUTE FUNCTION link_application()
categories | note_access_change | EXECUTE FUNCTION note_access_change()
categories | guard_tag_marks | EXECUTE FUNCTION guard_tag_marks()
categories | guard_tag_marks | EXECUTE FUNCTION guard_tag_marks()
categories | note_access_change | EXECUTE FUNCTION note_access_change()
categories | note_access_change | EXECUTE FUNCTION note_access_change()
chavruta | write_rate | EXECUTE FUNCTION write_rate('created_by', '5', '20')
chavruta | note_deleted | EXECUTE FUNCTION note_deleted()
client_errors | guard_client_error | EXECUTE FUNCTION guard_client_error()
contacts | write_rate | EXECUTE FUNCTION write_rate('created_by', '5', '20')
contacts | contact_done_note | EXECUTE FUNCTION contact_done_note()
event_answers | note_deleted | EXECUTE FUNCTION note_deleted()
events | note_deleted | EXECUTE FUNCTION note_deleted()
events | write_rate | EXECUTE FUNCTION write_rate('created_by', '5', '20')
events | notes_on_event | EXECUTE FUNCTION notes_on_event()
inspire_lines | inspire_lines_guard | EXECUTE FUNCTION inspire_lines_guard()
inspire_lines | inspire_lines_guard | EXECUTE FUNCTION inspire_lines_guard()
invitations | mail_on_invite | EXECUTE FUNCTION mail_on_invite()
margin_notes | margin_notes_guard | EXECUTE FUNCTION margin_notes_guard()
member_marital | note_access_change | EXECUTE FUNCTION note_access_change()
member_marital | note_access_change | EXECUTE FUNCTION note_access_change()
member_marital | note_access_change | EXECUTE FUNCTION note_access_change()
notifications | touch_updated_at | EXECUTE FUNCTION touch_updated_at()
notifications | guard_notification | EXECUTE FUNCTION guard_notification()
notifications | mail_on_note | EXECUTE FUNCTION mail_on_note()
notifications | note_deleted | EXECUTE FUNCTION note_deleted()
notifications | notes_skip_blocked | EXECUTE FUNCTION notes_skip_blocked()
poll_votes | note_deleted | EXECUTE FUNCTION note_deleted()
posts | notes_on_favorite | EXECUTE FUNCTION notes_on_favorite()
posts | voice_text_follows_file | EXECUTE FUNCTION voice_text_follows_file()
posts | note_access_change | EXECUTE FUNCTION note_access_change()
posts | write_rate | EXECUTE FUNCTION write_rate('author', '20', '300')
posts | notes_on_post | EXECUTE FUNCTION notes_on_post()
posts | notes_on_post | EXECUTE FUNCTION notes_on_post()
posts | guard_post | EXECUTE FUNCTION guard_post()
posts | post_written_at | EXECUTE FUNCTION post_written_at()
posts | post_in_its_space | EXECUTE FUNCTION post_in_its_space()
posts | guard_married_copy | EXECUTE FUNCTION guard_married_copy()
posts | notes_on_new_thread | EXECUTE FUNCTION notes_on_new_thread()
posts | post_in_its_space | EXECUTE FUNCTION post_in_its_space()
posts | note_deleted | EXECUTE FUNCTION note_deleted()
posts | guard_married_copy | EXECUTE FUNCTION guard_married_copy()
posts | touch_updated_at | EXECUTE FUNCTION touch_updated_at()
profiles | make_founder | EXECUTE FUNCTION make_founder()
profiles | guard_profile_name | EXECUTE FUNCTION guard_profile_name()
profiles | guard_profile | EXECUTE FUNCTION guard_profile()
profiles | note_access_change | EXECUTE FUNCTION note_access_change()
reactions | note_deleted | EXECUTE FUNCTION note_deleted()
reactions | notes_on_reaction | EXECUTE FUNCTION notes_on_reaction()
reactions | touch_updated_at | EXECUTE FUNCTION touch_updated_at()
reports | write_rate | EXECUTE FUNCTION write_rate('member_id', '10', '60')
shared_draft_notes | shared_draft_notes_guard | EXECUTE FUNCTION shared_draft_notes_guard()
shared_drafts | shared_drafts_guard | EXECUTE FUNCTION shared_drafts_guard()
shared_drafts | shared_drafts_guard | EXECUTE FUNCTION shared_drafts_guard()
simcha_wishes | note_deleted | EXECUTE FUNCTION note_deleted()
simchas | simcha_wedding_marks | EXECUTE FUNCTION simcha_wedding_marks()
simchas | note_deleted | EXECUTE FUNCTION note_deleted()
space_members | circle_sync_members | EXECUTE FUNCTION circle_sync_members()
space_members | members_skip_blocked | EXECUTE FUNCTION members_skip_blocked()
space_members | note_access_change | EXECUTE FUNCTION note_access_change()
space_members | notes_on_space_member | EXECUTE FUNCTION notes_on_space_member()
space_members | note_access_change | EXECUTE FUNCTION note_access_change()
space_members | space_member_gate | EXECUTE FUNCTION space_member_gate()
space_members | circle_sync_members | EXECUTE FUNCTION circle_sync_members()
spaces | note_access_change | EXECUTE FUNCTION note_access_change()
spaces | guard_space_marks | EXECUTE FUNCTION guard_space_marks()
spaces | guard_space_marks | EXECUTE FUNCTION guard_space_marks()
spaces | circle_sync_space | EXECUTE FUNCTION circle_sync_space()
spaces | note_access_change_married | EXECUTE FUNCTION note_access_change()
spaces | write_rate | EXECUTE FUNCTION write_rate('owner', '10', '40')
spaces | note_deleted | EXECUTE FUNCTION note_deleted()
spaces | guard_space | EXECUTE FUNCTION guard_space()
study_tracks | study_tracks_guard | EXECUTE FUNCTION study_tracks_guard()
study_tracks | study_tracks_guard | EXECUTE FUNCTION study_tracks_guard()
tag_access | note_deleted | EXECUTE FUNCTION note_deleted()
tag_access | note_access_change | EXECUTE FUNCTION note_access_change()
tag_access | note_access_change | EXECUTE FUNCTION note_access_change()
threads | touch_updated_at | EXECUTE FUNCTION touch_updated_at()
threads | write_rate | EXECUTE FUNCTION write_rate('author', '6', '40')
threads | guard_thread_marks | EXECUTE FUNCTION guard_thread_marks()
threads | guard_tag_suggest | EXECUTE FUNCTION guard_tag_suggest()
threads | note_access_change | EXECUTE FUNCTION note_access_change()
threads | guard_tag_suggest | EXECUTE FUNCTION guard_tag_suggest()
threads | guard_thread | EXECUTE FUNCTION guard_thread()
threads | note_deleted | EXECUTE FUNCTION note_deleted()
threads | guard_teiku | EXECUTE FUNCTION guard_teiku()
threads | guard_thread_marks | EXECUTE FUNCTION guard_thread_marks()
### cron jobs scheduled in the update files: file | job | schedule
update-10.sql | ladaat-mail-day | 0 16 * * 0-4
update-10.sql | ladaat-mail-day-fri | 0 8 * * 5
update-10.sql | ladaat-mail-day-sat | 0 19 * * 6
update-10.sql | ladaat-mail-week | 30 16 * * 4
update-10.sql | ladaat-mail-sweep | */10 * * * *
update-101.sql | ladaat-related | 40 */3 * * *
update-111.sql | ladaat-guard-sweep | 15,45 6-20 * * *
update-111.sql | ladaat-guard-night | 20 6-20 * * *
update-112.sql | ladaat-guard-sweep | 15 * * * *
update-112.sql | ladaat-guard-night | 20,35 0,4,8,12,16,20 * * *
update-113.sql | ladaat-guard-more | */5 * * * *
update-121.sql | ladaat-guard-newcomers | 40 7 * * *
update-16.sql | ladaat-mail-sweep | */10 * * * *
update-16.sql | ladaat-quiet-fetch | 0 2 * * *
update-16.sql | ladaat-quiet-parse | */10 * * * *
update-23.sql | ladaat-mail-invites | */10 * * * *
update-29.sql | ladaat-mail-sweep | */10 * * * *
update-30.sql | ladaat-bug-scan | 15 3 * * *
update-40.sql | ladaat-bridge-out | */2 * * * *
update-40.sql | ladaat-bridge-in | */3 * * * *
update-66.sql | ladaat-inactive | 0 8 * * 0-4
update-77.sql | ladaat-week-prep | */2 * * * 3,4
update-89.sql | ladaat-week-prep | */2 * * * 2,3,4
update-99.sql | ladaat-guard-sweep | 15 6-20/2 * * *
update-99.sql | ladaat-guard-night | */10 8-10 * * *
update-99.sql | ladaat-guard-week | */10 21-22 * * 6
update-99.sql | ladaat-guard-voice | 0 3 * * 0
