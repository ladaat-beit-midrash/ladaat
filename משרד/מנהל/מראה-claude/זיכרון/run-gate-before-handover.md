---
name: run-gate-before-handover
description: run site/tools/gate.js (after site/build.ps1) before handing db.js changes to the manager; gate runs db.js in a VM without timers
metadata:
  node_type: memory
  type: feedback
  originSessionId: cfc0e826-1cc5-4e66-a0a6-1f3a6cc6ebee
  modified: 2026-11-18T14:26:30.063Z
---

Before handing a db.js (or site) change over for deploy, run the full deploy gate: `site/build.ps1` then `node site/tools/gate.js`. static.js and assemble --check are not enough.

**Why:** 18.11.2026 the manager's deploy failed on a top-level `setInterval(...)` in db.js, because the gate runs db.js in a VM without timers. The manager had to patch it (4a75397).

**Also (22.11.2026):** make the commit step conditional on the gate: `node site/tools/gate.js && <commit>` in one chain, never gate and commit side by side. That day the gate failed once (a flaky kikar check) and b562dd2 went in anyway.

**How to apply:** guard top-level timer calls in db.js (`if (typeof setInterval === "function")`) and run the gate yourself before reporting "ready to deploy". Related: [[kikar-split-site-src]]
