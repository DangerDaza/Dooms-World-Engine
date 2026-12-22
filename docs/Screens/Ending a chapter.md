---
tags:
  - dwe/screen
status: on main
since: PR 66
updated: 2026-12-22
---
# Ending a chapter

**End chapter** finishes the chapter you are playing and writes a short note for the next one, so the next chapter can start in a fresh chat and still know where everyone is, what they were planning, and how they talk.

## What it does

- In a chapter, the ⋯ options have **End chapter**. On the [[Chapter list]], **Finish** now offers **End it with a note**, which opens the chapter and does the same, beside **Finish without a note** as before.
- Pressing it runs the last memory pass over whatever memory has not read yet, right up to the last message, so nothing near the end is lost. Then the model is asked, outside the chat, for the note.
- The note opens on one sheet in the chapter's drawer, every part of it a box you can change:
  - **Plans in motion**, first: what anyone, your character included, means to do and has not done yet.
  - **Open threads**: questions, promises, dangers the story has left open.
  - **Where people stand now**: one line per character, where they are, how they are, what they want and how they feel about the others. Your own character gets only where they are and their condition, never feelings chosen for you.
  - **Where it stopped**: the very last moment.
  - **In their own words**: a line or two each character really said. A line is kept only if it is in the chapter word for word, so the model cannot make one up.
  - A one-line **summary** for the chapter list, and **What happens next**, a box for your own wishes for the next opening.
- **End and start the next chapter** (the main button) finishes the chapter with the note and goes straight to the next chapter's form, where an opening is already being written from the note and the last ten messages. You can change it, write it again, or type your own, then **Start**, and you are in Cast Chat.
- **End chapter** alone finishes it with the note and takes you to the story. Later, on the chapter form, **Carry on from where it stopped** is the first choice of how the chapter opens; **Write one for me** then writes that opening from the note.
- **Write it again** asks for a new note. **Cancel** changes nothing.
- The new chapter carries the note for its whole length. The ⋯ options there have **Notes from last chapter**, to cross off a plan once it has happened or fix a line.
- When the model cannot be reached, the sheet still opens, with where it stopped filled in from the scene tracker, and says why the rest is empty.

## Why it's there

> [!quote] Dazia, 21 Dec 2026
> "What is going to keep the characters and story consistent going into the next chapter? The whole point of this is to keep the characters consistent and the story consistent and also save on tokens by starting a new chat"

Dazia asked for real research first, then on 22 Dec 2026: "I want you to take what DWE has and build it and change it into a functioning system using the info above. we need think this through at every step and really make a functional and easy to use system here".

The research (in the project's files, "Chapter handoff for story memory") found that a plain summary is what loses a story between chats: it keeps what happened and drops what people were about to do, how they feel right now, and how they sound. So the note puts plans first, keeps each character's state apart, and carries their real lines.

This is not the "previously on" recap Dazia turned down on 12 Dec 2026. Nothing is shown to you at the start of a chapter: the note is for the narrator.

## How it works

- Finish used to run no model at all, and the last few messages of a chapter were never read by memory. The last pass now reads to the end (`catchUp`), so the story's Canon lorebook and each character's memory are up to date before the note is written.
- The note is asked for with SillyTavern's own way of asking outside a chat, as a memory pass is, so nothing is added to the chat and the server plugin keeps it going.
- The note is saved on the finished chapter (`handoff`) and copied onto the next one (`carried`). It is told to the narrator as one entry, **From the last chapter**, beside the card, high in the prompt and the same on every reply, so a model that caches prompts can keep it. It is fitted like everything else ([[Space limits]]): where it stopped and the plans count as "Items and quests", where people stand as relationships, their lines as personality. It shows in the [[Prompt viewer]].
- What happens next and the scene block are never sent on every reply: they are used once, for the opening.
- The opening is written from the note and the last ten messages, as they were, so the new chapter starts in the same voice. While the [[Scene tracker]] is on, the last scene block goes under the first message, so [[Cast View]] starts with everyone where they were.
- The old chapter's messages are read from its file, never opened in SillyTavern ([[Finished chapters]]).

## Rules to keep

- Plans come first in the note and in the prompt. That is the part a summary loses.
- A voice line is kept only if it is in the chapter word for word.
- Nothing about how your character feels is written for you.
- Nothing is sent with `{{user}}` in it: SillyTavern would put your name in, and the model would write it. The note and the opening say `{user}`.
- Ending never waits on the model: if the note fails, the chapter can still be ended, and a start that fails leaves the old chapter finished with its note.

## Waiting on Dazia

- **Both ways are offered**: End chapter alone, and End and start the next chapter in one go. The second is the main button.
- **Ten messages** go into the opening word for word.
- **The note rides the whole next chapter**, not only its first replies, and is replaced at the next End.
- **Threads do not become quests by themselves.** Planned for a later round.

## Known gaps

- Not tried yet in Dazia's own SillyTavern or with a real model.
- A chapter ended with plain **Finish** has no note, and the next chapter starts as before.
- The note of a chapter more than one back is not carried; each chapter carries only the last one's, and memory carries the rest.

## Where it lives

`src/handoffNote.js` (the note, and how it is told to the narrator), `src/handoff.js` (what the model is asked and reading its answers), `src/handoffRun.js` (ending and starting), `src/handoffScreens.js` and `src/handoffTool.js` (the sheet), `handoff.css`. The last pass is `catchUp` in `src/memoryRun.js`; the entry is `dwe-carried` in `src/prompts.js`; the choice on the chapter form is `PICK.carry` in `src/openings.js`.

## Related

- [[Chapter list]]
- [[Starting a chapter]]
- [[Canon memory]]
- [[Finished chapters]]
