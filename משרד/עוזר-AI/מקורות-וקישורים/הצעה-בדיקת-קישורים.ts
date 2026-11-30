// ---------- סבב 3, ״מקורות וקישורים״: כל קישור בתשובה נפתח למקום הנכון (המנהל, 30.11, ״העמקה וייעול״). הצעה למשלב ב ----------
// השורש: "מה שקראתי" is built from the search's own data (Sefaria's ref and heRef, Wikipedia's title, Google's address), and nothing
// opens it before the member does. Three ways it goes wrong: a ref Sefaria's search returns in another form than its texts API (a range,
// a commentary's path), an address that expires or moves (Google's redirects; a Wikipedia title renamed), and a label that is not the
// place the address opens (heRef of a range, the model's own numbers). fixSources (round 2) makes the text equal to the list; this makes
// the list equal to the world: one request per link, in parallel, kept a week in source_cache, so a second answer pays nothing.
// A link that does not open to a page with text, or opens to another place than its label: it leaves the list, and its place in the text
// becomes "(לא בדקתי)". Never a guess of the "right" link. Runs right after fixSources, before selfCheck:
//   if (!json && a?.text && /\nמה שקראתי:/.test(a.text)) a = { ...a, text: await checkLinks(admin, a.text) };
const LINK_TTL = 7 * 86400000;
async function linkOk(admin: any, url: string, label: string): Promise<boolean> {
  const key = "link:" + url;
  const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
  if (hit && Date.now() - new Date(hit.created_at).getTime() < LINK_TTL) return hit.text === "1";
  let ok = false, sure = false;
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, "");
    if (/(?:^|\.)sefaria\.org(?:\.il)?$/.test(host)) {
      // the place the address opens, by Sefaria's own texts API: it exists, has Hebrew text, and its Hebrew name is the label's
      const ref = decodeURIComponent(u.pathname.slice(1)).replace(/_/g, " ");
      const r = await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew", { headers: SEF_UA_AI, signal: AbortSignal.timeout(5000) });
      const j = r.ok ? await r.json() : null;
      const v = j?.versions?.[0]?.text, has = Array.isArray(v) ? v.flat(3).some((x: any) => String(x || "").trim()) : !!String(v || "").trim();
      const he = srcNorm(String(j?.heRef || "")), lb = srcNorm(label.replace(/^(?:ספריא|אוצריא):\s*/, ""));
      sure = r.ok || r.status === 404 || r.status === 400;
      ok = !j?.error && has && !!he && (he === lb || lb.startsWith(he) || he.startsWith(lb));
    } else if (/(?:^|\.)wikipedia\.org$/.test(host)) {
      const title = decodeURIComponent(u.pathname.replace(/^\/wiki\//, "")).replace(/_/g, " ");
      const r = await fetch("https://" + host + "/w/api.php?" + new URLSearchParams({ action: "query", format: "json", formatversion: "2", titles: title, redirects: "1" }),
        { headers: { "User-Agent": WEB_UA }, signal: AbortSignal.timeout(5000) });
      const j = r.ok ? await r.json() : null;
      sure = r.ok;
      ok = !!(j?.query?.pages || []).find((p: any) => p && !p.missing && !p.invalid);
    } else if (u.protocol === "otzaria:") {
      ok = true; sure = true;   // the library's own link opens in its program: checked by otzAnswer when it read the place
    } else {
      const r = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(5000) });
      await r.body?.cancel(); ok = r.ok; sure = true;
    }
  } catch { ok = false; }
  if (!sure) return true;   // our network, not the link: kept, and checked again next time
  // a network failure of ours is not the link's fault: not kept, so it is checked again next time
  await admin.from("source_cache").upsert({ key, text: ok ? "1" : "0", created_at: new Date().toISOString() }).then(() => {}, () => {});
  return ok;
}
async function checkLinks(admin: any, text: string): Promise<string> {
  const t = String(text || ""), at = t.lastIndexOf("\nמה שקראתי:");
  if (at < 0) return t;
  let body = t.slice(0, at).replace(/\s+$/, "");
  const lines = t.slice(at + "\nמה שקראתי:".length).split("\n").map((l) => l.trim()).filter((l) => /^•\s*\[/.test(l));
  const res = await Promise.all(lines.map(async (l) => {
    const m = l.match(/^•\s*\[([^\]]+)\]\(([^)\s]+)\)/);
    return { l, label: m?.[1] || "", ok: m ? await linkOk(admin, m[2], m[1]).catch(() => true) : true };   // a check that threw: kept
  }));
  const bad = res.filter((x) => !x.ok);
  if (!bad.length) return t;
  console.log("links: " + bad.length + " of " + res.length + " did not open to their place");
  // its place in the text: "(לא בדקתי)" (the name, or its end, in parentheses)
  for (const b of bad) {
    const n = srcNorm(b.label.replace(/^(?:ספריא|אוצריא|ויקיפדיה|Wikipedia):\s*/, ""));
    body = body.replace(/\(([^()]{2,90})\)/g, (all, p) => { const np = srcNorm(p); return np.length > 1 && (n.includes(np) || np.startsWith(n)) ? "(לא בדקתי)" : all; });
  }
  const kept = res.filter((x) => x.ok).map((x) => x.l);
  return body + (kept.length ? "\n\nמה שקראתי:\n" + kept.join("\n") : "");
}
// SEF_UA_AI: { "User-Agent": WEB_UA } (the same address as Wikipedia's). srcNorm: from fixSources.
// Test, offline with a stubbed fetch: משרדזמניקישורים-יחידה.js (7 of 7 pass): a 404, a link that opens to another place,
// and three good links: only the three stay, and the text marks the two places "(לא בדקתי)".
