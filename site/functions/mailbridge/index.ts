// לדעת · the mail bridge, inbound (a Supabase Edge Function). Called every 3 minutes by the database (update-40.sql,
// bridge_in_call), never during Shabbat. It reads new mail from the site's Gmail by IMAP and posts a reply on the site in
// the sender's name, only through the database function bridge_post(), which repeats every check.
// A message is accepted only when: the personal token in the address is valid and active, the From address is exactly the
// member's own email, and Gmail's Authentication-Results show dkim or spf "pass" for the sender's domain.
// Everything in the mail is untrusted text: no HTML, no attachments, quoted history and signature cut, size limited,
// control and direction-override characters removed. It is never handed to the AI.
// Secrets: GMAIL_USER, GMAIL_APP_PASSWORD (the same as the "mail" function).
// Every other incoming mail (not a reply to an update) is kept once in site_inbox for the management (update-260): plain text only.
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
  const fr = (h.get("from") || []).join(" ").toLowerCase();
  if (/mailer-daemon|postmaster|no-?reply/.test(fr) || fr.includes(gmailUser.toLowerCase())) return "שולח אוטומטי";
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
type Verdict = { skip: string; token: string | null; from: string | null } | { skip?: undefined; token: string; from: string; text: string };
function judge(raw: string, gmailUser: string): Verdict {
  const cut = raw.search(/\r?\n\r?\n/);
  const h = parseHeaders(cut < 0 ? raw : raw.slice(0, cut));
  const tk = findToken(h, gmailUser);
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
  return { token: tk.token, from, text };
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
// </core>

const GMAIL_USER = Deno.env.get("GMAIL_USER") || "", GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  let body: { key?: string; dry?: boolean; probe?: boolean; list?: boolean; q?: string; limit?: number; read?: number; folder?: string };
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
  const report: unknown[] = [];
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      if (body.probe) return Response.json({ probe: "ok", inbox: (imap.mailbox as { exists?: number }).exists });
      const since = new Date(Date.now() - 4 * 86400_000);
      // only mail sent to a plus address of the site mailbox is looked at; everything else stays untouched.
      // read or unread makes no difference (someone may have opened it in Gmail): what was handled is known from bridge_seen.
      const plus = GMAIL_USER.split("@")[0].toLowerCase() + "+";
      const recent = (await imap.search({ since }, { uid: true })) || [];
      const cands: { uid: number; id: string }[] = [];
      type Env = { messageId?: string; subject?: string; date?: Date | string; from?: { name?: string; address?: string }[] };
      const others: { uid: number; id: string; env: Env }[] = [];
      const me = GMAIL_USER.toLowerCase();
      if (recent.length) for await (const m of imap.fetch(recent.slice(-300), { uid: true, envelope: true }, { uid: true })) {
        const to = [...(m.envelope?.to || []), ...(m.envelope?.cc || [])];
        if (to.some((a) => (a.address || "").toLowerCase().startsWith(plus))) { if (bridged) cands.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200) }); }
        else if (!(m.envelope?.from || []).some((a) => (a.address || "").toLowerCase() === me)) others.push({ uid: m.uid, id: (m.envelope?.messageId || "").slice(0, 200), env: m.envelope || {} });
      }
      // every other mail, once, into site_inbox (update-260). Gmail's own read/unread is left as it is (the source is fetched with PEEK)
      if (others.length) {
        const oids = others.map((o) => o.id).filter(Boolean);
        const known = oids.length ? await sb.from("site_inbox").select("msg").in("msg", oids) : { data: [], error: null };
        if (known.error) report.push({ inbox: "error", error: known.error.message });
        else {
          const have = new Set(((known.data || []) as { msg: string }[]).map((x) => x.msg));
          const rows: Record<string, unknown>[] = [];
          for (const o of others.filter((x) => !x.id || !have.has(x.id)).slice(-30)) {
            const meta = await imap.fetchOne(String(o.uid), { uid: true, size: true }, { uid: true });
            let raw = "";
            if (meta && (meta.size || 0) <= MAX_RAW) {
              const one = await imap.fetchOne(String(o.uid), { source: true }, { uid: true });
              raw = one && one.source ? Array.from(one.source as Uint8Array, (b) => String.fromCharCode(b)).join("") : "";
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
        } else {
          const v = judge(raw, GMAIL_USER);
          if (v.skip !== undefined) {
            outcome = { ok: false, reason: v.skip };
            // quiet about mail that was not meant for the bridge at all; the rest is written for the management
            if (!dry && v.token) await sb.rpc("bridge_log", { key, tok: v.token, msg: msgId, reason: v.skip, who: v.from || "" });
          } else {
            const r = await sb.rpc("bridge_post", { key, tok: v.token, from_addr: v.from, msg: msgId, body: v.text, dry });
            if (r.error) { report.push({ uid: m.uid, error: r.error.message }); continue; }   // not marked: the next run tries again
            outcome = r.data;
            report.push({ uid: m.uid, from: v.from, ...outcome, ...(dry ? { preview: v.text.slice(0, 200) } : {}) });
            // the AI representative was tagged in the mail (update-159): site/functions/ai answers, server to server, with the service key
            if (!dry && outcome.ok && outcome.ai && outcome.post) {
              const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
              await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/ai", { method: "POST", headers: { Authorization: "Bearer " + svc, "Content-Type": "application/json" },
                body: JSON.stringify({ kind: "bridge_ai", post: outcome.post }), signal: AbortSignal.timeout(90000) }).then((x) => x.body?.cancel()).catch((e) => console.error("bridge_ai", String(e)));
            }
          }
        }
        if (outcome.ok === false && !report.some((x) => (x as { uid: number }).uid === m.uid)) report.push({ uid: m.uid, ok: false, reason: outcome.reason });
        if (!dry) await imap.messageFlagsAdd(String(m.uid), ["\\Seen"], { uid: true });
      }
    } finally { lock.release(); }
  } catch (e) {
    console.error("bridge", String(e));
    return Response.json({ error: String(e), done: report }, { status: 500 });
  } finally { try { await imap.logout(); } catch { /* closed */ } }
  return Response.json({ dry, handled: report.length, report });
});
