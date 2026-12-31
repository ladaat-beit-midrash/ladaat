// ============================================================================
// לדעת · the link between the site and the database (Supabase)
//
// The site keeps working on one object, `state`, exactly as in the prototype.
// This file fills that object from the database when a member signs in, and
// after every change it writes back only what that member changed. What a member
// may read or write is decided by the database's own rules (schema.sql), so a
// mistake here cannot expose a private forum.
// ============================================================================
(function () {
  "use strict";
  var cfg = window.LADAAT_CONFIG;
  // the connection's heartbeat runs in a worker, because browsers slow down the timers of a page in the background and the server cuts a socket that is silent for a minute
  // the link in the password-reset email lands here with type=recovery; noted before the client reads and clears the address
  var RECOVERY = /type=recovery/.test(String(location.hash) + String(location.search));
  // a personal link from one of the site's mails (?li=<token>, site/functions/mail "login"): taken, and gone from the address at once,
  // so it is not kept in the history or shown to anyone looking over the shoulder; the target (#t-…, #n-…) stays
  var LINK_TOKEN = (function () { var m = /[?&]li=([A-Za-z0-9_.-]{20,600})/.exec(String(location.search)); return m ? m[1] : null; })();
  if (/[?&]li=/.test(String(location.search))) try {
    var rest = String(location.search).replace(/([?&])li=[^&]*&?/, "$1").replace(/[?&]$/, "");
    history.replaceState(history.state, "", location.pathname + rest + location.hash);
  } catch (e) {}
  // Keeping the member signed in. The library renews the sign-in through /auth/v1/token; when the answer is not the server's own
  // (a content filter's page, NetFree or Etrog, HTML instead of JSON), it takes it as final and throws the stored sign-in away, so the
  // member is asked for the password again, often on the next day, from a link in a mail. Seen as a passing server error (503)
  // instead, the sign-in is kept and renewed on the next try. What happened is noted, and told after the next sign-in (sessionNote).
  var authOddity = null;
  // A request that went out with a sign-in that had just expired (the computer woke from a long pause: the library's renewal timer came
  // late, or its renewal met no network yet) is answered 401 "JWT expired". It renews the sign-in once (one renewal shared by every request
  // that meets it at the same moment) and goes once more with the new sign-in (the bug helper, 6.12.2026: four such at one member in one
  // second, the changes, the chat, the offline copy and a file upload). A request that is not about an expired sign-in is left as it was
  var renewP = null;
  function renewOnce() {
    if (!renewP) {
      renewP = Promise.resolve().then(function () { return sb.auth.refreshSession(); })
        .then(function (x) { var s = x && x.data && x.data.session; return s && s.access_token || null; }, function () { return null; });
      renewP.then(function () { setTimeout(function () { renewP = null; }, 5000); });
    }
    return renewP;
  }
  function expiredAnswer(r) {
    if (r.status !== 401 && r.status !== 403 && r.status !== 400) return Promise.resolve(false);
    return r.clone().text().then(function (t) { return /jwt expired|token is expired|"exp" claim|PGRST301|InvalidJWT/i.test(t || ""); }, function () { return false; });
  }
  function guardedFetch(url, init) {
    var u0 = String(url);
    if (u0.indexOf("/auth/v1/") === -1 && !(init && init.__again)) {
      return fetch(url, init).then(function (r) {
        return expiredAnswer(r).then(function (exp) {
          if (!exp) return r;
          return renewOnce().then(function (tok) {
            if (!tok) return r;
            var h = new Headers((init && init.headers) || {}); h.set("Authorization", "Bearer " + tok);
            return fetch(url, Object.assign({}, init, { headers: h, __again: true }));
          });
        });
      });
    }
    return fetch(url, init).then(function (r) {
      var u = String(url);
      if (u.indexOf("/auth/v1/") === -1 || r.status === 204) return r;
      var ct = (r.headers && r.headers.get("content-type")) || "";
      if (ct.indexOf("json") !== -1) return r;
      authOddity = { status: r.status, path: u.split("/auth/v1/")[1].replace(/[?#].*$/, "") + (/grant_type=refresh/.test(u) ? " (renewal)" : "") };
      return new Response(JSON.stringify({ error: "not_the_server", error_description: "the answer came from something on the way" }), { status: 503, headers: { "Content-Type": "application/json" } });
    });
  }
  // ---------- the code lock for this computer (Moshe 24.11.2026: "סיסמה לאפליקציה במחשב") ----------
  // A member who turns it on (הגדרות אישיות › החשבון) sets a code of 4 digits for this browser alone. The code is kept nowhere: a key is
  // drawn from it (PBKDF2-SHA256, as many rounds as take about a second here, with a random salt), and what the site keeps on this
  // computer is kept sealed with that key (AES-GCM): the sign-in itself, the queue of what was not sent yet, the drafts and the
  // assistant's talks (through vGet/vSet), and the offline copy and its archive (IndexedDB). Pictures and files are kept by the browser as
  // always (Moshe 24.11.2026: "לשמור"). Until the code is given nothing of it can be read, and the library's sign-in waits (lockStorage). Wrong codes on the
  // lock screen: a growing wait after five, and after ten the lock rests for an hour; nothing is wiped (Moshe 24.11.2026; lockTry). The lock
  // lives in this browser's own storage (LOCK_KEY: the salt, the rounds, a sealed check, the count of wrong codes); a member who never turns
  // it on meets none of it: every path below is the plain one when lockConf is null.
  var LOCK_KEY = "ladaat-lock", SEAL = "lk1:", LOCK_CHECK = "ladaat-lock-ok";
  var lockConf = (function () { try { return JSON.parse(localStorage.getItem(LOCK_KEY) || "null"); } catch (e) { return null; } })();
  var vaultKey = null, vaultCache = {}, vaultWaiters = [], vaultQ = Promise.resolve();
  function vaultOpen() { return !lockConf || !!vaultKey; }
  function vaultReady() { return vaultOpen() ? Promise.resolve() : new Promise(function (ok) { vaultWaiters.push(ok); }); }
  function lockSave() { try { if (lockConf) localStorage.setItem(LOCK_KEY, JSON.stringify(lockConf)); else localStorage.removeItem(LOCK_KEY); } catch (e) {} }
  function b64(u8) { var s = ""; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  async function lockDerive(code, salt, iter) {
    var base = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(code)), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function sealWith(key, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(text)));
    var out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return SEAL + b64(out);
  }
  async function openWith(key, s) { var u = unb64(String(s).slice(SEAL.length)); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, key, u.subarray(12))); }
  // this browser's storage through the lock: read at once from what the code opened; written sealed a moment later, in order
  function vGet(k) {
    if (!lockConf) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    return Object.prototype.hasOwnProperty.call(vaultCache, k) ? vaultCache[k] : null;
  }
  function vSet(k, v) {
    if (!lockConf) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return; }
    if (v == null) { delete vaultCache[k]; try { localStorage.removeItem(k); } catch (e) {} return; }
    vaultCache[k] = v; var key = vaultKey; if (!key) return;
    vaultQ = vaultQ.then(function () { return sealWith(key, v); }).then(function (s) { if (vaultCache[k] === v) try { localStorage.setItem(k, s); } catch (e) {} }, function () {});
  }
  // another tab of this browser wrote one of them: its new value comes in sealed
  window.addEventListener("storage", function (e) {
    if (!lockConf || !vaultKey || !e.key) return;
    if (e.newValue == null) { delete vaultCache[e.key]; return; }
    if (e.newValue.indexOf(SEAL) === 0) openWith(vaultKey, e.newValue).then(function (v) { vaultCache[e.key] = v; }, function () {});
  });
  // the database library keeps its sign-in through here: plain without the lock; with it, sealed, and only once the code was given
  var lockStorage = {
    getItem: function (k) { if (!lockConf) { try { return localStorage.getItem(k); } catch (e) { return null; } } return vaultReady().then(function () { return vGet(k); }); },
    setItem: function (k, v) { if (!lockConf) { try { localStorage.setItem(k, v); } catch (e) {} return; } return vaultReady().then(function () { vSet(k, v); }); },
    removeItem: function (k) { if (!lockConf) { try { localStorage.removeItem(k); } catch (e) {} return; } return vaultReady().then(function () { vSet(k, null); }); }
  };
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storage: lockStorage }, global: { fetch: guardedFetch },
    realtime: { worker: !!window.Worker, heartbeatCallback: function (status) { if (status === "disconnected") try { sb.realtime.connect(); } catch (e) {} } } });

  // the two open spaces and the inner circle keep the short names the site uses
  var slugToId = {}, idToSlug = {};
  function spaceKey(row) { return row.slug || (row.fixed ? "inner" : row.id); }
  function spaceDbId(key) { return slugToId[key] || key; }

  var T = function (iso) { return iso ? new Date(iso).getTime() : null; };
  var ISO = function (ms) { return ms ? new Date(ms).toISOString() : null; };
  var AI = "ai";

  // ---------------------------------------------------------------------------
  // reading
  // The tables are read once, at sign-in, into `raw` (table → rows by key). After that, changes
  // by others arrive as single rows (see live) and our own writes are copied in (see sync), so
  // the page is rebuilt from `raw` without asking the database again.
  // ---------------------------------------------------------------------------
  // Every table the page reads or writes is described here, once; the lists the code uses are made from this. A new table is one line.
  //   key       the columns that make a row unique
  //   read      "member": read at every sign-in; "admin": read only for the management; absent: only written
  //   order     the order it is read in, page by page (default: its key)
  //   newest    read only the newest N rows
  //   optional  read as empty while its update has not run yet, instead of stopping the sign-in; a live one waits for update-28 (hasV28)
  //   late      the same, for a table added later that is never live
  //   live      a change by someone else arrives at once
  //   deletable a row that leaves the page is deleted in the database (taking back a mark, removing a tag); otherwise it stays
  var TABLE_DEFS = {
    profiles: { key: ["id"], read: "member", live: true },
    spaces: { key: ["id"], read: "member", live: true },
    // not on the live connection (update-59.sql): a deleted row's key goes to everyone, and here it is a group's id; an invitation reloads instead
    space_members: { key: ["space_id", "member_id"], read: "member", live: false },
    threads: { key: ["id"], read: "member", live: true },
    posts: { key: ["id"], read: "member", order: ["created_at", "id"], live: true },
    reactions: { key: ["post_id", "member_id", "emoji"], read: "member", live: true, deletable: true },
    poll_votes: { key: ["post_id", "member_id"], read: "member", live: true, deletable: true },
    // not on the live connection (update-59.sql): a deleted tag's name would go to everyone; tags are read again on the next load
    categories: { key: ["name"], read: "member", order: ["sort", "name"], live: false, deletable: true },
    events: { key: ["id"], read: "member", live: true, deletable: true },
    // taking back an answer deletes it (the database allows it: update-2.sql, "own answer")
    event_answers: { key: ["event_id", "member_id"], read: "member", live: true, deletable: true },
    chavruta: { key: ["id"], read: "member", live: true, deletable: true },
    notifications: { key: ["id"], read: "member", newest: 300, live: true },
    // a chat partner's read time arrives live, for the read mark (update-48.sql); the member's own rows are not pushed back to the page
    reads: { key: ["member_id", "key"], read: "member", live: true },
    follows: { key: ["member_id", "thread_id"], read: "member" },
    credit_balances: { key: ["member_id"], read: "member", live: true },
    // rare (ביצועים, 15.12.2026, update-263): they change a few times a week, so they are not on the live connection; the light read's
    // one question, changes_since(), says when they changed, and then only they are read again. Before update-263 they stay live.
    site_texts: { key: ["key"], read: "member", live: true, rare: true },
    settings: { key: ["key"], read: "member", live: true, rare: true },
    contacts: { key: ["id"], read: "member", live: true },
    purchases: { key: ["id"], read: "member", live: true },
    ai_usage: { key: ["id"], read: "member", live: true },
    // recommenders see the applications that name them; the management sees all
    applications: { key: ["id"], read: "member", live: true },
    app_recommenders: { key: ["app_id", "member_id"], read: "member", live: true },
    // simchas and their wishes (update-28.sql)
    simchas: { key: ["id"], read: "member", optional: true, live: true, deletable: true },
    simcha_wishes: { key: ["simcha_id", "member_id"], read: "member", optional: true, live: true, deletable: true },
    // which members were invited to a restricted tag (update-33.sql)
    tag_access: { key: ["tag", "member_id"], read: "member", optional: true, live: true, deletable: true },
    // each member's own bookmarks (update-44.sql); before that update they stay in prefs, as they were
    saved_items: { key: ["member_id", "thread_id", "post_id"], read: "member", optional: true, deletable: true },
    invitations: { key: ["id"], read: "admin", live: true },
    admin_log: { key: ["id"], read: "admin", newest: 1000 },
    // the management closes a report by deleting it (schema.sql: "management closes reports")
    reports: { key: ["post_id", "member_id"], read: "admin", deletable: true },
    ai_guides: { key: ["id"], read: "admin", deletable: true },
    ai_proposals: { key: ["id"], read: "admin", deletable: true },
    ai_ideas: { key: ["id"], read: "admin", deletable: true },
    // added by update-18
    ai_advice: { key: ["id"], read: "admin", newest: 300, late: true },
    client_errors: { key: ["id"], read: "admin", newest: 500, late: true },
    // the bug helper's groups (update-30.sql)
    bug_marks: { key: ["signature"], read: "admin", optional: true },
    // members who stopped writing, and what the management decided (update-66.sql)
    inactive_notes: { key: ["id"], read: "admin", optional: true },
    // a short note beside one sentence, like Rashi and Tosafot around the page (update-98.sql)
    margin_notes: { key: ["id"], read: "member", optional: true, live: true, deletable: true },
    // a like on a margin note (update-117.sql): the member's own, on another's note
    margin_note_likes: { key: ["note_id", "member_id", "emoji"], read: "member", optional: true, live: true, deletable: true },   // emoji: update-215
    margin_note_replies: { key: ["id"], read: "member", optional: true, live: true, deletable: true },   // replies on a margin note: update-231
    margin_reply_likes: { key: ["reply_id", "member_id", "emoji"], read: "member", optional: true, live: true, deletable: true },   // marks on a reply: update-261
  };
  var defNames = function (test) { return Object.keys(TABLE_DEFS).filter(function (t) { return test(TABLE_DEFS[t]); }); };
  var defSet = function (test) { var o = {}; defNames(test).forEach(function (t) { o[t] = 1; }); return o; };
  var TABLES = defNames(function (d) { return d.read === "member"; }), ADMIN_TABLES = defNames(function (d) { return d.read === "admin"; });
  var OPTIONAL_TABLES = defSet(function (d) { return d.optional; }), DELETABLE = defSet(function (d) { return d.deletable; }), LIVE_TABLES = defNames(function (d) { return d.live; });
  var KEYS = {}; Object.keys(TABLE_DEFS).forEach(function (t) { KEYS[t] = TABLE_DEFS[t].key; });
  var hasV28 = false, hasV44 = false, hasV98 = false, hasV275 = false, hasV279 = false;   // hasV275: profile_private() gives read_only (update-275, "צפייה בלבד")
  var raw = null, meNow = null, loading = 0, queued = [], pollTally = null;

  async function one(q) { var r = await q; if (r.error) throw r.error; return r.data || []; }

  // ---------- phase 2a: recent history only (config.js: recentDays; 0 or absent = read everything, as before) ----------
  // With a number of days, a sign-in reads the messages of those days and the discussions they belong to; older ones come when they are opened.
  // Pages are found by the last row's values (keyset) instead of by position, so a page deep in the history costs the same as the first.
  // Coming back to the page reads only what changed since (update-58.sql: updated_at and the list of deleted rows); after an hour away, everything.
  var RECENT_DAYS = Math.max(0, +(cfg.recentDays || 0));
  // Phase 2b, step 5 (config.js smallSignIn: days; needs recentDays): the sign-in reads only those few days, and what is unread comes
  // counted by the server (update-62.sql unread_counts) instead of from messages the page holds. Older history comes on demand, as in 2a.
  var SMALL_DAYS = RECENT_DAYS && cfg.smallSignIn ? Math.max(1, Math.min(RECENT_DAYS, +cfg.smallSignIn || 0)) : 0;
  var unreadNow = null;   // { at: ms, n: { key: count } } from the server at the last read; null = the page counts itself
  var recentSince = null, syncPoint = null, fullAt = 0, needFull = true;
  // counts the reads that start the history anew (complete is emptied): what the page read on demand before one is gone again (loadGen())
  var loadGen = 0;
  var complete = { threads: {}, chats: {}, lists: {}, cursor: {} }, missing = {}, pending = {};
  var DELTA_TABLES = { posts: 1, threads: 1, reactions: 1, notifications: 1 };
  // ---------- the quiet background (ביצועים ב, 18.12.2026) ----------
  // What the page reads for nobody in particular (the offline archive's 90 days, a forum's older discussions read by itself) must not compete with
  // what the member opened: a long discussion took 6 seconds to come while the same connection was busy with the background. So:
  //  - the discussion (or message, or chat position) the member opened is read first: a quiet background read waits while it is on its way (at most 6 seconds);
  //  - the offline archive waits for the page to be calm: the sign-in's read is over, nothing the member opened is being read, nothing is being saved,
  //    and no key, press, touch or scroll in the last two seconds. It checks again before each page it reads.
  // Nothing is left out: the archive reads the same rows and the same columns (the text is what it exists to keep), only later.
  var lastInput = 0;
  if (typeof window !== "undefined" && window.addEventListener) ["keydown", "pointerdown", "touchstart", "wheel", "scroll"].forEach(function (ev) { window.addEventListener(ev, function () { lastInput = Date.now(); }, { passive: true, capture: true }); });
  var OPENED_READS = /^(thread|chat-until|chat|topic) /;
  function openedRead() { for (var k in pending) if (OPENED_READS.test(k)) return true; return false; }
  function anyRead() { for (var k in pending) if (!/^chat-tail /.test(k)) return true; return false; }
  function waitUntil(ok, maxMs) {
    return new Promise(function (done) { var t0 = Date.now(); (function tick() { if (ok() || (maxMs && Date.now() - t0 > maxMs)) done(); else setTimeout(tick, 200); })(); });
  }
  function openedFirst() { return waitUntil(function () { return !openedRead(); }, 6000); }
  function pageCalm() { return !!raw && !loading && !syncing && !flushing && !anyRead() && Date.now() - lastInput > 2000; }
  function whenCalm() { return waitUntil(pageCalm, 0); }
  function afterRow(cols, row) {
    var lit = function (v) { return '"' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; };
    return cols.map(function (c, i) {
      var gt = c + ".gt." + lit(row[c]), eqs = cols.slice(0, i).map(function (p) { return p + ".eq." + lit(row[p]); });
      return eqs.length ? "and(" + eqs.concat(gt).join(",") + ")" : gt;
    }).join(",");
  }
  // gate (optional): a function that returns a promise; each next page waits for it (the offline archive gives way to the member between its pages)
  async function keysetAll(make, cols, gate) {
    var out = [], last = null;
    for (;;) {
      if (last && gate) await gate();
      var q = make();
      cols.forEach(function (c) { q = q.order(c); });
      if (last) q = q.or(afterRow(cols, last));
      var r = await q.limit(PAGE);
      if (r.error) throw r.error;
      var rows = r.data || [];
      out = out.concat(rows);
      if (rows.length < PAGE) return out;
      last = rows[rows.length - 1];
      if (cols.some(function (c) { return last[c] == null; })) throw new Error("keyset: an empty value in " + cols.join(","));
    }
  }
  // the reactions of messages read on demand, a hundred messages a request
  async function reactionsOf(postIds) {
    for (var i = 0; i < postIds.length; i += 100) (await one(sb.from("reactions").select("*").in("post_id", postIds.slice(i, i + 100)))).forEach(function (r) { patch("reactions", r); });
  }
  function noteSync(rows) { rows.forEach(function (x) { var u = x.updated_at || x.at; if (u && (!syncPoint || u > syncPoint)) syncPoint = u; }); }
  // the database hands out at most 1000 rows per request, so a table is read page by page
  var PAGE = 1000;
  async function all(make) {
    var out = [];
    for (var from = 0; ; from += PAGE) {
      var r = await make().range(from, from + PAGE - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < PAGE) return out;
    }
  }
  // a member's email is no longer a column every member reads (update-85): the profiles come without it, and member_emails() (update-84)
  // gives the addresses this reader may see: their own, all of them for the management, and those of members who did not choose to hide it.
  // A new column of profiles must be added here too. Before update-84 the function is missing, and the whole row is read as before.
  // prefs and is_inner are no longer columns every member reads either (update-248, privacy): profile_private() gives this reader their
  // own prefs in full, of the others only the signature (sig), and is_inner only where they may know it (the management: everything).
  var PROFILE_COLS = "id,name,title,bio,background,photo_url,is_admin,joined_at,learning_now,no_rank,removed_at,removed_by";
  var PROFILE_COLS_OLD = PROFILE_COLS + ",is_inner,prefs", prefsHeld = true;
  async function readProfiles() {
    // ביצועים ג (18.12.2026): the addresses, the private part and the rows used to come one after the other (three round trips, a second and
    // more on a slow line); they do not depend on each other, so they go out together. The rows are asked as most databases answer them (with
    // priv); a database without profile_private() (below) asks again for the old columns, as before
    var emP = Promise.resolve(sb.rpc("member_emails")), pvP = Promise.resolve(sb.rpc("profile_private")), rowsP = all(function () { return sb.from("profiles").select(PROFILE_COLS).order("id"); });
    rowsP.catch(function () {}); pvP.catch(function () {});
    var em = await emP;
    // only a database without the function reads the whole row: since update-85 a "*" read is refused ("permission denied for table
    // profiles", 17.11.2026). Any other failure of the addresses: the profiles come without them this time
    if (em.error && /^(PGRST202|42883)$/.test(String(em.error.code || ""))) { pvP.catch(function () {}); return all(function () { return sb.from("profiles").select("*").order("id"); }); }
    // the private part first. Before update-248 the function is missing and the two columns are read as before. Any other failure stops
    // this read: profiles without this member's own prefs would be written back over them on the next save
    var priv = null, pv = await pvP;
    // a passing failure keeps what the page already holds (the last read or this browser's copy)
    if (pv.error) {
      if (!/^(PGRST202|42883)$/.test(String(pv.error.code || ""))) {
        var was = raw && raw.profiles;
        priv = {};
        // nothing held: the profiles come without them, and the next saves leave prefs and is_inner alone (prefsHeld) until a read brings them
        if (!was || !was.size) prefsHeld = false;
        else was.forEach(function (r) { priv[r.id] = { prefs: r.prefs, is_inner: r.is_inner, read_only: r.read_only, hidden: r.hidden }; });
      }
    } else { prefsHeld = true; priv = {}; (pv.data || []).forEach(function (x) { priv[x.id] = x; }); }
    var rows = priv ? await rowsP : await all(function () { return sb.from("profiles").select(PROFILE_COLS_OLD).order("id"); });
    var by = {}; (em.data || []).forEach(function (x) { by[x.id] = x.email; });
    rows.forEach(function (r) {
      if (by[r.id]) r.email = by[r.id];
      if (priv) { var x = priv[r.id] || {}; r.prefs = x.prefs || {}; r.is_inner = !!x.is_inner; if ("read_only" in x) r.read_only = !!x.read_only; if (x.hidden !== undefined && x.hidden !== null) r.hidden = !!x.hidden; }
    });
    // "מוסתר" (update-279): the management has the flag from profile_private(); anyone else gets only the ids to leave out of the lists (hidden_ids), nothing more.
    // Before the update is installed the function is missing and nothing is hidden.
    if (priv && !rows.some(function (r) { return r.hidden !== undefined; })) {
      var hid = await sb.rpc("hidden_ids");
      if (!hid.error) { var hs = {}; (hid.data || []).forEach(function (x) { hs[String(x && typeof x === "object" ? x.hidden_ids : x)] = true; }); rows.forEach(function (r) { r.hidden = !!hs[r.id]; }); }
    }
    return rows;
  }
  function fetchTable(t) {
    if (t === "profiles") return readProfiles();
    // the bookmarks table exists only after update-44: until then it reads as empty and the bookmarks stay in prefs
    if (t === "saved_items") return all(function () { return sb.from(t).select("*").order("thread_id").order("post_id"); })
      .then(function (rows) { hasV44 = true; return rows; }, function () { hasV44 = false; return []; });
    var d = TABLE_DEFS[t], read;
    if (RECENT_DAYS && !d.newest) {
      var cols = d.order || d.key;
      if (t === "posts") read = keysetAll(function () { return sb.from("posts").select("*").gte("created_at", recentSince); }, cols);
      // the discussions with a recent message, the new ones and the pinned ones; the server knows which (update-58.sql). Without it: all of them
      else if (t === "threads") read = keysetAll(function () { return sb.rpc("threads_active_since", { since: recentSince }); }, cols).catch(function () { return keysetAll(function () { return sb.from(t).select("*"); }, cols); });
      else if (t === "reactions") read = keysetAll(function () { return sb.rpc("reactions_since", { since: recentSince }); }, cols).catch(function () { return keysetAll(function () { return sb.from(t).select("*"); }, cols); });
      else read = keysetAll(function () { return sb.from(t).select("*"); }, cols);
      read = read.then(function (rows) { if (DELTA_TABLES[t]) noteSync(rows); return rows; });
    }
    else if (d.newest) read = one(sb.from(t).select("*").order("created_at", { ascending: false }).limit(d.newest)).then(function (rows) { if (RECENT_DAYS && DELTA_TABLES[t]) noteSync(rows); return rows; });
    else read = all(function () { var q = sb.from(t).select("*"); (d.order || d.key).forEach(function (k) { q = q.order(k); }); return q; });
    return d.optional || d.late ? read.catch(function () { return []; }) : read;
  }

  // a row's key: its key columns joined by "|" (a row written without them takes them from `id`)
  function keyOf(table, row, id) {
    var ks = KEYS[table], parts = id != null ? String(id).split("|") : [];
    return ks.map(function (k, i) { return row[k] != null ? String(row[k]) : ks.length === 1 ? String(id) : parts[i]; }).join("|");
  }
  // copy a row into `raw`; an update changes only a row we already have
  // both answer whether anything really changed: a row the page already holds (its own write coming back) needs no redraw
  function patch(table, row, id, onlyIfThere) {
    if (loading) { queued.push([table, row, id, onlyIfThere, false]); return true; }
    var m = raw && raw[table]; if (!m) return false;
    var k = keyOf(table, row, id), before = m.get(k);
    if (onlyIfThere && !before) return false;
    var after = Object.assign({}, before || {}, row);
    m.set(k, after);
    return !before || JSON.stringify(before) !== JSON.stringify(after);
  }
  function unpatch(table, row, id) {
    if (loading) { queued.push([table, row, id, false, true]); return true; }
    var m = raw && raw[table]; return !!m && m.delete(keyOf(table, row, id));
  }
  // what the page shows, as one string: a full read that ends the same leaves the screen alone (see loadChanged)
  var shownSig = null, lastLoadChanged = true;
  function sigOfRaw() { return raw ? Object.keys(raw).map(function (t) { return t + JSON.stringify(Array.from(raw[t].values())); }).join("") + JSON.stringify(pollTally) : null; }

  // a read from the server; when it fails (no network, a filter, a server that does not answer) and this browser keeps a copy of this
  // member's content (offline copy, below), the page opens from the copy, marked as without a connection, and tries the server again
  // every half minute and whenever the browser says the network is back
  async function load(meId) {
    var st;
    // the first opening, and the server does not answer the knock: straight to the copy, without the library's long renewal attempts
    // (only when the browser says it is offline or the sign-in has expired: otherwise the first request fails fast by itself)
    if (!raw && offOn() && (navigator.onLine === false || (storedUser() || {}).expired) && !(await reachable())) {
      var quick = await offRead(meId).catch(function () { return null; });
      if (quick) { fromCopy(quick, meId); st = build(); shownSig = sigOfRaw(); lastLoadChanged = true; setOffline(true); announce(); return st; }
    }
    // Like a desktop chat app (Moshe 15.11.2026): the first opening shows at once what this browser keeps, and the server's read
    // follows in the background; when it arrives the page is drawn again from it. Without a copy, as before: the server first
    if (!raw && offOn()) {
      var early = await offRead(meId).catch(function () { return null; });
      if (early) {
        fromCopy(early, meId); st = build(); shownSig = sigOfRaw(); lastLoadChanged = true; announce();
        syncBehind(meId);
        return st;
      }
    }
    try { st = await loadServer(meId); }
    catch (e) {
      if (!netErr(e)) throw e;
      // already inside the site: what the page holds stays (it is newer than the copy), only marked as without a connection
      // the very same state object, unchanged: a new one would leave behind whatever the page holds on the old one, such as an edit
      // open on the screen, which was then saved into nothing (Yossi, 13.11.2026). Nothing new arrived, so nothing is drawn again
      if (raw && meNow === meId) { setOffline(true); if (cur) { lastLoadChanged = false; return cur; } return build(); }
      var copy = await offRead(meId).catch(function () { return null; });
      if (!copy) throw e;
      fromCopy(copy, meId);
      st = build();
      shownSig = sigOfRaw(); lastLoadChanged = true;
      setOffline(true);
      announce();
      return st;
    }
    setOffline(false);
    if (st) { offSoon(2000); archSoon(); }
    return st;
  }
  // the server's read behind the copy the page already shows: then a whole drawing from it (the page's live hook, once it is set).
  // A member the management removed meanwhile: the copy goes, and the page opens again the usual way, which does not let them in
  function syncBehind(meId) {
    // no answer to a short knock: the quiet "אין חיבור" line at once, not only when the whole read gives up (seen 6-10 seconds late)
    reachable().then(function (ok) { if (!ok && meNow === meId) setOffline(true); });
    loadServer(meId).then(function (fresh) {
      if (meNow !== meId) return;
      if (fresh === null) { offClear(); location.reload(); return; }
      setOffline(false); offSoon(2000); archSoon();
      wholeBuild = true;
      var tries = 0;
      (function redraw() { if (onLive) onLive(false); else if (tries++ < 100) setTimeout(redraw, 100); })();
    }, function (e) {
      if (netErr(e)) setOffline(true); else logFail("load behind the copy", e);
    });
  }
  var myAsked = {};
  async function loadServer(meId) {
    // the sign-in first, before the changes too: a changes read with an expired one goes out as a visitor's, is refused ("42501 permission
    // denied for table profiles", 26.11.2026) and fell through to the full read, which dropped the held history before it waited anyway
    if (!(await signedIn(meId))) throw new Error("not_the_server: the sign-in is not renewed yet");
    // update-274: the messages of עוזר AI this member asked for without his name; the table gives only his own rows
    // ביצועים ג (18.12.2026): started here and not waited for; it is waited for before this function returns (it used to be a round trip of its own
    // in front of everything else)
    var askedP = (async function () {
      try { var pa = await sb.from("post_askers").select("post_id"); if (!pa.error) { myAsked = {}; (pa.data || []).forEach(function (x) { myAsked[x.post_id] = true; }); } } catch (e) { /* the table may not be there yet */ }
    })();
    if (RECENT_DAYS && raw && meNow === meId && !needFull && syncPoint && Date.now() - fullAt < 3600000) {
      try { var d = await loadDelta(); if (d !== MUST_READ_ALL) { await askedP; return d; } } catch (e) { logFail("load changes", e); }
    }
    // the older history this member already read on demand (a chat scrolled far up, a forum's older discussions) is kept through a full read
    // that only came back to the server (a reconnect, back online, an hour away): it was dropped, the side panel lost the message its
    // window began at and threw the reader to the last messages (27.11.2026, "P live up", a jump of a whole screen), and a forum lost its
    // older discussions. When what this member may see changed (access_changes, an invitation taken back, the hide signal) it all goes, as before
    // Only rows that meet the new read without a gap: the page was in step with the server (syncPoint) within the new read's days, so
    // everything from its older rows up to now is held or comes now. Not from the copy kept in the browser (no syncPoint): it may be days
    // old, and the messages between it and the new read's days would be missing in the middle of a talk
    var newSince = ISO(Date.now() - (SMALL_DAYS || RECENT_DAYS) * 86400000);
    var held = RECENT_DAYS && raw && meNow === meId && !dropHeld && syncPoint && syncPoint > newSince ? { complete: complete, threads: raw.threads, posts: raw.posts, reactions: raw.reactions } : null;
    dropHeld = false;
    // the older discussions of the forum's list on the screen stay through a read that starts the history anew (report f447fe84, 31.12.2026:
    // "why does only one show, several times, not only at the start"): they were dropped, the list stood with the last days alone until the
    // quiet read brought them back. So they are read again as part of this read, by the reading rules of now (keepList)
    var listId = !held && RECENT_DAYS && window.LADAAT_DB.openList ? window.LADAAT_DB.openList() : null, listAt = null;
    if (listId) { listId = spaceDbId(listId); listAt = complete.cursor[listId] || null; }
    if (RECENT_DAYS) { recentSince = ISO(Date.now() - (SMALL_DAYS || RECENT_DAYS) * 86400000); syncPoint = null; complete = { threads: {}, chats: {}, lists: {}, cursor: {} }; missing = {}; if (!held) loadGen++; }
    // without this member's sign-in every read goes out as a visitor's and is refused: wait for the connection and the renewal instead
    if (!(await signedIn(meId))) throw new Error("not_the_server: the sign-in is not renewed yet");
    needFull = false; fullAt = Date.now();
    // ביצועים ג (18.12.2026): this member's own row and the member tables are read together (the row only says whether the management tables
    // come too); until now the tables waited for the row, a round trip in front of the whole read. A member the management removed
    // gets nothing from it. The management tables start with the rest when this browser last saw this member as management (the hint)
    var adminKey = "ladaat-adm-" + meId, adminHint = false;
    try { adminHint = localStorage.getItem(adminKey) === "1"; } catch (e) { /* no storage: the management tables come after the row, as before */ }
    loading++; if (loading === 1) queued = [];
    try {
      var mineP = one(sb.from("profiles").select(PROFILE_COLS).eq("id", meId));
      // poll results (update-47.sql): per poll the number who voted, and per option only for the polls this member voted in. Null before that update.
      var tallyP = sb.rpc("poll_tally").then(function (x) {
        if (x.error || !x.data) return null;
        var m = {}; x.data.forEach(function (row) { m[row.post_id] = row.tally; }); return m;
      }, function () { return null; });
      var countsP = SMALL_DAYS ? serverUnread() : null;
      var memberP = Promise.all(TABLES.map(fetchTable));
      var adminP = adminHint ? Promise.all(ADMIN_TABLES.map(fetchTable)).then(function (x) { return { rows: x }; }, function (e) { return { err: e }; }) : null;
      var quiet = function (p) { if (p) p.catch(function () {}); };
      quiet(memberP); quiet(countsP); quiet(tallyP);
      var mine = await mineP;
      if (!mine.length || mine[0].removed_at) return null;   // a member the management removed (update-66) is not let in
      try { if (!!mine[0].is_admin !== adminHint) localStorage.setItem(adminKey, mine[0].is_admin ? "1" : "0"); } catch (e) { /* no storage */ }
      var lists = await memberP, adminLists = [];
      if (mine[0].is_admin) {
        var ad = adminP ? await adminP : null;
        adminLists = ad && ad.rows ? ad.rows : await Promise.all(ADMIN_TABLES.map(fetchTable));
      }
      var names = TABLES.concat(mine[0].is_admin ? ADMIN_TABLES : []);
      lists = lists.concat(adminLists);
      pollTally = await tallyP;
      if (countsP) await countsP;
      var r = {};
      TABLES.concat(ADMIN_TABLES).forEach(function (t) { r[t] = new Map(); });
      names.forEach(function (t, i) { lists[i].forEach(function (row) { r[t].set(keyOf(t, row), row); }); });
      // a new visit asks again about what the database refused last time, in case the reason has passed
      if (meNow !== meId) { meNow = meId; var kept = queue(); kept.forEach(function (x) { if (x.state === "refused") { x.state = "wait"; x.why = ""; } }); queueWrite(kept); }
      if (held) keepHeld(r, held);
      // the discussion on the screen comes whole with this read. Without it, a page opened from the copy showed the whole discussion and then,
      // when this read arrived, only its last days (90 messages became 3, and stayed so; 29.12.2026, "the site shakes as it loads")
      var open = RECENT_DAYS && window.LADAAT_DB.openThread && window.LADAAT_DB.openThread();
      // a discussion older than the recent days is not among the rows just read at all: its own row is read too
      if (open && !r.threads.get(String(open))) (await one(sb.from("threads").select("*").eq("id", open))).forEach(function (th) { r.threads.set(keyOf("threads", th), th); });
      if (open && r.threads.get(String(open))) {
        var whole = await keysetAll(function () { return sb.from("posts").select("*").eq("thread_id", open); }, ["created_at", "id"]);
        whole.forEach(function (p) { r.posts.set(keyOf("posts", p), p); });
        var had = {}; r.reactions.forEach(function (x) { had[x.post_id] = 1; });
        var marks = whole.filter(function (p) { return !had[p.id]; }).map(function (p) { return p.id; });
        if (marks.length) await reactionsOf(marks);   // while loading they are queued, and go in on top
        complete.threads[open] = true;
      }
      var place = listId && r.spaces.get(String(listId));
      if (place && place.kind !== "chat") await keepList(r, listId, listAt);
      raw = r;
    } finally { loading--; }
    await askedP;
    // what arrived while the tables were being read goes in again, on top
    if (!loading) { var q = queued; queued = []; q.forEach(function (x) { if (x[4]) unpatch(x[0], x[1], x[2]); else patch(x[0], x[1], x[2], x[3]); }); }
    var prevSig = shownSig, st = build();   // build forgets the signature, so it is kept first
    var sig = sigOfRaw();
    lastLoadChanged = sig !== prevSig; shownSig = sig;
    announce();
    flushQueue();
    chatTails();
    return st;
  }
  // A chat whose last messages are all older than the recent days held none of them on the page: its tile said "אין הודעות עדיין" and
  // it opened empty (Yossi, 22.11.2026, in __chats: "יש הודעות, דיברנו כמה פעמים, והוא לא טוען הודעות ישנות!"). Right after the first
  // read each such chat brings its newest messages (30, one small read each); the older ones come as before, from its "הודעות קודמות"
  // line. A chat with messages in the recent days already shows its last ones
  function chatTails() {
    if (!RECENT_DAYS || !raw || !recentSince) return;
    var has = {};
    raw.posts.forEach(function (p) { if (!p.thread_id) has[p.space_id] = true; });
    raw.spaces.forEach(function (s) {
      if (s.kind !== "chat" || s.deleted_at || has[s.id] || complete.chats[s.id] || !(s.created_at < recentSince)) return;
      onDemand("chat-tail " + s.id, async function () {
        var rows = await one(sb.from("posts").select("*").eq("space_id", s.id).is("thread_id", null)
          .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(30));
        rows.forEach(function (p) { patch("posts", p); });
        await reactionsOf(rows.map(function (p) { return p.id; }));
        if (rows.length < 30) complete.chats[s.id] = true;
      });
    });
  }

  // what changed since the last read, for the four big tables; the small ones are read whole. Ends like load(): a rebuilt state
  var MUST_READ_ALL = {}, hashOf = new Map();
  // a full read is coming because what this member may see changed: nothing held of the older history is kept through it (keepHeld)
  var dropHeld = false;
  // the older rows held before a full read, put back into its new tables: only what the new read still allows around them (the place is
  // there, the discussion is there, the message is there), and only what is older than the new read's days (the rest it brought itself)
  function keepHeld(r, h) {
    var since = recentSince, has = function (t, id) { return r[t] && r[t].has(String(id)); };
    if (h.threads) h.threads.forEach(function (row, k) { if (!r.threads.has(k) && has("spaces", row.space_id) && String(row.created_at) < since) r.threads.set(k, row); });
    if (h.posts) h.posts.forEach(function (row, k) {
      if (r.posts.has(k) || String(row.created_at) >= since || !has("spaces", row.space_id)) return;
      if (row.thread_id && !has("threads", row.thread_id)) return;
      r.posts.set(k, row);
    });
    if (h.reactions) h.reactions.forEach(function (row, k) { if (!r.reactions.has(k) && has("posts", row.post_id)) r.reactions.set(k, row); });
    // what was read whole stays read whole, where it is still there
    var c = h.complete || {};
    Object.keys(c.chats || {}).forEach(function (id) { if (has("spaces", id)) complete.chats[id] = c.chats[id]; });
    Object.keys(c.lists || {}).forEach(function (id) { if (has("spaces", id)) complete.lists[id] = c.lists[id]; });
    Object.keys(c.cursor || {}).forEach(function (id) { if (has("spaces", id)) complete.cursor[id] = c.cursor[id]; });
    Object.keys(c.threads || {}).forEach(function (id) { if (has("threads", id)) complete.threads[id] = c.threads[id]; });
  }
  // the list of deletions holds a SHA-256 fingerprint of each key (update-58.sql), so it says nothing to anyone who does not have the row;
  // the page finds its own rows by fingerprinting the keys it holds, once each
  async function fingerprint(key) {
    if (hashOf.has(key)) return hashOf.get(key);
    var bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    var hex = Array.from(new Uint8Array(bytes), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    hashOf.set(key, hex);
    return hex;
  }
  // takes away the rows whose fingerprints are listed ({table: {fingerprint: true}}); answers how many went
  async function dropGone(byTable, onDrop) {
    var n = 0;
    for (var t in byTable) {
      if (!raw || !raw[t]) continue;
      var keys = Array.from(raw[t].keys());
      for (var i = 0; i < keys.length; i++) if (byTable[t][hashOf.get(keys[i]) || await fingerprint(keys[i])] && unpatch(t, {}, keys[i])) { n++; if (onDrop) onDrop(t, keys[i]); }
    }
    return n;
  }
  // the database keeps the list of deletions once update-58 ran; its rows then carry updated_at, so the page knows without asking
  function hasDeletedList() {
    var p = raw && raw.posts; if (!p) return false;
    for (var row of p.values()) return "updated_at" in row;
    return false;
  }
  // the counts of what is unread, from the server, as they were at this moment; a failure leaves the page counting by itself
  async function serverUnread() {
    var at = Date.now(), r = await sb.rpc("unread_counts").then(function (x) { return x; }, function (e) { return { error: e }; });
    if (r.error || !r.data) { unreadNow = null; return; }
    var n = {};
    r.data.forEach(function (x) { n[x.k] = x.n; });   // chat keys stay by the database's id here; build turns them into the page's keys
    unreadNow = { at: at, n: n };
  }
  async function loadDelta() {
    if (SMALL_DAYS) await serverUnread();
    // a full read or a sign-out during the wait above clears the sync point: read everything, never send "null" as a time
    if (!syncPoint || !raw) return MUST_READ_ALL;
    var from = syncPoint, me = raw.profiles.get(String(meNow));
    // a change in what this member may see (a membership, a status, a closed or married tag, a removal) cannot be read as "what changed"
    if ((await one(sb.from("access_changes").select("id").gt("at", from).limit(1))).length) { dropHeld = true; return MUST_READ_ALL; }
    var small = TABLES.concat(me && me.is_admin ? ADMIN_TABLES : []).filter(function (t) { return !DELTA_TABLES[t]; });
    var big = Object.keys(DELTA_TABLES);
    var changed = await Promise.all(big.map(function (t) {
      return keysetAll(function () { return sb.from(t).select("*").gt("updated_at", from); }, ["updated_at"].concat(KEYS[t]));
    }));
    var gone = await keysetAll(function () { return sb.from("deleted_rows").select("*").gt("at", from); }, ["at", "id"]);
    var whole = await Promise.all(small.map(fetchTable));
    small.forEach(function (t, i) { var m = new Map(); whole[i].forEach(function (row) { m.set(keyOf(t, row), row); }); raw[t] = m; });
    big.forEach(function (t, i) { changed[i].forEach(function (row) { patch(t, row); }); noteSync(changed[i]); });
    var byTable = {};
    gone.forEach(function (g) { if (raw[g.tbl]) (byTable[g.tbl] = byTable[g.tbl] || {})[g.h] = true; });
    await dropGone(byTable);
    noteSync(gone);
    var prevSig = shownSig, st = build(), sig = sigOfRaw();
    lastLoadChanged = sig !== prevSig; shownSig = sig;
    announce(); flushQueue();
    return st;
  }
  // older history, read when it is opened; each one tells the page to redraw when it arrives (onLive(false))
  // quiet: the page is not asked to redraw when it comes; the promise is returned, and the page draws what it needs (a forum read when it
  // opens draws only its list, once, and never the whole page under a member who moved on, 27.11.2026)
  function onDemand(name, work, quiet) {
    if (!pending[name]) {
      var still = { quiet: !!quiet };
      pending[name] = work().then(function () { delete pending[name]; wholeBuild = true; if (onLive && !still.quiet) onLive(false); }, function (e) { delete pending[name]; logFail("load " + name.split(" ")[0], e); });
      pending[name].still = still;
    } else if (!quiet && pending[name].still) pending[name].still.quiet = false;   // a press while a quiet read is on its way: it redraws as before
    return quiet ? pending[name] : true;
  }
  // a whole discussion: its messages from before the recent days, or a discussion not read at all (a link, a notification, a bookmark).
  // true while it is on its way; false when there is nothing to read or it does not exist for this member
  // A read that fails, or hangs past 25 seconds, leaves the discussion marked failed (threadFailed) and redraws the page, so its
  // "טוען…" line becomes a quiet "לא נטען. לנסות שוב" instead of staying for ever; retry starts it again (Moshe 12.11.2026)
  var threadFailed = {};
  function loadThread(id, retry) {
    if (!RECENT_DAYS || !raw || missing[id] || complete.threads[id]) return false;
    if (threadFailed[id] && !retry) return false;
    delete threadFailed[id];
    var name = "thread " + id;
    onDemand(name, async function () {
      var slow = new Promise(function (_, no) { setTimeout(function () { no(new Error("timeout")); }, 25000); });
      await Promise.race([slow, (async function () {
        if (!raw.threads.get(String(id))) {
          var th = await one(sb.from("threads").select("*").eq("id", id));
          // nothing to read (gone, or not open to this member): the discussion is as whole as it will be, and its line goes
          if (!th.length) { missing[id] = true; complete.threads[id] = true; return; }
          patch("threads", th[0]);
        }
        // a full read that started the history anew while this one was on its way would drop what it brought: read again
        for (var since = null; since !== complete;) {
          since = complete;
          var posts = await keysetAll(function () { return sb.from("posts").select("*").eq("thread_id", id); }, ["created_at", "id"]);
          posts.forEach(function (p) { patch("posts", p); });
          await reactionsOf(posts.map(function (p) { return p.id; }));
        }
        complete.threads[id] = true;
      })()]);
    });
    Promise.resolve(pending[name]).then(function () {
      if (complete.threads[id] || missing[id]) return;
      threadFailed[id] = true; if (onLive) onLive(false);
    });
    return true;
  }
  // the next two hundred older messages of a chat
  // a chat back to a given moment (a search hit older than what the page holds): everything between it and what the page holds, in one
  // keyset read, so the chat stays whole from there on. The promise ends once the rows are in; the page then draws (onLive)
  function loadChatUntil(spaceKey, ms) {
    var id = spaceDbId(spaceKey), name = "chat-until " + id + " " + ms;
    if (!RECENT_DAYS || !raw || complete.chats[id]) return Promise.resolve();
    onDemand(name, async function () {
      var oldest = null;
      raw.posts.forEach(function (p) { if (p.space_id === id && !p.thread_id && (!oldest || p.created_at < oldest)) oldest = p.created_at; });
      var rows = await keysetAll(function () {
        var q = sb.from("posts").select("*").eq("space_id", id).is("thread_id", null).gte("created_at", ISO(ms));
        return oldest ? q.lt("created_at", oldest) : q;
      }, ["created_at", "id"]);
      rows.forEach(function (p) { patch("posts", p); });
      await reactionsOf(rows.map(function (p) { return p.id; }));
    });
    return Promise.resolve(pending[name]);
  }
  // a message the page does not hold (a link to it, from a mail or a notification): read it, then its discussion, or its chat back to it.
  // Resolves to true when it is (or now will be) in the state, false when the database does not give it to this member
  async function loadPost(id) {
    if (!raw || raw.posts.get(String(id))) return true;
    var rows = await one(sb.from("posts").select("*").eq("id", id).limit(1));
    if (!rows.length) return false;
    var r = rows[0];
    if (r.thread_id) { loadThread(r.thread_id); await Promise.resolve(pending["thread " + r.thread_id]); }
    else await loadChatUntil(idToSlug[r.space_id] || r.space_id, T(r.created_at));
    return true;
  }
  function loadOlderChat(spaceKey) {
    var id = spaceDbId(spaceKey);
    if (!RECENT_DAYS || !raw || complete.chats[id]) return false;
    return onDemand("chat " + id, async function () {
      var oldest = null;
      raw.posts.forEach(function (p) { if (p.space_id === id && !p.thread_id && (!oldest || p.created_at < oldest)) oldest = p.created_at; });
      var q = sb.from("posts").select("*").eq("space_id", id).is("thread_id", null);
      if (oldest) q = q.lt("created_at", oldest);
      var rows = await one(q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(200));
      rows.forEach(function (p) { patch("posts", p); });
      await reactionsOf(rows.map(function (p) { return p.id; }));
      if (rows.length < 200) complete.chats[id] = true;
    });
  }
  // one page of a forum's older discussions (created before the recent days), after the row `at`, with all their messages
  async function olderPage(id, at) {
    var q = sb.from("threads").select("*").eq("space_id", id);
    q = at ? q.or("created_at.lt." + JSON.stringify(at.created_at) + ",and(created_at.eq." + JSON.stringify(at.created_at) + ",id.lt." + at.id + ")") : q.lt("created_at", recentSince);
    var rows = await one(q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100));
    var ids = rows.map(function (t) { return t.id; }), posts = [];
    for (var i = 0; i < ids.length; i += 100) { var part = ids.slice(i, i + 100); posts = posts.concat(await keysetAll(function () { return sb.from("posts").select("*").in("thread_id", part); }, ["created_at", "id"])); }
    return { rows: rows, posts: posts };
  }
  // the forum's list on the screen, read into the new tables of a full read: the first page, and on to where the member had got (`upTo`,
  // at most five pages). A failure leaves the read as it was: the page then reads the list by itself, as at its first opening
  async function keepList(r, id, upTo) {
    try {
      for (var at = null, n = 0; n < 5; n++) {
        var page = await olderPage(id, at), rows = page.rows;
        rows.forEach(function (t) { r.threads.set(keyOf("threads", t), t); });
        page.posts.forEach(function (p) { r.posts.set(keyOf("posts", p), p); });
        var had = {}; r.reactions.forEach(function (x) { had[x.post_id] = 1; });
        var marks = page.posts.filter(function (p) { return !had[p.id]; }).map(function (p) { return p.id; });
        if (marks.length) await reactionsOf(marks);   // while loading they are queued, and go in on top
        rows.forEach(function (t) { complete.threads[t.id] = true; });
        if (rows.length) complete.cursor[id] = at = rows[rows.length - 1];
        if (rows.length < 100) { complete.lists[id] = true; return; }
        if (!upTo || String(at.created_at) <= String(upTo.created_at)) return;
      }
    } catch (e) { logFail("load list", e); }
  }
  // the next hundred older discussions of a forum, each with all its messages
  function loadOlderThreads(spaceKey, quiet) {
    var id = spaceDbId(spaceKey);
    if (!RECENT_DAYS || !raw || complete.lists[id]) return false;
    return onDemand("list " + id, async function () {
      // the forum's list that comes by itself (quiet) gives way to a discussion the member opened meanwhile (ביצועים ב, 18.12.2026)
      if (quiet) await openedFirst();
      // walks back from the start of the recent days, page after page; a discussion already here (pinned, or active again) just comes again
      var page = await olderPage(id, complete.cursor[id]), rows = page.rows, posts = page.posts;
      if (rows.length) complete.cursor[id] = rows[rows.length - 1];
      rows.forEach(function (t) { patch("threads", t); });
      posts.forEach(function (p) { patch("posts", p); });
      await reactionsOf(posts.map(function (p) { return p.id; }));
      rows.forEach(function (t) { complete.threads[t.id] = true; });
      if (rows.length < 100) complete.lists[id] = true;
    }, quiet);
  }
  // every discussion of a topic, in every forum this member sees, with all its messages: the topic page asks for it once.
  // Without it a topic showed only the discussions active in the recent days ("כיסוי ראש" was missing from "הלכה", Yossi 13.11.2026)
  var topicTried = {};
  function loadTopicThreads(tag) {
    if (!RECENT_DAYS || !raw || !tag || (complete.topics || {})[tag]) return false;
    // a read that failed (no connection) is tried again only after a minute, not on every redraw
    if (pending["topic " + tag]) return true;
    if (topicTried[tag] && Date.now() - topicTried[tag] < 60000) return false;
    topicTried[tag] = Date.now();
    return onDemand("topic " + tag, async function () {
      var rows = await one(sb.from("threads").select("*").contains("tags", [tag]).order("created_at", { ascending: false }).limit(300));
      var ids = rows.filter(function (t) { return !complete.threads[t.id]; }).map(function (t) { return t.id; }), posts = [];
      for (var i = 0; i < ids.length; i += 100) { var part = ids.slice(i, i + 100); posts = posts.concat(await keysetAll(function () { return sb.from("posts").select("*").in("thread_id", part); }, ["created_at", "id"])); }
      rows.forEach(function (t) { if (ids.indexOf(t.id) !== -1) patch("threads", t); });
      posts.forEach(function (p) { patch("posts", p); });
      await reactionsOf(posts.map(function (p) { return p.id; }));
      ids.forEach(function (x) { complete.threads[x] = true; });
      (complete.topics = complete.topics || {})[tag] = true;
    });
  }

  function groupBy(list, k) { var g = {}; list.forEach(function (x) { (g[x[k]] = g[x[k]] || []).push(x); }); return g; }

  // the site's `state`, made from `raw`
  // a message as the page holds it, from its row and what belongs to it (marks, votes, reports); build and the in-place change both use it.
  // What a post holds as free JSON is taken only in the shape the page draws, whatever is in the row.
  var isObj = function (x) { return !!x && typeof x === "object" && !Array.isArray(x); };
  var objs = function (x) { return Array.isArray(x) ? x.filter(isObj) : []; };
  // AI-CLEAN-BEGIN: the same cleaning as site/functions/ai (cleanAI), so an older AI message with a presentation form (״והעמקﬨ״) or a letter of
  // another script inside a Hebrew word shows right too (Moshe 19.11.2026; update-158 fixes the rows themselves)
  var ALIEN_RE = /[\u0370-\u03FF\u0400-\u052F\u0530-\u058F\u0600-\u06FF\u0750-\u077F\u0900-\u0FFF\u1100-\u11FF\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFB50-\uFDFF\uFE70-\uFEFF\uFF00-\uFFEF]/g,
    LATIN_IN_WORD = /([\u05D0-\u05EA])[A-Za-z]{1,3}(?=[\u05D0-\u05EA])/g;
  function cleanAI(t) { return String(t || "").replace(/[\uFB1D-\uFB4F]/g, function (c) { return c.normalize ? c.normalize("NFKC") : c; }).replace(ALIEN_RE, "").replace(LATIN_IN_WORD, "$1"); }
  // AI-CLEAN-END
  function makePost(r, reactsOf, votesOf, reportsOf, meId) {
    var p = { id: r.id, author: r.by_ai ? AI : r.author, text: r.by_ai ? cleanAI(r.text || "") : r.text || "", ts: T(r.created_at), reactions: reactsOf || {} };
    if (r.written_at) p.written = T(r.written_at);   // when a message that waited without a connection was written (update-295)
    if (r.reply_to) p.replyTo = r.reply_to;
    if (isObj(r.quote)) p.quote = r.quote;
    if (objs(r.sources).length) p.sources = objs(r.sources);
    if (objs(r.files).length) p.files = objs(r.files);
    if (isObj(r.poll)) p.poll = { q: String(r.poll.q || ""), voters: pollTally ? ((pollTally[r.id] || {}).voters || 0) : undefined, opts: (Array.isArray(r.poll.opts) ? r.poll.opts : []).map(function (t, i) {
      var tl = pollTally && pollTally[r.id] && pollTally[r.id].counts, tw = pollTally && pollTally[r.id] && pollTally[r.id].who;
      // update-130.sql: once the member has voted, who chose each answer (Moshe 15.11.2026)
      return { t: t, n: tl ? tl[i] : undefined, who: tw && Array.isArray(tw[i]) ? tw[i].map(String) : undefined, votes: (votesOf || []).filter(function (v) { return v.option_no === i && (!pollTally || v.member_id === meId); }).map(function (v) { return v.member_id; }) };
    }) };
    if (r.mentions && r.mentions.length) p.mentions = r.mentions;
    if (isObj(r.forwarded)) p.fwd = r.forwarded;
    if (r.edited_at) p.edited = T(r.edited_at);
    if (r.via_mail) p.viaMail = true;   // came by the mail bridge (update-40)
    if (r.done_at) p.doneAt = T(r.done_at);   // a report in the "עוזר AI" chat that was fixed (update-244); only contact_fixed sets it
    if (r.deleted) { p.deleted = true; p.deletedBy = r.deleted_by; }
    if (r.asked_by) p.askedBy = r.asked_by;
    if (r.asked_hidden) { p.askedHidden = true; if (myAsked[r.id]) p.askedBy = meId; }   // update-274.sql: asked_by is empty; only the asker's own list knows
    if ("mood" in r) hasV98 = true;   // "מחשבה בתהליך" and "איך זה נוגע בי" (update-98.sql): written back only once the columns exist
    if (r.mood === "open" || r.mood === "unsure") p.mood = r.mood;
    if (r.heart) p.heart = r.heart;
    if (reportsOf) p.reports = reportsOf;
    return p;
  }

  // a notification as the page holds it; build and the in-place change both use it
  function makeNote(n) {
    var t = n.target || {};
    return { id: n.id, to: n.to_member, kind: n.kind, text: n.text, target: { s: t.s ? idToSlug[t.s] || t.s : undefined, t: t.t, p: t.p, ev: t.ev, sd: t.sd || undefined, g: t.g || undefined, ct: t.ct || undefined }, ts: T(n.created_at), popped: n.popped, from: n.from_member || undefined };
  }
  // the margin notes, with their marks and replies, made from the rows read. Also on their own, into the state the page holds, when a live
  // change touched only them (current): the page then draws only the note that changed (29.12.2026, "the post shakes with every side note")
  function placeMargins(st) {
    var L = function (t) { return raw[t] ? Array.from(raw[t].values()) : []; };
    // the margin notes (update-98.sql), oldest first
    // and the marks on them, as in the chat (update-215: each row has its emoji; a row from before it is a like)
    var mnMarks = {}; L("margin_note_likes").forEach(function (x) { var r = mnMarks[x.note_id] = mnMarks[x.note_id] || {}, e = x.emoji || "👍"; (r[e] = r[e] || []).push(x.member_id); });
    if (L("margin_notes").some(function (n) { return "edited_at" in n; }) || L("margin_note_replies").length) st.v231 = true;   // update-231 is in
    // and the replies on them, one flat thread each, oldest first (update-231); a note written over carries when (edited)
    // a reply edited (its writer only) and the marks on it, as on a note (update-261, Yossi 10.12.2026)
    var rlMarks = {}; L("margin_reply_likes").forEach(function (x) { var r = rlMarks[x.reply_id] = rlMarks[x.reply_id] || {}, e = x.emoji || "👍"; (r[e] = r[e] || []).push(x.member_id); });
    if (L("margin_note_replies").some(function (x) { return "edited_at" in x; }) || L("margin_reply_likes").length) st.v261 = true;   // update-261 is in
    var mnReplies = {}; L("margin_note_replies").forEach(function (x) { (mnReplies[x.note_id] = mnReplies[x.note_id] || []).push({ id: x.id, by: x.author, text: x.text, ts: T(x.created_at), edited: x.edited_at ? T(x.edited_at) : undefined, reactions: rlMarks[x.id] || {} }); });
    Object.keys(mnReplies).forEach(function (k) { mnReplies[k].sort(function (a, b) { return a.ts - b.ts; }); });
    st.margins = L("margin_notes").map(function (n) { return { id: n.id, post: n.post_id, by: n.author, quote: n.quote, text: n.text, ts: T(n.created_at), edited: n.edited_at ? T(n.edited_at) : undefined, reactions: mnMarks[n.id] || {}, replies: mnReplies[n.id] || [] }; })
      .sort(function (a, b) { return a.ts - b.ts; });
  }
  function build() {
    if (!raw || !meNow) return null;
    offSoon();   // the offline copy follows what the page holds, at most once in 20 seconds
    overlay();   // what is still on its way to the database stays on the page
    if (!loading) shownSig = null;   // set again by load(); a build from live rows makes the next full read compare afresh
    var meId = meNow, mine = raw.profiles.get(String(meId));
    if (!mine) return null;
    var isAdmin = mine.is_admin;
    var L = function (t) { return Array.from(raw[t].values()); };
    var byTime = function (a, b) { return T(a.created_at) - T(b.created_at) || (String(a.id) < String(b.id) ? -1 : 1); };

    var profiles = L("profiles"), spaces = L("spaces"), threads = L("threads"), posts = L("posts").sort(byTime), reactions = L("reactions"),
      votes = L("poll_votes"), cats = L("categories").sort(function (a, b) { return a.sort - b.sort; }), events = L("events"), chav = L("chavruta"),
      notes = L("notifications").sort(function (a, b) { return byTime(b, a); }), reads = L("reads"), follows = L("follows"), bal = L("credit_balances"),
      texts = L("site_texts"), settings = L("settings"), contacts = L("contacts"), purchases = L("purchases"), usage = L("ai_usage"),
      apps = L("applications"), tagAccess = L("tag_access");
    var adminRows = [L("invitations"), L("admin_log").sort(byTime), L("reports"), L("ai_guides"), L("ai_proposals"), L("ai_ideas"), L("ai_advice").sort(byTime), L("client_errors")];
    // rows by what they belong to, so a big site is not searched again for every thread
    var members = groupBy(L("space_members"), "space_id"), answers = groupBy(L("event_answers"), "event_id"), recs = groupBy(L("app_recommenders"), "app_id"),
      threadPosts = groupBy(posts.filter(function (p) { return p.thread_id; }), "thread_id"),
      chatPosts = groupBy(posts.filter(function (p) { return !p.thread_id; }), "space_id");

    slugToId = {}; idToSlug = {};
    spaces.forEach(function (s) { var k = spaceKey(s); if (k !== s.id) { slugToId[k] = s.id; idToSlug[s.id] = k; } });
    var key = function (id) { return idToSlug[id] || id; };

    var st = {
      unread: unreadNow ? { at: unreadNow.at, n: Object.keys(unreadNow.n).reduce(function (o, k) { o[k.replace(/^s:(.+)$/, function (_, id) { return "s:" + (idToSlug[id] || id); })] = unreadNow.n[k]; return o; }, {}) } : undefined,
      me: meId, users: [], prefs: {}, spaces: [], threads: [], categories: cats.map(function (c) { return c.name; }),
      events: [], chavruta: [], notes: [], reads: {}, follows: {}, unfollowed: {}, credits: {}, purchases: [], aiUsage: [],
      contacts: [], applications: [], invitations: [], adminLog: [], texts: {}, guides: [], proposals: [], proposalsPending: [], proposalsRejected: [], aiIdeas: [],
      outbox: [], aiChats: {}, drafts: {}, toured: {}, tips: {}, noTips: {}, aboutSeen: {}, notesSeen: {}, tagsMoadim: true,
      simchas: [], simchasSeen: {}, aiToured: {}
    };

    st.pollPriv = !!pollTally;
    // update-130.sql installed: the tally carries 'who' (null until the member votes); before it, the page does not promise names
    st.pollWho = !!pollTally && Object.keys(pollTally).some(function (k) { return pollTally[k] && "who" in pollTally[k]; });   // update-47.sql: only the member's own votes are readable; the results come from poll_tally / poll_vote
    // restricted tags (update-33.sql): a tag only invited members see, and who was invited
    st.tagRestricted = {}; st.tagAccess = {};
    cats.forEach(function (c) { if ("restricted" in c) st.v33 = true; if (c.restricted) st.tagRestricted[c.name] = true; });
    tagAccess.forEach(function (a) { (st.tagAccess[a.tag] = st.tagAccess[a.tag] || []).push(a.member_id); });
    // circles and content for married members only (update-57.sql). The database sends the married tag and married places only to
    // those who may see them, so for anyone else st.tagMarried stays empty and nothing of it shows
    st.tagMarried = {};
    cats.forEach(function (c) { if ("married_only" in c) st.v57 = true; if (c.married_only) st.tagMarried[c.name] = true; });

    // the member's own bookmarks (update-44.sql): [{ t: thread, p: message or null, ts }]. Before that update they are in prefs.saved.
    if (hasV44) {
      st.v44 = true; st.saved = [];
      L("saved_items").forEach(function (r) { if (r.member_id === meId) st.saved.push({ t: r.thread_id, p: r.post_id || null, ts: T(r.saved_at) || Date.now() }); });
    }

    profiles.forEach(function (p) {
      st.users.push({ id: p.id, name: p.name, email: p.email, title: p.title || "", bio: p.bio || "", background: p.background || "",
        photo: p.photo_url || undefined, admin: p.is_admin, inner: p.is_inner, joined: T(p.joined_at),
        learningNow: p.learning_now || "", noRank: !!p.no_rank, removed: p.removed_at ? T(p.removed_at) : undefined, readOnly: !!p.read_only, hidden: !!p.hidden });
      // update-279: only the management reads the flag itself (profile_private); it is written back only by the management
      if (p.hidden !== undefined) st.v279 = hasV279 = true;
      // update-275: the database has "צפייה בלבד"; only then is it written back (see rowsOf)
      if ("read_only" in p) st.v275 = hasV275 = true;
      // the database already has update-28's columns: only then are they written back (see rowsOf) and listened to (see live)
      if ("learning_now" in p) st.v28 = hasV28 = true;
      var pr = p.prefs || {};
      st.prefs[p.id] = pr;
      // the per-member conveniences of the site live inside prefs.ui
      var u = pr.ui || {};
      if (u.toured) st.toured[p.id] = true;
      if (u.noTips) st.noTips[p.id] = true;
      if (u.aboutSeen) st.aboutSeen[p.id] = true;
      if (u.tips) st.tips[p.id] = u.tips;
      if (u.notesSeen) st.notesSeen[p.id] = u.notesSeen;
      if (u.simchasSeen) st.simchasSeen[p.id] = u.simchasSeen;
      if (u.aiToured) st.aiToured[p.id] = true;
    });

    // reactions and votes, by post
    var reacts = {}, pollv = {};
    // no prototype on the map: a mark named like a built-in ("constructor") must not stop the whole site loading
    reactions.forEach(function (r) { var m = reacts[r.post_id] = reacts[r.post_id] || Object.create(null), who = m[r.emoji]; if (!who) who = m[r.emoji] = []; who.push(r.member_id); });
    votes.forEach(function (v) { (pollv[v.post_id] = pollv[v.post_id] || []).push(v); });
    var reported = {};
    adminRows[2].forEach(function (r) { (reported[r.post_id] = reported[r.post_id] || []).push(r.member_id); });

    function post(r) { return makePost(r, reacts[r.id], pollv[r.id], reported[r.id], meId); }
    // one unreadable post is left out and written to the bug helper; the rest of the site still opens
    function postsOf(rows) {
      var out = [];
      rows.forEach(function (r) { try { out.push(post(r)); } catch (e) { logFail("build post", e); } });
      return out;
    }

    spaces.forEach(function (s) {
      var k = key(s.id);
      var sp = { id: k, kind: s.kind, public: s.is_public, name: s.name || "", owner: s.owner || "", created: T(s.created_at),
        members: (members[s.id] || []).map(function (m) { return m.member_id; }) };
      if (s.fixed) sp.fixed = true;
      if ("circle" in s) st.v57 = true;
      if (s.circle) sp.circle = key(s.circle);
      if ("circle_sub" in s) st.v277 = true;   // update-277: a place inside a group
      if (s.circle_sub) sp.sub = true;
      if (s.married_only) sp.married = true;
      if (s.kind === "chat") sp.messages = postsOf(chatPosts[s.id] || []);
      // recent mode: older history exists and can be asked for
      if (RECENT_DAYS && recentSince && s.created_at < recentSince) { if (s.kind === "chat" && !complete.chats[s.id]) sp.older = true; if (s.kind !== "chat" && !complete.lists[s.id]) sp.olderThreads = true; }
      st.spaces.push(sp);
    });
    threads.forEach(function (t) {
      // a discussion with no message at all (its first message never came: Eliyahu, 15-16.11.2026) is not shown to other members: all of
      // a recent discussion's messages are here, so none means none. Its author sees it (to write the first message in it again), and so
      // does the management; one just opened waits two minutes, its first message may be a moment behind it
      if (!(threadPosts[t.id] || []).length && t.author !== meId && !isAdmin && !(RECENT_DAYS && recentSince && t.created_at < recentSince && !complete.threads[t.id])
        && Date.now() - T(t.created_at) > 120000) return;
      if ("flavor" in t) st.v43 = true;   // thread kinds (update-43.sql): written back only once the column exists
      if ("flavors" in t) st.v47 = true;  // several kinds on one discussion (update-47.sql), the same way
      if ("tag_suggest" in t) st.v61 = true;   // the AI's tag suggestion waiting for the management (update-61.sql), the same way
      if ("behind" in t) st.v97 = true;   // "מאחורי החידוש", "שאלת השבוע" and "ספר בהמשכים" (update-97.sql), the same way
      if ("teiku" in t) st.v98 = true;   // "שבעים פנים" and "תיקו" (update-98.sql), the same way
      st.threads.push({ faces: t.faces || undefined, teiku: t.teiku && typeof t.teiku === "object" ? Object.assign({}, t.teiku, { at: T(t.teiku.at) }) : undefined, tagSuggest: t.tag_suggest || undefined, id: t.id, spaceId: key(t.space_id), kind: t.kind === "article" || t.kind === "inspiration" ? t.kind : undefined, title: t.title,
        abstract: t.abstract || undefined, flavor: t.flavor || undefined, flavors: t.flavors && t.flavors.length ? t.flavors : undefined, author: t.author, ts: T(t.created_at), pinned: t.pinned, tags: t.tags || [], views: t.views,
        behind: t.behind || undefined, imported: t.imported || undefined, weekq: T(t.weekq_at) || undefined, serial: t.serial || undefined,
        posts: postsOf(threadPosts[t.id] || []), older: !!(RECENT_DAYS && recentSince && t.created_at < recentSince && !complete.threads[t.id]) || undefined });
    });

    events.forEach(function (e) {
      var a = answers[e.id] || [];
      var pick = function (k) { return a.filter(function (x) { return x.answer === k; }).map(function (x) { return x.member_id; }); };
      var asked = {}; a.forEach(function (x) { if (x.asked_again) asked[x.member_id] = true; });
      st.events.push({ id: e.id, title: e.title, ts: T(e.starts_at), place: e.place, desc: e.description || "", by: e.created_by,
        going: pick("going"), maybe: pick("maybe"), notGoing: pick("not"), asked: asked, invited: e.invited && e.invited.length ? e.invited : undefined,
        sheet: e.sheet || undefined });   // the meeting's source sheet (update-69.sql)
    });
    chav.forEach(function (c) { st.chavruta.push({ id: c.id, by: c.created_by, topic: c.topic, when: c.when_text, mode: c.mode, level: c.style, note: c.note || "", ts: T(c.created_at) }); });
    notes.forEach(function (n) { st.notes.push(makeNote(n)); });
    reads.forEach(function (r) { (st.reads[r.member_id] = st.reads[r.member_id] || {})[r.key.replace(/^s:(.+)$/, function (_, id) { return "s:" + key(id); })] = T(r.read_at); });
    follows.forEach(function (f) { var list = f.following ? st.follows : st.unfollowed; (list[f.member_id] = list[f.member_id] || []).push(f.thread_id); });
    bal.forEach(function (b) { st.credits[b.member_id] = b.balance; });
    purchases.forEach(function (p) { st.purchases.push({ id: p.id, user: p.member_id, amount: p.credits, nis: Number(p.amount_ils), ts: T(p.created_at) }); });
    usage.forEach(function (u) { st.aiUsage.push({ user: u.member_id, kind: u.kind, credits: u.credits, usd: Number(u.cost_usd), provider: u.provider || "claude", ts: T(u.created_at) }); });
    texts.forEach(function (t) { st.texts[t.key] = t.value; });
    settings.forEach(function (s) {
      if (s.key === "billing") st.billing = s.value;
      else if (s.key === "ai") st.aiCfg = s.value;
      else if (s.key === "inner_name") st.innerName = s.value && s.value.name;
      else if (s.key === "demo_link") st.demoLink = !!(s.value && s.value.on);
      else if (s.key === "glance_members") st.glanceOn = !!(s.value && s.value.on);
      else if (s.key === "serial_book") st.serialOn = !!(s.value && s.value.on);   // "ספר בהמשכים", the switch in ניהול; not set means off
      else if (s.key === "slow_reading") st.slowRead = s.value || null;   // the month's "קריאה איטית": { t: the thread }
      else if (s.key === "daf_close") st.dafCloseOn = !!(s.value && s.value.on);   // "סגירת דף" on the learning card, the switch in ניהול; not set means off
      else if (s.key === "study_tracks") st.tracksOn = !!(s.value && s.value.on);   // group study tracks (update-91), the switch in ניהול; not set means off
      else if (s.key === "nav_trial") st.navTrial = !!(s.value && s.value.on);   // the navigation trial switch (ניהול); not set means on
      else if (s.key === "glance_windows") st.glanceWin = s.value || {};
      else if (s.key === "issue") st.issue = s.value || null;
      else if (s.key === "inactive") st.inactiveCfg = s.value || {};   // the days before a warm word and before the management is asked (update-66)   // "הסוגיה שעל הפרק", an option; absent = off
    });
    contacts.forEach(function (c) { st.contacts.push({ id: c.id, by: c.created_by, type: c.type, subject: c.subject || "", text: c.text, ts: T(c.created_at), status: c.status, handledAt: T(c.handled_at), handledBy: c.handled_by,
      // the update and the question to the member, in his chat with עוזר AI (update-225)
      reply: c.reply || "", replyAt: T(c.reply_at), ask: c.ask || "", askAt: T(c.ask_at), answer: c.answer || "", answerAt: T(c.answer_at) }); });
    apps.forEach(function (a) {
      st.applications.push({ id: a.id, name: a.name, email: a.email, title: a.title || "", bio: a.bio, background: a.background || "", photo: a.photo_url || undefined,
        prefs: a.prefs || {}, status: a.status, ts: T(a.created_at), decidedAt: T(a.decided_at), decidedBy: a.decided_by, inviteId: a.invite_id || undefined,
        recommenders: (recs[a.id] || []).map(function (r) {
          return { id: r.member_id, status: r.status, strengths: r.strengths || undefined, weaknesses: r.weaknesses || undefined, fit: r.fit || undefined, note: r.note || undefined, ts: T(r.answered_at) };
        }) });
    });
    if (isAdmin) {
      adminRows[0].forEach(function (i) { st.invitations.push({ id: i.id, email: i.email, subject: i.subject || undefined, note: i.note || "", by: i.invited_by, status: i.status, appId: i.app_id || undefined, mergedInto: i.merged_into || undefined, ts: T(i.created_at) }); });
      adminRows[1].forEach(function (l) { st.adminLog.push({ id: l.id, ts: T(l.created_at), by: l.by_member, text: l.text }); });
      adminRows[3].forEach(function (g) { st.guides.push({ id: g.id, scope: g.scope === "all" ? "all" : key(g.scope), text: g.text, learned: g.learned, author: g.author, ts: T(g.created_at) }); });
      // a rejected suggestion stays (update-155), apart: only the learning reads it, so it is never suggested again
      adminRows[4].forEach(function (p) { var x = { id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : key(p.scope), text: p.text, reason: p.reason || "", ts: T(p.created_at) };
        // 'pending' waits for the manager (update-156) and is not shown to the management; 'review' is what the manager passed on
        if (p.status === "rejected") { x.rejected = T(p.decided_at) || x.ts; st.proposalsRejected.push(x); } else if (p.status === "pending") st.proposalsPending.push(x); else st.proposals.push(x); });
      adminRows[5].forEach(function (i) { st.aiIdeas.push({ id: i.id, text: i.text, reason: i.reason || "", sent: T(i.sent_at), done: T(i.done_at), ts: T(i.created_at) }); });
      st.advice = adminRows[6].map(function (a) { return { id: a.id, kind: a.kind, title: a.title, why: a.why || "", action: a.action || null, status: a.status, by: a.decided_by || null, decided: T(a.decided_at), ts: T(a.created_at) }; });
      // the silences waiting for the management, newest first (update-66.sql)
      st.inactive = L("inactive_notes").filter(function (n) { return n.kind === "alert"; }).sort(function (a, b) { return T(b.at) - T(a.at); })
        .map(function (n) { return { id: n.id, member: n.member_id, days: n.days, ts: T(n.at), decided: n.decided || null }; });
      st.clientErrors = adminRows[7].map(function (e) { return { message: e.message, place: e.place || "", member: e.member_id, ts: T(e.created_at) }; });
      st.bugs = L("bug_marks").sort(function (a, b) { return T(b.last_seen) - T(a.last_seen); }).map(function (b) {
        return { sig: b.signature, source: b.source, sample: b.sample || "", place: b.place || "", n: b.n, members: b.members, first: T(b.first_seen), last: T(b.last_seen),
          status: b.status, resolvedAt: T(b.resolved_at), resolvedBy: b.resolved_by || null };
      });
    }
    placeMargins(st);
    // simchas, newest first, each with the members who wished mazal tov
    var wishes = groupBy(L("simcha_wishes"), "simcha_id");
    st.simchas = L("simchas").sort(function (a, b) { return T(b.created_at) - T(a.created_at); }).map(function (x) {
      return { id: x.id, member: x.member_id, kind: x.kind, text: x.text || "", by: x.created_by, ts: T(x.created_at),
        wishes: (wishes[x.id] || []).map(function (w) { return w.member_id; }) };
    });

    keepAiLive(st);
    return st;
  }
  // the representative's answers still being written (29-attachments-polls-voice, askPublic: window.LADAAT_AI_LIVE): the same bubble stays in its
  // place when the page is built anew, until the saved row comes (the same id) or two minutes passed
  function keepAiLive(st) {
    var reg = window.LADAAT_AI_LIVE;
    if (!reg) return;
    Object.keys(reg).forEach(function (id) {
      var e = reg[id];
      if (Date.now() - e.at > 120000) { delete reg[id]; return; }
      var list = e.t ? ((st.threads || []).find(function (t) { return t.id === e.t; }) || {}).posts : ((st.spaces || []).find(function (s) { return s.id === e.s; }) || {}).messages;
      if (list && !list.some(function (x) { return x.id === id; })) list.push(e.post);
    });
  }

  // ---------- phase 2b, step 4: search and unread counts by the server (config.js serverSearch; update-62.sql) ----------
  // Both answer under the database's reading rules, so a private place or married content never shows up in a result or a count.
  // Each answers null when the switch is off or the database does not have update-62 yet, and the page then searches and counts itself.
  var SERVER_SEARCH = !!cfg.serverSearch;
  // messages holding the words, newest first, 50 at a time; before: the time (ms) of the last one shown, for the next page
  async function searchPosts(q, before) {
    if (!SERVER_SEARCH || !meNow) return null;
    // "שן" is "AI" on the Hebrew keyboard (Moshe 27.11.2026): the whole search alone, or after "עוזר" or "@", is searched as AI
    // (and not "כאב שן" or "שן תחת שן", where it is the word itself)
    var q0 = String(q || ""), q1 = q0.trim() === "שן" ? "AI" : q0.replace(/(@|עוזר\s+)שן(?=\s|$)/g, "$1AI");
    var r = await sb.rpc("search_posts", { q: q1, before: before ? ISO(before) : null, lim: 50 });
    if (r.error) {
      if (/safepage|netfree|etrog|<html|<!doctype/i.test(String(r.error.message || ""))) { logFail("search blocked by the member's filter", { message: "filter page" }); return { blocked: true }; }
      if (r.error.code !== "PGRST202") logFail("search", r.error);
      return null;
    }
    return (r.data || []).map(function (row) {
      return { post: makePost(row, null, null, null, meNow), space: idToSlug[row.space_id] || row.space_id, thread: row.thread_id || null };
    });
  }
  // { "t:<thread>": n, "s:<chat>": n, me: messages I wrote }, keyed as the page keys its read marks
  // the discussions from before the member joined that he never opened (update-245): for "מה שנלמד לפני שהצטרפת" on the home page
  async function beforeJoinThreads() {
    if (!meNow) return [];
    var r = await sb.rpc("before_join_threads");
    if (r.error) { if (r.error.code !== "PGRST202") logFail("before join", r.error); return []; }
    return (r.data || []).map(function (x) { return { id: x.id, spaceId: idToSlug[x.space_id] || x.space_id, title: x.title || "", tags: x.tags || [], n: x.n || 0, ts: T(x.created_at) }; });
  }
  async function unreadCounts() {
    if (!SERVER_SEARCH || !meNow) return null;
    var r = await sb.rpc("unread_counts");
    if (r.error) { if (r.error.code !== "PGRST202") logFail("unread counts", r.error); return null; }
    var out = {};
    (r.data || []).forEach(function (x) { out[String(x.k).replace(/^s:(.+)$/, function (_, id) { return "s:" + (idToSlug[id] || id); })] = x.n; });
    return out;
  }

  // ---------- phase 2b, step 2: the state changes in place (config.js liveInPlace) ----------
  // A live message or mark changes only its own object in the state the page holds, instead of a build of everything. The rows changed
  // since the page last took its state are listed; anything else (another table, a full read, a message the page cannot place) makes the
  // next state a whole build, as before. The page asks at the same moment it would build (after its own changes are saved), never
  // when the row arrives, so a change of the member's own that is still on its way is not overwritten.
  // tools/tests/in-place.js checks that the result equals a whole build from the same rows, over thousands of random changes.
  var IN_PLACE = !!cfg.liveInPlace, cur = null, changedRows = [], wholeBuild = true;
  var MARGIN_TABLES = { margin_notes: 1, margin_note_likes: 1, margin_note_replies: 1, margin_reply_likes: 1 };
  function noteChange(table, key) {
    if (!IN_PLACE || wholeBuild) return;
    if ((table === "posts" || table === "reactions" || table === "notifications" || MARGIN_TABLES[table]) && key != null) changedRows.push([table, key]); else wholeBuild = true;
  }
  var byTimeRow = function (a, b) { return a.ts - b.ts || (String(a.id) < String(b.id) ? -1 : 1); };
  function postOfRow(r) {
    var rx = null, votes = null, reps = null;
    raw.reactions.forEach(function (x) { if (x.post_id === r.id) { rx = rx || Object.create(null); (rx[x.emoji] = rx[x.emoji] || []).push(x.member_id); } });
    if (raw.poll_votes && r.poll) raw.poll_votes.forEach(function (v) { if (v.post_id === r.id) (votes = votes || []).push(v); });
    if (raw.reports) raw.reports.forEach(function (x) { if (x.post_id === r.id) (reps = reps || []).push(x.member_id); });
    return makePost(r, rx, votes, reps, meNow);
  }
  // the list a message belongs in, as build places it; null where build would show it nowhere
  function listOf(st, r) {
    var i;
    if (r.thread_id) { for (i = 0; i < st.threads.length; i++) if (st.threads[i].id === r.thread_id) return st.threads[i].posts; return null; }
    var k = idToSlug[r.space_id] || r.space_id;
    for (i = 0; i < st.spaces.length; i++) if (st.spaces[i].id === k) return st.spaces[i].kind === "chat" ? st.spaces[i].messages : null;
    return null;
  }
  // where a message is in the state: in the list its row names (one list, not all of them); a deleted row names none, so then everywhere
  function findPost(st, id, r) {
    var i, j, ps;
    if (r) { ps = listOf(st, r); if (ps) for (j = 0; j < ps.length; j++) if (ps[j].id === id) return { list: ps, at: j }; return null; }
    for (i = 0; i < st.threads.length; i++) { ps = st.threads[i].posts; for (j = 0; j < ps.length; j++) if (ps[j].id === id) return { list: ps, at: j }; }
    for (i = 0; i < st.spaces.length; i++) { ps = st.spaces[i].messages; if (ps) for (j = 0; j < ps.length; j++) if (ps[j].id === id) return { list: ps, at: j }; }
    return null;
  }
  // my marks on a message, as the comparison (rowsOf) counts them: only on another member's message
  function markKeys(p) {
    var out = [];
    if (p && p.author !== meNow) Object.keys(p.reactions || {}).forEach(function (e) { if ((p.reactions[e] || []).indexOf(meNow) !== -1) out.push(p.id + "|" + meNow + "|" + e); });
    return out;
  }
  function placePost(st, id) {
    var r = raw.posts.get(String(id)), was = findPost(st, id, r), old = was ? was.list[was.at] : null, p = null;
    if (!was && !r) return;
    if (was) was.list.splice(was.at, 1);
    var list = r && listOf(st, r);
    // a discussion with no message is not shown to the others (build): one left with none, or one that gets its first, is a whole build
    if ((was && !was.list.length) || (r && r.thread_id && !list && raw.threads.get(String(r.thread_id)))) emptied = true;
    if (lastChanges) lastChanges.push({ id: String(id), was: !!old, now: !!list });
    if (list) {
      p = postOfRow(r);
      var at = list.length;
      while (at > 0 && byTimeRow(list[at - 1], p) > 0) at--;
      list.splice(at, 0, p);
    }
    if (!last) return;
    // remembered as the comparison would remember them, so the next save sends nothing back: my message, and my marks on others'
    markKeys(old).forEach(function (k) { delete last["reactions|" + k]; });
    markKeys(p).forEach(function (k) {
      var x = k.split("|");
      last["reactions|" + k] = { row: JSON.stringify({ post_id: x[0], member_id: meNow, emoji: x.slice(2).join("|") }), how: "insertOnly", table: "reactions", id: k };
    });
    if (p && r.author === meNow) last["posts|" + r.id] = { row: JSON.stringify(postRow(p, idToSlug[r.space_id] || r.space_id, r.thread_id || null)), how: "upsert", table: "posts", id: r.id };
  }
  // a notification in the state's list, newest first (as build sorts them: time, then id, both descending)
  function placeNote(st, id) {
    for (var i = 0; i < st.notes.length; i++) if (st.notes[i].id === id) { st.notes.splice(i, 1); break; }
    var r = raw.notifications && raw.notifications.get(String(id));
    if (lastChanges) lastChanges.push({ note: String(id) });
    if (!r) { if (last) delete last["notifications|" + id]; return; }
    var n = makeNote(r), at = 0;
    while (at < st.notes.length && (st.notes[at].ts > n.ts || (st.notes[at].ts === n.ts && String(st.notes[at].id) > String(n.id)))) at++;
    st.notes.splice(at, 0, n);
    // remembered as the comparison (rowsOf) would remember it, so the next save sends nothing back
    if (!last) return;
    var tg = n.target || {}, target = { s: tg.s ? spaceDbId(tg.s) : undefined, t: tg.t || undefined, p: tg.p || undefined, ev: tg.ev || undefined };
    last["notifications|" + n.id] = n.to === meNow ? { row: JSON.stringify({ popped: !!n.popped }), how: "update", table: "notifications", id: n.id }
      : { row: JSON.stringify({ id: n.id, to_member: n.to, kind: n.kind, text: n.text, target: target, created_at: ISO(n.ts) }), how: "insertOnly", table: "notifications", id: n.id };
  }
  // what the last in-place change touched ({id, was, now} for a message, {note} for a notification), so the page draws only that;
  // null after a whole build
  var lastChanges = null, emptied = false;
  function current() {
    var st = cur;
    lastChanges = null;
    if (raw && meNow) offSoon();
    if (!IN_PLACE || !st || wholeBuild || !raw) { var b = build(); changedRows = []; wholeBuild = false; return b; }
    lastChanges = [];
    if (!changedRows.length) return st;
    // a poll's results come from the server's tally (pollTally), the same object build reads, so a message with a poll is made the same
    // way here; a vote itself arrives through poll_votes, which makes the next state a whole build
    overlay();
    var posts = {}, notes = {}, margins = false;
    changedRows.forEach(function (c) { if (MARGIN_TABLES[c[0]]) margins = true; else if (c[0] === "notifications") notes[c[1]] = true; else posts[c[0] === "posts" ? c[1] : String(c[1]).split("|")[0]] = true; });
    var said = {}; changedRows.forEach(function (c) { if (c[0] === "posts") said[c[1]] = true; });
    changedRows = [];
    emptied = false;
    Object.keys(posts).forEach(function (id) { placePost(st, id); });
    // a message whose marks alone changed: the page puts anew only its marks
    lastChanges.forEach(function (c) { if (c.id && c.was && c.now && !said[c.id]) c.rx = true; });
    // (into the same object: the page holds it)
    if (emptied) { var whole = build(); Object.keys(st).forEach(function (k) { delete st[k]; }); Object.assign(st, whole); lastChanges = null; cur = st; return st; }
    Object.keys(notes).forEach(function (id) { placeNote(st, id); });
    if (margins) {
      placeMargins(st);
      lastChanges.push({ margin: true });
      // remembered as the comparison would remember them, so the next save sends nothing back
      if (last) {
        Object.keys(last).forEach(function (k) { if (MARGIN_TABLES[last[k].table]) delete last[k]; });
        rowsOf(st).forEach(function (x) { if (MARGIN_TABLES[x[0]]) last[x[0] + "|" + x[1]] = { row: JSON.stringify(x[2]), how: x[3], table: x[0], id: x[1] }; });
      }
    }
    shownSig = null;
    return st;
  }

  // ---------------------------------------------------------------------------
  // writing: compare with what was last read or written, and send only changes
  // ---------------------------------------------------------------------------
  var last = null;   // "table|id" → the row as JSON; null until the page takes its first state
  // a message as the database keeps it; the comparison (rowsOf) and a direct write (write) build it the same way
  // a Gemini key pasted into a message by mistake (the security report, 23.11.2026): hidden before it is saved, here, where every message
  // passes. site/functions/ai hides it before a model too, and the member hears of it once, in his chat with עוזר AI (update-250; no toast
  // beside it, the manager 27.11.2026: two notes on one thing is too much)
  var KEY_IN_TEXT = /\bAIza[0-9A-Za-z_\-]{30,}|\bAQ\.[0-9A-Za-z_\-]{20,}/g;
  function keyHide(p) {
    var t = String(p.text || "");
    if (!KEY_IN_TEXT.test(t)) return;
    KEY_IN_TEXT.lastIndex = 0;
    p.text = t.replace(KEY_IN_TEXT, "[מפתח הוסתר]");
  }
  function postRow(p, s, t) {
    keyHide(p);
    return { id: p.id, space_id: spaceDbId(s), thread_id: t || null, author: p.author === AI ? null : p.author, by_ai: p.author === AI,
      asked_by: p.askedHidden ? null : p.askedBy || null, ...(p.askedHidden ? { asked_hidden: true } : {}), text: p.text || "", reply_to: p.replyTo || null, quote: p.quote || null, sources: p.sources || [], files: p.files || [],
      poll: p.poll ? { q: p.poll.q, opts: p.poll.opts.map(function (o) { return o.t; }) } : null, mentions: p.mentions || [], forwarded: p.fwd || null,
      edited_at: ISO(p.edited), deleted: !!p.deleted, deleted_by: p.deletedBy || null, created_at: ISO(p.ts),
      ...(hasV98 ? { mood: p.mood || null, heart: p.heart ? String(p.heart).slice(0, 240) : null } : {}) };
  }
  // the simchas already shown: the page's list and the one the database holds, joined. A page that is old, or came from another device, wrote
  // its own shorter list over it, and a greeting already answered came back (Moshe 17.12.2026)
  function seenUnion(mine, me) {
    var p = raw && raw.profiles && raw.profiles.get(me), theirs = (p && p.prefs && p.prefs.ui && p.prefs.ui.simchasSeen) || [], out = mine.slice();
    theirs.forEach(function (x) { if (out.indexOf(x) === -1) out.push(x); });
    return out;
  }
  function rowsOf(st) {
    var me = st.me, isAdmin = !!(st.users.find(function (u) { return u.id === me; }) || {}).admin;
    var out = [];   // [table, id, row, how]  how: upsert | update | insertOnly
    function add(table, id, row, how) { out.push([table, id, row, how || "upsert"]); }

    // my own profile (and, for the management, the inner circle and the management flags)
    st.users.forEach(function (u) {
      if (u.id !== me && !isAdmin) return;
      var pr = Object.assign({}, st.prefs[u.id] || {});
      if (st.v44) delete pr.saved;   // bookmarks live in their own private table now
      if (u.id === me) pr.ui = { toured: !!st.toured[me], noTips: !!st.noTips[me], aboutSeen: !!st.aboutSeen[me], tips: st.tips[me] || {}, notesSeen: st.notesSeen[me] || null,
        simchasSeen: seenUnion((st.simchasSeen || {})[me] || [], me), aiToured: !!(st.aiToured || {})[me] };
      var row = { name: u.name, title: u.title || "", bio: u.bio || "", background: u.background || "", photo_url: u.photo || null, prefs: pr };
      // "לומד כעת" and leaving the rankings are each member's own; written only once the database has them (update-28)
      if (u.id === me && st.v28) { row.learning_now = String(u.learningNow || "").slice(0, 60); row.no_rank = !!u.noRank; }
      if (isAdmin) { row.is_inner = !!u.inner; row.is_admin = !!u.admin; if (st.v275 || hasV275) row.read_only = !!u.readOnly; if (st.v279 || hasV279) row.hidden = !!u.hidden; }
      // the private part was not read this time (update-248): written back empty it would erase the real one
      if (!prefsHeld) { delete row.prefs; delete row.is_inner; }
      add("profiles", u.id, row, "update");
    });

    st.spaces.forEach(function (s) {
      if (s.public) return;
      var dbId = spaceDbId(s.id);
      var srow = { id: dbId, kind: s.kind, is_public: false, name: s.name || "", owner: s.owner || me, created_at: ISO(s.created) };
      if (st.v57) { srow.married_only = !!s.married; srow.circle = s.circle ? spaceDbId(s.circle) : null; if (st.v277) srow.circle_sub = !!(s.sub && s.circle); }
      if (!s.fixed) add("spaces", dbId, srow, s.owner === me ? "upsert" : "skip");
    });
    // the members in a second pass, once every space row is queued: a circle's forum members are copied to its chat
    // by the database only when the chat row already exists (update-57.sql), and the chat may come after the forum
    st.spaces.forEach(function (s) {
      if (s.public) return;
      var dbId = spaceDbId(s.id);
      // a circle's chat takes its members from the circle's forum, in the database (update-57.sql); writing them twice would be refused
      if (!s.fixed && (s.owner === me || (isAdmin && s.members.indexOf(me) >= 0)) && !(s.circle && s.circle !== s.id && !s.sub)) s.members.forEach(function (m) { add("space_members", dbId + "|" + m, { space_id: dbId, member_id: m }, "insertOnly"); });
      // after the rows it needs, in the same queue; the count makes inviting someone more a new request
      if (s.announce && s.owner === me) add("chat_opened", dbId, { s: dbId, n: s.members.length }, "rpc");
    });

    function postSide(p, s, t) {
      if (p.pending) return;
      // a post in the AI's name is written only by the server (site/functions/ai, update-14.sql)
      var mineP = p.author === me;
      if (mineP || (isAdmin && (p.deleted || p.edited))) add("posts", p.id, postRow(p, s, t), mineP ? "upsert" : "update");
      Object.keys(p.reactions || {}).forEach(function (e) { if (p.author !== me && (p.reactions[e] || []).indexOf(me) !== -1) add("reactions", p.id + "|" + me + "|" + e, { post_id: p.id, member_id: me, emoji: e }, "insertOnly"); });
      if (p.poll && !st.pollPriv) p.poll.opts.forEach(function (o, i) { if (o.votes.indexOf(me) !== -1) add("poll_votes", p.id + "|" + me, { post_id: p.id, member_id: me, option_no: i }); });
      (p.reports || []).forEach(function (m) {
        // a member writes their own report; the management remembers the others' unwritten, so closing one (taking it off the post) deletes it
        if (m === me) add("reports", p.id + "|" + me, { post_id: p.id, member_id: me }, "insertOnly");
        else if (isAdmin) add("reports", p.id + "|" + m, { post_id: p.id, member_id: m }, "skip");
      });
    }
    st.threads.forEach(function (t) {
      var row = { id: t.id, space_id: spaceDbId(t.spaceId), kind: t.kind === "article" || t.kind === "inspiration" ? t.kind : "thread", title: t.title, abstract: t.abstract || null,
        author: t.author, pinned: !!t.pinned, tags: t.tags || [], created_at: ISO(t.ts) };   // the view count is the server's (threadViewed)
      if (st.v43) row.flavor = t.flavor || null;
      if (st.v47) row.flavors = t.flavors && t.flavors.length ? t.flavors : (t.flavor ? [t.flavor] : []);
      if (st.v61 && isAdmin) row.tag_suggest = t.tagSuggest || null;   // only the management keeps or clears a suggestion
      if (st.v97) { row.behind = t.behind || null; row.weekq_at = ISO(t.weekq); row.serial = t.serial || null; }
      if (st.v98) { row.faces = !!t.faces; row.teiku = t.teiku ? { q: String(t.teiku.q || "").slice(0, 400), by: t.teiku.by || null, at: ISO(t.teiku.at) } : null; }
      add("threads", t.id, row, t.author === me ? "upsert" : "update");
      t.posts.forEach(function (p) { postSide(p, t.spaceId, t.id); });
    });
    st.spaces.forEach(function (s) { (s.messages || []).forEach(function (p) { postSide(p, s.id, null); }); });

    st.categories.forEach(function (c, i) {
      if (!isAdmin) return;
      var row = { name: c, sort: i + 1 };
      if (st.v33) row.restricted = !!(st.tagRestricted || {})[c];
      if (st.v57) row.married_only = !!(st.tagMarried || {})[c];
      add("categories", c, row);
    });
    // who was invited to a restricted tag; the management writes it, a removal is a delete
    if (isAdmin && st.v33) Object.keys(st.tagAccess || {}).forEach(function (tag) {
      if (st.categories.indexOf(tag) === -1) return;
      (st.tagAccess[tag] || []).forEach(function (m) { add("tag_access", tag + "|" + m, { tag: tag, member_id: m }, "insertOnly"); });
    });

    st.events.forEach(function (e) {
      if (e.by === me) add("events", e.id, { id: e.id, title: e.title, starts_at: ISO(e.ts), place: e.place, description: e.desc || "", created_by: e.by, invited: e.invited || null }, "insertOnly");
      // the management may delete someone else's meeting: remembered unwritten, so its removal is sent (as with simchas)
      else if (isAdmin) add("events", e.id, { id: e.id }, "skip");
      var ans = (e.going || []).indexOf(me) !== -1 ? "going" : (e.maybe || []).indexOf(me) !== -1 ? "maybe" : (e.notGoing || []).indexOf(me) !== -1 ? "not" : null;
      if (ans) add("event_answers", e.id + "|" + me, { event_id: e.id, member_id: me, answer: ans, asked_again: !!(e.asked || {})[me] });
    });
    st.chavruta.forEach(function (c) { if (c.by === me) add("chavruta", c.id, { id: c.id, created_by: me, topic: c.topic, when_text: c.when, mode: c.mode, style: c.level || "לפי העניין", note: c.note || "", created_at: ISO(c.ts) }); });

    st.notes.forEach(function (n) {
      var tg = n.target || {}, target = { s: tg.s ? spaceDbId(tg.s) : undefined, t: tg.t || undefined, p: tg.p || undefined, ev: tg.ev || undefined };
      if (n.to === me) add("notifications", n.id, { popped: !!n.popped }, "update");
      else add("notifications", n.id, { id: n.id, to_member: n.to, kind: n.kind, text: n.text, target: target, created_at: ISO(n.ts) }, "insertOnly");
    });
    // a read mark of a chat this member no longer sees (left, removed, deleted) is not sent: the database refuses it (42501, "reads of unseen chats are hidden")
    var seenSpaces = {}; (st.spaces || []).forEach(function (s) { seenSpaces[s.id] = true; });
    Object.keys(st.reads[me] || {}).forEach(function (k) {
      if (/^s:/.test(k) && !seenSpaces[k.slice(2)]) return;
      var dbk = k.replace(/^s:(.+)$/, function (_, id) { return "s:" + spaceDbId(id); });
      add("reads", me + "|" + dbk, { member_id: me, key: dbk, read_at: ISO(st.reads[me][k]) });
    });
    (st.follows[me] || []).forEach(function (t) { add("follows", me + "|" + t, { member_id: me, thread_id: t, following: true }); });
    (st.unfollowed[me] || []).forEach(function (t) { add("follows", me + "|" + t, { member_id: me, thread_id: t, following: false }); });

    // my bookmarks (update-44.sql); "" in post_id means the whole thread
    if (st.v44) (st.saved || []).forEach(function (x) {
      add("saved_items", me + "|" + x.t + "|" + (x.p || ""), { member_id: me, thread_id: x.t, post_id: x.p || "", saved_at: ISO(x.ts) });
    });

    st.contacts.forEach(function (c) {
      if (c.by === me && !isAdmin) add("contacts", c.id, { id: c.id, created_by: me, type: c.type, subject: c.subject || "", text: c.text, created_at: ISO(c.ts) }, "insertOnly");
      else if (isAdmin) add("contacts", c.id, c.by === me ? { id: c.id, created_by: me, type: c.type, subject: c.subject || "", text: c.text, status: c.status, handled_at: ISO(c.handledAt), handled_by: c.handledBy || null, created_at: ISO(c.ts) }
        : { status: c.status, handled_at: ISO(c.handledAt), handled_by: c.handledBy || null }, c.by === me ? "upsert" : "update");
    });

    // simchas: the announcer writes it once; the management may remove any (so it is remembered, unwritten, to notice a removal);
    // each member writes only his own wish
    // the bug helper: the management marks a group as handled (or opens it again)
    if (isAdmin) (st.bugs || []).forEach(function (b) { add("bug_marks", b.sig, { status: b.status, resolved_at: ISO(b.resolvedAt), resolved_by: b.resolvedBy || null }, "update"); });
    // a margin note is its writer's, who may also write it over (update-231: only its words change, and the database marks when); the
    // management may remove any (remembered unwritten, so a removal is sent). Before update-231 a note is only written once
    (st.margins || []).forEach(function (n) {
      if (n.by === me) add("margin_notes", n.id, { id: n.id, post_id: n.post, author: me, quote: String(n.quote || "").slice(0, 600), text: String(n.text || "").slice(0, 280), created_at: ISO(n.ts) }, st.v231 ? "upsert" : "insertOnly");
      else if (isAdmin) add("margin_notes", n.id, { id: n.id }, "skip");
      // the member's own marks on another's note, one row for each kind; taking one back leaves it out, and its row is deleted
      if (n.by !== me) Object.keys(n.reactions || {}).forEach(function (e) {
        if ((n.reactions[e] || []).indexOf(me) !== -1) add("margin_note_likes", n.id + "|" + me + "|" + e, { note_id: n.id, member_id: me, emoji: e }, "insertOnly");
      });
      // the replies: each member writes his own once, and may take it back; the management may remove any
      if (st.v231) (n.replies || []).forEach(function (r) {
        if (r.by === me) add("margin_note_replies", r.id, { id: r.id, note_id: n.id, author: me, text: String(r.text || "").slice(0, 500), created_at: ISO(r.ts) }, st.v261 ? "upsert" : "insertOnly");
        else if (isAdmin) add("margin_note_replies", r.id, { id: r.id }, "skip");
        // the member's own marks on another's reply (update-261), as on a note: one row for each kind, taken back by leaving it out
        if (st.v261 && r.by !== me) Object.keys(r.reactions || {}).forEach(function (e) {
          if ((r.reactions[e] || []).indexOf(me) !== -1) add("margin_reply_likes", r.id + "|" + me + "|" + e, { reply_id: r.id, member_id: me, emoji: e }, "insertOnly");
        });
      });
    });
    if (st.v28) (st.simchas || []).forEach(function (s) {
      if (s.by === me) add("simchas", s.id, { id: s.id, member_id: s.member, kind: s.kind, text: s.text || "", created_by: me, created_at: ISO(s.ts) }, "insertOnly");
      else if (isAdmin) add("simchas", s.id, { id: s.id }, "skip");
      if ((s.wishes || []).indexOf(me) !== -1) add("simcha_wishes", s.id + "|" + me, { simcha_id: s.id, member_id: me }, "insertOnly");
    });

    st.applications.forEach(function (a) {
      if (isAdmin) add("applications", a.id, { status: a.status, decided_at: ISO(a.decidedAt), decided_by: a.decidedBy || null }, "update");
      a.recommenders.forEach(function (r) {
        if (r.id === me && r.status !== "pending") add("app_recommenders", a.id + "|" + me, { status: r.status, strengths: r.strengths || null, weaknesses: r.weaknesses || null, fit: r.fit || null, note: r.note || null, answered_at: ISO(r.ts) }, "update");
      });
    });

    if (isAdmin) {
      st.invitations.forEach(function (i) { add("invitations", i.id, { id: i.id, email: i.email, subject: i.subject || null, note: i.note || "", invited_by: i.by, status: i.status, app_id: i.appId || null, merged_into: i.mergedInto || null, created_at: ISO(i.ts) }); });
      st.adminLog.forEach(function (l) { if (!l.id) add("admin_log", "new|" + l.ts + "|" + l.text, { by_member: me, text: l.text, created_at: ISO(l.ts) }, "insertOnly"); });
      Object.keys(st.texts || {}).forEach(function (k) { add("site_texts", k, { key: k, value: st.texts[k] }); });
      if (st.billing) add("settings", "billing", { key: "billing", value: st.billing });
      if (st.aiCfg) add("settings", "ai", { key: "ai", value: st.aiCfg });
      add("settings", "inner_name", { key: "inner_name", value: { name: st.innerName || null } });
      if (st.demoLink != null) add("settings", "demo_link", { key: "demo_link", value: { on: !!st.demoLink } });
      if (st.glanceOn != null) add("settings", "glance_members", { key: "glance_members", value: { on: !!st.glanceOn } });
      if (st.tracksOn != null) add("settings", "study_tracks", { key: "study_tracks", value: { on: !!st.tracksOn } });
      if (st.dafCloseOn != null) add("settings", "daf_close", { key: "daf_close", value: { on: !!st.dafCloseOn } });
      if (st.serialOn != null) add("settings", "serial_book", { key: "serial_book", value: { on: !!st.serialOn } });
      if (st.slowRead) add("settings", "slow_reading", { key: "slow_reading", value: { t: st.slowRead.t || null, at: st.slowRead.at || null } });
      if (st.navTrial != null) add("settings", "nav_trial", { key: "nav_trial", value: { on: !!st.navTrial } });
      if (st.glanceWin) add("settings", "glance_windows", { key: "glance_windows", value: st.glanceWin });
      if (st.issue) add("settings", "issue", { key: "issue", value: st.issue });
      if (st.inactiveCfg) add("settings", "inactive", { key: "inactive", value: st.inactiveCfg });
      st.guides.forEach(function (g) { add("ai_guides", g.id, { id: g.id, scope: g.scope === "all" ? "all" : spaceDbId(g.scope), text: g.text, learned: !!g.learned, author: g.author || null, created_at: ISO(g.ts) }); });
      st.proposals.forEach(function (p) { add("ai_proposals", p.id, { id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : spaceDbId(p.scope), text: p.text, reason: p.reason || "", created_at: ISO(p.ts), status: "review" }); });
      (st.proposalsPending || []).forEach(function (p) { add("ai_proposals", p.id, { id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : spaceDbId(p.scope), text: p.text, reason: p.reason || "", created_at: ISO(p.ts), status: "pending" }); });
      (st.proposalsRejected || []).forEach(function (p) { add("ai_proposals", p.id, { id: p.id, kind: p.kind, scope: p.scope === "all" ? "all" : spaceDbId(p.scope), text: p.text, reason: p.reason || "", created_at: ISO(p.ts),
        status: "rejected", decided_at: ISO(p.rejected) }); });
      st.aiIdeas.forEach(function (i) { add("ai_ideas", i.id, { id: i.id, text: i.text, reason: i.reason || "", sent_at: ISO(i.sent), done_at: ISO(i.done), created_at: ISO(i.ts) }); });
      (st.advice || []).forEach(function (a) { add("ai_advice", a.id, { id: a.id, kind: a.kind, title: a.title, why: a.why || "", action: a.action || null, status: a.status,
        decided_by: a.by || null, decided_at: ISO(a.decided), created_at: ISO(a.ts) }); });
    }
    return out;
  }

  // the key columns of each table, to update or delete one row

  function keyFilter(q, table, row, id) {
    var ks = KEYS[table];
    if (ks.length === 1) return q.eq(ks[0], row[ks[0]] != null ? row[ks[0]] : id);
    var parts = String(id).split("|");
    ks.forEach(function (k, i) { q = q.eq(k, row[k] != null ? row[k] : parts[i]); });
    return q;
  }

  // the page calls this at the moment it takes a state. Not earlier: a full read that the page throws away must not change what later saves are compared with
  function remember(st) {
    cur = st; changedRows = []; wholeBuild = false;
    last = {};
    rowsOf(st).forEach(function (x) { last[x[0] + "|" + x[1]] = { row: JSON.stringify(x[2]), how: x[3], table: x[0], id: x[1] }; });
  }

  // ---------- phase 2b, step 1: an action hands over its own rows (config.js directWrites) ----------
  // Only these rows are compared and queued, so a message, a mark or a read mark leaves at once, whatever the size of the state.
  // Each is remembered as sent, exactly as the comparison of the whole state would remember it, so that comparison (sync), which still
  // runs afterwards as a net for whatever else the action touched, finds them equal and sends nothing twice.
  function write(list) {
    if (!last) return false;   // the page has not taken a state yet: the caller falls back to the whole comparison
    list.forEach(function (x) {
      var k = x.table + "|" + x.id, before = last[k];
      if (x.how === "delete") {
        if (!before || !DELETABLE[x.table]) return;
        delete last[k];
        enqueue(k, x.table, x.id, JSON.parse(before.row), "delete");
        return;
      }
      var json = JSON.stringify(x.row);
      if (before && before.row === json) return;
      last[k] = { row: json, how: x.how, table: x.table, id: x.id };
      if (x.how === "skip" || (x.how === "insertOnly" && before)) return;
      enqueue(k, x.table, x.id, x.row, x.how);
    });
    announce();
    flushQueue();
    return true;
  }
  // the rows of the common actions, in the shape rowsOf gives them (the same key, the same columns, the same order)
  var directRows = {
    post: function (p, spaceKey, threadId) { return { table: "posts", id: p.id, row: postRow(p, spaceKey, threadId), how: "upsert" }; },
    reaction: function (postId, emoji, on) {
      return { table: "reactions", id: postId + "|" + meNow + "|" + emoji, row: { post_id: postId, member_id: meNow, emoji: emoji }, how: on ? "insertOnly" : "delete" };
    },
    // "ברוך הבא!" / "מזל טוב!" (simcha_wishes): the member's own wish, one row for each simcha
    wish: function (simchaId) { return { table: "simcha_wishes", id: simchaId + "|" + meNow, row: { simcha_id: simchaId, member_id: meNow }, how: "insertOnly" }; },
    read: function (key, ms) {
      var dbk = key.replace(/^s:(.+)$/, function (_, id) { return "s:" + spaceDbId(id); });
      return { table: "reads", id: meNow + "|" + dbk, row: { member_id: meNow, key: dbk, read_at: ISO(ms) }, how: "upsert" };
    },
  };

  // ---------- the offline copy (13.11.2026) ----------
  // What the member already read is kept in this browser (IndexedDB "ladaat-offline", one record per member), so the site opens and
  // reads with no connection. Only this member's own rows, exactly as the database's rules let them read them; never the management's
  // tables. Messages older than 30 days are left out, and a copy not refreshed for 30 days is thrown away. Signing out deletes it all,
  // and so does turning off "לשמור תוכן לקריאה בלי חיבור" (kept per browser: a shared computer is a property of the computer).
  // The sign-in itself stays where the database library keeps it; nothing else (no key, no token) is written here.
  var OFF_DB = "ladaat-offline", OFF_STORE = "copy", OFF_DAYS = 30, OFF_MAX_POSTS = 20000, OFF_FLAG = "ladaat-offline-off";
  var offlineNow = false, offT = null, offDirty = false, backT = null;
  // the three ways of this browser (Moshe 6.12.2026): "off" (לא לשמור כאן: nothing of the content stays here), "light" (קל: the copy and
  // the archive of the last months, text only; the default, as before) and "full" (מלא: everything the member may read, of every time, with
  // its files and pictures). Kept per browser (OFF_MODE); the older switch (OFF_FLAG "1") still reads as "off"
  var OFF_MODE = "ladaat-offline-mode";
  function offMode() { var m = storeGet(OFF_MODE); return m === "off" || m === "light" || m === "full" ? m : storeGet(OFF_FLAG) === "1" ? "off" : "light"; }
  // the site opened from a file on a disk (offline-app.html): the copy and the waiting messages live in that file, not in this browser
  var FILE = window.LADAAT_FILE || null;
  function offOn() { if (FILE) return true; return offMode() !== "off" && typeof indexedDB !== "undefined"; }
  function offFull() { return offMode() === "full" && typeof indexedDB !== "undefined"; }
  // opened at whatever version it is; a database that lacks its store (an interrupted first opening) is opened once more, one version up
  function offDb(up) {
    return new Promise(function (ok, no) {
      var r = up ? indexedDB.open(OFF_DB, up) : indexedDB.open(OFF_DB);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(OFF_STORE)) r.result.createObjectStore(OFF_STORE); };
      r.onsuccess = function () {
        var d = r.result;
        if (d.objectStoreNames.contains(OFF_STORE)) return ok(d);
        var v = d.version + 1; d.close();
        if (up) return no(new Error("no store"));
        offDb(v).then(ok, no);
      };
      r.onerror = function () { no(r.error); };
      r.onblocked = function () { no(new Error("blocked")); };
    });
  }
  function offDo(mode, fn) {
    return offDb().then(function (db) {
      return new Promise(function (ok, no) {
        var tx = db.transaction(OFF_STORE, mode), st = tx.objectStore(OFF_STORE), out = fn(st);
        tx.oncomplete = function () { db.close(); ok(out && "result" in out ? out.result : undefined); };
        tx.onerror = tx.onabort = function () { db.close(); no(tx.error); };
      });
    });
  }
  function offRead(meId) {
    if (FILE) return Promise.resolve(JSON.parse(JSON.stringify(FILE.copy)));
    if (!offOn()) return Promise.resolve(null);
    return offDo("readonly", function (st) { return st.get(String(meId)); }).then(offUnseal).then(function (c) {
      if (!c || c.v !== 1) return null;
      if (Date.now() - c.at > OFF_DAYS * 86400000) { offDo("readwrite", function (st) { st.delete(String(meId)); st.delete(String(meId) + ":archive"); }).catch(function () {}); return null; }
      return archRead(meId).then(function (a) { c.arch = a; return c; }, function () { return c; });
    });
  }
  function offWrite() {
    offT = null;
    if (FILE) return;
    if (!offDirty || !raw || !meNow || !offOn()) return;
    offDirty = false;
    var cut = ISO(Date.now() - archDays * 86400000), tables = {};
    TABLES.forEach(function (t) {
      if (!raw[t]) return;
      var rows = Array.from(raw[t].values());
      if (t === "posts") {
        rows = rows.filter(function (p) { return !p.created_at || p.created_at >= cut; });
        if (rows.length > OFF_MAX_POSTS) rows = rows.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }).slice(0, OFF_MAX_POSTS);
      }
      tables[t] = rows;
    });
    var copy = { v: 1, me: String(meNow), at: Date.now(), tables: tables, tally: pollTally, unread: unreadNow, v44: hasV44 };
    var who = String(meNow);
    // with the code lock, the copy is kept sealed (a key the code alone opens); without it, as it was
    if (lockConf && !vaultKey) return;
    Promise.resolve(lockConf ? sealWith(vaultKey, JSON.stringify(copy)).then(function (s) { return { v: 1, sealed: s, at: copy.at }; }) : copy)
      .then(function (rec) { return offDo("readwrite", function (st) { st.put(rec, who); }); }).catch(function (e) { logFail("offline copy write", e); });
  }
  // after a change, at most once in 20 seconds; and at once when the page goes to the background or closes
  function offSoon(ms) {
    if (offlineNow) return;   // the page is showing the copy itself: nothing new to keep
    offDirty = true;
    if (offT && ms) { clearTimeout(offT); offT = null; }   // a sooner write (after a whole read) replaces the slow one
    if (!offT) offT = setTimeout(offWrite, ms || 20000);
  }
  function offFlush() { if (offT) { clearTimeout(offT); offWrite(); } }
  function offClear() {
    clearTimeout(offT); offT = null; offDirty = false;
    try { indexedDB.deleteDatabase(OFF_DB); } catch (e) {}
    filesClear(true);
  }
  // ---------- the kept files of "מלא", and the bug flag's waiting pictures (6.12.2026) ----------
  // One more IndexedDB ("ladaat-offline-files"): "f" holds the files of the messages, by their ref ("files:<path>"), "s" the pictures of
  // bug reports not sent yet, by their place. Each is kept as bytes, sealed with the code lock's key when the lock is on (and not kept at
  // all while the lock is closed). Only "מלא" keeps files; "קל" keeps only the waiting pictures; "לא לשמור כאן" keeps nothing.
  var FILES_DB = "ladaat-offline-files", FILES_MAX = 1e9, keptUrls = {}, filesT = null, filesBusy = false;
  function filesDb() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(FILES_DB, 1);
      r.onupgradeneeded = function () { ["f", "s"].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; r.onblocked = function () { no(new Error("blocked")); };
    });
  }
  function filesDo(store, mode, fn) {
    return filesDb().then(function (db) {
      return new Promise(function (ok, no) {
        var tx = db.transaction(store, mode), out = fn(tx.objectStore(store));
        tx.oncomplete = function () { db.close(); ok(out && "result" in out ? out.result : undefined); };
        tx.onerror = tx.onabort = function () { db.close(); no(tx.error); };
      });
    });
  }
  async function bytesSeal(blob) {
    var buf = await blob.arrayBuffer();
    if (!lockConf) return { t: blob.type, b: buf };
    if (!vaultKey) return null;
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return { t: blob.type, iv: iv, c: await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, vaultKey, buf) };
  }
  async function bytesOpen(rec) {
    if (!rec) return null;
    if (rec.b) return new Blob([rec.b], { type: rec.t || "" });
    if (!rec.c || !vaultKey) return null;
    return new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv }, vaultKey, rec.c)], { type: rec.t || "" });
  }
  // "off": everything goes (the database itself); "light": the files go, the waiting pictures stay
  function filesClear(all) {
    Object.keys(keptUrls).forEach(function (k) { try { URL.revokeObjectURL(keptUrls[k]); } catch (e) {} }); keptUrls = {};
    if (typeof indexedDB === "undefined") return;
    if (all) { try { indexedDB.deleteDatabase(FILES_DB); } catch (e) {} return; }
    filesDo("f", "readwrite", function (st) { st.clear(); }).catch(function () {});
  }
  // a kept file, as an address of this page (or null)
  function keptFile(ref) {
    if (keptUrls[ref]) return Promise.resolve(keptUrls[ref]);
    if (!offFull()) return Promise.resolve(null);
    return filesDo("f", "readonly", function (st) { return st.get(ref); }).then(bytesOpen).then(function (b) {
      if (!b) return null;
      return (keptUrls[ref] = URL.createObjectURL(b));
    }, function () { return null; });
  }
  async function keepFile(ref, url) {
    if (!offFull() || keptUrls[ref]) return;
    try {
      var have = await filesDo("f", "readonly", function (st) { return st.count(ref); });
      if (have) return;
      var r = await fetch(url); if (!r.ok) return;
      var rec = await bytesSeal(await r.blob());
      if (rec && offFull()) await filesDo("f", "readwrite", function (st) { st.put(rec, ref); });
    } catch (e) { if (/quota/i.test(String(e && (e.name + e.message)))) logFail("offline files full", e); }
  }
  // "מלא": every file of every message the page or its archive holds is kept, one by one, at an idle moment, up to 1GB
  function filesSoon() {
    if (!offFull() || filesT || filesBusy) return;
    filesT = setTimeout(function () { filesT = null; var run = function () { filesSync().catch(function () { filesBusy = false; }); }; if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 30000 }); else run(); }, 20000);
  }
  async function filesSync() {
    if (!offFull() || offlineNow || !raw || !meNow) return;
    filesBusy = true;
    var refs = {}, total = 0, add = function (p) { (p && p.files || []).forEach(function (a) { if (a && a.path) refs["files:" + a.path] = a.size || 0; }); };
    raw.posts.forEach(add);
    var a = await archRead(String(meNow)).catch(function () { return null; });
    if (a && a.tables && a.tables.posts) a.tables.posts.forEach(add);
    var have = await filesDo("f", "readonly", function (st) { return st.getAllKeys(); }).catch(function () { return []; }), had = {};
    (have || []).forEach(function (k) { had[k] = 1; });
    for (var ref in refs) {
      if (!offFull() || offlineNow) break;
      total += refs[ref]; if (total > FILES_MAX) break;
      if (had[ref]) continue;
      try { await keepFile(ref, await fileUrl(ref)); } catch (e) {}
      await new Promise(function (ok) { setTimeout(ok, 300); });   // gently: one file at a time, the site itself first
    }
    filesBusy = false;
  }
  // the bug flag's picture that did not go: kept here (not in "לא לשמור כאן") until it is sent, then removed
  async function shotKeep(place, blob) {
    if (!offOn()) return false;
    var rec = await bytesSeal(blob); if (!rec) return false;
    await filesDo("s", "readwrite", function (st) { st.put(rec, place); });
    return true;
  }
  function shotDrop(place) { if (typeof indexedDB === "undefined") return Promise.resolve(); return filesDo("s", "readwrite", function (st) { st.delete(place); }).catch(function () {}); }
  async function shotsRetry() {
    if (!offOn() || offlineNow || typeof indexedDB === "undefined") return 0;
    var keys = await filesDo("s", "readonly", function (st) { return st.getAllKeys(); }).catch(function () { return []; }), sent = 0;
    for (var i = 0; i < (keys || []).length; i++) {
      var place = keys[i], b = await filesDo("s", "readonly", function (st) { return st.get(place); }).then(bytesOpen).catch(function () { return null; });
      if (!b) continue;
      try { await uploadBugShot(b, place); } catch (e) { if (!/exist|duplicate|409/i.test(String(e && (e.message || e.error)) + (e && e.statusCode || ""))) continue; }
      await filesDo("s", "readwrite", function (st) { st.delete(place); }).catch(function () {}); sent++;
    }
    return sent;
  }
  function fromCopy(c, meId) {
    var r = {};
    TABLES.concat(ADMIN_TABLES).forEach(function (t) { r[t] = new Map(); });
    Object.keys(c.tables || {}).forEach(function (t) { if (r[t]) c.tables[t].forEach(function (row) { r[t].set(keyOf(t, row), row); }); });
    // the content of the last months, downloaded in the background (archive): what the page did not hold itself
    if (c.arch && c.arch.tables) ARCH_TABLES.forEach(function (t) { (c.arch.tables[t] || []).forEach(function (row) { var k = keyOf(t, row); if (!r[t].has(k)) r[t].set(k, row); }); });
    raw = r; meNow = meId; if (FILE) overlay(); pollTally = c.tally || null; unreadNow = c.unread || null; hasV44 = !!c.v44;
    // the next read from the server is a whole one, never "what changed since"
    needFull = true; syncPoint = null; fullAt = 0;
    if (RECENT_DAYS) { complete = { threads: {}, chats: {}, lists: {}, cursor: {} }; missing = {}; loadGen++; }
  }
  // the sign-in this browser holds (the library's own record): whose it is, and whether it has expired; nothing else is read from it
  function storedUser() {
    if (FILE && !FILE.online) return { id: FILE.me, expired: true };
    try {
      var j = JSON.parse(vGet(sb.auth.storageKey) || "null"), sess = j && (j.currentSession || j);   // sealed with the code lock: known once it is open
      if (!sess || !sess.user || !sess.user.id) return null;
      return { id: sess.user.id, expired: !sess.expires_at || sess.expires_at * 1000 < Date.now() + 10000 };
    } catch (e) { return null; }
  }
  // does the server answer at all? any answer counts (even a refusal); no answer within 3 seconds, or none possible, is "no".
  // Remembered for 10 seconds, so the sign-in and the first read knock only once
  var knockAt = 0, knockP = null;
  function reachable() {
    if (FILE && !FILE.online) return Promise.resolve(false);
    if (typeof navigator !== "undefined" && navigator.onLine === false) return Promise.resolve(false);
    if (knockP && Date.now() - knockAt < 10000) return knockP;
    knockAt = Date.now();
    knockP = new Promise(function (ok) {
      var t = setTimeout(function () { ok(false); }, 3000);
      fetch(cfg.supabaseUrl + "/auth/v1/health", { headers: { apikey: cfg.supabaseKey }, cache: "no-store" })
        .then(function () { clearTimeout(t); ok(true); }, function () { clearTimeout(t); ok(false); });
    });
    return knockP;
  }
  // no connection: the browser says so, or the request never reached the database (a filter's page, a hang, a gateway error)
  function netErr(e) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    var code = String((e && e.code) || ""), m = String((e && (e.message || e)) || "");
    if (/^(PGRST|22|23|42|P0)/.test(code)) return false;
    return /fetch|network|load failed|timeout|timed out|abort|not_the_server|50[234]|<html/i.test(m) || !code;
  }
  // the page learns when it is without a connection, and when it is back (window.LADAAT_DB.onOffline)
  function setOffline(on) {
    if (on === offlineNow) { if (on) backSoon(); return; }
    offlineNow = on;
    if (on) backSoon(); else { clearTimeout(backT); backT = null; }
    // the connection fell inside the site: the months kept in the background join the page, so reading and search reach them too
    if (on && raw && meNow) { var who = meNow; archRead(who).then(function (c) {
      if (!c || !c.tables || !raw || meNow !== who || !offlineNow) return;
      var n = 0; ARCH_TABLES.forEach(function (t) { (c.tables[t] || []).forEach(function (row) { var k = keyOf(t, row); if (!raw[t].has(k)) { raw[t].set(k, row); n++; } }); });
      if (n) { needFull = true; wholeBuild = true; if (onLive) onLive(false); }   // back online, a whole read returns the page to its usual size
    }, function () {}); }
    try { if (window.LADAAT_DB.onOffline) window.LADAAT_DB.onOffline(on); } catch (e) {}
  }
  // while without a connection: every half minute, the queue first (in order), then a whole read; the browser's "online" does it at once
  function backSoon() { if (!backT) backT = setTimeout(tryBack, 30000); }
  function tryBack() {
    backT = null;
    if (!offlineNow || !meNow) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) { backSoon(); return; }
    retryN = 0; clearTimeout(retryT); retryT = null;
    Promise.resolve(flushQueue()).then(function () { needFull = true; if (onLive) onLive(true); else backSoon(); });
    backSoon();   // in case that read fails too; a read that succeeds ends the waiting (setOffline(false))
  }
  window.addEventListener("online", function () { if (offlineNow) { clearTimeout(backT); backT = null; tryBack(); } });
  window.addEventListener("offline", function () { if (meNow) setOffline(true); });
  window.addEventListener("pagehide", offFlush);
  document.addEventListener("visibilitychange", function () { if (document.hidden) offFlush(); });
  // the personal setting: on unless turned off in this browser; turning it off deletes what was kept
  function offlineCopy(on) {
    if (on === undefined) return offOn();
    offlineMode(on ? (offMode() === "off" ? "light" : offMode()) : "off");
    return offOn();
  }
  // the way of this browser: read, or set. "off" deletes at once everything the site kept here of the content (the copy, its archive,
  // the files, the bug flag's waiting pictures); "light" deletes the files and keeps the rest; "full" begins keeping everything
  function offlineMode(m) {
    if (m === undefined) return offMode();
    if (m !== "off" && m !== "light" && m !== "full") return offMode();
    storeSet(OFF_MODE, m); storeSet(OFF_FLAG, m === "off" ? "1" : null);
    if (m === "off") offClear();
    else {
      if (m === "light") filesClear(false);
      archLast = 0; offSoon(500); archSoon();
      if (m === "full") filesSoon();
    }
    // the page keeps its own things too (the drafts: 03a-state draftsToKeep): it hears the new way and writes them again
    try { window.dispatchEvent(new CustomEvent("ladaat-offline-mode", { detail: m })); } catch (e) {}
    return offMode();
  }

  // ---------- the offline archive (13.11.2026, Moshe) ----------
  // Not only what the member read: every discussion, message and mark they may see from the last months (90 days; 30 when the browser
  // has little room) is downloaded in the background while there is a connection, and kept beside the copy ("<member>:archive").
  // The first time it reads the window whole, page by page; afterwards only what changed since its last row (updated_at), what was
  // deleted (deleted_rows), and everything again when what the member may see changed (access_changes). Text only: files and pictures
  // stay on the server. The database's reading rules decide what comes, exactly as for the page itself, so a married-only or private
  // place reaches only a member allowed to read it. It is merged into the page only when the page opens from the copy (fromCopy).
  // The smaller tables (members, places, events, inspirations…) are read whole by every sign-in, and the copy already holds them.
  var ARCH_TABLES = ["posts", "threads", "reactions"], ARCH_MAX_POSTS = 60000, archDays = 90, archT = null, archBusy = false, archLast = 0, archAsked = false;
  function archRead(meId) { return offDo("readonly", function (st) { return st.get(String(meId) + ":archive"); }).then(offUnseal); }
  // a record kept sealed by the code lock, opened (null while the lock is closed, or once it is turned off and the record is still sealed)
  function offUnseal(c) {
    if (!c || !c.sealed) return c;
    if (!vaultKey) return null;
    return openWith(vaultKey, c.sealed).then(function (t) { return JSON.parse(t); }, function () { return null; });
  }
  function archSoon() {
    if (!RECENT_DAYS || archT || archBusy || !offOn() || Date.now() - archLast < 600000) return;   // without recentDays the page already reads everything
    // gently: 15 seconds after the sign-in, then only when the page is calm (whenCalm: nothing the member opened is being read, no key or press
    // in the last two seconds; ביצועים ב, 18.12.2026), and then only at an idle moment of the browser, so the site itself never waits for it
    // a try that met no network does not count: the next read that reaches the server schedules it again (15.11.2026)
    var run = function () { archSync().catch(function (e) { archBusy = false; if (netErr(e)) archLast = 0; else logFail("offline archive", e); }); };
    archT = setTimeout(function () { whenCalm().then(function () { archT = null; if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 30000 }); else run(); }); }, 15000);
  }
  // how much room the browser gives: asked to keep this site's data (persist), and 30 days instead of 90 when under 150MB are free
  async function archRoom() {
    try {
      if (!archAsked && navigator.storage && navigator.storage.persist) { archAsked = true; await navigator.storage.persist(); }
      if (navigator.storage && navigator.storage.estimate) {
        var e = await navigator.storage.estimate(), room = e.quota ? e.quota - e.usage : Infinity;
        // "מלא": every time there is (36,500 days), while 500MB are free; otherwise as "קל"
        archDays = room < 150e6 ? 30 : offFull() && room > 500e6 ? 36500 : 90;
        ARCH_MAX_POSTS = archDays > 90 ? 300000 : 60000;
      }
    } catch (x) {}
  }
  async function archSync() {
    if (!meNow || offlineNow || !offOn()) return;
    filesSoon();
    archBusy = true; archLast = Date.now();
    var who = String(meNow), a = await archRead(who).catch(function () { return null; });
    await archRoom();
    var since = ISO(Date.now() - archDays * 86400000), maps = {}, mark = null;
    var note = function (rows) { rows.forEach(function (x) { if (x.updated_at && (!mark || x.updated_at > mark)) mark = x.updated_at; }); };
    // the record of what was deleted is kept 30 days (note_deleted, deleted_rows): an archive synced longer ago than that would keep
    // messages deleted meanwhile, so it is read whole again past 25 days (Moshe 15.11.2026, from the AI team scan)
    var whole = !a || a.v !== 1 || a.days !== archDays || !a.syncAt || !(Date.parse(a.syncAt) > Date.now() - 25 * 86400000);
    if (!whole && (await one(sb.from("access_changes").select("id").gt("at", a.syncAt).limit(1))).length) whole = true;
    ARCH_TABLES.forEach(function (t) { maps[t] = new Map(); if (!whole) (a.tables[t] || []).forEach(function (row) { maps[t].set(keyOf(t, row), row); }); });
    if (whole) {
      var posts = await keysetAll(function () { return sb.from("posts").select("*").gte("created_at", since); }, ["created_at", "id"], whenCalm);
      await whenCalm();
      var threads = await keysetAll(function () { return sb.rpc("threads_active_since", { since: since }); }, ["id"], whenCalm);
      await whenCalm();
      var reacts = await keysetAll(function () { return sb.rpc("reactions_since", { since: since }); }, KEYS.reactions, whenCalm);
      [["posts", posts], ["threads", threads], ["reactions", reacts]].forEach(function (x) { x[1].forEach(function (row) { maps[x[0]].set(keyOf(x[0], row), row); }); note(x[1]); });
    } else {
      mark = a.syncAt;
      for (var i = 0; i < ARCH_TABLES.length; i++) {
        var t = ARCH_TABLES[i], rows = await keysetAll(function () { return sb.from(t).select("*").gt("updated_at", a.syncAt); }, ["updated_at"].concat(KEYS[t]), whenCalm);
        rows.forEach(function (row) { maps[t].set(keyOf(t, row), row); }); note(rows);
      }
      var gone = await keysetAll(function () { return sb.from("deleted_rows").select("*").gt("at", a.syncAt); }, ["at", "id"], whenCalm);
      var byT = {}; gone.forEach(function (g) { if (maps[g.tbl]) (byT[g.tbl] = byT[g.tbl] || {})[g.h] = true; if (g.at > mark) mark = g.at; });
      for (var tb in byT) { var ks = Array.from(maps[tb].keys()); for (var j = 0; j < ks.length; j++) if (byT[tb][await fingerprint(ks[j])]) maps[tb].delete(ks[j]); }
    }
    // the window moves on: older messages leave, and their marks with them; past the limit, the oldest go first
    var plist = Array.from(maps.posts.values()).filter(function (p) { return !p.created_at || p.created_at >= since; });
    if (plist.length > ARCH_MAX_POSTS) plist = plist.sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; }).slice(0, ARCH_MAX_POSTS);
    var ids = {}; plist.forEach(function (p) { ids[p.id] = 1; });
    var out = { v: 1, me: who, at: Date.now(), days: archDays, syncAt: mark || (a && a.syncAt) || ISO(Date.now()),
      tables: { posts: plist, threads: Array.from(maps.threads.values()), reactions: Array.from(maps.reactions.values()).filter(function (r) { return ids[r.post_id]; }) } };
    if (String(meNow) !== who || !offOn()) { archBusy = false; return; }   // signed out or turned off meanwhile: nothing is written
    if (lockConf && !vaultKey) { archBusy = false; return; }
    var rec = lockConf ? { v: 1, sealed: await sealWith(vaultKey, JSON.stringify(out)), at: out.at } : out;
    try { await offDo("readwrite", function (st) { st.put(rec, who + ":archive"); }); }
    catch (e) { if (/quota/i.test(String(e && (e.name + e.message)))) { archDays = 30; archLast = 0; } throw e; }
    finally { archBusy = false; }
  }

  // ---------- the save queue ----------
  // A change first goes into a queue kept in this browser, and leaves it only when the database has answered. So a lost connection, a closed
  // tab or a reload loses nothing, and the page keeps showing the change meanwhile (overlay). A connection failure is tried again and again,
  // in order. A refusal by the database stays in the queue, marked, until the member retries or gives it up; it is never counted as saved.
  // Sending a row twice is harmless: every row has its own key, so the second insert is a "duplicate key" and an upsert or update just repeats.
  var memQueue = null;
  function queueName() { return "ladaat-outbox:" + meNow; }
  function queue() {
    if (FILE) return FILE.queue.slice();
    if (memQueue) return memQueue;
    try { return JSON.parse(vGet(queueName()) || "[]"); } catch (e) { return []; }   // through the code lock, when it is on (vGet)
  }
  function queueWrite(list) {
    sendMap = null;
    if (FILE) { FILE.queue = list; FILE.save(); return; }
    if (memQueue) { memQueue = list; return; }
    try { if (list.length) { if (lockConf) vSet(queueName(), JSON.stringify(list)); else localStorage.setItem(queueName(), JSON.stringify(list)); } else vSet(queueName(), null); }
    catch (e) { memQueue = list; }   // the browser's storage is full or closed: the queue goes on in memory, and only a reload can lose it
  }
  // a row already waiting is replaced where it stands, so what depends on it (a post, then its notification) still goes out after it
  function enqueue(k, table, id, row, how) {
    var list = queue(), e = { k: k, table: table, id: id, row: row, how: how, state: "wait", why: "", since: Date.now() };
    // a message the member edits (not a new one) remembers the version it was edited from, so an edit that waited without a connection
    // can tell whether someone changed it meanwhile (see conflict in drain)
    if (table === "posts" && how !== "delete") {
      var was = raw && raw.posts && raw.posts.get(keyOf(table, row, id));
      if (was) { e.had = true; e.base = was.updated_at || null; e.baseText = was.text || ""; e.baseDel = !!was.deleted; }
    }
    var at = list.findIndex(function (x) { return x.k === k; });
    if (at === -1) list.push(e); else { var o = list[at]; e.since = o.since; e.had = o.had; e.base = o.base; e.baseText = o.baseText; e.baseDel = o.baseDel; list[at] = e; }
    queueWrite(list);
    applyToRaw(e);
  }
  // only the version that was really sent leaves the queue: a change made while it was on its way stays and goes next
  // a later version of the same row that stays was written over this member's own: no conflict to check for it
  // A newer version of the row that waited behind the one just sent waits from now: it kept the first one's time, so a row that changes
  // again and again (a read mark, while new messages come every few seconds) looked stuck for longer and longer although every send went
  // through, and "לא נשמר עדיין" showed for nothing (Yossi 23.11.2026: "הוא עושה את זה הרבה פעמים")
  function queueDone(k, sent) { var now = Date.now(); queueWrite(queue().filter(function (x) { return !(x.k === k && JSON.stringify(x.row) === sent); }).map(function (x) { if (x.k === k) { x.had = true; x.base = null; x.since = now; } return x; })); }
  function applyToRaw(e) {
    var m = raw && raw[e.table]; if (!m) return;
    var key = keyOf(e.table, e.row, e.id), before = m.get(key);
    if (e.how === "delete") { m.delete(key); return; }
    if (e.how === "update" && !before) return;
    m.set(key, Object.assign({}, before || {}, e.row));
  }
  function overlay() { queue().forEach(applyToRaw); }

  // mine: what the member did and may be told about. A read mark (reads) is the page's own note that something was seen: it goes quietly,
  // and its wait is never shown as "לא נשמר עדיין". why: what holds the queue now ("signin": the sign-in is being renewed; "net": the
  // server did not answer; "": nothing known)
  var QUIET_TABLES = { reads: true }, waitWhy = "";
  function saveState() {
    var list = queue(), wait = list.filter(function (x) { return x.state === "wait"; }), mine = wait.filter(function (x) { return !QUIET_TABLES[x.table]; });
    return { waiting: wait.length, since: wait.length ? wait[0].since : 0,
      waitingMine: mine.length, sinceMine: mine.length ? Math.min.apply(null, mine.map(function (x) { return x.since || Date.now(); })) : 0, why: waitWhy,
      refused: list.filter(function (x) { return x.state === "refused"; }).map(function (x) { return { table: x.table, why: x.why, text: x.row && x.row.text ? String(x.row.text).slice(0, 80) : "" }; }),
      // stopped by the member's content filter: the whole text, and where it was going, so the page can offer to edit it
      filtered: list.filter(function (x) { return x.state === "filtered"; }).map(function (x) {
        var r = x.row || {};
        return { k: x.k, table: x.table, text: r.text ? String(r.text) : "", space: r.space_id ? idToSlug[r.space_id] || r.space_id : null, thread: r.thread_id || null };
      }) };
  }
  // where one message of the member's stands, by the save queue's own record: "sending" until the database answered, "failed" when it
  // refused, "blocked" when the member's filter stopped it, "sent" once nothing of it waits (the database confirmed it)
  var sendMap = null;   // the queue's messages by id, read once until the queue changes (a chat asks for each of its messages)
  function sendState(postId) {
    if (!sendMap) { sendMap = {}; queue().forEach(function (x) { if (x.table === "posts") sendMap[x.k] = x; }); }
    var e = sendMap["posts|" + postId];
    return !e ? "sent" : e.state === "refused" ? "failed" : e.state === "filtered" ? "blocked" : "sending";
  }
  // the member gives up one change (k), or every change still on its way (k omitted): it leaves the queue, and the page reads again,
  // so it shows what the database holds (stays: it goes back to be written again in its place, so a first message given up this way keeps
  // its discussion)
  function dropSave(k, stays) {
    var all = queue(), keep = all.filter(function (x) { return k ? x.k !== k : x.state !== "wait"; });
    queueWrite(keep); if (!stays) dropOpeners(all.filter(function (x) { return keep.indexOf(x) === -1; })); announce();
    if (onLive) onLive(true);
  }
  // a new discussion is two rows, the discussion and its first message, and only the message can be stopped (the member's filter, a
  // refusal). Given up, it left the discussion behind with no message in it (Eliyahu, 15-16.11.2026: three such). Now a first message
  // given up takes its discussion with it: the discussion's row still waiting here is dropped too, and one already sent is removed by
  // the server, only if it is this member's own, new, and holds no message at all (update-240.sql, drop_my_empty_thread)
  function dropOpeners(gone) {
    var ids = {};
    gone.forEach(function (x) { if (x.table === "posts" && !x.had && x.row && x.row.thread_id && x.how !== "delete") ids[x.row.thread_id] = 1; });
    Object.keys(ids).forEach(function (tid) {
      var list = queue();
      if (list.some(function (x) { return x.table === "posts" && x.row && x.row.thread_id === tid; })) return;   // another message of it still goes
      var t = list.find(function (x) { return x.table === "threads" && x.row && x.row.id === tid; });
      if (t && !t.had) { queueWrite(list.filter(function (x) { return x !== t; })); return; }
      sb.rpc("drop_my_empty_thread", { t: tid }).then(function (r) {
        if (r && r.data && raw && raw.threads) { raw.threads.delete(String(tid)); if (onLive) onLive(true); }
      }, function () {});
    });
  }
  function announce() { try { if (window.LADAAT_DB.onSaveState) window.LADAAT_DB.onSaveState(saveState()); } catch (e) {} }

  async function sendRow(e) {
    if (e.how === "rpc") return sb.rpc(e.table, { s: e.row.s });
    if (e.how === "delete") return keyFilter(sb.from(e.table).delete(), e.table, e.row, e.id);
    if (e.how === "insertOnly") return sb.from(e.table).insert(e.row);
    if (e.how !== "update") return sb.from(e.table).upsert(e.row);
    // the database refuses an update by changing nothing and saying nothing; for the main tables that is written to the bug helper
    var watch = e.table === "posts" || e.table === "threads" || e.table === "spaces", uq = keyFilter(sb.from(e.table).update(e.row), e.table, e.row, e.id);
    var r = await (watch ? uq.select(KEYS[e.table][0]) : uq);
    if (watch && r && !r.error && (!r.data || !r.data.length)) logFail("save " + e.table + " update changed no row", { message: "refused by a rule or missing" });
    return r;
  }
  // a filter's own page instead of the database's answer: HTML where JSON was expected, or the filter's name in it
  function isFiltered(r) {
    var e = r.error || {}, text = [e.message, e.details, e.hint, e.body].filter(Boolean).join(" ");
    return /safepage|netfree|etrog|<html|<!doctype/i.test(text);
  }
  // the database said no, and asking again would get the same answer; everything else (no connection, a server error, an expired session) may pass
  function isRefusal(r) {
    var code = String(r.error.code || ""), st = r.status || 0;
    if (/^(22|23|42|P0)/.test(code)) return true;
    return st >= 400 && st < 500 && st !== 401 && st !== 408 && st !== 429;
  }

  // a rule refused it (42501), or what it belongs to is gone (23503: the discussion or the message was deleted)
  function placeGone(r) {
    var code = String(r.error.code || ""), m = String(r.error.message || "");
    return code === "42501" || code === "23503" || /row-level security|foreign key/i.test(m);
  }
  // the member's words leave the queue and go back to the page, which puts them in the drafts (window.LADAAT_DB.onReturned);
  // the page then shows what the database holds. why: "edited" (changed meanwhile elsewhere) or "gone" (the place or discussion is gone)
  function giveBack(e, why, srv) {
    queueWrite(queue().filter(function (x) { return x.k !== e.k; }));
    var row = e.row || {};
    if (srv) patch("posts", srv); else if (raw && raw.posts && !e.had) raw.posts.delete(keyOf("posts", row, e.id));
    var back = { why: why, text: String(row.text || ""), space: row.space_id ? idToSlug[row.space_id] || row.space_id : null, thread: row.thread_id || null, id: e.id };
    try { if (window.LADAAT_DB.onReturned) window.LADAAT_DB.onReturned(back); } catch (x) {}
    announce();
    if (onLive) onLive(false);
  }
  var flushing = null, retryT = null, retryN = 0;
  // a new discussion of this member's (its row not yet in the database) and its first message waiting with it: sent together (drain)
  var openNo = false;   // the server has no open_thread (update-240 not installed): one by one, as before
  function openPair(e) {
    if (openNo || e.table !== "threads" || e.how !== "upsert" || e.had || !e.row || !e.row.id || e.row.author !== meNow) return null;
    var id = e.row.id;
    return queue().find(function (x) { return x.table === "posts" && x.state === "wait" && !x.had && x.how === "upsert" && x.row && x.row.thread_id === id; }) || null;
  }
  async function drain() {
    var errors = [];
    // no sign-in in hand (it expired and is not renewed yet): every row would be refused as a visitor's, so the queue waits, as for a connection
    if (queue().some(function (x) { return x.state === "wait"; }) && !(await signedIn(meNow))) { waitWhy = "signin"; retryLater(); announce(); return; }
    waitWhy = "";
    for (;;) {
      var e = queue().find(function (x) { return x.state === "wait" && !(x.notBefore > Date.now()); });
      if (!e) break;
      var sent = JSON.stringify(e.row), r;
      // an edit that waited (without a connection, or for long): if the message was changed meanwhile somewhere else, the newer
      // version, the one in the database, stays; this member's words go back to the drafts with a note, and are never lost
      if (e.table === "posts" && e.had && e.base && e.how !== "delete" && Date.now() - e.since > 10000) {
        var cur;
        try { cur = await sb.from("posts").select("*").eq("id", e.id).limit(1); } catch (x) { cur = { error: x }; }
        if (cur.error) { if (!isRefusal(cur)) { logFail("save waiting for connection", cur.error); retryLater(); break; } }
        else {
          var srv = (cur.data || [])[0];
          if (!srv || (srv.updated_at !== e.base && ((srv.text || "") !== e.baseText || !!srv.deleted !== e.baseDel))) {
            giveBack(e, srv ? "edited" : "gone", srv);
            continue;
          }
        }
      }
      // a new discussion goes with its first message, in one action of the server (update-240, open_thread): both are saved or neither.
      // Sent one by one, the discussion was saved and its message could be lost on the way, and three discussions stayed empty
      // (Eliyahu, 15-16.11.2026, on a network that blocks the live connection). Without the function installed: one by one, as before
      var pair = openPair(e);
      try { r = pair ? await sb.rpc("open_thread", { t: e.row, p: pair.row }) : await sendRow(e); } catch (x) { r = { error: x }; }
      if (pair && r && (r.error ? /PGRST202|open_thread/.test(String(r.error.code || "") + " " + String(r.error.message || "")) : r.data !== true)) {
        openNo = true; pair = null;
        try { r = await sendRow(e); } catch (x) { r = { error: x }; }
      }
      if (r && r.error && !/duplicate key/.test(r.error.message || "")) {
        // the member's content filter (NetFree, Etrog…) stopped this request because of its words, and answered with its own page:
        // sending it again would meet the same filter, so the row waits for the member (edit or discard) and the rest goes on
        if (isFiltered(r)) {
          var fl = queue(), fm = fl.find(function (x) { return x.k === e.k && JSON.stringify(x.row) === sent; });
          if (fm) { fm.state = "filtered"; fm.why = "filter"; queueWrite(fl); }
          logFail("save blocked by the member's filter " + e.table, { message: String(r.error.message || "").slice(0, 160) });
          announce();
          continue;
        }
        if (!isRefusal(r)) { logFail("save waiting for connection", r.error); waitWhy = "net"; if (netErr(r.error)) setOffline(true); retryLater(); break; }
        // a rule's refusal while the sign-in slipped away on the way: not the place, the sign-in. The row waits for its renewal
        if (placeGone(r) && !(await signedIn(meNow))) { retryLater(); break; }
        // the place is no longer open to this member, or the discussion was deleted, while this waited: a new message goes back to
        // the drafts, whole; a mark or a read note on something that is gone is let go quietly
        // (a fresh refusal by a rule stays as before: marked, with "try again"; only one that waited, or a deleted discussion, goes back)
        // a read note is never worth a "try again": a chat closed to this member refuses it at once, and it is let go quietly too
        if (placeGone(r) && (e.table === "reads" || String(r.error.code || "") === "23503" || /foreign key/i.test(String(r.error.message || "")) || Date.now() - e.since > 10000)) {
          // the place is really gone (the sign-in was checked above): the member is told through the drafts, and a small mark is let go;
          // neither is a fault of the site, so neither goes to the bug list
          if (e.table === "posts" && !e.had && e.row && e.row.text) { giveBack(e, "gone"); continue; }
          if (e.table === "reactions" || e.table === "reads" || e.table === "poll_votes" || e.table === "follows" || e.table === "saved_items") {
            queueWrite(queue().filter(function (x) { return x.k !== e.k; })); continue;
          }
          logFail("save " + e.table + " place gone", r.error);
        }
        var list = queue(), mine = list.find(function (x) { return x.k === e.k && JSON.stringify(x.row) === sent; });
        // one quiet try more, a few seconds later, before the member is told (Moshe 23.11.2026: "ניסיון חוזר שקט, ורק אם גם הוא נכשל,
        // הודעה ברורה"): a refusal of a passing moment (a busy server, a sign-in renewed just then) goes through by itself
        // (it waits AGAIN_MS aside, notBefore, while the rest of the queue goes on)
        if (mine && !mine.again) { mine.again = 1; mine.notBefore = Date.now() + AGAIN_MS; queueWrite(list); continue; }
        if (mine) { mine.state = "refused"; mine.why = String(r.error.message || "").slice(0, 200); queueWrite(list); }
        errors.push(e.table + ": " + r.error.message);
        logFail("save " + e.table + " " + e.how, r.error);
      } else { queueDone(e.k, sent); if (pair) queueDone(pair.k, JSON.stringify(pair.row)); retryN = 0; }
      announce();
    }
    announce();
    againSoon();
    if (errors.length && window.LADAAT_DB.onError) window.LADAAT_DB.onError(errors);
  }
  // a refusal's quiet try more comes this long after it (cfg.againMs: the tests make it short)
  var AGAIN_MS = +(cfg.againMs || 3000), againT = null;
  function againSoon() {
    var at = queue().filter(function (x) { return x.state === "wait" && x.notBefore > Date.now(); }).map(function (x) { return x.notBefore; });
    if (!at.length || againT) return;
    againT = setTimeout(function () { againT = null; flushQueue(); }, Math.max(0, Math.min.apply(null, at) - Date.now()) + 20);
  }
  function retryLater() {
    if (retryT) return;
    // spread out in time, so a whole site coming back after an outage does not write all at once
    retryT = setTimeout(function () { retryT = null; flushQueue(); }, Math.min(60000, 3000 * Math.pow(2, retryN++)) * (0.5 + Math.random()));
  }
  // one tab sends at a time; another tab's rows are in the same queue, and that tab tries again a moment later
  function flushQueue() {
    if (FILE && !FILE.online) return Promise.resolve();
    if (flushing) return flushing;
    if (!meNow) return Promise.resolve();
    var run = typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(queueName(), { ifAvailable: true }, function (lock) { if (lock) return drain(); if (saveState().waiting) retryLater(); })
      : drain();
    flushing = Promise.resolve(run).catch(function (e) { logFail("save queue", e); retryLater(); }).then(function () {
      flushing = null;
      // a row that joined just as the queue finished (not one waiting aside for its quiet try more: againSoon brings it)
      if (!retryT && queue().some(function (x) { return x.state === "wait" && !(x.notBefore > Date.now()); })) return flushQueue();
    });
    return flushing;
  }
  function retrySaves() {
    var list = queue(); list.forEach(function (x) { if (x.state === "refused") { x.state = "wait"; x.why = ""; } delete x.notBefore; });
    queueWrite(list); retryN = 0; clearTimeout(retryT); retryT = null; announce();
    return flushQueue();
  }
  // the member gave up on what the database refused: it leaves the queue, and the page goes back to what the database holds
  function dropRefused() {
    var all = queue();
    queueWrite(all.filter(function (x) { return x.state !== "refused"; })); dropOpeners(all.filter(function (x) { return x.state === "refused"; })); announce();
    if (onLive) onLive(true);
  }

  // compare the page with what was last read or written, and queue only the difference
  var syncing = null, again = false;
  async function sync(st) {
    if (!last) return;   // the page has not taken a state yet (see remember)
    if (syncing) { again = true; return syncing; }
    syncing = (async function () {
      var now = rowsOf(st), seen = {};
      for (var i = 0; i < now.length; i++) {
        var x = now[i], k = x[0] + "|" + x[1], json = JSON.stringify(x[2]);
        seen[k] = true;
        var before = last[k];
        if (before && before.row === json) continue;
        last[k] = { row: json, how: x[3], table: x[0], id: x[1] };
        if (x[3] === "skip" || (x[3] === "insertOnly" && before)) continue;
        enqueue(k, x[0], x[1], x[2], x[3]);
      }
      // what was taken away
      Object.keys(last).filter(function (k) { return !seen[k] && DELETABLE[last[k].table]; }).forEach(function (k) {
        var g = last[k];
        delete last[k];
        enqueue(k, g.table, g.id, JSON.parse(g.row), "delete");
      });
      announce();
      await flushQueue();
    })();
    try { await syncing; } finally { syncing = null; if (again) { again = false; sync(st); } }
  }

  // ---------------------------------------------------------------------------
  // signing in, applying to join, and live updates
  // ---------------------------------------------------------------------------
  // with no connection, a sign-in that has expired cannot be renewed, and the library answers "no session" while it still keeps it:
  // the member last signed in on this browser (SEEN) opens from the offline copy, if there is one (signing out deletes it), and the
  // sign-in is renewed when the network is back. The copy is only what this member already read here.
  // Opening with no network after the sign-in expired (more than an hour away) used to wait 17 seconds on the sign-in page: the library
  // tries to renew the sign-in again and again before every request (Yossi, 13.11.2026). Now a short knock on the server first (3
  // seconds); when nobody answers and this browser keeps a copy for the member whose sign-in it holds, the site opens from the copy at
  // once, and the renewal happens when the network is back (tryBack).
  // Is this member's sign-in really in hand now? The library renews an expired one here when the network lets it. Without it a request
  // goes out as a visitor's: the database refuses a visitor's every write and closes profiles to him. That read as "the place is gone",
  // and sent the member's own message back to the drafts (Yossi, 17.11.2026, after opening from the offline copy with an expired sign-in).
  // So the save queue and the server read wait for it, as for a connection.
  async function signedIn(id) {
    if (!id) return false;
    if (typeof sb.auth.getSession !== "function") return true;   // a client with no sign-in of its own (the save tests' fake database)
    var ok = function (r) { var s = r && r.data && r.data.session; return !!(s && s.user && s.user.id === id && (!s.expires_at || s.expires_at * 1000 > Date.now())); };
    try { if (ok(await sb.auth.getSession())) return true; } catch (e) { return false; }
    try { return ok(await sb.auth.refreshSession()); } catch (e) { return false; }
  }
  async function session() {
    var held = storedUser();
    if (held && held.expired && offOn() && !(await reachable())) {
      var cp = await offRead(held.id).catch(function () { return null; });
      if (cp) return { user: { id: held.id }, offline: true };
    }
    var r; try { r = await sb.auth.getSession(); } catch (e) { r = { error: e, data: {} }; }
    var s = r.data && r.data.session;
    if (s || (!r.error && navigator.onLine !== false)) return s;
    var who = storeGet(SEEN);
    if (!who || !(await offRead(who).catch(function () { return null; }))) return s || null;
    return { user: { id: who }, offline: true };
  }
  // the sign-in service answers in English; every answer reaches the page as calm Hebrew (error.he) with a short code
  // (error.code: unconfirmed | wrong | registered | slow | other), and the raw text stays in error.message
  function authHe(r) {
    var e = r && r.error; if (!e) return r;
    var m = String(e.message || "") + " " + String(e.code || "");
    e.code = /not.?confirmed/i.test(m) ? "unconfirmed" : /invalid login|invalid_credentials/i.test(m) ? "wrong"
      : /already registered|already exists|user_already_exists/i.test(m) ? "registered" : /rate|too many|security purposes|over_email_send/i.test(m) ? "slow"
      // choosing a password for an address with no approved application: on_new_account refuses, and the sign-up service hides its words
      : /database error saving new user|unexpected_failure/i.test(m) ? "notapproved" : "other";
    e.he = { unconfirmed: "שלחנו אליך מייל לאישור הכתובת. לחץ על הקישור שבו, ואז היכנס. לא מצאת? בדוק בקידומי מכירות או בספאם.",
      wrong: "המייל או הסיסמה אינם נכונים.", registered: "לכתובת הזו כבר יש סיסמה. נסה להיכנס, או ״שכחתי סיסמה״.",
      slow: "נסה שוב בעוד דקה.", notapproved: "לא מצאנו בקשת הצטרפות מאושרת עם הכתובת הזו. אם הגשת בקשה, היא עדיין ממתינה להנהלה.", other: "" }[e.code];
    return r;
  }
  // the member the mail was sent to comes in without the password. Already signed in (as anyone): nothing changes, so a forwarded mail
  // never takes over another member's sign-in. A wrong, old or refused token: quietly nothing, and the usual sign-in page
  async function linkSignIn() {
    var t = LINK_TOKEN; LINK_TOKEN = null;
    if (!t) return false;
    try {
      var cur = (await sb.auth.getSession()).data.session;
      if (cur && cur.user) return false;
      var r = await sb.functions.invoke("mail", { body: { mode: "login", t: t } });
      var j = r && r.data;
      if (r.error || !j || !j.ok || !j.token_hash) return false;
      var v = await sb.auth.verifyOtp({ token_hash: j.token_hash, type: "magiclink" });
      if (v.error) return false;
      storeSet(SEEN, j.member);
      sb.from("client_errors").insert({ message: "[sign-in] by a mail link", place: browserBrief() }).then(function () {}, function () {});
      return true;
    } catch (e) { return false; }
  }
  async function signIn(email, password) {
    var r = authHe(await sb.auth.signInWithPassword({ email: email, password: password }));
    if (!r.error && r.data && r.data.user) sessionNote(r.data.user.id);
    return r;
  }
  // Why was the password asked for? Written once to the bug helper after a sign-in by password: whether this browser ever held this
  // member's sign-in (if not: another browser, such as a mail app's own), and if it did, what took it away
  var SEEN = "ladaat-seen", LOST = "ladaat-session-lost", byHand = false;
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  if (sb.auth.onAuthStateChange) sb.auth.onAuthStateChange(function (ev, session) {
    if (session && session.user) storeSet(SEEN, session.user.id);
    if (ev === "SIGNED_OUT" && !byHand) storeSet(LOST, JSON.stringify({ at: Date.now(), why: authOddity ? "renewal answered by something else: " + authOddity.status + " " + authOddity.path : "the library let the sign-in go" }));
  });
  function sessionNote(id) {
    var seen = storeGet(SEEN), lost = null;
    try { lost = JSON.parse(storeGet(LOST) || "null"); } catch (e) {}
    var why = !seen ? "this browser never held a sign-in here (another browser, or its data was cleared)"
      : seen !== id ? "another member was signed in here"
      : lost ? "lost " + Math.round((Date.now() - lost.at) / 3600000) + "h ago: " + lost.why
      : "signed out by hand before";
    storeSet(LOST, null);
    sb.from("client_errors").insert({ message: "[sign-in] by password", place: (why + " · " + browserBrief()).slice(0, 200) }).then(function () {}, function () {});
  }
  async function signUp(email, password) { return authHe(await sb.auth.signUp({ email: email, password: password, options: { emailRedirectTo: location.origin + location.pathname } })); }
  // a new confirmation email, for a member who did not get or did not click the first one
  async function resendConfirm(email) { return authHe(await sb.auth.resend({ type: "signup", email: email, options: { emailRedirectTo: location.origin + location.pathname } })); }
  // signing out leaves nothing of this member in the browser: the offline copy, and the queue of what was not sent (the page asks first)
  async function signOut() { byHand = true; setTimeout(function () { byHand = false; }, 3000); storeSet(LOST, null); offClear(); lockForget(); setOffline(false); if (meNow) storeSet(queueName(), null); raw = null; meNow = null; last = null; needFull = true; syncPoint = null; memQueue = null; clearTimeout(retryT); retryT = null; if (channel) { sb.removeChannel(channel); channel = null; }
    // with no connection the server cannot be told, and the library would keep the sign-in: it is removed from this browser alone
    var out = navigator.onLine === false ? { error: true } : await sb.auth.signOut().catch(function (e) { return { error: e }; });
    return out && out.error ? sb.auth.signOut({ scope: "local" }) : out;
  }
  // "שכחתי סיסמה" does two things for whatever address was typed, and the page says the same words either way: the login service sends its reset link to a member's own address,
  // and the mail function (update-281) sends a sign-in link to a member's extra address. Neither answer says whether the address is known to the site
  async function resetPassword(email) {
    var alt = sb.functions.invoke("mail", { body: { mode: "altlogin", email: email } }).then(function () {}, function () {});
    var r = authHe(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    await alt; return r;
  }
  // the management's extra sign-in addresses (update-281); an error with code "none" means the update is not installed yet
  async function loginEmails() { var r = await sb.rpc("admin_login_emails"); return r.error ? { error: r.error } : { rows: r.data || [] }; }
  async function setLoginEmail(id, email) { return await sb.rpc("admin_login_email_set", { p_member: id, p_email: email }); }
  async function dropLoginEmail(id) { return await sb.rpc("admin_login_email_drop", { p_member: id }); }
  // a new password for the signed-in member (after the reset email, or from the personal settings)
  // the members this member blocked (update-63.sql, private table); null while that update is not installed
  // [{ id, level }]: level is quiet, hide or full (update-64.sql); with only update 63 installed every block reads as hide
  var blockHasLevel = true;
  async function loadBlocks() {
    var r = await sb.from("member_blocks").select("blocked_id,level");
    if (r.error) { blockHasLevel = false; r = await sb.from("member_blocks").select("blocked_id"); if (r.error) return null; }
    return (r.data || []).map(function (x) { return { id: x.blocked_id, level: x.level || "hide" }; });
  }
  // level null takes the block off
  async function setBlock(id, level) {
    if (!meNow) return { error: { message: "not signed in" } };
    if (!level) return await sb.from("member_blocks").delete().eq("blocker_id", meNow).eq("blocked_id", id);
    var row = { blocker_id: meNow, blocked_id: id }; if (blockHasLevel) row.level = level;
    return await sb.from("member_blocks").upsert(row);
  }
  // the favorite members (update-64.sql, private table): [{ id, notify }]; null while that update is not installed
  async function loadFavs() { var r = await sb.from("member_favorites").select("favorite_id,notify"); return r.error ? null : (r.data || []).map(function (x) { return { id: x.favorite_id, notify: !!x.notify }; }); }
  async function setFav(id, on, notify) {
    if (!meNow) return { error: { message: "not signed in" } };
    return on ? await sb.from("member_favorites").upsert({ member_id: meNow, favorite_id: id, notify: !!notify }) : await sb.from("member_favorites").delete().eq("member_id", meNow).eq("favorite_id", id);
  }
  // credit gifts from the management that this member has not seen yet (update-67.sql): [{ id, credits }]; marked seen when the thank-you window is shown
  async function loadGifts() {
    var r = await sb.from("credit_gifts").select("id,credits").is("seen_at", null).order("created_at");
    return r.error ? null : (r.data || []).map(function (x) { return { id: x.id, credits: x.credits }; });
  }
  async function markGiftSeen(id) { return await sb.from("credit_gifts").update({ seen_at: new Date().toISOString() }).eq("id", id); }
  async function setFavNotifyAll(notify) { return await sb.from("member_favorites").update({ notify: !!notify }).eq("member_id", meNow); }
  async function changePassword(pw) { return authHe(await sb.auth.updateUser({ password: pw })); }
  // the status of one application, by its own id (update-84): an address alone no longer tells anyone whether it applied
  async function applicationStatus(appId) { if (!appId) return null; var r = await sb.rpc("application_status_by_id", { app: appId }); return r.data || null; }

  // a new application with its recommenders, in one call: either all of it is saved or none (update-15.sql).
  // The id is made here, because a visitor cannot read the application back.
  async function apply(app) {
    var id = crypto.randomUUID();
    var r = await sb.rpc("apply_to_join", {
      app: { id: id, name: app.name, email: app.email, title: app.title || "", bio: app.bio, background: app.background || "",
        photo_url: app.photo || null, prefs: app.prefs || {}, marital: app.marital || null, invite_id: app.inviteId || null },
      recommenders: (app.recommenders || []).map(function (x) { return x.id; }) });
    if (r.error) return r;
    return { data: { id: id } };
  }

  // when anyone else writes, the changed row arrives here and goes into `raw`; the site then rebuilds
  // its page from `raw` (onChange(false)). Everything is read again (onChange(true)) only when the
  // member joins or leaves a private space, after the connection was lost, or after a long time away.
  var channel = null, onLive = null, hiddenAt = 0, liveDown = false, healT = null, healTries = 0;
  // a lost connection is not left to heal by itself: it is opened anew, sooner at first and then every 30 seconds, and meanwhile everything
  // is read again, so messages keep arriving even while the live connection is down
  function healLive(now) {
    clearTimeout(healT);
    healT = setTimeout(function () {
      if (!liveDown || !onLive || !meNow) return;
      if (document.hidden) return healLive();   // a page in the background waits; coming back to it heals at once
      healTries++;
      if (++failsInRow === POLL_AFTER) startPolling();
      onLive(true);
      live(onLive);
      // spread out in time: after a server blip, a whole site must not come back in the same second
    }, now ? Math.random() * 2000 : polling() ? POLL_HEAL_MS * (0.5 + Math.random() / 2) : Math.min(30000, 5000 * Math.pow(2, healTries)) * (0.5 + Math.random() / 2));
  }
  // A connection that keeps failing (a filter on the member's network may cut WebSockets: close 1006 again and again) is not reopened
  // every half minute for ever, each time with a whole read. After a few failures in a row the page reads what changed on a steady,
  // light beat while it is in front (only the changes, where recentDays and update-58 allow), and tries the connection every few minutes.
  // config.js livePollSeconds sets the beat; 0 turns the beat off and leaves only the retries.
  var everLive = false, failsInRow = 0, pollT = null, POLL_AFTER = 4, POLL_HEAL_MS = 5 * 60 * 1000;
  var POLL_MS = (cfg.livePollSeconds != null ? Math.max(0, +cfg.livePollSeconds) : RECENT_DAYS ? 30 : 60) * 1000;
  function polling() { return liveDown && failsInRow >= POLL_AFTER; }
  // While a chat or an open discussion is in front (the page answers window.LADAAT_DB.inFront), the beat is every 5 seconds and light:
  // only the messages, marks, notifications and deletions newer than what the page holds, changed in place (no full read, no full
  // drawing). Every sixth light beat, and on any other screen, the usual read every 30 seconds. A page in the background waits twice as
  // long and reads nothing. The light read needs update-58 and recentDays; without them the usual read stays. config.js livePollFastSeconds.
  // Load: a member with a blocked connection and a chat in front asks 7 small queries every 5 seconds; nobody else does more than before.
  var POLL_FAST = (cfg.livePollFastSeconds != null ? Math.max(0, +cfg.livePollFastSeconds) : 5) * 1000, lightBeats = 0, earlyN = -1;
  function inFront() { try { return !document.hidden && !!(window.LADAAT_DB.inFront && window.LADAAT_DB.inFront()); } catch (e) { return false; } }
  function pollBeat() {
    clearTimeout(pollT);
    if (!polling() || !POLL_MS) return;
    var fast = POLL_FAST && RECENT_DAYS && syncPoint && inFront();
    // when the live connection was refused because the plan's places are full (rtFull), the light beat is every 10 seconds, not 5:
    // then it is the many, not one member behind a filter, who read by the beat
    if (fast && longWait()) return;   // a request that waits holds the beat (livewait, below); its loop brings the beat back when it ends
    var gap = document.hidden ? POLL_MS * 2 : fast ? POLL_FAST * (rtFull ? 2 : 1) : POLL_MS;
    // A browser that knows its line blocks the connection fails at once, often before the page finished its first read (no sync point
    // yet, or the discussion not drawn): the beat then waited the slow 30 seconds, and the light beat began some 40 seconds into the visit
    // (ביצועים ב, measured on staging 15.12.2026). So for the length of one slow beat after the beat starts, it looks again every 5 seconds,
    // reading nothing, and turns light as soon as it can; a page that still cannot makes the usual read at the same time as before.
    // Counted in looks, not by the clock (earlyN: -1 = not now)
    var early = earlyN >= 0 && !fast && !document.hidden && POLL_FAST && RECENT_DAYS && (earlyN + 1) * POLL_FAST < POLL_MS;
    if (early) { earlyN++; gap = POLL_FAST; }
    else { if (earlyN > 0 && !fast && !document.hidden) gap = POLL_MS - earlyN * POLL_FAST; earlyN = -1; }
    pollT = setTimeout(function () {
      if (!polling() || !onLive || !meNow) return;
      if (early) return pollBeat();
      if (!document.hidden) {
        if (fast && inFront() && ++lightBeats % 6) pollLight().catch(function () { onLive(true); });
        else { lightBeats = 0; onLive(true); }
      }
      pollBeat();
    }, gap * (0.8 + Math.random() * 0.4));
  }
  // A request that waits (long poll; Moshe, 15.12.2026: a message should reach a member behind a filter as fast as everyone else). While the
  // connection is down and a chat or an open discussion is in front, the page asks the server function livewait "anything new since my sync
  // point?" as an ordinary HTTPS request. The server checks once a second, with the member's own sign-in (changes_since, so the reading rules
  // apply as always), for up to 25 seconds, and answers only { changed: true/false }: no content. On true the page runs pollLight at once and
  // asks again, so a message arrives about a second after it was written, not after the next 5-second beat. At most one such request is open
  // for a page; a page in the background, a chat closed, a connection that came back (SUBSCRIBED), or a plan whose places are full (rtFull:
  // many are reading, so no waiting requests) stops it, and the 5-second beat takes over. A request that fails (the function is not
  // installed, a filter) turns the waiting off for a while and the beat reads as before. Every 5 minutes it also makes the usual full read.
  // config.js liveLongPoll: false turns it off.
  var LONGPOLL = cfg.liveLongPoll !== false, LW_FULL_MS = 5 * 60000, lwBusy = false, lwGen = 0, lwCtl = null, lwOffUntil = 0, lwFails = 0, lwFullAt = 0;
  // the narrower question for the waiting request (Moshe 17.12.2026): a chat or a margin note in front, and the talk live; the page answers window.LADAAT_DB.lwFront
  function lwFront() { try { return !document.hidden && !!(window.LADAAT_DB.lwFront && window.LADAAT_DB.lwFront()); } catch (e) { return false; } }
  function lwWanted() { return LONGPOLL && polling() && !rtFull && POLL_FAST && RECENT_DAYS && !!meNow && !!raw && lwFront() && Date.now() >= lwOffUntil && typeof fetch === "function" && typeof AbortController === "function"; }
  function lwPause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lwStop() {
    if (!lwBusy) return;
    lwGen++; lwBusy = false;
    if (lwCtl) { try { lwCtl.abort(); } catch (e) {} lwCtl = null; }
  }
  function longWait() {
    if (lwBusy || !lwWanted() || !syncPoint) return false;
    lwBusy = true; if (!lwFullAt) lwFullAt = Date.now(); var my = ++lwGen, idle = 0;
    (async function () {
      try {
        while (my === lwGen && lwWanted()) {
          if (!syncPoint) { if (++idle > 20) break; await lwPause(500); continue; }   // a full read is drawing: its new sync point is a moment away
          idle = 0;
          var ses = (await sb.auth.getSession()).data.session;
          if (!ses || my !== lwGen) break;
          var ctl = lwCtl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 35000), ans = null, from = syncPoint;
          try {
            var res = await guardedFetch(cfg.supabaseUrl + "/functions/v1/livewait", { method: "POST", signal: ctl.signal,
              headers: { "Content-Type": "application/json", apikey: cfg.supabaseKey, Authorization: "Bearer " + ses.access_token }, body: JSON.stringify({ from: from }) });
            if (!res.ok) throw new Error("livewait " + res.status);
            ans = await res.json();
          } finally { clearTimeout(timer); if (lwCtl === ctl) lwCtl = null; }
          if (my !== lwGen) break;
          lwFails = 0;
          if (Date.now() - lwFullAt > LW_FULL_MS) { lwFullAt = Date.now(); onLive(true); }
          else if (ans && ans.changed) {
            await pollLight();
            if (my === lwGen && syncPoint === from) await lwPause(POLL_FAST);   // it answered "changed" but the point did not move: never a tight loop
          }
        }
      } catch (e) {
        if (my === lwGen) { lwFails++; lwOffUntil = Date.now() + Math.min(5 * 60000, 30000 * lwFails); }
      } finally {
        if (my === lwGen) { lwBusy = false; lwCtl = null; pollBeat(); }
      }
    })();
    return true;
  }
  // a chat opened while the slow beat was waiting: the waiting request starts within a second or two, not at the beat's next turn
  if (typeof setInterval === "function") setInterval(function () { if (!lwBusy && lwWanted() && syncPoint) pollBeat(); }, 1500);   // the gate's checker runs this file without timers
  // The live connection can drop messages without saying so: the free plan sends at most 100 a second, and at 200 members writing once a
  // second a quarter were lost on staging. So, with the connection up, a page in front also reads what changed once a minute (light,
  // in place), and anything the connection dropped arrives within that minute. config.js liveNetSeconds; 0 turns it off.
  // With many online the minute grows (one more minute for every 50 present, up to 4), so the site's reads and its traffic (5GB a month on
  // the free plan) do not grow with every member who joins; a dropped message still arrives within those minutes.
  // A connection that has been up for 5 minutes without falling is trusted more: its check is every 2 minutes, not every minute
  // (ביצועים, 15.12.2026). A page whose connection is blocked or fell does not use this beat at all: it reads by pollBeat, as fast as before.
  var NET_MS = (cfg.liveNetSeconds != null ? Math.max(0, +cfg.liveNetSeconds) : 60) * 1000, netT = null, onlineNow = 0, liveSince = 0;
  function netCalm() { return liveSince && Date.now() - liveSince > 5 * 60000 ? 2 : 1; }
  function netBeat() {
    clearTimeout(netT);
    if (!NET_MS || !RECENT_DAYS) return;
    netT = setTimeout(function () {
      if (meNow && raw && syncPoint && !liveDown && !document.hidden && !loading) pollLight().catch(function () {});
      netBeat();
    }, NET_MS * Math.max(netCalm(), Math.min(4, Math.max(1, onlineNow / 50))) * (0.8 + Math.random() * 0.4));
  }
  // The free plan holds 200 live connections at once. A page left in the background gives its place back: after 3 minutes hidden the channel
  // is closed, and coming back to the page opens it again and reads what changed meanwhile (as any return after 2 minutes already did).
  // Nothing is lost: the page draws nothing while hidden. config.js liveParkMinutes; 0 = never.
  var PARK_MS = (cfg.liveParkMinutes != null ? Math.max(0, +cfg.liveParkMinutes) : 3) * 60000, parkT = null, parked = false;
  function park() {
    if (!document.hidden || !channel || liveDown || !meNow) return;
    var c = channel; channel = null; parked = true; tracked = false;   // the old channel's closing is ignored (mine !== channel)
    clearTimeout(netT); clearTimeout(trackT);
    try { sb.removeChannel(c); } catch (e) {}
  }
  function unpark() {
    if (!parked) return false;
    parked = false;
    if (onLive && meNow) { live(onLive); onLive(true); }
    return true;
  }
  // a refusal because the project's live places (or its message rate) are full: no point retrying soon, so the page reads by the beat at
  // once and tries the connection again every few minutes
  var rtFull = false, FULL_RE = /too.?many|limit.?reached|rate.?limit|max.?concurrent|capacity/i;
  // the light read: what changed since the page's sync point, into raw and into the state in place (current), and drawn
  // ״יש שינוי?״ (ביצועים, 15.12.2026, update-263): one light question first, changes_since(), with the member's own reading rules; then
  // only the tables it names are read, as before. Most beats end after that one question (before: about 6 queries every beat). If the
  // function is not there yet, probeOk turns false and the beat reads as before, and the rare tables go back on the live connection.
  var probeOk = true;
  async function changesSince(from) {
    if (!probeOk) return null;
    var r = await sb.rpc("changes_since", { p_from: from });
    if (!r.error) return r.data || {};
    if (/changes_since|PGRST202|42883|schema cache/i.test(String(r.error.code || "") + " " + String(r.error.message || ""))) { probeOk = false; return null; }
    throw r.error;
  }
  var RARE = defNames(function (d) { return d.rare; });
  async function pollLight() {
    var from = syncPoint;
    if (!from || !raw) return onLive(true);
    var ch = await changesSince(from);
    if (ch ? ch.access : (await one(sb.from("access_changes").select("id").gt("at", from).limit(1))).length) { needFull = true; dropHeld = true; return onLive(true); }
    var big = Object.keys(DELTA_TABLES).filter(function (t) { return !ch || ch[t]; }), any = false;
    // a rare table that changed is read whole (a few rows) and patched; a row removed from it goes with the next full read
    var rare = ch ? RARE.filter(function (t) { return ch[t] && raw[t]; }) : [];
    if (rare.length) {
      var rows = await Promise.all(rare.map(function (t) { return one(sb.from(t).select("*")); }));
      rare.forEach(function (t, i) { rows[i].forEach(function (row) { if (patch(t, row)) { any = true; wholeBuild = true; } }); noteSync(rows[i]); });
    }
    var changed = await Promise.all(big.map(function (t) {
      return keysetAll(function () { return sb.from(t).select("*").gt("updated_at", from); }, ["updated_at"].concat(KEYS[t]));
    }));
    // a chat partner's read time, for the blue checks (flag f6fa1055, Moshe 18.12.2026): "reads" arrives only on the live connection, so with
    // it blocked (a filter) the checks waited for a reload. Asked only while an open private chat has a message of mine not marked read yet
    // (the chat sets LX_WANT_READS), a few rows by the reading rules, from a little before the sync point (read_at is the page's clock)
    if (typeof window !== "undefined" && window.LX_WANT_READS && Date.now() - window.LX_WANT_READS < 600000) {
      try {
        var rd = await one(sb.from("reads").select("*").like("key", "s:%").neq("member_id", meNow).gt("read_at", ISO(Date.parse(from) - 120000)));
        rd.forEach(function (row) { if (patch("reads", row)) { any = true; noteChange("reads", keyOf("reads", row)); } });
      } catch (e) {}
    }
    var gone = !ch || ch.gone ? await keysetAll(function () { return sb.from("deleted_rows").select("*").gt("at", from); }, ["at", "id"]) : [];
    big.forEach(function (t, i) {
      changed[i].forEach(function (row) { if (patch(t, row)) { any = true; noteChange(t, keyOf(t, row)); } });
      noteSync(changed[i]);
    });
    var byTable = {};
    gone.forEach(function (g) {
      if (g.tbl === "tag_access" && g.to_member === meNow) { needFull = true; dropHeld = true; }
      if (raw[g.tbl]) (byTable[g.tbl] = byTable[g.tbl] || {})[g.h] = true;
    });
    if (needFull) return onLive(true);
    if (gone.length && (await dropGone(byTable, function (t, k) { noteChange(t, k); }))) any = true;
    noteSync(gone);
    if (any && onLive) onLive(false);
  }
  // the browser in a few words (its name and version, and the system), so the log can tell whether one kind of setup is cut off
  function browserBrief() {
    // Edge and Opera also say "Chrome", and Chrome also says "Safari": the more particular names are looked for first
    var ua = (typeof navigator !== "undefined" && navigator.userAgent) || "", name = "unknown";
    [["Edg", "Edge"], ["OPR", "Opera"], ["Firefox", "Firefox"], ["Chrome", "Chrome"], ["Version", "Safari"]].some(function (x) {
      var v = new RegExp(x[0] + "/(\\d+)").exec(ua); if (v) name = x[1] + " " + v[1]; return !!v;
    });
    return name + (/Windows/.test(ua) ? " / Windows" : /Mac OS/.test(ua) ? " / Mac" : /Android/.test(ua) ? " / Android" : /Linux/.test(ua) ? " / Linux" : "");
  }
  // a network that never lets the connection through (a filter) is the same news every visit: written at most once a day from this browser
  function noteOncePerDay(kind) {
    var key = "ladaat-rt-note", day = new Date().toISOString().slice(0, 10) + " " + kind;
    if (storeGet(key) === day) return false;
    storeSet(key, day); return true;
  }
  // A network that blocks the live connection altogether (close 1006, never live: a filter on the member's line) stays so from visit to
  // visit. client_errors, 13-22.11.2026: three members, every visit, "never live · close 1006 · transport failure". Each visit tried the
  // connection four times first, with growing pauses, and only then read by the beat: for about a minute nothing new arrived at all. Now
  // the browser remembers it (BLOCKED_KEY, for two weeks, cleared the moment the connection does come up), and the next visit reads by the
  // beat from the first failure (a first visit from the second), while the connection is still tried now and then as before. The note in client_errors is once a week
  // for such a browser, not every day: it says nothing new
  var BLOCKED_KEY = "ladaat-rt-blocked", BLOCKED_DAYS = 14;
  function blockedBefore() { var at = +storeGet(BLOCKED_KEY) || 0; return at && Date.now() - at < BLOCKED_DAYS * 864e5; }
  function startPolling() {
    earlyN = 0; pollBeat();
    if (!everLive) { var known = blockedBefore(), wk = String(Math.floor(Date.now() / (7 * 864e5))); storeSet(BLOCKED_KEY, String(Date.now())); if (known && storeGet(BLOCKED_KEY + "-note") === wk) return; storeSet(BLOCKED_KEY + "-note", wk); }
    if (outageLogs >= 5 || !meNow) return;
    if (!everLive && !noteOncePerDay("never live")) return;
    outageLogs++;
    // "never live": this page never had the connection at all, as when the network blocks it; "dropped": it worked and then fell
    sb.from("client_errors").insert({ message: "[live connection] reading every " + Math.round(POLL_MS / 1000) + "s instead",
      place: ((everLive ? "dropped" : "never live") + " · " + browserBrief() + (outage && outage.code ? " · close " + outage.code : "")).slice(0, 200) }).then(function () {}, function () {});
  }
  // who is on the site: present while the page is in front, and until a minute after it went to the background. The server closes the whole
  // channel, with every live update on it, for more than 5 presence calls in 30 seconds, so switching windows quickly never reaches it.
  var tracked = false, trackT = null, lastTrack = 0, TRACK_GAP = 7000, AWAY_AFTER = 60000;
  function setPresent(on) {
    clearTimeout(trackT);
    if (!channel || on === tracked) return;
    var wait = lastTrack + TRACK_GAP - Date.now();
    if (wait > 0) { trackT = setTimeout(function () { setPresent(on); }, wait); return; }
    lastTrack = Date.now(); tracked = on;
    try { if (on) channel.track({ at: Date.now() }); else channel.untrack(); } catch (e) {}
  }
  // The heartbeat (update-106, Moshe 13.11.2026): presence on the live channel alone left out every member whose page reads by the beat
  // (the connection blocked or full), and they in turn saw no one. So a page in front also says "I am here" every two minutes
  // (presence_beat: the server's clock, one row per member), and gets back who said so in the last 150 seconds. The dot shows whoever
  // either list has. A page in the background stops beating, so a member who left disappears within about two and a half minutes.
  // Before update-106 runs, the first call fails and the page stops trying (the channel alone, as before).
  var BEAT_MS = 120000, beatT = null, beatAt = 0, beatOff = false, beatIds = [], chanIds = [];
  function presenceOut() {
    var all = {}; chanIds.concat(beatIds).forEach(function (i) { all[String(i)] = true; });
    try { if (window.LADAAT_DB.onPresence) window.LADAAT_DB.onPresence(Object.keys(all)); } catch (e) {}
  }
  function beat() {
    clearTimeout(beatT);
    if (beatOff || !meNow) return;
    beatT = setTimeout(beat, BEAT_MS * (0.9 + Math.random() * 0.2));
    if (document.hidden) return;
    beatAt = Date.now();
    sb.rpc("presence_beat").then(function (r) {
      if (r.error) { if (/presence_beat|PGRST202|42883|schema cache/i.test(String(r.error.code) + " " + r.error.message)) { beatOff = true; clearTimeout(beatT); } return; }
      beatIds = (r.data || []).map(function (x) { return String(x && typeof x === "object" ? x.presence_beat || x.member_id : x); });
      presenceOut();
    }, function () {});
  }
  // one row in client_errors per real outage, written when it ends: how long it lasted, how much of that the page was in front, and why it fell.
  // A page that slept in the background and woke up is not an outage. At most 5 a visit (the database also keeps a limit of 20 an hour per member).
  var outage = null, outageLogs = 0, stillT = null, OUTAGE_FRONT = 20000, OUTAGE_TRIES = 10;
  function outageWrite(o, ended) {
    var now = Date.now(), total = now - o.from, hidden = o.hidden + (o.hiddenAt ? now - o.hiddenAt : 0), front = total - hidden;
    if ((front < OUTAGE_FRONT && o.tries < OUTAGE_TRIES) || outageLogs >= 5 || !meNow) return;
    // a page whose connection never came up at all already said so once ("reading every …s instead", startPolling): no "still down" rows
    if (!ended && !everLive) return;
    outageLogs++;
    var place = (ended ? "" : "still down · ") + Math.round(total / 1000) + "s, in front " + Math.round(front / 1000) + "s · tries " + o.tries + (o.code ? " · close " + o.code : "") + (o.offline ? " · browser offline" : "") + (everLive ? "" : " · never live") + (o.why ? " · " + o.why : "");
    sb.from("client_errors").insert({ message: "[live connection] " + o.status, place: place.slice(0, 200) }).then(function () {}, function () {});
  }
  function outageBegin(status, err) {
    if (!outage) {
      outage = { from: Date.now(), status: status, why: "", code: "", tries: 0, hidden: 0, hiddenAt: document.hidden ? Date.now() : 0, offline: typeof navigator !== "undefined" && navigator.onLine === false };
      clearTimeout(stillT);
      stillT = setTimeout(function () { if (outage) outageWrite(outage, false); }, 5 * 60 * 1000);   // a page closed before it recovered would otherwise tell nothing
    }
    if (err && err.message) outage.why = String(err.message).slice(0, 80);
  }
  function outageEnd() { if (!outage) return; var o = outage; outage = null; clearTimeout(stillT); outageWrite(o, true); }
  // the socket's own reason, and how many times it fell; if a future library moves this hook, the row just says less
  var socketHooks = sb.realtime && sb.realtime.socketAdapter;
  if (socketHooks && socketHooks.onClose) socketHooks.onClose(function (e) { if (outage) { outage.tries++; if (e && e.code) outage.code = e.code; } });
  function live(onChange) {
    if (channel) sb.removeChannel(channel);
    onLive = onChange; parked = false;
    var t, full = false;
    // a short pause gathers a burst of rows into one redraw, but a message in a chat is shown almost at once
    // inPlace: the change was listed for current() (phase 2b step 2); any other change makes the next state a whole build
    var poke = function (all, fast, inPlace) { if (!all && !inPlace) wholeBuild = true; if (all) full = true; clearTimeout(t); t = setTimeout(function () { var f = full; full = false; onChange(f); }, fast ? 40 : 160); };
    // what this member may see has changed: only a full read can take away what is no longer theirs (a reconnect may read just the changes)
    var fullRead = function () { needFull = true; dropHeld = true; poke(true); };
    // who is on the site now: the same connection also carries presence, one small note per open page (nothing is stored)
    // a private channel: only signed-in members may listen or send on it (update-80, rules on realtime.messages)
    var mine = channel = sb.channel("ladaat", { config: { private: true, presence: { key: String(meNow) } } }), mineUp = false, mineFails = 0;
    channel.on("presence", { event: "sync" }, function () {
      if (mine !== channel) return;
      try { onlineNow = Object.keys(mine.presenceState()).length; } catch (e) {}
      try { chanIds = Object.keys(mine.presenceState()); } catch (e) {}
      presenceOut();
    });
    beat();
    // the management's own tables (read: "admin") are live only on a page of the management: for a member the rules let no row through,
    // and every change was still checked against his connection (ביצועים, 15.12.2026)
    var adminNow = false; try { adminNow = !raw || !raw.profiles.get(String(meNow)) || !!raw.profiles.get(String(meNow)).is_admin; } catch (e) { adminNow = true; }
    LIVE_TABLES.filter(function (table) {
      return (!OPTIONAL_TABLES[table] || hasV28) && (!TABLE_DEFS[table].rare || !probeOk) && (TABLE_DEFS[table].read !== "admin" || adminNow);
    }).forEach(function (table) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: table }, function (m) {
        var row = m.new && Object.keys(m.new).length ? m.new : null, old = m.old || {};
        if (table === "reads") {
          if (m.eventType === "DELETE" || !row) return;
          try { if (!patch(table, row)) return; } catch (e) { return; }
          if (row.member_id === meNow) return;   // my own note coming back: nothing to redraw
          return poke(false);
        }
        if (table === "space_members" && ((row && row.member_id === meNow) || old.member_id === meNow)) return fullRead();
        // space_members is not live (update-59.sql): an invitation to me, or a message in a place this page does not know yet, reads everything again
        if (table === "notifications" && row && row.to_member === meNow && row.kind === "invite" && m.eventType === "INSERT") return fullRead();
        if (table === "posts" && row && row.space_id && raw && raw.spaces && !raw.spaces.get(String(row.space_id))) return fullRead();
        // a tag opened or closed to me changes which discussions I am allowed to see: read everything again
        if (table === "tag_access" && ((row && row.member_id === meNow) || old.member_id === meNow)) return fullRead();
        if (table === "categories" && (m.eventType !== "UPDATE" || (row && "restricted" in row))) { var cc = true; try { cc = m.eventType === "DELETE" ? unpatch(table, old) : row ? patch(table, row) : false; } catch (e) {} return cc ? fullRead() : undefined; }
        if (table === "profiles" && row && row.id === meNow && row.is_admin !== undefined && raw && raw.profiles.get(String(meNow)) && raw.profiles.get(String(meNow)).is_admin !== row.is_admin) return fullRead();
        var changed;
        try { changed = m.eventType === "DELETE" ? unpatch(table, old) : row ? patch(table, row) : false; } catch (e) { return fullRead(); }
        var hot = table === "posts" || table === "reactions", here = hot || table === "notifications" || !!MARGIN_TABLES[table];
        if (changed && here) noteChange(table, keyOf(table, row || old));
        if (changed) poke(false, hot, here);
      });
    });
    // A deletion arrives as a new entry in the list of deletions (update-58.sql), which passes the same reading rules as the row itself:
    // the live connection no longer sends a deleted row's key, which went to every member past the rules. Before update-58 there is no
    // such table, and listening to it would fail the whole connection, so the page listens only when its rows show the update is there.
    if (hasDeletedList()) channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "deleted_rows" }, function (m) {
      var g = (m && m.new) || {};
      // my invitation to a closed tag was taken back: what I may see changed
      if (g.tbl === "tag_access" && g.to_member === meNow) return fullRead();
      if (!g.tbl || !g.h || !raw || !raw[g.tbl]) return;
      var list = {}; list[g.tbl] = {}; list[g.tbl][g.h] = true;
      var hot = g.tbl === "posts" || g.tbl === "reactions", here = hot || g.tbl === "notifications" || !!MARGIN_TABLES[g.tbl];
      dropGone(list, function (t, k) { noteChange(t, k); }).then(function (n) { if (n) poke(false, hot, here); }, function () {});
    });
    // what this member may see changed (update-163): the management removed or brought back an item, or a tag, a group, the married mark
    // changed. Everything is read again, and the database's rules decide what is left. The rows come only from the database's own
    // triggers (note_access_change), so no member can set off the whole site's reading; it used to be a broadcast any member could send.
    // At most once in 15 seconds, and each page waits a random moment first, so a whole site does not read everything in the same second.
    var hideAt = 0, hideLater = null;
    channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "access_changes" }, function (m) {
      var a = (m && m.new) || {};
      if (mine !== channel || (a.member_id && a.member_id !== meNow) || hideLater) return;
      hideLater = setTimeout(function () { hideLater = null; if (mine !== channel) return; hideAt = Date.now(); fullRead(); },
        Math.max(0, hideAt + 15000 - Date.now()) + Math.random() * 5000);
    });
    // "מקליד…" in the beit midrash chat, open to all: a small note on the same connection (nothing is stored); the page checks the sender.
    // A private chat's note comes only on that chat's own channel (typingJoin), so one that claims a private chat here is ignored.
    channel.on("broadcast", { event: "typing" }, function (m) {
      var p = m && m.payload;
      if (p && p.from && p.from !== meNow && p.space && !privateChat(p.space) && window.LADAAT_DB.onTyping) try { window.LADAAT_DB.onTyping(p.from, idToSlug[p.space] || p.space); } catch (e) {}
    });
    channel.subscribe(function (status, err) {
      if (mine !== channel) return;   // an old connection closing after a new one was opened
      if (status === "SUBSCRIBED") { if (storeGet(BLOCKED_KEY)) storeSet(BLOCKED_KEY, null); liveSince = Date.now(); mineUp = true; mineFails = 0; netBeat(); clearTimeout(healT); clearTimeout(pollT); lwStop(); if (liveDown) poke(true); liveDown = false; rtFull = false; healTries = 0; everLive = true; failsInRow = 0; outageEnd(); tracked = false; if (!document.hidden) setPresent(true); }
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (!meNow) return;
        // the channel's list of who is here is stale once it fell: the heartbeat's list stands alone until it is back
        chanIds = []; presenceOut();
        liveDown = true; liveSince = 0; outageBegin(status, err);
        if (err && FULL_RE.test(String(err.message || err))) {
          rtFull = true; if (outage) outage.why = ("full · " + String(err.message || err)).slice(0, 80);
          if (failsInRow < POLL_AFTER) { failsInRow = POLL_AFTER; startPolling(); }
        }
        // a connection that never came up: reading by the beat from its second failure (a filtered line fails at once, every time), or at once
        // in a browser whose network blocked it before (BLOCKED_KEY); it stops by itself the moment the connection does come up
        if (!everLive && failsInRow < POLL_AFTER && (failsInRow >= 1 || blockedBefore() || (LONGPOLL && RECENT_DAYS && lwFront()))) { failsInRow = POLL_AFTER; startPolling(); }
        healLive();
        // A channel that never came up, or failed twice in a row, is put away at once, and healLive alone tries again: one try at a time,
        // sooner at first, then by the beat with a try every few minutes, and at once when the network comes back or the page returns to
        // the front. Left in place, the library knocked again by itself every few seconds (each knock a red line in the console, 31 in
        // 5 minutes on a filtered network), and each knock pushed healLive's own try further away, so reading by the beat began late.
        // A channel that was working and fell once keeps the library's own quick rejoin (about a second) for that one time (20.11.2026)
        mineFails++;
        if (!mineUp || mineFails >= 2) setTimeout(function () { if (mine !== channel || !liveDown) return; channel = null; tracked = false; try { sb.removeChannel(mine); } catch (e) {} }, 0);
      }
    });
  }
  // "מקליד…" in a private chat (update-162, Moshe 18.11.2026): each private chat has its own private channel, "typing:<space id>", which only
  // a member who may see that chat can join (rules on realtime.messages), so the note never reaches anyone outside the chat. Before, it went on
  // the shared channel to every open page. A page joins only the chats on its screen (window.LADAAT_DB.typingSpaces: the main window and the
  // side panel), and leaves them when they close, when the page goes to the background, or when its live connection is parked or signed out.
  var typingChans = {}, typingFailAt = {};
  function privateChat(id) { var sr = raw && raw.spaces && raw.spaces.get(String(id)); return !!(sr && sr.kind === "chat" && !sr.is_public); }
  function typingLeave(id) { var c = typingChans[id]; if (!c) return; delete typingChans[id]; try { sb.removeChannel(c); } catch (e) {} }
  function typingJoin(id) {
    if (typingChans[id]) return typingChans[id];
    if (Date.now() - (typingFailAt[id] || 0) < 60000) return null;   // refused a moment ago (not a member, or update-162 not run yet): not every second
    var c = typingChans[id] = sb.channel("typing:" + id, { config: { private: true } });
    c.on("broadcast", { event: "typing" }, function (m) {
      var p = m && m.payload;
      if (typingChans[id] !== c || !p || !p.from || p.from === meNow || !window.LADAAT_DB.onTyping) return;
      try { window.LADAAT_DB.onTyping(p.from, idToSlug[id] || id); } catch (e) {}
    });
    c.subscribe(function (status) {
      if (typingChans[id] === c && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) { typingFailAt[id] = Date.now(); typingLeave(id); }
    });
    return c;
  }
  function typingCheck() {
    var want = {};
    if (meNow && channel && !document.hidden && window.LADAAT_DB && window.LADAAT_DB.typingSpaces) {
      try { (window.LADAAT_DB.typingSpaces() || []).forEach(function (k) { var id = String(spaceDbId(k)); if (privateChat(id)) want[id] = true; }); } catch (e) {}
    }
    Object.keys(typingChans).forEach(function (id) { if (!want[id]) typingLeave(id); });
    Object.keys(want).forEach(typingJoin);
  }
  if (typeof setInterval === "function") setInterval(typingCheck, 1500);   // the gate's checker runs this file without timers
  // the network came back: one try at once, also while reading by the beat (a new network may let the connection through)
  window.addEventListener("online", function () { if (liveDown) { healTries = 0; healLive(true); } });
  window.addEventListener("offline", function () { if (outage) outage.offline = true; });
  document.addEventListener("visibilitychange", function () {
    if (outage) { if (document.hidden) outage.hiddenAt = Date.now(); else if (outage.hiddenAt) { outage.hidden += Date.now() - outage.hiddenAt; outage.hiddenAt = 0; } }
    if (document.hidden) {
      clearTimeout(trackT); trackT = setTimeout(function () { if (document.hidden) setPresent(false); }, AWAY_AFTER); hiddenAt = Date.now();
      clearTimeout(parkT); if (PARK_MS) parkT = setTimeout(park, PARK_MS);
      if (lwBusy) { lwStop(); pollBeat(); }   // a page in the background holds no open request
      return;
    }
    clearTimeout(parkT);
    if (polling()) pollBeat();   // back in front: the beat (and a waiting request, when a chat is in front) starts now, not at the slow beat's turn
    if (Date.now() - beatAt > 30000) beat();   // back in front: say so at once, also when the page reads by the beat
    if (unpark()) { hiddenAt = 0; return; }
    setPresent(true);
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (liveDown) { if (polling()) { if (onLive) onLive(true); } else { healTries = 0; healLive(true); } hiddenAt = 0; return; }
    if (onLive && channel && hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) onLive(true);
    hiddenAt = 0;
  });

  // ---------------------------------------------------------------------------
  // files: attachments and photos live in Storage, and a post keeps only the path.
  // Who may add or read a file is decided by the database's rules (update-4.sql):
  //   files:spaces/<space>/<uploader>/<random>   seen by those who see the space
  //   photos:people/<member>/<random>            profile photos, seen by members
  //   photos:join/<random>                       the photo in a join application
  // ---------------------------------------------------------------------------
  var EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/webm": "webm" };
  function randomName(type) { return crypto.randomUUID() + "." + (EXT[type] || "bin"); }
  async function put(bucket, path, blob, type) {
    var r = await sb.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false, cacheControl: "3600" });
    if (r.error) { logFail("upload " + bucket, r.error); throw r.error; }
    return path;
  }
  async function myId() { var s = await session(); if (!s) throw new Error("not signed in"); return s.user.id; }
  // an attachment in a forum or chat; returns its path inside the "files" bucket
  async function uploadFile(spaceKey, blob, type) {
    if (FILE && !FILE.online) { var p = "spaces/" + spaceDbId(spaceKey) + "/" + FILE.me + "/" + randomName(type); await FILE.add(p, blob, type); return p; }
    return put("files", "spaces/" + spaceDbId(spaceKey) + "/" + (await myId()) + "/" + randomName(type), blob, type);
  }
  // the screenshot sent with the bug flag (update-170): bugshots:<member>/<random>.jpg, readable by the management only
  // place: chosen beforehand by the bug flag (37), so the report, filed at once, already names its picture ("<member id>/<name>.jpg")
  async function uploadBugShot(blob, place) {
    return "bugshots:" + await put("bugshots", place || (await myId()) + "/" + crypto.randomUUID() + ".jpg", blob, "image/jpeg");
  }
  // a profile photo (or, before joining, the application's photo); returns "photos:<path>"
  async function uploadPhoto(blob, forJoin) {
    var path = forJoin ? "join/" + randomName("image/jpeg") : "people/" + (await myId()) + "/" + randomName("image/jpeg");
    return "photos:" + await put("photos", path, blob, "image/jpeg");
  }

  // to show a file the browser gets a signed link that works for an hour; links are asked for together
  var urls = {}, refused = {}, waiting = {}, flushT = null;
  // with no network, a remembered address of the server leads nowhere: the kept copy is looked for first (fileUrl), not the old address
  // (Yossi, att-pdf 9.12.2026: a PDF opened before the network dropped, in "מלא", still said "הקובץ לא זמין"; the manager 14.12.2026)
  function fileUrlNow(ref) { if (FILE && /^files:/.test(ref)) { var mine = FILE.url(ref.slice(6)); if (mine) return mine; } if (keptUrls[ref]) return keptUrls[ref]; if (offlineNow && offFull() && /^files:/.test(ref)) return null; var c = urls[ref]; return c && c.until > Date.now() ? c.url : null; }
  function fileDownloadUrl(ref, name) {
    // a file kept on this computer ("מלא") is its own address: "?download=" would break it, and the link's download attribute names it
    return fileUrl(ref).then(function (u) { return /^blob:/.test(u) ? u : u + (u.indexOf("?") === -1 ? "?" : "&") + "download=" + encodeURIComponent(name || "file.docx"); });
  }
  // the saved texts of recordings in these messages (update-45: read by whoever may read the message); nothing is sent to Gemini here
  async function voiceTexts(postIds) {
    var ids = (postIds || []).filter(function (x) { return /^[0-9a-f-]{36}$/.test(String(x)); }).slice(0, 200);
    if (!ids.length) return [];
    var r = await sb.from("voice_transcripts").select("post_id, file, text").in("post_id", ids);
    return r.error ? [] : r.data || [];
  }
  function fileUrl(ref) {
    var now = fileUrlNow(ref);
    if (now) return Promise.resolve(now);
    // "מלא": the kept copy first (it is there also with no network), and a file shown for the first time is kept behind
    if (offFull() && /^files:/.test(ref)) return keptFile(ref).then(function (k) { return k || (offlineNow ? Promise.reject(new Error("offline, not kept")) : signedUrl(ref).then(function (u) { keepFile(ref, u); return u; })); });
    return signedUrl(ref);
  }
  function signedUrl(ref) {
    // a refusal is remembered for a minute only: a member just added to a space can see its files without reloading the page
    if (refused[ref] && Date.now() - refused[ref] < 60000) return Promise.reject(new Error("no access"));
    if (waiting[ref]) return waiting[ref].p;
    var w = waiting[ref] = {};
    w.p = new Promise(function (ok, no) { w.ok = ok; w.no = no; });
    clearTimeout(flushT); flushT = setTimeout(flush, 30);
    return w.p;
  }
  // the file itself comes through the site's own address (site/worker.js passes the signed link on to the storage, unchanged): NetFree
  // blocked the storage's address, or held its files for a scan (Moshe 14.12.2026). The link is still signed here, with the member's own
  // sign-in, so who may see a file is as before. Not on this computer's test server (no worker there), nor with cfg.filesDirect
  var STORE = cfg.supabaseUrl + "/storage/v1/object/sign/";
  var VIA_SITE = !cfg.filesDirect && location.protocol === "https:" && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
  function viaSite(u) { return VIA_SITE && u.indexOf(STORE) === 0 ? location.origin + "/storage/v1/object/sign/" + u.slice(STORE.length) : u; }
  async function flush() {
    var batch = waiting, byBucket = {};
    waiting = {};
    Object.keys(batch).forEach(function (ref) { var i = ref.indexOf(":"), b = ref.slice(0, i); (byBucket[b] = byBucket[b] || []).push(ref.slice(i + 1)); });
    for (var b in byBucket) {
      var paths = byBucket[b], r;
      try { r = await sb.storage.from(b).createSignedUrls(paths, 3600); } catch (e) { r = { error: e }; }
      paths.forEach(function (p, i) {
        var ref = b + ":" + p, x = r.data && (r.data.find(function (d) { return d.path === p; }) || r.data[i]);
        if (x && x.signedUrl && !x.error) {
          var su = viaSite(x.signedUrl);
          urls[ref] = { url: su, until: Date.now() + 50 * 60 * 1000 }; batch[ref].ok(su);
        }
        else { if (!r.error) refused[ref] = Date.now(); batch[ref].no(r.error || new Error("no access")); }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // the AI assistant: the server function (site/functions/ai) holds the keys, picks the provider and charges the credits
  // ---------------------------------------------------------------------------
  // one more view of a thread, counted by the server; a lost one is not worth a retry or a word to the member. Before update-54 it just answers with an error.
  // the management keeps a member who stopped writing, or removes them (update-66.sql); nothing is removed by itself
  async function memberDecision(id, keep) {
    var r = await sb.rpc("member_decision", { m: id, keep: !!keep });
    if (r.error) throw r.error;
    if (onLive) onLive(true);
  }
  function threadViewed(id) {
    var row = raw && raw.threads.get(String(id));
    if (row) row.views = (row.views || 0) + 1;   // the next rebuild keeps showing it until the database's own row arrives
    sb.rpc("thread_viewed", { t: id }).then(function () {}, function () {});
  }
  // a vote (opt = 0, 1, ... or null to take it back), counted by the database; returns { voters, counts } (counts only while the member has a vote)
  async function pollVote(postId, opt) {
    var r = await sb.rpc("poll_vote", { p: postId, opt: opt });
    if (r.error) throw r.error;
    if (pollTally) pollTally[postId] = r.data;
    noteChange("posts", String(postId));   // its results changed: the next in-place change makes this message again
    return r.data;
  }
  // the source sheet kept with a meeting (update-69.sql): only its opener or the management, checked by the database; null removes it
  async function setEventSheet(eventId, sheet) {
    var r = await sb.rpc("set_event_sheet", { e: eventId, s: sheet || null });
    if (r.error) throw r.error;
  }
  // a member deletes a discussion they opened, while nobody else has written in it (update-47.sql decides)
  // 'removed' (the row is gone) or 'marked' (it stays as "ההודעה נמחקה" because someone else answered it)
  async function deleteOwnPost(id) {
    var r = await sb.rpc("delete_own_post", { pid: id });
    if (r.error) throw r.error;
    return r.data;
  }
  async function deleteOwnSpace(id) {
    var r = await sb.rpc("delete_own_space", { s: spaceDbId(id) });
    if (r.error) throw r.error;
  }
  // circles and married-only content (update-57.sql)
  // the owner takes a member out of a circle; the database takes them out of its chat too
  async function circleRemove(spaceId, member) {
    var id = spaceDbId(spaceId);
    var r = await sb.from("space_members").delete().eq("space_id", id).eq("member_id", member);
    if (r.error) throw r.error;
    if (last) delete last["space_members|" + id + "|" + member];   // so adding them again is written again
  }
  // an existing private forum moves into a group (update-277): its owner when he owns the group too, or the management
  async function moveToCircle(spaceId, circleId) {
    var r = await sb.rpc("move_space_to_circle", { s: spaceDbId(spaceId), c: spaceDbId(circleId) });
    if (r.error) throw r.error;
  }
  // who may be invited to a married place: for a married member the married members, for anyone else nobody
  // the member's own address for opening a discussion by mail (update-267); renew = true replaces it, and the old one stops working
  async function topicAddress(renew) {
    var r = await sb.rpc("topic_mail_address", { renew: !!renew });
    if (r.error) throw r.error;
    return r.data || { on: false };
  }
  async function marriedPeers() {
    var r = await sb.rpc("space_peers");
    if (r.error) throw r.error;
    return (r.data || []).map(function (x) { return typeof x === "string" ? x : x.space_peers; });
  }
  // the management only: who is marked married ({ id: true | false }), and setting the mark (true, false, or null to clear it)
  // the management only: the marital status each applicant stated, { application id: true | false } (update-71.sql)
  async function applicationMarital() {
    var r = await sb.rpc("application_marital_list");
    if (r.error) throw r.error;
    var out = {}; (r.data || []).forEach(function (x) { out[x.app_id] = !!x.married; }); return out;
  }
  async function maritalList() {
    var r = await sb.rpc("admin_marital_list");
    if (r.error) throw r.error;
    var out = {}; (r.data || []).forEach(function (x) { out[x.member_id] = !!x.married; }); return out;
  }
  async function maritalSet(member, married) {
    var r = await sb.rpc("admin_marital_set", { member: member, married: married });
    if (r.error) throw r.error;
  }
  // ---------- drafts that move between computers (update-128): one row per draft, private to the member; null = deleted ----------
  // pull: every draft row of this member, or null when the table is not there yet (before update-128) or the read failed
  async function draftsPull() {
    if (!meNow) return null;
    var r = await sb.from("member_drafts").select("key, value, updated_at").limit(1000);
    if (r.error) { if (!/member_drafts|does not exist|42P01/.test(String(r.error.message || "") + r.error.code)) logFail("drafts pull", r.error); return null; }
    return (r.data || []).map(function (x) { return { key: x.key, value: x.value, at: Date.parse(x.updated_at) || 0 }; });
  }
  // push: [{key, value (null: deleted), at}]; false when it did not go (the next save tries again)
  async function draftsPush(rows) {
    if (!meNow || !rows.length) return true;
    // half an emoji (a lone surrogate, e.g. cut by slice) makes the whole request invalid json (22P02, 20.11): mend it first
    var whole = function (s) { return s.toWellFormed ? s.toWellFormed() : s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "�"); };
    var r = await sb.from("member_drafts").upsert(rows.map(function (x) { return { member_id: meNow, key: whole(String(x.key).slice(0, 200)), value: x.value == null ? null : whole(String(x.value).slice(0, 200000)), updated_at: new Date(x.at || Date.now()).toISOString() }; }), { onConflict: "member_id,key" });
    if (r.error) { if (!/member_drafts|does not exist|42P01/.test(String(r.error.message || "") + r.error.code)) logFail("drafts push", r.error); return false; }
    return true;
  }
  async function deleteOwnThread(id) {
    var r = await sb.rpc("delete_own_thread", { t: id });
    if (r.error) throw r.error;
  }
  // a free-text email from the management (the "notice" mode of the mail function, update-51.sql); the server checks the caller is an admin
  async function sendNotice(body) {
    var r = await sb.functions.invoke("mail", { body: Object.assign({}, body, { mode: "notice" }) });
    if (!r.error) return r.data;
    var res = r.error.context, j = {};
    try { j = res && res.json ? await res.json() : {}; } catch (e) {}
    var err = new Error(j.error || "השרת לא ענה"); err.remaining = j.remaining; err.quiet = !!j.quiet;
    throw err;
  }
  async function ai(body) {
    // the site's short space names become database ids, which the server checks for privacy
    if (body.spaces) body.spaces = body.spaces.map(spaceDbId);
    if (body.post && typeof body.post === "object") body.post = Object.assign({}, body.post, { space: spaceDbId(body.post.space) });   // a voice text sends a plain post id
    var r = await sb.functions.invoke("ai", { body: body });
    if (!r.error) return r.data;
    var res = r.error.context, j = {};
    try { j = res && res.json ? await res.json() : {}; } catch (e) {}
    var err = new Error(j.error || "השרת לא ענה"); err.code = j.code;
    throw err;
  }

  // an error the site met in this browser, kept for the advisor's weekly review (update-18); the same message once a visit
  var errSeen = {};
  function logError(message, place) {
    var m = String(message || "").slice(0, 500), p = String(place || "").slice(0, 200);
    if (!m || errSeen[m] || Object.keys(errSeen).length >= 10) return;
    errSeen[m] = 1;
    // a visitor who is not a member yet (the join form, the first password) is written without a member (update-90)
    if (!meNow) { sb.rpc("log_visitor_error", { message: m, place: p }).then(function () {}, function () {}); return; }
    sb.from("client_errors").insert({ message: m, place: p }).then(function () {}, function () {});
  }

  // ביצועים (20.12.2026, מהירות אצל מי שמשתמש בסינון): how long the site takes to open for a member, once a day per member, so the real numbers are
  // known and not guessed. One row in client_errors, "[info] speed" (the bug scan, the health count and the site check skip [info] rows; the daily
  // cleanup removes it with the rest after 60 days). Written by the member's own browser, only for a page that opened already signed in: the
  // member (the row's own member_id) and numbers, nothing else: no address, no browser name, nothing the member read or wrote.
  //   ready: from the start of the page until the member's content was there · dcl, load, fcp: the browser's own marks · js: the site's script,
  //   milliseconds / KB over the network (0 KB = from the kept copy) · fonts: the fonts sheet, milliseconds (very long = a filter holds it)
  (function speedNote() {
    try {
      var KEY = "ladaat-speed-day", day = new Date().toISOString().slice(0, 10);
      if (!window.performance || !performance.getEntriesByType || storeGet(KEY) === day) return;
      var su = storedUser(); if (!su || su.expired) return;
      var tries = 0, t = setInterval(function () {
        try {
          if (++tries > 240) { clearInterval(t); return; }
          if (!meNow) return;
          clearInterval(t);
          var ready = Math.round(performance.now());
          setTimeout(function () {
            try {
              if (!meNow || storeGet(KEY) === day) return;
              storeSet(KEY, day);
              var nav = performance.getEntriesByType("navigation")[0] || {}, fcp = (performance.getEntriesByType("paint").filter(function (p) { return p.name === "first-contentful-paint"; })[0] || {}).startTime;
              var js = performance.getEntriesByType("resource").filter(function (r) { return /\/app\/kikar\.[0-9a-f]+\.js/.test(r.name); })[0];
              var fo = performance.getEntriesByType("resource").filter(function (r) { return r.name.indexOf("fonts.googleapis.com/css2") > 0; })[0];
              var n = function (v) { return typeof v === "number" && v > 0 ? Math.round(v) : "-"; };
              var place = ["ready " + ready, "dcl " + n(nav.domContentLoadedEventEnd), "load " + n(nav.loadEventEnd), "fcp " + n(fcp),
                "js " + (js ? n(js.responseEnd - js.startTime) + "ms/" + Math.round((js.transferSize || 0) / 1024) + "KB" : "-"), "fonts " + (fo ? n(fo.responseEnd - fo.startTime) : "-"),
                navigator.serviceWorker && navigator.serviceWorker.controller ? "sw" : "nosw", (navigator.connection && navigator.connection.effectiveType) || "-"].join(" · ");
              sb.from("client_errors").insert({ message: "[info] speed", place: place.slice(0, 200) }).then(function () {}, function () {});
            } catch (e) {}
          }, 4000);
        } catch (e) { clearInterval(t); }
      }, 250);
    } catch (e) {}
  })();
  // a save, a read or a live connection the database refused or lost, kept for the bug helper (client_errors).
  // The same failure is written once a visit, at most 40 a visit; the error code (42501 = a rule refused it) stays in the text.
  var failSeen = {}, failCount = 0;
  function logFail(where, e) {
    try {
      if (!meNow || !e || /client_errors/.test(where)) return;
      var msg = ("[" + where + "] " + (e.code ? e.code + " " : "") + String(e.message || e)).slice(0, 500);
      if (failSeen[msg] || failCount >= 40) return;
      failSeen[msg] = 1; failCount++;
      sb.from("client_errors").insert({ message: msg, place: String(where).slice(0, 200) }).then(function () {}, function () {});
    } catch (x) {}
  }
  // the server's counts for "בית המדרש במבט" (update-32.sql): per member, all spaces, never any content or space name
  // "במה עסקת לאחרונה" (update-258): the caller's own last two weeks; only his rows, only places still open to him
  async function myRecent() { var r = await sb.rpc("my_recent"); if (r.error) { logFail("rpc my_recent", r.error); throw r.error; } return r.data; }
  async function glance() { var r = await sb.rpc("glance_stats"); if (r.error) { logFail("rpc glance_stats", r.error); throw r.error; } return r.data; }
  // the management's map of the network (update-32.sql): ties and counts only
  async function network() { var r = await sb.rpc("network_structure"); if (r.error) { logFail("rpc network_structure", r.error); throw r.error; } return r.data; }

  // texts from the Otzaria library: the server function (site/functions/sources) cuts them out and keeps them
  async function sources(body) {
    var r = await sb.functions.invoke("sources", { body: body });
    if (!r.error) return r.data;
    var res = r.error.context, j = {};
    try { j = res && res.json ? await res.json() : {}; } catch (e) {}
    var err = new Error(j.error || "הספרייה לא זמינה כרגע"); err.code = j.code;
    throw err;
  }

  // silent removal by the management (update-24.sql): what = "thread" or "space"; on = true removes, false brings back
  async function hide(what, key, on) {
    var r = await sb.rpc("admin_hide", { kind: what, target: what === "space" ? spaceDbId(key) : key, hide: on });
    if (r.error) { logFail("rpc admin_hide", r.error); throw r.error; }
    // every open page hears of it from the database itself (access_changes, update-163)
  }
  async function hidden() {
    var r = await sb.rpc("admin_hidden");
    if (r.error) throw r.error;
    return (r.data || []).map(function (x) {
      return { what: x.kind, id: x.kind === "space" ? (idToSlug[x.id] || x.id) : x.id, title: x.title || "", spaceName: x.space_name || "", spaceKind: x.space_kind,
        members: x.members || [], at: T(x.deleted_at), by: x.deleted_by };
    });
  }

  // a tab whose connection returned, or another tab that changed the shared queue
  window.addEventListener("online", function () { retryN = 0; clearTimeout(retryT); retryT = null; flushQueue(); });
  window.addEventListener("storage", function (e) { if (meNow && e.key === queueName()) announce(); });

  // every discussion this member may read, light (update-98.sql): for "מה זה מזכיר" and "נדודים"; read once, again after ten minutes
  var corpusAt = 0, corpusP = null;
  function corpus() {
    if (corpusP && Date.now() - corpusAt < 600000) return corpusP;
    corpusAt = Date.now();
    corpusP = one(sb.rpc("thread_corpus")).then(function (rows) {
      return rows.map(function (r) { return { id: r.id, spaceId: idToSlug[r.space_id] || r.space_id, title: r.title || "", tags: r.tags || [], refs: r.refs || [], body: r.body || "", ts: T(r.created_at), last: T(r.last_at), n: r.n || 0 }; });
    }, function (e) { corpusP = null; throw e; });
    return corpusP;
  }

  // ---------- the code lock: giving the code, turning it on and off, and the wipe (the sealing itself is above, by createClient) ----------
  // what is kept sealed: the sign-in, the queue of what was not sent, and the drafts and the assistant's talks (kikar's KEY:local:, its drafts'
  // shadow KEY:drafts-sync:). The offline copy is sealed where it is written (offWrite, archSync)
  var LOCK_KEYS = /^sb-.*-auth-token|^ladaat-outbox:|:local:|:drafts-sync:/;
  function lockIdleMin() { return lockConf ? Math.max(0, +lockConf.idle || 0) : 0; }
  // the rounds: as many as take about a second on this computer (Moshe: "שלא יהיה קשה לעקוף אותו"), never fewer than 600,000
  async function lockRounds() {
    var salt = crypto.getRandomValues(new Uint8Array(16)), t0 = performance.now();
    await lockDerive("0000", salt, 100000);
    var ms = Math.max(1, performance.now() - t0);
    return Math.max(600000, Math.min(6000000, Math.round(100000 * 1000 / ms / 10000) * 10000));
  }
  // the code given on the lock screen: { ok } · { wrong, left, wait } · { wait } while a wait is on. From the tenth wrong code on, each
  // rests the lock for an hour (Moshe 24.11.2026: no wipe and no sign-out; "שכחתי את הקוד" still wipes, on the member's own word)
  async function lockTry(code) {
    if (!lockConf) return { ok: true };
    var now = Date.now();
    if (lockConf.waitUntil && now < lockConf.waitUntil) return { wait: lockConf.waitUntil - now, left: Math.max(0, 10 - (lockConf.fails || 0)) };
    var key = await lockDerive(code, unb64(lockConf.salt), lockConf.iter), right = false;
    try { right = (await openWith(key, lockConf.check)) === LOCK_CHECK; } catch (e) { right = false; }
    if (!right) {
      lockConf.fails = (lockConf.fails || 0) + 1;
      lockConf.waitUntil = lockConf.fails >= 10 ? Date.now() + 3600000 : lockConf.fails >= 5 ? Date.now() + Math.min(15 * 60000, 30000 * Math.pow(2, lockConf.fails - 5)) : 0;
      lockSave();
      return { wrong: true, left: Math.max(0, 10 - lockConf.fails), wait: lockConf.waitUntil ? lockConf.waitUntil - Date.now() : 0 };
    }
    // everything kept sealed here is opened into memory at once, so the site reads it as before
    var cache = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), v = localStorage.getItem(k);
      if (v && v.indexOf(SEAL) === 0) { try { cache[k] = await openWith(key, v); } catch (e) {} }
    }
    vaultCache = cache; vaultKey = key; lockConf.fails = 0; lockConf.waitUntil = 0; lockSave();
    vaultWaiters.splice(0).forEach(function (f) { f(); });
    return { ok: true };
  }
  // turning the lock on, or a new code for it: what is kept here is sealed anew with the new key. idle: minutes without use that lock it again (0: never)
  // who: { name, initials, av, avp }, shown on the lock screen (kept plain: it is what the lock screen shows anyway)
  async function lockSet(code, idle, who) {
    if (!/^\d{4}$/.test(String(code))) throw new Error("the code is four digits");
    var plain = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (LOCK_KEYS.test(k) || Object.prototype.hasOwnProperty.call(vaultCache, k)) plain[k] = vGet(k); }
    var salt = crypto.getRandomValues(new Uint8Array(16)), iter = await lockRounds(), key = await lockDerive(code, salt, iter);
    var conf = { v: 1, salt: b64(salt), iter: iter, check: await sealWith(key, LOCK_CHECK), idle: idle == null ? (lockConf ? lockConf.idle : 15) : idle, fails: 0, waitUntil: 0, at: Date.now(), who: who || (lockConf && lockConf.who) || null };
    var sealed = {};
    for (var k2 in plain) if (plain[k2] != null) sealed[k2] = await sealWith(key, plain[k2]);
    lockConf = conf; vaultKey = key; vaultCache = {};
    for (var k3 in plain) if (plain[k3] != null) { vaultCache[k3] = plain[k3]; try { localStorage.setItem(k3, sealed[k3]); } catch (e) {} }
    lockSave();
    offDirty = true; offWrite(); archLast = 0;   // the offline copy sealed now; its archive at its next round
    return true;
  }
  // the lock's own minutes, changed while it is open
  function lockIdle(min) { if (!lockConf || !vaultKey) return; lockConf.idle = Math.max(0, +min || 0); lockSave(); }
  // turning it off (only while it is open): everything back to plain, and the offline copy written plain again
  function lockOff() {
    if (!lockConf || !vaultKey) return false;
    var keep = vaultCache; lockConf = null; vaultKey = null; vaultCache = {}; lockSave();
    for (var k in keep) { try { localStorage.setItem(k, keep[k]); } catch (e) {} }
    offDirty = true; offWrite(); archLast = 0;
    return true;
  }
  // a sign-out by hand: the lock goes with the member (whoever signs in here next turns it on for himself); what was sealed goes too
  function lockForget() {
    if (!lockConf) return;
    var gone = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k); if (v && v.indexOf(SEAL) === 0) gone.push(k); }
    gone.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    lockConf = null; vaultKey = null; vaultCache = {}; lockSave();
    vaultWaiters.splice(0).forEach(function (f) { f(); });
  }
  // the wipe ("שכחתי את הקוד"): everything this site keeps on this computer goes, and the member signs in anew
  async function lockWipe() {
    var gone = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k); if (LOCK_KEYS.test(k) || (v && v.indexOf(SEAL) === 0)) gone.push(k); }
    gone.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    lockConf = null; vaultKey = null; vaultCache = {}; lockSave();
    offClear(); memQueue = null;
    // the library's sign-in, still waiting for the code, is let go first (it finds nothing now); its sign-out waits for it, and never longer than three seconds
    vaultWaiters.splice(0).forEach(function (f) { f(); });
    try { await Promise.race([sb.auth.signOut({ scope: "local" }), new Promise(function (ok) { setTimeout(ok, 3000); })]); } catch (e) {}
  }
  // ---------- אופליין מלא (27.12.2026): the data of the "קובץ עדכון", and what was written in it (site/src/js/51-offline-full.js) ----------
  // spaces: the places the page shows this member ({id, kind, title}); inside them, only what the database's rules give. No email,
  // no key and no sign-in are put in it. Deleted messages are left out
  async function offlineExport(spaces, clean) {
    var me = meNow;
    if (!me || offlineNow || !(await signedIn(me))) throw new Error("offline");
    var ids = {}; spaces.forEach(function (s) { ids[spaceDbId(s.id)] = true; });
    var posts = await keysetAll(function () { return sb.from("posts").select("*"); }, ["created_at", "id"]);
    var threads = await keysetAll(function () { return sb.from("threads").select("*"); }, ["id"]);
    var reads = await keysetAll(function () { return sb.from("reads").select("*").eq("member_id", me); }, KEYS.reads);
    var profiles = await readProfiles(), users = {}, marks = {};
    profiles.forEach(function (p) { users[p.id] = p.name; });
    reads.forEach(function (r) { marks[r.key] = T(r.read_at); });
    if (meNow !== me) throw new Error("offline");
    return { v: 1, me: me, meName: users[me] || "", at: Date.now(), site: location.origin + location.pathname, users: users, reads: marks, local: {}, outbox: [],
      spaces: spaces.map(function (s) { return { id: spaceDbId(s.id), kind: s.kind, title: s.title }; }),
      threads: threads.filter(function (t) { return ids[t.space_id]; }).map(function (t) { return { id: t.id, space: t.space_id, title: t.title, ts: T(t.created_at), kind: t.kind === "article" || t.kind === "inspiration" ? t.kind : undefined, abstract: t.abstract ? clean ? clean(t.abstract) : t.abstract : undefined }; }),
      // "סיכומי סוגיות": the approved shelf only, by the database's own reading rule
      summaries: (await sb.from("beirur_library").select("thread_id, space_id, data, approved_at").eq("state", "approved").then(function (r) { return r.data || []; }))
        .filter(function (b) { return ids[b.space_id] && b.data; }).map(function (b) { return { thread: b.thread_id, space: b.space_id, data: b.data }; }),
      posts: posts.filter(function (p) { return ids[p.space_id] && !p.deleted; }).map(function (p) {
        return { id: p.id, space: p.space_id, thread: p.thread_id || null, author: p.author, ai: p.by_ai || undefined, text: clean ? clean(p.text || "") : p.text || "",
          ts: T(p.created_at), written: p.written_at ? T(p.written_at) : undefined, replyTo: p.reply_to || null, files: fileList(p.files) };
      }) };
  }
  function fileList(l) {
    var out = (l || []).filter(function (a) { return a && a.path; }).map(function (a) { return { name: a.name, type: a.type, size: a.size, path: a.path }; });
    return out.length ? out : undefined;
  }
  function toB64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1] || ""); }; r.onerror = no; r.readAsDataURL(blob); }); }
  // the attachments of those messages, newest first, for the second file ("קובץ קבצים"): up to 5MB each and 60MB together
  async function offlineFiles(data) {
    var files = {}, total = 0, left = 0, posts = data.posts.slice().sort(function (a, b) { return b.ts - a.ts; });
    for (var i = 0; i < posts.length; i++) {
      var list = posts[i].files || [];
      for (var j = 0; j < list.length; j++) {
        var a = list[j];
        if (files[a.path]) continue;
        if (a.size > 5e6 || total + (a.size || 0) > 60e6) { left++; continue; }
        try {
          var r = await fetch(await fileUrl("files:" + a.path));
          if (!r.ok) throw new Error("file " + r.status);
          var blob = await r.blob();
          if (blob.size > 5e6 || total + blob.size > 60e6) { left++; continue; }
          total += blob.size; files[a.path] = { type: a.type || blob.type, b64: await toB64(blob) };
        } catch (e) { left++; }
      }
    }
    return { v: 1, me: data.me, at: data.at, files: files, left: left };
  }
  // the files written with a message go up first, exactly as from the site's writing box (up to 3, 5MB each, the site's kinds only)
  async function offlineUpload(o) {
    var out = [], list = (o.files || []).slice(0, 3);
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!EXT[a.type]) throw new Error("kind");
      var bytes = Uint8Array.from(atob(a.b64), function (c) { return c.charCodeAt(0); });
      if (bytes.length > 5e6) throw new Error("big");
      out.push({ name: String(a.name).slice(0, 200), type: a.type, size: bytes.length, path: await uploadFile(o.space, new Blob([bytes], { type: a.type }), a.type) });
    }
    return out;
  }
  async function offlineHave(table, ids) {
    var have = {};
    for (var i = 0; i < ids.length; i += 100) (await one(sb.from(table).select("id").in("id", ids.slice(i, i + 100)))).forEach(function (r) { have[r.id] = true; });
    return have;
  }
  // what waits in the file goes through the site's own save queue, as the signed-in member. Every message has its fixed id from the
  // moment it was written: one the database already holds is not sent again, and a plain reply is an insert, never written over
  // what the member's own browser keeps for reading with no network, as one object, for the file
  async function offlineData() {
    var tables = {}; TABLES.forEach(function (t) { if (raw[t]) tables[t] = Array.from(raw[t].values()); });
    var arch = await archRead(meNow).catch(function () { return null; });
    return { v: 1, me: String(meNow), at: Date.now(), tables: tables, tally: pollTally, unread: unreadNow, v44: hasV44, arch: arch };
  }
  // what was written in the file joins this browser's own waiting list, and goes out the usual way (same rows, same ids: never twice)
  async function offlinePush(file) {
    if (!file || file.me !== meNow) throw new Error("other-member");
    if (offlineNow || !(await signedIn(meNow))) throw new Error("offline");
    await offlinePutFiles(file.files);
    var list = queue(), have = {}, mine = {};
    list.forEach(function (e) { have[e.k] = 1; });
    (file.queue || []).forEach(function (e) { mine[e.k] = 1; if (!have[e.k]) { e.state = "wait"; e.why = ""; list.push(e); applyToRaw(e); } });
    queueWrite(list); await flushQueue();
    var left = queue().filter(function (e) { return mine[e.k]; });
    return { left: left, sent: (file.queue || []).filter(function (e) { return e.table === "posts"; }).length - left.filter(function (e) { return e.table === "posts"; }).length };
  }
  async function offlinePutFiles(files) {
    for (var path in files || {}) {
      var f = files[path]; if (!f.up) continue;
      var bytes = Uint8Array.from(atob(f.b64), function (c) { return c.charCodeAt(0); });
      try { await put("files", path, new Blob([bytes], { type: f.type }), f.type); } catch (e) { if (!/exist|duplicate/i.test(String(e && e.message))) throw e; }
      delete f.up;
    }
  }
  async function fileSync(step) {
    step = step || function () {};
    var was = FILE.queue.slice();
    FILE.online = true;
    try {
      setOffline(false);
      if (!(await signedIn(meNow))) throw new Error("signin");
      step(1); await offlinePutFiles(FILE.files);
      await load(meNow);
      queueWrite(queue()); await flushQueue();
      step(2); needFull = true; await load(meNow);
      return { copy: await offlineData(), left: queue(), was: was };
    } finally { FILE.online = false; }
  }
  // the page draws again from what was just brought, with no need to open the file anew
  function fileRedraw() { needFull = true; wholeBuild = true; if (onLive) onLive(true); }
  async function offlineSend(file) {
    var me = meNow;
    if (!file || file.me !== me) throw new Error("other-member");
    if (offlineNow || !(await signedIn(me))) throw new Error("offline");
    var box = (file.outbox || []).filter(function (o) { return o && o.id && o.space && typeof o.text === "string"; }).sort(function (a, b) { return a.ts - b.ts; });
    var ids = box.map(function (o) { return o.id; }), had = await offlineHave("posts", ids);
    var haveT = await offlineHave("threads", box.filter(function (o) { return o.title && o.thread; }).map(function (o) { return o.thread; }));
    for (var n = 0; n < box.length; n++) {
      var o = box[n], files = [];
      if (had[o.id]) continue;
      // a file that did not go up leaves its message waiting in the file, whole
      if (o.files && o.files.length) try { files = await offlineUpload(o); } catch (e) { logFail("offline upload", e); continue; }
      var fresh = o.title && o.thread && !haveT[o.thread];
      if (fresh) enqueue("threads|" + o.thread, "threads", o.thread, { id: o.thread, space_id: o.space, kind: "thread", title: String(o.title).slice(0, 150), author: me, tags: [], created_at: ISO(o.ts) }, "upsert");
      enqueue("posts|" + o.id, "posts", o.id, { id: o.id, space_id: o.space, thread_id: o.thread || null, author: me, by_ai: false, text: o.text, reply_to: o.replyTo || null, files: files, created_at: ISO(o.ts) }, fresh ? "upsert" : "insertOnly");
    }
    // "לא נקרא": what was read in the file, only forward
    var now = {};
    (await keysetAll(function () { return sb.from("reads").select("*").eq("member_id", me); }, KEYS.reads)).forEach(function (r) { now[r.key] = T(r.read_at); });
    Object.keys(file.local || {}).forEach(function (k) {
      var ms = +file.local[k];
      if (/^[ts]:/.test(k) && ms > (now[k] || 0)) enqueue("reads|" + me + "|" + k, "reads", me + "|" + k, { member_id: me, key: k, read_at: ISO(Math.min(ms, Date.now())) }, "upsert");
    });
    announce();
    await flushQueue();
    var there = await offlineHave("posts", ids), left = box.filter(function (o) { return !there[o.id]; });
    if (onLive) onLive(true);
    var fresh = box.filter(function (o) { return there[o.id] && !had[o.id]; });
    return { sent: fresh.length, sentIds: fresh.map(function (o) { return o.id; }), left: left };
  }

  window.LADAAT_DB = { fileSync: fileSync, fileRedraw: fileRedraw, offlineData: offlineData, offlinePush: offlinePush, offlineFiles: offlineFiles, offlineExport: offlineExport, offlineSend: offlineSend, corpus: corpus, client: sb, load: load, build: build, sync: sync, busy: function () { return !!syncing || !!flushing; }, remember: remember, session: session, threadViewed: threadViewed, loadChanged: function () { return lastLoadChanged; }, recentDays: RECENT_DAYS, loadGen: function () { return loadGen; }, loadThread: loadThread, threadLoaded: function (id) { return Promise.resolve(pending["thread " + id]); }, threadFailed: function (id) { return !!threadFailed[id]; }, loadOlderChat: loadOlderChat, loadPost: loadPost, loadChatUntil: loadChatUntil, loadOlderThreads: loadOlderThreads, loadTopicThreads: loadTopicThreads, saveState: saveState, write: write, current: current, searchPosts: searchPosts, unreadCounts: unreadCounts, beforeJoinThreads: beforeJoinThreads, serverSearch: SERVER_SEARCH, rows: directRows, retrySaves: retrySaves, dropRefused: dropRefused, dropSave: dropSave, lastChanges: function () { return lastChanges; }, sendState: sendState, linkSignIn: linkSignIn, offline: function () { return offlineNow; }, offlineCopy: offlineCopy, offlineMode: offlineMode, shotKeep: shotKeep, shotsRetry: shotsRetry, shotDrop: shotDrop, onOffline: null, onReturned: null, memberDecision: memberDecision, onSaveState: null,
    draftsPull: draftsPull, draftsPush: draftsPush,
    // the code lock (Moshe 24.11.2026): lockOn (turned on in this browser), lockOpen (the code was given), lockTry, lockSet, lockOff,
    // lockIdle, lockIdleMin, lockWipe; vGet/vSet: this browser's storage through the lock, for the page's own drafts
    lockOn: function () { return !!lockConf; }, lockOpen: vaultOpen, lockTry: lockTry, lockSet: lockSet, lockOff: lockOff, lockIdle: lockIdle, lockIdleMin: lockIdleMin,
    lockWipe: lockWipe, lockWho: function () { return lockConf && lockConf.who || null; }, lockLeft: function () { return lockConf ? { left: Math.max(0, 10 - (lockConf.fails || 0)), wait: Math.max(0, (lockConf.waitUntil || 0) - Date.now()) } : null }, vGet: vGet, vSet: vSet,
    signIn: signIn, signUp: signUp, signOut: signOut, resetPassword: resetPassword, loginEmails: loginEmails, setLoginEmail: setLoginEmail, dropLoginEmail: dropLoginEmail, changePassword: changePassword, loadBlocks: loadBlocks, setBlock: setBlock, loadFavs: loadFavs, setFav: setFav, setFavNotifyAll: setFavNotifyAll, loadGifts: loadGifts, markGiftSeen: markGiftSeen, isRecovery: function () { return RECOVERY; }, resendConfirm: resendConfirm, applicationStatus: applicationStatus, apply: apply, live: live, onError: null, onPresence: null, onTyping: null,
    // a private chat's note goes only on that chat's own channel (update-162); the shared channel reaches every member online, so from it
    // "מקליד…" is never sent from a married place (update-59.sql)
    sendTyping: function (spaceKey) {
      var id = String(spaceDbId(spaceKey)), sr = raw && raw.spaces && raw.spaces.get(id);
      if (!sr || !meNow || !channel) return;
      if (privateChat(id)) { var c = typingJoin(id); if (c) try { c.send({ type: "broadcast", event: "typing", payload: { from: meNow } }); } catch (e) {} return; }
      if (sr.married_only) return;
      try { channel.send({ type: "broadcast", event: "typing", payload: { from: meNow, space: id } }); } catch (e) {}
    },
    applicationMarital: applicationMarital, moveToCircle: moveToCircle, uploadFile: uploadFile, uploadPhoto: uploadPhoto, uploadBugShot: uploadBugShot, fileUrl: fileUrl, fileUrlNow: fileUrlNow, voiceTexts: voiceTexts, fileDownloadUrl: fileDownloadUrl, ai: ai, sendNotice: sendNotice, pollVote: pollVote, setEventSheet: setEventSheet, deleteOwnThread: deleteOwnThread, deleteOwnPost: deleteOwnPost, deleteOwnSpace: deleteOwnSpace, circleRemove: circleRemove, marriedPeers: marriedPeers, topicAddress: topicAddress, maritalList: maritalList, maritalSet: maritalSet, sources: sources, logError: logError, hide: hide, hidden: hidden, glance: glance, myRecent: myRecent, network: network, logFail: logFail };
})();
