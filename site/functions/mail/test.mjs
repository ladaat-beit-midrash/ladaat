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
  .sendMail({ from: `"לדעת" <${ME}>`, to: "moshe@gmail.com", subject: o.subject, text: "x", ...(o.replyTo ? { replyTo: o.replyTo } : {}),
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
  const x = { ...bridgeThread(row({})), replyTo: `site.ladaat+${TOK}@gmail.com` }, r1 = head(await build(x)), r2 = head(await build(x));
  for (const h of [r1, r2]) {
    assert.equal(h.get("in-reply-to")[0], x.inReplyTo);
    assert.equal(h.get("references")[0], x.references);
    assert.match(h.get("reply-to")[0], new RegExp(TOK));
  }
  assert.notEqual(r1.get("message-id")[0], r2.get("message-id")[0]);
  assert.equal(r1.get("subject")[0], r2.get("subject")[0]);
});
await t("a member's reply to it (as Gmail writes one) is still matched by mailbridge to the right member and place", async () => {
  const x = { ...bridgeThread(row({})), replyTo: `site.ladaat+${TOK}@gmail.com` }, sent = head(await build(x));   // an OLD mail, sent before update-283, with its personal Reply-To
  const reply = `To: "לדעת" <site.ladaat+${TOK}@gmail.com>\r\nDelivered-To: ${ME}\r\nFrom: Moshe <moshe@gmail.com>\r\nSubject: Re: ${sent.get("subject")[0]}\r\n`
    + `In-Reply-To: ${sent.get("message-id")[0]}\r\nReferences: ${x.references} ${sent.get("message-id")[0]}\r\n\r\nתודה`;
  assert.equal(findToken(parseHeaders(reply.slice(0, reply.indexOf("\r\n\r\n"))), ME).token, TOK);
});
// ---- long messages (Moshe, 11.2026): the whole function, loaded with stand-ins for Deno and its imports
const whole = stripTypeScriptTypes(src.replace(/^import .*$/gm, ''), { mode: 'strip' }).replace('Deno.serve(', '(() => {})(');
const env = { GMAIL_USER: ME };
const fx = new Function('Deno', 'createClient', 'nodemailer', whole + '\nreturn { bridgeLetters, letter, clip, simchaLetter, reactionLetter, PART_BYTES };')({ env: { get: (k) => env[k] } }, null, null);
const bytesOf = (s) => Buffer.byteLength(s, 'utf8');
const words = (n) => Array.from({ length: n }, (_, i) => 'מילה' + (i % 97)).join(' ');
const brow = (posts) => ({ member_id: 'm', email: 'moshe@gmail.com', name: 'משה', prev: '2026-11-01', space_id: S, space_name: 'בית המדרש', space_kind: 'forum', thread_id: T, thread_title: 'מהו כבוד התורה', token: TOK, posts });
const post = (n, by = 'ראובן') => ({ by, text: words(n), at: '2026-11-10T10:00:00Z' });

await t('regular mail: a message over 1,500 characters is cut at a word, with להמשך באתר; a short one is whole', async () => {
  const long = words(400), short = 'ראובן הגיב להודעה שלך';
  const m = fx.letter({ member_id: 'm', email: 'a@b.c', name: 'משה', title: '', kind: 'updates', prev: null, notes: null, hot: null },
    [{ member_id: 'm', email: 'a@b.c', name: 'משה', title: '', kind: 'updates', prev: null, hot: null, notes: [{ id: 'n1', text: long, kind: 'reply' }, { id: 'n2', text: short, kind: 'reply' }] }]);
  const c = fx.clip(long);
  assert.ok(c.cut && c.text.length <= 1501 && c.text.endsWith('…'));
  // cut between words: what is kept is the start of the message, and ends on a whole word
  const kept = c.text.slice(0, -1);
  assert.ok(long.startsWith(kept) && long[kept.length] === ' ', 'cut at a word boundary');
  assert.match(m.html, /להמשך באתר/); assert.match(m.html, /#n-n1/);
  assert.ok(m.html.includes(short)); assert.equal((m.html.match(/להמשך באתר/g) || []).length, 1);
  assert.match(m.text, /להמשך באתר: https:\/\/\S+#n-n1/);
});
await t('bridge: a few ordinary posts are one email, whole, with no part heading', async () => {
  const ms = fx.bridgeLetters(brow([post(50), post(3000, 'שמעון')]));
  assert.equal(ms.length, 1);
  assert.ok(ms[0].html.includes(words(3000).slice(-40)));
  assert.doesNotMatch(ms[0].html, /חלק 1 מתוך/);
});
await t('bridge: 40 posts that pass 102KB are split into parts under the limit, each post whole in one part, threading on every part', async () => {
  const posts = Array.from({ length: 40 }, (_, i) => ({ by: 'חבר ' + i, text: 'פתיחה' + i + ' ' + words(700) + ' סוף' + i, at: '2026-11-10T10:00:00Z' }));
  const ms = fx.bridgeLetters(brow(posts));
  assert.ok(ms.length >= 2, 'parts: ' + ms.length);
  for (let i = 0; i < 40; i++) {
    const inPart = ms.filter((m) => m.html.includes('פתיחה' + i + ' ') && m.html.includes(' סוף' + i + '<'));
    assert.equal(inPart.length, 1, 'post ' + i + ' whole in one part');
  }
  ms.forEach((m, i) => {
    assert.ok(bytesOf(m.html) <= fx.PART_BYTES, 'part ' + (i + 1) + ' ' + bytesOf(m.html));
    assert.ok(m.html.includes('חלק ' + (i + 1) + ' מתוך ' + ms.length));
    assert.equal(m.subject, ms[0].subject); assert.equal(m.inReplyTo, ms[0].inReplyTo); assert.equal(m.replyTo, undefined);
  });
  console.log('   40 posts -> ' + ms.length + ' parts, ' + ms.map((m) => Math.round(bytesOf(m.html) / 1024) + 'KB').join(' / '));
});
await t('bridge: one post larger than a part is cut between words across parts with המשך בחלק הבא, nothing lost', async () => {
  const big = Array.from({ length: 30000 }, (_, i) => 'צ' + (i % 89)).join(' ');
  const ms = fx.bridgeLetters(brow([post(20, 'לוי'), { by: 'ראובן', text: big, at: '2026-11-10T11:00:00Z' }]));
  assert.ok(ms.length >= 3, 'parts: ' + ms.length);
  ms.forEach((m) => assert.ok(bytesOf(m.html) <= fx.PART_BYTES));
  // the post's pieces: each but the last says it continues, and each after the first is marked "המשך"
  const pieces = ms.filter((m) => m.html.includes('>ראובן<')).length;
  assert.ok(pieces >= 2);
  assert.equal((ms.map((m) => m.html).join('').match(/ההודעה ממשיכה בחלק הבא/g) || []).length, pieces - 1);
  // the text parts, put together, give back every word of the post in order
  const back = ms.map((m) => m.text).join('\n').split('\n').filter((l) => /^צ\d/.test(l)).join(' ').replace(/\s+/g, ' ').trim();
  assert.equal(back, big);
  console.log('   ' + Math.round(bytesOf(big) / 1024) + 'KB post -> ' + ms.length + ' parts, ' + ms.map((m) => Math.round(bytesOf(m.html) / 1024) + 'KB').join(' / '));
});
await t('bridge: every part, built by nodemailer as sent, keeps In-Reply-To and References and has NO Reply-To (update-283: Gmail allows an emoji reaction only without one)', async () => {
  const ms = fx.bridgeLetters(brow(Array.from({ length: 40 }, (_, i) => post(700, 'חבר ' + i))));
  for (const m of ms) { const hd = head(await build(m)); assert.equal(hd.get('in-reply-to')[0], m.inReplyTo); assert.equal(hd.has('reply-to'), false); assert.ok(!hd.get('from')[0].includes('+')); }
});
await t('bridge: the footer tells how to mark a post by an emoji reply (update-284), in the html and in the text of every part', async () => {
  const sentence = 'לסימון הודעה, אפשר לענות באימוג׳י אחד, למשל 👍.';
  const ms = fx.bridgeLetters(brow(Array.from({ length: 40 }, (_, i) => post(700, 'חבר ' + i))));
  assert.ok(ms.length >= 2);
  for (const m of ms) { assert.ok(m.html.includes(sentence)); assert.ok(m.text.includes(sentence)); assert.ok(m.html.indexOf('כדי להשיב') < m.html.indexOf(sentence)); }
  assert.ok(fx.bridgeLetters(brow([post(10, 'לוי')]))[0].html.includes(sentence));
});
await t('react: the reaction mail goes out with no Reply-To, answers the one mail, and carries the reaction part', async () => {
  const r = fx.reactionLetter({ post_id: 'p', reactor: 'a', recipient: 'b', emoji: '👍', msgid: '<bridge.m.1@ladaat.bridge>', subject: 'מהו כבוד התורה · לדעת', email: 'moshe@gmail.com', reactor_name: 'דוד', author_name: 'לוי', snippet: 'שלום' });
  assert.equal(r.replyTo, undefined);
  const raw = await new Promise((ok, no) => nodemailer.createTransport({ streamTransport: true, buffer: true, newline: '\r\n' })
    .sendMail({ from: r.from, to: r.to[0], subject: r.subject, text: r.text, alternatives: r.alternatives, inReplyTo: r.inReplyTo, references: r.references }, (e, i) => e ? no(e) : ok(i.message.toString('utf8'))));
  const hd = head(raw);
  assert.equal(hd.has('reply-to'), false); assert.equal(hd.get('in-reply-to')[0], '<bridge.m.1@ladaat.bridge>'); assert.ok(raw.includes('text/vnd.google.email-reaction+json'));
});
await t('react (update-284): a mark on the message the recipient wrote by mail says "על ההודעה שלך", no Reply-To, answers his own mail; an old row without own still reads as before', async () => {
  const base = { post_id: 'p', reactor: 'a', recipient: 'b', emoji: '🙏', msgid: '<CAF-own-1@mail.gmail.com>', subject: 'מהו כבוד התורה', email: 'moshe@gmail.com', reactor_name: 'דוד', author_name: 'משה', snippet: 'שלום' };
  const r = fx.reactionLetter({ ...base, own: true });
  assert.match(r.text, /דוד סימן 🙏 על ההודעה שלך/); assert.doesNotMatch(r.text, /על ההודעה של(\s|$)/); assert.ok(r.html.includes('על ההודעה שלך'));
  assert.equal(r.inReplyTo, '<CAF-own-1@mail.gmail.com>'); assert.equal(r.references, '<CAF-own-1@mail.gmail.com>'); assert.equal(r.replyTo, undefined);
  assert.ok(r.alternatives[0].contentType.startsWith('text/vnd.google.email-reaction+json') && JSON.parse(r.alternatives[0].content).emoji === '🙏');
  const raw = await new Promise((ok, no) => nodemailer.createTransport({ streamTransport: true, buffer: true, newline: '\r\n' })
    .sendMail({ from: r.from, to: r.to[0], subject: r.subject, text: r.text, alternatives: r.alternatives, inReplyTo: r.inReplyTo, references: r.references }, (e, i) => e ? no(e) : ok(i.message.toString('utf8'))));
  const hd = head(raw); assert.equal(hd.has('reply-to'), false); assert.equal(hd.get('in-reply-to')[0], '<CAF-own-1@mail.gmail.com>'); assert.ok(raw.includes('text/vnd.google.email-reaction+json'));
  const old = fx.reactionLetter(base);   // the SQL of update-282, no own
  assert.match(old.text, /על ההודעה של משה/);
});
await t('weekly mail: "השבוע בבית המדרש" stands first, above the week\'s discussions; an updates mail never shows it', async () => {
  const who = { member_id: 'm', email: 'a@b.c', name: 'משה', title: '', prev: null };
  const wk = fx.letter(who, [{ ...who, kind: 'weekly', notes: null, hot: [{ t: 't1', title: 'הלכות שבת', n: 4 }] }], 'השבוע עסקו הלומדים בהלכות שבת & ב"כבוד התורה".');
  const i = wk.html.indexOf('השבוע בבית המדרש'), j = wk.html.indexOf('הדיונים שהיו פעילים השבוע');
  assert.ok(i > 0 && j > i, 'the paragraph comes before the list');
  assert.ok(wk.html.includes('&amp;') && wk.html.includes('&quot;כבוד התורה&quot;'), 'escaped');
  assert.match(wk.text, /השבוע בבית המדרש\nהשבוע עסקו/);
  const up = fx.letter(who, [{ ...who, kind: 'updates', hot: null, notes: [{ id: 'n1', text: 'ראובן הגיב', kind: 'reply' }] }], 'פסקה');
  assert.doesNotMatch(up.html, /השבוע בבית המדרש/);
  const none = fx.letter(who, [{ ...who, kind: 'weekly', notes: null, hot: [] }], '');
  assert.doesNotMatch(none.html, /השבוע בבית המדרש/);
});
await t("simcha mail: the same head as the site card, no double מזל טוב, the blessing under it, one button, escaped", async () => {
  const r = { simcha_id: "s", member_id: "m", name: "דודי אדלר", email: " Dudi@Example.com ", text: "לרגל האירוסין. יהי רצון <b>שיזכה</b>." };
  const m = fx.simchaLetter(r);
  assert.equal(m.subject, "מזל טוב לר׳ דודי אדלר לרגל האירוסין");
  assert.deepEqual(m.to, ["dudi@example.com"]);
  assert.ok(m.html.includes("מזל טוב לר׳ דודי אדלר לרגל האירוסין.") && m.html.includes("&lt;b&gt;") && !m.html.includes("<b>שיזכה"));
  assert.equal((m.html.match(/לכניסה לבית המדרש/g) || []).length, 1);
  assert.match(m.text, /^מזל טוב לר׳ דודי אדלר לרגל האירוסין\.\n\nיהי רצון/);
  const dbl = fx.simchaLetter({ ...r, text: "ברכת מזל טוב לרגל החתונה!" });
  assert.equal(dbl.subject, "לר׳ דודי אדלר ברכת מזל טוב לרגל החתונה");
  const old = fx.simchaLetter({ ...r, text: "" });
  assert.equal(old.subject, "מזל טוב לר׳ דודי אדלר");
});
console.log(process.exitCode ? "some failed" : `all ${n} passed`);
