// Keeps site/pwa/otzaria-catalog.json in step with the Otzaria library installed on this computer.
// Run (weekly, or when a link is reported wrong):  node site/tools/otzaria/auto-update.mjs ["<seforim.db>"] [--force] [--no-deploy]
// Compares the installed seforim.db (db_version, size, modified time) with what the catalog recorded; if different (or --force), rebuilds the
// catalog, commits ONLY the catalog, and deploys with -FromHead. It skips the deploy when C: has under 500MB free or משרד\תפוס.txt is taken
// (the catalog is still rebuilt and committed; run again later to deploy).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const args = process.argv.slice(2), flag = (f) => args.includes(f);
const DB = args.find((a) => !a.startsWith("--")) || path.join(os.homedir(), "ספריית אוצריא", "ספריית אוצריא", "books", "seforim.db");
const CAT = path.join(root, "site", "pwa", "otzaria-catalog.json");
const rel = "site/pwa/otzaria-catalog.json";
const say = (m) => console.log("[otzaria] " + m);
const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8" });

if (!fs.existsSync(DB)) { say("the library was not found: " + DB); process.exit(0); }
const st = fs.statSync(DB);
const db = new DatabaseSync(DB, { readOnly: true });
const ver = db.prepare("select value from schema_meta where key='db_version'").get()?.value;
db.close();
let rec = {}; try { rec = JSON.parse(fs.readFileSync(CAT, "utf8")).v || {}; } catch {}
const same = String(rec.dbVersion) === String(ver) && rec.dbSize === st.size && rec.dbMtime === Math.round(st.mtimeMs);
if (same && !flag("--force")) { say("the catalog matches the installed library (db_version " + ver + "). Nothing to do."); process.exit(0); }
say("library changed (catalog: v" + rec.dbVersion + ", installed: v" + ver + "). Rebuilding.");
execFileSync(process.execPath, [path.join(root, "site", "tools", "otzaria", "build-catalog.mjs"), DB], { stdio: "inherit" });
if (!git("status", "--porcelain", "--", rel).trim()) { say("the rebuilt catalog is identical; nothing to commit."); process.exit(0); }
git("add", "--", rel);
git("commit", "-m", "קטלוג אוצריא עודכן מהספרייה המותקנת (db_version " + ver + ")\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>", "--", rel);
say("committed the catalog only.");
if (flag("--no-deploy")) process.exit(0);
const lock = path.join(root, "משרד", "תפוס.txt");
const taken = fs.existsSync(lock) && fs.readFileSync(lock, "utf8").trim();
if (taken) { say("not deployed: the lock is taken (" + taken + "). Run again later."); process.exit(0); }
const freeMB = Number(execFileSync("powershell", ["-NoProfile", "-Command", "[math]::Round((Get-PSDrive -Name C).Free/1MB)"], { encoding: "utf8" }).trim());
if (freeMB < 500) { say("not deployed: C: has only " + freeMB + "MB free (500 needed). Run again later."); process.exit(0); }
execFileSync("powershell", ["-NoProfile", "-Command", "& .\site\deploy.ps1 -FromHead"], { cwd: root, stdio: "inherit" });
say("deployed.");
