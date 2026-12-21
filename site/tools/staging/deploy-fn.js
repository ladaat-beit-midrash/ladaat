// Uploads a server function (site\functions\<name>\index.ts) to the STAGING project only, through api.js (which refuses the live site).
//   node site\tools\staging\deploy-fn.js mail
//   node site\tools\staging\deploy-fn.js mail <קובץ.ts>       a file of your own instead of site\functions\mail\index.ts (for a comparison with an older text)
//   node site\tools\staging\deploy-fn.js mail --login-secret   also sets staging's LOGIN_LINK_SECRET to a new random value, kept in
//                                                               site\secrets-staging-login.txt (git ignores it) for minting test links
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { STAGING, api, ROOT } = require("./api");
const name = process.argv[2];
if (!/^[a-z]+$/.test(name || "")) throw new Error("which function?");
(async () => {
  if (process.argv.includes("--login-secret")) {
    const secret = crypto.randomBytes(32).toString("base64url");
    const r = await api(STAGING, "/secrets", { method: "POST", body: JSON.stringify([{ name: "LOGIN_LINK_SECRET", value: secret }]) });
    if (!r.ok) throw new Error("secret " + r.status + " " + JSON.stringify(r.body).slice(0, 200));
    fs.writeFileSync(path.join(ROOT, "site", "secrets-staging-login.txt"), secret);
    console.log("LOGIN_LINK_SECRET set on staging");
  }
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify({ entrypoint_path: "index.ts", name, verify_jwt: false })], { type: "application/json" }));
  form.append("file", new Blob([fs.readFileSync(process.argv[3] && !process.argv[3].startsWith("--") ? path.resolve(process.argv[3]) : path.join(ROOT, "site", "functions", name, "index.ts"))], { type: "application/typescript" }), "index.ts");
  const r = await api(STAGING, "/functions/deploy?slug=" + name, { method: "POST", body: form, headers: { "Content-Type": undefined } });
  console.log(r.ok ? "deployed " + name + " to staging (" + (r.body.version || "") + ")" : "failed " + r.status + " " + JSON.stringify(r.body).slice(0, 300));
})().catch((e) => { console.error("נכשל:", e.message); process.exit(1); });
