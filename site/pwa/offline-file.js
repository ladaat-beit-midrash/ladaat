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
  return { newKey: newKey, seal: seal, open: open, head: head, NAME: "לדעת-עדכון.ladaat", FILES: "לדעת-קבצים.ladaat", APP: "לדעת-אופליין.html" };
})();
