---
tags:
  - dwe/screen
status: on main
since: PR 52, changed in PR 69
updated: 2026-12-22
---
# Back button

On a phone, the Back button stays inside SillyTavern. It closes whatever is open, or takes you back to the chat you are playing, in Doom Scroll. In the chat it does nothing more, unless you set it to ask once and then leave.

## What it does

Press Back on an Android phone and DWE does the first of these that fits:

1. **Something is open: Back closes it.** The D button's menu. One of SillyTavern's popups, or one of its drawers (the connection, the presets, the extensions), unless it is pinned open. In a chapter: the Cast View or the Atlas brought in by a swipe, a card's sheet, the drawer of Items, Quests or Memory, the dice picker, a message being edited, a question such as "Delete this message?", and the chapter's ⋯ options. On the other screens: a form being filled in, or a question being asked.
2. **A chat is open: Back takes you to it**, in Doom Scroll (DWE's own chat, not SillyTavern's screen), from any other screen of DWE's: Worlds, a story, the Workshop, a section of Settings, the prompt viewer. From SillyTavern's own screen too, once its drawer or popup is closed. A finished chapter being read goes back to the chat in play, or to its story when none is.
3. **In the chat, with nothing left to close: what you chose.** It starts on **Do nothing**: you stay in the chat. Set to **Warn, then leave**, a small notice says "Press Back again to leave SillyTavern.", and one more Back leaves. Tap the screen instead and you stay.
4. **No chat open: Back goes up one screen**, the same way the crumbs at the top do. A story goes to its campaign, a campaign to its world, a world to Worlds. A character goes to the Characters list, a lorebook's entry to its book and a book to the Lorebooks tab. A section of Settings goes to the list of sections. The other top tabs (Characters, Lorebooks, Settings) go to Worlds. On Worlds it asks first, as above, and the next Back leaves.

A reply being written is never stopped by Back. Back while typing first puts the phone's keyboard away, as the phone always does.

[[Settings]], under Phone and controls, has a switch for it: **Back button**. It is on to start with. Switched off, Back leaves SillyTavern as the browser does by itself. Under the switch, **In the chat** picks between **Do nothing** (the start) and **Warn, then leave**.

A computer with a mouse is left alone: its Back button and its mouse's back button work as they always did.

## Why it's there

SillyTavern is one page that never adds a step to the browser's history. So on Android, Back has nothing to go back to inside it, and leaves the site: the tab goes back to where it was before, or the browser closes. One press too many and the whole session is gone.

Dazia asked on 18 Dec 2026 whether SillyTavern could be stopped from closing on Back. It has no setting for it. Offered that DWE catch Back itself (close whatever is open, otherwise go up one level, and at the top ask before leaving), Dazia said "Yes".

> [!quote] Dazia, 18 Dec 2026
> "It's there a way to stop silly tavern from closing when you hit the back button on Android?"

At first Back climbed up the screens to Worlds. On 22 Dec 2026 Dazia asked for it to lead to the chat instead, and for the choice of what it does there.

> [!quote] Dazia, 22 Dec 2026
> "the back button fix that we made that goes back to the worlds we actually need that to go back to the main chat", "Like our chat not st chat"; asked whether Back in the chat should do nothing or warn and then leave: "I would make both and make it an option", "But default to do nothing".

## How it works

- **A few steps of DWE's own wait on the browser's history,** all on the same address, so nothing visible changes. Each Back lands on one of them, and DWE hears it and does what is listed above instead.
- **They are only ever added right after a tap or a key press.** Chrome lets a page add steps to its history only when the person has just touched the page. Steps added any other way are skipped by the Back button, and the whole page's steps with them, so a page that tried would lose Back altogether. One tap adds all eight at once, which is how several Backs in a row each do something.
- **The first Back after SillyTavern loads still leaves,** if the page was not touched at all before it. Nothing a page can do changes that.
- **Doing nothing in the chat** uses up one of those steps each time. After eight Backs in a row without touching the screen there are none left, and the next one leaves: the browser allows nothing else.
- **At the top,** after the notice, DWE quietly walks back over its own steps, so the next Back is the browser's own and leaves. A tap meanwhile puts the steps back.
- **What closes first** is asked in turn: the D button's menu, then SillyTavern's popup or drawer, then the screen that is up. In a chapter, the chapter view closes its own things in the same order as Escape does, but Back never stops a reply.
- **Only on a touch screen** (one whose main pointer is a finger). A laptop with a touch screen still has a mouse first, and keeps the browser's own Back.

## Rules to keep

- **Never add a step to the history except inside a tap or a key press.** Adding one at the start, on a timer, or on hearing a Back would make Chrome skip every step of the page, and Back would leave at once.
- **Back never stops a reply and never throws away something whole.** It closes and goes up; nothing else.
- **The open chat comes first.** With a chat open, every screen's Back leads to it. With none, a new screen goes up the way its crumbs do: its line goes in `upOf` in `src/phoneBack.js`.
- **A new thing that opens over a screen** closes with Back if it closes with Escape: a chapter tool's `escape()` is what Back asks too.
- **SillyTavern's own popups are only cancelled,** the way Escape cancels them. Nothing in one is ever pressed.

## Waiting on Dazia

- **The notice** in place of a "Leave? Yes / No" question, when set to Warn, then leave. A second Back to leave is how many phone apps do it; it was Claude's choice.
- **Every screen goes straight to the chat**, not a step at a time towards it (a Settings section goes to the chat, not to the list).
- **On SillyTavern's own screen** Back closes its drawer or popup, then brings Doom Scroll back up.
- **With no chat open,** Back still climbs to Worlds and asks there, as before.
- **On a touch screen only,** and on from the start.
- **Eight Backs in a row** stay in the app without a tap between them.

## Known gaps

- **Not tried on a real phone.** It was tested in a phone-sized browser pressing the browser's own Back, not on Android itself or through the tunnel. See [[Not tried for real yet]].
- **The first Back after the page loads, before any tap, still leaves.** That is the browser's rule.
- **An iPhone has no Back button.** Its edge swipe back is the browser's own and goes through the same steps, so it should behave the same, but that was not tried.

## Where it lives

`src/phoneBack.js` (where Back goes up to from each screen, the steps on the history, and SillyTavern's popups and drawers), `src/app.js` (`back`: what is open on a screen of DWE's, and going up), `src/chapterView.js` (`back`: what is open in a chapter), `src/dButton.js` (`back`: the menu), `src/gestures.js` (the switch and the In the chat choice, `inChat`, with the gestures'), `src/gestureScreens.js` (its section in Settings), `index.js` (wires them together, in that order, and `backToChat`: Doom Scroll over SillyTavern's own screen, and staying in the chat).

## Related

- [[Phone gestures]]
- [[Getting around]]
- [[D button]]
- [[Settings]]
