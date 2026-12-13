// The Worker in front of the site's files (both the real site and staging). It does two things:
// 1. an address typed or linked as http:// is sent once to the same address over https:// (301), so a member is never on an unencrypted page;
// 2. the members' uploaded files come through the site's own address (Moshe 14.12.2026: NetFree blocked them, or held them for a scan, when
//    they came from the storage's address). db.js asks the database for a signed link as before, with the member's own sign-in, so who may
//    see a file is decided exactly as before; it only swaps the storage's address for the site's. Here the link goes on to the storage,
//    unchanged: no key of ours is added, and nothing but a signed link (/storage/v1/object/sign/...) is passed on. FILES_FROM, in
//    wrangler.jsonc / wrangler.staging.jsonc, names the storage of each site.
// Everything else goes straight to the files in the assets folder, with the headers from _headers (HSTS, CSP and the rest).
const SIGNED = "/storage/v1/object/sign/";
// what a member's file may be shown as on the site's own address; anything else (an HTML or SVG file sent by hand to the storage) is only
// downloaded, so it can never run as a page of the site
const SHOWN = /^(image\/(jpeg|png|gif|webp|avif|bmp|heic|heif)|audio\/[a-z0-9.+-]+|video\/(mp4|webm|quicktime)|application\/pdf)(;|$)/i;
const PASS_UP = ["range", "if-none-match", "if-modified-since", "if-range"];
const PASS_DOWN = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "cache-control", "content-disposition"];

async function file(request, url, env) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const from = String(env.FILES_FROM || "");
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(from) || !url.searchParams.get("token")) return new Response("not found", { status: 404 });
  const up = new Headers();
  PASS_UP.forEach((k) => { const v = request.headers.get(k); if (v) up.set(k, v); });
  let r;
  try { r = await fetch(from + url.pathname + url.search, { method: request.method, headers: up, redirect: "manual" }); }
  catch (e) { return new Response("storage unreachable", { status: 502 }); }
  const out = new Headers();
  PASS_DOWN.forEach((k) => { const v = r.headers.get(k); if (v) out.set(k, v); });
  if (r.ok && !SHOWN.test(out.get("content-type") || "")) {
    out.set("content-type", "application/octet-stream");
    if (!/^attachment/i.test(out.get("content-disposition") || "")) out.set("content-disposition", "attachment");
  }
  // a file is never a page of the site: no script, no frame of ours, its own sealed origin even if opened by itself
  out.set("x-content-type-options", "nosniff");
  out.set("content-security-policy", "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
  out.set("referrer-policy", "no-referrer");
  out.set("cross-origin-resource-policy", "same-origin");
  // the link holds the member's signed token: kept by the browser itself only, never by a cache on the way
  out.set("cache-control", /no-store/i.test(out.get("cache-control") || "") ? "private, no-store" : "private, max-age=3600");
  return new Response(r.body, { status: r.status, headers: out });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return new Response(null, { status: 301, headers: { Location: url.toString(), "Cache-Control": "public, max-age=3600" } });
    }
    if (url.pathname.startsWith(SIGNED)) return file(request, url, env);
    return env.ASSETS.fetch(request);
  },
};
