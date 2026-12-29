// לדעת · what moves while a page loads (Moshe 29.12.2026: "באופן כללי יש רעידות באתר, בפרט בתחילת הטעינה"). Two measures in the page:
// the browser's own layout shift (CLS), with the elements that moved; and, frame by frame, where the things a reader sees stand (by their
// words, not by their node), which also catches a page that is built again a moment later in another place (CLS does not see that).
// Used by jumps.js (case G) on the fake server, and may be run against staging. INIT goes in with addInitScript.
const INIT = () => {
  const name = (e) => { if (!e || e.nodeType !== 1) return e && e.parentElement ? name(e.parentElement) : "?"; const c = String(e.getAttribute("class") || "").trim().split(/\s+/).slice(0, 2).join("."); const up = e.closest("#side, #main, #dock, header, #topnav"); return (up && up !== e ? (up.id || up.tagName.toLowerCase()) + " " : "") + e.tagName.toLowerCase() + (e.id && !/^post-/.test(e.id) ? "#" + e.id : "") + (c ? "." + c : ""); };
  window.__cls = { total: 0, list: [], moved: {} };
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((s) => {
      if (s.hadRecentInput) return;
      window.__cls.total += s.value;
      window.__cls.list.push({ at: Math.round(s.startTime), v: +s.value.toFixed(4), by: (s.sources || []).slice(0, 4).map((x) => { const p = x.previousRect, c = x.currentRect; return name(x.node) + " [" + Math.round(p.x) + "," + Math.round(p.y) + " " + Math.round(p.width) + "x" + Math.round(p.height) + " → " + Math.round(c.x) + "," + Math.round(c.y) + " " + Math.round(c.width) + "x" + Math.round(c.height) + "]"; }) });
    })).observe({ type: "layout-shift", buffered: true });
  } catch (e) {}
  const WATCH = "header .brand, #topnav button, #topnav a, #side h3, #side .side-row, #side button, #main h1, #main h2, #main h3, #main .post, #main .article, #main .bubble, #main .feed-row, #main .panel, #dock .bubble, #dock .dock-head";
  let last = new Map();
  const frame = () => {
    const now = new Map(), moving = document.getAnimations().some((a) => a.playState === "running" && a.effect && a.effect.getComputedTiming().duration < 1500);
    if (!moving) {
      document.querySelectorAll(WATCH).forEach((e) => {
        const r = e.getBoundingClientRect(); if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
        const k = name(e) + " «" + e.textContent.replace(/\d+/g, "").replace(/\s+/g, " ").trim().slice(0, 24) + "»";
        if (!now.has(k)) now.set(k, [r.left, r.top]);
      });
      now.forEach((p, k) => { const q = last.get(k); if (q && (Math.abs(p[1] - q[1]) > 3 || Math.abs(p[0] - q[0]) > 3)) { const m = window.__cls.moved[k] || (window.__cls.moved[k] = { n: 0, dx: 0, dy: 0, at: [] }); m.n++; m.dx += Math.round(p[0] - q[0]); m.dy += Math.round(p[1] - q[1]); if (m.at.length < 4) m.at.push(Math.round(performance.now())); } });
      last = now;
    }
    requestAnimationFrame(() => setTimeout(frame, 0));
  };
  frame();
};
module.exports = { INIT };
