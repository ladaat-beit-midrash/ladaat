---
name: ladaat-show-with-arrows
description: Moshe reads no English; for any screen he must act on (Cloudflare, Google), mark his own screenshot with numbered red arrows
metadata:
  type: feedback
---

Moshe (26.11.2026): "תבין, אני לא יודע אנגלית. מבחינתי אני אלף-בית הכי טוב שתראה לי עם חיצים." When he has to click through an English screen, take his screenshot and draw numbered red circles + arrows + a short Hebrew label per step (tool: משרד\זמני\cf-arrows.js, mark(x, y, n, tx, ty, label) on cf-shot.png), send it with SendUserFile, one or two steps at a time, and ask for the next screenshot.

**Why:** a 45-minute Cloudflare token setup went in circles while the steps were in words with English button names.
**How to apply:** never only describe English buttons; also: the ▷ run button does not always show — always give "copy, paste in the terminal, Enter"; in his PowerShell npx is blocked, use `& "C:\Program Files\nodejs\npx.cmd"`. Related: [[ladaat-sessions-hebrew]], [[hebrew-rtl-formatting]].
