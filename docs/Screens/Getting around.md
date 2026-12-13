---
tags:
  - dwe/screen
status: on main
since: PR 1
changed: PR 39
updated: 2026-12-13
---
# Getting around

How you move between DWE's screens: the top bar, the tabs (a bar along the bottom on a phone), the breadcrumb, and the keys.

## What it does

**Opening DWE.** Tap the [[D button]] at the edge of the screen, or pick **Dooms World Engine** in SillyTavern's Extensions menu (the magic wand). DWE covers the whole page, except in Cast Chat, which stands under SillyTavern's top bar. A chat opens in Cast Chat by itself. See [[How chats open]].

**The top bar.** On every screen except the chapter view:

- At the left, a small world and the name **Dooms World Engine**, with the **Alpha** tag. Pressing it goes to the Worlds screen from anywhere.
- On the four top screens, the **tabs**: Worlds, Characters, Lorebooks, Settings.
- On deeper screens, a **breadcrumb** in their place: Worlds › the world › the campaign › the story. Each part is a button that goes there; the last part is where you are and can't be pressed.
- At the right, **✕**: back to the chat, in Cast Chat. With no chat open, back to SillyTavern. Escape does the same.

The top bar stays in place while the screen scrolls, on a wide screen and on a phone. On a phone the name is hidden when a breadcrumb follows, to leave room for it.

**On a phone, the sections are along the bottom.** Worlds, Characters, Lorebooks and Settings are a bar on the bottom edge of the screen, each with its symbol, where a thumb reaches. The bar is there on every screen except the chapter view, the deeper ones too: on a world, a character or a lorebook's page, the section you are in is lit, and pressing it goes to that section's front screen. The last thing on a screen always ends above the bar, and the [[D button]]'s tab stops above it.

**The chapter view** has its own slimmer header, under SillyTavern's top bar: a back arrow to the story, the chapter's title, the breadcrumb, and the ⋯ options. It has no ✕: SillyTavern's own chat screen is the last line of the D button's menu. Its breadcrumb starts at **Worlds** on a screen 700 pixels wide or more; a phone keeps that room for the names and uses the D button's **Worlds** line. See [[Chapter view]].

**To the top from anywhere.** The [[D button]]'s menu has a **Worlds** line on every screen but Worlds itself.

**The last button pressed wins.** If a screen is slow to arrive (a chat SillyTavern is still opening, a world's file still loading) and you press something else meanwhile, the slow screen never lands on top of the one you asked for last.

**The Escape key** always undoes the nearest thing first:

1. If a SillyTavern popup is up, Escape is for it.
2. In a form, Escape cancels the form.
3. In the chapter view, Escape closes an edit, a question, the options or the drawer (a form in the drawer first), or stops a reply being written. It never leads away from Cast Chat. While one of SillyTavern's drawers is open over Cast Chat, Escape is SillyTavern's.
4. On any other screen it leads back to the chat in Cast Chat, or shows SillyTavern when no chat is open.

**Coming back.** DWE opens where you left it. Opening DWE never opens a chat in SillyTavern by itself: if the chapter you left is no longer SillyTavern's open chat, you land on its story. (The one time DWE opens a chat by itself is when the page loads: the last chat you used. See [[How chats open]].) While a chapter's chat is open in SillyTavern's own screen, a small **Chapter** button there leads back to the chapter view.

[[Make this chat a chapter]] is a visit, not a place to come back to. Its Cancel returns to where it was opened from, and if DWE is closed while it is up, DWE opens next on the screen before it.

## Why it's there

DES was a set of panels laid over SillyTavern's chat. Dazia chose a full-screen app instead (10 Dec 2026), so it needs its own way of saying where you are and how to get back.

The Escape rules exist because a slip must never lose what you typed: Escape in a form is the form's, never a lost draft.

The phone's bottom bar is part of the design Dazia asked for on 13 Dec 2026, "sleek and build for both Andriod and Windows": a phone is held in one hand, and tabs at the top of a tall screen are the furthest thing from the thumb. Asked how far the first pass of that design should go, Dazia chose the look and the phone's navigation. See [[Theme and accent]].

On 12 Dec 2026 Dazia asked for every button to be checked: "we need to verify that all buttons go to the correct places." That check (PR 14) added the Worlds line, the rule that the last press wins, a way out of every error screen, and a test that presses every breadcrumb, tab and Worlds line on 25 screens at desk and phone size.

## How it works

Every screen has an address called a route, such as "the story with this id". A button that goes somewhere carries the route it leads to. See [[Routes]] and [[How screens are built]]. Hiding and showing SillyTavern is the [[Full-screen shell]]'s job.

The tabs are drawn once, with their symbols. A wide screen shows them in the top bar as words; a phone shows the same tabs along the bottom with their symbols. A deeper screen, which has a breadcrumb in its top bar, is given the four sections again after everything else on it, and only a phone shows that second set. The four symbols were drawn for DWE, like every symbol in it (see [[Campaign symbols]]).

## Rules to keep

- Every screen below Worlds offers a way up on the screen itself: a breadcrumb part that can be pressed, a tab, or the name in the top bar. An ordinary chat in Cast Chat has no world to name, so its way up is the back arrow, which leads to Worlds.
- A breadcrumb of one part is a dead end on a phone, because the phone hides the name in the top bar beside a breadcrumb. An error or loading screen names where it is as a second part.
- Anything that waits and then lands on a screen checks it is still the latest press before it changes the screen.
- A new screen gets a line in the button test's list of screens. See [[Tests]].
- A new screen that belongs to a section is added to that section's list, so the phone's bar lights the right one.
- The chapter view has no bottom bar: the room is the chat's and the message box's.
- Anything that sticks to the bottom of a screen sits above the bar, by the room the app says the bar takes.

## Waiting on Dazia

- The top bar itself (the brand mark and name as a button to Worlds, staying in place on desktop, hidden on phones when a breadcrumb follows) was Claude's design, not confirmed.
- Escape closes the whole app. It does not go up one level.
- The phone's bar: its height (60 pixels), the four symbols, the lit pill behind the section that is up, and that a deeper screen keeps the breadcrumb in its top bar instead of a single back arrow.
- The top bar now stays in place on a phone as well. Before, it scrolled away there to leave a short screen its room.
- The chapter view shows the Worlds part of its breadcrumb only at 700 pixels wide or more.
- A list of what every button does was given to Dazia on 12 Dec 2026 to test against. Not reviewed yet.

## Known gaps

- The button check ran in a test browser and a test SillyTavern. Not on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/screens.js` (top bar, breadcrumb), `src/sectionTabs.js` (the four sections as tabs, their symbols, the phone's second set), `style.css` (where the tabs sit on each screen), `src/app.js` (which screen is up), `src/shell.js` (Escape and closing), `index.js` (the Chapter button and the menu entry), `test/wayfinding.browser.test.mjs` (the button check).

## Related

- [[D button]]
- [[Routes]]
- [[Theme and accent]]
