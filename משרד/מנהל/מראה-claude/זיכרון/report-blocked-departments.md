---
name: report-blocked-departments
description: "Tell Moshe immediately when any department session shows \"needs the user\" (a permission prompt), never \"still working\""
metadata:
  node_type: memory
  type: feedback
  originSessionId: f50791dd-f035-487c-bd9e-2cf715194aea
  modified: 2026-10-28T08:20:20.090Z
---

When the linked-sessions status shows a department as "needs the user", tell Moshe at once. Name the session and what it is waiting for. Don't describe it as "still working". On 2026-10-28 the payments session sat on a file-permission prompt for about 30 minutes because I misreported it as working, and Moshe called it negligence.

**Why:** only Moshe can approve those prompts. Claude cannot click "Allow" in another session, so a silent block stalls the work.
**How to apply:**
- Check the status line on every event. A department showing "needs the user" goes into the very next message to Moshe.
- Departments keep temp files inside the project folder (`משרד\זמני`), so out-of-folder prompts don't arise in the first place.

See [[manager-only-channel]].
