---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
changed: PR 35
updated: 2026-12-12
---
# Full-screen shell

How DWE takes over the page, and gives it back. It does so in two ways: the whole page for most screens, and only SillyTavern's chat area for Doom Scroll.

## What it does

**For Worlds, the Workshop, Lorebooks, Settings and every screen but Doom Scroll:**

- SillyTavern's own screen is hidden. Hidden completely, so the browser does not lay it out or draw it, and the Tab key and screen readers skip it.
- DWE's screen takes its place.
- Things SillyTavern adds to the page while DWE is open, such as its popups and its notices, are left alone and show on top.
- The [[D button]] stays.

**For Doom Scroll** (a chapter, or an ordinary chat):

- Only SillyTavern's chat area is hidden, as completely.
- Doom Scroll stands in its place, under SillyTavern's top bar, across the width of the screen.
- SillyTavern's top bar, its drawers, its wand menu, its popups and its notices are all left as they are, and open over Doom Scroll. The D button sits under them too, as it does over SillyTavern's own chat.
- A side panel of SillyTavern's that is pinned open keeps its room, and Doom Scroll starts beside it.

Going from one kind of screen to the other switches between the two. When DWE closes, everything is put back exactly as it was.

The shell also owns the Escape key. See [[Getting around]].

## Why it's there

Dazia chose a full-screen mode over SillyTavern (10 Dec 2026). DES was panels laid over SillyTavern's chat, competing with it for room, which was worst on a phone.

Hiding SillyTavern's screen properly, not just covering it, matters for speed: a long chat underneath would otherwise still be laid out and drawn on every change, behind a screen nobody can see.

The second way came with Dazia's ask of 12 Dec 2026 to hide SillyTavern's chat entirely, keeping its top bar, because the model connection, the presets and the extensions panels still live there. See [[How chats open]].

## How it works

- Each thing on the page that DWE hides is marked, so closing can restore exactly those and nothing else.
- SillyTavern's notices and the D button are kept by name. Popups are kept because SillyTavern shows them in the browser's top layer.
- DWE's own screen is placed just before the D button on the page, so the Tab key reaches the screen first.
- Escape asks the screen that is up first; only if that screen has nothing to undo does it lead away: back to the chat in Doom Scroll, or to SillyTavern's screen when no chat is open. In Doom Scroll itself Escape never leads away.
- Escape is left to SillyTavern while one of its popups is open, and in Doom Scroll also while one of its drawers is open.
- Under the bar, DWE sits just below SillyTavern's own drawers and menus in the page's layers and above its chat. Its top edge is kept clear by the height SillyTavern gives its bar.

## Rules to keep

- The D button is kept by its id when SillyTavern is hidden.
- Escape inside a form is the form's, never a lost draft.
- For Doom Scroll, hide SillyTavern's chat area and nothing else. Its bar and drawers are how the model is connected and set up.
- Doom Scroll and the D button stay under SillyTavern's drawers, menus and popups. Something SillyTavern opened on purpose is never covered.

## Where it lives

`src/shell.js` (`cover('all')` and `cover('chat')`). Its layering, the rules for standing under the bar (`body.dwe-under`) and the fade-in are in `style.css`; the chapter view's drawer under the bar is in `chapter.css`. `src/app.js` picks the way for each screen as it draws it.

## Related

- [[How it sits inside SillyTavern]]
- [[How chats open]]
- [[D button]]
