// checks that read only the files on this computer
const fs = require("fs"), path = require("path"), vm = require("vm");

const CLIENT = ["kikar.html", "site/db.js", "site/config.js", "site/pwa/sw.js"];
const FAIL = "fail", WARN = "warn", PASS = "pass";

module.exports = function (root) {
  const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
  const has = (p) => fs.existsSync(path.join(root, p));
  const lineAt = (s, i) => s.slice(0, i).split("\n").length;
  const out = [];
  const add = (id, title, why, state, where = []) => out.push({ id, title, why, state, where });
  const kikar = read("kikar.html"), dbjs = read("site/db.js"), build = read("site/build.ps1");
  const functions = fs.readdirSync(path.join(root, "site/functions")).filter((n) => has(`site/functions/${n}/index.ts`));

  // <script> blocks written in the page itself, with where each starts
  const inline = [];
  for (const m of kikar.matchAll(/<script>([\s\S]*?)<\/script>/g)) inline.push({ at: m.index + 8, code: m[1] });

  function grep(s, re, name) {
    const hits = [];
    for (const m of s.matchAll(re)) hits.push(`${name}:${lineAt(s, m.index)}`);
    return hits;
  }

  // ---- the page itself
  {
    const hits = [];
    const lastScript = kikar.lastIndexOf("</script>");
    for (const m of kikar.matchAll(/<\/(body|html)\s*>/gi)) if (m.index < lastScript) hits.push(`kikar.html:${lineAt(kikar, m.index)}`);
    add("netfree", "הטקסט `</body>` או `</html>` בתוך הקוד", "המסנן של `NetFree` מכניס קוד לפני המופע הראשון, גם בתוך מחרוזת, והאתר כולו נשבר אצל מי שגולש דרכו.", hits.length ? FAIL : PASS, hits);
  }
  {
    const bad = [];
    for (const b of inline) { try { new vm.Script(b.code); } catch (e) { bad.push(`kikar.html:${lineAt(kikar, b.at)} ${e.message}`); } }
    for (const f of ["site/db.js", "site/config.js", "site/pwa/sw.js"]) { try { new vm.Script(read(f)); } catch (e) { bad.push(`${f} ${e.message}`); } }
    let strip = null;
    try { strip = require("module").stripTypeScriptTypes; } catch { /* older node */ }
    if (strip) for (const n of functions) {
      const f = `site/functions/${n}/index.ts`;
      try { new vm.Script(strip(read(f), { mode: "transform" }).replace(/^import .*$/gm, "")); } catch (e) { bad.push(`${f} ${e.message}`); }
    }
    add("parse", "הקוד נקרא בלי שגיאת כתיב", "שגיאת תחביר אחת בקובץ הראשי משאירה את האתר ריק לכולם.", bad.length ? FAIL : PASS, bad);
  }
  {
    // kikar.html is generated from site/src (site/src/assemble.mjs): the size that matters is each part's, which is what a worker reads and edits
    const kb = Math.round(fs.statSync(path.join(root, "kikar.html")).size / 1024), lines = kikar.split("\n").length;
    const order = has("site/src/order.txt") ? read("site/src/order.txt").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")) : [];
    const big = order.map((p) => [p, Math.round(fs.statSync(path.join(root, "site/src", p)).size / 1024)]).filter((x) => x[1] > 100);
    add("size", "גודל החלקים ב-`site/src`", "כל חלק נקרא ונערך לבד. חלק גדול מדי מחזיר את הבעיה של קובץ אחד שכולם נוגעים בו: כדאי לפצל אותו לפי נושא ולעדכן את `order.txt`.", !order.length || kb > 3000 || big.some((x) => x[1] > 200) ? FAIL : big.length ? WARN : PASS, [`kikar.html: ${kb} KB, ${lines} שורות, ${order.length} חלקים`].concat(big.map((x) => `site/src/${x[0]}: ${x[1]} KB`)));
    // the same stitching as site/src/assemble.mjs (its line "generated file", then the parts in order.txt), compared byte for byte
    const glued = order.length ? Buffer.concat([Buffer.from("<!-- generated file: do not edit kikar.html; edit the parts in site/src, then run node site/src/assemble.mjs -->\n"), ...order.map((p) => fs.readFileSync(path.join(root, "site/src", p)))]) : null;
    const same = !!glued && glued.equals(fs.readFileSync(path.join(root, "kikar.html")));
    add("assembled", "`kikar.html` תואם ל-`site/src`", "`kikar.html` נבנה מהחלקים שב-`site/src`. שינוי שנעשה ישירות בו יימחק בהרכבה הבאה, ושינוי ב-`site/src` שלא הורכב לא יעלה. עורכים רק ב-`site/src` ומריצים `node site/src/assemble.mjs`.", same ? PASS : FAIL, same ? [] : ["kikar.html"]);
  }
  {
    const bad = [];
    // the built page keeps its HTML; its style and script are in site/public/app under a fingerprint of their content
    // (site/tools/page-split.js, 18.11.2026): the same split of kikar.html must give the same two names
    const pub = has("site/public/index.html") ? read("site/public/index.html") : "";
    if (pub) {
      const { splitPage, padFor } = require("../page-split.js");
      const want = Object.keys(splitPage(kikar, padFor(kikar)).files).sort().join(" ");
      const got = [...pub.matchAll(/(?:href|src)="(app\/kikar\.[0-9a-f]+\.(?:css|js))"/g)].map((m) => m[1]).sort();
      if (got.join(" ") !== want || got.some((n) => !has("site/public/" + n))) bad.push("site/public/index.html, site/public/app");
      const body = kikar.indexOf("</style>") + 8;
      if (!pub.includes(kikar.slice(body, body + 1500))) bad.push("site/public/index.html (גוף הדף)");
    }
    if (has("site/public/db.js") && read("site/public/db.js") !== dbjs) bad.push("site/public/db.js");
    add("built", "העותק הבנוי תואם למקור", "אם המקור השתנה ולא נבנה מחדש, הבדיקות כאן לא מתארות את מה שיעלה. לא בודק מה באתר החי.", bad.length ? WARN : PASS, bad);
  }

  // ---- what reaches the browser
  {
    const rules = [["מפתח ניהול", /\bsbp_[A-Za-z0-9]{10,}/g], ["מפתח סודי", /\bsb_secret_[A-Za-z0-9_-]{8,}/g], ["אסימון חתום", /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\./g],
      ["מפתח Google", /\bAIza[0-9A-Za-z_-]{30,}/g], ["מפתח Anthropic", /\bsk-ant-[A-Za-z0-9_-]{10,}/g], ["מפתח Resend", /\bre_[A-Za-z0-9]{16,}/g], ["שם המפתח השרתי", /service_role/g], ["סיסמת Gmail", /GMAIL_APP_PASSWORD/g]];
    const files = CLIENT.filter(has);
    for (const n of fs.readdirSync(path.join(root, "site/public"))) if (/\.(html|js|json|webmanifest)$/.test(n)) files.push("site/public/" + n);
    if (has("site/public/app")) for (const n of fs.readdirSync(path.join(root, "site/public/app"))) files.push("site/public/app/" + n);
    const hits = [];
    for (const f of files) { const s = read(f); for (const [name, re] of rules) for (const m of s.matchAll(re)) hits.push(`${f}:${lineAt(s, m.index)} (${name})`); }
    const bad = fs.readdirSync(path.join(root, "site/public")).filter((n) => /\.(sql|ps1|txt|env)$|secret/i.test(n)).map((n) => "site/public/" + n);
    add("secrets", "מפתחות סודיים בקבצים שמגיעים לדפדפן", "כל מי שפותח את האתר רואה את הקבצים האלה. מפתח שנחשף נותן שליטה בשירות. הערך עצמו לא מודפס כאן.", hits.length || bad.length ? FAIL : PASS, hits.concat(bad));
  }
  {
    const reviewed = [/return el\.innerHTML;/, /exec\("insertHTML", parts\.map/, /exec\("insertHTML", n\.outerHTML/, /exec\("insertHTML", sp\.outerHTML \+ String\.fromCharCode\(0xA0\)/,
      // a paste is read in an inert document (nothing runs or loads there), and only an allow-list is copied out of it (pasteMarkup, Word pictures); reviewed 10.11.2026
      /var doc; try \{ doc = new DOMParser\(\)\.parseFromString\(html, "text\/html"\); \} catch \(e\) \{ return null; \}/, /var imgs = \[\]; try \{ imgs = \[\]\.slice\.call\(new DOMParser\(\)\.parseFromString\(html, "text\/html"\)\.images\); \} catch \(e0\) \{\}/,
      // a Word file (docxClean): mammoth's HTML is read in an inert document and only an allow-list of tags is rebuilt with createElement and text nodes;
      // pictures only as data:image URIs, links only http(s) with noopener; reviewed 12.11.2026
      /var doc = new DOMParser\(\)\.parseFromString\("<div>" \+ html \+ "<\/div>", "text\/html"\), root = doc\.body\.firstChild, out = document\.createElement\("div"\);/,
      // the floating chat (6356de8, 8d6d93b): outerHTML is only READ, as a signature to tell an unchanged bubble or bar from a changed one;
      // nothing is ever written back as HTML; reviewed by the manager 18.11.2026
      /head\.__sig = head\.outerHTML; head\.__s = s; fab\.__sig = fab\.outerHTML;/, /el\.__sig = el\.outerHTML/, /var k = c\.outerHTML; \(byHtml\[k\]/, /var same = byHtml\[c\.outerHTML\]/,
      // offline export (51-offline-full.js): outerHTML of the site's own icons (fixed names, built with createElement) is only READ into the export; no member text; reviewed by the manager 27.12.2026
      /data\.look\.icons\[n\] = icon\(n\)\.outerHTML;/];   // the last: a picked member's tag, a span made with textContent (reviewed)
    const re = /\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write|srcdoc|insertHTML|createContextualFragment|new DOMParser|\bnew Function\b|\beval\(/g;
    const hits = [];
    for (const [s, name] of [[kikar, "kikar.html"], [dbjs, "site/db.js"]]) for (const m of s.matchAll(re)) {
      const line = s.slice(s.lastIndexOf("\n", m.index) + 1, s.indexOf("\n", m.index));
      if (!reviewed.some((r) => r.test(line))) hits.push(`${name}:${lineAt(s, m.index)}`);
    }
    add("sinks", "מקומות חדשים שמכניסים טקסט כ-HTML", "טקסט של חבר שנכנס כ-HTML מריץ קוד אצל חברים אחרים. שלושת המקומות שנבדקו ביד מותרים, וכל מקום חדש צריך בדיקה.", hits.length ? FAIL : PASS, hits);
  }
  {
    const m = /function fileSrc\([\s\S]*?\n  \}/.exec(kikar);
    const body = m ? m[0] : "";
    const open = /if \(a\.data\)/.test(body) && !/!LIVE[^\n]*a\.data|a\.data[^\n]*!LIVE/.test(body);
    add("blob", "קובץ מצורף שנבנה מתוך תוכן ההודעה", "השדה `data` בקובץ מצורף נועד לגרסת ההדגמה, אבל פעיל גם באתר החי. חבר יכול לכתוב בו דף שרץ בכתובת של האתר, ולקרוא את החיבור של מי שלחץ.", open ? FAIL : PASS, open ? [`kikar.html:${lineAt(kikar, m.index)}`] : []);
    const fr = grep(kikar, /h\("iframe", \{(?![^}]*sandbox)/g, "kikar.html");
    add("iframe", "מסגרת בלי `sandbox` לקובץ של חבר", "מסגרת בלי הגבלה מריצה קוד של הקובץ. `sandbox` היה עוצר את הנזק גם אם יש חור אחר.", fr.length ? FAIL : PASS, fr);
  }
  {
    const m = /libs\/pdf\.js\/(\d+)\.(\d+)\.(\d+)\//.exec(kikar);
    const old = m && (+m[1] < 4 || (+m[1] === 4 && (+m[2] < 2 || (+m[2] === 2 && +m[3] < 67))));
    const off = /isEvalSupported:\s*false/.test(kikar);
    add("pdfjs", "גרסת `pdf.js`", "גרסאות לפני 4.2.67 מריצות קוד מתוך PDF זדוני (`CVE-2024-4367`). האתר מצייר PDF בתוך ההודעה, בלי לחיצה.", m && old && !off ? FAIL : PASS, m ? [`kikar.html:${lineAt(kikar, m.index)} גרסה ${m[1]}.${m[2]}.${m[3]}`] : []);
  }
  {
    // only an enforced policy counts: Content-Security-Policy-Report-Only blocks nothing
    const csp = /^\s*Content-Security-Policy\s*:/im.test(read("site/_headers")) || /http-equiv=["']?Content-Security-Policy["'\s>]/i.test(kikar);
    add("csp", "כללי `Content-Security-Policy`", "זו שכבת ההגנה שמגבילה מה קוד זר יכול לעשות, גם אחרי שחור נוצל.", csp ? PASS : FAIL, csp ? [] : ["site/_headers"]);
    const ext = [...grep(build, /<script src="https?:/g, "site/build.ps1"), ...grep(kikar, /s\.src = ("https?:|base \+)/g, "kikar.html")];
    const sri = /integrity=/.test(build);
    add("sri", "ספריות מבחוץ בלי טביעת אצבע", "שירות חיצוני שנפרץ או נחסם משפיע על כל האתר. `integrity` מוודא שהקובץ לא השתנה.", ext.length && !sri ? WARN : PASS, ext);
    const float = [];
    for (const n of functions) { const f = `site/functions/${n}/index.ts`; float.push(...grep(read(f), /(jsr|npm):[^"]*@\d+(?:\.\d+)?"/g, f)); }
    add("pins", "גרסאות לא מקובעות בפונקציות השרת", "העלאה עתידית עלולה למשוך גרסה אחרת של הספרייה בלי שאיש שינה דבר.", float.length ? WARN : PASS, float);
  }
  {
    const bad = [...grep(dbjs, /\(m\[r\.emoji\] = m\[r\.emoji\] \|\| \[\]\)/g, "site/db.js"), ...grep(dbjs, /\(r\.poll\.opts \|\| \[\]\)\.map/g, "site/db.js")];
    add("build-crash", "שורה אחת שמפילה את טעינת האתר", "חבר יכול לשמור תגובה או סקר בצורה לא צפויה, ואז `build` נזרק והאתר לא נפתח לאף אחד. הוכח על `db.js` האמיתי מול מסד מדומה.", bad.length ? FAIL : PASS, bad);
  }

  // ---- accounts
  {
    const ok = /updateUser\(/.test(dbjs + kikar);
    add("password", "החלפת סיסמה ו\"שכחתי סיסמה\"", "הקישור מהמייל מכניס את החבר פעם אחת, אבל אין באתר מסך לבחור סיסמה חדשה. גם החלפת סיסמה רגילה לא קיימת.", ok ? PASS : FAIL, ok ? [] : ["site/db.js:504"]);
    const demo = grep(kikar, /class: "demo-entry"/g, "kikar.html");
    add("demo-entry", "כפתור \"כניסה לבדיקה\" נשאר בקוד של האתר החי", "הוא מוסתר רק בעיצוב. הכללים במסד מגנים על הנתונים, אבל קוד כזה לא צריך להגיע לאתר החי.", demo.length ? WARN : PASS, demo);
  }

  // ---- saving
  {
    const drop = grep(dbjs, /fails\[k \+ json\][^\n]*>= 3\) last\[k\]/g, "site/db.js");
    add("lost-save", "הודעה שנכשלה 3 פעמים נזנחת", "ניתוק רשת נספר ככישלון, והשורה מסומנת כאילו נשמרה. החבר ראה אותה נשלחת, והיא נעלמת בטעינה הבאה.", drop.length ? FAIL : PASS, drop);
    const quiet = [...grep(kikar, /catch \(\w+\) \{\s*\}/g, "kikar.html"), ...grep(dbjs, /catch \(\w+\) \{\s*\}/g, "site/db.js"), ...grep(kikar, /function \(\) \{\s*\}\)/g, "kikar.html")];
    add("swallow", "שגיאות שנבלעות בשקט", "כשל שלא נרשם לא מגיע לעוזר הבאגים. מותר במקומות קטנים, ואסור שהמספר יגדל.", quiet.length > 60 ? WARN : PASS, [`${quiet.length} מקומות`]);
  }

  // ---- server functions
  {
    const bad = [];
    for (const n of functions) {
      const s = read(`site/functions/${n}/index.ts`);
      const user = /auth\.getUser\(/.test(s) && /from\("profiles"\)/.test(s), key = /rpc\("(bridge_status|mail_claim|guard_key_ok)"/.test(s);   // guard_key_ok: the key kept in the vault (update-99), as site/functions/related checks it
      // aiteam alone (the workers' tool, no member ever calls it): its own token, compared in constant time, 401 before anything else
      const team = n === "aiteam" && /const token = env\("AITEAM_TOKEN"\);\s*if \(!token \|\| !same\(req\.headers\.get\("x-aiteam-token"\) \|\| "", token\)\) return json\(\{ error: "no" \}, 401\);/.test(s);
      if (!user && !key && !team) bad.push(`site/functions/${n}/index.ts`);
    }
    add("fn-auth", "כל פונקציית שרת בודקת מי קורא לה", "הפונקציות רצות עם מפתח שעוקף את כל כללי המסד, ולכן הבדיקה בתוכן היא ההגנה היחידה.", bad.length ? FAIL : PASS, bad);
    const ai = read("site/functions/ai/index.ts");
    const tips = [];
    if (/body\.cacheKey/.test(ai)) tips.push(`site/functions/ai/index.ts:${lineAt(ai, ai.indexOf("body.cacheKey"))} מפתח מטמון מהדפדפן`);
    if (/unmask\(a\.text, names\)/.test(ai)) tips.push(`site/functions/ai/index.ts:${lineAt(ai, ai.indexOf("unmask(a.text, names)"))} החלפות טקסט מהדפדפן בהודעת ה-AI`);
    if (/storage\.from\("files"\)\.download\(body\.file\)/.test(ai)) tips.push(`site/functions/ai/index.ts:${lineAt(ai, ai.indexOf('storage.from("files").download'))} קובץ לפי נתיב שכתב החבר, בהרשאת שרת`);
    if (/!auto && q\.mine >= L\.perMember/.test(ai)) tips.push(`site/functions/ai/index.ts:${lineAt(ai, ai.indexOf("!auto && q.mine"))} משימות אוטומטיות בלי מכסה לחבר`);
    add("ai-trust", "דברים שפונקציית ה-AI מקבלת מהדפדפן בלי בדיקה", "הפונקציה סומכת על מה שהדף שלח: חבר יכול לזייף תוכן משותף, לנצל מכסה, או לקבל קובץ שאין לו גישה אליו.", tips.length ? FAIL : PASS, tips);
    const cors = functions.filter((n) => /Allow-Origin": "\*"/.test(read(`site/functions/${n}/index.ts`)));
    add("cors", "פונקציות שמקבלות בקשות מכל אתר", "ההרשאה באסימון ולא בעוגיה, ולכן הסיכון נמוך, אבל צמצום לכתובת האתר הוא הגנה זולה.", cors.length ? WARN : PASS, cors);
  }

  // ---- SQL files
  {
    const dir = path.join(root, "site/db");
    const num = (f) => { const m = /update-(\d+)([a-z]?)/.exec(f); return m ? +m[1] * 10 + (m[2] ? m[2].charCodeAt(0) - 96 : 0) : -1; };
    const all = fs.readdirSync(dir).filter((f) => f.endsWith(".sql"));
    const seq = all.filter((f) => f === "schema.sql" || /^update-\d+[a-z]?\.sql$/.test(f)).sort((a, b) => num(a) - num(b));
    const fn = {};
    for (const f of seq) {
      const s = fs.readFileSync(path.join(dir, f), "utf8");
      for (const m of s.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?(\w+)\s*\(/gi)) {
        const rest = s.slice(m.index), tag = /\bas\s+(\$\w*\$)/i.exec(rest);
        if (!tag) continue;
        const close = rest.indexOf(tag[1], tag.index + tag[0].length), end = rest.indexOf(";", close);
        const attrs = rest.slice(0, tag.index) + " " + rest.slice(close, end);
        fn[m[1]] = { definer: /security\s+definer/i.test(attrs), path: /set\s+search_path/i.test(attrs), file: `site/db/${f}:${lineAt(s, m.index)}` };
      }
      for (const m of s.matchAll(/alter\s+function\s+(?:public\.)?(\w+)[^;]*;/gi)) if (fn[m[1]]) {
        if (/set\s+search_path/i.test(m[0])) fn[m[1]].path = true;
        if (/security\s+invoker/i.test(m[0])) fn[m[1]].definer = false;
        if (/security\s+definer/i.test(m[0])) fn[m[1]].definer = true;
      }
    }
    const open = Object.keys(fn).filter((k) => fn[k].definer && !fn[k].path).map((k) => `${k} (${fn[k].file})`);
    add("sql-path", "פונקציות בהרשאת בעלים בלי `search_path`, לפי קובצי ה-SQL", "בלי נתיב קבוע אפשר לבלבל פונקציה כזו. הבדיקה מול המסד החי היא הקובעת.", open.length ? WARN : PASS, open);
    const noRevert = seq.filter((f) => f !== "schema.sql" && !all.includes(f.replace(".sql", "-revert.sql")));
    add("reverts", "עדכוני מסד בלי קובץ החזרה", "התקנון דורש קובץ החזרה לכל עדכון. בלי גיבוי, זו הדרך היחידה לחזור אחורה.", noRevert.length ? WARN : PASS, noRevert.map((f) => "site/db/" + f));
  }

  // ---- how the work is kept
  {
    add("git", "היסטוריית שינויים (`git`)", "בלי היסטוריה אי אפשר לראות מי שינה מה, ואי אפשר לחזור אחורה בבטחה. כמה עובדים עורכים את אותם קבצים.", has(".git") ? PASS : WARN, has(".git") ? [] : ["אין תיקיית `.git`"]);
    const loose = fs.readdirSync(root).filter((n) => /סיסמ|password|secret/i.test(n));
    const keyed = fs.readdirSync(root).filter((n) => n.endsWith(".txt") && /\bsbp_[A-Za-z0-9]{10,}/.test(read(n)));
    if (has("site/secrets.txt")) loose.push("site/secrets.txt");
    add("loose", "קבצי סיסמה ומפתח גלויים בדיסק", "מי שמגיע למחשב, או תוכנה שרצה בו, מקבל שליטה מלאה במסד ובשירותים. מוצגים השמות בלבד.", loose.length ? WARN : PASS, loose);
    add("root-key", "מפתח ניהול בקובץ טקסט בתיקייה הראשית", "מפתח כזה צריך להיות רק ב-`site\\secrets.txt`. צריך לבטל אותו בחשבון ולמחוק את הקובץ. הערך לא מודפס.", keyed.length ? FAIL : PASS, keyed);
  }
  return out;
};
