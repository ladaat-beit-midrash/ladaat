// לדעת · one time: the width and height of every picture already in a post (Moshe 23.11.2026, through the manager).
// Since 23.11.2026 a picture keeps its size when it is uploaded (a.w, a.h in posts.files), and the page holds its place before it arrives
// (picBox, 29-attachments-polls-voice.js), so nothing under it moves while the member reads or scrolls. This adds the size to the pictures
// uploaded before. It only adds: w and h on a picture that has none. No file is changed, moved or deleted, and nothing else in the post.
// The size is read from the first bytes of the picture (JPEG, PNG, GIF, WEBP), turned as the browser shows it (EXIF orientation).
//
//   LADAAT_URL=https://<project>.supabase.co LADAAT_SERVICE_KEY=<service key> node site/tools/pic-sizes.js           (a dry run: what it would add)
//   ... node site/tools/pic-sizes.js --write                                                                         (adds it)
// The key is given by the one who runs it, in the environment only: this script reads no key file. Staging first, then the real site.
// Every row written is listed in pic-sizes-<project>.json beside the working folder's משרד\זמני, so what was added is known.
const fs = require("fs"), path = require("path");
const URL0 = (process.env.LADAAT_URL || "").replace(/\/+$/, ""), KEY = process.env.LADAAT_SERVICE_KEY || "", WRITE = process.argv.includes("--write");
if (!/^https?:\/\//.test(URL0) || !KEY) { console.log("חסר LADAAT_URL או LADAAT_SERVICE_KEY בסביבה"); process.exit(2); }
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the size, from the picture's first bytes ----
function jpegSize(b) {
  let i = 2, orient = 1;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m === 0xe1 && b.toString("latin1", i + 4, i + 8) === "Exif") orient = exifOrientation(b, i + 10) || 1;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const hh = b.readUInt16BE(i + 5), w = b.readUInt16BE(i + 7);
      return orient >= 5 && orient <= 8 ? { w: hh, h: w } : { w, h: hh };
    }
    i += 2 + len;
  }
  return null;
}
function exifOrientation(b, t) {
  if (t + 8 > b.length) return 0;
  const le = b.toString("latin1", t, t + 2) === "II", u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o)), u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const ifd = t + u32(t + 4); if (ifd + 2 > b.length) return 0;
  const n = u16(ifd);
  for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (e + 10 > b.length) return 0; if (u16(e) === 0x0112) return u16(e + 8); }
  return 0;
}
function picSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const f = b.toString("latin1", 12, 16);
    if (f === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (f === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (f === "VP8L") { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
  return null;
}
async function sizeOf(p) {
  const u = URL0 + "/storage/v1/object/files/" + p.split("/").map(encodeURIComponent).join("/");
  for (const range of ["bytes=0-262143", null]) {   // the start is enough almost always; else the whole picture
    const r = await fetch(u, { headers: range ? { ...H, Range: range } : H });
    if (!r.ok && r.status !== 206) return { err: "storage " + r.status };
    const s = picSize(Buffer.from(await r.arrayBuffer()));
    if (s && s.w > 0 && s.h > 0) return s;
  }
  return { err: "no size in the file" };
}

// ---- the posts ----
const needs = (f) => f && typeof f === "object" && /^image\//.test(f.type || "") && f.path && !(f.w > 0 && f.h > 0);
async function rest(q, init = {}) {
  const r = await fetch(URL0 + "/rest/v1/" + q, { ...init, headers: { ...H, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error("rest " + r.status + " " + (await r.text()).slice(0, 300));
  return r.status === 204 ? null : r.json();
}
(async () => {
  const project = new URL(URL0).host.split(".")[0];
  console.log((WRITE ? "כתיבה" : "ריצת בדיקה, בלי כתיבה") + " · " + project);
  const done = [], failed = []; let last = "", seen = 0, pics = 0;
  for (;;) {
    const rows = await rest("posts?select=id,files&order=id.asc&limit=500" + (last ? "&id=gt." + last : ""));
    if (!rows.length) break;
    last = rows[rows.length - 1].id;
    for (const row of rows) {
      seen++;
      const todo = (Array.isArray(row.files) ? row.files : []).filter(needs);
      if (!todo.length) continue;
      const sizes = {};
      for (const f of todo) { pics++; const s = await sizeOf(f.path); if (s.err) failed.push({ id: row.id, path: f.path, why: s.err }); else sizes[f.path] = s; }
      if (!Object.keys(sizes).length) continue;
      if (WRITE) {
        // read again just before writing, and add only w and h to the pictures that still have none: anything changed meanwhile stays
        const cur = (await rest("posts?select=files&id=eq." + row.id))[0];
        if (!cur || !Array.isArray(cur.files)) continue;
        let added = 0;
        const files = cur.files.map((f) => (needs(f) && sizes[f.path] ? (added++, { ...f, w: sizes[f.path].w, h: sizes[f.path].h }) : f));
        if (!added) continue;
        await rest("posts?id=eq." + row.id, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ files }) });
        await wait(120);   // gently: every written row goes out to the members on the live connection
      }
      done.push({ id: row.id, sizes });
    }
  }
  const out = path.resolve(__dirname, "..", "..", "משרד", "זמני", "pic-sizes-" + project + ".json");
  try { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), write: WRITE, done, failed }, null, 1)); } catch (e) {}
  console.log("הודעות שנבדקו: " + seen + " · תמונות בלי מידות: " + pics + " · " + (WRITE ? "נוספו מידות ל־" : "יתווספו מידות ל־") + done.length + " הודעות · לא נקראו: " + failed.length);
  failed.slice(0, 10).forEach((f) => console.log("  לא נקראה: " + f.path + " (" + f.why + ")"));
  console.log("הפירוט: " + out);
})().catch((e) => { console.log("שגיאה: " + e.message); process.exit(1); });
