---
tags:
  - dwe/screen
status: on main
since: PR 66 (rebuilt like DES's End scene in PR 73)
updated: 2026-12-22
---
# Ending a chapter

**End chapter** finishes the chapter you are playing and writes a short note for the next one, so the next chapter can start in a fresh chat and still know where everyone is, what they were planning, and how they talk.

## What it does

- In a chapter, the ⋯ options have **End chapter**. On the [[Chapter list]], **Finish** offers **End it with a note**, which opens the chapter and does the same, beside **Finish without a note** as before.
- End chapter opens a page of its own over the chat, laid out like DES's End scene. It is meant to be a quick step, not a form to fill in: everything comes up already written.
- **Reading, with a bar for every request.** First Canon reads whatever memory has not read yet, right up to the last message, a page at a time, so nothing near the end is lost. Then the summary is written a page at a time from the whole chapter, each page handed the summary so far. Each bar says waiting, reading, done or failed.
- **Screen 1, the summary.** **Plans in motion** first (what anyone, your character too, is about to do or has set up), then **What happened**. Under **More**: open threads, each person right now, where it stopped, how they sound (lines kept only if they are in the chapter word for word), and the one line for the chapter list. Fix anything, or press **Next: Canon**. **Write it again** asks for a new summary.
- **Screen 2, Canon.** Everything the story's Canon took from this chapter: the history lines, the Canon entries, facts about people and how people stand with each other. Each has **Save** and **Delete**, which change the real entry at once, in the story's Canon lorebook or the character's memory. Under it, **What happens next (optional)**, and the ways to end:
  - **End and start the next chapter**: the next chapter's title, who plays and its first message, already being written from the summary and the last ten messages. Change it as you like, then Start.
  - **End and continue here**: straight on in a fresh chat, the same people and place, with the first message the model writes.
  - **End chapter**: finished, and back to the story. Later the chapter form's **Carry on from where it stopped** picks it up.
- **Ending, with a bar for each part**: saving the summary, finishing the chapter, closing its chat or starting the next.
- **Keep playing** on any screen, or Escape, puts the page away and changes nothing. A Canon line already saved or deleted stays so.
- When a summary can't be written, the page says so and offers **Try again**, never empty boxes. When a later page fails, what the earlier pages gave is kept and shown.
- The new chapter carries the note for its whole length. The ⋯ options there have **Notes from last chapter**, to cross off a plan once it has happened or fix a line.

## Why it's there

> [!quote] Dazia, 21 Dec 2026
> "What is going to keep the characters and story consistent going into the next chapter? The whole point of this is to keep the characters consistent and the story consistent and also save on tokens by starting a new chat"

Dazia asked for real research first, then on 22 Dec 2026: "I want you to take what DWE has and build it and change it into a functioning system using the info above. we need think this through at every step and really make a functional and easy to use system here".

The research (in the project's files, "Chapter handoff for story memory") found that a plain summary is what loses a story between chats: it keeps what happened and drops what people were about to do, how they feel right now, and how they sound. So the note puts plans first, keeps each character's state apart, and carries their real lines.

> [!quote] Dazia, 22 Dec 2026, after trying the first version
> "The new compile step (end chapter) is not working for me. I want you to copy over the one from Des and give a screen where the user can look through the summary to correct anything and another screen where the user can look through cannon and correct it as well. I want the loading bars and everything"
>
> "Nothing went wrong I just had to fill the whole thing out myself it's supposed to be a quick step to keep the chat going not an essay. I do want to keep the bit about "what plans are in motion?""

The first version sent the whole chapter in one request and could read nothing back when the model wrote its headings without a colon (like "## PLANS"), so the sheet came up nearly empty. Now the chapter is read in pages, as DES does, and headings are read however they are written.

This is not the "previously on" recap Dazia turned down on 12 Dec 2026. Nothing is shown to you at the start of a chapter: the note is for the narrator.

## How it works

- Finish used to run no model at all, and the last few messages of a chapter were never read by memory. Now memory reads to the end (`catchUp`), in pages of about 24,000 letters, at most eight, one pass each, so the story's Canon lorebook and each character's memory are up to date before the summary is written. The Canon screen lists what those passes filed, and Save and Delete there are the same as in the quill's memory panel.
- The summary is written in pages of about 24,000 letters, at most twenty (a longer chapter is read from twenty pages back), each request handed the summary so far to write again with that page added. Where it stopped, from the [[Scene tracker]], goes with the last page only.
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
- Every screen comes up filled in. An empty or failed read says so and offers Try again.
- Ending never waits on the model: if the note fails, the chapter can still be ended, and a start that fails leaves the old chapter finished with its note.

## Waiting on Dazia

- **Both ways are offered**: End chapter alone, and End and start the next chapter in one go. The second is the main button.
- **Ten messages** go into the opening word for word.
- **The note rides the whole next chapter**, not only its first replies, and is replaced at the next End.
- **Threads do not become quests by themselves.** Planned for a later round.
- **What happened is one of the parts carried** to the next chapter, with the plans and threads.
- **End and continue here keeps the same players** and writes the first message without asking first.
- **DES's Undo is not built**: a finished chapter can be reopened on the chapter list instead.

## Known gaps

- The rebuilt page is not tried yet in Dazia's own SillyTavern or with a real model.
- A chapter ended with plain **Finish** has no note, and the next chapter starts as before.
- The note of a chapter more than one back is not carried; each chapter carries only the last one's, and memory carries the rest.

## Where it lives

`src/handoffNote.js` (the note, and how it is told to the narrator), `src/handoff.js` (what the model is asked and reading its answers), `src/handoffRun.js` (ending and starting), `src/handoffScreens.js` and `src/handoffTool.js` (the page: reading, summary, Canon, ending), `handoff.css`. Memory's reading in pages is `pageRanges` in `src/memoryPass.js` and `catchUp` in `src/memoryRun.js`; the entry is `dwe-carried` in `src/prompts.js`; the choice on the chapter form is `PICK.carry` in `src/openings.js`.

## Related

- [[Chapter list]]
- [[Starting a chapter]]
- [[Canon memory]]
- [[Finished chapters]]
