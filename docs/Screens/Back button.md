---
tags:
  - dwe/screen
status: on main
since: PR 51
updated: 2026-12-18
---
# Back button

On a phone, the Back button stays inside SillyTavern. It closes whatever is open, or goes up one screen. At the top it asks before it lets you leave.

## What it does

Press Back on an Android phone and DWE does the first of these that fits:

1. **Something is open: Back closes it.** The D button's menu. One of SillyTavern's popups, or one of its drawers (the connection, the presets, the extensions), unless it is pinned open. In a chapter: the Cast View or the Atlas brought in by a swipe, a card's sheet, the drawer of Items, Quests or Memory, the dice picker, a message being edited, a question such as "Delete this message?", and the chapter's ⋯ options. On the other screens: a form being filled in, or a question being asked.
2. **Nothing is open: Back goes up one screen**, the same way the crumbs at the top do. A chapter goes to its story, a story to its campaign, a campaign to its world, a world to Worlds. A character goes to the Characters list, a lorebook's entry to its book and a book to the Lorebooks tab. A section of Settings goes to the list of sections. The prompt viewer goes back to the chat. The other top tabs (Characters, Lorebooks, Settings) go to Worlds.
3. **On Worlds, or on SillyTavern's own screen: it asks first.** A small notice says "Press Back again to leave SillyTavern." Press Back once more and the phone leaves, as it always did. Tap the screen instead and you stay, and Back works as above again.

A reply being written is never stopped by Back. Back while typing first puts the phone's keyboard away, as the phone always does.

[[Settings]], under Phone and controls, has a switch for it: **Back button**. It is on to start with. Switched off, Back leaves SillyTavern as the browser does by itself.

A computer with a mouse is left alone: its Back button and its mouse's back button work as they always did.

## Why it's there

SillyTavern is one page that never adds a step to the browser's history. So on Android, Back has nothing to go back to inside it, and leaves the site: the tab goes back to where it was before, or the browser closes. One press too many and the whole session is gone.

Dazia asked on 18 Dec 2026 whether SillyTavern could be stopped from closing on Back. It has no setting for it. Offered that DWE catch Back itself (close whatever is open, otherwise go up one level, and at the top ask before leaving), Dazia said "Yes".

> [!quote] Dazia, 18 Dec 2026
> "It's there a way to stop silly tavern from closing when you hit the back button on Android?"

## How it works

- **A few steps of DWE's own wait on the browser's history,** all on the same address, so nothing visible changes. Each Back lands on one of them, and DWE hears it and does what is listed above instead.
- **They are only ever added right after a tap or a key press.** Chrome lets a page add steps to its history only when the person has just touched the page. Steps added any other way are skipped by the Back button, and the whole page's steps with them, so a page that tried would lose Back altogether. One tap adds all eight at once, which is how several Backs in a row each go up a screen.
- **The first Back after SillyTavern loads still leaves,** if the page was not touched at all before it. Nothing a page can do changes that.
- **At the top,** after the notice, DWE quietly walks back over its own steps, so the next Back is the browser's own and leaves. A tap meanwhile puts the steps back.
- **What closes first** is asked in turn: the D button's menu, then SillyTavern's popup or drawer, then the screen that is up. In a chapter, the chapter view closes its own things in the same order as Escape does, but Back never stops a reply.
- **Only on a touch screen** (one whose main pointer is a finger). A laptop with a touch screen still has a mouse first, and keeps the browser's own Back.

## Rules to keep

- **Never add a step to the history except inside a tap or a key press.** Adding one at the start, on a timer, or on hearing a Back would make Chrome skip every step of the page, and Back would leave at once.
- **Back never stops a reply and never throws away something whole.** It closes and goes up; nothing else.
- **A new screen goes up the way its crumbs do.** Its line goes in `upOf` in `src/phoneBack.js`.
- **A new thing that opens over a screen** closes with Back if it closes with Escape: a chapter tool's `escape()` is what Back asks too.
- **SillyTavern's own popups are only cancelled,** the way Escape cancels them. Nothing in one is ever pressed.

## Waiting on Dazia

- **The notice at the top** in place of a "Leave? Yes / No" question. A second Back to leave is how many phone apps do it; it was Claude's choice.
- **Back goes up from the top tabs to Worlds** (Characters, Lorebooks, Settings), since Worlds is the top.
- **An ordinary chat in Cast Chat goes up to Worlds,** where its ‹ leads.
- **On SillyTavern's own screen** Back closes its drawer or popup, and otherwise asks before leaving. It does not bring DWE back up.
- **On a touch screen only,** and on from the start.
- **Eight Backs in a row** stay in the app without a tap between them.

## Known gaps

- **Not tried on a real phone.** It was tested in a phone-sized browser pressing the browser's own Back, not on Android itself or through the tunnel. See [[Not tried for real yet]].
- **The first Back after the page loads, before any tap, still leaves.** That is the browser's rule.
- **An iPhone has no Back button.** Its edge swipe back is the browser's own and goes through the same steps, so it should behave the same, but that was not tried.

## Where it lives

`src/phoneBack.js` (where Back goes up to from each screen, the steps on the history, and SillyTavern's popups and drawers), `src/app.js` (`back`: what is open on a screen of DWE's, and going up), `src/chapterView.js` (`back`: what is open in a chapter), `src/dButton.js` (`back`: the menu), `src/gestures.js` (the switch, with the gestures'), `src/gestureScreens.js` (its section in Settings), `index.js` (wires them together, in that order).

## Related

- [[Phone gestures]]
- [[Getting around]]
- [[D button]]
- [[Settings]]
