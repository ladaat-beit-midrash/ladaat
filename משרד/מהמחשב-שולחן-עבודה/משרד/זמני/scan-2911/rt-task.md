# Core review, this week's domain: REALTIME (Supabase Realtime, free plan: 200 concurrent connections, message quotas). Site 'ladaat', a Hebrew forum, today ~20 members, planning for 500+.
Below is the realtime part of site/db.js (one private channel 'ladaat' per open page carrying postgres_changes on many tables + presence + a typing broadcast; private per-chat typing channels; parking hidden pages after 3 minutes; polling fallback).
Questions: (1) what breaks first at 500 members (connections, postgres_changes RLS checks per subscriber, message rate, presence sync storms)? (2) real bugs in this code (races between old/new channel, timers not cleared, leaks)? (3) privacy: can any member receive another's private or married-only data through this path? Give a numbered list, each with the exact function and a concrete fix. Be skeptical; say when unsure. At most 10 items.
```js
  var OPTIONAL_TABLES = defSet(function (d) { return d.optional; }), DELETABLE = defSet(function (d) { return d.deletable; }), LIVE_TABLES = defNames(function (d) { return d.live; });
  var DELTA_TABLES = { posts: 1, threads: 1, reactions: 1, notifications: 1 };
  // long and reads nothing. The light read needs update-58 and recentDays; without them the usual read stays. config.js livePollFastSeconds.
  // Load: a member with a blocked connection and a chat in front asks 7 small queries every 5 seconds; nobody else does more than before.
  var POLL_FAST = (cfg.livePollFastSeconds != null ? Math.max(0, +cfg.livePollFastSeconds) : 5) * 1000, lightBeats = 0;
  function inFront() { try { return !document.hidden && !!(window.LADAAT_DB.inFront && window.LADAAT_DB.inFront()); } catch (e) { return false; } }
  function pollBeat() {
    clearTimeout(pollT);
    if (!polling() || !POLL_MS) return;
    var fast = POLL_FAST && RECENT_DAYS && syncPoint && inFront();
    // when the live connection was refused because the plan's places are full (rtFull), the light beat is every 10 seconds, not 5:
    // then it is the many, not one member behind a filter, who read by the beat
    var gap = document.hidden ? POLL_MS * 2 : fast ? POLL_FAST * (rtFull ? 2 : 1) : POLL_MS;
    pollT = setTimeout(function () {
      if (!polling() || !onLive || !meNow) return;
      if (!document.hidden) {
        if (fast && inFront() && ++lightBeats % 6) pollLight().catch(function () { onLive(true); });
        else { lightBeats = 0; onLive(true); }
      }
      pollBeat();
    }, gap * (0.8 + Math.random() * 0.4));
  }
  // The live connection can drop messages without saying so: the free plan sends at most 100 a second, and at 200 members writing once a
  // second a quarter were lost on staging. So, with the connection up, a page in front also reads what changed once a minute (light,
  // in place), and anything the connection dropped arrives within that minute. config.js liveNetSeconds; 0 turns it off.
  // With many online the minute grows (one more minute for every 50 present, up to 4), so the site's reads and its traffic (5GB a month on
  // the free plan) do not grow with every member who joins; a dropped message still arrives within those minutes.
  var NET_MS = (cfg.liveNetSeconds != null ? Math.max(0, +cfg.liveNetSeconds) : 60) * 1000, netT = null, onlineNow = 0;
  function netBeat() {
    clearTimeout(netT);
    if (!NET_MS || !RECENT_DAYS) return;
    netT = setTimeout(function () {
      if (meNow && raw && syncPoint && !liveDown && !document.hidden && !loading) pollLight().catch(function () {});
      netBeat();
    }, NET_MS * Math.min(4, Math.max(1, onlineNow / 50)) * (0.8 + Math.random() * 0.4));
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
  async function pollLight() {
    var from = syncPoint;
    if (!from || !raw) return onLive(true);
    if ((await one(sb.from("access_changes").select("id").gt("at", from).limit(1))).length) { needFull = true; dropHeld = true; return onLive(true); }
    var big = Object.keys(DELTA_TABLES), any = false;
    var changed = await Promise.all(big.map(function (t) {
      return keysetAll(function () { return sb.from(t).select("*").gt("updated_at", from); }, ["updated_at"].concat(KEYS[t]));
    }));
    var gone = await keysetAll(function () { return sb.from("deleted_rows").select("*").gt("at", from); }, ["at", "id"]);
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
    pollBeat();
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
    LIVE_TABLES.filter(function (table) { return !OPTIONAL_TABLES[table] || hasV28; }).forEach(function (table) {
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
        var hot = table === "posts" || table === "reactions", here = hot || table === "notifications";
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
      var hot = g.tbl === "posts" || g.tbl === "reactions", here = hot || g.tbl === "notifications";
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
      if (status === "SUBSCRIBED") { if (storeGet(BLOCKED_KEY)) storeSet(BLOCKED_KEY, null); mineUp = true; mineFails = 0; netBeat(); clearTimeout(healT); clearTimeout(pollT); if (liveDown) poke(true); liveDown = false; rtFull = false; healTries = 0; everLive = true; failsInRow = 0; outageEnd(); tracked = false; if (!document.hidden) setPresent(true); }
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (!meNow) return;
        // the channel's list of who is here is stale once it fell: the heartbeat's list stands alone until it is back
        chanIds = []; presenceOut();
        liveDown = true; outageBegin(status, err);
        if (err && FULL_RE.test(String(err.message || err))) {
          rtFull = true; if (outage) outage.why = ("full · " + String(err.message || err)).slice(0, 80);
          if (failsInRow < POLL_AFTER) { failsInRow = POLL_AFTER; startPolling(); }
        }
        // a connection that never came up: reading by the beat from its second failure (a filtered line fails at once, every time), or at once
        // in a browser whose network blocked it before (BLOCKED_KEY); it stops by itself the moment the connection does come up
        if (!everLive && failsInRow < POLL_AFTER && (failsInRow >= 1 || blockedBefore())) { failsInRow = POLL_AFTER; startPolling(); }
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
```
