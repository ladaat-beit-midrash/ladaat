// A smoke run of the real page against the local fake Supabase (site\tools\tests\fake-server.js): sign-in, a reply that reaches the
// database, a message that arrives live, the live connection cut and back, and a save made while the database is unreachable.
// Run: build (site\build.ps1), start `node site\tools\tests\fake-server.js --recent=90`, open http://127.0.0.1:8794/?smoke and wait:
// the page runs this file by itself and shows the result at the top (also in window.SMOKE). Nothing leaves this computer.
(async function () {
  var out = [], ok = function (name, cond, extra) { out.push((cond ? "עובר  " : "נכשל  ") + name + (extra ? " (" + extra + ")" : "")); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var until = async function (test, ms) { for (var t = 0; t < ms; t += 100) { if (test()) return true; await wait(100); } return false; };
  var dbg = function (p) { return fetch("/debug" + p).then(function (r) { return r.json(); }); };
  var TH = "00000000-0000-4000-8000-0000000000bb";
  try {
    ok("נכנס לאתר", await until(function () { return document.title.indexOf("לדעת") !== -1 && document.getElementById("side") && document.getElementById("side").children.length; }, 15000));
    location.hash = "#t-" + TH;
    ok("דיון נפתח", await until(function () { return !!document.querySelector('[id^="reply-"]'); }, 8000));
    // a reply, through the real composer
    var text = "בדיקת עשן " + Date.now(), ed = document.querySelector('[id^="reply-"]');
    ed.focus(); document.execCommand("insertText", false, text);
    document.querySelector('form button[type="submit"]').click();
    ok("התגובה על המסך", await until(function () { return document.body.innerText.indexOf(text) !== -1; }, 3000));
    ok("התגובה הגיעה למסד", await until(function () { return window.LADAAT_DB.saveState().waiting === 0; }, 8000) && (await dbg("")).posts > 1);
    // a message from someone else, live
    var live = "הודעה חיה " + Date.now();
    await dbg("/push?text=" + encodeURIComponent(live));
    ok("הודעה של אחר הגיעה בזמן אמת", await until(function () { return document.body.innerText.indexOf(live) !== -1; }, 5000));
    // the live connection cut: it comes back by itself, and what was said meanwhile arrives
    await dbg("/drop");
    var after = "אחרי ניתוק " + Date.now();
    await wait(500); await dbg("/push?text=" + encodeURIComponent(after));
    ok("אחרי ניתוק החיבור חוזר וההודעה מגיעה", await until(function () { return document.body.innerText.indexOf(after) !== -1; }, 40000));
    // the database unreachable for writing: the reply waits, says so, and goes out once it is back
    await dbg("/rest?mode=down");
    var offline = "נכתבה בלי רשת " + Date.now(), ed2 = document.querySelector('[id^="reply-"]');
    ed2.focus(); document.execCommand("insertText", false, offline);
    document.querySelector('form button[type="submit"]').click();
    ok("בלי רשת: ההודעה על המסך ומחכה", await until(function () { return document.body.innerText.indexOf(offline) !== -1 && window.LADAAT_DB.saveState().waiting > 0; }, 5000));
    await dbg("/rest?mode=ok"); window.LADAAT_DB.retrySaves();
    ok("כשהרשת חוזרת היא נשלחת", await until(function () { return window.LADAAT_DB.saveState().waiting === 0; }, 15000));
  } catch (e) { ok("הריצה עצמה", false, e.message); }
  var failed = out.filter(function (l) { return l.indexOf("נכשל") === 0; }).length;
  out.push(failed ? failed + " נכשלו" : "הכול עובר");
  window.SMOKE = out;
  var box = document.createElement("pre"); box.id = "smoke-result"; box.textContent = out.join("\n");
  box.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;margin:0;padding:10px;background:" + (failed ? "#fde8e8" : "#e6f4ea") + ";font:13px monospace;direction:rtl";
  document.body.appendChild(box);
})();
