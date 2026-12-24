// לדעת · update emails (a Supabase Edge Function), sent from the site's Gmail account.
// Called only by the database (site/db/update-10.sql): by a trigger on new notifications ("now"),
// and by pg_cron for the daily and weekly digests. The database decides who gets what (mail_claim),
// checks the call's key, and never hands over a notification the member can't see.
// Secrets (set by the owner in Supabase › Edge Functions › Secrets):
//   GMAIL_USER, GMAIL_APP_PASSWORD: the Gmail account and its app password (Google › App passwords).
//   RESEND_API_KEY: the fallback, used only while the Gmail secrets are missing (it reaches only the Resend owner).
// Supabase blocks outgoing port 587, so Gmail is reached on 465 (TLS from the start).
import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const SITE = "https://divine-sunset-7d29.ml364412435.workers.dev/";
const GMAIL_USER = Deno.env.get("GMAIL_USER") || "", GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const FROM = GMAIL_USER ? `"לדעת" <${GMAIL_USER}>` : "לדעת <onboarding@resend.dev>";

// the entry page's look (kikar.html, #gate, blue-only): the landscape, a white page with an inner hairline frame,
// the "לדעת" wordmark with the motto (an image, since mail clients don't load Suez One or Noto Rashi Hebrew)
const C = { night: "#0c2230", page: "#ffffff", line: "#d3dde1", ink: "#14202b", muted: "#55636d", accent: "#17325c", orn: "#3d6a96" };
const BG = SITE + "media/landscape-1.jpg?v=2", BRAND = SITE + "media/mail-brand.png?v=1";
const SERIF = "'Frank Ruhl Libre','David Libre','David','Times New Roman',serif";
const SANS = "Assistant,'Segoe UI',Heebo,Arial,sans-serif";

type Note = { id: string; text: string; kind: string; p?: string; short?: boolean };
type Hot = { t: string; title: string; n: number };
type Row = { member_id: string; email: string; name: string; title: string; kind: "updates" | "tag" | "weekly"; prev: string | null; notes: Note[] | null; hot: Hot[] | null };

const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const noteWord = (n: number) => n === 1 ? "עדכון חדש אחד" : n + " עדכונים חדשים";

// <clip> a long message in a regular mail (not the bridge, which sends everything): cut at a word near CLIP characters,
// and the row then ends with "להמשך באתר" (its link carries the member's sign-in, see personal())
const CLIP = 1500;
function clip(t: string) {
  const s = String(t ?? "");
  if (s.length <= CLIP) return { text: s, cut: false };
  const head = s.slice(0, CLIP), at = head.search(/\s\S*$/);
  return { text: (at > CLIP * 0.8 ? head.slice(0, at) : head).trimEnd() + "…", cut: true };
}
// </clip>
// one row per update, hairlines between them, like the lists on the site
function links(list: { text: string; href: string; said?: string }[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-top:1px solid ${C.line};">` + list.map((x) => {
    const c = clip(x.text);
    return `<tr><td style="padding:12px 2px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:15px;line-height:1.6;text-align:right;"><a href="${esc(x.href)}" style="color:${C.accent};text-decoration:none;">${esc(c.text)}</a>`
      + (c.cut ? ` <a href="${esc(x.href)}" style="color:${C.accent};font-weight:600;text-decoration:underline;white-space:nowrap;">להמשך באתר</a>` : "")
      + (x.said ? saidHtml(x.said, x.href) : "") + `</td></tr>`;
  }).join("") + `</table>`;
}
const para = (html: string, color = C.ink, align = "right") => `<p style="margin:0 0 16px;font-family:${SANS};color:${color};line-height:1.75;font-size:16px;text-align:${align};">${html}</p>`;
const MOTTO = "ולא יהיה עסק כל העולם אלא לדעת את ה׳";
// the quiet note under anything the AI wrote (the same words as the site's .ai-note)
const AI_NOTE = `<p style="margin:0 0 20px;font-family:${SANS};color:${C.muted};font-size:12px;line-height:1.5;text-align:right;">התוכן נוצר על ידי AI</p>`;
// a section head, set like the gate card's heading
const label = (t: string) => `<p style="margin:4px 0 10px;font-family:${SERIF};font-weight:700;font-size:19px;color:${C.accent};">${esc(t)}</p>`;

// The updates in order (Yossi 14.11, Moshe 15.11.2026): what was written to the member first, each reply and tag with the words that were
// written, under the line that says who and where; then the marks, gathered per message: "על ההודעה שלך «…»: יוסי (לייק), משה (חידוש)".
// Every row links to its place. The words come from the message the update points to (SAID, read once per run, only messages not
// deleted or hidden), so a member reads in the mail only what the site would show them there (the notes were filtered by note_visible_to)
let SAID = new Map<string, string>();
async function saidOf(sb: any, rows: Row[]) {
  const ids = [...new Set(rows.flatMap((r) => (r.notes || []).filter((n) => n.p && n.kind !== "like").map((n) => n.p as string)))];
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from("posts").select("id,text,deleted,hidden_at").in("id", ids.slice(i, i + 100));
    if (error) { console.error("said", error.message); break; }
    for (const p of data || []) if (!p.deleted && !p.hidden_at && String(p.text || "").trim()) out.set(p.id, plainText(p.text));
  }
  return out;
}
// A reply or a tag in a chat is one line in the mail, "X הגיב לך בצ׳אט", with its link and without the words (contact 765586a6,
// 24.12.2026); and what the member already saw on the site before the mail went out (reads, 's:<chat>') is not mailed at all.
// Changes the rows in place and returns those that still have something to say
async function chatShort(sb: any, rows: Row[]): Promise<Row[]> {
  const ids = [...new Set(rows.flatMap((r) => (r.notes || []).filter((n) => n.p && (n.kind === "reply" || n.kind === "tag")).map((n) => n.p as string)))];
  if (!ids.length) return rows;
  const posts = new Map<string, { space_id: string; author: string | null; created_at: string }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from("posts").select("id,space_id,author,created_at").in("id", ids.slice(i, i + 100));
    if (error) { console.error("chat posts", error.message); return rows; }
    for (const p of data || []) posts.set(p.id, p);
  }
  const { data: sp, error: se } = await sb.from("spaces").select("id").eq("kind", "chat").in("id", [...new Set([...posts.values()].map((p) => p.space_id))]);
  if (se) { console.error("chat spaces", se.message); return rows; }
  const chats = new Set((sp || []).map((s: { id: string }) => s.id));
  if (!chats.size) return rows;
  const read = await chatReads(sb, rows.map((r) => r.member_id), [...chats] as string[]);
  const { data: pr } = await sb.from("profiles").select("id,name").in("id", [...new Set([...posts.values()].map((p) => p.author).filter(Boolean))]);
  const names = new Map<string, string>((pr || []).map((p: { id: string; name: string }) => [p.id, p.name]));
  for (const r of rows) {
    if (!r.notes) continue;
    const said = new Set<string>();
    r.notes = r.notes.flatMap((n) => {
      const p = n.p && (n.kind === "reply" || n.kind === "tag") ? posts.get(n.p) : undefined;
      if (!p || !chats.has(p.space_id)) return [n];
      if ((read.get(r.member_id + "|" + p.space_id) || 0) >= Date.parse(p.created_at)) return [];
      const key = p.space_id + "|" + p.author + "|" + n.kind;
      if (said.has(key)) return [];
      said.add(key);
      return [{ ...n, short: true, text: (names.get(p.author || "") || "עוזר AI") + (n.kind === "tag" ? " תייג אותך בצ׳אט" : " הגיב לך בצ׳אט") }];
    });
  }
  return rows.filter((r) => r.kind === "weekly" || !r.notes || r.notes.length);
}
// until when each member saw each chat: "<member>|<chat>" -> time
async function chatReads(sb: any, members: string[], chats: string[]) {
  const out = new Map<string, number>();
  const { data, error } = await sb.from("reads").select("member_id,key,read_at").in("member_id", [...new Set(members)]).in("key", chats.map((c) => "s:" + c));
  if (error) console.error("chat reads", error.message);
  for (const x of data || []) out.set(x.member_id + "|" + String(x.key).slice(2), Date.parse(x.read_at));
  return out;
}
type NoteRow = { text: string; href: string; said?: string };
function noteRows(notes: Note[]): NoteRow[] {
  const said: NoteRow[] = [], marks: NoteRow[] = [], byPost = new Map<string, { row: NoteRow; who: string[]; rest: string }>();
  for (const n of notes) {
    const href = SITE + "#n-" + n.id, at = n.kind === "like" ? n.text.indexOf(" סימן ") : -1, on = at > 0 ? n.text.indexOf(" על ההודעה שלך", at) : -1;
    if (on > at && at > 0) {
      const who = n.text.slice(0, at), what = n.text.slice(at + 6, on).replace(/[״"]/g, "").trim(), rest = n.text.slice(on + 1);
      const key = (n.p || "") + "|" + rest;
      let g = byPost.get(key);
      if (!g) { g = { row: { text: "", href }, who: [], rest }; byPost.set(key, g); marks.push(g.row); }
      g.who.push(who + " (" + what + ")");
      g.row.text = g.rest + " · " + g.who.join(", ");
      continue;
    }
    (n.kind === "like" ? marks : said).push({ text: n.text, href, said: n.p && !n.short ? SAID.get(n.p) : undefined });
  }
  return said.concat(marks);
}
// the words of a reply under its line, quiet, cut at a word near 400 letters
function saidHtml(t: string, href: string) {
  const s = String(t || ""), cut = s.length > 400, at = cut ? s.slice(0, 400).search(/\s\S*$/) : -1;
  const shown = cut ? (at > 320 ? s.slice(0, at) : s.slice(0, 400)).trimEnd() + "…" : s;
  return `<div style="margin:6px 0 0;padding:0 10px 0 0;border-right:2px solid ${C.line};color:${C.muted};font-size:14px;line-height:1.65;">${esc(shown)}`
    + (cut ? ` <a href="${esc(href)}" style="color:${C.accent};text-decoration:underline;white-space:nowrap;">להמשך באתר</a>` : "") + `</div>`;
}


// the same content as updatesMail() on the site, on the entry page's landscape: wordmark, greeting, the rows, a button
// "חידוש השבוע" (update-91, week_chiddush): the message with the most "חידוש" marks this week, from the open discussions only.
// No AI: counted by the database. Set as a short quote with a fine gold line at its side; the light markup is dropped.
type Best = { t: string; title: string; p: string; text: string; author: string; n: number };
const GOLD = "#b08d3c";
// a spoiler is the word "ספוילר" in a mail, never its words (6.12.2026)
function plainText(t: string) {
  return String(t ?? "").replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, " ספוילר ").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1").replace(/\[([^\]\n]+)\]\((https?:[^\s)]+)\)/g, "$1")
    .replace(/\*\*|__|\|\|/g, "").replace(/(^|\s)\*([^*\n]+)\*/g, "$1$2").replace(/\s+/g, " ").trim();
}
function chiddushBlock(b: Best | null) {
  if (!b || !b.t) return "";
  const c = plainText(b.text), short = c.length > 280 ? c.slice(0, 280).replace(/\s\S*$/, "") + "…" : c;
  const marks = b.n === 1 ? "סימון ״חידוש״ אחד" : b.n + " סימוני ״חידוש״";
  return label("חידוש השבוע")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr>`
    + `<td style="width:2px;background:${GOLD};"></td><td style="padding:4px 14px 4px 0;text-align:right;">`
    + `<a href="${esc(SITE + "#t-" + b.t)}" style="font-family:${SERIF};font-weight:700;font-size:16px;color:${C.accent};text-decoration:none;">${esc(b.title)}</a>`
    + `<p style="margin:6px 0 6px;font-family:${SERIF};font-size:16px;line-height:1.7;color:${C.ink};">${esc(short)}</p>`
    + `<p style="margin:0;font-family:${SANS};font-size:13px;color:${C.muted};">${esc(b.author)} · <span style="color:${GOLD};">${esc(marks)}</span></p>`
    + `</td></tr></table>`;
}
// deno-lint-ignore no-explicit-any
async function weekChiddush(sb: any): Promise<Best | null> {
  const { data, error } = await sb.rpc("week_chiddush");
  return error || !data ? null : data as Best;   // no function yet (update-91 not run) or a quiet week: the mail goes as before
}

// "ציטוט נבחר" is not an item of the weekly mail (Moshe 13.11.2026): a discussion holding one counts a little more in "הדיונים שהיו פעילים
// השבוע" instead (mail_claim, update-114)
// ״עיון ולב״ (update-119): the week's pairs of a learning message beside a message from the heart, from the shared weekly row (weekly_digests,
// written by the AI function from the public forums only and checked there: every link is a real message, every quote is written in it).
// Each quote is a full link to its message; under the pair, the sentence that ties them; the AI note under the whole
type Side = { id: string; t: string; title: string; author: string; quote: string };
type Pair = { mind: Side; heart: Side; bridge: string };
let WEEK_PAIRS: Pair[] = [];
function pairsBlock(pairs: Pair[]) {
  if (!pairs || !pairs.length) return "";
  const row = (lbl: string, x: Side) => `<tr><td style="padding:3px 0;vertical-align:top;white-space:nowrap;font-family:${SANS};font-size:13px;color:${C.muted};width:52px;">${lbl}</td>`
    + `<td style="padding:3px 0;font-family:${SERIF};font-size:16px;line-height:1.6;"><a href="${esc(SITE + "#m-" + x.id)}" style="color:${C.accent};text-decoration:none;">״${esc(x.quote)}״</a>`
    + ` <span style="font-family:${SANS};font-size:13px;color:${C.muted};">· ${esc(x.author)}</span></td></tr>`;
  return label("עיון ולב") + pairs.map((p) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;">`
    + row("בעיון:", p.mind) + row("בלב:", p.heart) + `</table>` + para(esc(p.bridge), C.muted).replace("margin:0 0 16px", "margin:0 0 14px")).join("") + AI_NOTE;
}
function letter(m: Row, parts: Row[], week = "", best: Best | null = null) {
  const hello = "שלום " + (/^הרב/.test(m.title || "") ? "הרב " : "") + m.name + ",";
  let body = "", count = 0;
  // "השבוע בבית המדרש" (update-76): the week's paragraph, written once for everyone, at the top of the weekly summary
  const weekly = week && parts.some((p) => p.kind === "weekly") ? week : "";
  // Moshe 11.11.2026: whatever the AI wrote carries a small quiet note under it, as on the site
  if (weekly) body += label("השבוע בבית המדרש") + para(esc(weekly), C.ink, "justify").replace("margin:0 0 16px", "margin:0 0 4px") + AI_NOTE;
  const pairs = parts.some((p) => p.kind === "weekly") ? WEEK_PAIRS : [];
  body += pairsBlock(pairs);
  for (const p of parts) {
    if (p.kind === "weekly") {
      body += chiddushBlock(best);
      body += label("הדיונים שהיו פעילים השבוע");
      body += links((p.hot || []).map((h) => ({ text: h.title + " · " + h.n + " הודעות", href: SITE + "#t-" + h.t })));
    } else if (p.notes && p.notes.length) {
      count += p.notes.length;
      const tagsOnly = p.notes.every((n) => n.kind === "tag");
      body += label(p.kind !== "tag" ? noteWord(p.notes.length) + " מאז המייל הקודם"
        : !tagsOnly ? "סימונים ותיוגים מהיום" : p.notes.length === 1 ? "תייגו אותך" : "תייגו אותך " + p.notes.length + " פעמים");
      body += links(noteRows(p.notes));
    }
  }
  if (!body) body = para("אין עדכונים חדשים מאז המייל הקודם.", C.muted);
  const only = parts.length === 1 ? parts[0] : null;
  const subject = only?.kind === "tag" && only.notes?.length === 1 ? only.notes[0].text
    : only?.kind === "weekly" ? "הסיכום השבועי מ״לדעת״"
    : "עדכונים מ״לדעת״ · " + noteWord(count);
  const html = page(para(esc(hello)) + body + button(SITE, "לקריאה באתר"), "המייל נשלח לחברי ״לדעת״. את תדירות המיילים משנים בעמוד הפרופיל.");
  const line = (t: string, href: string) => { const c = clip(t); return "• " + c.text + (c.cut ? " להמשך באתר" : "") + ": " + href; };
  const text = [hello, ...(weekly ? ["", "השבוע בבית המדרש", weekly, "(התוכן נוצר על ידי AI)", ""] : []),
    ...(pairs.length ? ["עיון ולב", ...pairs.flatMap((p) => ["בעיון: ״" + p.mind.quote + "״ · " + p.mind.author + ": " + SITE + "#m-" + p.mind.id,
      "בלב: ״" + p.heart.quote + "״ · " + p.heart.author + ": " + SITE + "#m-" + p.heart.id, p.bridge, ""]), "(התוכן נוצר על ידי AI)", ""] : []),
    ...(best && best.t && parts.some((p) => p.kind === "weekly") ? ["חידוש השבוע: " + best.title + " · " + best.author + ": " + SITE + "#t-" + best.t, ""] : []),
...parts.flatMap((p) => p.kind === "weekly" ? (p.hot || []).map((h) => line(h.title, SITE + "#t-" + h.t))
    : noteRows(p.notes || []).map((n) => line(n.text, n.href) + (n.said ? "\n  «" + (n.said.length > 400 ? n.said.slice(0, 400) + "…" : n.said) + "»" : ""))), "", SITE].join("\n");
  return { from: FROM, to: [m.email], subject, html, text };
}

// the one main button of a mail (Moshe, 22.11): full blue and clear, one in each mail, no arrows; every other link stays a quiet underlined link
const button = (href: string, text: string) => `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:6px auto 0;"><tr>
<td bgcolor="${C.accent}" style="border-radius:6px;background:${C.accent};"><a href="${esc(href)}" style="display:inline-block;padding:11px 28px;font-family:${SERIF};font-weight:700;font-size:17px;color:#ffffff;text-decoration:none;border-radius:6px;">${esc(text)}</a></td>
</tr></table>`;

// an invitation: the text the management wrote, line by line, justified. The join link becomes the button,
// the demonstration link the linked words "אתר ההדגמה" in its sentence, any other address a plain link,
// and the closing motto an italic quote in the ornament blue
type Invite = { id: string; email: string; subject: string | null; note: string };
function invitation(inv: Invite) {
  const url = /https?:\/\/[^\s<>"]+/g;
  const link = (u: string, t = u) => `<a href="${esc(u)}" style="color:${C.accent};text-decoration:underline;">${esc(t)}</a>`;
  const blocks = String(inv.note || "").replace(/\r/g, "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const body = blocks.map((b) => {
    if (/^https?:\/\/\S+#inv-\S+$/.test(b)) return `<div style="margin:4px 0 20px;">${button(b, "להצטרפות לבית המדרש")}</div>`;
    if (/^https?:\/\/\S+demo\.html\S*$/.test(b)) return para(link(b, "לאתר ההדגמה"));
    if (b.replace(/['׳]/g, "") === MOTTO.replace(/['׳]/g, ""))
      return `<p style="margin:24px 0 4px;font-family:${SERIF};font-style:italic;font-size:19px;line-height:1.6;color:${C.orn};text-align:center;">${esc(b)}</p>`;
    const html = b.split("\n").map((line) => {
      let out = "", last = 0;
      for (const m of line.matchAll(url)) {
        out += esc(line.slice(last, m.index)) + (/demo\.html/.test(m[0]) ? link(m[0], "אתר ההדגמה") : link(m[0]));
        last = m.index! + m[0].length;
      }
      return out + esc(line.slice(last));
    }).join("<br>");
    return para(html, C.ink, "justify");
  }).join("");
  const html = page(body, "ההזמנה נשלחה מטעם הנהלת בית המדרש ״לדעת״.");
  return { from: FROM, to: [inv.email], subject: inv.subject || "הזמנה אישית לבית המדרש ״לדעת״", html, text: inv.note };
}

// ---- the mail bridge (update-40): new posts of a space, emailed to a bridged member. Since update-283 with NO Reply-To: Gmail refuses an emoji reaction on a mail that has one,
// so a plain reply goes to the site's own address (From) and the mail bridge finds the discussion and the member by In-Reply-To / References (bridge_reply_token) ----
type BridgePost = { id?: string; by: string; text: string; at: string };
type BridgeRow = { member_id: string; email: string; name: string; prev: string; space_id: string; space_name: string; space_kind: string;
  thread_id: string | null; thread_title: string | null; token: string; posts: BridgePost[]; mk?: Record<string, string> };
// a post's writing marks (## heading, **bold**, __underline__, *italic*, ||hidden||, [word](link), {{word|note}}, "> " quotes, list dashes) are not shown raw in mail
const plain = (t: string) => String(t ?? "")
  .replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/^[ \t]*>[ \t]?/gm, "").replace(/^[ \t]*[•-][ \t]+/gm, "")
  .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, "$1").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1")
  .replace(/\|\|((?:(?!\|\|)[\s\S])+?)\|\|/g, "$1").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/(?<![*\w])\*([^*\n]+)\*(?![*\w])/g, "$1");
const stamp = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
// <bridge-thread> one place (a discussion, or a chat) is one email conversation: the same subject every time, with no counts or dates,
// and every email answers the same root Message-ID, so the mailbox groups them and the member's replies continue it
function bridgeThread(r: { space_id: string; thread_id: string | null; thread_title: string | null; space_name: string; space_kind: string }) {
  const subject = (r.thread_title || r.space_name || (r.space_kind === "chat" ? "צ׳אט פרטי" : "הודעה חדשה")) + " · לדעת";
  const root = `<bridge.${r.space_id}.${r.thread_id || "chat"}@ladaat.bridge>`;
  return { subject, inReplyTo: root, references: root };
}
// </bridge-thread>
// <bridge-parts> a bridged member may have no other way to the site, so nothing is cut: every post, in full (Moshe, 11.2026).
// Gmail clips a message whose HTML passes about 102KB, so the HTML is measured as sent (UTF-8 bytes, styles included) and the
// posts are packed into parts of at most PART_BYTES: "חלק 1 מתוך 2"..., each post whole inside one part. Only a post that alone
// does not fit is cut across parts, between words, with "המשך בחלק הבא". Every part keeps the subject and the threading, and has no Reply-To (update-283).
const PART_BYTES = 90_000;   // under Gmail's ~102KB, with room for the personal links that personal() puts in later
const bytes = (s: string) => enc.encode(s).length;
type BridgeUnit = { id?: string; by: string; at: string; text: string; cont: boolean; more: boolean };
function bridgeLetters(r: BridgeRow) {
  const where = r.thread_id ? `בפורום ״${r.space_name || "הפורום"}״, בשרשור ״${r.thread_title || ""}״`
    : r.space_kind === "chat" ? `בצ׳אט ״${r.space_name || "פרטי"}״` : `בפורום ״${r.space_name || ""}״`;
  const names = [...new Set(r.posts.map((p) => p.by))];
  const { subject, inReplyTo, references } = bridgeThread(r);
  // a chat is one line with a link, never its messages (contact 765586a6, 24.12.2026); a discussion goes in full, as below
  if (r.space_kind === "chat") {
    const who = names.length === 1 ? names[0] + " הגיב לך בצ׳אט" : names.slice(0, -1).join(", ") + " ו" + names[names.length - 1] + " הגיבו לך בצ׳אט";
    const last = r.posts[r.posts.length - 1], href = SITE + (last && last.id ? "#m-" + last.id : "");
    const html = page(para(esc(who)) + para(`<a href="${esc(href)}" style="color:${C.accent};text-decoration:underline;">לקריאה באתר</a>`),
      "המייל נשלח לפי הגדרת הנהלת בית המדרש. אפשר גם להשיב למייל הזה, והתשובה תתפרסם בצ׳אט בשמך.");
    return [{ from: FROM, to: [r.email], subject, html, text: [who, href, "", "אפשר גם להשיב למייל הזה, והתשובה תתפרסם בצ׳אט בשמך."].join("\n"),
      inReplyTo, references, messageId: `<bridge.m.${crypto.randomUUID()}@ladaat.bridge>`, ids: r.posts.map((p) => p.id).filter((x): x is string => !!x) }];
  }
  const intro = (names.length === 1 ? names[0] + " כתב/ה " : "נכתבו הודעות חדשות ") + where + ":";
  const body = (t: string) => esc(t).replace(/\r?\n/g, "<br>");
  // update-286: under each message (under its last part, when it is cut), one quiet line of marks, each a link to the confirm page. No gold, no button look: small, muted, like the line above it
  const set = r.space_kind === "chat" ? MARKS_OF_CHAT : MARKS_OF_FORUM;
  const tk = (u: { id?: string; more: boolean }) => (u.id && !u.more && r.mk && r.mk[u.id]) || "";
  const marksHtml = (u: BridgeUnit) => { const t = tk(u); return !t ? "" : `<p style="margin:6px 0 0;font-family:${SANS};font-size:13px;line-height:2.1;color:${C.muted};text-align:right;">סימון: `
    + set.map((m) => `<a href="${esc(markUrl(t, MARKS.indexOf(m) + 1))}" style="display:inline-block;margin:0 0 0 6px;padding:0 4px;color:${C.muted};text-decoration:none;white-space:nowrap;">${m} ${esc(MARK_NAMES[m])}</a>`).join(" ") + `</p>`; };
  const marksText = (u: BridgeUnit) => { const t = tk(u); return !t ? "" : "סימון ההודעה (נפתח דף אישור קצר):\n" + set.map((m) => `${MARK_NAMES[m]}: ${markUrl(t, MARKS.indexOf(m) + 1)}`).join("\n") + "\n"; };
  const anyMarks = !!(r.mk && Object.keys(r.mk).length);
  const row = (u: BridgeUnit) => `<div style="margin:0 0 18px;padding:0 14px 0 0;border-right:2px solid ${C.line};">
<p style="margin:0 0 4px;font-family:${SANS};font-size:13px;color:${C.muted};text-align:right;"><b style="color:${C.accent};">${esc(u.by)}</b> · ${esc(stamp(u.at))}${u.cont ? " · המשך" : ""}</p>
<p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.75;color:${C.ink};text-align:right;">${body(u.text)}</p>`
    + (u.more ? `<p style="margin:6px 0 0;font-family:${SANS};font-size:14px;color:${C.muted};text-align:right;">ההודעה ממשיכה בחלק הבא.</p>` : "") + marksHtml(u) + `</div>`;
  const partHead = (i: number, n: number) => n > 1 ? para(`חלק ${i} מתוך ${n}`, C.muted) : "";
  const frame = (rows: string, head: string) => page(para(esc(intro)) + head + rows
    + para("כדי להשיב, אפשר פשוט להשיב למייל הזה. התשובה תתפרסם באתר בשמך, באותו מקום." + (anyMarks ? " לסימון הודעה, אפשר ללחוץ על אחד הסימונים שמתחתיה." : ""), C.muted) + button(SITE, "לכניסה לבית המדרש"),
    "המייל נשלח לפי הגדרת הנהלת בית המדרש. תוכן שיחות פרטיות מגיע לתיבת המייל שלך. כל מי שיש לו גישה לתיבה הזאת יכול לקרוא אותו.");
  // the room a part leaves for posts, measured with the longest part heading it could carry
  const room = PART_BYTES - bytes(frame("", partHead(999, 999)));

  // each post is one unit, unless it alone is larger than a part: then it is cut between words into units that fit
  const units: BridgeUnit[] = [];
  for (const p of r.posts) {
    const full = plain(p.text), one = { id: p.id, by: p.by, at: p.at, text: full, cont: false, more: false };
    if (bytes(row(one)) <= room) { units.push(one); continue; }
    const words = full.split(/(?<=\s)/);
    const chunks: string[] = [];
    let cur = "";
    const fits = (t: string) => bytes(row({ ...one, text: t, cont: true, more: true })) <= room;
    for (let w of words) {
      while (!fits(w)) {   // a "word" longer than a part (a long link, say): cut it by characters
        let k = w.length >> 1; while (k > 1 && !fits(w.slice(0, k))) k >>= 1;
        if (cur) { chunks.push(cur); cur = ""; }
        chunks.push(w.slice(0, k)); w = w.slice(k);
      }
      if (fits(cur + w)) cur += w; else { chunks.push(cur); cur = w; }
    }
    if (cur) chunks.push(cur);
    chunks.forEach((c, i) => units.push({ id: p.id, by: p.by, at: p.at, text: c.trimEnd(), cont: i > 0, more: i < chunks.length - 1 }));
  }

  // packing: a part takes posts while they fit; the next post opens a new part
  const parts: BridgeUnit[][] = [];
  let curPart: BridgeUnit[] = [], used = 0;
  for (const u of units) {
    const b = bytes(row(u));
    if (curPart.length && used + b > room) { parts.push(curPart); curPart = []; used = 0; }
    curPart.push(u); used += b;
  }
  if (curPart.length) parts.push(curPart);

  const n = parts.length;
  return parts.map((list, i) => {
    const html = frame(list.map(row).join(""), partHead(i + 1, n));
    const text = [intro, ...(n > 1 ? [`חלק ${i + 1} מתוך ${n}`] : []), "",
      ...list.map((u) => `${u.by} · ${stamp(u.at)}${u.cont ? " · המשך" : ""}\n${u.text}\n${u.more ? "(ההודעה ממשיכה בחלק הבא)\n" : ""}${marksText(u)}`),
      "כדי להשיב, אפשר פשוט להשיב למייל הזה. התשובה תתפרסם באתר בשמך.", ...(anyMarks ? ["לסימון הודעה, אפשר ללחוץ על אחד הסימונים שמתחתיה."] : []), SITE].join("\n");
    // update-282: every mail has its own Message-ID, kept with the posts it carries (bridge_mails), so a mark can be an emoji reaction to the right mail
    // and a reaction in Gmail can be tied to the right post. The extra fields (ids, place) are not sent; mode "bridge" records them after the send.
    // update-283: no replyTo on purpose (a mail with one cannot be reacted to with an emoji in Gmail); a reply is tied to its place by In-Reply-To
    return { from: FROM, to: [r.email], subject, html, text, inReplyTo, references,
      messageId: `<bridge.m.${crypto.randomUUID()}@ladaat.bridge>`, ids: [...new Set(list.map((u) => u.id).filter((x): x is string => !!x))] };
  });
}
// </bridge-parts>

// <reaction> update-282: Gmail's emoji reaction (developers.google.com/workspace/gmail/reactions/format): a mail that answers the reacted mail (In-Reply-To = its
// Message-ID, one id) with a MIME part text/vnd.google.email-reaction+json {"emoji":"👍","version":1}, between the text/plain and the text/html fallbacks
// that other mail programs show. The reaction's sender is the site's mailbox; the reacting member's name is in the display name and in the fallback.
type ReactRow = { post_id: string; reactor: string; recipient: string; emoji: string; msgid: string; subject: string; email: string; reactor_name: string; author_name: string; snippet: string; own?: boolean };   // own (update-284): the mark is on the message the recipient wrote himself, by mail
function reactionLetter(r: ReactRow) {
  const who = (r.reactor_name || "חבר").replace(/["<>\r\n]/g, " ").trim().slice(0, 60) || "חבר";
  const line = r.own ? `${who} סימן ${r.emoji} על ההודעה שלך` : `${who} סימן ${r.emoji} על ההודעה של ${r.author_name}`;
  const quote = r.snippet ? `״${r.snippet}${r.snippet.length >= 120 ? "…" : ""}״` : "";
  const html = page(para(esc(line) + ":") + (quote ? para(esc(quote), C.muted) : "") + button(SITE, "לכניסה לבית המדרש"), "הסימון נשלח בגשר המייל של בית המדרש ״לדעת״.");
  const text = [line + ":", quote, "", SITE].filter((x, i) => x || i === 2).join("\n");
  return { from: `"${who} · לדעת" <${GMAIL_USER}>`, to: [r.email], subject: "Re: " + r.subject, html, text, inReplyTo: r.msgid, references: r.msgid,
    // nodemailer writes text/plain first, then these in order: the reaction, then the html fallback (Google: the reaction goes before the last part)
    alternatives: [{ contentType: "text/vnd.google.email-reaction+json; charset=utf-8", content: JSON.stringify({ emoji: r.emoji, version: 1 }) },
      { contentType: "text/html; charset=utf-8", content: html }] };
}
// </reaction>

// the management's summary: the numbers of the site, in sections, as rows of label and value
function reportLetter(r: { email: string; name: string; data: Record<string, unknown> }) {
  const d = r.data;
  const num = (k: string) => Number(d[k] ?? 0);
  const rows = (list: [string, string | number][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;border-top:1px solid ${C.line};">` + list.map(([a, b]) =>
    `<tr><td style="padding:9px 2px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:15px;color:${C.ink};text-align:right;">${esc(a)}</td><td style="padding:9px 2px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:15px;font-weight:600;color:${C.accent};text-align:left;white-space:nowrap;">${esc(String(b))}</td></tr>`).join("") + `</table>`;
  const hot = (d.hot || []) as { title: string; n: number }[];
  const pool = d.pool == null ? "לא הוגדרה" : num("pool") + " קרדיטים";
  const sections: [string, [string, string | number][]][] = [
    ["החברים", [["חברים בבית המדרש", num("members")], ["הצטרפו השבוע", num("new_week")], ["כתבו השבוע", num("active_week")], ["בקשות הצטרפות שממתינות", num("apps_wait")], ["הזמנות שטרם נענו", num("inv_open")], ["הזמנות שמולאו", num("inv_used")]]],
    ["הפעילות", [["הודעות השבוע", num("posts_week")], ["הודעות ב-30 הימים האחרונים", num("posts_month")], ["הודעות מאז ומעולם", num("posts_all")], ["שרשורים חדשים השבוע", num("threads_week")], ["סימוני לייק על הודעות השבוע", num("likes_week")], ["מרחבים פרטיים", num("private")]]],
    ["קרדיטים ועוזר", [["מכסה שנשארה למכירה", pool], ["יתרות החברים יחד", num("balances") + " קרדיטים"], ["קניות שנרשמו", num("bought")], ["סך הקניות", num("bought_ils") + " ₪"], ["שאלות ל-Claude ב-30 יום", num("ai_claude")], ["שאלות ל-Gemini ב-30 יום", num("ai_gemini")], ["עלות ב-30 יום", "$" + num("ai_usd")]]],
    ["מצב המערכת", [["תקלות פתוחות אצל עוזר הבאגים", num("bugs_open")], ["שגיאות שנרשמו השבוע", num("errors_week")], ["חברים בגשר המייל", num("bridged")], ["מיילים שיצאו היום", num("mails_today")]]],
  ];
  const body = para(esc("שלום " + r.name + ", זהו מצב האתר ברגע זה.")) +
    sections.map(([t, l]) => label(t) + rows(l)).join("") +
    (hot.length ? label("הדיונים הפעילים השבוע") + links(hot.map((h) => ({ text: h.title + " · " + h.n + " הודעות", href: SITE }))) : "") +
    button(SITE, "לכניסה לבית המדרש");
  const text = sections.map(([t, l]) => t + "\n" + l.map(([a, b]) => a + ": " + b).join("\n")).join("\n\n");
  return { from: FROM, to: [r.email], subject: "סיכום מצב האתר · לדעת", html: page(body, "המייל נשלח למנהלי ״לדעת״ בלבד. כולל מספרים בלבד, ללא תוכן ממרחבים פרטיים."), text };
}

// the entry page's landscape, the white page with its hairline frame, the wordmark, then the content
function page(inner: string, foot: string) {
  return `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<link href="https://fonts.googleapis.com/css2?family=Assistant:wght@400;600&family=Frank+Ruhl+Libre:wght@500;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.night}" background="${BG}" style="background-color:${C.night};background-image:url('${BG}');background-position:center center;background-size:cover;background-repeat:no-repeat;">
<tr><td class="scene" align="center" style="padding:48px 24px 44px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="rtl" style="max-width:680px;background:${C.page};border-radius:10px;box-shadow:0 30px 80px rgba(0,10,20,.45);">
<tr><td style="padding:12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:6px;">
<tr><td class="frame" style="padding:38px 48px 32px;text-align:right;direction:rtl;">
<div style="text-align:center;margin:0 0 26px;"><img class="brand" src="${BRAND}" width="300" alt="לדעת" style="display:block;margin:0 auto;width:300px;max-width:100%;height:auto;border:0;font-family:${SERIF};font-size:30px;font-weight:700;color:${C.accent};"></div>
${inner}
<p style="margin:26px 0 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">${esc(foot)}</p>
</td></tr></table>
</td></tr></table>
</td></tr></table></body></html>`;
}

// a free-text notice from the management (update-51.sql): the text as written, in blocks and lines, addresses made links, everything escaped
function noticeLetter(to: string, subject: string, text: string, link = "") {
  const url = /https?:\/\/[^\s<>"]+/g;
  const blocks = String(text || "").replace(/\r/g, "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const body = blocks.map((b) => para(b.split("\n").map((line) => {
    let out = "", last = 0;
    for (const m of line.matchAll(url)) {
      out += esc(line.slice(last, m.index)) + `<a href="${esc(m[0])}" style="color:${C.accent};text-decoration:underline;">${esc(m[0])}</a>`;
      last = m.index! + m[0].length;
    }
    return out + esc(line.slice(last));
  }).join("<br>"), C.ink, "justify")).join("");
  return { from: FROM, to: [to], subject, html: page(body + (link ? button(link, "לצפייה") : ""), "המייל נשלח מטעם הנהלת בית המדרש ״לדעת״.", true),
    text: String(text) + (link ? "\n\n" + link : "") };
}
// the confirmation of a discussion opened by mail (update-267): the title, and a link to it, as an answer to the member's own mail
function topicLetter(to: string, name: string, title: string, thread: string, ref: string) {
  const link = SITE + "#t-" + thread;
  const head = (name ? "שלום " + name + ",\n" : "") + "הדיון שפתחת במייל נפתח בבית המדרש:";
  const tail = "הוא נמצא בפורום כמו כל דיון, ותגובות עליו יגיעו אליך כרגיל. אם לא אתה שלחת את המייל הזה, כדאי להחליף את הכתובת לפתיחת דיון בהגדרות המייל שבאתר.";
  const body = para(esc(head).replace(/\n/g, "<br>"), C.ink, "right") + para("<b>" + esc(title) + "</b>", C.accent, "right") + button(link, "לדיון") + para(esc(tail), C.muted, "right");
  return { from: FROM, to: [to], subject: "נפתח דיון: " + title.slice(0, 120), html: page(body, "המייל נשלח מבית המדרש ״לדעת״, כי פתחת דיון במייל."),
    text: head + "\n" + title + "\n" + link + "\n\n" + tail, ...(ref ? { inReplyTo: ref, references: ref } : {}) };
}
// <simcha-letter> the mazal tov mail to the one whose simcha it is (update-280, Moshe 19.12.2026): the same words as the site's card (11-home-glance.js,
// simchaHead and simchaParts): the head "מזל טוב לר׳ <name> <occasion>" (no second "מזל טוב" when the wording already says it), under it the blessing, then a button.
type SimchaRow = { simcha_id: string; member_id: string; name: string; email: string; text: string };
function simchaLetter(r: SimchaRow) {
  const t = String(r.text ?? "").trim(), i = t.search(/[.!?](\s|$)/);
  const [occasion, wish] = i > 0 && i < t.length - 1 ? [t.slice(0, i + 1), t.slice(i + 1).trim()] : [t, ""];
  const name = String(r.name ?? "").replace(/\s+/g, " ").trim();
  const head = ((/מזל טוב/.test(occasion) ? "" : "מזל טוב ") + "לר׳ " + name + " " + occasion).trim();
  const body = label(head).replace("margin:4px 0 10px;", "margin:4px 0 14px;") + (wish ? para(esc(wish), C.ink, "right") : "") + button(SITE, "לכניסה לבית המדרש");
  return { from: FROM, to: [String(r.email).trim().toLowerCase()], subject: head.replace(/[.!?]+$/, "").slice(0, 150),
    html: page(body, "המייל נשלח כי פורסמה באתר בשורה טובה שלך. את המיילים אפשר לכבות בעמוד הפרופיל."),
    text: head + (wish ? "\n\n" + wish : "") + "\n\n" + SITE };
}
// </simcha-letter>
// the sign-in mail for a member's extra address (update-281): a link that signs in to the member's own account, valid for an hour. No name in it
// (a mistyped address must not learn who it is), and nothing else of the member
function altLoginLetter(to: string, link: string) {
  const head = "ביקשת להיכנס לבית המדרש ״לדעת״ מהכתובת הזו. הקישור למטה פותח את הכניסה, והוא תקף לשעה אחת.";
  const tail = "אם לא ביקשת להיכנס, אפשר להתעלם מהמייל. בלי הקישור הזה איש אינו נכנס.";
  const body = para(esc(head), C.ink, "right") + button(link, "כניסה לבית המדרש") + para(esc(tail), C.muted, "right");
  return { from: FROM, to: [to], subject: "קישור כניסה · לדעת", html: page(body, "המייל נשלח מבית המדרש ״לדעת״, כי התבקשה כניסה מהכתובת הזו."), text: head + "\n" + link + "\n\n" + tail };
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// ---------- the personal link in every mail (Moshe, 10.11.2026) ----------
// A member who opens the site from one of our mails comes in without typing the password again. Each link to the site in a member's mail
// carries ?li=<token>: the member's id, an expiry 7 days on (LINK_DAYS) and a purpose, signed (HMAC-SHA256) with LOGIN_LINK_SECRET, a secret of
// this function that never reaches a browser. The site sends the token back ("login" below), and gets a one-time sign-in for that member
// only if the signature, the expiry and the purpose hold and the member was not removed. A wrong or old token gets nothing, quietly.
// The token is never written to a log. Without the secret, mails go out as before, with plain links.
const LINK_SECRET = Deno.env.get("LOGIN_LINK_SECRET") || "", LINK_DAYS = 7;   // a week (was 30): a mail that reaches other hands opens the account for less time
const enc = new TextEncoder();
const b64u = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
let linkKey: CryptoKey | null = null;
async function sign(data: string) {
  linkKey = linkKey || await crypto.subtle.importKey("raw", enc.encode(LINK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", linkKey, enc.encode(data))));
}
async function loginToken(member: string, secs = LINK_DAYS * 86400) {
  if (!LINK_SECRET || !/^[0-9a-f-]{36}$/i.test(member)) return "";
  const p = b64u(enc.encode(JSON.stringify({ m: member, e: Math.floor(Date.now() / 1000) + secs, p: "mail" })));
  return p + "." + await sign(p);
}
// the member it names, or null: a bad signature, an old token, another purpose
async function checkToken(t: string) {
  if (!LINK_SECRET || typeof t !== "string" || t.length > 600) return null;
  const [p, sig] = t.split(".");
  if (!p || !sig) return null;
  const good = await sign(p);
  if (good.length !== sig.length) return null;
  let diff = 0; for (let i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return null;
  try {
    const o = JSON.parse(new TextDecoder().decode(unb64u(p)));
    return o && o.p === "mail" && typeof o.m === "string" && +o.e > Date.now() / 1000 ? String(o.m) : null;
  } catch { return null; }
}
// every link to the site's own pages in this mail becomes the member's own (the images, under media/, stay as they are)
const SITE_LINK = new RegExp(SITE.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "(?=#|\"|'|<|\\s|$)", "g");
async function personal<T extends { html: string; text: string }>(mail: T, member?: string | null): Promise<T> {
  const t = member ? await loginToken(member) : "";
  if (!t) return mail;
  const to = SITE + "?li=" + t;
  return { ...mail, html: mail.html.replace(SITE_LINK, to), text: mail.text.replace(SITE_LINK, to) };
}

// <mark-link> update-286: the mark buttons under each message of a bridge mail. A button is a link to the site's own small page (mark.html) that carries a token for ONE member
// and ONE message, signed with the same secret (HMAC-SHA256, 128 bits kept) but another purpose, so it can never be used as a sign-in link and a sign-in link can never mark.
// 37 bytes (version, member, message, expiry 60 days on) + 16 bytes of signature, in base64url: 71 characters. The emoji is not in the token (the member may choose any of his marks);
// it is the link's own number (e = 1..9, MARKS). Opening the link writes nothing: the page asks for one click, and only that POST (mode "mark") is checked and written (bridge_mark_link).
const MARKS = ["👍", "🙏", "💡", "❤️", "😮", "💪", "😊", "😢", "🤝"];   // the link's e = the place here + 1; the nine marks of the site
const MARK_NAMES: Record<string, string> = { "👍": "לייק", "🙏": "יישר כח", "💡": "חידוש", "❤️": "מסכים", "😮": "צריך עיון", "💪": "בריונות", "😊": "חיוך", "😢": "עצוב", "🤝": "ישר-כוח" };
const MARKS_OF_FORUM = ["👍", "🙏", "💡", "❤️", "😮", "💪"], MARKS_OF_CHAT = ["👍", "💪", "😊", "😮", "😢", "🤝"];   // the sets the site shows in a forum and in a chat
const MARK_DAYS = 60, UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidBytes = (u: string) => Uint8Array.from(u.replace(/-/g, "").match(/../g)!.map((h) => parseInt(h, 16)));
const bytesUuid = (b: Uint8Array) => { const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
async function markMac(body: Uint8Array) {
  linkKey = linkKey || await crypto.subtle.importKey("raw", enc.encode(LINK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const all = new Uint8Array(5 + body.length); all.set(enc.encode("mark|")); all.set(body, 5);
  return new Uint8Array(await crypto.subtle.sign("HMAC", linkKey, all)).slice(0, 16);
}
async function markToken(member: string, post: string, secs = MARK_DAYS * 86400) {
  if (!LINK_SECRET || !UUID_RE.test(member) || !UUID_RE.test(post)) return "";
  const b = new Uint8Array(37); b[0] = 2; b.set(uuidBytes(member), 1); b.set(uuidBytes(post), 17);
  new DataView(b.buffer).setUint32(33, Math.floor(Date.now() / 1000) + secs);
  const out = new Uint8Array(53); out.set(b); out.set(await markMac(b), 37);
  return b64u(out);
}
// the member and the message it names, or null: a bad signature, an old token, another purpose
async function checkMarkToken(t: string) {
  if (!LINK_SECRET || typeof t !== "string" || !/^[A-Za-z0-9_-]{71}$/.test(t)) return null;
  let all: Uint8Array;
  try { all = unb64u(t); } catch { return null; }
  if (all.length !== 53 || all[0] !== 2) return null;
  const b = all.slice(0, 37), mac = await markMac(b);
  let diff = 0; for (let i = 0; i < 16; i++) diff |= mac[i] ^ all[37 + i];
  if (diff) return null;
  if (new DataView(b.buffer).getUint32(33) <= Date.now() / 1000) return null;
  return { member: bytesUuid(b.slice(1, 17)), post: bytesUuid(b.slice(17, 33)) };
}
// the links of one bridge row: a token per message, kept in row.mk (message id -> token). No secret, or an old row without message ids: no buttons, and the mail goes out as before
async function markTokens(r: { member_id: string; posts: { id?: string }[] }) {
  const mk: Record<string, string> = {};
  for (const p of r.posts) if (p.id && !mk[p.id]) { const t = await markToken(r.member_id, p.id); if (t) mk[p.id] = t; }
  return mk;
}
const markUrl = (t: string, e: number) => SITE + "mark?t=" + t + "&e=" + e;
// </mark-link>

// <offer-link> update-288: the bridge offer. The mail to a member who has not been in for 14 days holds ONE link, to the site's small page (bridge.html), that carries a token for ONE member,
// signed with the same secret (HMAC-SHA256, 128 bits kept) but another purpose ("offer|"), so it opens nothing else and no other token opens it. 21 bytes (version 3, member, expiry 30 days on)
// + 16 of signature, in base64url: 50 characters. Opening the page writes nothing (mail programs and filters open links by themselves); the member's click on one of the two buttons posts
// here (mode "offer", answer on or off), and only that is checked and written (bridge_offer_answer).
const OFFER_DAYS = 30;
async function offerMac(body: Uint8Array) {
  linkKey = linkKey || await crypto.subtle.importKey("raw", enc.encode(LINK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const all = new Uint8Array(6 + body.length); all.set(enc.encode("offer|")); all.set(body, 6);
  return new Uint8Array(await crypto.subtle.sign("HMAC", linkKey, all)).slice(0, 16);
}
async function offerToken(member: string, secs = OFFER_DAYS * 86400) {
  if (!LINK_SECRET || !UUID_RE.test(member)) return "";
  const b = new Uint8Array(21); b[0] = 3; b.set(uuidBytes(member), 1);
  new DataView(b.buffer).setUint32(17, Math.floor(Date.now() / 1000) + secs);
  const out = new Uint8Array(37); out.set(b); out.set(await offerMac(b), 21);
  return b64u(out);
}
// the member it names, or null: a bad signature, an old token, another purpose
async function checkOfferToken(t: string) {
  if (!LINK_SECRET || typeof t !== "string" || !/^[A-Za-z0-9_-]{50}$/.test(t)) return null;
  let all: Uint8Array;
  try { all = unb64u(t); } catch { return null; }
  if (all.length !== 37 || all[0] !== 3) return null;
  const b = all.slice(0, 21), mac = await offerMac(b);
  let diff = 0; for (let i = 0; i < 16; i++) diff |= mac[i] ^ all[21 + i];
  if (diff) return null;
  if (new DataView(b.buffer).getUint32(17) <= Date.now() / 1000) return null;
  return { member: bytesUuid(b.slice(1, 17)) };
}
const offerUrl = (t: string) => SITE + "bridge?t=" + t;
type OfferRow = { member_id: string; name: string; email: string };
// the words of the offer (the spirit: משרד/רוח; one member, masculine, nothing to prove; the exposure of the bridge, plainly; and how it is stopped, since a member has no switch of his own)
function offerWords(r: OfferRow, url: string) {
  const first = String(r.name ?? "").trim().split(/\s+/)[0] || "";
  const paras = [
    (first ? "שלום " + first + "," : "שלום,"),
    "כבר כמה שבועות לא ראינו אותך בבית המדרש, ואין בזה שום חובה.",
    "אם נוח לך יותר דרך המייל, אפשר להפעיל את גשר המייל: הדיונים, הפורומים והשיחות שלך מגיעים אליך לתיבה, ותשובה רגילה למייל נרשמת באתר בשמך, באותו מקום.",
    "כדאי לדעת: גם תוכן של שיחות פרטיות מגיע לתיבת המייל, ולכן הגשר מתאים כשהתיבה היא רק שלך. בשבת ובחג הוא שקט.",
    "להפעלה, או כדי לומר ״לא, תודה״ (ההצעה לא תחזור בחודשיים הקרובים):",
  ];
  const tail = "להפסקת הגשר אחר כך אפשר לפנות להנהלה, דרך ״פנייה להנהלה״ באתר או בתשובה למייל הזה.";
  return { first, paras, tail, text: paras.join("\n\n") + "\n" + url + "\n\n" + tail + "\n\nבברכה,\nבית המדרש לדעת" };
}
function offerLetter(r: OfferRow, url: string) {
  const w = offerWords(r, url);
  const body = w.paras.map((t) => para(esc(t), C.ink, "right")).join("") + button(url, "להפעלה או לדחייה") + para(esc(w.tail), C.muted, "right") + para("בברכה,<br>בית המדרש לדעת", C.ink, "right");
  return { from: FROM, to: [String(r.email).trim().toLowerCase()], subject: "אפשר לקבל את בית המדרש גם במייל",
    html: page(body, "המייל נשלח פעם אחת, כי לא נכנסת לבית המדרש כמה שבועות. אין צורך לענות."), text: w.text };
}
// </offer-link>

// a call to the AI function, server to server, with the service key (only the functions hold it); null when it fails
async function askAI(payload: unknown): Promise<Record<string, unknown> | null> {
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 90_000);
    const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/ai", { method: "POST", signal: ctl.signal,
      headers: { Authorization: "Bearer " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify(payload) }).finally(() => clearTimeout(timer));
    const j = await r.json().catch(() => null);
    if (!r.ok) { console.error("ai", r.status, j?.error || ""); return null; }
    return j;
  } catch (e) { console.error("ai", String(e)); return null; }
}
// the shared week's paragraph (update-76), the fallback for a member whose own was not made in time: the one already written today,
// or the AI function writes it now. Anything that goes wrong only leaves it out: the weekly mail goes as before.
// deno-lint-ignore no-explicit-any
async function weekParagraph(sb: any): Promise<string> {
  const period = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const { data: have, error } = await sb.from("weekly_digests").select("data, hidden").eq("period", period).maybeSingle();
  if (error) return "";   // no table yet (update-76 not run)
  if (have) { WEEK_PAIRS = have.hidden ? [] : (Array.isArray(have.data?.pairs) ? have.data.pairs : []); return have.hidden ? "" : String(have.data?.text || ""); }
  const j = await askAI({ kind: "weekly" });
  const dj = j?.data as { text?: string; pairs?: Pair[] } | undefined;
  WEEK_PAIRS = Array.isArray(dj?.pairs) ? dj.pairs : [];
  return String(dj?.text || "");
}
// each member's own paragraph for this week (update-77), written ahead in their time slot; a missing table or row only means none
// deno-lint-ignore no-explicit-any
async function personalParagraphs(sb: any, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const period = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const { data, error } = await sb.from("weekly_personal").select("member_id, text").eq("period", period).in("member_id", ids);
  if (error) return out;
  for (const r of data || []) if (r.text) out.set(String(r.member_id), String(r.text));
  return out;
}

const EMAIL = /^[^\s@<>"',;:()\[\]\\]{1,64}@[^\s@<>"',;:()\[\]\\]{1,190}\.[^\s@<>"',;:()\[\]\\]{2,24}$/;
const DAILY = 95;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  let body: { mode?: string; member?: string | null; key?: string; subject?: string; text?: string; members?: unknown; extra?: unknown; send?: boolean };
  try { body = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
  const mode = String(body.mode || "");
  if (mode === "login") {
    const sb0 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const member = await checkToken(String((body as { t?: string }).t || ""));
    if (!member) return reply({ ok: false });
    const { data: prof } = await sb0.from("profiles").select("id, email, removed_at, is_admin").eq("id", member).maybeSingle();
    // the management signs in with its password only: a link in a mail never opens an admin account
    if (!prof || prof.removed_at || prof.is_admin || !prof.email) return reply({ ok: false });
    const { data: link, error: le } = await sb0.auth.admin.generateLink({ type: "magiclink", email: prof.email });
    if (le || !link?.properties?.hashed_token) { console.error("login link", le?.message || "no token"); return reply({ ok: false }); }
    return reply({ ok: true, member, token_hash: link.properties.hashed_token });
  }
  // update-286: one click on a mark button of a bridge mail (the confirm page, mark.html, posts here). The token names the member and the message and is checked first; nothing is
  // written without it. Never a sign-in: the answer holds no session, only whether it was marked and the message's id (for the page's link back). The reasons stay in the bridge log.
  if (mode === "mark") {
    const b = body as { t?: string; e?: number };
    const tk = await checkMarkToken(String(b.t || "")), ei = Number(b.e);   // a whole number only: 1.5 is no mark
    if (!tk || !Number.isInteger(ei) || ei < 1 || ei > MARKS.length) return reply({ ok: false, code: "bad" });
    const { data, error } = await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).rpc("bridge_mark_link", { m_id: tk.member, p_id: tk.post, em_in: MARKS[ei - 1] });
    if (error) { console.error("mark", error.message); return reply({ ok: false, code: "error" }); }
    const d = (data || {}) as { ok?: boolean; reason?: string; post?: string };
    if (d.ok) return reply({ ok: true, code: "done", post: d.post });
    const code = d.reason === "כבר מסומן" ? "already" : d.reason === "יותר מדי סימונים" ? "limit" : d.reason === "שבת וחג" ? "quiet" : "closed";
    return reply({ ok: false, code, ...(code === "already" && d.post ? { post: d.post } : {}) });
  }
  // update-288: the answer to the bridge offer (the page bridge.html posts here after the member's own click). The token is checked first; nothing is written without it.
  // Never a sign-in: the answer holds no session. The reasons stay in the database; the page gets a code only
  if (mode === "offer") {
    const b = body as { t?: string; a?: string };
    const tk = await checkOfferToken(String(b.t || "")), ans = b.a === "on" || b.a === "off" ? b.a : "";
    if (!tk || !ans) return reply({ ok: false, code: "bad" });
    const { data, error } = await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).rpc("bridge_offer_answer", { m: tk.member, ans });
    if (error) { console.error("offer", error.message); return reply({ ok: false, code: "error" }); }
    const d = (data || {}) as { ok?: boolean; reason?: string; already?: boolean; answer?: string };
    if (d.ok) return reply({ ok: true, code: d.already ? "already" : ans });
    return reply({ ok: false, code: d.reason === "הגשר כבר פועל" ? "running" : d.reason === "הגשר כובה בידי ההנהלה" ? "managed" : "closed" });
  }
  // the personal paragraphs of the weekly mail (update-77), a few each run: the database names the members whose time slot came,
  // and the AI function writes them one by one on the free model. It sends no mail.
  if (mode === "weekprep") {
    const sb1 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await sb1.rpc("weekly_personal_due", { key: body.key || "", n: 3 });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const out: unknown[] = [];
    for (const row of (data || []) as Record<string, unknown>[]) {
      const r = await askAI({ kind: "weekly_personal", row });
      out.push(r);
      if (!r || (r as { quota?: boolean; busy?: boolean; error?: unknown }).quota || (r as { busy?: boolean }).busy) break;   // the next run goes on
    }
    return Response.json({ asked: out.length, results: out });
  }
  if (!["now", "day", "week", "test", "invite", "bridge", "report", "notice", "direct", "topic", "simcha", "altlogin", "react", "bridgeoffer"].includes(mode)) return new Response("bad mode", { status: 400 });
  // "direct" is refused without the vault key before anything else is said
  if (mode === "direct") {
    const st = await createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).rpc("bridge_status", { key: String(body.key || "") });
    if (!body.key || st.error) return reply({ error: "מפתח לא תקין" }, 403);
  }
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const gmail = !!(GMAIL_USER && GMAIL_PASS);
  if (!gmail && !resendKey) return new Response("no mail account: set GMAIL_USER and GMAIL_APP_PASSWORD", { status: 500 });

  // sends each email; returns the indexes of the ones that were refused
  async function deliver(mails: { from: string; to: string[]; subject: string; html: string; text: string; replyTo?: string; inReplyTo?: string; references?: string; messageId?: string;
    alternatives?: { contentType: string; content: string }[] }[]) {
    const bad: number[] = [];
    let why = "";
    if (gmail) {
      // one connection for the whole run, one message per address
      const smtp = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, pool: true, maxConnections: 1,
        auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
      for (let i = 0; i < mails.length; i++) {
        const m = mails[i];
        try { await smtp.sendMail({ from: m.from, to: m.to[0], subject: m.subject, ...(m.alternatives ? {} : { html: m.html }), text: m.text, ...(m.replyTo ? { replyTo: m.replyTo } : {}),
          ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: m.references || m.inReplyTo } : {}),
          ...(m.messageId ? { messageId: m.messageId } : {}), ...(m.alternatives ? { alternatives: m.alternatives } : {}) }); }
        catch (e) { console.error("gmail", String(e)); bad.push(i); why = String(e); }
      }
      smtp.close();
    } else {
      // Resend takes up to 100 emails in one batch call
      for (let i = 0; i < mails.length; i += 100) {
        const r = await fetch("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
          // Resend takes the threading as plain headers
          body: JSON.stringify(mails.slice(i, i + 100).map(({ inReplyTo, references, messageId: _id, alternatives: _alt, ...m }) =>
            inReplyTo ? { ...m, headers: { "In-Reply-To": inReplyTo, "References": references || inReplyTo } } : m)),
        });
        if (!r.ok) { why = "resend " + r.status + " " + (await r.text()).slice(0, 120); console.error(why); for (let j = i; j < Math.min(i + 100, mails.length); j++) bad.push(j); }
      }
    }
    // a refused mail is tried again by the next run, and also written down, so the management's check (משרדמנהלבדיקה.sql) sees it.
    // Without addresses: the error's text loses anything shaped like one
    if (bad.length) {
      try {
        const { data: ad } = await sb.from("profiles").select("id").eq("is_admin", true).order("id").limit(1).maybeSingle();
        if (ad?.id) await sb.from("client_errors").insert({ member_id: ad.id, message: "[mail] " + mode + " failed",
          place: (bad.length + " of " + mails.length + ": " + why.replace(/[^s<>"']+@[^s<>"']+/g, "<address>")).slice(0, 200) });
      } catch (e) { console.error("note mail failure", String(e)); }
    }
    return bad;
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // sign-in from a member's extra address (update-281, Moshe 19.12.2026), asked from the sign-in page by anyone. The answer is always the same,
  // sent at once, whatever the address is: the work (look up, take a place in the day's mails, send) runs after it, so neither the words nor the
  // time say whether the address is registered. alt_login_take (the database, service key only) answers only for a registered address of an active member
  // outside the management, not on Shabbat or Yom Tov, once a minute and ten a day for the address; anything else is nothing, quietly.
  if (mode === "altlogin") {
    const to = String((body as { email?: unknown }).email ?? "").trim().toLowerCase();
    const work = (async () => {
      if (!LINK_SECRET || to.length > 254 || !EMAIL.test(to)) return;
      const { data: member, error } = await sb.rpc("alt_login_take", { p_email: to });
      if (error || !member) return;
      const t = await loginToken(String(member), 3600);
      if (!t) { await sb.rpc("notice_refund", { cnt: 1 }); return; }
      const bad = await deliver([altLoginLetter(to, SITE + "?li=" + t)]);
      if (bad.length) await sb.rpc("notice_refund", { cnt: 1 });
    })().catch((e) => console.error("altlogin", String(e)));
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(work); else await work;
    return reply({ ok: true });
  }

  // the management's free-text notice. Allowed ONLY for a signed-in admin: the caller's JWT is checked here and profiles.is_admin is read from the database,
  // never taken from the page. The member addresses are looked up here from member ids; the free addresses are validated. All or nothing: if the
  // list does not fit what is left of today's shared 95 mails (mail_count), nothing is sent. Not on Shabbat or a holiday (is_quiet).
  if (mode === "notice") {
    if (!gmail) return reply({ error: "שליחה חופשית דורשת את חשבון ה-Gmail של האתר" }, 500);
    let me: string | undefined;
    if (body.key) {
      // the site's manager, through notice_call() in the database (update-52.sql): the vault key stands in for a signed-in admin, and the log names the first admin
      const st = await sb.rpc("bridge_status", { key: body.key });
      if (st.error) return reply({ error: "מפתח לא תקין" }, 403);
      const { data: ad } = await sb.from("profiles").select("id").eq("is_admin", true).order("id").limit(1).maybeSingle();
      me = ad?.id;
      if (!me) return reply({ error: "לא נמצא מנהל" }, 500);
    } else {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
      const { data: u } = jwt ? await sb.auth.getUser(jwt) : { data: null };
      me = u?.user?.id;
      if (!me) return reply({ error: "צריך להיות מחובר" }, 401);
      const { data: prof } = await sb.from("profiles").select("id, is_admin").eq("id", me).maybeSingle();
      if (!prof || !prof.is_admin) return reply({ error: "רק מנהלי בית המדרש יכולים לשלוח מייל חופשי" }, 403);
    }
    const subject = String(body.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 150), text = String(body.text ?? "").trim();
    if (!subject) return reply({ error: "חסר נושא" }, 400);
    if (!text || text.length > 8000) return reply({ error: text ? "הטקסט ארוך מדי (עד 8000 תווים)" : "חסר טקסט" }, 400);
    const ids = Array.isArray(body.members) ? [...new Set(body.members.map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 300) : [];
    const free = Array.isArray(body.extra) ? body.extra.map((x) => String(x).trim().toLowerCase()) : [];
    const badAddr = free.filter((x) => x.length > 254 || !EMAIL.test(x));
    if (badAddr.length) return reply({ error: "כתובת לא תקינה: " + badAddr.slice(0, 3).join(", ") }, 400);
    const emails = new Set<string>(free);
    if (ids.length) {
      // a member the management removed (update-66) gets no notice, also through notice_call
      const { data: ps } = await sb.from("profiles").select("email").in("id", ids).is("removed_at", null);
      for (const p of ps || []) { const e = String(p.email || "").trim().toLowerCase(); if (EMAIL.test(e)) emails.add(e); }
    }
    const list = [...emails];
    if (!list.length) return reply({ error: "לא נבחרו נמענים" }, 400);
    if (list.length > DAILY) return reply({ error: "יותר מדי נמענים. המכסה היומית היא " + DAILY, remaining: DAILY }, 409);
    const dry = body.send !== true;
    const { data: r, error: re } = await sb.rpc("notice_reserve", { who: me, cnt: list.length, subj: subject, dry });
    if (re) { console.error("notice_reserve", re.message); return reply({ error: "בדיקת המכסה נכשלה" }, 500); }
    // urgent (update-192, serious_scan): only through the vault key, and only to the management, a critical alert (sign-in broken for many)
    // goes out also on Shabbat and Yom Tov. It is written to admin_log; the day's count is not touched then.
    const urgent = !!body.key && (body as { urgent?: unknown }).urgent === true && r?.why === "quiet";
    if (!r?.ok && !urgent) {
      return reply(r?.why === "quiet" ? { error: "עכשיו שבת או חג, ואין שולחים מיילים. אפשר לנסות אחרי צאת החג.", quiet: true, remaining: r?.room ?? 0 }
        : { error: "נשארו להיום " + (r?.room ?? 0) + " מיילים בלבד, ובקשת " + list.length + ". לא נשלח כלום.", remaining: r?.room ?? 0 }, 409);
    }
    if (urgent && !dry) {
      const { data: adm } = await sb.from("profiles").select("email").eq("is_admin", true).is("removed_at", null);
      const admins = new Set((adm || []).map((p) => String(p.email || "").trim().toLowerCase()));
      if (list.some((x) => !admins.has(x))) return reply({ error: "התראה דחופה רק להנהלה" }, 403);
      await sb.from("admin_log").insert({ by_member: me, text: "התראה דחופה בשבת או בחג: ״" + subject.slice(0, 120) + "״" });
    }
    if (dry) return reply({ ok: true, recipients: list.length, remaining: r.room });
    // a member's address gets the member's own links; an address that is no member's, plain ones
    const idOf = new Map<string, string>();
    if (ids.length) { const { data: ps2 } = await sb.from("profiles").select("id, email").in("id", ids).is("removed_at", null); for (const p of ps2 || []) idOf.set(String(p.email || "").trim().toLowerCase(), p.id); }
    const mails = await Promise.all(list.map((to) => personal(noticeLetter(to, subject, text), idOf.get(to))));
    const bad = await deliver(mails);
    if (bad.length && !urgent) await sb.rpc("notice_refund", { cnt: bad.length });
    return reply({ ok: true, sent: mails.length - bad.length, failed: bad.length, failedTo: bad.map((i) => list[i]), remaining: r.room });
  }

  // one mail from the site's own account (Moshe, 19.11: "כל ההודעות מטעם האתר צריכות להישלח מהמייל של לדעת"), for the management only:
  // the vault key (site/tools/mail-direct.js reads it with the management's access key), never a member's sign-in. One address, a subject,
  // plain text and an optional link, in the site's layout. Like notice: not on Shabbat or a holiday, inside the day's 95, written to admin_log.
  // Without send:true it only checks (dry run).
  if (mode === "direct") {
    if (!gmail) return reply({ error: "שליחה ישירה דורשת את חשבון ה-Gmail של האתר" }, 500);
    const { data: ad } = await sb.from("profiles").select("id").eq("is_admin", true).order("id").limit(1).maybeSingle();
    if (!ad?.id) return reply({ error: "לא נמצא מנהל" }, 500);
    const b = body as { to?: unknown; link?: unknown };
    const to = String(b.to ?? "").trim().toLowerCase();
    if (to.length > 254 || !EMAIL.test(to)) return reply({ error: "כתובת לא תקינה" }, 400);
    const subject = String(body.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 150), text = String(body.text ?? "").trim();
    if (!subject) return reply({ error: "חסר נושא" }, 400);
    if (!text || text.length > 8000) return reply({ error: text ? "הטקסט ארוך מדי (עד 8000 תווים)" : "חסר טקסט" }, 400);
    const link = String(b.link ?? "").trim();
    if (link && (link.length > 500 || !/^https:\/\/[^\s<>"]+$/.test(link))) return reply({ error: "קישור לא תקין (רק https)" }, 400);
    const dry = body.send !== true;
    const { data: r, error: re } = await sb.rpc("notice_reserve", { who: ad.id, cnt: 1, subj: subject, dry });
    if (re) { console.error("notice_reserve", re.message); return reply({ error: "בדיקת המכסה נכשלה" }, 500); }
    if (!r?.ok) return reply(r?.why === "quiet" ? { error: "עכשיו שבת או חג, ואין שולחים מיילים.", quiet: true } : { error: "המכסה של היום נגמרה", remaining: r?.room ?? 0 }, 409);
    if (dry) return reply({ ok: true, dry: true, remaining: r.room });
    const { data: mem } = await sb.from("profiles").select("id").eq("email", to).is("removed_at", null).maybeSingle();
    // a member's extra sign-in address (update-281) gets the member's own link too, so the site opens signed in (Moshe 19.12.2026)
    const { data: alt } = mem?.id ? { data: null } : await sb.from("login_emails").select("member_id").eq("email", to).maybeSingle();
    const bad = await deliver([await personal(noticeLetter(to, subject, text, link), mem?.id || alt?.member_id)]);
    if (bad.length) await sb.rpc("notice_refund", { cnt: 1 });
    await sb.from("admin_log").insert({ by_member: ad.id, text: (bad.length ? "מייל ישיר נכשל" : "נשלח מייל ישיר") + " ל-" + to + ": ״" + subject.slice(0, 120) + "״" });
    return reply(bad.length ? { error: "השליחה נכשלה", sent: 0 } : { ok: true, sent: 1, remaining: r.room });
  }

  // the confirmation of a discussion opened by mail (update-267), asked by mailbridge with the vault key. topic_confirm checks that the discussion
  // came by mail in the last hour, finds its author's address, and takes one place out of the day's mails (none past 90); a failure gives it back
  if (mode === "topic") {
    const b = body as { thread?: unknown; ref?: unknown };
    const { data: r, error: re } = await sb.rpc("topic_confirm", { key: body.key || "", thread: String(b.thread || "") });
    if (re) return new Response(re.message, { status: re.message.includes("bad key") ? 403 : 500 });
    if (!r?.ok) return Response.json({ sent: 0, why: r?.why || "" });
    const ref = String(b.ref || ""), to = String(r.email || "").trim().toLowerCase();
    if (!EMAIL.test(to)) return Response.json({ sent: 0, why: "address" });
    const bad = await deliver([await personal(topicLetter(to, String(r.name || ""), String(r.title || ""), String(r.thread), /^<[^<>\s]{3,200}>$/.test(ref) ? ref : ""), String(r.member))]);
    if (bad.length) await sb.rpc("notice_refund", { cnt: 1 });
    return Response.json({ sent: bad.length ? 0 : 1 });
  }

  // a mazal tov to the one whose simcha was announced (update-280), asked by the database (mail_call) with the vault key. simcha_claim decides who
  // (not on Shabbat or a holiday, not a member who chose "לא לשלוח" or was removed, inside the day's 95); a refused mail goes back to the queue
  if (mode === "simcha") {
    const { data, error } = await sb.rpc("simcha_claim", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const rows = (data || []) as SimchaRow[];
    if (!rows.length) return Response.json({ sent: 0 });
    const mails = await Promise.all(rows.map((r) => personal(simchaLetter(r), r.member_id)));
    const bad = await deliver(mails);
    for (const i of bad) await sb.rpc("simcha_unclaim", { key: body.key || "", sid: rows[i].simcha_id });
    return Response.json({ sent: rows.length - bad.length, failed: bad.length });
  }

  // update-288: the bridge offer, to members who have not been in for 14 days; asked by the database (bridge_offer_call) with the vault key. bridge_offer_claim decides who
  // (not on Shabbat or a holiday, once per absence, 60 days after the last offer, inside the day's 95) and counts them; a refused mail goes back (bridge_offer_unclaim)
  if (mode === "bridgeoffer") {
    if (!gmail) return new Response("the offer needs the Gmail account", { status: 500 });
    if (!LINK_SECRET) return Response.json({ sent: 0, why: "no link secret" });   // a link that cannot be signed is no offer
    const { data, error } = await sb.rpc("bridge_offer_claim", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const rows = (data || []) as OfferRow[];
    if (!rows.length) return Response.json({ sent: 0 });
    const mails = await Promise.all(rows.map(async (r) => offerLetter(r, offerUrl(await offerToken(r.member_id)))));
    const bad = await deliver(mails);
    for (const i of bad) await sb.rpc("bridge_offer_unclaim", { key: body.key || "", m: rows[i].member_id });
    return Response.json({ sent: rows.length - bad.length, failed: bad.length });
  }

  if (mode === "bridge") {
    if (!gmail) return new Response("the bridge needs the Gmail account", { status: 500 });   // replies come back through it
    const { data, error } = await sb.rpc("bridge_claim", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    let rows = (data || []) as BridgeRow[];
    // a chat message the member already saw on the site is not mailed (contact 765586a6)
    const inChat = rows.filter((r) => r.space_kind === "chat");
    if (inChat.length) {
      const read = await chatReads(sb, inChat.map((r) => r.member_id), inChat.map((r) => r.space_id));
      for (const r of inChat) r.posts = r.posts.filter((p) => Date.parse(p.at) > (read.get(r.member_id + "|" + r.space_id) || 0));
      rows = rows.filter((r) => r.posts.length);
    }
    // a place's posts may need several emails (parts); "of" says which row each email came from
    const mails: ReturnType<typeof bridgeLetters> = [], of: number[] = [];
    for (let i = 0; i < rows.length; i++) { rows[i].mk = await markTokens(rows[i]); for (const m of bridgeLetters(rows[i])) { mails.push(await personal(m, rows[i].member_id)); of.push(i); } }
    // bridge_claim counted one email per place: the extra parts are added to the day's count (update-75; quietly skipped without it)
    if (mails.length > rows.length) { const x = await sb.rpc("bridge_count_more", { key: body.key || "", n: mails.length - rows.length }); if (x.error) console.error("bridge_count_more", x.error.message); }
    const bad = await deliver(mails);
    // update-282: the Message-ID and the posts of each mail that went out (quietly skipped before the update is installed)
    const sentNote = mails.map((m, j) => ({ j, m })).filter((x) => !bad.includes(x.j) && x.m.ids.length).map(({ j, m }) => ({ msgid: m.messageId, member: rows[of[j]].member_id,
      space: rows[of[j]].space_id, thread: rows[of[j]].thread_id || "", subject: m.subject, posts: m.ids }));
    if (sentNote.length) { const x = await sb.rpc("bridge_mail_note", { key: body.key || "", rows: sentNote }); if (x.error) console.error("bridge_mail_note", x.error.message); }
    // a member with any refused email goes back to where he was, so the next run tries again (each place counted once, as it was claimed)
    const failedRows = [...new Set(bad.map((j) => of[j]))];
    const back = new Map<string, { prev: string; n: number }>();
    for (const i of failedRows) { const b = back.get(rows[i].member_id); back.set(rows[i].member_id, { prev: rows[i].prev, n: (b?.n || 0) + 1 }); }
    for (const [member, b] of back) await sb.rpc("bridge_unclaim", { key: body.key || "", member, prev: b.prev, emails: b.n });
    return Response.json({ sent: mails.length - bad.length, failed: bad.length, parts: mails.length - rows.length });
  }

  // update-282: a mark on a post that a bridged member got by mail, sent to him as a real Gmail emoji reaction on that same mail
  if (mode === "react") {
    if (!gmail) return new Response("reactions need the Gmail account", { status: 500 });
    const { data, error } = await sb.rpc("bridge_react_claim", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const rows = (data || []) as ReactRow[];
    const mails = rows.map(reactionLetter);
    const bad = mails.length ? await deliver(mails) : [];
    if (bad.length) await sb.rpc("bridge_react_unclaim", { key: body.key || "", rows: bad.map((i) => ({ post: rows[i].post_id, reactor: rows[i].reactor, emoji: rows[i].emoji, recipient: rows[i].recipient })) });
    return Response.json({ sent: mails.length - bad.length, failed: bad.length });
  }

  if (mode === "report") {
    const { data, error } = await sb.rpc("mail_admin_report", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const rows = (data || []) as { email: string; name: string; data: Record<string, unknown> }[];
    const { data: ads } = await sb.from("profiles").select("id, email").in("email", rows.map((r) => r.email));
    const adOf = new Map((ads || []).map((a) => [String(a.email), a.id as string]));
    const bad = await deliver(await Promise.all(rows.map((r) => personal(reportLetter(r), adOf.get(r.email)))));
    return Response.json({ sent: rows.length - bad.length, failed: bad.length });
  }

  if (mode === "invite") {
    const { data, error } = await sb.rpc("mail_invites", { key: body.key || "" });
    if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
    const invs = (data || []) as Invite[];
    const bad = await deliver(invs.map(invitation));
    for (const i of bad) await sb.rpc("mail_uninvite", { key: body.key || "", inv: invs[i].id });
    return Response.json({ sent: invs.length - bad.length, failed: bad.length });
  }

  const { data, error } = await sb.rpc("mail_claim", { key: body.key || "", mode, member: body.member || null });
  if (error) return new Response(error.message, { status: error.message.includes("bad key") ? 403 : 500 });
  const rows = await chatShort(sb, (data || []) as Row[]);
  if (!rows.length) return Response.json({ sent: 0 });

  // one email per member, even when the weekly summary and the updates fall on the same run
  const byMember = new Map<string, Row[]>();
  for (const r of rows) byMember.set(r.member_id, [...(byMember.get(r.member_id) || []), r]);
  const groups = [...byMember.values()];
  // the top of the weekly summary: the member's own paragraph, else the shared one of the week (asked for only when someone needs it)
  const weeklyIds = groups.filter((g) => g.some((r) => r.kind === "weekly")).map((g) => g[0].member_id);
  const own = await personalParagraphs(sb, weeklyIds);
  // the shared row is read whenever weekly mails go out: it holds ״עיון ולב״ for everyone, beside the paragraph for those without their own
  WEEK_PAIRS = [];
  const sharedText = weeklyIds.length ? await weekParagraph(sb) : "";
  const shared = weeklyIds.some((id) => !own.has(id)) ? sharedText : "";
  const best = weeklyIds.length ? await weekChiddush(sb) : null;
  SAID = await saidOf(sb, rows);
  const mails = await Promise.all(groups.map((g) => personal(letter(g[0], g, own.get(g[0].member_id) || shared, best), g[0].member_id)));

  const failed = (await deliver(mails)).map((i) => groups[i]);
  // what was refused goes back, so the next run tries again
  for (const g of failed) for (const r of g) {
    if (mode !== "test") await sb.rpc("mail_unclaim", { key: body.key || "", member: r.member_id, kind: r.kind, prev: r.prev });
  }
  return Response.json({ sent: mails.length - failed.length, failed: failed.length });
});
