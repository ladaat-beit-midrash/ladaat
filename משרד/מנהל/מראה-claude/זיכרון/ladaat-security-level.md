---
name: ladaat-security-level
description: "Moshe (11.11.2026) reversed the 6.11 'light security' rule: now wants a full real security scan and upgrade, plus deep resilience, tests and code quality"
metadata:
  node_type: memory
  type: feedback
  originSessionId: ab752170-dc3a-4740-a257-ffd6dd88d1ba
  modified: 2026-11-10T22:25:17.259Z
---

11.11.2026: Moshe ordered a full security scan of the whole site and an upgrade of the whole security setup: "מאובטח ממש", not template AI security. Also strong, broad and deep resilience, good tests, quality code, and a working bug-scan worker. This replaces the 6.11 rule ("trusted circle, only critical holes").

**Why:** he wants to start the security work now and is behind on it.
**How to apply:** security is a core investment now (Opus workers OK). Workers assigned 11.11: code-reviewer (security), scale-audit (resilience/tests/quality), qa-sweep (bugs). See [[ladaat-chief-manager]], [[ladaat-scale-goal]].

**2FA is out for good (11.11):** Moshe: "לא להפעיל, בכלל! אופציה לא רלוונטית" about admin two-step sign-in (and the 10-character minimum that came with it). Never propose it again.

**What security means to Moshe (11.11 evening):** members-only access (no heavy identity checks: email confirmation was turned off at his request, and the code is kept in git c456e62's parents); no member can reach admin data or actions; nobody can change or take over the code or site; nobody can knock the site down; code stable, strong, fast. Invited people should get in at once, without approval.
