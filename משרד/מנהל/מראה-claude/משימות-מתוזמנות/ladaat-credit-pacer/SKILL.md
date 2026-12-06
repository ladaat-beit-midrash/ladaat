---
name: ladaat-credit-pacer
description: Every 30 min until 18:50 on 15.11: keep the weekly credit burn on a straight line to ~99% at 18:55
---

Be brief and cheap. Load tools via ToolSearch: "select:mcp__ccd_session_mgmt__get_usage,mcp__ccd_session_mgmt__stop_session,SendMessage,mcp__scheduled-tasks__update_scheduled_task".
Goal (Moshe, 15.11): use this week's credits gradually so they run out only close to the 19:00 Israel reset — never early, and never limit Moshe's own sessions.
1. get_usage → P = "Weekly · all models" percentUsed. Now = Israel time.
2. Target T = 89 + 10 * (minutes since 15:47) / 173 (reaches 99 at 18:40). Moshe: credits must NOT run out before 18:40, and work should run continuously (steady, not bursts).
3. Workers you may pace (only these): features local_7837313f-fbaa-4d2a-8956-70bdfbb55518, offline local_82ee18e6-3c11-4ba7-bcb7-093483e102ed, first-click local_a881aca7-2def-471e-abcd-e43d635144c4.
   - If P > T + 2 or P >= 98: stop_session the workers that are working, then SendMessage each: "PAUSE (credit pacing) — stop at a clean point; you'll be resumed." 
   - If P < T - 2: SendMessage any paused/idle one of them: "RESUME (credit pacing) — continue your current task in small committed steps."
   - Otherwise do nothing.
4. If now is after 18:45, update_scheduled_task ladaat-credit-pacer enabled:false.
5. SendMessage to the manager (local_8e2bded0-623a-4741-9e13-ae7a5b2a52c3; if that fails, local_1d01e7cf-2f98-41b2-97be-3ea14b17c134) one line — ONLY when you paused or resumed someone, otherwise send nothing in Hebrew: "קצב קרדיטים: P% מול יעד T% — <מה נעשה>".
Never read site\secrets.txt. Do nothing else.