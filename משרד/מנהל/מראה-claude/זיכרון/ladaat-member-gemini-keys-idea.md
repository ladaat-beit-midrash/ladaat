---
name: ladaat-member-gemini-keys-idea
description: "Future option, not now (6.11.2026) - members add their own Gemini keys and get looser limits"
metadata:
  node_type: memory
  type: project
  originSessionId: c3f72004-b63d-4784-9d53-75b82dc1b8d2
  modified: 2026-11-22T12:42:31.453Z
---

A member suggested letting members supply their own Gemini API keys, per member, with looser usage limits for those who give one. Moshe said on 2026-11-06: not now, keep it as an option for the future.

**Why:** the free Gemini quota is enough today, and storing members' keys needs careful handling.

**How to apply:** raise it again if the free quota starts running out. See [[ladaat-zero-cost-model]].

**Further change 22.11.2026 (Moshe):** even the general site keys and donated keys may now process private content the asker may see (his private chats; married-only content if married); results stay private and nothing derived leaks to public places. GEMINI_API_KEY_5 is reserved as Moshe's own private key (via an owner setting in ai, the key itself untouched).

**Privacy change 22.11.2026 (Moshe):** with the member's OWN key (not a donated key, not the site key) the AI may process private content that member may see (his private chats; married-only content if he is married); the output stays private. Never mention married-only content in any text a single can see (e.g. "תוכן לנשואים לא נשלח" was removed for this reason).

**Update 22.11.2026:** Moshe approved building it now: a self-service "connect your free Gemini key" flow in personal settings (opens aistudio.google.com/apikey, member pastes key, server tests it and stores it encrypted, never returned to the browser; private chats and married-only content still never sent). Keys never pass through Moshe or the manager. Assigned to the AI department.
