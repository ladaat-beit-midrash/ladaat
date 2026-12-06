---
name: ladaat-resume-after-credits
description: One-time: re-enable the paused לדעת scheduled scans and run the full scan Moshe asked for, after the credit reset
---

Project folder: C:\Users\שמח\Desktop\לדעת (Windows). Load SendMessage via ToolSearch ("select:SendMessage") if needed.
Moshe wants the scans to run on this week's leftover credits and finish before the weekly reset at 19:00 today. Development starts separately at 19:05 (task ladaat-dev-after-reset).
1. (daily-bugs already ran at 15:45 — skip it.)
2. SendMessage to local_7837313f-fbaa-4d2a-8956-70bdfbb55518 (features): "18:15 — start the full scan now (the task from the manager: member contacts incl. Yossi Cohen's, ai_advice / ai_proposals / ai_ideas, bug_report). Aim to finish by 18:55; whatever is left goes to משרד\סיכומים\מה-נשאר.md and continues after 19:05. Report to the manager in short Hebrew."
3. SendMessage to the manager session local_1d01e7cf-2f98-41b2-97be-3ea14b17c134, starting exactly: "18:15 — הסריקות התחילו (עוזר הבאגים והסריקה המלאה אצל ״תכונות״), כדי לסיים לפני 19:00."
4. SendMessage to local_7e8ab56f-b645-455e-8d75-16e94e16edc8 (spirit-guard) and to local_82ee18e6-3c11-4ba7-bcb7-093483e102ed (offline): "18:15 — Moshe: start now on this week's leftover credits. Work in small, committed, always-valid steps; at 18:55 stop at a clean point (site must stay valid, no half edits). You'll be woken at 19:05 to continue after the reset."
5. SendMessage to local_7e8ab56f-b645-455e-8d75-16e94e16edc8 (spirit-guard) as well: "Also (Moshe 15.11): scan and write tailored instructions per AI model — for Gemini (site voice), Groq (llama-3.1-8b-instant, gpt-oss-120b), OpenRouter (:free models), Cerebras (qwen-3.8-27b, gpt-oss-120b): what each is best at, which requests to send it, and the exact prompt style/system text that gets the best from it (incl. Hebrew quality checks on 2-3 real samples per model). Write to משרדסיכומיםנתב-מודלים.md under a new section; this feeds the model router. Never private chats; married-only derived output stays married+admin only; Cerebras: never risk a charge."
Do nothing else. Never read site\secrets.txt.