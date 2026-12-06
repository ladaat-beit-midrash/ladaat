---
name: ladaat-new-chief-27-11
description: "from 27.11.2026 (morning) the chief is local_e2556a44-67af-4563-bf77-2b2a5765c304 ('מנהל ראשי לדעת'); never archive departments on a handover - Moshe needs them open"
metadata:
  node_type: memory
  type: project
  originSessionId: 7b7c8acf-e62c-4f51-b4bd-0bc877c1db48
  modified: 2026-11-27T11:46:23.980Z
---

Chief manager of "לדעת" from 27.11.2026, about 08:00: `local_e2556a44-67af-4563-bf77-2b2a5765c304`, titled "מנהל ראשי לדעת", opened by Moshe himself. Before it: `local_c9c04732`, and before that `local_8e2bded0`. The scheduled tasks point to the new id.

On 27.11 this chief archived six idle departments (design, tests, booklet+mail, order/archive, security, admin-office), reading Moshe's "רק אם יש תועלת" as "only keep departments that have work". Moshe answered: "למה סגרת את כל המחלקות? כל המחלקות שסגרת היו נצרכות. תחזיר אותם מיד. תפסיק להיות כזה אגרסיבי." They were unarchived within minutes.

Later on 27.11 he added: the departments in `משרד\מנהל\מפת-המשרד.html` (the office map) are permanent and stay open even when idle, "so that the moment a task comes they continue on the existing line". New workers are opened under them, as sub-departments. Nothing is deleted. The app cannot move a session under another, so a department session starts its own sub-workers.

Final structure, Moshe approved 27.11 ("מאשר"): one session per department, no department head over a worker. The shorter session stayed. The office group "משרד לדעת" in the sidebar holds:
- עיצוב ודף הבית `local_f4225412`
- בדיקות `local_ebf3b50d`
- אבטחה ופרטיות `local_1761180f`
- ניהול ודף המשרד `local_f734b45f`
- סדר וארכיון `local_0adcf553`
- חוברת ומיילים `local_c43245c1`
- עוזר AI, split by task type and started under the chief: מקורות וחיפוש `local_b55e5027`, איכות התשובה `local_2dd31ef6`, ממשק `local_49626fa0`
- פרופיל משה `local_4c876199`

Office map: on every structure change, the chief updates `משרד\מנהל\מבנה-המשרד.json`, runs `node site\tools\office-map-sync.js` and the SQL in the same step. The site check (3 times a day) runs the same as a safety net.

**Why:** Moshe wants every department to stay open and available. Archiving is his call, never a cleanup step for the chief.
**How to apply:** on a handover, keep all departments open and only tell them the new chief's id. Archive a department only when Moshe names it explicitly. When an instruction of his is ambiguous, choose the less destructive reading or ask in one line. Related: [[ladaat-manager-replacement]], [[ladaat-departments-27-11]].
