---
tags:
  - dwe/screen
status: on main
since: PR 20
updated: 2026-12-12
---
# How chats open

A chat can come up in Cast Chat by itself, with SillyTavern's own chat screen hidden. And an ordinary SillyTavern chat, one that is not a chapter, can be shown in Cast Chat too.

![[ordinary-chat-desktop.webp]]

## What it does

**The choice.** In [[Settings]], under **How chats open**, pick one of three:

| Choice | What happens when SillyTavern opens a chat |
| --- | --- |
| **On SillyTavern's screen** | Every chat opens on SillyTavern's own chat screen, as before. Cast Chat is one tap away. |
| **Chapters in Cast Chat** | A chapter comes straight up in Cast Chat. Any other chat stays on SillyTavern's screen. DWE starts on this one. |
| **Every chat in Cast Chat** | Ordinary SillyTavern chats come up in Cast Chat too. |

The choice is used from the next chat that is opened.

**An ordinary chat in Cast Chat.** A chat with one character, or a group, is shown as it is and can be written in from there: send, stop, regenerate, swipe, continue, edit, delete.

- **It stays an ordinary chat.** Nothing of DWE's is added to what is sent to the model. Your name is not swapped. Nothing is written into the chat's file. No world is touched.
- Unmarked text goes under the name SillyTavern keeps on the message, not under "Narrator".
- Lines marked with a speaker's name or a colour, the way DES has the model write them, are shown as their speakers when the [[Workshop]] knows them.
- The ⋯ options offer the two looks (rows or cards) and **Make this chat a chapter**.
- It has no world, so its header has no breadcrumb. The ‹ at the left leads to Worlds.

**By hand, on any setting.** While SillyTavern has an ordinary chat open, the [[D button]]'s menu has a line **Show this chat in Cast Chat**.

**The way back, always.** ✕ shows the same chat on SillyTavern's own screen, and it stays there until another chat is opened. Nothing brings Cast Chat back over it by itself.

## Why it's there

Dazia asked on 12 Dec 2026 for chats to open in Cast Chat by default.

Until then a chapter opened from DWE's own screens came up in Cast Chat, but a chat opened any other way (SillyTavern's recent chats, a reload of the page) came up on SillyTavern's screen, and you had to press a button every time. Cast Chat is the screen DWE is for, so it should be what you see.

Ordinary chats are included because play does not only happen in chapters. A chat that began in SillyTavern or in DES reads better in Cast Chat than as a wall of text, without having to be made a chapter first.

## How it works

- **One moment only.** A chat comes up by itself when SillyTavern has just opened a chat that is not the one it had open before, and DWE is not up. That one rule gives three things at once: ✕ really leaves you on SillyTavern's screen; a chat SillyTavern merely reads again never pulls Cast Chat back over it; and a chat opening underneath never takes you off a DWE screen you are on.
- **Shown, never opened.** What comes up is only shown. DWE does not ask SillyTavern to open it again, because SillyTavern opens chats in steps (picking one from its recent chats first opens that card's latest chat, then the one picked), and asking in the middle would switch it back.
- **After a reload.** Whether a chat is there to come up when the page loads is SillyTavern's own "Auto-load Last Chat" setting. So that a chapter counts as the last chat, opening one from DWE's screens tells SillyTavern the stage card is the one in use.
- An ordinary chat is drawn by the same [[Chapter view]] that draws a chapter, from SillyTavern's own messages, with no copy. It is given a stand-in for "the chapter in play" that carries no world, no players and no prompts.
- A chat coming up counts as a journey between screens, so the last button pressed still wins. See [[Getting around]].

## Rules to keep

- A chat comes up by itself at that one moment and no other.
- What comes up is shown, never opened from DWE's side.
- **An ordinary chat stays ordinary.** No prompt of DWE's, no name swap, no line in the chat's file, no world touched, none of the chapter's tools. To get any of those, make it a chapter. See [[Make this chat a chapter]].
- A chat that carries a chapter's line but is not in play (a finished chapter's chat, or one whose world is gone) is neither a chapter nor ordinary. It is left on SillyTavern's own screen.

## Waiting on Dazia

- It starts on **Chapters in Cast Chat**, not off and not on every chat.
- It acts only at the moment a chat opens, so changing the choice applies from the next chat opened.

## Known gaps

- Pictures attached to messages, and whatever other extensions draw into SillyTavern's chat, are not shown in Cast Chat.
- DES tracker blocks in an ordinary chat's text show as they were written.
- Not tried in your own SillyTavern, on a real phone, through a tunnel, or with DES running beside it. The group chat test has one member. See [[Not tried for real yet]].

## Where it lives

`src/opensIn.js` (the choice, and the rule for when a chat comes up), `src/plainChat.js` (what counts as an ordinary chat, and what the chapter view is given for one), `src/app.js` (shows the chat), `src/chapterView.js` and `src/chapterScreens.js` (draw it), `src/settingsScreens.js` (the section), `src/dButton.js` (the menu line), `index.js` (told when SillyTavern opens a chat).

## Related

- [[Chapter view]]
- [[Cast Chat]]
- [[Settings]]
- [[D button]]
- [[Make this chat a chapter]]
