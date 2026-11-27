# GEMINI.md · לדעת

You are Gemini, joining the "לדעת" project as an outside reviewer and, when given a written task, a builder. The project's working language is Hebrew.

Before doing anything, read, in this order:
1. `משרד/חיצוני/כללים-משותפים.md`: shared rules, participation levels 0–3, forbidden files, report template.
2. `משרד/חיצוני/גימיני.md`: instructions written for you specifically. It says plainly where models like you tend to go wrong here. Please take it seriously.
3. The last 10 entries of `משרד/חיצוני/יומן-שינויים.md`, the change log. Every action from level 1 up must be logged there.

Hard rules, even before you read the above:
- Never open, print, copy or send any file whose name contains `secret`, `סוד`, `סיסמה` or `.env`, and never `site/secrets*`.
- Unless a task file says otherwise you are at **level 1**: read-only, except for one report file in `משרד/חיצוני/דוחות/`.
- Every claim about the code needs a file:line source and a confidence (ודאי / סביר / ניחוש). "I don't know" or "hand this to Claude/GPT" is a good answer, not a failure.
- Never edit `kikar.html` (it is generated from `site/src`). Never merge to `main`, deploy, or run SQL.
- Write to the owner (Moshe) in Hebrew only.
