---
name: ladaat-office-tasks
description: "Admin page \"המשרד\" (update-252, 27.11) - office_map in settings, office_tasks table; the watcher wakes the chief on status='new'; route to the department and set status='doing'"
metadata:
  node_type: memory
  type: project
  originSessionId: c63c2295-7b4f-43e0-8e33-a09e0d750bf3
  modified: 2026-11-27T04:20:19.958Z
---

Moshe (27.11.2026): "פתח לזה (מפת המשרד) קישור בהנהלה באתר, ושיוכלו לשלוח משם משימות למחלקות". Built by תוכן ותקשורת, commit ac44a40, update-252 live.

- `settings.office_map` (admin-only read): the departments shown on the page. Update it in SQL when departments change (it is the "online" map; no deploy needed). The local `משרד\מנהל\מפת-המשרד.html` is the technical map (its non-site colors are Moshe's choice).
- `office_tasks` (id, dept, body, sent_by, sent_at, status new/doing/done, status_at, note), admin-only RLS. dept ids: design, ai, qa, security, content, order, profile.
- `משרד\מנהל\מעקב-פניות-משה.ps1` now also prints every office_tasks row with status='new' ("משימה למחלקה <dept> | id | time | text"). On waking: SendMessage the task to that department, then `update office_tasks set status='doing', status_at=now() where id=...`, and later 'done' with a note. Otherwise the watcher wakes again on the same task.

**Stage 2 (update-253, 27.11):** the page shows the technical map (its own design, Moshe's choice) and a chat beside every box: `office_chat` (id, node e.g. chief/design/qa.nightly, side moshe|office, body, by_id, at, status new|seen). The watcher prints every side='moshe' status='new' row ("צ'אט המשרד <node> | id | ..."). On waking: answer yourself if node=chief, else ask that department; then write the answer as service role: `insert into office_chat (node, side, body, status) values ('<node>', 'office', '<answer>', 'seen')` and `update office_chat set status='seen' where id=<id>`. The page writes `settings.office_open` every 30s while open; the watcher then checks every 5s instead of 30s.

Related: [[ladaat-departments-27-11]], [[ladaat-handover-27-11]].
