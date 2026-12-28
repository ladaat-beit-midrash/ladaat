// לדעת · "קובץ עדכון" (אופליין מלא, 27.12.2026): the one format of the update file, used by the site and by the offline app
// (the site puts this code inside the app's file when it is downloaded). Text file: a small JSON head, and the content
// compressed and sealed with AES-GCM; the key is made from the member's password by PBKDF2-SHA256, many rounds.
var LadaatFile = (function () {
  var ITER = 2000000;
  function b64(u) { var s = "", i; u = new Uint8Array(u); for (i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  function un64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  async function pipe(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream("gzip"))).arrayBuffer()); }
  async function derive(password, salt, iter) {
    var base = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password).normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function newKey(password) { var salt = crypto.getRandomValues(new Uint8Array(16)); return { salt: salt, iter: ITER, key: await derive(password, salt, ITER) }; }
  async function seal(data, k) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k.key, await pipe(new TextEncoder().encode(JSON.stringify(data)), CompressionStream));
    return JSON.stringify({ ladaat: 1, iter: k.iter, salt: b64(k.salt), iv: b64(iv), data: b64(sealed) });
  }
  function head(text) {
    var h = null; try { h = JSON.parse(text); } catch (e) {}
    if (!h || h.ladaat !== 1 || !h.data) throw new Error("not-ladaat");
    return h;
  }
  // known: the key already made for this file (the same salt), so a file read again does not wait for the rounds again
  async function open(text, password, known) {
    var h = head(text), k = known && b64(known.salt) === h.salt ? known : null;
    if (!k) { var salt = un64(h.salt), iter = Math.min(Math.max(+h.iter || 0, 1), 10000000); k = { salt: salt, iter: iter, key: await derive(password, salt, iter) }; }
    var plain;
    try { plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(h.iv) }, k.key, un64(h.data)); }
    catch (e) { throw new Error("wrong-password"); }
    return { data: JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(plain), DecompressionStream))), key: k };
  }
// the site's own style sheet, its pictures and its two fonts, as one text that needs no network (Moshe 27.12.2026: "בדיוק כמו האתר")
  async function dataUrl(u) {
    var r = await fetch(u); if (!r.ok) throw new Error("load"); var b = await r.blob();
    return new Promise(function (ok) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.readAsDataURL(b); });
  }
  async function fonts(page) {
    var m = /href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/.exec(page); if (!m) return "";
    var css = await (await fetch(m[1].replace(/&amp;/g, "&"))).text(), seen = {}, re = /\/\* (\S+) \*\/\s*@font-face \{([^}]*)\}/g, x;
    while ((x = re.exec(css))) {
      var fam = /font-family: '([^']+)'/.exec(x[2])[1], url = /url\(([^)]+)\)/.exec(x[2])[1], w = +/font-weight: (\d+)/.exec(x[2])[1];
      if ((x[1] !== "hebrew" && x[1] !== "latin") || (fam !== "Frank Ruhl Libre" && fam !== "Heebo")) continue;
      var f = seen[url] || (seen[url] = { fam: fam, url: url, lo: w, hi: w, range: /unicode-range: ([^;]+);/.exec(x[2])[1] });
      f.lo = Math.min(f.lo, w); f.hi = Math.max(f.hi, w);
    }
    var out = "";
    for (var k in seen) { var s = seen[k]; out += "@font-face{font-family:'" + s.fam + "';font-weight:" + s.lo + " " + s.hi + ";font-display:swap;src:url(" + await dataUrl(s.url) + ") format('woff2');unicode-range:" + s.range + "}\n"; }
    return out;
  }
  async function look(page) {
    // on the site the sheet is a file of its own (kikar.<fingerprint>.css); a page built in one piece holds it inside
    var link = /href="([^"]*kikar[^"]*\.css[^"]*)"/.exec(page), css;
    if (link) { var r = await fetch(link[1]); if (!r.ok) throw new Error("load"); css = await r.text(); }
    else css = /<style>([\s\S]*?)<\/style>/.exec(page)[1];
    var found = {}, re = /url\(["']?((?:\.\.\/)?media\/[^"')]+)["']?\)/g, x;
    while ((x = re.exec(css))) found[x[1]] = 1;
    for (var u in found) { try { var d = await dataUrl(u); css = css.split('url("' + u + '")').join('url("' + d + '")').split("url(" + u + ")").join('url("' + d + '")').split("url('" + u + "')").join('url("' + d + '")'); } catch (e) { /* a picture missing: the colour under it stays */ } }
    var f = ""; try { f = await fonts(page); } catch (e) { /* no fonts: the computer's own */ }
    return f + css;
  }
  // the password screen: the home page's sunrise and the site's two fonts
  async function gate(page) {
    var out = ""; try { out = await fonts(page); } catch (e) { /* the computer's own */ }
    try { out += ":root{--sunrise:url(" + await dataUrl("media/header-sunrise.webp?v=2") + ")}"; } catch (e) { /* the plain blue */ }
    return out;
  }
  return { gate: gate, look: look, newKey: newKey, seal: seal, open: open, head: head, NAME: "לדעת-עדכון.ladaat", FILES: "לדעת-קבצים.ladaat", APP: "לדעת-אופליין.html" };
})();
