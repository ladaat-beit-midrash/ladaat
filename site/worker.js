// The Worker in front of the site's files (both the real site and staging). It does one thing: an address typed or linked as
// http:// is sent once to the same address over https:// (301), so a member is never on an unencrypted page.
// Everything else goes straight to the files in the assets folder, with the headers from _headers (HSTS, CSP and the rest).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return new Response(null, { status: 301, headers: { Location: url.toString(), "Cache-Control": "public, max-age=3600" } });
    }
    return env.ASSETS.fetch(request);
  },
};
