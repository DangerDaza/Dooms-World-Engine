---
tags:
  - dwe/screen
status: on main
since: PR 20
updated: 2026-12-12
---
# How chats open

A choice in [[Settings]]: when SillyTavern opens a chat, does it come up on SillyTavern's own chat screen, or straight in [[Cast Chat]] with that screen hidden.

![[settings-desktop.webp]]

## What it does

**Settings > How chats open** has three choices:

| Choice | What comes up when SillyTavern opens a chat |
| --- | --- |
| **On SillyTavern's screen** | SillyTavern's own chat screen, always. Cast Chat only when you ask for it with a button. |
| **Chapters in Cast Chat** | A chapter comes up in Cast Chat. Any other chat stays on SillyTavern's screen. This is what it starts on. |
| **Every chat in Cast Chat** | Chapters, and ordinary SillyTavern chats too. See [[Ordinary chats in Cast Chat]]. |

The choice is used from the next chat that is opened.

**The way back is always there.**

- **✕** in Cast Chat shows the same chat on SillyTavern's own screen. It stays there until another chat is opened.
- The [[D button]] brings Cast Chat back: **Open Dooms World Engine** for a chapter, **Show this chat in Cast Chat** for an ordinary chat.

**When the page loads.** Whether a chat is there to come up at the start is SillyTavern's own setting, **Auto-load Last Chat** (in its User Settings). With it on, the last chat is opened by SillyTavern as the page loads, and comes up as chosen here. With it off, SillyTavern starts on its welcome screen and nothing comes up until a chat is opened.

## Why it's there

Asked for by Dazia on 12 Dec 2026: a setting so chats can open in the Cast Chat view by default, with the normal chat view hidden, instead of only through the button. As an option, with choices along these lines: off (button only), DWE chapters only, or every chat.

Before it, a chapter opened from DWE's own screens came up in Cast Chat, but a chapter picked in SillyTavern (its recent chats, or after a reload) came up on SillyTavern's screen, and Cast Chat was one more tap away every time.

## How it works

- A chat comes up by itself at **one moment only**: when SillyTavern has opened a chat that is not the one it had open before, and DWE is down.
- So ✕ leaves SillyTavern's screen up, a chat that SillyTavern reads again (after an edit, a reload of the chat) never brings Cast Chat back over it, and a chat opening underneath never takes you off a screen of DWE's.
- What comes up is only ever **shown**, never opened again from DWE's side. SillyTavern opens chats in steps: a pick in its recent chats opens that character's latest chat first, and the picked one after. Asking it for a chat in the middle of that would switch it back. So DWE waits and shows whichever chat SillyTavern ends on.
- A chat coming up counts as a journey like any button press, so a slower screen that was on its way gives way to it. See [[Getting around]].
- A chapter opened from DWE's screens is named to SillyTavern as the chat in use, on the [[Stage card]]. Without that, SillyTavern's Auto-load Last Chat would never bring a chapter back, because it only remembers a card that was tapped in its own list.

## Rules to keep

- Only at the moment a new chat opens, and only while DWE is down. Nothing else may bring Cast Chat up by itself, or ✕ stops meaning anything.
- Never open a chat from this path. Only show what SillyTavern has open.
- A chat that carries a chapter's line but is not in play (a finished chapter's chat, or one whose world is gone) is left on SillyTavern's own screen. It is neither a chapter to play nor an ordinary chat.

## Waiting on Dazia

- **It starts on "Chapters in Cast Chat", not on off.** Claude's choice, said in the plan and not confirmed. Chapters already opened in Cast Chat from DWE's own screens, so this makes the other ways of opening one match.
- **It acts only at the moment a chat opens.** So changing the choice does nothing to the chat already on screen. Claude's choice, said in the plan and not confirmed.

## Known gaps

- Not tried in your own SillyTavern, on a real phone, through the tunnel, or with DES installed beside it. See [[Not tried for real yet]].

## Where it lives

`src/opensIn.js` (the choices, the rule, and the part that hears a chat open), `src/app.js` (`showOpenChat`, `showCurrent`), `src/settingsScreens.js` and `src/settings.js` (the section), `src/sillytavern.js` (`openChat` naming the stage card as in use), `index.js` (wiring).

## Related

- [[Ordinary chats in Cast Chat]]
- [[Settings]]
- [[Chapter view]]
- [[D button]]
- [[Settings keys]]
