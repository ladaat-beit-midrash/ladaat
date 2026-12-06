---
name: ladaat-brand-and-reminders
description: "The site's brand is only \"לדעת\", blue, with the current wording; Moshe's own pending tasks to remind him about"
metadata:
  node_type: memory
  type: project
  originSessionId: f50791dd-f035-487c-bd9e-2cf715194aea
  modified: 2026-10-28T01:41:59.959Z
---

**Brand (since 2026-10-27):**
- The site is only "לדעת", in the current blue design with the current wording.
- The motto is "ולא יהיה עסק כל העולם אלא לדעת את ה׳".
- The logo will be a round seal with "לדעת" in the center and the motto around the ring, in the blue palette. It is not yet approved.
- A trial animation: a white shimmer on the letter outlines of the top-bar "לדעת", then on the motto. Moshe will judge it live.

**Reminders for Moshe** (he said he'll do these later and asked to be reminded):
1. Paste the fixed PayPal function in Supabase › Edge Functions › paypal, then redeploy. The payments department then retests with a 5 ₪ sandbox purchase, and after that the site goes Live.
2. Sign up to Resend, create a sending-only key, and save it as `RESEND_API_KEY` in Supabase secrets. Then paste the `mail` function (`site\functions\mail\index.ts`) and turn off Verify JWT.
2b. (2026-10-28) Email is paused by Moshe and he'll resume another time. Already done: Resend works and the `mail` function is deployed. A test email reached only Moshe, because the onboarding sender can't reach others. Pending:
   - approve the new gate-style email design (preview in `משרד\תמונות\מייל-חדש.png`);
   - upload `media\mail-brand.png` with a site deploy;
   - paste the new `mail` code;
   - open a dedicated Gmail account (his first choice of name was taken) for Gmail SMTP sending with an app password, the alternative to buying a domain.
2c. (2026-10-28) AI hybrid is live but OFF (update-14 ran, bundle deployed). Moshe will do it "maybe tomorrow": create the GEMINI_API_KEY and ANTHROPIC_API_KEY, paste `site\functions\ai\index.ts` into the `ai` function, then explicitly say to turn FEATURES.ai on.
3. Buy a domain (about 8 ₪/month), so emails can reach all members.

**How to apply:** remind him briefly when he returns or asks what's left. See [[manager-only-channel]] and [[design-vs-system-versions]].
