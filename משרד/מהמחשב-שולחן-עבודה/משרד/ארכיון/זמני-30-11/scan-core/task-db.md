Review site/db.js (a browser data layer over Supabase: offline save queue in localStorage, light/full reads, realtime live updates, multi-tab locks).
Find REAL bugs only: lost writes, races between the save queue / full read / live events / multiple tabs, a row shown that the server refused,
infinite loops, timers or channels that leak over a long session, wrong error classification (refusal vs network). For each: line number, the exact scenario, and why it fails.
No style comments.
