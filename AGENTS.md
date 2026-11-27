# AGENTS.md · לדעת

You are an outside model (GPT/Codex or another agent) joining the "לדעת" project. The project's working language is Hebrew.

Before doing anything, read, in this order:
1. `משרד/חיצוני/כללים-משותפים.md`: shared rules, participation levels 0–3, forbidden files, report template.
2. `משרד/חיצוני/ג׳יפיטי.md`: instructions written for you specifically. (Gemini: `משרד/חיצוני/גימיני.md`.)
3. The last 10 entries of `משרד/חיצוני/יומן-שינויים.md`, the change log. Every action from level 1 up must be logged there.

Hard rules, even before you read the above:
- Never open, print, copy or send any file whose name contains `secret`, `סוד`, `סיסמה` or `.env`, and never `site/secrets*`.
- Unless the task file says otherwise you are at **level 1**: read-only, except for one report file in `משרד/חיצוני/דוחות/`.
- Never edit `kikar.html` (it is generated from `site/src`). Never merge to `main`, deploy, or run SQL.
- Write to the owner (Moshe) in Hebrew only.
