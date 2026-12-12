---
tags:
  - dwe/screen
status: on main
since: step 2b
updated: 2026-12-12
---
# Starting a chapter

The form behind **+ Start chapter** on a story's screen.

![[chapter-start-desktop.webp]]

## What it does

You fill in three things:

1. **Chapter title.** Leave it empty and it is called "Chapter 4" by its place in the story.
2. **Who is playing.** Tick one or more player characters from the [[Workshop]]. If there is only one, it is ticked already. With none in the library, the form sends you to the Characters tab to make one.
3. **Opening.** How the chapter begins: the narrator's first message. Write a new one, or pick one saved earlier in this world. Tick **Save this opening to reuse in this world** to keep what you wrote. An empty opening is fine: send the first message yourself, or send an empty one to let the narrator begin.

If the campaign already has an open chapter, a note says which one will be finished.

Pressing **Start chapter**:

- records the chapter at the end of the story, as the campaign's open chapter;
- writes its chat, with the opening as the first message;
- opens the chat and shows it in the [[Chapter view]].

From then on, the chat is played under the player characters' names ("Jack", or "Jack and Eli"), and the narrator is told the world, the campaign, the story and who the players are.

## Why it's there

- **Picking who plays** answers one of DES's old problems: it guessed who you were playing. Here it is picked once, when the chapter starts, and recorded.
- **Player characters come from DWE's own library**, not from SillyTavern's personas. Dazia chose that on 11 Dec 2026: build the proper character library first.
- **Openings:** Dazia wants to be able to enter their own, and to keep an opening generator. Writing and saving your own is here. The generator is not built yet; the form says "An opening generator comes later."

## How it works

- Every chapter's chat sits on one hidden SillyTavern character, the [[Stage card]]. The chat's file carries a small note saying which chapter it is, so the chat always knows where it belongs.
- Saved openings are kept on the world, so any chapter in that world can reuse them.
- If the chapter is made but its chat cannot be opened, the screen says so, and the chapter is in the list to try again.

See [[Playing a chapter]] for what happens after.

## Known gaps

- No opening generator yet.
- Saved openings can be picked but there is no screen to rename or delete one.
- The same player picks apply to the whole chapter. There is no way yet to choose which of several players is speaking.

## Where it lives

`src/chapterListScreens.js` (the form), `src/app.js` (`startChapter`), `src/play.js` (`start`), `src/chapters.js` (the chat file), `src/model.js` (openings).

## Related

- [[Chapter list]]
- [[Make this chat a chapter]]
- [[Stage card]]
