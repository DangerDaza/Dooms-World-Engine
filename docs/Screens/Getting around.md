---
tags:
  - dwe/screen
status: on main
since: PR 1
changed: PR 20
updated: 2026-12-12
---
# Getting around

How you move between DWE's screens: the top bar, the tabs, the breadcrumb, and the keys.

## What it does

**Opening DWE.** Tap the [[D button]] at the edge of the screen, or pick **Dooms World Engine** in SillyTavern's Extensions menu (the magic wand). DWE covers the whole page.

**The top bar.** On every screen except the chapter view:

- At the left, a small world and the name **Dooms World Engine**, with the **Alpha** tag. Pressing it goes to the Worlds screen from anywhere.
- On the four top screens, the **tabs**: Worlds, Characters, Lorebooks, Settings.
- On deeper screens, a **breadcrumb** in their place: Worlds › the world › the campaign › the story. Each part is a button that goes there; the last part is where you are and can't be pressed.
- At the right, **✕**: back to SillyTavern. Escape does the same.

On a wide screen the top bar stays in place while the screen scrolls. On a phone the name is hidden when a breadcrumb follows, to leave room for it.

**The chapter view** has its own slimmer header: a back arrow to the story, the chapter's title, the breadcrumb, the ⋯ options and ✕. Its breadcrumb starts at **Worlds** on a screen 700 pixels wide or more; a phone keeps that room for the names and uses the D button's **Worlds** line. See [[Chapter view]].

**An ordinary chat in Cast Chat** has the same slim header, with the chat's name and no breadcrumb, since it belongs to no world. Its ‹ leads to Worlds. See [[How chats open]].

**To the top from anywhere.** The [[D button]]'s menu has a **Worlds** line on every screen but Worlds itself.

**The last button pressed wins.** If a screen is slow to arrive (a chat SillyTavern is still opening, a world's file still loading) and you press something else meanwhile, the slow screen never lands on top of the one you asked for last.

**The Escape key** always undoes the nearest thing first:

1. If a SillyTavern popup is up, Escape is for it.
2. In a form, Escape cancels the form.
3. In the chapter view, and in an ordinary chat shown in Cast Chat, Escape closes an edit, a question or the options, or stops a reply being written. While you are typing in the message box it never closes the app.
4. Otherwise it closes DWE and shows SillyTavern.

**A chat coming up by itself.** When SillyTavern opens a chat and DWE is not up, the chat can come up in Cast Chat with no button pressed: chapters only, every chat, or none, as chosen in [[Settings]]. ✕ then shows the same chat on SillyTavern's own screen, and it stays there until another chat is opened. A chat opening underneath never takes you off a DWE screen you are on. See [[How chats open]].

**Coming back.** DWE opens where you left it. Opening DWE never opens a chat in SillyTavern by itself: if the chapter you left is no longer SillyTavern's open chat, you land on its story. While a chapter's chat is open in SillyTavern's own screen, a small **Chapter** button there leads back to the chapter view.

[[Make this chat a chapter]] is a visit, not a place to come back to. Its Cancel returns to where it was opened from, and if DWE is closed while it is up, DWE opens next on the screen before it.

## Why it's there

DES was a set of panels laid over SillyTavern's chat. Dazia chose a full-screen app instead (10 Dec 2026), so it needs its own way of saying where you are and how to get back.

The Escape rules exist because a slip must never lose what you typed: Escape in a form is the form's, never a lost draft.

On 12 Dec 2026 Dazia asked for every button to be checked: "we need to verify that all buttons go to the correct places." That check (PR 14) added the Worlds line, the rule that the last press wins, a way out of every error screen, and a test that presses every breadcrumb, tab and Worlds line on 25 screens at desk and phone size.

## How it works

Every screen has an address called a route, such as "the story with this id". A button that goes somewhere carries the route it leads to. See [[Routes]] and [[How screens are built]]. Hiding and showing SillyTavern is the [[Full-screen shell]]'s job.

## Rules to keep

- Every screen below Worlds offers a way up on the screen itself: a breadcrumb part that can be pressed, a tab, or the name in the top bar.
- A breadcrumb of one part is a dead end on a phone, because the phone hides the name in the top bar beside a breadcrumb. An error or loading screen names where it is as a second part.
- Anything that waits and then lands on a screen checks it is still the latest press before it changes the screen.
- A new screen gets a line in the button test's list of screens. See [[Tests]].

## Waiting on Dazia

- The top bar itself (the brand mark and name as a button to Worlds, staying in place on desktop, hidden on phones when a breadcrumb follows) was Claude's design, not confirmed.
- Escape closes the whole app. It does not go up one level.
- The chapter view shows the Worlds part of its breadcrumb only at 700 pixels wide or more.
- A list of what every button does was given to Dazia on 12 Dec 2026 to test against. Not reviewed yet.

## Known gaps

- The button check ran in a test browser and a test SillyTavern. Not on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/screens.js` (top bar, tabs, breadcrumb), `src/app.js` (which screen is up), `src/shell.js` (Escape and closing), `index.js` (the Chapter button and the menu entry), `test/wayfinding.browser.test.mjs` (the button check).

## Related

- [[D button]]
- [[Routes]]
