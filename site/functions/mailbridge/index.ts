// לדעת · the mail bridge, inbound (a Supabase Edge Function). Called every 3 minutes by the database (update-40.sql,
// bridge_in_call), never during Shabbat. It reads new mail from the site's Gmail by IMAP and posts a reply on the site in
// the sender's name, only through the database function bridge_post(), which repeats every check.
// A message is accepted only when: the personal token in the address is valid and active, the From address is exactly the
// member's own email, and Gmail's Authentication-Results show dkim or spf "pass" for the sender's domain.
// Everything in the mail is untrusted text: no HTML, no attachments, quoted history and signature cut, size limited,
// control and direction-override characters removed. It is never handed to the AI.
// Secrets: GMAIL_USER, GMAIL_APP_PASSWORD (the same as the "mail" function).
// A new discussion by mail (update-267): mail to <mailbox>+new<token>@ (the member's own address, from the site's settings) opens a discussion
// in the open forum through topic_post() only, with the same checks (token, exact From, DKIM/SPF, verified address, limits), and sends a
// confirmation mail (mail, mode 'topic'). This part runs whether or not anyone is bridged.
// A plain reply to a bridge mail (update-283): the bridge mails carry no Reply-To (Gmail then allows an emoji reaction), so the reply comes to the site's own address,
// and the member and the place are found by its In-Reply-To / References against bridge_mails (bridge_reply_token); the same checks, in bridge_post, as for a personal address.
// Every other incoming mail (not a reply to an update) is kept once in site_inbox for the management (update-260): plain text only.
// The Gmail API route (face check b, 19.12): a friend's emoji reaction may be visible only in the Gmail interface of the site's mailbox, not over IMAP. With the secrets GMAIL_OAUTH_CLIENT_ID,
// GMAIL_OAUTH_CLIENT_SECRET and GMAIL_OAUTH_REFRESH_TOKEN (scope gmail.readonly) the function also reads the mailbox through the Gmail API and hands every reaction to the same handleReaction
// (judgeReaction, then bridge_react_in: one record per Message-ID in bridge_seen, so IMAP and the API never mark twice). Without the three secrets that part is off and silent.
// Called by hand: {key, probe:true} only logs in; {key, dry:true} judges the waiting mail and changes nothing.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { ImapFlow } from "npm:imapflow@1.0.164";

// <core> pure logic, tested by site/functions/mailbridge/test.mjs (which cuts this part out of the file). No imports in here.
const TOKEN_RE = /^[0-9a-f]{64}$/;
const MAX_RAW = 300_000;       // a message bigger than this is refused without being read
const MAX_TEXT = 4000;         // the longest reply that is posted

type Headers = Map<string, string[]>;

// the header block as a map of lower-case name to values (folded lines joined)
function parseHeaders(head: string): Headers {
  const out: Headers = new Map();
  const lines = head.replace(/\r\n/g, "\n").split("\n");
  let cur = "";
  const flush = () => {
    const i = cur.indexOf(":");
    if (i > 0) { const k = cur.slice(0, i).trim().toLowerCase(), v = cur.slice(i + 1).trim(); out.set(k, [...(out.get(k) || []), v]); }
    cur = "";
  };
  for (const l of lines) { if (/^[ \t]/.test(l)) cur += " " + l.trim(); else { flush(); cur = l; } }
  flush();
  return out;
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  const cs = (charset || "utf-8").trim().toLowerCase().replace(/^"|"$/g, "");
  try { return new TextDecoder(cs === "iso-8859-8-i" ? "iso-8859-8" : cs).decode(bytes); }
  catch { return new TextDecoder("utf-8").decode(bytes); }
}
const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
function decodeTransfer(body: string, enc: string): Uint8Array {
  enc = (enc || "").trim().toLowerCase();
  if (enc === "base64") { try { return latin1(atob(body.replace(/[^A-Za-z0-9+/=]/g, ""))); } catch { return new Uint8Array(); } }
  if (enc === "quoted-printable") {
    const s = body.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return latin1(s);
  }
  return latin1(body);
}
const param = (v: string, name: string) => {
  const m = new RegExp(name + "\\s*=\\s*(\"([^\"]*)\"|([^;\\s]+))", "i").exec(v || "");
  return m ? (m[2] ?? m[3]) : "";
};

// the first text/plain part that is not an attachment; HTML is never used. raw is the message as a binary (latin1) string.
function plainText(raw: string, depth = 0): { text: string | null; attachments: number } {
  const cut = raw.search(/\r?\n\r?\n/);
  const head = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const body = cut < 0 ? "" : raw.slice(cut).replace(/^\r?\n\r?\n/, "");
  const ct = (head.get("content-type") || ["text/plain"])[0], type = ct.split(";")[0].trim().toLowerCase();
  const disp = (head.get("content-disposition") || [""])[0].toLowerCase();
  if (type.startsWith("multipart/") && depth < 4) {
    const b = param(ct, "boundary");
    if (!b) return { text: null, attachments: 0 };
    const parts = body.split("--" + b).slice(1).filter((p) => !p.startsWith("--"));
    let text: string | null = null, attachments = 0;
    for (const p of parts) {
      const r = plainText(p.replace(/^\r?\n/, ""), depth + 1);
      attachments += r.attachments;
      if (text === null && r.text !== null) text = r.text;
    }
    return { text, attachments };
  }
  if (disp.startsWith("attachment") || (type !== "text/plain" && type !== "text/html")) return { text: null, attachments: 1 };
  if (type !== "text/plain") return { text: null, attachments: 0 };
  const bytes = decodeTransfer(body, (head.get("content-transfer-encoding") || [""])[0]);
  return { text: decodeBytes(bytes, param(ct, "charset")), attachments: 0 };
}

// the single sender address of a From header, or null when it is not exactly one plain address
function singleAddress(from: string[] | undefined): string | null {
  if (!from || from.length !== 1) return null;
  const s = from[0].replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\([^)]*\)/g, "");
  const angle = [...s.matchAll(/<([^<>]*)>/g)].map((m) => m[1].trim());
  let a: string | null = null;
  if (angle.length === 1) a = angle[0];
  else if (angle.length === 0 && !/[,;]/.test(s)) a = s.trim();
  if (!a || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(a)) return null;
  return a.toLowerCase();
}

// the personal token from the addresses the mail was sent to: exactly one, with the site mailbox's own local part
function findToken(h: Headers, gmailUser: string): { token: string | null; why?: string } {
  const [local, domain] = gmailUser.toLowerCase().split("@");
  const found = new Set<string>();
  for (const k of ["to", "cc", "delivered-to", "x-original-to"]) for (const v of h.get(k) || []) {
    for (const m of v.toLowerCase().matchAll(/([a-z0-9._-]+)\+([a-z0-9]+)@([a-z0-9.-]+)/g)) {
      if (m[1] === local && m[3] === domain && TOKEN_RE.test(m[2])) found.add(m[2]);
    }
  }
  if (found.size === 0) return { token: null, why: "אין כתובת אישית" };
  if (found.size > 1) return { token: null, why: "כמה כתובות אישיות במייל אחד" };
  return { token: [...found][0] };
}

// an automatic answer, a bounce, a list: never answered and never posted (to prevent loops)
function automatic(h: Headers, gmailUser: string): string | null {
  const one = (k: string) => (h.get(k) || [""])[0].trim().toLowerCase();
  const sub = one("auto-submitted"); if (sub && sub !== "no") return "מענה אוטומטי";
  if (/^(bulk|junk|list|auto_reply)/.test(one("precedence"))) return "מייל המוני";
  for (const k of ["x-autoreply", "x-autorespond", "x-auto-response-suppress", "list-id", "list-unsubscribe"]) if (h.has(k)) return "מייל אוטומטי";
  if (/multipart\/report/.test(one("content-type")) || /^<>$/.test(one("return-path"))) return "הודעת החזרה";
  // the From addresses themselves, not the text: the site's mailbox l364412435@gmail.com is a piece of the address ml364412435@gmail.com (Moshe's own),
  // and a plain "includes" refused his mail as an automatic one (19.12). Only the mailbox itself, or itself with a "+tag", is the site's own mail.
  const me = gmailUser.toLowerCase(), [myLocal, myDomain] = me.split("@");
  const addrs = [...(h.get("from") || []).join(" ").toLowerCase().matchAll(/[a-z0-9._%+'-]+@[a-z0-9.-]+/g)].map((x) => x[0]);
  if (addrs.some((a) => /mailer-daemon|postmaster|no-?reply/.test(a.split("@")[0]))) return "שולח אוטומטי";
  if (myLocal && addrs.some((a) => { const [l, d] = a.split("@"); return d === myDomain && l.split("+")[0] === myLocal; })) return "שולח אוטומטי";
  return null;
}

// Gmail's own Authentication-Results (the topmost one, whose authserv-id is mx.google.com): dkim or spf must pass for
// a domain that belongs to the From address' domain. Returns the reason for refusing, or null when it is fine.
function authFailure(h: Headers, fromAddr: string): string | null {
  const ar = (h.get("authentication-results") || [])[0];
  if (!ar) return "אין תוצאות אימות";
  const segs = ar.split(";").map((s) => s.trim());
  if (segs[0].toLowerCase() !== "mx.google.com") return "תוצאות האימות לא של Gmail";
  const fd = fromAddr.split("@")[1].toLowerCase();
  const related = (d: string) => !!d && (d === fd || fd.endsWith("." + d) || d.endsWith("." + fd));
  for (const s of segs.slice(1)) {
    const l = s.toLowerCase();
    if (/^dkim=pass\b/.test(l)) {
      const d = (/header\.d=([^\s;]+)/.exec(l) || [])[1] || ((/header\.i=@?([^\s;]+)/.exec(l) || [])[1] || "").replace(/^.*@/, "");
      if (related(d)) return null;
    } else if (/^spf=pass\b/.test(l)) {
      const m = (/smtp\.mailfrom=([^\s;]+)/.exec(l) || [])[1] || "";
      if (related(m.replace(/^.*@/, ""))) return null;
    }
  }
  return "האימות נכשל";
}

// plain text, quoted history and signature cut, dangerous characters removed, size limited
function cleanBody(t: string): string {
  t = t.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");
  const lines = t.split("\n"), out: string[] = [];
  const isWrote = (i: number) => {
    const l = lines[i].trim(), two = (l + " " + (lines[i + 1] || "").trim()).trim();   // the line may wrap onto the next
    const en = /^On .{4,300}wrote:$/i, M = "[\u200E\u200F\u202A-\u202C]*", he = new RegExp("^" + M + "(בתאריך|ביום).{3,300}(מאת|כתב|כתבה|כתב/ה|כתבו).{0,300}:" + M + "$");
    return en.test(l) || (/^On /i.test(l) && en.test(two)) || he.test(l) || (/^[\u200E\u200F\u202A-\u202C]*(בתאריך|ביום)/.test(l) && he.test(two));
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], tr = l.trim();
    if (isWrote(i)) break;
    if (/^-{2,}\s*(Original Message|Forwarded message|הודעה מקורית|הודעה שהועברה)/i.test(tr) || /^_{8,}$/.test(tr)) break;
    if (/^(From|מאת):\s/i.test(tr) && lines.slice(i + 1, i + 5).some((x) => /^(Sent|Date|נשלח|תאריך):/i.test(x.trim()))) break;
    if (l === "-- " || tr === "--") break;
    if (/^(Sent from my |Get Outlook for |נשלח מה|נשלח מ)/i.test(tr)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l.replace(/\s+$/, ""));
  }
  let s = out.join("\n").replace(/^\n+|\n+$/g, "").replace(/\n{3,}/g, "\n\n");
  if (s.length > MAX_TEXT) s = s.slice(0, MAX_TEXT).replace(/\s+\S*$/, "") + " …";
  return s;
}

// what to do with one raw message. Returns {skip: reason} to refuse, or {token, from, text}
// emoji (update-284): the reply is only one of the site's nine marks (repeated or not), after the quote and the signature are cut; it becomes a mark, not a post
type Verdict = { skip: string; token: string | null; from: string | null } | { skip?: undefined; token: string; from: string; text: string; emoji: string | null };
// tokenOverride (update-283): a reply to a bridge mail that came to the site's own address (the bridge mails have no Reply-To): the database found the
// member's token by the mail's In-Reply-To / References (bridge_reply_token). The sender checks below are the same; a plus address in the mail wins over it.
function judge(raw: string, gmailUser: string, tokenOverride?: string): Verdict {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  let tk = findToken(h, gmailUser);
  if (!tk.token && tokenOverride && TOKEN_RE.test(tokenOverride)) tk = { token: tokenOverride };
  const from = singleAddress(h.get("from"));
  const no = (skip: string): Verdict => ({ skip, token: tk.token, from });
  if (!tk.token) return no(tk.why!);
  const auto = automatic(h, gmailUser); if (auto) return no(auto);
  if (!from) return no("כתובת השולח לא תקינה");
  const bad = authFailure(h, from); if (bad) return no(bad);
  const p = plainText(raw);
  if (p.text === null) return no("אין טקסט פשוט במייל");
  const text = cleanBody(p.text);
  if (!text) return no("הודעה ריקה");
  return { token: tk.token, from, text, emoji: emojiOnly(text) };
}

// the site's nine marks, as the site writes them (reactions.emoji; the same list as bridge_react_in)
const SITE_MARKS = ["\u{1F44D}", "\u{1F64F}", "\u{1F4A1}", "\u2764\uFE0F", "\u{1F62E}", "\u{1F4AA}", "\u{1F60A}", "\u{1F622}", "\u{1F91D}"];
// update-284: a reply made of one emoji only (cleaned text, so the quote and the signature are already gone). The same emoji may repeat ("👍👍"); skin tone is cut and a
// plain heart becomes the heart with its emoji presentation, as in reactionEmoji. Any other emoji, a mix of two, or any letter or digit beside it: null (an ordinary reply).
function emojiOnly(text: string): string | null {
  const t = text.replace(/[\s\u200E\u200F]+/g, "").replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");
  if (!t || t.length > 64) return null;
  const seg = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(t)].map((x) => x.segment.replace(/\uFE0F/g, ""));
  const e = seg[0] === "\u2764" ? "\u2764\uFE0F" : seg[0];
  return seg.every((x) => x === seg[0]) && SITE_MARKS.includes(e) ? e : null;
}

// ---- a new discussion by mail (update-267): <site mailbox>+new<64 hex>@<domain>, the member's own address for opening a discussion ----
const TOPIC_TITLE = 200;
// the token of a "new discussion" address, exactly one, with the site mailbox's own local part
function findTopicToken(h: Headers, gmailUser: string): { token: string | null; why?: string } {
  const [local, domain] = gmailUser.toLowerCase().split("@");
  const found = new Set<string>();
  for (const k of ["to", "cc", "delivered-to", "x-original-to"]) for (const v of h.get(k) || []) {
    for (const m of v.toLowerCase().matchAll(/([a-z0-9._-]+)\+new([0-9a-f]{64})@([a-z0-9.-]+)/g)) {
      if (m[1] === local && m[3] === domain) found.add(m[2]);
    }
  }
  if (found.size === 0) return { token: null, why: "אין כתובת אישית" };
  if (found.size > 1) return { token: null, why: "כמה כתובות אישיות במייל אחד" };
  return { token: [...found][0] };
}
// an encoded header (RFC 2047: =?UTF-8?B?...?= or =?windows-1255?Q?...?=) as plain text; the raw header is a binary (latin1) string
function decodeHeader(v: string): string {
  const words = /=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g;
  const plainPart = (s: string) => decodeBytes(latin1(s), "utf-8");   // a raw 8-bit header is most likely UTF-8
  let out = "", last = 0, prevWord = false;
  for (const m of v.matchAll(words)) {
    const between = v.slice(last, m.index);
    if (!(prevWord && /^\s*$/.test(between))) out += plainPart(between);   // the space between two encoded words is dropped
    const bytes = m[2].toUpperCase() === "B" ? decodeTransfer(m[3], "base64")
      : latin1(m[3].replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))));
    out += decodeBytes(bytes, m[1].split("*")[0]);
    last = m.index! + m[0].length; prevWord = true;
  }
  return out + plainPart(v.slice(last));
}
// the discussion's title: the subject without "Re:"/"Fwd:", control and direction characters removed, one line, size limited
function topicTitle(subject: string): string {
  let t = subject.replace(/[\u0000-\u001F\u007F​-‍‪-‮⁦-⁩﻿]/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 4; i++) t = t.replace(/^(re|fw|fwd|aw|השב|תשובה|הועבר)\s*:\s*/i, "").trim();
  if (t.length > TOPIC_TITLE) { const sp = t.lastIndexOf(" ", TOPIC_TITLE); t = t.slice(0, sp > 100 ? sp : TOPIC_TITLE) + "…"; }
  return t;
}
type TopicVerdict = { skip: string; token: string | null; from: string | null } | { skip?: undefined; token: string; from: string; title: string; text: string };
function judgeTopic(raw: string, gmailUser: string): TopicVerdict {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const tk = findTopicToken(h, gmailUser);
  const from = singleAddress(h.get("from"));
  const no = (skip: string): TopicVerdict => ({ skip, token: tk.token, from });
  if (!tk.token) return no(tk.why!);
  if (findToken(h, gmailUser).token) return no("גם תשובה וגם דיון חדש במייל אחד");
  const auto = automatic(h, gmailUser); if (auto) return no(auto);
  if (!from) return no("כתובת השולח לא תקינה");
  const bad = authFailure(h, from); if (bad) return no(bad);
  const title = topicTitle(decodeHeader((h.get("subject") || [""])[0]));
  if (!title) return no("אין נושא למייל");
  const p = plainText(raw);
  if (p.text === null) return no("אין טקסט פשוט במייל");
  const text = cleanBody(p.text);
  if (!text) return no("הודעה ריקה");
  return { token: tk.token, from, title, text };
}

// "תיבת הדואר של האתר" (update-260): any other incoming mail, kept for the management only. Plain text alone (no HTML, no attachments),
// control and direction characters removed, cut at 4000 letters; quoted history stays (it may be what the mail is about). Never to the AI.
const INBOX_TEXT = 4000;
function inboxText(raw: string): { body: string; note: string | null } {
  if (!raw) return { body: "", note: "המייל גדול מדי, ולא נקרא" };
  const p = plainText(raw);
  const cut = raw.search(/\r?\n\r?\n/);
  const auto = automatic(parseHeaders(cut < 0 ? raw : raw.slice(0, cut)), "\u0000");
  const notes = [auto, p.attachments ? "צרופות: " + p.attachments + " (לא נשמרו)" : null, p.text === null ? "אין טקסט פשוט במייל" : null].filter(Boolean);
  let t = String(p.text ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‍‪-‮⁦-⁩﻿]/g, "");
  t = t.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/^\n+|\n+$/g, "").replace(/\n{3,}/g, "\n\n");
  if (t.length > INBOX_TEXT) t = t.slice(0, INBOX_TEXT).replace(/\s+\S*$/, "") + " …";
  return { body: t, note: notes.length ? notes.join(" · ").slice(0, 200) : null };
}

// the Message-IDs a mail answers (update-283): In-Reply-To first, then References from the newest to the oldest; at most 20. A plain reply to a bridge mail
// is tied to its place and member by these, against bridge_mails (bridge_reply_token), since the bridge mails carry no personal Reply-To address.
function replyRefs(raw: string): string[] {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const ids = (v: string[] | undefined) => (v || []).flatMap((x) => x.match(/<[^<>\s]{3,300}>/g) || []);
  return [...new Set([...ids(h.get("in-reply-to")), ...ids(h.get("references")).reverse()])].slice(0, 20);
}

// ---- a Gmail emoji reaction on a bridge mail (update-282) ----
// Gmail's format (developers.google.com/workspace/gmail/reactions/format): a MIME part text/vnd.google.email-reaction+json, {"emoji":"👍","version":1}, and an
// In-Reply-To with the one Message-ID of the mail reacted to; text/plain and text/html parts come beside it for other programs. Such a mail is never a reply
// to post: it is found before the text is read, and becomes a mark on the post (bridge_react_in), or nothing.
// the reaction part of a message: {found, emoji}. found without emoji = a part that is not valid (never posted as text either)
function reactionPart(raw: string, depth = 0): { found: boolean; emoji: string | null } {
  const cut = raw.search(/\r?\n\r?\n/);
  const head = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const body = cut < 0 ? "" : raw.slice(cut).replace(/^\r?\n\r?\n/, "");
  const ct = (head.get("content-type") || ["text/plain"])[0], type = ct.split(";")[0].trim().toLowerCase();
  if (type.startsWith("multipart/") && depth < 4) {
    const b = param(ct, "boundary");
    if (!b) return { found: false, emoji: null };
    let found = false, emoji: string | null = null;
    for (const p of body.split("--" + b).slice(1).filter((x) => !x.startsWith("--"))) {
      const r = reactionPart(p.replace(/^\r?\n/, ""), depth + 1);
      if (r.found) { found = true; if (emoji === null) emoji = r.emoji; }
    }
    return { found, emoji };
  }
  if (type !== "text/vnd.google.email-reaction+json") return { found: false, emoji: null };
  if ((head.get("content-disposition") || [""])[0].toLowerCase().startsWith("attachment")) return { found: false, emoji: null };
  try {
    const j = JSON.parse(decodeBytes(decodeTransfer(body, (head.get("content-transfer-encoding") || [""])[0]), param(ct, "charset")));
    if (j && j.version === 1 && typeof j.emoji === "string") return { found: true, emoji: reactionEmoji(j.emoji) };
  } catch { /* not valid JSON */ }
  return { found: true, emoji: null };
}
// the Content-Types of all the parts of a message, as a list (nested parts too): for the run's diagnostics only (no content, no addresses)
function partTypes(raw: string, depth = 0): string[] {
  const cut = raw.search(/\r?\n\r?\n/);
  const head = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const body = cut < 0 ? "" : raw.slice(cut).replace(/^\r?\n\r?\n/, "");
  const ct = (head.get("content-type") || ["text/plain"])[0], type = ct.split(";")[0].trim().toLowerCase().slice(0, 60);
  const enc = ((head.get("content-transfer-encoding") || [""])[0] || "").trim().toLowerCase().slice(0, 20);
  if (type.startsWith("multipart/") && depth < 4) {
    const b = param(ct, "boundary");
    const inner = b ? body.split("--" + b).slice(1).filter((x) => !x.startsWith("--")).flatMap((x) => partTypes(x.replace(/^\r?\n/, ""), depth + 1)) : [];
    return [type, ...inner].slice(0, 20);
  }
  return [type + (enc && enc !== "7bit" ? "/" + enc : "")];
}
// the emoji as the site writes it: no skin tone, and the heart with its emoji presentation; exactly one emoji, else null
function reactionEmoji(e: string): string | null {
  let t = e.trim().replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");
  if (t === "\u2764") t = "\u2764\uFE0F";
  if (!t || t.length > 32) return null;
  const seg = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(t)];
  return seg.length === 1 && /\p{Extended_Pictographic}/u.test(t) ? t : null;
}
// what to do with a message that carries a reaction part. {skip: reason}, or {from, emoji, irt}. The same sender rules as a reply: one plain From address,
// not an automatic mail, and Gmail's DKIM or SPF pass; the database then checks that the From is the member the mail reacted to was sent to.
type ReactVerdict = { skip: string; from: string | null } | { skip?: undefined; from: string; emoji: string; irt: string; orig: string };
function judgeReaction(raw: string, gmailUser: string): ReactVerdict {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const from = singleAddress(h.get("from"));
  const no = (skip: string): ReactVerdict => ({ skip, from });
  const rp = reactionPart(raw);
  if (!rp.found) return no("אין סימון במייל");
  if (!rp.emoji) return no("הסימון לא תקין");
  // an emoji that is not one of the site's nine becomes the nearest one by a fixed table (MARK_CLOSE), or is not recorded (the caller writes the reason in the bridge log)
  const mark = siteMark(rp.emoji);
  if (!mark) return no("הסימון " + rp.emoji + " לא באתר, ואין סימון קרוב אליו");
  const auto = automatic(h, gmailUser); if (auto) return no(auto);
  if (!from) return no("כתובת השולח לא תקינה");
  const bad = authFailure(h, from); if (bad) return no(bad);
  const irt = h.get("in-reply-to") || [];
  const id = irt.length === 1 ? /^<[^<>\s]{3,300}>$/.exec(irt[0].trim()) : null;
  if (!id) return no("אין מייל יחיד שהסימון עונה עליו");
  return { from, emoji: mark, irt: id[0], orig: rp.emoji };
}
// ---- Gmail API route (update-282 follow-up, "face check" b, 19.12): Gmail may show a friend's emoji reaction only in the Gmail interface of the site's mailbox, not over IMAP ----
// A fixed, short table: an emoji that is not one of the site's nine marks becomes the nearest one, or nothing (then it is not recorded; the bridge log says so).
// Kept deliberately modest: no kisses, no heart eyes, no thumbs down or anger. Skin tone and the emoji presentation selector are ignored when looking up.
const MARK_CLOSE: [string, string[]][] = [
  ["\u{1F44D}", ["\u{1F44C}", "\u2705", "\u2714", "\u{1F44F}", "\u{1F64C}", "\u{1F4AF}", "\u{1F525}", "\u{1F197}"]],
  ["\u{1F64F}", ["\u{1F932}", "\u{1F647}"]],
  ["\u{1F4A1}", ["\u{1F914}", "\u{1F9E0}", "\u2728", "\u{1F4DA}", "\u{1F4D6}", "\u{1F50E}", "\u{1F50D}"]],
  ["\u2764\uFE0F", ["\u{1F9E1}", "\u{1F49B}", "\u{1F49A}", "\u{1F499}", "\u{1F49C}", "\u{1F90D}", "\u{1F5A4}", "\u{1F90E}", "\u{1F496}", "\u{1F497}", "\u{1F493}", "\u{1F49E}", "\u2665"]],
  ["\u{1F62E}", ["\u{1F632}", "\u{1F62F}", "\u{1F92F}", "\u{1F631}", "\u{1F627}", "\u{1F626}", "\u{1F62E}\u200D\u{1F4A8}"]],
  ["\u{1F4AA}", ["\u{1F9BE}", "\u270A", "\u{1F44A}", "\u{1F3C6}", "\u{1F947}"]],
  ["\u{1F60A}", ["\u{1F642}", "\u{1F600}", "\u{1F603}", "\u{1F604}", "\u{1F601}", "\u{1F606}", "\u{1F605}", "\u{1F602}", "\u{1F923}", "\u263A", "\u{1F607}", "\u{1F643}", "\u{1FAE0}", "\u{1F60C}", "\u{1F917}"]],
  ["\u{1F622}", ["\u{1F62D}", "\u{1F614}", "\u{1F61E}", "\u{1F61F}", "\u{1F625}", "\u{1F972}", "\u{1F494}", "\u{1F629}", "\u{1F62B}", "\u{1F63F}"]],
  ["\u{1F91D}", ["\u{1FAF1}", "\u{1FAF2}", "\u{1F91C}", "\u{1F91B}"]],
];
const markKey = (e: string) => e.replace(/\uFE0F/g, "").replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");
const MARK_MAP = new Map<string, string>();
for (const [mark, close] of MARK_CLOSE) { MARK_MAP.set(markKey(mark), mark); for (const c of close) MARK_MAP.set(markKey(c), mark); }
// the site's mark for one emoji (from reactionEmoji), or null when there is none near it
function siteMark(e: string): string | null {
  const k = markKey(e);
  return MARK_MAP.get(k) ?? MARK_MAP.get(k.replace(/\u200D.*$/u, "")) ?? null;
}

// Gmail API body data (base64url) as a binary (latin1) string, the form the rest of this file reads raw mail in
function b64urlBinary(s: string): string {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/]/g, "");
  try { return atob(t + "=".repeat((4 - (t.length % 4)) % 4)); } catch { return ""; }
}
type GPart = { mimeType?: string; headers?: { name: string; value: string }[]; body?: { size?: number; data?: string; attachmentId?: string }; parts?: GPart[] };
const ghdr = (p: { headers?: { name: string; value: string }[] } | undefined, name: string): string[] =>
  ((p && p.headers) || []).filter((h) => String(h.name).toLowerCase() === name).map((h) => String(h.value));
// the reaction part inside a message as the API shows it (format=full), at any depth
function findReactionPart(p: GPart | undefined, depth = 0): GPart | null {
  if (!p || depth > 6) return null;
  if (String(p.mimeType || "").toLowerCase().startsWith("text/vnd.google.email-reaction+json")) return p;
  for (const c of p.parts || []) { const r = findReactionPart(c, depth + 1); if (r) return r; }
  return null;
}
// a raw message made of the top-level headers of an API message and its reaction part (json = the part's text), so that judgeReaction reads it as any other mail.
// The headers are the ones Gmail itself wrote for this mailbox (Authentication-Results included).
function rawFromPayload(payload: GPart, json: string): string {
  const skip = /^(content-type|content-transfer-encoding|mime-version|content-disposition)$/i;
  const head = (payload.headers || []).filter((h) => !skip.test(h.name)).map((h) => `${h.name}: ${String(h.value).replace(/[\r\n]+/g, " ")}`).join("\r\n");
  const body = Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join("");
  return head + "\r\nContent-Type: multipart/alternative; boundary=\"gx\"\r\n\r\n--gx\r\nContent-Type: text/vnd.google.email-reaction+json; charset=UTF-8\r\n\r\n" + body + "\r\n--gx--\r\n";
}
const firstId = (v: string | undefined) => ((v || "").match(/<[^<>\s]{3,300}>/) || [""])[0];

// the Gmail API pass: finds the reactions in whatever form the API shows them, and hands each one to deps.handle (= handleReaction: judgeReaction, then bridge_react_in).
// Forms covered (which one is real is not known, see the report): 1. messages.list q=in:anywhere with includeSpamTrash (spam and trash too), messages.get format=raw;
// 2. the threads of the bridge mails sent (threads.list in:sent, threads.get): a reaction that sits in the thread but not in a label the search finds;
// 3. history.list from the oldest sent bridge mail (messageAdded, labelAdded); 4. format=full when the raw message has no reaction part (the part read from the payload).
// Silent and off without the three credentials. Nothing here posts anything: only deps.handle writes.
type GHttp = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; json: any }>;
type GDeps = {
  creds: { id: string; secret: string; refresh: string }; me: string; http: GHttp; days?: number; deadline?: number;
  seenOf: (ids: string[]) => Promise<Set<string>>;
  handle: (raw: string, msgId: string) => Promise<{ ok: boolean; reason?: string; retry?: boolean; post?: string }>;
};
async function gmailReactionPass(d: GDeps): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { on: false };
  if (!d.creds.id || !d.creds.secret || !d.creds.refresh) return out;   // no secret: off and silent
  out.on = true;
  const days = d.days || 4, over = () => !!d.deadline && Date.now() > d.deadline;
  const tk = await d.http("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: d.creds.id, client_secret: d.creds.secret, refresh_token: d.creds.refresh, grant_type: "refresh_token" }).toString() });
  if (tk.status !== 200 || !tk.json || !tk.json.access_token) { out.error = "token: " + String(tk.json?.error || tk.status).slice(0, 60); return out; }
  const auth = { Authorization: "Bearer " + tk.json.access_token };
  const G = "https://gmail.googleapis.com/gmail/v1/users/me/";
  const get = async (path: string) => { const r = await d.http(G + path, { headers: auth }); return r.status === 200 ? r.json : (out.apiErrors = ((out.apiErrors as number) || 0) + 1, null); };
  const q = (s: string) => encodeURIComponent(s);
  const MH = "metadataHeaders=Message-ID&metadataHeaders=In-Reply-To&metadataHeaders=From";
  type Cand = { id: string; forms: Set<string>; headers?: { name: string; value: string }[]; historyId?: string };
  const cands = new Map<string, Cand>();
  const add = (id: string, form: string, headers?: Cand["headers"]) => {
    if (!id) return; const c = cands.get(id) || { id, forms: new Set<string>() }; c.forms.add(form); if (headers) c.headers = headers; cands.set(id, c);
  };
  const isMine = (headers: Cand["headers"] | undefined) => (ghdr({ headers }, "from").join(" ").toLowerCase().match(/[a-z0-9._%+'-]+@[a-z0-9.-]+/g) || []).some((a) => a === d.me.toLowerCase());
  const toBridge = (headers: Cand["headers"] | undefined) => ghdr({ headers }, "in-reply-to").some((v) => /<bridge\.m\./i.test(v));
  const found: Record<string, number> = { list: 0, thread: 0, history: 0 };

  // 1. everything of the last days, in every label, spam and trash included, not sent by the site itself
  const l = await get(`messages?q=${q(`in:anywhere newer_than:${days}d -from:me`)}&includeSpamTrash=true&maxResults=100`);
  for (const m of (l && l.messages) || []) { add(m.id, "list"); found.list++; }
  // 2. the threads of the bridge mails that were sent: all the mail of the thread that answers a bridge mail
  let oldestSent = "";
  const tl = await get(`threads?q=${q(`in:sent newer_than:${days}d`)}&includeSpamTrash=true&maxResults=40`);
  for (const t of ((tl && tl.threads) || []).slice(0, 40)) {
    if (over()) break;
    const th = await get(`threads/${t.id}?format=metadata&${MH}`);
    for (const m of (th && th.messages) || []) {
      const hs = (m.payload && m.payload.headers) || [];
      if (isMine(hs)) { if (/<bridge\.m\./i.test(firstId(ghdr({ headers: hs }, "message-id")[0])) && m.historyId && (!oldestSent || BigInt(m.historyId) < BigInt(oldestSent))) oldestSent = m.historyId; continue; }
      if (toBridge(hs)) { add(m.id, "thread", hs); found.thread++; }
    }
  }
  // 3. what changed in the mailbox since the oldest bridge mail was sent: mail that arrived, or got a label, without being found above
  if (oldestSent && !over()) {
    let page = "";
    for (let i = 0; i < 3; i++) {
      const h = await get(`history?startHistoryId=${oldestSent}&historyTypes=messageAdded&historyTypes=labelAdded&maxResults=200${page ? "&pageToken=" + page : ""}`);
      if (!h) break;
      for (const x of h.history || []) for (const m of [...(x.messagesAdded || []), ...(x.labelsAdded || [])]) { add(m.message && m.message.id, "history"); found.history++; }
      page = h.nextPageToken || ""; if (!page) break;
    }
  }
  out.found = found; out.candidates = cands.size;

  // which of them answer a bridge mail, and were not handled yet
  const pend: { c: Cand; msgId: string }[] = [], info: Record<string, unknown>[] = [];
  const list = [...cands.values()].slice(0, 120);
  for (const c of list) {
    if (over()) break;
    let hs = c.headers;
    if (!hs) { const m = await get(`messages/${c.id}?format=metadata&${MH}`); hs = (m && m.payload && m.payload.headers) || []; c.headers = hs; c.historyId = m && m.historyId; }
    if (!hs.length || isMine(hs) || !toBridge(hs)) continue;
    pend.push({ c, msgId: (firstId(ghdr({ headers: hs }, "message-id")[0]) || "gmail:" + c.id).slice(0, 200) });
  }
  out.answersBridge = pend.length;
  const seen = pend.length ? await d.seenOf(pend.map((p) => p.msgId)) : new Set<string>();
  let reactions = 0, handled = 0, plain = 0;
  for (const { c, msgId } of pend.filter((p) => !seen.has(p.msgId)).slice(0, 40)) {
    if (over()) break;
    const row: Record<string, unknown> = { forms: [...c.forms] };
    // the raw message first (what the mail really is); then, when it shows no reaction, the parsed payload
    const rm = await get(`messages/${c.id}?format=raw`);
    let raw = rm && rm.raw && (rm.sizeEstimate || 0) <= MAX_RAW ? b64urlBinary(rm.raw) : "";
    let via = "raw";
    if (!raw || !reactionPart(raw).found) {
      const fm = await get(`messages/${c.id}?format=full`);
      const part = fm && findReactionPart(fm.payload);
      let json = "";
      if (part && part.body) {
        if (part.body.data) json = b64urlBinary(part.body.data);
        else if (part.body.attachmentId) { const a = await get(`messages/${c.id}/attachments/${part.body.attachmentId}`); json = a && a.data ? b64urlBinary(a.data) : ""; }
      }
      row.types = raw ? partTypes(raw) : undefined;
      if (part) { raw = rawFromPayload(fm.payload, decodeBytes(Uint8Array.from(json, (ch) => ch.charCodeAt(0) & 255), "utf-8")); via = "payload"; }
    }
    row.reaction = !!raw && reactionPart(raw).found; row.via = row.reaction ? via : undefined;
    if (!row.reaction) { plain++; if (info.length < 10) info.push(row); continue; }   // an ordinary reply: the INBOX pass is its work
    const x = await d.handle(raw, msgId);
    row.ok = x.ok; row.reason = x.reason; if (info.length < 10) info.push(row);
    if (x.retry) continue;
    reactions++; if (x.ok) handled++;
  }
  out.reactions = reactions; out.marked = handled; out.plainReplies = plain; out.info = info;
  return out;
}
// </core>

const GMAIL_USER = Deno.env.get("GMAIL_USER") || "", GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  let body: { key?: string; dry?: boolean; probe?: boolean; diag?: boolean; since?: string; list?: boolean; q?: string; limit?: number; read?: number; folder?: string };
  try { body = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
  if (!GMAIL_USER || !GMAIL_PASS) return new Response("no mail account: set GMAIL_USER and GMAIL_APP_PASSWORD", { status: 500 });
  const key = body.key || "", dry = !!body.dry;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const st = await sb.rpc("bridge_status", { key });
  if (st.error) return new Response(st.error.message, { status: st.error.message.includes("bad key") ? 403 : 500 });
  // the box is read on every run outside the quiet time (update-260); replies are posted only when someone is bridged
  if (!body.probe && !dry && st.data.quiet) return Response.json({ skipped: "quiet" });
  const bridged = !!st.data.on;

  const imap = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS }, logger: false });
  imap.on("error", (e: unknown) => console.error("imap", String(e)));
  try { await imap.connect(); } catch (e) { return new Response("imap connect failed: " + String(e), { status: 502 }); }
  // READ-ONLY view of the site's mailbox for the management (the same key check as above). The mailbox is opened with EXAMINE (readOnly), so no flag
  // can change, and the message is fetched as source (BODY.PEEK): nothing becomes "read" for the bridge or for whoever looks at Gmail.
  //   {key, list:true, q?, limit?, folder?}  -> recent headers of the INBOX and of the sent mail (limit up to 50 each; q is searched in subject, from and to)
  //   {key, read:<uid>, folder?: "inbox" | "sent"} -> the plain text of one message (cut at 20 KB; no HTML, no attachments)
  if (body.list || body.read !== undefined) {
    const EXAMINE = { readOnly: true };
    try {
      const sentPath = ((await imap.list()) as { path: string; specialUse?: string }[]).find((b) => b.specialUse === "\\Sent")?.path || "[Gmail]/Sent Mail";
      const paths: Record<string, string> = { inbox: "INBOX", sent: sentPath };
      if (body.list) {
        const limit = Math.min(50, Math.max(1, Math.floor(Number(body.limit)) || 20));
        const q = String(body.q || "").slice(0, 100).trim();
        const out: Record<string, unknown>[] = [];
        for (const name of body.folder === "inbox" || body.folder === "sent" ? [body.folder] : ["inbox", "sent"]) {
          const lock = await imap.getMailboxLock(paths[name], EXAMINE);
          try {
            const found = (q ? await imap.search({ or: [{ subject: q }, { from: q }, { to: q }] }, { uid: true }) : await imap.search({ all: true }, { uid: true })) || [];
            const uids = found.slice(-limit);
            if (uids.length) for await (const m of imap.fetch(uids, { uid: true, envelope: true }, { uid: true })) {
              const addr = (l?: { name?: string; address?: string }[]) => (l || []).map((a) => (a.name ? a.name + " " : "") + "<" + (a.address || "") + ">").join(", ").slice(0, 300);
              out.push({ folder: name, uid: m.uid, date: m.envelope?.date ? new Date(m.envelope.date).toISOString() : null, from: addr(m.envelope?.from), to: addr(m.envelope?.to), subject: String(m.envelope?.subject || "").slice(0, 300) });
            }
          } finally { lock.release(); }
        }
        out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
        return Response.json({ count: out.length, mails: out });
      }
      const uid = Math.floor(Number(body.read));
      if (!(uid > 0)) return Response.json({ error: "bad uid" }, { status: 400 });
      const name = body.folder === "sent" ? "sent" : "inbox";
      const lock = await imap.getMailboxLock(paths[name], EXAMINE);
      try {
        const meta = await imap.fetchOne(String(uid), { uid: true, size: true, envelope: true }, { uid: true });
        if (!meta) return Response.json({ error: "no such message" }, { status: 404 });
        if ((meta.size || 0) > MAX_RAW) return Response.json({ error: "message too large", size: meta.size }, { status: 413 });
        const one = await imap.fetchOne(String(uid), { source: true }, { uid: true });
        const raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
        const p = plainText(raw);
        const text = String(p.text ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‍‪-‮⁦-⁩﻿]/g, "");
        const e = meta.envelope;
        const addr = (l?: { name?: string; address?: string }[]) => (l || []).map((a) => (a.name ? a.name + " " : "") + "<" + (a.address || "") + ">").join(", ").slice(0, 300);
        return Response.json({ folder: name, uid, date: e?.date ? new Date(e.date).toISOString() : null, from: addr(e?.from), to: addr(e?.to), subject: String(e?.subject || "").slice(0, 300),
          attachments: p.attachments, noText: p.text === null, truncated: text.length > 20000, text: text.slice(0, 20000) });
      } finally { lock.release(); }
    } catch (e) {
      console.error("mailbox view", String(e));
      return Response.json({ error: String(e) }, { status: 500 });
    } finally { try { await imap.logout(); } catch { /* closed */ } }
  }
  // DIAGNOSTICS, read only (EXAMINE and BODY.PEEK: nothing changes), {key, diag:true, since:"2026-12-19T22:00:00Z"}: every mail that arrived from <since> on, in All Mail, INBOX, Spam and Trash,
  // from any sender, one line each: time, which mailbox, whether the sender is a member of the bridge or the site itself (never the address), the parts' Content-Types, the Gmail labels,
  // and what the mail answers (In-Reply-To and References only when they are bridge mail ids; any other id as its domain). No content, no addresses. Up to 40 mails per call.
  if (body.diag) {
    try {
      const from = new Date(body.since || Date.now() - 6 * 3600_000);
      if (isNaN(from.getTime())) return Response.json({ error: "bad since" }, { status: 400 });
      const EXAMINE = { readOnly: true }, me = GMAIL_USER.toLowerCase();
      const bm = await sb.from("mail_bridge").select("member_id").eq("enabled", true);
      const memberMails = new Set<string>();
      const ids = ((bm.data || []) as { member_id: string }[]).map((x) => x.member_id);
      if (ids.length) for (const x of ((await sb.from("profiles").select("email").in("id", ids)).data || []) as { email: string }[]) memberMails.add(String(x.email || "").toLowerCase());
      const boxes = ((await imap.list()) as { path: string; specialUse?: string }[]);
      const pick = (use: string, fallback: string) => boxes.find((b) => b.specialUse === use)?.path || fallback;
      const targets: [string, string][] = [["all", pick("\\All", "[Gmail]/All Mail")], ["inbox", "INBOX"], ["spam", pick("\\Junk", "[Gmail]/Spam")], ["trash", pick("\\Trash", "[Gmail]/Trash")]];
      const idInfo = (v: string) => (/^<bridge\.m\./.test(v) ? v : v ? "(other)@" + (v.split("@")[1] || "?").replace(/[>\s].*$/, "").slice(0, 60) : "");
      const out: Record<string, unknown>[] = []; let looked = 0;
      for (const [name, path] of targets) {
        let lock;
        try { lock = await imap.getMailboxLock(path, EXAMINE); } catch (e) { out.push({ mailbox: name, error: String(e).slice(0, 100) }); continue; }
        try {
          const found = (await imap.search({ since: from }, { uid: true })) || [];
          const list: { uid: number; at: number; mine: boolean; member: boolean; labels: string[]; flags: string[]; size: number }[] = [];
          if (found.length) for await (const m of imap.fetch(found.slice(-80), { uid: true, envelope: true, internalDate: true, labels: true, flags: true, size: true }, { uid: true })) {
            const at = new Date((m as { internalDate?: Date | string }).internalDate || m.envelope?.date || 0).getTime();
            if (!(at >= from.getTime())) continue;
            const f = ((m.envelope?.from || [])[0]?.address || "").toLowerCase();
            list.push({ uid: m.uid, at, mine: f === me, member: memberMails.has(f), labels: [...(((m as { labels?: Set<string> }).labels) || [])].slice(0, 12).map(String), flags: [...((m.flags as Set<string>) || [])].slice(0, 8), size: m.size || 0 });
          }
          for (const c of list.sort((a, b) => a.at - b.at)) {
            const row: Record<string, unknown> = { mailbox: name, at: new Date(c.at).toISOString(), site: c.mine, bridgeMember: c.member, labels: c.labels, flags: c.flags, size: c.size };
            if (looked < 40 && c.size <= MAX_RAW) {
              looked++;
              const one = await imap.fetchOne(String(c.uid), { source: true }, { uid: true });
              const raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
              if (raw) {
                const cut = raw.search(/\r?\n\r?\n/), h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
                row.types = partTypes(raw); row.reaction = reactionPart(raw).found;
                row.irt = idInfo(((h.get("in-reply-to") || [""])[0].match(/<[^<>\s]+>/) || [""])[0]);
                row.refs = (h.get("references") || []).flatMap((x) => x.match(/<[^<>\s]+>/g) || []).map(idInfo).filter(Boolean).slice(-6);
                row.msgid = idInfo(((h.get("message-id") || [""])[0].match(/<[^<>\s]+>/) || [""])[0]);
                row.auto = automatic(h, GMAIL_USER) || undefined;
              }
            }
            out.push(row);
          }
        } finally { lock.release(); }
      }
      return Response.json({ diag: true, since: from.toISOString(), count: out.length, mails: out });
    } catch (e) {
      console.error("diag", String(e));
      return Response.json({ error: String(e) }, { status: 500 });
    } finally { try { await imap.logout(); } catch { /* closed */ } }
  }
  const report: unknown[] = [];
  // what this run looked at, so a run that "handled 0" can be told apart from one that saw nothing (INBOX mail in the last 4 days, mail to the bridge, other mail, All Mail replies)
  const scan = { inbox: 0, bridgeMail: 0, other: 0, allMail: 0, allMailSeen: 0, allMailReactions: 0, allMailInfo: [] as Record<string, unknown>[], events: [] as unknown[] };
  // an emoji reaction in Gmail on a bridge mail (update-282): judged like a reply, then marked on the post by bridge_react_in only (every check repeated there)
  async function handleReaction(raw: string, msgId: string): Promise<{ ok: boolean; reason?: string; retry?: boolean; post?: string }> {
    const v = judgeReaction(raw, GMAIL_USER);
    if (v.skip !== undefined) {
      if (!dry) await sb.rpc("bridge_log", { key, tok: null, msg: msgId, reason: "סימון: " + v.skip, who: v.from || "" });
      return { ok: false, reason: v.skip };
    }
    const r = await sb.rpc("bridge_react_in", { key, msg: msgId, from_addr: v.from, irt: v.irt, emoji: v.emoji, dry });
    if (r.error) return { ok: false, reason: r.error.message, retry: true };   // before update-282 is installed, or a failure: the next run tries again
    return r.data as { ok: boolean; reason?: string; post?: string };
  }
  // update-284: the mark of an emoji-only reply. The mail answered is the first Message-ID (In-Reply-To, then References) that is a bridge mail; bridge_react_in with via 'reply'
  // returns "not a bridge mail" for an unknown one without marking the message as seen, so the next id, or the plain post, can follow
  async function replyMark(raw: string, msgId: string, from: string, emoji: string): Promise<{ ok: boolean; reason?: string; retry?: boolean; plain?: boolean; post?: string }> {
    for (const irt of replyRefs(raw).slice(0, 3)) {
      const r = await sb.rpc("bridge_react_in", { key, msg: msgId, from_addr: from, irt, emoji, dry, via: "reply" });
      if (r.error) return /Could not find the function|does not exist/i.test(r.error.message) ? { ok: false, plain: true } : { ok: false, reason: r.error.message, retry: true };
      const d = r.data as { ok: boolean; reason?: string; post?: string };
      if (d.reason !== "not a bridge mail") return d;
    }
    return { ok: false, plain: true };
  }
  // a reply by mail (a personal address, or since update-283 an answer to a bridge mail): judged, then posted by bridge_post only, which repeats every check.
  // {retry: true} = nothing was decided (a database error): not marked, the next run tries again
  async function handleReply(raw: string, msgId: string, uid: number, tok?: string): Promise<{ ok: boolean; reason?: string; retry?: boolean }> {
    const v = judge(raw, GMAIL_USER, tok);
    if (v.skip !== undefined) {
      // quiet about mail that was not meant for the bridge at all; the rest is written for the management
      if (!dry && v.token) await sb.rpc("bridge_log", { key, tok: v.token, msg: msgId, reason: v.skip, who: v.from || "" });
      return { ok: false, reason: v.skip };
    }
    // update-284: an answer made of one emoji only is a mark on the post, written by bridge_react_in (the same checks), and is not posted as a message.
    // A mail that answers no bridge mail that is kept (an old one, sent before update-282), or a database without update-284, is posted as a plain reply, as before.
    if (v.emoji) {
      const x = await replyMark(raw, msgId, v.from, v.emoji);
      if (x.retry) { report.push({ uid, error: x.reason }); return { ok: false, retry: true }; }
      if (!x.plain) { report.push({ uid, from: v.from, mark: "reply", ...x }); return x; }
    }
    const r = await sb.rpc("bridge_post", { key, tok: v.token, from_addr: v.from, msg: msgId, body: v.text, dry });
    if (r.error) { report.push({ uid, error: r.error.message }); return { ok: false, retry: true }; }
    const outcome = r.data as { ok: boolean; reason?: string; ai?: boolean; post?: string };
    report.push({ uid, from: v.from, ...outcome, ...(dry ? { preview: v.text.slice(0, 200) } : {}) });
    // the AI representative was tagged in the mail (update-159): site/functions/ai answers, server to server, with the service key
    if (!dry && outcome.ok && outcome.ai && outcome.post) {
      const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/ai", { method: "POST", headers: { Authorization: "Bearer " + svc, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bridge_ai", post: outcome.post }), signal: AbortSignal.timeout(90000) }).then((x) => x.body?.cancel()).catch((e) => console.error("bridge_ai", String(e)));
    }
    return outcome;
  }
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      if (body.probe) return Response.json({ probe: "ok", inbox: (imap.mailbox as { exists?: number }).exists });
      const since = new Date(Date.now() - 4 * 86400_000);
      // only mail sent to a plus address of the site mailbox is looked at; everything else stays untouched.
      // read or unread makes no difference (someone may have opened it in Gmail): what was handled is known from bridge_seen.
      const plus = GMAIL_USER.split("@")[0].toLowerCase() + "+";
      const recent = (await imap.search({ since }, { uid: true })) || [];
      scan.inbox = recent.length;
      const cands: { uid: number; id: string }[] = [], topics: { uid: number; id: string }[] = [];
      const topicPlus = new RegExp("^" + plus.replace(/[.+]/g, "\\$&") + "new[0-9a-f]{64}@");
      // the mailbox's own address, for the members' "new discussion" addresses (update-267; quietly skipped before it is installed)
      if (!dry) { const ti = await sb.rpc("topic_inbox", { key, addr: GMAIL_USER }); if (ti.error && !/topic_inbox/.test(ti.error.message)) console.error("topic_inbox", ti.error.message); }
      type Env = { messageId?: string; subject?: string; date?: Date | string; from?: { name?: string; address?: string }[] };
      const others: { uid: number; id: string; env: Env }[] = [];
      const me = GMAIL_USER.toLowerCase();
      if (recent.length) for await (const m of imap.fetch(recent.slice(-300), { uid: true, envelope: true }, { uid: true })) {
        const to = [...(m.envelope?.to || []), ...(m.envelope?.cc || [])];
        if (to.some((a) => topicPlus.test((a.address || "").toLowerCase()))) topics.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200) });
        else if (to.some((a) => (a.address || "").toLowerCase().startsWith(plus))) { if (bridged) cands.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200) }); }
        else if (!(m.envelope?.from || []).some((a) => (a.address || "").toLowerCase() === me)) others.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200), env: m.envelope || {} });
      }
      scan.bridgeMail = cands.length + topics.length; scan.other = others.length;
      // every other mail, once, into site_inbox (update-260). Gmail's own read/unread is left as it is (the source is fetched with PEEK)
      if (others.length) {
        const oids = others.map((o) => o.id).filter(Boolean);
        const known = oids.length ? await sb.from("site_inbox").select("msg").in("msg", oids) : { data: [], error: null };
        if (known.error) report.push({ inbox: "error", error: known.error.message });
        else {
          const have = new Set(((known.data || []) as { msg: string }[]).map((x) => x.msg));
          // a reaction already handled (update-282) is in bridge_seen, not in site_inbox
          if (oids.length) for (const x of ((await sb.from("bridge_seen").select("msg").in("msg", oids)).data || []) as { msg: string }[]) have.add(x.msg);
          const rows: Record<string, unknown>[] = [];
          for (const o of others.filter((x) => !x.id || !have.has(x.id)).slice(-30)) {
            const meta = await imap.fetchOne(String(o.uid), { uid: true, size: true }, { uid: true });
            let raw = "";
            if (meta && (meta.size || 0) <= MAX_RAW) {
              const one = await imap.fetchOne(String(o.uid), { source: true }, { uid: true });
              raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
            }
            // a Gmail reaction on a bridge mail comes to the site's own address (not to a personal one): handled here, and kept out of the inbox (update-282)
            if (raw && bridged && reactionPart(raw).found) {
              const mid = o.id || "none:" + await sha(o.uid + raw.slice(0, 2000));
              const x = await handleReaction(raw, mid);
              if (!x.retry) { report.push({ uid: o.uid, reaction: true, ...x }); continue; }
            }
            // a plain reply to a bridge mail (update-283): the mail came to the site's own address, and the database finds the member and the place by the
            // Message-IDs it answers. Posted by bridge_post with the same checks as a reply to a personal address. Before update-283 is installed, or when no
            // id is a bridge mail, it stays an ordinary incoming mail (site_inbox), as before.
            if (raw && bridged) {
              const refs = replyRefs(raw);
              const tr = refs.length ? await sb.rpc("bridge_reply_token", { key, refs }) : null;
              if (tr && !tr.error && typeof tr.data === "string" && tr.data) {
                const mid = o.id || "none:" + await sha(o.uid + raw.slice(0, 2000));
                const x = await handleReply(raw, mid, o.uid, tr.data);
                if (!x.retry) { if (x.ok === false && !report.some((y) => (y as { uid: number }).uid === o.uid)) report.push({ uid: o.uid, ok: false, reason: x.reason }); continue; }
              }
            }
            const it = inboxText(raw), f = (o.env.from || [])[0] || {};
            const clip = (s: unknown, n: number) => String(s || "").replace(/[\u0000-\u001F\u007F‪-‮⁦-⁩]/g, " ").trim().slice(0, n);
            rows.push({ msg: o.id || "none:" + await sha(o.uid + raw.slice(0, 2000)), from_addr: clip(f.address, 320), from_name: clip(f.name, 200), subject: clip(o.env.subject, 300),
              body: it.body, note: it.note, sent_at: o.env.date ? new Date(o.env.date).toISOString() : null });
          }
          if (rows.length && !dry) {
            const w = await sb.from("site_inbox").upsert(rows, { onConflict: "msg", ignoreDuplicates: true });
            report.push(w.error ? { inbox: "error", error: w.error.message } : { inbox: rows.length });
          } else if (rows.length) report.push({ inbox: rows.length, preview: rows.map((r) => ({ from: r.from_addr, subject: r.subject, note: r.note })) });
        }
      }
      const ids = cands.map((c) => c.id).filter(Boolean);
      const done = ids.length ? await sb.from("bridge_seen").select("msg").in("msg", ids) : { data: [] };   // if this read fails, bridge_post still refuses a repeat
      const handled = new Set(((done.data || []) as { msg: string }[]).map((x) => x.msg));
      const uids = cands.filter((c) => !handled.has(c.id)).slice(0, 20).map((c) => c.uid);
      const metas: { uid: number; size: number }[] = [];
      for await (const m of imap.fetch(uids, { uid: true, size: true }, { uid: true })) metas.push({ uid: m.uid, size: m.size || 0 });
      for (const m of metas) {
        let raw = "", msgId = "";
        if (m.size <= MAX_RAW) {
          const one = await imap.fetchOne(String(m.uid), { source: true }, { uid: true });
          raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";   // bytes as they are (not windows-1252)
        }
        const cut = raw.search(/\r?\n\r?\n/);
        const hh = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
        msgId = ((hh.get("message-id") || [""])[0] || "").slice(0, 200) || "none:" + await sha(m.uid + raw.slice(0, 2000));
        let outcome: { ok: boolean; reason?: string };
        if (!raw) {
          outcome = { ok: false, reason: "המייל גדול מדי" };
          if (!dry) await sb.rpc("bridge_log", { key, tok: null, msg: msgId || "big:" + m.uid, reason: outcome.reason, who: "" });
        } else if (reactionPart(raw).found) {
          // an emoji reaction (update-282), never a text reply
          const o = await handleReaction(raw, msgId);
          if (o.retry) { report.push({ uid: m.uid, error: o.reason }); continue; }   // not marked: the next run tries again
          outcome = o;
          report.push({ uid: m.uid, reaction: true, ...o });
        } else {
          const o = await handleReply(raw, msgId, m.uid);
          if (o.retry) continue;   // not marked: the next run tries again
          outcome = o;
        }
        if (outcome.ok === false && !report.some((x) => (x as { uid: number }).uid === m.uid)) report.push({ uid: m.uid, ok: false, reason: outcome.reason });
        if (!dry) await imap.messageFlagsAdd(String(m.uid), ["\\Seen"], { uid: true });
      }
      // a new discussion by mail (update-267): judged like a reply, opened through topic_post only, then checked and confirmed
      if (topics.length) {
        const tids = topics.map((c) => c.id).filter(Boolean);
        const tdone = tids.length ? await sb.from("bridge_seen").select("msg").in("msg", tids) : { data: [] };
        const thandled = new Set(((tdone.data || []) as { msg: string }[]).map((x) => x.msg));
        const tuids = topics.filter((c) => !thandled.has(c.id)).slice(0, 10).map((c) => c.uid);
        const tmetas: { uid: number; size: number }[] = [];
        if (tuids.length) for await (const m of imap.fetch(tuids, { uid: true, size: true }, { uid: true })) tmetas.push({ uid: m.uid, size: m.size || 0 });
        const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", base = Deno.env.get("SUPABASE_URL") || "";
        const call = (fn: string, payload: unknown) => fetch(base + "/functions/v1/" + fn, { method: "POST", headers: { Authorization: "Bearer " + svc, "Content-Type": "application/json" },
          body: JSON.stringify(payload), signal: AbortSignal.timeout(90000) }).then((x) => x.text()).catch((e) => { console.error(fn, String(e)); return ""; });
        for (const m of tmetas) {
          let raw = "";
          if (m.size <= MAX_RAW) {
            const one = await imap.fetchOne(String(m.uid), { source: true }, { uid: true });
            raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
          }
          const cut = raw.search(/\r?\n\r?\n/);
          const hh = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
          const msgId = ((hh.get("message-id") || [""])[0] || "").slice(0, 200) || "none:" + await sha(m.uid + raw.slice(0, 2000));
          if (!raw) {
            if (!dry) await sb.rpc("topic_log", { key, tok: null, msg: msgId, reason: "המייל גדול מדי", who: "" });
            report.push({ topic: m.uid, ok: false, reason: "המייל גדול מדי" });
          } else {
            const v = judgeTopic(raw, GMAIL_USER);
            if (v.skip !== undefined) {
              // a mail from any address that is not the member's own never comes in, and is never answered (no back-scatter)
              if (!dry) await sb.rpc("topic_log", { key, tok: v.token, msg: msgId, reason: v.skip, who: v.from || "" });
              report.push({ topic: m.uid, ok: false, reason: v.skip });
            } else {
              const r = await sb.rpc("topic_post", { key, tok: v.token, from_addr: v.from, msg: msgId, title: v.title, body: v.text, dry });
              if (r.error) { report.push({ topic: m.uid, error: r.error.message }); continue; }   // not marked: the next run tries again
              const out = r.data as { ok: boolean; reason?: string; thread?: string; post?: string; ai?: boolean };
              report.push({ topic: m.uid, from: v.from, ...out, ...(dry ? { title: v.title, preview: v.text.slice(0, 200) } : {}) });
              if (!dry && out.ok && out.post && out.thread) {
                // the check is the site's own: ״עוזר AI: קוד אתי״ (guard_source, update-96/99) reads every post in the open forum, this one too, and
                // brings what it marks to ועדת רוח האתר. (aiCheckPost's old "flag" question is off on the site since 12.11.) A tag of the representative:
                if (out.ai) await call("ai", { kind: "bridge_ai", post: out.post });
                // the member's confirmation, with a link to the discussion, as an answer to his own mail
                await call("mail", { mode: "topic", key, thread: out.thread, ref: /^<[^<>\s]{3,200}>$/.test(msgId) ? msgId : "" });
              }
            }
          }
          if (!dry) await imap.messageFlagsAdd(String(m.uid), ["\\Seen"], { uid: true });
        }
      }
    } finally { lock.release(); }
    // update-283 (the live check, 20.12): a Gmail reaction may not reach INBOX at all. Gmail shows it as a mark on the mail it answers, not as a mail of its own, so it can sit
    // in "All Mail" without the INBOX label, and the INBOX pass above never sees it. So the reactions are also looked for in All Mail: only mail that answers a bridge mail
    // (In-Reply-To holds "bridge.m."), not from the site's own mailbox, handled once (bridge_seen) exactly like a reaction found in INBOX.
    if (bridged && !body.probe) {
      try {
        const allPath = ((await imap.list()) as { path: string; specialUse?: string }[]).find((b) => b.specialUse === "\\All")?.path || "[Gmail]/All Mail";
        const lock2 = await imap.getMailboxLock(allPath);
        try {
          const me = GMAIL_USER.toLowerCase();
          const found = (await imap.search({ since: new Date(Date.now() - 4 * 86400_000), header: { "in-reply-to": "bridge.m." } }, { uid: true })) || [];
          scan.allMail = found.length;
          const cand: { uid: number; id: string; mine: boolean; at: string }[] = [];
          if (found.length) for await (const m of imap.fetch(found.slice(-100), { uid: true, envelope: true }, { uid: true })) {
            // the site's own mail (the reactions it sends) is listed for the diagnostics, never handled
            cand.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200), at: m.envelope?.date ? new Date(m.envelope.date).toISOString() : "",
              mine: (m.envelope?.from || []).some((a) => (a.address || "").toLowerCase() === me) });
          }
          const ids = cand.map((c) => c.id).filter(Boolean);
          const seen = new Set<string>();
          if (ids.length) {
            // only bridge_seen: a reaction that an earlier run kept in site_inbox as an ordinary mail (the bridge was off then) is still a reaction, and was never marked
            for (const x of ((await sb.from("bridge_seen").select("msg").in("msg", ids)).data || []) as { msg: string }[]) seen.add(x.msg);
            scan.allMailSeen = cand.filter((c) => !c.mine && c.id && seen.has(c.id)).length;
          }
          // every mail found is described (the newest 10): what it is made of, who sent it (site or not), whether it was handled before, and what the judging says. No content, no addresses.
          for (const c of cand.slice(-10).reverse()) {
            const info: Record<string, unknown> = { at: c.at, mine: c.mine, seen: !!c.id && seen.has(c.id) };
            const meta = await imap.fetchOne(String(c.uid), { uid: true, size: true }, { uid: true });
            info.size = meta?.size || 0;
            let raw = "";
            if (meta && (meta.size || 0) <= MAX_RAW) {
              const one = await imap.fetchOne(String(c.uid), { source: true }, { uid: true });
              raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
            }
            if (raw) {
              const rp = reactionPart(raw), v = judgeReaction(raw, GMAIL_USER);
              info.types = partTypes(raw); info.reaction = rp.found; info.emoji = rp.emoji;
              info.verdict = v.skip !== undefined ? v.skip : "ok";
              const irt = v.skip === undefined ? v.irt : ((parseHeaders(raw.slice(0, Math.max(0, raw.search(/\r?\n\r?\n/)))).get("in-reply-to") || [""])[0] || "").slice(0, 120);
              info.irt = irt;
              if (irt) info.irtKnown = !!(await sb.from("bridge_mails").select("msgid").eq("msgid", irt).maybeSingle()).data;
            }
            scan.allMailInfo.push(info);
            if (c.mine || info.seen || !raw || !info.reaction) continue;   // a plain reply is the INBOX pass's work
            const mid = c.id || "none:" + await sha(c.uid + raw.slice(0, 2000));
            const x = await handleReaction(raw, mid);
            if (x.retry) { report.push({ allMail: c.uid, error: x.reason }); continue; }
            scan.allMailReactions++;
            report.push({ uid: c.uid, allMail: true, reaction: true, ...x });
          }
          // the last lines of the bridge's own log (kind, reason, time: no addresses), to see what the runs wrote
          const ev = await sb.from("bridge_events").select("at, kind, reason").order("id", { ascending: false }).limit(6);
          scan.events = (ev.data || []) as unknown[];
        } finally { lock2.release(); }
      } catch (e) { console.error("all mail", String(e)); report.push({ allMail: "error", error: String(e).slice(0, 200) }); }
    }
  } catch (e) {
    console.error("bridge", String(e));
    return Response.json({ error: String(e), done: report }, { status: 500 });
  } finally { try { await imap.logout(); } catch { /* closed */ } }
  // the Gmail API route: after IMAP is closed, only when someone is bridged (and, outside dry runs, not in the quiet time: returned above). Any failure stays inside this block.
  let gmailApi: Record<string, unknown> = { on: false };
  if (bridged && !body.probe) {
    try {
      const creds = { id: Deno.env.get("GMAIL_OAUTH_CLIENT_ID") || "", secret: Deno.env.get("GMAIL_OAUTH_CLIENT_SECRET") || "", refresh: Deno.env.get("GMAIL_OAUTH_REFRESH_TOKEN") || "" };
      gmailApi = await gmailReactionPass({
        creds, me: GMAIL_USER, deadline: Date.now() + 50_000,
        http: async (url, init) => { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) }); let json = null; try { json = await r.json(); } catch { /* not json */ } return { status: r.status, json }; },
        seenOf: async (ids) => new Set((((await sb.from("bridge_seen").select("msg").in("msg", ids)).data || []) as { msg: string }[]).map((x) => x.msg)),
        handle: async (raw, msgId) => { const x = await handleReaction(raw, msgId); report.push({ gmailApi: true, reaction: true, ok: x.ok, reason: x.reason, post: x.post }); return x; },
      });
      // a refused refresh token (revoked, or expired in a project left in "testing"): one line in the bridge log a day, for the management
      if (!dry && /^token: (invalid_grant|invalid_client|unauthorized_client)/.test(String(gmailApi.error || ""))) {
        await sb.rpc("bridge_log", { key, tok: null, msg: "gmail-oauth:" + new Date().toISOString().slice(0, 10), reason: "Gmail API: ההרשאה נדחתה (" + String(gmailApi.error).slice(7, 40) + "), צריך להנפיק refresh token מחדש", who: "" });
      }
    } catch (e) { console.error("gmail api", String(e)); gmailApi = { on: true, error: String(e).slice(0, 200) }; }
  }
  return Response.json({ dry, handled: report.length, scan, gmailApi, report });
});
