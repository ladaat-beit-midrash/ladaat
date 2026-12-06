---
name: ladaat-member-bug-reports
description: "Moshe's rule - the manager handles every bug report members send to the management (contacts), not just reports them"
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-26T15:32:23.448Z
---

13.11.2026 Moshe: "אתה עובר על דיווחי באגים שחברים שלחו להנהלה? תגדיר שכן."

13.11 Moshe again: "תגדיר אצלך שכל פעם אחרי שאתה מתקן הפניה מסומנת כטופלה." I missed marking Yossi's spoiler request after its fix. Rule: the moment a fix for a member's request is live, run `update public.contacts set status='done' where id=...` (update-107 then notifies the member). When Moshe forwards a request in chat, first look up the matching contact id (status<>'done') so it gets closed too.

**Why:** members report bugs through "פנייה להנהלה" (public.contacts) and also complain in chats; he wants them fixed, not only listed.
**How to apply:** each time the manager check runs (משרד\מנהל\בדיקה.sql, also the 3x-daily scheduled task ladaat-site-check, which now SendMessages new reports to the manager), route every bug contact to a fixing worker, tell Moshe in one line, and after the fix mark the contact handled. Also watch member chat complaints Moshe forwards. See [[ladaat-chief-manager]].

Also (Moshe 15.11): approved AI-advisor items (public.ai_advice status approved) are handled like contacts - after the fix set status done, so they stop showing as open in "יועץ ה-AI".

**Bugs vs. suggestions (Moshe 24.11, standing):** a real bug (something broken) → fix right away and deploy, tell Moshe after. A member's suggestion or idea, or anything that changes the design → ask Moshe first, with a mockup, and say whether it fits the site's design spirit so far (כללי-עיצוב.md). Never build another person's suggestion without his OK. **Exception (Moshe 24.11):** requests from Moshe's own two accounts (משה לודמיר 162a8d58…, and "לדעת את השם" 50d832e4…) count as already approved, even suggestions and design changes: build them right away, no approval needed; a mockup only when the request asks for one. Close fixed bugs with `contact_fixed` (update-233: AI-chat message + "תוקן" notification).

**Reports given in the "עוזר AI" chat (Moshe 26.11, update-244):** no reply message. contact_fixed marks the member's own message "✓ טופל" (posts.done_at) plus a bell line. Write to him only if there is a question or a real detail (the p_note goes as a short AI reply under his message). Reports via the flag or "פנייה להנהלה" keep the old message + bell.

NOTE (15.11): in public.contacts an OPEN contact has status 'new' (not 'open'); query status <> 'done'.
