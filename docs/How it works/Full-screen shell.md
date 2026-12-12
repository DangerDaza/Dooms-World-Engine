---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
updated: 2026-12-12
---
# Full-screen shell

How DWE takes over the whole page, and gives it back.

## What it does

When DWE opens:

- SillyTavern's own screen is hidden. Hidden completely, so the browser does not lay it out or draw it, and the Tab key and screen readers skip it.
- DWE's screen takes its place.
- Things SillyTavern adds to the page while DWE is open, such as its popups and its notices, are left alone and show on top.
- The [[D button]] stays.

When DWE closes, everything is put back exactly as it was.

The shell also owns the Escape key. See [[Getting around]].

## Why it's there

Dazia chose a full-screen mode over SillyTavern (10 Dec 2026). DES was panels laid over SillyTavern's chat, competing with it for room, which was worst on a phone.

Hiding SillyTavern's screen properly, not just covering it, matters for speed: a long chat underneath would otherwise still be laid out and drawn on every change, behind a screen nobody can see.

## How it works

- Each thing on the page that DWE hides is marked, so closing can restore exactly those and nothing else.
- SillyTavern's notices and the D button are kept by name. Popups are kept because SillyTavern shows them in the browser's top layer.
- DWE's own screen is placed just before the D button on the page, so the Tab key reaches the screen first.
- Escape asks the screen that is up first; only if that screen has nothing to undo does the shell close.

## Rules to keep

- The D button is kept by its id when SillyTavern is hidden.
- Escape inside a form is the form's, never a lost draft.

## Where it lives

`src/shell.js`. Its layering and the fade-in are in `style.css`.

## Related

- [[How it sits inside SillyTavern]]
- [[D button]]
