---
tags:
  - dwe/screen
status: on main
since: step 2b
changed: PR 55
updated: 2026-12-22
---
# Starting a chapter

The form behind **+ Start chapter** on a story's screen.

![[chapter-start-desktop.webp]]

## What it does

You fill in three things:

1. **Chapter title.** Leave it empty and it is called "Chapter 4" by its place in the story.
2. **Who is playing.** Tick one or more player characters from the [[Workshop]]. If there is only one, it is ticked already. With none in the library, the form sends you to the Characters tab to make one.
3. **Opening.** How the chapter begins: the narrator's first message. Write a new one, press **Write one for me** under the box to have the model write it from your notes, or pick one of the campaign's [[Scene Zero intros]]. On the first chapter of a story that has an intro of its own, that intro is picked already. On the first chapter of a story with none, **All of them, as swipes** is offered too, and picked already when the campaign has two or more: the chapter opens on the first intro with the others as swipes of it, and the story keeps the one showing when you send your first message. On a story's first chapter, picking one intro (or the story's own, when it came from the campaign's list) opens on it with the campaign's other intros after it as swipes, the same way. A later chapter opens with only the one picked. When the chapter before was ended with a note, **Carry on from where it stopped** comes first and is picked already: **Write one for me** then writes the opening from that note and the last messages, and the new chapter carries the note. See [[Ending a chapter]]. Tick **Also keep it in this campaign's intros** to keep what you wrote. Write `{{user}}` where the player character's name goes. An empty opening is fine: send the first message yourself, or send an empty one to let the narrator begin.

If the campaign already has an open chapter, a note says which one will be finished.

Pressing **Start chapter**:

- records the chapter at the end of the story, as the campaign's open chapter;
- writes its chat, with the opening as the first message;
- opens the chat and shows it in the [[Chapter view]].

From then on, the chat is played under the player characters' names ("Jack", or "Jack and Eli"), and the narrator is told the world, the campaign, the story and who the players are.

A **new story** does not need this form for its first chapter. **+ New story** on the campaign's screen asks for the intro and who plays, and opens the first chapter itself. See [[Scene Zero intros]].

## Why it's there

- **Picking who plays** answers one of DES's old problems: it guessed who you were playing. Here it is picked once, when the chapter starts, and recorded.
- **Player characters come from DWE's own library**, not from SillyTavern's personas. Dazia chose that on 11 Dec 2026: build the proper character library first.
- **Openings:** Dazia wants to be able to enter their own, and to keep an opening generator. Both are here. You write your own and can keep it in the campaign's intros, or press **Write one for me** under the box and the model writes it, told the story so far from the earlier chapters' summaries. See [[Scene Zero intros]].

## How it works

- Every chapter's chat sits on one hidden SillyTavern character, the [[Stage card]]. The chat's file carries a small note saying which chapter it is, so the chat always knows where it belongs.
- What you keep goes to the campaign's intros, so any story or chapter in that campaign can begin with it. Before PR 37 a saved opening was kept on the world; those were handed to every campaign of their world. See [[Scene Zero intros]].
- `{{user}}` in the opening becomes the players' names as the chat is written.
- If the chapter is made but its chat cannot be opened, the screen says so, and the chapter is in the list to try again.

See [[Playing a chapter]] for what happens after.

## Known gaps

- The same player picks apply to the whole chapter. There is no way yet to choose which of several players is speaking.

## Where it lives

`src/chapterListScreens.js` (the form), `src/openingScreens.js` (`introPick`, the choice of an intro), `src/openings.js` (`chosen`, which one was picked), `src/app.js` (`startChapter`, `launch`), `src/play.js` (`start`), `src/chapters.js` (the chat file).

## Related

- [[Scene Zero intros]]
- [[Chapter list]]
- [[Make this chat a chapter]]
- [[Stage card]]
