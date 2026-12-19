// Local tests for the pure part of the mail bridge. Run: node site/functions/mailbridge/test.mjs
// It cuts the <core> part out of index.ts, saves it in משרד\זמני, and checks parsing, stripping and authentication.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "index.ts"), "utf8");
const core = src.slice(src.indexOf("// <core>"), src.indexOf("// </core>"));
const tmpDir = path.join(here, "..", "..", "..", "משרד", "זמני");
fs.mkdirSync(tmpDir, { recursive: true });
const tmp = path.join(tmpDir, "bridge-core-test.ts");
fs.writeFileSync(tmp, core + "\nexport { judge, cleanBody, authFailure, singleAddress, findToken, automatic, parseHeaders, plainText, inboxText, judgeTopic, decodeHeader, topicTitle, findTopicToken, reactionPart, reactionEmoji, judgeReaction, replyRefs, partTypes, emojiOnly, siteMark, MARK_MAP, b64urlBinary, findReactionPart, rawFromPayload, gmailReactionPass };\n");
const m = await import(pathToFileURL(tmp).href);

const ME = "site.ladaat@gmail.com", TOK = "a".repeat(32) + "0123456789abcdef".repeat(2);
const bin = (s) => Buffer.from(s, "utf8").toString("latin1");   // the function reads raw bytes as a binary string
const AR = (extra) => `Authentication-Results: mx.google.com;\r\n       dkim=pass header.i=@gmail.com header.s=20230601 header.b=abc;\r\n       spf=pass (google.com: domain of moshe@gmail.com designates 1.2.3.4 as permitted sender) smtp.mailfrom=moshe@gmail.com;\r\n       dmarc=pass (p=NONE) header.from=gmail.com${extra || ""}\r\n`;
const mail = ({ from = "Moshe <moshe@gmail.com>", to = `"לדעת" <site.ladaat+${TOK}@gmail.com>`, auth = AR(), extra = "", ct = "text/plain; charset=UTF-8", body = "שלום וברכה\nתודה", enc = "" } = {}) =>
  bin(`Delivered-To: ${ME}\r\n${auth}From: ${from}\r\nTo: ${to}\r\nSubject: Re: x\r\nMessage-ID: <1@x>\r\nContent-Type: ${ct}\r\n${enc}${extra}\r\n`) + (typeof body === "string" ? bin(body) : body.toString("latin1"));

let n = 0;
const t = (name, f) => { try { f(); n++; } catch (e) { console.error("FAIL:", name, "\n", e.message); process.exitCode = 1; } };

t("a good Hebrew reply is accepted", () => {
  const v = m.judge(mail(), ME);
  assert.equal(v.skip, undefined); assert.equal(v.token, TOK); assert.equal(v.from, "moshe@gmail.com"); assert.equal(v.text, "שלום וברכה\nתודה");
});
t("base64 and windows-1255 are read", () => {
  const b64 = Buffer.from("תשובה בבסיס 64", "utf8").toString("base64");
  assert.equal(m.judge(mail({ enc: "Content-Transfer-Encoding: base64\r\n", body: b64 }), ME).text, "תשובה בבסיס 64");
  const win = Buffer.from([0xF9, 0xEC, 0xE5, 0xED]);   // שלום in windows-1255
  assert.equal(m.judge(mail({ ct: "text/plain; charset=windows-1255", body: win }), ME).text, "שלום");
  assert.equal(m.judge(mail({ enc: "Content-Transfer-Encoding: quoted-printable\r\n", body: "=D7=A9=D7=9C=D7=95=D7=9D=\r\n!" }), ME).text, "שלום!");
});
t("multipart: plain text is used, html and attachments are not", () => {
  const body = "--B\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nהטקסט\r\n--B\r\nContent-Type: text/html\r\n\r\n<b>x</b><script>alert(1)</script>\r\n--B\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename=a.pdf\r\n\r\nJVBER\r\n--B--\r\n";
  const v = m.judge(mail({ ct: 'multipart/alternative; boundary="B"', body }), ME);
  assert.equal(v.text, "הטקסט");
  const htmlOnly = m.judge(mail({ ct: "text/html", body: "<p>hi</p>" }), ME);
  assert.match(htmlOnly.skip, /טקסט פשוט/);
});
t("token: missing, malformed, two, wrong mailbox", () => {
  assert.ok(m.judge(mail({ to: `site.ladaat@gmail.com` }), ME).skip);
  assert.ok(m.judge(mail({ to: `site.ladaat+${"a".repeat(10)}@gmail.com` }), ME).skip);
  assert.ok(m.judge(mail({ to: `site.ladaat+${TOK}@gmail.com, site.ladaat+${"b".repeat(64)}@gmail.com` }), ME).skip);
  assert.ok(m.judge(mail({ to: `other+${TOK}@gmail.com` }), ME).skip);
  assert.equal(m.judge(mail({ to: `SITE.Ladaat+${TOK.toUpperCase()}@Gmail.com` }), ME).token, TOK);   // case does not matter
});
t("sender: a display name that hides another address, two senders, a list", () => {
  assert.equal(m.singleAddress(['"victim@gmail.com" <attacker@evil.com>']), "attacker@evil.com");
  assert.equal(m.singleAddress(["a@x.com, b@y.com"]), null);
  assert.equal(m.singleAddress(["<a@x.com>, <b@y.com>"]), null);
  assert.equal(m.singleAddress(["a@x.com", "b@y.com"]), null);          // two From headers
  assert.equal(m.singleAddress(["Moshe Cohen (home) <Moshe@Gmail.com>"]), "moshe@gmail.com");
  const v = m.judge(mail({ from: '"moshe@gmail.com" <attacker@evil.com>' }), ME);   // the site then compares with the member's email, which is different
  assert.equal(v.from, undefined === v.skip ? "attacker@evil.com" : v.from);
});
t("authentication: needs a pass for the sender's own domain", () => {
  const ok = (auth, from) => m.authFailure(m.parseHeaders(auth), from) === null;
  assert.ok(ok(AR(), "moshe@gmail.com"));
  assert.ok(!ok(AR(), "moshe@evil.com"));                                                        // passes belong to another domain
  assert.ok(!ok("Authentication-Results: mx.google.com; dkim=fail header.d=gmail.com; spf=softfail smtp.mailfrom=moshe@gmail.com\r\n", "moshe@gmail.com"));
  assert.ok(!ok("Authentication-Results: mx.google.com; dkim=none; spf=neutral smtp.mailfrom=moshe@gmail.com\r\n", "moshe@gmail.com"));
  assert.ok(!ok("Authentication-Results: evil.example; dkim=pass header.d=gmail.com\r\n", "moshe@gmail.com"));   // not Gmail's header
  assert.ok(!ok("", "moshe@gmail.com"));
  assert.ok(ok("Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=bounce.yahoo.com; dkim=pass header.d=yahoo.com\r\n", "me@yahoo.com"));
  assert.ok(ok("Authentication-Results: mx.google.com; dkim=pass header.i=@mail.corp.co.il\r\n", "me@corp.co.il"));
  // a forged header further down is ignored: only the first one counts
  const two = "Authentication-Results: mx.google.com; dkim=fail header.d=evil.com\r\nAuthentication-Results: mx.google.com; dkim=pass header.d=evil.com\r\n";
  assert.ok(!ok(two, "a@evil.com"));
  assert.ok(m.judge(mail({ auth: "Authentication-Results: mx.google.com; dkim=fail header.d=gmail.com; spf=fail smtp.mailfrom=moshe@gmail.com\r\n" }), ME).skip);
});
t("automatic mail and bounces are ignored", () => {
  for (const extra of ["Auto-Submitted: auto-replied\r\n", "Precedence: bulk\r\n", "X-Autoreply: yes\r\n", "List-Id: <x.y>\r\n"])
    assert.ok(m.judge(mail({ extra }), ME).skip, extra);
  assert.equal(m.judge(mail({ extra: "Auto-Submitted: no\r\n" }), ME).skip, undefined);
  assert.ok(m.judge(mail({ from: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>" }), ME).skip);
  assert.ok(m.judge(mail({ from: `Site <${ME}>` }), ME).skip);                                  // the site's own mail never comes back
});
t("quoted history and signatures are cut", () => {
  assert.equal(m.cleanBody("תשובה\n\nOn Mon, 3 Nov 2026 at 10:00, לדעת <site.ladaat@gmail.com> wrote:\n> הודעה\n> קודמת"), "תשובה");
  assert.equal(m.cleanBody("תשובה\n\nOn Mon, 3 Nov 2026 at 10:00, Some Person\n<x@y.com> wrote:\n> q"), "תשובה");
  assert.equal(m.cleanBody("כן, מסכים\n\n‫בתאריך יום ב׳, 3 בנוב׳ 2026 ב-10:00 מאת ‏לדעת ‏<site.ladaat@gmail.com>‏:‬\n> x"), "כן, מסכים\n\n‫בתאריך יום ב׳, 3 בנוב׳ 2026 ב-10:00 מאת ‏לדעת ‏<site.ladaat@gmail.com>‏:‬".split("\n\n")[0]);
  assert.equal(m.cleanBody("תשובה\n\n-- \nמשה כהן\n050-1234567"), "תשובה");
  assert.equal(m.cleanBody("שלום\n> ציטוט\nהמשך"), "שלום\nהמשך");
  assert.equal(m.cleanBody("תודה\n\nנשלח מה-iPhone שלי\n"), "תודה");
  assert.equal(m.cleanBody("ok\n\n-----Original Message-----\nFrom: a\n"), "ok");
  assert.equal(m.cleanBody("ok\nFrom: Dana <d@x.com>\nSent: Monday\nTo: me\nSubject: s\n\ntext"), "ok");
  assert.equal(m.cleanBody("> רק ציטוט\n> עוד"), "");
});
t("dangerous characters and size", () => {
  assert.equal(m.cleanBody("a‮b\u0000c​d⁦e\r\nf"), "abcde\nf");
  assert.equal(m.cleanBody("<script>alert(1)</script> & \"x\""), "<script>alert(1)</script> & \"x\"");   // kept as text: the site shows it as text, never as HTML
  const long = m.cleanBody(("מילה ").repeat(2000));
  assert.ok(long.length <= 4003 && long.endsWith("…"));
  assert.equal(m.cleanBody("a\n\n\n\n\nb"), "a\n\nb");
});
t("site_inbox: plain text only, attachments and HTML counted, automatic mail named (update-260)", () => {
  const r = m.inboxText(bin("From: a@b.org\r\nSubject: x\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nשלום‮ רב\n\n\n\nתודה\n> מה שנכתב קודם"));
  assert.equal(r.body, "שלום רב\n\nתודה\n> מה שנכתב קודם"); assert.equal(r.note, null);
  const html = bin("From: a@b.org\r\nContent-Type: multipart/mixed; boundary=\"B\"\r\n\r\n--B\r\nContent-Type: text/html\r\n\r\n<b>hi</b>\r\n--B\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment\r\n\r\nxx\r\n--B--");
  const h = m.inboxText(html); assert.equal(h.body, ""); assert.match(h.note, /צרופות: 1/); assert.match(h.note, /אין טקסט פשוט/);
  assert.equal(m.inboxText(bin("From: x@y.org\r\nAuto-Submitted: auto-replied\r\n\r\nאני בחופשה")).note, "מענה אוטומטי");
  assert.equal(m.inboxText("").note, "המייל גדול מדי, ולא נקרא");
  assert.ok(m.inboxText(bin("From: a@b.org\r\n\r\n" + "מילה ".repeat(1500))).body.length <= 4002);
});
t("a new discussion by mail (update-267)", () => {
  const NT = "b".repeat(64), to = `site.ladaat+new${NT}@gmail.com`;
  const subj = "=?UTF-8?B?" + Buffer.from("שאלה בסוגיית", "utf8").toString("base64") + "?= =?UTF-8?B?" + Buffer.from(" מיגו", "utf8").toString("base64") + "?=";
  const topic = (o = {}) => mail({ to, ...o }).replace("Subject: Re: x", "Subject: " + (o.subject ?? subj));
  const v = m.judgeTopic(topic(), ME);
  assert.equal(v.skip, undefined); assert.equal(v.token, NT); assert.equal(v.title, "שאלה בסוגיית מיגו"); assert.equal(v.text, "שלום וברכה\nתודה");
  // a reply address is not a topic address, and a topic address is not a reply address
  assert.equal(m.judge(topic(), ME).skip, "אין כתובת אישית");
  assert.equal(m.judgeTopic(mail(), ME).skip, "אין כתובת אישית");
  // both in one mail, another mailbox, a forged sender, no subject, an automatic answer
  assert.ok(m.judgeTopic(topic({ to: to + ", " + `site.ladaat+${TOK}@gmail.com` }), ME).skip);
  assert.equal(m.judgeTopic(topic({ to: `other+new${NT}@gmail.com` }), ME).skip, "אין כתובת אישית");
  assert.equal(m.judgeTopic(topic({ auth: "Authentication-Results: mx.google.com; dkim=fail; spf=fail smtp.mailfrom=moshe@gmail.com\r\n" }), ME).skip, "האימות נכשל");
  assert.equal(m.judgeTopic(topic({ auth: "" }), ME).skip, "אין תוצאות אימות");
  assert.equal(m.judgeTopic(topic({ from: "a@b.org, c@d.org" }), ME).skip, "כתובת השולח לא תקינה");
  assert.equal(m.judgeTopic(topic({ subject: "Fwd: Re:  " }), ME).skip, "אין נושא למייל");
  assert.equal(m.judgeTopic(topic({ extra: "Auto-Submitted: auto-replied\r\n" }), ME).skip, "מענה אוטומטי");
  assert.equal(m.judgeTopic(topic({ body: "> רק ציטוט" }), ME).skip, "הודעה ריקה");
  // titles: Q encoding, windows-1255, direction characters, length
  assert.equal(m.decodeHeader("=?windows-1255?Q?=F9=EC=E5=ED_=F8=E1?="), "שלום רב");
  assert.equal(m.topicTitle("RE: Fwd:  שאלה\u202E חשובה\n"), "שאלה חשובה");
  assert.ok(m.topicTitle("מילה ".repeat(100)).length <= 201);
});
// ---- a Gmail emoji reaction on a bridge mail (update-282) ----
t("email reactions: Gmail's format is a mark, never a reply", () => {
  const rx = ({ json = '{"emoji":"👍","version":1}', irt = "In-Reply-To: <bridge.m.1@ladaat.bridge>\r\n", from = "Moshe <moshe@gmail.com>", auth = AR(), enc = "", extra = "" } = {}) =>
    bin(`${auth}From: ${from}\r\nTo: ${ME}\r\nSubject: Re: x\r\nMessage-ID: <r1@x>\r\n${irt}${extra}Content-Type: multipart/alternative; boundary="B"\r\n\r\n`
      + `--B\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nMoshe reacted 👍\r\n--B\r\nContent-Type: text/vnd.google.email-reaction+json; charset=UTF-8\r\n${enc}\r\n${json}\r\n`
      + `--B\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<p>Moshe reacted</p>\r\n--B--\r\n`);
  const v = m.judgeReaction(rx(), ME);
  assert.equal(v.skip, undefined); assert.equal(v.emoji, "👍"); assert.equal(v.from, "moshe@gmail.com"); assert.equal(v.irt, "<bridge.m.1@ladaat.bridge>");
  assert.equal(m.reactionPart(rx()).found, true);
  assert.equal(m.reactionPart(mail()).found, false);                                   // a normal reply has none
  // base64 (UTF-8) and a heart without its emoji presentation, a skin tone
  const b64 = Buffer.from('{"emoji":"\u2764","version":1}', "utf8").toString("base64");
  assert.equal(m.judgeReaction(rx({ json: b64, enc: "Content-Transfer-Encoding: base64\r\n" }), ME).emoji, "\u2764\uFE0F");
  assert.equal(m.judgeReaction(rx({ json: '{"emoji":"👍🏽","version":1}' }), ME).emoji, "👍");
  // invalid parts are found (so never posted as text) but refused
  for (const json of ['{"emoji":"👍"}', '{"emoji":"","version":1}', '{"emoji":"👍👍","version":1}', '{"emoji":"a","version":1}', '{"emoji":"👍","version":2}', "not json"]) {
    const r = m.judgeReaction(rx({ json }), ME);
    assert.equal(m.reactionPart(rx({ json })).found, true, json); assert.equal(r.skip, "הסימון לא תקין", json);
  }
  // the sender rules of a reply: one plain address, DKIM or SPF, not automatic; and exactly one In-Reply-To
  assert.equal(m.judgeReaction(rx({ auth: "Authentication-Results: mx.google.com; dkim=fail; spf=fail smtp.mailfrom=moshe@gmail.com\r\n" }), ME).skip, "האימות נכשל");
  assert.equal(m.judgeReaction(rx({ auth: "" }), ME).skip, "אין תוצאות אימות");
  assert.equal(m.judgeReaction(rx({ from: "a@b.org, c@d.org" }), ME).skip, "כתובת השולח לא תקינה");
  assert.equal(m.judgeReaction(rx({ extra: "Auto-Submitted: auto-replied\r\n" }), ME).skip, "מענה אוטומטי");
  assert.equal(m.judgeReaction(rx({ irt: "" }), ME).skip, "אין מייל יחיד שהסימון עונה עליו");
  assert.equal(m.judgeReaction(rx({ irt: "In-Reply-To: <a@x> <b@x>\r\n" }), ME).skip, "אין מייל יחיד שהסימון עונה עליו");
  assert.equal(m.judgeReaction(rx({ irt: "In-Reply-To: <a@x>\r\nIn-Reply-To: <b@x>\r\n" }), ME).skip, "אין מייל יחיד שהסימון עונה עליו");
  assert.equal(m.judgeReaction(mail(), ME).skip, "אין סימון במייל");
});
// ---- a reply to a bridge mail with no Reply-To (update-283) ----
t("automatic: the site's own mailbox is judged by the exact address, not by a piece of the text (Moshe's ml364412435 vs the site's l364412435, 19.12)", () => {
  const SITE = "l364412435@gmail.com", MOSHE = "ml364412435@gmail.com";
  const h = (from) => m.parseHeaders(`From: ${from}\r\n`);
  assert.equal(m.automatic(h(`Moshe <${MOSHE}>`), SITE), null);                    // was "שולח אוטומטי": the site's address is a substring of his
  assert.equal(m.automatic(h(MOSHE), SITE), null);
  assert.equal(m.automatic(h(`"לדעת" <${SITE}>`), SITE), "שולח אוטומטי");           // the site's own mail
  assert.equal(m.automatic(h(`לדעת <L364412435+abc@GMAIL.com>`), SITE), "שולח אוטומטי");   // itself with a +tag, any case
  assert.equal(m.automatic(h(`x <l364412435@gmail.com.evil.org>`), SITE), null);   // another domain is another sender (the From check and DKIM decide)
  assert.equal(m.automatic(h(`x <al364412435@gmail.com>`), SITE), null);
  assert.equal(m.automatic(h(`Mail Delivery <mailer-daemon@googlemail.com>`), SITE), "שולח אוטומטי");
  assert.equal(m.automatic(h(`<noreply@x.org>`), SITE), "שולח אוטומטי");
  assert.equal(m.automatic(h(`Reply Team <moshe@x.org>`), SITE), null);            // the words in a display name decide nothing
  // the whole mail from Moshe is read, as a reply to a bridge mail
  const raw = bin(`Delivered-To: ${SITE}\r\n${AR()}From: Moshe <${MOSHE}>\r\nTo: "לדעת" <${SITE}>\r\nSubject: Re: x\r\nMessage-ID: <9@x>\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nשלום`)
    .replace("moshe@gmail.com", MOSHE);
  const v = m.judge(raw, SITE, TOK);
  assert.equal(v.skip, undefined, v.skip); assert.equal(v.from, MOSHE); assert.equal(v.token, TOK);
});
t("replyRefs and judge with a token found by the database", () => {
  const hdr = (x) => bin(`${x}From: a@b.org\r\n\r\nbody`);
  assert.deepEqual(m.replyRefs(hdr("")), []);
  assert.deepEqual(m.replyRefs(hdr("In-Reply-To: <c@x>\r\nReferences: <a@x> <b@x> <c@x>\r\n")), ["<c@x>", "<b@x>", "<a@x>"]);   // the answered mail first, then the newest
  assert.deepEqual(m.replyRefs(hdr("References: <a@x>\r\n  <b@x>\r\n")), ["<b@x>", "<a@x>"]);                                       // a folded header
  assert.equal(m.replyRefs(hdr("References: " + Array.from({ length: 50 }, (_, i) => `<m${i}@x>`).join(" ") + "\r\n")).length, 20);
  assert.deepEqual(m.replyRefs(hdr("In-Reply-To: not an id <>\r\n")), []);
  // a mail to the site's plain address: no token of its own, so it needs the database's; with it, every sender rule is the same as for a personal address
  const plain = (o = {}) => mail({ to: `"לדעת" <${ME}>`, ...o });
  assert.equal(m.judge(plain(), ME).skip, "אין כתובת אישית");
  const v = m.judge(plain(), ME, TOK);
  assert.equal(v.skip, undefined); assert.equal(v.token, TOK); assert.equal(v.from, "moshe@gmail.com"); assert.equal(v.text, "שלום וברכה\nתודה");
  assert.equal(m.judge(plain({ auth: "" }), ME, TOK).skip, "אין תוצאות אימות");
  assert.equal(m.judge(plain({ auth: "Authentication-Results: mx.google.com; dkim=fail; spf=fail smtp.mailfrom=moshe@gmail.com\r\n" }), ME, TOK).skip, "האימות נכשל");
  assert.equal(m.judge(plain({ from: "a@b.org, c@d.org" }), ME, TOK).skip, "כתובת השולח לא תקינה");
  assert.equal(m.judge(plain({ extra: "Auto-Submitted: auto-replied\r\n" }), ME, TOK).skip, "מענה אוטומטי");
  assert.equal(m.judge(plain({ extra: "Precedence: bulk\r\n" }), ME, TOK).skip, "מייל המוני");
  assert.equal(m.judge(plain({ body: "> רק ציטוט" }), ME, TOK).skip, "הודעה ריקה");
  assert.equal(m.judge(plain({ from: `"לדעת" <${ME}>` }), ME, TOK).skip, "שולח אוטומטי");        // the site's own mail never comes back in
  assert.equal(m.judge(plain(), ME, "not-a-token").skip, "אין כתובת אישית");                       // a malformed token is not used
  // an old mail (a personal address in To) keeps working as before, and its own token wins over the database's
  const other = "c".repeat(64);
  assert.equal(m.judge(mail(), ME, other).token, TOK);
});
t("partTypes lists the parts of a message, nested and encoded", () => {
  const raw = bin('From: a@b.org\r\nContent-Type: multipart/mixed; boundary="O"\r\n\r\n--O\r\nContent-Type: multipart/alternative; boundary="B"\r\n\r\n--B\r\nContent-Type: text/plain\r\n\r\nx\r\n--B\r\nContent-Type: text/vnd.google.email-reaction+json; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\neyJ9\r\n--B--\r\n--O--\r\n');
  assert.deepEqual(m.partTypes(raw), ["multipart/mixed", "multipart/alternative", "text/plain", "text/vnd.google.email-reaction+json/base64"]);
  assert.equal(m.reactionPart(raw).found, true);   // the same message, nested in mixed and base64: found (the JSON itself is bad here)
});
// ---- a reply that is only an emoji (update-284) ----
t("emoji-only reply: one of the nine marks, alone or repeated, after the quote and the signature are cut", () => {
  const plain = (o = {}) => mail({ to: `"לדעת" <${ME}>`, ...o });
  const em = (body, o = {}) => m.judge(plain({ body, ...o }), ME, TOK).emoji;
  for (const e of ["\u{1F44D}", "\u{1F64F}", "\u{1F4A1}", "\u2764\uFE0F", "\u{1F62E}", "\u{1F4AA}", "\u{1F60A}", "\u{1F622}", "\u{1F91D}"]) assert.equal(em(e), e, e);
  assert.equal(em("\u2764"), "\u2764\uFE0F");                                   // a plain heart is the heart with its emoji presentation
  assert.equal(em("\u{1F44D}\u{1F3FD}"), "\u{1F44D}");                             // skin tone is cut
  assert.equal(em("\u{1F44D}\u{1F44D}\u{1F44D}"), "\u{1F44D}");                       // a repeat of the same emoji
  assert.equal(em("  \n\u{1F44D} \n\n"), "\u{1F44D}");                           // spaces and empty lines
  assert.equal(em("\u{1F44D}\r\n\r\n-- \r\nמשה"), "\u{1F44D}");                     // a signature
  assert.equal(em("\u{1F44D}\r\n\r\nOn Sat, Dec 20, 2026 at 9:00 AM לדעת <" + ME + "> wrote:\r\n> הודעה\r\n> עוד"), "\u{1F44D}");   // the quote (English)
  assert.equal(em("\u2764\uFE0F\r\n\r\nבתאריך יום א׳ 20 בדצמ׳ 2026 ב-9:00 מאת לדעת <" + ME + "> כתב:\r\n> הודעה"), "\u2764\uFE0F");   // the quote (Hebrew)
  assert.equal(em("\u{1F44D}\r\n\r\nנשלח מה-iPhone שלי"), "\u{1F44D}");
  assert.equal(em("> הודעה מצוטטת\r\n\u{1F44D}"), "\u{1F44D}");                     // a line quoted above the reply
  // not a mark: an emoji the site has not, two different ones, text beside it, and an ordinary reply, all posted as a reply as today
  assert.equal(em("\u{1F984}"), null); assert.equal(em("\u{1F525}"), null); assert.equal(em("\u{1F44E}"), null);
  assert.equal(em("\u{1F44D}\u2764\uFE0F"), null); assert.equal(em("\u{1F44D}\u{1F44D}\u{1F64F}"), null);
  assert.equal(em("\u{1F44D} תודה"), null); assert.equal(em("תודה \u{1F44D}"), null); assert.equal(em("\u{1F44D}!"), null); assert.equal(em("1\u{1F44D}"), null);
  assert.equal(em("שלום וברכה"), null); assert.equal(em("\u{1F44D}\n\u{1F4AA}\nתודה"), null);
  assert.equal(em("\u{1F44D}".repeat(40)), null);                                  // too long to be one mark
  // the emoji reply is judged like any reply: an unauthenticated or automatic sender is refused, and the site's own mail never comes back
  assert.equal(m.judge(plain({ body: "\u{1F44D}", auth: "" }), ME, TOK).skip, "אין תוצאות אימות");
  assert.equal(m.judge(plain({ body: "\u{1F44D}", extra: "Auto-Submitted: auto-replied\r\n" }), ME, TOK).skip, "מענה אוטומטי");
  assert.equal(m.judge(plain({ body: "\u{1F44D}", from: `"לדעת" <${ME}>` }), ME, TOK).skip, "שולח אוטומטי");
  // an old mail (a personal address): the same
  assert.equal(m.judge(mail({ body: "\u{1F44D}" }), ME).emoji, "\u{1F44D}");
  // base64 and quoted-printable bodies
  assert.equal(m.judge(plain({ enc: "Content-Transfer-Encoding: base64\r\n", body: Buffer.from("\u{1F44D}", "utf8").toString("base64") }), ME, TOK).emoji, "\u{1F44D}");
  assert.equal(m.judge(plain({ enc: "Content-Transfer-Encoding: quoted-printable\r\n", body: "=F0=9F=91=8D" }), ME, TOK).emoji, "\u{1F44D}");
  // an ordinary reply carries emoji: null
  assert.equal(m.judge(plain(), ME, TOK).emoji, null);
});
// ---- the nearest mark (face check b, 19.12): a fixed short table ----
t("marks: the nine stay, the near ones map, the rest are not recorded", () => {
  const nine = ["\u{1F44D}", "\u{1F64F}", "\u{1F4A1}", "\u2764\uFE0F", "\u{1F62E}", "\u{1F4AA}", "\u{1F60A}", "\u{1F622}", "\u{1F91D}"];
  for (const e of nine) assert.equal(m.siteMark(e), e, e);
  assert.equal(m.siteMark("\u2764"), "\u2764\uFE0F");                        // the plain heart
  assert.equal(m.siteMark("\u{1F44D}\u{1F3FD}"), "\u{1F44D}");              // skin tone
  assert.equal(m.siteMark("\u{1FAE0}"), "\u{1F60A}");                        // the melting face (Moshe's test, 19.12)
  assert.equal(m.siteMark("\u{1F44F}"), "\u{1F44D}"); assert.equal(m.siteMark("\u{1F4AF}"), "\u{1F44D}"); assert.equal(m.siteMark("\u{1F602}"), "\u{1F60A}");
  assert.equal(m.siteMark("\u{1F49B}"), "\u2764\uFE0F"); assert.equal(m.siteMark("\u{1F92F}"), "\u{1F62E}"); assert.equal(m.siteMark("\u{1F62D}"), "\u{1F622}");
  assert.equal(m.siteMark("\u{1F9BE}"), "\u{1F4AA}"); assert.equal(m.siteMark("\u{1F914}"), "\u{1F4A1}"); assert.equal(m.siteMark("\u{1F932}"), "\u{1F64F}");
  assert.equal(m.siteMark("\u{1FAF1}\u{1F3FB}\u200D\u{1FAF2}\u{1F3FC}"), "\u{1F91D}");   // a handshake of two skin tones
  for (const e of ["\u{1F44E}", "\u{1F621}", "\u{1F984}", "\u{1F618}", "\u{1F60D}", "\u{1F970}", "\u{1F595}", "\u{1F4A9}"]) assert.equal(m.siteMark(e), null, e);   // down, anger, a unicorn, kisses, heart eyes: nothing
});
const MSG = (id) => `<${id}@mail.gmail.com>`;
const IRT = "<bridge.m.1@ladaat.bridge>";
const gr = ({ id = "r1", emoji = "\u{1FAE0}", irt = IRT, from = "Moshe <moshe@gmail.com>", auth = AR(), withPart = true } = {}) =>
  bin(`${auth}From: ${from}\r\nTo: ${ME}\r\nSubject: Re: x\r\nMessage-ID: ${MSG(id)}\r\nIn-Reply-To: ${irt}\r\nContent-Type: multipart/alternative; boundary="B"\r\n\r\n`
    + `--B\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nMoshe reacted\r\n` + (withPart ? `--B\r\nContent-Type: text/vnd.google.email-reaction+json; charset=UTF-8\r\n\r\n${JSON.stringify({ emoji, version: 1 })}\r\n` : "") + `--B--\r\n`);
t("a reaction with an emoji that is not one of the nine: the nearest mark, or not recorded", () => {
  const v = m.judgeReaction(gr(), ME);
  assert.equal(v.skip, undefined); assert.equal(v.emoji, "\u{1F60A}"); assert.equal(v.orig, "\u{1FAE0}");
  assert.equal(m.judgeReaction(gr({ emoji: "\u{1F44D}" }), ME).emoji, "\u{1F44D}");
  const no = m.judgeReaction(gr({ emoji: "\u{1F44E}" }), ME);
  assert.match(no.skip, /לא באתר, ואין סימון קרוב/); assert.equal(no.from, "moshe@gmail.com");
  assert.equal(m.judgeReaction(gr({ auth: "" }), ME).skip, "אין תוצאות אימות");     // the sender rules are as before
});
t("gmail api: payload helpers", () => {
  assert.equal(m.b64urlBinary(Buffer.from("a-b_c?>>", "latin1").toString("base64url")), "a-b_c?>>");
  const p = { mimeType: "multipart/mixed", parts: [{ mimeType: "text/plain" }, { mimeType: "multipart/alternative", parts: [{ mimeType: "text/vnd.google.email-reaction+json; charset=UTF-8", body: { data: "x" } }] }] };
  assert.equal(m.findReactionPart(p).body.data, "x"); assert.equal(m.findReactionPart({ mimeType: "text/plain" }), null);
  const raw = m.rawFromPayload({ headers: [{ name: "From", value: "Moshe <moshe@gmail.com>" }, { name: "Authentication-Results", value: AR().split("\r\n").slice(0, 3).join(" ").replace(/^Authentication-Results: /, "") }, { name: "In-Reply-To", value: IRT }, { name: "Content-Type", value: "multipart/mixed" }] }, '{"emoji":"\u{1FAE0}","version":1}');
  const v = m.judgeReaction(raw, ME);
  assert.equal(v.skip, undefined, v.skip); assert.equal(v.emoji, "\u{1F60A}"); assert.equal(v.irt, IRT);
});
await (async () => {
  const b64 = (s) => Buffer.from(s, "latin1").toString("base64url");
  const reactionPayload = (json, id) => ({ headers: [{ name: "From", value: "Moshe <moshe@gmail.com>" }, { name: "Authentication-Results", value: "mx.google.com; dkim=pass header.i=@gmail.com header.s=x header.b=a; spf=pass smtp.mailfrom=moshe@gmail.com" }, { name: "Message-ID", value: MSG(id) }, { name: "In-Reply-To", value: IRT }],
    mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64("Moshe reacted") } }, { mimeType: "text/vnd.google.email-reaction+json; charset=UTF-8", body: { data: Buffer.from(json, "utf8").toString("base64url") } }] });
  const hd = (id, irt = IRT, from = "Moshe <moshe@gmail.com>") => [{ name: "From", value: from }, { name: "Message-ID", value: MSG(id) }, { name: "In-Reply-To", value: irt }];
  // the mailbox: a (list) reaction in spam; b (thread only) reaction; c (history only) reaction; d reaction in the payload only (the raw message has no part); e a plain reply; f an emoji with no near mark; g already handled; h the site's own mail
  const box = {
    a: { raw: gr({ id: "a", emoji: "\u{1FAE0}" }), hs: hd("a"), list: true, thread: "T1" },
    b: { raw: gr({ id: "b", emoji: "\u{1F64F}" }), hs: hd("b"), thread: "T1" },
    c: { raw: gr({ id: "c", emoji: "\u2764" }), hs: hd("c"), history: true },
    d: { raw: gr({ id: "d", withPart: false }), hs: hd("d"), list: true, payload: reactionPayload('{"emoji":"\u{1F4A1}","version":1}', "d") },
    e: { raw: gr({ id: "e", withPart: false }), hs: hd("e"), list: true },
    f: { raw: gr({ id: "f", emoji: "\u{1F44E}" }), hs: hd("f"), list: true },
    g: { raw: gr({ id: "g", emoji: "\u{1F44D}" }), hs: hd("g"), list: true },
    h: { raw: gr({ id: "h" }), hs: hd("h", IRT, `"לדעת" <${ME}>`), thread: "T1" },
    i: { raw: gr({ id: "i" }), hs: hd("i", "<other@x>"), list: true },
  };
  const calls = []; let tokenCalls = 0, rawFetches = 0;
  const http = async (url, init) => {
    if (url.startsWith("https://oauth2.googleapis.com/token")) { tokenCalls++; assert.match(init.body, /grant_type=refresh_token/); return { status: 200, json: { access_token: "AT" } }; }
    assert.equal(init.headers.Authorization, "Bearer AT");
    const u = new URL(url), p = u.pathname.replace("/gmail/v1/users/me/", "");
    if (p === "messages") { assert.equal(u.searchParams.get("includeSpamTrash"), "true"); assert.match(u.searchParams.get("q"), /in:anywhere/); return { status: 200, json: { messages: Object.entries(box).filter(([, x]) => x.list).map(([id]) => ({ id })) } }; }
    if (p === "threads") return { status: 200, json: { threads: [{ id: "T1" }] } };
    if (p === "threads/T1") return { status: 200, json: { messages: [{ id: "sent1", historyId: "100", payload: { headers: [{ name: "From", value: `"לדעת" <${ME}>` }, { name: "Message-ID", value: "<bridge.m.1@ladaat.bridge>" }] } },
      ...Object.entries(box).filter(([, x]) => x.thread).map(([id, x]) => ({ id, historyId: "120", payload: { headers: x.hs } }))] } };
    if (p === "history") { assert.equal(u.searchParams.get("startHistoryId"), "100"); return { status: 200, json: { history: [{ messagesAdded: [{ message: { id: "c" } }] }] } }; }
    const mm = /^messages\/(\w+)$/.exec(p); const x = mm && box[mm[1]];
    if (!x) return { status: 404, json: {} };
    const fmt = u.searchParams.get("format");
    if (fmt === "metadata") return { status: 200, json: { id: mm[1], historyId: "130", payload: { headers: x.hs } } };
    if (fmt === "raw") { rawFetches++; return { status: 200, json: { raw: Buffer.from(x.raw, "latin1").toString("base64url"), sizeEstimate: x.raw.length } }; }
    if (fmt === "full") return { status: 200, json: { payload: x.payload || { headers: x.hs, mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain" }] } } };
    return { status: 400, json: {} };
  };
  const seenIds = new Set([MSG("g")]);
  const deps = (over = {}) => ({ creds: { id: "i", secret: "s", refresh: "r" }, me: ME, http, seenOf: async (ids) => new Set(ids.filter((x) => seenIds.has(x))),
    handle: async (raw, msgId) => { const v = m.judgeReaction(raw, ME); calls.push({ msgId, emoji: v.emoji, skip: v.skip }); return { ok: v.skip === undefined, reason: v.skip }; }, ...over });
  t("gmail api: no secret, no work", () => {});
  const off = await m.gmailReactionPass(deps({ creds: { id: "", secret: "", refresh: "" }, http: async () => { throw new Error("must not call"); } }));
  assert.deepEqual(off, { on: false });
  assert.deepEqual(await m.gmailReactionPass(deps({ creds: { id: "i", secret: "s", refresh: "" }, http: async () => { throw new Error("must not call"); } })), { on: false });
  const r = await m.gmailReactionPass(deps());
  const got = Object.fromEntries(calls.map((c) => [c.msgId, c]));
  // every form: the list (a, d via payload), the thread (b), the history (c); the plain reply, the site's own mail, a mail that answers another mail and the handled one are not handed on
  assert.deepEqual(Object.keys(got).sort(), [MSG("a"), MSG("b"), MSG("c"), MSG("d"), MSG("f")].sort());
  assert.equal(got[MSG("a")].emoji, "\u{1F60A}"); assert.equal(got[MSG("b")].emoji, "\u{1F64F}"); assert.equal(got[MSG("c")].emoji, "\u2764\uFE0F"); assert.equal(got[MSG("d")].emoji, "\u{1F4A1}");
  assert.match(got[MSG("f")].skip, /ואין סימון קרוב/);                  // handed on, and refused (and written to the bridge log) by the caller's handle
  assert.equal(r.on, true); assert.equal(tokenCalls, 1); assert.equal(r.reactions, 5); assert.equal(r.marked, 4); assert.equal(r.plainReplies, 1);
  assert.deepEqual(r.found, { list: 6, thread: 2, history: 1 });
  assert.ok(r.info.some((x) => x.via === "payload"), "the payload fallback was used"); assert.ok(r.info.some((x) => (x.forms || []).includes("history")));
  n++;
  // a refused token: reported, nothing else is called
  const bad = await m.gmailReactionPass(deps({ http: async () => ({ status: 400, json: { error: "invalid_grant" } }) }));
  assert.equal(bad.error, "token: invalid_grant"); n++;
  // the API failing in the middle: no throw, no reaction handed on
  calls.length = 0;
  const flaky = await m.gmailReactionPass(deps({ http: async (url, init) => url.includes("oauth2") ? { status: 200, json: { access_token: "AT" } } : { status: 500, json: {} } }));
  assert.equal(calls.length, 0); assert.ok(flaky.apiErrors > 0); n++;
  // a deadline already over: nothing is fetched beyond the lists
  calls.length = 0; rawFetches = 0;
  const late = await m.gmailReactionPass(deps({ deadline: Date.now() - 1 }));
  assert.equal(calls.length, 0); assert.equal(rawFetches, 0); n++;
})().catch((e) => { console.error("FAIL: gmail api pass\n", e.stack || e.message); process.exitCode = 1; });
console.log(process.exitCode ? "FAILED" : `all ${n} groups passed`);
fs.rmSync(tmp, { force: true });
