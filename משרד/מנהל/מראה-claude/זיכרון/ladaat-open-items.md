---
name: ladaat-open-items
description: What Moshe asked to be reminded of when work on לדעת resumes; list as of 2026-11-05
metadata:
  node_type: memory
  type: project
  originSessionId: f50791dd-f035-487c-bd9e-2cf715194aea
  modified: 2026-11-27T04:22:57.526Z
---

**27.11.2026, Moshe on the list below (items 1-4, 7, 8): "תזכיר לי מאוחר יותר" — raise them again later (not at once); the Chanukah mail must be decided by 3.12, so raise it by 2.12 at the latest.**
Sugya guidelines (Moshe 27.11: "תזכיר לי בעוד כשבוע"): he will bring precise guidelines for building Torah sugyot in עוזר AI; one-time task ladaat-remind-sugya-guidelines fires 3.12 10:00 and messages the chief — then ask him for them.
Explanation booklet (session archived 27.11, handover משרד\מנהל\העברה\חוברת-הסבר.md): still waits for Moshe's final OK on משרד\זמני\חוברת-הסבר-לדעת.pdf and his decisions on the 24.11 review — raise later with the other open items.
Decided 27.11 (do not raise again): cross-model review done — privacy update-248 live; "פורומים פרטיים" behaviour kept (code-only fix); the blue top line of mo-card STAYS (Moshe chose "today"); the three small fixes (bug-flag motion, glance focus, netMap cache) built.

**26.11.2026 evening, Moshe: "תזכיר לי בהמשך את כל הדברים שאני באמצע". Raise at the next session, drop what is done:**
1. Greetings "הי, ערב טוב" to a member who is on the site (gold-thin framed card, top third on the left, a return greeting in one click): mockups in משרד\זמני\הדמיות-ביקורת\ברכה-*.png; waiting for his OK to build (update-243 reserved).
2. "✓ טופל" mark in the עוזר AI chat (update-244, live): it came out small and faint; he did not answer yet whether to make it a little stronger (gentle blue).
3. Spirit guidelines v2 (משרד\רוח\הנחיות-רוח-מזוקקות.md, 28 items): waiting for his reading before they go into the guard.
4. Chanukah mail: version א (3.12) or ב (5.12), decide by 3.12.
(Decided 26.11: profile photos "כרגע לא" — Shlomo Yaakov's contact closed; RTL flow — he knows of no such place, nothing to do.)
7. Machon Chochmat HaTorah: two docs written 26.11 (upgrade proposal for them: claude.ai/artifact/Ug2Qz1UBFCBWi9RejSjtwL; what ladaat can learn: claude.ai/artifact/RMMVLsrjTA7R6LqmQrehm2, 18 ideas); waiting for which ideas to build.
8. Forum-revival ideas (8 ideas given 26.11, ready to draft wording for any he picks).

Moshe stopped on 2026-11-05 and said: "תזכיר לי בהמשך את שאר התיקונים שלא עשינו". Raise this list at the start of the next work session, and drop what is done.

**Queued for after the credit reset (weekly reset is 15.11 at 19:00 Israel, per get_usage; scans scheduled 18:15 on leftover credits, dev resumes 19:05 via task ladaat-dev-after-reset):**
1. Finish the 13 AI-instruction improvements (משרד\רוח\שיפורי-הנחיות.md marks done/left) - spirit-guard worker local_7e8ab56f.
2. DONE (update-121, d40f0a3, live since 15.11): guard is stricter for new members for 60 days, with auto-release or watch; verified 18.11.
3. "WhatsApp-like full offline": installable desktop app that opens and lets you write fully offline from the start - offline worker local_82ee18e6 (much already done: offline open/edit/queue).
4. Model router (Moshe 15.11; full spec משרד\סיכומים\נתב-מודלים.md, OPENROUTER_API_KEY saved too): every AI request on the site is auto-classified (design / idea-learning / light task ...) and sent to the fitting model. Route by the known feature type first; a cheap classifier (Gemini light or Groq) only for free-form questions. Voice/Hebrew writing stays on Gemini; Groq/OpenRouter/Mistral (secrets GROQ_API_KEY etc., added via site\מפתח-AI-נוסף.cmd) take light background work and Gemini overflow, never private chats or married-only content. Keep the 80% Gemini quota alert.
   Moshe later 15.11: do NOT limit Groq/free models - give them wild out-of-the-box creative scans (even against the site spirit) and full site+code scans; all free models; manage quota, ask him for more keys. Results so far: משרד\סיכומים\ארכיון\סריקת-groq-15-11.md and סריקת-groq-פרועה-15-11.md.
5. Approved features 15.11 (from the Groq scan): (a) "ספר פתוח" two-column text+sources view as an OPTION in settings; (b) "המשך מאיפה שעצרת" exact return point; (c) "קול משותף" one-sentence-each shared answer in a circle; (d) monthly question to the whole beit midrash, AI summarises the spread of views; (e) personal learning timeline; (f) keyboard shortcuts for every action. Not answered: AI's 3 good questions on a text; gentle pre-post wording hint. Moshe is interested in popping/floating quotes and AR - present concrete options. Later 15.11: "קיר בית המדרש" (live wall: words being written now rise and fade, like the hum of a full beit midrash) = approved as an OPTION inside "בית המדרש במבט". FUTURE builds (not now): 3D floating chosen quotes (click plays the source aloud) and a 3D beit-midrash room (shelves, candles, members' voices from directions).
Mistral (15.11): Moshe's console showed only paid plans (no free "Experiment" visible) - skipped for now; LATER check whether a free API tier is still possible and tell him how.
Decided 15.11 evening: "תיקו" CANCELLED (do not remind). Polls: after voting everyone sees who chose what. Podcast: first sample was bad, full overhaul (spirit-guard). Not wanted: streak, voice chavruta, gabbai (for now), "רק מה שנוגע בי".
FUTURE (Moshe 15.11, remind when growing toward hundreds of members): DB index pack from the AI-team scan (items 97-102, 109-111 in משרדסיכומיםרעיונות-מודלים-בעברית-15-11.md: hidden/deleted posts, space owner, topics by space+created, categories by circle, events by creator, AI usage by member, FK indexes, space members by member, posts by author+space) - add only those verified missing; and item 107 (batch background cron jobs). Rejected: night open-door line (25), ink sound (8).
Privacy change (Moshe 15.11): married-only content MAY be sent to all AI models incl. free ones, but anything derived from it stays married+admin only; private chats still never sent.
Decided 15.11: keep the taskbar badge number. Graduated permissions for new members: not now; future option "חברים צופים" (viewer members).

**12.11.2026, after the file split (Moshe approved, remind him):**
- Open ONE QA worker on staging as a member: verify everything built 12.11 that was never run end-to-end (margin notes, מחשבה בתהליך, איך זה נוגע בי, שבעים פנים saves; stuck "טוען" thread; old invite link; new-thread mail only in digest; dark mode; quiet view on all pages; tab slide; justify in narrow columns; ועדת רוח האתר after restore).
- Spirit tool ("עוזר AI: קוד אתי"): remind him to bring more real good/bad examples, and give him periodic quizzes (short נכון/לא נכון statements) to sharpen the definitions; send his answers to the spirit worker as fixed examples.
- Split done 12.11 (03520c9).
- Staging Gemini key: staging `ai` returns 503 (no GEMINI_API_KEY there). Moshe said "תזכיר לי בהמשך": he should create a separate free key in Google AI Studio and paste it himself (never read secrets.txt); then `node site\tools\staging\deploy-fn.js ai`.
- Simplification scan item 10 (show ONE inspiration card per home visit instead of up to five: שאלת השבוע, issue, strip, monthly, ציטוט נבחר): Moshe asked to be reminded later WITH a detailed explanation (maybe a before/after mockup). Item 24 (shadows) also deferred. File: משרד/סיכומים/ארכיון/סריקת-פישוט-12-11.md.
- Business-card background image: Moshe wants to revisit "another time" (rejected 4 rounds; offered AI-generated / his own photo / no image).

- Home banner white (16.11): only in the installed app, and gone after Ctrl+Shift+R, so it was a stale copy kept in the app. sw.js no longer keeps a bad photo (070068c), and heroCheck logs "[hero]". If it returns, check client_errors.

- Yossi audio/NetFree (contact closed 18.11, tracked here): waiting for Yossi to test one audio file in a Drive folder; Moshe approved Yossi's Drive workaround if it works. Ask Yossi in his "עוזר AI" chat.

- Auth hardening (Moshe 18.11: "when the site passes 100 members, we will talk"): min password 10, letters+digits, sign-in limit 30/5min, token refresh 150, verify 30, no CAPTCHA (NetFree), leaked-password check if available. Details: side-session-notes load-sec.md section 2.

- Kislev booklet (Moshe 23.11): do NOT close it early. Around 27 Kislev (~7.12.2026) tell the booklet department (local_5450a663) to rebuild it from the whole month incl. Chanukah, show Moshe, then publish + mail with Drive link before Rosh Chodesh Tevet.
- Name-circle states (22.11, Moshe: "not now, build it when there are many more members and duplicate combinations need it"): the mockup משרד\זמני\עיגולים-מצבים-הדמיה.png (4 outer blues x solid/dashed/double gold ring x thickness, 432 combos with 18 backgrounds). Raise when members approach ~60-100 or same-initial pairs repeat.
- Video image quota (19.11, remind at his next work session): the Canva image quota ran out, and the filter אתרוג blocks image.pollinations.ai. Ask him to open it (or wait for the Canva quota) for video v4.

**Older (verify before raising - many done since):**
**Waiting on Moshe's decision:**
- The new site-description wording (no "רשת חברתית" in it). Sent, not approved, not applied.
- The 7 extra ideas: quick share box, source card inside a message, auto-saved drafts, @ tagging list, hover card, "מחוברים עכשיו", "מה חדש מאז ביקורך".
- Who is invited to the closed tag "רקחות וטבחות". Until then only admins see it and threads with it are hidden.
- Which member gets the mail bridge switch.
- The marketing video: his 4 answers.

**Built but not verified live:**
- The AI assistant reading whole messages (Moshe's last screenshot still claimed a cut, before the second fix).
- First real PayPal purchase, from an account other than the seller's (PayPal refuses the seller paying himself).
- Mail bridge with a real email; replies by mail create no site notifications.
- Scroll reveal on all pages, credits default selection, glance-page members map, moved chat button.
- DONE: "בית המדרש במבט" is open to members (glance_members on; Moshe renamed windows: "מסילת הקשרים", "נדיבי לב"). Do not raise it again.

**Moshe asked to be reminded (27.11.2026):** add new kinds of reactions (likes) and change the existing ones, both in the chat and in the forum. Remind him in a later session, not on the same day, with a short proposal.

**Standing:** turn on Anthropic auto-reload once members really use Claude; keep the site guide updated with new features.

**Why:** he asked to be reminded, and he demands saving credits, so prefer one fresh worker on a cheaper model over waking the old departments.

Related: [[manager-only-channel]], [[ladaat-zero-cost-model]].

- 6.12 (סריקת צוות המודלים): בעתיד, לפני 500 חברים, להחליף את האזנת realtime של כל חבר לכל הטבלאות בלי מסנן (site/db.js:2149) בשידור לפי מקום או במסנן לפי חבר. זה עומס RLS כבד. לא דחוף ב-26 חברים.

14.12.2026 - Moshe asked to be reminded later (not now): (a) GitHub two-factor authentication before entering the backup keys; (b) check the Cerebras account billing tab (402, balance used up; our code has no auto-charge). He said he'd enter the GitHub backup keys "tomorrow" (14-15.12).

14.12.2026: DONE — GitHub backup secrets entered by Moshe (BACKUP_PASSPHRASE, SUPABASE_ACCESS_TOKEN = scoped token "github-backup", live project only, DB read-write + API keys read, never expires). Manual run #8 passed (5m13s). Still to remind: GitHub 2FA (Google sign-in now linked), Cerebras billing.

**15.12.2026, Moshe: "השאר אחר כך נטפל ונראה. תזכיר."** Remind later (not now): (3) greeting a member who is online, "הי, ערב טוב" (mockups ready from Nov); (4) the 8 forum-revival ideas; (6) "ספר פתוח", two columns, as a settings option; (7) explanation booklet awaiting final OK; (10) spirit guidelines v2 (28 items) awaiting his reading. Started now: 1 contacts+errors (local_fb72253f), 5 resume-point (local_d8e0777c), 8 DB indexes + 9 NetFree live (perf local_09b8a1fb), hover card (local_3c1beea5).

15.12.2026 night: Moshe said "אכן" to: tomorrow propose gentle ways to move conversation from private chats (77%) to the open beit midrash, and to bring back quiet members (יהונתן, ישראל, יואל).
