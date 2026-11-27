// Builds site/pwa/otzaria-books.json: every book of the Otzaria library that עוזר AI can read (site/functions/sources, action "piece"),
// by its name and by the acronyms members write (אוצריא שלב 1, the chief manager approved 27.11.2026: "למצוא את המקום ואז לקרוא").
//   node site/tools/otzaria/build-books.mjs ["<path to seforim.db>"]     (then deploy the site; the weekly ladaat-otzaria-catalog can run it too)
// The books: the library's own list of files (files_manifest.json) at the one fixed commit that sources reads (SHA below, keep alike).
// The acronyms: the installed library (seforim.db, opened READ-ONLY), matched to a file by the book's title. Nothing of the texts is copied here.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SHA = "d1106d9a66528dc3e39cf1ea0732782927d9f678";   // = site/functions/sources/index.ts SHA
const DB = process.argv[2] || path.join(os.homedir(), "ספריית אוצריא", "ספריית אוצריא", "books", "seforim.db");
const OUT = path.join(here, "..", "..", "pwa", "otzaria-books.json");
// the same normalisation as the site and the server (otzNorm): no vowel marks or quote marks, one space
const norm = (s) => String(s || "").replace(/[֑-ׇ]/g, "").replace(/["״׳'“”‘’`]/g, "").replace(/[־\-–,.:;()]/g, " ").replace(/\s+/g, " ").trim();

const r = await fetch("https://raw.githubusercontent.com/Sivan22/otzaria-library/" + SHA + "/files_manifest.json");
if (!r.ok) throw new Error("manifest " + r.status);
// only the library itself (אוצריא/…), only texts, and not the program's own notes
const files = Object.keys(await r.json()).filter((p) => p.startsWith("אוצריא/") && p.endsWith(".txt") && !p.startsWith("אוצריא/אודות התוכנה/"));
const books = files.map((p) => ({ p: p.slice("אוצריא/".length), t: path.posix.basename(p, ".txt") }));
const byTitle = new Map(); books.forEach((b, i) => { const k = norm(b.t); if (!byTitle.has(k)) byTitle.set(k, i); });

const al = {};
let matched = 0;
if (fs.existsSync(DB)) {
  const db = new DatabaseSync(DB, { readOnly: true });
  const rows = db.prepare("select b.title t, a.term x from book_acronym a join book b on b.id = a.bookId").all();
  // an acronym that several books share ("מב", "שוע") says nothing by itself: only one that belongs to one book is kept. The short forms
  // members write for the big books are in the catalog's own aliases (otzaria-catalog.json "a", MANUAL_ALIASES), which the server reads first
  const owners = new Map();
  for (const { t, x } of rows) { const k = norm(x); if (!k || k.length < 2) continue; (owners.get(k) || owners.set(k, new Set()).get(k)).add(norm(t)); }
  for (const [k, ts] of owners) {
    if (ts.size !== 1 || byTitle.has(k)) continue;   // a book's own name wins over an acronym of another
    const i = byTitle.get([...ts][0]); if (i == null) continue;
    al[k] = i; matched++;
  }
  db.close();
} else console.log("אין seforim.db, בלי ראשי תיבות: " + DB);
const out = { v: SHA.slice(0, 12), b: books.map((b) => b.p), a: al };
fs.writeFileSync(OUT, JSON.stringify(out));
console.log("ספרים: " + books.length + " · ראשי תיבות: " + matched + " · " + Math.round(fs.statSync(OUT).size / 1024) + " ק״ב → " + path.relative(process.cwd(), OUT));
