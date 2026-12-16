// לדעת · keeps the lock row of staging alive while the run that took it lives (16.12.2026). Started by lib.js takeStagingLock, detached.
//   node lock-watch.js <who> <parent pid> <limit ms>
// Every 30 seconds: the parent is alive and the limit has not passed -> the row's `until` is pushed 3 minutes ahead. The parent is gone
// (killed, a cancelled GitHub run: its exit handler never ran) -> the row is deleted at once, so the next run does not wait out a lease
// that was set for the whole limit (15.12.2026: a deploy waited 10 minutes for a lock nobody held). Past the limit it stops renewing, and the
// row lapses by itself within 3 minutes. The row was taken by someone else -> it stops, and touches nothing.
const api = require("../staging/api.js");
const [who, ppid, limit] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const TABLE = process.env.CI_LOCK_TABLE || "ci.lock", LEASE = 180, EVERY = Number(process.env.CI_LOCK_BEAT_MS) || 30000;
if (!who || !ppid) process.exit(2);
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const started = Date.now();
(async () => {
  for (;;) {
    await new Promise((r) => setTimeout(r, EVERY));
    try {
      if (!alive(ppid)) { await api.sql(api.STAGING, "delete from " + TABLE + " where who = " + lit(who)); break; }
      if (Date.now() - started > limit) break;
      const r = await api.sql(api.STAGING, "update " + TABLE + " set until = now() + interval '" + LEASE + " seconds' where who = " + lit(who) + " returning who");
      if (!r.length) break;
    } catch (e) { /* staging did not answer this time: the lease is 3 minutes, the next beat tries again */ }
  }
  process.exit(0);
})();
