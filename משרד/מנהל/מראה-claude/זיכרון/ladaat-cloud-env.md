---
name: ladaat-cloud-env
description: 14.12.2026 cloud env "לדעת" works (pwsh, gate, db, build); how it was set up and what is still local-only
metadata:
  type: project
---
14.12.2026: Moshe created Claude Code cloud environment "לדעת" in his claude.ai account (shown as "miryam · Max"), in his own Chrome (the built-in browser pane cannot paste from the Windows clipboard).
- Repo ladaat-beit-midrash/ladaat; GitHub user MIRI438 (linked to his Claude account) was added as collaborator, and the Claude GitHub app installed on ladaat-beit-midrash with only the ladaat repo.
- Keys: 7 env vars LADAAT_*_B64 (base64 of site/secrets*.txt + secrets-staging-accounts.json), pasted by Moshe; never by me.
- Setup script: bash "$(find / -path '*/site/cloud-setup.sh' -not -path '/proc/*' 2>/dev/null | head -1)" (plain relative path failed: setup runs outside the repo).
- Network allowlist: 11 domains (supabase, workers.dev, cloudflare api, gemini, groq, sefaria, cdns, nodesource, microsoft packages).
- First check passed: setup, pwsh 7.7.1, node 22, gate.js, db/run.ps1 select 1, build.ps1.
- Not yet in cloud: browser tests (~14 files look for Chrome on C:), deploy.ps1 never run from cloud, scheduled tasks still on the PC, restore*.js need PC backups.
- My app's start_session list did not show the env right after creation (stale); Moshe started the check session himself.
- Classifier blocks me from editing cloud env network access (self-permissions) — Moshe does those.
Related: [[ladaat-github]], [[ladaat-open-items]]
