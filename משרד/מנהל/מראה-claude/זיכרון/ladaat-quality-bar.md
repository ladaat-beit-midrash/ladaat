---
name: ladaat-quality-bar
description: "Moshe (13.11) - workers not thorough enough; every fix must be verified on the exact surface reported and all its variants before \"done\""
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-13T03:27:05.335Z
---

13.11.2026, after the chat send button stayed white three times (fixed in the chat page but not the floating dock, then a stale-cache issue): "תעדכן דחוף את המפתחים שלך שאתה לא מספיק מקיף ואיכותי!"

Exception (13.11): quiet view and dark mode - "בשניהם אין צורך להשקיע". Don't spend checks or design effort on them.

**Why:** fixes were declared done after checking one variant; Moshe kept finding the same bug elsewhere.
**How to apply:** in every brief, require: reproduce on the exact surface Moshe showed; fix the root cause; check every variant (floating dock and full page, private/group chat, quiet view, dark mode, admin and member, old cached clients); report what was verified and what wasn't. Never tell Moshe "fixed" before that. See [[credit-saving-staffing]] (never save on real quality), [[ladaat-chief-manager]].
