---
tags:
  - dwe/screen
status: on main
since: PR 13
changed: PR 35
updated: 2026-12-12
---
# Make this chat a chapter

Copies the chat that is open in SillyTavern into a new chapter.

![[make-chat-a-chapter-desktop.webp]]

## What it does

While SillyTavern has an ordinary chat open (one that is not already a chapter, and not empty), the [[D button]]'s menu shows **Make this chat a chapter**.

The screen names the chat and how many messages it has, then asks three things:

1. **Put it in this story:** one list of every world › campaign › story.
2. **Chapter title.**
3. **Who is playing:** player characters from the [[Workshop]].

If that campaign has an open chapter, a note says it will be finished, as it would be when starting a chapter.

Pressing **Make it a chapter**:

- copies every message, swipes included, into a new chat for the chapter;
- makes the chapter the campaign's open one, at the end of the story;
- opens it in [[Doom Scroll]].

**Your chat in SillyTavern is left exactly as it is.** It is only read, never written.

If there is no story yet, or no player character, the screen says what to make first.

**Cancel** goes back to where the screen was opened from: the screen you were on if DWE was up (usually the chat itself, in Doom Scroll), SillyTavern's own screen if that was asked for and is where you were. The screen is a visit, not a place DWE comes back to. If DWE is closed while it is up, DWE opens next on the screen before it.

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "We need a way to make the current chat a chapter."

Play that began outside DWE, in a plain SillyTavern chat or in DES, needed a way in without retyping or losing anything.

## How it works

- The chapter gets a **copy**, in a new chat file on the [[Stage card]], like any other chapter. Nothing done to the chapter can reach the old chat, and nothing done later to the old chat reaches the chapter.
- The new file's header holds only DWE's own line saying which chapter it is. What the old chat's header held for SillyTavern or other extensions (an author's note, variables, another extension's trackers) stays with the old chat.
- The messages are copied exactly as they are.

## Rules to keep

- The chat it came from is only read, never written.
- The screen is a visit. Cancel returns to where it was opened from, and DWE never reopens on it.

## Waiting on Dazia

Asked in the plan, not answered:

- Only the chat open now can be made a chapter. There is no list of older chats to pick from.
- Messages are copied exactly as they are, so DES tracker blocks inside the text are kept.
- The old chat's header (author's note, variables, DES trackers) is not carried over.
- The story must already exist. There is no "new story" choice on the screen.

## Known gaps

- Not tried in your own SillyTavern or on a phone. See [[Not tried for real yet]].

## Where it lives

`src/adoptChat.js` (what can be made a chapter, the copy), `src/adoptScreens.js` (the screen), `src/adoptActions.js` (what it does), `src/play.js` (`adopt`), `src/dButton.js` (the menu line).

## Related

- [[Starting a chapter]]
- [[D button]]
- [[Stage card]]
