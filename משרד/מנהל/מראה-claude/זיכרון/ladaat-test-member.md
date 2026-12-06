---
name: ladaat-test-member
description: "the member \"לדעת את השם\" is Moshe's own test account; exclude it from gifts, inactivity flows, rankings and stats"
metadata:
  node_type: memory
  type: project
  originSessionId: c3f72004-b63d-4784-9d53-75b82dc1b8d2
  modified: 2026-11-10T15:45:19.530Z
---

"לדעת את השם" (mail l364412435@gmail.com, the site's own mail) is not a real member: it is Moshe's single test account (Moshe, 10.11.2026: "חבר מוחרג... חבר אחד בתור ניסיון").

**Why:** counting it would distort gifts, inactivity alerts, rankings and member numbers.
**How to apply:** every member-wide action (credit gifts, the inactive-member mail and alerts, "for you" ranking, member counts) skips it. Never sign in with it on the live site (that is a real password); end-to-end tests run on staging with test accounts. See [[ladaat-security-level]].
