---
tags:
  - dwe/screen
status: on main
since: PR 8
changed: PR 24
updated: 2026-12-22
---
# Chapter list

A story's own screen. Its chapters are set out like a book's table of contents.

![[chapter-list-desktop.webp]]

## What it does

The screen shows the story's description, then its chapters, then its [[Quests]], then the lorebooks attached to the story.

**Each chapter is a row**, in order, with:

- its number in the story;
- its name (or "Chapter 3" when it has none);
- a one-line summary, or "No summary yet";
- when it was last played, and as whom.

**The open chapter** is the one being played. Its row glows and says **Continue**. Pressing it enters the chat. It has **Edit** (name and summary) and **Finish**.

**Every other chapter is finished.** Its row carries a lock and a **Finished** tag, and says **Read**. Pressing it opens the chapter to read, never to play. See [[Finished chapters]]. It has **Edit**, and **Reopen** while no chapter is open.

**Finish** asks first. **End it with a note** opens the chapter and starts [[Ending a chapter]]: a last memory pass and a note for the next chapter. **Finish without a note** finishes it as before, with the summary you type:

![[chapter-finish-desktop.webp]]

**+ Start chapter** opens the form on [[Starting a chapter]]. Starting a new chapter finishes the open one, and the form says so before you press the button.

When the campaign's open chapter is in a different story, a strip at the top says **Open in another story** with a **Continue** button.

## Why it's there

Dazia approved this layout by voice on 11 Dec 2026: chapters as horizontal rows in table-of-contents order, each with its number, name, a one-line summary and when it was last played; a finished chapter opens read only; the open chapter is where you play; and only one open chapter per campaign.

One open chapter keeps the question "where was I?" to a single answer, which is what makes the **Continue** buttons possible.

## How it works

- "One open chapter per campaign" is kept by the data itself, not by the screen: adding a chapter finishes whichever was open, and reopening one is refused while another is open. A file from before the rule that holds several open chapters is read with only the one played last left open. See [[Worlds model]].
- A chapter can't be finished while a reply is being written in it.
- Finishing the chapter that is open in SillyTavern closes its chat there.
- "Last played" is written while you play, at most every two minutes, so the world's file is not saved for every message. See [[Playing a chapter]].

## Rules to keep

- Nothing here ties a campaign to a character. A row shows who played because that was picked when the chapter started, and for no other reason.
- A finished chapter is never opened as SillyTavern's chat. See [[Finished chapters]].

## Waiting on Dazia

1. "One open chapter per campaign" was read as one across the whole campaign, all stories counted, not one per story.
2. Starting a new chapter finishes the open one.
3. A finished chapter can be reopened while no other chapter is open (an undo for a mistaken Finish).
4. The list stays on the story's screen.
5. The summary is typed by you. Nothing writes it for you yet.

## Known gaps

- A chapter cannot be deleted.
- A "previously on" recap at the start of a chapter was offered and declined (12 Dec 2026). What a finished chapter hands on now is a note for the narrator: see [[Ending a chapter]].

## Where it lives

`src/chapterListScreens.js` (the markup), `src/chapterListActions.js` (Edit, Finish, Reopen), `chapter-list.css`, and `src/model.js` for the rule.

## Related

- [[Starting a chapter]]
- [[Chapter view]]
- [[Campaign screen]]
