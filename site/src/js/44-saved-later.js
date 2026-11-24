  // ---------- "לעיון בהמשך" (a member's request, יוסי; Moshe chose option 1, 24.11.2026; update-238) ----------
  // A mark on a saved message, given from the message's ⋯ menu only, beside "שמירה", with a sign of its own (the hourglass, not the bookmark).
  // Marking saves the message too; "שמורים" shows the marked ones under "לעיון בהמשך", and "סיימתי" takes the mark off (it stays saved).
  // Taking a message out of "שמורים" takes its mark too. The marks are the member's own (saved_later; the demonstration keeps them in prefs).
  var LATER = { set: null, asked: false };
  function laterKey(tid, pid) { return tid + "|" + (pid || ""); }
  function laterMap() {
    if (!LIVE) { var pr = prefsOf(state.me); return pr.savedLater = pr.savedLater || {}; }
    return LATER.set || (LATER.set = {});
  }
  function laterLoad() {
    if (!LIVE || LATER.asked || !state || !state.me || !window.LADAAT_DB || !window.LADAAT_DB.client) return;
    LATER.asked = true;
    window.LADAAT_DB.client.from("saved_later").select("thread_id, post_id").then(function (r) {
      if (!r || r.error) { LATER.asked = false; return; }
      var m = {}; (r.data || []).forEach(function (x) { m[laterKey(x.thread_id, x.post_id)] = 1; });
      LATER.set = m;
      if (ui.space === "__saved") renderMain();
    }, function () { LATER.asked = false; });
  }
  function isLater(tid, pid) { laterLoad(); return !!laterMap()[laterKey(tid, pid)]; }
  function laterMark(tid, pid, on) {
    var k = laterKey(tid, pid), m = laterMap(), was = !!m[k];
    if (was === on) return;
    if (on) m[k] = 1; else delete m[k];
    if (!LIVE) { save(); return; }
    var c = window.LADAAT_DB.client.from("saved_later");
    (on ? c.upsert({ thread_id: tid, post_id: pid || "" }) : c.delete().eq("thread_id", tid).eq("post_id", pid || "")).then(function (r) {
      if (r && r.error) { if (was) m[k] = 1; else delete m[k]; render(); toast(calmErr(r.error, "saved later", "הסימון לא נשמר. נסה שוב בעוד רגע.")); }
    }, function (e) { if (was) m[k] = 1; else delete m[k]; render(); toast(calmErr(e, "saved later", "הסימון לא נשמר. נסה שוב בעוד רגע.")); });
  }
  function laterBtn(t, p) {
    var on = isLater(t.id, p.id);
    return h("button", { class: "act later-btn", type: "button", "aria-pressed": on ? "true" : "false",
      title: on ? "להוריד מ״לעיון בהמשך״. ההודעה נשארת בשמורים" : "לשמור, ולמצוא בעמוד ״שמורים״ תחת ״לעיון בהמשך״",
      onclick: function () {
        if (!on) {
          if (savedIdx(t.id, p.id) === -1) { savedList().push({ t: t.id, p: p.id, ts: Date.now() }); save(); }
          laterMark(t.id, p.id, true); toast("נשמר בשמורים, לעיון בהמשך");
        } else { laterMark(t.id, p.id, false); toast("הוסר מ״לעיון בהמשך״. ההודעה נשארת בשמורים"); }
        render();
      } }, icon("later"), "לעיון בהמשך");
  }
