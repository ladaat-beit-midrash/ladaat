מזהה: 261118130416-1fda
נשמר: משרד\זמני\ai-team\261118130416-1fda-openrouter_nvidia_nemotron-3-ultra-550b-a55b_free.md

1. **site/src/js/09-chat-dock.js:186** — `softDock` loses the draft and cursor when a live update arrives.  
   `renderChat(s, true)` builds a brand-new composer `<textarea id="reply-…">`; `list.replaceWith(fresh)` swaps only the bubbles list, but the composer lives *outside* that list (it is the last child of `.chat-panel`). The old composer (with the member’s draft text and cursor) stays in the DOM, the new empty one is never inserted, so the draft disappears and focus is lost.  
   Fix: after `list.replaceWith(fresh)`, also replace the composer:  
   ```js
   var oldPanel = list.closest(".chat-panel");
   var newPanel = fresh.closest(".chat-panel");
   if (oldPanel && newPanel) {
     var oldBar = oldPanel.lastElementChild, newBar = newPanel.lastElementChild;
     if (oldBar && newBar) oldBar.replaceWith(newBar);
   }
   var nb = document.getElementById("reply-" + keyOf(s));
   if (nb) nb.focus({ preventScroll: true });
   ```

2. **site/src/js/09-chat-dock.js:132** — `renderDock` “same chat” fast path does not preserve the draft/cursor.  
   `was.replaceChildren(head, renderChat(s, true))` throws away the old composer (which holds the draft) and inserts a brand-new empty one. The code restores focus/selection only for an element *inside* `was` that already has an `id`; the new composer has the same `id` but is a different node, so `document.getElementById(at.id)` finds the *old* (detached) textarea and `el.setSelectionRange` silently fails.  
   Fix: after `was.replaceChildren(...)`, re-focus the *new* composer:  
   ```js
   var nb = was.querySelector("textarea, [contenteditable]");
   if (nb) { nb.focus({ preventScroll: true }); try { nb.setSelectionRange(at.s, at.e); } catch (e) {} }
   ```

3. **site/src/js/18-chat.js:112** — `swapBubbles` restores scroll to a stale `y` after the DOM is replaced.  
   `y = sc.scrollTop` is captured *before* `list.replaceWith(fresh)`. The new list (`fresh`) has different height (new messages, images, reactions), so `fresh.scrollTop = y` jumps the list to a visually unrelated position.  
   Fix: compute the target scroll *after* the new list is in the DOM, using the same “near-bottom” heuristic:  
   ```js
   list.replaceWith(fresh);
   var sc = inDock ? fresh : scrollerOf(fresh);
   var atEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60;
   if (atEnd) { sc.scrollTop = sc.scrollHeight; keepAtEnd(fresh, sc); }
   else { sc.scrollTop = Math.min(y, sc.scrollHeight - sc.clientHeight); }
   ```

4. **site/src/js/18-chat.js:128** — `keepAtEnd` uses a 400 px threshold, causing premature scroll jumps while images load.  
   When a tall image loads, `scrollHeight - scrollTop - clientHeight` can momentarily exceed 400 px even though the member was at the bottom; the `load` handler then forces an instant scroll to the new bottom, making the list “jump”.  
   Fix: tighten the threshold to the visible gap (e.g., 60 px) and only auto-scroll if the member was already at the bottom:  
   ```js
   if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60)
     sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" });
   ```

5. **site/src/js/09-chat-dock.js:186** — `softDock` re-renders the whole bubbles list on *every* live update, even when nothing changed.  
   `renderChat(s, true)` rebuilds all bubbles from scratch; `list.replaceWith(fresh)` tears down and recreates the entire DOM subtree. With long chats this causes layout thrashing, lost selection, and high CPU.  
   Fix: switch to a granular diff/patch (reuse `patchChatPills` pattern) or at least guard with a content hash:  
   ```js
   var newHtml = renderChat(s, true).querySelector("#bubbles-dock").innerHTML;
   if (list.innerHTML !== newHtml) list.replaceWith(fresh); // else do nothing
   ```

6. **site/src/js/09-chat-dock.js:158** — `renderDock` cross-fade (`.dock-swap`) runs on *every* chat switch, even when the panel is already open.  
   `panel.classList.add("dock-swap")` triggers a CSS transition on the whole panel; rapid switches (e.g., clicking several chats in the dock menu) queue transitions, making the panel flicker and appear “stuck”.  
   Fix: only add the class when the *previous* panel was a different chat *and* no transition is running:  
   ```js
   if (panel && was && !STILL && !was.classList.contains("dock-swap")) panel.classList.add("dock-swap");
   ```

7. **site/src/js/18-chat.js:112** — `swapBubbles` calls `sc.scrollTo({ behavior: "smooth" })` while `STILL` may be true.  
   `STILL` disables animations globally, but the `scrollTo` call still uses `"smooth"` when `!STILL` is false, causing a no-op promise that never resolves and leaving `toEndAt` stale.  
   Fix: respect `STILL` in the scroll call:  
   ```js
   sc.scrollTo({ top: sc.scrollHeight, behavior: STILL ? "instant" : "smooth" });
   ```

8. **site/src/js/09-chat-dock.js:186** — `softDock` marks messages read *after* the DOM swap, but `markRead` may trigger another `renderDock` → `softDock` loop.  
   `markRead(keyOf(s))` updates `ui.seen`; the next live tick calls `refreshLive → partialLive → softDock` again, re-rendering unnecessarily.  
   Fix: batch the read mark *before* the DOM swap, or guard with a flag:  
   ```js
   var key = keyOf(s);
   if (!document.hidden && document.hasFocus() && last > readTs(key) && ui.unreadHold !== key) {
     ui.seen[key] = last; // local first
     markRead(key);       // then persist
   }
   ```

9. **site/src/css/05c-join-side.css:47** — `.dock-panel` uses `height: min(580px, calc(100vh - 150px))` with `overflow: hidden` on the panel and `overflow: auto` on `.bubbles`.  
   On short viewports (e.g., 600 px tall) the composer (≈100 px) + header (≈50 px) leaves < 100 px for `.bubbles`; the bubbles scroll *inside* the panel, but the panel itself cannot grow, so the composer can be pushed off-screen when the virtual keyboard opens on mobile.  
   Fix: make the panel a flex column with `min-height: 0` on the bubbles wrapper (already present) and add `overscroll-behavior: contain` to prevent scroll chaining:  
   ```css
   .dock-panel { overscroll-behavior: contain; }
   .dock-panel .bubbles { overscroll-behavior: contain; }
   ```

10. **site/src/js/18-chat.js:112** — `swapBubbles` replaces the composer *only* when `oldBar.querySelector("textarea, [contenteditable]")` exists.  
    In the dock, the composer is a `<textarea>`; in the main chat it can be a rich editor (`[contenteditable]`). The condition `oldBar !== fresh` is always true (different nodes), but if the old composer was a rich editor and the new one is a plain textarea (or vice-versa), the selector misses and the old bar stays, leaving two composers.  
    Fix: always replace the last child of the panel (the composer) unconditionally:  
    ```js
    if (oldBar && newBar) oldBar.replaceWith(newBar);
    ```
