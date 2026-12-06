---
name: ladaat-ai-standing-goahead
description: "Moshe 27.11 - keep improving the AI helper as much as possible, without waiting for his instructions; answer-quality changes may go live, new visible UI still shown first"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 7b7c8acf-e62c-4f51-b4bd-0bc877c1db48
  modified: 2026-11-29T22:17:56.030Z
---

Moshe, 27.11.2026: "תמשיך קדימה עם העוזר החכם כמה שיותר !!! גם בלי הוראות ממני !!"

**Why:** the AI helper is the heart of the site for him, and the quality scan showed 3.3/5 with real errors.
**How to apply:** the three AI departments (sources, answer quality, interface) keep working through their queues and the scan findings by severity, without asking him. The chief deploys answer and search improvements (ai, sources) after gate, privacy-leaks --ai and a test. A new visible element or layout change still gets a screenshot to him first ([[ladaat-show-before-deploy]]). Rescan after each round and tell him the score in one line. "Not inventing" stays the red line. Related: [[ladaat-new-chief-27-11]].


**30.11 team:** Moshe asked to split the AI work into many small workers with tough reviewers. The setup: seven domain workers (halacha a8042503, gemara 639582ff, machshava 48f0a4e3, people/web 984085a1, context 5b7638d2, honesty 621c79ef, lashon 8044f62b), reviewers A 2136270e and B 68ed0efd, and the integrator "איכות התשובה" 2dd31ef6, the only one who edits ai/index.ts and sources. Sync board: `משרד\עוזר-AI\לוח-סנכרון.md`. Bar: 4.7 on every parameter and zero inventions, twice in a row.
