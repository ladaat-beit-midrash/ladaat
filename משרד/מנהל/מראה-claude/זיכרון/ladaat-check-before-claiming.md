---
name: ladaat-check-before-claiming
description: "before telling Moshe a department/worker missed a task, check git log and its transcript; an idle status proves nothing"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7b7c8acf-e62c-4f51-b4bd-0bc877c1db48
  modified: 2026-11-27T10:54:08.414Z
---

27.11.2026: the chief told Moshe "the task didn't reach the worker" because the design worker looked idle. In fact the worker had built it hours earlier (b7aa300, 10:48) from the department's relay. Moshe was upset ("זה לא אמור להיות!! תתקן את כל הווריאציות").

**Why:** a wrong report about the office costs Moshe trust, and he asks for a fix for something that never broke.
**How to apply:** before saying a task is missing or stuck, read `git log` for the area and the session's transcript (`list_events`). Send tasks straight to the worker that does them; each worker answers "קיבלתי" on receipt and reports its commit directly to the chief. Related: [[ladaat-new-chief-27-11]], [[ladaat-quality-bar]].
