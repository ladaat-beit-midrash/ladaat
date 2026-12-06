---
name: ladaat-gemini-extra-keys
description: "When Gemini usage nears its free cap, tell Moshe - he will provide additional Google/Gemini keys"
metadata:
  node_type: memory
  type: project
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-13T01:20:05.980Z
---

13.11.2026 Moshe: "אם אתה רואה שמגיעים לתקרה של שליחת ההודעות לג'מיני תעדכן אותי ואתן לך מפתחות נוספים."

**Why:** the site runs on the free Gemini quota (gate ai_gemini_take); the strong model hit 18/18 on 12.11 (calibration + monthly digest).
**How to apply:** משרד\מנהל\בדיקה.sql has (or will have) a 'limit gemini' row at >80% or on refusals; when it appears, tell Moshe in one line and ask for an extra key. He pastes keys himself; never read site\secrets.txt. Related: [[ladaat-member-gemini-keys-idea]], [[ladaat-zero-cost-model]].

Moshe 15.11: use the existing Gemini keys; tell him when daily use reaches 80% of the total quota (not before). He also wants keys for other FREE AI models that advance the site (Groq, OpenRouter free, Mistral, Cloudflare Workers AI) - integration is post-reset work; give him a hidden-input script like set-gemini.ps1, never take keys in chat.

Moshe 15.11 (strong wish): push as much work as possible to the free AI models - every worker delegates code drafts/tests/scans via node site/tools/ai-team.js and reviews the diffs; weekly scheduled task ladaat-ai-team-weekly (Sun 12:30) runs bug / core+security / creative scans with all models.
