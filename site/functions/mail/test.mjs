// Local tests for the mail bridge's email conversation. Run: node site/functions/mail/test.mjs <folder that has node_modules/nodemailer>
// It cuts the <bridge-thread> part out of index.ts, builds real messages with nodemailer (the version the function uses),
// and checks that every email of one place answers the same root, keeps one subject, and still carries the personal Reply-To.
import fs from "node:fs";
import path from "node:path";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "index.ts"), "utf8");
const part = src.slice(src.indexOf("// <bridge-thread>"), src.indexOf("// </bridge-thread>"));
const { bridgeThread } = new Function(stripTypeScriptTypes(part, { mode: "strip" }) + "\nreturn { bridgeThread };")();
const nodemailer = createRequire(path.join(path.resolve(process.argv[2] || "."), "x.js"))("nodemailer");
const pin = /npm:nodemailer@([\d.]+)/.exec(src)[1];
const bridgeSrc = fs.readFileSync(path.join(here, "..", "mailbridge", "index.ts"), "utf8");
const core = bridgeSrc.slice(bridgeSrc.indexOf("// <core>"), bridgeSrc.indexOf("// </core>"));
const { findToken, parseHeaders } = new Function(stripTypeScriptTypes(core, { mode: "strip" }) + "\nreturn { findToken, parseHeaders };")();

const ME = "site.ladaat@gmail.com", TOK = "b".repeat(32) + "0123456789abcdef".repeat(2);
const S = "11111111-1111-4111-8111-111111111111", T = "22222222-2222-4222-8222-222222222222", C2 = "33333333-3333-4333-8333-333333333333";
const row = (o) => ({ space_id: S, thread_id: T, thread_title: "מהו כבוד התורה", space_name: "בית המדרש", space_kind: "forum", ...o });
const build = (o) => new Promise((ok, no) => nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "\r\n" })
  .sendMail({ from: `"לדעת" <${ME}>`, to: "moshe@gmail.com", subject: o.subject, text: "x", replyTo: `site.ladaat+${TOK}@gmail.com`,
    inReplyTo: o.inReplyTo, references: o.references }, (e, info) => e ? no(e) : ok(info.message.toString("utf8"))));
const head = (raw) => parseHeaders(raw.slice(0, raw.search(/\r?\n\r?\n/)));

let n = 0;
const t = async (name, f) => { try { await f(); n++; } catch (e) { console.error("FAIL:", name, "\n", e.message); process.exitCode = 1; } };

await t("two runs of the same discussion: the same subject and root, though the posts and their count differ", async () => {
  const a = bridgeThread(row({})), b = bridgeThread(row({}));
  assert.deepEqual(a, b);
  assert.equal(a.subject, "מהו כבוד התורה · לדעת");
  assert.match(a.inReplyTo, /^<bridge\.[0-9a-f-]{36}\.[0-9a-f-]{36}@ladaat\.bridge>$/);
});
await t("another discussion, and a chat, each have their own root", async () => {
  const a = bridgeThread(row({})), b = bridgeThread(row({ thread_id: "44444444-4444-4444-8444-444444444444" })), c = bridgeThread(row({ space_id: C2, thread_id: null, thread_title: null, space_name: "", space_kind: "chat" }));
  assert.notEqual(a.inReplyTo, b.inReplyTo); assert.notEqual(a.inReplyTo, c.inReplyTo);
  assert.equal(c.subject, "צ׳אט פרטי · לדעת"); assert.match(c.inReplyTo, /\.chat@ladaat\.bridge>$/);
});
await t(`nodemailer ${pin} writes In-Reply-To and References, a fresh Message-ID each time, and keeps the Reply-To token`, async () => {
  const x = bridgeThread(row({})), r1 = head(await build(x)), r2 = head(await build(x));
  for (const h of [r1, r2]) {
    assert.equal(h.get("in-reply-to")[0], x.inReplyTo);
    assert.equal(h.get("references")[0], x.references);
    assert.match(h.get("reply-to")[0], new RegExp(TOK));
  }
  assert.notEqual(r1.get("message-id")[0], r2.get("message-id")[0]);
  assert.equal(r1.get("subject")[0], r2.get("subject")[0]);
});
await t("a member's reply to it (as Gmail writes one) is still matched by mailbridge to the right member and place", async () => {
  const x = bridgeThread(row({})), sent = head(await build(x));
  const reply = `To: "לדעת" <site.ladaat+${TOK}@gmail.com>\r\nDelivered-To: ${ME}\r\nFrom: Moshe <moshe@gmail.com>\r\nSubject: Re: ${sent.get("subject")[0]}\r\n`
    + `In-Reply-To: ${sent.get("message-id")[0]}\r\nReferences: ${x.references} ${sent.get("message-id")[0]}\r\n\r\nתודה`;
  assert.equal(findToken(parseHeaders(reply.slice(0, reply.indexOf("\r\n\r\n"))), ME).token, TOK);
});
console.log(process.exitCode ? "some failed" : `all ${n} passed`);
