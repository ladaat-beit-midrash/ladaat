---
name: ladaat-check-before-claiming
description: "before telling Moshe a department/worker missed a task, check git log and its transcript; an idle status proves nothing"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7b7c8acf-e62c-4f51-b4bd-0bc877c1db48
  modified: 2026-12-14T11:53:58.589Z
---

27.11.2026: the chief told Moshe "the task didn't reach the worker" because the design worker looked idle. In fact the worker had built it hours earlier (b7aa300, 10:48) from the department's relay. Moshe was upset ("זה לא אמור להיות!! תתקן את כל הווריאציות").

**Why:** a wrong report about the office costs Moshe trust, and he asks for a fix for something that never broke.
14.12.2026, same lesson: the tests worker sent the chief 9 member requests "needing a decision" by their contacts status=new; most (tagging, "השב", mailto) were already decided and live, and its own two fixes were already deployed (b34c26b). contacts.status stays "new" after a fix, so it proves nothing.

**How to apply:** before saying a task is missing or stuck, or passing an item on as open or needing a decision, read `git log` for the area and the session's transcript (`list_events`). Send tasks straight to the worker that does them; each worker answers "קיבלתי" on receipt and reports its commit directly to the chief. Related: [[ladaat-new-chief-27-11]], [[ladaat-quality-bar]].
