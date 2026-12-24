---
tags:
  - dwe/screen
status: on main
since: PR 20
changed: PR 42
updated: 2026-12-14
---
# How chats open

Every chat opens in [[Doom Scroll]]. SillyTavern's own chat area stays hidden behind it, SillyTavern's top bar stays in use above it, and the last chat you used opens by itself when the page loads.

![[how-chats-open-desktop.webp]]

## What it does

**Every chat comes up in Doom Scroll.** A chapter, or an ordinary SillyTavern chat as it is (see [[Ordinary chats in Doom Scroll]]). There is no setting for it any more: DWE does the messaging, so SillyTavern's chat screen is not the one you look at.

**Only SillyTavern's chat area is hidden.** Doom Scroll stands exactly where that area was, under SillyTavern's top bar.

- The top bar keeps working: the model connection, presets, formatting, SillyTavern's own lorebooks, its user settings, backgrounds, extensions, personas and the character list all open from it as they always did, **over** Doom Scroll.
- A press on Doom Scroll shuts an open drawer, the way a press on SillyTavern's chat would.
- A side panel you have pinned open keeps its room: Doom Scroll moves over beside it.
- SillyTavern's popups and notices show on top, as before.

**DWE's other screens still take the whole page.** Worlds, the Workshop, Lorebooks, Settings and the prompt viewer cover SillyTavern's bar too. Their **✕**, and Escape, lead **back to the chat** in Doom Scroll. With no chat open they lead to SillyTavern's screen, which is where the next chat is picked.

**Doom Scroll has no ✕ of its own.** There is nothing behind it to go back to.

**SillyTavern's own chat screen is still there when you ask for it,** for when something looks wrong in Doom Scroll:

- the last line of the [[D button]]'s menu, **Show SillyTavern's own screen**;
- the same button in [[Settings]], under Doom Scroll, in **SillyTavern's own chat screen** (for when the D button is switched off).

It then stays up, whatever chat you open, until you open DWE again (the D button's **Show this chat in Doom Scroll** or **Open Dooms World Engine**, the **Chapter** button over SillyTavern's chat) or load the page again.

![[own-screen-menu.webp]]

**When the page loads, the last chat you used opens by itself** and comes up in Doom Scroll.

| The last chat you used was | What opens at the start |
| --- | --- |
| A chapter that is still open | That chapter, in Doom Scroll, with its players' names. |
| A chapter that was finished since, or deleted | Nothing. SillyTavern starts on its welcome screen. |
| An ordinary chat with a character | That character's latest chat, in Doom Scroll. |
| A group chat | That group's latest chat, in Doom Scroll. |
| A chat whose character or group was deleted | Nothing. |

- This does not need SillyTavern's **Auto-load Last Chat**. With that switched on in SillyTavern, SillyTavern opens its last chat itself and Doom Scroll comes up over it; DWE opens nothing a second time.
- Which chat was last is kept with DWE's settings, which SillyTavern keeps on its server. So it follows you from the desk to the phone.
- Every chat that can be shown counts as "used" the moment it opens, also one opened while SillyTavern's own screen was asked for.

![[how-chats-open-phone.webp]]

## Why it's there

Dazia, 12 Dec 2026: "If we are taking full control of messaging then we should just hide ST's chat entirely right? And when loading in it should load into the last chat they used in DWE".

Their assistant put it back to them as: hide only the chat area and keep the top bar, because the model connection, the presets and the extensions panels still live in SillyTavern; a line in the D menu to show SillyTavern's screen, for when something breaks; no more need for SillyTavern's "Auto-load Last Chat"; and "How chats open" replaced by always using Doom Scroll. Dazia: "Send it".

It replaces the three-way choice this page used to describe (SillyTavern's screen, chapters only, every chat), which was built earlier the same day (PR 20).

The top bar shows above Doom Scroll only, and DWE's other screens still cover the whole page. That was built first as Claude's pick and then put to Dazia on a card; on 13 Dec 2026 Dazia chose "Only above Doom Scroll".

## How it works

- The [[Full-screen shell]] hides SillyTavern in one of two ways. For Doom Scroll it hides only SillyTavern's chat area and stands DWE under the top bar, below SillyTavern's drawers and menus in the page's layers. For every other screen it hides everything, as before.
- **When a chat comes up.** Whenever SillyTavern has opened a chat that Doom Scroll can show, DWE is down, and SillyTavern's own screen was not asked for. A chat that SillyTavern reads again counts too, so nothing leaves you on SillyTavern's screen by accident.
- **Asking for SillyTavern's own screen** sets a flag that stops chats coming up. Opening DWE again by any way clears it. It is not saved, so a reload clears it too.
- What comes up is only ever **shown**, never opened again from DWE's side. SillyTavern opens chats in steps: a pick in its recent chats opens that character's latest chat first, and the picked one after. Asking it for a chat in the middle of that would switch it back. So DWE waits and shows whichever chat SillyTavern ends on.
- **The start is the one exception:** once SillyTavern says it has finished starting, DWE asks it for the last chat. A chapter is entered the way **Continue** enters it. An ordinary chat is opened by picking its character or group, as a tap in SillyTavern's list would. While that is going on nothing is raised; Doom Scroll comes up once, when SillyTavern has ended on a chat.
- A chat coming up counts as a journey like any button press, so a slower screen that was on its way gives way to it. See [[Getting around]].
- A chapter opened from DWE's screens is still named to SillyTavern as the chat in use, on the [[Stage card]], so SillyTavern's own Auto-load Last Chat brings a chapter back for someone who keeps that switched on.

## Rules to keep

- **In Doom Scroll, hide SillyTavern's chat area and nothing else.** The top bar, its drawers, the wand menu and popups are how the model is connected and set up. Doom Scroll and the D button stay below them in the page's layers.
- **"Show SillyTavern's own screen" must always be in reach:** the last line of the D button's menu whenever DWE is up, and the button in Settings. It is the way out when Doom Scroll itself is what broke.
- **Never open a chat from the path that hears a chat open.** Only show what SillyTavern has open. The start is the only place this part opens one, and it does so once.
- **Where SillyTavern's own Auto-load Last Chat will open a chat, leave the opening to it.** Two openers at the start would fight.
- A chat that carries a chapter's line but is not in play (a finished chapter's chat, or one whose world is gone) is left on SillyTavern's own screen. It is neither a chapter to play nor an ordinary chat.
- A finished chapter is never opened at the start. It is only ever read from its file. See [[Finished chapters]].

## Waiting on Dazia

- **Doom Scroll runs the full width of the screen under the bar,** wider than SillyTavern's own chat column, and the strip either side of the bar is DWE's colour. Claude's choice.
- **SillyTavern's own screen stays up until DWE is opened again or the page is loaded again.** Claude's choice. The other way would be for it to last only until the next chat opens.
- **✕ and Escape on DWE's other screens lead back to the chat,** not to SillyTavern's screen. Claude's choice, since that screen is no longer where chats are read.
- **An ordinary chat is brought back as its character's latest chat,** the one SillyTavern itself opens for that character. Normally that is the one you last used.
- **A finished chapter, or a deleted character, opens nothing and says nothing** at the start. Claude's choice.

## Known gaps

- **Other extensions' floating buttons and panels are no longer hidden while Doom Scroll is up,** because only SillyTavern's chat area is. DES's own D, for one, would show over Doom Scroll if DES is installed beside DWE.
- SillyTavern's "MovingUI" (panels dragged to other places) was not tried with Doom Scroll under them.
- Not tried in your own SillyTavern, on a real phone, through the tunnel, or with DES installed beside it. See [[Not tried for real yet]].

## Where it lives

`src/opensIn.js` (the rule for when a chat comes up, remembering the last chat, asking for SillyTavern's own screen, and the start), `src/shell.js` (the two ways of hiding SillyTavern), `style.css` and `chapter.css` (Doom Scroll under the bar: the rules on `body.dwe-under`), `src/app.js` (`showOpenChat`, `showCurrent`, `leave`), `src/dButton.js` (the menu's last line), `src/settingsScreens.js` and `src/settings.js` (the section), `src/sillytavern.js` (`onReady`, `autoLoads`, `openCard`, `openGroup`, and `openChat` naming the stage card as in use), `index.js` (wiring).

## Related

- [[Ordinary chats in Doom Scroll]]
- [[Full-screen shell]]
- [[Settings]]
- [[Chapter view]]
- [[D button]]
- [[Settings keys]]
