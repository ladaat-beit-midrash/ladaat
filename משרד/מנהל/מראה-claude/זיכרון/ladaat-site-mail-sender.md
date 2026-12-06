---
name: ladaat-site-mail-sender
description: "Every mail on the site's behalf goes from the site's own account and is signed \"בית המדרש ״לדעת״\", never from or by Moshe"
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-18T23:51:43.926Z
---

Moshe, 19.11.2026: all messages on the site's behalf must be sent from the "לדעת" mail account, never from his own Gmail. Invitations show only "בית המדרש ״לדעת״" as the inviter, never "משה".

How to send: the mail function's management-only "direct" mode, through `site/tools/mail-direct.js` (being built 19.11). The Gmail connector belongs to Moshe's personal account, so it must not be used for site mail.

**Why:** the site speaks as the beit midrash, not as a person. Same idea as [[ladaat-ai-chat-channel]].

**How to apply:** show Moshe the wording first. Then send from the site account, signed "בית המדרש ״לדעת״".
