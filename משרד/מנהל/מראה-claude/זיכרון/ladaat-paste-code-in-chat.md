---
name: ladaat-paste-code-in-chat
description: "When Moshe must paste code somewhere, give it in a chat code block, not via the clipboard"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 858d8803-55be-40ff-9348-ed06f15049c8
  modified: 2026-10-25T22:29:26.322Z
---

When the owner (משה) has to paste code into a web screen (e.g. the Supabase function editor), put the code in a fenced code block in the chat so he copies it himself. Don't rely on Set-Clipboard.

**Why:** his screenshots (sent after every step) replace the clipboard, so code I copied for him got lost and the wrong text was pasted twice (2026-10-26). He then asked: "תביא לי את הקוד".

**How to apply:** one code block with the copy button, then numbered steps: Ctrl+A, Delete, paste, check the first line, then click the button, and only then take the screenshot. Also tell him to turn off Chrome's auto-translate on code pages. Related: [[ladaat-payments-scale]].
