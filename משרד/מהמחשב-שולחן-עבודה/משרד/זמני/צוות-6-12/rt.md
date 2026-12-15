Core review, realtime, with 500+ members online in mind. The excerpt below is the realtime layer of site/db.js (supabase-js v2 in the browser): one private channel per member listening to postgres_changes on several tables, deleted_rows, access_changes, presence, and per-chat typing channels.
Find REAL scale or correctness problems only: fan-out cost (every member gets every change of every table? RLS on postgres_changes is checked per subscriber per row on the server), reconnect storms (all clients reconnecting at once with no jitter), duplicated subscriptions/listeners after reconnect, channels never removed, presence payload size, events lost during reconnect with no catch-up, privacy (a change row reaching a member who must not see it). For each: line (relative to the excerpt's first line number given), what happens at 500 members, a concrete fix. Max 8, most severe first.

EXCERPT site/db.js lines 1995-2260:
1995:     }, NET_MS * Math.min(4, Math.max(1, onlineNow / 50)) * (0.8 + Math.random() * 0.4));
1996:   }
1997:   // The free plan holds 200 live connections at once. A page left in the background gives its place back: after 3 minutes hidden the channel
1998:   // is closed, and coming back to the page opens it again and reads what changed meanwhile (as any return after 2 minutes already did).
1999:   // Nothing is lost: the page draws nothing while hidden. config.js liveParkMinutes; 0 = never.
2000:   var PARK_MS = (cfg.liveParkMinutes != null ? Math.max(0, +cfg.liveParkMinutes) : 3) * 60000, parkT = null, parked = false;
2001:   function park() {
2002:     if (!document.hidden || !channel || liveDown || !meNow) return;
2003:     var c = channel; channel = null; parked = true; tracked = false;   // the old channel's closing is ignored (mine !== channel)
2004:     clearTimeout(netT); clearTimeout(trackT);
2005:     try { sb.removeChannel(c); } catch (e) {}
2006:   }
2007:   function unpark() {
2008:     if (!parked) return false;
2009:     parked = false;
2010:     if (onLive && meNow) { live(onLive); onLive(true); }
2011:     return true;
2012:   }
2013:   // a refusal because the project's live places (or its message rate) are full: no point retrying soon, so the page reads by the beat at
2014:   // once and tries the connection again every few minutes
2015:   var rtFull = false, FULL_RE = /too.?many|limit.?reached|rate.?limit|max.?concurrent|capacity/i;
2016:   // the light read: what changed since the page's sync point, into raw and into the state in place (current), and drawn
2017:   async function pollLight() {
2018:     var from = syncPoint;
2019:     if (!from || !raw) return onLive(true);
2020:     if ((await one(sb.from("access_changes").select("id").gt("at", from).limit(1))).length) { needFull = true; dropHeld = true; return onLive(true); }
2021:     var big = Object.keys(DELTA_TABLES), any = false;
2022:     var changed = await Promise.all(big.map(function (t) {
2023:       return keysetAll(function () { return sb.from(t).select("*").gt("updated_at", from); }, ["updated_at"].concat(KEYS[t]));
2024:     }));
2025:     var gone = await keysetAll(function () { return sb.from("deleted_rows").select("*").gt("at", from); }, ["at", "id"]);
2026:     big.forEach(function (t, i) {
2027:       changed[i].forEach(function (row) { if (patch(t, row)) { any = true; noteChange(t, keyOf(t, row)); } });
2028:       noteSync(changed[i]);
2029:     });
2030:     var byTable = {};
2031:     gone.forEach(function (g) {
2032:       if (g.tbl === "tag_access" && g.to_member === meNow) { needFull = true; dropHeld = true; }
2033:       if (raw[g.tbl]) (byTable[g.tbl] = byTable[g.tbl] || {})[g.h] = true;
2034:     });
2035:     if (needFull) return onLive(true);
2036:     if (gone.length && (await dropGone(byTable, function (t, k) { noteChange(t, k); }))) any = true;
2037:     noteSync(gone);
2038:     if (any && onLive) onLive(false);
2039:   }
2040:   // the browser in a few words (its name and version, and the system), so the log can tell whether one kind of setup is cut off
2041:   function browserBrief() {
2042:     // Edge and Opera also say "Chrome", and Chrome also says "Safari": the more particular names are looked for first
2043:     var ua = (typeof navigator !== "undefined" && navigator.userAgent) || "", name = "unknown";
2044:     [["Edg", "Edge"], ["OPR", "Opera"], ["Firefox", "Firefox"], ["Chrome", "Chrome"], ["Version", "Safari"]].some(function (x) {
2045:       var v = new RegExp(x[0] + "/(\\d+)").exec(ua); if (v) name = x[1] + " " + v[1]; return !!v;
2046:     });
2047:     return name + (/Windows/.test(ua) ? " / Windows" : /Mac OS/.test(ua) ? " / Mac" : /Android/.test(ua) ? " / Android" : /Linux/.test(ua) ? " / Linux" : "");
2048:   }
2049:   // a network that never lets the connection through (a filter) is the same news every visit: written at most once a day from this browser
2050:   function noteOncePerDay(kind) {
2051:     var key = "ladaat-rt-note", day = new Date().toISOString().slice(0, 10) + " " + kind;
2052:     if (storeGet(key) === day) return false;
2053:     storeSet(key, day); return true;
2054:   }
2055:   // A network that blocks the live connection altogether (close 1006, never live: a filter on the member's line) stays so from visit to
2056:   // visit. client_errors, 13-22.11.2026: three members, every visit, "never live · close 1006 · transport failure". Each visit tried the
2057:   // connection four times first, with growing pauses, and only then read by the beat: for about a minute nothing new arrived at all. Now
2058:   // the browser remembers it (BLOCKED_KEY, for two weeks, cleared the moment the connection does come up), and the next visit reads by the
2059:   // beat from the first failure (a first visit from the second), while the connection is still tried now and then as before. The note in client_errors is once a week
2060:   // for such a browser, not every day: it says nothing new
2061:   var BLOCKED_KEY = "ladaat-rt-blocked", BLOCKED_DAYS = 14;
2062:   function blockedBefore() { var at = +storeGet(BLOCKED_KEY) || 0; return at && Date.now() - at < BLOCKED_DAYS * 864e5; }
2063:   function startPolling() {
2064:     pollBeat();
2065:     if (!everLive) { var known = blockedBefore(), wk = String(Math.floor(Date.now() / (7 * 864e5))); storeSet(BLOCKED_KEY, String(Date.now())); if (known && storeGet(BLOCKED_KEY + "-note") === wk) return; storeSet(BLOCKED_KEY + "-note", wk); }
2066:     if (outageLogs >= 5 || !meNow) return;
2067:     if (!everLive && !noteOncePerDay("never live")) return;
2068:     outageLogs++;
2069:     // "never live": this page never had the connection at all, as when the network blocks it; "dropped": it worked and then fell
2070:     sb.from("client_errors").insert({ message: "[live connection] reading every " + Math.round(POLL_MS / 1000) + "s instead",
2071:       place: ((everLive ? "dropped" : "never live") + " · " + browserBrief() + (outage && outage.code ? " · close " + outage.code : "")).slice(0, 200) }).then(function () {}, function () {});
2072:   }
2073:   // who is on the site: present while the page is in front, and until a minute after it went to the background. The server closes the whole
2074:   // channel, with every live update on it, for more than 5 presence calls in 30 seconds, so switching windows quickly never reaches it.
2075:   var tracked = false, trackT = null, lastTrack = 0, TRACK_GAP = 7000, AWAY_AFTER = 60000;
2076:   function setPresent(on) {
2077:     clearTimeout(trackT);
2078:     if (!channel || on === tracked) return;
2079:     var wait = lastTrack + TRACK_GAP - Date.now();
2080:     if (wait > 0) { trackT = setTimeout(function () { setPresent(on); }, wait); return; }
2081:     lastTrack = Date.now(); tracked = on;
2082:     try { if (on) channel.track({ at: Date.now() }); else channel.untrack(); } catch (e) {}
2083:   }
2084:   // The heartbeat (update-106, Moshe 13.11.2026): presence on the live channel alone left out every member whose page reads by the beat
2085:   // (the connection blocked or full), and they in turn saw no one. So a page in front also says "I am here" every two minutes
2086:   // (presence_beat: the server's clock, one row per member), and gets back who said so in the last 150 seconds. The dot shows whoever
2087:   // either list has. A page in the background stops beating, so a member who left disappears within about two and a half minutes.
2088:   // Before update-106 runs, the first call fails and the page stops trying (the channel alone, as before).
2089:   var BEAT_MS = 120000, beatT = null, beatAt = 0, beatOff = false, beatIds = [], chanIds = [];
2090:   function presenceOut() {
2091:     var all = {}; chanIds.concat(beatIds).forEach(function (i) { all[String(i)] = true; });
2092:     try { if (window.LADAAT_DB.onPresence) window.LADAAT_DB.onPresence(Object.keys(all)); } catch (e) {}
2093:   }
2094:   function beat() {
2095:     clearTimeout(beatT);
2096:     if (beatOff || !meNow) return;
2097:     beatT = setTimeout(beat, BEAT_MS * (0.9 + Math.random() * 0.2));
2098:     if (document.hidden) return;
2099:     beatAt = Date.now();
2100:     sb.rpc("presence_beat").then(function (r) {
2101:       if (r.error) { if (/presence_beat|PGRST202|42883|schema cache/i.test(String(r.error.code) + " " + r.error.message)) { beatOff = true; clearTimeout(beatT); } return; }
2102:       beatIds = (r.data || []).map(function (x) { return String(x && typeof x === "object" ? x.presence_beat || x.member_id : x); });
2103:       presenceOut();
2104:     }, function () {});
2105:   }
2106:   // one row in client_errors per real outage, written when it ends: how long it lasted, how much of that the page was in front, and why it fell.
2107:   // A page that slept in the background and woke up is not an outage. At most 5 a visit (the database also keeps a limit of 20 an hour per member).
2108:   var outage = null, outageLogs = 0, stillT = null, OUTAGE_FRONT = 20000, OUTAGE_TRIES = 10;
2109:   function outageWrite(o, ended) {
2110:     var now = Date.now(), total = now - o.from, hidden = o.hidden + (o.hiddenAt ? now - o.hiddenAt : 0), front = total - hidden;
2111:     if ((front < OUTAGE_FRONT && o.tries < OUTAGE_TRIES) || outageLogs >= 5 || !meNow) return;
2112:     // a page whose connection never came up at all already said so once ("reading every …s instead", startPolling): no "still down" rows
2113:     if (!ended && !everLive) return;
2114:     outageLogs++;
2115:     var place = (ended ? "" : "still down · ") + Math.round(total / 1000) + "s, in front " + Math.round(front / 1000) + "s · tries " + o.tries + (o.code ? " · close " + o.code : "") + (o.offline ? " · browser offline" : "") + (everLive ? "" : " · never live") + (o.why ? " · " + o.why : "");
2116:     sb.from("client_errors").insert({ message: "[live connection] " + o.status, place: place.slice(0, 200) }).then(function () {}, function () {});
2117:   }
2118:   function outageBegin(status, err) {
2119:     if (!outage) {
2120:       outage = { from: Date.now(), status: status, why: "", code: "", tries: 0, hidden: 0, hiddenAt: document.hidden ? Date.now() : 0, offline: typeof navigator !== "undefined" && navigator.onLine === false };
2121:       clearTimeout(stillT);
2122:       stillT = setTimeout(function () { if (outage) outageWrite(outage, false); }, 5 * 60 * 1000);   // a page closed before it recovered would otherwise tell nothing
2123:     }
2124:     if (err && err.message) outage.why = String(err.message).slice(0, 80);
2125:   }
2126:   function outageEnd() { if (!outage) return; var o = outage; outage = null; clearTimeout(stillT); outageWrite(o, true); }
2127:   // the socket's own reason, and how many times it fell; if a future library moves this hook, the row just says less
2128:   var socketHooks = sb.realtime && sb.realtime.socketAdapter;
2129:   if (socketHooks && socketHooks.onClose) socketHooks.onClose(function (e) { if (outage) { outage.tries++; if (e && e.code) outage.code = e.code; } });
2130:   function live(onChange) {
2131:     if (channel) sb.removeChannel(channel);
2132:     onLive = onChange; parked = false;
2133:     var t, full = false;
2134:     // a short pause gathers a burst of rows into one redraw, but a message in a chat is shown almost at once
2135:     // inPlace: the change was listed for current() (phase 2b step 2); any other change makes the next state a whole build
2136:     var poke = function (all, fast, inPlace) { if (!all && !inPlace) wholeBuild = true; if (all) full = true; clearTimeout(t); t = setTimeout(function () { var f = full; full = false; onChange(f); }, fast ? 40 : 160); };
2137:     // what this member may see has changed: only a full read can take away what is no longer theirs (a reconnect may read just the changes)
2138:     var fullRead = function () { needFull = true; dropHeld = true; poke(true); };
2139:     // who is on the site now: the same connection also carries presence, one small note per open page (nothing is stored)
2140:     // a private channel: only signed-in members may listen or send on it (update-80, rules on realtime.messages)
2141:     var mine = channel = sb.channel("ladaat", { config: { private: true, presence: { key: String(meNow) } } }), mineUp = false, mineFails = 0;
2142:     channel.on("presence", { event: "sync" }, function () {
2143:       if (mine !== channel) return;
2144:       try { onlineNow = Object.keys(mine.presenceState()).length; } catch (e) {}
2145:       try { chanIds = Object.keys(mine.presenceState()); } catch (e) {}
2146:       presenceOut();
2147:     });
2148:     beat();
2149:     LIVE_TABLES.filter(function (table) { return !OPTIONAL_TABLES[table] || hasV28; }).forEach(function (table) {
2150:       channel.on("postgres_changes", { event: "*", schema: "public", table: table }, function (m) {
2151:         var row = m.new && Object.keys(m.new).length ? m.new : null, old = m.old || {};
2152:         if (table === "reads") {
2153:           if (m.eventType === "DELETE" || !row) return;
2154:           try { if (!patch(table, row)) return; } catch (e) { return; }
2155:           if (row.member_id === meNow) return;   // my own note coming back: nothing to redraw
2156:           return poke(false);
2157:         }
2158:         if (table === "space_members" && ((row && row.member_id === meNow) || old.member_id === meNow)) return fullRead();
2159:         // space_members is not live (update-59.sql): an invitation to me, or a message in a place this page does not know yet, reads everything again
2160:         if (table === "notifications" && row && row.to_member === meNow && row.kind === "invite" && m.eventType === "INSERT") return fullRead();
2161:         if (table === "posts" && row && row.space_id && raw && raw.spaces && !raw.spaces.get(String(row.space_id))) return fullRead();
2162:         // a tag opened or closed to me changes which discussions I am allowed to see: read everything again
2163:         if (table === "tag_access" && ((row && row.member_id === meNow) || old.member_id === meNow)) return fullRead();
2164:         if (table === "categories" && (m.eventType !== "UPDATE" || (row && "restricted" in row))) { var cc = true; try { cc = m.eventType === "DELETE" ? unpatch(table, old) : row ? patch(table, row) : false; } catch (e) {} return cc ? fullRead() : undefined; }
2165:         if (table === "profiles" && row && row.id === meNow && row.is_admin !== undefined && raw && raw.profiles.get(String(meNow)) && raw.profiles.get(String(meNow)).is_admin !== row.is_admin) return fullRead();
2166:         var changed;
2167:         try { changed = m.eventType === "DELETE" ? unpatch(table, old) : row ? patch(table, row) : false; } catch (e) { return fullRead(); }
2168:         var hot = table === "posts" || table === "reactions", here = hot || table === "notifications";
2169:         if (changed && here) noteChange(table, keyOf(table, row || old));
2170:         if (changed) poke(false, hot, here);
2171:       });
2172:     });
2173:     // A deletion arrives as a new entry in the list of deletions (update-58.sql), which passes the same reading rules as the row itself:
2174:     // the live connection no longer sends a deleted row's key, which went to every member past the rules. Before update-58 there is no
2175:     // such table, and listening to it would fail the whole connection, so the page listens only when its rows show the update is there.
2176:     if (hasDeletedList()) channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "deleted_rows" }, function (m) {
2177:       var g = (m && m.new) || {};
2178:       // my invitation to a closed tag was taken back: what I may see changed
2179:       if (g.tbl === "tag_access" && g.to_member === meNow) return fullRead();
2180:       if (!g.tbl || !g.h || !raw || !raw[g.tbl]) return;
2181:       var list = {}; list[g.tbl] = {}; list[g.tbl][g.h] = true;
2182:       var hot = g.tbl === "posts" || g.tbl === "reactions", here = hot || g.tbl === "notifications";
2183:       dropGone(list, function (t, k) { noteChange(t, k); }).then(function (n) { if (n) poke(false, hot, here); }, function () {});
2184:     });
2185:     // what this member may see changed (update-163): the management removed or brought back an item, or a tag, a group, the married mark
2186:     // changed. Everything is read again, and the database's rules decide what is left. The rows come only from the database's own
2187:     // triggers (note_access_change), so no member can set off the whole site's reading; it used to be a broadcast any member could send.
2188:     // At most once in 15 seconds, and each page waits a random moment first, so a whole site does not read everything in the same second.
2189:     var hideAt = 0, hideLater = null;
2190:     channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "access_changes" }, function (m) {
2191:       var a = (m && m.new) || {};
2192:       if (mine !== channel || (a.member_id && a.member_id !== meNow) || hideLater) return;
2193:       hideLater = setTimeout(function () { hideLater = null; if (mine !== channel) return; hideAt = Date.now(); fullRead(); },
2194:         Math.max(0, hideAt + 15000 - Date.now()) + Math.random() * 5000);
2195:     });
2196:     // "מקליד…" in the beit midrash chat, open to all: a small note on the same connection (nothing is stored); the page checks the sender.
2197:     // A private chat's note comes only on that chat's own channel (typingJoin), so one that claims a private chat here is ignored.
2198:     channel.on("broadcast", { event: "typing" }, function (m) {
2199:       var p = m && m.payload;
2200:       if (p && p.from && p.from !== meNow && p.space && !privateChat(p.space) && window.LADAAT_DB.onTyping) try { window.LADAAT_DB.onTyping(p.from, idToSlug[p.space] || p.space); } catch (e) {}
2201:     });
2202:     channel.subscribe(function (status, err) {
2203:       if (mine !== channel) return;   // an old connection closing after a new one was opened
2204:       if (status === "SUBSCRIBED") { if (storeGet(BLOCKED_KEY)) storeSet(BLOCKED_KEY, null); mineUp = true; mineFails = 0; netBeat(); clearTimeout(healT); clearTimeout(pollT); if (liveDown) poke(true); liveDown = false; rtFull = false; healTries = 0; everLive = true; failsInRow = 0; outageEnd(); tracked = false; if (!document.hidden) setPresent(true); }
2205:       else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
2206:         if (!meNow) return;
2207:         // the channel's list of who is here is stale once it fell: the heartbeat's list stands alone until it is back
2208:         chanIds = []; presenceOut();
2209:         liveDown = true; outageBegin(status, err);
2210:         if (err && FULL_RE.test(String(err.message || err))) {
2211:           rtFull = true; if (outage) outage.why = ("full · " + String(err.message || err)).slice(0, 80);
2212:           if (failsInRow < POLL_AFTER) { failsInRow = POLL_AFTER; startPolling(); }
2213:         }
2214:         // a connection that never came up: reading by the beat from its second failure (a filtered line fails at once, every time), or at once
2215:         // in a browser whose network blocked it before (BLOCKED_KEY); it stops by itself the moment the connection does come up
2216:         if (!everLive && failsInRow < POLL_AFTER && (failsInRow >= 1 || blockedBefore())) { failsInRow = POLL_AFTER; startPolling(); }
2217:         healLive();
2218:         // A channel that never came up, or failed twice in a row, is put away at once, and healLive alone tries again: one try at a time,
2219:         // sooner at first, then by the beat with a try every few minutes, and at once when the network comes back or the page returns to
2220:         // the front. Left in place, the library knocked again by itself every few seconds (each knock a red line in the console, 31 in
2221:         // 5 minutes on a filtered network), and each knock pushed healLive's own try further away, so reading by the beat began late.
2222:         // A channel that was working and fell once keeps the library's own quick rejoin (about a second) for that one time (20.11.2026)
2223:         mineFails++;
2224:         if (!mineUp || mineFails >= 2) setTimeout(function () { if (mine !== channel || !liveDown) return; channel = null; tracked = false; try { sb.removeChannel(mine); } catch (e) {} }, 0);
2225:       }
2226:     });
2227:   }
2228:   // "מקליד…" in a private chat (update-162, Moshe 18.11.2026): each private chat has its own private channel, "typing:<space id>", which only
2229:   // a member who may see that chat can join (rules on realtime.messages), so the note never reaches anyone outside the chat. Before, it went on
2230:   // the shared channel to every open page. A page joins only the chats on its screen (window.LADAAT_DB.typingSpaces: the main window and the
2231:   // side panel), and leaves them when they close, when the page goes to the background, or when its live connection is parked or signed out.
2232:   var typingChans = {}, typingFailAt = {};
2233:   function privateChat(id) { var sr = raw && raw.spaces && raw.spaces.get(String(id)); return !!(sr && sr.kind === "chat" && !sr.is_public); }
2234:   function typingLeave(id) { var c = typingChans[id]; if (!c) return; delete typingChans[id]; try { sb.removeChannel(c); } catch (e) {} }
2235:   function typingJoin(id) {
2236:     if (typingChans[id]) return typingChans[id];
2237:     if (Date.now() - (typingFailAt[id] || 0) < 60000) return null;   // refused a moment ago (not a member, or update-162 not run yet): not every second
2238:     var c = typingChans[id] = sb.channel("typing:" + id, { config: { private: true } });
2239:     c.on("broadcast", { event: "typing" }, function (m) {
2240:       var p = m && m.payload;
2241:       if (typingChans[id] !== c || !p || !p.from || p.from === meNow || !window.LADAAT_DB.onTyping) return;
2242:       try { window.LADAAT_DB.onTyping(p.from, idToSlug[id] || id); } catch (e) {}
2243:     });
2244:     c.subscribe(function (status) {
2245:       if (typingChans[id] === c && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) { typingFailAt[id] = Date.now(); typingLeave(id); }
2246:     });
2247:     return c;
2248:   }
2249:   function typingCheck() {
2250:     var want = {};
2251:     if (meNow && channel && !document.hidden && window.LADAAT_DB && window.LADAAT_DB.typingSpaces) {
2252:       try { (window.LADAAT_DB.typingSpaces() || []).forEach(function (k) { var id = String(spaceDbId(k)); if (privateChat(id)) want[id] = true; }); } catch (e) {}
2253:     }
2254:     Object.keys(typingChans).forEach(function (id) { if (!want[id]) typingLeave(id); });
2255:     Object.keys(want).forEach(typingJoin);
2256:   }
2257:   if (typeof setInterval === "function") setInterval(typingCheck, 1500);   // the gate's checker runs this file without timers
2258:   // the network came back: one try at once, also while reading by the beat (a new network may let the connection through)
2259:   window.addEventListener("online", function () { if (liveDown) { healTries = 0; healLive(true); } });
2260:   window.addEventListener("offline", function () { if (outage) outage.offline = true; });

line 85-90:
85:     removeItem: function (k) { if (!lockConf) { try { localStorage.removeItem(k); } catch (e) {} return; } return vaultReady().then(function () { vSet(k, null); }); }
86:   };
87:   var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storage: lockStorage }, global: { fetch: guardedFetch },
88:     realtime: { worker: !!window.Worker, heartbeatCallback: function (status) { if (status === "disconnected") try { sb.realtime.connect(); } catch (e) {} } } });
89: 
90:   // the two open spaces and the inner circle keep the short names the site uses
