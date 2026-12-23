---
tags:
  - dwe/screen
status: on main
since: PR 3
changed: PR 48
updated: 2026-12-20
---
# Chapter view

DWE's own place where a chapter is played. It stands where SillyTavern's chat area was, under SillyTavern's top bar, and the chat in it is drawn as [[Doom Scroll]].

![[cast-chat-rows-desktop.webp]]

## What it does

**The header:** a back arrow to the story, the chapter's title, the breadcrumb (Worlds › world › campaign › story; the **Worlds** part shows on a screen 700 pixels wide or more, and a phone uses the [[D button]]'s Worlds line), a pennant button for the story's [[Quests]], a pack button for [[Items]] and a quill for what memory has noted, the [[Memory panel]] (each opens the drawer beside the chat), a speaker while [[Reading aloud]] is switched on (it says whether new replies are read by themselves, and stops a reading), and **⋯** for the chapter's options. There is no ✕: a chapter always comes up here when SillyTavern opens it, and SillyTavern's own chat screen stays hidden behind it. That screen is the last line of the D button's menu, **Show SillyTavern's own screen**, and a **Chapter** button there comes back. See [[How chats open]].

**Above the header** is SillyTavern's own top bar, still working: its connection, presets, extensions and character list open over the chapter. If no model is connected when you send, the view says so and points at the plug in that bar.

**The chat:** narration under the narrator's name, each spoken line with its speaker's picture, name and colours. New text appears while the reply is being written.

**The message box:** "Write as Jack" (the player characters' names). **Send** sends it; while a reply is being written the button is **Stop**. Enter sends or makes a new line according to SillyTavern's own setting. Sending an empty message lets the narrator carry on. What you typed and did not send is kept for that chapter. The die button beside Send sets a roll to ride on your next message. See [[Dice]].

**On the newest reply:** **‹ 1/2 ›** to move between versions (past the last one, a new version is asked for), **Regenerate** (throw this reply away and ask again) and **Continue** (ask the narrator to carry on from where it ends).

**On your own newest message, while nothing answers it:** **Send again**, which asks for the reply without adding your message a second time. When a reply fails, a note under the newest message says why and offers the same. See [[When a reply fails]].

**On any message:** **⋯** unfolds **Edit** and **Delete**. Delete asks first. On a reply it also unfolds **Picture this scene**, or **Draw picture again** and **Remove picture** when the reply has one. See [[Scene pictures]]. While a reply is being written, messages can't be changed. While reading aloud is switched on, each message also has a speaker that reads it. See [[Reading aloud]].

**Thoughts.** When the model sent its own thinking, a folded "Thoughts" line sits above the reply.

**Long chats.** Only the latest messages are drawn when you enter. **Show earlier messages** adds more. A small round **↓** button (Latest) appears at the bottom right when you have scrolled up, and jumps to the newest. The view follows new text only while you are at the bottom, and never moves the page while a finger is on it.

**The ⋯ options:**

![[chapter-options-desktop.webp]]

- **How Doom Scroll looks:** Rows or Cards. The same choice is in [[Settings]], under Doom Scroll. See [[Doom Scroll]].
- **How replies mark who is speaking:** by name, by colour, or both. Used from the next reply on. The same toggle is in [[Settings]], under Doom Scroll. See [[Speaker marks]].
- **Prompt viewer:** opens the [[Prompt viewer]], which shows what DWE added to the last prompt and what it left out.

The two choices are for the whole app, not one chapter.

While a reply streams on a phone:

![[chapter-writing-phone.webp]]

## Why it's there

Dazia chose on 11 Dec 2026 to show chats in DWE's own full-screen view with live Doom Scroll, not in SillyTavern's chat screen. One of their two worst complaints about DES was that the chat only showed a message after the reply had finished. Here it is drawn live.

Having its own view also means DWE decides what surrounds the chat: the header and options, the [[Cast View]] beside the chat, and later the rest. See [[Coming next]]. On a phone, two pages slide in over the chat from the sides: the Cast View from the left and the Atlas's page from the right. See [[Phone gestures]].

## How it works

- The chat underneath is a real SillyTavern chat. The view draws from SillyTavern's own list of messages and keeps no copy of it.
- While a reply streams, the view looks at the newest message once per frame and replaces only the block that changed. Nothing else on the page is touched.
- Everything you do (send, stop, regenerate, swipe, continue, edit, delete) is done by calling SillyTavern's own functions, so prompts, slash commands, saving and other extensions behave as they do on SillyTavern's own screen. See [[SillyTavern bridge]].
- SillyTavern's own chat screen is still there underneath, hidden, and SillyTavern keeps it in step by itself.
- When the view is off the page it listens to nothing.
- If SillyTavern is not connected to a model, the view says so and keeps your message in the box.

It was timed against SillyTavern's own chat screen on a 1,500-message chat and came out faster at typing, streaming and scrolling. See [[Tests]].

## Rules to keep

- No second message store, and no redrawing the list on a token.
- No hover or transition styles on Doom Scroll's rows: they made scrolling slower. Run the timing script after changing how the chat looks.
- Anything done to the chat goes through SillyTavern's own functions.

## Known gaps

- Right after the view opens, scrolling is slower than it should be until the message box is first tapped. Found, not fixed. See [[Known gaps]].
- Slash-command suggestions do not show in DWE's message box (the commands themselves work).
- No Finish button inside the view; finish a chapter from the [[Chapter list]].
- On a phone, with reading aloud switched on, the header holds six round buttons and the chapter's name beside them is cut short. See [[Reading aloud]].
- The iPhone keyboard has not been tried. See [[Not tried for real yet]].

## Where it lives

`src/chapterView.js` (the only file that touches this screen's page), `src/chapterScreens.js` (the markup), `chapter.css`, `src/stChat.js` (SillyTavern's open chat).

## Related

- [[Doom Scroll]]
- [[When a reply fails]]
- [[Finished chapters]]
- [[Playing a chapter]]
- [[Replies when the phone locks]]
- [[Parts inside a chapter]]
- [[Quests]]
- [[Items]]
- [[Reading aloud]]
- [[Memory panel]]
- [[How chats open]]
- [[Ordinary chats in Doom Scroll]]
- [[Dice]]
