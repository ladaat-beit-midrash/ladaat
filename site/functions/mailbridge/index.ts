// לדעת · the mail bridge, inbound (a Supabase Edge Function). Called every 3 minutes by the database (update-40.sql,
// bridge_in_call), never during Shabbat. It reads new mail from the site's Gmail by IMAP and posts a reply on the site in
// the sender's name, only through the database function bridge_post(), which repeats every check.
// A message is accepted only when: the personal token in the address is valid and active, the From address is exactly the
// member's own email, and Gmail's Authentication-Results show dkim or spf "pass" for the sender's domain.
// Everything in the mail is untrusted: no HTML is posted (a mail without a plain part is turned into plain text), quoted history and
// signature cut, size limited, control and direction-override characters removed. The text is never handed to the AI.
// A mail bigger than MAX_RAW is not read whole: its structure (BODYSTRUCTURE) and only its text part are fetched (29.12.2026).
// Only a member's mail is opened by the bridge (29.12): the From of the envelope is checked before anything else of the mail is fetched;
// first the members whose bridge is on, then every other registered member. Any other sender's mail is kept in site_inbox as before.
// A file that could not be attached is told to the member in a short mail, in the same mail thread, once.
// Attachments of a reply (update-302): the same kinds and size as an upload on the site, into the "files" bucket under the member's own
// folder, and into posts.files by bridge_post. Pictures of the quote, the signature and logos are left out; what is refused is logged.
// Secrets: GMAIL_USER, GMAIL_APP_PASSWORD (the same as the "mail" function).
// A new discussion by mail (update-267): mail to <mailbox>+new<token>@ (the member's own address, from the site's settings) opens a discussion
// in the open forum through topic_post() only, with the same checks (token, exact From, DKIM/SPF, verified address, limits), and sends a
// confirmation mail (mail, mode 'topic'). This part runs whether or not anyone is bridged.
// A plain reply to a bridge mail (update-283): the bridge mails carry no Reply-To (Gmail then allows an emoji reaction), so the reply comes to the site's own address,
// and the member and the place are found by its In-Reply-To / References against bridge_mails (bridge_reply_token); the same checks, in bridge_post, as for a personal address.
// Every other incoming mail (not a reply to an update) is kept once in site_inbox for the management (update-260): plain text only.
// Called by hand: {key, probe:true} only logs in; {key, dry:true} judges the waiting mail and changes nothing.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { ImapFlow } from "npm:imapflow@1.0.164";
import { Buffer } from "node:buffer";
import nodemailer from "npm:nodemailer@6.9.16";

// <core> pure logic, tested by site/functions/mailbridge/test.mjs (which cuts this part out of the file). No imports in here.
const TOKEN_RE = /^[0-9a-f]{64}$/;
const MAX_RAW = 300_000;       // a message bigger than this is not read whole, only its headers and its text part
const MAX_PART = 2_000_000;    // the most that is fetched of a text part
const MAX_FILE = 20 * 1024 * 1024, MAX_FILES = 20;   // the "files" bucket's own limit is used; this is for when it cannot be read
const MAX_FILE_TOP = 50 * 1024 * 1024;               // never more, whatever the bucket says (the function's memory)
const MAX_TRIES = 3;                                 // after this many tries that did not end (a failure, or the function fell) the files are given up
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

// HTML as a mail program writes it, cut where the quoted history or the signature begins
function htmlNew(html: string): string {
  const marks = [/<(?:div|blockquote)\b[^>]*\bclass\s*=\s*["'][^"']*\b(?:gmail_quote|gmail_signature|yahoo_quoted|moz-cite-prefix|moz-signature|OutlookMessageHeader)\b/i,
    /<[a-z]+\b[^>]*\bdata-smartmail\s*=\s*["']gmail_signature/i, /<blockquote\b[^>]*\btype\s*=\s*["']?cite/i,
    /<[a-z]+\b[^>]*\bid\s*=\s*["']?(?:x_)?(?:divRplyFwdMsg|appendonsend|mail-editor-reference-message-container|Signature|ms-outlook-mobile-signature)\b/i,
    /<div\b[^>]*\bstyle\s*=\s*["']border:none;border-top:solid #(?:E1E1E1|B5C4DF)/i];
  let cut = html.length;
  for (const re of marks) { const m = re.exec(html); if (m && m.index < cut) cut = m.index; }
  return html.slice(0, cut);
}
// HTML to plain text, for a mail that has no plain part. The result is text only: every tag is dropped
function htmlToText(html: string): string {
  const named: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rlm: "\u200F", lrm: "\u200E", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026" };
  const chr = (n: number) => (n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "");
  return html.replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<(style|script|head|title)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/\s+/g, " ")
    .replace(/<(div|p)\b[^<>]*>\s*<br\b[^<>]*>\s*<\/\1>/gi, "<br>")   // an empty line, as Gmail writes it
    .replace(/<\/?(?:div|p|li|ul|ol|tr|table|h[1-6]|blockquote|pre)\b[^<>]*>/gi, "\u0001")
    .replace(/<br\b[^<>]*>/gi, "\n").replace(/<[^<>]*>/g, "")
    .replace(/ *\u0001[\u0001 ]*/g, "\n")
    .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (all, x, d, n) => (x ? chr(parseInt(x, 16)) : d ? chr(+d) : named[n.toLowerCase()] ?? all))
    .split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// the first text/plain part that is not an attachment, and when there is none the first text/html part as plain text.
// raw is the message as a binary (latin1) string. useHtml false: the plain part only (the site inbox and the mailbox view)
function plainText(raw: string, useHtml = true): { text: string | null; attachments: number } {
  let text: string | null = null, html: string | null = null, attachments = 0;
  const walk = (part: string, depth: number) => {
    const cut = part.search(/\r?\n\r?\n/);
    const head = parseHeaders(cut < 0 ? part : part.slice(0, cut));
    const body = cut < 0 ? "" : part.slice(cut).replace(/^\r?\n\r?\n/, "");
    const ct = (head.get("content-type") || ["text/plain"])[0], type = ct.split(";")[0].trim().toLowerCase();
    const disp = (head.get("content-disposition") || [""])[0].toLowerCase();
    if (type.startsWith("multipart/") && depth < 6) {
      const b = param(ct, "boundary");
      if (b) for (const p of body.split("--" + b).slice(1).filter((x) => !x.startsWith("--"))) walk(p.replace(/^\r?\n/, ""), depth + 1);
      return;
    }
    if (disp.startsWith("attachment") || (type !== "text/plain" && type !== "text/html")) { attachments++; return; }
    if (type === "text/plain" ? text !== null : html !== null) return;
    const t = decodeBytes(decodeTransfer(body, (head.get("content-transfer-encoding") || [""])[0]), param(ct, "charset"));
    if (type === "text/plain") text = t; else html = t;
  };
  walk(raw, 0);
  if (useHtml && text === null && html !== null) text = htmlToText(htmlNew(html));
  return { text, attachments };
}

// the tier of a sender among the members: 1 = the bridge is on, 2 = another registered member (also the extra sign-in address), 0 = not a member.
// Exactly one From address, else 0
function senderTier(from: { address?: string }[] | undefined, on: Set<string>, members: Set<string>): 0 | 1 | 2 {
  if (!from || from.length !== 1) return 0;
  const a = String(from[0].address || "").trim().toLowerCase();
  return on.has(a) ? 1 : members.has(a) ? 2 : 0;
}
// the short mail to a member whose file did not get into the message: which file, why, and whether the message itself got in
function failNotice(dropped: { name: string; why: string }[], posted: boolean, newTopic = false): string {
  return "שלום,\n\n" + (posted
    ? (newTopic ? "הדיון ששלחת במייל נפתח באתר" : "ההודעה ששלחת במייל נכנסה לאתר") + ", אבל " + (dropped.length > 1 ? "הקבצים האלה לא עלו:" : "הקובץ הזה לא עלה:")
    : "ההודעה ששלחת במייל לא נכנסה לאתר, כי לא היה בה טקסט ו" + (dropped.length > 1 ? "הקבצים לא עלו:" : "הקובץ לא עלה:"))
    + "\n" + dropped.slice(0, 10).map((x) => "• " + x.name + ": " + x.why).join("\n")
    + "\n\nאפשר לצרף " + (dropped.length > 1 ? "אותם" : "אותו") + " באתר עצמו, אם הסוג והגודל מותרים.\n\nהנהלת בית המדרש";
}

// ---- a mail read by its structure (imapflow's bodyStructure): which part is the text, and which parts are files ----
type BsNode = { part?: string; type?: string; parameters?: Record<string, string>; id?: string; encoding?: string; size?: number; disposition?: string; dispositionParameters?: Record<string, string>; childNodes?: BsNode[] };
type FilePart = { part: string; type: string; name: string; disposition: string; cid: string; size: number; encoding: string };
type MailPlan = { plain: BsNode | null; html: BsNode | null; reaction: BsNode | null; files: FilePart[]; report: boolean };
function mailPlan(root: BsNode | undefined): MailPlan {
  const out: MailPlan = { plain: null, html: null, reaction: null, files: [], report: String(root?.type || "").toLowerCase() === "multipart/report" };
  const walk = (n: BsNode, depth: number) => {
    const type = String(n.type || "text/plain").toLowerCase();
    if (type.startsWith("multipart/")) { if (depth < 8) for (const c of n.childNodes || []) walk(c, depth + 1); return; }
    const node = { ...n, type, part: n.part || "1" };
    const disposition = String(n.disposition || "").toLowerCase(), name = String(n.dispositionParameters?.filename || n.parameters?.name || "");
    if (disposition !== "attachment") {
      if (type === "text/vnd.google.email-reaction+json") { out.reaction ||= node; return; }
      if (type === "text/plain" && !out.plain) { out.plain = node; return; }
      if (type === "text/html" && !out.html) { out.html = node; return; }
      if (type.startsWith("text/") && !name) return;
    }
    out.files.push({ part: node.part, type, name, disposition, cid: String(n.id || "").replace(/^<|>$/g, ""), size: Number(n.size) || 0, encoding: String(n.encoding || "") });
  };
  if (root) walk(root, 0);
  return out;
}
// the message as if it held only its text part: the mail's own headers (in their order, so Gmail's Authentication-Results stays on top), the part's type and encoding
function onlyPart(head: string, node: BsNode | null, body: string, report: boolean): string {
  const lines: string[] = [];
  let skip = false;
  for (const l of head.replace(/\r\n/g, "\n").split("\n")) {
    if (!/^[ \t]/.test(l)) skip = !report && /^content-(type|transfer-encoding|disposition)\s*:/i.test(l);
    if (l && !skip) lines.push(l);
  }
  if (!report && node) {
    const cs = String(node.parameters?.charset || "").replace(/[^A-Za-z0-9._:-]/g, "");
    lines.push("Content-Type: " + node.type + (cs ? "; charset=" + cs : ""), "Content-Transfer-Encoding: " + String(node.encoding || "7bit").replace(/[^a-z0-9-]/gi, ""));
  } else if (!report) lines.push("Content-Type: application/octet-stream", "Content-Disposition: attachment");
  return lines.join("\r\n") + "\r\n\r\n" + (report ? "" : body);
}

// the site's own kinds of attachment (attType in kikar.html, the bucket and post_files_ok); a mail program often says only "octet-stream"
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", HTMLF = "application/vnd.ladaat.html";
const EXT_TYPE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", pdf: "application/pdf", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" };
const TYPE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf", [DOCX]: "docx", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/wav": "wav", "audio/webm": "webm" };
function fileKind(name: string, type: string): { type: string; why?: undefined } | { type?: undefined; why: string } {
  const ext = (/\.([a-z0-9]{1,8})$/i.exec(name) || [])[1]?.toLowerCase() || "";
  let t = type.toLowerCase();
  if (/^(docm|dotm|doc|dot)$/.test(ext)) return { why: "Word ישן או עם מאקרו" };
  if (ext === "html" || ext === "htm" || t === "text/html") return { type: HTMLF };
  if (ext === "docx" && (t === DOCX || t === "application/octet-stream" || !t)) return { type: DOCX };
  if (t === "application/octet-stream" || !t) t = EXT_TYPE[ext] || t;
  if (t === "image/jpg" || t === "image/pjpeg") t = "image/jpeg";
  if (t === "application/x-pdf") t = "application/pdf";
  if (t.startsWith("image/")) return /^image\/(jpeg|png|gif|webp|bmp|avif)$/.test(t) ? { type: t } : { why: "סוג תמונה שהאתר לא מציג" };
  if (/^audio\/[a-z0-9.+-]+$/.test(t) || t === "application/pdf" || t === DOCX) return { type: t };
  if (t.startsWith("video/")) return { why: "סרטון אפשר לצרף רק בצ'אט עוזר AI" };
  return { why: "סוג קובץ שהאתר לא מתיר" };
}
const fileName = (name: string, type: string, i: number) =>
  name.replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\/\\]/g, "").trim().slice(-200) || "קובץ-" + (i + 1) + "." + (TYPE_EXT[type] || "bin");
// which parts go into the message. A part with a Content-ID that the HTML shows goes only when the NEW text shows it (not the quote or the
// signature); one that no HTML shows goes only when it is a real attachment. A small picture inside the text is a logo.
function pickFiles(files: FilePart[], html: string, max = MAX_FILE): { take: (FilePart & { kind: string })[]; dropped: { name: string; why: string }[]; inline: number } {
  const cids = (h: string) => new Set([...h.matchAll(/cid:([^"'\s>)\]]{1,300})/gi)].map((m) => { try { return decodeURIComponent(m[1]); } catch { return m[1]; } }));
  const all = cids(html), fresh = cids(htmlNew(html));
  const take: (FilePart & { kind: string })[] = [], dropped: { name: string; why: string }[] = [];
  let inline = 0;
  files.forEach((f, i) => {
    const shown = !!f.cid && all.has(f.cid);
    if (shown ? !fresh.has(f.cid) : !!f.cid && f.disposition !== "attachment") { inline++; return; }
    if (shown && f.disposition !== "attachment" && f.type.startsWith("image/") && f.size < 15_000) { inline++; return; }
    const k = fileKind(f.name, f.type), name = fileName(f.name, k.type || f.type, i);
    const bytes = f.encoding === "base64" ? Math.floor(f.size * 0.73) : f.encoding === "quoted-printable" ? Math.floor(f.size / 3) : f.size;   // at least this many
    if (k.why !== undefined) dropped.push({ name, why: k.why });
    else if (bytes > max) dropped.push({ name, why: "גדול מ-" + Math.floor(max / 1048576) + "MB" });
    else if (take.length >= MAX_FILES) dropped.push({ name, why: "יותר מ-" + MAX_FILES + " קבצים" });
    else take.push({ ...f, name, kind: k.type });
  });
  return { take, dropped, inline };
}
// a JPEG without its EXIF, XMP and IPTC blocks (the place a phone photo was taken among them), as the site's own upload drops them; only the
// picture's orientation is kept. Anything that is not a readable JPEG comes back as it is.
function cleanJpeg(b: Uint8Array): { bytes: Uint8Array; turned: boolean } {
  if (b[0] !== 0xFF || b[1] !== 0xD8) return { bytes: b, turned: false };
  const keep: Uint8Array[] = [];
  let i = 2, orient = 1;
  while (i + 4 <= b.length && b[i] === 0xFF && b[i + 1] !== 0xDA) {
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return { bytes: b.slice(0, 2), turned: false };
    if (m === 0xE1 && String.fromCharCode(...b.slice(i + 4, i + 8)) === "Exif") {
      const t = i + 10, le = b[t] === 0x49;
      const u16 = (o: number) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
      const u32 = (o: number) => (le ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2));
      const ifd = t + u32(t + 4);
      if (ifd + 2 <= i + 2 + len) for (let n = u16(ifd), e = ifd + 2; n > 0 && e + 12 <= i + 2 + len; n--, e += 12) if (u16(e) === 0x0112) orient = u16(e + 8);
    }
    if (m !== 0xE1 && m !== 0xED && m !== 0xFE) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  const o = orient >= 2 && orient <= 8 ? orient : 1;
  if (o !== 1) keep.unshift(new Uint8Array([0xFF, 0xE1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]));
  const parts = [b.subarray(0, 2), ...keep, b.subarray(i)];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return { bytes: out, turned: o >= 5 };
}
// a picture's size, kept with the file so the page holds its place (picBox), as the site's upload does
function imageSize(b: Uint8Array, type: string, turned = false): { w: number; h: number } | null {
  let w = 0, h = 0;
  const be = (o: number) => (b[o] << 8) | b[o + 1];
  if (type === "image/png" && b.length > 24) { w = be(16) * 65536 + be(18); h = be(20) * 65536 + be(22); }
  else if (type === "image/gif" && b.length > 10) { w = b[6] | (b[7] << 8); h = b[8] | (b[9] << 8); }
  else if (type === "image/jpeg") {
    for (let i = 2; i + 9 < b.length && b[i] === 0xFF; i += 2 + be(i + 2)) {
      const m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { h = be(i + 5); w = be(i + 7); break; }
    }
  }
  return w && h ? (turned ? { w: h, h: w } : { w, h }) : null;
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
  t = t.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\[(image|cid):[^\]\n]{0,200}\]/g, "");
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
function judge(raw: string, gmailUser: string, tokenOverride?: string, hasFiles = false): Verdict {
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
  if (p.text === null && !hasFiles) return no("אין טקסט פשוט במייל");
  const text = cleanBody(p.text || "");
  if (!text && !hasFiles) return no("הודעה ריקה");
  return { token: tk.token, from, text, emoji: hasFiles ? null : emojiOnly(text) };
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
  const p = plainText(raw, false);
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
type ReactVerdict = { skip: string; from: string | null } | { skip?: undefined; from: string; emoji: string; irt: string };
function judgeReaction(raw: string, gmailUser: string): ReactVerdict {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const from = singleAddress(h.get("from"));
  const no = (skip: string): ReactVerdict => ({ skip, from });
  const rp = reactionPart(raw);
  if (!rp.found) return no("אין סימון במייל");
  if (!rp.emoji) return no("הסימון לא תקין");
  const auto = automatic(h, gmailUser); if (auto) return no(auto);
  if (!from) return no("כתובת השולח לא תקינה");
  const bad = authFailure(h, from); if (bad) return no(bad);
  const irt = h.get("in-reply-to") || [];
  const id = irt.length === 1 ? /^<[^<>\s]{3,300}>$/.exec(irt[0].trim()) : null;
  if (!id) return no("אין מייל יחיד שהסימון עונה עליו");
  return { from, emoji: rp.emoji, irt: id[0] };
}
// </core>

const GMAIL_USER = Deno.env.get("GMAIL_USER") || "", GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const latin1String = (b: Uint8Array) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("latin1");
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
        const p = plainText(raw, false);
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
  // a part of the open mailbox's message, as it is in the mail (BODY.PEEK: nothing becomes read)
  async function fetchPart(uid: number, part: string, max?: number): Promise<Uint8Array> {
    const m = await imap.fetchOne(String(uid), { bodyParts: [max ? { key: part, start: 0, maxLength: max } : part] }, { uid: true });
    const v = m && m.bodyParts ? [...(m.bodyParts as Map<string, Uint8Array>).values()][0] : null;
    if (!v) throw new Error("part " + part + " was not returned");
    return v;
  }
  // one message: whole when it is small; else its headers and only its text part. plan says which parts are files, html is for their Content-IDs
  async function readMail(uid: number, size: number): Promise<{ raw: string; plan: MailPlan; html: string; big: boolean; at: number }> {
    const big = size > MAX_RAW;
    const m = await imap.fetchOne(String(uid), { uid: true, bodyStructure: true, internalDate: true, ...(big ? { headers: true } : { source: true }) }, { uid: true });
    if (!m) return { raw: "", plan: mailPlan(undefined), html: "", big, at: Date.now() };
    const at = new Date((m as { internalDate?: Date | string }).internalDate || Date.now()).getTime();
    const plan = mailPlan(m.bodyStructure as BsNode);
    let raw = "", html = "";
    const htmlOf = async () => {
      const n = plan.html!;
      return decodeBytes(decodeTransfer(latin1String(await fetchPart(uid, n.part!, MAX_PART)), n.encoding || ""), n.parameters?.charset || "");
    };
    if (big) {
      const node = plan.reaction || plan.plain || plan.html;
      raw = onlyPart(latin1String(m.headers as Uint8Array), node, node && !plan.report ? latin1String(await fetchPart(uid, node.part!, MAX_PART)) : "", plan.report);
    } else if (m.source) raw = latin1String(m.source as Uint8Array);   // bytes as they are (not windows-1252)
    if (plan.html && plan.files.some((f) => f.cid)) html = await htmlOf();
    return { raw, plan, html, big, at };
  }
  // the reply's files go to the "files" bucket, in the member's own folder of the place, as uploadFile in site/db.js does
  type Stored = { name: string; type: string; size: number; path: string; w?: number; h?: number };
  async function storeFiles(uid: number, take: (FilePart & { kind: string })[], space: string, member: string, dropped: { name: string; why: string }[]): Promise<Stored[] | null> {
    const done: Stored[] = [];
    for (const f of take) {
      // in pieces, decoded on the way (imapflow's download), so a big file is held once and not also as its base64 text
      const d = await imap.download(String(uid), f.part, { uid: true, chunkSize: 512 * 1024 });
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (d.content) for await (const c of d.content as AsyncIterable<Uint8Array>) { size += c.length; if (size <= maxFile) chunks.push(c); }
      let bytes: Uint8Array = size > maxFile ? new Uint8Array(maxFile + 1) : Buffer.concat(chunks);
      chunks.length = 0;
      let turned = false;
      if (f.kind === "image/jpeg") ({ bytes, turned } = cleanJpeg(bytes));
      if (!bytes.length || bytes.length > maxFile) { dropped.push({ name: f.name, why: bytes.length ? "גדול מ-" + Math.floor(maxFile / 1048576) + "MB" : "קובץ ריק" }); continue; }
      const path = "spaces/" + space + "/" + member + "/" + crypto.randomUUID() + "." + (TYPE_EXT[f.kind] || "bin");
      const u = await sb.storage.from("files").upload(path, bytes, { contentType: f.kind, upsert: false, cacheControl: "3600" });
      if (u.error) {
        if (/mime|not supported|too large|maximum/i.test(u.error.message)) { dropped.push({ name: f.name, why: "האחסון סירב" }); continue; }
        console.error("upload", u.error.message);
        await removeFiles(done);
        return null;   // a passing failure: the next run tries the whole mail again
      }
      done.push({ name: f.name, type: f.kind, size: bytes.length, path, ...(f.kind.startsWith("image/") ? imageSize(bytes, f.kind, turned) || {} : {}) });
    }
    return done;
  }
  async function removeFiles(list: Stored[]) {
    if (!list.length) return;
    const r = await sb.storage.from("files").remove(list.map((f) => f.path));
    if (r.error) console.error("remove", r.error.message);
  }
  type Mail = Awaited<ReturnType<typeof readMail>>;
  let maxFile = MAX_FILE;
  // the members' addresses: on = the bridge is on for the member, members = every member who was not removed. A failed read stops the run
  // (a member taken for a stranger would have the mail marked as handled)
  const on = new Set<string>(), members = new Set<string>();
  async function loadSenders() {
    // bridge_senders (update-302) reads the members' addresses in the database, the sign-in ones among them
    const r = await sb.rpc("bridge_senders", { key });
    let list = r.data as { a: string; on: boolean }[] | null;
    if (r.error) {
      if (!/Could not find the function|does not exist/i.test(r.error.message)) throw new Error("members: " + r.error.message);
      // the function went up before update-302: the addresses of the profiles alone, so the bridge does not stop
      const p = await sb.from("profiles").select("id, email").is("removed_at", null).limit(1000);
      const e = await sb.from("mail_bridge").select("member_id").eq("enabled", true);
      if (p.error || e.error) throw new Error("members: " + (p.error || e.error)!.message);
      const enabled = new Set((e.data as { member_id: string }[]).map((x) => x.member_id));
      list = (p.data as { id: string; email: string | null }[]).map((x) => ({ a: String(x.email || ""), on: enabled.has(x.id) }));
    }
    for (const x of list || []) { const k = x.a.trim().toLowerCase(); if (!k) continue; members.add(k); if (x.on) on.add(k); }
    const b = await sb.storage.getBucket("files");
    maxFile = Math.min(MAX_FILE_TOP, Number(b.data?.file_size_limit) || MAX_FILE);
  }
  const tierOf = (from: { address?: string }[] | undefined) => senderTier(from, on, members);
  // the short mail about files that did not get in: an answer to the member's own mail, marked automatic so nothing answers it back. Sent only after
  // the mail was recorded as handled (bridge_seen), so once; a failure to send is only logged
  async function tellMember(mail: Mail, to: string, dropped: { name: string; why: string }[], posted: boolean, newTopic = false) {
    if (dry || !dropped.length) return;
    try {
      const cut = mail.raw.search(/\r?\n\r?\n/), h = parseHeaders(cut < 0 ? mail.raw : mail.raw.slice(0, cut));
      const id = (/<[^<>\s]{3,300}>/.exec((h.get("message-id") || [""])[0]) || [""])[0];
      const subject = decodeHeader((h.get("subject") || [""])[0]).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/^\s*(re\s*:\s*)+/i, "").trim().slice(0, 150);
      const refs = [...(h.get("references") || []).flatMap((x) => x.match(/<[^<>\s]{3,300}>/g) || []).slice(-10), ...(id ? [id] : [])];
      const text = failNotice(dropped, posted, newTopic);
      const smtp = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
      await smtp.sendMail({ from: `"לדעת" <${GMAIL_USER}>`, to, subject: "Re: " + (subject || "לדעת"), text,
        html: '<div dir="rtl" style="white-space:pre-wrap">' + text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</div>",
        headers: { "Auto-Submitted": "auto-replied" }, ...(id ? { inReplyTo: id, references: refs.join(" ") } : {}) });
      smtp.close();
    } catch (e) { console.error("notice", String(e)); }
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
  async function handleReply(mail: Mail, msgId: string, uid: number, tok?: string): Promise<{ ok: boolean; reason?: string; retry?: boolean; later?: boolean }> {
    const raw = mail.raw, sel = pickFiles(mail.plan.files, mail.html, maxFile);
    const v = judge(raw, GMAIL_USER, tok, sel.take.length + sel.dropped.length > 0);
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
    const args = { key, tok: v.token, from_addr: v.from, msg: msgId, body: v.text };
    // files: bridge_post is first asked dry (every check, and the place), so nothing is uploaded for a mail that will be refused
    let files: Stored[] = [], checked = false;
    if (sel.take.length || sel.dropped.length) {
      const d = await sb.rpc("bridge_post", { ...args, dry: true, files: [{}] });
      // before update-302 the function has no "files": the text is posted alone, as before, and the files are logged
      if (d.error && /Could not find the function|does not exist/i.test(d.error.message)) sel.take.splice(0).forEach((f) => sel.dropped.push({ name: f.name, why: "האתר עוד לא מקבל קבצים במייל" }));
      else if (d.error) { report.push({ uid, error: d.error.message }); return { ok: false, retry: true }; }
      else {
        const p = d.data as { ok: boolean; reason?: string; member?: string; space?: string };
        checked = p.ok;
        // refused for another reason (the bridge is off, another address...): the real call below records it, without files
        if (p.ok && !dry && sel.take.length) {
          // a line in the log before each try, taken out when it ends: so a mail whose files fell the function or the storage again and
          // again does not stop the bridge. The text goes in without them, and the member is told
          const mark = "ניסיון העלאה " + (await sha(msgId)).slice(0, 16);
          const tried = await sb.from("bridge_events").select("id").eq("reason", mark);
          if (tried.error) { report.push({ uid, error: tried.error.message }); return { ok: false, retry: true, later: true }; }
          if ((tried.data || []).length >= MAX_TRIES) sel.take.splice(0).forEach((f) => sel.dropped.push({ name: f.name, why: "תקלה בהעלאה" }));
          else {
            await sb.from("bridge_events").insert({ kind: "refused", member_id: p.member, space_id: p.space, reason: mark, who: v.from.slice(0, 120) });
            const stored = await storeFiles(uid, sel.take, p.space!, p.member!, sel.dropped);
            if (!stored) { report.push({ uid, error: "file upload failed" }); return { ok: false, retry: true, later: true }; }
            files = stored;
          }
          await sb.from("bridge_events").delete().eq("reason", mark);
        }
      }
    }
    // no text and no file that got in: nothing to post. Recorded once, and the member is told
    if (!v.text && !files.length && !(dry && sel.take.length)) {
      const reason = "לא היה טקסט, והקובץ לא צורף";
      if (!dry) {
        const w = await sb.rpc("bridge_log", { key, tok: v.token, msg: msgId, reason, who: v.from });
        if (w.error) { report.push({ uid, error: w.error.message }); return { ok: false, retry: true }; }
        // only when the database's own checks passed (the dry call): a member whose reply would be accepted
        if (checked) await tellMember(mail, v.from, sel.dropped, false);
      }
      report.push({ uid, from: v.from, ok: false, reason, dropped: sel.dropped });
      return { ok: false, reason };
    }
    const r = await sb.rpc("bridge_post", { ...args, dry, ...(dry && sel.take.length ? { files: [{}] } : files.length ? { files } : {}) });
    if (r.error) { await removeFiles(files); report.push({ uid, error: r.error.message }); return { ok: false, retry: true }; }
    const outcome = r.data as { ok: boolean; reason?: string; ai?: boolean; post?: string; member?: string; space?: string };
    if (!outcome.ok) await removeFiles(files);
    // what did not get into the message, for the management ("bridge_events")
    else if (!dry) {
      const notes = sel.dropped.slice(0, 10).map((x) => "קובץ לא צורף (" + x.why + "): " + x.name);
      if (sel.inline) notes.push("לא צורפו " + sel.inline + " תמונות של ציטוט, חתימה או לוגו");
      if (notes.length) {
        const w = await sb.from("bridge_events").insert(notes.map((n) => ({ kind: "refused", member_id: outcome.member, space_id: outcome.space, reason: n.slice(0, 80), who: v.from.slice(0, 120) })));
        if (w.error) console.error("bridge_events", w.error.message);
      }
      await tellMember(mail, v.from, sel.dropped, true);
    }
    report.push({ uid, from: v.from, ...outcome, ...(sel.take.length || sel.dropped.length || sel.inline ? { files: dry ? sel.take.map((f) => f.name) : files.map((f) => f.name), dropped: sel.dropped, inline: sel.inline } : {}), ...(dry ? { preview: v.text.slice(0, 200) } : {}) });
    // the AI representative was tagged in the mail (update-159): site/functions/ai answers, server to server, with the service key
    if (!dry && outcome.ok && outcome.ai && outcome.post) {
      const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/ai", { method: "POST", headers: { Authorization: "Bearer " + svc, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bridge_ai", post: outcome.post }), signal: AbortSignal.timeout(90000) }).then((x) => x.body?.cancel()).catch((e) => console.error("bridge_ai", String(e)));
    }
    return outcome;
  }
  try {
    if (!body.probe) await loadSenders();
    const lock = await imap.getMailboxLock("INBOX");
    try {
      if (body.probe) return Response.json({ probe: "ok", inbox: (imap.mailbox as { exists?: number }).exists });
      const since = new Date(Date.now() - 4 * 86400_000);
      // only mail sent to a plus address of the site mailbox is looked at; everything else stays untouched.
      // read or unread makes no difference (someone may have opened it in Gmail): what was handled is known from bridge_seen.
      const plus = GMAIL_USER.split("@")[0].toLowerCase() + "+";
      const recent = (await imap.search({ since }, { uid: true })) || [];
      scan.inbox = recent.length;
      type Cand = { uid: number; id: string; tier: 0 | 1 | 2; env: Env };
      const cands: Cand[] = [], topics: Cand[] = [];
      const topicPlus = new RegExp("^" + plus.replace(/[.+]/g, "\\$&") + "new[0-9a-f]{64}@");
      // the mailbox's own address, for the members' "new discussion" addresses (update-267; quietly skipped before it is installed)
      if (!dry) { const ti = await sb.rpc("topic_inbox", { key, addr: GMAIL_USER }); if (ti.error && !/topic_inbox/.test(ti.error.message)) console.error("topic_inbox", ti.error.message); }
      type Env = { messageId?: string; subject?: string; date?: Date | string; from?: { name?: string; address?: string }[]; to?: { address?: string }[]; cc?: { address?: string }[] };
      const others: Cand[] = [];
      const me = GMAIL_USER.toLowerCase();
      if (recent.length) for await (const m of imap.fetch(recent.slice(-300), { uid: true, envelope: true }, { uid: true })) {
        const to = [...(m.envelope?.to || []), ...(m.envelope?.cc || [])];
        const c: Cand = { uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200), tier: tierOf(m.envelope?.from), env: m.envelope || {} };
        if (to.some((a) => topicPlus.test((a.address || "").toLowerCase()))) topics.push(c);
        else if (to.some((a) => (a.address || "").toLowerCase().startsWith(plus))) { if (bridged) cands.push(c); }
        else if (!(m.envelope?.from || []).some((a) => (a.address || "").toLowerCase() === me)) others.push(c);
      }
      scan.bridgeMail = cands.length + topics.length; scan.other = others.length;
      // the members whose bridge is on first, then the other members, then the rest; the newest first inside each
      const byTier = (a: Cand, b: Cand) => (a.tier || 3) - (b.tier || 3) || b.uid - a.uid;
      // a plus-address mail from an address that is not a member's is not opened: one line in the log, from its envelope alone
      const stranger = async (c: Cand, fn: "bridge_log" | "topic_log") => {
        const to = [...(c.env.to || []), ...(c.env.cc || [])].map((a) => (a.address || "").toLowerCase()).join(" ");
        const tok = (/\+(?:new)?([0-9a-f]{64})@/.exec(to) || [])[1] || null;
        if (!dry) await sb.rpc(fn, { key, tok, msg: c.id || "none:uid" + c.uid, reason: "השולח אינו חבר", who: String(c.env.from?.[0]?.address || "").slice(0, 120) });
        return { ok: false, reason: "השולח אינו חבר" };
      };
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
          for (const o of others.filter((x) => !x.id || !have.has(x.id)).sort(byTier).slice(0, 30)) {
            const meta = await imap.fetchOne(String(o.uid), { uid: true, size: true }, { uid: true });
            const size = meta ? meta.size || 0 : 0;
            let raw = "", mail: Mail | null = null;
            if (o.tier && bridged) { mail = await readMail(o.uid, size); raw = mail.raw; }
            else if (meta && size <= MAX_RAW) {   // the site inbox, as before
              const one = await imap.fetchOne(String(o.uid), { source: true }, { uid: true });
              raw = one && one.source ? latin1String(one.source as Uint8Array) : "";
            }
            // a Gmail reaction on a bridge mail comes to the site's own address (not to a personal one): handled here, and kept out of the inbox (update-282)
            if (mail && raw && reactionPart(raw).found) {
              const mid = o.id || "none:" + await sha(o.uid + raw.slice(0, 2000));
              const x = await handleReaction(raw, mid);
              if (!x.retry) { report.push({ uid: o.uid, reaction: true, ...x }); continue; }
            }
            // a plain reply to a bridge mail (update-283): the mail came to the site's own address, and the database finds the member and the place by the
            // Message-IDs it answers. Posted by bridge_post with the same checks as a reply to a personal address. Before update-283 is installed, or when no
            // id is a bridge mail, it stays an ordinary incoming mail (site_inbox), as before.
            if (mail && raw) {
              const refs = replyRefs(raw);
              const tr = refs.length ? await sb.rpc("bridge_reply_token", { key, refs }) : null;
              if (tr && !tr.error && typeof tr.data === "string" && tr.data) {
                const mid = o.id || "none:" + await sha(o.uid + raw.slice(0, 2000));
                const x = await handleReply(mail, mid, o.uid, tr.data);
                if (x.later) continue;   // the files did not go up: not kept in the inbox, so the next run tries the reply again
                if (!x.retry) { if (x.ok === false && !report.some((y) => (y as { uid: number }).uid === o.uid)) report.push({ uid: o.uid, ok: false, reason: x.reason }); continue; }
              }
            }
            if (mail?.big) raw = "";   // the site inbox keeps a big mail as before: not read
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
      const fresh = cands.filter((c) => !handled.has(c.id)).sort(byTier);
      for (const c of fresh.filter((x) => !x.tier).slice(0, 20)) {
        report.push({ uid: c.uid, ...(await stranger(c, "bridge_log")) });
        if (!dry) await imap.messageFlagsAdd(String(c.uid), ["\\Seen"], { uid: true });
      }
      const uids = fresh.filter((c) => c.tier).slice(0, 20).map((c) => c.uid);
      const metas: { uid: number; size: number }[] = [];
      if (uids.length) for await (const m of imap.fetch(uids, { uid: true, size: true }, { uid: true })) metas.push({ uid: m.uid, size: m.size || 0 });
      metas.sort((a, b) => uids.indexOf(a.uid) - uids.indexOf(b.uid));
      for (const m of metas) {
        let msgId = "";
        const mail = await readMail(m.uid, m.size), raw = mail.raw;
        const cut = raw.search(/\r?\n\r?\n/);
        const hh = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
        msgId = ((hh.get("message-id") || [""])[0] || "").slice(0, 200) || "none:" + await sha(m.uid + raw.slice(0, 2000));
        let outcome: { ok: boolean; reason?: string };
        if (!raw) {
          outcome = { ok: false, reason: "המייל לא נקרא" };
          if (!dry) await sb.rpc("bridge_log", { key, tok: null, msg: msgId || "big:" + m.uid, reason: outcome.reason, who: "" });
        } else if (reactionPart(raw).found) {
          // an emoji reaction (update-282), never a text reply
          const o = await handleReaction(raw, msgId);
          if (o.retry) { report.push({ uid: m.uid, error: o.reason }); continue; }   // not marked: the next run tries again
          outcome = o;
          report.push({ uid: m.uid, reaction: true, ...o });
        } else {
          const o = await handleReply(mail, msgId, m.uid);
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
        const tfresh = topics.filter((c) => !thandled.has(c.id)).sort(byTier);
        for (const c of tfresh.filter((x) => !x.tier).slice(0, 10)) {
          report.push({ topic: c.uid, ...(await stranger(c, "topic_log")) });
          if (!dry) await imap.messageFlagsAdd(String(c.uid), ["\\Seen"], { uid: true });
        }
        const tuids = tfresh.filter((c) => c.tier).slice(0, 10).map((c) => c.uid);
        const tmetas: { uid: number; size: number }[] = [];
        if (tuids.length) for await (const m of imap.fetch(tuids, { uid: true, size: true }, { uid: true })) tmetas.push({ uid: m.uid, size: m.size || 0 });
        const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", base = Deno.env.get("SUPABASE_URL") || "";
        const call = (fn: string, payload: unknown) => fetch(base + "/functions/v1/" + fn, { method: "POST", headers: { Authorization: "Bearer " + svc, "Content-Type": "application/json" },
          body: JSON.stringify(payload), signal: AbortSignal.timeout(90000) }).then((x) => x.text()).catch((e) => { console.error(fn, String(e)); return ""; });
        for (const m of tmetas) {
          const mail = await readMail(m.uid, m.size), raw = mail.raw;   // files of a new discussion are not attached; the member is told
          const cut = raw.search(/\r?\n\r?\n/);
          const hh = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
          const msgId = ((hh.get("message-id") || [""])[0] || "").slice(0, 200) || "none:" + await sha(m.uid + raw.slice(0, 2000));
          if (!raw) {
            if (!dry) await sb.rpc("topic_log", { key, tok: null, msg: msgId, reason: "המייל לא נקרא", who: "" });
            report.push({ topic: m.uid, ok: false, reason: "המייל לא נקרא" });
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
              const sel = pickFiles(mail.plan.files, mail.html, maxFile);
              const extra = [...sel.take.map((f) => ({ name: f.name, why: "בדיון חדש במייל לא מצרפים קבצים" })), ...sel.dropped];
              if (!dry && out.ok && extra.length) {
                await sb.from("bridge_events").insert({ kind: "refused", reason: ("בדיון חדש במייל לא מצרפים קבצים: " + extra.map((f) => f.name).join(", ")).slice(0, 80), who: v.from.slice(0, 120) });
                await tellMember(mail, v.from, extra, true, true);
              }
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
            if (!tierOf(m.envelope?.from) && !(m.envelope?.from || []).some((a) => (a.address || "").toLowerCase() === me)) continue;   // not a member's: not opened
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
            if (!c.mine && meta && (meta.size || 0) <= MAX_RAW) {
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
  return Response.json({ dry, handled: report.length, scan, report });
});
