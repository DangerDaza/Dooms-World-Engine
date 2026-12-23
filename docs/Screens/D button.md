---
tags:
  - dwe/screen
status: on main
since: PR 7
changed: PR 72
updated: 2026-12-22
---
# D button

A small D at the edge of the screen, over SillyTavern's own screen and over DWE. It is the way in, from anywhere.

![[d-button-menu.webp]]

## What it does

Tap it and a short menu opens. What it offers depends on where you are:

| Line | When it shows | What it does |
| --- | --- | --- |
| **Open Dooms World Engine** | DWE is closed | Opens DWE where you left it. |
| **Worlds** | On every screen but Worlds itself, and beside "Open" when DWE was left anywhere else | Goes to the [[Worlds screen]], the top, from however deep you are. |
| **Show this chat in Doom Scroll** | You are on SillyTavern's own screen and it has a chat open that Doom Scroll can show: a chapter in play, or an ordinary chat | Shows that chat in Doom Scroll. See [[How chats open]] and [[Ordinary chats in Doom Scroll]]. |
| **Back to the chat** | You are on another screen of DWE's and SillyTavern has such a chat open | The same, from inside DWE. |
| **Make this chat a chapter** | SillyTavern has an ordinary chat open | Opens [[Make this chat a chapter]]. |
| **Back to the chapter** (or the story, campaign, world, character, lorebook, chat) | The button took you to the Workshop or Settings from inside DWE | Goes back to where you were. |
| **Workshop** | You are not in the Workshop | Opens the [[Workshop]] (the Characters screens). |
| **Settings** | You are not in Settings | Opens [[Settings]], at its list of sections. |
| **Prompt viewer** | A chapter is in play, and the viewer is not already up | Opens the [[Prompt viewer]]: what DWE added to the last prompt. |
| **Notifications** | Everywhere, but not on the log itself | Opens the [[Notification log]]: every pop-up SillyTavern has shown, newest at the top. |
| **Show SillyTavern's own screen** | DWE is open | Puts DWE away and shows SillyTavern's own chat screen, which then stays up whatever chat you open, until you open DWE again. For when something looks wrong in Doom Scroll. Always the last line. See [[How chats open]]. |

A reply being written carries on while you go to the Workshop or Settings and back.

**Three quick taps open the same menu, away from Doom Scroll.** On a phone or any touch screen, tap three times quickly on one spot, anywhere that is not a button, a link or a text box. The menu opens as if the D had been pressed. In Doom Scroll three taps instead slide everything but the chat away, the D button included, and three more bring it back. Three more taps put it away. It works while the D button is switched off too: the menu then comes up alone, where the button would be, and goes again when it closes. [[Settings]] has a switch for it. See [[Phone gestures]].

**Where it sits.** It starts on the right edge, a fifth of the way down. Drag it up or down, or across to the other edge, and it stays there on that device. Settings can also move it to the other edge without a drag, and switch it off.

**On a phone** (a screen 960 pixels wide or less) it is a slim tab on the very edge, not a round disc, so it covers the margin and not the words.

## Why it's there

> [!quote] Dazia, 11 Dec 2026
> "We need a way to access the settings for dwe whether that's the d button or something else."

Offered a gear and a D, a gear only, or a D only, Dazia chose **D button only**. And then, by voice: "I also need a way to get into the what is the new workshop." / "Yeah, I just need a way to open it." Hence the **Workshop** line.

Before it, DWE opened only from SillyTavern's wand menu, which is two taps away and easy to miss on a phone.

The **Worlds** line came a day later (PR 14):

> [!quote] Dazia, 12 Dec 2026
> "There was an instance where I was a few levels deep in the world section and I could not go back to the top by using the D button."

With DWE open the menu had only Workshop, Settings and Back to SillyTavern, and "Open Dooms World Engine" reopens where it was left. On a phone the chapter view had no link to Worlds at all. So deep in a world there was no way to the top.

The last line became **Show SillyTavern's own screen** (PR 35) when every chat began to open in Doom Scroll. Dazia's assistant had put it to them as "a line in the D menu to show ST's screen, for when something breaks", and Dazia said "Send it" (12 Dec 2026).

## How it works

- It is the one thing of DWE's that stays up on both screens. When DWE hides SillyTavern's screen, it keeps the D.
- It sits over SillyTavern's chat but under SillyTavern's own drawers, menus and popups, and over DWE. So it never covers something that was opened on purpose. Over Doom Scroll it sits the same way as over SillyTavern's own chat: SillyTavern's drawers open over both.
- Where it sits is kept in the browser, since a phone and a desk want different spots. Whether it is shown is kept with the settings. See [[Settings keys]].
- Its colours are the theme's, and follow the accent.
- A menu opened by three taps cannot be pressed for the first moment, and for a second a click that lands where the taps did presses nothing. A phone sends the last tap's click late, and without this it would press whatever line came up under the finger. See [[Phone gestures]].

## Rules to keep

- A new way into a screen is a line in this menu, not a second floating button.
- The triple tap opens this menu and nothing else. It is a second way to the same lines, never a menu of its own.
- Keep the two guards on a menu that three taps opened (no press at first, and no press from a click where the taps landed).
- **Worlds** must never be left out of the menu. It is the way to the top from however deep.
- **Show SillyTavern's own screen** must be the last line whenever DWE is up. It is the way out when Doom Scroll itself is what broke.
- A new line in the menu means updating every test that lists the menu's lines. See [[Tests]].
- The theme must name the D button alongside the app and the Chapter button, in the theme block and in every accent block, or the D loses its colours.
- Hover styles go where a pointer can hover, or they stick on touch screens.

## Why the phone tab is slim

A round 40-pixel disc covered the ends of chat lines on a phone. And a sideways drag at a phone's edge fights the system's own back swipe, which is why Settings has a button to switch edges.

## Waiting on Dazia

- The slim tab on phones (the plan had said "a small round D").
- The right edge, a fifth of the way down, as the starting spot.
- The gold-ringed look that follows the accent, and the menu's wording.
- "Open Dooms World Engine" still reopens the last screen. Making it always start at Worlds was offered, not answered.
- No Lorebooks line in the menu. Offered once, not answered.
- Three taps open the menu even while the D button is switched off. See [[Phone gestures]].

## Known gaps

- On a wide screen its starting spot covers the right edge of the Lorebooks entry panel. Drag it away.
- Not tried on a real phone, including dragging with a finger and the triple tap. See [[Not tried for real yet]].

## Where it lives

`src/dButton.js` (the first half is plain logic: what the menu offers and where the button rests; the second half is the only part that touches the page), `src/gestures.js` (what a triple tap is), `src/shell.js` (keeps it up), `theme.css` and `style.css` (its look), `index.js` (wires it).

## Related

- [[Getting around]]
- [[Phone gestures]]
- [[Settings]]
