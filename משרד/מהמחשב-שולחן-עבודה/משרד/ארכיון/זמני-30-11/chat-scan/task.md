Review the FLOATING CHAT PANEL ("dock", #dock, .dock-panel, #bubbles-dock) of a vanilla-JS single-page app.
Members report: the panel jumps a lot, scrolls badly, and gets stuck.
Find concrete causes in the given code of: list jumps, lost scroll position, the list not updating (stuck), lost draft/cursor,
layout shift from images, redraws behind the panel, the page scrolling under the panel (scroll chaining), animation glitches on open/close,
slowness with long chats. Live updates arrive via refreshLive -> partialLive/softLive/softDock/render -> renderMain -> renderDock.
For each finding: function name, the exact mechanism, and a minimal fix. Only real, specific findings; no generic advice.
