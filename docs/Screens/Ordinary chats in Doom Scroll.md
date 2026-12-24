---
tags:
  - dwe/screen
status: on main
since: PR 20
changed: PR 35
updated: 2026-12-16
---
# Ordinary chats in Doom Scroll

An ordinary SillyTavern chat, one that is not a chapter, shown in [[Doom Scroll]] as it is.

![[ordinary-chat-desktop.webp]]

## What it does

Any SillyTavern chat with a character or a group can be shown in Doom Scroll and written in from there: send, stop, regenerate, swipe, continue, edit and delete all work as they do in a chapter. A reply that fails gets its note and **Send again** here too, since they add nothing to the chat. See [[When a reply fails]].

**How it comes up:**

- By itself, whenever SillyTavern opens the chat. Every chat opens in Doom Scroll now. See [[How chats open]].
- By the [[D button]]'s **Show this chat in Doom Scroll**, after SillyTavern's own screen was asked for.

**What the screen shows:**

- The title is the character's or the group's name. Under it: **SillyTavern chat** and the chat's file name.
- **‹** leads to the [[Worlds screen]]. There is no story to go back to.
- There is no ✕. SillyTavern's own screen is the last line of the [[D button]]'s menu, **Show SillyTavern's own screen**.
- SillyTavern's top bar stays above it, as it does above a chapter.
- **⋯** has the two looks, rows or cards, and **Make this chat a chapter**. See [[Make this chat a chapter]].

**Who says what:**

- Text with no mark goes under the name SillyTavern keeps on the message, not under "Narrator".
- A line marked with a name, or with a colour the way DES writes them, is shown as its speaker with their picture and colours, when the [[Workshop]] knows that character and the chat's text names them. See [[Speaker marks]].

![[ordinary-chat-phone.webp]]

## Why it's there

Dazia asked for "every chat" as one of the choices for how chats open (12 Dec 2026), and for the behaviour of a chat outside DWE to be decided and said plainly. This is that decision: an ordinary chat **can** show Doom Scroll, so "every chat" means every chat.

Later the same day Dazia asked for SillyTavern's chat to be hidden entirely ("If we are taking full control of messaging then we should just hide ST's chat entirely right?"). So this is no longer one choice among three: it is how every chat that is not a chapter is shown.

It also gives a chat from before DWE a way to be read in DWE's look without making it a chapter first.

## How it works

- It is the same view as a chapter in play, over the same chat SillyTavern has open. No copy is made.
- **It stays an ordinary chat.** Nothing of DWE's is added to what is sent to the model. Your name in SillyTavern is not swapped for a player's. Nothing is written into the chat's header. No world's file is touched. The parts that play inside a chapter (see [[Parts inside a chapter]]) take no part in it.
- Making it a chapter is the way to get those things.
- If SillyTavern opens another ordinary chat while one is up, that one takes its place. If it opens a chapter, the chapter is shown. If the chat is closed, DWE closes too, since SillyTavern's own screen is where the next chat is picked.
- It is remembered as the last chat used, by its character or its group, and opened again when the page loads. See [[How chats open]].

## Rules to keep

- No prompt, no name swap, no line in the chat's header, no world's file, no chapter tools. An ordinary chat must be sent exactly as it would be from SillyTavern's own screen.
- No second copy of the messages. The view draws from SillyTavern's own chat, as it does for a chapter. See [[Chapter view]].
- Unmarked text is the message's own name's, never "Narrator". The narrator belongs to chapters.

## Known gaps

- **Pictures attached to messages are not drawn,** nor anything another extension draws into SillyTavern's chat.
- **DES tracker blocks** inside a message show as they were written.
- **A coloured line is matched only to characters the chat's text names** and the Workshop knows. Others show as "Unknown".
- A group chat was tested with one member only.
- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/plainChat.js` (what counts as an ordinary chat, what the view is handed, whose name goes over unmarked text), `src/chapterView.js` and `src/chapterScreens.js` (the view and its frame), `src/app.js` (the `chat` route), `src/dButton.js` (the menu line).

## Related

- [[How chats open]]
- [[Doom Scroll]]
- [[Chapter view]]
- [[Make this chat a chapter]]
- [[Routes]]
