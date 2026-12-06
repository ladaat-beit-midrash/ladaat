---
name: ladaat-manager-replacement
description: "Moshe 27.11 - how to replace the chief manager next time (משרד\\מנהל\\הנחיות-החלפת-מנהל.md): Moshe opens the new chief himself, the new chief reopens every continuing department, the old one is archived the same day"
metadata:
  node_type: memory
  type: feedback
  originSessionId: c63c2295-7b4f-43e0-8e33-a09e0d750bf3
  modified: 2026-11-27T05:04:51.524Z
---

Rule written 27.11.2026 after Moshe asked "למה עדיין מגיעים אליך הודעות? אתה כבר פוטרת!". Full text: `משרד\מנהל\הנחיות-החלפת-מנהל.md`.

In the app every session reports to the session that started it, and archiving a session also archives its idle side sessions. So:
1. The outgoing chief writes `משרד\מנהל\העברת-מנהל-<date>.md`; every department updates its handover file.
2. Moshe opens the new chief himself (new session in the same folder, paste the first message) — not the outgoing chief.
3. The new chief reopens every continuing department himself, from its handover file, and tells every still-open session "the chief is now <id>".
4. Before archiving the outgoing chief: anything that must live on (the chief, "פרופיל אישי של משה") is detached with `detach_session` ("Detach to top level"), or it is archived together with it.
5. The outgoing chief stops its contact watcher and is archived the same day. Only the new chief runs `מעקב-פניות-משה.ps1`.

**Latest handover document:** `משרד\מנהל\העברת-מנהל-27-11-ב.md` (written by local_c9c04732 on 27.11; section 6 is the first message Moshe pastes). Update it before every replacement.

**27.11:** the chief local_c9c04732 detached itself to top level (it was started by local_8e2bded0) and asked the old chief to detach the profile session before archiving. Related: [[ladaat-handover-27-11]], [[ladaat-departments-27-11]], [[ladaat-full-handover]].
