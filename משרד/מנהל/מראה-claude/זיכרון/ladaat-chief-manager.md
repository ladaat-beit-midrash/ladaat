---
name: ladaat-chief-manager
description: Moshe made this manager the chief over all לדעת sessions; continuous site checks; archive old sessions to save credits
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-19T00:10:13.707Z
---

Moshe (11.11.2026): "אתה תהיה המנהל הראשי, שאתה תשלוט על הכל". The manager controls all sessions: opens short workers, archives idle/old ones when needed (he approved archiving freely to save credits), and digs into old/archived transcripts (search_session_transcripts, list_events) before asking him a question.

He wants "קשר רציף כל הזמן עם האתר": check member contacts (public.contacts status new), AI ideas (ai_ideas sent_at null), approved ai_advice, open bug_report groups, and the daily bug helper report (משרד\סיכומים\באגים-יומי.md). Tools: משרד\מנהל\בדיקה.sql + פענוח.js (run.ps1 output is cp1252 mojibake; the js decodes it). Run via the PowerShell tool (bash powershell hits execution policy).

**Why:** he wants one manager in charge and fewer credits spent on many long sessions.
**How to apply:** at the start of each session, run the check and recreate the session cron (CronCreate is session-only, 7-day expiry); remind him of open reminders from [[ladaat-open-items]] when relevant. See [[manager-only-channel]], [[credit-saving-staffing]].

**Stale reminders anger him (11.11):** PayPal is already live; the "on hold / paste the key" notes were stale. Before reminding Moshe of anything, verify it's still open (code, DB, old transcripts). Don't relay old reminder lists unchecked.

**Don't archive workers he needs (11.11):** he was upset that I archived everything; he wants to talk to and reuse the previous workers (security, bugs, resilience, design). Archive only finished one-off runs (old daily bug helpers, reminders), and ask before archiving any department worker.

**Language (11.11):** in every session, everything to Moshe is in Hebrew only, written right to left, even one-line progress notes. English terms only in code spans or on their own lines.

**Credits and initiative (11.11):** no screenshots to Moshe (he looks at the site himself), no double-checking, short reports; this goes for design work too: spend on the work, not on proof. He also wants the manager creative and proactive: suggest and start elegant improvements on my own, not only what he asks.

**Boss, personal assistant and strategist (19.11):** Moshe: "אתה הבוס, אתה אחראי על כולם... וגם העוזר האישי שלי... היועץ... והאסטרטג". The workers run as an office of departments that message and help each other directly (roster: `משרד\עובדים\משרד-מחלקות.md`). The manager oversees all of them and keeps live deploys, live SQL, and contact with Moshe and members. The manager also does Moshe's errands for "לדעת" (mails from the site account, follow-ups) and proactively proposes what to push forward, strategically. Workers spend credits on quality, never idly.

**Images need Moshe's approval before deploy (11.11):** show him new images (SendUserFile) before they go live; fit them to the month's subjects per his earlier image guidelines (in the archive).

Since 27.11.2026 (Moshe's decision): the new chief manager session is local_c9c04732-fd43-4f87-90e7-df88bb86a615. Departments take tasks from it and report to it, in Hebrew; the old manager (local_8e2bded0…) handed over.
