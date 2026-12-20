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
const env = { GMAIL_USER: ME, LOGIN_LINK_SECRET: 'test-secret-test-secret-test-secret-0123' };
const fx = new Function('Deno', 'createClient', 'nodemailer', whole + '\nreturn { bridgeLetters, letter, clip, simchaLetter, reactionLetter, PART_BYTES, markToken, checkMarkToken, markTokens, loginToken, checkToken, personal, MARKS, offerToken, checkOfferToken, offerLetter, offerUrl, offerWords };')({ env: { get: (k) => env[k] } }, null, null);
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
await t('bridge: the old "reply with one emoji" sentence is gone (it does not work in Gmail); without the buttons the footer has no marking sentence', async () => {
  const old = 'לסימון הודעה, אפשר לענות באימוג׳י אחד, למשל 👍.';
  const ms = fx.bridgeLetters(brow(Array.from({ length: 40 }, (_, i) => post(700, 'חבר ' + i))));
  assert.ok(ms.length >= 2);
  for (const m of ms) { assert.ok(!m.html.includes(old) && !m.text.includes(old)); assert.ok(!m.html.includes('סימון:') && !m.html.includes('mark.html')); assert.ok(!m.text.includes('לסימון הודעה')); }
});
// ---- update-286: the mark buttons under each message
const M1 = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', P1 = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb', P2 = 'cccccccc-2222-4222-8222-cccccccccccc';
const withIds = (n, extra = {}) => ({ ...brow(Array.from({ length: n }, (_, i) => ({ ...post(5, 'חבר ' + i), id: i === 0 ? P1 : i === 1 ? P2 : `dddddddd-${String(i).padStart(4, '0')}-4444-8444-dddddddddddd` }))), member_id: M1, ...extra });
const tokOf = (url) => new URL(url).searchParams.get('t');
await t('mark token: round trip, 71 characters, the member and the message it names', async () => {
  const k = await fx.markToken(M1, P1);
  assert.match(k, /^[A-Za-z0-9_-]{71}$/);
  assert.deepEqual(await fx.checkMarkToken(k), { member: M1, post: P1 });
  assert.notEqual(k, await fx.markToken(M1, P2)); assert.notEqual(k, await fx.markToken('eeeeeeee-1111-4111-8111-eeeeeeeeeeee', P1));
});
await t('mark token: a changed byte, an old one, a short or a long one, and a malformed id are all refused', async () => {
  const k = await fx.markToken(M1, P1);
  for (let i = 0; i < k.length; i += 5) { const x = k.slice(0, i) + (k[i] === 'A' ? 'B' : 'A') + k.slice(i + 1); assert.equal(await fx.checkMarkToken(x), null, 'position ' + i); }
  assert.equal(await fx.checkMarkToken(await fx.markToken(M1, P1, -5)), null, 'expired');
  assert.notEqual(await fx.checkMarkToken(await fx.markToken(M1, P1, 59 * 86400)), null, 'still good 59 days on');
  const ok60 = await fx.markToken(M1, P1); assert.notEqual(ok60, '');
  assert.equal(await fx.checkMarkToken(k.slice(1)), null); assert.equal(await fx.checkMarkToken(k + 'A'), null); assert.equal(await fx.checkMarkToken(''), null); assert.equal(await fx.checkMarkToken(null), null);
  assert.equal(await fx.markToken('not-a-uuid', P1), ''); assert.equal(await fx.markToken(M1, "x'); drop table"), '');
});
await t('mark token and sign-in token are not interchangeable: neither opens the other', async () => {
  const mk = await fx.markToken(M1, P1), login = await fx.loginToken(M1);
  assert.ok(login && login.includes('.'));
  assert.equal(await fx.checkToken(mk), null, 'a mark token is no sign-in');
  assert.equal(await fx.checkMarkToken(login), null, 'a sign-in token marks nothing');
});
await t('mark token: a mail signed by another secret is refused', async () => {
  const other = new Function('Deno', 'createClient', 'nodemailer', whole + '\nreturn { markToken, checkMarkToken };')({ env: { get: (k) => ({ GMAIL_USER: ME, LOGIN_LINK_SECRET: 'another-secret-another-secret-123456' }[k]) } }, null, null);
  assert.equal(await fx.checkMarkToken(await other.markToken(M1, P1)), null);
  assert.notEqual(await other.checkMarkToken(await other.markToken(M1, P1)), null);
});
await t('bridge buttons: one quiet line of marks under each message, links to mark.html with a token and a number, no sign-in in them', async () => {
  const r = withIds(3); r.mk = await fx.markTokens(r);
  assert.equal(Object.keys(r.mk).length, 3);
  const [m] = fx.bridgeLetters(r);
  assert.equal((m.html.match(/סימון: /g) || []).length, 3, 'a line under each of the three messages');
  const urls = [...m.html.matchAll(/href="(https:\/\/[^"]*mark\.html[^"]*)"/g)].map((x) => x[1].replace(/&amp;/g, '&'));
  assert.equal(urls.length, 18, 'six marks for each message');
  for (const u of urls) { assert.ok(!/li=/.test(u)); assert.match(new URL(u).searchParams.get('e'), /^[1-9]$/); assert.ok(await fx.checkMarkToken(tokOf(u))); }
  assert.deepEqual(new Set(urls.map((u) => tokOf(u))), new Set(Object.values(r.mk)));
  assert.ok(m.html.includes('לסימון הודעה, אפשר ללחוץ על אחד הסימונים שמתחתיה.') && m.text.includes('לסימון הודעה, אפשר ללחוץ על אחד הסימונים שמתחתיה.'));
  assert.ok(m.html.indexOf('כדי להשיב') < m.html.indexOf('לסימון הודעה, אפשר ללחוץ'));
  for (const w of ['לייק', 'יישר כח', 'חידוש', 'מסכים', 'צריך עיון', 'בריונות']) assert.ok(m.html.includes(w), w);
  assert.ok(!m.html.includes('#b08d3c') && !/#a3814c/i.test(m.html), 'no gold');
  assert.ok(!m.html.includes('😊') && !m.html.includes('🤝'), 'the forum set, not the chat set');
});
await t('bridge buttons: a chat shows the chat set; the numbers are the nine marks of the site, in a fixed order', async () => {
  const r = withIds(1, { space_kind: 'chat', thread_id: null, thread_title: null, space_name: '' }); r.mk = await fx.markTokens(r);
  const [m] = fx.bridgeLetters(r);
  for (const e of ['👍', '💪', '😊', '😮', '😢', '🤝']) assert.ok(m.html.includes(e), e);
  assert.ok(!m.html.includes('🙏') && !m.html.includes('💡'));
  assert.deepEqual(fx.MARKS, ['👍', '🙏', '💡', '❤️', '😮', '💪', '😊', '😢', '🤝']);
  const e2 = [...m.html.matchAll(/&e=(\d)"[^>]*>(.) /gu)].map((x) => [x[1], x[2]]);   // number and emoji of each link
  for (const [n, em] of e2) assert.equal(fx.MARKS[+n - 1].startsWith(em), true);
});
await t('bridge buttons: the plain-text part has each mark as a line with its link (nothing but the words and the link)', async () => {
  const r = withIds(2); r.mk = await fx.markTokens(r);
  const [m] = fx.bridgeLetters(r);
  const lines = m.text.split('\n').filter((l) => /mark\.html\?t=/.test(l));
  assert.equal(lines.length, 12);
  assert.match(lines[0], /^לייק: https:\/\/\S+\/mark\.html\?t=[A-Za-z0-9_-]{71}&e=1$/);
  assert.ok(m.text.includes('סימון ההודעה (נפתח דף אישור קצר):'));
  assert.ok(!/li=/.test(m.text));
});
await t('bridge buttons: personal() turns the site links into the member\'s own sign-in, but never touches a mark link', async () => {
  const r = withIds(2); r.mk = await fx.markTokens(r);
  const [m] = fx.bridgeLetters(r), p = await fx.personal(m, M1);
  assert.ok(p.html.includes('?li=') && p.text.includes('?li='), 'the main button is the member\'s own link, as before');
  const before = [...m.html.matchAll(/mark\.html\?t=[^"]+/g)].map((x) => x[0]), after = [...p.html.matchAll(/mark\.html\?t=[^"]+/g)].map((x) => x[0]);
  assert.deepEqual(after, before); assert.equal(before.length, 12);
  assert.ok(!/mark\.html[^"]*li=/.test(p.html) && !/mark\.html\S*li=/.test(p.text));
});
await t('bridge buttons: a message cut across parts has its marks once, under its last part; every part stays under Gmail\'s clip after personal()', async () => {
  const r = { ...brow([{ ...post(30000, 'דוד'), id: P1 }, { ...post(10, 'משה'), id: P2 }]), member_id: M1 }; r.mk = await fx.markTokens(r);
  const ms = fx.bridgeLetters(r);
  assert.ok(ms.length >= 2);
  let withMarks = 0;
  for (const m of ms) { const p = await fx.personal(m, M1); assert.ok(bytesOf(p.html) < 102 * 1024, 'part size ' + bytesOf(p.html)); withMarks += (m.html.match(/סימון: /g) || []).length; }
  assert.equal(withMarks, 2, 'one line for each of the two messages, not one per part');
  const tokenCount = (m) => (m.html.match(new RegExp(r.mk[P1], 'g')) || []).length;
  assert.equal(ms.reduce((a, m) => a + tokenCount(m), 0), 6, 'the long message\'s six links appear once in all, not once per part');
});
await t('bridge buttons: a row with no message ids (an old claim) or no secret gets no buttons and no new sentence', async () => {
  const r = { ...brow([post(5, 'דוד')]), member_id: M1 }; r.mk = await fx.markTokens(r);
  assert.deepEqual(r.mk, {});
  const [m] = fx.bridgeLetters(r); assert.ok(!m.html.includes('mark.html') && !m.html.includes('לסימון הודעה'));
  const none = new Function('Deno', 'createClient', 'nodemailer', whole + '\nreturn { markTokens, bridgeLetters };')({ env: { get: (k) => ({ GMAIL_USER: ME }[k]) } }, null, null);
  const r2 = withIds(2); r2.mk = await none.markTokens(r2); assert.deepEqual(r2.mk, {});
  assert.ok(!none.bridgeLetters(r2)[0].html.includes('mark.html'));
});
await t('bridge buttons: every message email, built by nodemailer as sent, still has no Reply-To and keeps its threading', async () => {
  const r = withIds(3); r.mk = await fx.markTokens(r);
  for (const m of fx.bridgeLetters(r)) { const hd = head(await build(m)); assert.equal(hd.get('in-reply-to')[0], m.inReplyTo); assert.equal(hd.has('reply-to'), false); }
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

// ---- update-288: the bridge offer (token, letter)
const OM = '11111111-2222-4333-8444-555555555555';
await t("the offer token: 50 characters, names only its member, and nothing else opens it (not a mark, not a sign-in), and it expires", async () => {
  const k = await fx.offerToken(OM);
  assert.match(k, /^[A-Za-z0-9_-]{50}$/);
  assert.deepEqual(await fx.checkOfferToken(k), { member: OM });
  assert.equal(await fx.checkOfferToken(k.slice(0, -1) + (k.at(-1) === 'A' ? 'B' : 'A')), null, 'a changed signature');
  assert.equal(await fx.checkOfferToken(k.slice(0, 5) + (k[5] === 'A' ? 'B' : 'A') + k.slice(6)), null, 'a changed member');
  assert.equal(await fx.checkOfferToken(await fx.offerToken(OM, -5)), null, 'expired');
  assert.equal(await fx.checkOfferToken(await fx.markToken(OM, OM)), null, 'a mark token');
  assert.equal(await fx.checkOfferToken(await fx.loginToken(OM)), null, 'a sign-in token');
  assert.equal(await fx.checkMarkToken(k), null, 'the offer token is no mark');
  assert.equal(await fx.checkToken(k), null, 'the offer token is no sign-in');
  assert.equal(await fx.checkOfferToken(''), null);
});
await t("the offer letter: one link, the exposure said plainly, how it is stopped, no exclamation, no emoji, and the address is the member's", async () => {
  const url = fx.offerUrl(await fx.offerToken(OM));
  const m = fx.offerLetter({ member_id: OM, name: 'דודי אדלר', email: 'Dudi@Example.com' }, url);
  assert.deepEqual(m.to, ['dudi@example.com']);
  assert.equal(m.subject, 'אפשר לקבל את בית המדרש גם במייל');
  assert.ok(m.text.startsWith('שלום דודי,'));
  assert.equal(m.text.split(url).length - 1, 1, 'the link once in the text');
  assert.ok(m.html.includes(url), 'the link in the page');
  assert.match(m.text, /שיחות פרטיות מגיע לתיבת המייל/);
  assert.match(m.text, /בשבת ובחג/);
  assert.match(m.text, /להפסקת הגשר אחר כך אפשר לפנות להנהלה/);
  assert.ok(!/[!\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(m.text), 'no exclamation mark or emoji');
  const bare = fx.offerLetter({ member_id: OM, name: '', email: 'a@b.co' }, url);
  assert.ok(bare.text.startsWith('שלום,'));
});
console.log(process.exitCode ? "some failed" : `all ${n} passed`);
