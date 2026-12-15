1. **site/functions/mailbridge/index.ts:188** — **No per-message timeout on IMAP fetch; a single huge/slow message can exceed the Edge Function limit (default ~150s) and abort the whole run, leaving earlier messages unmarked as `\\Seen` so they are re-fetched next run.**  
   Fix: wrap each `fetchOne(source)` in `Promise.race([fetchOne(...), new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')), 30_000))])` and treat timeout as “too large / skip”.

2. **site/functions/mailbridge/index.ts:197** — **`bridge_seen` lookup uses `in('msg', ids)` with up to 300 Message-IDs; if the table grows (500+ members × many mails) the `IN` list can hit Postgres parameter limits or become slow.**  
   Fix: fetch only the last N UIDs you actually intend to process (already sliced to 20 at line 200) *before* the `in` query, or paginate the `in` in chunks of 100.

3. **site/functions/mailbridge/index.ts:172** — **`site_inbox` upsert uses `onConflict: "msg", ignoreDuplicates: true` but `msg` is not guaranteed unique (fallback `sha(uid+raw)` can collide if raw is empty). Two different mails with no `Message-ID` and identical first 2 KB get the same `msg`; the second is silently dropped.**  
   Fix: make the fallback `msg` include the UID *and* a hash of the full raw (or at least `sha(uid + raw.slice(0, MAX_RAW))`), or add a unique constraint on `(msg, uid)` and store UID separately.

4. **site/functions/mailbridge/index.ts:213** — **`bridge_post` is called with `dry` flag but the function still logs to `bridge_log` (line 210) even when `dry=true`, polluting audit trail.**  
   Fix: move the `bridge_log` call inside `if (!dry)`.

5. **site/functions/mailbridge/index.ts:218** — **Fire-and-forget `fetch` to the AI function has no retry/back-off and swallows errors; if the AI function is down the tag is lost silently.**  
   Fix: at minimum `await` the response and log non-2xx; ideally enqueue a retryable job (e.g. `pg_cron` or a queue table) instead of direct HTTP.

6. **site/functions/mailbridge/index.ts:142** — **`imap.search({ since })` returns *all* UIDs since 4 days ago (unbounded). With 500+ members the inbox can hold thousands of messages; fetching envelopes for 300 most recent (line 145) still requires the server to scan the whole mailbox.**  
   Fix: add `{ uid: true, limit: 300 }` to the search (IMAP `UID SEARCH ... RETURN (MAX 300)`) or search `UNSEEN` first, then fall back to recent.

---

**Done well:** strong sender validation (token + exact `From` + DKIM/SPF), read-only IMAP (`EXAMINE` + `BODY.PEEK`), thorough MIME parsing without HTML/attachments, Hebrew/English quote stripping, and clear separation of bridge vs. management inbox.