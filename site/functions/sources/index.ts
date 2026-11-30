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
// the cache key of a search holds a hash of the words, never the member's words themselves (אבטחה, הצעה-מפתח-מטמון-hash.md, 30.11.2026).
// The same words after the same cleaning give the same hash, so ai and sources still share the cache
const qk = async (x: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ladaat-q:" + x)))].map((b) => b.toString(16).padStart(2, "0")).join("");
function cutDeep(text: string) {
  const out: Record<string, string> = {}, hs: { lvl: number; head: string; from: number; to: number }[] = [];
  const re = /<h([1-6])>([^<]*)<\/h\1>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) hs.push({ lvl: Number(m[1]), head: m[2].replace(/["'׳״]/g, "").trim(), from: m.index, to: re.lastIndex });
  let tanina = false;
  // a book of parts (מחשבה 2, בודק א, 30.11.2026: the Tanya's first "פרק א" was in the approbations, and "שער היחוד, פרק ז" was read as
  // chapter 7 of Likkutei Amarim): the approbations, an introduction or the title page open a stretch that makes no keys; every heading at
  // the parts' level (the highest level that comes twice and more) is a part, and every chapter in it gets one more key, "q<chapter>p<part>"
  const cnt: Record<number, number> = {};
  for (const h of hs) cnt[h.lvl] = (cnt[h.lvl] || 0) + 1;
  const partLvl = Object.keys(cnt).map(Number).sort((a, b) => a - b).find((l) => cnt[l] >= 2 && hs.some((h) => h.lvl > l && /^פרק\s/.test(h.head))) || 0;
  let part = 0, skip = 0;
  for (let i = 0; i < hs.length; i++) {
    const h = hs[i];
    if (skip && h.lvl > skip) continue;
    skip = 0;
    if (partLvl && h.lvl === partLvl) part++;
    if (/^(?:הסכמ|הקדמ|שער הספר|שער$)/.test(h.head)) { skip = h.lvl; continue; }
    if (/תנינא/.test(h.head)) tanina = true;
    let k = "", x: RegExpMatchArray | null;
    if ((x = h.head.match(/^סימן\s+([א-ת]+)/))) k = "s" + gem(x[1]);
    else if ((x = h.head.match(/^תורה\s+([א-ת]+)/))) k = (tanina ? "tt" : "t") + gem(x[1]);
    else if ((x = h.head.match(/^פרק\s+([א-ת]+)/))) k = "q" + gem(x[1]);
    if (!k) continue;
    let j = i + 1; while (j < hs.length && hs[j].lvl > h.lvl) j++;
    const body = () => lines(text.slice(h.to, j < hs.length ? hs[j].from : text.length)).join("\n");
    if (part && k[0] === "q" && !out[k + "p" + part]) out[k + "p" + part] = body();
    if (!out[k]) out[k] = body();
  }
  return out;
}
async function manifest() {
  const r = await fetch(RAW + "files_manifest.json");
  if (!r.ok) throw new Error("manifest " + r.status);
  return Object.keys(await r.json());
}

const SEF_UA = { "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" };
// authors whose main books Sefaria keeps under another name: the name API gives the רמב״ם only his commentary on the Mishnah
const SEF_EXTRA: Record<string, string[]> = {
  "רמבם": ["Halakhah/Mishneh Torah", "Jewish Thought/Guide for the Perplexed"],
  "הרמבם": ["Halakhah/Mishneh Torah", "Jewish Thought/Guide for the Perplexed"],
};
// the library's place of an author or a book ("רמב״ן" → Tanakh/Rishonim on Tanakh/Ramban; "מורה נבוכים" → Jewish Thought/Guide for the Perplexed),
// through Sefaria's name API: only a category of that very name, or a book of that very name. Kept a month in source_cache
async function sefPaths(admin: any, name: string): Promise<string[]> {
  const key = "sefname:" + name;
  const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
  if (hit && Date.now() - new Date(hit.created_at).getTime() < 30 * 86400000) return JSON.parse(hit.text);
  const out = new Set<string>(SEF_EXTRA[name] || []);
  // one word counts only as an abbreviation, with its quote mark before the last letter ("רמבן" → "רמב\"ן"): "תורה" or "שבת" alone are the
  // subject of a search, not a book to search in. Two words and more ("משנה ברורה", "מורה נבוכים") as they are
  const one = !/\s/.test(name), quoted = /["״]/.test(name);
  const names = one ? [quoted ? name.replace(/״/g, "\"") : name.slice(0, -1) + "\"" + name.slice(-1)] : [name];
  for (const n of names) {
    const j = await fetch("https://www.sefaria.org/api/name/" + encodeURIComponent(n) + "?limit=10", { headers: SEF_UA, signal: AbortSignal.timeout(8000) })
      .then((r) => r.json()).catch(() => ({}));
    // the same name, quote marks too ("תורה" is not "תור״ה")
    const same = (t: string) => String(t || "").replace(/״/g, "\"").trim() === n.replace(/״/g, "\"").trim();
    for (const c of j?.completion_objects || []) if (c?.type === "TocCategory" && same(c.title) && Array.isArray(c.key)) out.add(c.key.join("/"));
    if (j?.type === "TocCategory" && Array.isArray(j.key)) out.add(j.key.join("/"));
    if (j?.is_book && j?.index && (j.completion_objects || []).some((c: any) => same(c?.title))) {
      const ix = await fetch("https://www.sefaria.org/api/v2/raw/index/" + encodeURIComponent(j.index), { headers: SEF_UA, signal: AbortSignal.timeout(8000) })
        .then((r) => r.json()).catch(() => ({}));
      if (Array.isArray(ix?.categories)) out.add([...ix.categories, j.index].join("/"));
    }
    if (out.size) break;
  }
  // the search keeps a commentary's place in another form than the table of contents: "Tanakh/Rishonim on Tanakh/Ramban" is searched as
  // "Tanakh Commentary/Rishonim on Tanakh/Ramban" (27.11). Both are sent; a filter that matches nothing costs nothing
  for (const p of [...out]) { const s = p.split("/"); if (s.length > 2 && / on /.test(s[1])) out.add(s[0] + " Commentary/" + s.slice(1).join("/")); }
  const paths = [...out].slice(0, 10);
  await admin.from("source_cache").upsert({ key, text: JSON.stringify(paths), created_at: new Date().toISOString() });
  return paths;
}
// the longest of the first three words that names an author or a book; the rest of the words are the search
async function sefBooks(admin: any, q: string): Promise<{ paths: string[]; rest: string } | null> {
  const w = q.split(" ");
  for (let n = Math.min(3, w.length - 1); n >= 1; n--) {
    const name = w.slice(0, n).join(" ");
    if (name.replace(/["״׳']/g, "").length < 3) continue;
    const paths = await sefPaths(admin, name).catch(() => []);
    if (paths.length) return { paths, rest: w.slice(n).join(" ") };
  }
  return null;
}
// the main places of a subject in an author's books, by Sefaria's topic pages (their sources are ordered by weight): a word search ranks
// "ארץ ישראל" by how many times it stands, and in משנה תורה that is hundreds of places, so מלכים ה and אישות יג were not among the first
// hundred (the quality scan 27.11, 10). Only a topic whose Hebrew name is the subject itself; only sources in the author's books; at most six
async function sefTopic(subject: string, paths: string[]): Promise<{ ref: string; heRef: string; text: string; url: string }[]> {
  const books = [...new Set(paths.map((p) => p.split("/").pop() || "").filter((b) => b.length > 2))];
  if (subject.length < 2) return [];   // no books: the whole library (a question on a subject, 29.11)
  // the same name in either spelling ("נטילת ידים" is "נטילת ידיים", 29.11)
  const flat = (s: string) => String(s || "").replace(/["״'׳]/g, "").replace(/(?<=[א-ת])יי(?=[א-ת])/g, "י").replace(/(?<=[א-ת])וו(?=[א-ת])/g, "ו").replace(/s+/g, " ").trim();
  let tp: any = null;
  for (const name of [...new Set([subject, flat(subject)])]) {
    const nm = await fetch("https://www.sefaria.org/api/name/" + encodeURIComponent(name) + "?limit=10&type=Topic", { headers: SEF_UA, signal: AbortSignal.timeout(8000) })
      .then((r) => r.json()).catch(() => ({}));
    tp = (nm?.completion_objects || []).find((c: any) => c?.type === "Topic" && flat(c.title) === flat(subject));
    if (tp) break;
  }
  const slug = String(tp?.key || "");
  if (!slug) return [];
  const tj = await fetch("https://www.sefaria.org/api/v2/topics/" + encodeURIComponent(slug) + "?with_refs=1", { headers: SEF_UA, signal: AbortSignal.timeout(10000) })
    .then((r) => r.json()).catch(() => ({}));
  // the refs, wherever the answer keeps them ("about", "sources"…), without sheets
  const all: any[] = [];
  const walk = (o: any, d = 0) => { if (!o || d > 4) return; if (Array.isArray(o)) return o.forEach((x) => walk(x, d + 1));
    if (typeof o === "object") { if (typeof o.ref === "string" && !o.is_sheet) all.push(o); else Object.values(o).forEach((x) => walk(x, d + 1)); } };
  walk(tj?.refs);
  const mine = all.filter((x) => !books.length || books.some((b) => x.ref.startsWith(b + ",") || x.ref.startsWith(b + " ")))
    .sort((a, b) => (+(b?.order?.pr || 0)) - (+(a?.order?.pr || 0)) || (+(b?.order?.tfidf || 0)) - (+(a?.order?.tfidf || 0)));
  const seen = new Set<string>(), pick = mine.filter((x) => !seen.has(x.ref) && seen.add(x.ref)).slice(0, 6);
  console.log("sefTopic " + slug + ": " + all.length + " refs, " + pick.length + " in " + books.join("|"));
  const out = await Promise.all(pick.map(async (x) => {
    const t = await fetch("https://www.sefaria.org/api/v3/texts/" + encodeURIComponent(x.ref) + "?version=hebrew", { headers: SEF_UA, signal: AbortSignal.timeout(8000) })
      .then((r) => r.json()).catch(() => ({}));
    const v = t?.versions?.[0]?.text;
    const text = (Array.isArray(v) ? v.flat(3).join(" ") : String(v || "")).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 400);
    const ref = String(t?.ref || x.ref);
    return text ? { ref, heRef: String(t?.heRef || ref), text, url: "https://www.sefaria.org/" + encodeURIComponent(ref.replace(/ /g, "_")).replace(/%3A/g, ":"), topic: true } : null;
  }));
  return out.filter(Boolean) as any[];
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
      if (!path.startsWith(ROOT) || !path.endsWith(".txt") || path.includes("..") || path.length > 300 || !/^(\d{1,3}[ab]|p\d{1,3}|(?:s|t|tt|q)\d{1,3}(?:p\d)?)$/.test(ref))
        return reply({ error: "בקשה לא תקינה" }, 400);
      const key = path + "#" + ref;
      let text = await get(key), last = 0;
      if (text == null) {
        const r = await fetch(RAW + enc(path));
        if (r.status === 404) return reply({ error: "הספר לא נמצא בספרייה", code: "not_found" }, 404);
        if (!r.ok) return reply({ error: "הספרייה לא זמינה כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
        const pieces = /^(?:s|t|tt|q)\d/.test(ref) ? cutDeep(await r.text()) : cut(await r.text());
        const rows = Object.keys(pieces).map((k) => ({ key: path + "#" + k, text: pieces[k] }));
        for (let i = 0; i < rows.length; i += 200) await admin.from("source_cache").upsert(rows.slice(i, i + 200));
        text = pieces[ref];
        // (מחשבה 3ג, 30.11.2026) the highest chapter of the same part, so the answer can say "יש נג פרקים, ואין בו פרק נה"
        const qm = ref.match(/^q\d+(p\d)?$/);
        if (qm) for (const k of Object.keys(pieces)) { const km = k.match(/^q(\d+)(p\d)?$/); if (km && (km[2] || "") === (qm[1] || "")) last = Math.max(last, Number(km[1])); }
      }
      if (text == null) return reply({ error: "המקום הזה לא נמצא בספר", code: "not_found", ...(last ? { last } : {}) }, 404);
      return reply({ text, credit: CREDIT });
    }
    // a search of words in the whole text, through Sefaria's open API (the chief manager approved 27.11.2026, instead of an index of our own:
    // no key, no card, nothing of a library copied). Only the words searched go out; the places found, with a short piece of each and a link
    // to Sefaria, come back, and are kept for a week in source_cache. What a member then reads in full comes from the library itself (piece)
    if (body.action === "search") {
      const q = String(body.q || "").replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
      const size = Math.min(10, Math.max(1, Number(body.size) || 6));
      if (q.length < 2) return reply({ error: "בקשה לא תקינה" }, 400);
      // phrase: the subject's words as one phrase, and the places where they stand most are first (the quality scan 27.11, 10: "איפה הרמב״ם כותב
      // על ארץ ישראל" brought five places that mention it in passing, נזירות and גירושין, and not מלכים ה or אישות יג)
      const phrase = body.phrase === true;
      // (גמרא 5.2, 30.11.2026) "איפה בגמרא…": only the Talmud and the Mishnah themselves, never their commentaries
      const SHAS_PATHS = ["Talmud/Bavli", "Mishnah"];
      const shas = Array.isArray(body.paths) && body.paths.length > 0 && body.paths.every((x: unknown) => SHAS_PATHS.includes(String(x)));
      const key = "sefaria:h:" + size + (phrase ? ":p11" : "") + (shas ? ":shas" : "") + ":" + await qk(q);
      const { data: hit } = await admin.from("source_cache").select("text, created_at").eq("key", key).maybeSingle();
      if (hit && Date.now() - new Date(hit.created_at).getTime() < 7 * 86400000) return reply({ results: JSON.parse(hit.text), credit: "מתוך ספריא" });
      // an author or a book at the start ("רמבם ארץ ישראל", "משנה ברורה מוקצה"): the search runs in his books only (Moshe 27.11.2026, "תשפר!":
      // "איפה הרמב״ם כותב על ארץ ישראל" found nothing, the whole library's first places were not his)
      const by = shas ? { rest: q, paths: SHAS_PATHS } : await sefBooks(admin, q);
      const send = (query: string, filters: string[], slop = phrase ? 0 : 10) => fetch("https://www.sefaria.org/api/search-wrapper", { method: "POST", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json", "User-Agent": "LadaatStudyHall/1.0 (beit midrash study assistant)" },
        body: JSON.stringify({ query, type: "text", field: "naive_lemmatizer", size: phrase ? 100 : size * 3, slop, source_proj: true,
          ...(filters.length ? { filters, filter_fields: filters.map(() => "path") } : {}) }) });
      let inBy = !!(by && by.rest.length > 1);
      let r = inBy ? await send(by!.rest, by!.paths) : await send(q, []);
      // the exact phrase found nothing: the words near each other, as before
      if (phrase && r.ok) {
        const j0 = await r.clone().json().catch(() => ({}));
        if (!(j0?.hits?.hits || []).length) r = inBy ? await send(by!.rest, by!.paths, 10) : await send(q, [], 10);
      }
      // the plain spelling, as the books write it ("נטילת ידים", not "ידיים": the משנה ברורה found nothing, the manager live 27.11)
      const plainSp = (s: string) => s.replace(/(?<=[א-ת])יי(?=[א-ת])/g, "י").replace(/(?<=[א-ת])וו(?=[א-ת])/g, "ו");
      if (r.ok && plainSp(inBy ? by!.rest : q) !== (inBy ? by!.rest : q)) {
        const j1 = await r.clone().json().catch(() => ({}));
        if (!(j1?.hits?.hits || []).length) r = inBy ? await send(plainSp(by!.rest), by!.paths, 10) : await send(plainSp(q), [], 10);
      }
      // a word the place itself does not use ("שחרית" where the book writes "בבוקר") leaves nothing: the subject's first two words, last
      const rw = plainSp(inBy ? by!.rest : q).split(" ");
      if (r.ok && phrase && inBy && rw.length > 2) {
        const j2 = await r.clone().json().catch(() => ({}));
        if (!(j2?.hits?.hits || []).length) r = await send(rw.slice(0, 2).join(" "), by!.paths, 0);
      }
      if (inBy && r.ok) {
        const j0 = await r.clone().json().catch(() => ({}));
        if (!(j0?.hits?.hits || []).length) { r = await send(q, []); inBy = false; }   // nothing in his books: the whole library, as before
      }
      if (!r.ok) return reply({ error: "החיפוש של ספריא לא זמין כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
      // a page that is not JSON (Sefaria answers HTML with 200 after many quick requests; ״מהירות״ and בודק ג, 30.11.2026) is a failure: one
      // more try after a second, and never cached as "nothing found" (it stayed so for a week)
      let j = await r.json().catch(() => null);
      if (!j?.hits) { await new Promise((res) => setTimeout(res, 1000)); const r2 = await send(q, []).catch(() => null); j = r2?.ok ? await r2.json().catch(() => null) : null; inBy = false; }
      if (!j?.hits) return reply({ error: "החיפוש של ספריא לא זמין כרגע. נסה שוב בעוד רגע.", code: "busy" }, 502);
      const seen = new Set<string>(), results: { ref: string; heRef: string; text: string; url: string; topic?: boolean }[] = [];
      let hits: any[] = j?.hits?.hits || [];
      if (phrase) {
        // how many times the phrase itself stands in the place (without vowels and quote marks), most first; the search's order breaks a tie
        const flat = (t: string) => t.replace(/<[^>]+>/g, "").replace(/[֑-ׇ]/g, "").replace(/["״'׳]/g, "");
        const ph = flat(inBy ? by!.rest : q).trim();
        const n = (x: any) => ph.length > 1 ? flat(String(x?._source?.exact || x?._source?.naive_lemmatizer || "")).split(ph).length - 1 : 0;
        hits = hits.map((x, i) => ({ x, i, n: n(x) })).sort((a, b) => b.n - a.n || a.i - b.i).map((y) => y.x);
        // two places at most from one part ("הלכות קידוש החודש" filled the whole list, and "הלכות מלכים" was left out)
        const per: Record<string, number> = {};
        hits = hits.filter((x) => { const k = String(x?._source?.heRef || x?._source?.ref || "").replace(/\s+\S+$/, ""); per[k] = (per[k] || 0) + 1; return per[k] <= 2; });
        // a subject's main places by its topic page: in the author's books, or in the whole library for a question on a subject ("המקור
        // לנטילת ידיים של שחרית" read three places that only mention it, 29.11); the topic's name is the subject, or its first two words
        const subj = inBy ? by!.rest : q, subj2 = subj.split(" ").slice(0, 2).join(" ");
        // the subject, then its first two words, each also without a prefix letter on its first word ("לנטילת ידיים", from "המקור לנטילת ידיים")
        const strip1 = (x: string) => x.replace(/^[לבמהו](?=[א-ת]{3,})/, "");
        let topics: any[] = [];
        for (const name of [...new Set([subj, strip1(subj), subj2, strip1(subj2)])]) {
          topics = await sefTopic(name, inBy ? by!.paths : []).catch(() => [] as any[]);
          if (topics.length) break;
        }
        for (const t of topics) {
          if (seen.has(t.ref) || results.length >= size) continue;
          seen.add(t.ref); results.push(t);
        }
      }
      for (const x of hits) {
        const s = x?._source || {}, ref = String(s.ref || ""), he = String(s.heRef || ref);
        if (!ref || seen.has(ref)) continue;
        // his books, not what was written on them ("ביאור שטיינזלץ על משנה תורה"), unless a commentary was asked for itself
        if (inBy && /\/Commentary\//.test(String(s.path || "")) && !by!.paths.some((p) => /\/Commentary\//.test(p))) continue;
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
