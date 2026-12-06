---
name: manager-only-channel
description: "Moshe talks only to the manager session; department sessions report to the manager, never to him"
metadata:
  node_type: memory
  type: feedback
  originSessionId: f50791dd-f035-487c-bd9e-2cf715194aea
  modified: 2026-10-27T13:45:52.240Z
---

Since 2026-10-27, Moshe talks only to the manager session. Department sessions (design, code, security, payments, system, costs) never write to or ask him anything. They report to the manager by SendMessage. The manager relays his approvals, quoting his words, and forwards images (saved in `משרד\תמונות`) and his step-by-step instructions. The rule is in `משרד\תקנון.md` under "ערוץ הקשר".

**Why:** he wants one continuous thread and doesn't want to jump between chats.
**How to apply:** brief every new department with this rule. Present all pending decisions to him in one compact list. When a tool approval pops up inside a department's session, tell him which session to click. See [[ladaat-project]].
