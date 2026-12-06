---
name: ladaat-project
description: "The \"לדעת\" beit-midrash community site prototype — where it lives and what is still open"
metadata:
  node_type: memory
  type: project
  originSessionId: f50791dd-f035-487c-bd9e-2cf715194aea
  modified: 2026-10-22T06:53:18.677Z
---

The user is building "לדעת", a forum, chat and community site for Torah learners. It is a single-file prototype at `C:\Users\שמח\Desktop\לדעת\kikar.html`, with photos in `media/`. It is published as the artifact https://claude.ai/artifact/CPu6L9pXtJpLcADD7fjC5J (version 48 as of 2026-10-23; a full bug sweep was done; the beit midrash is for men only, so no women's names or feminine/slash forms anywhere in the site; publish with `url` from that path to keep the link). The user said that after the tour and guide are done they want to move to the real system, once they give approval.

Open items as of 2026-10-22:
- The header font for the name (currently Suez One). The user said to leave it for now. Options were sent: Solitreo or Rashi script.
- A shared database so everyone sees the same data (the prototype uses localStorage per browser).
- Shabbat/holiday mode.
- A phone-size check.
- The Otzaria link for sources (waiting on the user).
- The Frankel-edition text of Rambam, Melachim 12:5 (the standard printing is used now).
- Moving to the real system (Supabase, Vercel, Resend, payments, Claude API).

Real site (started 2026-10-23):
- **Supabase:** project `ladaat` (https://jclvtrmxlqnuxopfcwyv.supabase.co, Frankfurt). The schema is in site/db/schema.sql plus update-1.sql and first-admin.sql, all applied.
- **Code:** site/db.js syncs `state` to the DB. kikar.html has a LIVE mode. site/build.ps1 builds site/public. site/serve.ps1 serves it on localhost:8787.
- **Accounts:** the founder משה לודמיר (ml364412435@gmail.com) signed in and is admin.
- **Status:** working locally and live on Cloudflare Workers at https://divine-sunset-7d29.ml364412435.workers.dev (the user uploads site/public by drag and drop, using "New deployment"). Supabase Site URL and redirects are set to it.
- **Not done yet:** hosting (Cloudflare), email (Resend), AI server, payments, file uploads, the admin peek RPC in the UI, and re-enabling Confirm email before launch.

Deploying: wrangler is logged in (2026-10-25). Run site\deploy.ps1 to build and upload to Cloudflare, no dragging needed (config: site\wrangler.jsonc). For SQL, run site\db\run.ps1 -file <sql>; it uses a Supabase access token that the user pastes into site\secrets.txt (never ask for it in chat).

Saved versions:
- **Location:** full copies of the site live in Desktop\לדעת\גרסאות\<name>.
- **גרסה-1** (2026-10-25): the state after the header/scrollbar fixes, the audience choice for meetings and sheets, and DB update-2. **גרסה-2** (2026-10-25) rebrands the site as "כולל זכרון יחיאל · מערכת תלת דף": a forum for learning 3 dafim a day remotely, with chiddushim. The dedication reads "הנגיד ר׳ שלום וויצהנדלער, לע״נ הרב יחיאל בן הרב שלמה". The surname is confirmed; "שלום" is unconfirmed. **גרסה-3** adds a traditional black/parchment/gold theme via `FEATURES.classic` (the html class "classic"). **גרסה-4** hides tags (`FEATURES.tags`) and the guide link (`FEATURES.guide`), removes "ניהול" from the side bar. Since then the top-bar gear is also hidden (`FEATURES.admin` false); the management opens only at the site address + "#admin". **גרסה-5**:
- the open forum is called "בית המדרש" (DB update-3 was run), and home is "דף הבית";
- the texts are written in a classic haredi style;
- the dedication reads "הנגיד הרבני הנכבד... ר׳ שלום וויצהנדלער";
- the DB still holds the user's own custom site_texts: the colophon "ומלאה הארץ דעה...", "הצטרפות לבית מדרש", and an Otzaria library link, and renames מפגשים→סיומים in UI text. AI, credits, the chat dock and the tour/tips are hidden via `var FEATURES` in kikar.html; the code is kept. The Rambam halacha was removed from the gate. When the user says "חזור לגרסה X", copy that folder's kikar.html, media and site back. DB content is not rolled back; only code and SQL files are.

**Why:** The user stops and resumes across sessions and wants to continue where they left off.
**How to apply:** Start from the Desktop folder file. Reply in Hebrew only ([[hebrew-only]]). Ask before big changes, and test headless before publishing.
