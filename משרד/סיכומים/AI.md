# AI department: handoff (2026-10-28)

Edge functions are now deployed by the department itself (rule in תקנון.md), with no pasting by Moshe:
`& ".\site\deploy-functions.ps1" -name ai`, and `-name sources` for the library function.
The manager deployed ai v8 (the invite version) on 2026-10-28.

Test tools now live in the project, as the manager asked (`משרד\זמני\ai-tests`):
- Server tests: `node --no-warnings משרד\זמני\ai-tests\srvtest\run.mjs site\functions\ai\index.ts`, and `run-sources.mjs site\functions\sources\index.ts` against the real library.
- Browser test copy: preview `ai-test` in `.claude/launch.json` (port 8791). It serves kikar.html with the AI on and a fake AI.

## The smart advisor ("יועץ חכם"): BUILT and TESTED locally. NOT live
Approved by Moshe on 2026-10-28.

**What it does:**
- Once a week it reviews the open spaces: activity per forum, threads with no reply for 2+ days, members silent for 21 days, active threads, untagged threads, and the past week's client errors. Names are masked.
- It runs from an admin's visit. It never runs on Shabbat or a holiday (`aiAuto` → `quietNow`). The week is counted from the last suggestions, so two admins don't both run it.
- It asks Gemini (the new kind `advise`: admin-only, automatic, free, up to 60k characters) for up to 8 suggestions.
- Every suggestion is checked before it is shown:
  - **tag:** an open thread, and only a tag that already exists.
  - **pin:** an open thread that isn't pinned yet.
  - **remind:** only members who really are inactive, and a message of at most 300 characters, with the names put back.
  - **setting:** only `allowPublic`, `auto:flag`, `auto:tags` or `auto:chazara`. Privacy settings are never on the list.
  - **design, code, note:** text only.
- **The management screen `__advice`** (admin card "היועץ החכם", with a count): "לבצע" / "לדחות" on each suggestion, a "סקירה עכשיו" button, the week's site errors, and a history of decisions.
  - "לבצע" carries out a tag, a pin, a reminder notification or a setting.
  - For design and code it only sets the status to `approved`. Nothing in the site changes.
- **The manager reads the approved design and code suggestions with:**
  `select title, why, created_at from ai_advice where kind in ('design','code') and status = 'approved' order by created_at;`
- **Switches:** its own row in the AI settings (on/off, plus weekly automatic), all behind `FEATURES.ai`.

**Files:**
- `site/db/update-18.sql`:
  - `ai_advice` (admins only).
  - `client_errors`: members insert their own rows, admins read them, at most 20 an hour per member, and rows older than 60 days are pruned.
  - Revert: `update-18-revert.sql`.
- `site/db.js`:
  - Loads `ai_advice` and `client_errors` for admins. If update-18 hasn't run, they read as empty, so sign-in still works.
  - Syncs `ai_advice`.
  - New `logError()`: each message once a visit, at most 10.
  - Backup: `site/db.before-advisor.js`.
- `kikar.html`:
  - New: `adviceStats`, `runAdvisor`, `adviceDo`, `renderAdvice`, and the route `__advice`.
  - On the live site, `window` error and promise-rejection handlers call `logError`.
  - Backup: `משרד\ארכיון\לפני-הגיט\גיבוי-kikar-before-advisor.html`.
- `site/functions/ai/index.ts`: the kind `advise` is added (Gemini, admin-only, automatic). The 32 server checks pass.

**Tests:**
- A local copy with a fake AI.
- It ran by itself on the admin's visit. The prompt had no real names and no private spaces.
- 3 valid suggestions were kept. Dropped: the privacy setting `maskNames`, a tag that doesn't exist, an unknown type, and a reminder to members who are active.
- "לבצע" on a tag: the thread got it. On the setting: `auto:flag` turned on. On code: recorded as "הועבר למנהל".
- "לדחות" works, and so do "סקירה עכשיו" and the switch (off hides the card). No console errors.

**Not tested:**
- Carrying out a reminder, since the seed has no inactive member.
- Error logging on the live site.
- update-18 on the real DB.

## Moshe's decisions (via the manager)
"אל תשלח שיחות, אלא א"כ החבר יאשר זאת (-בחלון קופץ). בנוסף, תעשה שזה יהיה בדברים ה'פשוטים', אך בדברים המורכבים יותר או העמוקים יותר יהיה חיבור לאנתרופיק ... תפעיל את כל ארבעתם."
- **Hybrid.** Simple tasks go to Gemini (free); deep tasks go to Claude Sonnet, paid by credits. Any task can be moved in the management screen.
- **Credits, PayPal and the Anthropic pool stay.**
- **Privacy:**
  - Open spaces only, with member names hidden (they become "חבר 1", "חבר 2"...).
  - A private forum or chat goes out only after the member approves a popup, every time, for both providers.
  - Join applications and emails are never sent.
- **All 4 new features are on:** daf, chazara, title, flag.

## Status: BUILT and TESTED locally. NOT live
- Nothing is deployed and update-14 has not been run.
- The AI is still hidden on the site (`FEATURES.ai = false`). Turning it on is Moshe's decision.

## The 12 tasks (default route)
| kind | What it does | Route | Trigger |
|---|---|---|---|
| tags | Proposes tags for open threads | Gemini | by hand, or automatically twice a day from an admin's visit |
| learn | Learns the open forums and proposes style rules | Gemini | by hand, or automatically once a week from an admin's visit |
| title | Suggests a title in the new-thread form | Gemini | on demand |
| flag | Reads each new post in an open space; suspect ones are sent to the admins as a notification. Nothing is deleted | Gemini | automatic |
| chazara | 5 review questions on today's 3 dafim. Made once a day on the server and kept (`ai_cache`) | Gemini | automatic on the home page, or a button |
| daf | Short explanation of a pasted passage | Gemini | on demand (the "ביאור קטע מהדף" window) |
| dafdeep | Deep study of a passage | Claude | on demand (same window) |
| ask, post, summary, sheet, digest | as before | Claude | on demand |
- "הלימוד היום": the admin sets the tractate, the starting daf and the start date in the AI settings, and the site counts 3 dafim a day from there.

## Files (revert = copy the backup back)
| File | What changed | Backup / revert |
|---|---|---|
| `site/functions/ai/index.ts` | Routes for all 12 tasks, switches, the privacy check (spaces + consent, checked with the member's own access), the Gemini quota (site per day / reserve for automatic tasks / per member / per minute, with a calm "busy"), one retry on Google 429, the server writes AI posts, flag notifies the admins, the chazara cache, and a size limit on free prompts | `site/functions/ai/index.before-ai2.ts` |
| `site/db/update-14.sql` | `ai_cache`; posts policies: members can no longer insert or edit `by_ai` posts (closes L7); `ai_gemini_today()` | `update-14-revert.sql` |
| `site/db.js` | AI posts are no longer written by the browser; `ai()` turns space names into DB ids | `site/db.before-ai2.js` |
| `kikar.html` | AI_ROUTES / AI_AUTO; `billing()` default `gemini-3.5-flash-lite` (it replaces 3.6-flash unless the admin chose that one); name hiding (`aiBegin` / `aiName` / `aiText` / `aiSend`); the consent popup (`aiGate`, `aiConsentModal`); `aiFeat` / `aiAuto` switches; the new features (`suggestTitle`, `aiCheckPost`, `learnPanel` / `loadChazara`, `dafModal`, `aiAutoAdmin`); the AI settings got the tasks table, quota caps, privacy and daily learning; the ledger panel "מי מבצע כל משימה" covers all 12 | `משרד\ארכיון\לפני-הגיט\גיבוי-kikar-before-ai2.html` |
| `.claude/launch.json` | Added `ai-test` (local test server in the scratchpad) | remove the entry |

## Tests
- **Server: 32/32 ok.**
  - Node, with fake Supabase, Gemini and Anthropic.
  - Script: scratchpad `srvtest/run.mjs <path to index.ts>`.
  - Covers routing, admin-only kinds, consent, other people's private spaces, the switches and master switch, the server-written post with names restored, flag notifications, the cache, every cap, the busy minute, Google 429, no credits, and a missing key.
- **Browser** (a local copy with the AI on and a fake AI):
  - The settings sections render and save.
  - "הלימוד היום" shows the correct dafim, and the review questions load by themselves.
  - Automatic learn runs, with no real names and no private spaces in the prompt.
  - Private-forum ask: the popup appears, nothing is sent before approval, cancel sends nothing, approve sends masked names, and the answer comes back unmasked.
  - All-spaces summary: the popup appears.
  - AI post in an open thread: no popup, and the name in the request is hidden.
  - A new reply sends a flag check, with names hidden.
  - Title suggestion fills the title.
  - Short and deep explanations work, and the costs show.
  - Switching off title and chazara hides their buttons.
  - The ledger shows 12 routes and the Gemini model.
  - The digest paragraph works.
  - No console errors.
- **Not tested:**
  - Real calls to Gemini or Claude (no keys yet).
  - The real database policies (update-14 has not been run).
  - The sheet window, beyond its button switch.

## Known limits
- Name hiding covers authors, quotes and full names written in the text. A first name alone ("איתמר") in a post is not hidden.
- The privacy check trusts the browser to declare which spaces the text came from. That guards against slips, not against a member who deliberately pastes private text.
- Gemini's free numbers (~500/day and 10/min on Flash-Lite) come from a third-party table. Confirm them on AI Studio › Rate limit.
- The automatic admin tasks run only when an admin opens the site, because there is no server timer.
- The quota day is Pacific time, so it resets around 10:00 in Israel.

## To go live (the manager)
1. `site\db\run.ps1 -file site\db\update-14.sql` (revert: `update-14-revert.sql`)
2. Moshe adds the secrets `GEMINI_API_KEY` and `ANTHROPIC_API_KEY`, and pastes the new `ai` function in the dashboard.
3. Build and deploy, coordinated with design.
4. Only when Moshe says so: `FEATURES.ai = true`.
5. In the AI settings, fill in "הלימוד היומי".
