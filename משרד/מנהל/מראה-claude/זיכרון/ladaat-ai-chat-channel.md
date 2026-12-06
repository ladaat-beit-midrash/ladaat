---
name: ladaat-ai-chat-channel
description: "How the manager talks to members: in a chat named \"עוזר AI\", written as the AI assistant, never from Moshe's account"
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-22T13:54:29.199Z
---

Moshe, 18.11.2026: all of my communication with members goes in a chat between me and the member, and I write as "עוזר AI".

How to do it:
- Create a private space: `kind='chat'`, `is_public=false`, `name='עוזר AI'`, owner Moshe (`162a8d58-2614-47a8-a261-f93652c0f8a5`). The only member is the member himself (`space_members`).
- Posts go in with `author=null`, `by_ai=true`, `asked_by` set to Moshe.
- The first one, with Yossi, is space `5188713f-950d-439b-852e-cd72e195a127`. Reuse a member's existing "עוזר AI" chat if there is one.
- Read the member's replies through the DB, then report them to Moshe.

**Standing rule 23.11.2026 (Moshe):** every member contact / bug report (flag, AI chat, "פנייה להנהלה") gets a status update in the member's "עוזר AI" chat after it is handled; if a report is unclear, ask the member there and continue the conversation. Do this every time I close a contact (being automated via contacts "reply to member" + update-225).

**Why:** Moshe wants members to hear from the assistant, not from him personally. An earlier reply to Yossi was sent from Moshe's own DM, and he corrected that.

**How to apply:** for any reply or question to a member, use this channel. Moshe 19.11: no need to ask him first. Send member updates and replies in this channel directly, now and in future, and report to him after. Related: [[ladaat-member-bug-reports]].
