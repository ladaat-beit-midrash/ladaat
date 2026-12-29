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
fs.writeFileSync(tmp, core + "\nexport { judge, cleanBody, authFailure, singleAddress, findToken, automatic, parseHeaders, plainText, inboxText, judgeTopic, decodeHeader, topicTitle, findTopicToken, reactionPart, reactionEmoji, judgeReaction, replyRefs, partTypes, emojiOnly, htmlNew, htmlToText, mailPlan, onlyPart, pickFiles, fileKind, cleanJpeg, imageSize, senderTier, failNotice };\n");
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
  assert.equal(htmlOnly.text, "hi");   // 29.12: no plain part, so the HTML as plain text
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

// ---- 29.12: a big mail read by its structure, and attachments ----
const HTML = '<div dir="rtl">תשובה<div><br></div><div>שורה &amp; עוד</div><img src="cid:new1"></div><div class="gmail_signature"><img src="cid:sig"></div><div class="gmail_quote"><div>בתאריך … מאת x:</div><blockquote>ציטוט<img src="cid:old"></blockquote></div>';
t("HTML without a plain part: the new text only, as text", () => {
  assert.equal(m.htmlToText(m.htmlNew(HTML)), "תשובה\n\nשורה & עוד");
  assert.equal(m.htmlToText("<style>a{}</style><p>א<br>ב</p><script>x()</script>&#1490;"), "א\nב\nג");
  assert.equal(m.cleanBody("ראה [image: a.png] כאן [cid:x@y]"), "ראה  כאן");
});
const BS = { type: "multipart/mixed", childNodes: [
  { type: "multipart/related", part: "1", childNodes: [
    { type: "multipart/alternative", part: "1.1", childNodes: [
      { type: "text/plain", part: "1.1.1", encoding: "base64", parameters: { charset: "UTF-8" }, size: 100 },
      { type: "text/html", part: "1.1.2", encoding: "quoted-printable", parameters: { charset: "UTF-8" }, size: 400 }] },
    { type: "image/png", part: "1.2", id: "<new1>", disposition: "inline", size: 90000, encoding: "base64" },
    { type: "image/png", part: "1.3", id: "<sig>", disposition: "inline", size: 90000, encoding: "base64" },
    { type: "image/png", part: "1.4", id: "<old>", disposition: "attachment", size: 90000, encoding: "base64" },
    { type: "image/gif", part: "1.5", id: "<unused>", disposition: "inline", size: 90000, encoding: "base64" }] },
  { type: "application/pdf", part: "2", disposition: "attachment", dispositionParameters: { filename: "מאמר.pdf" }, size: 500000, encoding: "base64" },
  { type: "image/jpeg", part: "3", id: "<f_1>", disposition: "attachment", parameters: { name: "a.jpg" }, size: 500000, encoding: "base64" },
  { type: "application/zip", part: "4", disposition: "attachment", dispositionParameters: { filename: "x.zip" }, size: 10 },
  { type: "application/octet-stream", part: "5", disposition: "attachment", dispositionParameters: { filename: "big.pdf" }, size: 40_000_000, encoding: "base64" }] };
t("structure: the text parts and the files", () => {
  const p = m.mailPlan(BS);
  assert.equal(p.plain.part, "1.1.1"); assert.equal(p.html.part, "1.1.2");
  assert.deepEqual(p.files.map((f) => f.part), ["1.2", "1.3", "1.4", "1.5", "2", "3", "4", "5"]);
  const r = m.pickFiles(p.files, HTML);
  assert.deepEqual(r.take.map((f) => [f.part, f.kind]), [["1.2", "image/png"], ["2", "application/pdf"], ["3", "image/jpeg"]]);
  assert.equal(r.inline, 3);
  assert.deepEqual(r.dropped.map((x) => x.name), ["x.zip", "big.pdf"]);
  assert.equal(m.mailPlan({ type: "text/plain" }).plain.part, "1");
});
t("the site's kinds of files", () => {
  assert.equal(m.fileKind("a.html", "text/html").type, "application/vnd.ladaat.html");
  assert.equal(m.fileKind("a.pdf", "application/octet-stream").type, "application/pdf");
  for (const [n, y] of [["a.doc", "application/msword"], ["a.svg", "image/svg+xml"], ["a.heic", "image/heic"], ["a.mp4", "video/mp4"], ["a.exe", "application/x-msdownload"]]) assert.ok(m.fileKind(n, y).why, n);
});
t("a big mail: its headers and the text part alone are judged like a mail", () => {
  const head = bin(`Delivered-To: ${ME}\r\n${AR()}From: Moshe <moshe@gmail.com>\r\nTo: site.ladaat+${TOK}@gmail.com\r\nContent-Type: multipart/mixed;\r\n boundary="B"\r\nMessage-ID: <1@x>\r\n\r\n`);
  const raw = m.onlyPart(head, m.mailPlan(BS).plain, Buffer.from("שלום רב", "utf8").toString("base64"), false);
  const v = m.judge(raw, ME); assert.equal(v.skip, undefined); assert.equal(v.text, "שלום רב");
  assert.match(m.judge(m.onlyPart(head, m.mailPlan(BS).plain, "", true), ME).skip || "", /./);
  assert.equal(m.judge(m.onlyPart(head, null, "", false), ME, undefined, true).text, "");
});
t("JPEG: EXIF and the place are dropped, the orientation stays", () => {
  const tiff = [0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...Buffer.from("GPSSECRET")];
  const seg = (mk, body) => [0xFF, mk, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const jpg = Uint8Array.from([0xFF, 0xD8, ...seg(0xE1, [...Buffer.from("Exif\0\0"), ...tiff]), ...seg(0xC0, [8, 0, 10, 0, 20, 1, 1, 0x11, 0]), 0xFF, 0xDA, 1, 2, 0xFF, 0xD9]);
  const r = m.cleanJpeg(jpg);
  assert.ok(!Buffer.from(r.bytes).includes("GPSSECRET")); assert.equal(r.turned, true);
  assert.equal(m.cleanJpeg(r.bytes).turned, true);   // the orientation that was written back is read again
  assert.deepEqual(m.imageSize(r.bytes, "image/jpeg", r.turned), { w: 10, h: 20 });
});
t("only members' mail is opened: the bridge's members first", () => {
  const on = new Set(["a@x.com"]), all = new Set(["a@x.com", "b@x.com"]);
  assert.equal(m.senderTier([{ address: "A@x.com" }], on, all), 1);
  assert.equal(m.senderTier([{ address: "b@x.com" }], on, all), 2);
  assert.equal(m.senderTier([{ address: "c@x.com" }], on, all), 0);
  assert.equal(m.senderTier([{ address: "a@x.com" }, { address: "c@x.com" }], on, all), 0);
});
t("the mail about a file that did not get in", () => {
  const n = m.failNotice([{ name: "a.zip", why: "סוג קובץ שהאתר לא מתיר" }], true);
  assert.match(n, /נכנסה לאתר, אבל הקובץ הזה לא עלה/); assert.match(n, /• a\.zip: סוג/); assert.match(n, /הנהלת בית המדרש$/);
  assert.match(m.failNotice([{ name: "a", why: "x" }], false), /לא נכנסה לאתר/);
});
console.log(process.exitCode ? "FAILED" : `all ${n} groups passed`);
fs.rmSync(tmp, { force: true });
