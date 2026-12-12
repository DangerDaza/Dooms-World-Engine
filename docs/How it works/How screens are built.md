---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
changed: PR 14
updated: 2026-12-12
---
# How screens are built

The pattern every DWE screen follows.

## What it does

A screen is made of two halves that never mix:

1. **A screens file** that turns data into the screen's markup, as text. It is given which screen is up and the data, and hands back a string. It touches nothing.
2. **A controller** that knows what each button does: it changes the data, saves it, and asks for a redraw.

Buttons say what they are for with a label in the markup (an action name, and the id of the item they act on). Forms are read as a whole when submitted. One listener at the top of the app hears every click and hands it to the controller it belongs to.

A handful of files are allowed to touch the page directly, each for one screen whose parts must stay put between redraws:

| File | Why it touches the page |
| --- | --- |
| `src/chapterView.js` | The chat is updated block by block while a reply streams. |
| `src/worldsView.js` | The row of spheres must not jump or restart. |
| `src/lorePage.js` | A redraw while typing would drop a phone's keyboard. |
| `src/dButton.js` | The D button is dragged, and sits outside the app. |
| `src/shell.js` | Hides and shows SillyTavern. |

## Why it's there

DES's screens were built, wired and changed in the same enormous files. Nothing could be tested without a browser, and one change could break a screen somewhere else.

Here:

- A screens file can be tested in a fraction of a second: give it data, check the text.
- Because every piece of text that reaches the page is escaped in one place, nothing typed by a person or written by a model can become markup.
- A new section adds its own two files. The shared files only gain an address and one line that hands clicks to the new controller. That keeps files small and lets many threads build at once without colliding. See [[How the work is done]].

## How it works

- `src/app.js` holds which screen is up (the [[Routes|route]]) and a small bag of screen state (which form is open, which delete is being confirmed, an error to show).
- `src/screens.js` picks the right screens file for the route.
- A redraw replaces the screen's markup and puts the scroll position back. Panels that scroll on their own are marked so they are put back too.
- Controllers get a small "host" from the app: read the data, change it, redraw, go somewhere. They do not get the whole app.
- **The last button pressed wins.** The app counts each journey between screens. Anything that waits (for a world's file, the character library, a chat SillyTavern is opening) checks afterwards that its journey is still the latest one before it changes the screen. A slow screen can never land on top of a button pressed after it.

## Rules to keep

- Screens never touch the page or the store.
- A new section gets its own screens file and its own controller.
- Text shown to you is plain, and says what happened and what to do next.
- Deleting always asks first.
- Every list's "open this" button carries the class `dwe-item-open`, so tests open an item the same way on any screen.
- Anything new that waits and then lands on a screen checks its journey number first (`trip` in `src/app.js`).
- Every screen below Worlds offers a way up on the screen itself. See [[Getting around]].

## Where it lives

`src/app.js`, `src/screens.js`, `src/html.js` (escaping), `src/words.js` (shared wording such as "3 days ago"), and each section's pair, for example `src/campaignScreens.js` with `src/campaignActions.js`.

## Related

- [[Routes]]
- [[File map]]
- [[Ground rules]]
