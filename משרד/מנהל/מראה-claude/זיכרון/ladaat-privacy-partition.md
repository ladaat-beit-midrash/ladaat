---
name: ladaat-privacy-partition
description: Moshe 24.11 - hermetic wall between private forums and members without access; every new notification/tag/search path gets member_sees_space + thread_open_to + a privacy-leaks.js case
metadata:
  node_type: memory
  type: feedback
  originSessionId: 2fa9eb28-7a61-497a-a40c-8c058dc65f01
  modified: 2026-11-24T19:10:26.337Z
---

Moshe (24.11.2026): "שתהיה אבטחה הרמטית, עם מחיצה בין הפורומים הפרטיים לחברים שאין להם הרשאה."

Anything new that sends a notification, handles a tag (@), or searches must check two things in SQL, explicitly: `member_sees_space(member, space)` and `thread_open_to(thread, member)`. That holds even though `note_send` already filters through `note_visible_to` (update-57). Each such feature also gets a case in `site/tools/tests/privacy-leaks.js`: a single member tagged in married or closed content gets 0 notifications. Add a control case too: an allowed member does get it, otherwise the test is blind.

**Why:** update-241 (a tag in a reply on a margin note) was held by the manager over a feared leak of the title and words to a member outside the space.

**How to apply:** I may not run SQL on staging (blocked), so the manager installs and runs the test. Related: [[ladaat-security-level]], [[ladaat-circles-married]].
