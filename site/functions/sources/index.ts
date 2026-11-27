// לדעת · texts from the Otzaria library (https://github.com/Sivan22/otzaria-library), a Supabase Edge Function.
// The library is read at one fixed commit, so a text never changes under the site. A book is fetched once,
// cut into dafim (Gemara, Rashi) or chapters (Mishna, Rambam), and every piece is kept in source_cache
// (update-17.sql); later requests are answered from there. Nothing else of the library is copied.
// The same cutting is in kikar.html (lib*), for the prototype that fetches the library directly.
// No secrets are needed.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const SHA = "d1106d9a66528dc3e39cf1ea0732782927d9f678";   // the library on 1 Feb 2025
const RAW = "https://raw.githubusercontent.com/Sivan22/otzaria-library/" + SHA + "/";
const ROOT = "אוצריא/";
const CREDIT = "מתוך ספריית אוצריא";
// the books of each kind, found in the library's list of files (files_manifest.json, read once through RAW;
// the GitHub API allows only 60 calls an hour): the group folder (seder or the Rambam's book) and the file
const LISTS: Record<string, { re: RegExp; name: (f: string) => string }> = {
  bavli: { re: /^אוצריא\/תלמוד בבלי\/(סדר [^/]+)\/([^/]+)\.txt$/, name: (f) => f },
  mishna: { re: /^אוצריא\/משנה\/(סדר [^/]+)\/([^/]+)\.txt$/, name: (f) => f.replace(/^משנה /, "") },
  rambam: { re: /^אוצריא\/הלכה\/משנה תורה\/(ספר [^/]+)\/([^/]+)\.txt$/, name: (f) => f.replace(/^משנה תורה, /, "") },
};
// the order of learning, so the lists read like a set of the Shas and of the Rambam
const ORDER = ("זרעים מועד נשים נזיקין קדשים טהרות ברכות פאה דמאי כלאים שביעית תרומות מעשרות שני חלה ערלה ביכורים שבת עירובין פסחים שקלים יומא סוכה ביצה השנה " +
  "תענית מגילה קטן חגיגה יבמות כתובות נדרים נזיר סוטה גיטין קידושין קמא מציעא בתרא סנהדרין מכות שבועות עדיות זרה אבות הוריות זבחים מנחות חולין " +
  "בכורות ערכין תמורה כריתות מעילה תמיד מדות קנים כלים אהלות נגעים פרה טהרות מקואות נדה מכשירין זבים יום ידים עוקצין").split(" ");
const SEFARIM = "מדע אהבה זמנים נשים קדושה הפלאה זרעים עבודה קורבנות טהרה נזיקין קניין משפטים שופטים".split(" ");
function rank(s: string, order = ORDER) { const w = s.split(" "); const i = order.indexOf(w[w.length - 1]); return i === -1 ? 999 : i; }

const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
const GEM: Record<string, number> = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50,
  ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
function gem(s: string) { let n = 0; for (const ch of s) n += GEM[ch] || 0; return n; }
function lines(html: string) {
  return html.replace(/<h3>\s*שורה[^<]*<\/h3>/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ")
    .split("\n").map((l) => l.trim()).filter(Boolean);
}
// a book cut at its <h2> headings: "דף ח." → "8a", "דף ח:" → "8b", "פרק ג" → "p3"
function cut(text: string) {
  const out: Record<string, string> = {};
  const parts = text.split(/<h2>([^<]*)<\/h2>/);
  for (let i = 1; i < parts.length; i += 2) {
    const head = parts[i].replace(/["'׳״]/g, "").trim();
    let m = head.match(/^דף\s+([א-ת]+)\s*([.:])?/), key = "";
    if (m) key = gem(m[1]) + (m[2] === ":" ? "b" : "a");
    else if ((m = head.match(/^פרק\s+([א-ת]+)/))) key = "p" + gem(m[1]);
    if (!key) continue;
    const body = lines(parts[i + 1] || "").join("\n");
    out[key] = out[key] ? out[key] + "\n" + body : body;
  }
  return out;
}
// the books of the smart references (Moshe 20.11.2026): headings at any level (סימן in שולחן ערוך at h2, in משנה ברורה at h3; תורה in
// ליקוטי מוהר״ן at h3, with תנינא after its own heading; פרק in תניא at h4). Each piece runs to the next heading of the same level or above.
// Keys: "s58" סימן, "t58" תורה, "tt7" תנינא תורה, "q32" פרק; the first of a repeated one stays. The cut of the dafim and chapters above is untouched
function cutDeep(text: string) {
  const out: Record<string, string> = {}, hs: { lvl: number; head: string; from: number; to: number }[] = [];
  const re = /<h([1-6])>([^<]*)<\/h\1>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) hs.push({ lvl: Number(m[1]), head: m[2].replace(/["'׳״]/g, "").trim(), from: m.index, to: re.lastIndex });
  let tanina = false;
  for (let i = 0; i < hs.length; i++) {
    const h = hs[i];
    if (/תנינא/.test(h.head)) tanina = true;
    let k = "", x: RegExpMatchArray | null;
    if ((x = h.head.match(/^סימן\s+([א-ת]+)/))) k = "s" + gem(x[1]);
    else if ((x = h.head.match(/^תורה\s+([א-ת]+)/))) k = (tanina ? "tt" : "t") + gem(x[1]);
    else if ((x = h.head.match(/^פרק\s+([א-ת]+)/))) k = "q" + gem(x[1]);
    if (!k || out[k]) continue;
    let j = i + 1; while (j < hs.length && hs[j].lvl > h.lvl) j++;
    out[k] = lines(text.slice(h.to, j < hs.length ? hs[j].from : text.length)).join("\n");
  }
  return out;
}
async function manifest() {
  const r = await fetch(RAW + "files_manifest.json");
  if (!r.ok) throw new Error("manifest " + r.status);
  return Object.keys(await r.json());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply("ok");
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u } = await admin.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer /, ""));
    if (!u?.user?.id) return reply({ error: "צריך להיות מחובר" }, 401);
    const { data: prof } = await admin.from("profiles").select("id").eq("id", u.user.id).is("removed_at", null).maybeSingle();   // not for a removed member
    if (!prof) return reply({ error: "רק חברי בית המדרש" }, 403);

    const body = await req.json();
    const get = async (key: string) => (await admin.from("source_cache").select("text").eq("key", key).maybeSingle()).data?.text as string | undefined;

    // the books of one kind: [{ name, path, group }], read from the library's folders once
    if (body.action === "list") {
      const L = LISTS[body.cat];
      if (!L) return reply({ error: "סוג לא מוכר" }, 400);
      const hit = await get("list:" + body.cat);
      if (hit) return reply({ items: JSON.parse(hit), credit: CREDIT });
      const items = (await manifest()).map((p) => { const m = p.match(L.re); return m && { name: L.name(m[2]), path: p, group: m[1] }; })
        .filter(Boolean) as { name: string; path: string; group: string }[];
      const go = body.cat === "rambam" ? SEFARIM : ORDER;
      items.sort((a, b) => rank(a.group, go) - rank(b.group, go) || rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "he"));
      await admin.from("source_cache").upsert({ key: "list:" + body.cat, text: JSON.stringify(items) });
      return reply({ items, credit: CREDIT });
    }

    // one piece of one book: a daf side ("8a") or a chapter ("p3")
    if (body.action === "piece") {
      const path = String(body.path || ""), ref = String(body.ref || "");
      if (!path.startsWith(ROOT) || !path.endsWith(".txt") || path.includes("..") || path.length > 300 || !/^(\d{1,3}[ab]|p\d{1,3}|(?:s|t|tt|q)\d{1,3})$/.test(ref))
        return reply({ error: "בקשה לא תקינה" }, 400);
      const key = path + "#" + ref;
      let text = await get(key);
      if (text == null) {
        const r = await fetch(RAW + enc(path));
        if (r.status === 404) return reply({ error: "הספר לא נמצא בספרייה", code: "not_found" }, 404);
        if (!r.ok) return reply({ error: "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
        const pieces = /^(?:s|t|tt|q)\d/.test(ref) ? cutDeep(await r.text()) : cut(await r.text());
        const rows = Object.keys(pieces).map((k) => ({ key: path + "#" + k, text: pieces[k] }));
        for (let i = 0; i < rows.length; i += 200) await admin.from("source_cache").upsert(rows.slice(i, i + 200));
        text = pieces[ref];
      }
      if (text == null) return reply({ error: "המקום הזה לא נמצא בספר", code: "not_found" }, 404);
      return reply({ text, credit: CREDIT });
    }
    // a search of words in the whole text, through Sefaria's open API (the chief manager approved 27.11.2026, instead of an index of our own:
    // no key, no card, nothing of a library copied). Only the words searched go out; the places found, with a short piece of each and a link
    // to Sefaria, come back, and are kept for a week in source_cache. What a member then reads in full comes from the library itself (piece)
    if (body.action === "search") {
      const q = String(body.q || "").replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
      const size = Math.min(10, Math.max(1, Number(body.size) || 6));
      if (q.length < 2) return reply({ error: "בקשה לא תקינה" }, 400);
      const key = "sefaria:" + size + ":" + q;
      const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
      if (hit && Date.now() - new Date(hit.created_at).getTime() < 7 * 86400000) return reply({ results: JSON.parse(hit.text), credit: "מתוך ספריא" });
      const r = await fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
        body: JSON.stringify({ query: q, type: "text", field: "naive_lemmatizer", size: size * 3, slop: 10, source_proj: true }) });
      if (!r.ok) return reply({ error: "החיפוש של ספריא לא זמין כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
      const j = await r.json().catch(() => ({}));
      const seen = new Set<string>(), results: { ref: string; heRef: string; text: string; url: string }[] = [];
      for (const x of j?.hits?.hits || []) {
        const s = x?._source || {}, ref = String(s.ref || ""), he = String(s.heRef || ref);
        if (!ref || seen.has(ref)) continue;
        seen.add(ref);
        const text = String(s.exact || s.naive_lemmatizer || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 400);
        results.push({ ref, heRef: he, text, url: "https://www.sefaria.org/" + encodeURIComponent(ref.replace(/ /g, "_")).replace(/%3A/g, ":") });
        if (results.length >= size) break;
      }
      await admin.from("source_cache").upsert({ key, text: JSON.stringify(results), created_at: new Date().toISOString() });
      return reply({ results, credit: "מתוך ספריא" });
    }
    return reply({ error: "פעולה לא מוכרת" }, 400);
  } catch (e) {
    return reply({ error: "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע.", detail: String((e as Error).message || e) }, 502);
  }
});
