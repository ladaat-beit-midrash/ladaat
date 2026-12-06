---
name: ladaat-circles-married
description: "Moshe's decisions (7.11.2026) on members' circles and married-only content; singles must never know"
metadata:
  node_type: memory
  type: project
  originSessionId: c3f72004-b63d-4784-9d53-75b82dc1b8d2
  modified: 2026-11-07T21:43:58.073Z
---

Members build their own circles, each with a permanent chat and forum, and members of a circle know they are in it. Circles come first when tagging or inviting, and their content shows first in feeds. Married-only content applies both to threads (by tag) and to groups, chats and forums. Marital status is set ONLY by the admin, quietly. A member who is single never sees this content, the option, or any hint that it exists.

**Why:** a friends' network with married and single members. Moshe was emphatic: "בלי שהוא יראה אופציה כזו, או ידע שהוא מוחרג בשום פנים ואופן".

**How to apply:** enforce it in the database rules and in every content path (mail, bridge, stats, search, AI, realtime), not only in the UI. Built by the worker "circles". The honest limit: a married member can still repeat things outside the site. See [[ladaat-identity-wording]].

**Hermetic wall (Moshe 24.11.2026):** "אבטחה הרמטית, עם מחיצה בין הפורומים הפרטיים לחברים שאין להם הרשאה." Every new notification, tag, search or AI path checks member_sees_space AND thread_open_to for the recipient, and gets a case in privacy-leaks.js before going live.
