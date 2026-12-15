# Review: speed up and sharpen the test system of a website deploy (Windows, Node, Playwright headless Chrome)

Goal: a normal deploy in 3-4 minutes at most (today about 8), without giving up privacy checks and the main user flows. Answer in plain numbered points: for each proposal what to merge, run in parallel, run only when relevant files changed, drop, or add (a missing high-value test); estimated time saved; the risk. Be concrete and refer to the code below. Say clearly when you are unsure.

## The deploy today (site/deploy.ps1 -FromHead), measured
1. E2E, run from the working folder (needs test accounts there):
   a. site/tools/e2e/run.js: deploys the last commit to a STAGING Cloudflare worker (wrangler, 20-70 s), waits for staging to answer, then 19 browser checks on staging (45-66 s) as 3 test members, one after another (two sign-ins at once overloaded the staging DB). A file lock lets one run at a time on staging.
      Checks: married-only content invisible to a single member (REST + screen), admin sign-in and full sidebar, the CSS file read whole (rule count equals source), forum reply with niqqud saved and shown, quote, edit, copy message, copy discussion, delete, reactions (two marks on one message, second click removes only one), no console errors per member.
   b. site/tools/tests/tour-steps.js via local-head.js (HEAD's page): the guided tour to its end in 3 window sizes (1280x559 with a bug-flag interaction, 1440x900, 1024x700), on a local fake server. 137-141 s. It waits a FIXED 1400 ms after each "next" click (about 25 steps x 3 windows), plus 3500+1200+1500 ms at start of each window. It runs AFTER run.js, not in parallel.
2. A clean git worktree of HEAD (1.2 s), build (2.8 s), then site/tools/gate.js (56 s total):
   - tests/in-place.js 49.6 s: 12 random seeds x 300 live changes, after each a full rebuild compare and `await settle(30)` (30 ms sleep). Untouched since 10.11; no failure recorded since.
   - save-queue.js 3.6 s, recent-mode.js 3.5 s, mail-link 0.4 s, save-rules 0.4 s, smart-refs 0.2 s, ai-clean 0.2 s, table-registry 0.1 s, check/check.js --static 1.5 s, a git grep for keys 0.2 s. All run one after another (spawnSync).
3. wrangler deploy to live (~10-20 s incl. npx resolve).
Also: `-Full` adds weekly.js --deploy (jumps.js 100 s + privacy-leaks.js without AI 220 s). The weekly round (weekly.js, Monday): build, run.js, jumps.js (5 landing scenarios, 100 s), scroll-fast.js (24 scroll cases, ~12 min), scroll-fast h,live SLOW=4, top-panels.js (each top-bar panel at 23 widths x 3 bar modes, ~9 min), tour-steps, privacy-leaks.js --ai (every exposed table, function, search, mail source and 14 pages as a single member and as anon, with unique markers per private place; also the AI assistant's public answers; ~4 min).

## What each caught (git history, Nov 2026)
- run.js: the CSS file cut short by one broken rule (all later rules lost silently); a marks-rule change; key changes (Ctrl+Enter); otherwise mostly failures from staging load or popups covering buttons (fixed: lock, hover retry, closing every popup).
- gate check.js / save tests: a comment that swallowed the rest of a line (b6c4809); recent-mode flaky under CPU load (stabilized).
- tour-steps: written after the owner got stuck in the tour twice (fails on the code before the fix).
- jumps / scroll-fast: several real scroll jumps (chat panel, home page, discussion).
- privacy-leaks: no leak since it was written (the one real leak was found by a manual audit before it, then made permanent).
- in-place.js: nothing since 10.11.

## Code excerpts
deploy.ps1 E2E part:
```
& node (Join-Path $e2e "run.js")
if ($LASTEXITCODE -ne 0) { throw "stopped: browser tests failed" }
& node (Join-Path $e2e "local-head.js") tour-steps.js
if ($LASTEXITCODE -ne 0) { throw "stopped: the tour got stuck" }
if ($Full) { & node (Join-Path $e2e "weekly.js") --deploy ... }
# then: git worktree add --detach $wt HEAD; & $wt\site\deploy.ps1 -E2EDone  -> build.ps1, gate.js, npx wrangler@4 deploy
```
tour-steps.js loop (per step):
```
const at = await pg.evaluate(() => { /* find the "next" button and check nothing covers it */ });
await pg.mouse.click(at.x, at.y); await wait(1400);
```
in-place.js:
```
for (let seed = 1; seed <= 12; seed++) total += (await run(seed, 300)).checks;
// inside run(): apply a random live change; compare DB.current() with DB.build(); const sent = rest.calls.length; await DB.sync(now); await settle(30); assert nothing sent back
```
run.js: deployStaging() every run even when staging already serves the same commit (the page carries <meta name="ladaat-build" content="<commit>">); then admin page, married page (forum steps), single page (marks, married invisibility), sequential.
