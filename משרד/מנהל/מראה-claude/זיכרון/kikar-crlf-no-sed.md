---
name: kikar-crlf-no-sed
description: "Git Bash sed -i strips CRLF from kikar.html (whole-file diff); edit with Edit tool or node, then check CR count"
metadata:
  node_type: memory
  type: feedback
  originSessionId: c3f72004-b63d-4784-9d53-75b82dc1b8d2
  modified: 2026-11-10T15:25:30.677Z
---

`sed -i` in the Bash tool rewrote kikar.html with LF only, twice on 2026-11-10, turning a 3-line change into a 12,800-line diff (one was committed and then fixed).

**Why:** kikar.html is CRLF and the repo has core.autocrlf=false, so line endings land in git as-is.
**How to apply:** edit kikar.html only with the Edit tool or a node script that keeps `\r\n`; after any scripted edit, run `git diff --stat kikar.html` and expect a small count. Python is not installed on this machine (only the Store stub). See [[temp-files-in-zmani]].
