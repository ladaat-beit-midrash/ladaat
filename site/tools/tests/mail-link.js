// The personal link in our mails (site/functions/mail/index.ts, "login"): the real code of the function, run here with a test secret.
// A token signs in only its own member, only until it expires, only for its purpose, and only unchanged; links to the site's pages carry
// it, the images do not; without the secret nothing changes. Run: node site\tools\tests\mail-link.js   (exit 1 when something fails)
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..", "..");
const src = fs.readFileSync(path.join(ROOT, "site", "functions", "mail", "index.ts"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf("const LINK_SECRET"), b = src.indexOf("const EMAIL = /^");
if (a < 0 || b < 0) { console.log("נכשל  לא נמצא קוד הקישור האישי בפונקציית המייל"); process.exit(1); }
const site = /const SITE = "([^"]+)"/.exec(src)[1];
const body = `const SITE = ${JSON.stringify(site)};
${src.slice(a, b)}
const ok = (name, cond) => console.log((cond ? "עובר  " : "נכשל  ") + name);
const m = "50d832e4-4cbe-47dd-9482-544e40d8c7e4", t = await loginToken(m);
ok("אסימון תקין מחזיר את החבר שלו", (await checkToken(t)) === m);
ok("אסימון ששונה בו תו נדחה", (await checkToken(t.slice(0, -2) + (t.slice(-2) === "xx" ? "yy" : "xx"))) === null);
const old = b64u(enc.encode(JSON.stringify({ m, e: 1, p: "mail" })));
ok("אסימון שפג תוקפו נדחה", (await checkToken(old + "." + await sign(old))) === null);
const other = b64u(enc.encode(JSON.stringify({ m, e: 9999999999, p: "else" })));
ok("אסימון למטרה אחרת נדחה", (await checkToken(other + "." + await sign(other))) === null);
ok("זבל נדחה בלי שגיאה", (await checkToken("x.y")) === null && (await checkToken("")) === null && (await checkToken("a".repeat(700))) === null);
const short = await loginToken(m, 3600), sp = JSON.parse(new TextDecoder().decode(unb64u(short.split(".")[0])));
ok("אסימון כניסה מכתובת נוספת (update-281) תקף שעה אחת, לא שבוע, ועדיין של אותו חבר", (await checkToken(short)) === m && sp.e - Math.floor(Date.now() / 1000) <= 3600 && sp.e - Math.floor(Date.now() / 1000) > 3500);
ok("מזהה שאינו של חבר לא מקבל אסימון", (await loginToken("not-an-id")) === "");
const mail = await personal({ html: '<a href="' + SITE + '#t-1">x</a><img src="' + SITE + 'media/a.jpg"><a href="' + SITE + '">y</a>', text: "see " + SITE + "#n-2\\n" + SITE }, m);
ok("קישורי הדפים מקבלים את האסימון, והתמונות לא", (mail.html.match(/\\?li=/g) || []).length === 2 && mail.html.includes(SITE + "media/a.jpg") && (mail.text.match(/\\?li=/g) || []).length === 2);
ok("היעד נשמר אחרי האסימון", /\\?li=[^"#]+#t-1/.test(mail.html));
ok("בלי חבר הקישורים נשארים רגילים", (await personal({ html: SITE, text: SITE }, null)).html === SITE);
`;
const tmp = path.join(ROOT, "משרד", "זמני", "mail-link-test.mts");
fs.mkdirSync(path.dirname(tmp), { recursive: true });
fs.writeFileSync(tmp, "globalThis.Deno = { env: { get: (k) => k === \"LOGIN_LINK_SECRET\" ? \"a-test-secret-for-the-gate\" : \"\" } };\n" + body);
const r = spawnSync(process.execPath, [tmp], { encoding: "utf8" });
const out = (r.stdout || "") + (r.status && !r.stdout ? r.stderr : "");
console.log(out.trim());
const failed = (out.match(/^נכשל/gm) || []).length + (r.status ? 1 : 0);
console.log(failed ? failed + " נכשלו" : "הכול עובר");
process.exit(failed ? 1 : 0);
